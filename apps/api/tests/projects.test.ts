import { afterAll, describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../src/app';

const artifactDir = mkdtempSync(join(tmpdir(), 'infra-builder-api-'));
afterAll(() => rmSync(artifactDir, { recursive: true, force: true }));

function makeApp() {
  return createApp({ databasePath: ':memory:', seed: false, artifactDir });
}

async function call<T>(
  app: ReturnType<typeof createApp>,
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: T }> {
  const response = await app.fetch(new Request(`http://localhost${path}`, init));
  const body = (await response.json()) as T;
  return { status: response.status, body };
}

const serviceNode = {
  id: 'node_api',
  type: 'docker.service',
  position: { x: 100, y: 100 },
  data: {
    label: 'api',
    properties: {
      image: 'ghcr.io/acme/api:1.4.2',
      containerPort: 8080,
      port: 8080,
      healthcheck: 'curl -fsS http://localhost:8080/healthz',
      memoryLimitMb: 512,
    },
  },
};

const networkNode = {
  id: 'node_net',
  type: 'docker.network',
  position: { x: 0, y: 0 },
  data: { label: 'app-net', properties: { name: 'app-net', driver: 'bridge' } },
};

describe('api projects', () => {
  test('creates, lists, updates and deletes projects', async () => {
    const app = makeApp();
    const created = await call<{ id: string; name: string; graph: { version: number } }>(app, '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Checkout', description: 'Shop stack', environment: 'staging' }),
    });
    expect(created.status).toBe(201);
    expect(created.body.name).toBe('Checkout');
    expect(created.body.graph.version).toBe(1);

    const list = await call<{ projects: { id: string; nodeCount: number }[] }>(app, '/api/projects');
    expect(list.body.projects).toHaveLength(1);
    expect(list.body.projects[0]?.nodeCount).toBe(0);

    const updated = await call<{ environment: string; settings: Record<string, unknown> }>(
      app,
      `/api/projects/${created.body.id}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ environment: 'production', settings: { domain: 'shop.example.com' } }),
      },
    );
    expect(updated.body.environment).toBe('production');
    expect(updated.body.settings.domain).toBe('shop.example.com');

    const deleted = await call<{ deleted: boolean }>(app, `/api/projects/${created.body.id}`, { method: 'DELETE' });
    expect(deleted.body.deleted).toBe(true);
    const missing = await call<{ error: { code: string } }>(app, `/api/projects/${created.body.id}`);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('not_found');
    app.close();
  });

  test('rejects invalid project input', async () => {
    const app = makeApp();
    const result = await call<{ error: { code: string; details: unknown } }>(app, '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'x' }),
    });
    expect(result.status).toBe(400);
    expect(result.body.error.code).toBe('validation.invalid');
    expect(result.body.error.details).toBeDefined();
    app.close();
  });

  test('saves a graph and increments revisions', async () => {
    const app = makeApp();
    const created = await call<{ id: string }>(app, '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Graph project' }),
    });
    const id = created.body.id;
    const saved = await call<{ graph: { version: number; nodes: unknown[] } }>(app, `/api/projects/${id}/graph`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nodes: [serviceNode, networkNode],
        edges: [{ id: 'e1', source: 'node_net', target: 'node_api', kind: 'traffic' }],
        viewport: { x: 20, y: 10, zoom: 0.9 },
        label: 'first save',
      }),
    });
    expect(saved.body.graph.version).toBe(2);
    expect(saved.body.graph.nodes).toHaveLength(2);

    const second = await call<{ graph: { version: number } }>(app, `/api/projects/${id}/graph`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ nodes: [serviceNode], edges: [] }),
    });
    expect(second.body.graph.version).toBe(3);

    const detail = await call<{ revisions: { label: string }[]; graph: { version: number } }>(
      app,
      `/api/projects/${id}`,
    );
    expect(detail.body.graph.version).toBe(3);
    expect(detail.body.revisions).toHaveLength(2);
    expect(detail.body.revisions[0]?.label).toBe('autosave');
    app.close();
  });

  test('simulates and compiles a graph, persisting artifacts', async () => {
    const app = makeApp();
    const created = await call<{ id: string }>(app, '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Compiled stack' }),
    });
    const id = created.body.id;
    await call(app, `/api/projects/${id}/graph`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nodes: [serviceNode, networkNode],
        edges: [{ id: 'e1', source: 'node_net', target: 'node_api' }],
      }),
    });

    const simulation = await call<{ ok: boolean; summary: { nodes: number; readiness: number } }>(
      app,
      `/api/projects/${id}/simulate`,
      { method: 'POST' },
    );
    expect(simulation.status).toBe(200);
    expect(simulation.body.ok).toBe(true);
    expect(simulation.body.summary.nodes).toBe(2);

    const compiled = await call<{ ok: boolean; id: string; files: { path: string; content: string }[] }>(
      app,
      `/api/projects/${id}/compile`,
      { method: 'POST' },
    );
    expect(compiled.status).toBe(200);
    expect(compiled.body.ok).toBe(true);
    expect(compiled.body.files.map((file) => file.path)).toContain('docker-compose.yml');
    const compose = compiled.body.files.find((file) => file.path === 'docker-compose.yml')!;
    expect(compose.content).toContain('ghcr.io/acme/api:1.4.2');
    expect(existsSync(join(artifactDir, id, compiled.body.id, 'docker-compose.yml'))).toBe(true);

    const history = await call<{ compilations: { id: string; status: string }[] }>(
      app,
      `/api/projects/${id}/compilations`,
    );
    expect(history.body.compilations).toHaveLength(1);
    expect(history.body.compilations[0]?.status).toBe('success');

    const one = await call<{ files: unknown[] }>(app, `/api/compilations/${compiled.body.id}`);
    expect(one.body.files).toHaveLength(compiled.body.files.length);
    app.close();
  });

  test('records failed compilations without writing artifacts', async () => {
    const app = makeApp();
    const created = await call<{ id: string }>(app, '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Broken stack' }),
    });
    const id = created.body.id;
    await call(app, `/api/projects/${id}/graph`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nodes: [
          {
            ...serviceNode,
            data: { label: 'api', properties: { image: '' } },
          },
        ],
        edges: [],
      }),
    });
    const compiled = await call<{ ok: boolean; id: string; files: unknown[] }>(
      app,
      `/api/projects/${id}/compile`,
      { method: 'POST' },
    );
    expect(compiled.body.ok).toBe(false);
    expect(compiled.body.files).toHaveLength(0);
    expect(existsSync(join(artifactDir, id, compiled.body.id))).toBe(false);
    app.close();
  });

  test('exposes both seeded demo workspaces', async () => {
    const app = createApp({ databasePath: ':memory:', seed: true, artifactDir });
    const list = await call<{ projects: { name: string; nodeCount: number }[] }>(app, '/api/projects');
    expect(list.body.projects).toHaveLength(2);
    expect(list.body.projects[0]?.name).toBe('Acme Commerce Platform');
    expect(list.body.projects[0]?.nodeCount).toBe(10);
    const itWorks = list.body.projects.find((project) => project.name === 'IT Works - Dev Infrastructure');
    expect(itWorks?.nodeCount).toBe(16);
    app.close();
  });

  test('simulates and compiles the IT Works demo', async () => {
    const app = createApp({ databasePath: ':memory:', seed: true, artifactDir });
    const simulated = await call<{
      ok: boolean;
      summary: { readiness: number; errors: number; warnings: number };
    }>(app, '/api/projects/proj_itw_dev/simulate', { method: 'POST' });
    expect(simulated.body.ok).toBe(true);
    expect(simulated.body.summary.errors).toBe(0);
    expect(simulated.body.summary.warnings).toBe(3);
    expect(simulated.body.summary.readiness).toBeGreaterThanOrEqual(80);

    const compiled = await call<{ ok: boolean; files: { path: string }[] }>(
      app,
      '/api/projects/proj_itw_dev/compile',
      { method: 'POST' },
    );
    expect(compiled.body.ok).toBe(true);
    expect(compiled.body.files.map((file) => file.path)).toContain('docker-compose.yml');
    expect(compiled.body.files.map((file) => file.path)).toContain('nginx/nginx.conf');
    app.close();
  });
});
