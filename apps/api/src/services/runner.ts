import type {
  ContainerInfo,
  HealthSnapshot,
  InstanceDto,
  LogLine,
} from '@infra-builder/api-client';
import type { ActionResult } from '@infra-builder/core';

export interface ExecResult {
  code: number;
  stdout: string;
  stderr: string;
}

export type ExecFn = (args: string[], timeoutMs: number) => Promise<ExecResult>;

export interface ActionInput {
  action: 'start' | 'stop' | 'restart' | 'pull' | 'exec';
  service?: string;
  command?: string;
  confirm?: boolean;
}

export interface Runner {
  health(instance: InstanceDto, now?: Date): Promise<HealthSnapshot>;
  containers(instance: InstanceDto): Promise<ContainerInfo[]>;
  logs(instance: InstanceDto, options?: { service?: string; limit?: number }): Promise<LogLine[]>;
  action(instance: InstanceDto, input: ActionInput): Promise<ActionResult>;
}

const DEFAULT_SERVICES = ['edge-proxy', 'api', 'worker', 'postgres', 'redis', 'loki'];
const LOG_MESSAGES = [
  { level: 'info' as const, message: 'request completed status=200 duration=42ms' },
  { level: 'info' as const, message: 'health check passed' },
  { level: 'info' as const, message: 'cache hit ratio 0.94' },
  { level: 'debug' as const, message: 'connection pool size=10 idle=7' },
  { level: 'warn' as const, message: 'slow query detected duration=812ms' },
  { level: 'info' as const, message: 'snapshot scheduled for 03:00 UTC' },
  { level: 'error' as const, message: 'upstream reset by peer, retrying' },
  { level: 'info' as const, message: 'deployment revision 1.4.2 healthy' },
];
const PATHS = ['/api/checkout', '/api/cart', '/healthz', '/api/products', '/metrics'];

