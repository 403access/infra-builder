import { beforeEach, describe, expect, test } from 'vitest';
import { useOpsStore } from '../stores/ops';
import type { HealthSnapshot, LogLine } from '@infra-builder/api-client';

function health(overrides: Partial<HealthSnapshot> = {}): HealthSnapshot {
  return {
    instanceId: 'i1',
    status: 'online',
    health: 96,
    cpuPercent: 24,
    memoryUsedMb: 1024,
    memoryTotalMb: 16384,
    diskUsedPercent: 44,
    containersRunning: 4,
    containersTotal: 4,
    uptime: '2d 4h',
    checkedAt: new Date().toISOString(),
    containers: [],
    ...overrides,
  };
}

function log(index: number): LogLine {
  return {
    id: `l${index}`,
    timestamp: new Date().toISOString(),
    service: 'api',
    level: 'info',
    message: `line ${index}`,
  };
}

describe('ops store', () => {
  beforeEach(() => {
    useOpsStore.setState({
      health: {},
      healthHistory: {},
      logs: {},
      paused: {},
      connection: {},
    });
  });

  test('stores health snapshots and keeps a bounded history', () => {
    for (let index = 0; index < 50; index += 1) {
      useOpsStore.getState().setHealth('i1', health({ health: index }));
    }
    expect(useOpsStore.getState().health.i1?.health).toBe(49);
    expect(useOpsStore.getState().healthHistory.i1).toHaveLength(40);
    expect(useOpsStore.getState().connection.i1).toBe('live');
  });

  test('caps logs at 500 and clears them', () => {
    for (let index = 0; index < 520; index += 1) useOpsStore.getState().appendLog('i1', log(index));
    expect(useOpsStore.getState().logs.i1).toHaveLength(500);
    expect(useOpsStore.getState().logs.i1?.[0]?.id).toBe('l20');
    useOpsStore.getState().clearLogs('i1');
    expect(useOpsStore.getState().logs.i1).toHaveLength(0);
  });

  test('tracks paused streams and connection state', () => {
    useOpsStore.getState().setPaused('i1', true);
    expect(useOpsStore.getState().paused.i1).toBe(true);
    useOpsStore.getState().setConnection('i1', 'error');
    expect(useOpsStore.getState().connection.i1).toBe('error');
  });

  test('updates containers on the latest snapshot', () => {
    useOpsStore.getState().setHealth('i1', health());
    useOpsStore.getState().setContainers('i1', [
      {
        id: 'c1',
        name: 'api-1',
        service: 'api',
        image: 'api:1',
        state: 'running',
        health: 'healthy',
        cpuPercent: 1,
        memoryMb: 200,
        uptime: '1h',
        restarts: 0,
      },
    ]);
    expect(useOpsStore.getState().health.i1?.containers).toHaveLength(1);
  });
});
