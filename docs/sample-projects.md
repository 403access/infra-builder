---
sidebar_position: 3
title: Seeded workspaces
---

# Seeded workspaces

`bun run db:seed` creates two demo projects. The seed is idempotent per project: a database that already contains Acme receives the IT Works project on the next API start without touching Acme.

## Acme Commerce Platform

Production-style reference stack:

- nginx edge proxy with TLS
- API and worker containers
- PostgreSQL and Redis
- Loki log aggregation
- rsync and restic backup tiers
- three simulated instances (production, staging, local)

Use it to exercise design, simulation (90% readiness), compilation (ten artifacts), operations and audits with a clean, conventional architecture.

## IT Works - Dev Infrastructure

Distilled from the IT Works `infra` repository (`server.md`, `server/README.md`, `server/*/docker-compose.yml`, `server/lab.env.example` and `visualisierung/daten.js`, status 2026-11-27). It models the real single-server development platform on `itwrepo` (`172.18.52.11`):

- Sophos XGS-style perimeter publishing `gitea.it-works.hn` and `coolify.it-works.hn`
- Coolify with PostgreSQL, Redis, Traefik and a deployed `hello-docker` app
- Gitea with SQLite, the IT Works theme and a pre-created admin
- Uptime Kuma outside Coolify so it can alert when Coolify is down
- Portainer (Docker socket, tunnel-only) and Verdaccio (private npm registry)
- Read-only infrastructure diagram served by nginx on `127.0.0.1:3080`
- Coolify and `platform` Docker networks
- `/data` on `/dev/sdb`, nightly `backup.sh` archives and an optional NAS target

The graph is intentionally a blueprint, not a line-by-line transcription of the shell scripts. The notes on each component carry the operational context: tunnel-only ports, the Sophos 403 hairpin and 413 push limits, registration and mail settings, the `BACKUP_REMOTE` gap, and the restore drill that has not been run yet.

The seeded audit (score 78) reflects that state: one high finding (backups stay on the same host), medium findings for the floating Gitea tag, missing health checks and missing log aggregation, low findings for single replicas and an undrilled restore, plus an informational note about the optional tools.

### Source mapping

| Canvas component | Source |
| --- | --- |
| `sophos-waf` | Sophos XGS publication and known limits in `server.md` |
| `coolify`, `coolify-db`, `coolify-redis`, `coolify-proxy` | `server/2-coolify` |
| `gitea` | `server/3-gitea` |
| `uptime-kuma` | `server/4-uptime-kuma` |
| `portainer` | `server/8-portainer` |
| `verdaccio` | `server/9-verdaccio` |
| `infra-viz` | `server/10-infra-viz` |
| `hello-docker`, previews | `server.md` CI/CD and `server/11-previews` |
| `coolify-net`, `platform-net` | `server.md` network layout and `server/3-gitea/docker-compose.yml` |
| `data-disk`, `nightly-backup`, `nas-backup` | `server/tools/backup.sh`, `server/lab.env.example` |
