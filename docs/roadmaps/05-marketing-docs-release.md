---
sidebar_position: 5
---

# Phase 5 Roadmap — Marketing, Documentation & Release

**Branch:** `feat/05-marketing-docs` · **Status:** ✅ Complete

## Goal

Ship a public, credible release: a marketing site and documentation built from the same design system and repository, automated via GitHub Actions and covered by end-to-end tests.

## Sub-roadmap

| # | Item | Deliverable | Tests | Status |
| --- | --- | --- | --- | --- |
| 5.1 | Marketing site | Hero, feature grid, canvas preview, plugin section, quick start, footer | build | ✅ |
| 5.2 | Shared design | Reuse UI tokens/components; dark developer aesthetic | visual | ✅ |
| 5.3 | Docusaurus app | Docs at `/docs`, search-ready, custom theme, sidebar | build | ✅ |
| 5.4 | Documentation | Definition, roadmap, phase roadmaps, product/tech specs | build | ✅ |
| 5.5 | Plugin SDK guide | Writing components, compilers, simulators, audits, collectors, actions | build | ✅ |
| 5.6 | API reference | Endpoint table, payloads, SSE contracts | build | ✅ |
| 5.7 | Testing guide | Unit/integration/E2E strategy and commands | build | ✅ |
| 5.8 | Deployment guide | Local, Docker, GitHub Pages, env vars | build | ✅ |
| 5.9 | Landing pages | GitHub Pages root landing/marketing, docs subpath | build | ✅ |
| 5.10 | E2E suite | Builder, operations, audits/backups, marketing/docs smoke | Playwright | ✅ |
| 5.11 | CI | Typecheck, unit, build, E2E, Pages deploy | GitHub Actions | ✅ |
| 5.12 | Release polish | README, LICENSE, CONTRIBUTING, templates, PR automation | review | ✅ |

## Marketing site requirements

- Clear one-line value proposition and primary CTAs (Open the builder, Read docs, GitHub).
- Visual proof: interactive-looking canvas mock with nodes, edges, simulation panel.
- Feature sections: canvas, simulation, compilation, operations, backups, audits, plugins.
- Plugin showcase driven by the same category taxonomy.
- Code snippet of generated Compose output.
- Quick start with copyable commands.
- Responsive at 360 px, 768 px and 1440 px.
- Accessible contrast, semantic landmarks, reduced-motion support.
- No analytics or tracking by default.

## Documentation requirements

- Docs live in `/docs` and are consumed by Docusaurus; GitHub renders the same Markdown.
- Sidebar groups: Getting Started, Concepts, Roadmap, Specifications, Plugin SDK, Reference.
- Every roadmap phase has scope, sub-items, tests, exit criteria and risks.
- Mermaid diagrams render for architecture and flows.
- Internal links verified by the Docusaurus build.
- “Edit this page” points at the repository.

## Deployment topology

```
GitHub Pages
├── /                     marketing site (Vite build)
└── /docs                 Docusaurus build
```

- `bun run build:site` builds web, marketing and docs into `site/`.
- GitHub Actions `deploy-pages.yml` uploads `site/` as a Pages artifact.
- `BASE_PATH` configurable for project Pages (`/infra-builder/`).
- API-backed demo deployment is documented separately; the static site remains functional without an API.

## Test plan

| Layer | Scope | Runner |
| --- | --- | --- |
| Core unit | graph, compiler, simulator, audit, registry | `bun test` |
| Plugin unit | compose, backup, system-info, audit rules | `bun test` |
| DB integration | migrations, CRUD, cascades, seed | `bun test` |
| API integration | real HTTP server + in-memory SQLite | `bun test` |
| Web unit | stores, utilities, components | Vitest + Testing Library |
| E2E | create → design → simulate → compile; ops; audit; backup; docs/marketing smoke | Playwright |

## Exit criteria

- [x] Marketing site builds and passes smoke E2E.
- [x] Docusaurus builds with all docs and no broken links.
- [x] `bun run build:site` produces a deployable `site/` directory.
- [x] CI workflow runs tests and E2E.
- [x] Pages workflow deploys on `main`.
- [x] README, license and contribution docs complete.
- [x] All five phase PRs merged.

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Docs drift from code | Docs changed in the same PR as behaviour; API table checked manually |
| Pages base path bugs | `BASE_PATH` env, relative asset handling, build smoke test |
| E2E flakiness | Deterministic simulated runner, explicit waits on ARIA roles, retries in CI only |
| Marketing overpromises | Every claim maps to a tested feature in this repository |
