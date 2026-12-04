import { configuredServices, slugify } from '@infra-builder/core';
import type {
  DiscoveredContainer,
  DiscoveredInfrastructure,
  DiscoveredNetwork,
  DiscoveredPort,
  DiscoveredState,
  DiscoveredVolume,
  InfraGraph,
  ProjectSnapshot,
} from '@infra-builder/core';
import type { InstanceDto } from '@infra-builder/api-client';
import { remoteExec, type ExecFn, type ExecResult } from './runner';

interface RawContainer {
  ID?: string;
  Names?: string;
  Image?: string;
  State?: string;
  Status?: string;
  Ports?: string;
  Networks?: string;
  Mounts?: string;
  Labels?: string;
}

interface RawNetwork {
  ID?: string;
  Name?: string;
  Driver?: string;
  Scope?: string;
  Internal?: string;
}

interface RawVolume {
  Name?: string;
  Driver?: string;
  Mountpoint?: string;
}

export interface DiscoveryInput {
  instance: InstanceDto;
  graph: InfraGraph;
  project: ProjectSnapshot;
  exec?: ExecFn;
  now?: Date;
}

/**
 * Read-only discovery of a Docker host.
 *
 * Live instances are inspected over SSH with fixed `docker ps/network ls/
 * volume ls` commands; nothing on the host is modified. Simulated instances
 * receive a deterministic inventory derived from the canvas so the drift view
 * can be explored offline.
 */
export async function discoverInfrastructure(input: DiscoveryInput): Promise<DiscoveredInfrastructure> {
  if (input.instance.mode !== 'live') {
    return simulatedDiscovery(input.graph, input.project, input.instance, input.now ?? new Date());
  }
  return liveDiscovery(input.instance, input.exec, input.now ?? new Date());
}

export async function liveDiscovery(
  instance: InstanceDto,
  exec?: ExecFn,
  now = new Date(),
): Promise<DiscoveredInfrastructure> {
  const run = remoteExec(instance, exec);
  if (!run) {
    return {
      host: instance.host ?? undefined,
      source: 'ssh',
      collectedAt: now.toISOString(),
      containers: [],
      networks: [],
      volumes: [],
      errors: ['SSH is not configured for this instance.'],
    };
  }

  const [containersResult, networksResult, volumesResult] = await Promise.all([
    run(['docker', 'ps', '-a', '--format', '{{json .}}'], 15_000),
    run(['docker', 'network', 'ls', '--format', '{{json .}}'], 10_000),
    run(['docker', 'volume', 'ls', '--format', '{{json .}}'], 10_000),
  ]);

  const errors: string[] = [];
  const containers = parseContainerLines(containersResult, errors);
  const networks = parseNetworkLines(networksResult, errors);
  const volumes = parseVolumeLines(volumesResult, errors);

  return {
    host: instance.host ?? undefined,
    source: 'ssh',
    collectedAt: now.toISOString(),
    containers,
    networks,
    volumes,
    ...(errors.length > 0 ? { errors } : {}),
  };
}

export function parseContainerLines(result: ExecResult, errors: string[] = []): DiscoveredContainer[] {
  if (result.code !== 0) {
    errors.push(`docker ps failed: ${firstLine(result.stderr || result.stdout) || `exit ${result.code}`}`);
    return [];
  }
  return parseJsonLines<RawContainer>(result.stdout).map((raw) => {
    const labels = parseLabels(raw.Labels);
    const project = labels['com.docker.compose.project'];
    const names = (raw.Names ?? '').split(',').map((name) => name.trim()).filter(Boolean);
    const name = names[0] ?? raw.ID?.slice(0, 12) ?? 'container';
    const service =
      labels['com.docker.compose.service'] ??
      deriveServiceName(name, project) ??
      name;
    return {
      id: raw.ID ?? name,
      name,
      service,
      ...(project ? { project } : {}),
      image: raw.Image ?? '',
      state: normalizeState(raw.State),
      ...(raw.Status ? { status: raw.Status } : {}),
      health: parseHealth(raw.Status),
      ports: parseDockerPorts(raw.Ports),
      networks: splitList(raw.Networks),
      volumes: splitList(raw.Mounts),
      ...(Object.keys(labels).length > 0 ? { labels } : {}),
    } satisfies DiscoveredContainer;
  });
}

export function parseNetworkLines(result: ExecResult, errors: string[] = []): DiscoveredNetwork[] {
  if (result.code !== 0) {
    errors.push(`docker network ls failed: ${firstLine(result.stderr || result.stdout) || `exit ${result.code}`}`);
    return [];
  }
  return parseJsonLines<RawNetwork>(result.stdout)
    .filter((raw) => Boolean(raw.Name))
    .map((raw) => ({
      ...(raw.ID ? { id: raw.ID } : {}),
      name: raw.Name!,
      driver: raw.Driver ?? 'bridge',
      ...(raw.Scope ? { scope: raw.Scope } : {}),
      ...(raw.Internal !== undefined ? { internal: String(raw.Internal) === 'true' } : {}),
    }));
}

export function parseVolumeLines(result: ExecResult, errors: string[] = []): DiscoveredVolume[] {
  if (result.code !== 0) {
    errors.push(`docker volume ls failed: ${firstLine(result.stderr || result.stdout) || `exit ${result.code}`}`);
    return [];
  }
  return parseJsonLines<RawVolume>(result.stdout)
    .filter((raw) => Boolean(raw.Name))
    .map((raw) => ({
      name: raw.Name!,
      driver: raw.Driver ?? 'local',
      ...(raw.Mountpoint ? { mountpoint: raw.Mountpoint } : {}),
    }));
}

