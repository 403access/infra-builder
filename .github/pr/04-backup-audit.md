## Phase 4 — Backups, System Information & Audits

Makes the platform protective and provable: rsync/restic backup policies, read-only system collectors and a plugin-driven audit engine with scores, findings and remediation.

### Sub-roadmap

- [x] 4.1 rsync component, script, systemd service/timer, excludes and bandwidth limit
- [x] 4.2 restic component, init/backup/forget/check script, retention and secret indirection
- [x] 4.3 Backup compiler with restore runbook and `.env.example`
- [x] 4.4 Backup simulator (schedules, local-only targets, short retention, destructive flags)
- [x] 4.5 Backup API (providers, policies, run now, history, activity)
- [x] 4.6 Backup UI (providers, policies, run history, run now)
- [x] 4.7 System collector (OS, kernel, user, groups, uptime)
- [x] 4.8 Permission collector (app paths, secrets, SSH keys, world-writable checks)
- [x] 4.9 Docker collector (version, rootless, socket mode, group membership)
- [x] 4.10 Cross-cutting audit plugin (backup coverage, offsite, logging, orphans, redundancy)
- [x] 4.11 Compose security rules (weak passwords, exposed databases, privileged, host network, healthchecks, limits)
- [x] 4.12 Audit API (project/instance, history, findings, facts)
- [x] 4.13 Audit UI (score, severity/category filters, remediation, evidence, history)
- [x] 4.14 Persistence of runs, findings and fact snapshots

### Test evidence

```
$ bun run test:unit
82 package/API tests passed
19 web tests passed

$ bun run typecheck
Typecheck passed for 11 workspaces.

$ bun run test:e2e
4 passed:
- audit console (seeded stack + prod-eu-1 facts, filters, history)
- backup console (providers, policies, run now, history)
- builder journey
- operations journey
```

### Seeded integration proof

The demo workspace now simulates and compiles end to end with every built-in plugin:

- 10 components, 2 backup policies, 0 blocking errors
- `docker-compose.yml`, `nginx/nginx.conf`, `loki/local-config.yaml`
- `backup/rsync-nightly-rsync.sh` + timer/service
- `backup/restic-offsite-restic.sh` + timer/service
- `backup/README.md` with install and restore-drill instructions

### Safety

- restic passwords are environment-variable references; raw passwords are a compiler error.
- Backup targets with `..` are rejected; `--delete` is opt-in and audited.
- Collectors only execute read-only commands and degrade to warning facts.
- Audit rules run in isolation; a failing rule becomes a low-severity finding.
- Audit evidence stores fact values only, never file contents or secrets.

### Notes

- Generated backup scripts are reviewed artifacts; the API records simulated run history and never silently executes live backups.
- `getSystemInfo` and audit facts share the same collector pipeline through an injected read-only command runner.
