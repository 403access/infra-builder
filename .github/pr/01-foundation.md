## Phase 1 — Foundation & Plugin Platform

Delivers the typed foundation for the entire product: monorepo, domain model, plugin SDK/registry, compile/simulate/audit engines, SQLite persistence, seed workspace, API skeleton and the project documentation set.

### Sub-roadmap

- [x] 1.1 Monorepo bootstrap (Bun workspaces, strict TS, automation scripts)
- [x] 1.2 Domain model
- [x] 1.3 Plugin contracts (components, compiler, simulator, audit, collector, action)
- [x] 1.4 Graph utilities
- [x] 1.5 Validation (required fields, ports, handles, cycles, duplicates)
- [x] 1.6 Plugin registry with collision detection
- [x] 1.7 Compiler pipeline with path safety and isolation
- [x] 1.8 Simulation engine (ports, resources, backup coverage, readiness)
- [x] 1.9 Audit engine (score, dedupe, failure isolation)
- [x] 1.10 Drizzle schema + idempotent migrations
- [x] 1.11 Demo seed data
- [x] 1.12 API skeleton (health, plugins, audit rules, CORS)
- [x] 1.13 Documentation (definition, roadmap, phase roadmaps, specs)

### Test evidence

```
$ bun test packages apps/api
29 pass
0 fail
73 expect() calls
Ran 29 tests across 3 files.

$ bunx tsc --noEmit
(no output)
```

### Notes

- `packages/core` has zero runtime dependencies and is fully testable in isolation.
- Plugin failures degrade to diagnostics/findings; they never crash a request.
- Generated artifact paths are sanitized and duplicate paths rejected.
- SQLite schema uses WAL, foreign keys and cascade deletes; seed is idempotent.

### Follow-ups

- Plugin packages and API domains arrive in phases 2–4.
- Web unit tests and Playwright E2E arrive with their features.