export function instanceServices(instance: InstanceDto): string[] {
  const services = instance.detail?.services;
  if (Array.isArray(services) && services.every((service) => typeof service === 'string')) {
    return services as string[];
  }
  return DEFAULT_SERVICES;
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function mulberry32(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export class SimulatedRunner implements Runner {
  async health(instance: InstanceDto, now = new Date()): Promise<HealthSnapshot> {
    const services = instanceServices(instance);
    const containers = this.buildContainers(instance, services, now);
    const offline = instance.status === 'offline';
    const running = containers.filter((container) => container.state === 'running').length;
    const tick = Math.floor(now.getTime() / 3000);
    const random = mulberry32(hashString(instance.id) + tick);
    const drift = Math.round((random() - 0.5) * 6);
    const base = offline ? 0 : instance.status === 'degraded' ? Math.min(instance.health, 78) : instance.health;
    const healthValue = offline ? 0 : Math.max(0, Math.min(100, base + drift));
    const cpu = offline ? 0 : Math.round((14 + (100 - healthValue) * 0.7 + random() * 18) * 10) / 10;

    return {
      instanceId: instance.id,
      status: offline ? 'offline' : healthValue < 75 ? 'degraded' : 'online',
      health: healthValue,
      cpuPercent: cpu,
      memoryUsedMb: offline ? 0 : Math.round(620 + random() * 900 + services.length * 80),
      memoryTotalMb: Number(instance.detail?.memoryGb ?? 16) * 1024,
      diskUsedPercent: offline ? 0 : Math.round(38 + random() * 20),
      containersRunning: running,
      containersTotal: containers.length,
      uptime: offline ? '0m' : uptimeLabel(instance.id),
      checkedAt: now.toISOString(),
      containers,
    };
  }

  async containers(instance: InstanceDto): Promise<ContainerInfo[]> {
    return this.buildContainers(instance, instanceServices(instance), new Date());
  }

  async logs(instance: InstanceDto, options: { service?: string; limit?: number } = {}): Promise<LogLine[]> {
    const services = instanceServices(instance);
    const count = Math.max(1, Math.min(200, options.limit ?? 40));
    const now = Date.now();
    return Array.from({ length: count }, (_, index) => {
      const random = mulberry32(hashString(`${instance.id}:${now}:${index}`));
      const template = LOG_MESSAGES[Math.floor(random() * LOG_MESSAGES.length)]!;
      const service = options.service ?? services[Math.floor(random() * services.length)]!;
      return {
        id: `${instance.id}-${now}-${index}-${Math.round(random() * 1e6)}`,
        timestamp: new Date(now - (count - index) * 900).toISOString(),
        service,
        level: template.level,
        message: `${template.message} path=${PATHS[Math.floor(random() * PATHS.length)]}`,
      };
    });
  }

  async action(instance: InstanceDto, input: ActionInput): Promise<ActionResult> {
    const target = input.service ?? 'the stack';
    return {
      ok: true,
      message: `Simulated ${input.action} for ${target} on ${instance.name}.`,
      output: `[simulated] docker ${input.action} ${input.service ?? ''}`.trim(),
    };
  }

  private buildContainers(instance: InstanceDto, services: string[], now: Date): ContainerInfo[] {
    const offline = instance.status === 'offline';
    const degraded = instance.status === 'degraded';
    return services.map((service, index) => {
      const random = mulberry32(hashString(`${instance.id}:${service}`));
      const unhealthy = degraded && index === 0;
      return {
        id: `ctr_${hashString(`${instance.id}:${service}`).toString(16).slice(0, 10)}`,
        name: `${instance.name}-${service}-1`,
        service,
        image: imageForService(service),
        state: offline ? 'exited' : 'running',
        health: offline ? 'none' : unhealthy ? 'unhealthy' : 'healthy',
        cpuPercent: offline ? 0 : Math.round((random() * 12 + (unhealthy ? 18 : 1)) * 10) / 10,
        memoryMb: offline ? 0 : Math.round(48 + random() * 420),
        uptime: offline ? '0m' : uptimeLabel(`${instance.id}:${service}`),
        restarts: unhealthy ? 2 : 0,
      };
    });
  }
}

export class SshDockerRunner implements Runner {
  constructor(private readonly exec: ExecFn = defaultExec) {}

  async health(instance: InstanceDto): Promise<HealthSnapshot> {
    const containers = await this.containers(instance);
    const running = containers.filter((container) => container.state === 'running').length;
    const health = containers.length === 0 ? 0 : Math.round((running / containers.length) * 100);
    return {
      instanceId: instance.id,
      status: health === 100 ? 'online' : health > 0 ? 'degraded' : 'offline',
      health,
      cpuPercent: 0,
      memoryUsedMb: 0,
      memoryTotalMb: 0,
      diskUsedPercent: 0,
      containersRunning: running,
      containersTotal: containers.length,
      uptime: containers[0]?.uptime ?? 'unknown',
      checkedAt: new Date().toISOString(),
      containers,
    };
  }

  async containers(instance: InstanceDto): Promise<ContainerInfo[]> {
    const result = await this.run(instance, ['docker', 'ps', '-a', '--format', '{{json .}}'], 10_000);
    if (result.code !== 0) return [];
    return result.stdout
      .split('\n')
      .filter((line) => line.trim().startsWith('{'))
      .map((line) => {
        const raw = JSON.parse(line) as Record<string, string>;
        const state = (raw.State ?? '').toLowerCase();
        return {
          id: raw.ID ?? '',
          name: raw.Names ?? '',
          service: (raw.Names ?? '').split('-').slice(1, -1).join('-') || raw.Names || 'container',
          image: raw.Image ?? '',
          state: state === 'running' ? 'running' : state === 'restarting' ? 'restarting' : state === 'paused' ? 'paused' : 'exited',
          health: (raw.Health ?? 'none') as ContainerInfo['health'],
          cpuPercent: 0,
          memoryMb: 0,
          uptime: raw.RunningFor ?? 'unknown',
          restarts: 0,
        } satisfies ContainerInfo;
      });
  }

  async logs(instance: InstanceDto, options: { service?: string; limit?: number } = {}): Promise<LogLine[]> {
    if (!options.service) return [];
    const result = await this.run(
      instance,
      ['docker', 'logs', '--tail', String(options.limit ?? 40), '--timestamps', options.service],
      10_000,
    );
    if (result.code !== 0) return [];
    const lines = `${result.stdout}\n${result.stderr}`.split('\n').filter(Boolean);
    return lines.map((line, index) => {
      const match = line.match(/^(\S+)\s?(.*)$/);
      return {
        id: `${instance.id}-${options.service}-${index}`,
        timestamp: match?.[1] && !Number.isNaN(Date.parse(match[1])) ? new Date(match[1]).toISOString() : new Date().toISOString(),
        service: options.service!,
        level: /error|fatal/i.test(line) ? 'error' : /warn/i.test(line) ? 'warn' : 'info',
        message: match?.[2] ?? line,
      };
    });
  }

  async action(instance: InstanceDto, input: ActionInput): Promise<ActionResult> {
    if (input.service && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(input.service)) {
      return { ok: false, message: 'Invalid service name.' };
    }
    const args =
      input.action === 'exec'
        ? ['docker', 'exec', input.service ?? '', ...(input.command ?? '').split(/\s+/).filter(Boolean)]
        : ['docker', input.action, ...(input.service ? [input.service] : [])];
    const result = await this.run(instance, args, input.action === 'exec' ? 60_000 : 30_000);
    return {
      ok: result.code === 0,
      message:
        result.code === 0
          ? `${input.action} completed on ${input.service ?? instance.name}.`
          : `${input.action} failed with exit code ${result.code}: ${(result.stderr || result.stdout || 'unknown error').split('\n')[0]}`,
      output: truncate(`${result.stdout}\n${result.stderr}`.trim(), 16_000),
    };
  }

  private run(instance: InstanceDto, args: string[], timeoutMs: number): Promise<ExecResult> {
    const connection = instance.detail?.connection as Record<string, unknown> | undefined;
    if (connection?.strategy !== 'ssh' || !instance.host) {
      return Promise.resolve({ code: 1, stdout: '', stderr: 'Live instance is not configured for SSH.' });
    }
    const user = typeof connection.user === 'string' ? connection.user : 'root';
    const port = typeof connection.port === 'number' ? String(connection.port) : '22';
    const identity = typeof connection.identityFile === 'string' ? connection.identityFile : undefined;
    const sshArgs = ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', '-p', port];
    if (identity) sshArgs.push('-i', identity);
    sshArgs.push(`${user}@${instance.host}`, ...args);
    return this.exec(sshArgs, timeoutMs);
  }
}

export function runnerFor(instance: InstanceDto, exec?: ExecFn): Runner {
  return instance.mode === 'live' ? new SshDockerRunner(exec) : new SimulatedRunner();
}

/**
 * Builds a read-only command executor for a live instance. Returns undefined
 * for simulated instances so collectors use deterministic fixtures.
 */
export function remoteExec(
  instance: InstanceDto,
  exec: ExecFn = defaultExec,
): ((args: string[], timeoutMs?: number) => Promise<ExecResult>) | undefined {
  if (instance.mode !== 'live') return undefined;
  const connection = instance.detail?.connection as Record<string, unknown> | undefined;
  if (connection?.strategy !== 'ssh' || !instance.host) {
    return async () => ({ code: 1, stdout: '', stderr: 'Live instance is not configured for SSH.' });
  }
  const user = typeof connection.user === 'string' ? connection.user : 'root';
  const port = typeof connection.port === 'number' ? String(connection.port) : '22';
  const identity = typeof connection.identityFile === 'string' ? connection.identityFile : undefined;
  return (args, timeoutMs = 10_000) => {
    const sshArgs = ['ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=5', '-p', port];
    if (identity) sshArgs.push('-i', identity);
    sshArgs.push(`${user}@${instance.host}`, ...args);
    return exec(sshArgs, timeoutMs);
  };
}

export async function defaultExec(args: string[], timeoutMs: number): Promise<ExecResult> {
  const process = Bun.spawn(args, { stdout: 'pipe', stderr: 'pipe' });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    process.kill();
  }, timeoutMs);
  const [stdout, stderr, code] = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ]);
  clearTimeout(timer);
  return {
    code: timedOut ? 124 : code,
    stdout: truncate(stdout, 256_000),
    stderr: timeoutMs && timedOut ? `${stderr}\nCommand timed out after ${timeoutMs}ms.` : truncate(stderr, 256_000),
  };
}

function imageForService(service: string): string {
  if (service.includes('postgres')) return 'postgres:16-alpine';
  if (service.includes('redis')) return 'redis:7-alpine';
  if (service.includes('proxy') || service.includes('nginx')) return 'nginx:1.27-alpine';
  if (service.includes('loki')) return 'grafana/loki:3.2.0';
  return `ghcr.io/acme/${service}:1.4.2`;
}

function uptimeLabel(seed: string): string {
  const hours = (hashString(seed) % 900) + 3;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max)}\n[output truncated]` : value;
}
