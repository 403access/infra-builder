import { dedupeDiagnostics, resolveNodes, type ComponentRef } from './graph';
import type { CanvasEdge, Diagnostic, InfraGraph, ResolvedNode } from './types';

export interface GraphValidation {
  nodes: ResolvedNode[];
  diagnostics: Diagnostic[];
}

/**
 * Validates the structural integrity of a graph plus property constraints that
 * every plugin gets for free. Plugin-specific validation lives in plugins.
 */
export function validateGraph(graph: InfraGraph, components: Map<string, ComponentRef>): GraphValidation {
  const diagnostics: Diagnostic[] = [];
  const nodes = resolveNodes(graph, components);
  const nodeIds = new Set<string>();

  if (graph.nodes.length === 0) {
    diagnostics.push({
      severity: 'warning',
      code: 'graph.empty',
      message: 'The canvas is empty. Drag a component from the left sidebar to get started.',
      remediation: 'Add at least one service and one network.',
    });
  }

  const labels = new Map<string, string[]>();
  const singletons = new Set<string>();

  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) {
      diagnostics.push({
        severity: 'error',
        code: 'graph.duplicate-node-id',
        message: `Duplicate node id "${node.id}".`,
        nodeId: node.id,
      });
    }
    nodeIds.add(node.id);

    const ref = components.get(node.type);
    if (!ref) {
      diagnostics.push({
        severity: 'error',
        code: 'graph.unknown-component',
        message: `Component type "${node.type}" is not provided by any installed plugin.`,
        nodeId: node.id,
        remediation: 'Install or enable the plugin that provides this component.',
      });
      continue;
    }

    if (ref.definition.singleton) {
      if (singletons.has(node.type)) {
        diagnostics.push({
          severity: 'error',
          code: 'graph.singleton-duplicate',
          message: `Only one "${ref.definition.title}" component is allowed per project.`,
          nodeId: node.id,
          pluginId: ref.pluginId,
        });
      }
      singletons.add(node.type);
    }

    for (const property of ref.definition.properties) {
      const value = node.data.properties[property.key] ?? property.default;
      if (property.required && isBlank(value)) {
        diagnostics.push({
          severity: 'error',
          code: 'graph.required-property',
          message: `"${node.data.label}" is missing required field "${property.label}".`,
          nodeId: node.id,
          pluginId: ref.pluginId,
          remediation: `Select the node and fill in "${property.label}" in the inspector.`,
        });
      }
      if (property.type === 'port' && value !== undefined && value !== '') {
        const port = Number(value);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          diagnostics.push({
            severity: 'error',
            code: 'graph.invalid-port',
            message: `"${node.data.label}" has invalid port "${String(value)}" for "${property.label}".`,
            nodeId: node.id,
            pluginId: ref.pluginId,
          });
        }
      }
      if (property.type === 'path' && typeof value === 'string' && value.includes('..')) {
        diagnostics.push({
          severity: 'warning',
          code: 'graph.path-traversal',
          message: `Path "${value}" on "${node.data.label}" contains "..".`,
          nodeId: node.id,
          pluginId: ref.pluginId,
        });
      }
    }

    const label = (node.data.label || '').trim();
    if (label) {
      labels.set(label.toLowerCase(), [...(labels.get(label.toLowerCase()) ?? []), node.id]);
    }
  }

  for (const [label, ids] of labels) {
    if (ids.length > 1) {
      diagnostics.push({
        severity: 'warning',
        code: 'graph.duplicate-label',
        message: `Multiple components are named "${label}". Use unique names for generated configs.`,
        nodeId: ids[1],
      });
    }
  }

  const edgeIds = new Set<string>();
  for (const edge of graph.edges) {
    if (edgeIds.has(edge.id)) {
      diagnostics.push({
        severity: 'error',
        code: 'graph.duplicate-edge-id',
        message: `Duplicate edge id "${edge.id}".`,
      });
    }
    edgeIds.add(edge.id);

    if (!nodeIds.has(edge.source) || !nodeIds.has(edge.target)) {
      diagnostics.push({
        severity: 'error',
        code: 'graph.dangling-edge',
        message: 'An edge references a component that no longer exists.',
      });
      continue;
    }

    if (edge.source === edge.target) {
      diagnostics.push({
        severity: 'warning',
        code: 'graph.self-edge',
        message: 'A component is connected to itself.',
        nodeId: edge.source,
      });
    }

    const source = nodes.find((node) => node.id === edge.source);
    const target = nodes.find((node) => node.id === edge.target);
    if (source && edge.sourceHandle) {
      const handles = source.definition.outputs ?? [];
      if (handles.length > 0 && !handles.some((handle) => handle.id === edge.sourceHandle)) {
        diagnostics.push({
          severity: 'error',
          code: 'graph.unknown-source-handle',
          message: `Edge references unknown output "${edge.sourceHandle}" on "${source.data.label}".`,
          nodeId: source.id,
        });
      }
    }
    if (target && edge.targetHandle) {
      const handles = target.definition.inputs ?? [];
      if (handles.length > 0 && !handles.some((handle) => handle.id === edge.targetHandle)) {
        diagnostics.push({
          severity: 'error',
          code: 'graph.unknown-target-handle',
          message: `Edge references unknown input "${edge.targetHandle}" on "${target.data.label}".`,
          nodeId: target.id,
        });
      }
    }
  }

  for (const cycle of detectDependencyCycles(graph.edges)) {
    diagnostics.push({
      severity: 'error',
      code: 'graph.dependency-cycle',
      message: `Dependency cycle detected: ${cycle.join(' → ')}.`,
      nodeId: cycle[0],
      remediation: 'Break the cycle or mark the edge as traffic instead of dependency.',
    });
  }

  return { nodes, diagnostics: dedupeDiagnostics(diagnostics) };
}

