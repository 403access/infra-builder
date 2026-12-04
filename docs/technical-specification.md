---
sidebar_position: 3
---

# Technical Specification

## 1. Runtime architecture

```mermaid
flowchart TB
  subgraph Browser
    W[Web app<br/>React + Vite]
    Z[Zustand canvas store]
    Q[TanStack Query cache]
    W --- Z
    W --- Q
  end

  subgraph Bun process
    A[API server Bun.serve]
    R[Plugin registry]
    S[Simulator]
    C[Compiler]
    U[Audit engine]
    RT[SSE realtime]
    RUN[Runner: simulated / SSH]
    A --> R
    A --> S
    A --> C
    A --> U
    A --> RT
    A --> RUN
  end

  DB[(SQLite via Drizzle)]
  FS[(Artifact files)]
  W -->|REST| A
  W -->|EventSource| RT
  A --> DB
  C --> FS
  RUN -->|ssh docker ...| H[Remote hosts]
```

- **One Bun process** serves the REST API, SSE streams and static artifact downloads.
- **Two frontends** are static: the builder/ops console (`apps/web`) and marketing (`apps/marketing`). Docs (`apps/docs`) are pre-rendered static HTML.
- **SQLite** is the source of truth for projects, graphs, instances, audits, backups and compilation metadata. Generated artifacts are written to disk under `apps/api/data/artifacts` (configurable) and their content is also persisted in the compilation row for portability.
- **No plugin code runs in the browser.** Plugins are server-side; the web client receives manifests and component schemas.

## 2. Monorepo

```
package.json                  Bun workspaces + automation scripts
tsconfig.json                 strict base config
apps/api                      Bun HTTP API
apps/web                      React builder / operations console
apps/marketing                static marketing site
apps/docs                     Docusaurus
apps/e2e                      Playwright
packages/core                 dependency-free domain + engines + SDK
packages/db                   Drizzle schema + migrations + seed
packages/api-client           typed fetch client shared by web/E2E
packages/ui                   shadcn-style primitives + Tailwind preset
packages/plugins/docker-compose
packages/plugins/backup
packages/plugins/system-info
packages/plugins/audit
scripts                       repo automation (site build, PR helper)
docs                          canonical documentation
.github/workflows             CI + Pages
```

Dependency direction:

```
web → api-client, ui
api → core, db, api-client, plugins/*
plugins/* → core
db → core
core → (nothing)
```

`core` cannot import Bun, React or the database. This keeps it testable in any JS runtime and safe for future CLI/edge use.

## 3. Domain model

### 3.1 Graph

```json
{
  "nodes": [
    {
      "id": "node_api",
      "type": "docker.service",
      "position": { "x": 380, "y": 140 },
      "data": {
        "label": "api",
        "properties": { "image": "ghcr.io/acme/api:1.4.2", "port": 8080 }
      }
    }
  ],
  "edges": [
    {
      "id": "edge_proxy_api",
      "source": "node_proxy",
      "target": "node_api",
      "kind": "traffic"
    }
  ],
  "viewport": { "x": 40, "y": 20, "zoom": 0.8 }
}
```

- Node types are namespaced and must exist in an enabled plugin.
- Properties are `Record<string, JsonValue>`; defaults come from the component definition.
- Edge kinds: `traffic`, `dependency`, `volume`, `backup`. Only `dependency` edges participate in cycle detection and topological ordering.
- Graph persistence is last-write-wins with a monotonically increasing version. Every save also writes a bounded revision row.

### 3.2 Component definition

```ts
interface ComponentDefinition {
  type: string;                 // docker.service
  title: string;                // Service
  category: ComponentCategory;  // app | proxy | database | ...
  description: string;
  icon: string;                 // lucide icon name
  inputs?: PortDefinition[];
  outputs?: PortDefinition[];
  properties: PropertyDefinition[];
  singleton?: boolean;
}
```

Property types map to inspector controls: text, number, boolean, select, multiselect, textarea, secret, port, path, duration, keyvalue. Validation is generic (required, port range, path traversal) plus plugin-specific checks.

### 3.3 Diagnostics

```ts
{
  severity: 'error' | 'warning' | 'info',
  code: 'graph.required-property',
  message: '“api” is missing required field “Image”.',
  nodeId?: 'node_api',
  pluginId?: 'docker-compose',
  remediation?: 'Select the node and fill in “Image”.'
}
```

Codes are stable and namespaced so tests and UI filters can rely on them.

## 4. Plugin SDK

A plugin is a plain object with a manifest and optional capability implementations:

```ts
export interface InfraPlugin {
  manifest: PluginManifest;
  components?: ComponentDefinition[];
  compile?(ctx: CompileContext): CompileOutput | Promise<CompileOutput>;
  simulate?(ctx: SimulationContext): SimulationContribution | Promise<SimulationContribution>;
  auditRules?: AuditRule[];
  collectors?: Collector[];
  actions?: PluginAction[];
}
```

