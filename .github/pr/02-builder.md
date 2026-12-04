## Phase 2 — Visual Builder & Docker Compose

Delivers the core product loop: design on a canvas, validate with simulation and compile a Docker Compose bundle.

### Sub-roadmap

- [x] 2.1 Docker Compose plugin components (service, network, volume, nginx, Postgres, Redis, Loki)
- [x] 2.2 Compose compiler (services, ports, env, volumes, networks, healthchecks, replicas, limits)
- [x] 2.3 Supporting artifacts (nginx.conf, Loki config, `.env`, README, manifest)
- [x] 2.4 Compose simulator (ports, endpoints, resource envelope, security/best-practice checks)
- [x] 2.5 Shared UI package (button, input, card, badge, dialog, tabs, switch, progress, empty state)
- [x] 2.6 Web shell (rail navigation, headers, toasts, responsive layout)
- [x] 2.7 Project management (list, create, delete, environments)
- [x] 2.8 Canvas (React Flow, zoom/pan, minimap, controls, custom nodes, edge kinds)
- [x] 2.9 Palette (categories, search, drag & drop, click-to-add)
- [x] 2.10 Zustand canvas store (selection, history, undo/redo, dirty state)
- [x] 2.11 Inspector (schema-driven forms, groups, diagnostics, edge details)
- [x] 2.12 Graph persistence (save, autosave, revisions, viewport)
- [x] 2.13 Simulation UX (readiness, diagnostics, timeline, ports)
- [x] 2.14 Compile UX (artifact tree, file viewer, copy/download, history API)

### Test evidence

```
$ bun run test:unit
49 package/API tests passed
13 web tests passed

$ bun run typecheck
Typecheck passed for 8 workspaces.

$ bun run test:e2e
1 passed — creates a project, designs on the canvas, drags PostgreSQL,
connects nginx to the service, simulates (90% readiness), compiles,
inspects docker-compose.yml + nginx.conf, reloads and verifies persistence.
```

### Notable fixes found by E2E

- Bound the global `fetch` in the API client (browser “Illegal invocation”).
- Imported React Flow styles and preserved measured node dimensions so nodes render.
- Fixed `Button asChild` to satisfy Radix `Slot`’s single-child requirement.
- Weak-password checks no longer flag strong passwords containing the word “password”.
- Minimap is hidden on narrow canvases to avoid covering handles.

### Follow-ups

- Operations console (phase 3), backups/audits (phase 4), marketing/docs (phase 5).
- E2E runs in CI from phase 5 along with Pages deployment.