export function detectDependencyCycles(edges: CanvasEdge[]): string[][] {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if ((edge.kind ?? 'traffic') !== 'dependency') continue;
    adjacency.set(edge.source, [...(adjacency.get(edge.source) ?? []), edge.target]);
  }

  const cycles: string[][] = [];
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];

  const visit = (node: string) => {
    const current = state.get(node) ?? 0;
    if (current === 1) {
      const start = stack.indexOf(node);
      if (start >= 0) cycles.push([...stack.slice(start), node]);
      return;
    }
    if (current === 2) return;
    state.set(node, 1);
    stack.push(node);
    for (const next of adjacency.get(node) ?? []) visit(next);
    stack.pop();
    state.set(node, 2);
  };

  for (const node of adjacency.keys()) visit(node);
  return cycles;
}

export function isBlank(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0)
  );
}

export function findPortConflicts(
  ports: { nodeId: string; port: number; protocol: 'tcp' | 'udp'; hostPort?: number }[],
): Diagnostic[] {
  const used = new Map<string, string>();
  const diagnostics: Diagnostic[] = [];
  for (const binding of ports) {
    const hostPort = binding.hostPort ?? binding.port;
    const key = `${binding.protocol}:${hostPort}`;
    const owner = used.get(key);
    if (owner && owner !== binding.nodeId) {
      diagnostics.push({
        severity: 'error',
        code: 'simulation.port-conflict',
        message: `Host port ${hostPort}/${binding.protocol} is claimed by more than one component.`,
        nodeId: binding.nodeId,
        remediation: 'Change one of the published host ports in the inspector.',
      });
    } else {
      used.set(key, binding.nodeId);
    }
  }
  return diagnostics;
}

export function topologicalOrder(nodes: ResolvedNode[], edges: CanvasEdge[]): ResolvedNode[] {
  const dependencyEdges = edges.filter((edge) => (edge.kind ?? 'traffic') === 'dependency');
  const indegree = new Map(nodes.map((node) => [node.id, 0]));
  const outgoing = new Map<string, string[]>();
  for (const edge of dependencyEdges) {
    if (!indegree.has(edge.target) || !indegree.has(edge.source)) continue;
    indegree.set(edge.target, (indegree.get(edge.target) ?? 0) + 1);
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge.target]);
  }
  const queue = nodes.filter((node) => (indegree.get(node.id) ?? 0) === 0);
  const ordered: ResolvedNode[] = [];
  while (queue.length > 0) {
    const node = queue.shift()!;
    ordered.push(node);
    for (const next of outgoing.get(node.id) ?? []) {
      const remaining = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, remaining);
      if (remaining === 0) {
        const target = nodes.find((candidate) => candidate.id === next);
        if (target) queue.push(target);
      }
    }
  }
  return ordered.length === nodes.length ? ordered : nodes;
}
