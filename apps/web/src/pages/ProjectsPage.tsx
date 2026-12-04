import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Boxes,
  FolderPlus,
  Layers,
  Plus,
  Server,
  Trash2,
} from 'lucide-react';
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
  Skeleton,
  Textarea,
} from '@infra-builder/ui';
import { useCreateProject, useDeleteProject, useProjects } from '../lib/queries';
import { formatRelative } from '../lib/format';
import { toast } from '../stores/toast';
import { PageHeader } from '../components/PageHeader';
import type { ProjectSummary } from '@infra-builder/api-client';

const environments = ['development', 'staging', 'production', 'test'] as const;

export function ProjectsPage() {
  const projects = useProjects();
  const createProject = useCreateProject();
  const deleteProject = useDeleteProject();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const [form, setForm] = useState({ name: '', description: '', environment: 'development' });

  const totalNodes = projects.data?.reduce((sum, project) => sum + project.nodeCount, 0) ?? 0;
  const totalInstances = projects.data?.reduce((sum, project) => sum + project.instanceCount, 0) ?? 0;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const project = await createProject.mutateAsync({
        name: form.name,
        description: form.description,
        environment: form.environment as (typeof environments)[number],
      });
      setOpen(false);
      setForm({ name: '', description: '', environment: 'development' });
      toast({ title: 'Project created', description: 'Drag your first component onto the canvas.', variant: 'success' });
      navigate(`/projects/${project.id}`);
    } catch (error) {
      toast({ title: 'Could not create project', description: String(error), variant: 'error' });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await deleteProject.mutateAsync(deleting.id);
      toast({ title: 'Project deleted', description: deleting.name, variant: 'success' });
      setDeleting(null);
    } catch (error) {
      toast({ title: 'Could not delete project', description: String(error), variant: 'error' });
    }
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader
        title="Projects"
        description="Blueprints for your infrastructure. Each project owns a canvas, instances, audits and backups."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> New project
          </Button>
        }
      />

      <div className="mx-auto w-full max-w-6xl px-6 py-6">
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={<Layers className="h-4 w-4" />} label="Projects" value={String(projects.data?.length ?? 0)} />
          <Stat icon={<Boxes className="h-4 w-4" />} label="Components" value={String(totalNodes)} />
          <Stat icon={<Server className="h-4 w-4" />} label="Instances" value={String(totalInstances)} />
          <Stat icon={<FolderPlus className="h-4 w-4" />} label="Plugins" value="4 built-in" />
        </div>

        {projects.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((index) => (
              <Skeleton key={index} className="h-52" />
            ))}
          </div>
        ) : projects.isError ? (
          <EmptyState
            title="The API is not reachable"
            description="Start the API with `bun run dev:api` and try again."
            action={<Button onClick={() => projects.refetch()}>Retry</Button>}
          />
        ) : projects.data && projects.data.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.data.map((project) => (
              <Card
                key={project.id}
                className="group cursor-pointer transition-colors hover:border-primary/40"
                onClick={() => navigate(`/projects/${project.id}`)}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <CardTitle className="truncate">{project.name}</CardTitle>
                      <CardDescription className="mt-1 line-clamp-2">
                        {project.description || 'No description yet.'}
                      </CardDescription>
                    </div>
                    <button
                      onClick={(event) => {
                        event.stopPropagation();
                        setDeleting(project);
                      }}
                      aria-label={`Delete ${project.name}`}
                      className="rounded p-1.5 text-muted-foreground opacity-0 transition-opacity hover:bg-danger/10 hover:text-danger group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant={project.environment === 'production' ? 'danger' : project.environment === 'staging' ? 'warning' : 'info'}>
                      {project.environment}
                    </Badge>
                    <Badge variant="outline">{project.status}</Badge>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                    <span>
                      {project.nodeCount} components · {project.instanceCount} instances
                    </span>
                    <span>{formatRelative(project.updatedAt)}</span>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                    Open builder <ArrowRight className="h-3 w-3" />
                  </div>
                </CardContent>
              </Card>
            ))}
            <button
              onClick={() => setOpen(true)}
              className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              <Plus className="h-5 w-5" />
              <span className="text-sm font-medium">New project</span>
            </button>
          </div>
        ) : (
          <EmptyState
            icon={<Layers className="h-8 w-8" />}
            title="Start from a blank canvas"
            description="Create a project, drag services onto the canvas and compile your first Docker Compose stack."
            action={
              <Button onClick={() => setOpen(true)}>
                <Plus className="h-4 w-4" /> Create project
              </Button>
            }
          />
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
            <DialogDescription>Give your infrastructure blueprint a name and target environment.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="project-name">Name</Label>
              <Input
                id="project-name"
                autoFocus
                required
                minLength={2}
                maxLength={80}
                placeholder="Acme Commerce Platform"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project-description">Description</Label>
              <Textarea
                id="project-description"
                placeholder="What does this stack do?"
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="project-environment">Environment</Label>
              <select
                id="project-environment"
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={form.environment}
                onChange={(event) => setForm((current) => ({ ...current, environment: event.target.value }))}
              >
                {environments.map((environment) => (
                  <option key={environment} value={environment}>
                    {environment}
                  </option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={createProject.isPending}>
                Create project
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(value) => !value && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              This removes the canvas, instances, audits and backup history for this project. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="destructive" loading={deleteProject.isPending} onClick={confirmDelete}>
              Delete project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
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
