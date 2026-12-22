/**
 * DSH → Codex session export.
 *
 * Writes a new Codex rollout JSONL and registers it in state_5.sqlite +
 * session_index.jsonl so Codex Desktop's thread list can see it.
 * Not a round-trip: tool traces and the original thread id are not restored.
 *
 * @module dsh-codex-sync/export-codex
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { randomFillSync } from 'node:crypto'
import { listCodexSessions, parseCodexSession } from './codex-reader.mjs'
import { normalizePersistence } from './persistence-facade.mjs'
import { readCodexState } from './codex-state.mjs'
import { readExportMap, writeExportMap, recordExport } from './export-map.mjs'

const require = createRequire(import.meta.url)
let DatabaseSync
try {
  ({ DatabaseSync } = require('node:sqlite'))
} catch {
  DatabaseSync = undefined
}

function uuidv7() {
  const b = Buffer.alloc(16)
  const t = BigInt(Date.now())
  b.writeUInt32BE(Number((t >> 16n) & 0xffffffffn), 0)
  b.writeUInt16BE(Number(t & 0xffffn), 4)
  randomFillSync(b, 6, 10)
  b[6] = (b[6] & 0x0f) | 0x70
  b[8] = (b[8] & 0x3f) | 0x80
  const h = b.toString('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Fixed prefix for Codex projects created from DSH-only workspaces. */
export const DSH_MIGRATED_PROJECT_PREFIX = '[DSH迁移] '

function normalizeCwd(value) {
  if (typeof value !== 'string' || value.trim() === '') return ''
  return value.trim().replace(/\/+$/u, '') || '/'
}

/** Find the Codex project whose root best matches cwd (exact root wins). */
export function findCodexProjectForCwd(projects, cwd) {
  const target = normalizeCwd(cwd)
  if (!target) return null
  let best = null
  for (const project of projects || []) {
    for (const rawRoot of project.roots || []) {
      const root = normalizeCwd(rawRoot)
      if (!root) continue
      const matches = target === root || root === '/' || target.startsWith(root.endsWith('/') ? root : `${root}/`)
      if (!matches) continue
      const rank = [target === root ? 1 : 0, root.length]
      if (best === null || rank[0] > best.rank[0] || (rank[0] === best.rank[0] && rank[1] > best.rank[1])) {
        best = { rank, project, root }
      }
    }
  }
  return best ? { project: best.project, root: best.root } : null
}

/**
 * Reuse the matching Codex project, or create a `[DSH迁移] <workspace>`
 * project (projects + project_roots) for a DSH-only workspace.
 */
