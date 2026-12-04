---
sidebar_position: 4
---

# Product Specification

## 1. Product summary

Infra Builder is a plugin-driven workspace for designing, validating, deploying and operating infrastructure. The v1 experience centers on one continuous loop:

**Design on a canvas → Simulate → Compile → Operate → Protect → Audit.**

The product is local-first, developer-oriented and honest about its boundaries: it generates reviewable files, it never hides destructive actions, and it explains every warning.

## 2. Target users and jobs

| User | Job to be done | Success looks like |
| --- | --- | --- |
| Platform engineer | Standardize a stack and protect it | Reviewed Compose bundle, backups running, audit score trending up |
| Full-stack developer | Get a correct stack without YAML archaeology | Canvas to running Compose in under 10 minutes |
| Consultant | Reuse a blueprint per client | Duplicate project/artifacts, hand over audit report |
| Homelab operator | Understand what runs where | Inventory, exposed ports, backup history in one place |

## 3. Experience principles

1. **The canvas is the document.** No hidden wizard; everything visible and editable.
2. **Explain at the point of action.** Inspector help, inline diagnostics, actionable remediations.
3. **Progressive depth.** Defaults work; advanced fields are collapsed, not removed.
4. **Never lie about state.** Simulated vs. live, saved vs. unsaved, success vs. failure are always explicit.
5. **Keyboard and pointer parity.** Core flows work without drag & drop (click to add, keyboard navigation, form submit).
6. **Calm visual language.** Dark, dense but breathable, one accent colour, semantic status colours only.

## 4. Information architecture

```
/                       Projects
/projects/:id           Builder (canvas)
/instances              Instances
/instances/:id          Instance detail (health, containers, logs, system)
/audits                 Audits (project selector, history)
/audits/:runId          Audit detail
/backups                Backups (project selector, history)
/plugins                Plugin catalogue and enablement
/settings               Workspace settings
```

Global shell: left rail navigation, top bar with breadcrumbs and project switcher, content area. The builder replaces content with a three-column layout (palette · canvas · inspector).

## 5. Functional requirements

### 5.1 Projects

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| PRJ-01 | List projects with name, environment, status, node count, last update | P0 | Cards render seeded and created projects; empty state links to create |
| PRJ-02 | Create project via dialog | P0 | Name required (2–80 chars), environment select, success navigates to builder |
| PRJ-03 | Rename/edit project metadata | P0 | Changes persist and appear in header/list |
| PRJ-04 | Delete project with confirmation | P1 | Graph, instances, audits, backups cascade; list refreshes |
| PRJ-05 | Project settings (domain, timezone, Compose version) | P1 | Values used by compiler and shown in summary |

### 5.2 Canvas builder

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| CVS-01 | Infinite canvas with pan and zoom | P0 | Wheel/pinch zoom 0.2–2, drag to pan, controls + fit view |
| CVS-02 | Category-grouped palette | P0 | Categories collapsible/searchable; plugin-provided components only |
| CVS-03 | Drag & drop to canvas | P0 | Drop creates node at pointer with default properties |
| CVS-04 | Click-to-add | P0 | Adds node near viewport centre (accessibility fallback) |
| CVS-05 | Connect nodes | P0 | Handles, visible edge, edge kind persisted, cycle prevention for dependency edges |
| CVS-06 | Select and inspect | P0 | Single selection opens inspector; multi-select shows bulk summary |
| CVS-07 | Edit properties | P0 | All control types work; required/port/path validation inline |
| CVS-08 | Rename and annotate | P1 | Label and notes save; label uniqueness warning |
| CVS-09 | Delete nodes/edges | P0 | Keyboard Delete and inspector action; attached edges removed |
| CVS-10 | Undo/redo | P1 | 50 steps; toolbar and keyboard shortcuts |
| CVS-11 | Autosave + explicit save | P0 | Dirty indicator; autosave 1.2 s debounce; retry on failure |
| CVS-12 | Minimap, background, fit view | P1 | Toggleable; viewport persists |
| CVS-13 | Diagnostic badges on nodes | P1 | Error/warning counts visible after simulation |

