import { join, dirname } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  graphs,
  graphRevisions,
  instances,
  projects,
  compilations,
} from '@infra-builder/db';
import type { InfraGraph, ProjectSnapshot } from '@infra-builder/core';
import type { AppContext } from '../context';
import type { Router } from '../router';
import { HttpError, json, notFound } from '../http';

const graphNodeSchema = z.object({
  id: z.string().min(1).max(120),
  type: z.string().min(1).max(120),
  position: z.object({ x: z.number(), y: z.number() }),
  data: z.object({
    label: z.string().min(1).max(120),
    properties: z.record(z.string(), z.unknown()).default({}),
    notes: z.string().max(4000).optional(),
    locked: z.boolean().optional(),
  }),
});

const graphEdgeSchema = z.object({
  id: z.string().min(1).max(120),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceHandle: z.string().nullable().optional(),
  targetHandle: z.string().nullable().optional(),
  kind: z.enum(['traffic', 'dependency', 'volume', 'backup']).optional(),
  label: z.string().max(120).optional(),
});

const viewportSchema = z.object({ x: z.number(), y: z.number(), zoom: z.number().min(0.05).max(4) });

const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().max(2000).optional(),
  environment: z.enum(['development', 'staging', 'production', 'test']).default('development'),
});

const updateProjectSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().max(2000).optional(),
    environment: z.string().min(1).max(40).optional(),
    status: z.enum(['draft', 'active', 'archived']).optional(),
    settings: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, { message: 'At least one field is required.' });

const saveGraphSchema = z.object({
  nodes: z.array(graphNodeSchema).max(500),
  edges: z.array(graphEdgeSchema).max(1000),
  viewport: viewportSchema.optional(),
  label: z.string().max(120).optional(),
});

type ProjectRow = typeof projects.$inferSelect;
type GraphRow = typeof graphs.$inferSelect;

