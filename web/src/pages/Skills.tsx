import clsx from 'clsx';
import { motion } from 'motion/react';
import { Plus, Search, Sparkles, Trash2, Wrench, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { useApp } from '@/lib/store';
import type { Skill } from '@/lib/types';
import { PageHeader } from '@/components/Shell';
import { Button, Modal, toast } from '@/components/ui';
import { TOOL_ICONS } from '@/canvas/meta';

const COLORS = ['#b79cff', '#7cc7ff', '#5fd4a0', '#ffc66d', '#ff8a7a', '#f472b6', '#a1a1aa'];
const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);

export function SkillsPage() {
  const { skills, refreshSkills } = useApp();
  const [editing, setEditing] = useState<Skill | 'new' | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    refreshSkills();
  }, []);
  const shown = skills.filter((s) => !q || `${s.name} ${s.title} ${s.description}`.toLowerCase().includes(q.toLowerCase()));

  const starters = async () => {
    const r = await api.post<{ added: number }>('/skills/starters');
    await refreshSkills();
    toast(r.added ? `Added ${r.added} starter skills` : 'Starter skills are already in your library', 'ok');
  };

  return (
    <div className="h-full overflow-auto">
      <div className="max-w-[1080px] mx-auto px-8 py-9">
        <PageHeader
          title="Skills"
          sub="Reusable instructions you can drop into any agent. Type / in the chat to invoke one, or attach skills to agents in the workflow editor."
          actions={
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
              New skill
            </Button>
          }
        />
        {skills.length > 0 && (
          <div className="flex items-center gap-2 field !py-0 mb-5 max-w-[360px]">
            <Search className="size-3.5 text-ink-400" />
            <input className="bg-transparent outline-none flex-1 py-2" placeholder="Search skills" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}

        {!skills.length ? (
          <div className="panel p-10 text-center">
            <div className="size-12 rounded-2xl bg-lav-400/10 grid place-items-center mx-auto mb-4">
              <Sparkles className="size-5 text-lav-300" />
            </div>
            <div className="text-[15px] text-ink-50 font-medium">Build your skill library</div>
            <div className="text-[13px] text-ink-300 mt-1.5 max-w-[460px] mx-auto">
              A skill is a named set of instructions — a brand voice, an audit checklist, a report format — that any agent can apply. Write it once, reuse it everywhere with <span className="font-mono text-lav-300">/name</span>.
            </div>
            <div className="mt-5 flex justify-center gap-2">
              <Button onClick={starters} icon={<Wand2 className="size-3.5" />}>
                Add 5 starter skills
              </Button>
              <Button variant="primary" onClick={() => setEditing('new')} icon={<Plus className="size-3.5" />}>
                Create a skill
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {shown.map((s, i) => (
              <motion.button
                key={s.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                onClick={() => setEditing(s)}
                className="group relative text-left rounded-2xl border border-white/[0.06] bg-ink-850 hover:bg-ink-800 hover:border-white/[0.12] p-4 transition overflow-hidden flex flex-col"
              >
                <div className="pointer-events-none absolute -right-8 -top-8 size-24 rounded-full blur-2xl opacity-20 group-hover:opacity-35 transition" style={{ background: s.color }} />
                <div className="flex items-center gap-2.5">
                  <span className="size-8 rounded-lg grid place-items-center" style={{ background: s.color + '1f' }}>
                    <Sparkles className="size-4" style={{ color: s.color }} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-medium text-ink-50 truncate">{s.title}</div>
                    <div className="font-mono text-[11.5px] truncate" style={{ color: s.color }}>
                      /{s.name}
                    </div>
                  </div>
                </div>
                <div className="text-[12px] text-ink-300 mt-3 leading-snug line-clamp-2 min-h-[34px]">{s.description || s.instructions}</div>
                <div className="mt-3 flex items-center gap-1.5 flex-wrap">
                  {s.tools.map((t) => {
                    const TI = TOOL_ICONS[t] || Wrench;
                    return (
                      <span key={t} className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[10.5px] font-mono text-ink-300">
                        <TI className="size-3" /> {t}
                      </span>
                    );
                  })}
                  <span className="ml-auto text-[10.5px] text-ink-400">{s.uses ? `used ${s.uses}×` : 'not used yet'}</span>
                </div>
              </motion.button>
            ))}
            <button onClick={() => setEditing('new')} className="rounded-2xl border border-dashed border-white/[0.08] hover:border-lav-400/40 hover:bg-lav-400/[0.03] p-4 text-[13px] text-ink-300 hover:text-ink-50 grid place-items-center min-h-[150px] transition">
              <span className="inline-flex items-center gap-2">
                <Plus className="size-4" /> New skill
              </span>
            </button>
          </div>
        )}
      </div>
      <SkillEditor value={editing} onClose={() => setEditing(null)} onSaved={refreshSkills} />
    </div>
  );
}

function SkillEditor({ value, onClose, onSaved }: { value: Skill | 'new' | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const tools = useApp((s) => s.tools);
  const isNew = value === 'new';
  const cur = value && value !== 'new' ? value : null;
  const [title, setTitle] = useState('');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [color, setColor] = useState(COLORS[0]);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const key = value === 'new' ? 'new' : value?.id;
  const [lastKey, setLastKey] = useState<string | undefined>();
  if (key !== lastKey) {
    setLastKey(key);
    setTitle(cur?.title || '');
    setName(cur?.name || '');
    setNameTouched(!!cur);
    setDescription(cur?.description || '');
    setInstructions(cur?.instructions || '');
    setPicked(cur?.tools || []);
    setColor(cur?.color || COLORS[Math.floor(Math.random() * COLORS.length)]);
    setConfirmDel(false);
  }
  const finalName = useMemo(() => (nameTouched ? slug(name) : slug(title)), [name, title, nameTouched]);

  const save = async () => {
    setBusy(true);
    try {
      const body = { name: finalName, title, description, instructions, tools: picked, color };
      if (isNew) await api.post('/skills', body);
      else await api.put(`/skills/${cur!.id}`, body);
      await onSaved();
      toast(`Saved /${finalName}`, 'ok');
      onClose();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    await api.del(`/skills/${cur!.id}`);
    await onSaved();
    onClose();
  };

  return (
    <Modal
      open={!!value}
      onClose={onClose}
      title={isNew ? 'New skill' : `Edit /${cur?.name}`}
      width={680}
      footer={
        <>
          {!isNew &&
            (confirmDel ? (
              <Button variant="danger" className="mr-auto" onClick={remove}>
                Delete /{cur?.name}
              </Button>
            ) : (
              <Button variant="ghost" className="mr-auto !text-ink-400 hover:!text-bad" icon={<Trash2 className="size-3.5" />} onClick={() => setConfirmDel(true)}>
                Delete
              </Button>
            ))}
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!title.trim() || !finalName}>
            {isNew ? 'Create skill' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-[1fr_200px] gap-3">
          <div>
            <label className="label">Title</label>
            <input autoFocus className="field mt-1.5" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Brand voice" />
          </div>
          <div>
            <label className="label">Command</label>
            <div className="field mt-1.5 !flex items-center gap-0.5 font-mono !text-[12.5px]">
              <span className="text-lav-300">/</span>
              <input
                className="bg-transparent outline-none flex-1 min-w-0"
                value={nameTouched ? name : finalName}
                onChange={(e) => {
                  setNameTouched(true);
                  setName(e.target.value);
                }}
                placeholder="brand-voice"
              />
            </div>
          </div>
        </div>
        <div>
          <label className="label">Description <span className="normal-case tracking-normal text-ink-400">(shown in the / menu and to the planner)</span></label>
          <input className="field mt-1.5" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="One line: what this skill makes an agent do" />
        </div>
        <div>
          <label className="label">Instructions <span className="normal-case tracking-normal text-ink-400">(added to the system prompt of every agent using this skill — Markdown)</span></label>
          <textarea
            className="field mt-1.5 font-mono !text-[12.5px] leading-relaxed"
            rows={10}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={'- Write in a warm, confident voice\n- Lead with the benefit\n- Output a table: Issue | Impact | Fix'}
          />
        </div>
        <div>
          <label className="label">Tools this skill enables</label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {tools.map((t) => {
              const TI = TOOL_ICONS[t.name] || Wrench;
              const on = picked.includes(t.name);
              return (
                <button
                  key={t.name}
                  title={t.description}
                  onClick={() => setPicked(on ? picked.filter((x) => x !== t.name) : [...picked, t.name])}
                  className={clsx('inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11.5px] transition', on ? 'border-lav-400/50 bg-lav-400/10 text-ink-50' : 'border-white/[0.07] text-ink-300 hover:text-ink-100')}
                >
                  <TI className="size-3" /> {t.label}
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <label className="label">Color</label>
          <div className="mt-2 flex gap-2">
            {COLORS.map((c) => (
              <button key={c} onClick={() => setColor(c)} className={clsx('size-6 rounded-full ring-offset-2 ring-offset-ink-850', color === c && 'ring-2 ring-white/70')} style={{ background: c }} />
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
