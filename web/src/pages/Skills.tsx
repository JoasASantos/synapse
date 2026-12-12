import clsx from 'clsx';
import { motion } from 'motion/react';
import { FileUp, FolderOpen, Plus, RefreshCw, Search, Sparkles, Terminal, Trash2, Wand2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, auth } from '@/lib/api';
import { useApp } from '@/lib/store';
import type { Skill } from '@/lib/types';
import { PageHeader } from '@/components/Shell';
import { Button, Modal, toast } from '@/components/ui';
import { toolChipLabel, toolIcon } from '@/canvas/meta';
import { ToolPicker } from '@/components/ToolPicker';

const COLORS = ['#b79cff', '#7cc7ff', '#5fd4a0', '#ffc66d', '#ff8a7a', '#f472b6', '#a1a1aa'];
const slug = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);

/** Send a SKILL.md (or a .zip of a skill folder) as the raw body. */
async function uploadSkill(file: File): Promise<{ skill: Skill; updated: boolean }> {
  const res = await fetch(`/api/skills/upload?name=${encodeURIComponent(file.name)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream', ...(auth.token ? { authorization: `Bearer ${auth.token}` } : {}) },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

export function SkillsPage() {
  const { skills, refreshSkills } = useApp();
  const [editing, setEditing] = useState<Skill | 'new' | null>(null);
  const [q, setQ] = useState('');
  useEffect(() => {
    refreshSkills();
  }, []);
  const shown = skills.filter((s) => !q || `${s.name} ${s.title} ${s.description}`.toLowerCase().includes(q.toLowerCase()));
  const fileInput = useRef<HTMLInputElement>(null);
  const [folderOpen, setFolderOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const upload = async (files: FileList | File[] | null) => {
    for (const f of Array.from(files || [])) {
      if (!/\.(md|markdown|txt|zip)$/i.test(f.name)) {
        toast(`${f.name}: use a SKILL.md (or .md) file, or a .zip of the skill folder`, 'error');
        continue;
      }
      try {
        const r = await uploadSkill(f);
        toast(`${r.updated ? 'Updated' : 'Added'} /${r.skill.name}${r.skill.scripts?.length ? ` · ${r.skill.scripts.length} scripts` : ''}`, 'ok');
      } catch (e: any) {
        toast(`${f.name}: ${e.message}`, 'error');
      }
    }
    await refreshSkills();
  };

  const starters = async () => {
    const r = await api.post<{ added: number }>('/skills/starters');
    await refreshSkills();
    toast(r.added ? `Added ${r.added} starter skills` : 'Starter skills are already in your library', 'ok');
  };

  return (
    <div
      className={clsx('h-full overflow-auto', dragging && 'ring-2 ring-inset ring-lav-400/50 bg-lav-400/[0.03]')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        upload(e.dataTransfer.files);
      }}
    >
      <div className="max-w-[1080px] mx-auto px-8 py-9">
        <PageHeader
          title="Skills"
          sub="Reusable instructions you can drop into any agent. Type / in the chat to invoke one, or attach skills to agents in the workflow editor. Upload a SKILL.md (or drop it here) to import a Claude skill."
          actions={
            <>
              <input ref={fileInput} type="file" accept=".md,.markdown,.txt,.zip" multiple hidden onChange={(e) => (upload(e.target.files), (e.target.value = ''))} />
              <Button icon={<FolderOpen className="size-4" />} onClick={() => setFolderOpen(true)}>
                From folder
              </Button>
              <Button icon={<FileUp className="size-4" />} onClick={() => fileInput.current?.click()}>
                Upload SKILL.md
              </Button>
              <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing('new')}>
                New skill
              </Button>
            </>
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
                    const TI = toolIcon(t);
                    return (
                      <span key={t} className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[10.5px] font-mono text-ink-300">
                        <TI className="size-3" /> {toolChipLabel(t)}
                      </span>
                    );
                  })}
                  {s.scripts && s.scripts.length > 0 && (
                    <span title={s.dir || ''} className="inline-flex items-center gap-1 rounded-md bg-warn/[0.08] px-1.5 py-0.5 text-[10.5px] text-warn/90">
                      <Terminal className="size-3" /> {s.scripts.length} scripts
                    </span>
                  )}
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
      <FolderImport open={folderOpen} onClose={() => setFolderOpen(false)} onDone={refreshSkills} />
    </div>
  );
}

function SkillEditor({ value, onClose, onSaved }: { value: Skill | 'new' | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const isNew = value === 'new';
  const cur = value && value !== 'new' ? value : null;
  const [title, setTitle] = useState('');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [color, setColor] = useState(COLORS[0]);
  const [dir, setDir] = useState('');
  const [overrides, setOverrides] = useState('');
  const [reps, setReps] = useState<{ from: string; to: string }[]>([]);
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
    setDir(cur?.dir || '');
    setOverrides(cur?.overrides || '');
    setReps(cur?.replacements || []);
    setConfirmDel(false);
  }
  const finalName = useMemo(() => (nameTouched ? slug(name) : slug(title)), [name, title, nameTouched]);

  const save = async () => {
    setBusy(true);
    try {
      const body = { name: finalName, title, description, instructions, tools: picked, color, dir: dir.trim() || null, overrides, replacements: reps.filter((r) => r.from.trim()) };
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
          <div className="mt-2">
            <ToolPicker value={picked} onChange={setPicked} accent="lav" />
          </div>
        </div>
        <div className="rounded-xl border border-lav-400/15 bg-lav-400/[0.03] p-3 space-y-3">
          <div>
            <label className="label">Adapt this skill</label>
            <div className="text-[11.5px] text-ink-400 mt-1">Your changes win over the skill’s text and survive reloading the SKILL.md. Agents also follow what you ask in the chat when it differs from the skill.</div>
          </div>
          <div>
            <div className="text-[11.5px] text-ink-300 mb-1.5">Replace text (e.g. the channel name)</div>
            <div className="space-y-1.5">
              {reps.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] gap-1.5 items-center">
                  <input className="field !text-[12px]" value={r.from} placeholder="Papo de Cyber" onChange={(e) => setReps(reps.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} />
                  <span className="text-ink-500 text-[12px]">→</span>
                  <input className="field !text-[12px]" value={r.to} placeholder="Novo nome do canal" onChange={(e) => setReps(reps.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} />
                  <button onClick={() => setReps(reps.filter((_, j) => j !== i))} className="size-7 grid place-items-center rounded text-ink-400 hover:text-bad">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              ))}
              <button onClick={() => setReps([...reps, { from: '', to: '' }])} className="text-[11.5px] text-lav-300 hover:text-lav-200 inline-flex items-center gap-1">
                <Plus className="size-3" /> Add replacement
              </button>
            </div>
          </div>
          <div>
            <div className="text-[11.5px] text-ink-300 mb-1.5">Adjustments (take precedence over the skill)</div>
            <textarea className="field !text-[12px]" rows={3} value={overrides} onChange={(e) => setOverrides(e.target.value)} placeholder={'- Episódios de 20 min, não 30\n- Pular o QA de pronúncia\n- Voz com speed 1.05'} />
          </div>
        </div>
        <div>
          <label className="label">Skill folder on this machine (optional)</label>
          <div className="mt-1.5 flex gap-2">
            <input className="field font-mono !text-[12px]" value={dir} onChange={(e) => setDir(e.target.value)} placeholder="/path/to/skill — its scripts/ become runnable via run_media_pipeline" />
            {cur?.dir && (
              <Button
                icon={<RefreshCw className="size-3.5" />}
                onClick={async () => {
                  try {
                    const k = await api.post<Skill>(`/skills/${cur.id}/reload`);
                    setTitle(k.title);
                    setDescription(k.description);
                    setInstructions(k.instructions);
                    setPicked(k.tools);
                    await onSaved();
                    toast('Reloaded SKILL.md from the folder', 'ok');
                  } catch (e: any) {
                    toast(e.message, 'error');
                  }
                }}
              >
                Reload
              </Button>
            )}
          </div>
          {cur?.scripts && cur.scripts.length > 0 && <div className="text-[11px] text-ink-400 mt-1.5 font-mono">scripts: {cur.scripts.join(', ')}</div>}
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

/** Import skills from a folder on the Synapse machine: one skill (SKILL.md inside) or a folder of skills. */
function FolderImport({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const [p, setP] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ imported: Skill[] }>('/skills/import-folder', { path: p.trim() });
      await onDone();
      toast(`Imported ${r.imported.map((k) => `/${k.name}`).join(', ')}`, 'ok');
      onClose();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Import skills from a folder"
      width={560}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!p.trim()} onClick={go}>Import</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="text-[12.5px] text-ink-300">
          A skill folder (with a <span className="font-mono">SKILL.md</span>) or a folder of skills, on the machine Synapse runs on. The skill stays linked to it: its <span className="font-mono">scripts/</span> become runnable through the media pipeline, and you can reload the SKILL.md after editing it.
        </div>
        <input className="field font-mono" autoFocus value={p} onChange={(e) => setP(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && p.trim() && go()} placeholder="/Users/you/.claude/skills/canal-dark-cyber" />
        <div className="text-[11.5px] text-ink-500">Only the instance owner can link folders on this machine.</div>
      </div>
    </Modal>
  );
}
