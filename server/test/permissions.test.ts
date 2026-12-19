import { DATA } from './helpers.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { api } from '../src/routes/api.ts';
import { get, run } from '../src/db.ts';
import { runAccess, signToken } from '../src/security.ts';
import { runOnHost } from '../src/engine/sandbox.ts';
import { getLiveRun, startRun } from '../src/engine/executor.ts';

// The first account owns the instance (and may run programs on the host); the second may not.
run("INSERT INTO users (id,email,name,password_hash,created_at) VALUES ('u_own','own@t','Own','x',0), ('u_oth','oth@t','Oth','x',1)");
run("INSERT INTO sessions (id,user_id,title,created_at,updated_at) VALUES ('s_own','u_own','t',0,0), ('s_oth','u_oth','t',0,0)");
run("INSERT INTO workflows (id,user_id,name,graph_json,webhook_token,created_at,updated_at) VALUES ('w_own','u_own','w','{}','tok',0,0)");
run("UPDATE sessions SET workflow_id='w_own' WHERE id='s_own'");

async function call(method: string, url: string, user: string, body?: unknown) {
  const server = express().use(express.json()).use(api).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const port = (server.address() as any).port;
    const r = await fetch(`http://127.0.0.1:${port}${url}`, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + signToken(user) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  } finally {
    server.close();
  }
}

test('/permissions: only accounts with host access can give a chat the whole machine', async () => {
  assert.deepEqual((await call('GET', '/permissions', 'u_oth')).body, { canFull: false });
  assert.equal((await call('PUT', '/sessions/s_oth/access', 'u_oth', { access: 'full' })).status, 403);
  assert.equal((await call('PUT', '/sessions/s_own/access', 'u_oth', { access: 'project' })).status, 404);
  assert.equal((await call('PUT', '/sessions/s_own/access', 'u_own', { access: 'root' })).status, 400);
  assert.deepEqual((await call('PUT', '/sessions/s_own/access', 'u_own', { access: 'full' })).body, { access: 'full' });
  // The chat's workflow follows, so its scheduled and webhook runs get the same access.
  assert.equal(get("SELECT access FROM workflows WHERE id='w_own'")!.access, 'full');
  assert.equal((await call('GET', '/sessions/s_own', 'u_own')).body.access, 'full');
  assert.equal(runAccess('u_own', 's_own'), 'full');
  assert.equal(runAccess('u_own', null, 'w_own'), 'full');
  // Someone else's chat id gives nothing, and losing host access turns it off.
  assert.equal(runAccess('u_oth', 's_own'), 'project');
  process.env.SYNAPSE_HOST_EXEC = 'off';
  try {
    assert.equal(runAccess('u_own', 's_own'), 'project');
  } finally {
    delete process.env.SYNAPSE_HOST_EXEC;
  }
  assert.deepEqual((await call('PUT', '/sessions/s_own/access', 'u_own', { access: 'project' })).body, { access: 'project' });
  assert.equal(runAccess('u_own', 's_own', 'w_own'), 'project');
});

test('a host command runs in its folder and stops with the run', async () => {
  const dir = fs.mkdtempSync(path.join(DATA, 'host-'));
  const r = await runOnHost({ dir, command: 'pwd && echo hi > made.txt && echo done' });
  assert.equal(r.exitCode, 0);
  assert.match(r.output, /done$/);
  assert.equal(fs.readFileSync(path.join(dir, 'made.txt'), 'utf8').trim(), 'hi');
  assert.equal((await runOnHost({ dir, command: 'exit 3' })).exitCode, 3);
  const ctrl = new AbortController();
  const started = Date.now();
  const p = runOnHost({ dir, command: 'sleep 30', signal: ctrl.signal });
  setTimeout(() => ctrl.abort(), 200);
  await p;
  assert.ok(Date.now() - started < 5000);
});

test('Claude Code is sandboxed in a project chat and unlocked with full access', { timeout: 30000 }, async () => {
  const log = path.join(DATA, 'argv.jsonl');
  const bin = path.join(DATA, 'fake-claude-perm.mjs');
  fs.writeFileSync(bin, `#!/usr/bin/env node
import fs from 'node:fs';
fs.readFileSync(0, 'utf8');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd() }) + '\\n');
console.log(JSON.stringify({ type: 'result', result: 'ok' }));
`, { mode: 0o755 });
  run("INSERT INTO providers(id,user_id,name,kind,base_url,api_key_enc,models_json,created_at) VALUES('cli_p','u_own','Claude','cli-claude',?,'','[]',0)", bin);
  const go = async () => {
    const id = startRun({ userId: 'u_own', sessionId: 's_own', input: 'x', workflowName: 'perm', trigger: 'chat', graph: {
      nodes: [{ id: 'a', type: 'agent', position: { x: 0, y: 0 }, data: { providerId: 'cli_p', model: 'opus', instruction: 'Do it', retries: 0, tools: [] } }], edges: [],
    } });
    for (let i = 0; i < 250 && getLiveRun(id)?.state.status !== 'completed'; i++) await new Promise((r) => setTimeout(r, 40));
    assert.equal(getLiveRun(id)?.state.status, 'completed', JSON.stringify(getLiveRun(id)?.state.logs.slice(-3)));
    const lines = fs.readFileSync(log, 'utf8').trim().split('\n');
    return { ...JSON.parse(lines.at(-1)!), logs: getLiveRun(id)!.state.logs.map((l: any) => l.message) };
  };
  run("UPDATE sessions SET access='project' WHERE id='s_own'");
  const boxed = await go();
  assert.ok(!boxed.argv.includes('bypassPermissions'));
  assert.ok(boxed.argv.includes('--tools'), 'built-in tools stay limited');
  run("UPDATE sessions SET access='full' WHERE id='s_own'");
  const full = await go();
  assert.ok(full.argv.includes('bypassPermissions'));
  assert.ok(!full.argv.includes('--restricted'));
  assert.ok(!full.argv.includes('--tools'), 'every built-in tool, Bash included');
  assert.ok(full.logs.some((m: string) => /Full machine access is on/.test(m)));
});
