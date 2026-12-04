import { useEffect } from 'react';
import type { HealthSnapshot, LogLine } from '@infra-builder/api-client';
import { api } from '../lib/api';
import { useOpsStore } from '../stores/ops';

export function useHealthStream(instanceId: string) {
  const setHealth = useOpsStore((state) => state.setHealth);
  const setConnection = useOpsStore((state) => state.setConnection);

  useEffect(() => {
    if (!instanceId) return;
    setConnection(instanceId, 'connecting');
    const source = new EventSource(api.streamUrl(`/instances/${instanceId}/health/stream`));
    const onHealth = (event: MessageEvent<string>) => {
      try {
        setHealth(instanceId, JSON.parse(event.data) as HealthSnapshot);
      } catch {
        setConnection(instanceId, 'error');
      }
    };
    source.addEventListener('health', onHealth as EventListener);
    source.onerror = () => setConnection(instanceId, 'error');
    return () => {
      source.removeEventListener('health', onHealth as EventListener);
      source.close();
    };
  }, [instanceId, setHealth, setConnection]);
}

export function useLogStream(instanceId: string) {
  const setConnection = useOpsStore((state) => state.setConnection);
  const appendLog = useOpsStore((state) => state.appendLog);

  useEffect(() => {
    if (!instanceId) return;
    const source = new EventSource(api.streamUrl(`/instances/${instanceId}/logs/stream`));
    const onLog = (event: MessageEvent<string>) => {
      if (useOpsStore.getState().paused[instanceId]) return;
      try {
        appendLog(instanceId, JSON.parse(event.data) as LogLine);
      } catch {
        // Ignore malformed frames; the next frame will retry.
      }
    };
    source.addEventListener('log', onLog as EventListener);
    source.onerror = () => setConnection(instanceId, 'error');
    return () => {
      source.removeEventListener('log', onLog as EventListener);
      source.close();
    };
  }, [instanceId, appendLog, setConnection]);
}
