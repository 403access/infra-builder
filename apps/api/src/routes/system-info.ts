import { eq } from 'drizzle-orm';
import { instances, projects } from '@infra-builder/db';
import type { InstanceDto } from '@infra-builder/api-client';
import type { SystemFact } from '@infra-builder/core';
import type { AppContext } from '../context';
import type { Router } from '../router';
import { HttpError, json } from '../http';
import { instanceToDto } from './instances';
import { remoteExec, type ExecFn } from '../services/runner';
import { snapshot } from './projects';

export function registerSystemInfoRoutes(router: Router, ctx: AppContext, exec?: ExecFn) {
  router.get('/api/instances/:id/system-info', async (_request, params) => {
    const instance = requireInstance(ctx, params.id!);
    const project = ctx.db.select().from(projects).where(eq(projects.id, instance.projectId)).get();
    const start = performance.now();
    const facts = await ctx.registry.collect({
      target: {
        id: instance.id,
        name: instance.name,
        host: instance.host ?? undefined,
        mode: instance.mode,
        pluginId: instance.pluginId,
        connection: instance.detail.connection as Record<string, never> | undefined,
      },
      project: project ? snapshot(project) : undefined,
      run: remoteExec(instance, exec),
    });
    return json({
      facts: sortFacts(facts),
      collectedAt: new Date().toISOString(),
      durationMs: Math.round(performance.now() - start),
    });
  });
}

export async function collectInstanceFacts(
  ctx: AppContext,
  instanceId: string,
  exec?: ExecFn,
): Promise<{ instance: InstanceDto; facts: SystemFact[] }> {
  const instance = requireInstance(ctx, instanceId);
  const project = ctx.db.select().from(projects).where(eq(projects.id, instance.projectId)).get();
  const facts = await ctx.registry.collect({
    target: {
      id: instance.id,
      name: instance.name,
      host: instance.host ?? undefined,
      mode: instance.mode,
      pluginId: instance.pluginId,
    },
    project: project ? snapshot(project) : undefined,
    run: remoteExec(instance, exec),
  });
  return { instance, facts: sortFacts(facts) };
}

function requireInstance(ctx: AppContext, id: string): InstanceDto {
  const row = ctx.db.select().from(instances).where(eq(instances.id, id)).get();
  if (!row) throw new HttpError(404, 'not_found', `Instance "${id}" was not found.`);
  return instanceToDto(row);
}

function sortFacts(facts: SystemFact[]): SystemFact[] {
  const order = ['system', 'permissions', 'docker'];
  return [...facts].sort((a, b) => {
    const left = order.indexOf(a.collector);
    const right = order.indexOf(b.collector);
    return (left === -1 ? 99 : left) - (right === -1 ? 99 : right) || a.label.localeCompare(b.label);
  });
}
