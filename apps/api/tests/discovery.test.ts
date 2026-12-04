import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { InstanceDto } from '@infra-builder/api-client';
import { createApp } from '../src/app';
import {
  deriveServiceName,
  liveDiscovery,
  parseContainerLines,
  parseDockerPorts,
  parseLabels,
} from '../src/services/discovery';

const artifactDir = mkdtempSync(join(tmpdir(), 'infra-builder-discovery-'));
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
    body: JSON.stringify({ name: 'Discovery project' }),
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
          data: {
            label: 'api',
            properties: { image: 'ghcr.io/acme/api:1.0.0', containerPort: 3000, port: 8080 },
          },
        },
        {
          id: 'n_pg',
          type: 'database.postgres',
          position: { x: 200, y: 0 },
          data: { label: 'postgres', properties: { version: '16', password: 'secret' } },
        },
        {
          id: 'n_net',
          type: 'docker.network',
          position: { x: 400, y: 0 },
          data: { label: 'app-net', properties: { name: 'app-net' } },
        },
      ],
      edges: [],
    }),
  });
  return id;
}

async function createInstance(app: ReturnType<typeof createApp>, projectId: string) {
  return call<InstanceDto>(app, '/api/instances', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ projectId, name: 'demo', mode: 'simulated' }),
  });
}

const liveInstance: InstanceDto = {
  id: 'inst_live',
  projectId: 'proj',
  name: 'itwrepo',
  pluginId: 'docker-compose',
  mode: 'live',
  host: '172.18.52.11',
  status: 'unknown',
  health: 0,
  detail: { connection: { strategy: 'ssh', user: 'deploy' } },
  createdAt: new Date().toISOString(),
  lastSeenAt: new Date().toISOString(),
};

describe('docker discovery parsing', () => {
  test('parses compose labels and normalises names', () => {
    const result = {
      code: 0,
      stderr: '',
      stdout: [
        JSON.stringify({
          ID: 'abc123',
          Names: 'demo-api-1',
          Image: 'ghcr.io/acme/api:1.0.0',
          State: 'running',
          Status: 'Up 2 hours (healthy)',
          Ports: '0.0.0.0:8080->3000/tcp, [::]:8080->3000/tcp, 3000/tcp',
          Networks: 'demo_app-net',
          Mounts: 'demo_data:/data',
          Labels: 'com.docker.compose.project=demo,com.docker.compose.service=api',
        }),
      ].join('\n'),
    };
    const errors: string[] = [];
    const containers = parseContainerLines(result, errors);
    expect(errors).toHaveLength(0);
    expect(containers).toHaveLength(1);
    expect(containers[0]?.service).toBe('api');
    expect(containers[0]?.project).toBe('demo');
    expect(containers[0]?.health).toBe('healthy');
    expect(containers[0]?.networks).toEqual(['demo_app-net']);
    expect(containers[0]?.ports).toEqual([
      { address: '0.0.0.0', host: 8080, container: 3000, protocol: 'tcp' },
      { address: '[::]', host: 8080, container: 3000, protocol: 'tcp' },
      { container: 3000, protocol: 'tcp' },
    ]);
  });

  test('parses ports, labels and service fallbacks', () => {
    expect(parseDockerPorts('127.0.0.1:9000->9000/udp')).toEqual([
      { address: '127.0.0.1', host: 9000, container: 9000, protocol: 'udp' },
    ]);
    expect(parseDockerPorts(undefined)).toEqual([]);
    expect(parseLabels('a=1,b=two,empty')).toEqual({ a: '1', b: 'two' });
    expect(deriveServiceName('itwrepo-coolify-1', 'itwrepo')).toBe('coolify');
    expect(deriveServiceName('uptime-kuma-1')).toBe('uptime-kuma');
  });

  test('collects live infrastructure over SSH with a read-only executor', async () => {
    const calls: string[][] = [];
    const discovery = await liveDiscovery(liveInstance, async (args) => {
      calls.push(args);
      const command = args.join(' ');
      if (command.includes('docker ps')) {
        return {
          code: 0,
          stderr: '',
          stdout: JSON.stringify({
            ID: 'c1',
            Names: 'itwrepo-gitea-1',
            Image: 'gitea/gitea:1.23.0',
            State: 'running',
            Status: 'Up 3 days',
            Ports: '0.0.0.0:3000->3000/tcp',
            Networks: 'coolify',
            Mounts: '',
            Labels: 'com.docker.compose.project=itwrepo,com.docker.compose.service=gitea',
          }),
        };
      }
      if (command.includes('network ls')) {
        return {
          code: 0,
          stderr: '',
          stdout: JSON.stringify({ ID: 'n1', Name: 'coolify', Driver: 'bridge', Scope: 'local', Internal: 'false' }),
        };
      }
      if (command.includes('volume ls')) {
        return {
          code: 0,
          stderr: '',
          stdout: JSON.stringify({ Name: 'itw-data', Driver: 'local', Mountpoint: '/var/lib/docker/volumes/itw-data' }),
        };
      }
      return { code: 1, stdout: '', stderr: 'unexpected command' };
    });

    expect(discovery.source).toBe('ssh');
    expect(discovery.host).toBe('172.18.52.11');
    expect(discovery.containers[0]?.service).toBe('gitea');
    expect(discovery.networks[0]?.name).toBe('coolify');
    expect(discovery.volumes[0]?.name).toBe('itw-data');
    expect(calls).toHaveLength(3);
    expect(calls.every((args) => args.join(' ').includes('deploy@172.18.52.11'))).toBe(true);
  });

  test('reports command failures without throwing', async () => {
    const discovery = await liveDiscovery(liveInstance, async () => ({
      code: 1,
      stdout: '',
      stderr: 'docker: command not found',
    }));
    expect(discovery.containers).toEqual([]);
    expect(discovery.errors?.length).toBe(3);
    expect(discovery.errors?.[0]).toContain('docker ps failed');
  });
});

