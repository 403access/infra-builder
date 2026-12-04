## Phase 3 — Operations Console & Realtime

Turns the builder into an operations console: instances, streamed health and logs, guarded administrative actions and an audit trail.

### Sub-roadmap

- [x] 3.1 Instance schema and API (CRUD, project association, simulated/live mode)
- [x] 3.2 Runner abstraction
- [x] 3.3 Deterministic simulated runner (health, containers, logs)
- [x] 3.4 SSH + Docker live runner with timeouts, output caps and argument-array execution
- [x] 3.5 Health endpoint and snapshot model
- [x] 3.6 SSE health stream (3 s cadence, heartbeat, abort cleanup)
- [x] 3.7 SSE log stream (history + 900 ms tail, service filter)
- [x] 3.8 Action API (start/stop/restart/pull/exec, confirmation, validation)
- [x] 3.9 Persisted activity feed
- [x] 3.10 Instances UI (cards, status, health, create dialog, live-mode warning)
- [x] 3.11 Instance detail (telemetry chart, containers, log terminal, tabs)
- [x] 3.12 Admin actions UI (restart, stop with confirmation, exec dialog, activity trail)
- [x] 3.13 System information panel scaffold (collector lands in phase 4)

### Test evidence

```
$ bun run test:unit
58 package/API tests passed
19 web tests passed

$ bun run typecheck
Typecheck passed for 8 workspaces.

$ bun run test:e2e
2 passed:
- builder journey (design → simulate → compile → reload)
- operations journey (register instance → SSE health → SSE logs →
  restart container → confirmed stop → activity)
```

### Safety

- Live mode requires a host and SSH connection and is visibly marked in the UI.
- Commands are executed as argument arrays; no shell interpolation.
- `stop` and `exec` require explicit confirmation.
- Container names are validated; output is truncated; SSH operations time out.
- Simulated mode never executes a command.

### Notes

- SSE streams are cleaned up on client abort via `AbortSignal`.
- Health and logs are deterministic for simulated instances so E2E and screenshots are stable.
- The system-info API is wired to the UI; collectors ship in phase 4.
