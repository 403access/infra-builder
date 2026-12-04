import { create } from 'zustand';
import type { ContainerInfo, HealthSnapshot, LogLine } from '@infra-builder/api-client';

interface OpsState {
  health: Record<string, HealthSnapshot>;
  healthHistory: Record<string, { health: number; cpu: number; at: string }[]>;
  logs: Record<string, LogLine[]>;
  paused: Record<string, boolean>;
  connection: Record<string, 'connecting' | 'live' | 'error'>;
  setHealth: (instanceId: string, snapshot: HealthSnapshot) => void;
  setConnection: (instanceId: string, state: 'connecting' | 'live' | 'error') => void;
  appendLog: (instanceId: string, line: LogLine) => void;
  clearLogs: (instanceId: string) => void;
  setPaused: (instanceId: string, paused: boolean) => void;
  setContainers: (instanceId: string, containers: ContainerInfo[]) => void;
}

export const useOpsStore = create<OpsState>((set) => ({
  health: {},
  healthHistory: {},
  logs: {},
  paused: {},
  connection: {},
  setHealth: (instanceId, snapshot) =>
    set((state) => ({
      health: { ...state.health, [instanceId]: snapshot },
      healthHistory: {
        ...state.healthHistory,
        [instanceId]: [
          ...(state.healthHistory[instanceId] ?? []),
          { health: snapshot.health, cpu: snapshot.cpuPercent, at: snapshot.checkedAt },
        ].slice(-40),
      },
      connection: { ...state.connection, [instanceId]: 'live' },
    })),
  setConnection: (instanceId, value) =>
    set((state) => ({ connection: { ...state.connection, [instanceId]: value } })),
  appendLog: (instanceId, line) =>
    set((state) => ({
      logs: { ...state.logs, [instanceId]: [...(state.logs[instanceId] ?? []), line].slice(-500) },
    })),
  clearLogs: (instanceId) => set((state) => ({ logs: { ...state.logs, [instanceId]: [] } })),
  setPaused: (instanceId, paused) =>
    set((state) => ({ paused: { ...state.paused, [instanceId]: paused } })),
  setContainers: (instanceId, containers) =>
    set((state) => {
      const current = state.health[instanceId];
      if (!current) return state;
      return { health: { ...state.health, [instanceId]: { ...current, containers } } };
    }),
}));