Registration rules:

- Plugin id matches `^[a-z0-9][a-z0-9-_.]*$` and is unique.
- Component types are globally unique; duplicate property keys are rejected.
- Audit rule ids are unique within a plugin.
- Invalid registrations throw `PluginError` at boot, failing fast.

Execution guarantees:

| Capability | Isolation | Failure mode |
| --- | --- | --- |
| compile | try/catch per plugin | `compile.plugin-failed` error diagnostic |
| simulate | try/catch per plugin | `simulation.plugin-failed` error diagnostic |
| audit | try/catch per rule | low-severity `audit.execution-error` finding |
| collector | try/catch per collector | warning fact |
| action | try/catch + timeout | `ActionResult.ok = false` |

Compiled file paths are normalized and rejected if absolute, containing `..` or NUL. Duplicate paths are errors. Output is sorted deterministically.

### 4.1 Discovery and enablement

Built-ins are imported into `apps/api/src/plugins.ts` and registered at boot. Enablement is stored in the `plugins` table; disabled plugins are filtered out before registry construction, so their component types are not available and graphs referencing them fail validation loudly. External plugin loading is deliberately out of scope for v1 (documented extension point: a directory scanner with the same manifest contract).

### 4.2 Plugin lifecycle

```
import → validate manifest → register → seed plugin row
        → enabled? → expose components/simulators/compilers/rules/collectors/actions
```

## 5. Engines

### 5.1 Validation

1. Resolve nodes against the component index (unknown types are errors).
2. Check duplicate ids, labels, singletons, required properties, port ranges, path traversal.
3. Validate edges: dangling refs, self-edges, unknown handles.
4. Detect dependency cycles via DFS with a recursion stack.
5. Deduplicate diagnostics by code + node + message.

### 5.2 Simulation

1. Run validation.
2. Sort plugins by id and call `simulate` only for plugins owning at least one node.
3. Merge ports, endpoints, resources and diagnostics.
4. Detect host port conflicts (`hostPort ?? port` per protocol).
5. Warn when stateful nodes exist without any backup category node.
6. Build a timeline (`structure`, per-plugin, `ports`, `resources`, `backup`).
7. Readiness = `clamp(100 − 25·errors − 5·warnings, 0, 100)`.
8. Cost estimate = `$4.5/GB RAM + $12/vCPU + $0.08/GB storage` per month.

Simulation is pure with respect to the database: it never writes.

### 5.3 Compilation

1. Run validation; fatal errors abort compilation (no misleading artifacts).
2. Call each compiler with `{ project, graph, nodes, outputDir }`.
3. Collect diagnostics and files, enforce path safety and uniqueness.
4. Sort files by path; compute summary (files/services/errors/warnings/plugins).
5. Persist a `compilations` row with files, diagnostics and summary; optionally write files under `data/artifacts/<projectId>/<compilationId>/`.

Compilation is idempotent for the same graph and plugin versions.

### 5.4 Audit

1. Resolve nodes and accept collected facts.
2. Filter rules by `componentTypes` applicability.
3. Execute rules; each finding gets the rule id and is deduplicated.
4. Score = `clamp(100 − 25·critical − 10·high − 4·medium − 1·low, 0, 100)`.
5. Persist run, findings and the fact snapshot.

### 5.5 Discovery and drift

1. Resolve the target: an existing instance, or a transient SSH connection (`host`, `user`, `port`, optional `identityFile`).
2. Run three fixed, read-only commands over SSH: `docker ps -a --format '{{json .}}'`, `docker network ls --format '{{json .}}'`, `docker volume ls --format '{{json .}}'`.
3. Parse containers, ports, health, networks, mounts and `com.docker.compose.*` labels. Non-Compose names fall back to project-prefix and replica-suffix normalisation.
4. Build the configured inventory from the same component types and service names as the Compose compiler.
5. Match configured services to observed containers, then diff image repository/tag, state, published host ports, undeclared containers, and declared networks/volumes that are absent.
6. Score = `clamp(100 − 30·critical − 15·high − 8·medium − 3·low, 0, 100)`; changes are sorted by severity.
7. Persist a `drift_reports` row with the full report and summary. Simulated instances receive a deterministic inventory (one stopped service, `:latest` tag movement and an undeclared sidecar) so demos work offline.

Discovery has no write path: the SSH executor only receives the three inspection commands.

## 6. Persistence

