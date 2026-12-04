---
sidebar_position: 9
title: Testing
---

# Testing

The project treats tests as part of the definition of done. Engine changes require unit tests, API changes require HTTP tests, and user journeys require Playwright coverage.

## Commands

```bash
bun run test:unit     # packages, API integration and web unit tests
bun run test:e2e      # Playwright (starts API + web)
bun run test          # both
bun run typecheck     # every workspace
bun run lint          # repository guard rails
```

| Command | Scope |
| --- | --- |
| `bun test packages apps/api` | Core, plugins, DB, API |
| `bun run --cwd apps/web test` | Vitest + Testing Library |
| `bun run --cwd apps/e2e test` | Playwright Chromium |
| `bun run --cwd apps/e2e test -- --ui` | Interactive Playwright UI |

## Layers

### Core (`packages/core/tests`)

Fake plugins exercise the registry, compiler, simulator and audit engine.

- duplicate plugin ids, component types, rule ids
- required properties, ports, duplicate labels, handles, dangling edges
- dependency cycles and topological order
- host port conflicts across plugins
- path traversal and duplicate artifact rejection
- compiler plugin isolation
- readiness, resources and cost
- audit scoring, dedupe, rule failure isolation
- configured-service derivation, Compose name normalisation, drift classification and scoring

### Plugins

- **docker-compose** — generated YAML, nginx config, env indirection, secret leakage, simulator warnings, every audit rule.
- **backup** — rsync/restic scripts, systemd timers, cron fallbacks, raw-password rejection, retention and offsite rules.
- **system-info** — simulated fixtures, injected command outputs, permission classification, root/docker/SSH findings.
- **audit** — backup coverage, offsite, orphan, logging and redundancy rules.

Plugin tests use only `bun:test` and `@infra-builder/core`; no server or database is required.

### Database (`packages/db/tests`)

- idempotent migrations on `:memory:`
- project/graph CRUD
- cascade deletes
- seed idempotency and content
- file database reopen

### API (`apps/api/tests`)

Tests call the real request handler with an in-memory SQLite database and a temporary artifact directory. No network port is required except where SSE is read from the response stream.

Covered:

- health, plugin catalogue, CORS, 404 envelope
- project lifecycle, validation errors
- graph save/revision versions, autosave persistence
- simulation, compilation, artifact writing and failure handling
- instance CRUD, SSE health frames, guarded actions, activity
- simulated and SSH runners, docker `ps` parsing, exec timeouts
- system information collectors and audit runs with facts
- backup providers, policies, run history
- discovery: Docker output parsing, SSH command shape, persisted simulated reports, target validation
- seeded demo simulation/compilation with all plugins

### Web (`apps/web/src/test`)

- Zustand builder history, labels, property updates, edge inference, deletion
- ops store history caps, log buffers, pause/connection state
- Inspector schema rendering, editing, diagnostics, removal
- Log terminal filtering and pause badge
- formatting helpers

### E2E (`apps/e2e/tests`)

Playwright starts the API with a persistent E2E database and the Vite dev server. Workers = 1 for determinism.

| Spec | Journey |
| --- | --- |
| `builder.spec.ts` | create project → click/drag components → connect handles → edit → simulate → compile → inspect compose + nginx → reload persistence |
| `operations.spec.ts` | register instance → SSE health → SSE logs → container restart → confirmed stop → activity |
| `audits.spec.ts` | run audit with system facts → severity filters → history |
| `backups.spec.ts` | providers + policies → run backup → history |
| `drift.spec.ts` | seeded instance → run discovery → score/differences; builder Discover dialog pre-fills the server |
| `marketing.spec.ts` | landing page content and docs links |
| `docs.spec.ts` | docs render with navigation |

Failure artifacts (screenshot, video, trace) are written to `apps/e2e/test-results/` and uploaded by CI.

## Test data

- Unit/API tests use isolated in-memory databases.
- E2E uses `apps/api/data/e2e.db`; tests create uniquely named projects/instances and tolerate existing demo data.
- The seed workspace is deterministic and includes two backup policies, three instances, an audit and backup history.
- Simulated telemetry is seeded by instance id and time bucket.

## Writing tests

1. Test behaviour and contracts, not implementation details.
2. Prefer real modules over mocks; inject only process boundaries (fetch, exec, time).
3. Every bug fix adds a regression test.
4. Assert generated file contents for secrets: raw values must not appear in Compose or scripts.
5. For UI, query by role/label; test user-visible outcomes.
6. Keep E2E journeys short and independent; reset through unique names, not destructive cleanup.

## CI

`ci.yml` runs:

1. `bun install --frozen-lockfile`
2. `bun run typecheck`
3. `bun run test:unit`
4. `bun run build` (web, marketing, docs)
5. Playwright Chromium E2E

`deploy-pages.yml` builds marketing + docs into `site/` and deploys to GitHub Pages on `main`.

## Known gaps

- No coverage threshold yet; coverage is tracked as a future improvement.
- Live SSH paths are tested with a fake executor, not against a real host.
- Visual regression testing is not implemented.
- Accessibility is manually reviewed; automated axe checks are backlog.
