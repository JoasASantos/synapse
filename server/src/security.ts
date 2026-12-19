import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { DATA_DIR, get } from './db.ts';

const keyFile = path.join(DATA_DIR, 'secret.key');
function loadSecret(): Buffer {
  if (process.env.SYNAPSE_SECRET) return crypto.createHash('sha256').update(process.env.SYNAPSE_SECRET).digest();
  if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'hex');
}
const SECRET = loadSecret();
const ENC_KEY = crypto.createHash('sha256').update(Buffer.concat([SECRET, Buffer.from('enc')])).digest();
const SIG_KEY = crypto.createHash('sha256').update(Buffer.concat([SECRET, Buffer.from('sig')])).digest();

/** AES-256-GCM for provider API keys at rest. */
export function encrypt(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', ENC_KEY, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}
export function decrypt(blob: string | null | undefined): string {
  if (!blob) return '';
  const [iv, tag, enc] = blob.split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = crypto.createDecipheriv('aes-256-gcm', ENC_KEY, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('base64url')}$${hash.toString('base64url')}`;
}
export function verifyPassword(pw: string, stored: string): boolean {
  const [, salt, hash] = stored.split('$');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64url');
  const got = crypto.scryptSync(pw, Buffer.from(salt, 'base64url'), expected.length);
  return crypto.timingSafeEqual(expected, got);
}

const TOKEN_TTL = 1000 * 60 * 60 * 24 * 7;
export function signToken(userId: string): string {
  const body = Buffer.from(JSON.stringify({ sub: userId, exp: Date.now() + TOKEN_TTL })).toString('base64url');
  const sig = crypto.createHmac('sha256', SIG_KEY).update(body).digest('base64url');
  return `${body}.${sig}`;
}
export function verifyToken(token: string): string | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = crypto.createHmac('sha256', SIG_KEY).update(body).digest();
  const given = Buffer.from(sig, 'base64url');
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    return p.exp > Date.now() ? p.sub : null;
  } catch {
    return null;
  }
}

/** Short-lived signature for URLs that can't carry the Authorization header (<video src>, <img src>). */
export function signUrl(value: string, ttlMs = 6 * 3600_000): { exp: number; sig: string } {
  const exp = Date.now() + ttlMs;
  return { exp, sig: crypto.createHmac('sha256', SIG_KEY).update(`url:${value}:${exp}`).digest('base64url') };
}
export function verifyUrl(value: string, exp: unknown, sig: unknown): boolean {
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Date.now() || typeof sig !== 'string') return false;
  const expected = crypto.createHmac('sha256', SIG_KEY).update(`url:${value}:${e}`).digest();
  const given = Buffer.from(sig, 'base64url');
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/**
 * Features that run programs on the host (stdio MCP servers, the media pipeline). Self-hosted instances are
 * usually single-user, but sign-up may be open: by default only the instance owner (first account) may use them.
 * SYNAPSE_HOST_EXEC=all lets every account use them; =off disables them.
 */
export function hostExecAllowed(userId: string): boolean {
  const mode = (process.env.SYNAPSE_HOST_EXEC || 'owner').toLowerCase();
  if (mode === 'off' || mode === '0' || mode === 'false') return false;
  if (mode === 'all') return true;
  const owner = get('SELECT id, settings_json FROM users ORDER BY created_at LIMIT 1');
  if (!owner) return false;
  if (owner.id === userId) return true;
  // The owner can grant other accounts (Settings → Host access).
  try {
    return (JSON.parse(owner.settings_json || '{}').hostExecUsers || []).includes(userId);
  } catch {
    return false;
  }
}

export type Access = 'project' | 'full';

/**
 * Whether a run's agents get the whole machine: shell with no sandbox, any folder, network. Set per chat
 * (/permissions) or per workflow, read fresh every time a run starts or resumes, and only for accounts that may
 * run programs on the host — revoking host access turns it off for runs already set to full.
 */
export function runAccess(userId: string, sessionId?: string | null, workflowId?: string | null): Access {
  if (!hostExecAllowed(userId)) return 'project';
  const s = sessionId ? get('SELECT access FROM sessions WHERE id=? AND user_id=?', sessionId, userId) : undefined;
  if (s?.access === 'full') return 'full';
  const w = workflowId ? get('SELECT access FROM workflows WHERE id=? AND user_id=?', workflowId, userId) : undefined;
  return w?.access === 'full' ? 'full' : 'project';
}

/** /mode auto: approval steps approve themselves (read each time a run reaches one). */
export function autoApprove(userId: string, sessionId?: string | null, workflowId?: string | null): boolean {
  if (sessionId && get('SELECT mode FROM sessions WHERE id=? AND user_id=?', sessionId, userId)?.mode === 'auto') return true;
  return !!workflowId && get('SELECT mode FROM workflows WHERE id=? AND user_id=?', workflowId, userId)?.mode === 'auto';
}

export const isOwner = (userId: string) => get('SELECT id FROM users ORDER BY created_at LIMIT 1')?.id === userId;

export function userIdOf(req: Request): string {
  return (req as any).userId as string;
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const h = req.headers.authorization;
  const token = h?.startsWith('Bearer ') ? h.slice(7) : undefined;
  const uid = token ? verifyToken(token) : null;
  if (!uid || !get('SELECT 1 AS ok FROM users WHERE id=?', uid)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  (req as any).userId = uid;
  next();
}
