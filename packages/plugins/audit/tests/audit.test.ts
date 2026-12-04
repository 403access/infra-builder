import { describe, expect, test } from 'bun:test';
import {
  createNode,
  runAudit,
  type ComponentDefinition,
  type InfraGraph,
  type InfraPlugin,
  type ProjectSnapshot,
} from '@infra-builder/core';
import { auditPlugin } from '../src/index';

const project: ProjectSnapshot = {
  id: 'p1',
  name: 'Audit',
  environment: 'production',
  settings: {},
};

const definitions: ComponentDefinition[] = [
  {
    type: 'docker.service',
    title: 'Service',
    category: 'app',
    description: 'service',
    icon: 'Box',
    properties: [{ key: 'replicas', label: 'Replicas', type: 'number', default: 1 }],
  },
  {
    type: 'database.postgres',
    title: 'Postgres',
    category: 'database',
    description: 'db',
    icon: 'Database',
    properties: [],
  },
  {
    type: 'docker.volume',
    title: 'Volume',
    category: 'storage',
    description: 'volume',
    icon: 'HardDrive',
    properties: [],
  },
  {
    type: 'proxy.nginx',
    title: 'Proxy',
    category: 'proxy',
    description: 'proxy',
    icon: 'Shield',
    properties: [],
  },
  {
    type: 'backup.rsync',
    title: 'rsync',
    category: 'backup',
    description: 'backup',
    icon: 'Archive',
    properties: [
      { key: 'destination', label: 'Destination', type: 'text', default: '/mnt/backup' },
      { key: 'schedule', label: 'Schedule', type: 'text', default: '0 2 * * *' },
    ],
  },
  {
    type: 'backup.restic',
    title: 'restic',
    category: 'backup',
    description: 'backup',
    icon: 'Archive',
    properties: [
      { key: 'repository', label: 'Repository', type: 'text', default: 'sftp:host:/repo' },
      { key: 'schedule', label: 'Schedule', type: 'text', default: '0 3 * * *' },
    ],
  },
  {
    type: 'logging.loki',
    title: 'Loki',
    category: 'logging',
    description: 'logs',
    icon: 'ScrollText',
    properties: [],
  },
];

function graph(nodes: InfraGraph['nodes'], edges: InfraGraph['edges'] = []): InfraGraph {
  return { nodes, edges };
}

const definitionsPlugin: InfraPlugin = {
  manifest: {
    id: 'test-definitions',
    name: 'Test definitions',
    version: '1.0.0',
    description: 'Definitions for audit tests',
    author: 'tests',
    capabilities: ['components'],
    categories: ['app', 'backup', 'database', 'storage', 'proxy', 'logging'],
  },
  components: definitions,
};

const plugins = [definitionsPlugin, auditPlugin];

function node(type: string, id: string, properties: Record<string, unknown> = {}) {
  const definition = definitions.find((candidate) => candidate.type === type)!;
  return createNode(definition, { x: 0, y: 0 }, { id, label: id, properties: properties as never });
}

describe('cross-cutting audit plugin', () => {
  test('flags stateful components without backup', () => {
    const report = runAudit(project, graph([node('database.postgres', 'db', {})]), plugins);
    expect(report.findings.some((entry) => entry.ruleId === 'audit.stateful-without-backup')).toBe(true);
    expect(report.findings.find((entry) => entry.ruleId === 'audit.stateful-without-backup')?.severity).toBe('high');
  });

  test('flags local-only backup strategies', () => {
    const report = runAudit(
      project,
      graph([node('database.postgres', 'db'), node('backup.rsync', 'rsync', { destination: '/mnt/backup' })]),
      plugins,
    );
    expect(report.findings.some((entry) => entry.ruleId === 'audit.no-offsite-backup')).toBe(true);
  });

  test('accepts an offsite restic repository', () => {
    const report = runAudit(
      project,
      graph([
        node('database.postgres', 'db'),
        node('backup.restic', 'restic', { repository: 's3:https://s3.example.com/repo' }),
        node('logging.loki', 'loki'),
      ]),
      plugins,
    );
    expect(report.findings.some((entry) => entry.ruleId === 'audit.stateful-without-backup')).toBe(false);
    expect(report.findings.some((entry) => entry.ruleId === 'audit.no-offsite-backup')).toBe(false);
  });

  test('flags missing log aggregation and orphan components', () => {
    const report = runAudit(
      project,
      graph([
        node('docker.service', 'api'),
        node('docker.service', 'worker'),
        node('database.postgres', 'db'),
        node('docker.volume', 'unused'),
      ]),
      plugins,
    );
    expect(report.findings.some((entry) => entry.ruleId === 'audit.no-logging')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'audit.unused-volume')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'audit.orphan-component')).toBe(true);
  });

  test('flags a single replica behind a proxy', () => {
    const report = runAudit(
      project,
      graph(
        [
          node('proxy.nginx', 'proxy'),
          node('docker.service', 'api', { replicas: 1 }),
          node('logging.loki', 'loki'),
          node('backup.restic', 'backup'),
        ],
        [{ id: 'e1', source: 'proxy', target: 'api' }],
      ),
      plugins,
    );
    expect(report.findings.some((entry) => entry.ruleId === 'audit.single-replica-proxied')).toBe(true);
  });

  test('flags an empty project', () => {
    const report = runAudit(project, graph([]), [definitionsPlugin, auditPlugin]);
    expect(report.findings.some((entry) => entry.ruleId === 'audit.empty-project')).toBe(true);
  });
});