export function registerProjectRoutes(router: Router, ctx: AppContext) {
  router.get('/api/projects', () => {
    const rows = ctx.db.select().from(projects).orderBy(desc(projects.updatedAt)).all();
    const graphRows = ctx.db.select().from(graphs).all();
    const instanceRows = ctx.db.select({ projectId: instances.projectId }).from(instances).all();
    const graphMap = new Map(graphRows.map((row) => [row.projectId, row]));
    const instanceCounts = countBy(instanceRows.map((row) => row.projectId));
    return json({
      projects: rows.map((row) => summarizeProject(row, graphMap.get(row.id), instanceCounts.get(row.id) ?? 0)),
    });
  });

  router.post('/api/projects', async (request) => {
    const input = await parseBody(createProjectSchema, request);
    const now = new Date();
    const id = `proj_${crypto.randomUUID().slice(0, 8)}`;
    ctx.db
      .insert(projects)
      .values({
        id,
        name: input.name,
        description: input.description ?? '',
        environment: input.environment,
        status: 'draft',
        settingsJson: JSON.stringify({ environment: input.environment }),
        createdAt: now,
        updatedAt: now,
      })
      .run();
    ctx.db
      .insert(graphs)
      .values({
        projectId: id,
        version: 1,
        nodesJson: '[]',
        edgesJson: '[]',
        viewportJson: JSON.stringify({ x: 0, y: 0, zoom: 1 }),
        updatedAt: now,
      })
      .run();
    return json(projectDetail(ctx, id), { status: 201 });
  });

  router.get('/api/projects/:id', (_request, params) => {
    const detail = projectDetail(ctx, params.id!);
    if (!detail) return notFound(`Project "${params.id}" was not found.`);
    return json(detail);
  });

  router.patch('/api/projects/:id', async (request, params) => {
    const id = params.id!;
    const existing = ctx.db.select().from(projects).where(eq(projects.id, id)).get();
    if (!existing) return notFound(`Project "${id}" was not found.`);
    const input = await parseBody(updateProjectSchema, request);
    const settings = input.settings
      ? { ...parseJson<Record<string, unknown>>(existing.settingsJson, {}), ...input.settings }
      : undefined;
    ctx.db
      .update(projects)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.environment !== undefined ? { environment: input.environment } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(settings !== undefined ? { settingsJson: JSON.stringify(settings) } : {}),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, id))
      .run();
    return json(projectDetail(ctx, id));
  });

  router.delete('/api/projects/:id', (_request, params) => {
    const id = params.id!;
    const existing = ctx.db.select().from(projects).where(eq(projects.id, id)).get();
    if (!existing) return notFound(`Project "${id}" was not found.`);
    ctx.db.delete(projects).where(eq(projects.id, id)).run();
    return json({ deleted: true });
  });

  router.put('/api/projects/:id/graph', async (request, params) => {
    const id = params.id!;
    const project = ctx.db.select().from(projects).where(eq(projects.id, id)).get();
    if (!project) return notFound(`Project "${id}" was not found.`);
    const input = await parseBody(saveGraphSchema, request);
    const existing = ctx.db.select().from(graphs).where(eq(graphs.projectId, id)).get();
    const version = (existing?.version ?? 0) + 1;
    const viewport = input.viewport ?? parseJson(existing?.viewportJson, { x: 0, y: 0, zoom: 1 });
    const now = new Date();
    const nodesJson = JSON.stringify(input.nodes);
    const edgesJson = JSON.stringify(input.edges);

    ctx.db
      .insert(graphs)
      .values({
        projectId: id,
        version,
        nodesJson,
        edgesJson,
        viewportJson: JSON.stringify(viewport),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: graphs.projectId,
        set: { version, nodesJson, edgesJson, viewportJson: JSON.stringify(viewport), updatedAt: now },
      })
      .run();

    ctx.db
      .insert(graphRevisions)
      .values({
        id: `rev_${crypto.randomUUID().slice(0, 10)}`,
        projectId: id,
        version,
        label: input.label ?? 'autosave',
        nodesJson,
        edgesJson,
        createdAt: now,
      })
      .run();

    ctx.db.update(projects).set({ updatedAt: now }).where(eq(projects.id, id)).run();

    return json({
      graph: {
        nodes: input.nodes,
        edges: input.edges,
        viewport,
        version,
        updatedAt: now.toISOString(),
      },
    });
  });

  router.post('/api/projects/:id/simulate', async (_request, params) => {
    const id = params.id!;
    const project = ctx.db.select().from(projects).where(eq(projects.id, id)).get();
    if (!project) return notFound(`Project "${id}" was not found.`);
    const graph = loadGraph(ctx, id);
    const started = performance.now();
    const result = await ctx.registry.simulate(snapshot(project), graph);
    return json({ ...result, durationMs: Math.round(performance.now() - started) });
  });

  router.post('/api/projects/:id/compile', async (_request, params) => {
    const id = params.id!;
    const project = ctx.db.select().from(projects).where(eq(projects.id, id)).get();
    if (!project) return notFound(`Project "${id}" was not found.`);
    const graph = loadGraph(ctx, id);
    const compilationId = `cmp_${crypto.randomUUID().slice(0, 10)}`;
    const outputDir = join(ctx.artifactDir, id, compilationId);
    const result = await ctx.registry.compile(snapshot(project), graph, { outputDir });
    const now = new Date();
    const status = result.ok ? 'success' : 'failed';

    ctx.db
      .insert(compilations)
      .values({
        id: compilationId,
        projectId: id,
        status,
        filesJson: JSON.stringify(result.files),
        diagnosticsJson: JSON.stringify(result.diagnostics),
        summaryJson: JSON.stringify(result.summary),
        createdAt: now,
      })
      .run();

    if (result.ok) {
      try {
        for (const file of result.files) {
          const destination = join(outputDir, file.path);
          await mkdir(dirname(destination), { recursive: true });
          await writeFile(destination, file.content, 'utf8');
        }
      } catch (error) {
        console.error('[api] failed to write artifacts:', error);
      }
    }

    return json({ ...result, id: compilationId, createdAt: now.toISOString() });
  });

  router.get('/api/projects/:id/compilations', (_request, params) => {
    const id = params.id!;
    const rows = ctx.db
      .select()
      .from(compilations)
      .where(eq(compilations.projectId, id))
      .orderBy(desc(compilations.createdAt))
      .limit(20)
      .all();
    return json({ compilations: rows.map(serializeCompilation) });
  });

  router.get('/api/compilations/:id', (_request, params) => {
    const row = ctx.db.select().from(compilations).where(eq(compilations.id, params.id!)).get();
    if (!row) return notFound('Compilation not found.');
    return json(serializeCompilation(row));
  });

  router.get('/api/projects/:id/revisions', (_request, params) => {
    const rows = ctx.db
      .select()
      .from(graphRevisions)
      .where(eq(graphRevisions.projectId, params.id!))
      .orderBy(desc(graphRevisions.createdAt))
      .limit(25)
      .all();
    return json({
      revisions: rows.map((row) => ({
        id: row.id,
        version: row.version,
        label: row.label,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  });
}

function summarizeProject(row: ProjectRow, graph: GraphRow | undefined, instanceCount: number) {
  const nodes = parseJson<unknown[]>(graph?.nodesJson, []);
  const edges = parseJson<unknown[]>(graph?.edgesJson, []);
  return {
    ...serializeProject(row),
    nodeCount: Array.isArray(nodes) ? nodes.length : 0,
    edgeCount: Array.isArray(edges) ? edges.length : 0,
    instanceCount,
  };
}

function projectDetail(ctx: AppContext, id: string) {
  const row = ctx.db.select().from(projects).where(eq(projects.id, id)).get();
  if (!row) return null;
  const graphRow = ctx.db.select().from(graphs).where(eq(graphs.projectId, id)).get();
  const instanceCount = ctx.db
    .select({ id: instances.id })
    .from(instances)
    .where(eq(instances.projectId, id))
    .all().length;
  const revisions = ctx.db
    .select()
    .from(graphRevisions)
    .where(eq(graphRevisions.projectId, id))
    .orderBy(desc(graphRevisions.createdAt))
    .limit(25)
    .all();
  return {
    ...summarizeProject(row, graphRow, instanceCount),
    graph: {
      ...loadGraph(ctx, id),
      version: graphRow?.version ?? 1,
      updatedAt: (graphRow?.updatedAt ?? row.updatedAt).toISOString(),
    },
    revisions: revisions.map((revision) => ({
      id: revision.id,
      version: revision.version,
      label: revision.label,
      createdAt: revision.createdAt.toISOString(),
    })),
  };
}

export function loadGraph(ctx: AppContext, projectId: string): InfraGraph {
  const row = ctx.db.select().from(graphs).where(eq(graphs.projectId, projectId)).get();
  return {
    nodes: parseJson(row?.nodesJson, []),
    edges: parseJson(row?.edgesJson, []),
    viewport: parseJson(row?.viewportJson, { x: 0, y: 0, zoom: 1 }),
  };
}

export function snapshot(row: ProjectRow): ProjectSnapshot {
  const settings = parseJson<Record<string, unknown>>(row.settingsJson, {});
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    environment: row.environment,
    settings: settings as ProjectSnapshot['settings'],
  };
}

function serializeProject(row: ProjectRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    environment: row.environment,
    status: row.status,
    settings: parseJson(row.settingsJson, {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function serializeCompilation(row: typeof compilations.$inferSelect) {
  return {
    id: row.id,
    projectId: row.projectId,
    status: row.status,
    files: parseJson(row.filesJson, []),
    diagnostics: parseJson(row.diagnosticsJson, []),
    summary: parseJson(row.summaryJson, {}),
    createdAt: row.createdAt.toISOString(),
  };
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (typeof value !== 'string') return fallback;
  try {
    const parsed = JSON.parse(value) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export async function parseBody<T>(schema: z.ZodType<T>, request: Request): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, 'validation.invalid', 'Request body must be valid JSON.');
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new HttpError(400, 'validation.invalid', 'Request validation failed.', result.error.flatten());
  }
  return result.data;
}

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

export type { ProjectRow };