describe('discovery API', () => {
  test('runs simulated discovery, persists the report and lists history', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const instance = await createInstance(app, projectId);

    const created = await call<{
      id: string;
      projectId: string;
      instanceId: string;
      source: string;
      score: number;
      inSync: boolean;
      summary: { configured: number; matched: number; unexpected: number };
      changes: { kind: string }[];
      matches: { configuredName: string }[];
    }>(app, `/api/projects/${projectId}/discover`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ instanceId: instance.body.id }),
    });

    expect(created.status).toBe(201);
    expect(created.body.id.startsWith('drift_')).toBe(true);
    expect(created.body.source).toBe('simulated');
    expect(created.body.summary.configured).toBe(2);
    expect(created.body.summary.matched).toBe(2);
    expect(created.body.summary.unexpected).toBe(1);
    expect(created.body.changes.some((change) => change.kind === 'state')).toBe(true);
    expect(created.body.matches.map((match) => match.configuredName)).toEqual(['api', 'postgres']);

    const list = await call<{ discoveries: { id: string }[] }>(
      app,
      `/api/projects/${projectId}/discoveries?instanceId=${instance.body.id}`,
    );
    expect(list.body.discoveries).toHaveLength(1);
    expect(list.body.discoveries[0]?.id).toBe(created.body.id);

    const detail = await call<{ id: string; summary: { configured: number } }>(
      app,
      `/api/discoveries/${created.body.id}`,
    );
    expect(detail.body.summary.configured).toBe(2);

    app.close();
  });

  test('requires a target and scopes instances to the project', async () => {
    const app = createApp({ databasePath: ':memory:', seed: false, artifactDir });
    const projectId = await setupProject(app);
    const otherProject = await call<{ id: string }>(app, '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Other project' }),
    });
    const otherInstance = await createInstance(app, otherProject.body.id);

    const missingTarget = await call<{ error: { code: string } }>(app, `/api/projects/${projectId}/discover`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(missingTarget.status).toBe(400);

    const crossProject = await call<{ error: { code: string } }>(app, `/api/projects/${projectId}/discover`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ instanceId: otherInstance.body.id }),
    });
    expect(crossProject.status).toBe(404);

    const unknownProject = await call<{ error: { code: string } }>(app, '/api/projects/missing/discover', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ connection: { host: '10.0.0.10' } }),
    });
    expect(unknownProject.status).toBe(404);

    app.close();
  });
});
