import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, Plus, Server, ShieldAlert } from 'lucide-react';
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
  Label,
  Progress,
  Skeleton,
  StatusDot,
} from '@infra-builder/ui';
import type { InstanceDto } from '@infra-builder/api-client';
import { useCreateInstance, useInstances, useProjects } from '../lib/queries';
import { formatRelative } from '../lib/format';
import { PageHeader } from '../components/PageHeader';
import { toast } from '../stores/toast';

export function InstancesPage() {
  const navigate = useNavigate();
  const instances = useInstances();
  const projects = useProjects();
  const createInstance = useCreateInstance();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    projectId: '',
    mode: 'simulated' as 'simulated' | 'live',
    host: '',
    user: 'root',
  });

  const projectNames = useMemo(
    () => new Map((projects.data ?? []).map((project) => [project.id, project.name])),
    [projects.data],
  );

  const online = instances.data?.filter((instance) => instance.status === 'online').length ?? 0;
  const degraded = instances.data?.filter((instance) => instance.status === 'degraded').length ?? 0;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const instance = await createInstance.mutateAsync({
        projectId: form.projectId,
        name: form.name,
        mode: form.mode,
        ...(form.mode === 'live'
          ? { host: form.host, connection: { strategy: 'ssh' as const, user: form.user } }
          : {}),
      });
      setOpen(false);
      setForm({ name: '', projectId: '', mode: 'simulated', host: '', user: 'root' });
      toast({ title: 'Instance registered', description: `${instance.name} · ${instance.mode}`, variant: 'success' });
      navigate(`/instances/${instance.id}`);
    } catch (error) {
      toast({ title: 'Could not register instance', description: String(error), variant: 'error' });
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader
        title="Instances"
        description="Health, logs and administrative actions for running systems. Simulated by default; live SSH is explicit opt-in."
        actions={
          <Button onClick={() => setOpen(true)} disabled={!projects.data?.length}>
            <Plus className="h-4 w-4" /> New instance
          </Button>
        }
      />

      <div className="mx-auto w-full max-w-6xl px-6 py-6">
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Summary icon={<Server className="h-4 w-4" />} label="Instances" value={String(instances.data?.length ?? 0)} />
          <Summary icon={<StatusDot status="online" />} label="Online" value={String(online)} />
          <Summary icon={<ShieldAlert className="h-4 w-4" />} label="Degraded" value={String(degraded)} />
          <Summary icon={<Activity className="h-4 w-4" />} label="Modes" value={instances.data?.some((instance) => instance.mode === 'live') ? 'live + simulated' : 'simulated'} />
        </div>

        {instances.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-44" />
            ))}
          </div>
        ) : instances.isError ? (
          <EmptyState title="Could not load instances" description="Check that the API is running." />
        ) : instances.data && instances.data.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {instances.data.map((instance) => (
              <InstanceCard
                key={instance.id}
                instance={instance}
                projectName={projectNames.get(instance.projectId) ?? instance.projectId}
              />
            ))}
            <button
              onClick={() => setOpen(true)}
              className="flex min-h-[170px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              <Plus className="h-5 w-5" />
              <span className="text-sm">Register instance</span>
            </button>
          </div>
        ) : (
          <EmptyState
            icon={<Server className="h-8 w-8" />}
            title="No instances yet"
            description="Register a simulated instance to explore operations, or connect a host over SSH."
            action={
              <Button onClick={() => setOpen(true)} disabled={!projects.data?.length}>
                <Plus className="h-4 w-4" /> Register instance
              </Button>
            }
          />
        )}

        {projects.data?.length === 0 ? (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            You need a project before registering an instance. <Link to="/" className="text-primary hover:underline">Create one first</Link>.
          </p>
        ) : null}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register instance</DialogTitle>
            <DialogDescription>
              Simulated instances use deterministic telemetry. Live instances execute read-only checks and actions over SSH.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="instance-name">Name</Label>
              <Input
                id="instance-name"
                required
                minLength={2}
                placeholder="prod-eu-1"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="instance-project">Project</Label>
              <select
                id="instance-project"
                required
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.projectId}
                onChange={(event) => setForm((current) => ({ ...current, projectId: event.target.value }))}
              >
                <option value="">Select a project…</option>
                {projects.data?.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Mode</Label>
              <div className="grid grid-cols-2 gap-2">
                {(['simulated', 'live'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, mode }))}
                    className={`rounded-md border p-3 text-left text-sm transition-colors ${
                      form.mode === mode ? 'border-primary bg-primary/10' : 'border-border hover:bg-accent'
                    }`}
                  >
                    <span className="block font-medium capitalize">{mode}</span>
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {mode === 'simulated' ? 'Deterministic demo telemetry' : 'SSH + Docker CLI'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {form.mode === 'live' ? (
              <>
                <div className="rounded-md border border-warning/40 bg-warning/5 p-3 text-xs text-warning">
                  Live mode executes commands on the target host. Only enable it for hosts you own.
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="instance-host">Host</Label>
                    <Input
                      id="instance-host"
                      required
                      placeholder="eu1.example.com"
                      value={form.host}
                      onChange={(event) => setForm((current) => ({ ...current, host: event.target.value }))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="instance-user">SSH user</Label>
                    <Input
                      id="instance-user"
                      required
                      value={form.user}
                      onChange={(event) => setForm((current) => ({ ...current, user: event.target.value }))}
                    />
                  </div>
                </div>
              </>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={createInstance.isPending} disabled={!form.projectId}>
                Register instance
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InstanceCard({ instance, projectName }: { instance: InstanceDto; projectName: string }) {
  return (
    <Card className="transition-colors hover:border-primary/40">
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 truncate">
              <StatusDot status={instance.status} />
              <Link to={`/instances/${instance.id}`} className="truncate hover:text-primary">
                {instance.name}
              </Link>
            </CardTitle>
            <CardDescription className="mt-1 truncate">
              {projectName} · {instance.host ?? 'local simulation'}
            </CardDescription>
          </div>
          <Badge variant={instance.mode === 'live' ? 'danger' : 'info'}>{instance.mode}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Health</span>
            <span className={instance.health >= 75 ? 'text-success' : instance.health > 0 ? 'text-warning' : 'text-danger'}>
              {instance.health}%
            </span>
          </div>
          <Progress
            value={instance.health}
            indicatorClassName={instance.health >= 75 ? 'bg-success' : instance.health > 0 ? 'bg-warning' : 'bg-danger'}
          />
        </div>
        <div className="flex items-center justify-between border-t border-border pt-3 text-[11px] text-muted-foreground">
          <span className="capitalize">{instance.status}</span>
          <span>seen {formatRelative(instance.lastSeenAt)}</span>
        </div>
      </CardContent>
    </Card>
  );
}

function Summary({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card/60 px-4 py-3">
      <div className="rounded-md bg-primary/10 p-2 text-primary">{icon}</div>
      <div>
        <p className="text-lg font-semibold leading-tight">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}
