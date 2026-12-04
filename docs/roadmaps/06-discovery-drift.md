---
sidebar_position: 6
---

# Phase 6 Roadmap — Discovery & Drift

**Branch:** `feat/07-drift` · **Status:** ✅ Complete

## Goal

Close the loop between the canvas and reality. Point Infra Builder at a Docker host over SSH, inventory what is actually running, and produce a reviewable diff against what was configured — without modifying the host.

## Sub-roadmap

| # | Item | Deliverable | Tests | Status |
| --- | --- | --- | --- | --- |
| 6.1 | Discovery domain model | Containers, ports, networks, volumes, drift changes and report types | unit | ✅ |
| 6.2 | Drift engine | Compose-aware service inventory, matching, image/state/port/network/volume diff, weighted score | unit | ✅ |
| 6.3 | Read-only SSH discovery | Fixed `docker ps`, `docker network ls`, `docker volume ls` commands with timeouts | unit | ✅ |
| 6.4 | Simulated inventory | Deterministic drift demo for the IT Works workspace | unit / E2E | ✅ |
| 6.5 | Persistence | `drift_reports` table, migration and report history | DB / API | ✅ |
| 6.6 | API | Run discovery from an instance or a transient connection; list and fetch reports | API | ✅ |
| 6.7 | Builder workflow | **Discover** dialog with connection pre-filled from project settings | E2E | ✅ |
| 6.8 | Instance workflow | **Drift** tab with score, differences, evidence, remediation and history | E2E | ✅ |
| 6.9 | Documentation | Roadmap, product/technical specs and API reference | build | ✅ |

## Matching rules

1. Prefer `com.docker.compose.service` and `com.docker.compose.project` labels.
2. Otherwise strip the project prefix and trailing replica number from the container name.
3. Compare configured services against the same component types and names used by the Compose compiler.
4. Compare image repository and tag; digest-pinned images from the same repository count as unchanged.
5. Compare expected published host ports and flag extra publications separately.

## Change taxonomy

| Kind | Meaning | Default severity |
| --- | --- | --- |
| `missing` | Configured service has no container | critical |
| `unexpected` | Container has no canvas service | low |
| `image` | Repository or tag differs | high / medium |
| `state` | Container is not running | high / medium |
| `port` | Expected host port missing, or extra port published | high / low |
| `network` | Declared network not found | low |
| `volume` | Declared volume not found | low |

Score: `clamp(100 − 30·critical − 15·high − 8·medium − 3·low, 0, 100)`.

## Safety

- Discovery only issues read-only inspection commands.
- SSH uses `BatchMode=yes` and a 5 s connect timeout; no password prompt is available.
- Arbitrary host/user input is validated; commands are passed as argument arrays, never a shell string.
- Reports may contain image names, container names, ports and network names; they never include environment values or secrets.

## Exit criteria

- `bun run typecheck`, `bun run test:unit` and the Playwright drift journey are green.
- A user can connect to `172.18.52.11`, review a diff and see the report persisted in history.
- The seeded IT Works instance demonstrates drift offline.
