import { describe, expect, test } from 'bun:test';
import {
  compileGraph,
  createNode,
  runAudit,
  simulateGraph,
  type CanvasEdge,
  type ComponentDefinition,
  type InfraGraph,
  type ProjectSnapshot,
} from '@infra-builder/core';
import { backupComponents, backupPlugin } from '../src/index';

const project: ProjectSnapshot = {
  id: 'proj_backup',
  name: 'Backup project',
  description: '',
  environment: 'production',
  settings: {},
};

function def(type: string): ComponentDefinition {
  const found = backupComponents.find((component) => component.type === type);
  if (!found) throw new Error(`missing ${type}`);
  return found;
}

function node(type: string, id: string, label: string, properties: Record<string, unknown> = {}) {
  return createNode(def(type), { x: 0, y: 0 }, { id, label, properties: properties as never });
}

function graph(nodes: InfraGraph['nodes'], edges: CanvasEdge[] = []): InfraGraph {
  return { nodes, edges };
}

describe('backup compiler', () => {
  test('compiles rsync and restic policies with systemd timers', async () => {
    const result = await compileGraph(
      project,
      graph([
        node('backup.rsync', 'rsync', 'nightly-files', {
          source: '/srv/app',
          destination: 'backup@backups.example.com:/backups/app',
          schedule: '0 2 * * *',
          excludes: 'node_modules\n.cache',
          deleteExtraneous: false,
          bandwidthLimitKbps: 5000,
        }),
        node('backup.restic', 'restic', 'offsite', {
          repository: 's3:https://s3.example.com/app',
          passwordSecret: 'RESTIC_PASSWORD',
          paths: '/srv/app\n/etc/app',
          schedule: '0 3 * * *',
          keepDaily: 7,
          keepWeekly: 4,
          keepMonthly: 6,
          prune: true,
        }),
      ]),
      [backupPlugin],
    );

    expect(result.ok).toBe(true);
    const paths = result.files.map((file) => file.path);
    expect(paths).toContain('backup/rsync-nightly-files.sh');
    expect(paths).toContain('backup/rsync-nightly-files.timer');
    expect(paths).toContain('backup/restic-offsite.sh');
    expect(paths).toContain('backup/.env.example');
    expect(paths).toContain('backup/README.md');

    const rsync = result.files.find((file) => file.path === 'backup/rsync-nightly-files.sh')!;
    expect(rsync.content).toContain('rsync -az --numeric-ids');
    expect(rsync.content).toContain('--bwlimit=5000');
    expect(rsync.content).toContain('--exclude=');
    expect(rsync.executable).toBe(true);

    const restic = result.files.find((file) => file.path === 'backup/restic-offsite.sh')!;
    expect(restic.content).toContain('restic backup');
    expect(restic.content).toContain('--keep-daily 7');
    expect(restic.content).toContain('RESTIC_PASSWORD');
    expect(restic.content).not.toContain('actual-password');

    const timer = result.files.find((file) => file.path === 'backup/rsync-nightly-files.timer')!;
    expect(timer.content).toContain('OnCalendar=*-*-* 02:00:00');

    const env = result.files.find((file) => file.path === 'backup/.env.example')!;
    expect(env.content).toContain('RESTIC_PASSWORD=change-me');
    expect(env.content).toContain('mode 0600');
  });

  test('warns when a cron expression cannot map to systemd', async () => {
    const result = await compileGraph(
      project,
      graph([
        node('backup.rsync', 'rsync', 'weekly', {
          source: '/srv/app',
          destination: '/mnt/backup',
          schedule: '0 0 * * 1',
        }),
      ]),
      [backupPlugin],
    );
    expect(result.ok).toBe(true);
    expect(result.diagnostics.some((entry) => entry.code === 'backup.schedule-fallback')).toBe(true);
    expect(result.diagnostics.some((entry) => entry.code === 'backup.rsync-local-destination')).toBe(true);
  });

  test('rejects raw restic passwords', async () => {
    const result = await compileGraph(
      project,
      graph([
        node('backup.restic', 'restic', 'bad', {
          repository: 'sftp:backup@host:/repo',
          passwordSecret: 'super-secret-password',
          paths: '/srv/app',
          schedule: '0 3 * * *',
        }),
      ]),
      [backupPlugin],
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === 'backup.invalid-secret-name')).toBe(true);
  });

  test('blocks compilation when required paths are missing', async () => {
    const result = await compileGraph(
      project,
      graph([
        node('backup.restic', 'restic', 'bad', {
          repository: 'sftp:backup@host:/repo',
          passwordSecret: 'RESTIC_PASSWORD',
          paths: '',
          schedule: '0 3 * * *',
        }),
      ]),
      [backupPlugin],
    );
    expect(result.ok).toBe(false);
    expect(result.diagnostics.some((entry) => entry.code === 'graph.required-property')).toBe(true);
  });
});

describe('backup simulation and audit', () => {
  test('simulates policy risk', async () => {
    const result = await simulateGraph(
      project,
      graph([
        node('backup.rsync', 'rsync', 'local', {
          source: '/srv/app',
          destination: '/mnt/backup',
          schedule: 'bad',
          deleteExtraneous: true,
        }),
      ]),
      [backupPlugin],
    );
    const codes = result.diagnostics.map((entry) => entry.code);
    expect(codes).toContain('backup.invalid-schedule');
    expect(codes).toContain('backup.local-only');
    expect(codes).toContain('backup.delete-enabled');
    expect(codes).toContain('backup.no-offsite');
  });

  test('audits missing schedules, short retention and raw passwords', () => {
    const report = runAudit(
      project,
      graph([
        node('backup.rsync', 'rsync', 'no-schedule', {
          source: '/srv',
          destination: '/mnt/backup',
          schedule: '',
        }),
        node('backup.restic', 'restic', 'short', {
          repository: 'sftp:host:/repo',
          passwordSecret: 'plain-text-password',
          paths: '/srv',
          schedule: '0 3 * * *',
          keepDaily: 2,
        }),
      ]),
      [backupPlugin],
    );
    expect(report.findings.some((entry) => entry.ruleId === 'backup.schedule-missing')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'backup.short-retention')).toBe(true);
    expect(report.findings.some((entry) => entry.ruleId === 'backup.password-not-env')).toBe(true);
    expect(report.score).toBeLessThan(100);
  });
});
