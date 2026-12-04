import type { InfraPlugin } from '@infra-builder/core';
import { backupComponents } from './components';
import { compileBackups } from './compiler';
import { simulateBackups } from './simulator';
import { backupAuditRules } from './audit';

export const backupPlugin: InfraPlugin = {
  manifest: {
    id: 'backup',
    name: 'Backup & Recovery',
    version: '1.0.0',
    description:
      'rsync and restic backup policies with cron schedules, systemd timers, retention and restore runbooks.',
    author: 'Infra Builder',
    homepage: 'https://github.com/403access/infra-builder',
    license: 'MIT',
    capabilities: ['components', 'compiler', 'simulator', 'audit', 'backup'],
    categories: ['backup'],
  },
  components: backupComponents,
  compile: compileBackups,
  simulate: simulateBackups,
  auditRules: backupAuditRules,
};

export { backupComponents, compileBackups, simulateBackups, backupAuditRules };
export * from './components';
export default backupPlugin;
