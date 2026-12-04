import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Database, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import type { BackupRunDto } from '@infra-builder/api-client';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
  StatusDot,
} from '@infra-builder/ui';
import { useBackups, useProjects, useRunBackup } from '../lib/queries';
import { formatBytes, formatDuration, formatRelative } from '../lib/format';
import { PageHeader } from '../components/PageHeader';
import { toast } from '../stores/toast';

export function BackupsPage() {
  const projects = useProjects();
  const [projectId, setProjectId] = useState('');
  const [runningNode, setRunningNode] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId && projects.data?.[0]) setProjectId(projects.data[0].id);
  }, [projects.data, projectId]);

  const backups = useBackups(projectId);
  const runBackup = useRunBackup(projectId);
  const project = projects.data?.find((entry) => entry.id === projectId);

  const run = async (nodeId: string, label: string) => {
    setRunningNode(nodeId);
    try {
      const result = await runBackup.mutateAsync(nodeId);
      toast({
        title: `Backup completed · ${label}`,
        description: `${formatBytes(result.run.bytes)} in ${formatDuration(result.run.durationMs)}`,
        variant: 'success',
      });
    } catch (error) {
      toast({ title: 'Backup failed', description: error instanceof Error ? error.message : String(error), variant: 'error' });
    } finally {
      setRunningNode(null);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader
        title="Backups"
        description="rsync and restic policies, run history and restore readiness."
        actions={
          <select
            aria-label="Project"
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
            value={projectId}
            onChange={(event) => setProjectId(event.target.value)}
          >
            {projects.data?.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </select>
        }
      />

      <div className="mx-auto w-full max-w-6xl space-y-5 px-6 py-6">
        {!projectId ? (
          <EmptyState
            icon={<Archive className="h-8 w-8" />}
            title="No project selected"
            description={projects.data?.length ? 'Select a project to inspect its backups.' : 'Create a project and add a backup component first.'}
            action={
              projects.data?.length === 0 ? (
                <Button asChild>
                  <Link to="/">Create a project</Link>
                </Button>
              ) : undefined
            }
          />
        ) : backups.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-48" />
          </div>
        ) : backups.isError ? (
          <EmptyState title="Could not load backups" description="Check the API and try again." />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {backups.data?.providers.map((provider) => (
                <Card key={provider.id}>
                  <CardHeader className="flex-row items-start gap-3">
                    <div className="rounded-md border border-border bg-background p-2 text-success">
                      {provider.id === 'restic' ? <ShieldCheck className="h-4 w-4" /> : <RefreshCw className="h-4 w-4" />}
                    </div>
                    <div>
                      <CardTitle className="text-sm">{provider.label}</CardTitle>
                      <CardDescription className="mt-0.5 text-xs">{provider.description}</CardDescription>
                      <code className="mt-1 block text-[10px] text-muted-foreground">{provider.componentType}</code>
                    </div>
                  </CardHeader>
                </Card>
              ))}
              {backups.data?.providers.length === 0 ? (
                <p className="text-xs text-muted-foreground">No backup provider plugin is enabled.</p>
              ) : null}
            </div>

            {backups.data?.nodes.length === 0 ? (
              <EmptyState
                icon={<Database className="h-8 w-8" />}
                title="No backup policies"
                description="Add an rsync or restic component to this project, connect it to stateful data and compile the stack."
                action={
                  <Button asChild>
                    <Link to={`/projects/${projectId}`}>Open {project?.name ?? 'project'} builder</Link>
                  </Button>
                }
              />
            ) : (
              <section className="rounded-lg border border-border">
                <header className="flex items-center justify-between border-b border-border bg-card/50 px-4 py-2.5">
                  <div>
                    <h2 className="text-sm font-semibold">Backup policies</h2>
                    <p className="text-[11px] text-muted-foreground">One row per backup component on the canvas.</p>
                  </div>
                  <Badge variant="outline">{backups.data?.nodes.length} policies</Badge>
                </header>
                <div className="divide-y divide-border">
                  {backups.data?.nodes.map((node) => (
                    <div key={node.nodeId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{node.label}</span>
                          <Badge variant="secondary">{node.provider}</Badge>
                          {node.lastRun ? (
                            <Badge variant={node.lastRun.status === 'success' ? 'success' : 'danger'}>
                              last {node.lastRun.status}
                            </Badge>
                          ) : (
                            <Badge variant="outline">never run</Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">{node.destination}</p>
                        <p className="text-[10px] text-muted-foreground">schedule {node.schedule || 'not set'}</p>
                      </div>
                      <div className="text-right text-[11px] text-muted-foreground">
                        {node.lastRun ? (
                          <>
                            <p>{formatBytes(node.lastRun.bytes)}</p>
                            <p>{formatRelative(node.lastRun.createdAt)}</p>
                          </>
                        ) : (
                          <p>No run history</p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={runningNode === node.nodeId}
                        onClick={() => void run(node.nodeId, node.label)}
                      >
                        <Play className="h-3.5 w-3.5" /> Run now
                      </Button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-lg border border-border">
              <header className="flex items-center justify-between border-b border-border bg-card/50 px-4 py-2.5">
                <h2 className="text-sm font-semibold">Run history</h2>
                <Badge variant="outline">{backups.data?.runs.length ?? 0}</Badge>
              </header>
              {backups.data?.runs.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead className="bg-card/30 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 font-medium">Status</th>
                        <th className="px-4 py-2 font-medium">Provider</th>
                        <th className="px-4 py-2 font-medium">Size</th>
                        <th className="px-4 py-2 font-medium">Duration</th>
                        <th className="px-4 py-2 font-medium">Message</th>
                        <th className="px-4 py-2 font-medium">When</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {backups.data.runs.map((entry) => (
                        <RunRow key={entry.id} run={entry} />
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-center text-xs text-muted-foreground">No backup runs recorded yet.</div>
              )}
            </section>

            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Runs are recorded by the backup plugin. Generated systemd timers and restore drills live in the compiled
              <code className="mx-1 rounded bg-muted px-1">backup/</code> bundle — verify a restore before relying on any backup.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function RunRow({ run }: { run: BackupRunDto }) {
  return (
    <tr className="hover:bg-accent/30">
      <td className="px-4 py-2">
        <span className="flex items-center gap-1.5">
          <StatusDot status={run.status === 'success' ? 'online' : run.status === 'failed' ? 'danger' : 'warning'} />
          <Badge variant={run.status === 'success' ? 'success' : run.status === 'failed' ? 'danger' : 'warning'}>{run.status}</Badge>
        </span>
      </td>
      <td className="px-4 py-2 capitalize">{run.provider}</td>
      <td className="px-4 py-2">{formatBytes(run.bytes)}</td>
      <td className="px-4 py-2">{formatDuration(run.durationMs)}</td>
      <td className="max-w-[320px] truncate px-4 py-2 text-muted-foreground">{run.message}</td>
      <td className="px-4 py-2 text-muted-foreground">{formatRelative(run.createdAt)}</td>
    </tr>
  );
}
