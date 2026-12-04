## Summary

Adds a persisted light theme switch across every surface:

- **Web app** — shared theme store, rail toggle, Settings → Appearance, light tokens for the canvas, inspector, console, toasts and log terminal.
- **Marketing site** — header switch, light tokens, theme-aware mock canvas, code blocks, sections and footer.
- **Documentation** — enables Docusaurus' built-in dark/light switch, light theme tokens, light footer, light Mermaid diagrams.
- **Shared UI package** — `ThemeToggle`, `initTheme`, `setTheme`, `useTheme` and `getTheme`; preference stored in `localStorage` under `infra-builder-theme`.
- **No flash of wrong theme** — an inline head script applies the stored preference before paint.

Dark remains the default; the switch is explicit and persists across reloads. Theme changes sync across tabs via the `storage` event.

## Test plan

- [x] `bun run typecheck` — 13 workspaces
- [x] `bun run lint`
- [x] `bun run test:unit` — 86 package/API + 21 web tests
- [x] `bun run test:e2e` — 9/9:
  - app toggles to light, persists across reload, switches back
  - marketing header switch
  - docs dark/light switch and persistence
  - existing builder, operations, audits, backups, docs and marketing journeys
- [x] `bun run build:web`
- [x] `bun run build:site`

## Screenshots

Verified light mode visually for:

- Projects list and canvas builder (white surfaces, readable nodes, light dot grid, adaptive minimap)
- Marketing landing page (light hero, cards, code blocks and footer)
- Documentation (light prose, tables, light footer, light Mermaid diagrams)

## Notes

- Docusaurus uses its own color-mode persistence; the product and marketing share `infra-builder-theme`.
- No API changes.
- Uncommitted working-tree changes from other work were intentionally left untouched.
