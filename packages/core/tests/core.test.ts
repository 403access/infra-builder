import { describe, expect, test } from 'bun:test';
import {
  buildComponentIndex,
  compileGraph,
  createRegistry,
  createNode,
  detectDependencyCycles,
  estimateMonthlyCost,
  findPortConflicts,
  PluginError,
  runAudit,
  simulateGraph,
  topologicalOrder,
  validateGraph,
} from '../src/index';
import type { ComponentDefinition, InfraGraph, InfraPlugin, ProjectSnapshot } from '../src/index';

const service: ComponentDefinition = {
  type: 'demo.service',
  title: 'Demo service',
  category: 'app',
  description: 'A demo service',
  icon: 'Box',
  inputs: [{ id: 'in', label: 'Traffic' }],
  outputs: [{ id: 'out', label: 'Traffic' }],
  properties: [
    { key: 'image', label: 'Image', type: 'text', required: true, default: 'nginx:1.27' },
    { key: 'port', label: 'Port', type: 'port', default: 8080 },
    { key: 'memory', label: 'Memory', type: 'number', default: 256 },
  ],
};

const database: ComponentDefinition = {
  type: 'demo.database',
  title: 'Demo database',
  category: 'database',
  description: 'A stateful demo database',
  icon: 'Database',
  properties: [{ key: 'storage', label: 'Storage GB', type: 'number', default: 20 }],
};

const backup: ComponentDefinition = {
  type: 'demo.backup',
  title: 'Demo backup',
  category: 'backup',
  description: 'Backs things up',
  icon: 'Archive',
  properties: [{ key: 'schedule', label: 'Schedule', type: 'text', default: '0 2 * * *' }],
};

function demoPlugin(): InfraPlugin {
  return {
    manifest: {
      id: 'demo',
      name: 'Demo plugin',
      version: '1.0.0',
      description: 'Test plugin',
      author: 'tests',
      capabilities: ['components', 'compiler', 'simulator', 'audit'],
      categories: ['app', 'database', 'backup'],
    },
    components: [service, database, backup],
    compile: (ctx) => ({
      files: [
        {
          path: 'demo.txt',
          content: ctx.project.name,
          language: 'text',
        },
      ],
    }),
    simulate: (ctx) => ({
      ports: ctx.nodes
        .filter((node) => node.definition.category !== 'backup')
        .map((node) => ({
          nodeId: node.id,
          port: Number(node.properties.port ?? 0),
          protocol: 'tcp' as const,
        })),
      resources: {
        memoryMb: 256 * ctx.nodes.filter((node) => node.definition.category !== 'backup').length,
        cpu: 0.5,
        storageGb: 20,
      },
      endpoints: [{ nodeId: ctx.nodes[0]?.id ?? '', url: 'http://localhost:8080', label: 'Demo' }],
    }),
    auditRules: [
      {
        id: 'demo.require-backup',
        title: 'Stateful services need a backup',
        description: 'Ensures a backup exists when a database exists.',
        severity: 'high',
        category: 'backup',
        evaluate(ctx) {
          const hasDatabase = ctx.nodes.some((node) => node.definition.category === 'database');
          const hasBackup = ctx.nodes.some((node) => node.definition.category === 'backup');
          if (hasDatabase && !hasBackup) {
            return [
              {
                ruleId: 'demo.require-backup',
                title: 'Database is not backed up',
                detail: 'Add a backup component.',
                severity: 'high',
                category: 'backup',
                remediation: 'Drag a backup component onto the canvas.',
              },
            ];
          }
          return [];
        },
      },
    ],
  };
}

const project: ProjectSnapshot = {
  id: 'p1',
  name: 'Test project',
  description: 'Testing',
  environment: 'test',
  settings: {},
};

function graph(nodes: InfraGraph['nodes'], edges: InfraGraph['edges'] = []): InfraGraph {
  return { nodes, edges };
}

describe('plugin registry', () => {
  test('registers plugins and exposes components', () => {
    const registry = createRegistry([demoPlugin()]);
    expect(registry.list()).toHaveLength(1);
    expect(registry.components()).toHaveLength(3);
    expect(registry.componentIndex().get('demo.service')?.pluginId).toBe('demo');
    expect(registry.collectors()).toHaveLength(0);
  });

  test('rejects duplicate plugin ids', () => {
    const registry = createRegistry([demoPlugin()]);
    expect(() => registry.register(demoPlugin())).toThrow(PluginError);
  });

  test('rejects component type collisions across plugins', () => {
    const second = demoPlugin();
    second.manifest.id = 'other';
    second.manifest.name = 'Other';
    expect(() => createRegistry([demoPlugin(), second])).toThrow(/already provided/);
  });

  test('rejects malformed plugin ids', () => {
    const bad = demoPlugin();
    bad.manifest.id = 'Bad Plugin!';
    expect(() => createRegistry([bad])).toThrow(/invalid/);
  });
});

