import type { InfraPlugin } from '@infra-builder/core';
import { components } from './components';
import { compileCompose } from './compiler';
import { simulateCompose } from './simulator';
import { composeAuditRules } from './audit';

export const dockerComposePlugin: InfraPlugin = {
  manifest: {
    id: 'docker-compose',
    name: 'Docker Compose',
    version: '1.0.0',
    description:
      'Design, simulate and compile Docker Compose stacks with nginx, PostgreSQL, Redis and Loki components.',
    author: 'Infra Builder',
    homepage: 'https://github.com/403access/infra-builder',
    license: 'MIT',
    capabilities: ['components', 'compiler', 'simulator', 'audit'],
    categories: ['app', 'proxy', 'database', 'network', 'storage', 'logging'],
  },
  components,
  compile: compileCompose,
  simulate: simulateCompose,
  auditRules: composeAuditRules,
};

export { components, compileCompose, simulateCompose, composeAuditRules };
export * from './components';
export default dockerComposePlugin;
