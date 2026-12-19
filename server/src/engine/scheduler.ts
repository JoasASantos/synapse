import { all, get, id as newId, now, parse, run as sqlRun } from '../db.ts';
import type { Graph } from '../types.ts';
import { resumeRunsAfterLimits, startRun } from './executor.ts';
import { describeSchedule, nextRun, type Schedule } from './schedule.ts';

export { nextRun };

/** The schedule trigger of a workflow graph, if it has one. */
export function scheduleTrigger(graph: Graph) {
  return graph.nodes.find((n) => n.type === 'trigger' && n.data?.mode === 'schedule');
}

/** When a workflow's schedule fires next (null if paused, finished or not scheduled). */
export function nextRunOf(w: Record<string, any>): number | null {
  const trig = scheduleTrigger(parse<Graph>(w.graph_json, { nodes: [], edges: [] }));
  if (!trig || trig.data?.enabled === false) return null;
  return nextRun(trig.data?.schedule as Schedule, w.last_scheduled_at || w.updated_at);
}

/** Start a workflow now (from its schedule or "Run now"); the run lands in the chat session that created it, if any. */
export function fireWorkflow(w: Record<string, any>, trigger: 'schedule' | 'manual'): string {
  const graph = parse<Graph>(w.graph_json, { nodes: [], edges: [] });
  const trig = scheduleTrigger(graph);
  const session = get('SELECT id FROM sessions WHERE workflow_id=? AND user_id=? ORDER BY updated_at DESC LIMIT 1', w.id, w.user_id);
  const runId = startRun({
    userId: w.user_id,
    graph,
    workflowId: w.id,
    workflowName: w.name,
    sessionId: session?.id ?? null,
    input: String(trig?.data?.input || ''),
    trigger,
  });
  if (session) {
    const label = trigger === 'schedule' ? `⏰ Scheduled run · ${describeSchedule(trig?.data?.schedule)}` : '▶ Run started from Schedules';
    sqlRun(
      'INSERT INTO messages (id,session_id,role,content,meta_json,created_at) VALUES (?,?,?,?,?,?)',
      newId('msg_'), session.id, 'assistant', label, JSON.stringify({ runId, scheduled: true, workflowId: w.id }), now(),
    );
    sqlRun('UPDATE sessions SET updated_at=? WHERE id=?', now(), session.id);
  }
  return runId;
}

export function startScheduler() {
  const tick = () => {
    for (const w of all('SELECT * FROM workflows')) {
      const due = nextRunOf(w);
      if (due === null || due > now()) continue;
      sqlRun('UPDATE workflows SET last_scheduled_at=? WHERE id=?', now(), w.id);
      try {
        fireWorkflow(w, 'schedule');
        console.log(`[scheduler] fired ${w.name}`);
      } catch (e) {
        console.error('[scheduler]', w.id, e);
      }
    }
    // Runs that ran out of usage on every model continue once the limit has reset.
    try {
      resumeRunsAfterLimits();
    } catch (e) {
      console.error('[scheduler] limit resumes', e);
    }
  };
  setInterval(tick, 30_000).unref();
  setTimeout(tick, 5_000).unref();
}
