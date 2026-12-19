/**
 * Pure run-state reducer shared by the server (authoritative state) and the
 * web client (live view). No Node or DOM dependencies.
 */

export type NodeStatus = 'idle' | 'queued' | 'running' | 'waiting' | 'done' | 'error' | 'skipped';
export type RunStatus = 'running' | 'waiting' | 'completed' | 'failed' | 'cancelled';

export interface TokenUsage {
  input: number;
  output: number;
  /** Part of `input` served from the provider's prompt cache (much cheaper than fresh input). */
  cached?: number;
}

export interface ToolTrace {
  uncertain?: boolean;
  id: string;
  name: string;
  args: Record<string, any>;
  status: 'running' | 'done' | 'error';
  result?: string;
  error?: string;
  workerId?: string;
}

export interface WorkerState {
  name: string;
  status: NodeStatus;
  text: string;
  error?: string;
  usage: TokenUsage;
  model?: string;
  provider?: string;
}

export interface NodeRunState {
  kept?: boolean;
  /** Times this step was cut off mid-way and picked up again by an automatic resume. */
  interruptions?: number;
  resumeText?: string;
  resumed?: { completed: number; reused: number };
  status: NodeStatus;
  text: string;
  output?: string;
  error?: string;
  usage: TokenUsage;
  model?: string;
  provider?: string;
  startedAt?: number;
  finishedAt?: number;
  tools: ToolTrace[];
  workers: Record<string, WorkerState>;
  branch?: string;
  html?: string;
  question?: string;
  /** Answers offered by an approval step (the person may also type one). */
  choices?: string[];
  /** What the person answered at an approval step. */
  reply?: string;
  /** Files this node wrote with the edit_file / write_file tools (patch runs): path → full new content. */
  files?: Record<string, string | null>;
}

export interface RunState {
  id: string;
  status: RunStatus;
  input: string;
  nodes: Record<string, NodeRunState>;
  usage: TokenUsage;
  startedAt: number;
  finishedAt?: number;
  error?: string;
  output?: string;
  html?: string;
  logs: { ts: number; level: 'info' | 'warn' | 'error'; message: string; nodeId?: string }[];
  /** Running time used so far across automatic resumes (time spent waiting for an approval excluded). */
  activeMs?: number;
}

export type RunEvent =
  | { type: 'run:start'; runId: string; input: string; ts: number; nodeIds: string[] }
  | { type: 'node:status'; nodeId: string; status: NodeStatus; ts: number; model?: string; provider?: string }
  | { type: 'node:delta'; nodeId: string; workerId?: string; text: string }
  | { type: 'node:resume'; nodeId: string; completed: number }
  | { type: 'node:reuse'; nodeId: string }
  | { type: 'node:reset_text'; keepFiles?: boolean; nodeId: string; workerId?: string }
  | { type: 'node:tool'; nodeId: string; workerId?: string; call: { id: string; name: string; args: Record<string, any> } }
  | { type: 'node:tool_result'; uncertain?: boolean; nodeId: string; callId: string; result?: string; error?: string }
  | { type: 'node:file'; nodeId: string; path: string; content: string | null }
  | { type: 'worker:status'; nodeId: string; workerId: string; name: string; status: NodeStatus; error?: string; model?: string; provider?: string }
  | { type: 'node:usage'; nodeId: string; workerId?: string; usage: TokenUsage }
  | { type: 'node:done'; nodeId: string; output: string; branch?: string; html?: string; reply?: string; ts: number }
  | { type: 'node:error'; nodeId: string; error: string; ts: number }
  | { type: 'node:approval'; nodeId: string; question: string; choices?: string[] }
  | { type: 'run:status'; status: RunStatus }
  | { type: 'run:done'; status: RunStatus; ts: number; error?: string; output?: string; html?: string }
  | { type: 'log'; level: 'info' | 'warn' | 'error'; message: string; nodeId?: string; ts: number };

export const emptyNode = (): NodeRunState => ({ status: 'idle', text: '', usage: { input: 0, output: 0 }, tools: [], workers: {} });

