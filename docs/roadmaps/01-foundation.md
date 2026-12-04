---
sidebar_position: 1
---

# Phase 1 Roadmap — Foundation & Plugin Platform

**Branch:** `feat/01-foundation` · **Status:** ✅ Complete

## Goal

Build the typed foundation that every later feature depends on: the domain model, plugin SDK, plugin registry, compile/simulate/audit engines, SQLite persistence and an API skeleton — all covered by tests.

## Sub-roadmap

| # | Item | Deliverable | Tests | Status |
| --- | --- | --- | --- | --- |
| 1.1 | Monorepo bootstrap | Bun workspaces, strict TS, shared scripts, git remote | `bun install` | ✅ |
| 1.2 | Domain model | `CanvasNode`, `CanvasEdge`, `ComponentDefinition`, diagnostics, artifacts | typecheck | ✅ |
| 1.3 | Plugin contracts | Manifest, components, compiler, simulator, audit rule, collector, action interfaces | typecheck | ✅ |
| 1.4 | Graph utilities | Defaults, node factory, resolve, slugify, path safety, stats | unit | ✅ |
| 1.5 | Validation | Required fields, duplicate ids/labels, handles, dangling edges, singleton, cycles | unit | ✅ |
| 1.6 | Plugin registry | Registration, collision detection, capability accessors | unit | ✅ |
| 1.7 | Compiler pipeline | Plugin isolation, path traversal guard, duplicate files, summary | unit | ✅ |
| 1.8 | Simulation engine | Plugin contributions, port conflicts, resources, cost, timeline, readiness | unit | ✅ |
| 1.9 | Audit engine | Rule execution, scoring, dedupe, rule failure isolation | unit | ✅ |
| 1.10 | Database schema | Drizzle SQLite schema + idempotent migrations | integration | ✅ |
| 1.11 | Seed data | Demo commerce project, instances, audits, backups, activity | integration | ✅ |
| 1.12 | API skeleton | `Bun.serve`, health, plugin listing, error envelope | integration | ✅ |
| 1.13 | Documentation | Definition, roadmap, technical/product specs, CI | docs build | ✅ |

## Key files

```
packages/core/src/types.ts        Plugin + domain contracts
packages/core/src/graph.ts        Resolution and graph utilities
packages/core/src/validation.ts   Structural validation
packages/core/src/compiler.ts     Compile orchestration
packages/core/src/simulator.ts    Simulation orchestration
packages/core/src/audit.ts        Audit engine
packages/core/src/registry.ts     Plugin host
packages/db/src/schema.ts         Drizzle schema
packages/db/src/migrate.ts        SQL migrations
packages/db/src/seed.ts           Demo workspace
apps/api/src/server.ts            HTTP server
```

## Design notes

- **Component types are namespaced** (`docker.service`, `backup.restic`) to make ownership and collision detection obvious.
- **Plugin isolation:** a throwing compiler or simulator becomes an error diagnostic, never a crashed request. A throwing audit rule becomes a low-severity finding.
- **File paths are sanitized** before artifacts reach disk, blocking `..`, absolute paths and NUL bytes.
- **Validation produces actionable diagnostics** with stable codes, optional node IDs and remediation hints, so the UI never has to guess.
- **Readiness is intentionally simple:** `100 − 25×errors − 5×warnings`, clamped, with the breakdown exposed in the timeline.

## Exit criteria

- [x] Registry rejects duplicate plugins, component types and audit rule ids.
- [x] Compiler rejects unsafe paths and duplicate artifacts.
- [x] Simulator detects port collisions across plugins.
- [x] Audit score and summary are deterministic.
- [x] Migrations are idempotent and cascade correctly.
- [x] Seed is idempotent.
- [x] All unit/integration tests green.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Plugin contracts too narrow | Capability-based optional surface; SDK docs; extension backlog |
| Over-coupling UI to plugins | Schema-driven components served as manifests; UI never imports plugin code |
| SQLite concurrency | WAL mode, single API process, short transactions |
| Premature abstraction | Only abstractions exercised by two concrete plugins (compose + backup) |
