import { slugify } from './graph';
import type {
  CanvasNode,
  ConfiguredPort,
  ConfiguredService,
  DiscoveredContainer,
  DiscoveredInfrastructure,
  DriftChange,
  DriftMatch,
  DriftReport,
  DriftSeverity,
  InfraGraph,
  JsonValue,
} from './types';

/**
 * Component types that the Docker Compose compiler turns into services.
 * Discovery uses the same list so the comparison is like for like.
 */
const COMPOSE_SERVICE_TYPES = new Set([
  'docker.service',
  'proxy.nginx',
  'database.postgres',
  'database.redis',
  'logging.loki',
]);

const SEVERITY_WEIGHT: Record<DriftSeverity, number> = {
  critical: 30,
  high: 15,
  medium: 8,
  low: 3,
  info: 0,
};

const SEVERITY_ORDER: DriftSeverity[] = ['critical', 'high', 'medium', 'low', 'info'];

/**
 * Builds the service inventory that the canvas says should be deployed.
 * Names follow the Docker Compose compiler, including its collision suffix.
 */
export function configuredServices(graph: InfraGraph): ConfiguredService[] {
  const nodes = graph.nodes.filter((node) => COMPOSE_SERVICE_TYPES.has(node.type));
  const names = serviceNames(nodes);
  return nodes
    .map((node) => ({
      nodeId: node.id,
      name: names.get(node.id) ?? slugify(node.data.label || node.type),
      label: node.data.label,
      type: node.type,
      image: expectedImage(node),
      ports: expectedPorts(node),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Compares the configured graph against an observed Docker inventory.
 *
 * Matching is intentionally forgiving: Compose labels are preferred, then
 * container names with project prefixes and replica suffixes are normalised.
 * The result is deterministic and safe to persist.
 */
export function diffInfrastructure(
  graph: InfraGraph,
  observed: DiscoveredInfrastructure,
): DriftReport {
  const configured = configuredServices(graph);
  const remaining = [...observed.containers];
  const changes: DriftChange[] = [];
  const matches: DriftMatch[] = [];
  let changeIndex = 0;

  const push = (change: Omit<DriftChange, 'id'>) => {
    changeIndex += 1;
    changes.push({ ...change, id: `drift_${changeIndex}_${change.kind}` });
  };

  for (const service of configured) {
    const index = remaining.findIndex((container) => matchesService(container, service.name));
    if (index === -1) {
      push({
        kind: 'missing',
        severity: 'critical',
        title: `Missing service: ${service.name}`,
        detail: `"${service.label}" is configured with ${service.image || 'no image'} but no running container was found.`,
        nodeId: service.nodeId,
        configured: { image: service.image, ports: service.ports } as unknown as JsonValue,
        remediation: 'Deploy the service, or remove it from the canvas if it is intentionally retired.',
      });
      continue;
    }

    const container = remaining.splice(index, 1)[0]!;
    matches.push({
      nodeId: service.nodeId,
      configuredName: service.name,
      observedName: container.name,
      observedService: container.service,
      observedImage: container.image,
    });

    if (service.image && container.image && !imagesEqual(service.image, container.image)) {
      const sameRepository = imageRepository(service.image) === imageRepository(container.image);
      push({
        kind: 'image',
        severity: sameRepository ? 'medium' : 'high',
        title: `Image drift: ${service.name}`,
        detail: sameRepository
          ? `Configured ${service.image}, deployed ${container.image} (tag differs).`
          : `Configured ${service.image}, deployed ${container.image} (repository differs).`,
        nodeId: service.nodeId,
        configured: service.image,
        observed: container.image,
        remediation: 'Deploy the configured image tag or update the canvas to match the intended version.',
      });
    }

    if (container.state !== 'running') {
      push({
        kind: 'state',
        severity: container.state === 'paused' ? 'medium' : 'high',
        title: `Unexpected state: ${service.name}`,
        detail: `Container ${container.name} is ${container.state}${container.status ? ` (${container.status})` : ''}.`,
        nodeId: service.nodeId,
        configured: 'running',
        observed: container.state,
        remediation: `Start ${service.name} and inspect its logs if it keeps exiting.`,
      });
    }

    const observedHostPorts = new Set(
      container.ports
        .filter((port) => typeof port.host === 'number')
        .map((port) => port.host as number),
    );
    for (const port of service.ports) {
      if (!observedHostPorts.has(port.host)) {
        push({
          kind: 'port',
          severity: 'high',
          title: `Missing published port: ${service.name}:${port.host}`,
          detail: `The canvas publishes ${port.host}->${port.container}/${port.protocol} but the container does not expose it.`,
          nodeId: service.nodeId,
          configured: port as unknown as JsonValue,
          observed: [...observedHostPorts].sort((a, b) => a - b),
          remediation: 'Recreate the container with the expected port mapping.',
        });
      }
    }
    const expectedHostPorts = new Set(service.ports.map((port) => port.host));
    for (const port of container.ports) {
      if (typeof port.host !== 'number' || expectedHostPorts.has(port.host)) continue;
      push({
        kind: 'port',
        severity: 'low',
        title: `Unexpected published port: ${service.name}:${port.host}`,
        detail: `Container ${container.name} publishes host port ${port.host} but the canvas does not.`,
        nodeId: service.nodeId,
        observed: port as unknown as JsonValue,
        remediation: 'Remove the extra mapping or record it in the canvas.',
      });
    }
  }

  for (const container of remaining) {
    push({
      kind: 'unexpected',
      severity: 'low',
      title: `Undeclared container: ${container.service || container.name}`,
      detail: `${container.name} runs ${container.image || 'an unknown image'} (${container.state}) but has no matching service on the canvas.`,
      observed: {
        name: container.name,
        service: container.service,
        image: container.image,
        state: container.state,
      },
      remediation: 'Remove the container, or add it to the canvas if it is part of the intended stack.',
    });
  }

  const configuredNetworks = graph.nodes
    .filter((node) => node.type === 'docker.network')
    .map((node) => slugify(stringProperty(node, 'name') || node.data.label));
  const observedNetworkNames = observed.networks.map((network) => network.name.toLowerCase());
  for (const name of configuredNetworks) {
    if (observed.networks.length === 0) break;
    if (observedNetworkNames.some((candidate) => networkMatches(candidate, name))) continue;
    push({
      kind: 'network',
      severity: 'low',
      title: `Missing network: ${name}`,
      detail: `The canvas declares the "${name}" network but it was not found on the host.`,
      configured: name,
      remediation: 'Recreate the Compose network, or remove the network component from the canvas.',
    });
  }

  const configuredVolumes = graph.nodes
    .filter((node) => node.type === 'docker.volume')
    .map((node) => slugify(stringProperty(node, 'name') || node.data.label));
  const observedVolumeNames = observed.volumes.map((volume) => volume.name.toLowerCase());
  for (const name of configuredVolumes) {
    if (observed.volumes.length === 0) break;
    if (observedVolumeNames.some((candidate) => volumeMatches(candidate, name))) continue;
    push({
      kind: 'volume',
      severity: 'low',
      title: `Missing volume: ${name}`,
      detail: `The canvas declares the "${name}" volume but it was not found on the host.`,
      configured: name,
      remediation: 'Create the volume, or remove the volume component from the canvas.',
    });
  }

  changes.sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
      a.kind.localeCompare(b.kind) ||
      a.title.localeCompare(b.title),
  );

  const bySeverity = (severity: DriftSeverity) =>
    changes.filter((change) => change.severity === severity).length;

  const summary = {
    configured: configured.length,
    discovered: observed.containers.length,
    matched: matches.length,
    missing: changes.filter((change) => change.kind === 'missing').length,
    unexpected: changes.filter((change) => change.kind === 'unexpected').length,
    changed: changes.filter((change) => ['image', 'state', 'port'].includes(change.kind)).length,
    networksConfigured: configuredNetworks.length,
    networksMissing: changes.filter((change) => change.kind === 'network').length,
    volumesConfigured: configuredVolumes.length,
    volumesMissing: changes.filter((change) => change.kind === 'volume').length,
    critical: bySeverity('critical'),
    high: bySeverity('high'),
    medium: bySeverity('medium'),
    low: bySeverity('low'),
  };

  const score = changes.reduce(
    (current, change) => Math.max(0, current - SEVERITY_WEIGHT[change.severity]),
    100,
  );

  return {
    host: observed.host,
    source: observed.source,
    collectedAt: observed.collectedAt,
    score,
    inSync: changes.length === 0,
    summary,
    changes,
    matches,
    configuredServices: configured,
    discovered: {
      containers: observed.containers.length,
      networks: observed.networks.length,
      volumes: observed.volumes.length,
    },
    ...(observed.errors && observed.errors.length > 0 ? { errors: observed.errors } : {}),
  };
}

function serviceNames(nodes: CanvasNode[]): Map<string, string> {
  const names = new Map<string, string>();
  const used = new Set<string>();
  const ordered = [...nodes].sort((a, b) => a.data.label.localeCompare(b.data.label));
  for (const node of ordered) {
    const base = slugify(node.data.label || node.type);
    let candidate = base;
    let index = 2;
    while (used.has(candidate)) {
      candidate = `${base}-${index}`;
      index += 1;
    }
    used.add(candidate);
    names.set(node.id, candidate);
  }
  return names;
}

function expectedImage(node: CanvasNode): string {
  const image = stringProperty(node, 'image');
  switch (node.type) {
    case 'proxy.nginx':
      return image || 'nginx:1.27-alpine';
    case 'database.postgres':
      return `postgres:${stringProperty(node, 'version') || '16'}-alpine`;
    case 'database.redis':
      return `redis:${stringProperty(node, 'version') || '7'}-alpine`;
    case 'logging.loki':
      return image || 'grafana/loki:3.2.0';
    default:
      return image;
  }
}

function expectedPorts(node: CanvasNode): ConfiguredPort[] {
  switch (node.type) {
    case 'proxy.nginx': {
      const ports: ConfiguredPort[] = [{ host: 80, container: 80, protocol: 'tcp' }];
      if (booleanProperty(node, 'tls')) {
        ports.push({
          host: numberProperty(node, 'listenPort') || 443,
          container: 443,
          protocol: 'tcp',
        });
      }
      return ports;
    }
    case 'database.postgres':
      return hostMapping(node, 5432);
    case 'database.redis':
      return hostMapping(node, 6379);
    case 'logging.loki':
      return hostMapping(node, 3100);
    default: {
      const host = numberProperty(node, 'port');
      if (!host) return [];
      return [{ host, container: numberProperty(node, 'containerPort') || 3000, protocol: 'tcp' }];
    }
  }
}

function hostMapping(node: CanvasNode, container: number): ConfiguredPort[] {
  const host = numberProperty(node, 'port');
  return host ? [{ host, container, protocol: 'tcp' }] : [];
}

function numberProperty(node: CanvasNode, key: string): number {
  const value = node.data.properties[key];
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function booleanProperty(node: CanvasNode, key: string): boolean {
  const value = node.data.properties[key];
  return value === true || value === 'true';
}

function stringProperty(node: CanvasNode, key: string): string {
  const value = node.data.properties[key];
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

function matchesService(container: DiscoveredContainer, name: string): boolean {
  return observedNames(container).has(name);
}

function observedNames(container: DiscoveredContainer): Set<string> {
  const project = container.project ? slugify(container.project) : '';
  const rawName = container.name.split(',')[0]?.trim().toLowerCase() ?? '';
  let stripped = rawName;
  if (project && stripped.startsWith(`${project}-`)) {
    stripped = stripped.slice(project.length + 1);
  }
  const withoutReplica = stripped.replace(/-\d+$/, '');
  const lastSegment = withoutReplica.split('-').slice(-1)[0] ?? '';
  const names = new Set<string>();
  for (const candidate of [container.service, stripped, withoutReplica, lastSegment]) {
    const normalized = slugify(candidate || '');
    if (normalized && normalized !== 'item') names.add(normalized);
  }
  return names;
}

function imagesEqual(configured: string, observed: string): boolean {
  if (normalizeImage(configured) === normalizeImage(observed)) return true;
  const configuredRepo = imageRepository(configured);
  const observedRepo = imageRepository(observed);
  // A digest-pinned deployment is still a match when the repository is the same.
  return observed.includes('@sha256:') && configuredRepo === observedRepo;
}

function normalizeImage(image: string): string {
  return image
    .trim()
    .replace(/^docker\.io\/library\//, '')
    .replace(/^library\//, '')
    .replace(/@sha256:[a-f0-9]+$/i, '');
}

function imageRepository(image: string): string {
  const withoutDigest = normalizeImage(image);
  const lastSlash = withoutDigest.lastIndexOf('/');
  const colon = withoutDigest.lastIndexOf(':');
  if (colon > lastSlash) return withoutDigest.slice(0, colon);
  return withoutDigest;
}

function networkMatches(candidate: string, name: string): boolean {
  return candidate === name || candidate.endsWith(`_${name}`) || candidate.endsWith(`-${name}`);
}

function volumeMatches(candidate: string, name: string): boolean {
  return networkMatches(candidate, name);
}
