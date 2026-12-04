import { eq } from 'drizzle-orm';
import type { AppDatabase } from './client';
import { seedItWorksDev } from './seed-itworks';
import {
  activity,
  auditFindings,
  auditRuns,
  backupRuns,
  graphRevisions,
  graphs,
  instances,
  plugins,
  projects,
} from './schema';

const NOW = new Date('2026-11-28T09:30:00.000Z');

interface SeedNode {
  id: string;
  type: string;
  x: number;
  y: number;
  label: string;
  properties: Record<string, unknown>;
}

const NODES: SeedNode[] = [
  {
    id: 'node_proxy',
    type: 'proxy.nginx',
    x: 60,
    y: 240,
    label: 'edge-proxy',
    properties: {
      serverName: 'acme.example.com',
      listenPort: 443,
      upstream: 'api',
      tls: true,
      redirectHttp: true,
      image: 'nginx:1.27-alpine',
    },
  },
  {
    id: 'node_api',
    type: 'docker.service',
    x: 380,
    y: 140,
    label: 'api',
    properties: {
      image: 'ghcr.io/acme/api:1.4.2',
      command: 'node dist/server.js',
      port: 8080,
      replicas: 2,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 512,
      healthcheck: 'curl -fsS http://localhost:8080/healthz',
      environment: 'NODE_ENV=production\nLOG_LEVEL=info',
    },
  },
  {
    id: 'node_worker',
    type: 'docker.service',
    x: 380,
    y: 420,
    label: 'worker',
    properties: {
      image: 'ghcr.io/acme/worker:1.4.2',
      command: 'node dist/worker.js',
      port: '',
      replicas: 1,
      restartPolicy: 'unless-stopped',
      memoryLimitMb: 384,
      healthcheck: '',
    },
  },
  {
    id: 'node_postgres',
    type: 'database.postgres',
    x: 700,
    y: 140,
    label: 'postgres',
    properties: {
      version: '16',
      database: 'acme',
      user: 'acme',
      password: 'change-me-in-production',
      volumeName: 'acme_pgdata',
      port: 5432,
      memoryLimitMb: 1024,
    },
  },
  {
    id: 'node_redis',
    type: 'database.redis',
    x: 700,
    y: 380,
    label: 'redis',
    properties: {
      version: '7',
      port: 6379,
      maxmemory: '256mb',
      password: '',
    },
  },
  {
    id: 'node_volume',
    type: 'docker.volume',
    x: 980,
    y: 140,
    label: 'pgdata',
    properties: { name: 'acme_pgdata', driver: 'local', sizeGb: 50 },
  },
  {
    id: 'node_network',
    type: 'docker.network',
    x: 60,
    y: 520,
    label: 'acme-net',
    properties: { name: 'acme-net', driver: 'bridge', internal: false, subnet: '172.28.0.0/16' },
  },
  {
    id: 'node_loki',
    type: 'logging.loki',
    x: 700,
    y: 600,
    label: 'loki',
    properties: { port: 3100, retentionDays: 30, image: 'grafana/loki:3.2.0' },
  },
  {
    id: 'node_rsync',
    type: 'backup.rsync',
    x: 380,
    y: 650,
    label: 'nightly-rsync',
    properties: {
      source: '/srv/acme',
      destination: 'backup@backups.acme.example.com:/backups/acme',
      schedule: '0 2 * * *',
      excludes: 'node_modules\n.cache',
      deleteExtraneous: false,
      sshKey: '/home/deploy/.ssh/id_ed25519',
      bandwidthLimitKbps: 0,
    },
  },
  {
    id: 'node_restic',
    type: 'backup.restic',
    x: 700,
    y: 780,
    label: 'offsite-restic',
    properties: {
      repository: 's3:https://s3.eu-central-1.amazonaws.com/acme-backups',
      passwordSecret: 'RESTIC_PASSWORD',
      paths: '/srv/acme\n/etc/acme',
      schedule: '0 3 * * *',
      keepDaily: 7,
      keepWeekly: 4,
      keepMonthly: 6,
      prune: true,
    },
  },
];

const EDGES = [
  { id: 'edge_proxy_api', source: 'node_proxy', target: 'node_api', kind: 'traffic' as const },
  { id: 'edge_api_pg', source: 'node_api', target: 'node_postgres', kind: 'dependency' as const },
  { id: 'edge_api_redis', source: 'node_api', target: 'node_redis', kind: 'dependency' as const },
  { id: 'edge_worker_pg', source: 'node_worker', target: 'node_postgres', kind: 'dependency' as const },
  { id: 'edge_worker_redis', source: 'node_worker', target: 'node_redis', kind: 'dependency' as const },
  { id: 'edge_api_loki', source: 'node_api', target: 'node_loki', kind: 'traffic' as const },
  { id: 'edge_worker_loki', source: 'node_worker', target: 'node_loki', kind: 'traffic' as const },
  { id: 'edge_pg_volume', source: 'node_postgres', target: 'node_volume', kind: 'volume' as const },
  { id: 'edge_rsync_volume', source: 'node_rsync', target: 'node_volume', kind: 'backup' as const },
  { id: 'edge_restic_pg', source: 'node_restic', target: 'node_postgres', kind: 'backup' as const },
];

