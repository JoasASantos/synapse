import { useState, type ReactNode } from 'react';
import { api } from '@/lib/api';
import { useApp } from '@/lib/store';
import type { User } from '@/lib/types';
import { PageHeader } from '@/components/Shell';
import { Button, ModelPicker, toast } from '@/components/ui';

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
