/**
 * Durable Codex Sync decisions and import-run history.
 * Lives at `~/.dsh/codex-sync-syncstate.json`.
 */

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'

export function syncStatePath() {
  return join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'codex-sync-syncstate.json')
}

export function readSyncState() {
  try {
    const data = JSON.parse(readFileSync(syncStatePath(), 'utf8'))
    return {
      version: data.version ?? 1,
      projects: data.projects && typeof data.projects === 'object' ? data.projects : {},
      sections: data.sections && typeof data.sections === 'object' ? data.sections : {},
      sessions: data.sessions && typeof data.sessions === 'object' ? data.sessions : {},
      runs: Array.isArray(data.runs) ? data.runs : [],
    }
  } catch {
    return { version: 1, projects: {}, sections: {}, sessions: {}, runs: [] }
  }
}

export function writeSyncState(state) {
  const payload = {
    version: 1,
    projects: state.projects || {},
    sections: state.sections || {},
    sessions: state.sessions || {},
    runs: Array.isArray(state.runs) ? state.runs.slice(-50) : [],
  }
  const path = syncStatePath()
  try { mkdirSync(dirname(path), { recursive: true }) } catch { /* ignore */ }
  writeFileSync(path, JSON.stringify(payload, null, 2))
  return payload
}

export function setProjectDecision(projectId, decision) {
  const state = readSyncState()
  state.projects[String(projectId)] = {
    ...(state.projects[String(projectId)] || {}),
    ...decision,
    confirmedAt: Date.now(),
  }
  writeSyncState(state)
  return state.projects[String(projectId)]
}

export function setSessionBaseline(sessionId, baseline) {
  const state = readSyncState()
  state.sessions[String(sessionId)] = { ...(state.sessions[String(sessionId)] || {}), ...baseline }
  writeSyncState(state)
  return state.sessions[String(sessionId)]
}

export function clearProjectDecision(projectId) {
  const state = readSyncState()
  delete state.projects[String(projectId)]
  writeSyncState(state)
}

export function saveSectionSnapshot(sections) {
  const state = readSyncState()
  const next = {}
  let order = 0
  for (const section of sections) {
    next[String(section.id)] = { name: section.name, order: section.order ?? order++ }
  }
  state.sections = next
  writeSyncState(state)
  return next
}

export function recordRun(entry) {
  const state = readSyncState()
  const run = {
    id: `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: Date.now(),
    importedIds: Array.isArray(entry.importedIds) ? entry.importedIds : [],
    updatedIds: Array.isArray(entry.updatedIds) ? entry.updatedIds : [],
    projectIds: [...new Set(entry.projectIds || [])],
    sectionIds: [...new Set(entry.sectionIds || [])],
    mode: entry.mode || 'interactive',
  }
  state.runs.push(run)
  writeSyncState(state)
  return run
}

export function markRunRolledBack(runId, note) {
  const state = readSyncState()
  const run = state.runs.find((r) => r.id === runId)
  if (run) run.rolledBack = { at: Date.now(), note: note || '' }
  writeSyncState(state)
}
