---
sidebar_position: 8
title: API Reference
---

# API Reference

Base URL: `http://localhost:3001/api` (configurable with `PORT` / `HOST`).

All request and response bodies are JSON. Errors use a consistent envelope:

```json
{
  "error": {
    "code": "validation.invalid",
    "message": "Request validation failed.",
    "details": { "fieldErrors": { "name": ["String must contain at least 2 characters"] } }
  }
}
```

| Status | Meaning |
| --- | --- |
| 200 | Success |
| 201 | Created |
| 204 | No content |
| 400 | Validation / confirmation required |
| 404 | Unknown resource or route |
| 500 | Unexpected server error |

CORS allows the configured `WEB_ORIGIN` and `http://localhost:4173` (Playwright preview).

## Health & plugins

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | API status, DB status, plugin/component counts |
| GET | `/plugins` | Plugin listings + enabled state |
| PATCH | `/plugins/:id` | `{ enabled: boolean }` (restart required) |
| GET | `/audit-rules` | Audit rule catalogue |

```json
{ "status": "ok", "version": "0.1.0", "database": "ok", "plugins": 4, "components": 9 }
```

## Projects & graphs

| Method | Path | Body | Description |
| --- | --- | --- | --- |
| GET | `/projects` | — | Project summaries with node/edge/instance counts |
| POST | `/projects` | `{ name, description?, environment? }` | Create project + empty graph |
| GET | `/projects/:id` | — | Project, graph and revisions |
| PATCH | `/projects/:id` | partial project fields | Update metadata/settings |
| DELETE | `/projects/:id` | — | Delete project and dependent data |
| GET | `/projects/:id/revisions` | — | Latest 25 save revisions |
| PUT | `/projects/:id/graph` | `{ nodes, edges, viewport?, label? }` | Save graph, append revision |
| POST | `/projects/:id/simulate` | — | Run simulation |
| POST | `/projects/:id/compile` | — | Compile artifacts + persist |
| GET | `/projects/:id/compilations` | — | Compilation history (20) |
| GET | `/compilations/:id` | — | Full artifact bundle |

### Graph payload

```json
{
  "nodes": [
    {
      "id": "node_api",
      "type": "docker.service",
      "position": { "x": 380, "y": 140 },
      "data": { "label": "api", "properties": { "image": "ghcr.io/acme/api:1.4.2" } }
    }
  ],
  "edges": [{ "id": "e1", "source": "node_proxy", "target": "node_api", "kind": "traffic" }],
  "viewport": { "x": 40, "y": 20, "zoom": 0.8 }
}
```

Limits: 500 nodes, 1000 edges, label 120 chars, notes 4000 chars. Edge kind: `traffic | dependency | volume | backup`.

### Simulation response

```json
{
  "ok": true,
  "diagnostics": [{ "severity": "warning", "code": "compose.no-healthcheck", "message": "…", "nodeId": "…" }],
  "ports": [{ "nodeId": "node_api", "port": 8080, "protocol": "tcp" }],
  "endpoints": [{ "nodeId": "node_proxy", "url": "https://acme.example.com", "label": "edge" }],
  "resources": { "memoryMb": 1664, "cpu": 2, "storageGb": 65 },
  "timeline": [{ "id": "structure", "label": "Graph structure", "status": "passed", "detail": "…" }],
  "summary": {
    "nodes": 10,
    "edges": 10,
    "services": 5,
    "backups": 2,
    "errors": 0,
    "warnings": 1,
    "readiness": 95,
    "estimatedMonthlyCostUsd": 33.71
  },
  "durationMs": 3
}
```

### Compile response

```json
{
  "ok": true,
  "files": [{ "path": "docker-compose.yml", "language": "yaml", "content": "…" }],
  "diagnostics": [],
  "summary": { "files": 10, "services": 5, "errors": 0, "warnings": 1, "plugins": ["backup", "docker-compose"] },
  "id": "cmp_ab12cd34ef",
  "createdAt": "2026-12-04T09:00:00.000Z"
}
```

## Instances & operations

| Method | Path | Description |
| --- | --- | --- |
| GET | `/instances?projectId=` | List instances |
| POST | `/instances` | `{ projectId, name, mode, host?, connection? }` |
| GET | `/instances/:id` | Instance + health snapshot + containers |
| PATCH | `/instances/:id` | Rename or change host |
| DELETE | `/instances/:id` | Deregister |
| GET | `/instances/:id/health` | Health snapshot |
| GET | `/instances/:id/health/stream` | SSE health (3 s) |
| GET | `/instances/:id/containers` | Container list |
| GET | `/instances/:id/logs/stream?service=` | SSE logs (900 ms) |
| POST | `/instances/:id/actions` | `{ action, service?, command?, confirm? }` |
| GET | `/instances/:id/system-info` | Collector facts |
| GET | `/activity?instanceId=&limit=` | Activity trail |

Live instance creation:

```json
{
  "projectId": "proj_acme",
  "name": "prod-eu-1",
  "mode": "live",
  "host": "eu1.example.com",
  "connection": { "strategy": "ssh", "user": "deploy", "port": 22, "identityFile": "/home/deploy/.ssh/id_ed25519" }
}
```

Actions:

