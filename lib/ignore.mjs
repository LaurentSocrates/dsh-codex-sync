/**
 * Project/session ignore list for Codex Sync, persisted in
 * `~/.dsh/codex-sync-ignore.json`.
 *
 * Two levels only (per product decision): `projects` (Codex project ids) and
 * `sessions` (Codex raw thread ids, without the `codex-` prefix).
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'

export function ignoreStatePath() {
  return join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'codex-sync-ignore.json')
}

export function readIgnoreState() {
  try {
    const data = JSON.parse(readFileSync(ignoreStatePath(), 'utf8'))
    return {
      projects: new Set(Array.isArray(data.projects) ? data.projects.map(String) : []),
      sessions: new Set(Array.isArray(data.sessions) ? data.sessions.map(String) : []),
    }
  } catch {
    return { projects: new Set(), sessions: new Set() }
  }
}

export function writeIgnoreState(state) {
  const payload = {
    projects: [...(state.projects || [])].sort(),
    sessions: [...(state.sessions || [])].sort(),
  }
  const path = ignoreStatePath()
  try { mkdirSync(dirname(path), { recursive: true }) } catch { /* ignore */ }
  writeFileSync(path, JSON.stringify(payload, null, 2))
  return payload
}

export function setIgnore(kind, id, on) {
  const state = readIgnoreState()
  const set = kind === 'project' ? state.projects : state.sessions
  if (on) set.add(String(id))
  else set.delete(String(id))
  const payload = writeIgnoreState(state)
  return {
    projects: payload.projects,
    sessions: payload.sessions,
  }
}

export function effectiveIgnored({ projectId, rawId }) {
  const state = readIgnoreState()
  if (projectId && state.projects.has(String(projectId))) return true
  if (rawId && state.sessions.has(String(rawId))) return true
  return false
}
