import { useEffect, useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useApp } from '@/lib/store';
import type { User } from '@/lib/types';
import { PageHeader } from '@/components/Shell';
import { Button, ModelPicker, Select, Toggle, toast } from '@/components/ui';

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="panel p-5 grid grid-cols-[220px_1fr] gap-6">
      <div>
        <div className="text-[13.5px] font-medium text-ink-50">{title}</div>
        {sub && <div className="text-[12px] text-ink-400 mt-1 leading-snug">{sub}</div>}
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

export function SettingsPage() {
  const { user, setUser } = useApp();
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
    <div className="h-full overflow-auto">
      <div className="max-w-[860px] mx-auto px-8 py-9 space-y-4">
        <PageHeader title="Settings" />
        <Section title="Profile">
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
        <Section title="Code execution" sub="In project chats, agents can install dependencies and run tests or builds in a throwaway Docker container (2 CPUs, 2 GB, time-limited) that only sees a copy of the project.">
          <div className="flex items-center gap-2 text-[13px]">
            <span className={`size-2 rounded-full ${sandbox?.ok ? 'bg-ok' : 'bg-warn'}`} />
            {sandbox === null ? 'Checking…' : sandbox.ok ? `Available · ${sandbox.detail}` : 'Not available — start Docker (Docker Desktop on macOS) to let agents run code.'}
          </div>
          {sandbox && !sandbox.ok && <div className="text-[11.5px] text-ink-500 font-mono">{sandbox.detail}</div>}
        </Section>
        <Notifications appUrl={(s as any).appUrl} onAppUrl={(v) => save({ settings: { appUrl: v } }, 'Link address saved')} />
        <Section title="Run limits" sub="Guard rails for every run, including scheduled ones. A run that goes over is stopped and marked failed, keeping what it finished. Tokens count fresh input plus output; input served from a prompt cache is not counted.">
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
        <Section title="Agent network access" sub="Web pages and files can carry instructions aimed at agents. By default, tools only reach public internet addresses — never this machine, your private network or cloud metadata endpoints.">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <span>
              <span className="block text-[13px] text-ink-100">Allow private networks</span>
              <span className="block text-[11.5px] text-ink-400 mt-0.5">Let tools reach localhost, 10.x / 172.16.x / 192.168.x and link-local addresses — for scanning your own internal systems. Keep off unless you need it.</span>
            </span>
            <Toggle checked={s.allowPrivateNetwork === true} onChange={(v) => save({ settings: { allowPrivateNetwork: v } }, v ? 'Agents can now reach private networks' : 'Private networks blocked')} />
          </label>
        </Section>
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
        <Section title="Password">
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