- `start`, `stop`, `restart`, `pull`, `exec`
- `stop` and `exec` require `"confirm": true`
- `exec` requires a non-empty `command` and runs without a shell
- Service names must match `[a-zA-Z0-9][a-zA-Z0-9_.-]*`
- Simulated mode never executes a command

```json
{ "action": "restart", "service": "api" }
```

## Discovery & drift

| Method | Path | Description |
| --- | --- | --- |
| POST | `/projects/:id/discover` | Discover a host and diff it against the canvas |
| GET | `/projects/:id/discoveries?instanceId=&limit=` | Discovery history |
| GET | `/discoveries/:id` | Full persisted report |

Target an existing instance:

```json
{ "instanceId": "inst_itwrepo" }
```

Or connect directly without registering an instance:

```json
{
  "connection": {
    "host": "172.18.52.11",
    "user": "deploy",
    "port": 22,
    "identityFile": "/home/deploy/.ssh/id_ed25519"
  }
}
```

Discovery runs only `docker ps -a`, `docker network ls` and `docker volume ls` over SSH. The response is a persisted report:

```json
{
  "id": "drift_ab12cd34ef",
  "projectId": "proj_itw_dev",
  "instanceId": null,
  "source": "ssh",
  "host": "172.18.52.11",
  "score": 82,
  "inSync": false,
  "summary": {
    "configured": 10,
    "discovered": 12,
    "matched": 10,
    "missing": 0,
    "unexpected": 2,
    "changed": 1,
    "networksConfigured": 2,
    "networksMissing": 0,
    "volumesConfigured": 2,
    "volumesMissing": 0,
    "critical": 0,
    "high": 0,
    "medium": 1,
    "low": 2
  },
  "changes": [
    {
      "id": "drift_1_image",
      "kind": "image",
      "severity": "medium",
      "title": "Image drift: gitea",
      "detail": "Configured gitea/gitea:latest, deployed gitea/gitea:1.23.0 (tag differs).",
      "nodeId": "node_itw_gitea",
      "configured": "gitea/gitea:latest",
      "observed": "gitea/gitea:1.23.0",
      "remediation": "Deploy the configured image tag or update the canvas to match the intended version."
    }
  ],
  "matches": [{ "nodeId": "node_itw_gitea", "configuredName": "gitea", "observedName": "itwrepo-gitea-1" }],
  "createdAt": "2026-12-04T09:00:00.000Z"
}
```

Simulated instances return a deterministic report so the IT Works demo works offline.

## Realtime (SSE)

`GET /instances/:id/health/stream`

```text
event: health
data: {"instanceId":"inst_x","status":"online","health":96,"cpuPercent":21.4,...}
```

`GET /instances/:id/logs/stream`

```text
event: log
data: {"id":"...","timestamp":"2026-12-04T09:00:00.000Z","service":"api","level":"info","message":"request completed"}
```

- Heartbeat comment every 15 s.
- Streams close cleanly when the client aborts.
- Logs are capped at 500 lines client-side.
- Server history is sent on connect (30 lines), then a tail.

## Backups

| Method | Path | Description |
| --- | --- | --- |
| GET | `/backups/providers` | Plugin-provided backup providers |
| GET | `/projects/:id/backups` | Providers, policies, runs |
| POST | `/projects/:id/backups/:nodeId/run` | Run a backup policy |
| GET | `/projects/:id/backup-runs` | Run history |

Backup runs are recorded by the plugin. Live execution is intentionally not triggered implicitly; generated systemd units and restore drills are part of the compiled bundle.

## Audits

| Method | Path | Description |
| --- | --- | --- |
| POST | `/projects/:id/audits` | `{ instanceId? }` — run audit |
| GET | `/projects/:id/audits` | Latest 25 runs with findings |
| GET | `/audits/:runId` | Full run, findings, facts snapshot |

```json
{
  "id": "run_ab12cd34",
  "score": 76,
  "summary": { "critical": 0, "high": 2, "medium": 1, "low": 1, "info": 0, "total": 4 },
  "findings": [
    {
      "ruleId": "compose.weak-database-password",
      "severity": "high",
      "category": "security",
      "title": "Weak database password",
      "detail": "postgres uses a placeholder password.",
      "remediation": "Generate at least 20 random characters."
    }
  ],
  "facts": []
}
```

Audits of a simulated instance include deterministic fixture facts. Live audits collect facts through the SSH runner with read-only commands.

## System facts

```json
{
  "facts": [
    {
      "id": "system-info:permissions:permission:/var/run/docker.sock",
      "collector": "permissions",
      "key": "permissions.permission:/var/run/docker.sock",
      "label": "Permissions: /var/run/docker.sock",
      "value": "0660 root:docker",
      "path": "/var/run/docker.sock",
      "status": "ok",
      "detail": "Socket access is restricted."
    }
  ],
  "collectedAt": "2026-12-04T09:00:00.000Z"
}
```

Facts never include file contents, environment variables or secrets.

## Client usage

```ts
import { ApiClient } from '@infra-builder/api-client';

const api = new ApiClient({ baseUrl: 'http://localhost:3001' });
const projects = await api.listProjects();
const simulation = await api.simulate(projects.projects[0].id);
const events = new EventSource(api.streamUrl('/instances/inst_x/health/stream'));
```

The browser computes the SSE URL from the same base URL, keeping REST and realtime consistent.
