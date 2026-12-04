import type { AuditFinding, AuditRule, ResolvedNode } from '@infra-builder/core';

function finding(
  ruleId: string,
  title: string,
  detail: string,
  severity: AuditFinding['severity'],
  category: AuditFinding['category'],
  extra: Partial<AuditFinding> = {},
): AuditFinding {
  return {
    ruleId,
    title,
    detail,
    severity,
    category,
    remediation: extra.remediation,
    nodeId: extra.nodeId,
    resource: extra.resource,
  };
}

function connected(ctx: { graph: { edges: { source: string; target: string }[] } }, node: ResolvedNode): boolean {
  return ctx.graph.edges.some((edge) => edge.source === node.id || edge.target === node.id);
}

export const crossCuttingAuditRules: AuditRule[] = [
  {
    id: 'audit.stateful-without-backup',
    title: 'Stateful data needs a backup policy',
    description: 'Databases and volumes without backups are unrecoverable after corruption or deletion.',
    severity: 'high',
    category: 'backup',
    evaluate(ctx) {
      const stateful = ctx.nodes.filter((node) => ['database', 'storage'].includes(node.definition.category));
      const backups = ctx.nodes.filter((node) => node.definition.category === 'backup');
      if (stateful.length === 0 || backups.length > 0) return [];
      return [
        finding(
          'audit.stateful-without-backup',
          'Stateful components have no backup',
          `${stateful.length} stateful component(s) are not covered by a backup policy.`,
          'high',
          'backup',
          { remediation: 'Add rsync and/or restic backup components and connect them to the stateful nodes.' },
        ),
      ];
    },
  },
  {
    id: 'audit.no-offsite-backup',
    title: 'Backups must survive host loss',
    description: 'A backup stored on the same host does not protect against host failure.',
    severity: 'medium',
    category: 'backup',
    evaluate(ctx) {
      const backups = ctx.nodes.filter((node) => node.definition.category === 'backup');
      if (backups.length === 0) return [];
      const offsite = ctx.nodes.some((node) => {
        if (node.type !== 'backup.restic') return false;
        return String(node.properties.repository ?? '').includes(':');
      });
      if (offsite) return [];
      return [
        finding(
          'audit.no-offsite-backup',
          'No offsite backup repository',
          'All backup components look local. A host failure would destroy both data and backups.',
          'medium',
          'backup',
          { remediation: 'Add a restic repository using S3, SFTP or REST in a separate failure domain.' },
        ),
      ];
    },
  },
  {
    id: 'audit.orphan-component',
    title: 'Components should be connected',
    description: 'An isolated component is usually a leftover or a design mistake.',
    severity: 'info',
    category: 'operations',
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.definition.category !== 'network' && !connected(ctx, node))
        .map((node) =>
          finding(
            'audit.orphan-component',
            'Component is not connected',
            `${node.data.label} has no connections on the canvas.`,
            'info',
            'operations',
            { nodeId: node.id, resource: node.data.label, remediation: 'Connect it to a network, proxy, database or backup target, or remove it.' },
          ),
        );
    },
  },
  {
    id: 'audit.unused-volume',
    title: 'Volumes should be attached',
    description: 'Unattached volumes consume storage and are a sign of an unfinished topology.',
    severity: 'low',
    category: 'operations',
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'docker.volume' && !connected(ctx, node))
        .map((node) =>
          finding(
            'audit.unused-volume',
            'Volume is not attached',
            `${node.data.label} is not connected to a database or service.`,
            'low',
            'operations',
            { nodeId: node.id, resource: node.data.label, remediation: 'Connect the volume to the component that stores data.' },
          ),
        );
    },
  },
  {
    id: 'audit.no-logging',
    title: 'Multi-service stacks need log aggregation',
    description: 'Without central logs, incident debugging depends on individual hosts.',
    severity: 'medium',
    category: 'operations',
    evaluate(ctx) {
      const services = ctx.nodes.filter((node) => ['app', 'proxy', 'database'].includes(node.definition.category));
      const logging = ctx.nodes.some((node) => node.definition.category === 'logging');
      if (services.length < 3 || logging) return [];
      return [
        finding(
          'audit.no-logging',
          'No log aggregation configured',
          `${services.length} services run without a central logging component.`,
          'medium',
          'operations',
          { remediation: 'Add a Loki component and connect services to it for centralized logs.' },
        ),
      ];
    },
  },
  {
    id: 'audit.single-replica-proxied',
    title: 'Proxied applications should be redundant',
    description: 'A single replica behind a proxy still causes downtime during restarts.',
    severity: 'low',
    category: 'reliability',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      const hasProxy = ctx.nodes.some((node) => node.type === 'proxy.nginx');
      if (!hasProxy) return [];
      return ctx.nodes
        .filter((node) => node.type === 'docker.service' && Number(node.properties.replicas ?? 1) < 2)
        .map((node) =>
          finding(
            'audit.single-replica-proxied',
            'Service runs a single replica',
            `${node.data.label} runs one instance behind the proxy.`,
            'low',
            'reliability',
            { nodeId: node.id, resource: node.data.label, remediation: 'Run at least two replicas and remove fixed host port publishing.' },
          ),
        );
    },
  },
  {
    id: 'audit.empty-project',
    title: 'Projects should contain components',
    description: 'An empty project cannot be simulated or compiled.',
    severity: 'info',
    category: 'operations',
    evaluate(ctx) {
      if (ctx.nodes.length > 0) return [];
      return [
        finding(
          'audit.empty-project',
          'Project is empty',
          'No components are defined on the canvas.',
          'info',
          'operations',
          { remediation: 'Drag a service, database and proxy onto the canvas to get started.' },
        ),
      ];
    },
  },
];