export function parseDockerPorts(value: string | undefined): DiscoveredPort[] {
  if (!value) return [];
  const ports: DiscoveredPort[] = [];
  for (const part of value.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const mapped = /^(?:(.*):)?(\d+)->(\d+)\/(tcp|udp)$/.exec(trimmed);
    if (mapped) {
      const [, address, host, container, protocol] = mapped;
      ports.push({
        ...(address ? { address } : {}),
        host: Number(host),
        container: Number(container),
        protocol: protocol === 'udp' ? 'udp' : 'tcp',
      });
      continue;
    }
    const exposed = /^(\d+)\/(tcp|udp)$/.exec(trimmed);
    if (exposed) {
      ports.push({
        container: Number(exposed[1]),
        protocol: exposed[2] === 'udp' ? 'udp' : 'tcp',
      });
    }
  }
  return ports;
}

export function parseLabels(value: string | undefined): Record<string, string> {
  const labels: Record<string, string> = {};
  if (!value) return labels;
  for (const pair of value.split(',')) {
    const separator = pair.indexOf('=');
    if (separator <= 0) continue;
    const key = pair.slice(0, separator).trim();
    if (!key) continue;
    labels[key] = pair.slice(separator + 1).trim();
  }
  return labels;
}

export function deriveServiceName(name: string, project?: string): string {
  let value = name.trim().toLowerCase();
  if (project) {
    const prefix = `${project.toLowerCase()}-`;
    if (value.startsWith(prefix)) value = value.slice(prefix.length);
  }
  return value.replace(/-\d+$/, '') || name;
}

export function simulatedDiscovery(
  graph: InfraGraph,
  project: ProjectSnapshot,
  instance: InstanceDto,
  now = new Date(),
): DiscoveredInfrastructure {
  const services = configuredServices(graph);
  const projectSlug = slugify(project.name);
  const networkNames = graph.nodes
    .filter((node) => node.type === 'docker.network')
    .map((node) => slugify(String(node.data.properties.name ?? '') || node.data.label))
    .map((name) => `${projectSlug}_${name}`);
  const volumeNames = graph.nodes
    .filter((node) => node.type === 'docker.volume')
    .map((node) => slugify(String(node.data.properties.name ?? '') || node.data.label))
    .map((name) => `${projectSlug}_${name}`);

  // The demo intentionally includes a little drift so the comparison is
  // visible without a live host: the lexicographically last service is down,
  // `:latest` tags moved on, and one undeclared sidecar is running.
  const driftingService = services.length > 1 ? services[services.length - 1]?.name : undefined;
  const containers: DiscoveredContainer[] = services.map((service) => {
    const driftedImage = service.image.replace(/:latest$/, ':1.23.0');
    const state: DiscoveredState = service.name === driftingService ? 'exited' : 'running';
    return {
      id: `sim_${service.nodeId}`,
      name: `${projectSlug}-${service.name}-1`,
      service: service.name,
      project: projectSlug,
      image: driftedImage,
      state,
      status: state === 'running' ? 'Up 3 days (healthy)' : 'Exited (1) 12 minutes ago',
      health: state === 'running' ? 'healthy' : 'none',
      ports: service.ports,
      networks: networkNames,
      volumes: [],
      labels: {
        'com.docker.compose.project': projectSlug,
        'com.docker.compose.service': service.name,
      },
    };
  });

  if (services.length > 0) {
    containers.push({
      id: 'sim_sidecar',
      name: `${projectSlug}-sidecar-1`,
      service: 'sidecar',
      project: projectSlug,
      image: 'alpine:3.20',
      state: 'running',
      status: 'Up 2 hours',
      health: 'none',
      ports: [],
      networks: networkNames,
      volumes: [],
      labels: {
        'com.docker.compose.project': projectSlug,
        'com.docker.compose.service': 'sidecar',
      },
    });
  }

  return {
    host: instance.host ?? undefined,
    source: 'simulated',
    collectedAt: now.toISOString(),
    containers,
    networks: networkNames.map((name) => ({ name, driver: 'bridge', scope: 'local' })),
    volumes: volumeNames.map((name) => ({ name, driver: 'local' })),
  };
}

function parseJsonLines<T>(stdout: string): T[] {
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{'))
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as T];
      } catch {
        return [];
      }
    });
}

function normalizeState(value: string | undefined): DiscoveredState {
  const state = (value ?? '').toLowerCase();
  if (state === 'running') return 'running';
  if (state === 'exited') return 'exited';
  if (state === 'restarting') return 'restarting';
  if (state === 'paused') return 'paused';
  if (state === 'created') return 'created';
  if (state === 'dead') return 'dead';
  return 'unknown';
}

function parseHealth(status: string | undefined): DiscoveredContainer['health'] {
  if (!status) return 'none';
  if (status.includes('(healthy)')) return 'healthy';
  if (status.includes('(unhealthy)')) return 'unhealthy';
  if (status.includes('(health: starting)')) return 'starting';
  return 'none';
}

function splitList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function firstLine(value: string): string {
  return value.split('\n').map((line) => line.trim()).find(Boolean) ?? '';
}
