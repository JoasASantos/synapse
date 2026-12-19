/**
 * Applies a Synapse update outside the server process, so a restart in the middle (node --watch picking up
 * the pulled files, or the old server exiting) never cuts it short. Run detached by POST /update/apply:
 *   node updater.ts <root> <statusFile> <parentPid> <prod|dev>
 * Steps: refuse local changes → git pull --ff-only → npm install → build the web app → restart.
 * Progress goes to the status file, which GET /update/status reads (it survives the restart).
 */
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const [root, statusFile, parentPid, mode] = process.argv.slice(2);
const win = process.platform === 'win32';
const npm = win ? 'npm.cmd' : 'npm';
const log: string[] = [];

function status(step: string, extra: Record<string, unknown> = {}) {
  fs.writeFileSync(statusFile, JSON.stringify({ step, log: log.slice(-40), at: Date.now(), ...extra }));
}

function run(label: string, cmd: string, args: string[], timeoutMs: number): string {
  status(label);
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout: timeoutMs, shell: win, env: { ...process.env, npm_config_yes: 'true' } });
  const out = `${r.stdout || ''}${r.stderr || ''}`.trim();
  log.push(`$ ${cmd} ${args.join(' ')}`, ...out.split('\n').slice(-15));
  if (r.error) throw new Error(`${label}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${label} failed (exit ${r.status}): ${out.split('\n').slice(-3).join(' ')}`);
  return out;
}

try {
  const dirty = run('Checking for local changes', 'git', ['status', '--porcelain', '--untracked-files=no'], 20_000);
  if (dirty) throw new Error(`There are local changes in Synapse's files, so the update was not applied (to keep your work): ${dirty.split('\n').slice(0, 5).join(', ')}. Commit or stash them, then try again.`);
  const pulled = run('Downloading the new version', 'git', ['pull', '--ff-only', 'origin', 'main'], 120_000);
  if (/Already up to date/i.test(pulled)) {
    status('done', { done: true, upToDate: true, message: 'Already on the latest version.' });
    process.exit(0);
  }
  run('Installing dependencies', npm, ['install', '--no-audit', '--no-fund'], 600_000);
  run('Building the web app', npm, ['run', 'build'], 600_000);

  if (mode === 'dev') {
    // node --watch restarts the server on its own; touch the entry so it reloads with the new dependencies too.
    const entry = path.join(root, 'server/src/index.ts');
    const now = new Date();
    fs.utimesSync(entry, now, now);
    status('done', { done: true, message: 'Updated. The dev server is reloading.' });
    process.exit(0);
  }

  status('Restarting Synapse');
  try { process.kill(Number(parentPid), 'SIGTERM'); } catch { /* already gone */ }
  // Wait for the old server to let go of its port, then start the new one detached, logging to data/.
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try { process.kill(Number(parentPid), 0); } catch { break; }
    spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},300)']);
  }
  const out = fs.openSync(path.join(path.dirname(statusFile), 'server.log'), 'a');
  const child = spawn(npm, ['start'], { cwd: root, detached: true, stdio: ['ignore', out, out], shell: win });
  child.unref();
  status('done', { done: true, message: 'Updated and restarted.' });
} catch (e: any) {
  status('failed', { done: true, failed: true, error: e.message || String(e) });
  process.exit(1);
}
