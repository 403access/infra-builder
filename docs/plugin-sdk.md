---
sidebar_position: 7
title: Plugin SDK
---

# Plugin SDK

Everything in Infra Builder is a plugin. A plugin can contribute **components**, **compilers**, **simulators**, **audit rules**, **collectors** and **actions** — any subset. The core engine only knows graphs, diagnostics, artifacts and plugin manifests.

## Package layout

```text
packages/plugins/my-plugin/
├── package.json         @infra-builder/plugin-my-plugin
├── src/index.ts         plugin object + manifest
├── src/components.ts    ComponentDefinition[]
├── src/compiler.ts      CompileOutput
├── src/simulator.ts     SimulationContribution
├── src/audit.ts         AuditRule[]
└── tests/               bun:test
```

Add the package to the workspaces (`packages/plugins/*` is already included), then register it in `apps/api/src/plugins.ts`.

## The plugin object

```ts
import type { InfraPlugin } from '@infra-builder/core';

export const myPlugin: InfraPlugin = {
  manifest: {
    id: 'my-plugin',
    name: 'My Plugin',
    version: '1.0.0',
    description: 'What it does',
    author: 'You',
    license: 'MIT',
    capabilities: ['components', 'compiler', 'simulator', 'audit', 'collector', 'actions'],
    categories: ['custom'],
  },
  components: [],
  compile: async (ctx) => ({ files: [], diagnostics: [] }),
  simulate: async (ctx) => ({ diagnostics: [], ports: [], resources: {} }),
  auditRules: [],
  collectors: [],
  actions: [],
};
```

### Manifest rules

| Rule | Notes |
| --- | --- |
| `id` | `^[a-z0-9][a-z0-9-_.]*$`, globally unique |
| Component `type` | namespaced, globally unique (`my-plugin.widget`) |
| Property keys | unique within a component |
| Audit rule ids | unique within the plugin |

Registration throws `PluginError` at boot for any violation — fail fast, never silently override.

## Components

```ts
import type { ComponentDefinition } from '@infra-builder/core';

export const widget: ComponentDefinition = {
  type: 'my-plugin.widget',
  title: 'Widget',
  category: 'app',
  description: 'A widget with a port and a health check.',
  icon: 'Box',                 // lucide icon name
  color: '#38bdf8',
  inputs: [{ id: 'traffic', label: 'Traffic' }],
  outputs: [{ id: 'traffic', label: 'Traffic' }],
  properties: [
    {
      key: 'image',
      label: 'Image',
      type: 'text',
      required: true,
      default: 'nginx:1.27',
      group: 'Runtime',
      help: 'Shown under the field in the inspector.',
    },
    { key: 'port', label: 'Port', type: 'port', default: 8080, group: 'Networking' },
    { key: 'memoryMb', label: 'Memory (MB)', type: 'number', default: 256, group: 'Resources' },
  ],
};
```

### Property types

`text`, `number`, `boolean`, `select`, `multiselect`, `textarea`, `secret`, `port`, `path`, `duration`, `keyvalue`.

The inspector renders controls from this schema. You never ship React code for a property — the web app stays generic.

Ports and handles:

- `inputs` are rendered on the left, `outputs` on the right.
- `kind` can be `traffic`, `dependency`, `volume` or `backup`.
- Edge kinds are inferred by the client and used by cycle detection and simulation.
- Component categories drive palette grouping and backups are detected by category `backup`.

## Compiler

```ts
import type { CompileContext, CompileOutput } from '@infra-builder/core';

export async function compileWidgets(ctx: CompileContext): Promise<CompileOutput> {
  const widgets = ctx.nodes.filter((node) => node.type === 'my-plugin.widget');
  const files = widgets.map((node) => ({
    path: `widgets/${node.data.label}.conf`,
    content: `name=${node.data.label}\nimage=${node.properties.image}\n`,
    language: 'text' as const,
  }));

  return {
    files,
    diagnostics: [
      {
        severity: 'warning',
        code: 'widget.demo-warning',
        message: 'Widgets are only validated in simulation.',
        nodeId: widgets[0]?.id,
        pluginId: 'my-plugin',
        remediation: 'Run simulation before compiling.',
      },
    ],
  };
}
```

Guarantees:

- File paths are normalized; absolute paths, `..` and NUL are rejected.
- Duplicate paths across plugins are errors.
- A throwing compiler becomes `compile.plugin-failed`; other plugins still run.
- Fatal graph validation aborts compilation, so no partial “successful” bundles.
- Files are sorted deterministically (ASCII path order).

`CompileContext` provides `project`, `graph`, resolved `nodes` (with defaults + inbound/outbound edges) and `outputDir`.

## Simulator

