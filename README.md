# Infra Builder

**Design infrastructure visually. Simulate it. Compile it. Operate it. Audit it.**

[![CI](https://github.com/403access/infra-builder/actions/workflows/ci.yml/badge.svg)](https://github.com/403access/infra-builder/actions/workflows/ci.yml)
[![Deploy Pages](https://github.com/403access/infra-builder/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/403access/infra-builder/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e.svg)](LICENSE)
[![Bun](https://img.shields.io/badge/runtime-Bun-f472b6.svg)](https://bun.sh)

Infra Builder is an open-source, plugin-driven workspace for building and managing infrastructure. Drag services, databases, proxies, backups and networks onto an infinite canvas; catch mistakes with simulation; compile reviewable artifacts (Docker Compose first); then observe and administer running instances — health, logs and guarded actions — from the same workspace.

**Marketing:** https://403access.github.io/infra-builder/  
**Docs:** https://403access.github.io/infra-builder/docs/

## Highlights

- **Visual canvas** — zoom, pan, minimap, drag & drop, typed handles, undo/redo.
- **Plugin-first** — components, compilers, simulators, collectors, actions and audit rules are all plugins.
- **Simulate before deploy** — port conflicts, cycles, missing backups, security smells, resource envelope and readiness score.
- **Compile real artifacts** — Docker Compose, nginx, Loki, `.env`, rsync/restic scripts, systemd timers and a generated runbook.
- **Operate** — instances with SSE health and logs, container actions, confirmations and an activity trail.
- **Protect** — rsync and restic policies with retention and restore drills.
- **Audit** — users, groups, file permissions, SSH keys, Docker socket and 30+ plugin rules with remediation.
- **Discover & diff** — read-only SSH discovery of Docker hosts compared with the canvas: missing, undeclared, image, state, port, network and volume drift.
- **Local-first** — Bun + SQLite, no external database or SaaS dependency.
- **Tested** — engine, plugin, database, HTTP, web and Playwright end-to-end suites.

## Stack

Bun · TypeScript · React · TanStack Query · Zustand · React Flow · Drizzle ORM · SQLite · Tailwind CSS · shadcn-style UI · Docusaurus · Playwright.

## Monorepo

```text
apps/
  api          Bun HTTP API, SSE realtime, runners, compile/audit orchestration
  web          Visual builder + operations console (Vite + React)
  marketing    Static marketing site
  docs         Docusaurus documentation
  e2e          Playwright end-to-end tests
packages/
  core         Domain model, plugin SDK, compiler, simulator, audit engine
  db           Drizzle schema, migrations, seed
  api-client   Typed API client
  ui           Shared shadcn-style primitives + Tailwind preset
  plugins/
    docker-compose   Compose/nginx/Postgres/Redis/Loki
    backup           rsync + restic
    system-info      users, permissions, Docker
    audit            cross-cutting rules
docs/          Canonical documentation (consumed by Docusaurus)
scripts/       build-site, preview, typecheck, lint, PR automation
```

## Quick start

Requires [Bun](https://bun.sh) 1.2+ and Git.

```bash
git clone https://github.com/403access/infra-builder.git
cd infra-builder
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

| Process | URL |
| --- | --- |
| Builder & operations console | http://localhost:5173 |
| API | http://localhost:3001 |
| Marketing (optional) | `bun run dev:marketing` → http://localhost:5174 |
| Docs (optional) | `bun run dev:docs` → http://localhost:3000/docs/ |

Two workspaces are seeded. **Acme Commerce Platform** is the production-style demo: nginx, API, worker, Postgres, Redis, Loki, rsync and restic. Simulate it (90% readiness), compile ten artifacts, then open the seeded instances or run an audit. **IT Works - Dev Infrastructure** models the real single-server development platform (Coolify, Gitea, Uptime Kuma, Portainer, Verdaccio, infra diagram and nightly backups) from the IT Works infra runbook.

## Tests

```bash
bun run test:unit   # core, plugins, DB, API and web unit/integration
bun run test:e2e    # Playwright: builder, operations, audits, backups, marketing, docs
bun run typecheck   # all workspaces
bun run lint
```

CI runs typecheck, unit tests, builds and E2E; Playwright traces and screenshots are uploaded on failure.

## Build & deploy

```bash
bun run build:web
bun run build:marketing
bun run build:docs
BASE_PATH=/infra-builder/ bun run build:site   # combined Pages output in site/
bun run preview                                # serve site/ locally
```

GitHub Actions deploys marketing + docs to Pages on `main`. The builder/API run locally or on a server; see the [deployment guide](docs/deployment.md).

## Documentation

Start with:

- [Introduction](docs/introduction.md)
- [Project definition](docs/project-definition.md)
- [High-level roadmap](docs/roadmap.md) and phase roadmaps
- [Product specification](docs/product-specification.md)
- [Technical specification](docs/technical-specification.md)
- [Plugin SDK](docs/plugin-sdk.md)
- [API reference](docs/api-reference.md)
- [Testing](docs/testing.md)
- [Deployment](docs/deployment.md)

## How delivery works

Six roadmap phases, each delivered on its own branch behind a pull request, with atomic commits per sub-item:

| Phase | Scope | PR |
| --- | --- | --- |
| 1 | Foundation, plugin SDK, DB, specs | [#1](https://github.com/403access/infra-builder/pull/1) |
| 2 | Visual builder, Docker Compose | [#2](https://github.com/403access/infra-builder/pull/2) |
| 3 | Operations console, realtime | [#3](https://github.com/403access/infra-builder/pull/3) |
| 4 | Backups, system info, audits | [#4](https://github.com/403access/infra-builder/pull/4) |
| 5 | Marketing, docs, release | [#5](https://github.com/403access/infra-builder/pull/5) |
| 6 | Discovery & drift | [#7](https://github.com/403access/infra-builder/pull/7) |

`bun run pr:create` / `pr:merge` automate PRs using your stored GitHub credentials.

## Security

Local-first by default. The v1 API has no multi-user authentication — do not expose it without an authenticating proxy. Live instance mode executes argument-array Docker commands over SSH and requires explicit per-instance opt-in. See the [technical specification](docs/technical-specification.md) and [deployment guide](docs/deployment.md).

## License

MIT — see [LICENSE](LICENSE).
