import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const DATA_DIR = process.env.SYNAPSE_DATA_DIR || path.resolve(import.meta.dirname, '../../data');
fs.mkdirSync(DATA_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'synapse.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
  password_hash TEXT NOT NULL, settings_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, kind TEXT NOT NULL, base_url TEXT, api_key_enc TEXT,
  models_json TEXT NOT NULL DEFAULT '[]', headers_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', graph_json TEXT NOT NULL,
  webhook_token TEXT NOT NULL, last_scheduled_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, workflow_id TEXT, tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL, content TEXT NOT NULL, meta_json TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workflow_id TEXT, session_id TEXT, workflow_name TEXT NOT NULL, trigger TEXT NOT NULL,
  status TEXT NOT NULL, input TEXT NOT NULL DEFAULT '', graph_json TEXT NOT NULL, state_json TEXT NOT NULL DEFAULT '{}',
  tokens_in INTEGER NOT NULL DEFAULT 0, tokens_out INTEGER NOT NULL DEFAULT 0, error TEXT,
  started_at INTEGER NOT NULL, finished_at INTEGER
);
CREATE TABLE IF NOT EXISTS run_files (
  run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE, path TEXT NOT NULL, content TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (run_id, path)
);
CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, color TEXT NOT NULL DEFAULT '#b79cff', instructions TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', instructions TEXT NOT NULL DEFAULT '',
  tools_json TEXT NOT NULL DEFAULT '[]', color TEXT NOT NULL DEFAULT '#b79cff', uses INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (user_id, name)
);
CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, session_id TEXT,
  name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', note TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS project_files (
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, path TEXT NOT NULL, content TEXT NOT NULL,
  run_id TEXT, updated_at INTEGER NOT NULL,
  PRIMARY KEY (project_id, path)
);
CREATE TABLE IF NOT EXISTS project_changes (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  session_id TEXT, run_id TEXT, source TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
  files_json TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pchanges ON project_changes(project_id, created_at DESC);
CREATE TABLE IF NOT EXISTS project_notes (
  id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  session_id TEXT, run_id TEXT, title TEXT NOT NULL, content TEXT NOT NULL,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pnotes ON project_notes(project_id, created_at DESC);
CREATE TABLE IF NOT EXISTS run_base_files (
  run_id TEXT NOT NULL, path TEXT NOT NULL, content TEXT NOT NULL,
  PRIMARY KEY (run_id, path)
);
CREATE TABLE IF NOT EXISTS mcp_servers (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, slug TEXT NOT NULL, preset TEXT, transport TEXT NOT NULL, auth TEXT NOT NULL DEFAULT 'none',
  config_enc TEXT NOT NULL, oauth_enc TEXT, enabled INTEGER NOT NULL DEFAULT 1,
  tools_json TEXT NOT NULL DEFAULT '[]', disabled_tools_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'unknown', error TEXT, checked_at INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, UNIQUE (user_id, slug)
);
CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, run_id TEXT,
  name TEXT NOT NULL, path TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'tool', created_at INTEGER NOT NULL, UNIQUE (run_id, path)
);
CREATE INDEX IF NOT EXISTS idx_artifacts_run ON artifacts(run_id, created_at);
CREATE TABLE IF NOT EXISTS workflow_versions (
  id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  name TEXT NOT NULL DEFAULT '', graph_json TEXT NOT NULL, source TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wv_workflow ON workflow_versions(workflow_id, created_at DESC);
CREATE TABLE IF NOT EXISTS prompt_queue (
  id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE, user_id TEXT NOT NULL,
  body_json TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS run_checkpoints (
  run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE, slot TEXT NOT NULL, data_json TEXT NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (run_id, slot)
);
CREATE INDEX IF NOT EXISTS idx_runs_user ON runs(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_msgs_session ON messages(session_id, created_at);
`);

// Lightweight migrations for databases created by earlier versions.
const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);
if (!cols('sessions').includes('project_id')) db.exec('ALTER TABLE sessions ADD COLUMN project_id TEXT');
if (!cols('runs').includes('base_run_id')) db.exec('ALTER TABLE runs ADD COLUMN base_run_id TEXT');
for (const [c, ddl] of [['kind', "TEXT NOT NULL DEFAULT 'run'"], ['pinned', 'INTEGER NOT NULL DEFAULT 0'], ['archived', 'INTEGER NOT NULL DEFAULT 0']] as const)
  if (!cols('project_notes').includes(c)) db.exec(`ALTER TABLE project_notes ADD COLUMN ${c} ${ddl}`);
if (!cols('workflows').includes('kind')) {
  db.exec("ALTER TABLE workflows ADD COLUMN kind TEXT NOT NULL DEFAULT 'workflow'");
  // Workflows made by patch runs (they changed an existing project) are one-off patches.
  db.exec("UPDATE workflows SET kind='patch' WHERE id IN (SELECT workflow_id FROM runs WHERE base_run_id IS NOT NULL AND workflow_id IS NOT NULL)");
}
if (!cols('users').includes('notify_json')) db.exec("ALTER TABLE users ADD COLUMN notify_json TEXT NOT NULL DEFAULT '[]'");
if (!cols('projects').includes('git_json')) db.exec("ALTER TABLE projects ADD COLUMN git_json TEXT NOT NULL DEFAULT '{}'");
if (!cols('runs').includes('options_json')) db.exec("ALTER TABLE runs ADD COLUMN options_json TEXT NOT NULL DEFAULT '{}'");
if (!cols('skills').includes('dir')) db.exec('ALTER TABLE skills ADD COLUMN dir TEXT');
if (!cols('skills').includes('overrides')) db.exec("ALTER TABLE skills ADD COLUMN overrides TEXT NOT NULL DEFAULT ''");
if (!cols('skills').includes('replacements_json')) db.exec("ALTER TABLE skills ADD COLUMN replacements_json TEXT NOT NULL DEFAULT '[]'");
if (!cols('providers').includes('options_json')) db.exec("ALTER TABLE providers ADD COLUMN options_json TEXT NOT NULL DEFAULT '{}'");
if (!cols('runs').includes('resumes')) db.exec('ALTER TABLE runs ADD COLUMN resumes INTEGER NOT NULL DEFAULT 0');
if (!cols('users').includes('extension_key_enc')) db.exec('ALTER TABLE users ADD COLUMN extension_key_enc TEXT');
// How far a run's agents may reach: 'project' (confined, the default) or 'full' (the whole host machine).
if (!cols('sessions').includes('access')) db.exec("ALTER TABLE sessions ADD COLUMN access TEXT NOT NULL DEFAULT 'project'");
// A logo shown for an MCP server: a small data: image the user uploaded, or an https:// image URL.
if (!cols('mcp_servers').includes('logo')) db.exec('ALTER TABLE mcp_servers ADD COLUMN logo TEXT');
// /mode auto: approval steps of a chat's runs approve themselves.
if (!cols('sessions').includes('mode')) db.exec("ALTER TABLE sessions ADD COLUMN mode TEXT NOT NULL DEFAULT 'manual'");
if (!cols('workflows').includes('mode')) db.exec("ALTER TABLE workflows ADD COLUMN mode TEXT NOT NULL DEFAULT 'manual'");
// A follow-up waiting for the chat's current run to end: start the workflow then, reusing what did not change.
if (!cols('sessions').includes('followup_after')) db.exec('ALTER TABLE sessions ADD COLUMN followup_after TEXT');
if (!cols('workflows').includes('access')) db.exec("ALTER TABLE workflows ADD COLUMN access TEXT NOT NULL DEFAULT 'project'");

// Runs interrupted by a restart are resumed at startup (see resumeInterruptedRuns) — unless they already
// were twice, which suggests the run itself takes the server down.
db.prepare(`UPDATE runs SET status='failed', error='Interrupted by server restart', finished_at=? WHERE status IN ('running','waiting') AND resumes >= 2`).run(Date.now());

export const id = (prefix = '') => prefix + crypto.randomBytes(9).toString('base64url');
export const now = () => Date.now();

export function parse<T>(s: unknown, fallback: T): T {
  if (typeof s !== 'string') return fallback;
  try {
    return JSON.parse(s) as T;
  } catch {
    return fallback;
  }
}

export type Row = Record<string, any>;
export const get = (sql: string, ...args: any[]) => db.prepare(sql).get(...args) as Row | undefined;
export const all = (sql: string, ...args: any[]) => db.prepare(sql).all(...args) as Row[];
export const run = (sql: string, ...args: any[]) => db.prepare(sql).run(...args);
