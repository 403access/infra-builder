import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  CircleAlert,
  HardDrive,
  Network,
  Server,
  ShieldCheck,
} from 'lucide-react';
import type { DiscoveryRecord } from '@infra-builder/api-client';
import type { DriftChange } from '@infra-builder/core';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@infra-builder/ui';

const KIND_ICON = {
  missing: CircleAlert,
  unexpected: Boxes,
  image: Server,
  state: AlertTriangle,
  port: Network,
  network: Network,
  volume: HardDrive,
} as const;

const SEVERITY_VARIANT = {
  critical: 'danger',
  high: 'danger',
  medium: 'warning',
  low: 'info',
  info: 'outline',
} as const;

export function DriftReportView({ report }: { report: DiscoveryRecord }) {
  const scoreVariant = report.score >= 90 ? 'success' : report.score >= 70 ? 'warning' : 'danger';

  return (
    <div className="space-y-4" data-testid="drift-report">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Summary
          icon={<ShieldCheck className="h-4 w-4" />}
          label="Drift score"
          value={`${report.score}%`}
          hint={report.inSync ? 'Canvas matches the host' : `${report.changes.length} difference(s) found`}
          badge={<Badge variant={scoreVariant}>{report.inSync ? 'in sync' : 'drift detected'}</Badge>}
        />
        <Summary
          icon={<Server className="h-4 w-4" />}
          label="Services"
          value={`${report.summary.matched} / ${report.summary.configured}`}
          hint={`${report.summary.missing} missing · ${report.summary.unexpected} undeclared · ${report.summary.changed} changed`}
        />
        <Summary
          icon={<Network className="h-4 w-4" />}
          label="Networks"
          value={`${report.summary.networksConfigured - report.summary.networksMissing} / ${report.summary.networksConfigured}`}
          hint={`${report.discovered.networks} discovered on the host`}
        />
        <Summary
          icon={<HardDrive className="h-4 w-4" />}
          label="Volumes"
          value={`${report.summary.volumesConfigured - report.summary.volumesMissing} / ${report.summary.volumesConfigured}`}
          hint={`${report.discovered.volumes} discovered on the host`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant={report.source === 'ssh' ? 'danger' : 'info'}>{report.source === 'ssh' ? 'live SSH' : 'simulated'}</Badge>
        <span>{report.host ?? 'local simulation'}</span>
        <span>·</span>
        <span>{report.discovered.containers} containers discovered</span>
        <span>·</span>
        <span>collected {new Date(report.collectedAt).toLocaleString()}</span>
      </div>

      {report.errors && report.errors.length > 0 ? (
        <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-xs text-warning">
          <p className="mb-1 font-medium">Discovery completed with errors</p>
          <ul className="space-y-0.5">
            {report.errors.map((error) => (
              <li key={error} className="font-mono text-[11px]">
                {error}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="rounded-lg border border-border">
        <header className="flex items-center justify-between border-b border-border bg-card/50 px-3 py-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Differences between the canvas and the host
          </h3>
          <Badge variant="outline">{report.changes.length}</Badge>
        </header>
        {report.changes.length === 0 ? (
          <div className="p-4">
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6 text-success" />}
              title="No drift detected"
              description="Every configured service, network and volume matches what is deployed."
              className="border-0 p-2"
            />
          </div>
        ) : (
          <ul className="divide-y divide-border" data-testid="drift-changes">
            {report.changes.map((change) => (
              <li key={change.id} className="flex items-start gap-3 px-3 py-3" data-testid="drift-change">
                <ChangeIcon change={change} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{change.title}</span>
                    <Badge variant={SEVERITY_VARIANT[change.severity]}>{change.severity}</Badge>
                    <Badge variant="outline">{change.kind}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{change.detail}</p>
                  {change.configured !== undefined || change.observed !== undefined ? (
                    <div className="mt-2 flex flex-wrap items-start gap-2 text-[11px]">
                      <code className="max-w-full break-all rounded bg-muted/60 px-1.5 py-0.5 font-mono text-muted-foreground">
                        canvas: {formatValue(change.configured)}
                      </code>
                      <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                      <code className="max-w-full break-all rounded bg-muted/60 px-1.5 py-0.5 font-mono text-muted-foreground">
                        host: {formatValue(change.observed)}
                      </code>
                    </div>
                  ) : null}
                  {change.remediation ? (
                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">Remediation:</span> {change.remediation}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {report.matches.length > 0 ? (
        <section className="overflow-hidden rounded-lg border border-border">
          <header className="flex items-center justify-between border-b border-border bg-card/50 px-3 py-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Matched services</h3>
            <Badge variant="success">{report.matches.length}</Badge>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-card/40 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Canvas</th>
                  <th className="px-3 py-2 font-medium">Container</th>
                  <th className="px-3 py-2 font-medium">Image</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.matches.map((match) => (
                  <tr key={`${match.nodeId}-${match.observedName}`}>
                    <td className="px-3 py-2 font-medium">{match.configuredName}</td>
                    <td className="px-3 py-2 font-mono text-[10px] text-muted-foreground">{match.observedName}</td>
                    <td className="px-3 py-2 font-mono text-[10px] text-muted-foreground">{match.observedImage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Summary({
  icon,
  label,
  value,
  hint,
  badge,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  badge?: React.ReactNode;
}) {
  return (
    <Card className="bg-card/60">
      <CardHeader className="pb-1">
        <div className="flex items-center justify-between gap-2">
          <CardDescription className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
            {icon}
            {label}
          </CardDescription>
          {badge}
        </div>
        <CardTitle className="text-lg">{value}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}

function ChangeIcon({ change }: { change: DriftChange }) {
  const Icon = KIND_ICON[change.kind] ?? CircleAlert;
  return (
    <span
      className={
        change.severity === 'critical' || change.severity === 'high'
          ? 'mt-0.5 text-danger'
          : change.severity === 'medium'
            ? 'mt-0.5 text-warning'
            : 'mt-0.5 text-sky-600 dark:text-sky-400'
      }
    >
      <Icon className="h-4 w-4" />
    </span>
  );
}

function formatValue(value: unknown): string {
  if (value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}