```ts
import type { SimulationContribution, SimulationContext } from '@infra-builder/core';

export async function simulateWidgets(ctx: SimulationContext): Promise<SimulationContribution> {
  const widgets = ctx.nodes.filter((node) => node.type === 'my-plugin.widget');
  const ports = widgets.map((node) => ({
    nodeId: node.id,
    port: Number(node.properties.port ?? 8080),
    protocol: 'tcp' as const,
  }));

  return {
    ports,
    resources: { memoryMb: widgets.length * 256, cpu: widgets.length * 0.5, storageGb: 0 },
    diagnostics: [],
    endpoints: widgets.map((node) => ({ nodeId: node.id, url: `http://${node.data.label}:8080`, label: node.data.label })),
    steps: [{ id: 'widgets', label: 'Widgets', status: 'passed', detail: `${widgets.length} widgets checked.` }],
  };
}
```

The engine adds cross-plugin checks:

- host port conflicts (`hostPort ?? port` per protocol)
- stateful components without a backup
- readiness score (`100 − 25·errors − 5·warnings`)
- estimated monthly cost
- a timeline of structural, plugin, port, resource and backup steps

## Audit rules

```ts
import type { AuditRule } from '@infra-builder/core';

export const rules: AuditRule[] = [
  {
    id: 'my-plugin.missing-owner',
    title: 'Components should have an owner',
    description: 'Ownerless components are hard to operate.',
    severity: 'low',
    category: 'operations',
    componentTypes: ['my-plugin.widget'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'my-plugin.widget' && !node.data.notes)
        .map((node) => ({
          ruleId: 'my-plugin.missing-owner',
          title: 'No owner notes',
          detail: `${node.data.label} has no notes.`,
          severity: 'low',
          category: 'operations',
          nodeId: node.id,
          remediation: 'Add owner and runbook notes in the inspector.',
        }));
    },
  },
];
```

- `componentTypes` controls applicability; a rule with no matching component is not counted.
- Exceptions become an `audit.execution-error` finding (low) and never abort the audit.
- Findings are deduplicated and sorted by severity.
- Score: `clamp(100 − 25·critical − 10·high − 4·medium − 1·low, 0, 100)`.

## Collectors

Collectors run server-side and must be read-only.

```ts
import type { Collector } from '@infra-builder/core';

export const collector: Collector = {
  id: 'my-plugin.host',
  label: 'Host',
  async collect(ctx) {
    if (!ctx.run) {
      return [
        {
          id: 'my-plugin.host:fixture',
          source: 'my-plugin',
          collector: 'host',
          key: 'host.name',
          label: 'Hostname',
          value: 'demo-host',
          status: 'ok',
        },
      ];
    }
    const result = await ctx.run(['hostname'], 5_000);
    return [
      {
        id: 'my-plugin.host:name',
        source: 'my-plugin',
        collector: 'host',
        key: 'host.name',
        label: 'Hostname',
        value: result.stdout.trim() || 'unknown',
        status: result.code === 0 ? 'ok' : 'warning',
      },
    ];
  },
};
```

- `ctx.run` exists only for **live** instances. Simulated instances get deterministic fixtures.
- Commands are argument arrays, executed without a shell, with timeouts.
- Failures should become warning facts, never exceptions.
- Never return file contents, secrets or environment values.

## Actions

```ts
import type { PluginAction } from '@infra-builder/core';

export const actions: PluginAction[] = [
  {
    id: 'my-plugin.cache-clear',
    label: 'Clear cache',
    dangerous: true,
    async run(ctx) {
      return { ok: true, message: `Cache clear simulated on ${ctx.instance.name}.` };
    },
  },
];
```

Actions are listed by capability; the v1 UI exposes runner actions, while plugin actions are the extension point for providers that need their own verbs.

## Registering

```ts
// apps/api/src/plugins.ts
import myPlugin from '@infra-builder/plugin-my-plugin';

export function loadPlugins(): InfraPlugin[] {
  return [dockerComposePlugin, backupPlugin, systemInfoPlugin, auditPlugin, myPlugin];
}
```

Enablement is stored in the `plugins` table. The registry rejects collisions at boot, so restart after changing plugin composition.

## Testing your plugin

```ts
import { describe, expect, test } from 'bun:test';
import { compileGraph, createNode, simulateGraph, runAudit } from '@infra-builder/core';
import { myPlugin, widget } from '../src/index';

const project = { id: 'p', name: 'P', environment: 'test', settings: {} };

test('compiles a widget', async () => {
  const node = createNode(widget, { x: 0, y: 0 }, { id: 'w1' });
  const graph = { nodes: [node], edges: [] };
  const result = await compileGraph(project, graph, [myPlugin]);
  expect(result.ok).toBe(true);
  expect(result.files[0]?.path).toContain('widgets/');
});

test('simulates and audits', async () => {
  const node = createNode(widget, { x: 0, y: 0 }, { id: 'w1' });
  const graph = { nodes: [node], edges: [] };
  expect((await simulateGraph(project, graph, [myPlugin])).summary.nodes).toBe(1);
  expect(runAudit(project, graph, [myPlugin]).evaluatedRules).toBeGreaterThan(0);
});
```

Test:

- valid and invalid graphs
- generated file contents and paths
- port conflicts and resource sums
- secret leakage (raw passwords must not appear in artifacts)
- every audit rule with a failing and passing case

## Security expectations

- Treat user input as untrusted in generated shell and YAML.
- Quote shell values; never interpolate into a command string.
- Reference secrets through environment variables.
- Validate repository/destination URLs and paths.
- Do not execute destructive actions without explicit confirmation.
- Collectors must remain read-only.

## Roadmap for the SDK

- External plugin loading with signatures and permissions.
- Marketplace metadata and compatibility ranges.
- Plugin-provided UI renderers for exceptional cases.
- Action approval workflows and RBAC.
