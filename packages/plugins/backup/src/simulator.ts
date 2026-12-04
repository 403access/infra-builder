import type {
  Diagnostic,
  ResolvedNode,
  SimulationContext,
  SimulationContribution,
} from '@infra-builder/core';

export function simulateBackups(ctx: SimulationContext): SimulationContribution {
  const backupNodes = ctx.nodes.filter((node) => node.type === 'backup.rsync' || node.type === 'backup.restic');
  if (backupNodes.length === 0) return { diagnostics: [], steps: [] };

  const diagnostics: Diagnostic[] = [];
  for (const node of backupNodes) {
    const schedule = String(node.properties.schedule ?? '').trim();
    if (schedule.split(/\s+/).filter(Boolean).length !== 5) {
      diagnostics.push({
        severity: 'warning',
        code: 'backup.invalid-schedule',
        message: `Backup "${node.data.label}" does not have a valid 5-field cron schedule.`,
        nodeId: node.id,
        pluginId: 'backup',
        remediation: 'Use a cron expression like "0 2 * * *".',
      });
    }

    if (node.type === 'backup.rsync') {
      const destination = String(node.properties.destination ?? '');
      if (!destination.includes(':')) {
        diagnostics.push({
          severity: 'info',
          code: 'backup.local-only',
          message: `rsync "${node.data.label}" targets a local path. Offsite copies are not configured.`,
          nodeId: node.id,
          pluginId: 'backup',
        });
      }
      if (node.properties.deleteExtraneous === true) {
        diagnostics.push({
          severity: 'warning',
          code: 'backup.delete-enabled',
          message: `rsync "${node.data.label}" deletes extraneous destination files.`,
          nodeId: node.id,
          pluginId: 'backup',
          remediation: 'Confirm this is intentional and that the destination is not shared.',
        });
      }
    } else {
      const keepDaily = Number(node.properties.keepDaily ?? 7);
      if (keepDaily < 7) {
        diagnostics.push({
          severity: 'warning',
          code: 'backup.short-retention',
          message: `restic "${node.data.label}" keeps ${keepDaily} daily snapshot(s).`,
          nodeId: node.id,
          pluginId: 'backup',
        });
      }
      if (!/^[A-Z_][A-Z0-9_]*$/.test(String(node.properties.passwordSecret ?? ''))) {
        diagnostics.push({
          severity: 'warning',
          code: 'backup.invalid-secret-name',
          message: `restic "${node.data.label}" does not reference an environment variable for its password.`,
          nodeId: node.id,
          pluginId: 'backup',
        });
      }
    }
  }

  const hasLocalOnly = backupNodes.some(
    (node) => node.type === 'backup.rsync' && !String(node.properties.destination ?? '').includes(':'),
  );
  const hasRestic = backupNodes.some((node) => node.type === 'backup.restic');
  if (hasLocalOnly && !hasRestic) {
    diagnostics.push({
      severity: 'warning',
      code: 'backup.no-offsite',
      message: 'All backups are local. A host failure would destroy the source and the backup.',
      pluginId: 'backup',
      remediation: 'Add a restic repository in a different failure domain.',
    });
  }

  return {
    diagnostics,
    resources: { memoryMb: 0, cpu: 0, storageGb: 0 },
    steps: [
      {
        id: 'backup-policies',
        label: 'Backup policies',
        status: diagnostics.some((entry) => entry.severity === 'error')
          ? 'failed'
          : diagnostics.some((entry) => entry.severity === 'warning')
            ? 'warning'
            : 'passed',
        detail: `${backupNodes.length} backup policy/policies validated.`,
      },
    ],
  };
}

export function backupNodeLabel(node: ResolvedNode): string {
  return node.data.label || node.type;
}
