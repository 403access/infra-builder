import { buildComponentIndex, resolveNodes } from './graph';
import type {
  AuditContext,
  AuditFinding,
  AuditReport,
  AuditRule,
  AuditSummary,
  InfraGraph,
  InfraPlugin,
  ProjectSnapshot,
  SystemFact,
} from './types';

export const SEVERITY_WEIGHT: Record<AuditFinding['severity'], number> = {
  critical: 25,
  high: 10,
  medium: 4,
  low: 1,
  info: 0,
};

const SEVERITY_ORDER: Record<AuditFinding['severity'], number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
  info: 4,
};

export function summarizeFindings(findings: AuditFinding[]): AuditSummary {
  return {
    critical: findings.filter((entry) => entry.severity === 'critical').length,
    high: findings.filter((entry) => entry.severity === 'high').length,
    medium: findings.filter((entry) => entry.severity === 'medium').length,
    low: findings.filter((entry) => entry.severity === 'low').length,
    info: findings.filter((entry) => entry.severity === 'info').length,
    total: findings.length,
  };
}

export function auditScore(findings: AuditFinding[]): number {
  const penalty = findings.reduce((total, finding) => total + SEVERITY_WEIGHT[finding.severity], 0);
  return Math.max(0, Math.min(100, 100 - penalty));
}

export function collectAuditRules(plugins: InfraPlugin[]): { rule: AuditRule; pluginId: string }[] {
  return plugins.flatMap((plugin) =>
    (plugin.auditRules ?? []).map((rule) => ({ rule, pluginId: plugin.manifest.id })),
  );
}

/**
 * Executes all plugin audit rules against a project graph and, optionally,
 * collected system facts. Rule failures never abort the whole audit.
 */
export function runAudit(
  project: ProjectSnapshot,
  graph: InfraGraph,
  plugins: InfraPlugin[],
  facts: SystemFact[] = [],
): AuditReport {
  const components = buildComponentIndex(plugins);
  const nodes = resolveNodes(graph, components);
  const ctx: AuditContext = { project, graph, nodes, facts };
  const findings: AuditFinding[] = [];
  let evaluatedRules = 0;
  let passedRules = 0;

  for (const { rule, pluginId } of collectAuditRules(plugins).sort((a, b) =>
    a.rule.id.localeCompare(b.rule.id),
  )) {
    if (rule.componentTypes && !nodes.some((node) => rule.componentTypes!.includes(node.type))) {
      continue;
    }
    evaluatedRules += 1;
    try {
      const produced = rule.evaluate(ctx) ?? [];
      if (produced.length === 0) {
        passedRules += 1;
      }
      for (const finding of produced) {
        findings.push({ ...finding, ruleId: finding.ruleId || rule.id });
      }
    } catch (error) {
      findings.push({
        ruleId: 'audit.execution-error',
        title: 'Audit rule failed to execute',
        detail: `Rule "${rule.id}" from plugin "${pluginId}" threw: ${
          error instanceof Error ? error.message : String(error)
        }`,
        severity: 'low',
        category: 'operations',
        remediation: 'Report this issue to the plugin maintainer.',
      });
    }
  }

  const unique = dedupeFindings(findings).sort(
    (a, b) =>
      SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
      a.ruleId.localeCompare(b.ruleId) ||
      (a.nodeId ?? '').localeCompare(b.nodeId ?? ''),
  );

  return {
    score: auditScore(unique),
    findings: unique,
    summary: summarizeFindings(unique),
    evaluatedRules,
    passedRules,
  };
}

export function dedupeFindings(findings: AuditFinding[]): AuditFinding[] {
  const seen = new Set<string>();
  return findings.filter((finding) => {
    const key = `${finding.ruleId}|${finding.nodeId ?? ''}|${finding.title}|${finding.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
