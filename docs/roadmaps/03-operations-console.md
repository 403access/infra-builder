---
sidebar_position: 3
---

# Phase 3 Roadmap — Operations Console & Realtime

**Branch:** `feat/03-operations` · **Status:** ✅ Complete

## Goal

Turn Infra Builder from a design tool into an operations console: register targets, watch health and logs in real time and run guarded administrative actions.

## Sub-roadmap

| # | Item | Deliverable | Tests | Status |
| --- | --- | --- | --- | --- |
| 3.1 | Instance schema and API | CRUD, project association, simulated/live mode | integration | ✅ |
| 3.2 | Runner abstraction | `Runner` interface with simulated and live implementations | unit | ✅ |
| 3.3 | Simulated runner | Deterministic health, container inventory, log generation | unit | ✅ |
| 3.4 | Live runner | SSH + Docker CLI adapter, strict opt-in, timeouts | unit (fake exec) | ✅ |
| 3.5 | Health endpoint | Snapshot: status, CPU, memory, containers, uptime | integration | ✅ |
| 3.6 | Realtime health SSE | Push health every 3 s, heartbeat, clean close | integration | ✅ |
| 3.7 | Realtime logs SSE | Recent log history then streaming lines, filters | integration | ✅ |
| 3.8 | Action API | start/stop/restart/pull/exec, validation, audit trail | integration | ✅ |
| 3.9 | Activity feed | Persisted events, instance filter, recent list | integration | ✅ |
| 3.10 | Instances UI | Cards, status/health, mode badges, create dialog | E2E | ✅ |
| 3.11 | Instance detail | Health chart, containers table, log terminal, auto-scroll | E2E | ✅ |
| 3.12 | Admin actions UI | Dropdown per container, confirmation for dangerous actions | E2E | ✅ |
| 3.13 | System info panel | OS, user, Docker version, socket permissions | E2E | ✅ |

## Runner interface

```ts
interface Runner {
  snapshot(instance: InstanceTarget): Promise<HealthSnapshot>;
  containers(instance: InstanceTarget): Promise<ContainerInfo[]>;
  logs(instance: InstanceTarget, options): AsyncIterable<LogLine>;
  action(instance: InstanceTarget, action: ActionInput): Promise<ActionResult>;
  systemInfo?(instance: InstanceTarget): Promise<SystemFact[]>;
}
```

- **Simulated** is the default. It is deterministic per instance id and service set, so screenshots and tests are stable.
- **Live** requires `mode: live` and `connection.strategy: 'ssh'`; commands are built as argument arrays and executed without a shell. Every command has a timeout. Output is truncated to 256 KB.
- Actions are recorded before and after execution (`running` → `success|failed`) with the actor, action and output summary.

## Realtime design

| Stream | Endpoint | Cadence | Payload |
| --- | --- | --- | --- |
| Health | `GET /api/instances/:id/health/stream` | 3 s | `HealthSnapshot` |
| Logs | `GET /api/instances/:id/logs/stream` | 800 ms | `LogLine` |
| Activity | `GET /api/activity?instanceId=` | On demand + query invalidation | `ActivityEntry` |

SSE frames use `event: snapshot|health|log|heartbeat` and JSON data. The client uses `EventSource`, updates the Zustand ops store and invalidates TanStack Query caches after actions. On error the client retries with backoff and shows a connection badge.

## Operations UI requirements

- Instance list shows status (online/degraded/offline/unknown), health %, mode and last seen.
- Detail view: header with health gauge, CPU/memory sparkline, container table, log terminal.
- Logs support service filter, pause/resume, autoscroll, clear and download.
- Actions require an explicit menu selection; destructive actions (`stop`, `exec`) require confirmation.
- Every action produces a toast plus a new activity entry.
- System info groups facts by collector with status badges and permission hints.
- Empty/offline states explain what to do next.

## API endpoints introduced

- `GET/POST /api/instances`, `GET/PATCH/DELETE /api/instances/:id`
- `GET /api/instances/:id/health`
- `GET /api/instances/:id/health/stream`
- `GET /api/instances/:id/logs/stream?service=`
- `POST /api/instances/:id/actions`
- `GET /api/instances/:id/containers`
- `GET /api/instances/:id/system-info`
- `GET /api/activity`

## Exit criteria

- [x] Instances can be created in simulated and live mode.
- [x] SSE health updates arrive and are rendered without polling.
- [x] Logs stream, filter by service and pause/resume.
- [x] Restart action is persisted and reflected in activity.
- [x] Live runner refuses commands without explicit SSH configuration.
- [x] E2E covers ops journey.

## Security notes

- Live mode is never auto-enabled; it is a per-instance field and shown prominently in the UI.
- Command execution uses argument arrays (`ssh host docker restart <container>`), not shell interpolation.
- Container names are validated against `[a-zA-Z0-9][a-zA-Z0-9_.-]*`.
- Runner output is truncated; secrets are never echoed back.
- Future: signed action approvals and RBAC.
