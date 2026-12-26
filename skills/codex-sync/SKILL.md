---
name: codex-sync
description: Operate dsh-codex-sync from this session — preview and import Codex chats, roll back or clear imports, toggle Skills/MCP/import settings, check MCP mirror health, install the reverse MCP bridge.
whenToUse: The user wants to sync Codex into DSH, import or dry-run Codex sessions, turn auto-import on, roll back the last import, clear imported sessions, inspect MCP mirror status, change Codex Sync settings, or run dsh-codex-sync doctor / codex-install.
---

# Codex sync (this plugin)

You can drive **dsh-codex-sync** with slash commands. Prefer a **dry-run** before writing sessions.

## Import Codex conversations

```text
/import-codex --dry-run
/import-codex
/import-codex --include-subagents
/import-codex --include-attached-threads
/import-codex --include-archived
/import-codex --ids codex-abc,codex-def
/import-codex --limit 20 --project my-app --since 2026-08-01
/import-all
/attach-workspaces
```

**Plugins → Codex Sync → 导入 Codex 会话** opens the 3-tab import manager: Projects / Sections / Standalone, with per-session preview and project/session ignore toggles. Prefer that UI when the user is in the web app.

- `--dry-run` prints `[would-import]` lines and **writes nothing**.
- Default import skips Codex **sub-agent** threads (`parent_thread_id`) and **attached/forked side threads** (`attached_thread` / `forked_from_id` / `attached_thread_parent_id`). Add `--include-subagents` / `--include-attached-threads` only if the user wants those too.
- Archived Codex threads are skipped by default; use `--include-archived` or the standalone-tab toggle to include them.
- Already-imported ids are skipped (idempotent). Huge rollouts above `maxSessionBytes` are skipped.

After a successful import the page reloads in ~2.5s so new chats appear. The old workspace-header **Sync ▾** button was removed; all controls live in the plugin configuration card.

When the agent tools are available, prefer `codex_sync_preview` → `codex_sync_import` (with explicit confirmation for workspace merges) over slash commands. Ignored projects/sessions are skipped unless `includeIgnored: true`.

## Export DSH chats to Codex

Writes **new** Codex rollouts (new uuid, text only — not a resume of the original thread; every export creates a new copy and never overwrites original):

```text
/export-codex --dry-run
/export-codex --ids sess-1,sess-2
```

**Plugins → Codex Sync → 导出到 Codex** opens the picker over DSH sessions:
- **Filters**: "From Codex" (`showCodex`, default off) and "Hide sub-agents" (`hideSub`, default on) filter toggles.
- **Codex-origin sessions**: Only DSH-updated chats (`dshUpdated=true`, tagged "Updated in DSH" / "DSH 已续聊") are selectable. Unchanged or source-missing chats remain locked.
- **Sub-agents**: Hidden by default and nested under parent sessions for organization. Selecting a child sub-agent exports it as a separate independent thread (not merged with parent).
- **Export copies**: Exporting creates brand-new Codex rollouts and thread entries; original Codex conversations are never overwritten.

## Settings (persisted in `~/.dsh/codex-sync.json`)

All toggles are also available in **Plugins → Codex Sync** config card.

```text
/codex-settings
/codex-setting <key> on
/codex-setting <key> off
/auto-import on
/auto-import off
```

Keys: `enableImport`, `autoImport`, `enableInstructions`, `enableConfig`, `enableSkills`, `mcpMirror`.

- `autoImport on` — import incrementally at the next startup session.
- `enableSkills` — live-mount `~/.codex/skills` (edit a SKILL.md, next catalog scan picks it up).
- `mcpMirror` — auto-mirror `[mcp_servers.*]` from `~/.codex/config.toml` (takes effect after DSH restart).

## MCP

```text
/mcp-status
```

Shows each mirrored server and why (mounted / denied / silent / failed).

Reverse bridge (Codex can search/install DSH plugins):

```bash
npx dsh-codex-sync codex-install
dsh-codex-sync doctor
```

## Rollback / clear all

The Codex Sync card has two separate actions:

- **回滚上次导入** — deletes only the latest run's newly imported ids (`importedIds`); updated sessions stay; no earlier run is searched. Use `/dsh-codex-sync/syncstate` or let the UI read it first. Agent tool: `codex_sync_rollback` (needs `confirm: true`).
- **完全清空** — removes all imported `codex-*` sessions, project decisions, section snapshots, run history and created-workspace records; native sessions, the ignore list and Codex source data are preserved. Agent tool: `codex_sync_reset` with `scope: "all"` and `confirm: true`.

Both skip live sessions (close them / restart DSH and retry) and keep sessions continued in DSH as the latest version (`keptContinued`); the result reports actual removed/failed counts.

## How to help the user

1. If they say they want to sync/import Codex chats: run `/import-codex --dry-run` or `codex_sync_preview`, summarize counts, then `/import-codex` / `codex_sync_import` after they confirm.
2. If they want it automatic: `/auto-import on`.
3. If MCP tools from Codex are missing: `/mcp-status`, then explain deny lists / restart after `mcpMirror`.
4. Do not invent extra flags. Do not import sub-agents or attached/forked side threads unless asked.
