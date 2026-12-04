import {
  parseKeyValueLines,
  type AuditFinding,
  type AuditRule,
  type ResolvedNode,
} from '@infra-builder/core';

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

function imageTag(image: string): string {
  if (image.includes('@sha256:')) return 'digest';
  const last = image.split('/').pop() ?? image;
  const index = last.lastIndexOf(':');
  return index >= 0 ? last.slice(index + 1) : 'latest';
}

function imageIsPinned(image: string): boolean {
  const tag = imageTag(image);
  return tag === 'digest' || (tag !== '' && tag !== 'latest');
}

function password(node: ResolvedNode): string {
  return String(node.properties.password ?? '');
}

function isWeakPassword(value: string): boolean {
  return Boolean(value) && (/^(change[-_ ]?me|password|admin|secret|example|12345)/i.test(value) || value.length < 12);
}

export const composeAuditRules: AuditRule[] = [
  {
    id: 'compose.latest-tag',
    title: 'Container images must be pinned',
    description: 'A floating latest tag makes deployments non-reproducible.',
    severity: 'medium',
    category: 'reliability',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'docker.service')
        .filter((node) => {
          const image = String(node.properties.image ?? '');
          return Boolean(image) && !imageIsPinned(image);
        })
        .map((node) =>
          finding(
            'compose.latest-tag',
            node,
            'Image tag is not pinned',
            `${node.data.label} uses "${String(node.properties.image)}". Deployments may silently pull a different image.`,
            'Pin an explicit version tag or a sha256 digest.',
            'medium',
            'reliability',
          ),
        );
    },
  },
  {
    id: 'compose.weak-database-password',
    title: 'Database passwords must be strong',
    description: 'Placeholder or short passwords are trivially guessable.',
    severity: 'high',
    category: 'security',
    componentTypes: ['database.postgres', 'database.redis'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => ['database.postgres', 'database.redis'].includes(node.type))
        .filter((node) => isWeakPassword(password(node)))
        .map((node) =>
          finding(
            'compose.weak-database-password',
            node,
            'Weak database password',
            `${node.data.label} uses a placeholder or short password.`,
            'Generate at least 20 random characters and store the secret outside the graph.',
            'high',
            'security',
          ),
        );
    },
  },
  {
    id: 'compose.exposed-database',
    title: 'Databases must not be published',
    description: 'Publishing database ports exposes stateful services to the network.',
    severity: 'high',
    category: 'security',
    componentTypes: ['database.postgres', 'database.redis'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => ['database.postgres', 'database.redis'].includes(node.type))
        .filter((node) => String(node.properties.port ?? '').trim() !== '')
        .map((node) =>
          finding(
            'compose.exposed-database',
            node,
            'Database port is published on the host',
            `${node.data.label} publishes port ${String(node.properties.port)} and is reachable from outside the Docker network.`,
            'Remove the published port; connect through the internal network or a proxy.',
            'high',
            'security',
          ),
        );
    },
  },
  {
    id: 'compose.no-healthcheck',
    title: 'Application services need health checks',
    description: 'Health checks let Compose and operators detect broken containers.',
    severity: 'medium',
    category: 'reliability',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'docker.service' && !String(node.properties.healthcheck ?? '').trim())
        .map((node) =>
          finding(
            'compose.no-healthcheck',
            node,
            'Service has no health check',
            `${node.data.label} cannot report container health.`,
            'Add a health check command in the inspector.',
            'medium',
            'reliability',
          ),
        );
    },
  },
  {
    id: 'compose.no-memory-limit',
    title: 'Containers need memory limits',
    description: 'Unbounded containers can starve the host.',
    severity: 'low',
    category: 'performance',
    componentTypes: ['docker.service', 'database.postgres', 'database.redis', 'logging.loki'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => ['database.postgres', 'database.redis', 'logging.loki'].includes(node.type) || node.type === 'docker.service')
        .filter((node) => {
          const limit = Number(node.properties.memoryLimitMb ?? 0);
          return !Number.isFinite(limit) || limit <= 0;
        })
        .map((node) =>
          finding(
            'compose.no-memory-limit',
            node,
            'Container has no memory limit',
            `${node.data.label} can consume all available host memory.`,
            'Set a memory limit in the inspector.',
            'low',
            'performance',
          ),
        );
    },
  },
  {
    id: 'compose.privileged',
    title: 'Containers must not run privileged',
    description: 'Privileged containers are effectively host root.',
    severity: 'critical',
    category: 'security',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'docker.service' && node.properties.privileged === true)
        .map((node) =>
          finding(
            'compose.privileged',
            node,
            'Privileged container',
            `${node.data.label} runs with full host device access.`,
            'Remove privileged mode and grant only the required capabilities.',
            'critical',
            'security',
          ),
        );
    },
  },
  {
    id: 'compose.host-network',
    title: 'Host networking is discouraged',
    description: 'Host networking removes container network isolation.',
    severity: 'high',
    category: 'security',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'docker.service' && String(node.properties.networkMode ?? '') === 'host')
        .map((node) =>
          finding(
            'compose.host-network',
            node,
            'Service uses host networking',
            `${node.data.label} shares the host network namespace.`,
            'Use a bridge network and publish only required ports.',
            'high',
            'security',
          ),
        );
    },
  },
  {
    id: 'compose.inline-secret',
    title: 'Secrets must not be stored inline',
    description: 'Inline secrets leak into generated files and audit evidence.',
    severity: 'high',
    category: 'security',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      const results: AuditFinding[] = [];
      for (const node of ctx.nodes.filter((candidate) => candidate.type === 'docker.service')) {
        const env = parseKeyValueLines(node.properties.environment);
        for (const [key, value] of Object.entries(env)) {
          if (/(SECRET|PASSWORD|TOKEN|PRIVATE_KEY)/i.test(key) && value && !value.startsWith('${')) {
            results.push(
              finding(
                'compose.inline-secret',
                node,
                `Secret ${key} stored inline`,
                `${node.data.label} defines ${key} directly in the environment block.`,
                'Store the value in a secret manager and reference it via ${VAR}.',
                'high',
                'security',
              ),
            );
          }
        }
      }
      return results;
    },
  },
  {
    id: 'compose.no-proxy',
    title: 'Public applications should use a proxy',
    description: 'A proxy centralizes TLS, headers and routing.',
    severity: 'medium',
    category: 'security',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      if (ctx.nodes.some((node) => node.type === 'proxy.nginx')) return [];
      return ctx.nodes
        .filter((node) => node.type === 'docker.service' && String(node.properties.port ?? '').trim() !== '')
        .map((node) =>
          finding(
            'compose.no-proxy',
            node,
            'Service is exposed without a reverse proxy',
            `${node.data.label} publishes a port directly to the host.`,
            'Add an nginx proxy and keep the service port internal.',
            'medium',
            'security',
          ),
        );
    },
  },
  {
    id: 'compose.single-replica',
    title: 'Public services should be redundant',
    description: 'A single published replica is a single point of failure.',
    severity: 'low',
    category: 'reliability',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      return ctx.nodes
        .filter(
          (node) =>
            node.type === 'docker.service' &&
            String(node.properties.port ?? '').trim() !== '' &&
            Number(node.properties.replicas ?? 1) < 2,
        )
        .map((node) =>
          finding(
            'compose.single-replica',
            node,
            'Service runs a single replica',
            `${node.data.label} has one instance and no redundancy.`,
            'Run at least two replicas behind a proxy or accept the availability trade-off.',
            'low',
            'reliability',
          ),
        );
    },
  },
  {
    id: 'compose.no-restart-policy',
    title: 'Services should restart automatically',
    description: 'A missing restart policy leaves services down after a host reboot.',
    severity: 'medium',
    category: 'reliability',
    componentTypes: ['docker.service'],
    evaluate(ctx) {
      return ctx.nodes
        .filter((node) => node.type === 'docker.service' && String(node.properties.restartPolicy ?? 'unless-stopped') === 'no')
        .map((node) =>
          finding(
            'compose.no-restart-policy',
            node,
            'Service will not restart',
            `${node.data.label} has restart policy "no".`,
            'Use "unless-stopped" or "on-failure".',
            'medium',
            'reliability',
          ),
        );
    },
  },
];