export function initialRunState(id: string): RunState {
  return { id, status: 'running', input: '', nodes: {}, usage: { input: 0, output: 0 }, startedAt: Date.now(), logs: [] };
}

/** Mutates and returns `s` (callers clone when they need immutability). */
export function applyEvent(s: RunState, e: RunEvent): RunState {
  const node = (id: string) => (s.nodes[id] ||= emptyNode());
  switch (e.type) {
    case 'run:start':
      s.id = e.runId;
      s.input = e.input;
      s.startedAt = e.ts;
      s.status = 'running';
      for (const id of e.nodeIds) s.nodes[id] = { ...emptyNode(), status: 'queued' };
      break;
    case 'node:status': {
      const n = node(e.nodeId);
      n.status = e.status;
      if (e.status === 'running' && !n.startedAt) n.startedAt = e.ts;
      if (e.model) n.model = e.model;
      if (e.provider) n.provider = e.provider;
      if (e.status === 'skipped') n.finishedAt = e.ts;
      break;
    }
    case 'node:delta': {
      const n = node(e.nodeId);
      if (e.workerId) {
        const w = n.workers[e.workerId];
        if (w) w.text += e.text;
      } else n.text += e.text;
      break;
    }
    case 'node:resume': {
      const n = node(e.nodeId);
      n.resumed = { completed: e.completed, reused: 0 };
      for (const t of n.tools) if (t.status === 'running') {
        t.status = 'error';
        t.uncertain = true;
        t.error = 'Interrupted before a result was recorded';
      }
      break;
    }
    case 'node:reuse': {
      const n = node(e.nodeId);
      if (n.resumed) n.resumed = { ...n.resumed, reused: n.resumed.reused + 1 };
      break;
    }
    case 'node:reset_text': {
      const n = node(e.nodeId);
      if (e.workerId) {
        const w = n.workers[e.workerId];
        if (w) w.text = '';
      } else {
        // A fresh attempt at the whole step: forget what the failed one produced.
        n.text = '';
        if (!e.keepFiles) n.files = undefined;
        n.workers = {};
        n.error = undefined;
      }
      break;
    }
    case 'node:tool':
      node(e.nodeId).tools.push({ ...e.call, status: 'running', workerId: e.workerId });
      break;
    case 'node:file':
      (node(e.nodeId).files ||= {})[e.path] = e.content;
      break;
    case 'node:tool_result': {
      const t = node(e.nodeId).tools.findLast((x) => x.id === e.callId);
      if (t) {
        t.status = e.error ? 'error' : 'done';
        t.result = e.result;
        t.error = e.error;
        if (e.uncertain) t.uncertain = true;
      }
      break;
    }
    case 'worker:status': {
      const n = node(e.nodeId);
      const w = (n.workers[e.workerId] ||= { name: e.name, status: 'idle', text: '', usage: { input: 0, output: 0 } });
      w.status = e.status;
      w.name = e.name;
      if (e.error) w.error = e.error;
      if (e.model) w.model = e.model;
      if (e.provider) w.provider = e.provider;
      break;
    }
    case 'node:usage': {
      const n = node(e.nodeId);
      const target = e.workerId ? n.workers[e.workerId]?.usage : n.usage;
      const c = e.usage.cached || 0;
      if (target) {
        target.input += e.usage.input;
        target.output += e.usage.output;
        if (c) target.cached = (target.cached || 0) + c;
      }
      if (e.workerId) {
        // node totals include workers
        n.usage.input += e.usage.input;
        n.usage.output += e.usage.output;
        if (c) n.usage.cached = (n.usage.cached || 0) + c;
      }
      s.usage.input += e.usage.input;
      s.usage.output += e.usage.output;
      if (c) s.usage.cached = (s.usage.cached || 0) + c;
      break;
    }
    case 'node:done': {
      const n = node(e.nodeId);
      n.status = 'done';
      n.resumeText = undefined;
      n.output = e.output;
      n.finishedAt = e.ts;
      if (e.branch) n.branch = e.branch;
      if (e.html) n.html = e.html;
      if (e.reply) n.reply = e.reply;
      n.choices = undefined;
      break;
    }
    case 'node:error': {
      const n = node(e.nodeId);
      n.status = 'error';
      n.error = e.error;
      n.finishedAt = e.ts;
      break;
    }
    case 'node:approval': {
      const n = node(e.nodeId);
      n.status = 'waiting';
      n.question = e.question;
      n.choices = e.choices;
      s.status = 'waiting';
      break;
    }
    case 'run:status':
      s.status = e.status;
      break;
    case 'run:done':
      s.status = e.status;
      s.finishedAt = e.ts;
      s.error = e.error;
      s.output = e.output;
      s.html = e.html;
      break;
    case 'log':
      s.logs.push({ ts: e.ts, level: e.level, message: e.message, nodeId: e.nodeId });
      if (s.logs.length > 500) {
        // Drop the oldest info line first: warnings and errors explain what happened to a long run.
        const i = s.logs.findIndex((l) => l.level === 'info');
        s.logs.splice(i >= 0 && i < s.logs.length - 1 ? i : 0, 1);
      }
      break;
  }
  return s;
}

