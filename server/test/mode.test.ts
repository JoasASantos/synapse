import './helpers.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { run as sqlRun } from '../src/db.ts';
import { approvePendingInSession, getLiveRun, startRun } from '../src/engine/executor.ts';
import { taskContent } from '../src/extension-tasks.ts';

sqlRun("INSERT INTO users (id,email,name,password_hash,created_at) VALUES ('u_m','m@t','M','x',0)");
sqlRun("INSERT INTO sessions (id,user_id,title,created_at,updated_at) VALUES ('s_m','u_m','t',0,0)");

const graph: any = {
  nodes: [
    { id: 't', type: 'trigger', position: { x: 0, y: 0 }, data: {} },
    { id: 'ok', type: 'approval', position: { x: 0, y: 0 }, data: { question: 'Publish?' } },
  ],
  edges: [{ id: 'e', source: 't', target: 'ok' }],
};
const wait = async (id: string, want: (s: string) => boolean) => {
  for (let i = 0; i < 200; i++) {
    const s = getLiveRun(id)?.state.status;
    if (s && want(s)) return getLiveRun(id)!.state;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('timeout: ' + getLiveRun(id)?.state.status);
};

test('/mode auto: approval steps approve themselves', async () => {
  sqlRun("UPDATE sessions SET mode='auto' WHERE id='s_m'");
  const st = await wait(startRun({ userId: 'u_m', sessionId: 's_m', graph, workflowName: 'w', input: '', trigger: 'chat' }), (s) => s === 'completed');
  assert.equal(st.nodes.ok.branch, 'approved');
  assert.ok(st.logs.some((l) => /Auto-approved/.test(l.message)));
});

test('turning auto mode on approves what a run is already waiting for', async () => {
  sqlRun("UPDATE sessions SET mode='manual' WHERE id='s_m'");
  const id = startRun({ userId: 'u_m', sessionId: 's_m', graph, workflowName: 'w', input: '', trigger: 'chat' });
  await wait(id, (s) => s === 'waiting');
  assert.equal(approvePendingInSession('s_m', 'u_other'), 0);
  assert.equal(approvePendingInSession('s_m', 'u_m'), 1);
  const st = await wait(id, (s) => s === 'completed');
  assert.equal(st.nodes.ok.branch, 'approved');
});

test('a task from the extension tells the planner which tab it came from', () => {
  assert.equal(taskContent('Resuma a página'), 'Resuma a página');
  const c = taskContent('Resuma a página', { id: 42, url: 'https://news.example/a', title: 'Artigo' });
  assert.match(c, /tab id 42/);
  assert.match(c, /use_tab/);
  assert.match(c, /https:\/\/news\.example\/a/);
});
