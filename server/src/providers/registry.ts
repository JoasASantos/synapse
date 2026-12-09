import { all, get, parse } from '../db.ts';
import { decrypt } from '../security.ts';
import type { ModelRef, ProviderRecord } from '../types.ts';
import { DEMO_PROVIDER_ID } from './catalog.ts';
import { DEMO_MODELS } from './demo.ts';

export function sandboxProvider(userId: string): ProviderRecord {
  return { id: DEMO_PROVIDER_ID, userId, name: 'Sandbox', kind: 'sandbox', baseUrl: '', apiKey: '', headers: {}, models: DEMO_MODELS };
}

function fromRow(r: Record<string, any>): ProviderRecord {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    kind: r.kind,
    baseUrl: r.base_url || '',
    apiKey: decrypt(r.api_key_enc),
    headers: parse(r.headers_json, {}),
    models: parse(r.models_json, []),
  };
}

export function getProvider(userId: string, providerId: string): ProviderRecord | null {
  if (providerId === DEMO_PROVIDER_ID) return sandboxProvider(userId);
  const r = get('SELECT * FROM providers WHERE id=? AND user_id=?', providerId, userId);
  return r ? fromRow(r) : null;
}

export function listProviders(userId: string): ProviderRecord[] {
  return [...all('SELECT * FROM providers WHERE user_id=? ORDER BY created_at', userId).map(fromRow), sandboxProvider(userId)];
}

export interface UserSettings {
  defaultModel?: ModelRef;
  plannerModel?: ModelRef;
  /** Tools may reach loopback/private/link-local addresses (internal scans). Off by default. */
  allowPrivateNetwork?: boolean;
}

export function userSettings(userId: string): UserSettings {
  return parse(get('SELECT settings_json FROM users WHERE id=?', userId)?.settings_json, {});
}

/** Resolve a node's model choice to a concrete provider + model, falling back to the user's default, then the sandbox. */
export function resolveModel(userId: string, ref?: ModelRef, fallback?: ModelRef): { provider: ProviderRecord; model: string } {
  const candidates = [ref, fallback, userSettings(userId).defaultModel];
  for (const c of candidates) {
    if (!c?.providerId) continue;
    const p = getProvider(userId, c.providerId);
    if (!p) continue;
    const model = c.model || p.models[0]?.id;
    if (model) return { provider: p, model };
  }
  // First real provider with models
  const real = listProviders(userId).find((p) => p.kind !== 'sandbox' && p.models.length);
  if (real) return { provider: real, model: real.models[0].id };
  const sb = sandboxProvider(userId);
  return { provider: sb, model: 'sim-pro' };
}
