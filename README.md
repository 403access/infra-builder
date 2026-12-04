# Infra Builder

**Design infrastructure visually. Simulate it. Compile it. Operate it. Audit it.**

Infra Builder is an open-source, plugin-driven platform for building and managing infrastructure. Drag services, backups, proxies and networks onto an infinite canvas, simulate the result, compile production-ready configuration (Docker Compose first), then observe and administer running instances — health, logs and actions — from the same workspace.

## Highlights

- **Visual canvas builder** — zoom, pan, minimap and snap-to-grid powered by React Flow.
- **Plugin-first architecture** — every component, compiler, simulator, backup provider, collector and audit rule is a plugin.
- **Simulate before you deploy** — port conflicts, cycles, missing dependencies, security smells and resource estimates.
- **Compile real artifacts** — Docker Compose files, nginx configs, `.env` files, backup scripts and systemd timers.
- **Operate running systems** — instance health, streamed logs and administrative actions (simulated or live over SSH/Docker).
- **Audits with findings and scores** — system information collectors for users, file permissions, Docker access and more.
- **Backups as first-class citizens** — rsync and restic plugins with schedules, retention and restore guidance.
- **Documentation and marketing sites** — Docusaurus docs and a static marketing site, both deployed via GitHub Pages.

## Tech stack

Bun · TypeScript · React · TanStack Query · Zustand · React Flow · Drizzle ORM · SQLite · Tailwind CSS · shadcn-style UI · Docusaurus · Playwright.

## Monorepo layout

```
apps/
  api        Bun HTTP API, WebSocket/SSE realtime, compile & audit orchestration
  web        Visual builder + operations console (Vite + React)
  marketing  Static marketing site
  docs       Docusaurus documentation
  e2e        Playwright end-to-end tests
packages/
  core       Domain model, plugin SDK, compiler, simulator, audit engine
  db         Drizzle ORM schema, migrations and seed data
  api-client Typed API client shared by the web app and tests
  ui         Shared shadcn-style component library
  plugins/
    docker-compose  Docker Compose components & compiler
    backup          rsync + restic backup components & compiler
    system-info     System/user/permission/Docker collectors & audits
    audit           Cross-cutting infrastructure audit rules
```

## Quick start

```bash
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

- Web app: http://localhost:5173
- API: http://localhost:3001
- Docs: `bun run dev:docs`
- Marketing: `bun run dev:marketing`

## Tests

```bash
bun run test:unit   # package, API and web unit/integration tests
bun run test:e2e    # Playwright end-to-end tests
```

## Documentation

Start with the [project definition](apps/docs/docs/project-definition.md), the [high-level roadmap](apps/docs/docs/roadmap.md), the [technical specification](apps/docs/docs/technical-specification.md) and the [product specification](apps/docs/docs/product-specification.md).

## License

MIT
