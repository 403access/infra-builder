---
sidebar_position: 2
title: Deployment
---

# Deployment

Infra Builder is local-first: one Bun process, one SQLite file and static frontends. It can also be deployed to a server or run behind an authenticating reverse proxy.

## Requirements

- Bun 1.2+
- Node 20+ for the Docusaurus build
- Docker + SSH on hosts you intend to operate in live mode
- A writable directory for SQLite and artifacts

## Local development

```bash
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

| Process | URL | Notes |
| --- | --- | --- |
| API | http://localhost:3001 | seeded demo DB |
| Web | http://localhost:5173 | proxies REST/SSE directly to the API |
| Docs | http://localhost:3000/docs/ | Docusaurus dev server |
| Marketing | http://localhost:5174 | Vite dev server |

Run pieces separately with `bun run dev:api`, `dev:web`, `dev:docs`, `dev:marketing`.

## Configuration

| Variable | Default | Applies to | Purpose |
| --- | --- | --- | --- |
| `PORT` | `3001` | API | HTTP port |
| `HOST` | `127.0.0.1` | API | Bind address |
| `INFRA_DB_PATH` | `apps/api/data/infra.db` | API/DB | SQLite file |
| `INFRA_ARTIFACT_DIR` | `apps/api/data/artifacts` | API | Compiled artifacts |
| `WEB_ORIGIN` | `http://localhost:5173` | API | CORS allow-list |
| `SEED` | `true` | API | Seed demo data when DB is empty |
| `VITE_API_URL` | `http://localhost:3001` | Web | API base URL |
| `BASE_PATH` | `/` | Marketing | Vite base path |
| `SITE_URL` | `https://403access.github.io` | Docs | Canonical site URL |
| `DOCS_BASE_URL` | `/docs/` | Docs | Docusaurus base URL |

Generate a `.env` from `.env.example` (copy it before deploying).

## Production (single host)

```bash
bun install --frozen-lockfile
bun run --cwd apps/web build
bun run db:migrate
SEED=false bun run --cwd apps/api start
```

Serve `apps/web/dist` with nginx/Caddy and proxy `/api` to `127.0.0.1:3001`. SSE requires buffering disabled:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_buffering off;
    proxy_read_timeout 1h;
}

location / {
    root /srv/infra-builder/web;
    try_files $uri /index.html;
}
```

Set `VITE_API_URL` at build time to the public API origin (for example `https://infra.example.com`). Configure `WEB_ORIGIN` on the API to the web origin.

### Security checklist

- [ ] Put the UI/API behind authentication (v1 has no multi-user auth).
- [ ] Bind the API to localhost or a private network.
- [ ] Terminate TLS at the proxy.
- [ ] Restrict filesystem permissions on `INFRA_DB_PATH` and artifacts (`0600`/`0700`).
- [ ] Use a dedicated SSH user with a restricted `authorized_keys` command if enabling live mode.
- [ ] Keep the Docker socket at `root:docker 0660`; never expose it over TCP.
- [ ] Back up the SQLite file and the compiled artifacts.
- [ ] Move secrets out of graph properties into a secret manager before production.

## GitHub Pages

The repository deploys **marketing + docs** to GitHub Pages. The builder requires the API and is not hosted statically.

```bash
BASE_PATH=/infra-builder/ bun run build:site
bun run preview   # serves site/ locally
```

Output:

```text
site/
├── index.html            marketing
├── assets/…
├── docs/                 Docusaurus (base /infra-builder/docs/)
└── .nojekyll
```

`build:site` builds:

1. `apps/marketing` with `BASE_PATH`
2. `apps/docs` with `DOCS_BASE_URL=${BASE_PATH}docs/`
3. copies both into `site/`

### Workflows

- `.github/workflows/ci.yml` — typecheck, unit/integration tests, builds, Playwright E2E.
- `.github/workflows/deploy-pages.yml` — on `main`: build `site/`, upload Pages artifact, deploy.

Enable **Settings → Pages → Build and deployment → GitHub Actions** once in the repository.

Live URLs:

- Marketing: `https://403access.github.io/infra-builder/`
- Docs: `https://403access.github.io/infra-builder/docs/`

For a custom domain, set `SITE_URL`, `BASE_PATH=/` and add a `CNAME` file to `apps/marketing/public/`.

## Verifying a deployment

```bash
curl -fsS https://api.example.com/api/health
curl -fsS https://example.com/ | grep "Infra Builder"
curl -fsS https://example.com/docs/ | grep "Documentation"
```

Then in the UI:

1. Create a project and simulate (no 4xx in the console).
2. Compile and confirm artifacts appear in the bottom panel.
3. Register a simulated instance and confirm SSE updates.
4. Run an audit and a backup.

## Upgrades

```bash
git pull
bun install --frozen-lockfile
bun run db:migrate
bun run --cwd apps/web build
# restart the API process
```

Migrations are idempotent. Back up the SQLite file before upgrading.

## Uninstall

Stop the API, remove the process manager unit, and delete `apps/api/data` plus the web build. No external services or cloud resources are created by Infra Builder.
