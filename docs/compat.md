# Codex → DSH compatibility

What this plugin syncs from OpenAI Codex into DeepSeek Harness.

| Codex source | Destination in DSH | Default | Notes |
|---|---|---|---|
| `~/.codex/skills/*/SKILL.md` | First-class `ctx.skills` provider (`codex`) | **on** (`enableSkills`) | kebab-case names; rank below bundled DSH skills. Toggle in Plugins → Codex Sync. |
| `~/.codex/instructions.md` or `AGENTS.md` | System-prompt section | **on** (`enableInstructions`) | Re-read on every prompt assembly. |
| `~/.codex/config.toml` model fields | System-prompt summary | **on** (`enableConfig`) | Same live re-read. |
| `[mcp_servers.*]` in `config.toml` | Mirrored MCP clients | **on** (`mcpMirror`) | Live file watch. Deny/silent lists apply. Restart DSH after toggling. |
| Reverse MCP (`codex-install`) | `[mcp_servers.dsh-plugins]` in Codex | one-shot CLI | Gives Codex `dsh_plugin_*` tools. |
| `~/.codex/sessions/**/rollout-*.jsonl(.zst)` | Resumable DSH sessions (`codex-<id>`) | import commands / UI | Idempotent. Real tool traces. Image fragments cleaned. Size guard on huge rollouts. |
| Sub-agent rollouts | Optional | filtered by default | Keeps the session list focused. `/import-codex --include-subagents` or `importSubagents: true` includes them. |
| Attached / forked side threads (`attached_thread` / `forked_from_id` / `attached_thread_parent_id`) | Optional | filtered by default | `/import-codex --include-attached-threads` or `includeAttachedThreads: true` includes them. |
| Archived Codex threads | Optional | filtered by default | `/import-codex --include-archived`, `includeArchived: true`, or the standalone-tab toggle includes them. |
| Codex projects / custom sections (`state_N.sqlite` + `.codex-global-state.sqlite` `sidebar-custom-sections-v3`) | DSH workspace binding + Sidebar Sections | on | Projects bind by primary root; section `codex:thread:*` and `codex:project:*` items are expanded; empty sections are snapshotted. |
| Reasoning summaries | Assistant messages | on | Plaintext / `summary` blocks fold into the imported turn. |

## Import preview

```text
/import-codex --dry-run
```

Prints `[would-import]` lines and the same counters as a real run. **No sessions are written.** Then:

```text
/import-codex
/import-codex --include-subagents
/import-codex --include-attached-threads
/import-codex --include-archived
/import-codex --limit 20 --project my-app --since 2026-08-01
```

`--include-subagents`, `--include-attached-threads` and `--include-archived` can also be passed to the `codex_sync_import` agent tool (`includeSubagents`, `includeAttachedThreads`, `includeArchived`).

## DSH → Codex Export (main 1.8.5: basic export)

DSH sessions can be exported back to Codex as rollout JSONL files and indexed in `state_5.sqlite`:

- **Source filter toggle**: "From Codex" (`showCodex`, default off) allows showing chats that originated from Codex alongside native DSH sessions.
- **Selectable rules**: Only DSH-updated Codex-origin chats (`dshUpdated=true`, tagged "Updated in DSH" / "DSH 已续聊") are selectable. Unchanged or source-missing Codex chats remain grayed out and locked. Native DSH sessions are selectable.
- **Independent copy**: Every export creates a brand-new Codex rollout (new uuid) and thread entry. It never overwrites the original Codex thread.
- **Sub-agents**: Hidden by default (`hideSub`, default on) and nested under their parent sessions for organization. Selecting a child sub-agent exports it as a separate standalone Codex thread (no merge with parent).

The enhanced export (state_N discovery, schema checks, duplicate suppression, `[DSH迁移]` project auto-creation and `codex_sync_export*` tools) is developed on `feat/dsh-to-codex` and is not part of main 1.8.5.


Runtime package versions and default activation checks are described in [COMPATIBILITY.md](COMPATIBILITY.md).

Reverse export preserves user and assistant text; it does not reconstruct tool traces or the original thread id. Use the native DSH archive export to retain the stored event log.
