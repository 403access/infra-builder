import { describe, expect, test } from 'bun:test';
import {
  compileGraph,
  createNode,
  runAudit,
  simulateGraph,
  type CanvasEdge,
  type InfraGraph,
  type JsonValue,
  type ProjectSnapshot,
} from '@infra-builder/core';
import { parse } from 'yaml';
import { components, dockerComposePlugin } from '../src/index';
import type { ComponentDefinition } from '@infra-builder/core';

const project: ProjectSnapshot = {
  id: 'proj_test',
  name: 'Test Commerce',
  description: 'Test',
  environment: 'test',
  settings: {},
};

function def(type: string): ComponentDefinition {
  const found = components.find((component) => component.type === type);
  if (!found) throw new Error(`Missing component ${type}`);
  return found;
}

function node(type: string, id: string, x: number, y: number, label: string, properties: Record<string, unknown> = {}) {
  return createNode(def(type), { x, y }, { id, label, properties: properties as Record<string, JsonValue> });
}

function graph(nodes: InfraGraph['nodes'], edges: CanvasEdge[] = []): InfraGraph {
  return { nodes, edges };
}

function topology(): InfraGraph {
  return graph(
    [
      node('proxy.nginx', 'proxy', 0, 0, 'edge', {
        serverName: 'shop.example.com',
        tls: true,
        listenPort: 443,
      }),
      node('docker.service', 'api', 300, 0, 'api', {
        image: 'ghcr.io/acme/api:1.4.2',
        containerPort: 8080,
        port: 8080,
        replicas: 2,
        memoryLimitMb: 512,
        healthcheck: 'curl -fsS http://localhost:8080/healthz',
        environment: 'NODE_ENV=production',
      }),
      node('database.postgres', 'pg', 600, 0, 'postgres', {
        password: 'correct-horse-battery-staple-42',
        database: 'shop',
        user: 'shop',
        volumeName: 'shop-data',
      }),
      node('database.redis', 'redis', 600, 200, 'redis', {
        password: 'redis-strong-password-42',
        port: '',
      }),
      node('docker.volume', 'vol', 900, 0, 'shop-data', { name: 'shop-data', sizeGb: 50 }),
      node('docker.network', 'net', 0, 300, 'shop-net', { name: 'shop-net', driver: 'bridge' }),
      node('logging.loki', 'loki', 300, 300, 'loki', { port: 3100 }),
    ],
    [
      { id: 'e1', source: 'proxy', target: 'api', kind: 'traffic' },
      { id: 'e2', source: 'api', target: 'pg', kind: 'dependency' },
      { id: 'e3', source: 'api', target: 'redis', kind: 'dependency' },
      { id: 'e4', source: 'api', target: 'loki', kind: 'traffic' },
      { id: 'e5', source: 'pg', target: 'vol', kind: 'volume' },
      { id: 'e6', source: 'net', target: 'api', kind: 'traffic' },
    ],
  );
}

describe('docker compose compiler', () => {
  test('compiles a full stack', async () => {
    const result = await compileGraph(project, topology(), [dockerComposePlugin]);
    expect(result.ok).toBe(true);
    expect(result.files.map((file) => file.path)).toEqual([
      '.env',
      'COMPILE-MANIFEST.json',
      'README.md',
      'docker-compose.yml',
      'loki/local-config.yaml',
      'nginx/nginx.conf',
    ]);
    const compose = parse(result.files.find((file) => file.path === 'docker-compose.yml')!.content) as {
      name: string;
      services: Record<string, Record<string, unknown>>;
      networks: Record<string, unknown>;
      volumes: Record<string, unknown>;
    };
    expect(compose.name).toBe('test-commerce');
    expect(Object.keys(compose.services).sort()).toEqual(['api', 'edge', 'loki', 'postgres', 'redis']);
    expect(compose.services.api?.ports).toEqual(['8080:8080']);
    expect(compose.services.api?.image).toBe('ghcr.io/acme/api:1.4.2');
    expect(compose.services.api?.deploy).toMatchObject({ replicas: 2 });
    expect(compose.services.postgres?.environment).toMatchObject({
      POSTGRES_DB: 'shop',
      POSTGRES_PASSWORD: '${POSTGRES_PASSWORD}',
    });
    expect(compose.services.edge?.ports).toEqual(['80:80', '443:443']);
    expect(compose.networks['shop-net']).toMatchObject({ driver: 'bridge' });
    expect(compose.volumes['shop-data']).toBeDefined();
  });

  test('generates secret-aware env and nginx configuration', async () => {
    const result = await compileGraph(project, topology(), [dockerComposePlugin]);
    const env = result.files.find((file) => file.path === '.env')!.content;
    expect(env).toContain('POSTGRES_PASSWORD=correct-horse-battery-staple-42');
    expect(env).toContain('REDIS_PASSWORD=redis-strong-password-42');
    expect(env).toContain('WARNING');
    const compose = result.files.find((file) => file.path === 'docker-compose.yml')!.content;
    expect(compose).not.toContain('correct-horse-battery-staple-42');
    expect(compose).not.toContain('redis-strong-password-42');

    const nginx = result.files.find((file) => file.path === 'nginx/nginx.conf')!.content;
    expect(nginx).toContain('upstream edge_upstream');
    expect(nginx).toContain('server api:8080;');
    expect(nginx).toContain('server_name shop.example.com;');
    expect(nginx).toContain('listen 443 ssl;');
  });

  test('rejects a stack without services', async () => {
    const onlyNetwork = graph([node('docker.network', 'net', 0, 0, 'net')]);
    const result = await compileGraph(project, onlyNetwork, [dockerComposePlugin]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === 'compose.no-services')).toBe(true);
  });

  test('assigns network membership from canvas connections', async () => {
    const result = await compileGraph(project, topology(), [dockerComposePlugin]);
    const compose = parse(result.files.find((file) => file.path === 'docker-compose.yml')!.content) as {
      services: Record<string, { networks?: string[] }>;
    };
    expect(compose.services.api?.networks).toEqual(['shop-net']);
  });
});

