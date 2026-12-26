/**
 * Read Codex's own project / section / thread metadata.
 *
 * Codex Desktop keeps two generations of project metadata:
 *   - legacy: ~/.codex/.codex-global-state.json (local-projects,
 *     thread-project-assignments, project-order)
 *   - current: ~/.codex/state_5.sqlite (projects, project_roots,
 *     thread_sections, threads)
 *
 * The SQLite database is authoritative when present. The legacy JSON adds
 * project records and thread assignments that have not been migrated yet.
 * Everything here is read-only.
 */

import { createRequire } from 'node:module'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire(import.meta.url)

let DatabaseSync
try {
  ({ DatabaseSync } = require('node:sqlite'))
} catch {
  DatabaseSync = undefined
}

function parseJson(text, fallback) {
  try {
    return JSON.parse(text)
  } catch {
    return fallback
  }
}

function normalizePath(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/\/+$/u, '') || '/'
}

function pathMatches(cwd, root) {
  if (!cwd || !root || root === '/') return cwd === root
  return cwd === root || cwd.startsWith(`${root}/`)
}

function readLegacyState(codexHome) {
  const path = join(codexHome, '.codex-global-state.json')
  try {
    return parseJson(readFileSync(path, 'utf8'), {}) || {}
  } catch {
    return {}
  }
}

function readCustomSections(codexHome) {
  if (DatabaseSync === undefined) return null
  const dbPath = join(codexHome, '.codex-global-state.sqlite')
  if (!existsSync(dbPath)) return null
  let db
  try {
    db = new DatabaseSync(dbPath)
    const rows = db.prepare("SELECT key, value FROM settings WHERE key LIKE 'sidebar-custom-sections-%'").all()
    rows.sort((a, b) => String(b.key).localeCompare(String(a.key)))
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.value)
        for (const value of Object.values(parsed || {})) {
          if (value && Array.isArray(value.sections) && value.sections.length > 0) {
            return { sections: value.sections, sectionOrder: Array.isArray(value.sectionOrder) ? value.sectionOrder : [] }
          }
        }
      } catch { /* try next version */ }
    }
  } catch { /* older Codex build without this DB */ } finally {
    try { db?.close() } catch { /* ignore */ }
  }
  return null
}

function readSqliteState(codexHome) {
  if (DatabaseSync === undefined) return null
  let candidates = []
  try {
    candidates = readdirSync(codexHome)
      .map((name) => {
        const match = /^state_(\d+)\.sqlite$/u.exec(name)
        return match ? { name, version: Number(match[1]) } : null
      })
      .filter(Boolean)
      .sort((a, b) => b.version - a.version)
      .map((entry) => join(codexHome, entry.name))
  } catch { /* no codex home */ }
  const dbPath = candidates.find((candidate) => existsSync(candidate))
  if (!dbPath) return null
  const out = { projects: [], roots: [], sections: [], threads: [], dbPath, warnings: [] }
  const db = new DatabaseSync(dbPath)
  try {
    let tableNames = []
    try {
      tableNames = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name)
    } catch { /* ignore */ }
    const tableSet = new Set(tableNames)
    const required = ['projects', 'project_roots', 'threads']
    for (const table of required) {
      if (!tableSet.has(table)) out.warnings.push(`missing table: ${table}`)
    }
    const checkColumns = (table, expected) => {
      if (!tableSet.has(table)) return
      try {
        const cols = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name))
        const missing = expected.filter((name) => !cols.has(name))
        if (missing.length > 0) out.warnings.push(`${table} missing columns: ${missing.join(', ')}`)
      } catch { /* ignore */ }
    }
    checkColumns('projects', ['id', 'name', 'position'])
    checkColumns('project_roots', ['project_id', 'position', 'path'])
    checkColumns('threads', ['id', 'cwd', 'archived', 'name', 'thread_section_id', 'project_id'])
    checkColumns('thread_sections', ['id', 'name'])
    try {
      for (const row of db.prepare('SELECT * FROM projects ORDER BY position ASC, id ASC').all()) {
        out.projects.push({ ...row })
      }
    } catch { /* older/unrelated db */ }
    try {
      for (const row of db.prepare('SELECT * FROM project_roots ORDER BY project_id ASC, position ASC').all()) {
        out.roots.push({ ...row })
      }
    } catch { /* ignore */ }
    try {
      for (const row of db.prepare('SELECT * FROM thread_sections ORDER BY rowid ASC').all()) {
        out.sections.push({ ...row })
      }
    } catch { /* ignore */ }
    try {
      for (const row of db.prepare('SELECT * FROM threads').all()) {
        out.threads.push({ ...row })
      }
    } catch { /* ignore */ }
  } finally {
    try { db.close() } catch { /* ignore */ }
  }
  return out
}

