import {
  parseKeyValueLines,
  type Diagnostic,
  type EndpointInfo,
  type PortBinding,
  type ResolvedNode,
  type SimulationContext,
  type SimulationContribution,
} from '@infra-builder/core';

export function simulateCompose(ctx: SimulationContext): SimulationContribution {
  const diagnostics: Diagnostic[] = [];
  const ports: PortBinding[] = [];
  const endpoints: EndpointInfo[] = [];
  let memoryMb = 0;
  let cpu = 0;
  let storageGb = 0;

  const proxies = ctx.nodes.filter((node) => node.type === 'proxy.nginx');
  const services = ctx.nodes.filter((node) =>
    ['app', 'proxy', 'database', 'logging'].includes(node.definition.category),
  );

  for (const node of services) {
    const label = node.data.label;
    switch (node.type) {
      case 'proxy.nginx': {
        const tls = bool(node.properties.tls);
        const listenPort = Number(node.properties.listenPort ?? 443);
        memoryMb += 128;
        ports.push({ nodeId: node.id, port: 80, protocol: 'tcp', label: `${label} http` });
        if (tls) {
          ports.push({
            nodeId: node.id,
            port: listenPort,
            protocol: 'tcp',
            label: `${label} https`,
          });
        }
        endpoints.push({
          nodeId: node.id,
          url: `${tls ? 'https' : 'http'}://${str(node.properties.serverName) || 'example.com'}`,
          label: `${label} edge`,
        });
        if (tls) {
          const upstreams = ctx.nodes.filter(
            (candidate) =>
              ctx.graph.edges.some(
                (edge) =>
                  edge.source === node.id &&
                  edge.target === candidate.id &&
                  (edge.kind ?? 'traffic') === 'traffic',
              ),
          );
          if (upstreams.length === 0) {
            diagnostics.push({
              severity: 'warning',
              code: 'compose.proxy-no-upstream',
              message: `Proxy "${label}" terminates TLS but has no upstream service.`,
              nodeId: node.id,
              pluginId: 'docker-compose',
              remediation: 'Connect the proxy to a service.',
            });
          }
        }
        break;
      }
      case 'database.postgres': {
        memoryMb += Number(node.properties.memoryLimitMb ?? 1024);
        cpu += 1;
        storageGb += 20;
        const hostPort = str(node.properties.port).trim();
        if (hostPort) {
          ports.push({ nodeId: node.id, port: Number(hostPort), protocol: 'tcp', label: `${label} postgres` });
          diagnostics.push({
            severity: 'warning',
            code: 'compose.database-exposed',
            message: `PostgreSQL "${label}" publishes port ${hostPort} on the host.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
            remediation: 'Remove the published port and keep the database on the internal network.',
          });
        }
        endpoints.push({
          nodeId: node.id,
          url: `postgres://${str(node.properties.user) || 'app'}@${label}:5432`,
          label: `${label} internal`,
          internal: true,
        });
        checkPassword(node, diagnostics);
        break;
      }
      case 'database.redis': {
        memoryMb += Number(node.properties.memoryLimitMb ?? 384);
        cpu += 0.5;
        storageGb += 5;
        const hostPort = str(node.properties.port).trim();
        if (hostPort) {
          ports.push({ nodeId: node.id, port: Number(hostPort), protocol: 'tcp', label: `${label} redis` });
          diagnostics.push({
            severity: 'warning',
            code: 'compose.database-exposed',
            message: `Redis "${label}" publishes port ${hostPort} on the host.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
            remediation: 'Keep cache ports internal unless remote access is intentional.',
          });
        }
        endpoints.push({
          nodeId: node.id,
          url: `redis://${label}:6379`,
          label: `${label} internal`,
          internal: true,
        });
        checkPassword(node, diagnostics);
        break;
      }
      case 'logging.loki': {
        memoryMb += Number(node.properties.memoryLimitMb ?? 512);
        cpu += 0.5;
        storageGb += 10;
        const port = Number(node.properties.port ?? 3100);
        ports.push({ nodeId: node.id, port, protocol: 'tcp', label: `${label} loki` });
        endpoints.push({ nodeId: node.id, url: `http://localhost:${port}`, label: `${label} logs` });
        break;
      }
      default: {
        memoryMb += Number(node.properties.memoryLimitMb ?? 512);
        cpu += Number(node.properties.cpuLimit ?? 1);
        const hostPort = str(node.properties.port).trim();
        const image = str(node.properties.image).trim();
        if (hostPort) {
          ports.push({ nodeId: node.id, port: Number(hostPort), protocol: 'tcp', label: `${label} app` });
          endpoints.push({ nodeId: node.id, url: `http://localhost:${hostPort}`, label });
        }
        if (!str(node.properties.healthcheck).trim()) {
          diagnostics.push({
            severity: 'warning',
            code: 'compose.no-healthcheck',
            message: `Service "${label}" has no health check.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
            remediation: 'Add a health check command so Compose can report container health.',
          });
        }
        if (str(node.properties.networkMode) === 'host') {
          diagnostics.push({
            severity: 'warning',
            code: 'compose.host-network',
            message: `Service "${label}" uses host networking and bypasses network isolation.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
            remediation: 'Use a bridge network and publish only the required port.',
          });
        }
        if (bool(node.properties.privileged)) {
          diagnostics.push({
            severity: 'warning',
            code: 'compose.privileged',
            message: `Service "${label}" runs privileged.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
            remediation: 'Grant specific capabilities instead of privileged mode.',
          });
        }
        checkImage(image, node, diagnostics);
        checkInlineSecrets(node, diagnostics);
        if (Number(node.properties.replicas ?? 1) > 1 && hostPort) {
          diagnostics.push({
            severity: 'warning',
            code: 'compose.replicas-with-published-port',
            message: `Service "${label}" runs ${node.properties.replicas} replicas but publishes a fixed host port.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
            remediation: 'Put a proxy in front and remove the published port, or use a load balancer.',
          });
        }
        if (hostPort && proxies.length === 0) {
          diagnostics.push({
            severity: 'warning',
            code: 'compose.no-proxy',
            message: `Service "${label}" is exposed without a reverse proxy.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
            remediation: 'Add an nginx proxy for TLS termination and request routing.',
          });
        }
        if (str(node.properties.restartPolicy) === 'no') {
          diagnostics.push({
            severity: 'warning',
            code: 'compose.no-restart-policy',
            message: `Service "${label}" will not restart automatically.`,
            nodeId: node.id,
            pluginId: 'docker-compose',
          });
        }
        break;
      }
    }
  }

  for (const node of ctx.nodes) {
    if (node.type === 'docker.volume') {
      storageGb += Number(node.properties.sizeGb ?? 0);
    }
  }

  return {
    diagnostics,
    ports,
    endpoints,
    resources: { memoryMb, cpu, storageGb },
    steps: [
      {
        id: 'compose-services',
        label: 'Compose services',
        status: diagnostics.some((entry) => entry.severity === 'error') ? 'failed' : 'passed',
        detail: `${services.length} container service(s) resolved from the canvas.`,
      },
    ],
  };
}

function checkImage(image: string, node: ResolvedNode, diagnostics: Diagnostic[]) {
  if (!image) return;
  if (image.includes('@sha256:')) return;
  const lastSegment = image.split('/').pop() ?? image;
  const tagIndex = lastSegment.lastIndexOf(':');
  const tag = tagIndex >= 0 ? lastSegment.slice(tagIndex + 1) : '';
  if (!tag || tag === 'latest') {
    diagnostics.push({
      severity: 'warning',
      code: 'compose.latest-tag',
      message: `Service "${node.data.label}" uses an unpinned image tag.`,
      nodeId: node.id,
      pluginId: 'docker-compose',
      remediation: 'Pin an explicit version or digest for reproducible deployments.',
    });
  }
}

function checkPassword(node: ResolvedNode, diagnostics: Diagnostic[]) {
  const password = str(node.properties.password);
  if (!password) return;
  if (/^(change[-_ ]?me|password|admin|secret|example|12345)/i.test(password) || password.length < 12) {
    diagnostics.push({
      severity: 'warning',
      code: 'compose.weak-password',
      message: `"${node.data.label}" uses a weak or placeholder password.`,
      nodeId: node.id,
      pluginId: 'docker-compose',
      remediation: 'Generate a long random password and store it in a secret manager.',
    });
  }
}

function checkInlineSecrets(node: ResolvedNode, diagnostics: Diagnostic[]) {
  const env = parseKeyValueLines(node.properties.environment);
  for (const [key, value] of Object.entries(env)) {
    if (/(SECRET|PASSWORD|TOKEN|PRIVATE_KEY)/i.test(key) && value && !value.startsWith('${')) {
      diagnostics.push({
        severity: 'warning',
        code: 'compose.inline-secret',
        message: `Service "${node.data.label}" defines ${key} inline.`,
        nodeId: node.id,
        pluginId: 'docker-compose',
        remediation: 'Reference a secret from your environment or secret manager.',
      });
    }
  }
}

function str(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value)) return value.map(String).join('\n');
  return String(value);
}

function bool(value: unknown): boolean {
  return value === true || value === 'true';
}