| Table | Purpose | Notes |
| --- | --- | --- |
| `projects` | name, environment, status, settings JSON | timestamps in ms |
| `graphs` | current nodes/edges/viewport JSON | one row per project |
| `graph_revisions` | append-only save history | indexed by project/time |
| `plugins` | enablement + config | merged with registry manifests |
| `instances` | target environments | mode + status + health |
| `activity` | event feed / action audit trail | level, source, metadata |
| `audit_runs` | score, summary, facts snapshot | linked to project/instance |
| `audit_findings` | per-run findings | severity, remediation, evidence |
| `backup_runs` | backup history | bytes, duration, status |
| `compilations` | artifact + diagnostic history | files JSON |
| `drift_reports` | discovery + diff history | score, summary, full report JSON |

- WAL mode, foreign keys ON, cascading deletes from projects.
- Migrations are idempotent SQL executed at boot and by `bun run db:migrate`.
- All writes go through Drizzle; JSON columns are parsed at the service boundary.
- A single API process owns the file, avoiding multi-writer contention. Horizontal scaling would require moving SQLite to Postgres (schema is portable).

## 7. HTTP API

Base: `/api`. JSON in/out; errors use a consistent envelope:

```json
{ "error": { "code": "project.not_found", "message": "Project not found." } }
```

### 7.1 Projects and graphs

| Method | Path | Body / Query | Result |
| --- | --- | --- | --- |
| GET | `/projects` | `?status=` | project summaries + node counts |
| POST | `/projects` | `{name, description?, environment?}` | project |
| GET | `/projects/:id` | — | project + graph + revisions |
| PATCH | `/projects/:id` | partial project fields | project |
| DELETE | `/projects/:id` | — | `{deleted: true}` |
| PUT | `/projects/:id/graph` | `{nodes, edges, viewport, label?}` | saved graph + version |
| GET | `/projects/:id/revisions` | — | revision summaries |
| POST | `/projects/:id/simulate` | — | `SimulationResult` |
| POST | `/projects/:id/compile` | — | `CompileResult` + compilation id |
| GET | `/projects/:id/compilations` | — | compilation history |
| GET | `/compilations/:id` | — | full artifacts |

### 7.2 Plugins

| Method | Path | Result |
| --- | --- | --- |
| GET | `/plugins` | registry listings + enabled state |
| PATCH | `/plugins/:id` | enable/disable, config |

### 7.3 Instances and operations

| Method | Path | Result |
| --- | --- | --- |
| GET/POST | `/instances` | list/create |
| GET/PATCH/DELETE | `/instances/:id` | detail/update/delete |
| GET | `/instances/:id/health` | snapshot |
| GET | `/instances/:id/health/stream` | SSE health |
| GET | `/instances/:id/logs/stream?service=` | SSE logs |
| GET | `/instances/:id/containers` | containers |
| POST | `/instances/:id/actions` | `{action, service?, command?}` |
| GET | `/instances/:id/system-info` | facts |
| GET | `/activity?instanceId=&limit=` | activity |

### 7.4 Backups and audits

| Method | Path | Result |
| --- | --- | --- |
| GET | `/backups/providers` | providers + component types |
| GET | `/projects/:id/backups` | backup nodes + recent runs |
| POST | `/projects/:id/backups/:nodeId/run` | run result |
| GET | `/projects/:id/backup-runs` | history |
| POST | `/projects/:id/audits` | run audit (optional `instanceId`) |
| GET | `/projects/:id/audits` | history |
| GET | `/audits/:runId` | run + findings |
| GET | `/audit-rules` | rules catalogue |

### 7.5 Discovery and drift

| Method | Path | Body / Query | Result |
| --- | --- | --- | --- |
| POST | `/projects/:id/discover` | `{ instanceId? }` or `{ connection: { host, user?, port?, identityFile? } }` | full `DriftReport` + report id |
| GET | `/projects/:id/discoveries` | `?instanceId=&limit=` | report history |
| GET | `/discoveries/:id` | — | persisted report |

### 7.6 Health

`GET /api/health` → `{ status: 'ok', version, uptime, plugins, database }`.

## 8. Realtime protocol

Server-Sent Events, `Content-Type: text/event-stream`, `Cache-Control: no-cache`, heartbeat comment every 15 s.

```
event: health
data: {"status":"online","health":96,"cpu":0.34,...}

event: log
data: {"id":"...","timestamp":"...","service":"api","level":"info","message":"..."}
```

- Health cadence 3 s; log cadence 800 ms per open stream.
- Connections are cleaned up on abort; simulation uses deterministic PRNG seeded by instance id and tick so tests can assert stability.
- The client caps buffered logs at 500 lines and pauses rendering (not the stream) when scrolled up.

## 9. Runner and live execution

```ts
const runner = instance.mode === 'live' ? new SshDockerRunner(exec) : new SimulatedRunner();
```

