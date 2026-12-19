import Anthropic from '@anthropic-ai/sdk';
import type { ChatMessage, ModelInfo, ProviderRecord, ToolCall, ToolDef, Usage } from '../types.ts';
import { presetOf } from './catalog.ts';
import { demoStream, DEMO_MODELS } from './demo.ts';
import { cliListModels, cliStream } from './cli.ts';

export interface StreamOptions {
  model: string;
  system?: string;
  messages: ChatMessage[];
  tools?: ToolDef[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
  /** CLI providers: folder to run the CLI in (patch runs put a copy of the project there). */
  cwd?: string;
  /** CLI providers: let the CLI read and edit files in `cwd` with its own (confined) tools. */
  nativeFiles?: boolean;
  /** CLI providers: full machine access (/permissions): the CLI's own shell and tools, no sandbox, any folder. */
  fullAccess?: boolean;
  /** How hard the model works (thinking/reasoning depth), where the provider supports it. */
  effort?: Effort;
  /** CLIs with their own MCP client (Claude Code): the servers to load and the tools allowed. */
  mcp?: { config: any; allowedTools: string[] };
  /** True while a tool the CLI called through Synapse's bridge is running: the CLI is waiting, not stuck. */
  busy?: () => boolean;
}

export interface StreamResult {
  text: string;
  toolCalls: ToolCall[];
  usage: Usage;
  raw?: unknown;
  stopReason?: string;
}

export const estimateTokens = (s: string) => Math.max(1, Math.ceil(s.length / 4));

export async function streamChat(p: ProviderRecord, o: StreamOptions): Promise<StreamResult> {
  const proto = presetOf(p.kind).protocol;
  if (proto === 'demo') return demoStream(o);
  if (proto === 'cli') return cliStream(p, o);
  if (proto === 'anthropic') return anthropicStream(p, o);
  if (proto === 'google') return googleStream(p, o);
  return openaiStream(p, o);
}

export async function listModels(p: ProviderRecord): Promise<ModelInfo[]> {
  const proto = presetOf(p.kind).protocol;
  if (proto === 'demo') return DEMO_MODELS;
  if (proto === 'cli') return cliListModels(p);
  if (proto === 'anthropic') {
    const client = anthropicClient(p);
    const out: ModelInfo[] = [];
    for await (const m of client.models.list({ limit: 100 })) {
      const mm = m as any;
      out.push({ id: m.id, name: m.display_name || m.id, contextWindow: mm.max_input_tokens, maxOutput: mm.max_tokens });
    }
    return out;
  }
  if (proto === 'google') {
    const res = await fetch(`${trim(p.baseUrl)}/models?pageSize=1000`, { headers: { 'x-goog-api-key': p.apiKey, ...p.headers } });
    if (!res.ok) throw new Error(await errorText(res));
    const j: any = await res.json();
    return (j.models || [])
      .filter((m: any) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m: any) => ({
        id: String(m.name).replace(/^models\//, ''),
        name: m.displayName || m.name,
        contextWindow: m.inputTokenLimit,
        maxOutput: m.outputTokenLimit,
      }));
  }
  const res = await fetch(`${trim(p.baseUrl)}/models`, { headers: openaiHeaders(p) });
  if (!res.ok) throw new Error(await errorText(res));
  const j: any = await res.json();
  const list: any[] = Array.isArray(j) ? j : j.data || j.models || [];
  const skip = /(embed|whisper|tts|dall-e|moderation|transcribe|davinci|babbage|image|audio|realtime|search-preview|computer-use)/i;
  return list
    .map((m) => ({
      id: m.id || m.name,
      name: m.name || m.display_name || m.id,
      contextWindow: m.context_length || m.context_window || undefined,
      maxOutput: m.top_provider?.max_completion_tokens || undefined,
    }))
    .filter((m) => m.id && !(p.kind === 'openai' && skip.test(m.id)))
    .sort((a, b) => a.id.localeCompare(b.id));
}

// ---------------------------------------------------------------- helpers

const trim = (u: string) => u.replace(/\/+$/, '');

async function errorText(res: Response): Promise<string> {
  const t = await res.text().catch(() => '');
  try {
    const j = JSON.parse(t);
    const msg = j.error?.message || j.message || j.error || t;
    return `${res.status} ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`;
  } catch {
    return `${res.status} ${t.slice(0, 400) || res.statusText}`;
  }
}

/** Yields the `data:` payloads of a server-sent-events body. */
async function* sse(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, '');
      buf = buf.slice(i + 1);
      if (line.startsWith('data:')) yield line.slice(5).trimStart();
    }
  }
  if (buf.startsWith('data:')) yield buf.slice(5).trimStart();
}