/** Pull a renderable HTML document out of (possibly still streaming) model text. */
export function extractHtml(text: string): string | undefined {
  if (!text) return undefined;
  const fence = text.match(/```html\s*\n([\s\S]*?)(?:```|$)/i);
  if (fence && fence[1].trim().length > 20) return fence[1];
  const doc = text.match(/<!DOCTYPE html[\s\S]*?(?:<\/html>|$)/i) || text.match(/<html[\s\S]*?(?:<\/html>|$)/i);
  return doc && doc[0].length > 40 ? doc[0] : undefined;
}

// ---------------------------------------------------------------- source files

export interface SourceFile {
  deleted?: boolean;
  path: string;
  language: string;
  content: string;
  /** Node that produced it (absent for files the user created). */
  nodeId?: string;
  /** Still being streamed. */
  partial?: boolean;
}

const EXT_BY_LANG: Record<string, string> = {
  html: 'html', css: 'css', scss: 'scss', js: 'js', javascript: 'js', jsx: 'jsx', ts: 'ts', typescript: 'ts', tsx: 'tsx',
  json: 'json', py: 'py', python: 'py', go: 'go', rust: 'rs', rs: 'rs', java: 'java', kotlin: 'kt', swift: 'swift', c: 'c', cpp: 'cpp',
  'c++': 'cpp', cs: 'cs', csharp: 'cs', php: 'php', ruby: 'rb', rb: 'rb', sh: 'sh', bash: 'sh', shell: 'sh', zsh: 'sh', sql: 'sql',
  yaml: 'yaml', yml: 'yaml', toml: 'toml', md: 'md', markdown: 'md', xml: 'xml', svg: 'svg', vue: 'vue', svelte: 'svelte',
  dockerfile: 'Dockerfile', makefile: 'Makefile', lua: 'lua', dart: 'dart', r: 'r', ps1: 'ps1', powershell: 'ps1', graphql: 'graphql', ini: 'ini', env: 'env',
};
/** Extensions that mark a bare word as a file name (prose like "state.filters.status" is not a file). */
const KNOWN_EXT = new Set([
  ...Object.values(EXT_BY_LANG).map((e) => e.toLowerCase()),
  'mjs', 'cjs', 'mts', 'cts', 'htm', 'less', 'sass', 'txt', 'csv', 'tsv', 'lock', 'conf', 'cfg', 'properties', 'gradle', 'kts',
  'h', 'hpp', 'cc', 'm', 'mm', 'ex', 'exs', 'erl', 'hs', 'ml', 'clj', 'scala', 'pl', 'prisma', 'proto', 'tf', 'hcl', 'bat', 'cmd',
  'gitignore', 'dockerignore', 'npmrc', 'nvmrc', 'editorconfig', 'example', 'sample', 'template', 'ejs', 'hbs', 'njk', 'pug', 'astro', 'mdx', 'rst', 'jsonc', 'json5', 'webmanifest',
]);
const looksLikeFile = (p: string) => p.includes('/') || KNOWN_EXT.has((p.split('.').pop() || '').toLowerCase()) || /^\.[\w.-]+$/.test(p);

