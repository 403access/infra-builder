## Summary

Adds read-only infrastructure discovery and a configured-versus-deployed drift diff.

- **Connect to a host** from the builder’s **Discover** dialog (host, SSH user, port, optional identity file), or run discovery from an existing instance’s new **Drift** tab.
- **Read-only SSH inventory** via fixed `docker ps -a`, `docker network ls` and `docker volume ls` commands. No host changes, no arbitrary shell.
- **Compose-aware matching** by `com.docker.compose.*` labels, with project-prefix/replica-suffix fallbacks.
- **Diff engine** reports missing services, undeclared containers, image repository/tag drift, non-running state, missing/extra published ports, and missing declared networks/volumes, with configured-versus-observed evidence and remediation.
- **Weighted drift score** and severity-ranked changes; reports are persisted per project/instance and browsable as history.
- **Offline demo** — simulated discovery derives a deterministic inventory from the canvas (one stopped service, a moved `:latest` tag and an undeclared sidecar), so the seeded IT Works workspace demonstrates drift without a live server.
- **Docs** — roadmap phase 6, product/technical specs, API reference, testing guide and the IT Works server hint (`172.18.52.11` pre-filled in the Discover dialog).

## Key endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/projects/:id/discover` | `{ instanceId? }` or `{ connection: { host, user?, port?, identityFile? } }` |
| GET | `/api/projects/:id/discoveries?instanceId=` | Report history |
| GET | `/api/discoveries/:id` | Full persisted report |

## Safety

- SSH uses `BatchMode=yes` and a 5 s connect timeout.
- Commands are argument arrays built by the API; user input only selects the host/user/port/identity.
- Reports contain image/container/network/volume names and ports, never environment values or secrets.

## Test plan

- [x] `bun run typecheck` — 13 workspaces
- [x] `bun run lint`
- [x] `bun run test:unit` — 101 package/API + 21 web tests
- [x] `bun run test:e2e` — 11/11:
  - seeded IT Works instance → Drift tab → run discovery → score/differences/history
  - builder Discover dialog pre-fills `172.18.52.11`
  - existing builder, operations, audits, backups, theme, marketing and docs journeys
- [x] `bun run build:web`
- [x] `bun run build:site` (via the E2E site web-server)

## Notes

- The live SSH path is covered with an injected executor in `apps/api/tests/discovery.test.ts`; run it against `172.18.52.11` from a network that can reach the host.
- Simulated discovery is intentionally not a perfect mirror so the demo shows drift; it is clearly labelled `simulated`.
- No new plugin package: discovery is a core engine plus an API service, because it must compare arbitrary plugin-provided graph nodes with a Docker runtime.
