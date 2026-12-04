---
sidebar_position: 2
---

# Phase 2 Roadmap — Visual Builder & Docker Compose

**Branch:** `feat/02-builder` · **Status:** ✅ Complete

## Goal

Deliver the core product loop: drag components onto a zoomable canvas, configure them, simulate the topology and compile a production-ready Docker Compose bundle.

## Sub-roadmap

| # | Item | Deliverable | Tests | Status |
| --- | --- | --- | --- | --- |
| 2.1 | Docker Compose plugin | Service, network, volume, nginx, Postgres, Redis, Loki component schemas | unit | ✅ |
| 2.2 | Compose compiler | Services, ports, env, volumes, networks, healthchecks, deploy replicas | unit | ✅ |
| 2.3 | Supporting artifacts | nginx.conf, `.env`, generated README | unit | ✅ |
| 2.4 | Compose simulator | Ports, endpoints, memory, backup coverage, best-practice checks | unit | ✅ |
| 2.5 | Shared UI package | Button, input, card, badge, dialog, tabs, select, tooltip, switch | component | ✅ |
| 2.6 | Web shell | Router, app layout, sidebar, top bar, toasts, empty states | component | ✅ |
| 2.7 | Project management | List, create, edit, delete projects via TanStack Query | API + E2E | ✅ |
| 2.8 | Canvas | React Flow, zoom/pan, minimap, controls, background, custom nodes | E2E | ✅ |
| 2.9 | Palette | Category-grouped sidebar, search, drag & drop, click-to-add | E2E | ✅ |
| 2.10 | Canvas store | Zustand nodes/edges, select, update, delete, undo/redo, dirty state | unit | ✅ |
| 2.11 | Inspector | Schema-driven property forms, label/notes, plugin metadata | component | ✅ |
| 2.12 | Graph persistence | Save/autosave, optimistic updates, revision on save | API | ✅ |
| 2.13 | Simulation UX | Run simulation, timeline, diagnostics, readiness gauge | E2E | ✅ |
| 2.14 | Compile UX | Compile, artifact tree, file viewer, copy/download, history | E2E | ✅ |

## Component catalogue (v1)

| Component | Category | Purpose |
| --- | --- | --- |
| `docker.service` | app | Generic containerized service |
| `docker.network` | network | Compose network |
| `docker.volume` | storage | Named volume |
| `proxy.nginx` | proxy | TLS-terminating reverse proxy |
| `database.postgres` | database | PostgreSQL with volume and health check |
| `database.redis` | database | Redis cache with maxmemory policy |
| `logging.loki` | logging | Loki log aggregation |

## Canvas interaction requirements

- Drag from palette to canvas creates a node at the drop position with defaults.
- Click a palette tile adds the node near the viewport centre.
- Mouse wheel + pinch zoom; drag background to pan; minimap navigation.
- Selecting a node opens the inspector; multi-select shows a summary.
- Delete/Backspace removes selected nodes and their edges.
- `Ctrl/Cmd+Z` undo, `Ctrl/Cmd+Shift+Z` redo (bounded to 50 steps).
- Edges connect handles; edge kind is inferred from the target/source category (dependency, volume, backup, traffic).
- Unsaved indicator in the toolbar; autosave after 1.2 s of inactivity.
- Layout persists viewport zoom/position.

## Compile contract

```text
<project-slug>/
  docker-compose.yml
  .env
  nginx/nginx.conf          (when a proxy exists)
  README.md
  COMPILE-MANIFEST.json
```

- Deterministic ordering by service name.
- Secrets rendered as `${VAR}` in Compose and emitted to `.env` with a warning comment.
- Image tags preserved; no implicit `:latest` silently added.
- Health checks emitted for Postgres, Redis, nginx and services that define one.
- Generated README lists services, ports, volumes and start commands.

## API endpoints introduced

- `GET/POST /api/projects`, `GET/PATCH/DELETE /api/projects/:id`
- `GET/PUT /api/projects/:id/graph`
- `POST /api/projects/:id/simulate`
- `POST /api/projects/:id/compile`, `GET /api/projects/:id/compilations`

## Exit criteria

- [x] Empty canvas renders with palette, canvas and inspector.
- [x] Drag & drop creates a typed node with defaults.
- [x] Inspector edits persist to graph state and API.
- [x] Simulation reports port conflicts and readiness.
- [x] Compile produces a valid Compose file and supporting artifacts.
- [x] E2E covers create → design → connect → simulate → compile.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| React Flow re-renders on every property edit | Selector-based Zustand store, memoized nodes |
| Autosave storms | Debounce, dirty check, single in-flight mutation |
| Generated YAML invalid | Compile against `yaml` parser in tests; golden-file assertions |
| Unsafe property interpolation | Quote YAML scalars, validate paths, env escaping |
