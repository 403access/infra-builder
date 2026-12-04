import type { ComponentDefinition } from '@infra-builder/core';

const restartOptions = [
  { label: 'Unless stopped', value: 'unless-stopped' },
  { label: 'Always', value: 'always' },
  { label: 'On failure', value: 'on-failure' },
  { label: 'No', value: 'no' },
];

export const serviceComponent: ComponentDefinition = {
  type: 'docker.service',
  title: 'Service',
  category: 'app',
  description: 'A containerized application service with ports, health checks and resource limits.',
  icon: 'Box',
  color: '#38bdf8',
  tags: ['container', 'application'],
  inputs: [{ id: 'traffic', label: 'Traffic' }, { id: 'dependency', label: 'Depends on', kind: 'dependency' }],
  outputs: [{ id: 'traffic', label: 'Traffic' }, { id: 'dependency', label: 'Dependency', kind: 'dependency' }],
  properties: [
    { key: 'image', label: 'Image', type: 'text', required: true, default: '', placeholder: 'ghcr.io/acme/api:1.4.2', group: 'Runtime' },
    { key: 'command', label: 'Command', type: 'textarea', default: '', placeholder: 'node dist/server.js', group: 'Runtime' },
    { key: 'containerPort', label: 'Container port', type: 'port', default: 3000, group: 'Networking' },
    { key: 'port', label: 'Published host port', type: 'port', default: '', placeholder: 'Leave empty to stay internal', group: 'Networking', help: 'Publishes the container port on the host.' },
    { key: 'networkMode', label: 'Network mode', type: 'select', default: 'bridge', options: [
      { label: 'Bridge', value: 'bridge' },
      { label: 'Host', value: 'host' },
      { label: 'None', value: 'none' },
    ], group: 'Networking', advanced: true },
    { key: 'replicas', label: 'Replicas', type: 'number', default: 1, min: 0, max: 50, group: 'Scaling' },
    { key: 'restartPolicy', label: 'Restart policy', type: 'select', default: 'unless-stopped', options: restartOptions, group: 'Reliability' },
    { key: 'memoryLimitMb', label: 'Memory limit (MB)', type: 'number', default: 512, min: 32, step: 32, group: 'Resources' },
    { key: 'cpuLimit', label: 'CPU limit (vCPU)', type: 'number', default: 1, min: 0.1, step: 0.1, group: 'Resources' },
    { key: 'healthcheck', label: 'Health check command', type: 'text', default: '', placeholder: 'curl -fsS http://localhost:3000/healthz', group: 'Reliability', help: 'Rendered as a Docker CMD-SHELL health check.' },
    { key: 'environment', label: 'Environment', type: 'keyvalue', default: '', placeholder: 'NODE_ENV=production\nLOG_LEVEL=info', group: 'Configuration' },
    { key: 'volumes', label: 'Volume mounts', type: 'textarea', default: '', placeholder: '/srv/data:/data', group: 'Configuration', advanced: true },
    { key: 'privileged', label: 'Privileged', type: 'boolean', default: false, group: 'Security', advanced: true },
  ],
};

export const networkComponent: ComponentDefinition = {
  type: 'docker.network',
  title: 'Network',
  category: 'network',
  description: 'A Compose network that services can join through canvas connections.',
  icon: 'Network',
  color: '#a78bfa',
  tags: ['network', 'compose'],
  inputs: [{ id: 'traffic', label: 'Members' }],
  outputs: [{ id: 'traffic', label: 'Members' }],
  properties: [
    { key: 'name', label: 'Network name', type: 'text', required: true, default: 'app-net', group: 'Network' },
    { key: 'driver', label: 'Driver', type: 'select', default: 'bridge', options: [
      { label: 'Bridge', value: 'bridge' },
      { label: 'Overlay', value: 'overlay' },
      { label: 'Macvlan', value: 'macvlan' },
    ], group: 'Network' },
    { key: 'subnet', label: 'Subnet', type: 'text', default: '172.28.0.0/16', placeholder: '172.28.0.0/16', group: 'Network', advanced: true },
    { key: 'internal', label: 'Internal only', type: 'boolean', default: false, group: 'Network' },
  ],
};

export const volumeComponent: ComponentDefinition = {
  type: 'docker.volume',
  title: 'Volume',
  category: 'storage',
  description: 'A named volume for stateful data.',
  icon: 'HardDrive',
  color: '#f59e0b',
  tags: ['storage', 'volume'],
  properties: [
    { key: 'name', label: 'Volume name', type: 'text', required: true, default: 'app-data', group: 'Volume' },
    { key: 'driver', label: 'Driver', type: 'select', default: 'local', options: [
      { label: 'Local', value: 'local' },
      { label: 'NFS', value: 'nfs' },
    ], group: 'Volume' },
    { key: 'sizeGb', label: 'Estimated size (GB)', type: 'number', default: 20, min: 1, group: 'Volume' },
  ],
};

