---
sidebar_position: 2
---

# High-Level Roadmap

The roadmap is organized into six high-level items. Each item is delivered on its own branch behind a pull request, and each sub-item is an atomic commit. Every phase ends with green unit, integration and (where relevant) end-to-end tests.

```mermaid
flowchart LR
  A[1. Foundation<br/>& Plugin Platform] --> B[2. Visual Builder<br/>& Docker Compose]
  B --> C[3. Operations Console<br/>& Realtime]
  C --> D[4. Backups, System Info<br/>& Audits]
  D --> E[5. Marketing, Docs<br/>& Release]
  E --> F[6. Discovery<br/>& Drift]
```

## Status overview

| # | High-level item | Status | PR | Sub-roadmap |
| --- | --- | --- | --- | --- |
| 1 | Foundation & Plugin Platform | ✅ Complete | [#1](https://github.com/403access/infra-builder/pull/1) | [Roadmap](./roadmaps/01-foundation.md) |
| 2 | Visual Builder & Docker Compose | ✅ Complete | [#2](https://github.com/403access/infra-builder/pull/2) | [Roadmap](./roadmaps/02-builder-docker-compose.md) |
| 3 | Operations Console & Realtime | ✅ Complete | [#3](https://github.com/403access/infra-builder/pull/3) | [Roadmap](./roadmaps/03-operations-console.md) |
| 4 | Backups, System Info & Audits | ✅ Complete | [#4](https://github.com/403access/infra-builder/pull/4) | [Roadmap](./roadmaps/04-backup-audit.md) |
| 5 | Marketing, Documentation & Release | ✅ Complete | [#5](https://github.com/403access/infra-builder/pull/5) | [Roadmap](./roadmaps/05-marketing-docs-release.md) |
| 6 | Discovery & Drift | ✅ Complete | [#7](https://github.com/403access/infra-builder/pull/7) | [Roadmap](./roadmaps/06-discovery-drift.md) |

_Pull request numbers are filled in during delivery. The canonical history is in Git._

## Phase 1 — Foundation & Plugin Platform

**Goal:** a typed, testable core that everything else plugs into.

- Bun workspace monorepo, TypeScript strict mode, shared scripts.
- Domain model: graphs, nodes, edges, components, diagnostics, artifacts.
- Plugin SDK: manifests, components, compiler/simulator/audit/collector/action contracts, registry.
- Compiler pipeline with path safety, duplicate detection and plugin isolation.
- Simulation engine: structural validation, port conflicts, resources, readiness score.
- Audit engine: rules, severity weighting, score, dedupe, failure isolation.
- SQLite schema via Drizzle: projects, graphs, revisions, plugins, instances, activity, audit runs/findings, backup runs, compilations.
- Seed data for a realistic commerce platform.
- API skeleton with health and plugin listing.
- Project definition, roadmap, specs, CI.

**Exit criteria:** core, database and API tests pass; a fake plugin can compile, simulate and audit through the registry.

## Phase 2 — Visual Builder & Docker Compose

**Goal:** go from empty canvas to a compiled, simulated Compose stack.

- Docker Compose plugin: service, network, volume, nginx, Postgres, Redis, Loki components.
- Compose compiler: `docker-compose.yml`, nginx config, `.env`, generated README.
- Compose simulator: ports, resource estimates, backup coverage, best-practice diagnostics.
- Web app shell, design system, project list and project creation.
- Canvas: React Flow with zoom/pan, minimap, controls, custom nodes, drag & drop palette.
- Inspector: schema-driven forms for every plugin component; label/notes editing.
- Zustand canvas store with undo/redo and dirty tracking.
- API: projects CRUD, graph persistence, simulation and compilation endpoints.
- Autosave and explicit save; compiled artifact viewer.

**Exit criteria:** E2E user can create a project, drag three components, connect them, simulate, compile and see the Compose file.

## Phase 3 — Operations Console & Realtime

**Goal:** operate a system after the design exists.

- Instance model and CRUD; simulated and live modes.
- Simulated runner: deterministic health, container inventory and log stream.
- Live runner abstraction over SSH + Docker CLI (guarded, explicit opt-in).
- Realtime: SSE streams for health and logs, recent activity feed.
- Operations UI: instance cards, health chart, container list, log terminal, filters.
- Administrative actions: start, stop, restart, pull, execute with confirmation for dangerous actions.
- Action audit trail persisted to SQLite.
- System information endpoint wired into the instance detail.

**Exit criteria:** E2E user can open an instance, see live-updating health/logs and perform a restart with visible confirmation and history.

## Phase 4 — Backups, System Information & Audits

**Goal:** protect the stack and prove its posture.

- Backup plugin: rsync and restic components, cron schedules, retention, scripts, systemd timers, restore runbook.
- Backup API: list providers, run backup (simulated/live), history, stats.
- System information collector: OS, users, groups, file permissions, SSH key permissions, Docker socket/group, disk usage.
- Audit plugin: cross-cutting rules (no backup, single replica, orphaned components, missing proxy, etc.).
- Docker Compose security rules: weak passwords, latest tags, exposed databases, privileged mode, missing health checks/resource limits, host network.
- Audit API + UI with score, filters by severity/category, remediation and evidence.
- Audit history persisted with findings.

**Exit criteria:** E2E user runs an audit, sees a score and findings, and runs an rsync backup that appears in history.

## Phase 5 — Marketing, Documentation & Release

**Goal:** ship it publicly with first-class docs.

- Marketing site using the shared design system, deployed to GitHub Pages.
- Docusaurus documentation site at `/docs`, deployed alongside marketing.
- Documentation: definition, roadmap, per-phase roadmaps, product spec, technical spec, plugin SDK, API reference, testing and deployment guides.
- Full Playwright suite in CI, screenshots on failure.
- GitHub Actions: test, typecheck, build, deploy Pages.
- PR automation helper, issue templates, contributing guide, license.
- Repository polish: README, badges, screenshots.

**Exit criteria:** `main` is green in CI; Pages deployment serves marketing and docs; all roadmap docs reflect shipped reality.

## Phase 6 — Discovery & Drift

**Goal:** prove that what is deployed matches what was designed.

- Read-only discovery of a Docker host over SSH (`docker ps`, `docker network ls`, `docker volume ls`).
- Connect from the builder without pre-registering an instance, or run discovery from an existing instance.
- Match containers to Compose services via `com.docker.compose.*` labels with name-prefix fallbacks.
- Diff inventory: missing services, undeclared containers, image tag/repository drift, unexpected state, published-port drift, and missing networks/volumes.
- Weighted drift score, severity-ranked changes, configured-versus-observed evidence and remediation hints.
- Persist discovery reports per project and instance; browse report history in the UI.
- Deterministic simulated discovery so the IT Works demo works offline.

**Exit criteria:** a user can point the builder at `172.18.52.11`, see the actual containers and a reviewable diff, and re-run discovery to track changes over time.

## Delivery rules

1. One branch per high-level item: `feat/01-foundation`, `feat/02-builder`, …
2. One commit per sub-roadmap item, conventional commit messages.
3. A pull request per high-level item containing the sub-roadmap checklist and test evidence.
4. Merge only when unit, integration and E2E suites are green.
5. Documentation updates land in the phase that changes behaviour.

## Future roadmap (post-v1)

- Kubernetes and Terraform compiler plugins.
- Multi-user auth, RBAC and team workspaces.
- Blueprint import/export and a plugin marketplace.
- Drift remediation: generate a plan from the diff and apply it through the guarded runner.
- Restore verification automation (restic `check` + sample restore).
- Collaboration (CRDT) and comment threads on the canvas.
- Cloud cost provider plugins and budget alerts.