/**
 * Build the combined Codex metadata view.
 * @param {string} codexHome
 * @returns {{
 *   hasStateDb: boolean,
 *   projects: Array<{id:string,name:string,roots:string[],primaryRoot:string|null,position:number,source:string}>,
 *   sections: Array<{id:string,name:string}>,
 *   threads: Map<string, object>,
 *   assignThreadProject: (rawId:string) => object|null,
 * }}
 */
export function readCodexState(codexHome) {
  const sqlite = readSqliteState(codexHome)
  const legacy = readLegacyState(codexHome)
  const projects = new Map()
  const rootsByProject = new Map()
  const addRoot = (projectId, root, position) => {
    const clean = normalizePath(root)
    if (!clean) return
    if (!rootsByProject.has(projectId)) rootsByProject.set(projectId, [])
    const list = rootsByProject.get(projectId)
    if (!list.some((r) => r.path === clean)) list.push({ path: clean, position })
  }
  if (sqlite) {
    for (const row of sqlite.projects) {
      let metadata = {}
      try {
        metadata = typeof row.metadata === 'string' ? JSON.parse(row.metadata) : (row.metadata ?? {})
      } catch { /* ignore */ }
      projects.set(String(row.id), {
        id: String(row.id),
        name: String(row.name ?? row.id),
        position: Number.isFinite(Number(row.position)) ? Number(row.position) : 9999,
        metadata,
        source: 'sqlite',
      })
    }
    for (const row of sqlite.roots) {
      addRoot(String(row.project_id), row.path, Number(row.position ?? 0))
    }
  }

  const legacyProjects = legacy['local-projects'] || {}
  const legacyMap = {}
  const mappings = legacy['app-server-project-id-by-legacy-project-id-by-host'] || {}
  for (const map of Object.values(mappings)) {
    if (map && typeof map === 'object') Object.assign(legacyMap, map)
  }
  const legacyToApp = (legacyId) => legacyMap[legacyId] || legacyId
  for (const [legacyId, lp] of Object.entries(legacyProjects)) {
    if (!lp || typeof lp !== 'object') continue
    const appId = String(legacyToApp(legacyId))
    const roots = Array.isArray(lp.rootPaths) ? lp.rootPaths : []
    if (!projects.has(appId)) {
      projects.set(appId, {
        id: appId,
        name: String(lp.name ?? appId),
        position: 9000,
        metadata: {},
        source: 'legacy',
        legacyId,
      })
    }
    roots.forEach((path, index) => addRoot(appId, path, index))
  }
  if (sqlite) {
    // SQLite positions win when the same root was also present in legacy JSON.
    for (const [id, list] of rootsByProject) {
      list.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      const project = projects.get(id)
      if (project) project.roots = list.map((r) => r.path)
    }
    for (const project of projects.values()) {
      if (!Array.isArray(project.roots)) project.roots = (rootsByProject.get(project.id) || []).map((r) => r.path)
      project.primaryRoot = project.roots[0] ?? null
    }
  } else {
    for (const project of projects.values()) {
      const list = rootsByProject.get(project.id) || []
      list.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      project.roots = list.map((r) => r.path)
      project.primaryRoot = project.roots[0] ?? null
    }
  }

  const sections = new Map()
  if (sqlite) {
    for (const row of sqlite.sections) {
      sections.set(String(row.id), { id: String(row.id), name: String(row.name ?? '') })
    }
  }

  const legacyAssignments = legacy['thread-project-assignments'] || {}
  const projectProjection = [...projects.values()].sort((a, b) => (a.position ?? 9999) - (b.position ?? 9999))

  const inferProject = (cwd) => {
    if (typeof cwd !== 'string' || cwd.length === 0) return null
    let best = null
    for (const project of projectProjection) {
      const roots = project.roots || []
      for (let i = 0; i < roots.length; i += 1) {
        const root = normalizePath(roots[i])
        if (!pathMatches(cwd, root)) continue
        const rank = [
          project.primaryRoot === root && cwd === root ? 1 : 0,
          root.length,
          -(project.position ?? 9999),
        ]
        if (best === null || rank[0] > best.rank[0] || (rank[0] === best.rank[0] && (rank[1] > best.rank[1] || (rank[1] === best.rank[1] && rank[2] > best.rank[2])))) {
          best = { rank, project }
        }
      }
    }
    return best?.project ?? null
  }

  const threads = new Map()
  const assign = (rawId, projectId) => {
    if (!projectId) return null
    const appId = legacyToApp(String(projectId))
    if (!projects.has(appId)) return null
    return projects.get(appId)
  }
  for (const row of sqlite?.threads || []) {
    const rawId = String(row.id)
    const project = assign(rawId, row.project_id)
      || assign(rawId, legacyAssignments[rawId]?.projectId)
      || inferProject(row.cwd)
    const sectionId = row.thread_section_id ? String(row.thread_section_id) : null
    const section = sectionId ? sections.get(sectionId) : null
    const createdAt = Number.isFinite(Number(row.created_at_ms))
      ? Number(row.created_at_ms)
      : Number.isFinite(Number(row.created_at)) ? Number(row.created_at) * 1000 : undefined
    const updatedAt = Number.isFinite(Number(row.updated_at_ms))
      ? Number(row.updated_at_ms)
      : Number.isFinite(Number(row.updated_at)) ? Number(row.updated_at) * 1000 : undefined
    const recencyAt = Number.isFinite(Number(row.recency_at_ms))
      ? Number(row.recency_at_ms)
      : Number.isFinite(Number(row.recency_at)) ? Number(row.recency_at) * 1000 : undefined
    threads.set(rawId, {
      rawId,
      id: `codex-${rawId}`,
      name: row.name || null,
      title: row.title || null,
      cwd: row.cwd || null,
      archived: Boolean(row.archived),
      sectionId,
      sectionName: section?.name || null,
      projectId: project?.id || null,
      projectName: project?.name || null,
      rolloutPath: row.rollout_path || null,
      createdAt,
      updatedAt,
      recencyAt,
      firstUserMessage: row.first_user_message || null,
      preview: row.preview || null,
      model: row.model || null,
      tokensUsed: Number.isFinite(Number(row.tokens_used)) ? Number(row.tokens_used) : null,
      source: row.source || null,
      threadSource: row.thread_source || null,
      agentNickname: row.agent_nickname || null,
      agentRole: row.agent_role || null,
      attachedThreadParentId: row.attached_thread_parent_id || null,
    })
  }
  // Legacy-only assignments: keep them available as metadata even if the
  // SQLite row is missing (older Codex builds wrote only JSON).
  for (const [rawId, assignment] of Object.entries(legacyAssignments)) {
    if (threads.has(rawId)) continue
    const project = assign(rawId, assignment?.projectId)
    threads.set(rawId, {
      rawId,
      id: `codex-${rawId}`,
      name: null,
      title: null,
      cwd: null,
      archived: false,
      sectionId: null,
      sectionName: null,
      projectId: project?.id || null,
      projectName: project?.name || null,
      rolloutPath: null,
      createdAt: undefined,
      updatedAt: undefined,
      recencyAt: undefined,
      firstUserMessage: null,
      preview: null,
      model: null,
      tokensUsed: null,
      source: null,
      threadSource: null,
      agentNickname: null,
      agentRole: null,
      attachedThreadParentId: null,
      legacyOnly: true,
    })
  }

  // Codex 0.17x stores user-defined sidebar sections in
  // `.codex-global-state.sqlite` (`sidebar-custom-sections-v3`). A section can
  // hold individual threads and/or whole projects, so expand itemKeys into
  // thread membership. Fall back to the legacy thread_sections table above.
  try {
    const custom = readCustomSections(codexHome)
    if (custom?.sections?.length) {
      const maps = legacy['app-server-project-id-by-legacy-project-id-by-host'] || {}
      const legacyToApp = (id) => {
        for (const map of Object.values(maps)) {
          if (map && typeof map === 'object' && map[id]) return String(map[id])
        }
        return String(id)
      }
      const order = new Map((custom.sectionOrder || []).map((key, index) => [String(key).replace(/^custom:/u, ''), index]))
      const ordered = [...custom.sections].sort((a, b) => {
        const ai = order.has(String(a.id)) ? order.get(String(a.id)) : 9999
        const bi = order.has(String(b.id)) ? order.get(String(b.id)) : 9999
        return ai - bi
      })
      const nextSections = new Map()
      for (const entry of ordered) {
        const threadIds = new Set()
        for (const key of entry.itemKeys || []) {
          const rawKey = String(key)
          if (rawKey.startsWith('codex:thread:')) {
            const rawId = rawKey.slice(rawKey.lastIndexOf(':') + 1)
            if (threads.has(rawId)) threadIds.add(rawId)
          } else if (rawKey.startsWith('codex:project:')) {
            const projectKey = rawKey.slice('codex:project:'.length)
            const appId = legacyToApp(projectKey)
            for (const [rawId, thread] of threads) {
              if (thread.projectId === appId || thread.projectId === projectKey) threadIds.add(rawId)
            }
          }
        }
        const id = String(entry.hostSectionIds?.local || entry.id)
        const section = { id, name: String(entry.name || id), threadIds: [...threadIds] }
        nextSections.set(id, section)
        for (const rawId of threadIds) {
          const thread = threads.get(rawId)
          if (thread && !thread.sectionId) {
            thread.sectionId = section.id
            thread.sectionName = section.name
          }
        }
      }
      sections.clear()
      for (const [id, section] of nextSections) sections.set(id, section)
    }
  } catch { /* keep legacy sections */ }

  return {
    hasStateDb: Boolean(sqlite),
    stateDbPath: sqlite?.dbPath ?? null,
    warnings: sqlite?.warnings ?? [],
    projects: projectProjection,
    sections: [...sections.values()],
    threads,
    assignThreadProject: (rawId) => threads.get(String(rawId))?.projectId ? projects.get(threads.get(String(rawId)).projectId) || null : null,
    projectForCwd: (cwd) => inferProject(cwd),
  }
}
