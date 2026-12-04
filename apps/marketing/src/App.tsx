import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  Check,
  Clipboard,
  DatabaseBackup,
  FileCode2,
  Github,
  Layers,
  Play,
  Puzzle,
  Radio,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
  Zap,
} from 'lucide-react';
import { Badge, Button, ThemeToggle, cn } from '@infra-builder/ui';

const repoUrl = 'https://github.com/403access/infra-builder';
const docsUrl = `${import.meta.env.BASE_URL}docs/`;

const features = [
  {
    icon: Workflow,
    title: 'Infinite canvas',
    description: 'Zoom, pan, snap and connect services, databases, proxies, networks and backups with typed handles.',
  },
  {
    icon: Sparkles,
    title: 'Simulate before deploy',
    description: 'Port conflicts, dependency cycles, missing backups and security smells — with a readiness score.',
  },
  {
    icon: FileCode2,
    title: 'Reviewable artifacts',
    description: 'Compile Docker Compose, nginx, Loki, .env, backup scripts and systemd timers as plain deterministic files.',
  },
  {
    icon: Radio,
    title: 'Realtime operations',
    description: 'Stream health and logs over SSE. Restart, stop or exec with explicit confirmation and an audit trail.',
  },
  {
    icon: DatabaseBackup,
    title: 'Backups with a runbook',
    description: 'rsync and restic policies with schedules, retention, systemd timers and restore drills that are written down.',
  },
  {
    icon: ShieldCheck,
    title: 'Audits with evidence',
    description: 'Collect users, permissions and Docker posture. Score rules, explain findings and provide remediation.',
  },
];

const plugins = [
  {
    name: 'Docker Compose',
    type: 'docker-compose',
    description: 'Services, networks, volumes, nginx, PostgreSQL, Redis and Loki components plus compiler and simulator.',
    capabilities: ['components', 'compiler', 'simulator', 'audit'],
  },
  {
    name: 'Backup & Recovery',
    type: 'backup',
    description: 'rsync and restic policies with cron schedules, retention, systemd units and a restore runbook.',
    capabilities: ['components', 'compiler', 'backup', 'audit'],
  },
  {
    name: 'System Information',
    type: 'system-info',
    description: 'Read-only collectors for OS, users, groups, file permissions, SSH keys and Docker access.',
    capabilities: ['collector', 'audit'],
  },
  {
    name: 'Infrastructure Audit',
    type: 'audit',
    description: 'Cross-cutting rules for backup coverage, offsite resilience, logging, orphans and redundancy.',
    capabilities: ['audit'],
  },
];

const canvasNodes = [
  { id: 'proxy', label: 'edge-proxy', sub: 'nginx · TLS', x: 9, y: 30, color: '#22c55e', icon: 'NG' },
  { id: 'api', label: 'api', sub: '2 replicas', x: 38, y: 16, color: '#38bdf8', icon: 'API' },
  { id: 'worker', label: 'worker', sub: '1 replica', x: 38, y: 58, color: '#38bdf8', icon: 'WK' },
  { id: 'pg', label: 'postgres', sub: '16 · healthy', x: 68, y: 12, color: '#60a5fa', icon: 'PG' },
  { id: 'redis', label: 'redis', sub: '7 · healthy', x: 68, y: 46, color: '#ef4444', icon: 'RD' },
  { id: 'restic', label: 'offsite-restic', sub: 's3 · 03:00', x: 68, y: 74, color: '#34d399', icon: 'RS' },
] as const;

const canvasEdges = [
  { from: 'proxy', to: 'api', kind: 'traffic' },
  { from: 'api', to: 'pg', kind: 'dependency' },
  { from: 'api', to: 'redis', kind: 'dependency' },
  { from: 'worker', to: 'pg', kind: 'dependency' },
  { from: 'worker', to: 'redis', kind: 'dependency' },
  { from: 'restic', to: 'pg', kind: 'backup' },
] as const;

