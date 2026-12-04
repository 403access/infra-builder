# Project Definition

## 1. Vision

**Infra Builder is the visual operating system for small and mid-sized infrastructure.**

Teams should be able to describe their production stack the way they describe it on a whiteboard — services, databases, proxies, networks and backups connected to each other — and then *simulate*, *compile*, *deploy*, *observe* and *audit* that exact topology without switching between five disconnected tools.

Infrastructure-as-code is powerful but hostile to newcomers: YAML indentation, implicit networking, hidden defaults and copy-pasted backup scripts. Infra Builder keeps the rigor of code and adds a safe, discoverable design surface.

## 2. Problem statement

| Pain | Today | With Infra Builder |
| --- | --- | --- |
| Designing a stack | Draw on a whiteboard, translate to Compose by hand | Drag components onto a canvas; configuration is generated from typed fields |
| Catching mistakes | Deploy and hope | Simulate: cycles, port clashes, missing backups, unsafe defaults |
| Compiling configs | Scattered snippets and undocumented conventions | One-click, deterministic artifact bundle with README |
| Operating a host | SSH, `docker ps`, `journalctl`, spreadsheets | Instance health, streamed logs and guarded actions in one console |
| Backups | Untested cron scripts nobody owns | rsync/restic components with schedules, retention and restore guidance |
| Auditing | Manual checklists | Plugin audit rules with scores, evidence and remediation |
| Extending | Fork the tool | Plugin SDK for components, compilers, simulators, collectors, actions and audits |

## 3. Personas

### 3.1 Platform engineer (“Mara”)
Runs a 6–20 host estate. Wants repeatable topologies, audit evidence and backups that are actually restorable. Cares about generated configs being reviewable in Git.

### 3.2 Full-stack developer (“Jonas”)
Ships an app and needs Postgres, Redis, a proxy and TLS. Knows Docker basics, not the perfect Compose file. Values guardrails and inline explanations over documentation archaeology.

### 3.3 Agency / consultant (“Priya”)
Builds the same stack for many clients. Wants a reusable blueprint, per-client instances, exportable artifacts and an audit report she can hand over.

### 3.4 Homelab operator (“Sam”)
Wants a visual inventory of services, backups and exposed ports, with best-practice hints and a single dashboard.

## 4. Core use cases

1. **Design** a multi-service Docker Compose stack on an infinite canvas.
2. **Simulate** it: dependency cycles, port conflicts, missing backups, exposed databases, unpinned images and resource envelope.
3. **Compile** an artifact bundle: `docker-compose.yml`, nginx config, `.env`, backup scripts, systemd units and a generated README.
4. **Register an instance** (simulated or live over SSH) and watch health and logs in real time.
5. **Administer** services: start, stop, restart, pull and inspect — with dangerous actions clearly marked.
6. **Back up** with rsync and restic: schedule, retention, run history and restore instructions.
7. **Audit** a project or a running system: users, groups, file permissions, Docker socket, SSH keys, exposed ports, backup freshness.
8. **Extend** every one of the above through plugins.
9. **Document and market** the project with a public site and docs deployed from the same repository.

## 5. Product principles

1. **Plugin-first, not plugin-later.** No capability is hard-coded in the UI that a plugin cannot provide or override. The core knows about graphs, plugins, diagnostics and artifacts — nothing about nginx.
2. **Simulation is a first-class artifact.** A topology is not “done” until it can be simulated with a readiness score and an explanation for every finding.
3. **Generated output must be reviewable.** Compilation produces plain text files, deterministic ordering, no magic binary state. Artifacts can be committed to Git.
4. **Safe by default.** Live actions require explicit instance mode, dangerous actions are labelled, and destructive operations are opt-in.
5. **Explain, then remediate.** Every warning, audit finding and failed action includes *why* and *what to do next*.
6. **Local-first and portable.** SQLite, a single Bun process, static frontends. No external database or SaaS dependency required.
7. **Typed end to end.** Shared TypeScript contracts between plugins, API and UI; schema-driven forms and validation.
8. **Test the truth.** Unit tests for engines, integration tests against the real API and database, Playwright tests for real user journeys.

## 6. Scope

### In scope (v1)