describe('graph validation', () => {
  const components = buildComponentIndex([demoPlugin()]);

  test('flags required properties and unknown components', () => {
    const valid = createNode(service, { x: 0, y: 0 });
    const invalid = createNode(
      { ...service, type: 'demo.missing' },
      { x: 100, y: 0 },
      { id: 'missing' },
    );
    const missingRequired = createNode(
      service,
      { x: 200, y: 0 },
      { id: 'required', properties: { image: '' } },
    );
    const result = validateGraph(graph([valid, invalid, missingRequired]), components);
    expect(result.diagnostics.some((entry) => entry.code === 'graph.unknown-component')).toBe(true);
    expect(result.diagnostics.some((entry) => entry.code === 'graph.required-property')).toBe(true);
  });

  test('detects duplicate labels and ports out of range', () => {
    const a = createNode(service, { x: 0, y: 0 }, { id: 'a', label: 'api' });
    const b = createNode(service, { x: 100, y: 0 }, { id: 'b', label: 'api' });
    const c = createNode(service, { x: 200, y: 0 }, { id: 'c', properties: { port: 70000 } });
    const result = validateGraph(graph([a, b, c]), components);
    expect(result.diagnostics.some((entry) => entry.code === 'graph.duplicate-label')).toBe(true);
    expect(result.diagnostics.some((entry) => entry.code === 'graph.invalid-port')).toBe(true);
  });

  test('validates edge handles and dangling edges', () => {
    const a = createNode(service, { x: 0, y: 0 }, { id: 'a' });
    const result = validateGraph(
      graph([a], [
        { id: 'e1', source: 'a', target: 'ghost' },
        { id: 'e2', source: 'a', target: 'a', sourceHandle: 'nope' },
      ]),
      components,
    );
    expect(result.diagnostics.some((entry) => entry.code === 'graph.dangling-edge')).toBe(true);
    expect(result.diagnostics.some((entry) => entry.code === 'graph.unknown-source-handle')).toBe(true);
  });

  test('detects dependency cycles only', () => {
    const a = createNode(service, { x: 0, y: 0 }, { id: 'a' });
    const b = createNode(service, { x: 100, y: 0 }, { id: 'b' });
    const cycle = graph([a, b], [
      { id: 'e1', source: 'a', target: 'b', kind: 'dependency' },
      { id: 'e2', source: 'b', target: 'a', kind: 'dependency' },
    ]);
    expect(detectDependencyCycles(cycle.edges)).toHaveLength(1);
    expect(validateGraph(cycle, components).diagnostics.some((entry) => entry.code === 'graph.dependency-cycle')).toBe(true);

    const traffic = graph([a, b], [
      { id: 'e1', source: 'a', target: 'b' },
      { id: 'e2', source: 'b', target: 'a' },
    ]);
    expect(detectDependencyCycles(traffic.edges)).toHaveLength(0);
  });

  test('orders dependency graph topologically', () => {
    const a = createNode(service, { x: 0, y: 0 }, { id: 'a' });
    const b = createNode(service, { x: 100, y: 0 }, { id: 'b' });
    const c = createNode(service, { x: 200, y: 0 }, { id: 'c' });
    const nodes = validateGraph(
      graph([c, b, a], [
        { id: 'e1', source: 'a', target: 'b', kind: 'dependency' },
        { id: 'e2', source: 'b', target: 'c', kind: 'dependency' },
      ]),
      components,
    ).nodes;
    const ordered = topologicalOrder(nodes, [
      { id: 'e1', source: 'a', target: 'b', kind: 'dependency' },
      { id: 'e2', source: 'b', target: 'c', kind: 'dependency' },
    ]);
    expect(ordered.map((node) => node.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('simulation', () => {
  test('aggregates plugin metrics and detects port conflicts', async () => {
    const a = createNode(service, { x: 0, y: 0 }, { id: 'a', properties: { port: 8080 } });
    const b = createNode(service, { x: 100, y: 0 }, { id: 'b', properties: { port: 8080 } });
    const result = await simulateGraph(project, graph([a, b]), [demoPlugin()]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === 'simulation.port-conflict')).toBe(true);
    expect(result.resources.memoryMb).toBe(512);
    expect(result.summary.readiness).toBeLessThan(100);
    expect(result.timeline.length).toBeGreaterThanOrEqual(5);
  });

  test('warns when stateful components have no backup', async () => {
    const db = createNode(database, { x: 0, y: 0 }, { id: 'db' });
    const result = await simulateGraph(project, graph([db]), [demoPlugin()]);
    expect(result.summary.backups).toBe(0);
    expect(result.diagnostics.some((entry) => entry.code === 'simulation.no-backup')).toBe(true);
    expect(result.ok).toBe(true);
  });

  test('estimates cost from resource envelope', () => {
    expect(estimateMonthlyCost({ memoryMb: 1024, cpu: 1, storageGb: 100 })).toBeCloseTo(24.5, 2);
  });

  test('reports port conflicts between distinct nodes', () => {
    const conflicts = findPortConflicts([
      { nodeId: 'a', port: 80, protocol: 'tcp' },
      { nodeId: 'b', port: 80, protocol: 'tcp' },
      { nodeId: 'b', port: 80, protocol: 'udp' },
    ]);
    expect(conflicts).toHaveLength(1);
  });
});

describe('compiler', () => {
  test('collects files from plugins', async () => {
    const node = createNode(service, { x: 0, y: 0 }, { id: 'a' });
    const result = await compileGraph(project, graph([node]), [demoPlugin()]);
    expect(result.ok).toBe(true);
    expect(result.files).toHaveLength(1);
    expect(result.files[0]?.content).toBe('Test project');
    expect(result.summary.plugins).toEqual(['demo']);
  });

  test('does not compile graphs with fatal validation errors', async () => {
    const node = createNode(service, { x: 0, y: 0 }, { id: 'a', properties: { image: '' } });
    const result = await compileGraph(project, graph([node]), [demoPlugin()]);
    expect(result.ok).toBe(false);
    expect(result.files).toHaveLength(0);
    expect(result.summary.errors).toBeGreaterThan(0);
  });

  test('blocks path traversal and duplicate artifacts', async () => {
    const plugin = demoPlugin();
    plugin.compile = () => ({
      files: [
        { path: '../escape.sh', content: 'nope', language: 'shell' },
        { path: 'same.txt', content: 'a', language: 'text' },
        { path: 'same.txt', content: 'b', language: 'text' },
      ],
    });
    const node = createNode(service, { x: 0, y: 0 }, { id: 'a' });
    const result = await compileGraph(project, graph([node]), [plugin]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === 'compile.unsafe-path')).toBe(true);
    expect(result.diagnostics.some((entry) => entry.code === 'compile.duplicate-file')).toBe(true);
    expect(result.files.map((file) => file.path)).toEqual(['same.txt']);
  });

  test('captures plugin exceptions as diagnostics', async () => {
    const plugin = demoPlugin();
    plugin.compile = () => {
      throw new Error('boom');
    };
    const node = createNode(service, { x: 0, y: 0 }, { id: 'a' });
    const result = await compileGraph(project, graph([node]), [plugin]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === 'compile.plugin-failed')).toBe(true);
  });
});

describe('audit engine', () => {
  test('produces findings and score', () => {
    const db = createNode(database, { x: 0, y: 0 }, { id: 'db' });
    const report = runAudit(project, graph([db]), [demoPlugin()]);
    expect(report.findings).toHaveLength(1);
    expect(report.score).toBe(90);
    expect(report.summary.high).toBe(1);
    expect(report.evaluatedRules).toBe(1);
    expect(report.passedRules).toBe(0);
  });

  test('passes when requirements are met', () => {
    const db = createNode(database, { x: 0, y: 0 }, { id: 'db' });
    const bkp = createNode(backup, { x: 100, y: 0 }, { id: 'bkp' });
    const report = runAudit(project, graph([db, bkp]), [demoPlugin()]);
    expect(report.findings).toHaveLength(0);
    expect(report.score).toBe(100);
    expect(report.passedRules).toBe(1);
  });

  test('isolates failing audit rules', () => {
    const plugin = demoPlugin();
    plugin.auditRules = [
      {
        id: 'demo.explodes',
        title: 'Explodes',
        description: 'Throws',
        severity: 'high',
        category: 'operations',
        evaluate() {
          throw new Error('kaboom');
        },
      },
    ];
    const report = runAudit(project, graph([]), [plugin]);
    expect(report.findings[0]?.ruleId).toBe('audit.execution-error');
  });
});
