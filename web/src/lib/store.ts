import { create } from 'zustand';
import { api, auth } from './api';
import type { Preset, Provider, Skill, ToolInfo, User } from './types';

interface AppState {
  user: User | null;
  booted: boolean;
  providers: Provider[];
  presets: Preset[];
  tools: ToolInfo[];
  skills: Skill[];
  refreshSkills: () => Promise<void>;
  /** Reload the tool catalog (MCP servers or the media pipeline changed). */
  refreshTools: () => Promise<void>;
  boot: () => Promise<void>;
  setSession: (token: string, user: User) => Promise<void>;
  logout: () => void;
  refreshProviders: () => Promise<void>;
  setUser: (u: User) => void;
}

export const useApp = create<AppState>((set, get) => ({
  user: null,
  booted: false,
  providers: [],
  presets: [],
  tools: [],
  skills: [],
  async refreshSkills() {
    set({ skills: await api.get<Skill[]>('/skills').catch(() => get().skills) });
  },
  async refreshTools() {
    const meta = await api.get<{ presets: Preset[]; tools: ToolInfo[] }>('/meta').catch(() => null);
    if (meta) set({ tools: meta.tools });
  },
  async boot() {
    if (!auth.token) return set({ booted: true });
    try {
      const [user, meta, providers, skills] = await Promise.all([
        api.get<User>('/me'),
        api.get<{ presets: Preset[]; tools: ToolInfo[] }>('/meta'),
        api.get<Provider[]>('/providers'),
        api.get<Skill[]>('/skills').catch(() => []),
      ]);
      set({ user, presets: meta.presets, tools: meta.tools, providers, skills, booted: true });
    } catch {
      auth.set(null);
      set({ user: null, booted: true });
    }
  },
  async setSession(token, user) {
    auth.set(token);
    set({ user });
    await get().boot();
  },
  logout() {
    auth.set(null);
    set({ user: null, providers: [] });
  },
  async refreshProviders() {
    set({ providers: await api.get<Provider[]>('/providers') });
  },
  setUser(u) {
    set({ user: u });
  },
}));

/** Flat list of every model across providers, for pickers. */
export function useModelOptions() {
  const providers = useApp((s) => s.providers);
  return providers.map((p) => ({ provider: p, models: p.models }));
}

export function modelLabel(providers: Provider[], providerId?: string, model?: string): { text: string; color: string; logo?: string } {
  if (!providerId) return { text: 'Default model', color: '#8e8e98' };
  const p = providers.find((x) => x.id === providerId);
  if (!p) return { text: model || 'Unknown', color: '#8e8e98' };
  const m = p.models.find((x) => x.id === model);
  const text = m?.name || model || p.models[0]?.name || p.name;
  return { text: m?.id === 'default' ? `${p.name} · default` : text, color: p.color, logo: p.logo };
}
