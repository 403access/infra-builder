import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity as ActivityIcon,
  ArrowLeft,
  Boxes,
  Cpu,
  HardDrive,
  MemoryStick,
  Radar,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';
import type { ActivityEntry } from '@infra-builder/api-client';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Input,
  Progress,
  Skeleton,
  StatusDot,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@infra-builder/ui';
import {
  useActivity,
  useDeleteInstance,
  useInstance,
  useInstanceAction,
} from '../lib/queries';
import { formatRelative } from '../lib/format';
import { useHealthStream, useLogStream } from '../hooks/useInstanceStreams';
import { useOpsStore } from '../stores/ops';
import { toast } from '../stores/toast';
import { ContainersTable } from '../components/operations/ContainersTable';
import { LogTerminal } from '../components/operations/LogTerminal';
import { SystemInfoPanel } from '../components/operations/SystemInfoPanel';
import { DriftPanel } from '../components/operations/DriftPanel';

const EMPTY_HISTORY: { health: number; cpu: number; at: string }[] = [];

type PendingAction =
  | { action: 'stop'; service?: string }
  | { action: 'exec'; service: string; command: string };

export function InstanceDetailPage() {
  const { instanceId } = useParams<{ instanceId: string }>();
  const id = instanceId ?? '';
  const instance = useInstance(instanceId);
  const activity = useActivity(instanceId);
  const action = useInstanceAction(id);
  const deleteInstance = useDeleteInstance();
  const navigate = useNavigate();

  const [tab, setTab] = useState('overview');
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useHealthStream(id);
  useLogStream(id);

  const storedHealth = useOpsStore((state) => state.health[id]);
  const history = useOpsStore((state) => state.healthHistory[id] ?? EMPTY_HISTORY);
  const connection = useOpsStore((state) => state.connection[id]);
  const setHealth = useOpsStore((state) => state.setHealth);

  const health = storedHealth ?? instance.data?.healthSnapshot;
  const containers = health?.containers ?? instance.data?.containers ?? [];
  const services = useMemo(() => containers.map((container) => container.service), [containers]);

  useEffect(() => {
    if (instance.data?.healthSnapshot) setHealth(id, instance.data.healthSnapshot);
  }, [id, instance.data?.healthSnapshot, setHealth]);

  const perform = async (input: Parameters<typeof action.mutateAsync>[0]) => {
    try {
      const result = await action.mutateAsync(input);
      if (result.ok) {
        toast({ title: 'Action completed', description: result.message, variant: 'success' });
        setPending(null);
      } else {
        toast({ title: 'Action failed', description: result.message, variant: 'error' });
      }
      return result;
    } catch (error) {
      toast({ title: 'Action failed', description: error instanceof Error ? error.message : String(error), variant: 'error' });
      return undefined;
    }
  };

  if (instance.isLoading) {
    return (
      <div className="flex h-full flex-col gap-4 p-6">
        <Skeleton className="h-16" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (instance.isError || !instance.data) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <EmptyState
          icon={<ShieldAlert className="h-6 w-6" />}
          title="Instance not found"
          description="It may have been deregistered, or the API is unavailable."
          action={
            <Button asChild>
              <Link to="/instances">Back to instances</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const data = instance.data;
  const status = health?.status ?? data.status;
  const healthValue = health?.health ?? data.health;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border px-6 py-4">
        <div className="min-w-0">
          <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
            <Link to="/instances" className="hover:text-foreground">
              Instances
            </Link>
            <span>/</span>
            <span className="truncate">{data.name}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="flex items-center gap-2 text-xl font-semibold">
              <StatusDot status={status} />
              {data.name}
            </h1>
            <Badge variant={data.mode === 'live' ? 'danger' : 'info'}>{data.mode}</Badge>
            <Badge variant={status === 'online' ? 'success' : status === 'degraded' ? 'warning' : 'secondary'}>{status}</Badge>
            {data.mode === 'live' ? (
              <span className="text-[11px] text-danger">live commands enabled</span>
            ) : (
              <span className="text-[11px] text-muted-foreground">simulated telemetry</span>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {data.host ?? 'local simulation'} · health {healthValue}% · seen {formatRelative(data.lastSeenAt)} ·{' '}
            {connection === 'error' ? 'reconnecting telemetry' : connection === 'live' ? 'telemetry live' : 'connecting…'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void instance.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
          <Button size="sm" variant="secondary" loading={action.isPending} onClick={() => void perform({ action: 'restart' })}>
            <RotateCw className="h-3.5 w-3.5" /> Restart stack
          </Button>
          <Button size="sm" variant="outline" onClick={() => setPending({ action: 'stop' })}>
            <Square className="h-3.5 w-3.5" /> Stop
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Deregister instance" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </header>

      {data.mode === 'live' ? (
        <div className="border-b border-danger/30 bg-danger/5 px-6 py-2 text-xs text-danger">
          Live mode executes Docker commands on {data.host} over SSH. Destructive actions require confirmation.
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
          <TabsList className="self-start">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="containers">Containers ({containers.length})</TabsTrigger>
            <TabsTrigger value="logs">Logs</TabsTrigger>
            <TabsTrigger value="system">System info</TabsTrigger>
            <TabsTrigger value="drift">
              <Radar className="mr-1.5 h-3.5 w-3.5" /> Drift
            </TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="min-h-0 flex-1 overflow-y-auto panel-scroll">
            <div className="mt-2 space-y-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <Metric icon={<ActivityIcon className="h-4 w-4" />} label="Health" value={`${healthValue}%`}>
                  <Progress
                    value={healthValue}
                    className="mt-2"
                    indicatorClassName={healthValue >= 75 ? 'bg-success' : healthValue > 0 ? 'bg-warning' : 'bg-danger'}
                  />
                </Metric>
                <Metric icon={<Cpu className="h-4 w-4" />} label="CPU" value={`${health?.cpuPercent ?? 0}%`} />
                <Metric
                  icon={<MemoryStick className="h-4 w-4" />}
                  label="Memory"
                  value={health ? `${Math.round(health.memoryUsedMb)} / ${health.memoryTotalMb} MB` : '—'}
                />
                <Metric icon={<HardDrive className="h-4 w-4" />} label="Disk" value={`${health?.diskUsedPercent ?? 0}%`} />
                <Metric
                  icon={<Boxes className="h-4 w-4" />}
                  label="Containers"
                  value={`${health?.containersRunning ?? 0} / ${health?.containersTotal ?? containers.length}`}
                />
              </div>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                <Card>
                  <CardHeader className="flex-row items-center justify-between">
                    <div>
                      <CardTitle>Telemetry</CardTitle>
                      <CardDescription>Health and CPU over the last {history.length} samples.</CardDescription>
                    </div>
                    <Badge variant="outline">uptime {health?.uptime ?? '—'}</Badge>
                  </CardHeader>
                  <CardContent>
                    <Sparkline points={history.map((point) => point.health)} />
                    <div className="mt-3 grid grid-cols-3 gap-3 text-xs text-muted-foreground">
                      <span>health · {history.length ? Math.round(history[history.length - 1]!.health) : healthValue}%</span>
                      <span>cpu · {history.length ? Math.round(history[history.length - 1]!.cpu) : 0}%</span>
                      <span>checked {health ? new Date(health.checkedAt).toLocaleTimeString() : '—'}</span>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Recent activity</CardTitle>
                    <CardDescription>Deployments, actions and health events.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {(activity.data ?? []).slice(0, 5).map((entry) => (
                      <ActivityRow key={entry.id} entry={entry} />
                    ))}
                    {activity.data?.length === 0 ? (
                      <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
                    ) : null}
                  </CardContent>
                </Card>
              </div>

              <ContainersTable
                containers={containers}
                busy={action.isPending}
                onRestart={(service) => void perform({ action: 'restart', service })}
                onStop={(service) => setPending({ action: 'stop', service })}
                onExec={(service) => setPending({ action: 'exec', service, command: '' })}
              />
            </div>
          </TabsContent>

          <TabsContent value="containers" className="min-h-0 flex-1 overflow-y-auto panel-scroll">
            <div className="mt-2">
              <ContainersTable
                containers={containers}
                busy={action.isPending}
                onRestart={(service) => void perform({ action: 'restart', service })}
                onStop={(service) => setPending({ action: 'stop', service })}
                onExec={(service) => setPending({ action: 'exec', service, command: '' })}
              />
            </div>
          </TabsContent>

          <TabsContent value="logs" className="flex min-h-0 flex-1 flex-col">
            <LogTerminal instanceId={id} services={services.length ? services : ['api', 'worker']} />
          </TabsContent>

          <TabsContent value="system" className="min-h-0 flex-1 overflow-y-auto panel-scroll">
            <div className="mt-2">
              <SystemInfoPanel instanceId={id} />
            </div>
          </TabsContent>

          <TabsContent value="drift" className="min-h-0 flex-1 overflow-y-auto panel-scroll">
            <div className="mt-2">
              <DriftPanel instanceId={id} projectId={data.projectId} host={data.host} mode={data.mode} />
            </div>
          </TabsContent>

          <TabsContent value="activity" className="min-h-0 flex-1 overflow-y-auto panel-scroll">
            <div className="mt-2 space-y-2">
              {(activity.data ?? []).map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border bg-card/40 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <StatusDot status={entry.level === 'error' ? 'danger' : entry.level === 'warn' ? 'warning' : 'online'} />
                      <span className="font-medium">{entry.source}</span>
                      <Badge variant={entry.level === 'error' ? 'danger' : entry.level === 'warn' ? 'warning' : 'outline'}>
                        {entry.level}
                      </Badge>
                    </div>
                    <span className="text-muted-foreground">{formatRelative(entry.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm">{entry.message}</p>
                </div>
              ))}
              {activity.data?.length === 0 ? (
                <EmptyState title="No activity yet" description="Actions and health events will appear here." />
              ) : null}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={Boolean(pending)} onOpenChange={(value) => !value && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pending?.action === 'exec' ? 'Execute command' : 'Stop container'}
              {pending && 'service' in pending && pending.service ? ` · ${pending.service}` : ''}
            </DialogTitle>
            <DialogDescription>
              {pending?.action === 'exec'
                ? 'The command runs without a shell. Enter a binary and arguments, for example: ps aux.'
                : 'Stopping a container interrupts traffic. The action is recorded in the activity trail.'}
            </DialogDescription>
          </DialogHeader>
          {pending?.action === 'exec' ? (
            <div className="space-y-1.5">
              <label htmlFor="exec-command" className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Command
              </label>
              <Input
                id="exec-command"
                autoFocus
                placeholder="ps aux"
                value={pending.command}
                onChange={(event) =>
                  setPending((current) => (current?.action === 'exec' ? { ...current, command: event.target.value } : current))
                }
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              variant={pending?.action === 'exec' ? 'default' : 'destructive'}
              loading={action.isPending}
              disabled={pending?.action === 'exec' && !pending.command.trim()}
              onClick={() => {
                if (!pending) return;
                if (pending.action === 'exec') {
                  void perform({ action: 'exec', service: pending.service, command: pending.command, confirm: true });
                } else {
                  void perform({ action: 'stop', service: pending.service, confirm: true });
                }
              }}
            >
              {pending?.action === 'exec' ? (
                <>
                  <Terminal className="h-3.5 w-3.5" /> Execute
                </>
              ) : (
                <>
                  <Square className="h-3.5 w-3.5" /> Stop container
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deregister {data.name}?</DialogTitle>
            <DialogDescription>
              Removes the instance and its activity history. The target host and containers are not modified.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              loading={deleteInstance.isPending}
              onClick={async () => {
                try {
                  await deleteInstance.mutateAsync(data.id);
                  toast({ title: 'Instance deregistered', variant: 'success' });
                  navigate('/instances');
                } catch (error) {
                  toast({ title: 'Could not deregister', description: String(error), variant: 'error' });
                }
              }}
            >
              <Trash2 className="h-3.5 w-3.5" /> Deregister
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card/60 p-3">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
        {icon} {label}
      </div>
      <p className="mt-1.5 text-lg font-semibold leading-tight">{value}</p>
      {children}
    </div>
  );
}

function Sparkline({ points }: { points: number[] }) {
  const width = 560;
  const height = 84;
  const data = points.length > 1 ? points : [points[0] ?? 90, points[0] ?? 90];
  const step = width / Math.max(1, data.length - 1);
  const polyline = data
    .map((value, index) => `${Math.round(index * step)},${Math.round(height - (value / 100) * (height - 8) - 4)}`)
    .join(' ');

  return (
    <div className="rounded-md border border-border bg-background/60 p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-24 w-full" role="img" aria-label="Health trend">
        <defs>
          <linearGradient id="health-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(199 89% 55%)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="hsl(199 89% 55%)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon points={`0,${height} ${polyline} ${width},${height}`} fill="url(#health-fill)" />
        <polyline points={polyline} fill="none" stroke="hsl(199 89% 55%)" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function ActivityRow({ entry }: { entry: ActivityEntry }) {
  return (
    <div className="flex items-start gap-2 text-xs">
      <StatusDot
        status={entry.level === 'error' ? 'danger' : entry.level === 'warn' ? 'warning' : 'online'}
        className="mt-1"
      />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2">{entry.message}</p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          {entry.source} · {formatRelative(entry.createdAt)}
        </p>
      </div>
    </div>
  );
}
