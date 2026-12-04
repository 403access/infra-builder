import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { activity, instances, projects } from '@infra-builder/db';
import type { InstanceDto } from '@infra-builder/api-client';
import type { AppContext } from '../context';
import type { Router } from '../router';
import { HttpError, json, notFound, sseStream } from '../http';
import { loadGraph, parseBody, parseJson } from './projects';
import {
  runnerFor,
  type ActionInput,
  type ExecFn,
} from '../services/runner';

const createInstanceSchema = z
  .object({
    projectId: z.string().min(1),
    name: z.string().trim().min(2).max(80),
    mode: z.enum(['simulated', 'live']).default('simulated'),
    host: z.string().trim().max(255).optional(),
    pluginId: z.string().default('docker-compose'),
    connection: z
      .object({
        strategy: z.literal('ssh'),
        user: z.string().min(1).max(64).default('root'),
        port: z.number().int().min(1).max(65535).optional(),
        identityFile: z.string().max(500).optional(),
      })
      .optional(),
  })
  .refine((value) => value.mode !== 'live' || Boolean(value.host), {
    message: 'Live instances require a host.',
    path: ['host'],
  });

const updateInstanceSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  host: z.string().trim().max(255).optional(),
});

const actionSchema = z.object({
  action: z.enum(['start', 'stop', 'restart', 'pull', 'exec']),
  service: z.string().max(120).optional(),
  command: z.string().max(500).optional(),
  confirm: z.boolean().optional(),
});

type InstanceRow = typeof instances.$inferSelect;

