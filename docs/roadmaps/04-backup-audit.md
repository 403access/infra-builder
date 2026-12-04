---
sidebar_position: 4
---

# Phase 4 Roadmap — Backups, System Information & Audits

**Branch:** `feat/04-backup-audit` · **Status:** ✅ Complete

## Goal

Protect what was built and prove it: production-grade rsync and restic backup components, system/user/permission collectors and a plugin-driven audit engine with actionable findings.

## Sub-roadmap

| # | Item | Deliverable | Tests | Status |
| --- | --- | --- | --- | --- |
| 4.1 | Backup plugin: rsync | Component, script, systemd service/timer, excludes, bandwidth limit | unit | ✅ |
| 4.2 | Backup plugin: restic | Component, backup/prune/check script, retention flags, secret handling | unit | ✅ |
| 4.3 | Backup compiler | Cron/systemd artifacts, restore runbook, env template | unit | ✅ |
| 4.4 | Backup simulator | Invalid schedules, missing secrets, retention sanity, target warnings | unit | ✅ |
| 4.5 | Backup API | Providers, run now, history, stats | integration | ✅ |
| 4.6 | Backup UI | Backup nodes, run button, history table, success/failure badges | E2E | ✅ |
| 4.7 | System info collector | OS, kernel, hostname, current user, groups | integration | ✅ |
| 4.8 | Permission collector | File modes/ownership for key paths, SSH key audit | unit/integration | ✅ |
| 4.9 | Docker collector | Version, socket permissions, group membership, daemon rootless hint | unit/integration | ✅ |
| 4.10 | Audit plugin | No backup, orphan node, single replica, no proxy, backup without schedule | unit | ✅ |
| 4.11 | Compose security rules | Latest tag, weak password, exposed DB, privileged, host network, healthcheck, limits | unit | ✅ |
| 4.12 | Audit API | Run project/instance audit, history, findings, facts | integration | ✅ |
| 4.13 | Audit UI | Score, severity/category filters, finding details, remediation | E2E | ✅ |
| 4.14 | Audit persistence | Runs + findings + facts snapshots | integration | ✅ |

## rsync component

| Field | Meaning |
| --- | --- |
| `source` | Local path to back up |
| `destination` | `user@host:/path` or local path |
| `schedule` | Cron expression (validated) |
| `excludes` | Newline/comma separated patterns |
| `deleteExtraneous` | `--delete` (explicit opt-in) |
| `sshKey` | Identity file |
| `bandwidthLimitKbps` | `--bwlimit` |

Artifacts: `backup/rsync-<name>.sh`, `backup/rsync-<name>.service`, `backup/rsync-<name>.timer`, plus README instructions.

## restic component

| Field | Meaning |
| --- | --- |
| `repository` | `s3:...`, `sftp:...`, `rest:...` |
| `passwordSecret` | Environment variable name (never a raw password) |
| `paths` | Paths to snapshot |
| `schedule` | Cron expression |
| `keepDaily/Weekly/Monthly` | Retention policy |
| `prune` | Run `forget --prune` after backup |

Artifacts: `backup/restic-<name>.sh` (init, backup, forget, check), systemd units, restore instructions. Passwords are referenced via environment, never inlined.

## Audit rules (v1)

| Rule | Severity | Category |
| --- | --- | --- |
| Stateful component without backup | high | backup |
| Database with no proxy and public port | high | security |
| Image uses `latest` | medium | reliability |
| Placeholder/weak database password | high | security |
| Missing health check | medium | reliability |
| Missing memory limit | low | performance |
| Privileged container | critical | security |
| Host network mode | high | security |
| Backup without schedule | high | backup |
| Backup destination looks local-only | medium | backup |
| Backup retention shorter than 7 days | low | backup |
| Restore procedure not documented | low | backup |
| Orphan component (no connections) | info | operations |
| Single replica for stateless app | low | reliability |
| No proxy for public app | medium | security |
| Docker socket world-accessible | critical | security |
| SSH private key too permissive | high | security |
| Current user is root | high | security |
| Docker group grants root-equivalent access | info | security |

## Audit scoring

```
score = clamp(100 − 25·critical − 10·high − 4·medium − 1·low, 0, 100)
```

Rules that do not apply (no matching component types) are not counted. Findings are deduplicated by rule + node + detail and sorted by severity. A rule that throws becomes a low-severity `audit.execution-error` finding and never breaks the run.

## System facts

Facts are collected server-side, never in the browser. Each fact has `id`, `collector`, `key`, `label`, `value`, `status` and optional `path`/`detail`. Collectors run with short timeouts and degrade gracefully: missing commands become warning facts instead of 500s.

- **simulated mode:** deterministic, realistic fixture facts.
- **live mode:** read-only shell commands (`id`, `uname`, `stat`, `docker version`, `docker info`), plus socket stat checks.

## API endpoints introduced

- `GET /api/backups/providers`
- `GET /api/projects/:id/backups`
- `POST /api/projects/:id/backups/:nodeId/run`
- `GET /api/projects/:id/backup-runs`
- `POST /api/projects/:id/audits` (body: optional `instanceId`)
- `GET /api/projects/:id/audits`, `GET /api/audits/:runId`
- `GET /api/instances/:id/system-info`
- `GET /api/audit-rules`

## Exit criteria

- [x] rsync and restic compile valid scripts and systemd units.
- [x] Backups can be triggered and appear in history.
- [x] System info exposes users, permissions and Docker posture.
- [x] Audit returns score, summary and findings with remediation.
- [x] Findings persist and can be filtered.
- [x] E2E covers audit and backup run.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Backup scripts destructive | `--delete` opt-in, dry-run hint in README, paths validated |
| Secrets leaking into artifacts | Secret property type, env indirection, tests assert no raw passwords |
| Collectors blocking | Timeouts, per-collector isolation, facts returned as warnings |
| Audit noise | Applies-to filtering, dedupe, severity weighting, actionable remediation |