const DEFAULT_NAME: Record<string, string> = { html: 'index.html', css: 'styles.css', js: 'script.js', py: 'main.py', go: 'main.go', rs: 'main.rs', Dockerfile: 'Dockerfile', Makefile: 'Makefile' };

export function languageOf(path: string): string {
  const base = path.split('/').pop() || path;
  if (/^dockerfile$/i.test(base)) return 'dockerfile';
  if (/^makefile$/i.test(base)) return 'makefile';
  const ext = base.includes('.') ? base.split('.').pop()!.toLowerCase() : '';
  const map: Record<string, string> = {
    js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', rs: 'rust',
    rb: 'ruby', kt: 'kotlin', cs: 'csharp', sh: 'shell', yml: 'yaml', md: 'markdown', h: 'cpp', hpp: 'cpp', cc: 'cpp', ps1: 'powershell', svg: 'xml',
  };
  return map[ext] || ext || 'plaintext';
}

const PATH_RE = /^[\w@.\-\/]+\.[A-Za-z][\w]*$|^(Dockerfile|Makefile|Procfile)$/;
const cleanPath = (p: string) => p.trim().replace(/^[`*'"]+|[`*'":]+$/g, '').replace(/^\.?\//, '');

/**
 * Pull source files out of an agent's markdown output. Recognises
 *   ```tsx src/App.tsx   |   ```ts title="src/a.ts"   |   **src/App.tsx** / ### src/App.tsx on the line above
 *   and a first-line comment such as `// file: src/App.tsx`.
 * Unnamed blocks get sensible defaults (index.html, styles.css, script.js, snippet-2.py …).
 */
export function extractFiles(text: string, opts: { nodeId?: string; namedOnly?: boolean; streaming?: boolean } = {}): SourceFile[] {
  if (!text) return [];
  const out: SourceFile[] = [];
  const re = /```([^\n`]*)\n([\s\S]*?)(```|$)/g;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    const info = m[1].trim();
    let body = m[2];
    const closed = m[3] === '```';
    if (!body.trim()) continue;
    const [langRaw = '', ...rest] = info.split(/\s+/);
    let lang = langRaw.toLowerCase();
    let path = '';
    const titled = info.match(/(?:title|file|filename|path)=["']?([^"'\s]+)/i);
    if (titled) path = titled[1];
    else if (rest.length && PATH_RE.test(cleanPath(rest[0]))) path = rest[0];
    else if (PATH_RE.test(cleanPath(langRaw)) && langRaw.includes('.')) {
      path = langRaw;
      lang = path.split('.').pop()!.toLowerCase();
    }
    if (!path) {
      const before = text.slice(Math.max(0, m.index - 200), m.index).trimEnd().split('\n').pop() || '';
      const cand = before.replace(/^#+\s*|^[-*]\s*|^file:\s*/i, '').replace(/[()]/g, ' ').trim().split(/\s+/).find((w) => PATH_RE.test(cleanPath(w)) && w.includes('.') && looksLikeFile(cleanPath(w)));
      if (cand) path = cand;
    }
    if (!path) {
      const first = body.split('\n', 1)[0];
      const fm = first.match(/^\s*(?:\/\/|#|<!--|\/\*|--)\s*(?:file(?:name)?|path)\s*[:=]\s*([^\s*>-]+)/i);
      if (fm) {
        path = fm[1];
        body = body.slice(first.length + 1);
      }
    }
    path = cleanPath(path);
    if (!path) {
      if (opts.namedOnly) continue;
      const ext = EXT_BY_LANG[lang] || (lang && /^\w+$/.test(lang) ? lang : 'txt');
      n = out.filter((f) => f.path.startsWith('snippet-')).length + 1;
      path = DEFAULT_NAME[ext] && !out.some((f) => f.path === DEFAULT_NAME[ext]) ? DEFAULT_NAME[ext] : `snippet-${n}.${ext}`;
    }
    const prev = out.findIndex((f) => f.path === path);
    const file: SourceFile = { path, language: languageOf(path), content: body.replace(/\n$/, ''), nodeId: opts.nodeId, partial: !closed && !!opts.streaming };
    if (prev >= 0) out[prev] = file;
    else out.push(file);
  }
  return out;
}

/**
 * All source files produced by a run, in node order; later nodes override earlier ones with the same path.
 * `namedOnly`: only blocks that name their file count (patch runs, where an unnamed snippet must never
 * replace a real file of the project).
 */
export function runFiles(state: RunState, order: { id: string; outputFormat?: string }[], opts: { namedOnly?: boolean } = {}): SourceFile[] {
  const byPath = new Map<string, SourceFile>();
  // The canvas can list a downstream writer before its producer.
  const ordered = [...order].sort((a, b) => (state.nodes[a.id]?.finishedAt ?? Infinity) - (state.nodes[b.id]?.finishedAt ?? Infinity));
  for (const { id, outputFormat } of ordered) {
    const st = state.nodes[id];
    if (!st?.text && !st?.files) continue;
    if (st.status === 'error' && state.status !== 'failed' && state.status !== 'cancelled') continue;
    const codey = outputFormat === 'html' || outputFormat === 'code';
    for (const f of extractFiles(st.text || '', { nodeId: id, namedOnly: opts.namedOnly || !codey, streaming: st.status === 'running' })) byPath.set(f.path, f);
    for (const [path, content] of Object.entries(st.files || {})) byPath.set(path, { path, language: languageOf(path), content: content ?? '', ...(content === null ? { deleted: true } : {}), nodeId: id });
    if (codey && !opts.namedOnly && st.html && ![...byPath.values()].some((f) => f.nodeId === id && f.language === 'html')) {
      byPath.set('index.html', { path: 'index.html', language: 'html', content: st.html, nodeId: id });
    }
  }
  return [...byPath.values()];
}

/** Inline local stylesheets and scripts so an edited multi-file site previews as one document. */
export function bundleHtml(files: { path: string; content: string }[]): string | undefined {
  const html = files.find((f) => f.path === 'index.html') || files.find((f) => /\.html?$/i.test(f.path));
  if (!html) return undefined;
  const dir = html.path.includes('/') ? html.path.slice(0, html.path.lastIndexOf('/') + 1) : '';
  const find = (ref: string) => {
    const clean = ref.replace(/^\.\//, '').split(/[?#]/)[0];
    return files.find((f) => f.path === dir + clean || f.path === clean);
  };
  return html.content
    .replace(/<link\b[^>]*href=["']([^"']+\.css)["'][^>]*>/gi, (tag, href) => {
      const f = /^https?:|^\/\//.test(href) ? undefined : find(href);
      return f ? `<style data-file="${f.path}">\n${f.content}\n</style>` : tag;
    })
    .replace(/<script\b([^>]*)src=["']([^"']+\.m?js)["']([^>]*)><\/script>/gi, (tag, a, src, b) => {
      const f = /^https?:|^\/\//.test(src) ? undefined : find(src);
      const isModule = /type=["']module["']/i.test(a + b);
      return f ? `<script${isModule ? ' type="module"' : ''} data-file="${f.path}">\n${f.content.replace(/<\/script>/gi, '<\\/script>')}\n</script>` : tag;
    });
}

/** Summarise declared packages and configuration keys. Never display .env values. */
export function setupChanges(files: { path: string; content: string; base?: string }[]) {
  const packages = new Set<string>();
  const variables = new Set<string>();
  function dependencies(text?: string): Record<string, unknown> {
    try {
      const pkg = JSON.parse(text || '{}');
      return { ...pkg.dependencies, ...pkg.devDependencies };
    } catch { return {}; }
  }
  const keys = (s = '') => new Set([...s.matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)].map(m => m[1]));
  for (const f of files) {
    if (f.content === f.base) continue;
    if (/(^|\/)package\.json$/.test(f.path)) {
      const prev = dependencies(f.base);
      for (const name of Object.keys(dependencies(f.content))) if (!Object.hasOwn(prev, name)) packages.add(name);
    }
    if (/(^|\/)\.env\.(example|sample|template)$/.test(f.path)) {
      const prev = keys(f.base);
      for (const key of keys(f.content)) if (!prev.has(key)) variables.add(key);
    }
  }
  return { packages: [...packages], variables: [...variables] };
}
