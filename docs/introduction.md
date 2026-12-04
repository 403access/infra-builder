---
slug: /
sidebar_position: 1
title: Introduction
---

# Infra Builder

**Design infrastructure on a canvas. Simulate it. Compile it. Operate it. Audit it.**

Infra Builder is an open-source, plugin-driven workspace for building and managing infrastructure. Drag services, databases, proxies, backups and networks onto an infinite canvas; catch mistakes with simulation; compile reviewable artifacts (Docker Compose first); then observe and administer running instances from the same workspace.

```mermaid
flowchart LR
  D[Design on canvas] --> S[Simulate]
  S --> C[Compile artifacts]
  C --> O[Operate instances]
  O --> A[Audit & improve]
  A --> D
```

## Why

Infrastructure-as-code is powerful but hostile to newcomers: YAML indentation, implicit networking, hidden defaults and copy-pasted backup scripts. Infra Builder keeps the rigor of code and adds a safe, discoverable design surface.

- **Visual** — zoom, pan, minimap, drag & drop, schema-driven inspector.
- **Safe** — simulation explains ports, resources, security smells and backup gaps before deployment.
- **Reviewable** — generated files are plain text and deterministic.
- **Operable** — realtime health, logs and guarded actions, simulated by default.
- **Protective** — rsync/restic policies with schedules, retention and restore drills.
- **Auditable** — system users, permissions, Docker posture and plugin rules with scores.
- **Extensible** — every capability is contributed by a plugin.

## Quick start

Requirements: [Bun](https://bun.sh) 1.2+ and Git.

```bash
git clone https://github.com/403access/infra-builder.git
cd infra-builder
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

| Service | URL |
| --- | --- |
| Builder & operations console | http://localhost:5173 |
| API | http://localhost:3001 |
| Documentation | `bun run dev:docs` → http://localhost:3000/docs/ |
| Marketing site | `bun run dev:marketing` → http://localhost:5174 |

Two demo workspaces are seeded. **Acme Commerce Platform** includes nginx, an API, a worker, PostgreSQL, Redis, Loki, rsync and restic; it compiles to a complete Compose bundle without configuration. **IT Works - Dev Infrastructure** models a single Ubuntu development server running Coolify, Gitea, Uptime Kuma, Portainer, Verdaccio, the infrastructure diagram and nightly backups, with its networks, storage and known operational gaps.

## The loop

1. **Create a project** and pick an environment.
2. **Drag components** from the category-grouped palette.
3. **Connect** traffic, dependencies, volumes and backup targets.
4. **Simulate** to get a readiness score, diagnostics and a timeline.
5. **Compile** and inspect `docker-compose.yml`, nginx/Loki config, `.env`, backup scripts and systemd timers.
6. **Register an instance** and watch SSE health/logs; run guarded actions.
7. **Discover** the deployed host over SSH and diff containers, images, ports, networks and volumes against the canvas.
8. **Audit** project topology and system facts; fix findings with remediation hints.

## Architecture

```mermaid
flowchart TB
  Web[React canvas + ops console] -->|REST| API[Bun API]
  Web -->|SSE| API
  API --> Core[Plugin SDK · compiler · simulator · audit]
  API --> DB[(SQLite · Drizzle)]
  Core --> Compose[docker-compose plugin]
  Core --> Backup[backup plugin]
  Core --> System[system-info plugin]
  Core --> Audit[audit plugin]
```

- `packages/core` is dependency-free and testable anywhere.
- Plugins contribute components, compilers, simulators, audit rules, collectors and actions.
- The browser never executes plugin code; it consumes manifests and schemas.

## Technology

Bun · TypeScript · React · TanStack Query · Zustand · React Flow · Drizzle ORM · SQLite · Tailwind CSS · shadcn-style primitives · Docusaurus · Playwright.

## Continue reading

- [Project definition](./project-definition.md) — vision, personas, scope and decisions.
- [Roadmap](./roadmap.md) — six delivered phases and future work.
- [Product specification](./product-specification.md) — requirements, screens and acceptance criteria.
- [Technical specification](./technical-specification.md) — architecture, APIs, data model and security.
- [Plugin SDK](./plugin-sdk.md) — extend every part of the platform.
- [API reference](./api-reference.md) — REST and SSE contracts.
- [Testing](./testing.md) — how the project proves it works.
- [Deployment](./deployment.md) — local, CI and GitHub Pages.

## License

MIT. Source at [github.com/403access/infra-builder](https://github.com/403access/infra-builder).