- Monorepo with Bun workspaces.
- Plugin SDK and runtime registry.
- Docker Compose compiler with services, networks, volumes, nginx, Postgres, Redis and Loki components.
- Visual builder with drag & drop, zoom/pan, minimap, inspector, undo/redo and autosave.
- Simulation engine with structural, plugin-specific and cross-cutting checks.
- Artifact compilation persisted to SQLite and downloadable.
- Instance operations console with simulated realtime health/logs and a live runner abstraction (SSH + Docker CLI).
- rsync and restic backup plugins, run history and “run now”.
- System information collector (users, groups, permissions, Docker access) and audit engine with score.
- Marketing site, Docusaurus documentation, GitHub Pages deployment.
- Unit, integration and end-to-end tests.

### Out of scope (v1)

- Kubernetes, Terraform, Nomad compilers (plugin backlog).
- Multi-tenant authentication and RBAC (single-user local mode in v1; schema leaves room).
- A hosted SaaS control plane.
- Automated deployment to cloud providers.
- Real-time collaborative editing (single-editor session; graph versioning prepared).
- Payment processing on the marketing site.

## 7. Success metrics

| Metric | Target |
| --- | --- |
| Time to first compiled Compose stack | < 5 minutes from empty canvas |
| Simulate feedback | < 300 ms for a 50-node graph |
| Compile 50-node project | < 1 second |
| Audit rule coverage | ≥ 20 rules across compose, backup, security and operations |
| E2E coverage of critical journeys | 100 % of design → simulate → compile, ops, audit, backup |
| Test suite | All unit/integration/E2E green in CI |
| Accessibility | WCAG 2.1 AA for core flows (keyboard canvas operations documented) |
| Documentation | Definition, roadmap, per-phase roadmaps, product + technical specs, plugin guide, API reference |

## 8. Architecture at a glance

```
┌─────────────────────────────┐        ┌──────────────────────────────┐
│  apps/web (React + Vite)    │        │  apps/marketing (static)     │
│  canvas · inspector · ops   │        │  apps/docs (Docusaurus)      │
└──────────────┬──────────────┘        └──────────────────────────────┘
               │ REST + SSE
┌──────────────▼──────────────┐
│  apps/api (Bun.serve)       │
│  routes · realtime · runner │
│  compile · simulate · audit │
└───────┬──────────────┬──────┘
        │              │
┌───────▼───────┐  ┌───▼─────────────────────────────────────────────┐
│ packages/db   │  │ packages/core                                   │
│ Drizzle+SQLite│  │ graph · plugin registry · compiler · simulator  │
└───────────────┘  │ audit engine · types                            │
                   └───┬─────────────────────────────────────────────┘
                       │
        ┌──────────────┼────────────────┬──────────────────┐
        ▼              ▼                ▼                  ▼
  docker-compose     backup         system-info           audit
  components +       rsync/restic   collectors +          cross-cutting
  compiler           compiler       security rules        rules
```

## 9. Glossary

- **Project** — a named infrastructure blueprint with a graph, settings and compiled history.
- **Graph** — nodes (components) and edges (traffic, dependency, volume, backup) plus viewport.
- **Component** — a typed building block contributed by a plugin (`docker.service`, `backup.restic`).
- **Plugin** — a package that contributes any combination of components, compilers, simulators, audit rules, collectors and actions.
- **Simulation** — a dry run producing diagnostics, ports, endpoints, resources, a timeline and a readiness score.
- **Compilation** — generation of a deterministic bundle of text artifacts.
- **Instance** — a target environment (simulated or live) associated with a project.
- **Audit** — evaluation of rules against a graph and/or collected system facts, producing findings and a score.
- **Fact** — a single collected observation about a running system (user, group, permission, Docker socket, etc.).

## 10. Decision log (initial)

| Decision | Rationale |
| --- | --- |
| Bun workspace monorepo | Fast installs/tests, native TS, one runtime for API and tooling |
| SQLite + Drizzle | Zero-ops local persistence, typed schema, easy test databases |
| React Flow | Mature pan/zoom/minimap, handles, custom nodes, controlled state |
| Zustand for canvas | Fine-grained transient state (selection, dragging, history) without re-rendering the whole tree |
| TanStack Query for server state | Cache, invalidation and background refresh for projects/ops/audits |
| Schema-driven inspector | Plugins define properties; UI renders forms without shipping plugin code to the browser |
| Plugin registry on the server | A single source of truth for enabled capabilities; client consumes manifests |
| SSE for realtime | Simpler than WebSockets for one-way logs/health, works with EventSource and proxies |
| Static marketing + Docusaurus on Pages | Cheap, fast, versioned alongside code |
