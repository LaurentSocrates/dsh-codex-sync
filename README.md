<div align="center">

# dsh-codex-sync

**Codex ↔ DSH bridge for DeepSeek Harness (`^0.3.0-rc.2`): 3-tab Codex→DSH session migration, Sidebar Sections, live Skills mounting, MCP mirroring, and safe incremental sync / rollback.**

<p align="center">
  <a href="README.md"><b>English</b></a> •
  <a href="README.zh-CN.md"><b>简体中文</b></a>
</p>

[![Version](https://img.shields.io/badge/version-1.8.4-2f80ed?style=flat-square)](package.json)
[![DSH](https://img.shields.io/badge/DSH-%5E0.3.0--rc.2-6c5ce7?style=flat-square)](package.json)
[![Node](https://img.shields.io/badge/Node.js-%3E%3D22.5-339933?style=flat-square&logo=node.js&logoColor=white)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

</div>

> **Fork notice** — This repository is [LaurentSocrates/dsh-codex-sync](https://github.com/LaurentSocrates/dsh-codex-sync) (**v1.8.4**), forked from [Walvez/dsh-codex-sync](https://github.com/Walvez/dsh-codex-sync) under the MIT License (original attribution preserved in [LICENSE](LICENSE) and [NOTICE](NOTICE)). It targets **DSH `0.3.0-rc.2`** (`engines.dsh: ^0.3.0-rc.2`, `engines.node: >=22.5`) and is distributed via a **Git custom plugin index** (not published to npm).

---

## Installation

This fork is installed via DSH's custom plugin index (no npm package is published):

1. Open **DSH → Plugins** and enable **Custom plugin indexes**.
2. Go to **Plugins → Discover → Add index source**.
3. Enter the repository URL:
   ```text
   https://github.com/LaurentSocrates/dsh-codex-sync
   ```
   (Raw index manifest: `https://raw.githubusercontent.com/LaurentSocrates/dsh-codex-sync/main/index.json`)
4. Search for **Codex Sync**, select version **1.8.4**, and click **Install**.

After installation, open **Plugins → Codex Sync** to access the configuration card, import manager, rollback, clear all, and feature toggles.

> **Entry point change**: The legacy workspace-header `Sync` button has been removed. All import, cleanup, rollback, and settings controls now live in the **Plugins → Codex Sync** configuration card, while synced groups appear in the **Sidebar Sections** panel alongside Workspaces.

---

## What's Included in 1.8.4

### 1. 3-Tab Import Manager (Projects / Sections / Standalone)
- **Projects**: Groups Codex sessions by project and binds each project to a DSH workspace via its primary root.
- **Sections**: Reads Codex 0.17x custom sidebar sections from `~/.codex/.codex-global-state.sqlite` (`sidebar-custom-sections-v3`), supporting both `codex:thread:*` and `codex:project:*` `itemKeys` (including legacy mappings). Falls back to `thread_sections` in `state_N.sqlite` when the newer state DB is absent. Empty sections are also snapshotted.
- **Standalone sessions**: Sessions without a project are listed under a virtual **Uncategorized** group without modifying their `cwd`.

### 2. Rich Session Preview
- Displays `threads.name` as the title along with a cleaned first user message, model, token count, message count, and last updated timestamp.
- Expanding a row lazy-loads the latest 3 turns via `/dsh-codex-sync/session-detail` (64 MB rollout size cap).

### 3. Session Filtering (Sub-agents, Attached/Forked Threads, Archived)
- **Sub-agents** (`parent_thread_id`): Skipped by default. Include explicitly with `/import-codex --include-subagents` or agent tool parameter `includeSubagents: true`.
- **Attached / forked side threads** (`attached_thread`, `forked_from_id`, `attached_thread_parent_id`): Skipped by default. Include explicitly with `/import-codex --include-attached-threads` or `includeAttachedThreads: true`.
- **Archived sessions**: Skipped by default. Toggle **Archived** in the Standalone sessions tab, pass `/import-codex --include-archived`, or pass `includeArchived: true` to `codex_sync_import`.

### 4. Two-Level Ignore List
- Mark any **project** or **session** with `✗` to ignore it.
- Persisted in `~/.dsh/codex-sync-ignore.json`.
- Honored by both the Import Manager and `codex_sync_import` (unless `includeIgnored: true`).
- Preserved across both **Rollback last import** and **Clear all** (unless explicitly cleared via `codex_sync_reset` with `clearIgnore: true`).

### 5. Sidebar Sections
- Rendered alongside **Workspaces** in the DSH sidebar.
- Shows imported sessions by default, with a toggle to view **All**.
- Supports collapsing sections, in-group drag-and-drop reordering (saved in browser local storage), and an imported indicator (`⇄`).
- Typography and spacing aligned with native DSH styles (`14px/20px`, `32px` row height).

### 6. Incremental Sync & Persistent State
- Re-importing an existing session updates it idempotently by ID: appends only new turns and refreshes the title without creating duplicates.
- `~/.dsh/codex-sync-syncstate.json` records project merge/create workspace decisions, section snapshots, per-run `importedIds` / `updatedIds`, and per-session import baselines.
- Automatic startup incremental import (`autoImport`) is preserved.

### 7. Dedicated Rollback & Clear All Actions
The plugin configuration card splits cleanup into two explicit buttons (neither auto-opens the import picker):
- **Rollback last import**: Deletes only the `importedIds` from the most recent import run (`updatedIds` from incremental updates are kept). If the last run had no new imports, was already rolled back, or no run history exists, it reports "nothing to roll back" and does **not** fall back to earlier runs.
- **Clear all**: Runs with `scope: "all"` to remove all imported `codex-*` sessions along with project decisions, section snapshots, run history, and plugin-created workspace records. Native DSH sessions, the ignore list, and Codex source data remain untouched.
- **Safety guarantees for both**:
  - Reports actual deletion counts (`removed`) and any failures (`failedIds`).
  - Skips currently **live** sessions and prompts you to close them or restart DSH before retrying.
  - Automatically preserves the latest version of genuinely **DSH-continued** sessions (detected via per-session import baselines rather than message-signature heuristics) and reports them in `keptContinued`.

### 8. Built-in Agent Tools
Registered on `main` (`1.8.4`):
- `codex_sync_compat` — Read-only compatibility check (DSH version, Codex state schema warnings, table/thread counts, required DSH services).
- `codex_sync_preview` — Dry-run catalog of Codex projects, sections, session counts, workspace conflicts, and warnings.
- `codex_sync_import` — Imports selected `projectIds`, `projectNames`, or `ids` with explicit merge conflict confirmation (`confirmMergeProjects` / `noMerge`) and filter flags (`includeSubagents`, `includeAttachedThreads`, `includeArchived`, `includeIgnored`, `dryRun`).
- `codex_sync_reset` — Deletes imported `codex-*` sessions (`scope: "sessions" | "all"`, optional `clearIgnore`, requires `confirm: true`).
- `codex_sync_rollback` — Rolls back newly imported sessions by `runId`, `projectId`, or `rawId` (requires `confirm: true`).

> **Note on DSH→Codex export tools**: `codex_sync_export*` agent tools are **not** included in `main` (`1.8.4`). Enhanced DSH→Codex export work lives on the `feat/dsh-to-codex` branch (unmerged / unreleased).

### 9. Compatibility & Diagnostics
- Auto-discovers the highest-version `~/.codex/state_N.sqlite` database.
- Validates `projects`, `project_roots`, `threads`, and `thread_sections` tables/columns against the `codexCompat` declaration in [package.json](package.json).
- Surfaces schema warnings via `/dsh-codex-sync/compat`, `codex_sync_compat`, and the **Plugins → Codex Sync** config card.

### 10. Preserved Upstream Features
- **Live Skills mounting**: Mounts `~/.codex/skills/*/SKILL.md` directly into DSH's native skill catalog (`enableSkills`); edits take effect without restarting DSH.
- **MCP mirroring**: Watches `~/.codex/config.toml` and mirrors `[mcp_servers.*]` into DSH (`mcpMirror`, with `mcpMirrorDeny` / `mcpMirrorOnly` / `mcpMirrorSilent`).
- **Instructions & config injection**: Injects `instructions.md` / `AGENTS.md` (`enableInstructions`) and a `config.toml` model summary (`enableConfig`) into the system prompt.
- **Session repair**: `/repair-sessions --fix` scans stored session logs for replay damage and repairs them in place (keeping `.bak` backups).
- **Basic DSH→Codex export**: `/export-codex` writes basic standalone Codex rollout copies without overwriting original Codex threads (enhanced export is being developed on `feat/dsh-to-codex`).

---

## Daily Workflows

| Workflow | How to run | What happens |
|---|---|---|
| **Initial import** | Open **Plugins → Codex Sync** → Import Manager (Projects / Sections / Standalone) or call `codex_sync_preview` then `codex_sync_import` | Binds projects to DSH workspaces by primary root, snapshots Codex sections, imports selected sessions, and records baselines in `codex-sync-syncstate.json`. |
| **Incremental import** | Re-open the Import Manager and import again, run `/import-codex`, or enable `autoImport` | Existing `codex-*` sessions are updated idempotently by ID (new turns appended, titles refreshed); newly created Codex threads are imported and recorded under the new run's `importedIds`. |
| **Rollback last import** | Click **Rollback last import** in **Plugins → Codex Sync** (or `codex_sync_rollback`) | Removes only the `importedIds` from the most recent run (`updatedIds` stay intact). If nothing new was imported or the run was already rolled back, reports "nothing to roll back" without touching earlier runs. Live sessions are skipped; DSH-continued sessions are preserved (`keptContinued`). |
| **Clear all** | Click **Clear all** in **Plugins → Codex Sync** (or `codex_sync_reset` with `scope: "all"`) | Removes all imported `codex-*` sessions, project merge/create decisions, section snapshots, run history, and plugin-created workspace records. Keeps native DSH sessions, `codex-sync-ignore.json`, Codex source files, and DSH-continued sessions (`keptContinued`); skips live sessions until closed/restarted. |

**Filtering & ignore notes for daily use:**
- **Ignore list (`✗`)**: Ignored projects and sessions stay hidden from future imports and `codex_sync_import`, and survive **Clear all** so you do not have to re-ignore them after a reset.
- **Archived sessions**: Hidden by default to keep lists focused; enable the **Archived** toggle in the Standalone tab or pass `--include-archived` / `includeArchived: true` when needed.
- **Sub-agents & attached/forked threads**: Skipped by default to avoid cluttering workspaces with internal side threads; include explicitly via `--include-subagents` / `--include-attached-threads` or the corresponding tool parameters.

---

## Commands & Settings

Open **Plugins → Codex Sync** to toggle features in the UI, or use slash commands in any DSH chat:

| Category | Command / Config Key | Description |
|---|---|---|
| **Import / Export** | `/import-codex [options]` | Idempotent Codex→DSH import (`--dry-run`, `--list`, `--ids`, `--limit`, `--project`, `--since`, `--include-subagents`, `--include-attached-threads`, `--include-archived`) |
| | `/import-all` | Alias for `/import-codex` |
| | `/export-codex [--dry-run] [--ids ...]` | Basic DSH→Codex rollout export |
| | `/attach-workspaces` | Attach imported sessions to cwd-matched workspaces |
| | `/repair-sessions [--fix]` | Scan and repair session logs for token-meter/replay issues |
| **Diagnostics** | `/mcp-status` | Inspect mirrored MCP server statuses (`mounted` / `denied` / `silent` / `failed`) |
| | `/codex-settings` | Show all sync setting values (`key=on\|off`) |
| **Feature Toggles** | `enableImport` | Enable import commands and actions |
| | `autoImport` (`/auto-import on\|off`) | Automatically run incremental import on startup |
| | `enableSkills` (`/codex-skills`, `/codex-skill`) | Mount `~/.codex/skills` as live DSH skills |
| | `mcpMirror` (`/codex-mcps`, `/codex-mcp`) | Mirror `[mcp_servers.*]` from `~/.codex/config.toml` |
| | `enableInstructions` | Inject `instructions.md` / `AGENTS.md` into the system prompt |
| | `enableConfig` | Inject `config.toml` model summary into the system prompt |

Settings are persisted in `~/.dsh/codex-sync.json`, sync state in `~/.dsh/codex-sync-syncstate.json`, and the ignore list in `~/.dsh/codex-sync-ignore.json`.

---

## Troubleshooting: `token meter` / Replay Errors on Legacy Imports

If switching models or compacting an older imported conversation (created before v1.6.0) fails with a `token meter` or `seq gap` error, run:

```text
/repair-sessions --fix
```

This merges seams, inserts missing `step/start…step/end` markers, remaps citations, renumbers sequences, validates against `@deepseek-ai/dsh-token-meter`, and keeps a `.bak` backup beside each repaired log. Sessions imported by v1.6.0+ are replay-safe by construction.

---

## Additional Docs

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Plugin architecture overview
- [docs/compat.md](docs/compat.md) — Codex→DSH sync mapping reference
- [NOTICE](NOTICE) — Upstream and third-party MIT attributions

---

## License

[MIT License](LICENSE) © 2026 Walvez (upstream) · Fork maintained by [LaurentSocrates](https://github.com/LaurentSocrates/dsh-codex-sync)
