import { useState } from 'react';
import { AlertTriangle, Radar } from 'lucide-react';
import type { DiscoveryRecord } from '@infra-builder/api-client';
import { Badge, Button, EmptyState, Skeleton } from '@infra-builder/ui';
import { useDiscoveries, useRunDiscovery } from '../../lib/queries';
import { DriftReportView } from '../drift/DriftReportView';
import { formatRelative } from '../../lib/format';
import { toast } from '../../stores/toast';

export function DriftPanel({
  instanceId,
  projectId,
  host,
  mode,
}: {
  instanceId: string;
  projectId: string;
  host: string | null;
  mode: 'simulated' | 'live';
}) {
  const discoveries = useDiscoveries(projectId, instanceId);
  const run = useRunDiscovery(projectId, instanceId);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const history: DiscoveryRecord[] = discoveries.data ?? [];
  const report = selectedId
    ? history.find((entry) => entry.id === selectedId) ?? run.data
    : run.data ?? history[0];

  const execute = async () => {
    try {
      const result = await run.mutateAsync({ instanceId });
      setSelectedId(result.id);
      toast({
        title: result.inSync ? 'No drift detected' : 'Drift detected',
        description: result.inSync
          ? `${result.summary.matched} services match the canvas.`
          : `${result.changes.length} difference(s) · score ${result.score}%.`,
        variant: result.inSync ? 'success' : 'default',
      });
    } catch (error) {
      toast({
        title: 'Discovery failed',
        description: error instanceof Error ? error.message : String(error),
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Radar className="h-4 w-4 text-primary" /> Infrastructure drift
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-muted-foreground">
            Read-only discovery of containers, networks and volumes on {host ?? 'the simulated host'}, compared with
            the project canvas. Discovery never changes the host.
          </p>
        </div>
        <Button size="sm" onClick={() => void execute()} loading={run.isPending}>
          <Radar className="h-3.5 w-3.5" /> Run discovery
        </Button>
      </div>

      {mode === 'live' ? (
        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-xs text-warning">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            Live discovery runs <code className="font-mono">docker ps</code>,{' '}
            <code className="font-mono">docker network ls</code> and <code className="font-mono">docker volume ls</code>{' '}
            over SSH. No containers or files are modified.
          </p>
        </div>
      ) : null}

      {run.isError ? (
        <div className="rounded-md border border-danger/30 bg-danger/5 p-3 text-xs text-danger">
          {run.error instanceof Error ? run.error.message : String(run.error)}
        </div>
      ) : null}

      {discoveries.isLoading ? (
        <Skeleton className="h-72" />
      ) : report ? (
        <DriftReportView report={report} />
      ) : (
        <EmptyState
          icon={<Radar className="h-6 w-6" />}
          title="No discovery yet"
          description="Run discovery to compare the canvas with the containers that are actually deployed on this host."
          action={
            <Button size="sm" onClick={() => void execute()} loading={run.isPending}>
              <Radar className="h-3.5 w-3.5" /> Run discovery
            </Button>
          }
        />
      )}

      {history.length > 1 ? (
        <section className="rounded-lg border border-border">
          <header className="flex items-center justify-between border-b border-border bg-card/50 px-3 py-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Discovery history</h3>
            <Badge variant="outline">{history.length}</Badge>
          </header>
          <div className="divide-y divide-border">
            {history.slice(0, 8).map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedId(entry.id)}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors hover:bg-accent/40 ${
                  report?.id === entry.id ? 'bg-primary/5' : ''
                }`}
              >
                <span className="flex items-center gap-2">
                  <Badge variant={entry.score >= 90 ? 'success' : entry.score >= 70 ? 'warning' : 'danger'}>
                    {entry.score}%
                  </Badge>
                  <span className={entry.inSync ? 'text-muted-foreground' : ''}>
                    {entry.inSync ? 'in sync' : `${entry.changes.length} differences`}
                  </span>
                </span>
                <span className="text-[10px] text-muted-foreground">{formatRelative(entry.createdAt)}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
