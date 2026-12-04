import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { activity, driftReports, instances, projects } from '@infra-builder/db';
import { diffInfrastructure } from '@infra-builder/core';
import type { DriftReport } from '@infra-builder/core';
import type { InstanceDto } from '@infra-builder/api-client';
import type { AppContext } from '../context';
import type { Router } from '../router';
import { HttpError, json, notFound } from '../http';
import { instanceToDto } from './instances';
import { loadGraph, parseBody, parseJson, snapshot } from './projects';
import { discoverInfrastructure } from '../services/discovery';
import type { ExecFn } from '../services/runner';

const connectionSchema = z.object({
  host: z.string().trim().min(1).max(255),
  user: z.string().trim().min(1).max(64).default('root'),
  port: z.number().int().min(1).max(65535).optional(),
  identityFile: z.string().trim().max(500).optional(),
});

const discoverSchema = z
  .object({
    instanceId: z.string().trim().min(1).optional(),
    connection: connectionSchema.optional(),
  })
  .refine((value) => Boolean(value.instanceId || value.connection), {
    message: 'Provide an instanceId or an SSH connection.',
  });

type DriftReportRow = typeof driftReports.$inferSelect;

interface DiscoverInput {
  instanceId?: string;
  connection?: {
    host: string;
    user?: string;
    port?: number;
    identityFile?: string;
  };
}

export function registerDiscoveryRoutes(router: Router, ctx: AppContext, exec?: ExecFn) {
  router.post('/api/projects/:id/discover', async (request, params) => {
    const project = ctx.db.select().from(projects).where(eq(projects.id, params.id!)).get();
    if (!project) return notFound(`Project "${params.id}" was not found.`);

    const input = await parseBody(discoverSchema, request);
    const instance = resolveInstance(ctx, project.id, input);
    const graph = loadGraph(ctx, project.id);
    const discovery = await discoverInfrastructure({
      instance,
      graph,
      project: snapshot(project),
      exec,
    });
    const report = diffInfrastructure(graph, discovery);

    const id = `drift_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date();
    ctx.db
      .insert(driftReports)
      .values({
        id,
        projectId: project.id,
        instanceId: input.instanceId ?? null,
        source: report.source,
        host: report.host ?? null,
        score: report.score,
        inSync: report.inSync,
        summaryJson: JSON.stringify(report.summary),
        reportJson: JSON.stringify(report),
        createdAt: now,
      })
      .run();

    ctx.db
      .insert(activity)
      .values({
        id: `act_${crypto.randomUUID().slice(0, 10)}`,
        instanceId: input.instanceId ?? null,
        projectId: project.id,
        level: report.inSync ? 'info' : 'warn',
        source: 'discovery',
        message: report.inSync
          ? `Discovery on ${report.host ?? 'the target'} matched the canvas (${report.summary.matched}/${report.summary.configured} services).`
          : `Discovery on ${report.host ?? 'the target'} found ${report.changes.length} drift item(s); score ${report.score}%.`,
        metadataJson: JSON.stringify({
          reportId: id,
          host: report.host ?? null,
          source: report.source,
          score: report.score,
          changes: report.changes.length,
        }),
        createdAt: now,
      })
      .run();

    return json(serializeReport({ ...ctx.db.select().from(driftReports).where(eq(driftReports.id, id)).get()! }), {
      status: 201,
    });
  });

  router.get('/api/projects/:id/discoveries', (_request, params, url) => {
    const project = ctx.db.select().from(projects).where(eq(projects.id, params.id!)).get();
    if (!project) return notFound(`Project "${params.id}" was not found.`);
    const instanceId = url.searchParams.get('instanceId');
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') ?? 20)));
    const rows = instanceId
      ? ctx.db
          .select()
          .from(driftReports)
          .where(and(eq(driftReports.projectId, project.id), eq(driftReports.instanceId, instanceId)))
          .orderBy(desc(driftReports.createdAt))
          .limit(limit)
          .all()
      : ctx.db
          .select()
          .from(driftReports)
          .where(eq(driftReports.projectId, project.id))
          .orderBy(desc(driftReports.createdAt))
          .limit(limit)
          .all();
    return json({ discoveries: rows.map(serializeReport) });
  });

  router.get('/api/discoveries/:id', (_request, params) => {
    const row = ctx.db.select().from(driftReports).where(eq(driftReports.id, params.id!)).get();
    if (!row) return notFound(`Discovery "${params.id}" was not found.`);
    return json(serializeReport(row));
  });
}

function resolveInstance(
  ctx: AppContext,
  projectId: string,
  input: DiscoverInput,
): InstanceDto {
  if (input.instanceId) {
    const row = ctx.db
      .select()
      .from(instances)
      .where(and(eq(instances.id, input.instanceId), eq(instances.projectId, projectId)))
      .get();
    if (!row) {
      throw new HttpError(404, 'not_found', `Instance "${input.instanceId}" was not found in this project.`);
    }
    return instanceToDto(row);
  }

  const connection = input.connection!;
  const now = new Date();
  return {
    id: 'discovery',
    projectId,
    name: connection.host,
    pluginId: 'docker-compose',
    mode: 'live',
    host: connection.host,
    status: 'unknown',
    health: 0,
    detail: {
      connection: {
        strategy: 'ssh',
        user: connection.user ?? 'root',
        ...(connection.port ? { port: connection.port } : {}),
        ...(connection.identityFile ? { identityFile: connection.identityFile } : {}),
      },
    },
    createdAt: now.toISOString(),
    lastSeenAt: now.toISOString(),
  };
}

function serializeReport(row: DriftReportRow) {
  const report = parseJson<DriftReport | null>(row.reportJson, null);
  return {
    ...(report ?? {}),
    id: row.id,
    projectId: row.projectId,
    instanceId: row.instanceId,
    source: row.source,
    host: row.host ?? report?.host,
    score: row.score,
    inSync: row.inSync,
    summary: parseJson(row.summaryJson, report?.summary ?? {}),
    createdAt: row.createdAt.toISOString(),
  };
}
