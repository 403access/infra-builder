import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Github, KeyRound, Terminal } from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, ThemeToggle } from '@infra-builder/ui';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

export function SettingsPage() {
  const health = useQuery({ queryKey: ['health'], queryFn: () => api.health() });

  return (
    <div className="flex h-full flex-col overflow-y-auto panel-scroll">
      <PageHeader title="Settings" description="Local workspace, API connection and environment information." />
      <div className="mx-auto grid w-full max-w-4xl gap-4 px-6 py-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Terminal className="h-4 w-4" /> API connection
            </CardTitle>
            <CardDescription>Configured through VITE_API_URL.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <Row label="Base URL" value={api.baseUrl} mono />
            <Row label="Status" value={health.data?.status ?? 'checking…'} />
            <Row label="Database" value={health.data?.database ?? '—'} />
            <Row label="Plugins" value={String(health.data?.plugins ?? 0)} />
            <Row label="Components" value={String(health.data?.components ?? 0)} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4" /> Local-first security
            </CardTitle>
            <CardDescription>The v1 API binds to localhost and has no multi-user auth.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted-foreground">
            <p>Live instances execute read-only Docker commands over SSH and require an explicit per-instance opt-in.</p>
            <p>Secret properties are stored in the local SQLite database. Use a platform secret manager for production.</p>
            <p>Do not expose this API to the internet without an authenticating reverse proxy.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>Switch between the dark console and the light workspace.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Color theme</p>
                <p className="text-[11px] text-muted-foreground">Your choice is stored locally and applied to the console.</p>
              </div>
              <ThemeToggle className="border border-border" />
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Project resources</CardTitle>
            <CardDescription>Documentation, source and issue tracking.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <a
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
              href="https://403access.github.io/infra-builder/docs"
              target="_blank"
              rel="noreferrer"
            >
              <ExternalLink className="h-4 w-4" /> Documentation
            </a>
            <a
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
              href="https://github.com/403access/infra-builder"
              target="_blank"
              rel="noreferrer"
            >
              <Github className="h-4 w-4" /> GitHub
            </a>
            <Badge variant="outline">MIT licensed</Badge>
            <Badge variant="info">v0.1.0</Badge>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0 last:pb-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={mono ? 'truncate font-mono text-xs' : 'text-xs'}>{value}</span>
    </div>
  );
}
