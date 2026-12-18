import './helpers.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { api } from '../src/routes/api.ts';
import { get, run } from '../src/db.ts';
import { signToken } from '../src/security.ts';

test('Ask and Plan leave execution to the user, then the chosen plan runs', async (t) => {
  run("INSERT INTO users(id,email,name,password_hash,created_at) VALUES('u','test','test','x',0)");
  const server = express().use(express.json()).use(api).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const post = async (path: string, body: unknown) => {
    const response = await fetch(`http://127.0.0.1:${address.port}${path}`, {
      method: 'POST', body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + signToken('u') },
    });
    const data = await response.text();
    assert.ok(response.ok, data);
    return JSON.parse(data.trim().split('\n').at(-1)!);
  };
  const { id } = await post('/sessions', {});
  const send = (mode: string) => post(`/sessions/${id}/messages`, { mode, content: 'Write a short note about music', providerId: 'sandbox', model: 'sim-swift' });
  const ask = await send('ask');
  assert.equal(ask.message.meta.workflow, null);
  assert.equal(get('SELECT id FROM workflows'), undefined);
  const plan = await send('plan');
  assert.ok(plan.message.meta.workflowId);
  assert.equal(get('SELECT id FROM runs'), undefined);
  assert.equal(get('SELECT workflow_id FROM sessions')?.workflow_id, null);
  const workflowId = plan.message.meta.workflowId;
  const graph = { nodes: [{ id: 't', type: 'trigger', position: { x: 0, y: 0 }, data: {} }], edges: [] };
  run('UPDATE workflows SET graph_json=? WHERE id=?', JSON.stringify(graph), workflowId);
  const { runId } = await post(`/sessions/${id}/run`, { messageId: plan.message.id });
  assert.equal(get('SELECT workflow_id FROM runs WHERE id=?', runId)?.workflow_id, workflowId);
});

test('timeline blocks a stale revert but permits restoring an untouched file', async t => {
  const { applyWorkspaceChange, workspaceFiles } = await import('../src/engine/project.ts');
  run("INSERT INTO users(id,email,name,password_hash,created_at) VALUES('owner','owner','test','x',0)");
  run("INSERT INTO projects(id,user_id,name,created_at,updated_at) VALUES('p','owner','project',0,0)");
  applyWorkspaceChange('p', { source: 'edit', summary: 'add', files: [{ path: 'a', after: '1' }, { path: 'b', after: '2' }] });
  const change = get("SELECT id FROM project_changes WHERE project_id='p'")!;
  applyWorkspaceChange('p', { source: 'edit', summary: 'update', files: [{ path: 'a', after: '3' }] });
  const server = express().use(express.json()).use(api).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const revert = (path?: string) => fetch(`http://127.0.0.1:${address.port}/projects/p/changes/${change.id}/revert`, {
    method: 'POST', body: JSON.stringify({ path }),
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + signToken('owner') },
  });
  assert.equal((await revert()).status, 409);
  assert.equal(workspaceFiles('p').length, 2);
  assert.equal((await revert('b')).status, 200);
  assert.deepEqual(workspaceFiles('p').map(f => [f.path, f.content]), [['a', '3']]);
});
