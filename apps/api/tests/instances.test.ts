import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../src/app';

const artifactDir = mkdtempSync(join(tmpdir(), 'infra-builder-ops-'));
afterAll(() => rmSync(artifactDir, { recursive: true, force: true }));

async function call<T>(
  app: ReturnType<typeof createApp>,
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: T }> {
  const response = await app.fetch(new Request(`http://localhost${path}`, init));
  return { status: response.status, body: (await response.json()) as T };
}

async function setupProject(app: ReturnType<typeof createApp>) {
  const project = await call<{ id: string }>(app, '/api/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Ops project' }),
  });
  const id = project.body.id;
  await call(app, `/api/projects/${id}/graph`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nodes: [
        {
          id: 'n_api',
          type: 'docker.service',
          position: { x: 0, y: 0 },
          data: { label: 'api', properties: { image: 'ghcr.io/acme/api:1.0.0' } },
        },
        {
          id: 'n_pg',
          type: 'database.postgres',
          position: { x: 200, y: 0 },
          data: { label: 'postgres', properties: { password: 'strong-password-123' } },
        },
      ],
      edges: [],
    }),
  });
  return id;
}

async function createInstance(app: ReturnType<typeof createApp>, projectId: string, mode: 'simulated' | 'live' = 'simulated') {
  return call<{ id: string; name: string; mode: string; status: string }>(app, '/api/instances', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      projectId,
      name: mode === 'live' ? 'live-1' : 'prod-1',
      mode,
      ...(mode === 'live' ? { host: '10.0.0.10', connection: { strategy: 'ssh', user: 'deploy' } } : {}),
    }),
  });
}

describe('instance API', () => {
  test('creates, lists and inspects a simulated instance', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const created = await createInstance(app, projectId);
    expect(created.status).toBe(201);
    expect(created.body.mode).toBe('simulated');
    expect(created.body.status).toBe('online');

    const list = await call<{ instances: { id: string }[] }>(app, `/api/instances?projectId=${projectId}`);
    expect(list.body.instances).toHaveLength(1);

    const detail = await call<{
      id: string;
      healthSnapshot: { status: string; containers: { service: string }[]; health: number };
      containers: { service: string }[];
    }>(app, `/api/instances/${created.body.id}`);
    expect(detail.body.id).toBe(created.body.id);
    expect(detail.body.healthSnapshot.containers.length).toBeGreaterThan(0);
    expect(detail.body.containers.map((container) => container.service)).toContain('api');
    expect(detail.body.healthSnapshot.health).toBeGreaterThan(0);

    const health = await call<{ instanceId: string; health: number }>(app, `/api/instances/${created.body.id}/health`);
    expect(health.body.instanceId).toBe(created.body.id);
    app.close();
  });

  test('streams health via SSE', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const created = await createInstance(app, projectId);
    const response = await app.fetch(
      new Request(`http://localhost/api/instances/${created.body.id}/health/stream`),
    );
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const reader = response.body!.getReader();
    const { value } = await reader.read();
    const text = new TextDecoder().decode(value);
    expect(text).toContain('event: health');
    expect(text).toContain('"instanceId"');
    await reader.cancel();
    app.close();
  });

  test('requires confirmation for dangerous actions and records activity', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const created = await createInstance(app, projectId);

    const rejected = await call<{ error: { code: string } }>(app, `/api/instances/${created.body.id}/actions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'stop' }),
    });
    expect(rejected.status).toBe(400);
    expect(rejected.body.error.code).toBe('action.confirmation_required');

    const restarted = await call<{ ok: boolean; message: string; instance: { status: string } }>(
      app,
      `/api/instances/${created.body.id}/actions`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'restart' }),
      },
    );
    expect(restarted.body.ok).toBe(true);
    expect(restarted.body.instance.status).toBe('online');

    const stopped = await call<{ ok: boolean; instance: { status: string; health: number } }>(
      app,
      `/api/instances/${created.body.id}/actions`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'stop', confirm: true }),
      },
    );
    expect(stopped.body.instance.status).toBe('offline');
    expect(stopped.body.instance.health).toBe(0);

    const activity = await call<{ activity: { message: string; level: string }[] }>(
      app,
      `/api/activity?instanceId=${created.body.id}`,
    );
    expect(activity.body.activity.length).toBeGreaterThanOrEqual(4);
    expect(activity.body.activity.some((entry) => entry.message.includes('restart'))).toBe(true);
    app.close();
  });

  test('guards live actions without SSH configuration', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const created = await call<{ id: string }>(app, '/api/instances', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId, name: 'live-1', mode: 'live', host: '10.0.0.10' }),
    });
    const live = await call<{ id: string }>(app, `/api/instances/${created.body.id}`);
    expect(live.body.id).toBe(created.body.id);

    const action = await call<{ ok: boolean; message: string }>(app, `/api/instances/${created.body.id}/actions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'restart' }),
    });
    expect(action.status).toBe(200);
    expect(action.body.ok).toBe(false);
    expect(action.body.message).toContain('SSH');
    app.close();
  });

  test('deletes an instance and cascades activity', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const created = await createInstance(app, projectId);
    const deleted = await call<{ deleted: boolean }>(app, `/api/instances/${created.body.id}`, { method: 'DELETE' });
    expect(deleted.body.deleted).toBe(true);
    const missing = await call<{ error: { code: string } }>(app, `/api/instances/${created.body.id}`);
    expect(missing.status).toBe(404);
    app.close();
  });
});