### 5.3 Simulation

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| SIM-01 | Run simulation from toolbar | P0 | Returns in under 1 s locally; loading state; errors surfaced |
| SIM-02 | Readiness score | P0 | 0–100 gauge with error/warning breakdown |
| SIM-03 | Diagnostics list | P0 | Severity, message, node link, remediation; filter by severity |
| SIM-04 | Timeline | P1 | Shows structure, plugin checks, ports, resources, backups |
| SIM-05 | Ports/endpoints/resources summary | P1 | Tables with conflicts highlighted |
| SIM-06 | Select diagnostic focuses node | P1 | Canvas centres node and opens inspector |
| SIM-07 | Empty-canvas guidance | P0 | Warning with clear next step |

### 5.4 Compilation

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| CMP-01 | Compile project | P0 | Success shows artifact tree; failure shows diagnostics |
| CMP-02 | File viewer | P0 | Syntax-preserving monospace, line numbers, copy, download file |
| CMP-03 | Download bundle | P1 | All files as individual downloads (zip in backlog) |
| CMP-04 | Compile history | P2 | Timestamp, status, file count, plugin list |
| CMP-05 | No partial success on fatal errors | P0 | Errors block artifacts and are explained |
| CMP-06 | Generated README | P1 | Lists services, ports, volumes, commands, secret warnings |

### 5.5 Operations

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| OPS-01 | Instance list with health | P0 | Status, health %, mode, host, last seen |
| OPS-02 | Create instance | P0 | Name, project, mode (simulated/live), host; live requires connection info |
| OPS-03 | Health detail | P0 | CPU/memory, containers, uptime, status |
| OPS-04 | Realtime updates | P0 | Health updates every 3 s without manual refresh; connection badge |
| OPS-05 | Container table | P0 | Name, image, state, health, CPU, memory, uptime |
| OPS-06 | Log terminal | P0 | Streaming, service filter, pause, autoscroll, clear, download |
| OPS-07 | Administrative actions | P1 | Restart/start/stop/pull; dangerous confirmation; optimistic feedback |
| OPS-08 | Activity trail | P1 | Actions and events visible per instance and globally |
| OPS-09 | System info panel | P1 | Grouped facts, status badges, paths and permissions |
| OPS-10 | Live-mode safety | P0 | Red badge, warning copy, no live commands without explicit config |

### 5.6 Backups

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| BKP-01 | rsync component | P0 | Source/destination/schedule/excludes/delete/SSH key/bwlimit |
| BKP-02 | restic component | P0 | Repository/secret env/paths/schedule/retention/prune |
| BKP-03 | Compile backup artifacts | P0 | Script + systemd service/timer + README restore steps |
| BKP-04 | Run backup | P1 | Simulated run records success, bytes, duration; live run gated |
| BKP-05 | Backup history | P0 | Project and provider filter; status and size |
| BKP-06 | Backup stats | P2 | Last success, success rate, total bytes |

### 5.7 Audits

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| AUD-01 | Run project audit | P0 | Score, severity summary, findings |
| AUD-02 | Run instance audit | P1 | Includes collected system facts |
| AUD-03 | Findings list | P0 | Severity/category filters; remediation; node link |
| AUD-04 | Audit history | P1 | List of runs with scores and timestamps |
| AUD-05 | Rule catalogue | P2 | All rules with description and severity |
| AUD-06 | Persist evidence | P1 | Findings and facts snapshot retrievable |
| AUD-07 | Empty/clean state | P0 | 100 score celebrated with passed-rule count |

