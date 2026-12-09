/** Skills library + chat uploads. */
import express, { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { all, get, id as newId, now, parse, run as sqlRun } from '../db.ts';
import { userIdOf } from '../security.ts';
import { TOOLS } from '../tools/index.ts';
import { extractText, MAX_UPLOAD, UPLOAD_DIR } from '../uploads.ts';

export const library = Router();
const wrap = (fn: (req: express.Request, res: express.Response) => any) => (req: express.Request, res: express.Response) =>
  Promise.resolve(fn(req, res)).catch((e: any) => res.status(e?.issues ? 400 : 500).json({ error: e?.issues ? e.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ') : String(e?.message || e) }));

// ================================================================ skills

export interface Skill {
  id: string;
  name: string;
  title: string;
  description: string;
  instructions: string;
  tools: string[];
  color: string;
  uses: number;
  createdAt: number;
  updatedAt: number;
}

const skillOut = (r: Record<string, any>): Skill => ({
  id: r.id, name: r.name, title: r.title, description: r.description, instructions: r.instructions,
  tools: parse(r.tools_json, []), color: r.color, uses: r.uses, createdAt: r.created_at, updatedAt: r.updated_at,
});

export const listSkills = (userId: string) => all('SELECT * FROM skills WHERE user_id=? ORDER BY name', userId).map(skillOut);
export function skillsByName(userId: string, names: string[]): Skill[] {
  if (!names?.length) return [];
  const want = new Set(names.map((n) => String(n).replace(/^\//, '').toLowerCase()));
  return listSkills(userId).filter((s) => want.has(s.name));
}
/** `/skill-name` tokens in a chat message that match the user's skills. */
export function invokedSkills(userId: string, text: string): Skill[] {
  const names = [...text.matchAll(/(?:^|\s)\/([a-z0-9][a-z0-9-]{0,47})\b/g)].map((m) => m[1]);
  return skillsByName(userId, names);
}
export function bumpSkillUse(ids: string[]) {
  for (const i of ids) sqlRun('UPDATE skills SET uses=uses+1 WHERE id=?', i);
}

const toolNames = new Set(TOOLS.map((t) => t.def.name));
const SkillBody = z.object({
  name: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{0,47}$/, 'use lowercase letters, numbers and dashes'),
  title: z.string().trim().min(1).max(80),
  description: z.string().max(400).default(''),
  instructions: z.string().max(40_000).default(''),
  tools: z.array(z.string()).default([]).transform((t) => t.filter((x) => toolNames.has(x))),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default('#b79cff'),
});

library.get('/skills', (req, res) => res.json(listSkills(userIdOf(req))));

library.post('/skills', wrap((req, res) => {
  const uid = userIdOf(req);
  const b = SkillBody.parse(req.body);
  if (get('SELECT 1 AS ok FROM skills WHERE user_id=? AND name=?', uid, b.name)) return res.status(409).json({ error: `A skill named /${b.name} already exists` });
  const sid = newId('skl_');
  sqlRun('INSERT INTO skills (id,user_id,name,title,description,instructions,tools_json,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)', sid, uid, b.name, b.title, b.description, b.instructions, JSON.stringify(b.tools), b.color, now(), now());
  res.json(skillOut(get('SELECT * FROM skills WHERE id=?', sid)!));
}));

library.put('/skills/:id', wrap((req, res) => {
  const uid = userIdOf(req);
  const cur = get('SELECT * FROM skills WHERE id=? AND user_id=?', req.params.id, uid);
  if (!cur) return res.status(404).json({ error: 'Not found' });
  const b = SkillBody.parse(req.body);
  if (b.name !== cur.name && get('SELECT 1 AS ok FROM skills WHERE user_id=? AND name=?', uid, b.name)) return res.status(409).json({ error: `A skill named /${b.name} already exists` });
  sqlRun('UPDATE skills SET name=?, title=?, description=?, instructions=?, tools_json=?, color=?, updated_at=? WHERE id=?', b.name, b.title, b.description, b.instructions, JSON.stringify(b.tools), b.color, now(), cur.id);
  res.json(skillOut(get('SELECT * FROM skills WHERE id=?', cur.id)!));
}));

library.delete('/skills/:id', wrap((req, res) => {
  sqlRun('DELETE FROM skills WHERE id=? AND user_id=?', req.params.id, userIdOf(req));
  res.json({ ok: true });
}));

const STARTERS = [
  { name: 'brand-voice', title: 'Brand voice', color: '#ffc66d', tools: [], description: 'Write in a consistent, warm and confident brand voice.', instructions: 'Write like a confident, warm expert talking to a smart friend.\n- Short sentences, active voice, concrete nouns.\n- No buzzwords ("leverage", "seamless", "cutting-edge") and no exclamation marks.\n- Lead with the benefit, then the proof.\n- Headlines under 8 words.' },
  { name: 'seo-audit', title: 'SEO audit', color: '#5fd4a0', tools: ['web_fetch'], description: 'Audit a page for on-page SEO and give prioritised fixes.', instructions: 'Fetch the page and audit on-page SEO:\n1. Title tag (length, keyword), meta description, canonical, robots.\n2. Heading structure (one H1, logical H2/H3).\n3. Content depth, internal links, image alt text.\n4. Open Graph / Twitter cards, structured data.\nOutput a table: Issue | Impact (High/Med/Low) | Fix. End with the 3 highest-impact fixes.' },
  { name: 'pentest-report', title: 'Pentest report', color: '#ff8a7a', tools: ['dns_lookup', 'security_headers', 'tls_inspect'], description: 'Turn security findings into a professional report with severities and remediation.', instructions: 'Structure findings as a professional penetration-test report:\n- Executive summary (non-technical, 3–5 sentences).\n- Scope and methodology.\n- Findings, each with: title, severity (Critical/High/Medium/Low/Info, CVSS-style reasoning), evidence (exact tool output), impact, remediation, references.\n- Order by severity. Never overstate: only report what the evidence shows. Only test the target the user named.' },
  { name: 'code-review', title: 'Code review', color: '#7cc7ff', tools: [], description: 'Review code for bugs, security issues and clarity.', instructions: 'Review the code like a senior engineer:\n- Correctness bugs first (with the exact line and a failing input).\n- Security issues (injection, auth, secrets, unsafe deserialisation).\n- Performance problems that matter at realistic scale.\n- Readability last, briefly.\nFor each finding give a concrete patch. Skip nitpicks.' },
  { name: 'modern-ui', title: 'Modern UI', color: '#b79cff', tools: [], description: 'Design rules for polished, modern web interfaces.', instructions: 'When building UI:\n- One accent colour, neutral greys, generous whitespace, 8px spacing grid.\n- Type scale: 14/16 body, 20/24/32/48 headings; tight letter-spacing on large headings.\n- Subtle borders (rgba white/black 6–10%), radius 12–16px, soft layered shadows.\n- Real, specific copy — never lorem ipsum.\n- Responsive by default; test at 375px and 1440px.\n- Motion: 150–250ms ease-out, only on interaction.' },
];

library.post('/skills/starters', wrap((req, res) => {
  const uid = userIdOf(req);
  let added = 0;
  for (const s of STARTERS) {
    if (get('SELECT 1 AS ok FROM skills WHERE user_id=? AND name=?', uid, s.name)) continue;
    sqlRun('INSERT INTO skills (id,user_id,name,title,description,instructions,tools_json,color,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)', newId('skl_'), uid, s.name, s.title, s.description, s.instructions, JSON.stringify(s.tools), s.color, now(), now());
    added++;
  }
  res.json({ added, skills: listSkills(uid) });
}));

// ================================================================ uploads

const uploadOut = (r: Record<string, any>) => ({ id: r.id, name: r.name, mime: r.mime, size: r.size, kind: r.kind, note: r.note, chars: r.text.length, createdAt: r.created_at });

/** Raw body upload: POST /uploads?name=report.pdf with the file as the body. */
library.post('/uploads', express.raw({ type: () => true, limit: MAX_UPLOAD }), wrap(async (req, res) => {
  const uid = userIdOf(req);
  const name = String(req.query.name || 'file').replace(/[\/\\\0]/g, '_').slice(0, 200);
  const buf = req.body as Buffer;
  if (!Buffer.isBuffer(buf) || !buf.length) return res.status(400).json({ error: 'Empty file' });
  // The browser sends the body as application/octet-stream (so global JSON/text parsers skip it); the real type comes in ?type=.
  const mime = String(req.query.type || 'application/octet-stream').slice(0, 120);
  const ex = await extractText(name, mime, buf);
  const uidUp = newId('upl_');
  fs.writeFileSync(path.join(UPLOAD_DIR, uidUp), buf);
  sqlRun('INSERT INTO uploads (id,user_id,session_id,name,mime,size,kind,text,note,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)', uidUp, uid, req.query.session ? String(req.query.session) : null, name, mime, buf.length, ex.kind, ex.text, ex.note || null, now());
  res.json(uploadOut(get('SELECT * FROM uploads WHERE id=?', uidUp)!));
}));

library.get('/uploads/:id', (req, res) => {
  const r = get('SELECT * FROM uploads WHERE id=? AND user_id=?', req.params.id, userIdOf(req));
  if (!r) return res.status(404).end();
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(r.name)}`);
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.type('application/octet-stream').sendFile(path.join(UPLOAD_DIR, r.id));
});

library.delete('/uploads/:id', wrap((req, res) => {
  const r = get('SELECT id FROM uploads WHERE id=? AND user_id=?', req.params.id, userIdOf(req));
  if (r) {
    sqlRun('DELETE FROM uploads WHERE id=?', r.id);
    fs.rmSync(path.join(UPLOAD_DIR, r.id), { force: true });
  }
  res.json({ ok: true });
}));

export function uploadsFor(userId: string, ids: string[]) {
  if (!ids?.length) return [];
  return ids.map((i) => get('SELECT * FROM uploads WHERE id=? AND user_id=?', i, userId)).filter(Boolean).map((r) => ({ ...uploadOut(r!), text: r!.text as string }));
}