const edgeColors: Record<string, string> = {
  traffic: '#38bdf8',
  dependency: '#a78bfa',
  backup: '#34d399',
};

function CanvasMock() {
  const nodeMap = useMemo(() => new Map(canvasNodes.map((node) => [node.id, node])), []);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-border bg-card/70 shadow-2xl glow">
      <div className="flex items-center justify-between border-b border-border bg-card/80 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-danger/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-warning/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-success/70" />
          <span className="ml-3 text-[11px] text-muted-foreground">Acme Commerce Platform</span>
          <Badge variant="success" className="ml-1">production</Badge>
        </div>
        <div className="hidden items-center gap-1.5 sm:flex">
          <span className="rounded border border-border px-2 py-0.5 text-[10px] text-muted-foreground">Simulate</span>
          <span className="rounded bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">Compile</span>
        </div>
      </div>
      <div className="relative h-[430px] overflow-hidden sm:h-[470px]" aria-hidden>
        <div className="absolute inset-0 grid-bg opacity-70" />
        <div className="absolute left-0 top-0 hidden h-full w-[104px] border-r border-border bg-card/60 p-2 sm:block">
          <p className="mb-2 text-[8px] uppercase tracking-widest text-muted-foreground">Components</p>
          {['Service', 'PostgreSQL', 'Redis', 'nginx', 'Backup', 'Volume'].map((item, index) => (
            <div key={item} className="mb-1 flex items-center gap-1.5 rounded border border-border/60 bg-background/60 px-1.5 py-1">
              <span className={cn('h-1.5 w-1.5 rounded-full', index < 2 ? 'bg-sky-400' : index === 4 ? 'bg-emerald-400' : 'bg-violet-400')} />
              <span className="text-[8px] text-muted-foreground">{item}</span>
            </div>
          ))}
        </div>

        <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          {canvasEdges.map((edge, index) => {
            const from = nodeMap.get(edge.from)!;
            const to = nodeMap.get(edge.to)!;
            const x1 = from.x + 9;
            const y1 = from.y + 5;
            const x2 = to.x;
            const y2 = to.y + 5;
            return (
              <path
                key={index}
                d={`M ${x1} ${y1} C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`}
                fill="none"
                stroke={edgeColors[edge.kind]}
                strokeWidth="0.35"
                strokeOpacity="0.75"
                strokeDasharray={edge.kind === 'dependency' ? '1 1' : undefined}
              />
            );
          })}
        </svg>

        {canvasNodes.map((node) => (
          <div
            key={node.id}
            className="absolute w-[124px] rounded-lg border border-border bg-card/95 p-2 shadow-xl backdrop-blur sm:w-[150px]"
            style={{ left: `${node.x}%`, top: `${node.y}%`, borderTopColor: node.color, borderTopWidth: 2 }}
          >
            <div className="flex items-start gap-1.5">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border bg-background text-[7px] font-bold"
                style={{ color: node.color }}
              >
                {node.icon}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-semibold">{node.label}</p>
                <p className="truncate text-[7px] text-muted-foreground">{node.sub}</p>
              </div>
              {node.id === 'worker' ? <span className="ml-auto text-[9px] text-warning">!</span> : null}
            </div>
          </div>
        ))}

        <div className="absolute bottom-3 left-1/2 hidden w-[calc(100%-140px)] -translate-x-1/2 items-center justify-between rounded-lg border border-border bg-card/95 px-3 py-2 shadow-2xl sm:flex">
          <div className="flex items-center gap-2">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-success text-[10px] font-bold text-success">
              90
            </div>
            <div>
              <p className="text-[9px] font-medium text-success">Production ready</p>
              <p className="text-[7px] text-muted-foreground">0 errors · 2 warnings · $32.91/mo</p>
            </div>
          </div>
          <div className="hidden items-center gap-2 text-[7px] text-muted-foreground md:flex">
            <span className="text-warning">⚠ backup coverage</span>
            <span>· 2 published ports verified</span>
            <span>· 6 services</span>
          </div>
        </div>

        <div className="absolute right-3 top-3 hidden w-[168px] rounded-lg border border-border bg-card/95 p-2.5 shadow-2xl lg:block">
          <p className="text-[8px] uppercase tracking-widest text-muted-foreground">Inspector</p>
          <p className="mt-1 text-[10px] font-semibold">nginx Proxy</p>
          <p className="text-[7px] text-muted-foreground">proxy.nginx · TLS</p>
          <div className="mt-2 space-y-1.5">
            <div>
              <p className="text-[6px] uppercase text-muted-foreground">Server name</p>
              <p className="rounded border border-input bg-background px-1.5 py-1 text-[8px]">acme.example.com</p>
            </div>
            <div className="flex items-center justify-between text-[7px]">
              <span className="text-muted-foreground">Terminate TLS</span>
              <span className="h-2.5 w-5 rounded-full bg-primary p-0.5"><span className="block h-1.5 w-1.5 translate-x-2 rounded-full bg-white" /></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-50 border-b border-border/80 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
          <a href="#" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-sky-700 text-xs font-bold text-primary-foreground">
              IB
            </span>
            <span className="text-sm font-semibold tracking-tight">Infra Builder</span>
            <Badge variant="outline" className="ml-1 hidden sm:inline-flex">v0.1</Badge>
          </a>
          <nav className="hidden items-center gap-6 text-xs text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#plugins" className="hover:text-foreground">Plugins</a>
            <a href="#workflow" className="hover:text-foreground">Workflow</a>
            <a href={docsUrl} className="hover:text-foreground">Docs</a>
          </nav>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <a href={repoUrl} target="_blank" rel="noreferrer">
                <Github className="h-3.5 w-3.5" /> GitHub
              </a>
            </Button>
            <Button asChild size="sm">
              <a href={docsUrl}>
                Get started <ArrowRight className="h-3.5 w-3.5" />
              </a>
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div className="mx-auto max-w-6xl px-5 pb-10 pt-16 sm:pt-24">
            <div className="mx-auto max-w-3xl text-center">
              <Badge variant="outline" className="mb-5 gap-1.5 px-3 py-1 text-[11px]">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                Open source · MIT · plugin-first
              </Badge>
              <h1 className="text-balance text-4xl font-bold tracking-[-0.045em] sm:text-6xl">
                Infrastructure you can <span className="text-gradient">see, simulate</span> and trust.
              </h1>
              <p className="mx-auto mt-5 max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground sm:text-base">
                Drag services, databases, proxies and backups onto an infinite canvas. Catch mistakes with simulation.
                Compile reviewable Docker Compose. Operate health, logs and backups. Audit the whole thing.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-2">
                <Button asChild size="lg">
                  <a href={docsUrl}>
                    <Play className="h-4 w-4" /> Get started
                  </a>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <a href={repoUrl} target="_blank" rel="noreferrer">
                    <Github className="h-4 w-4" /> Star on GitHub
                  </a>
                </Button>
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1"><Check className="h-3 w-3 text-success" /> Local-first SQLite</span>
                <span className="flex items-center gap-1"><Check className="h-3 w-3 text-success" /> No account required</span>
                <span className="flex items-center gap-1"><Check className="h-3 w-3 text-success" /> Simulated by default</span>
              </div>
            </div>

            <div className="mt-12">
              <CanvasMock />
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 border-y border-border py-5 sm:grid-cols-4">
              {[
                ['4', 'built-in plugins'],
                ['9', 'canvas components'],
                ['30+', 'audit rules'],
                ['100%', 'typed end to end'],
              ].map(([value, label]) => (
                <div key={label} className="text-center">
                  <p className="text-xl font-semibold tracking-tight text-foreground">{value}</p>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="features" className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
          <div className="max-w-2xl">
            <Badge variant="info" className="mb-3">The loop</Badge>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">From whiteboard sketch to audited system.</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Every stage produces something you can inspect, review and keep in Git — no hidden state, no magic deploy button.
            </p>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <div key={feature.title} className="group rounded-xl border border-border bg-card/40 p-5 transition-colors hover:border-primary/40 hover:bg-card/70">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-background text-primary">
                  <feature.icon className="h-4 w-4" />
                </div>
                <h3 className="mt-4 text-sm font-semibold">{feature.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{feature.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="plugins" className="border-y border-border bg-card/20">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl">
                <Badge variant="success" className="mb-3">Plugin system</Badge>
                <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">The core knows graphs. Plugins know infrastructure.</h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Components, compilers, simulators, audit rules, collectors and actions are all contributed by plugins.
                  A failing plugin becomes a diagnostic — it never takes down a request.
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <a href={`${docsUrl}plugin-sdk`}>
                  Read the Plugin SDK <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              {plugins.map((plugin) => (
                <div key={plugin.type} className="rounded-xl border border-border bg-background/50 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-primary">
                        <Puzzle className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold">{plugin.name}</h3>
                        <code className="text-[10px] text-muted-foreground">{plugin.type}</code>
                      </div>
                    </div>
                    <Layers className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{plugin.description}</p>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {plugin.capabilities.map((capability) => (
                      <Badge key={capability} variant="secondary">{capability}</Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="workflow" className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <Badge variant="warning" className="mb-3">Compile</Badge>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Files you would have written anyway.</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Compilation is deterministic. Secrets are referenced through environment variables, not inlined.
                Backups come with systemd timers and a restore drill. Everything is plain text and reviewable.
              </p>
              <ul className="mt-5 space-y-2 text-xs text-muted-foreground">
                {[
                  'docker-compose.yml with health checks and resource limits',
                  'nginx.conf and Loki config generated from the canvas',
                  'rsync/restic scripts, timers and backup/.env.example',
                  'COMPILE-MANIFEST.json and a generated README',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <BadgeCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" /> {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-slate-100 dark:bg-[#070b12]">
              <div className="flex items-center gap-2 border-b border-border bg-card/60 px-3 py-2">
                <Terminal className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-[11px] text-muted-foreground">docker-compose.yml</span>
                <Badge variant="success" className="ml-auto">compiled</Badge>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-[10px] leading-relaxed text-slate-700 dark:text-slate-300 sm:text-[11px]">{`services:
  api:
    image: ghcr.io/acme/api:1.4.2
    restart: unless-stopped
    expose: ["8080"]
    healthcheck:
      test: ["CMD-SHELL", "curl -fsS localhost:8080/healthz"]
    deploy:
      replicas: 2
      resources:
        limits: { memory: "512m", cpus: "1" }

  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
    volumes: ["acme_pgdata:/var/lib/postgresql/data"]

volumes:
  acme_pgdata: {}`}</pre>
            </div>
          </div>
        </section>

        <section className="border-y border-border bg-card/20">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 lg:grid-cols-2 lg:items-center sm:py-24">
            <div className="order-2 space-y-3 lg:order-1">
              <div className="flex items-center justify-between rounded-xl border border-border bg-card/60 p-4">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Instance</p>
                  <p className="mt-0.5 flex items-center gap-2 text-sm font-semibold">
                    <span className="h-2 w-2 rounded-full bg-success" /> prod-eu-1
                  </p>
                  <p className="text-[10px] text-muted-foreground">eu1.acme.example.com · simulated / live</p>
                </div>
                <Badge variant="success">96% healthy</Badge>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[['CPU', '21.4%'], ['Memory', '1.4 GB'], ['Containers', '6 / 6']].map(([label, value]) => (
                  <div key={label} className="rounded-lg border border-border bg-card/40 p-3">
                    <p className="text-[9px] uppercase tracking-wider text-muted-foreground">{label}</p>
                    <p className="mt-1 text-sm font-semibold">{value}</p>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-medium text-warning"><ShieldCheck className="h-3.5 w-3.5" /> Audit score 79/100</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Weak database password · missing health check · world-writable path</p>
              </div>
            </div>
            <div className="order-1 lg:order-2">
              <Badge variant="danger" className="mb-3">Operate</Badge>
              <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Health, logs and actions without SSH roulette.</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Realtime telemetry over SSE, a container table with restart/stop/exec, and an activity trail for every
                action. Simulated mode is deterministic; live mode is an explicit per-instance opt-in over SSH.
              </p>
              <ul className="mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-2">
                {[
                  'Every action is recorded',
                  'Dangerous actions require confirmation',
                  'Arguments, never shell strings',
                  'Logs pause, filter and download',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section id="quickstart" className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
          <div className="grid gap-8 rounded-2xl border border-border bg-card/40 p-6 sm:p-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
            <div>
              <Badge variant="outline" className="mb-3">Quick start</Badge>
              <h2 className="text-2xl font-semibold tracking-tight">Up and running in under two minutes.</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                Bun installs everything, SQLite needs no setup, and the seeded Acme and IT Works workspaces are ready to simulate and compile.
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild>
                  <a href={`${docsUrl}deployment`}>Deployment guide</a>
                </Button>
                <Button asChild variant="outline">
                  <a href={repoUrl} target="_blank" rel="noreferrer">View source</a>
                </Button>
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-border bg-slate-100 dark:bg-[#070b12]">
              <div className="flex items-center justify-between border-b border-border px-3 py-2">
                <span className="font-mono text-[10px] text-muted-foreground">terminal</span>
                <Badge variant="outline">bun 1.2+</Badge>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">{`git clone https://github.com/403access/infra-builder.git
cd infra-builder
bun install
bun run db:migrate
bun run db:seed
bun run dev

# → http://localhost:5173`}</pre>
            </div>
          </div>
        </section>

        <section className="border-t border-border">
          <div className="mx-auto max-w-3xl px-5 py-20 text-center">
            <h2 className="text-3xl font-semibold tracking-tight">Build infrastructure you can explain.</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">
              Open source, local-first and extensible. Bring your own plugins, keep your configs in Git and prove your backups work.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button asChild size="lg">
                <a href={docsUrl}>Read the docs <ArrowRight className="h-4 w-4" /></a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href={repoUrl} target="_blank" rel="noreferrer"><Github className="h-4 w-4" /> Contribute</a>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-muted/30">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-br from-primary to-sky-700 text-[10px] font-bold text-primary-foreground">IB</span>
              <span className="text-sm font-semibold">Infra Builder</span>
            </div>
            <p className="mt-2 max-w-xs text-[11px] leading-relaxed text-muted-foreground">
              Plugin-driven infrastructure canvas. MIT licensed. Built with Bun, React, Drizzle and Playwright.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-10 gap-y-4 text-[11px] sm:grid-cols-3">
            <FooterColumn title="Product" links={[['Features', '#features'], ['Plugins', '#plugins'], ['Workflow', '#workflow']]} />
            <FooterColumn title="Docs" links={[['Introduction', docsUrl], ['Plugin SDK', `${docsUrl}plugin-sdk`], ['API', `${docsUrl}api-reference`]]} />
            <FooterColumn title="Project" links={[['GitHub', repoUrl], ['Issues', `${repoUrl}/issues`], ['License', `${repoUrl}/blob/main/LICENSE`]]} />
          </div>
        </div>
        <div className="border-t border-border">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5 py-4 text-[10px] text-muted-foreground">
            <span>© {new Date().getFullYear()} Infra Builder · MIT</span>
            <span className="flex items-center gap-1.5"><Clipboard className="h-3 w-3" /> No trackers. No cookies. No account.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FooterColumn({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="font-medium text-foreground/80">{title}</p>
      <ul className="mt-2 space-y-1.5 text-muted-foreground">
        {links.map(([label, href]) => (
          <li key={label}>
            <a href={href} className="hover:text-foreground" target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer">
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
