# Contributing

Thanks for improving Infra Builder. This project favors small, test-backed changes and plugin-first design.

## Setup

```bash
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

Requirements: Bun 1.2+, Node 20+ (docs), Docker (live mode/optional), Git.

## Before you open a PR

```bash
bun run typecheck
bun run lint
bun run test:unit
bun run test:e2e
```

All four must pass. If a change is hard to test end-to-end, add the closest unit/integration test instead — no change is “too small to test”.

## Architecture rules

- `packages/core` must stay free of Bun, React, database and filesystem imports.
- The web client must not import plugin code; consume manifests and schemas from the API.
- Every capability belongs to a plugin: components, compilers, simulators, audit rules, collectors, actions.
- Plugins must degrade to diagnostics/findings, never crash a request.
- Generated artifacts must be deterministic, plain text and safe paths only.
- Secrets must be referenced through environment variables; tests assert raw values do not leak into artifacts.

## Plugin contributions

1. Create `packages/plugins/<name>` from an existing plugin.
2. Add a manifest and optional capabilities.
3. Register it in `apps/api/src/plugins.ts`.
4. Add unit tests for compile/simulate/audit and secret handling.
5. Document it in `docs/plugin-sdk.md` if you add new patterns.

## Tests

- Core: `packages/core/tests`
- Plugins: `packages/plugins/*/tests`
- API: `apps/api/tests` (in-memory SQLite, real HTTP handler)
- Web: `apps/web/src/test` (Vitest + Testing Library)
- E2E: `apps/e2e/tests` (Playwright)

E2E starts API + web automatically. Use unique names for created resources; the CI database is disposable.

## Code style

- TypeScript strict; no `any` unless justified.
- Small functions with explicit types at module boundaries.
- Prefer shared UI primitives and semantic tokens over one-off styles.
- Conventional commits: `feat:`, `fix:`, `test:`, `docs:`, `chore:`, `refactor:`.
- Keep PRs focused; include a test plan and screenshots for UI changes.

## Documentation

Docs live in `/docs` and power the Docusaurus site. Update them in the same PR as behaviour changes:

```bash
bun run dev:docs
```

## Security

Report vulnerabilities privately via GitHub Security Advisories. Do not open a public issue with exploit details. See the security notes in `docs/technical-specification.md`.

## License

By contributing you agree that your contributions are licensed under the MIT license.
