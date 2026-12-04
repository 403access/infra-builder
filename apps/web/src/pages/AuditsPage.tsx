import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Play,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import type { AuditFinding, AuditRunDto } from '@infra-builder/api-client';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Skeleton,
  cn,
} from '@infra-builder/ui';
import {
  useAudit,
  useAudits,
  useInstances,
  useProjects,
  useRunAudit,
} from '../lib/queries';
import { formatRelative, severityColor } from '../lib/format';
import { PageHeader } from '../components/PageHeader';
import { toast } from '../stores/toast';

const severities = ['all', 'critical', 'high', 'medium', 'low', 'info'] as const;

export function AuditsPage() {
  const projects = useProjects();
  const [projectId, setProjectId] = useState('');
  const [instanceId, setInstanceId] = useState('');
  const [selectedRunId, setSelectedRunId] = useState<string | undefined>();
  const [severity, setSeverity] = useState<(typeof severities)[number]>('all');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!projectId && projects.data?.[0]) setProjectId(projects.data[0].id);
  }, [projects.data, projectId]);

  const audits = useAudits(projectId);
  const audit = useAudit(selectedRunId);
  const instances = useInstances(projectId || undefined);
  const runAudit = useRunAudit(projectId);

  useEffect(() => {
    if (!selectedRunId && audits.data?.[0]) setSelectedRunId(audits.data[0].id);
  }, [audits.data, selectedRunId]);

  useEffect(() => {
    setInstanceId('');
    setSelectedRunId(undefined);
    setSeverity('all');
    setCategory('all');
    setSearch('');
  }, [projectId]);

  const selected: AuditRunDto | undefined = audit.data ?? audits.data?.find((entry) => entry.id === selectedRunId) ?? audits.data?.[0];

  const filtered = useMemo(() => {
    if (!selected) return [];
    return selected.findings.filter((finding) => {
      if (severity !== 'all' && finding.severity !== severity) return false;
      if (category !== 'all' && finding.category !== category) return false;
      if (search) {
        const query = search.toLowerCase();
        return finding.title.toLowerCase().includes(query) || finding.detail.toLowerCase().includes(query) || (finding.resource ?? '').toLowerCase().includes(query);
      }
      return true;
    });
  }, [selected, severity, category, search]);

  const categories = useMemo(
    () => [...new Set((selected?.findings ?? []).map((finding) => finding.category))].sort(),
    [selected],
  );

  const run = async () => {
    try {
      const result = await runAudit.mutateAsync(instanceId || undefined);
      setSelectedRunId(result.id);
      setSeverity('all');
      setCategory('all');
      toast({
        title: `Audit completed · ${result.score}/100`,
        description: `${result.summary.total} findings · ${result.facts.length ? `${result.facts.length} system facts` : 'project topology only'}`,
        variant: result.summary.critical > 0 ? 'error' : 'success',
      });
    } catch (error) {
      toast({ title: 'Audit failed', description: error instanceof Error ? error.message : String(error), variant: 'error' });
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader
        title="Audits"
        description="Score topology and running systems against security, reliability, backup and operations rules."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Project"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={projectId}
              onChange={(event) => setProjectId(event.target.value)}
            >
              {projects.data?.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Audit target"
              className="h-9 rounded-md border border-input bg-background px-3 text-sm"
              value={instanceId}
              onChange={(event) => setInstanceId(event.target.value)}
            >
              <option value="">Project topology only</option>
              {instances.data?.map((instance) => (
                <option key={instance.id} value={instance.id}>
                  {instance.name} ({instance.mode})
                </option>
              ))}
            </select>
            <Button onClick={() => void run()} loading={runAudit.isPending} disabled={!projectId}>
              <Play className="h-4 w-4" /> Run audit
            </Button>
          </div>
        }
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden px-6 py-4 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-h-0 overflow-y-auto panel-scroll">
          {!projectId ? (
            <EmptyState
              icon={<ShieldCheck className="h-8 w-8" />}
              title="No project selected"
              description={projects.data?.length ? 'Select a project to run an audit.' : 'Create a project first.'}
              action={
                projects.data?.length === 0 ? (
                  <Button asChild>
                    <Link to="/">Create a project</Link>
                  </Button>
                ) : undefined
              }
            />
          ) : audits.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-32" />
              <Skeleton className="h-64" />
            </div>
          ) : !selected ? (
            <EmptyState
              icon={<ClipboardCheck className="h-8 w-8" />}
              title="No audit yet"
              description="Run the first audit to get a score, findings and remediation steps."
              action={
                <Button onClick={() => void run()} loading={runAudit.isPending}>
                  <Play className="h-4 w-4" /> Run audit
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              <Card>
                <CardContent className="flex flex-wrap items-center gap-6 p-5">
                  <ScoreRing score={selected.score} />
                  <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-5">
                    <SeverityStat label="Critical" value={selected.summary.critical} severity="critical" />
                    <SeverityStat label="High" value={selected.summary.high} severity="high" />
                    <SeverityStat label="Medium" value={selected.summary.medium} severity="medium" />
                    <SeverityStat label="Low" value={selected.summary.low} severity="low" />
                    <SeverityStat label="Info" value={selected.summary.info} severity="info" />
                  </div>
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <p>{new Date(selected.createdAt).toLocaleString()}</p>
                    <p>{selected.instanceId ? `includes ${selected.facts.length} system facts` : 'project topology only'}</p>
                    <p className="flex items-center gap-1 text-success">
                      <CheckCircle2 className="h-3.5 w-3.5" /> {selected.summary.total === 0 ? 'No findings' : 'Remediation available'}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap gap-1">
                  {severities.map((entry) => (
                    <button
                      key={entry}
                      onClick={() => setSeverity(entry)}
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[11px] capitalize transition-colors',
                        severity === entry ? 'border-primary bg-primary/10 text-primary' : 'border-border text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {entry}
                      {entry !== 'all' && selected.summary[entry] > 0 ? ` ${selected.summary[entry]}` : ''}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Filter by category"
                  className="ml-auto h-8 rounded-md border border-input bg-background px-2 text-xs"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option value="all">All categories</option>
                  {categories.map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label="Search findings"
                  className="h-8 w-48 text-xs"
                  placeholder="Search findings…"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <div className="space-y-2">
                {filtered.length === 0 ? (
                  <EmptyState
                    title={selected.findings.length === 0 ? 'Clean audit' : 'No findings match the filters'}
                    description={selected.findings.length === 0 ? 'The topology passed every applicable rule.' : 'Adjust severity, category or search.'}
                  />
                ) : (
                  filtered.map((finding, index) => <FindingCard key={`${finding.ruleId}-${index}`} finding={finding} projectId={projectId} />)
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="min-h-0 overflow-y-auto rounded-lg border border-border bg-card/30 panel-scroll">
          <header className="border-b border-border px-3 py-2">
            <h2 className="text-xs font-semibold">Audit history</h2>
          </header>
          <div className="p-2">
            {audits.data?.length ? (
              audits.data.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => setSelectedRunId(entry.id)}
                  className={cn(
                    'mb-1 flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-xs transition-colors',
                    selectedRunId === entry.id ? 'bg-primary/10 text-primary' : 'hover:bg-accent',
                  )}
                >
                  <div className="min-w-0">
                    <p className="font-medium">{entry.score}/100</p>
                    <p className="truncate text-[10px] text-muted-foreground">
                      {formatRelative(entry.createdAt)} · {entry.summary.total} findings
                    </p>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              ))
            ) : (
              <p className="p-2 text-xs text-muted-foreground">No audit history yet.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function ScoreRing({ score }: { score: number }) {
  const color = score >= 90 ? 'text-success' : score >= 70 ? 'text-warning' : 'text-danger';
  return (
    <div className="flex items-center gap-3">
      <div className={cn('relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-current', color)}>
        <span className="text-2xl font-bold">{Math.round(score)}</span>
      </div>
      <div>
        <p className="text-xs text-muted-foreground">Audit score</p>
        <p className={cn('text-sm font-semibold', color)}>
          {score >= 90 ? 'Excellent' : score >= 70 ? 'Needs attention' : 'At risk'}
        </p>
      </div>
    </div>
  );
}

function SeverityStat({ label, value, severity }: { label: string; value: number; severity: AuditFinding['severity'] }) {
  return (
    <div>
      <p className={cn('text-lg font-semibold', severityColor(severity))}>{value}</p>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
    </div>
  );
}

function FindingCard({ finding, projectId }: { finding: AuditFinding; projectId: string }) {
  const Icon = finding.severity === 'critical' || finding.severity === 'high' ? CircleAlert : finding.severity === 'medium' ? TriangleAlert : ShieldCheck;
  return (
    <div
      className={cn(
        'rounded-lg border p-3',
        finding.severity === 'critical'
          ? 'border-danger/30 bg-danger/5'
          : finding.severity === 'high'
            ? 'border-warning/30 bg-warning/5'
            : 'border-border bg-card/40',
      )}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={cn('mt-0.5 h-4 w-4 shrink-0', severityColor(finding.severity))} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant={finding.severity === 'critical' ? 'danger' : finding.severity === 'high' ? 'warning' : 'outline'}>
              {finding.severity}
            </Badge>
            <Badge variant="secondary">{finding.category}</Badge>
            <span className="font-mono text-[10px] text-muted-foreground">{finding.ruleId}</span>
          </div>
          <p className="mt-1.5 text-sm font-medium">{finding.title}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{finding.detail}</p>
          {finding.remediation ? (
            <p className="mt-1.5 rounded border border-border bg-background/60 px-2 py-1 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground">Fix:</span> {finding.remediation}
            </p>
          ) : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-muted-foreground">
            {finding.resource ? <span>resource: {finding.resource}</span> : null}
            {finding.nodeId ? (
              <Link to={`/projects/${projectId}`} className="text-primary hover:underline">
                open project node
              </Link>
            ) : null}
            {finding.evidence ? (
              <details>
                <summary className="cursor-pointer hover:text-foreground">evidence</summary>
                <pre className="mt-1 max-w-full overflow-x-auto rounded bg-background p-1.5">{JSON.stringify(finding.evidence, null, 2)}</pre>
              </details>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
