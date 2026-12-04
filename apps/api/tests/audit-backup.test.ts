import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../src/app';

const artifactDir = mkdtempSync(join(tmpdir(), 'infra-builder-audit-'));
afterAll(() => rmSync(artifactDir, { recursive: true, force: true }));

async function call<T>(
  app: ReturnType<typeof createApp>,
  path: string,
  init?: RequestInit,
): Promise<{ status: number; body: T }> {
  const response = await app.fetch(new Request(`http://localhost${path}`, init));
  return { status: response.status, body: (await response.json()) as T };
}

const service = {
  id: 'n_api',
  type: 'docker.service',
  position: { x: 0, y: 0 },
  data: { label: 'api', properties: { image: 'ghcr.io/acme/api:1.0.0', port: 8080, healthcheck: 'true' } },
};

const postgres = {
  id: 'n_pg',
  type: 'database.postgres',
  position: { x: 200, y: 0 },
  data: { label: 'postgres', properties: { password: 'strong-password-123', database: 'app' } },
};

const rsync = {
  id: 'n_rsync',
  type: 'backup.rsync',
  position: { x: 0, y: 200 },
  data: {
    label: 'nightly-rsync',
    properties: {
      source: '/srv/api',
      destination: 'backup@backups.example.com:/backups/api',
      schedule: '0 2 * * *',
    },
  },
};

const restic = {
  id: 'n_restic',
  type: 'backup.restic',
  position: { x: 200, y: 200 },
  data: {
    label: 'offsite-restic',
    properties: {
      repository: 's3:https://s3.example.com/api-backups',
      passwordSecret: 'RESTIC_PASSWORD',
      paths: '/srv/api\n/etc/api',
      schedule: '0 3 * * *',
      keepDaily: 7,
    },
  },
};

async function setupProject(app: ReturnType<typeof createApp>) {
  const created = await call<{ id: string }>(app, '/api/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Audited stack' }),
  });
  const id = created.body.id;
  await call(app, `/api/projects/${id}/graph`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      nodes: [service, postgres, rsync, restic],
      edges: [
        { id: 'e1', source: 'n_api', target: 'n_pg', kind: 'dependency' },
        { id: 'e2', source: 'n_rsync', target: 'n_pg', kind: 'backup' },
        { id: 'e3', source: 'n_restic', target: 'n_pg', kind: 'backup' },
      ],
    }),
  });
  return id;
}

describe('system information API', () => {
  test('returns simulated collector facts', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const instance = await call<{ id: string }>(app, '/api/instances', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId, name: 'prod-1', mode: 'simulated' }),
    });
    const info = await call<{ facts: { key: string; status?: string }[]; collectedAt: string }>(
      app,
      `/api/instances/${instance.body.id}/system-info`,
    );
    expect(info.status).toBe(200);
    expect(info.body.facts.length).toBeGreaterThan(5);
    expect(info.body.facts.some((fact) => fact.key === 'system.user')).toBe(true);
    expect(info.body.facts.some((fact) => fact.key === 'docker.version')).toBe(true);
    expect(info.body.facts.some((fact) => fact.status === 'warning')).toBe(true);
    expect(Date.parse(info.body.collectedAt)).not.toBeNaN();
    app.close();
  });
});

describe('audit API', () => {
  test('runs a project audit and persists findings', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const run = await call<{
      id: string;
      score: number;
      summary: { total: number };
      findings: { ruleId: string; severity: string }[];
    }>(app, `/api/projects/${projectId}/audits`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(run.status).toBe(201);
    expect(run.body.id).toStartWith('run_');
    expect(run.body.score).toBeGreaterThanOrEqual(0);
    expect(run.body.score).toBeLessThanOrEqual(100);
    expect(run.body.summary.total).toBeGreaterThan(0);

    const history = await call<{ audits: { id: string }[] }>(app, `/api/projects/${projectId}/audits`);
    expect(history.body.audits).toHaveLength(1);

    const one = await call<{ findings: unknown[]; summary: { total: number } }>(app, `/api/audits/${run.body.id}`);
    expect(one.body.findings.length).toBe(run.body.findings.length);
    app.close();
  });

  test('collects instance facts during an audit', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const instance = await call<{ id: string }>(app, '/api/instances', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId, name: 'prod-1', mode: 'simulated' }),
    });
    const run = await call<{ facts: { key: string }[]; findings: { ruleId: string }[] }>(
      app,
      `/api/projects/${projectId}/audits`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ instanceId: instance.body.id }),
      },
    );
    expect(run.body.facts.length).toBeGreaterThan(5);
    expect(run.body.facts.some((fact) => fact.key === 'system.user')).toBe(true);
    expect(run.body.findings.some((finding) => finding.ruleId.startsWith('system.'))).toBe(true);
    app.close();
  });
});

describe('backup API', () => {
  test('lists providers, policies and runs a backup', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);

    const providers = await call<{ providers: { id: string; componentType: string }[] }>(
      app,
      '/api/backups/providers',
    );
    expect(providers.body.providers.map((provider) => provider.id).sort()).toEqual(['restic', 'rsync']);

    const overview = await call<{
      nodes: { nodeId: string; provider: string; schedule: string }[];
      runs: unknown[];
    }>(app, `/api/projects/${projectId}/backups`);
    expect(overview.body.nodes).toHaveLength(2);
    expect(overview.body.runs).toHaveLength(0);

    const run = await call<{ run: { status: string; bytes: number; provider: string } }>(
      app,
      `/api/projects/${projectId}/backups/n_restic/run`,
      { method: 'POST' },
    );
    expect(run.body.run.status).toBe('success');
    expect(run.body.run.bytes).toBeGreaterThan(0);
    expect(run.body.run.provider).toBe('restic');

    const history = await call<{ runs: { id: string }[] }>(app, `/api/projects/${projectId}/backup-runs`);
    expect(history.body.runs).toHaveLength(1);

    const activity = await call<{ activity: { source: string }[] }>(app, `/api/activity?limit=10`);
    expect(activity.body.activity.some((entry) => entry.source === 'backup')).toBe(true);
    app.close();
  });

  test('rejects non-backup nodes', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const run = await call<{ error: { code: string } }>(app, `/api/projects/${projectId}/backups/n_api/run`, {
      method: 'POST',
    });
    expect(run.status).toBe(404);
    app.close();
  });
});

describe('seeded workspace integration', () => {
  test('simulates and compiles the full demo including backups', async () => {
    const app = createApp({ databasePath: ':memory:', seed: true, artifactDir });
    const list = await call<{ projects: { id: string }[] }>(app, '/api/projects');
    const projectId = list.body.projects[0]!.id;

    const simulation = await call<{ ok: boolean; summary: { nodes: number; backups: number } }>(
      app,
      `/api/projects/${projectId}/simulate`,
      { method: 'POST' },
    );
    expect(simulation.body.ok).toBe(true);
    expect(simulation.body.summary.nodes).toBe(10);
    expect(simulation.body.summary.backups).toBe(2);

    const compile = await call<{ ok: boolean; files: { path: string }[] }>(app, `/api/projects/${projectId}/compile`, {
      method: 'POST',
    });
    expect(compile.body.ok).toBe(true);
    const paths = compile.body.files.map((file) => file.path);
    expect(paths).toContain('docker-compose.yml');
    expect(paths).toContain('backup/rsync-nightly-rsync.sh');
    expect(paths).toContain('backup/restic-offsite-restic.sh');
    expect(paths).toContain('nginx/nginx.conf');
    app.close();
  });
});