### 5.8 Plugins and settings

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| PLG-01 | Plugin catalogue | P1 | Name, version, capabilities, component count, enabled toggle |
| PLG-02 | Enable/disable | P1 | Persists; disabled components disappear from palette; warning if used |
| PLG-03 | Plugin detail | P2 | Description, author, categories, components, rules |
| SET-01 | Workspace settings | P2 | Theme, default environment, API info |

### 5.9 Discovery and drift

| ID | Requirement | Priority | Acceptance criteria |
| --- | --- | --- | --- |
| DRF-01 | Connect to a host | P0 | Host, SSH user, port, optional identity file; read-only commands only |
| DRF-02 | Discover inventory | P0 | Containers, networks and volumes with image, state, ports and labels |
| DRF-03 | Diff against canvas | P0 | Missing, undeclared, image, state, port, network and volume changes |
| DRF-04 | Score and evidence | P0 | Weighted score; each change shows configured versus observed values and remediation |
| DRF-05 | History | P1 | Reports persisted per project/instance with timestamps and scores |
| DRF-06 | Instance workflow | P1 | Run discovery from an existing instance's Drift tab |
| DRF-07 | Simulated demo | P2 | Deterministic inventory so the IT Works workspace demonstrates drift offline |

## 6. Screen specifications

### 6.1 Projects

- Header: “Projects”, count, primary **New project**.
- Grid of cards: name, environment chip, status, description (2 lines), node/instance counts, updated relative time, actions menu.
- Empty state: illustration of canvas, copy “Start from a blank canvas”, create CTA.
- Loading: skeleton cards. Error: inline retry.

### 6.2 Builder

```
┌──────────────────────────────────────────────────────────────────────┐
│ breadcrumb · project · saved/dirty · [Discover] [Simulate] [Compile] │
├──────────────┬────────────────────────────────────┬──────────────────┤
│ PALETTE      │ CANVAS                             │ INSPECTOR        │
│ search       │ React Flow                         │ selected node    │
│ ▸ Applications│  grid + minimap + controls        │ plugin/category  │
│ ▸ Proxies    │                                    │ label, notes     │
│ ▸ Databases  │                                    │ property groups  │
│ ▸ Backup     │                                    │ diagnostics      │
├──────────────┴────────────────────────────────────┴──────────────────┤
│ BOTTOM PANEL: Simulation timeline | Diagnostics | Artifacts          │
└──────────────────────────────────────────────────────────────────────┘
```

- Palette tiles show icon, title, one-line description, category accent.
- Palette supports search and collapse; sticky category headers.
- Inspector is empty-state guided when nothing is selected.
- Bottom panel is collapsible, remembers active tab, and expands on simulate/compile completion.
- Mobile/narrow: palette becomes a drawer; inspector becomes a sheet; canvas remains primary.

### 6.3 Simulation panel

- Header: readiness ring, errors/warnings, duration, “Run again”.
- Timeline list with pass/warn/fail icons and detail.
- Tabs: Diagnostics, Ports, Endpoints, Resources.
- Diagnostics grouped by severity; clicking a node chip selects it.

### 6.4 Compilation panel

- Header: success/failure, file count, services, plugins.
- Two-pane: file tree (paths) and read-only code viewer with copy/download.
- Generated README preview; warning callout when secrets are in `.env`.
- History list in a collapsible section.

### 6.5 Instances

- Cards with status dot, name, project, mode badge, health bar, last seen, quick actions.
- Create dialog with mode toggle and live-mode warning box.
- Detail header: health gauge, status, uptime, CPU/memory tiles, refresh + actions.
- Tabs: Overview, Containers, Logs, System info, Drift, Activity.
- Logs: terminal look, level colouring, filter input, service chips, pause/play, autoscroll toggle, download.
- Drift: run read-only discovery, score, differences grouped by severity and a clickable discovery history.

### 6.6 Audits

- Project selector + **Run audit**.
- Summary cards: score, critical/high/medium/low, rules passed.
- Findings accordion/cards: severity chip, title, detail, node, remediation, evidence toggle.
- Filters: severity, category, text search.
- History sidebar with score trend.

