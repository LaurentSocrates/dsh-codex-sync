# Verified DSH runtime compatibility

This fork is maintained for **DeepSeek Harness `0.3.0-rc.2`**:

- `package.json` declares `engines.dsh: "^0.3.0-rc.2"` and `engines.node: ">=22.5"`.
- Imported sessions are written in the current DSH session format (v4) through the
  host's production migration/catalog packages. Development-only migration
  packages must not be installed into a production profile as a fix.
- Codex metadata is read from `~/.codex/state_N.sqlite` (auto-discovered) and, for
  the 0.17x sidebar layout, `~/.codex/.codex-global-state.sqlite`
  (`sidebar-custom-sections-v3`); legacy `thread_sections` and
  `.codex-global-state.json` are used as fallbacks.

The optional MCP client peer accepts the 0.3.0-rc line; this does not claim
compatibility with every future 0.3 release or prove full MCP mirroring
acceptance.

Use a profile dependency plus the bundle patch insert, as in
`examples/web-profile.cordis.patch.yml`. Do not also add the same bundle to
`dsh.profile.bundles`. Verify installation and actual activation without
`plugin allow-version`; a composed configuration alone is insufficient.

Installation from the Git-backed plugin index is documented in the README
(`https://github.com/LaurentSocrates/dsh-codex-sync`). Node 20 required the
`zstd` executable for checksummed compression; this fork requires Node >=22.5
and uses the native Zstandard API where available. The repair CLI still
requires `zstd` for decompression.