function safeJson(s: string): Record<string, any> {
  if (!s) return {};
  try {
    const v = JSON.parse(s);
    return v && typeof v === 'object' ? v : { value: v };
  } catch {
    return { __invalid_json: s };
  }
}

// ---------------------------------------------------------------- OpenAI-compatible

function openaiHeaders(p: ProviderRecord): Record<string, string> {
  const h: Record<string, string> = { 'content-type': 'application/json', ...p.headers };
  if (p.apiKey) {
    if (p.kind === 'azure') h['api-key'] = p.apiKey;
    else h.authorization = `Bearer ${p.apiKey}`;
  }
  if (p.kind === 'openrouter') {
    h['HTTP-Referer'] = h['HTTP-Referer'] || 'http://localhost';
    h['X-Title'] = h['X-Title'] || 'Synapse';
  }
  return h;
}

function toOpenAIMessages(system: string | undefined, msgs: ChatMessage[]) {
  const out: any[] = [];
  if (system) out.push({ role: 'system', content: system });
  for (const m of msgs) {
    if (m.role === 'tool') out.push({ role: 'tool', tool_call_id: m.toolCallId, content: m.content });
    else if (m.role === 'assistant' && m.toolCalls?.length)
      out.push({
        role: 'assistant',
        content: m.content || null,
        tool_calls: m.toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } })),
      });
    else out.push({ role: m.role, content: m.content });
  }
  return out;
}

export type Effort = 'low' | 'medium' | 'high';
export const EFFORTS: Effort[] = ['low', 'medium', 'high'];
/** Claude models that take output_config.effort (Messages API). */
const CLAUDE_EFFORT = /^claude-(fable-5|mythos|opus-5|opus-4-[5-8]|sonnet-5|sonnet-4-6|haiku-5-5)/i;

async function openaiStream(p: ProviderRecord, o: StreamOptions): Promise<StreamResult> {
  const reasoning = /^(o\d|gpt-5|gpt-6)/i.test(o.model) && p.kind === 'openai';
  const body: Record<string, any> = {
    model: o.model,
    messages: toOpenAIMessages(o.system, o.messages),
    stream: true,
    stream_options: { include_usage: true },
  };
  if (o.tools?.length)
    body.tools = o.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  if (!reasoning && o.temperature !== undefined) body.temperature = o.temperature;
  if (o.maxTokens) body[reasoning ? 'max_completion_tokens' : 'max_tokens'] = o.maxTokens;
  if (o.effort && reasoning) body.reasoning_effort = o.effort;
  else if (o.effort && p.kind === 'openrouter') body.reasoning = { effort: o.effort };

  // Providers disagree on optional params: retry with the offending one removed.
  let res: Response | undefined;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await fetch(`${trim(p.baseUrl)}/chat/completions`, {
      method: 'POST',
      headers: openaiHeaders(p),
      body: JSON.stringify(body),
      signal: o.signal,
    });
    if (res.ok) break;
    const err = await errorText(res);
    if (res.status !== 400 && res.status !== 422) throw new Error(err);
    if (/stream_options/i.test(err) && body.stream_options) delete body.stream_options;
    else if (/reasoning/i.test(err) && (body.reasoning_effort || body.reasoning)) {
      delete body.reasoning_effort;
      delete body.reasoning;
    }
    else if (/temperature/i.test(err) && 'temperature' in body) delete body.temperature;
    else if (/max_tokens/i.test(err) && body.max_tokens) {
      body.max_completion_tokens = body.max_tokens;
      delete body.max_tokens;
    } else if (/max_completion_tokens/i.test(err) && body.max_completion_tokens) delete body.max_completion_tokens;
    else throw new Error(err);
  }
  if (!res?.ok || !res.body) throw new Error('No response body');

  let text = '';
  const calls = new Map<number, { id: string; name: string; args: string }>();
  let usage: Usage | null = null;
  let stopReason: string | undefined;
  for await (const data of sse(res.body)) {
    if (data === '[DONE]') break;
    let chunk: any;
    try {
      chunk = JSON.parse(data);
    } catch {
      continue;
    }
    if (chunk.error) throw new Error(chunk.error.message || JSON.stringify(chunk.error));
    if (chunk.usage) usage = { input: chunk.usage.prompt_tokens ?? 0, output: chunk.usage.completion_tokens ?? 0 };
    const choice = chunk.choices?.[0];
    if (!choice) continue;
    const d = choice.delta || {};
    if (typeof d.content === 'string' && d.content) {
      text += d.content;
      o.onDelta?.(d.content);
    }
    for (const tc of d.tool_calls || []) {
      const idx = tc.index ?? 0;
      const cur = calls.get(idx) || { id: '', name: '', args: '' };
      if (tc.id) cur.id = tc.id;
      if (tc.function?.name) cur.name += tc.function.name;
      if (tc.function?.arguments) cur.args += tc.function.arguments;
      calls.set(idx, cur);
    }
    if (choice.finish_reason) stopReason = choice.finish_reason;
  }
  const toolCalls = [...calls.values()].map((c, i) => ({ id: c.id || `call_${i}`, name: c.name, args: safeJson(c.args) }));
  return {
    text,
    toolCalls,
    usage: usage ?? { input: estimateTokens(JSON.stringify(body.messages)), output: estimateTokens(text) },
    stopReason,
  };
}

