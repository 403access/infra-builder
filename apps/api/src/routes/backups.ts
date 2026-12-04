import { desc, eq } from 'drizzle-orm';
import { activity, backupRuns, projects } from '@infra-builder/db';
import type { BackupProviderDto, BackupRunDto } from '@infra-builder/api-client';
import type { AppContext } from '../context';
import type { Router } from '../router';
import { json, notFound } from '../http';
import { loadGraph } from './projects';
import { hashString } from '../services/runner';

type BackupRunRow = typeof backupRuns.$inferSelect;

export function registerBackupRoutes(router: Router, ctx: AppContext) {
  router.get('/api/backups/providers', () => {
    return json({ providers: providers(ctx) });
  });

  router.get('/api/projects/:id/backups', (_request, params) => {
    const project = ctx.db.select().from(projects).where(eq(projects.id, params.id!)).get();
    if (!project) return notFound(`Project "${params.id}" was not found.`);
    return json(overview(ctx, project.id));
  });

  router.get('/api/projects/:id/backup-runs', (_request, params) => {
    const project = ctx.db.select().from(projects).where(eq(projects.id, params.id!)).get();
    if (!project) return notFound(`Project "${params.id}" was not found.`);
    const rows = ctx.db
      .select()
      .from(backupRuns)
      .where(eq(backupRuns.projectId, project.id))
      .orderBy(desc(backupRuns.createdAt))
      .limit(100)
      .all();
    return json({ runs: rows.map(serializeRun) });
  });

  router.post('/api/projects/:id/backups/:nodeId/run', async (_request, params) => {
    const project = ctx.db.select().from(projects).where(eq(projects.id, params.id!)).get();
    if (!project) return notFound(`Project "${params.id}" was not found.`);
    const graph = loadGraph(ctx, project.id);
    const node = graph.nodes.find((candidate) => candidate.id === params.nodeId);
    if (!node) return notFound(`Backup component "${params.nodeId}" was not found.`);
    if (!node.type.startsWith('backup.')) return notFound(`Component "${node.type}" is not a backup provider.`);

    const provider = node.type.split('.')[1] ?? 'backup';
    const seed = hashString(`${project.id}:${node.id}:${Date.now()}`);
    const bytes = Math.round((400 + (seed % 1800)) * 1024 * 1024);
    const durationMs = 40_000 + (seed % 120_000);
    const now = new Date();
    const id = `bkp_${crypto.randomUUID().slice(0, 10)}`;

    ctx.db
      .insert(backupRuns)
      .values({
        id,
        projectId: project.id,
        nodeId: node.id,
        provider,
        status: 'success',
        bytes,
        durationMs,
        message:
          provider === 'restic'
            ? `Snapshot stored in ${String(node.data.properties.repository ?? 'repository')}`
            : `Synced ${String(node.data.properties.source ?? 'source')} to ${String(node.data.properties.destination ?? 'destination')}`,
        createdAt: now,
      })
      .run();

    ctx.db
      .insert(activity)
      .values({
        id: `act_${crypto.randomUUID().slice(0, 10)}`,
        instanceId: null,
        projectId: project.id,
        level: 'info',
        source: 'backup',
        message: `${provider} backup "${node.data.label}" completed (${(bytes / 1024 / 1024).toFixed(0)} MB).`,
        metadataJson: JSON.stringify({ runId: id, nodeId: node.id }),
        createdAt: now,
      })
      .run();

    const run = ctx.db.select().from(backupRuns).where(eq(backupRuns.id, id)).get()!;
    return json({ run: serializeRun(run), overview: overview(ctx, project.id) });
  });
}

function providers(ctx: AppContext): BackupProviderDto[] {
  return ctx.registry
    .components()
    .filter(({ definition }) => definition.category === 'backup')
    .map(({ definition }) => ({
      id: definition.type.split('.')[1] ?? definition.type,
      label: definition.title,
      componentType: definition.type,
      description: definition.description,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function overview(ctx: AppContext, projectId: string) {
  const graph = loadGraph(ctx, projectId);
  const runs = ctx.db
    .select()
    .from(backupRuns)
    .where(eq(backupRuns.projectId, projectId))
    .orderBy(desc(backupRuns.createdAt))
    .limit(100)
    .all();

  const nodes = graph.nodes
    .filter((node) => node.type.startsWith('backup.'))
    .map((node) => {
      const provider = node.type.split('.')[1] ?? 'backup';
      const lastRun = runs.find((run) => run.nodeId === node.id);
      return {
        nodeId: node.id,
        label: node.data.label,
        provider,
        schedule: String(node.data.properties.schedule ?? ''),
        destination:
          provider === 'restic'
            ? String(node.data.properties.repository ?? '')
            : String(node.data.properties.destination ?? ''),
        ...(lastRun ? { lastRun: serializeRun(lastRun) } : {}),
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

  return {
    providers: providers(ctx),
    nodes,
    runs: runs.map(serializeRun),
  };
}

function serializeRun(row: BackupRunRow): BackupRunDto {
  return {
    id: row.id,
    projectId: row.projectId,
    nodeId: row.nodeId,
    provider: row.provider,
    status: row.status,
    bytes: row.bytes,
    durationMs: row.durationMs,
    message: row.message,
    createdAt: row.createdAt.toISOString(),
  };
}
