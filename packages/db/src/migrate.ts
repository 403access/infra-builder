import type { Database } from 'bun:sqlite';

/**
 * Idempotent schema migration. Kept as plain SQL so it can run anywhere Bun
 * runs, including in-memory databases used by tests.
 */
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    environment TEXT NOT NULL DEFAULT 'development',
    status TEXT NOT NULL DEFAULT 'draft',
    settings_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS graphs (
    project_id TEXT PRIMARY KEY NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 1,
    nodes_json TEXT NOT NULL DEFAULT '[]',
    edges_json TEXT NOT NULL DEFAULT '[]',
    viewport_json TEXT NOT NULL DEFAULT '{"x":0,"y":0,"zoom":1}',
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS graph_revisions (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT 'autosave',
    nodes_json TEXT NOT NULL,
    edges_json TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS graph_revisions_project_idx ON graph_revisions(project_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS plugins (
    id TEXT PRIMARY KEY NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    source TEXT NOT NULL DEFAULT 'builtin',
    config_json TEXT NOT NULL DEFAULT '{}',
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS instances (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    plugin_id TEXT NOT NULL DEFAULT 'docker-compose',
    mode TEXT NOT NULL DEFAULT 'simulated',
    host TEXT,
    status TEXT NOT NULL DEFAULT 'unknown',
    health INTEGER NOT NULL DEFAULT 100,
    detail_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS instances_project_idx ON instances(project_id)`,
  `CREATE TABLE IF NOT EXISTS activity (
    id TEXT PRIMARY KEY NOT NULL,
    instance_id TEXT REFERENCES instances(id) ON DELETE CASCADE,
    project_id TEXT,
    level TEXT NOT NULL DEFAULT 'info',
    source TEXT NOT NULL DEFAULT 'system',
    message TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS activity_created_idx ON activity(created_at)`,
  `CREATE TABLE IF NOT EXISTS audit_runs (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    instance_id TEXT REFERENCES instances(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'completed',
    score REAL NOT NULL DEFAULT 100,
    summary_json TEXT NOT NULL DEFAULT '{}',
    facts_json TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  )`,
  `CREATE INDEX IF NOT EXISTS audit_runs_project_idx ON audit_runs(project_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS audit_findings (
    id TEXT PRIMARY KEY NOT NULL,
    run_id TEXT NOT NULL REFERENCES audit_runs(id) ON DELETE CASCADE,
    rule_id TEXT NOT NULL,
    severity TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT NOT NULL,
    remediation TEXT,
    node_id TEXT,
    resource TEXT,
    evidence_json TEXT NOT NULL DEFAULT 'null'
  )`,
  `CREATE INDEX IF NOT EXISTS audit_findings_run_idx ON audit_findings(run_id)`,
  `CREATE TABLE IF NOT EXISTS backup_runs (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    node_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running',
    bytes INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    message TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS backup_runs_project_idx ON backup_runs(project_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS drift_reports (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    instance_id TEXT REFERENCES instances(id) ON DELETE SET NULL,
    source TEXT NOT NULL DEFAULT 'ssh',
    host TEXT,
    score REAL NOT NULL DEFAULT 100,
    in_sync INTEGER NOT NULL DEFAULT 1,
    summary_json TEXT NOT NULL DEFAULT '{}',
    report_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS drift_reports_project_idx ON drift_reports(project_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS compilations (
    id TEXT PRIMARY KEY NOT NULL,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'success',
    files_json TEXT NOT NULL DEFAULT '[]',
    diagnostics_json TEXT NOT NULL DEFAULT '[]',
    summary_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS compilations_project_idx ON compilations(project_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY NOT NULL,
    applied_at INTEGER NOT NULL
  )`,
];

export function migrate(sqlite: Database): void {
  sqlite.exec('PRAGMA foreign_keys = ON;');
  try {
    sqlite.exec('PRAGMA journal_mode = WAL;');
  } catch {
    // In-memory databases do not support WAL; safe to ignore.
  }
  const timestamp = Date.now();
  for (const statement of STATEMENTS) {
    sqlite.exec(statement);
  }
  sqlite
    .query('INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)')
    .run(SCHEMA_VERSION, timestamp);
}

export const SCHEMA_VERSION = 2;