// ---------------------------------------------------------------- Anthropic (official SDK)

function anthropicClient(p: ProviderRecord) {
  return new Anthropic({
    apiKey: p.apiKey || 'none',
    baseURL: p.baseUrl ? trim(p.baseUrl) : undefined,
    defaultHeaders: p.headers,
  });
}

function toAnthropicMessages(msgs: ChatMessage[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const m of msgs) {
    if (m.role === 'tool') {
      const block: Anthropic.ToolResultBlockParam = { type: 'tool_result', tool_use_id: m.toolCallId!, content: m.content };
      const last = out[out.length - 1];
      // All results of one assistant turn go back in a single user message.
      if (last && last.role === 'user' && Array.isArray(last.content) && last.content.every((b: any) => b.type === 'tool_result'))
        (last.content as Anthropic.ToolResultBlockParam[]).push(block);
      else out.push({ role: 'user', content: [block] });
    } else if (m.role === 'assistant') {
      if (Array.isArray(m.raw)) out.push({ role: 'assistant', content: m.raw as Anthropic.ContentBlockParam[] });
      else out.push({ role: 'assistant', content: m.content || '...' });
    } else out.push({ role: 'user', content: m.content });
  }
  return out;
}

const noEffort = new Set<string>();
async function anthropicStream(p: ProviderRecord, o: StreamOptions): Promise<StreamResult> {
  const client = anthropicClient(p);
  const info = p.models.find((m) => m.id === o.model);
  const maxTokens = Math.min(o.maxTokens || 32000, info?.maxOutput || 32000);
  const official = presetOf(p.kind).kind === 'anthropic';
  const tools: Anthropic.Tool[] | undefined = o.tools?.length
    ? o.tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters as Anthropic.Tool.InputSchema,
        ...(official ? { eager_input_streaming: true } : {}),
      }))
    : undefined;

  // Sampling params are rejected by current Claude models, so none are sent.
  const stream = client.messages.stream(
    {
      model: o.model,
      max_tokens: maxTokens,
      system: o.system || undefined,
      messages: toAnthropicMessages(o.messages),
      tools,
      ...(o.effort && CLAUDE_EFFORT.test(o.model) && !noEffort.has(o.model) ? { output_config: { effort: o.effort } } : {}),
    } as any,
    { signal: o.signal },
  );
  stream.on('text', (delta) => o.onDelta?.(delta));
  let msg;
  try {
    msg = await stream.finalMessage();
  } catch (e: any) {
    // A model (or gateway) that does not take effort: remember, and ask again without it.
    if (o.effort && !noEffort.has(o.model) && /effort|output_config/i.test(String(e?.message || e))) {
      noEffort.add(o.model);
      return anthropicStream(p, o);
    }
    throw e;
  }

  if (msg.stop_reason === 'refusal') {
    const cat = (msg as any).stop_details?.category;
    throw new Error(`The model declined this request${cat ? ` (category: ${cat})` : ''}.`);
  }
  const toolUses = msg.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
  if (toolUses.length && msg.stop_reason === 'max_tokens') throw new Error('Tool input truncated at max_tokens.');

  const text = msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  const u: any = msg.usage;
  return {
    text,
    toolCalls: toolUses.map((b) => ({
      id: b.id,
      name: b.name,
      args: b.input && typeof b.input === 'object' && !Array.isArray(b.input) ? (b.input as Record<string, any>) : { __invalid_json: JSON.stringify(b.input) },
    })),
    usage: {
      input: (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0),
      output: u.output_tokens || 0,
    },
    raw: msg.content, // replayed unchanged (keeps thinking blocks valid)
    stopReason: msg.stop_reason ?? undefined,
  };
}

