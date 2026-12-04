import type { AuditFinding, AuditRule, SystemFact } from '@infra-builder/core';

function finding(
  ruleId: string,
  fact: SystemFact,
  title: string,
  detail: string,
  severity: AuditFinding['severity'],
  remediation: string,
): AuditFinding {
  return {
    ruleId,
    title,
    detail,
    severity,
    category: 'security',
    resource: fact.path ?? fact.label,
    evidence: { key: fact.key, value: fact.value },
    remediation,
  };
}

export const systemInfoAuditRules: AuditRule[] = [
  {
    id: 'system.world-writable-path',
    title: 'Paths must not be world-writable',
    description: 'World-writable application paths allow local privilege escalation.',
    severity: 'medium',
    category: 'security',
    evaluate(ctx) {
      return ctx.facts
        .filter((fact) => fact.collector === 'permissions' && fact.status === 'warning')
        .map((fact) =>
          finding(
            'system.world-writable-path',
            fact,
            'World-writable path',
            `${fact.path ?? fact.label} is writable by any local user: ${String(fact.value)}.`,
            'medium',
            'Remove world-write permission and serve user content through the application.',
          ),
        );
    },
  },
  {
    id: 'system.ssh-key-permissions',
    title: 'SSH private keys must be private',
    description: 'Group- or world-readable private keys allow lateral movement.',
    severity: 'high',
    category: 'security',
    evaluate(ctx) {
      return ctx.facts
        .filter((fact) => fact.path?.includes('.ssh/') && fact.status !== 'ok')
        .map((fact) =>
          finding(
            'system.ssh-key-permissions',
            fact,
            'SSH private key permissions are too open',
            `${fact.path} is ${String(fact.value)}.`,
            'high',
            'Run: chmod 600 <key> and verify ownership belongs to the deploy user.',
          ),
        );
    },
  },
  {
    id: 'system.docker-socket',
    title: 'Docker socket must be protected',
    description: 'Write access to the Docker socket is equivalent to host root.',
    severity: 'critical',
    category: 'security',
    evaluate(ctx) {
      return ctx.facts
        .filter((fact) => fact.path === '/var/run/docker.sock' && fact.status === 'critical')
        .map((fact) =>
          finding(
            'system.docker-socket',
            fact,
            'Docker socket permissions are unsafe',
            `The socket mode is ${String(fact.value)}.`,
            'critical',
            'Restrict the socket to root:docker with mode 0660.',
          ),
        );
    },
  },
  {
    id: 'system.running-as-root',
    title: 'Services should not run as root',
    description: 'Root execution turns any application bug into host compromise.',
    severity: 'high',
    category: 'security',
    evaluate(ctx) {
      return ctx.facts
        .filter((fact) => fact.key === 'system.root' && fact.status === 'critical')
        .map((fact) =>
          finding(
            'system.running-as-root',
            fact,
            'Collection runs as root',
            'The current user is root.',
            'high',
            'Create a dedicated deploy user and grant only the required permissions.',
          ),
        );
    },
  },
  {
    id: 'system.docker-unavailable',
    title: 'Docker should be observable',
    description: 'If the daemon is unreachable, health, logs and backups cannot be verified.',
    severity: 'medium',
    category: 'operations',
    evaluate(ctx) {
      return ctx.facts
        .filter((fact) => fact.key === 'docker.version' && fact.status === 'warning')
        .map((fact) =>
          finding(
            'system.docker-unavailable',
            fact,
            'Docker daemon is not reachable',
            String(fact.detail ?? 'The collector could not query the Docker server.'),
            'medium',
            'Verify the Docker service, socket permissions and the SSH user groups.',
          ),
        );
    },
  },
  {
    id: 'system.docker-group',
    title: 'Docker group membership is root-equivalent',
    description: 'Membership in the docker group grants control of the host daemon.',
    severity: 'info',
    category: 'security',
    evaluate(ctx) {
      return ctx.facts
        .filter((fact) => fact.key === 'docker.group' && String(fact.value) === 'member')
        .map((fact) =>
          finding(
            'system.docker-group',
            fact,
            'User is a member of the docker group',
            'Docker group members can mount host paths and run privileged containers.',
            'info',
            'Accept the risk for deploy users, or use rootless Docker / a socket proxy.',
          ),
        );
    },
  },
];
