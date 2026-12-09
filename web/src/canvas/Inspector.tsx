import clsx from 'clsx';
import { Copy, Plus, Trash2, Users, X, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { useApp } from '@/lib/store';
import type { GraphNode } from '@/lib/types';
import { IconButton, ModelPicker, Segmented, Select, Toggle, toast } from '@/components/ui';
import { NODE_META, TOOL_ICONS, newWorker } from './meta';
import { ScheduleEditor } from '@/components/ScheduleEditor';

function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label className="label">{label}</label>
        {hint && <span className="text-[10.5px] text-ink-400">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export function Inspector({
  node,
  workflowId,
  webhookToken,
  onChange,
  onDelete,
  onDuplicate,
  onClose,
}: {
  node: GraphNode;
  workflowId: string;
  webhookToken?: string;
  onChange: (patch: Record<string, any>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onClose: () => void;
}) {
  const d = node.data;
  const meta = NODE_META[node.type];
  const tools = useApp((s) => s.tools);
  const skills = useApp((s) => s.skills);
  const set = (k: string) => (e: { target: { value: string } }) => onChange({ [k]: e.target.value });

  return (
    <div className="h-full flex flex-col">
      <div className="h-12 shrink-0 flex items-center gap-2 px-4 border-b border-white/[0.06]">
        <span className="size-6 rounded-md grid place-items-center" style={{ background: meta.color + '22' }}>
          <meta.icon className="size-3.5" style={{ color: meta.color }} />
        </span>
        <span className="text-[13px] font-medium text-ink-50">{meta.label}</span>
        <div className="ml-auto flex">
          <IconButton title="Duplicate" onClick={onDuplicate}>
            <Copy className="size-3.5" />
          </IconButton>
          <IconButton title="Delete" onClick={onDelete} className="hover:!text-bad">
            <Trash2 className="size-3.5" />
          </IconButton>
          <IconButton onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
      </div>
      <div className="flex-1 overflow-auto p-4 space-y-5">
        <Field label="Step label">
          <input className="field" value={d.label || ''} onChange={set('label')} />
        </Field>

        {node.type === 'trigger' && (
          <>
            <Field label="Mode">
              <Segmented
                value={d.mode || 'manual'}
                onChange={(v) => onChange({ mode: v })}
                options={[
                  { value: 'manual', label: 'Manual' },
                  { value: 'schedule', label: 'Schedule' },
                  { value: 'webhook', label: 'Webhook' },
                ]}
              />
            </Field>
            {d.mode === 'schedule' && (
              <div className="space-y-3 rounded-xl border border-white/[0.06] p-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] text-ink-200">Enabled</span>
                  <Toggle checked={d.enabled !== false} onChange={(v) => onChange({ enabled: v })} />
                </div>
                <ScheduleEditor value={d.schedule} onChange={(schedule) => onChange({ schedule })} />
                <div className="text-[11px] text-ink-500">Local time on the Synapse server. All scheduled tasks are listed under Schedules.</div>
              </div>
            )}
            {d.mode === 'webhook' && (
              <Field label="Webhook URL">
                <div className="flex gap-1.5">
                  <input readOnly className="field font-mono !text-[11px]" value={`${location.origin}/api/hooks/${workflowId}/${webhookToken}`} />
                  <IconButton
                    onClick={() => {
                      navigator.clipboard.writeText(`curl -X POST ${location.origin}/api/hooks/${workflowId}/${webhookToken} -H 'content-type: application/json' -d '{"input":"hello"}'`);
                      toast('curl command copied', 'ok');
                    }}
                  >
                    <Copy className="size-3.5" />
                  </IconButton>
                </div>
              </Field>
            )}
            <Field label="Default input" hint="available as {{input}}">
              <textarea className="field" rows={4} value={d.input || ''} onChange={set('input')} placeholder="e.g. a domain, a topic, a product brief…" />
            </Field>
          </>
        )}

        {node.type === 'agent' && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Agent name">
                <input className="field" value={d.agentName || ''} onChange={set('agentName')} />
              </Field>
              <Field label="Model">
                <ModelPicker providerId={d.providerId} model={d.model} onChange={(providerId, model) => onChange({ providerId, model })} />
              </Field>
            </div>
            <Field label="Instruction" hint="{{input}} · {{node-label}}">
              <textarea className="field" rows={6} value={d.instruction || ''} onChange={set('instruction')} placeholder="What should this agent accomplish? Upstream outputs are passed in automatically." />
            </Field>
            <Field label="System prompt" hint="optional persona / rules">
              <textarea className="field" rows={3} value={d.systemPrompt || ''} onChange={set('systemPrompt')} placeholder="You are a meticulous analyst who always cites sources…" />
            </Field>
            <Field label="Output format">
              <Segmented
                value={d.outputFormat || 'markdown'}
                onChange={(v) => onChange({ outputFormat: v })}
                options={[
                  { value: 'markdown', label: 'Markdown' },
                  { value: 'html', label: 'HTML / Web' },
                  { value: 'json', label: 'JSON' },
                  { value: 'code', label: 'Code' },
                ]}
              />
              {d.outputFormat === 'html' && <div className="text-[11px] text-lav-300/90 mt-1.5">Renders live in the embedded browser while it streams.</div>}
            </Field>

            <Field label="Tools" hint={`${(d.tools || []).length} enabled`}>
              <div className="grid grid-cols-2 gap-1.5">
                {tools.map((t) => {
                  const on = (d.tools || []).includes(t.name);
                  const TI = TOOL_ICONS[t.name];
                  return (
                    <button
                      key={t.name}
                      title={t.description}
                      onClick={() => onChange({ tools: on ? d.tools.filter((x: string) => x !== t.name) : [...(d.tools || []), t.name] })}
                      className={clsx('flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[12px] text-left transition', on ? 'border-cyan-400/30 bg-cyan-400/[0.07] text-cyan-100' : 'border-white/[0.06] text-ink-300 hover:text-ink-100')}
                    >
                      {TI && <TI className="size-3.5 shrink-0" />}
                      <span className="truncate">{t.label}</span>
                      {t.category === 'security' && <span className="ml-auto text-[9px] uppercase text-ink-400">sec</span>}
                    </button>
                  );
                })}
              </div>
            </Field>

            <Field label="Skills" hint={skills.length ? `${(d.skills || []).length} attached` : undefined}>
              {skills.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {skills.map((k) => {
                    const on = (d.skills || []).includes(k.name);
                    return (
                      <button
                        key={k.id}
                        title={k.description}
                        onClick={() => onChange({ skills: on ? d.skills.filter((x: string) => x !== k.name) : [...(d.skills || []), k.name] })}
                        className={clsx('inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11.5px] font-mono transition', on ? 'text-ink-50' : 'border-white/[0.06] text-ink-300 hover:text-ink-100')}
                        style={on ? { borderColor: k.color + '66', background: k.color + '18' } : undefined}
                      >
                        <Sparkles className="size-3" style={{ color: k.color }} /> /{k.name}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <a href="/skills" className="text-[11.5px] text-lav-300 hover:text-lav-200">Create skills in the library →</a>
              )}
            </Field>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="label flex items-center gap-1.5">
                  <Users className="size-3" /> Workers
                </label>
                <div className="flex items-center gap-2">
                  {(d.workers || []).length > 1 && (
                    <Segmented
                      value={d.workerStrategy || 'parallel'}
                      onChange={(v) => onChange({ workerStrategy: v })}
                      options={[
                        { value: 'parallel', label: 'Parallel' },
                        { value: 'sequential', label: 'Sequential' },
                      ]}
                    />
                  )}
                  <IconButton onClick={() => onChange({ workers: [...(d.workers || []), newWorker()] })} title="Add worker">
                    <Plus className="size-4" />
                  </IconButton>
                </div>
              </div>
              <div className="text-[11.5px] text-ink-400 -mt-1">Workers are sub-agents that tackle parts of the task in parallel; this agent then synthesises their reports.</div>
              {(d.workers || []).map((w: any, i: number) => {
                const upd = (p: any) => onChange({ workers: d.workers.map((x: any, j: number) => (j === i ? { ...x, ...p } : x)) });
                return (
                  <div key={w.id} className="rounded-xl border border-white/[0.06] bg-ink-800/60 p-2.5 space-y-2">
                    <div className="flex gap-1.5">
                      <input className="field !py-1.5" value={w.name} onChange={(e) => upd({ name: e.target.value })} placeholder="Worker name" />
                      <IconButton onClick={() => onChange({ workers: d.workers.filter((_: any, j: number) => j !== i) })}>
                        <X className="size-3.5" />
                      </IconButton>
                    </div>
                    <textarea className="field" rows={2} value={w.instruction} onChange={(e) => upd({ instruction: e.target.value })} placeholder="Sub-task for this worker" />
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-ink-400 shrink-0">Model</span>
                      <ModelPicker providerId={w.providerId} model={w.model} onChange={(providerId, model) => upd({ providerId, model })} className="!py-1.5" />
                    </div>
                  </div>
                );
              })}
            </div>

            <details className="rounded-xl border border-white/[0.06] p-3">
              <summary className="text-[12px] text-ink-300 cursor-pointer">Advanced</summary>
              <div className="grid grid-cols-3 gap-2 mt-3">
                <Field label="Temperature">
                  <input className="field" type="number" step="0.1" min={0} max={2} value={d.temperature ?? ''} onChange={set('temperature')} placeholder="auto" />
                </Field>
                <Field label="Max steps">
                  <input className="field" type="number" min={1} max={20} value={d.maxSteps ?? ''} onChange={set('maxSteps')} placeholder="8" />
                </Field>
                <Field label="Max tokens">
                  <input className="field" type="number" min={256} value={d.maxTokens ?? ''} onChange={set('maxTokens')} placeholder="auto" />
                </Field>
              </div>
              <div className="text-[11px] text-ink-400 mt-2">Temperature is ignored by models that don't support it.</div>
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2.5 mt-4 pt-3 border-t border-white/[0.05]">
                <div>
                  <div className="text-[12px] text-ink-200">Retries on failure</div>
                  <div className="text-[11px] text-ink-400">Another attempt after 5s, then 20s, for errors that may not repeat.</div>
                </div>
                <input className="field !w-16" type="number" min={0} max={3} value={d.retries ?? ''} onChange={set('retries')} placeholder="2" />
                <div>
                  <div className="text-[12px] text-ink-200">Continue on error</div>
                  <div className="text-[11px] text-ink-400">If this step still fails, the next steps run anyway and are told it failed.</div>
                </div>
                <Toggle checked={!!d.continueOnError} onChange={(v) => onChange({ continueOnError: v })} />
              </div>
            </details>
          </>
        )}

        {node.type === 'tool' && (
          <>
            <Field label="Tool">
              <Select value={d.tool} onChange={(v) => onChange({ tool: v, params: {} })} options={tools.map((t) => ({ value: t.name, label: t.label }))} />
            </Field>
            <div className="text-[11.5px] text-ink-400 -mt-2">{tools.find((t) => t.name === d.tool)?.description}</div>
            {Object.entries(tools.find((t) => t.name === d.tool)?.parameters.properties || {}).map(([k, p]) => (
              <Field key={k} label={k} hint={tools.find((t) => t.name === d.tool)?.parameters.required?.includes(k) ? 'required' : p.type}>
                <input
                  className="field font-mono !text-[12px]"
                  value={typeof d.params?.[k] === 'string' ? d.params[k] : d.params?.[k] !== undefined ? JSON.stringify(d.params[k]) : ''}
                  onChange={(e) => {
                    let v: any = e.target.value;
                    if (p.type === 'object' || p.type === 'array') {
                      try {
                        v = JSON.parse(v);
                      } catch {
                        /* keep string */
                      }
                    }
                    onChange({ params: { ...d.params, [k]: v } });
                  }}
                  placeholder={p.description || '{{input}}'}
                />
              </Field>
            ))}
            {['port_scan', 'subdomain_enum', 'tls_inspect', 'security_headers', 'dns_lookup'].includes(d.tool) && (
              <div className="text-[11.5px] text-warn/90 bg-warn/[0.06] border border-warn/15 rounded-lg px-3 py-2">Only run security tools against systems you own or are authorised to test.</div>
            )}
          </>
        )}

        {node.type === 'condition' && (
          <>
            <Field label="Mode">
              <Segmented
                value={d.mode || 'llm'}
                onChange={(v) => onChange({ mode: v })}
                options={[
                  { value: 'llm', label: 'LLM judge' },
                  { value: 'contains', label: 'Contains' },
                  { value: 'regex', label: 'Regex' },
                ]}
              />
            </Field>
            <Field label={d.mode === 'llm' || !d.mode ? 'Yes/no question' : d.mode === 'regex' ? 'Pattern' : 'Text'}>
              <textarea className="field" rows={3} value={d.value || ''} onChange={set('value')} />
            </Field>
            {(d.mode || 'llm') === 'llm' && (
              <Field label="Judge model">
                <ModelPicker providerId={d.providerId} model={d.model} onChange={(providerId, model) => onChange({ providerId, model })} />
              </Field>
            )}
            <div className="text-[11.5px] text-ink-400">Connect the ✓ handle for the true path and ✕ for the false path.</div>
          </>
        )}

        {node.type === 'approval' && (
          <Field label="Question for the reviewer">
            <textarea className="field" rows={3} value={d.question || ''} onChange={set('question')} />
          </Field>
        )}

        {node.type === 'output' && (
          <>
            <Field label="Kind">
              <Select
                value={d.kind || 'notification'}
                onChange={(v) => onChange({ kind: v })}
                options={[
                  { value: 'notification', label: 'Notification' },
                  { value: 'report', label: 'Report' },
                  { value: 'preview', label: 'Web preview' },
                  { value: 'webhook', label: 'Webhook (POST JSON)' },
                ]}
              />
            </Field>
            <Field label="Title">
              <input className="field" value={d.title || ''} onChange={set('title')} />
            </Field>
            {d.kind === 'webhook' && (
              <Field label="Webhook URL" hint="Slack, Discord, Teams, your API…">
                <input className="field font-mono !text-[12px]" value={d.webhookUrl || ''} onChange={set('webhookUrl')} placeholder="https://hooks.slack.com/…" />
              </Field>
            )}
          </>
        )}
      </div>
    </div>
  );
}
