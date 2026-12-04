import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  environment: text('environment').notNull().default('development'),
  status: text('status', { enum: ['draft', 'active', 'archived'] })
    .notNull()
    .default('draft'),
  settingsJson: text('settings_json').notNull().default('{}'),
  createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const graphs = sqliteTable('graphs', {
  projectId: text('project_id')
    .primaryKey()
    .references(() => projects.id, { onDelete: 'cascade' }),
  version: integer('version').notNull().default(1),
  nodesJson: text('nodes_json').notNull().default('[]'),
  edgesJson: text('edges_json').notNull().default('[]'),
  viewportJson: text('viewport_json').notNull().default('{"x":0,"y":0,"zoom":1}'),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const graphRevisions = sqliteTable(
  'graph_revisions',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    label: text('label').notNull().default('autosave'),
    nodesJson: text('nodes_json').notNull(),
    edgesJson: text('edges_json').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('graph_revisions_project_idx').on(table.projectId, table.createdAt)],
);

export const plugins = sqliteTable('plugins', {
  id: text('id').primaryKey(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
  source: text('source').notNull().default('builtin'),
  configJson: text('config_json').notNull().default('{}'),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).notNull(),
});

export const instances = sqliteTable(
  'instances',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    pluginId: text('plugin_id').notNull().default('docker-compose'),
    mode: text('mode', { enum: ['simulated', 'live'] })
      .notNull()
      .default('simulated'),
    host: text('host'),
    status: text('status', { enum: ['online', 'degraded', 'offline', 'unknown'] })
      .notNull()
      .default('unknown'),
    health: integer('health').notNull().default(100),
    detailJson: text('detail_json').notNull().default('{}'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    lastSeenAt: integer('last_seen_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('instances_project_idx').on(table.projectId)],
);

export const activity = sqliteTable(
  'activity',
  {
    id: text('id').primaryKey(),
    instanceId: text('instance_id').references(() => instances.id, { onDelete: 'cascade' }),
    projectId: text('project_id'),
    level: text('level', { enum: ['debug', 'info', 'warn', 'error'] })
      .notNull()
      .default('info'),
    source: text('source').notNull().default('system'),
    message: text('message').notNull(),
    metadataJson: text('metadata_json').notNull().default('{}'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('activity_created_idx').on(table.createdAt)],
);

export const auditRuns = sqliteTable(
  'audit_runs',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    instanceId: text('instance_id').references(() => instances.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['running', 'completed', 'failed'] })
      .notNull()
      .default('completed'),
    score: real('score').notNull().default(100),
    summaryJson: text('summary_json').notNull().default('{}'),
    factsJson: text('facts_json').notNull().default('[]'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
    completedAt: integer('completed_at', { mode: 'timestamp_ms' }),
  },
  (table) => [index('audit_runs_project_idx').on(table.projectId, table.createdAt)],
);

export const auditFindings = sqliteTable(
  'audit_findings',
  {
    id: text('id').primaryKey(),
    runId: text('run_id')
      .notNull()
      .references(() => auditRuns.id, { onDelete: 'cascade' }),
    ruleId: text('rule_id').notNull(),
    severity: text('severity', {
      enum: ['critical', 'high', 'medium', 'low', 'info'],
    }).notNull(),
    category: text('category').notNull(),
    title: text('title').notNull(),
    detail: text('detail').notNull(),
    remediation: text('remediation'),
    nodeId: text('node_id'),
    resource: text('resource'),
    evidenceJson: text('evidence_json').notNull().default('null'),
  },
  (table) => [index('audit_findings_run_idx').on(table.runId)],
);

export const backupRuns = sqliteTable(
  'backup_runs',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    nodeId: text('node_id').notNull(),
    provider: text('provider').notNull(),
    status: text('status', { enum: ['success', 'failed', 'running'] })
      .notNull()
      .default('running'),
    bytes: integer('bytes').notNull().default(0),
    durationMs: integer('duration_ms').notNull().default(0),
    message: text('message').notNull().default(''),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('backup_runs_project_idx').on(table.projectId, table.createdAt)],
);

export const driftReports = sqliteTable(
  'drift_reports',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    instanceId: text('instance_id').references(() => instances.id, { onDelete: 'set null' }),
    source: text('source', { enum: ['ssh', 'simulated'] })
      .notNull()
      .default('ssh'),
    host: text('host'),
    score: real('score').notNull().default(100),
    inSync: integer('in_sync', { mode: 'boolean' }).notNull().default(true),
    summaryJson: text('summary_json').notNull().default('{}'),
    reportJson: text('report_json').notNull().default('{}'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('drift_reports_project_idx').on(table.projectId, table.createdAt)],
);

export const compilations = sqliteTable(
  'compilations',
  {
    id: text('id').primaryKey(),
    projectId: text('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['success', 'failed'] })
      .notNull()
      .default('success'),
    filesJson: text('files_json').notNull().default('[]'),
    diagnosticsJson: text('diagnostics_json').notNull().default('[]'),
    summaryJson: text('summary_json').notNull().default('{}'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull(),
  },
  (table) => [index('compilations_project_idx').on(table.projectId, table.createdAt)],
);