describe('docker compose simulator', () => {
  test('collects ports, endpoints and resources', async () => {
    const result = await simulateGraph(project, topology(), [dockerComposePlugin]);
    expect(result.ok).toBe(true);
    expect(result.ports.map((port) => port.port)).toEqual(expect.arrayContaining([80, 443, 8080, 3100]));
    expect(result.endpoints.some((endpoint) => endpoint.url === 'https://shop.example.com')).toBe(true);
    expect(result.resources.storageGb).toBeGreaterThanOrEqual(50);
    expect(result.summary.services).toBe(5);
  });

  test('detects host port conflicts across components', async () => {
    const conflict = graph(
      [
        node('docker.service', 'a', 0, 0, 'a', { image: 'nginx:1.27', port: 8080, healthcheck: 'true' }),
        node('docker.service', 'b', 100, 0, 'b', { image: 'nginx:1.27', port: 8080, healthcheck: 'true' }),
      ],
      [],
    );
    const result = await simulateGraph(project, conflict, [dockerComposePlugin]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === 'simulation.port-conflict')).toBe(true);
  });

  test('warns about weak passwords, exposed databases and missing health checks', async () => {
    const risky = graph([
      node('database.postgres', 'pg', 0, 0, 'postgres', { password: 'password', port: 5432 }),
      node('docker.service', 'app', 200, 0, 'app', {
        image: 'app:latest',
        port: 8080,
        networkMode: 'host',
        privileged: true,
        healthcheck: '',
        environment: 'API_TOKEN=super-secret-value',
      }),
    ]);
    const result = await simulateGraph(project, risky, [dockerComposePlugin]);
    const codes = result.diagnostics.map((entry) => entry.code);
    expect(codes).toContain('compose.weak-password');
    expect(codes).toContain('compose.database-exposed');
    expect(codes).toContain('compose.no-healthcheck');
    expect(codes).toContain('compose.latest-tag');
    expect(codes).toContain('compose.host-network');
    expect(codes).toContain('compose.privileged');
    expect(codes).toContain('compose.inline-secret');
    expect(codes).toContain('compose.no-proxy');
  });
});

describe('docker compose audit rules', () => {
  test('produces high and critical findings for risky stacks', async () => {
    const risky = graph([
      node('database.postgres', 'pg', 0, 0, 'postgres', {
        password: 'change-me',
        port: 5432,
      }),
      node('docker.service', 'app', 200, 0, 'app', {
        image: 'app:latest',
        port: 8080,
        privileged: true,
        networkMode: 'host',
        healthcheck: '',
        environment: 'API_TOKEN=super-secret-value',
      }),
    ]);
    const report = runAudit(project, risky, [dockerComposePlugin]);
    expect(report.findings.some((entry) => entry.severity === 'critical')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'compose.weak-database-password')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'compose.exposed-database')).toBe(true);
    expect(report.score).toBeLessThan(60);
    expect(report.summary.total).toBeGreaterThanOrEqual(6);
  });

  test('passes a hardened stack', async () => {
    const hardened = graph(
      [
        node('proxy.nginx', 'proxy', 0, 0, 'edge', { serverName: 'shop.example.com' }),
        node('docker.service', 'api', 200, 0, 'api', {
          image: 'ghcr.io/acme/api:1.4.2',
          containerPort: 3000,
          port: '',
          replicas: 2,
          healthcheck: 'curl -fsS http://localhost:3000/healthz',
          environment: 'NODE_ENV=production',
        }),
        node('database.postgres', 'pg', 400, 0, 'postgres', {
          password: 'a-very-long-random-password-42',
        }),
      ],
      [{ id: 'e1', source: 'proxy', target: 'api', kind: 'traffic' }],
    );
    const report = runAudit(project, hardened, [dockerComposePlugin]);
    expect(report.findings.filter((entry) => entry.severity === 'critical')).toHaveLength(0);
    expect(report.score).toBeGreaterThanOrEqual(90);
  });

  test('exposes every component under the plugin namespace', () => {
    expect(components).toHaveLength(7);
    expect(new Set(components.map((component) => component.type)).size).toBe(components.length);
  });
});
