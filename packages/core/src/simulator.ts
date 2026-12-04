import { buildComponentIndex, dedupeDiagnostics } from './graph';
import { findPortConflicts, validateGraph } from './validation';
import type {
  Diagnostic,
  EndpointInfo,
  InfraGraph,
  InfraPlugin,
  PortBinding,
  ProjectSnapshot,
  ResourceEstimate,
  SimulationContext,
  SimulationResult,
  SimulationStep,
} from './types';

export async function simulateGraph(
  project: ProjectSnapshot,
  graph: InfraGraph,
  plugins: InfraPlugin[],
): Promise<SimulationResult> {
  const components = buildComponentIndex(plugins);
  const validation = validateGraph(graph, components);
  const diagnostics: Diagnostic[] = [...validation.diagnostics];
  const ports: PortBinding[] = [];
  const endpoints: EndpointInfo[] = [];
  const timeline: SimulationStep[] = [];
  const resources: Required<ResourceEstimate> = { memoryMb: 0, cpu: 0, storageGb: 0 };
  const ctx: SimulationContext = { project, graph, nodes: validation.nodes };

  timeline.push({
    id: 'structure',
    label: 'Graph structure',
    status: validation.diagnostics.some((entry) => entry.severity === 'error')
      ? 'failed'
      : validation.diagnostics.some((entry) => entry.severity === 'warning')
        ? 'warning'
        : 'passed',
    detail:
      validation.diagnostics.length === 0
        ? `${validation.nodes.length} components and ${graph.edges.length} connections validated.`
        : `${validation.diagnostics.length} structural finding(s).`,
  });

  const simulators = plugins
    .filter((plugin) => plugin.simulate)
    .sort((a, b) => a.manifest.id.localeCompare(b.manifest.id));

  for (const plugin of simulators) {
    if (!validation.nodes.some((node) => node.pluginId === plugin.manifest.id)) continue;
    const started = performance.now();
    try {
      const contribution = await plugin.simulate!(ctx);
      for (const diagnostic of contribution.diagnostics ?? []) {
        diagnostics.push({ ...diagnostic, pluginId: diagnostic.pluginId ?? plugin.manifest.id });
      }
      ports.push(...(contribution.ports ?? []));
      endpoints.push(...(contribution.endpoints ?? []));
      for (const resource of Object.keys(contribution.resources ?? {}) as (keyof ResourceEstimate)[]) {
        resources[resource] += contribution.resources?.[resource] ?? 0;
      }
      timeline.push({
        id: `plugin:${plugin.manifest.id}`,
        label: plugin.manifest.name,
        status: (contribution.diagnostics ?? []).some((entry) => entry.severity === 'error')
          ? 'failed'
          : (contribution.diagnostics ?? []).some((entry) => entry.severity === 'warning')
            ? 'warning'
            : 'passed',
        detail: `${(contribution.diagnostics ?? []).length} finding(s), ${(contribution.ports ?? []).length} published port(s).`,
        durationMs: Math.round(performance.now() - started),
      });
    } catch (error) {
      diagnostics.push({
        severity: 'error',
        code: 'simulation.plugin-failed',
        message: `Simulator for "${plugin.manifest.id}" failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
        pluginId: plugin.manifest.id,
      });
      timeline.push({
        id: `plugin:${plugin.manifest.id}`,
        label: plugin.manifest.name,
        status: 'failed',
        detail: 'Plugin simulator threw an error.',
      });
    }
  }

  const conflicts = findPortConflicts(ports);
  diagnostics.push(...conflicts);
  timeline.push({
    id: 'ports',
    label: 'Port allocation',
    status: conflicts.length > 0 ? 'failed' : 'passed',
    detail:
      conflicts.length > 0
        ? `${conflicts.length} host port conflict(s).`
        : `${ports.length} published port(s) verified.`,
  });

  timeline.push({
    id: 'resources',
    label: 'Resource envelope',
    status: resources.memoryMb > 16_384 ? 'warning' : 'passed',
    detail: `${resources.memoryMb} MB RAM, ${resources.cpu} vCPU, ${resources.storageGb} GB storage requested.`,
  });

  const backupNodes = validation.nodes.filter((node) => node.definition.category === 'backup');
  const statefulNodes = validation.nodes.filter((node) =>
    ['database', 'storage'].includes(node.definition.category),
  );
  const backupCoverageOk = statefulNodes.length === 0 || backupNodes.length > 0;
  if (!backupCoverageOk) {
    diagnostics.push({
      severity: 'warning',
      code: 'simulation.no-backup',
      message: 'Stateful components are present but no backup component is configured.',
      remediation: 'Add an rsync or restic backup component from the Backup category.',
    });
  }
  timeline.push({
    id: 'backup',
    label: 'Backup coverage',
    status: backupCoverageOk ? 'passed' : 'warning',
    detail: backupCoverageOk
      ? 'Backup coverage satisfied.'
      : `${statefulNodes.length} stateful component(s) without a backup policy.`,
  });

  const uniqueDiagnostics = dedupeDiagnostics(diagnostics);
  const errors = uniqueDiagnostics.filter((entry) => entry.severity === 'error').length;
  const warnings = uniqueDiagnostics.filter((entry) => entry.severity === 'warning').length;
  const readiness = Math.max(0, Math.min(100, 100 - errors * 25 - warnings * 5));
  const services = validation.nodes.filter(
    (node) => !['network', 'storage', 'backup', 'security'].includes(node.definition.category),
  ).length;

  return {
    ok: errors === 0,
    diagnostics: uniqueDiagnostics,
    ports,
    endpoints,
    resources,
    timeline,
    summary: {
      nodes: validation.nodes.length,
      edges: graph.edges.length,
      services,
      backups: backupNodes.length,
      errors,
      warnings,
      readiness,
      estimatedMonthlyCostUsd: estimateMonthlyCost(resources),
    },
  };
}

export function estimateMonthlyCost(resources: Required<ResourceEstimate>): number {
  const compute = (resources.memoryMb / 1024) * 4.5 + resources.cpu * 12;
  const storage = resources.storageGb * 0.08;
  return Math.round((compute + storage) * 100) / 100;
}
