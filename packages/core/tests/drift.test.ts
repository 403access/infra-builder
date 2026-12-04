import { describe, expect, test } from 'bun:test';
import { configuredServices, diffInfrastructure } from '../src/drift';
import type {
  CanvasNode,
  DiscoveredContainer,
  DiscoveredInfrastructure,
  InfraGraph,
  JsonValue,
} from '../src/types';

function node(
  id: string,
  type: string,
  label: string,
  properties: Record<string, JsonValue> = {},
): CanvasNode {
  return { id, type, position: { x: 0, y: 0 }, data: { label, properties } };
}

function observed(
  containers: Partial<DiscoveredContainer>[],
  extra: Partial<DiscoveredInfrastructure> = {},
): DiscoveredInfrastructure {
  return {
    host: '172.18.52.11',
    source: 'ssh',
    collectedAt: '2026-12-04T10:00:00.000Z',
    containers: containers.map((container, index) => ({
      id: `c${index}`,
      name: `${container.service ?? 'app'}-1`,
      service: container.service ?? 'app',
      image: 'nginx:1.27-alpine',
      state: 'running',
      ports: [],
      networks: [],
      volumes: [],
      ...container,
    })),
    networks: [],
    volumes: [],
    ...extra,
  };
}

const graph: InfraGraph = {
  nodes: [
    node('n_proxy', 'proxy.nginx', 'edge', { serverName: 'example.com', tls: true, listenPort: 443 }),
    node('n_api', 'docker.service', 'api', {
      image: 'ghcr.io/acme/api:1.4.2',
      containerPort: 3000,
      port: 8080,
    }),
    node('n_pg', 'database.postgres', 'postgres', { version: '16', port: 5432 }),
    node('n_net', 'docker.network', 'app-net', { name: 'app-net' }),
    node('n_vol', 'docker.volume', 'app-data', { name: 'app-data' }),
    node('n_backup', 'backup.rsync', 'nightly', { source: '/data' }),
  ],
  edges: [],
};

describe('configured services', () => {
  test('derives compose service names, images and published ports', () => {
    const services = configuredServices(graph);
    expect(services.map((service) => service.name)).toEqual(['api', 'edge', 'postgres']);

    const api = services.find((service) => service.name === 'api');
    expect(api?.image).toBe('ghcr.io/acme/api:1.4.2');
    expect(api?.ports).toEqual([{ host: 8080, container: 3000, protocol: 'tcp' }]);

    const proxy = services.find((service) => service.name === 'edge');
    expect(proxy?.image).toBe('nginx:1.27-alpine');
    expect(proxy?.ports).toEqual([
      { host: 80, container: 80, protocol: 'tcp' },
      { host: 443, container: 443, protocol: 'tcp' },
    ]);

    const postgres = services.find((service) => service.name === 'postgres');
    expect(postgres?.image).toBe('postgres:16-alpine');
  });

  test('suffixes duplicate labels exactly like the compiler', () => {
    const services = configuredServices({
      nodes: [
        node('a', 'docker.service', 'api', { image: 'a:1', containerPort: 3000 }),
        node('b', 'docker.service', 'api', { image: 'b:1', containerPort: 3000 }),
      ],
      edges: [],
    });
    expect(services.map((service) => service.name)).toEqual(['api', 'api-2']);
  });
});

describe('drift diff', () => {
  test('reports an in-sync stack', () => {
    const report = diffInfrastructure(
      graph,
      observed(
        [
          { service: 'edge', name: 'demo-edge-1', image: 'nginx:1.27-alpine', ports: [
            { host: 80, container: 80, protocol: 'tcp' },
            { host: 443, container: 443, protocol: 'tcp' },
          ] },
          { service: 'api', name: 'demo-api-1', image: 'ghcr.io/acme/api:1.4.2', ports: [
            { host: 8080, container: 3000, protocol: 'tcp' },
          ] },
          { service: 'postgres', name: 'demo-postgres-1', image: 'postgres:16-alpine', ports: [
            { host: 5432, container: 5432, protocol: 'tcp' },
          ] },
        ],
        {
          networks: [{ name: 'demo_app-net', driver: 'bridge' }],
          volumes: [{ name: 'demo_app-data', driver: 'local' }],
        },
      ),
    );
    expect(report.inSync).toBe(true);
    expect(report.score).toBe(100);
    expect(report.summary.matched).toBe(3);
    expect(report.changes).toHaveLength(0);
  });

  test('flags missing, unexpected, image, state and port drift', () => {
    const report = diffInfrastructure(
      graph,
      observed(
        [
          {
            service: 'api',
            name: 'demo-api-1',
            image: 'ghcr.io/acme/api:1.5.0',
            ports: [{ host: 9000, container: 3000, protocol: 'tcp' }],
          },
          {
            service: 'postgres',
            name: 'demo-postgres-1',
            image: 'postgres:16-alpine',
            state: 'exited',
            status: 'Exited (1) 5 minutes ago',
          },
          { service: 'sidecar', name: 'demo-sidecar-1', image: 'alpine:3.20' },
        ],
        {
          networks: [{ name: 'demo_app-net', driver: 'bridge' }],
          volumes: [{ name: 'unrelated-data', driver: 'local' }],
        },
      ),
    );

    expect(report.inSync).toBe(false);
    expect(report.summary.missing).toBe(1);
    expect(report.summary.unexpected).toBe(1);
    expect(report.summary.changed).toBeGreaterThanOrEqual(3);
    expect(report.summary.volumesMissing).toBe(1);
    expect(report.changes.some((change) => change.kind === 'missing' && change.title.includes('edge'))).toBe(true);
    expect(report.changes.some((change) => change.kind === 'image' && change.title.includes('api'))).toBe(true);
    expect(report.changes.some((change) => change.kind === 'state' && change.title.includes('postgres'))).toBe(true);
    expect(report.changes.some((change) => change.kind === 'port' && change.title.includes('api'))).toBe(true);
    expect(report.changes.some((change) => change.kind === 'unexpected')).toBe(true);
    expect(report.score).toBeLessThan(100);
  });

  test('normalises compose project prefixes and replica suffixes', () => {
    const report = diffInfrastructure(graph, observed([
      { service: '', name: 'itwrepository-api-1', image: 'ghcr.io/acme/api:1.4.2', ports: [
        { host: 8080, container: 3000, protocol: 'tcp' },
      ] },
    ]));
    // The missing containers are reported, but the name still matches the api.
    expect(report.matches.map((match) => match.configuredName)).toContain('api');
  });

  test('treats digest-pinned images from the same repository as equal', () => {
    const report = diffInfrastructure(
      {
        nodes: [node('n', 'docker.service', 'api', { image: 'ghcr.io/acme/api:1.4.2' })],
        edges: [],
      },
      observed([
        { service: 'api', image: 'ghcr.io/acme/api@sha256:abcdef0123456789' },
      ]),
    );
    expect(report.changes.some((change) => change.kind === 'image')).toBe(false);
  });

  test('lists discovery errors without hiding the diff', () => {
    const report = diffInfrastructure(graph, observed([], {
      source: 'ssh',
      errors: ['docker: command not found'],
    }));
    expect(report.errors).toEqual(['docker: command not found']);
    expect(report.summary.missing).toBe(3);
    expect(report.score).toBe(10);
  });
});
