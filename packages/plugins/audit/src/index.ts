import type { InfraPlugin } from '@infra-builder/core';
import { crossCuttingAuditRules } from './rules';

export const auditPlugin: InfraPlugin = {
  manifest: {
    id: 'audit',
    name: 'Infrastructure Audit',
    version: '1.0.0',
    description:
      'Cross-cutting audit rules for backup coverage, offsite resilience, logging, orphaned components and redundancy.',
    author: 'Infra Builder',
    homepage: 'https://github.com/403access/infra-builder',
    license: 'MIT',
    capabilities: ['audit'],
    categories: ['security', 'backup', 'monitoring'],
  },
  auditRules: crossCuttingAuditRules,
};

export { crossCuttingAuditRules };
export default auditPlugin;
