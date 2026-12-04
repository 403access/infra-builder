import type { AuditFinding, AuditRule, ResolvedNode } from '@infra-builder/core';

function finding(
  ruleId: string,
  node: ResolvedNode,
  title: string,
  detail: string,
  remediation: string,
  severity: AuditFinding['severity'],
  category: AuditFinding['category'],
): AuditFinding {
  return {
    ruleId,
    title,
    detail,
    severity,
    category,
    nodeId: node.id,
    resource: node.data.label,
    remediation,
  };
}

function isValidCron(schedule: string): boolean {
  return schedule.trim().split(/\s+/).filter(Boolean).length === 5;
}

export const backupAuditRules: AuditRule[] = [
  {
    id: 'backup.schedule-missing',
    title: 'Backups need a schedule',
    description: 'A backup without a schedule is only run manually, which is usually forgotten.',
    severity: 'high',
    category: 'backup',
    componentTypes: ['backup.rsync', 'backup.restic'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type.startsWith('backup.'))
        .filter((node) => !isValidCron(String(node.properties.schedule ?? '')))
        .map((node) =>
          finding(
            'backup.schedule-missing',
            node,
            'Backup has no valid schedule',
            `${node.data.label} has schedule "${String(node.properties.schedule ?? '')}".`,
            'Set a 5-field cron schedule and enable the generated systemd timer.',
            'high',
            'backup',
          ),
        );
    },
  },
  {
    id: 'backup.local-only',
    title: 'Backups should leave the host',
    description: 'A local backup shares the failure domain with the data it protects.',
    severity: 'medium',
    category: 'backup',
    componentTypes: ['backup.rsync'],
    evaluate(ctx) {
      if (ctx.nodes.some((node) => node.type === 'backup.restic')) return [];
      return ctx.nodes
        .filter((node) => node.type === 'backup.rsync' && !String(node.properties.destination ?? '').includes(':'))
        .map((node) =>
          finding(
            'backup.local-only',
            node,
            'Backup target is local',
            `${node.data.label} writes to a path on the same host.`,
            'Add an offsite restic repository or a remote rsync destination.',
            'medium',
            'backup',
          ),
        );
    },
  },
  {
    id: 'backup.short-retention',
    title: 'Retention should cover recovery needs',
    description: 'Fewer than seven daily snapshots rarely covers a weekend incident.',
    severity: 'low',
    category: 'backup',
    componentTypes: ['backup.restic'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'backup.restic' && Number(node.properties.keepDaily ?? 7) < 7)
        .map((node) =>
          finding(
            'backup.short-retention',
            node,
            'Short backup retention',
            `${node.data.label} keeps ${String(node.properties.keepDaily)} daily snapshot(s).`,
            'Keep at least 7 daily snapshots and add weekly/monthly retention.',
            'low',
            'backup',
          ),
        );
    },
  },
  {
    id: 'backup.password-not-env',
    title: 'restic passwords must come from the environment',
    description: 'Storing a repository password in configuration leaks it into version control.',
    severity: 'high',
    category: 'security',
    componentTypes: ['backup.restic'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'backup.restic' && !/^[A-Z_][A-Z0-9_]*$/.test(String(node.properties.passwordSecret ?? '')))
        .map((node) =>
          finding(
            'backup.password-not-env',
            node,
            'restic password is not an environment reference',
            `${node.data.label} does not reference an environment variable for RESTIC_PASSWORD.`,
            'Use a name such as RESTIC_PASSWORD and keep the value in a protected environment file.',
            'high',
            'security',
          ),
        );
    },
  },
  {
    id: 'backup.delete-extraneous',
    title: 'Destructive rsync flags need review',
    description: '--delete can remove files at the destination when the source is incomplete.',
    severity: 'medium',
    category: 'operations',
    componentTypes: ['backup.rsync'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'backup.rsync' && node.properties.deleteExtraneous === true)
        .map((node) =>
          finding(
            'backup.delete-extraneous',
            node,
            'rsync deletes extraneous files',
            `${node.data.label} runs rsync with --delete.`,
            'Confirm the source is complete and the destination is exclusively owned by this backup.',
            'medium',
            'operations',
          ),
        );
    },
  },
  {
    id: 'backup.no-offsite',
    title: 'At least one offsite backup is required',
    description: 'Local-only backups do not survive host loss.',
    severity: 'high',
    category: 'backup',
    componentTypes: ['backup.rsync'],
    evaluate(ctx) {
      if (ctx.nodes.some((node) => node.type === 'backup.restic')) return [];
      const local = ctx.nodes.filter(
        (node) => node.type === 'backup.rsync' && !String(node.properties.destination ?? '').includes(':'),
      );
      if (local.length === 0) return [];
      return [
        {
          ruleId: 'backup.no-offsite',
          title: 'No offsite backup configured',
          detail: 'Every rsync destination is local to the host.',
          severity: 'high',
          category: 'backup',
          remediation: 'Add a restic repository in a separate failure domain.',
        },
      ];
    },
  },
];