export const nginxComponent: ComponentDefinition = {
  type: 'proxy.nginx',
  title: 'nginx Proxy',
  category: 'proxy',
  description: 'TLS-terminating reverse proxy with generated upstreams from canvas connections.',
  icon: 'ShieldCheck',
  color: '#22c55e',
  tags: ['proxy', 'tls', 'edge'],
  inputs: [{ id: 'traffic', label: 'Client traffic' }],
  outputs: [{ id: 'traffic', label: 'Upstream traffic' }],
  properties: [
    { key: 'serverName', label: 'Server name', type: 'text', default: 'example.com', required: true, group: 'Edge' },
    { key: 'listenPort', label: 'HTTPS port', type: 'port', default: 443, group: 'Edge' },
    { key: 'tls', label: 'Terminate TLS', type: 'boolean', default: true, group: 'TLS' },
    { key: 'redirectHttp', label: 'Redirect HTTP to HTTPS', type: 'boolean', default: true, group: 'TLS' },
    { key: 'image', label: 'Image', type: 'text', default: 'nginx:1.27-alpine', group: 'Runtime' },
    { key: 'clientMaxBodyMb', label: 'Max body (MB)', type: 'number', default: 16, min: 1, group: 'Limits' },
    { key: 'extraConfig', label: 'Extra server config', type: 'textarea', default: '', group: 'Advanced', advanced: true },
  ],
};

export const postgresComponent: ComponentDefinition = {
  type: 'database.postgres',
  title: 'PostgreSQL',
  category: 'database',
  description: 'PostgreSQL with a persistent volume, generated credentials and health check.',
  icon: 'Database',
  color: '#60a5fa',
  tags: ['database', 'sql', 'stateful'],
  inputs: [{ id: 'traffic', label: 'Connections' }],
  outputs: [{ id: 'volume', label: 'Volume', kind: 'volume' }],
  properties: [
    { key: 'version', label: 'Major version', type: 'text', default: '16', group: 'Database' },
    { key: 'database', label: 'Database name', type: 'text', default: 'app', required: true, group: 'Database' },
    { key: 'user', label: 'User', type: 'text', default: 'app', required: true, group: 'Database' },
    { key: 'password', label: 'Password', type: 'secret', default: '', required: true, group: 'Credentials', help: 'Rendered as an environment variable reference in Compose.' },
    { key: 'volumeName', label: 'Volume name', type: 'text', default: 'app-pgdata', group: 'Storage' },
    { key: 'port', label: 'Published host port', type: 'port', default: '', placeholder: 'Keep private', group: 'Networking' },
    { key: 'memoryLimitMb', label: 'Memory limit (MB)', type: 'number', default: 1024, min: 128, step: 128, group: 'Resources' },
  ],
};

export const redisComponent: ComponentDefinition = {
  type: 'database.redis',
  title: 'Redis',
  category: 'database',
  description: 'Redis cache with maxmemory policy, optional password and persistence.',
  icon: 'Zap',
  color: '#ef4444',
  tags: ['database', 'cache', 'stateful'],
  inputs: [{ id: 'traffic', label: 'Connections' }],
  outputs: [{ id: 'volume', label: 'Volume', kind: 'volume' }],
  properties: [
    { key: 'version', label: 'Version', type: 'text', default: '7', group: 'Cache' },
    { key: 'maxmemory', label: 'Max memory', type: 'text', default: '256mb', group: 'Cache' },
    { key: 'password', label: 'Password', type: 'secret', default: '', group: 'Credentials', help: 'Optional; emitted as an environment reference.' },
    { key: 'port', label: 'Published host port', type: 'port', default: '', placeholder: 'Keep private', group: 'Networking' },
    { key: 'memoryLimitMb', label: 'Container memory (MB)', type: 'number', default: 384, min: 64, step: 64, group: 'Resources' },
  ],
};

export const lokiComponent: ComponentDefinition = {
  type: 'logging.loki',
  title: 'Loki',
  category: 'logging',
  description: 'Single-binary log aggregation with retention configuration.',
  icon: 'ScrollText',
  color: '#f472b6',
  tags: ['logs', 'observability'],
  inputs: [{ id: 'logs', label: 'Log shippers' }],
  properties: [
    { key: 'port', label: 'HTTP port', type: 'port', default: 3100, group: 'Loki' },
    { key: 'retentionDays', label: 'Retention (days)', type: 'number', default: 30, min: 1, group: 'Loki' },
    { key: 'image', label: 'Image', type: 'text', default: 'grafana/loki:3.2.0', group: 'Runtime' },
    { key: 'memoryLimitMb', label: 'Memory limit (MB)', type: 'number', default: 512, min: 128, step: 128, group: 'Resources' },
  ],
};

export const components = [
  serviceComponent,
  networkComponent,
  volumeComponent,
  nginxComponent,
  postgresComponent,
  redisComponent,
  lokiComponent,
];
