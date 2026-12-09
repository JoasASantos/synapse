import { useEffect, useRef, useState } from 'react';
import { applyEvent } from '@shared/reducer.ts';
import { streamNdjson } from './api';
import type { Graph, NodeRunState, RunEvent, RunState } from './types';

function cloneNode(n: NodeRunState | undefined): NodeRunState | undefined {
  if (!n) return n;
  const workers: NodeRunState['workers'] = {};
  for (const [k, w] of Object.entries(n.workers)) workers[k] = { ...w, usage: { ...w.usage } };
  return { ...n, usage: { ...n.usage }, tools: n.tools.map((t) => ({ ...t })), workers };
}

/** Apply a batch of events immutably at node granularity so React sees changes. */
function applyBatch(prev: RunState, events: RunEvent[]): RunState {
  const next: RunState = { ...prev, nodes: { ...prev.nodes }, usage: { ...prev.usage }, logs: prev.logs };
  const touched = new Set<string>();
  for (const e of events) {
    const nid = (e as any).nodeId as string | undefined;
    if (nid && !touched.has(nid)) {
      touched.add(nid);
      next.nodes[nid] = cloneNode(next.nodes[nid])!;
    }
    if (e.type === 'log' && next.logs === prev.logs) next.logs = [...prev.logs];
    applyEvent(next, e);
  }
  return next;
}

export interface LiveRun {
  state: RunState | null;
  graph: Graph | null;
  live: boolean;
  error?: string;
}

/** Subscribe to a run (live or finished). Events are batched per animation frame. */
export function useRunStream(runId: string | null | undefined): LiveRun {
  const [view, setView] = useState<LiveRun>({ state: null, graph: null, live: false });
  const queue = useRef<RunEvent[]>([]);
  const frame = useRef<number>(0);

  useEffect(() => {
    setView({ state: null, graph: null, live: false });
    if (!runId) return;
    const ctrl = new AbortController();
    let cancelled = false;

    const flush = () => {
      frame.current = 0;
      const batch = queue.current;
      queue.current = [];
      if (!batch.length || cancelled) return;
      setView((v) => (v.state ? { ...v, state: applyBatch(v.state, batch), live: !batch.some((e) => e.type === 'run:done') && v.live } : v));
    };

    let live = false;
    const connect = async (attempt = 0): Promise<void> => {
      try {
        await streamNdjson(`/runs/${runId}/stream`, {
          signal: ctrl.signal,
          onLine: (o) => {
            if (o.type === 'ping') return;
            if (o.type === 'snapshot') {
              queue.current = [];
              const st = o.state && o.state.nodes ? (o.state as RunState) : null;
              live = !!st && (st.status === 'running' || st.status === 'waiting');
              setView({ state: st && { ...st, logs: st.logs || [] }, graph: o.graph?.nodes ? o.graph : null, live });
              return;
            }
            if (o.type === 'run:done') live = false;
            queue.current.push(o as RunEvent);
            if (!frame.current) frame.current = requestAnimationFrame(flush);
          },
        });
        // Stream closed while the run is still live (proxy timeout etc.): reconnect; the snapshot restores state.
        if (live && !cancelled && attempt < 20) setTimeout(() => connect(attempt + 1), 800);
      } catch (e: any) {
        if (cancelled || e?.name === 'AbortError') return;
        if (attempt < 20) setTimeout(() => connect(attempt + 1), 1000 + attempt * 300);
        else setView((v) => ({ ...v, error: String(e?.message || e) }));
      }
    };
    connect();
    return () => {
      cancelled = true;
      ctrl.abort();
      if (frame.current) cancelAnimationFrame(frame.current);
      frame.current = 0;
      queue.current = [];
    };
  }, [runId]);

  return view;
}