// ---------------------------------------------------------------- Google Gemini

function toGeminiContents(msgs: ChatMessage[]) {
  const out: any[] = [];
  for (const m of msgs) {
    if (m.role === 'tool') {
      const part = { functionResponse: { name: m.toolName, response: { result: m.content } } };
      const last = out[out.length - 1];
      if (last && last.role === 'user' && last.parts.every((x: any) => x.functionResponse)) last.parts.push(part);
      else out.push({ role: 'user', parts: [part] });
    } else if (m.role === 'assistant') {
      out.push({ role: 'model', parts: Array.isArray(m.raw) && m.raw.length ? m.raw : [{ text: m.content || '...' }] });
    } else out.push({ role: 'user', parts: [{ text: m.content }] });
  }
  return out;
}

/** Gemini accepts an OpenAPI subset: strip keywords it rejects. */
function geminiSchema(s: any): any {
  if (Array.isArray(s)) return s.map(geminiSchema);
  if (!s || typeof s !== 'object') return s;
  const out: any = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'additionalProperties' || k === '$schema' || k === 'default') continue;
    out[k] = geminiSchema(v);
  }
  return out;
}

async function googleStream(p: ProviderRecord, o: StreamOptions): Promise<StreamResult> {
  const body: any = {
    contents: toGeminiContents(o.messages),
    generationConfig: { ...(o.temperature !== undefined ? { temperature: o.temperature } : {}), ...(o.maxTokens ? { maxOutputTokens: o.maxTokens } : {}) },
  };
  if (o.system) body.systemInstruction = { parts: [{ text: o.system }] };
  if (o.tools?.length)
    body.tools = [{ functionDeclarations: o.tools.map((t) => ({ name: t.name, description: t.description, parameters: geminiSchema(t.parameters) })) }];

  const res = await fetch(`${trim(p.baseUrl)}/models/${encodeURIComponent(o.model)}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': p.apiKey, ...p.headers },
    body: JSON.stringify(body),
    signal: o.signal,
  });
  if (!res.ok || !res.body) throw new Error(await errorText(res));

  let text = '';
  const parts: any[] = [];
  const toolCalls: ToolCall[] = [];
  let usage: Usage = { input: 0, output: 0 };
  let stopReason: string | undefined;
  for await (const data of sse(res.body)) {
    let chunk: any;
    try {
      chunk = JSON.parse(data);
    } catch {
      continue;
    }
    if (chunk.error) throw new Error(chunk.error.message);
    const um = chunk.usageMetadata;
    if (um) usage = { input: um.promptTokenCount || 0, output: (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0) };
    const cand = chunk.candidates?.[0];
    if (!cand) continue;
    if (cand.finishReason) stopReason = cand.finishReason;
    for (const part of cand.content?.parts || []) {
      parts.push(part); // replayed as-is (keeps thought signatures)
      if (part.thought) continue;
      if (typeof part.text === 'string') {
        text += part.text;
        o.onDelta?.(part.text);
      }
      if (part.functionCall)
        toolCalls.push({ id: `gcall_${toolCalls.length}_${Date.now()}`, name: part.functionCall.name, args: part.functionCall.args || {} });
    }
  }
  if (stopReason === 'SAFETY' || stopReason === 'PROHIBITED_CONTENT') throw new Error(`Gemini blocked the response (${stopReason}).`);
  return { text, toolCalls, usage, raw: parts, stopReason };
}
