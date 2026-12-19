import { useEffect, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { User as UserIcon, Cpu, Image, Film, Bell, Gauge, Shield, Bot, Download, Globe, Monitor } from 'lucide-react';
import { api, auth } from '@/lib/api';
import { useApp } from '@/lib/store';
import type { User } from '@/lib/types';
import { Button, ModelPicker, Select, TeamPicker, Toggle, toast } from '@/components/ui';
import { UpdateCheckButton } from '@/components/UpdateChecker';
import { alertsOn, chime, setAlerts } from '@/lib/alerts';

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <div>
        <div className="text-[15px] font-semibold text-ink-50">{title}</div>
        {sub && <div className="text-[12px] text-ink-400 mt-1 leading-snug max-w-xl">{sub}</div>}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

type SettingsTab = 'profile' | 'execution' | 'models' | 'media' | 'notifications' | 'limits' | 'network' | 'image' | 'browser' | 'updates';

const TABS: { id: SettingsTab; label: string; icon: typeof UserIcon }[] = [
  { id: 'profile', label: 'Profile & Password', icon: UserIcon },
  { id: 'models', label: 'Models', icon: Bot },
  { id: 'execution', label: 'Code Execution', icon: Cpu },
  { id: 'image', label: 'Image Generation', icon: Image },
  { id: 'media', label: 'Media Pipeline', icon: Film },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'limits', label: 'Run Limits', icon: Gauge },
  { id: 'network', label: 'Network Access', icon: Shield },
  { id: 'browser', label: 'Browser Extension', icon: Globe },
  { id: 'updates', label: 'Updates', icon: Download },
];

