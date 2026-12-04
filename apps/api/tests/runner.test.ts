import { describe, expect, test } from 'bun:test';
import type { InstanceDto } from '@infra-builder/api-client';
import {
  SimulatedRunner,
  SshDockerRunner,
  defaultExec,
  hashString,
  instanceServices,
  runnerFor,
} from '../src/services/runner';

const instance: InstanceDto = {
  id: 'inst_test',
  projectId: 'proj_test',
  name: 'prod-1',
  pluginId: 'docker-compose',
  mode: 'simulated',
  host: '10.0.0.10',
  status: 'online',
  health: 96,
  detail: { services: ['api', 'worker', 'postgres'], memoryGb: 16, connection: { strategy: 'ssh', user: 'deploy' } },
  createdAt: new Date().toISOString(),
  lastSeenAt: new Date().toISOString(),
};

describe('simulated runner', () => {
  test('produces deterministic, bounded health snapshots', async () => {
    const runner = new SimulatedRunner();
    const now = new Date('2026-12-01T10:00:00.000Z');
    const first = await runner.health(instance, now);
    const second = await runner.health(instance, now);
    expect(first).toEqual(second);
    expect(first.health).toBeGreaterThan(0);
    expect(first.health).toBeLessThanOrEqual(100);
    expect(first.containers).toHaveLength(3);
    expect(first.containers.every((container) => container.state === 'running')).toBe(true);
    expect(first.cpuPercent).toBeGreaterThan(0);
    expect(first.memoryUsedMb).toBeGreaterThan(0);
  });

  test('returns zeroed telemetry for offline instances', async () => {
    const offline = { ...instance, status: 'offline' as const };
    const health = await new SimulatedRunner().health(offline, new Date());
    expect(health.health).toBe(0);
    expect(health.status).toBe('offline');
    expect(health.containers.every((container) => container.state === 'exited')).toBe(true);
  });

  test('generates logs for the requested service', async () => {
    const runner = new SimulatedRunner();
    const lines = await runner.logs(instance, { service: 'api', limit: 5 });
    expect(lines).toHaveLength(5);
    expect(lines.every((line) => line.service === 'api')).toBe(true);
    expect(lines.every((line) => typeof line.message === 'string')).toBe(true);
    expect(new Set(lines.map((line) => line.id)).size).toBe(5);
  });

  test('falls back to default services when detail is missing', () => {
    expect(instanceServices({ ...instance, detail: {} })).toContain('api');
    expect(instanceServices({ ...instance, detail: { services: ['only'] } })).toEqual(['only']);
  });

  test('selects runner by mode', () => {
    expect(runnerFor(instance)).toBeInstanceOf(SimulatedRunner);
    expect(runnerFor({ ...instance, mode: 'live' })).toBeInstanceOf(SshDockerRunner);
  });

  test('hashes ids deterministically', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
  });
});

describe('ssh docker runner', () => {
  test('parses docker ps output', async () => {
    const calls: string[][] = [];
    const runner = new SshDockerRunner(async (args) => {
      calls.push(args);
      return {
        code: 0,
        stdout: JSON.stringify({
          ID: 'abc123',
          Names: 'prod-api-1',
          Image: 'ghcr.io/acme/api:1.0.0',
          State: 'running',
          Status: 'Up 2 hours',
          RunningFor: '2 hours',
        }),
        stderr: '',
      };
    });
    const containers = await runner.containers({ ...instance, mode: 'live' });
    expect(containers).toHaveLength(1);
    expect(containers[0]?.service).toBe('api');
    expect(containers[0]?.state).toBe('running');
    expect(calls[0]?.join(' ')).toContain('ssh');
    expect(calls[0]?.join(' ')).toContain('deploy@10.0.0.10');
    expect(calls[0]?.join(' ')).toContain('docker ps');
  });

  test('rejects invalid service names and missing SSH configuration', async () => {
    const runner = new SshDockerRunner(async () => ({ code: 0, stdout: '', stderr: '' }));
    const invalid = await runner.action({ ...instance, mode: 'live' }, { action: 'restart', service: 'api; rm -rf /' });
    expect(invalid.ok).toBe(false);

    const noConnection = await runner.action(
      { ...instance, mode: 'live', detail: {} },
      { action: 'restart', service: 'api' },
    );
    expect(noConnection.ok).toBe(false);
    expect(noConnection.message).toContain('SSH');
  });

  test('records explicit confirmation semantics at the route layer', async () => {
    // The runner itself does not enforce confirmation; the API route does.
    const runner = new SshDockerRunner(async () => ({ code: 0, stdout: 'ok', stderr: '' }));
    const result = await runner.action({ ...instance, mode: 'live' }, { action: 'restart', service: 'api' });
    expect(result.ok).toBe(true);
    expect(result.message).toContain('restart');
  });

  test('default exec captures output', async () => {
    const result = await defaultExec(['bun', '-e', 'console.log("hello")'], 5_000);
    expect(result.code).toBe(0);
    expect(result.stdout).toContain('hello');
  });
});
