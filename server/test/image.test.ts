import { DATA } from './helpers.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { run } from '../src/db.ts';
import { imageConfig, makeImages } from '../src/tools/image.ts';

// A Codex CLI stand-in: reports a thread id and saves a "generated" PNG where Codex keeps them.
const home = path.join(DATA, 'codex-home');
const bin = path.join(DATA, 'fake-codex.mjs');
fs.writeFileSync(bin, `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const prompt = fs.readFileSync(0, 'utf8');
const dir = path.join(process.env.CODEX_HOME, 'generated_images', 'thr-1');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'exec-a.png'), Buffer.from(prompt.includes('landscape') ? 'PNG-landscape' : 'PNG-other'));
console.log(JSON.stringify({ type: 'thread.started', thread_id: 'thr-1' }));
console.log(JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'DONE' } }));
`, { mode: 0o755 });
process.env.CODEX_HOME = home;

run("INSERT INTO users (id,email,name,password_hash,created_at) VALUES ('u_img','i@t','I','x',0)");

test('with nothing chosen, images come from the Codex subscription', async () => {
  assert.equal(imageConfig('u_img'), null);
  run("INSERT INTO providers(id,user_id,name,kind,base_url,api_key_enc,models_json,created_at) VALUES('p_codex','u_img','Codex CLI','cli-codex',?,'','[]',0)", bin);
  const cfg = imageConfig('u_img')!;
  assert.equal(cfg.provider.id, 'p_codex');
  assert.equal(cfg.auto, true);
  const imgs = await makeImages(cfg.provider, cfg.model, 'a boat', '1536x1024', 1);
  assert.equal(Buffer.from(imgs[0].b64, 'base64').toString(), 'PNG-landscape');
  assert.equal(imgs[0].mime, 'image/png');
  // Switched off on purpose: no image tool, even with Codex connected.
  run("UPDATE users SET settings_json=? WHERE id='u_img'", JSON.stringify({ imageGen: { off: true } }));
  assert.equal(imageConfig('u_img'), null);
});