- Live requires `connection: { strategy: 'ssh', user, port?, identityFile? }` and a host.
- Commands are arrays: `['ssh', '-o', 'BatchMode=yes', target, 'docker', 'ps', '--format', '{{json .}}']`.
- 10 s timeout for reads, 60 s for actions; output capped at 256 KB.
- Destructive actions (`stop`, `exec`) require `confirm: true` in the request body.
- Live mode is marked with a red badge in the UI. Simulation mode never executes a command.
- Discovery reuses the SSH executor but sends only `docker ps`, `docker network ls` and `docker volume ls`; no action or shell is exposed through the discovery endpoints.

## 10. Web architecture

### 10.1 State split

| State | Owner | Why |
| --- | --- | --- |
| Server data (projects, instances, audits, artifacts) | TanStack Query | caching, retries, invalidation |
| Canvas (nodes, edges, selection, dirty, history) | Zustand | high-frequency updates without global re-render |
| UI preferences (sidebar, filters, theme) | Zustand + localStorage | local and cheap |
| Realtime buffers (logs, health series) | Zustand ops store | append-heavy, isolated subscribers |

### 10.2 Canvas

- `@xyflow/react` controlled mode; nodes/edges come from the store.
- Custom node renders icon, label, category color, port handles, warning/error badge.
- Drag from palette uses HTML5 drag events plus React Flow screen-to-flow projection.
- Connection validation uses component handle kinds; edge kind inferred and persisted.
- Undo/redo stores graph snapshots (max 50), debounced property edits are coalesced.
- Autosave 1.2 s after the last change; explicit save available; dirty indicator in the toolbar.

### 10.3 Forms

The inspector renders controls from `PropertyDefinition`. No plugin-specific React code. Field groups, advanced sections, help text, required markers and secret inputs are generic.

## 11. Security

- **Local-first:** v1 binds to localhost by default and has no multi-tenant auth. Deployment behind a reverse proxy with auth is documented as mandatory for shared use.
- **Live execution is opt-in** per instance and visibly marked.
- **No shell interpolation:** argument arrays, container-name regex, strict action allow-list.
- **Secret properties:** stored in SQLite as part of the graph (documented limitation), rendered with password inputs, masked in logs, emitted as env indirection where possible.
- **Path safety:** compiler output sanitized; backup paths rejected if containing `..`.
- **SSE:** no credentials in URLs; same-origin CORS allow-list.
- **Audit evidence** never includes raw secrets or file contents.
- **Threat model:** server-side request forgery through hosts is possible for live mode (documented); plugin code is trusted (built-ins only in v1); SQLite file permissions inherit the OS user.

## 12. Testing strategy

| Layer | Tools | Highlights |
| --- | --- | --- |
| Core | `bun:test` | fake plugins, port conflicts, cycles, scoring, isolation |
| Plugins | `bun:test` | YAML/script golden assertions, security rules, secret leakage checks |
| DB | `bun:test` | in-memory migration, CRUD, cascade, seed idempotency |
| API | `bun:test` + `Bun.serve` on port 0 | real HTTP, SSE frames, validation errors, artifact persistence |
| Web | Vitest + Testing Library + jsdom | store history, API mocks, form rendering, inspector |
| E2E | Playwright + Chromium | full journeys against real API + Vite preview, deterministic simulator |

CI runs typecheck, unit/integration, build and E2E. Playwright traces and screenshots are uploaded on failure.

## 13. Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | API port |
| `HOST` | `127.0.0.1` | API bind address |
| `INFRA_DB_PATH` | `apps/api/data/infra.db` | SQLite path |
| `INFRA_ARTIFACT_DIR` | `apps/api/data/artifacts` | artifact output |
| `WEB_ORIGIN` | `http://localhost:5173` | CORS allow-list |
| `VITE_API_URL` | `http://localhost:3001` | web API base |
| `BASE_PATH` | `/` | marketing/docs base path |
| `SIMULATION_SEED` | instance id | deterministic ops fixture |

## 14. Performance targets

- API graph read < 20 ms locally; save < 30 ms.
- Simulate 50 nodes < 300 ms; compile < 1 s.
- Canvas interaction 60 fps for 100 nodes with memoized nodes.
- SSE overhead < 2 KB/s per instance.
- Initial web bundle split by route; React Flow loaded only on the builder route.

## 15. Failure handling

- API errors never leak stack traces in production; errors are logged with request id.
- Plugin failures degrade to diagnostics, not 500s.
- Database unavailable → health endpoint reports `degraded`; UI shows a retry banner.
- SSE disconnects → EventSource retries; UI shows “reconnecting” and keeps last snapshot.
- Live command failure → action result with stderr summary, activity entry, toast.
- Compile fatal error → diagnostics in UI, no partial artifacts persisted as success.

## 16. Future technical work

- External plugin loader with signature/permission model.
- Postgres adapter and optimistic concurrency for teams.
- WebSocket/CRDT collaboration.
- Background job queue for backups/audits and long-running actions.
- Artifact diff, drift remediation plans and Git export integration.
- OpenTelemetry traces and structured logs.