export function registerInstanceRoutes(router: Router, ctx: AppContext, exec?: ExecFn) {  router.get('/api/instances', (_request, _params, url) => {
    const projectId = url.searchParams.get('projectId');
    const rows = projectId
      ? ctx.db.select().from(instances).where(eq(instances.projectId, projectId)).all()
      : ctx.db.select().from(instances).all();
    return json({ instances: rows.map(instanceToDto) });
  });

  router.post('/api/instances', async (request) => {
    const input = await parseBody(createInstanceSchema, request);
    const project = ctx.db.select().from(projects).where(eq(projects.id, input.projectId)).get();
    if (!project) return notFound(`Project "${input.projectId}" was not found.`);

    const id = `inst_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date();
    const graph = loadGraph(ctx, input.projectId);
    const services = deriveServices(graph);
    const detail = {
      services,
      region: input.mode === 'simulated' ? 'local-simulation' : 'remote',
      composeVersion: '2.29.7',
      cpu: 8,
      memoryGb: 16,
      ...(input.connection ? { connection: input.connection } : {}),
    };

    ctx.db
      .insert(instances)
      .values({
        id,
        projectId: input.projectId,
        name: input.name,
        pluginId: input.pluginId,
        mode: input.mode,
        host: input.host ?? null,
        status: input.mode === 'live' ? 'unknown' : 'online',
        health: input.mode === 'live' ? 0 : 96,
        detailJson: JSON.stringify(detail),
        createdAt: now,
        lastSeenAt: now,
      })
      .run();

    await recordActivity(ctx, {
      instanceId: id,
      projectId: input.projectId,
      level: 'info',
      source: 'system',
      message: `Instance "${input.name}" registered in ${input.mode} mode.`,
    });

    const row = ctx.db.select().from(instances).where(eq(instances.id, id)).get()!;
    return json(instanceToDto(row), { status: 201 });
  });

  router.get('/api/instances/:id', async (_request, params) => {
    const row = ctx.db.select().from(instances).where(eq(instances.id, params.id!)).get();
    if (!row) return notFound(`Instance "${params.id}" was not found.`);
    const dto = instanceToDto(row);
    const runner = runnerFor(dto, exec);
    const [healthSnapshot, containers] = await Promise.all([runner.health(dto), runner.containers(dto)]);
    return json({ ...dto, healthSnapshot, containers });
  });

  router.patch('/api/instances/:id', async (request, params) => {
    const row = ctx.db.select().from(instances).where(eq(instances.id, params.id!)).get();
    if (!row) return notFound(`Instance "${params.id}" was not found.`);
    const input = await parseBody(updateInstanceSchema, request);
    ctx.db
      .update(instances)
      .set({
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.host !== undefined ? { host: input.host } : {}),
        lastSeenAt: new Date(),
      })
      .where(eq(instances.id, params.id!))
      .run();
    return json(instanceToDto(ctx.db.select().from(instances).where(eq(instances.id, params.id!)).get()!));
  });

  router.delete('/api/instances/:id', (_request, params) => {
    const row = ctx.db.select().from(instances).where(eq(instances.id, params.id!)).get();
    if (!row) return notFound(`Instance "${params.id}" was not found.`);
    ctx.db.delete(instances).where(eq(instances.id, params.id!)).run();
    return json({ deleted: true });
  });

  router.get('/api/instances/:id/health', async (_request, params) => {
    const dto = requireInstance(ctx, params.id!);
    return json(await runnerFor(dto, exec).health(dto));
  });

  router.get('/api/instances/:id/health/stream', (request, params) => {
    const dto = requireInstance(ctx, params.id!);
    const runner = runnerFor(dto, exec);
    return sseStream((send) => {
      let stopped = false;
      const push = async () => {
        if (stopped) return;
        try {
          send('health', await runner.health(dto));
        } catch (error) {
          send('error', { message: error instanceof Error ? error.message : 'health check failed' });
        }
      };
      void push();
      const timer = setInterval(() => void push(), 3000);
      return () => {
        stopped = true;
        clearInterval(timer);
      };
    }, request.signal);
  });

  router.get('/api/instances/:id/containers', async (_request, params) => {
    const dto = requireInstance(ctx, params.id!);
    return json({ containers: await runnerFor(dto, exec).containers(dto) });
  });

  router.get('/api/instances/:id/logs/stream', async (request, params, url) => {
    const dto = requireInstance(ctx, params.id!);
    const runner = runnerFor(dto, exec);
    const service = url.searchParams.get('service') ?? undefined;
    const history = await runner.logs(dto, { service, limit: 30 });
    return sseStream((send) => {
      let stopped = false;
      for (const line of history) send('log', line);
      const timer = setInterval(async () => {
        if (stopped) return;
        try {
          const lines = await runner.logs(dto, { service, limit: 1 });
          for (const line of lines) send('log', line);
        } catch (error) {
          send('error', { message: error instanceof Error ? error.message : 'log stream failed' });
        }
      }, 900);
      return () => {
        stopped = true;
        clearInterval(timer);
      };
    }, request.signal);
  });

  router.post('/api/instances/:id/actions', async (request, params) => {
    const dto = requireInstance(ctx, params.id!);
    const input = (await parseBody(actionSchema, request)) as ActionInput;
    if ((input.action === 'stop' || input.action === 'exec') && !input.confirm) {
      throw new HttpError(
        400,
        'action.confirmation_required',
        `The "${input.action}" action requires explicit confirmation.`,
      );
    }
    if (input.action === 'exec' && !input.command?.trim()) {
      throw new HttpError(400, 'validation.invalid', 'The exec action requires a command.');
    }
    if (input.service && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(input.service)) {
      throw new HttpError(400, 'validation.invalid', 'Invalid service name.');
    }

    await recordActivity(ctx, {
      instanceId: dto.id,
      projectId: dto.projectId,
      level: 'info',
      source: 'admin',
      message: `Requested ${input.action}${input.service ? ` on ${input.service}` : ''}.`,
    });

    let result;
    try {
      result = await runnerFor(dto, exec).action(dto, input);
    } catch (error) {
      result = {
        ok: false,
        message: error instanceof Error ? error.message : 'Action failed.',
      };
    }

    const now = new Date();
    ctx.db
      .update(instances)
      .set({
        lastSeenAt: now,
        ...(input.action === 'stop' && !input.service
          ? { status: 'offline', health: 0 }
          : input.action === 'start' || input.action === 'restart'
            ? { status: 'online', health: 96 }
            : {}),
      })
      .where(eq(instances.id, dto.id))
      .run();

    await recordActivity(ctx, {
      instanceId: dto.id,
      projectId: dto.projectId,
      level: result.ok ? 'info' : 'error',
      source: 'admin',
      message: result.message,
      metadata: { action: input.action, service: input.service ?? null, ok: result.ok },
    });

    const updated = ctx.db.select().from(instances).where(eq(instances.id, dto.id)).get()!;
    return json({ ...result, instance: instanceToDto(updated) });
  });

  router.get('/api/activity', (_request, _params, url) => {
    const instanceId = url.searchParams.get('instanceId');
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get('limit') ?? 50)));
    const query = ctx.db.select().from(activity);
    const rows = instanceId
      ? query.where(eq(activity.instanceId, instanceId)).orderBy(desc(activity.createdAt)).limit(limit).all()
      : query.orderBy(desc(activity.createdAt)).limit(limit).all();
    return json({
      activity: rows.map((row) => ({
        id: row.id,
        instanceId: row.instanceId,
        projectId: row.projectId,
        level: row.level,
        source: row.source,
        message: row.message,
        metadata: parseJson(row.metadataJson, {}),
        createdAt: row.createdAt.toISOString(),
      })),
    });
  });
}

function requireInstance(ctx: AppContext, id: string): InstanceDto {
  const row = ctx.db.select().from(instances).where(eq(instances.id, id)).get();
  if (!row) throw new HttpError(404, 'not_found', `Instance "${id}" was not found.`);
  return instanceToDto(row);
}

export function instanceToDto(row: InstanceRow): InstanceDto {
  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    pluginId: row.pluginId,
    mode: row.mode,
    host: row.host,
    status: row.status,
    health: row.health,
    detail: parseJson<Record<string, unknown>>(row.detailJson, {}),
    createdAt: row.createdAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
  };
}

function deriveServices(graph: ReturnType<typeof loadGraph>): string[] {
  const services = graph.nodes
    .filter((node) =>
      ['docker.service', 'database.postgres', 'database.redis', 'proxy.nginx', 'logging.loki'].includes(node.type),
    )
    .map((node) => node.data.label || node.type);
  return services.length > 0 ? services : ['api', 'worker', 'postgres', 'redis', 'edge-proxy'];
}

async function recordActivity(
  ctx: AppContext,
  input: {
    instanceId: string;
    projectId: string;
    level: 'info' | 'warn' | 'error' | 'debug';
    source: string;
    message: string;
    metadata?: Record<string, unknown>;
  },
) {
  ctx.db
    .insert(activity)
    .values({
      id: `act_${crypto.randomUUID().slice(0, 10)}`,
      instanceId: input.instanceId,
      projectId: input.projectId,
      level: input.level,
      source: input.source,
      message: input.message,
      metadataJson: JSON.stringify(input.metadata ?? {}),
      createdAt: new Date(),
    })
    .run();
}