### 6.7 Backups

- Project selector, provider cards (rsync, restic) with component types.
- Backups table: node, provider, schedule, last run, status, size.
- **Run now** action with progress and toast.
- History table with status, size, duration, message, timestamp.

### 6.8 Marketing

- One-line promise, subline, primary CTA “Open the builder”, secondary “Read the docs”.
- Canvas mock visual with service nodes, edges, readiness card.
- Six feature cards; plugin strip; generated-Compose snippet; quick start; footer.
- No auth, no data collection, links to GitHub and docs.

### 6.9 Docs

- Docusaurus with sidebar: Getting started, Concepts, Roadmap, Specifications, Plugin SDK, Reference.
- Search, dark mode, “Edit this page”, version and last-updated metadata.
- Mermaid for architecture and flows; code blocks with copy.

## 7. Interaction details

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + S` | Save graph |
| `Ctrl/Cmd + Enter` | Simulate |
| `Ctrl/Cmd + Shift + Enter` | Compile |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Shift + Z` | Redo |
| `Delete` / `Backspace` | Delete selection (not while typing) |
| `Escape` | Close panel/dialog, clear selection |
| `?` | Shortcut help |

- Toasts: success 3 s, error persistent with dismiss, action results include output link.
- Confirmation dialogs for delete project, stop container, exec.
- Focus rings visible; dialogs trap focus; canvas has keyboard alternative for adding/selecting.
- Reduced motion honoured for minimap and animated health bars.

## 8. Validation and error copy

| Situation | Copy |
| --- | --- |
| Missing required field | `"{Label} is required. This value is used in generated configuration."` |
| Invalid port | “Ports must be between 1 and 65535.” |
| Port conflict | `"Host port 8080 is already used by {service}. Change one of the published ports."` |
| Unknown component | `"This component's plugin is disabled. Enable {plugin} or remove the node."` |
| Compile blocked | `"Fix {n} error(s) before compiling. Warnings do not block artifacts."` |
| No backup | “Your database has no backup policy. Add rsync or restic before going live.” |
| Live mode | `"Live mode can execute commands on {host}. Only enable it for hosts you own."` |
| Offline instance | “No recent telemetry. Check the host and SSH connectivity.” |

## 9. Non-functional requirements

- First contentful paint < 1.5 s locally; builder route lazy-loaded.
- Canvas 60 fps for 100 nodes / 150 edges.
- API p95 < 150 ms for CRUD, < 500 ms for compile of 50 nodes.
- WCAG 2.1 AA contrast for text and controls; all icons have labels or aria-hidden.
- Responsive 360 px+; no horizontal scroll for core pages.
- Browser support: latest Chrome, Firefox, Safari, Edge.
- Data portability: artifacts are plain text; database file documented.
- Deterministic simulation for tests and screenshots.

## 10. Analytics and privacy

v1 ships **no telemetry**. The marketing site has no trackers. Any future analytics must be opt-in, documented, and exclude graph contents, hosts and secrets.

## 11. Release criteria (v1)

- All six roadmap phases merged.
- Unit, integration and E2E suites green in CI.
- A new user can create a project and compile a stack without reading source code.
- Docs cover definition, roadmap, phase roadmaps, product/technical specs, plugin SDK and API.
- Marketing and docs deployed via GitHub Pages.
- No P0/P1 defects open.

## 12. Backlog (post-v1)

- Compose import (reverse-engineer existing YAML to canvas).
- Kubernetes/Terraform plugins, Helm values inspector.
- Multi-user auth/RBAC, comments, presence.
- Cost provider integration and budget alerts.
- Restore drills with verification and evidence attachments.
- Plugin marketplace with signatures and permissions.
- Diff remediation plans applied through the guarded runner.
- Zip export and Git commit integration.