/**
 * Seeds the demo workspaces (Acme Commerce Platform and IT Works Dev
 * Infrastructure). Idempotent per project, so an existing database receives
 * the newer demo without touching the old one.
 */
export function seedDemo(db: AppDatabase): { seeded: boolean } {
  const seededAcme = seedAcme(db);
  const seededItWorks = seedItWorksDev(db);
  seedPlugins(db);
  return { seeded: seededAcme || seededItWorks };
}

function seedAcme(db: AppDatabase): boolean {
  const existing = db
    .select({ id: projects.id })
    .from(projects)
    .where(eq(projects.id, 'proj_acme'))
    .get();
  if (existing) return false;

  db.insert(projects)
    .values({
      id: 'proj_acme',
      name: 'Acme Commerce Platform',
      description:
        'Customer-facing commerce stack: edge proxy, API, background worker, Postgres, Redis, central logging and two backup tiers.',
      environment: 'production',
      status: 'active',
      settingsJson: JSON.stringify({
        domain: 'acme.example.com',
        timezone: 'Europe/Berlin',
        composeVersion: '3.9',
        environment: 'production',
      }),
      createdAt: new Date('2026-10-02T08:00:00.000Z'),
      updatedAt: NOW,
    })
    .run();

  db.insert(graphs)
    .values({
      projectId: 'proj_acme',
      version: 7,
      nodesJson: JSON.stringify(NODES.map((node) => ({
        id: node.id,
        type: node.type,
        position: { x: node.x, y: node.y },
        data: { label: node.label, properties: node.properties },
      }))),
      edgesJson: JSON.stringify(EDGES),
      viewportJson: JSON.stringify({ x: 40, y: 20, zoom: 0.8 }),
      updatedAt: NOW,
    })
    .run();

  db.insert(graphRevisions)
    .values({
      id: 'rev_seed_1',
      projectId: 'proj_acme',
      version: 7,
      label: 'Production topology v7',
      nodesJson: JSON.stringify(
        NODES.map((node) => ({
          id: node.id,
          type: node.type,
          position: { x: node.x, y: node.y },
          data: { label: node.label, properties: node.properties },
        })),
      ),
      edgesJson: JSON.stringify(EDGES),
      createdAt: NOW,
    })
    .run();

  db.insert(instances)
    .values([
      {
        id: 'inst_prod_eu',
        projectId: 'proj_acme',
        name: 'prod-eu-1',
        pluginId: 'docker-compose',
        mode: 'simulated',
        host: 'eu1.acme.example.com',
        status: 'online',
        health: 96,
        detailJson: JSON.stringify({ region: 'eu-central-1', composeVersion: '2.29.7', cpu: 8, memoryGb: 32 }),
        createdAt: new Date('2026-10-03T09:00:00.000Z'),
        lastSeenAt: NOW,
      },
      {
        id: 'inst_staging',
        projectId: 'proj_acme',
        name: 'staging-1',
        pluginId: 'docker-compose',
        mode: 'simulated',
        host: 'staging.acme.example.com',
        status: 'degraded',
        health: 71,
        detailJson: JSON.stringify({ region: 'eu-central-1', composeVersion: '2.29.7', cpu: 4, memoryGb: 16 }),
        createdAt: new Date('2026-10-10T11:00:00.000Z'),
        lastSeenAt: new Date('2026-11-28T09:25:00.000Z'),
      },
      {
        id: 'inst_local',
        projectId: 'proj_acme',
        name: 'local-dev',
        pluginId: 'docker-compose',
        mode: 'simulated',
        host: 'localhost',
        status: 'offline',
        health: 0,
        detailJson: JSON.stringify({ region: 'local', cpu: 12, memoryGb: 64 }),
        createdAt: new Date('2026-10-15T07:30:00.000Z'),
        lastSeenAt: new Date('2026-11-27T18:12:00.000Z'),
      },
    ])
    .run();

  db.insert(activity)
    .values([
      {
        id: 'act_1',
        instanceId: 'inst_prod_eu',
        projectId: 'proj_acme',
        level: 'info',
        source: 'deploy',
        message: 'Deployed release 1.4.2 to prod-eu-1 (4 services updated)',
        metadataJson: '{"release":"1.4.2"}',
        createdAt: new Date('2026-11-28T08:14:00.000Z'),
      },
      {
        id: 'act_2',
        instanceId: 'inst_prod_eu',
        projectId: 'proj_acme',
        level: 'warn',
        source: 'health',
        message: 'worker container restarted once in the last hour',
        metadataJson: '{"service":"worker"}',
        createdAt: new Date('2026-11-28T09:02:00.000Z'),
      },
      {
        id: 'act_3',
        instanceId: 'inst_prod_eu',
        projectId: 'proj_acme',
        level: 'info',
        source: 'backup',
        message: 'restic snapshot 9f2c81 completed (1.8 GB)',
        metadataJson: '{"snapshot":"9f2c81"}',
        createdAt: new Date('2026-11-28T03:12:00.000Z'),
      },
      {
        id: 'act_4',
        instanceId: 'inst_staging',
        projectId: 'proj_acme',
        level: 'error',
        source: 'health',
        message: 'postgres health check failed twice, container recovered',
        metadataJson: '{"service":"postgres"}',
        createdAt: new Date('2026-11-28T09:24:00.000Z'),
      },
    ])
    .run();

  db.insert(auditRuns)
    .values({
      id: 'run_seed_audit',
      projectId: 'proj_acme',
      instanceId: 'inst_prod_eu',
      status: 'completed',
      score: 79,
      summaryJson: JSON.stringify({ critical: 0, high: 2, medium: 1, low: 1, info: 0, total: 4 }),
      factsJson: '[]',
      createdAt: new Date('2026-11-28T07:00:00.000Z'),
      completedAt: new Date('2026-11-28T07:00:04.000Z'),
    })
    .run();

  db.insert(auditFindings)
    .values([
      {
        id: 'finding_1',
        runId: 'run_seed_audit',
        ruleId: 'compose.no-healthcheck',
        severity: 'high',
        category: 'reliability',
        title: 'Service has no health check',
        detail: 'worker runs without a health check, so restarts and routing decisions cannot rely on container health.',
        remediation: 'Add a healthcheck command in the inspector.',
        nodeId: 'node_worker',
        resource: 'worker',
        evidenceJson: 'null',
      },
      {
        id: 'finding_2',
        runId: 'run_seed_audit',
        ruleId: 'compose.weak-database-password',
        severity: 'high',
        category: 'security',
        title: 'Database password looks like a placeholder',
        detail: 'postgres uses "change-me-in-production", which is a well-known placeholder.',
        remediation: 'Reference a secret via the environment or rotate the password.',
        nodeId: 'node_postgres',
        resource: 'postgres',
        evidenceJson: 'null',
      },
      {
        id: 'finding_3',
        runId: 'run_seed_audit',
        ruleId: 'compose.no-resource-limits',
        severity: 'medium',
        category: 'performance',
        title: 'Redis has no memory limit',
        detail: 'redis can consume all host memory under load.',
        remediation: 'Set a container memory limit.',
        nodeId: 'node_redis',
        resource: 'redis',
        evidenceJson: 'null',
      },
      {
        id: 'finding_4',
        runId: 'run_seed_audit',
        ruleId: 'backup.restore-untested',
        severity: 'low',
        category: 'backup',
        title: 'Restore procedure has not been recorded',
        detail: 'Backups exist but no restore run has been recorded for the last 30 days.',
        remediation: 'Run a restore drill and document the procedure.',
        nodeId: 'node_restic',
        resource: 'offsite-restic',
        evidenceJson: 'null',
      },
    ])
    .run();

  db.insert(backupRuns)
    .values([
      {
        id: 'backup_1',
        projectId: 'proj_acme',
        nodeId: 'node_restic',
        provider: 'restic',
        status: 'success',
        bytes: 1_932_735_283,
        durationMs: 184_000,
        message: 'Snapshot 9f2c81 stored in s3 eu-central-1',
        createdAt: new Date('2026-11-28T03:12:00.000Z'),
      },
      {
        id: 'backup_2',
        projectId: 'proj_acme',
        nodeId: 'node_rsync',
        provider: 'rsync',
        status: 'success',
        bytes: 1_288_490_188,
        durationMs: 96_000,
        message: 'Synced /srv/acme to backup@backups.acme.example.com',
        createdAt: new Date('2026-11-28T02:04:00.000Z'),
      },
      {
        id: 'backup_3',
        projectId: 'proj_acme',
        nodeId: 'node_rsync',
        provider: 'rsync',
        status: 'failed',
        bytes: 0,
        durationMs: 12_000,
        message: 'SSH host key verification failed',
        createdAt: new Date('2026-11-27T02:03:00.000Z'),
      },
    ])
    .run();

  return true;
}

function seedPlugins(db: AppDatabase) {
  db.insert(plugins)
    .values([
      { id: 'docker-compose', enabled: true, source: 'builtin', configJson: '{}', updatedAt: NOW },
      { id: 'backup', enabled: true, source: 'builtin', configJson: '{}', updatedAt: NOW },
      { id: 'system-info', enabled: true, source: 'builtin', configJson: '{}', updatedAt: NOW },
      { id: 'audit', enabled: true, source: 'builtin', configJson: '{}', updatedAt: NOW },
    ])
    .onConflictDoNothing()
    .run();
}