export function ensureCodexProjectForCwd(codexHome, cwd) {
  const target = normalizeCwd(cwd)
  if (!target) return { projectId: null, projectName: null, created: false }
  const state = readCodexState(codexHome)
  const projects = state.projects || []
  const match = findCodexProjectForCwd(projects, target)
  if (match) return { projectId: match.project.id, projectName: match.project.name, created: false }
  const dbPath = state.stateDbPath
  if (!dbPath || !existsSync(dbPath) || DatabaseSync === undefined) {
    return { projectId: null, projectName: null, created: false, error: 'Codex state DB unavailable' }
  }
  const label = target.split('/').filter(Boolean).pop() || target
  let name = `${DSH_MIGRATED_PROJECT_PREFIX}${label}`
  const names = new Set(projects.map((project) => project.name))
  if (names.has(name)) {
    let n = 2
    while (names.has(`${name} (${n})`)) n += 1
    name = `${name} (${n})`
  }
  const now = Date.now()
  const id = uuidv7()
  const position = Math.max(-1, ...projects.map((project) => Number(project.position) || 0)) + 1
  let connection
  try {
    connection = new DatabaseSync(dbPath)
    connection.exec('PRAGMA busy_timeout = 3000')
    const projectCols = new Set(connection.prepare('PRAGMA table_info(projects)').all().map((column) => column.name))
    const rootCols = new Set(connection.prepare('PRAGMA table_info(project_roots)').all().map((column) => column.name))
    const requiredProjects = ['id', 'name', 'metadata', 'position', 'created_at_ms', 'updated_at_ms']
    const requiredRoots = ['project_id', 'position', 'path']
    if (requiredProjects.some((column) => !projectCols.has(column)) || requiredRoots.some((column) => !rootCols.has(column))) {
      return { projectId: null, projectName: null, created: false, error: 'Codex projects schema unsupported' }
    }
    connection.exec('BEGIN IMMEDIATE')
    try {
      connection.prepare('INSERT INTO projects (id, name, metadata, position, created_at_ms, updated_at_ms) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, name, '{}', position, now, now)
      connection.prepare('INSERT INTO project_roots (project_id, position, path) VALUES (?, ?, ?)')
        .run(id, 0, target)
      connection.exec('COMMIT')
    } catch (writeError) {
      try { connection.exec('ROLLBACK') } catch { /* ignore */ }
      throw writeError
    }
    return { projectId: id, projectName: name, created: true }
  } catch (error) {
    return { projectId: null, projectName: null, created: false, error: String(error?.message ?? error) }
  } finally {
    try { connection?.close?.() } catch { /* ignore */ }
  }
}

function sqlQuote(s) {
  return `'${String(s ?? '').replace(/'/gu, "''")}'`
}

function skipUserText(text) {
  const t = text.trim()
  return t.startsWith('<system-reminder>')
    || t.startsWith('Current runtime context.')
    || t.startsWith('<environment_context>')
}

function iso(ms) {
  const n = typeof ms === 'number' && Number.isFinite(ms) ? ms : Date.now()
  return new Date(n).toISOString()
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function rolloutPath(codexHome, createdAt, uuid) {
  const d = new Date(createdAt)
  const y = d.getUTCFullYear()
  const m = pad(d.getUTCMonth() + 1)
  const day = pad(d.getUTCDate())
  const stamp = `${y}-${m}-${day}T${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}-${pad(d.getUTCSeconds())}`
  const dir = join(codexHome, 'sessions', String(y), m, day)
  return join(dir, `rollout-${stamp}-${uuid}.jsonl`)
}

function blockText(blocks) {
  if (!Array.isArray(blocks)) return ''
  return blocks.map((b) => (typeof b?.text === 'string' ? b.text : '')).join('')
}

function eventUserText(event) {
  return blockText(event?.data?.content)
}

function eventAssistantText(event) {
  const inner = event?.data?.message?.content ?? event?.data?.content
  return blockText(inner)
}

/**
 * Fold a DSH event log into Codex response_item messages (text only).
 * @param {object[]} events
 */
export function dshEventsToCodexMessages(events) {
  const out = []
  for (const event of events ?? []) {
    if (event.type === 'user/message') {
      const text = eventUserText(event).trim()
      if (text && !skipUserText(text)) out.push({ role: 'user', text, time: event.time ?? Date.now() })
    } else if (event.type === 'assistant/message') {
      const text = eventAssistantText(event).trim()
      if (text) out.push({ role: 'assistant', text, time: event.time ?? Date.now() })
    }
  }
  return out
}

function line(ordinal, type, payload, timestamp) {
  return JSON.stringify({ timestamp, ordinal, type, payload })
}

let detectedCliVersion
function detectCodexCliVersion() {
  if (detectedCliVersion !== undefined) return detectedCliVersion
  try {
    const out = execFileSync('codex', ['--version'], { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', timeout: 2500 })
    const match = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/u.exec(out)
    detectedCliVersion = match ? match[1] : '0.149.0-alpha.4'
  } catch {
    detectedCliVersion = '0.149.0-alpha.4'
  }
  return detectedCliVersion
}

export function messageSignature(messages) {
  const hash = createHash('sha256')
  for (const message of messages || []) {
    hash.update(`${message.role === 'assistant' ? 'assistant' : 'user'}\0${message.text ?? ''}\n`)
  }
  return hash.digest('hex')
}

/**
 * Build JSONL text for one exported session.
 */
export function buildRolloutJsonl({ uuid, cwd, createdAt, messages, cliVersion }) {
  const ts0 = iso(createdAt)
  const lines = []
  let ord = 0
  lines.push(line(ord++, 'session_meta', {
    session_id: uuid,
    id: uuid,
    timestamp: ts0,
    cwd: cwd || process.cwd(),
    originator: 'Codex Desktop',
    cli_version: cliVersion || '0.149.0-alpha.4',
    source: 'vscode',
    thread_source: 'user',
    model_provider: 'openai',
    history_mode: 'legacy',
  }, ts0))
  let t = createdAt
  let turnN = 0
  const bump = () => { t += 1; return iso(t) }
  const startedAt = Math.floor(createdAt / 1000)
  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'assistant' : 'user'
    if (role === 'user') turnN += 1
    const turnId = `${uuid}-turn-${turnN || 1}`
    const ts = bump()
    const ms = t
    const itemId = `${uuid}-${ord}`
    if (role === 'user') {
      lines.push(line(ord++, 'event_msg', {
        type: 'task_started',
        turn_id: turnId,
        started_at: Math.floor(ms / 1000),
        model_context_window: 950000,
        collaboration_mode_kind: 'default',
      }, ts))
      lines.push(line(ord++, 'response_item', {
        type: 'message',
        id: `msg_${itemId}`,
        role: 'user',
        content: [{ type: 'input_text', text: msg.text }],
        internal_chat_message_metadata_passthrough: { turn_id: turnId },
      }, ts))
      lines.push(line(ord++, 'event_msg', {
        type: 'user_message',
        client_id: uuidv7(),
        message: msg.text,
        images: [],
        local_images: [],
        audio: [],
        local_audio: [],
        text_elements: [],
      }, ts))
    } else {
      lines.push(line(ord++, 'response_item', {
        type: 'message',
        id: `msg_${itemId}`,
        role: 'assistant',
        content: [{ type: 'output_text', text: msg.text }],
        phase: 'final_answer',
        internal_chat_message_metadata_passthrough: { turn_id: turnId },
      }, ts))
      lines.push(line(ord++, 'event_msg', {
        type: 'agent_message',
        message: msg.text,
        phase: 'final_answer',
        memory_citation: null,
      }, ts))
      lines.push(line(ord++, 'event_msg', {
        type: 'task_complete',
        turn_id: turnId,
        last_agent_message: msg.text,
        started_at: startedAt,
        completed_at: Math.floor(ms / 1000),
      }, ts))
    }
  }
  return lines.join('\n') + '\n'
}

export function titleOf(events, fallback) {
  const evts = events ?? []
  for (let i = evts.length - 1; i >= 0; i--) {
    const event = evts[i]
    if (event?.type === 'session/title' && typeof event?.data?.title === 'string') {
      const t = event.data.title.replace(/^\[codex\]\s*/u, '').trim()
      if (t) return t.slice(0, 80)
    }
  }
  for (const event of evts) {
    if (event?.type === 'user/message') {
      const t = eventUserText(event).replace(/\s+/gu, ' ').trim()
      if (t && !skipUserText(t)) return t.slice(0, 80)
    }
  }
  return fallback
}

function firstUserPreview(messages) {
  const u = messages.find((m) => m.role === 'user')
  return (u?.text ?? '').replace(/\s+/gu, ' ').trim().slice(0, 200)
}

function normalizeSignatureText(text) {
  return String(text ?? '')
    .replace(/\r\n/gu, '\n')
    .replace(/\r/gu, '\n')
    .replace(/\s+/gu, ' ')
    .trim()
}

/**
 * Extract comparable message signatures (role + normalized text/reasoning) from DSH events.
 * @param {object[]} events
 */
export function extractDshSignatures(events) {
  const sigs = []
  for (const event of events ?? []) {
    if (event.type === 'user/message') {
      const text = eventUserText(event).trim()
      if (text && !skipUserText(text)) {
        sigs.push({ role: 'user', text: normalizeSignatureText(text) })
      }
    } else if (event.type === 'assistant/message') {
      const inner = event?.data?.message?.content ?? event?.data?.content
      const text = blockText(inner).trim()
      if (text) {
        sigs.push({ role: 'assistant', text: normalizeSignatureText(text) })
      }
    }
  }
  return sigs
}

/**
 * Extract comparable message signatures (role + normalized text/reasoning) from Codex messages.
 * @param {object[]} messages - parsedCodexSession messages
 */
export function extractCodexSignatures(messages) {
  const sigs = []
  for (const msg of messages ?? []) {
    const role = msg.role === 'assistant' ? 'assistant' : 'user'
    let text = ''
    if (Array.isArray(msg.blocks)) {
      text = msg.blocks
        .filter((b) => b.type === 'text' || b.type === 'reasoning')
        .map((b) => b.text ?? '')
        .join('')
        .trim()
    } else if (typeof msg.text === 'string') {
      text = msg.text.trim()
    }
    if (text) {
      sigs.push({ role, text: normalizeSignatureText(text) })
    }
  }
  return sigs
}

/**
 * Get known workspace cwds from Codex SQLite DB and sessions.
 * @param {string} codexHome
 * @returns {Set<string>}
 */
export function getKnownCodexWorkspaces(codexHome) {
  const cwds = new Set()
  const add = (value) => {
    if (typeof value !== 'string' || value.trim() === '') return
    const trimmed = value.trim().replace(/\/+$/u, '') || '/'
    cwds.add(trimmed)
  }
  try {
    const state = readCodexState(codexHome)
    for (const project of state.projects || []) {
      for (const root of project.roots || []) add(root)
      add(project.primaryRoot)
    }
    for (const thread of state.threads?.values?.() || []) add(thread.cwd)
  } catch { /* fall through to rollout scan */ }
  // Fallback for a Codex home without a readable state DB: scan rollout cwds.
  if (cwds.size === 0) {
    const sessionsDir = join(codexHome, 'sessions')
    if (existsSync(sessionsDir)) {
      try {
        for (const file of listCodexSessions(sessionsDir)) {
          try {
            const parsed = parseCodexSession(file)
            add(parsed?.header?.cwd)
          } catch { /* skip unreadable */ }
        }
      } catch { /* ignore */ }
    }
  }
  return cwds
}

/**
 * Scan codexHome for session source files and return a map of rawId -> parsed codex session info.
 */
export function buildCodexSourceMap(codexHome) {
  const map = new Map()
  const roots = [
    join(codexHome, 'sessions'),
    join(codexHome, 'archived_sessions'),
  ]
  for (const root of roots) {
    if (!existsSync(root)) continue
    for (const file of listCodexSessions(root)) {
      try {
        const parsed = parseCodexSession(file)
        if (parsed?.header?.id !== undefined) {
          const rawId = String(parsed.header.id)
          // Keep the latest or existing
          if (!map.has(rawId)) {
            map.set(rawId, { file, parsed })
          }
        }
      } catch {
        /* skip unreadable */
      }
    }
  }
  return map
}

/**
 * Compare DSH messages against original Codex messages.
 * Returns { dshUpdated, sourceMissing, dshAddedCount }.
 */
export function compareDshWithCodexSource(dshEvents, sourceInfo) {
  if (!sourceInfo || !sourceInfo.parsed) {
    return { dshUpdated: false, sourceMissing: true, dshAddedCount: 0 }
  }
  const dshSigs = extractDshSignatures(dshEvents)
  const codexSigs = extractCodexSignatures(sourceInfo.parsed.messages)

  let prefixMatch = 0
  while (
    prefixMatch < dshSigs.length &&
    prefixMatch < codexSigs.length &&
    dshSigs[prefixMatch].role === codexSigs[prefixMatch].role &&
    dshSigs[prefixMatch].text === codexSigs[prefixMatch].text
  ) {
    prefixMatch += 1
  }

  // Meaningful DSH messages after common prefix => dshUpdated true and dshAddedCount
  if (dshSigs.length > prefixMatch) {
    return {
      dshUpdated: true,
      sourceMissing: false,
      dshAddedCount: dshSigs.length - prefixMatch,
    }
  }

  // Untouched or no extra DSH messages
  return {
    dshUpdated: false,
    sourceMissing: false,
    dshAddedCount: 0,
  }
}

const THREAD_INSERT_COLUMNS = [
  'id', 'rollout_path', 'created_at', 'updated_at', 'source', 'model_provider', 'cwd', 'title',
  'sandbox_policy', 'approval_mode', 'tokens_used', 'has_user_event', 'archived',
  'cli_version', 'first_user_message', 'thread_source', 'preview', 'recency_at',
  'recency_at_ms', 'history_mode', 'created_at_ms', 'updated_at_ms',
]

/**
 * Register a thread so Codex Desktop lists it.
 * Uses the discovered state_N.sqlite and node:sqlite; reports why indexing
 * failed instead of silently falling back to JSONL-only.
 * @returns {{ok: boolean, error?: string}}
 */
export function indexCodexThreadDetailed(codexHome, { uuid, path, cwd, createdAt, title, firstUser, projectId }) {
  const nowSec = Math.floor((createdAt || Date.now()) / 1000)
  const nowMs = createdAt || Date.now()
  const preview = (firstUser || title || '').slice(0, 200)
  let db
  try {
    db = readCodexState(codexHome).stateDbPath || join(codexHome, 'state_5.sqlite')
  } catch {
    db = join(codexHome, 'state_5.sqlite')
  }
  if (!existsSync(db)) return { ok: false, error: `state DB not found: ${db}` }
  if (DatabaseSync === undefined) return { ok: false, error: 'node:sqlite unavailable' }
  let ok = false
  let error
  let connection
  try {
    connection = new DatabaseSync(db)
    connection.exec('PRAGMA busy_timeout = 3000')
    const columns = connection.prepare('PRAGMA table_info(threads)').all()
    if (columns.length === 0) {
      error = 'threads table missing'
    } else {
      const names = new Set(columns.map((column) => column.name))
      const insertColumns = names.has('project_id') ? [...THREAD_INSERT_COLUMNS, 'project_id'] : THREAD_INSERT_COLUMNS
      const coveredColumns = new Set([...THREAD_INSERT_COLUMNS, 'project_id'])
      const missing = THREAD_INSERT_COLUMNS.filter((name) => !names.has(name))
      if (missing.length > 0) {
        error = `threads missing columns: ${missing.join(', ')}`
      } else {
        const uncovered = columns
          .filter((column) => column.notnull && column.dflt_value === null && column.pk === 0 && !coveredColumns.has(column.name))
          .map((column) => column.name)
        if (uncovered.length > 0) {
          error = `threads requires additional columns: ${uncovered.join(', ')}`
        }
      }
      if (error === undefined) {
        const placeholders = insertColumns.map(() => '?').join(', ')
        const statement = connection.prepare(`INSERT OR REPLACE INTO threads (${insertColumns.join(', ')}) VALUES (${placeholders})`)
        const values = [
          uuid, path, nowSec, nowSec, 'vscode', 'openai', cwd || '', title || 'Imported from DSH',
          '{"type":"disabled"}', 'never', 0, 1, 0,
          detectCodexCliVersion(), preview, 'user', preview, nowSec, nowMs,
          'legacy', nowMs, nowMs,
        ]
        if (insertColumns.includes('project_id')) values.push(projectId || null)
        connection.exec('BEGIN IMMEDIATE')
        try {
          statement.run(...values)
          connection.exec('COMMIT')
          ok = true
        } catch (writeError) {
          try { connection.exec('ROLLBACK') } catch { /* ignore */ }
          error = String(writeError?.message ?? writeError)
        }
      }
    }
  } catch (openError) {
    error = String(openError?.message ?? openError)
  } finally {
    try { connection?.close?.() } catch { /* ignore */ }
  }
  try {
    const indexPath = join(codexHome, 'session_index.jsonl')
    let alreadyIndexed = false
    if (existsSync(indexPath)) {
      for (const raw of readFileSync(indexPath, 'utf8').split('\n')) {
        if (!raw.trim()) continue
        try { if (JSON.parse(raw).id === uuid) { alreadyIndexed = true; break } } catch { /* skip bad line */ }
      }
    }
    if (!alreadyIndexed) {
      appendFileSync(indexPath, `${JSON.stringify({
        id: uuid,
        thread_name: title || 'Imported from DSH',
        updated_at: iso(nowMs),
      })}\n`)
    }
  } catch {
    /* index file optional */
  }
  return ok ? { ok: true } : { ok: false, error: error || 'unknown error' }
}

export function indexCodexThread(codexHome, options) {
  return indexCodexThreadDetailed(codexHome, options).ok
}

/**
 * List DSH sessions as an export catalog (grouped by cwd).
 */
export async function listExportCatalog(persistence, options = {}, codexHome = join(process.env.HOME ?? '', '.codex')) {
  persistence = normalizePersistence(persistence)
  const includeCodex = options.includeCodex === true
  const includeSubagents = options.includeSubagents === true
  const exportMap = readExportMap(options.exportMapPath)

  const metas = (await persistence.list()) || []
  let codexSourceMap = null
  if (includeCodex) {
    codexSourceMap = buildCodexSourceMap(codexHome)
  }

  const flatNodes = []
  for (const meta of metas) {
    const isCodex = String(meta.id).startsWith('codex-')
    const isNativeSubagent = meta.origin === 'subagent' || (typeof meta.delegationDepth === 'number' && meta.delegationDepth > 0)
    
    // Default excludes codex-* sessions unless includeCodex is true
    if (isCodex && !includeCodex) continue

    let events = []
    let title = meta.id
    let messageCount = 0
    if (typeof persistence.inspect === 'function') {
      try {
        const view = await persistence.inspect(meta.id)
        events = view?.events ?? []
        title = titleOf(events, meta.id)
        messageCount = dshEventsToCodexMessages(events).length
      } catch {
        /* fallback title = meta.id, messageCount = 0 */
      }
    }

    // Skip empty sessions with 0 messages (e.g. newly created blank session where user never spoke)
    if (messageCount === 0) continue

    let isSubagent = false
    let parentId = null
    let alreadyCodex = false
    let fromCodex = false
    let dshUpdated = false
    let sourceMissing = false
    let dshAddedCount = 0

    if (isCodex) {
      alreadyCodex = true
      fromCodex = true
      const rawId = String(meta.id).replace(/^codex-/u, '')
      const sourceInfo = codexSourceMap?.get(rawId)
      const comparison = compareDshWithCodexSource(events, sourceInfo)
      dshUpdated = comparison.dshUpdated
      sourceMissing = comparison.sourceMissing
      dshAddedCount = comparison.dshAddedCount

      if (sourceInfo?.parsed?.header?.parentThreadId) {
        isSubagent = true
        parentId = `codex-${sourceInfo.parsed.header.parentThreadId}`
      }
    } else if (isNativeSubagent) {
      isSubagent = true
      parentId = meta.parentSession ? String(meta.parentSession) : null
    }

    // Default excludes subagents unless includeSubagents is true
    if (isSubagent && !includeSubagents) continue

    flatNodes.push({
      id: meta.id,
      cwd: typeof meta.cwd === 'string' ? meta.cwd : null,
      createdAt: meta.createdAt ?? 0,
      title,
      messageCount,
      alreadyCodex,
      fromCodex,
      dshUpdated,
      sourceMissing,
      dshAddedCount,
      parentId,
      isSubagent,
      alreadyExported: Boolean(exportMap.exports?.[meta.id]),
      exportedAt: exportMap.exports?.[meta.id]?.exportedAt ?? null,
      children: [],
    })
  }

  // Nest children under parent when includeSubagents is true
  const nodeMap = new Map(flatNodes.map((n) => [n.id, n]))
  const rootNodes = []
  for (const node of flatNodes) {
    if (includeSubagents && node.parentId && nodeMap.has(node.parentId)) {
      nodeMap.get(node.parentId).children.push(node)
    } else {
      rootNodes.push(node)
    }
  }

  const groups = new Map()
  for (const node of rootNodes) {
    const key = node.cwd ?? ''
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(node)
  }

  const sortNodes = (nodes) => {
    nodes.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
    for (const node of nodes) {
      if (node.children.length > 0) {
        sortNodes(node.children)
      }
    }
  }

  const knownCodexCwds = getKnownCodexWorkspaces(codexHome)

  const projects = []
  for (const [cwd, sessions] of groups) {
    const parts = cwd.replace(/\\/gu, '/').split('/').filter(Boolean)
    const isCodexWorkspace = Boolean(cwd && (knownCodexCwds.size === 0 || knownCodexCwds.has(cwd)))
    for (const node of sessions) {
      node.isCodexWorkspace = isCodexWorkspace
    }
    sortNodes(sessions)
    projects.push({
      cwd: cwd || null,
      label: parts[parts.length - 1] || '(no project)',
      sessions,
      isCodexWorkspace,
    })
  }
  projects.sort((a, b) => (b.sessions[0]?.createdAt ?? 0) - (a.sessions[0]?.createdAt ?? 0))
  return { projects }
}

/**
 * Export selected DSH sessions to new Codex rollouts + thread index.
 */
export async function exportToCodex(persistence, options = {}, codexHome = join(process.env.HOME ?? '', '.codex')) {
  persistence = normalizePersistence(persistence)
  const dryRun = options.dryRun === true
  const force = options.force === true
  const mapPath = options.exportMapPath
  const want = Array.isArray(options.ids) && options.ids.length > 0 ? new Set(options.ids) : null
  const metas = (await persistence.list()) || []
  const lines = []
  if (dryRun) lines.push('[codex] export dry-run: no files will be written')
  const exportMap = readExportMap(mapPath)
  let exported = 0
  let skipped = 0
  let empty = 0

  let codexSourceMap = null
  const getCodexSourceMap = () => {
    if (!codexSourceMap) {
      codexSourceMap = buildCodexSourceMap(codexHome)
    }
    return codexSourceMap
  }

  let cachedProjects
  const getProjects = () => {
    if (cachedProjects === undefined) {
      try { cachedProjects = readCodexState(codexHome).projects || [] } catch { cachedProjects = [] }
    }
    return cachedProjects
  }

  for (const meta of metas) {
    if (want && !want.has(meta.id)) continue
    const isCodex = String(meta.id).startsWith('codex-')
    let isCodexExportAllowed = false

    if (isCodex) {
      if (want && want.has(meta.id)) {
        let events = []
        try {
          events = (await persistence.inspect(meta.id)).events ?? []
        } catch {
          skipped += 1
          continue
        }
        const rawId = String(meta.id).replace(/^codex-/u, '')
        const sourceInfo = getCodexSourceMap().get(rawId)
        const comparison = compareDshWithCodexSource(events, sourceInfo)
        if (comparison.dshUpdated) {
          isCodexExportAllowed = true
        }
      }
      if (!isCodexExportAllowed) {
        skipped += 1
        lines.push(`  [skip-source] ${meta.id} (already a codex session)`)
        continue
      }
    }

    let events = []
    try {
      events = (await persistence.inspect(meta.id)).events ?? []
    } catch {
      skipped += 1
      continue
    }
    const messages = dshEventsToCodexMessages(events)
    if (messages.length === 0) {
      empty += 1
      continue
    }
    const signature = messageSignature(messages)
    const existingExport = exportMap.exports?.[meta.id]
    if (existingExport && existingExport.signature === signature && !force) {
      skipped += 1
      lines.push(`  [skip-exported] ${meta.id} (already exported as ${existingExport.codexThreadId || 'codex thread'})`)
      continue
    }
    const uuid = uuidv7()
    const createdAt = Date.now()
    const path = rolloutPath(codexHome, createdAt, uuid)
    const title = titleOf(events, meta.id)
    const cwdKey = String(meta.cwd || '').trim().replace(/\/+$/u, '') || '/'
    let projectId = null
    let workspaceNote = ''
    if (dryRun && meta.cwd && !findCodexProjectForCwd(getProjects(), meta.cwd)) {
      const label = cwdKey.split('/').filter(Boolean).pop() || cwdKey
      workspaceNote = `  (workspace not yet in Codex — would create project "${DSH_MIGRATED_PROJECT_PREFIX}${label}")`
    }
    const body = buildRolloutJsonl({
      uuid,
      cwd: meta.cwd,
      createdAt,
      messages,
      cliVersion: detectCodexCliVersion(),
    })
    const copyNote = isCodex ? ' (new copy; original Codex thread not overwritten)' : ''
    if (dryRun) {
      exported += 1
      lines.push(`  [would-export] ${meta.id}  ${messages.length} messages -> ${path}${copyNote}${workspaceNote}`)
      continue
    }
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, body)
    if (meta.cwd) {
      const projectResult = ensureCodexProjectForCwd(codexHome, meta.cwd)
      projectId = projectResult.projectId
      if (projectResult.created) {
        cachedProjects = undefined
        workspaceNote = `  (created Codex project "${projectResult.projectName}")`
      } else if (projectResult.error) {
        workspaceNote = `  (project not created: ${projectResult.error})`
      } else {
        workspaceNote = ''
      }
    }
    const indexResult = indexCodexThreadDetailed(codexHome, {
      uuid,
      path,
      cwd: meta.cwd || '',
      createdAt,
      title,
      firstUser: firstUserPreview(messages),
      projectId,
    })
    recordExport(exportMap, meta.id, {
      codexThreadId: uuid,
      rolloutPath: path,
      exportedAt: Date.now(),
      signature,
      messageCount: messages.length,
      ...(projectId ? { projectId } : {}),
    }, mapPath)
    exported += 1
    lines.push(`  [exported] ${meta.id}  ${messages.length} messages -> ${path}${copyNote}${workspaceNote}${indexResult.ok ? '  (indexed)' : `  (jsonl only — ${indexResult.error || 'restart Codex'})`}`)
  }
  lines.push(`[codex] export: ${dryRun ? 'would-export' : 'exported'} ${exported}, skipped ${skipped}, empty ${empty}`)
  return lines
}
