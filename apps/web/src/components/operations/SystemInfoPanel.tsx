import { useMemo, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, FileKey2, ShieldQuestion } from 'lucide-react';
import type { SystemFact } from '@infra-builder/core';
import { Badge, EmptyState, Input, Skeleton, cn } from '@infra-builder/ui';
import { useSystemInfo } from '../../lib/queries';

const statusVariant = {
  ok: 'success',
  warning: 'warning',
  critical: 'danger',
  info: 'info',
} as const;

export function SystemInfoPanel({ instanceId }: { instanceId: string }) {
  const systemInfo = useSystemInfo(instanceId);
  const [search, setSearch] = useState('');

  const groups = useMemo(() => {
    const filtered = (systemInfo.data?.facts ?? []).filter((fact) => {
      if (!search.trim()) return true;
      const query = search.toLowerCase();
      return fact.label.toLowerCase().includes(query) || fact.key.toLowerCase().includes(query) || String(fact.value).toLowerCase().includes(query);
    });
    const map = new Map<string, SystemFact[]>();
    for (const fact of filtered) {
      map.set(fact.collector, [...(map.get(fact.collector) ?? []), fact]);
    }
    return [...map.entries()];
  }, [systemInfo.data, search]);

  if (systemInfo.isLoading) return <Skeleton className="h-64" />;

  if (systemInfo.isError) {
    return (
      <EmptyState
        icon={<ShieldQuestion className="h-6 w-6" />}
        title="System information is unavailable"
        description="The collector plugin is not active or the host could not be reached. Live mode collects read-only facts over SSH."
      />
    );
  }

  const facts = systemInfo.data?.facts ?? [];
  const critical = facts.filter((fact) => fact.status === 'critical').length;
  const warnings = facts.filter((fact) => fact.status === 'warning').length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Badge variant="success">{facts.length} facts</Badge>
          {critical > 0 ? <Badge variant="danger">{critical} critical</Badge> : null}
          {warnings > 0 ? <Badge variant="warning">{warnings} warnings</Badge> : null}
          <span className="text-xs text-muted-foreground">Collected {systemInfo.data ? new Date(systemInfo.data.collectedAt).toLocaleString() : ''}</span>
        </div>
        <Input
          className="h-8 w-64 text-xs"
          placeholder="Search users, paths, permissions…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label="Search system facts"
        />
      </div>

      {groups.length === 0 ? (
        <EmptyState title="No facts collected" description="Nothing matched the current search." />
      ) : (
        groups.map(([collector, collectorFacts]) => (
          <section key={collector} className="rounded-lg border border-border">
            <header className="flex items-center justify-between border-b border-border bg-card/50 px-3 py-2">
              <h3 className="text-xs font-semibold capitalize">{collector.replace(/[-_]/g, ' ')}</h3>
              <Badge variant="outline">{collectorFacts.length}</Badge>
            </header>
            <div className="divide-y divide-border">
              {collectorFacts.map((fact) => (
                <div key={fact.id} className="flex items-start gap-3 px-3 py-2.5 text-xs">
                  <span
                    className={cn(
                      'mt-0.5',
                      fact.status === 'critical'
                        ? 'text-danger'
                        : fact.status === 'warning'
                          ? 'text-warning'
                          : 'text-success',
                    )}
                  >
                    {fact.status === 'warning' || fact.status === 'critical' ? (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{fact.label}</span>
                      {fact.status ? <Badge variant={statusVariant[fact.status]}>{fact.status}</Badge> : null}
                    </div>
                    <p className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">{formatFactValue(fact.value)}</p>
                    {fact.detail ? <p className="mt-0.5 text-[11px] text-muted-foreground">{fact.detail}</p> : null}
                  </div>
                  {fact.path ? (
                    <code className="flex items-center gap-1 rounded bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      <FileKey2 className="h-3 w-3" /> {fact.path}
                    </code>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ))
      )}
      <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <ChevronDown className="h-3 w-3" /> Collectors are plugin-provided and read-only. No file contents or secrets are returned.
      </p>
    </div>
  );
}

function formatFactValue(value: unknown): string {
  if (Array.isArray(value)) return value.join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
