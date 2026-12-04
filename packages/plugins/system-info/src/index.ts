import type { InfraPlugin } from '@infra-builder/core';
import { systemInfoCollectors } from './collectors';
import { systemInfoAuditRules } from './audit';

export const systemInfoPlugin: InfraPlugin = {
  manifest: {
    id: 'system-info',
    name: 'System Information',
    version: '1.0.0',
    description:
      'Read-only collectors for OS, users, groups, file permissions, SSH keys, Docker access and security posture.',
    author: 'Infra Builder',
    homepage: 'https://github.com/403access/infra-builder',
    license: 'MIT',
    capabilities: ['collector', 'audit'],
    categories: ['security'],
  },
  collectors: systemInfoCollectors,
  auditRules: systemInfoAuditRules,
};

export { systemInfoCollectors, systemInfoAuditRules };
export { permissionStatus, PERMISSION_PATHS } from './collectors';
export default systemInfoPlugin;
