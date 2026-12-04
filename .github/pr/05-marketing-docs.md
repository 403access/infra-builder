## Phase 5 — Marketing, Documentation & Release

Ships the public experience: a marketing site and Docusaurus documentation built from the same design system and repository, automated CI/E2E, and GitHub Pages deployment.

### Sub-roadmap

- [x] 5.1 Marketing site (hero, canvas preview, features, plugins, artifacts, operations, quick start, footer)
- [x] 5.2 Shared design tokens/components with the product
- [x] 5.3 Docusaurus at `/docs` with custom dark theme, Mermaid and sidebar
- [x] 5.4 Definition, roadmap, phase roadmaps, product/technical specs
- [x] 5.5 Plugin SDK guide with compilers, simulators, audits, collectors, actions and tests
- [x] 5.6 API reference with REST, SSE, errors and examples
- [x] 5.7 Testing guide
- [x] 5.8 Deployment guide + `.env.example`
- [x] 5.9 Combined Pages build (`site/` marketing + `site/docs`)
- [x] 5.10 E2E: builder, operations, audits, backups, marketing, docs
- [x] 5.11 CI: typecheck, lint, unit/integration, all builds, Playwright
- [x] 5.12 Release polish: README, MIT license, contributing, issue/PR templates

### Test evidence

```
$ bun run test:unit
86 package/API tests passed
19 web tests passed

$ bun run typecheck
Typecheck passed for 13 workspaces.

$ bun run test:e2e
6 passed:
- audit console
- backup console
- visual builder journey
- documentation navigation
- marketing landing page
- operations console

$ bun run build:site
Site ready at ./site
  /        marketing
  /docs/   documentation
```

### Deployed URLs

- Marketing: https://403access.github.io/infra-builder/
- Docs: https://403access.github.io/infra-builder/docs/

Both are produced by `BASE_PATH=/infra-builder/ bun run build:site` and deployed by `.github/workflows/deploy-pages.yml`.

### Notes

- No analytics, cookies or third-party trackers on the marketing site.
- Docs links, sidebar IDs and base paths are verified by the Docusaurus build (`onBrokenLinks: throw`) and Playwright.
- E2E builds the real Pages bundle and serves it statically, so base-path regressions fail CI.
- The builder itself is not hosted on Pages because it requires the Bun API; deployment is documented for self-hosting.
- GitHub Pages must be enabled once under Settings → Pages → GitHub Actions.
