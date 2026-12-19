/**
 * Tasks started from the browser extension's task bar: the prompt (with the tab it was typed on) goes to a
 * Synapse chat like any other message — planned into a workflow and run — and progress streams back to the
 * extension until the run ends.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { get } from './db.ts';
import { signToken } from './security.ts';
import { getLiveRun } from './engine/executor.ts';

type Reply = (o: Record<string, unknown>) => void;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The version of the extension shipped with this Synapse (the folder people load unpacked). */
export function bundledExtensionVersion(): string | null {
  try {
    const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../extension');
    return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).version || null;
  } catch {
    return null;
  }
}

export function taskContent(prompt: string, tab?: { id: number; url: string; title: string } | null): string {
  if (!tab) return prompt;
  return `${prompt}\n\n# Browser context\nI typed this in my browser while on the tab "${tab.title}" — ${tab.url} (tab id ${tab.id}). ` +
    `If the task is about this page or site, give the agent that does it browser_control and have it start with the use_tab command (tabId ${tab.id}) to work on that tab where it is, instead of opening a new one.`;
}

export async function runExtensionTask(uid: string, msg: any, reply: Reply, alive: () => boolean) {
  const id = String(msg.id || '').slice(0, 64);
  const up = (o: Record<string, unknown>) => alive() && reply({ type: 'task:update', id, ...o });
  const prompt = String(msg.prompt || '').trim().slice(0, 20000);
  if (!prompt) return up({ stage: 'error', text: 'Write what to do first.' });
  const tab = msg.tab && Number.isInteger(msg.tab.id)
    ? { id: msg.tab.id as number, url: String(msg.tab.url || '').slice(0, 2000), title: String(msg.tab.title || '').slice(0, 300) }
    : null;
  const base = `http://127.0.0.1:${Number(process.env.PORT) || 8787}/api`;
  const headers = { 'content-type': 'application/json', authorization: `Bearer ${signToken(uid)}` };
  try {
    // Follow-ups from the same bar go to the same chat, so the workflow is extended instead of rebuilt.
    let sid = msg.sessionId && get('SELECT id FROM sessions WHERE id=? AND user_id=?', String(msg.sessionId), uid)?.id;
    if (!sid) {
      const r = await fetch(`${base}/sessions`, { method: 'POST', headers, body: JSON.stringify({ title: prompt.slice(0, 60) }) });
      if (!r.ok) throw new Error(`Could not start a chat (${r.status})`);
      sid = (await r.json()).id;
    }
    up({ stage: 'planning', sessionId: sid, path: `/chat/${sid}`, text: 'Planning the workflow…' });
    const res = await fetch(`${base}/sessions/${sid}/messages`, { method: 'POST', headers, body: JSON.stringify({ content: taskContent(prompt, tab), mode: 'build', autoRun: true }) });
    if (!res.ok || !res.body) throw new Error(`Synapse refused the task (${res.status}): ${(await res.text()).slice(0, 200)}`);
    let buf = '';
    let runId: string | undefined;
    let answer = '';
    let name = '';
    const dec = new TextDecoder();
    for await (const chunk of res.body as any) {
      buf += dec.decode(chunk, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        let o: any;
        try { o = JSON.parse(line); } catch { continue; }
        if (o.type === 'error') throw new Error(o.error || 'The planner failed');
        if (o.type === 'queued') up({ stage: 'queued', text: 'Queued — it starts when this chat is free' });
        if (o.type === 'message' && o.message?.role === 'assistant') {
          answer = o.message.content || answer;
          runId = o.message.meta?.runId || runId;
          name = o.message.meta?.workflow?.name || name;
        }
      }
    }
    if (!runId) return up({ stage: 'done', sessionId: sid, text: answer.slice(0, 1500) || 'Done.' });
    up({ stage: 'running', sessionId: sid, runId, text: `Running “${name || 'workflow'}”…` });
    let last = '';
    for (let t = 0; t < 24 * 1800 && alive(); t++) {
      await sleep(2000);
      const st = getLiveRun(runId)?.state;
      const status = st?.status || get('SELECT status FROM runs WHERE id=?', runId)?.status;
      if (st) {
        const nodes = Object.values(st.nodes);
        const done = nodes.filter((n: any) => ['done', 'skipped'].includes(n.status)).length;
        const now = nodes.find((n: any) => n.status === 'running') as any;
        const line = `${done}/${nodes.length} steps${status === 'waiting' ? ' — waiting for your approval in Synapse' : ''}`;
        if (line !== last) up({ stage: 'running', runId, text: line, step: now?.label || undefined });
        last = line;
      }
      if (status && !['running', 'waiting'].includes(status)) {
        const out = st ? (Object.values(st.nodes) as any[]).filter((n) => n.output).map((n) => n.output).at(-1) : '';
        return up({ stage: status === 'completed' ? 'done' : 'error', runId, sessionId: sid, text: status === 'completed' ? String(out || 'Finished.').slice(0, 1500) : st?.error || `Run ${status}` });
      }
    }
  } catch (e: any) {
    up({ stage: 'error', text: String(e?.message || e).slice(0, 400) });
  }
}