export function SettingsPage({ initialTab }: { initialTab?: SettingsTab } = {}) {
  const { user, setUser } = useApp();
  const [tab, setTab] = useState<SettingsTab>(initialTab || 'profile');
  const [name, setName] = useState(user?.name || '');
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const save = async (body: any, msg: string) => {
    try {
      setUser(await api.patch<User>('/me', body));
      toast(msg, 'ok');
      return true;
    } catch (e: any) {
      toast(e.message, 'error');
      return false;
    }
  };
  const s = user?.settings || {};
  const [sandbox, setSandbox] = useState<{ ok: boolean; detail: string } | null>(null);
  useEffect(() => {
    api.get<{ ok: boolean; detail: string }>('/sandbox/status').then(setSandbox).catch(() => {});
  }, []);

  return (
    <div className="h-full flex">
      {/* tab sidebar */}
      <div className="w-[220px] shrink-0 border-r border-white/[0.05] bg-ink-900/50 py-6 px-3 space-y-0.5 overflow-y-auto">
        <div className="text-[11px] uppercase tracking-[0.12em] text-ink-500 px-2.5 mb-3 font-medium">Settings</div>
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={clsx(
              'w-full flex items-center gap-2.5 h-9 px-2.5 rounded-lg text-[13px] font-medium transition text-left',
              tab === t.id ? 'bg-white/[0.07] text-ink-50' : 'text-ink-300 hover:text-ink-100 hover:bg-white/[0.03]',
            )}
          >
            <t.icon className="size-4 shrink-0" />
            {t.label}
          </button>
        ))}
      </div>

      {/* tab content */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-[640px] mx-auto px-8 py-8">
          {tab === 'profile' && (
            <div className="space-y-8">
              <Section title="Profile">
                <div className="flex items-center gap-4 mb-2">
                  <div className="size-14 rounded-full bg-gradient-to-br from-lav-300 to-lav-600 grid place-items-center text-[18px] font-semibold text-ink-950">
                    {user?.name?.[0]?.toUpperCase()}
                  </div>
                  <div>
                    <div className="text-[14px] font-medium text-ink-50">{user?.name}</div>
                    <div className="text-[12px] text-ink-400">{user?.email}</div>
                  </div>
                </div>
                <div>
                  <label className="label">Name</label>
                  <input className="field mt-1.5" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <label className="label">Email</label>
                  <input className="field mt-1.5 opacity-60" value={user?.email} disabled />
                </div>
                <Button variant="primary" onClick={() => save({ name }, 'Profile saved')}>
                  Save
                </Button>
              </Section>
              <div className="border-t border-white/[0.06]" />
              <Section title="Change Password">
                <input className="field" type="password" placeholder="Current password" value={cur} onChange={(e) => setCur(e.target.value)} />
                <input className="field" type="password" placeholder="New password (min 8 chars)" value={next} onChange={(e) => setNext(e.target.value)} />
                <Button
                  onClick={async () => {
                    if (await save({ currentPassword: cur, newPassword: next }, 'Password changed')) {
                      setCur('');
                      setNext('');
                    }
                  }}
                >
                  Change password
                </Button>
              </Section>
            </div>
          )}

          {tab === 'execution' && (
            <div className="space-y-8">
              <Section title="Code Execution" sub="In project chats, agents can install dependencies and run tests or builds in a throwaway Docker container (2 CPUs, 2 GB, time-limited) that only sees a copy of the project.">
                <div className="flex items-center gap-2 text-[13px]">
                  <span className={`size-2 rounded-full ${sandbox?.ok ? 'bg-ok' : 'bg-warn'}`} />
                  {sandbox === null ? 'Checking…' : sandbox.ok ? `Available · ${sandbox.detail}` : 'Not available — start Docker (Docker Desktop on macOS) to let agents run code.'}
                </div>
                {sandbox && !sandbox.ok && <div className="text-[11.5px] text-ink-500 font-mono">{sandbox.detail}</div>}
              </Section>
              <HostAccess />
            </div>
          )}

          {tab === 'models' && (
            <div className="space-y-8">
              <Section title="Models" sub="Agents without an explicit model use the default. The planner designs workflows from chat.">
                <div>
                  <label className="label">Default agent model</label>
                  <div className="mt-1.5">
                    <ModelPicker allowDefault={false} providerId={s.defaultModel?.providerId} model={s.defaultModel?.model} onChange={(providerId, model) => save({ settings: { defaultModel: { providerId, model } } }, 'Default model saved')} />
                  </div>
                </div>
                <div>
                  <label className="label">Chat planner model</label>
                  <div className="mt-1.5">
                    <ModelPicker providerId={s.plannerModel?.providerId} model={s.plannerModel?.model} onChange={(providerId, model) => save({ settings: { plannerModel: providerId ? { providerId, model } : null } }, 'Planner model saved')} />
                  </div>
                </div>
              </Section>
              <div className="border-t border-white/[0.06]" />
              <Section title="Fallback Models" sub="When a model runs out — plan usage limit, quota, credits, rate limit — the step switches to the first model here on another provider and carries on from where it was. Your default model is the last resort.">
                <TeamPicker value={((s as any).fallbackModels || []) as { providerId: string; model: string }[]} onChange={(v) => save({ settings: { fallbackModels: v } }, v.length ? `Fallback order: ${v.map((x) => x.model).join(' → ')}` : 'No fallback models')} />
                <div className="text-[11.5px] text-ink-500">Order matters: the first one that isn't on the exhausted provider is used.</div>
              </Section>
            </div>
          )}

          {tab === 'image' && (
            <ImageGeneration value={(s as any).imageGen || {}} onSave={(v, msg) => save({ settings: { imageGen: v } }, msg)} />
          )}

          {tab === 'media' && (
            <MediaPipeline enabled={(s as any).mediaPipeline?.enabled === true} value={(s as any).mediaPipeline || {}} onSave={(v, msg) => save({ settings: { mediaPipeline: v } }, msg)} />
          )}

          {tab === 'notifications' && (
            <Notifications appUrl={(s as any).appUrl} onAppUrl={(v) => save({ settings: { appUrl: v } }, 'Link address saved')} />
          )}

          {tab === 'limits' && (
            <Section title="Run Limits" sub="Guard rails for every run, including scheduled ones. A run that goes over is stopped and marked failed, keeping what it finished.">
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ['maxTokensPerRun', 'Tokens per run', 2000000, 10000],
                    ['maxMinutesPerRun', 'Minutes per run', 45, 1],
                    ['maxConcurrentRuns', 'Runs at once', 3, 1],
                  ] as const
                ).map(([key, label, def, min]) => (
                  <div key={key}>
                    <label className="label">{label}</label>
                    <input
                      className="field mt-1.5"
                      type="number"
                      min={min}
                      defaultValue={(s as any).limits?.[key] ?? ''}
                      placeholder={def.toLocaleString('en')}
                      onBlur={(e) => {
                        const v = e.target.value === '' ? undefined : Math.max(min, Number(e.target.value));
                        if (v === ((s as any).limits?.[key] ?? undefined)) return;
                        save({ settings: { limits: { ...((s as any).limits || {}), [key]: v } } }, `${label}: ${v ?? `default (${def.toLocaleString('en')})`}`);
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="text-[11.5px] text-ink-500">Leave a field empty for the default. Extra runs wait for a free slot instead of failing.</div>
            </Section>
          )}

          {tab === 'network' && (
            <Section title="Agent Network Access" sub="Web pages and files can carry instructions aimed at agents. By default, tools only reach public internet addresses.">
              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <span>
                  <span className="block text-[13px] text-ink-100">Allow private networks</span>
                  <span className="block text-[11.5px] text-ink-400 mt-0.5">Let tools reach localhost, 10.x / 172.16.x / 192.168.x and link-local addresses — for scanning your own internal systems.</span>
                </span>
                <Toggle checked={s.allowPrivateNetwork === true} onChange={(v) => save({ settings: { allowPrivateNetwork: v } }, v ? 'Agents can now reach private networks' : 'Private networks blocked')} />
              </label>
            </Section>
          )}

          {tab === 'browser' && (
            <BrowserExtensionSettings />
          )}

          {tab === 'updates' && (
            <Section title="Updates" sub="Check for new Synapse releases on GitHub. When a new version is available, a popup will appear every 3 days until you update or skip it.">
              <UpdateCheckButton />
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- notifications

interface ChannelOut {
  id: string;
  kind: 'slack' | 'discord' | 'telegram' | 'ntfy' | 'webhook';
  label: string;
  enabled: boolean;
  hint: string;
}
const KINDS = [
  { value: 'slack', label: 'Slack (incoming webhook)' },
  { value: 'discord', label: 'Discord (webhook)' },
  { value: 'telegram', label: 'Telegram (bot)' },
  { value: 'ntfy', label: 'ntfy (topic URL)' },
  { value: 'webhook', label: 'Webhook (JSON POST)' },
];

/** Sound + desktop notification in this browser when a run asks for approval or ends. */
function BrowserAlerts() {
  const [on, setOn] = useState(alertsOn());
  return (
    <label className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-ink-800/50 px-3 py-2.5 cursor-pointer">
      <div className="min-w-0 flex-1">
        <div className="text-[13px] text-ink-100">Sound and desktop alerts in this browser</div>
        <div className="text-[11px] text-ink-400">A chime when the run you're viewing asks for approval or finishes; a desktop notification too when the tab is in the background.</div>
      </div>
      <Button size="sm" variant="ghost" onClick={(e) => { e.preventDefault(); chime('done'); }}>Test</Button>
      <Toggle checked={on} onChange={async (v) => { await setAlerts(v); setOn(v); }} />
    </label>
  );
}

function Notifications({ appUrl, onAppUrl }: { appUrl?: string; onAppUrl: (v: string) => void }) {
  const [list, setList] = useState<ChannelOut[]>([]);
  const [form, setForm] = useState({ kind: 'slack', label: '', url: '', botToken: '', chatId: '' });
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    api.get<ChannelOut[]>('/notifications/channels').then(setList).catch(() => {});
  }, []);
  const add = async () => {
    try {
      setList(await api.post<ChannelOut[]>('/notifications/channels', form));
      setForm({ kind: form.kind, label: '', url: '', botToken: '', chatId: '' });
      toast('Channel added — send a test to check it', 'ok');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };
  const test = async (c: ChannelOut) => {
    setBusy(c.id);
    try {
      await api.post(`/notifications/channels/${c.id}/test`);
      toast(`Test sent to ${c.label}`, 'ok');
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };
  return (
    <Section title="Notifications" sub="Where scheduled runs report. Each schedule chooses when: always, failures only, or when the result changes (default). URLs and tokens are stored encrypted.">
      <BrowserAlerts />
      {list.map((c) => (
        <div key={c.id} className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-ink-800/50 px-3 py-2">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-ink-100">{c.label}</div>
            <div className="text-[11px] text-ink-400">{KINDS.find((k) => k.value === c.kind)?.label} · {c.hint}</div>
          </div>
          <Button size="sm" variant="ghost" loading={busy === c.id} onClick={() => test(c)}>
            Send test
          </Button>
          <Toggle checked={c.enabled} onChange={async (v) => setList(await api.patch<ChannelOut[]>(`/notifications/channels/${c.id}`, { enabled: v }))} />
          <button onClick={async () => setList(await api.del<ChannelOut[]>(`/notifications/channels/${c.id}`))} className="text-[11.5px] text-ink-400 hover:text-bad">
            Remove
          </button>
        </div>
      ))}
      <div className="rounded-lg border border-dashed border-white/[0.08] p-3 space-y-2">
        <div className="grid grid-cols-[200px_1fr] gap-2">
          <Select value={form.kind} onChange={(v) => setForm({ ...form, kind: v })} options={KINDS} />
          <input className="field" placeholder="Name (optional)" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
        </div>
        {form.kind === 'telegram' ? (
          <div className="grid grid-cols-2 gap-2">
            <input className="field" type="password" autoComplete="off" placeholder="Bot token (from @BotFather)" value={form.botToken} onChange={(e) => setForm({ ...form, botToken: e.target.value })} />
            <input className="field" placeholder="Chat id" value={form.chatId} onChange={(e) => setForm({ ...form, chatId: e.target.value })} />
          </div>
        ) : (
          <input className="field" type="password" autoComplete="off" placeholder={form.kind === 'ntfy' ? 'https://ntfy.sh/your-private-topic' : 'https://… webhook URL'} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
        )}
        <Button onClick={add}>Add channel</Button>
      </div>
      <div>
        <label className="label">Link address in notifications</label>
        <input className="field mt-1.5" defaultValue={appUrl || ''} placeholder={location.origin} onBlur={(e) => e.target.value !== (appUrl || '') && onAppUrl(e.target.value.trim())} />
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------- media pipeline

interface MediaStatus {
  enabled: boolean;
  allowed: boolean;
  outputDir: string;
  scriptDirs: string[];
  timeoutMinutes: number;
  scripts: string[];
  programs: Record<string, string | null>;
  outputExists: boolean;
}

function MediaPipeline({ enabled, value, onSave }: { enabled: boolean; value: { outputDir?: string; scriptDirs?: string[]; readDirs?: string[]; timeoutMinutes?: number }; onSave: (v: any, msg: string) => Promise<boolean> }) {
  const [st, setSt] = useState<MediaStatus | null>(null);
  const load = () => api.get<MediaStatus>('/media/status').then(setSt).catch(() => {});
  const refreshTools = useApp((x) => x.refreshTools);
  useEffect(() => {
    load();
  }, []);
  const update = async (patch: any, msg: string) => {
    if (await onSave({ ...value, enabled, ...patch }, msg)) {
      await load();
      refreshTools();
    }
  };
  return (
    <Section title="Media pipeline" sub="The run_media_pipeline tool: agents run allowlisted Python scripts (with uv or python3), ffmpeg/ffprobe and Playwright's browser installer on this machine, writing into an output folder. New video, audio and images show up in the Code tab. Off by default.">
      {st && !st.allowed ? (
        <div className="text-[12px] text-ink-400">This account can't run programs on this machine. The instance owner (first account) can allow it in Settings → Host access.</div>
      ) : (
        <>
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <span>
              <span className="block text-[13px] text-ink-100">Enable run_media_pipeline</span>
              <span className="block text-[11.5px] text-ink-400 mt-0.5">No shell: only the scripts in the folders below, ffmpeg/ffprobe and playwright install; paths must stay inside the output and script folders.</span>
            </span>
            <Toggle checked={enabled} onChange={(v) => update({ enabled: v }, v ? 'Media pipeline enabled — add it to an agent\u2019s tools' : 'Media pipeline disabled')} />
          </label>
          <div className="grid grid-cols-[1fr_140px] gap-3">
            <div>
              <label className="label">Output folder</label>
              <input className="field mt-1.5 font-mono" defaultValue={value.outputDir || ''} placeholder="~/Videos" onBlur={(e) => e.target.value.trim() !== (value.outputDir || '') && update({ outputDir: e.target.value.trim() || undefined }, 'Output folder saved')} />
            </div>
            <div>
              <label className="label">Timeout (minutes)</label>
              <input className="field mt-1.5" type="number" min={1} max={720} defaultValue={value.timeoutMinutes ?? ''} placeholder="120" onBlur={(e) => update({ timeoutMinutes: e.target.value ? Number(e.target.value) : undefined }, 'Timeout saved')} />
            </div>
          </div>
          <div>
            <label className="label">Script folders (one per line, *.py directly inside)</label>
            <textarea
              className="field mt-1.5 font-mono !text-[12px]"
              rows={2}
              defaultValue={(value.scriptDirs || []).join('\n')}
              placeholder="~/.claude/skills/canal-dark-cyber/scripts"
              onBlur={(e) => {
                const dirs = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean);
                if (dirs.join('\n') !== (value.scriptDirs || []).join('\n')) update({ scriptDirs: dirs.length ? dirs : undefined }, 'Script folders saved');
              }}
            />
          </div>
          <div>
            <label className="label">Read-only folders (one per line: skill config, channel rules, earlier episodes; skill folders are included)</label>
            <textarea
              className="field mt-1.5 font-mono !text-[12px]"
              rows={2}
              defaultValue={(value.readDirs || []).join('\n')}
              placeholder="~/papo-de-cyber-studio"
              onBlur={(e) => {
                const dirs = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean);
                if (dirs.join('\n') !== (value.readDirs || []).join('\n')) update({ readDirs: dirs.length ? dirs : undefined }, 'Read-only folders saved');
              }}
            />
          </div>
          {st && (
            <div className="rounded-lg border border-white/[0.06] bg-ink-800/50 px-3 py-2 text-[11.5px] space-y-1">
              <div className="text-ink-300">
                Output: <span className="font-mono text-ink-100">{st.outputDir}</span> {st.outputExists ? '' : <span className="text-ink-500">(created on first run)</span>}
              </div>
              <div className="text-ink-300">
                Scripts found: {st.scripts.length ? <span className="font-mono text-ink-100">{st.scripts.map((x) => x.split('/').pop()).join(', ')}</span> : <span className="text-warn">none in {st.scriptDirs.join(', ')}</span>}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-ink-400">
                {Object.entries(st.programs).map(([k, v]) => (
                  <span key={k} title={v || 'not found on PATH'}>
                    <span className={`inline-block size-1.5 rounded-full mr-1 ${v ? 'bg-ok' : 'bg-ink-600'}`} />
                    {k}
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- host access (owner only)

function HostAccess() {
  const [st, setSt] = useState<{ owner: boolean; mode: string; accounts: { id: string; email: string; name: string; allowed: boolean }[] } | null>(null);
  const load = () => api.get<typeof st>('/host/accounts').then(setSt).catch(() => {});
  useEffect(() => {
    load();
  }, []);
  if (!st?.owner || !st.accounts.length) return null;
  return (
    <Section title="Host access" sub="Which of the other accounts may run programs on this machine: local (stdio) MCP servers and the media pipeline. You, the owner, always can.">
      {st.mode !== 'owner' && <div className="text-[11.5px] text-warn">SYNAPSE_HOST_EXEC={st.mode} is set on the server, which overrides this list.</div>}
      {st.accounts.map((a) => (
        <label key={a.id} className="flex items-center justify-between gap-4 cursor-pointer">
          <span>
            <span className="block text-[13px] text-ink-100">{a.name}</span>
            <span className="block text-[11.5px] text-ink-400">{a.email}</span>
          </span>
          <Toggle
            checked={a.allowed}
            onChange={async (v) => {
              try {
                await api.put(`/host/accounts/${a.id}`, { allowed: v });
                await load();
                toast(v ? `${a.name} can now run programs on this machine` : `${a.name} can no longer run programs here`, 'ok');
              } catch (e: any) {
                toast(e.message, 'error');
              }
            }}
          />
        </label>
      ))}
    </Section>
  );
}

// ---------------------------------------------------------------- image generation

function ImageGeneration({ value, onSave }: { value: { off?: boolean; providerId?: string; model?: string; size?: string }; onSave: (v: any, msg: string) => Promise<boolean> }) {
  type Opts = {
    providers: { id: string; name: string; kind: string; suggested: string[] }[];
    current: { providerId: string; model: string; auto: boolean; label: string; subscription: boolean } | null;
  };
  const [opts, setOpts] = useState<Opts | null>(null);
  // '' = automatic, 'off' = switched off, otherwise a provider id.
  const [choice, setChoice] = useState(value.off ? 'off' : value.providerId || '');
  const [model, setModel] = useState(value.model || '');
  const [preview, setPreview] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const refreshTools = useApp((x) => x.refreshTools);
  const load = () => api.get<Opts>('/image/options').then(setOpts).catch(() => {});
  useEffect(() => { load(); }, []);
  const prov = opts?.providers.find((p) => p.id === choice);
  const isCodex = prov?.kind === 'cli-codex';
  const store = async (c: string, m: string) => {
    const v = c === 'off' ? { off: true } : c && m ? { providerId: c, model: m } : {};
    const msg = c === 'off' ? 'Image generation off' : c ? `Image model: ${opts?.providers.find((p) => p.id === c)?.name}` : 'Image generation: automatic';
    if (await onSave(v, msg)) {
      refreshTools();
      load();
    }
  };
  const cur = opts?.current;
  return (
    <Section title="Image generation" sub="The generate_image tool: any agent — Claude, Codex and the other CLI models included — creates images. Images are saved with the run (Code tab → Media) and, with the media pipeline on, into its output folder.">
      {opts && !opts.providers.length ? (
        <div className="text-[12px] text-ink-400">
          Connect <b>Codex CLI</b> (uses your ChatGPT plan, no key needed) or add an <b>OpenAI</b>, <b>Google Gemini</b>, <b>xAI</b>, <b>OpenRouter</b> or <b>Together</b> key under Providers.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Provider</label>
              <div className="mt-1.5">
                <Select
                  value={choice}
                  onChange={(v) => {
                    setChoice(v);
                    const m = opts?.providers.find((p) => p.id === v)?.suggested[0] || '';
                    setModel(m);
                    store(v, m);
                  }}
                  options={[
                    { value: '', label: 'Automatic' },
                    ...(opts?.providers || []).map((p) => ({ value: p.id, label: p.kind === 'cli-codex' ? `${p.name} (ChatGPT plan)` : p.name })),
                    { value: 'off', label: 'Off' },
                  ]}
                />
              </div>
            </div>
            {choice && choice !== 'off' && !isCodex && (
              <div>
                <label className="label">Model</label>
                <input className="field mt-1.5 font-mono" list="image-models" value={model} onChange={(e) => setModel(e.target.value)} onBlur={() => model !== (value.model || '') && store(choice, model.trim())} placeholder="gpt-image-1" />
                <datalist id="image-models">{prov?.suggested.map((m) => <option key={m} value={m} />)}</datalist>
              </div>
            )}
          </div>
          <div className="text-[12px] text-ink-400">
            {cur
              ? <>Agents make images with <b className="text-ink-200">{cur.label}</b>{cur.auto ? ' — picked automatically (an API image model first, else your Codex subscription)' : ''}.{cur.subscription ? ' Each image counts toward your ChatGPT plan and takes about a minute.' : ''}</>
              : choice === 'off' ? 'Image generation is off: agents do not get generate_image.' : 'No provider can make images yet.'}
          </div>
          {cur && (
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                loading={testing}
                onClick={async () => {
                  setTesting(true);
                  try {
                    setPreview((await api.post<{ preview: string }>('/image/test')).preview);
                  } catch (e: any) {
                    toast(e.message, 'error');
                  } finally {
                    setTesting(false);
                  }
                }}
              >
                Test with a sample prompt
              </Button>
              {preview && <img src={preview} alt="test" className="size-16 rounded-lg object-cover border border-white/[0.08]" />}
            </div>
          )}
        </>
      )}
    </Section>
  );
}

// ---------------------------------------------------------------- browser extension

function BrowserExtensionSettings() {
  const [downloading, setDownloading] = useState(false);
  const [status, setStatus] = useState<{ connected: boolean } | null>(null);
  const [checking, setChecking] = useState(false);

  const checkConnection = async () => {
    setChecking(true);
    try {
      const r = await api.get<{ connected: boolean }>('/browser/status');
      setStatus(r);
    } catch {
      setStatus({ connected: false });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => { checkConnection(); }, []);

  // The pairing key: only an extension that brings it may take the place of the browser agents control.
  const [key, setKey] = useState<string | null>(null);
  const [showKey, setShowKey] = useState(false);
  const [extFolder, setExtFolder] = useState('');
  useEffect(() => { api.get<{ key: string; folder?: string }>('/browser/extension-key').then((r) => { setKey(r.key); setExtFolder(r.folder || ''); }).catch(() => {}); }, []);
  const rotateKey = async () => {
    if (!confirm('Make a new pairing key? The connected extension disconnects until it gets the new key.')) return;
    const r = await api.post<{ key: string }>('/browser/extension-key/rotate');
    setKey(r.key);
    setShowKey(true);
    checkConnection();
    toast('New pairing key made', 'ok');
  };

  const serverUrl = import.meta.env.DEV ? 'ws://127.0.0.1:8787/ws/browser' : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/browser`;

  return (
    <div className="space-y-8">
      <Section title="Browser Extension" sub="The Synapse Browser Control extension lets workflow agents navigate, read, click, type and screenshot browser tabs. Compatible with Chrome and Firefox.">
        <div className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
          <span className={`size-2.5 rounded-full ${status?.connected ? 'bg-ok' : 'bg-ink-500'}`} />
          <span className="text-[13px] text-ink-100">
            {status === null ? 'Checking...' : status.connected ? 'Extension connected' : 'Extension not connected'}
          </span>
          <button onClick={checkConnection} disabled={checking} className="ml-auto text-[12px] text-ink-300 hover:text-ink-100 transition disabled:opacity-50">
            {checking ? 'Checking...' : 'Refresh'}
          </button>
        </div>
      </Section>

      <Section title="Pairing key" sub="The extension connects only with this key, so a web page can't pose as your browser. The downloaded .zip already contains it; for a folder you load by hand, paste it in the extension's popup.">
        <div className="flex items-center gap-2">
          <input readOnly value={key ? (showKey ? key : '•'.repeat(28)) : 'Loading…'} className="field font-mono text-[12px] flex-1" onFocus={(e) => showKey && e.currentTarget.select()} />
          <button onClick={() => setShowKey((v) => !v)} className="h-9 px-3 rounded-lg text-[12px] text-ink-300 hover:text-ink-50 hover:bg-white/[0.06]">{showKey ? 'Hide' : 'Show'}</button>
          <button disabled={!key} onClick={() => key && navigator.clipboard.writeText(key).then(() => toast('Pairing key copied', 'ok'))} className="h-9 px-3 rounded-lg text-[12px] text-ink-300 hover:text-ink-50 hover:bg-white/[0.06]">Copy</button>
          <button onClick={rotateKey} className="h-9 px-3 rounded-lg text-[12px] text-bad hover:bg-bad/10">New key</button>
        </div>
      </Section>

      <div className="border-t border-white/[0.06]" />

      <Section title="Download">
        <button
          disabled={downloading}
          onClick={async () => {
            setDownloading(true);
            try {
              const res = await fetch('/api/browser/extension.zip', {
                headers: auth.token ? { authorization: `Bearer ${auth.token}` } : {},
              });
              if (!res.ok) {
                const body = await res.json().catch(() => null);
                throw new Error(body?.error || `Download failed (HTTP ${res.status})`);
              }
              const blob = await res.blob();
              if (!blob.size || !blob.type.startsWith('application/zip')) throw new Error('The server did not return a ZIP file.');
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = 'synapse-browser-extension.zip';
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(a.href), 30000);
              toast('Extension download started', 'ok');
            } catch (e: any) {
              toast(e.message, 'error');
            } finally {
              setDownloading(false);
            }
          }}
          className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-lav-500 hover:bg-lav-400 text-white text-[13.5px] font-semibold shadow-lg shadow-lav-500/25 transition cursor-pointer"
        >
          <Download className="size-4" />
          {downloading ? 'Preparing download…' : 'Download Extension (.zip)'}
        </button>
        <div className="text-[11.5px] text-ink-400">Download the extension as a .zip, extract it, and load it in your browser following the steps below.</div>
      </Section>

      <div className="border-t border-white/[0.06]" />

      <Section title="Installation">
        <div className="space-y-4">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-lg bg-gradient-to-br from-blue-400 to-blue-600 grid place-items-center">
                <Monitor className="size-4 text-white" />
              </div>
              <div>
                <div className="text-[13.5px] font-medium text-ink-50">Chrome / Edge / Brave</div>
                <div className="text-[11.5px] text-ink-400">Manifest V3</div>
              </div>
            </div>
            <ol className="space-y-1.5 text-[12.5px] text-ink-200 list-decimal list-inside">
              <li>Open <span className="font-mono text-lav-200 select-all">chrome://extensions</span></li>
              <li>Enable <span className="font-medium text-ink-100">Developer mode</span> (top right)</li>
              <li>Click <span className="font-medium text-ink-100">Load unpacked</span></li>
              <li>Select Synapse's own extension folder{extFolder && <> — <span className="font-mono text-lav-200 select-all text-[11.5px]">{extFolder}</span></>}. <span className="text-ink-400">It updates itself whenever Synapse updates: no reinstall.</span></li>
              <li>Click the extension icon → Connection, paste your pairing key and connect. <span className="text-ink-400">(The .zip download also works and connects by itself, but does not update itself.)</span></li>
            </ol>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-lg bg-gradient-to-br from-orange-400 to-orange-600 grid place-items-center">
                <Globe className="size-4 text-white" />
              </div>
              <div>
                <div className="text-[13.5px] font-medium text-ink-50">Firefox</div>
                <div className="text-[11.5px] text-ink-400">Manifest V3</div>
              </div>
            </div>
            <ol className="space-y-1.5 text-[12.5px] text-ink-200 list-decimal list-inside">
              <li>Open <span className="font-mono text-lav-200 select-all">about:debugging#/runtime/this-firefox</span></li>
              <li>Click <span className="font-medium text-ink-100">Load Temporary Add-on</span></li>
              <li>Select <span className="font-mono text-lav-200">manifest.json</span> from the extracted folder</li>
              <li>The downloaded copy connects by itself; otherwise click the extension icon and paste your pairing key</li>
            </ol>
          </div>
        </div>
      </Section>

      <div className="border-t border-white/[0.06]" />

      <Section title="Usage in Workflows" sub="Once connected, any workflow agent with the browser_control tool can drive browser tabs.">
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
          <div className="text-[11.5px] font-mono text-ink-300 space-y-1">
            <div className="text-ink-500">// Available commands:</div>
            <div><span className="text-lav-300">navigate</span> <span className="text-ink-500">{'--'} open a URL in a tab</span></div>
            <div><span className="text-lav-300">read_page</span> <span className="text-ink-500">{'--'} read page content (text + HTML)</span></div>
            <div><span className="text-lav-300">click</span> <span className="text-ink-500">{'--'} click an element by CSS selector</span></div>
            <div><span className="text-lav-300">type</span> <span className="text-ink-500">{'--'} type text into an input</span></div>
            <div><span className="text-lav-300">screenshot</span> <span className="text-ink-500">{'--'} capture the visible tab</span></div>
            <div><span className="text-lav-300">execute_js</span> <span className="text-ink-500">{'--'} run JavaScript on the page</span></div>
            <div><span className="text-lav-300">find</span> <span className="text-ink-500">{'--'} search for text on the page</span></div>
          </div>
        </div>
        <div className="text-[11.5px] text-ink-500">Also works as a tab-control backend for Claude Code and OpenCode when configured to connect to this server.</div>
      </Section>
    </div>
  );
}
