/**
 * DSH → Codex export mapping so repeated exports don't create duplicate
 * Codex threads. Lives at `~/.dsh/codex-sync-exports.json`.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'

export function exportMapPath() {
  return join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'codex-sync-exports.json')
}

export function readExportMap(path = exportMapPath()) {
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'))
    return data && typeof data === 'object' && data.exports && typeof data.exports === 'object'
      ? { version: data.version ?? 1, exports: data.exports }
      : { version: 1, exports: {} }
  } catch {
    return { version: 1, exports: {} }
  }
}

export function writeExportMap(map, path = exportMapPath()) {
  const payload = { version: 1, exports: map?.exports ?? {} }
  try { mkdirSync(dirname(path), { recursive: true }) } catch { /* ignore */ }
  writeFileSync(path, JSON.stringify(payload, null, 2))
  return payload
}

export function recordExport(map, dshId, record, path = exportMapPath()) {
  map.exports[String(dshId)] = { ...record }
  writeExportMap(map, path)
  return map.exports[String(dshId)]
}
