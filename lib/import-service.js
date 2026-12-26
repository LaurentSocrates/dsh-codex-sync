/**
 * Codex session import for dsh.
 *
 * Adapted from dsh-import-agents (c) Chang-Tong / dongzhangust, MIT, with two
 * field-hardened fixes:
 *   1. SIZE GUARD — rollout files larger than `maxSessionBytes` (default
 *      256 MiB) are skipped with a note. The stock reader does
 *      `readFileSync(file, 'utf8')`, and a single file >512 MiB makes Node
 *      throw "Cannot create a string longer than 0x1fffffe8 characters",
 *      which aborted the whole import-all (hit in the wild with a 679 MB
 *      Surge-config session).
 *   2. WORKSPACE GAP — after a batch import, every previously-imported
 *      session is re-attached to its cwd workspace, so a partial first run
 *      (e.g. /import-codex --limit 20) can never leave later sessions
 *      stranded in unregistered workspace dirs.
 *
 * Sessions are written through ctx.sessionPersistence (create + append), so
 * they appear in the GUI immediately and are resumable with full history.
 *
 * @module dsh-codex-sync/import-service
 */
import { statSync, realpathSync, existsSync, readdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { listCodexSessions, parseCodexSession, isSubagentThread } from './codex-reader.mjs'
import { readCodexState, sectionsForThread } from './codex-state.mjs'
import { effectiveIgnored, readIgnoreState } from './ignore.mjs'
import { recordRun, saveSectionSnapshot, setProjectDecision, readSyncState, writeSyncState, clearProjectDecision, markRunRolledBack, setSessionBaseline } from './syncstate.mjs'
import { buildDshEvents, deriveImportTitle } from './convert.mjs'
import { migrateToCurrent } from './session-migrate.mjs'
import { normalizePersistence } from './persistence-facade.mjs'
import { listImportedSessions, workspaceTitle } from './attach-workspaces.mjs'

const DEFAULT_MAX_SESSION_BYTES = 256 * 1024 * 1024

/**
 * Scan Codex rollout files, merge continuation segments per thread, and
 * enrich each candidate with Codex's own project/section/title metadata.
 * Archived threads are skipped unless `includeArchived` is true.
 */
function collectCodexCandidates({ codexHome, state, maxBytes, includeArchived = false, includeSubagents = false, includeAttachedThreads = false, ids = [] }) {
  const files = listCodexSessions(join(codexHome, 'sessions'))
  if (includeArchived) files.push(...listCodexSessions(join(codexHome, 'archived_sessions')))
  let skippedBig = 0
  let unreadable = 0
  let skippedArchived = 0
  let skippedSubagent = 0
  let skippedAttached = 0
  const mergedById = new Map()
  const explicitIds = new Set(ids)
  for (const file of files) {
    let size
    try {
      size = statSync(file).size
    } catch {
      unreadable += 1
      continue
    }
    if (size > maxBytes) {
      skippedBig += 1
      continue
    }
    let parsed
    try {
      parsed = parseCodexSession(file)
    } catch {
      unreadable += 1
      continue
    }
    if (parsed.header.id === undefined) continue
    const rawId = String(parsed.header.id)
    const id = `codex-${rawId}`
    const meta = state.threads.get(rawId)
    const archived = meta !== undefined ? meta.archived === true : file.includes('/archived_sessions/')
    if (archived && !includeArchived) {
      skippedArchived += 1
      continue
    }
    const subagent = isSubagentThread(parsed.header)
    if (subagent && !includeSubagents && !(Array.isArray(ids) && ids.length > 0)) {
      skippedSubagent += 1
      continue
    }
    const attached = Boolean(meta?.attachedThreadParentId || parsed.header.attachedThread || parsed.header.forkedFromId)
    const existing = mergedById.get(id)
    if (existing === undefined) {
      mergedById.set(id, {
        file,
        files: [file],
        id,
        rawId,
        cwd: parsed.header.cwd,
        createdAt: parsed.header.createdAt,
        parsed,
        meta,
        isSubagent: subagent,
        isAttachedThread: attached,
      })
    } else {
      existing.files.push(file)
      existing.parsed.messages.push(...parsed.messages)
      existing.isSubagent = existing.isSubagent || subagent
      existing.isAttachedThread = existing.isAttachedThread || attached
      existing.parsed.header.parentThreadId ||= parsed.header.parentThreadId
      if (!existing.cwd && parsed.header.cwd) existing.cwd = parsed.header.cwd
      if (!existing.createdAt && parsed.header.createdAt) existing.createdAt = parsed.header.createdAt
    }
  }
  const candidates = []
  for (const candidate of mergedById.values()) {
    if (candidate.isAttachedThread && !includeAttachedThreads
      && !explicitIds.has(candidate.id) && !explicitIds.has(candidate.rawId)) {
      skippedAttached += 1
      continue
    }
    const meta = candidate.meta || {}
    if (!candidate.cwd && meta.cwd) candidate.cwd = meta.cwd
    if (!candidate.createdAt && meta.createdAt) candidate.createdAt = meta.createdAt
    const project = meta.projectId
      ? state.projects.find((p) => p.id === meta.projectId) || null
      : state.projectForCwd(candidate.cwd)
    candidate.project = project
    candidate.projectId = project?.id || null
    candidate.projectName = project?.name || null
    candidate.sections = sectionsForThread(state.sections, candidate.rawId, candidate.projectId, meta.sectionId)
    candidate.title = meta.name || meta.title || deriveImportTitle(candidate.parsed.header.title, candidate.parsed.messages, '') || null
    const cleanExcerpt = (text) => {
      let value = String(text ?? '')
      const requestAt = value.indexOf('## My request:')
      if (requestAt >= 0) value = value.slice(requestAt + '## My request:'.length)
      return value.replace(/<[^>]+>/g, ' ').replace(/\s+/gu, ' ').trim()
    }
    candidate.summaryName = meta.name || meta.title || candidate.title || null
    candidate.summaryBody = cleanExcerpt(meta.firstUserMessage || meta.preview || '') || cleanExcerpt(meta.preview || '')
    candidate.firstUserMessage = meta.firstUserMessage || null
    candidate.preview = meta.preview || null
    candidate.model = meta.model || null
    candidate.tokensUsed = meta.tokensUsed ?? null
    candidate.updatedAt = meta.updatedAt
    candidate.recencyAt = meta.recencyAt
    candidate.messageCount = candidate.parsed.messages.length
    candidate.ignored = effectiveIgnored({ projectId: candidate.projectId, rawId: candidate.rawId })
    candidates.push(candidate)
  }
  return { candidates, skippedBig, unreadable, skippedArchived, skippedSubagent, skippedAttached }
}

function catalogSections(sections, candidates) {
  const members = new Map(sections.map((section) => [section.id, []]))
  for (const candidate of candidates) {
    for (const section of candidate.sections) members.get(section.id).push(candidate.id)
  }
  return sections.map(({ id, name }) => ({ id, name, sessionIds: members.get(id) }))
}

function projectLabel(cwd) {
  if (typeof cwd !== 'string' || cwd.length === 0) return '(no project)'
  const parts = cwd.replace(/\\/gu, '/').split('/').filter(Boolean)
  return parts[parts.length - 1] || cwd
}

function sortNewThenImported(nodes) {
  const neu = nodes.filter((s) => !s.imported).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
  const stale = nodes.filter((s) => s.imported && s.stale).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
  const old = nodes.filter((s) => s.imported && !s.stale).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
  const ordered = [...neu, ...stale, ...old]
  for (const node of ordered) {
    if (node.children.length > 0) node.children = sortNewThenImported(node.children)
  }
  return ordered
}

function userTextOf(event) {
  const content = event?.data?.content ?? event?.data?.message?.content
  if (!Array.isArray(content)) return ''
  return content.map((b) => (typeof b?.text === 'string' ? b.text : '')).join('')
}

function lastTurnNumber(events) {
  let turn = 0
  for (const event of events) {
    if (event.type === 'turn/start' && typeof event.data?.turn === 'number') turn = event.data.turn
  }
  return turn
}

/**
 * Repack continuation events into ONE fresh, self-contained turn (turn =
 * `turn`): structure markers from the slice are dropped and rebuilt (step
 * boundaries re-derived from assistant boundaries), content events re-attach
 * to the new turn/step. The append-only store can not rewrite the old tail
 * (its closing step/end and turn/end), so a same-turn continuation must land
 * in a new turn whose markers are internally consistent no matter which
 * structural boundaries the slice starts at.
 */
function wrapAsFreshTurn(leftover, turn) {
  const out = []
  let step = 0
  let open = false
  let stepHasAssistant = false
  let lastTime = leftover[0]?.time ?? 0
  out.push({ type: 'turn/start', time: lastTime, data: { turn } })
  const openStep = (time) => {
    step += 1
    out.push({ type: 'step/start', time, data: { turn, step } })
    open = true
  }
  const closeStep = (time) => {
    if (open) {
      out.push({ type: 'step/end', time, data: { turn, step } })
      open = false
    }
  }
  for (const event of leftover) {
    lastTime = event.time ?? lastTime
    if (event.type === 'turn/start' || event.type === 'turn/end' || event.type === 'step/start' || event.type === 'step/end') continue
    if (event.type === 'assistant/message' && open && stepHasAssistant) closeStep(event.time)
    if (!open) openStep(event.time)
    if (event.type === 'assistant/message') stepHasAssistant = true
    const data = event.data && typeof event.data === 'object' ? { ...event.data } : event.data
    if (data && typeof data.turn === 'number') data.turn = turn
    if (data && typeof data.step === 'number') data.step = step
    out.push({ ...event, data })
  }
  closeStep(lastTime)
  out.push({ type: 'turn/end', time: lastTime, data: { turn, reason: { kind: 'completed' } } })
  out.forEach((e, i) => { e.seq = i })
  return out
}

/**
 * Events in `next` that are not already in `old` (matched by leading user-message
 * text). Used to refresh an imported session after Codex continued the thread.
 */
export function diffImportEvents(oldEvents, nextEvents) {
  const oldUsers = oldEvents.filter((e) => e.type === 'user/message').map(userTextOf)
  const nextUsers = nextEvents.filter((e) => e.type === 'user/message').map(userTextOf)
  let match = 0
  while (match < oldUsers.length && match < nextUsers.length && oldUsers[match] === nextUsers[match]) match += 1
  if (match < oldUsers.length) return []

  const last = oldEvents[oldEvents.length - 1]
  const baseSeq = (typeof last?.seq === 'number' ? last.seq : oldEvents.length - 1) + 1
  const oldTurn = lastTurnNumber(oldEvents)

  const remap = (slice, turnOffset, seqBase) => slice
    .filter((e) => e.type !== 'session/title')
    .map((event, i) => {
      const data = event.data && typeof event.data === 'object' ? { ...event.data } : event.data
      if (data && typeof data.turn === 'number') data.turn = data.turn + turnOffset
      const copy = { ...event, data, seq: seqBase + i }
      return copy
    })

  // Locate the first event of `next` that the previous import did not store.
  // Rollouts are append-only, so `old`'s users and assistants are PREFIXES of
  // `next`'s: the (oldAssistants)-th assistant (0-based) and the (match)-th
  // user are the first NEW ones. The zero cases matter — `oldAssistants === 0`
  // is the reply to a question that was still pending at the previous import
  // (counting the current event BEFORE comparing; the old code incremented
  // first and never matched, silently dropping the answer), and a new user
  // may arrive while old's last turn also gained its (first) assistant.
  const oldAssistants = oldEvents.filter((e) => e.type === 'assistant/message').length
  let firstNewAssistant = -1
  let firstNewUser = -1
  let assistants = 0
  let seenUsers = -1
  for (let i = 0; i < nextEvents.length; i += 1) {
    const type = nextEvents[i].type
    if (type === 'assistant/message') {
      if (firstNewAssistant === -1) {
        if (assistants === oldAssistants) firstNewAssistant = i
        else assistants += 1
      }
    } else if (type === 'user/message') {
      seenUsers += 1
      if (seenUsers === match) firstNewUser = i
    }
  }
  if (firstNewAssistant === -1 && firstNewUser === -1) return []

  const cut = firstNewAssistant === -1 ? firstNewUser
    : firstNewUser === -1 ? firstNewAssistant
    : Math.min(firstNewAssistant, firstNewUser)

  // Split the new content at the first turn/start at or after its beginning:
  // - a slice that continues old's LAST turn (the reply arrived after the
  //   import) must be repacked into ONE fresh turn — the stored tail's
  //   closing step/end + turn/end are already on disk and the append-only
  //   store cannot rewrite them;
  // - complete new turns keep their converted structure, renumbered to
  //   continue after the fresh turn.
  let boundary
  if (cut === firstNewAssistant) {
    boundary = cut + 1
    while (boundary < nextEvents.length && nextEvents[boundary].type !== 'turn/start') boundary += 1
  } else {
    boundary = cut
    while (boundary > 0 && nextEvents[boundary].type !== 'turn/start') boundary -= 1
    if (nextEvents[boundary].type !== 'turn/start') return []
  }
  const suffix = []
  let nextTurn = oldTurn + 1
  if (cut === firstNewAssistant) {
    const fresh = wrapAsFreshTurn(
      nextEvents.slice(cut, boundary).filter((e) => e.type !== 'session/title'),
      nextTurn,
    )
    fresh.forEach((e, i) => { e.seq = baseSeq + i })
    suffix.push(...fresh)
    nextTurn += 1
  }
  if (boundary < nextEvents.length) {
    const rest = nextEvents.slice(boundary)
    const firstRestTurn = rest.find((e) => e.type === 'turn/start')?.data?.turn
    if (typeof firstRestTurn !== 'number') return []
    suffix.push(...remap(rest, nextTurn - firstRestTurn, baseSeq + suffix.length))
  }
  return suffix
}

/**
 * Import codex sessions into dsh persistence.
 * @param {object} ctx - cordis context (reads workspaceRegistry via ctx.get).
 * @param {object} persistence - ctx.sessionPersistence (create/append/list).
 * @param {object} options - { limit?, project?, since?, maxSessionBytes?, importSubagents?, dryRun? }.
 * @param {string} codexHome - codex config dir (default resolved by caller).
 * @returns {Promise<string[]>} human-readable summary lines.
 */
export async function importCodex(ctx, persistence, options = {}, codexHome = join(process.env.HOME ?? '', '.codex')) {
  persistence = normalizePersistence(persistence)
  const maxBytes = options.maxSessionBytes ?? DEFAULT_MAX_SESSION_BYTES
  const dryRun = options.dryRun === true
  const existing = new Set((await persistence.list()).map((meta) => meta.id))
  const state = readCodexState(codexHome)
  const includeArchived = options.includeArchived === true
  const includeSubagents = options.importSubagents === true || options['include-subagents'] === true
  const includeAttachedThreads = options.includeAttachedThreads === true || options['include-attached-threads'] === true
  const ids = Array.isArray(options.ids) ? options.ids.map(String) : []
  const lines = []
  if (dryRun) lines.push('[codex] dry-run: no sessions will be written')

  // ── collect candidates (with size guard) ──────────────────────────────────
  const scan = collectCodexCandidates({
    codexHome,
    state,
    maxBytes,
    includeArchived,
    includeSubagents,
    includeAttachedThreads,
    ids,
  })
  const { skippedBig, unreadable, skippedArchived, skippedSubagent, skippedAttached } = scan
  let selected = scan.candidates
  if (ids.length > 0) {
    const want = new Set(ids)
    selected = selected.filter((c) => want.has(c.id) || want.has(c.rawId))
  }
  if (Array.isArray(options.projectIds) && options.projectIds.length > 0) {
    const want = new Set(options.projectIds.map(String))
    selected = selected.filter((c) => c.projectId !== null && want.has(c.projectId))
  }
  if (Array.isArray(options.projectNames) && options.projectNames.length > 0) {
    const want = new Set(options.projectNames.map(String))
    selected = selected.filter((c) => c.projectName !== null && want.has(c.projectName))
  }
  if (options.project !== undefined) {
    selected = selected.filter((c) => (typeof c.cwd === 'string' && c.cwd.includes(options.project)) || (c.projectName || '').includes(options.project))
  }
  if (options.includeIgnored !== true) {
    selected = selected.filter((candidate) => candidate.ignored !== true)
  }
  if (options.since !== undefined) {
    selected = selected.filter((c) => typeof c.createdAt === 'number' && c.createdAt >= options.since)
  }
  if (options.limit !== undefined) {
    selected = [...selected].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)).slice(0, options.limit)
  }

  // ── import ────────────────────────────────────────────────────────────────
  let imported = 0
  let updated = 0
  let skipped = 0
  let empty = 0
  const importedIds = []
  const updatedIds = []
  const runProjectIds = new Set()
  const runSectionIds = new Set()
  const priorBaselines = readSyncState().sessions || {}
  const dshContinuationFlags = new Map()
  for (const candidate of selected) {
    if (candidate.projectId) runProjectIds.add(candidate.projectId)
    for (const section of candidate.sections || []) runSectionIds.add(section.id)
    const { messages } = candidate.parsed
    if (messages.length === 0) {
      empty += 1
      continue
    }
    const title = candidate.title || deriveImportTitle(candidate.parsed.header.title, messages, '')
    const events = buildDshEvents(messages, {
      toolEvents: true,
      title,
      titlePinned: true,
    }).map((event, seq) => ({ ...event, seq }))
    // DSH 0.9.0 session-persistence now *writes* only the current (v3) format:
    // encodeCurrentHeader throws "encodeCurrent requires Session format v3" for a
    // v0 header, so the importer must migrate the imported v0 header + events
    // through the real v0->v1->v2->v3 chain before create/append (issue #2).
    const importHeader = {
      version: 0,
      id: candidate.id,
      createdAt: candidate.createdAt ?? messages[0].time,
      ...(candidate.cwd !== undefined ? { cwd: candidate.cwd } : {}),
      agentPreset: typeof options.agentPreset === 'string' && options.agentPreset.length > 0
        ? options.agentPreset
        : 'cordis',
    }
    // Fail LOUDLY instead of falling back to a v0 write: real DSH persistence
    // rejects v0 anyway ("encodeCurrent requires Session format v3"/"v4"), so
    // a silent fallback would break the import while hiding the root cause
    // (missing migration packages / data-dependent migration failure).
    const { header: currentHeader, events: currentEvents } = (() => {
      try {
        return migrateToCurrent(importHeader, events)
      } catch (error) {
        throw new Error(`import-codex: session ${candidate.id} could not be migrated to the current session format: ${error.message}`)
      }
    })()
    if (existing.has(candidate.id)) {
      let oldEvents = []
      try {
        oldEvents = (await persistence.inspect(candidate.id)).events ?? []
      } catch {
        skipped += 1
        continue
      }
      const priorStats = messageStats(oldEvents)
      const priorBaseline = priorBaselines[candidate.id]
      if (priorBaseline && (priorBaseline.hasDshContinuation === true
        || priorStats.count > (priorBaseline.messageCount ?? 0)
        || priorStats.lastMessageAt > (priorBaseline.lastMessageAt ?? 0) + 2000)) {
        dshContinuationFlags.set(candidate.id, true)
      }
      const suffix = diffImportEvents(oldEvents, currentEvents)
      const currentTitle = [...oldEvents].reverse().find((e) => e.type === 'session/title')?.data?.title
      const titleNeeded = Boolean(candidate.title) && currentTitle !== candidate.title
      if (suffix.length === 0 && !titleNeeded) {
        skipped += 1
        continue
      }
      if (dryRun) {
        updated += 1
        lines.push(`  [would-update] ${candidate.id}  +${suffix.length} events${titleNeeded ? ` + title "${candidate.title}"` : ''}`)
        continue
      }
      let appendEvents = suffix
      if (titleNeeded) {
        const lastSeq = suffix.length > 0
          ? Math.max(...suffix.map((e) => (typeof e.seq === 'number' ? e.seq : -1))) + 1
          : (typeof oldEvents[oldEvents.length - 1]?.seq === 'number'
            ? oldEvents[oldEvents.length - 1].seq + 1
            : oldEvents.length)
        const lastTime = oldEvents[oldEvents.length - 1]?.time ?? 0
        appendEvents = [...suffix, {
          type: 'session/title',
          time: Math.max(lastTime, Date.now()),
          seq: lastSeq,
          data: { title: candidate.title, messageSeqs: [], source: { kind: 'user' } },
        }]
      }
      await persistence.append(candidate.id, appendEvents)
      updated += 1
      updatedIds.push(candidate.id)
      lines.push(`  [updated] ${candidate.id}  +${suffix.length} events${titleNeeded ? ` + title "${candidate.title}"` : ''}`)
      continue
    }
    if (dryRun) {
      imported += 1
      lines.push(`  [would-import] ${candidate.id}  ${candidate.cwd ?? '(no cwd)'}  ${messages.length} messages -> ${currentEvents.length} events`)
      continue
    }
    await persistence.createAndAppend(currentHeader, currentEvents)
    imported += 1
    importedIds.push(candidate.id)
    lines.push(`  [imported] ${candidate.id}  ${candidate.cwd ?? '(no cwd)'}  ${messages.length} messages -> ${currentEvents.length} events`)
  }
  if (!dryRun) {
    for (const id of [...new Set([...importedIds, ...updatedIds])]) {
      try {
        const view = await persistence.inspect(id)
        const stats = messageStats(view?.events ?? [])
        setSessionBaseline(id, {
          messageCount: stats.count,
          lastMessageAt: stats.lastMessageAt,
          hasDshContinuation: dshContinuationFlags.get(id) === true,
          recordedAt: Date.now(),
        })
      } catch { /* baseline is best-effort */ }
    }
  }
  const verb = dryRun ? 'would-import' : 'imported'
  lines.push(`[codex] result: ${verb} ${imported}, updated ${updated}, skipped ${skipped}, empty ${empty}, subagent-skipped ${skippedSubagent}, attached-skipped ${skippedAttached}, archived-skipped ${skippedArchived}, oversized-skipped ${skippedBig}, unreadable ${unreadable}`)
  if (skippedSubagent > 0) {
    lines.push(`  [hint] ${skippedSubagent} codex 子代理线程已过滤（默认，避免会话列表塞满）; 需要时用 /import-codex --include-subagents 或配置 importSubagents: true`)
  }
  if (skippedBig > 0) {
    lines.push(`  [hint] ${skippedBig} file(s) > ${Math.round(maxBytes / 1024 / 1024)} MiB were skipped to avoid the Node string-limit crash; raise config maxSessionBytes to force them, or move them out of ~/.codex/sessions`)
  }

  // ── workspace attach: the whole imported set, not just this batch ─────────
  if (!dryRun) {
    const attached = await attachAllImported(ctx, persistence, codexHome, {
      confirmMergeProjects: Array.isArray(options.confirmMergeProjects) ? options.confirmMergeProjects : [],
    })
    lines.push(...attached)
    try {
      recordRun({
        mode: options.auto === true ? 'auto' : 'interactive',
        importedIds,
        updatedIds,
        projectIds: [...runProjectIds],
        sectionIds: [...runSectionIds],
      })
      saveSectionSnapshot(catalogSections(state.sections, scan.candidates))
    } catch { /* run log is best-effort */ }
  }
  return lines
}

/**
 * Scan Codex rollouts into a project → conversation tree for the import picker.
 * Sub-agent sessions nest under the parent when `parent_thread_id` matches.
 * Does not write persistence.
 */
export async function listImportCatalog(persistence, options = {}, codexHome = join(process.env.HOME ?? '', '.codex')) {
  persistence = normalizePersistence(persistence)
  const maxBytes = options.maxSessionBytes ?? DEFAULT_MAX_SESSION_BYTES
  const includeSubagents = options.importSubagents === true
  const includeArchived = options.includeArchived === true
  const includeAttachedThreads = options.includeAttachedThreads === true || options['include-attached-threads'] === true
  const existing = new Set((await persistence.list()).map((meta) => meta.id))
  const state = readCodexState(codexHome)
  const scan = collectCodexCandidates({
    codexHome,
    state,
    maxBytes,
    includeArchived,
    includeSubagents,
    includeAttachedThreads,
    ids: [],
  })
  const flat = []
  const candidatesById = new Map(scan.candidates.map((candidate) => [candidate.id, candidate]))
  for (const candidate of scan.candidates) {
    const rawId = candidate.rawId
    const id = candidate.id
    const title = candidate.title || deriveImportTitle(candidate.parsed.header.title, candidate.parsed.messages, '') || id
    const lastTime = candidate.parsed.messages.length > 0 ? (candidate.parsed.messages[candidate.parsed.messages.length - 1].time ?? 0) : 0
    flat.push({
      rawId,
      id,
      parentRawId: candidate.parsed.header.parentThreadId ? String(candidate.parsed.header.parentThreadId) : null,
      cwd: typeof candidate.cwd === 'string' ? candidate.cwd : null,
      createdAt: candidate.createdAt ?? 0,
      lastTime,
      title,
      isSubagent: candidate.isSubagent,
      isAttachedThread: candidate.isAttachedThread,
      imported: existing.has(id),
      stale: false,
      children: [],
      projectId: candidate.projectId,
      projectName: candidate.projectName,
      sectionId: candidate.sections[0]?.id ?? null,
      sectionName: candidate.sections[0]?.name ?? null,
      roots: candidate.project?.roots ?? null,
      primaryRoot: candidate.project?.primaryRoot ?? null,
      firstUserMessage: candidate.firstUserMessage,
      preview: candidate.preview,
      summaryName: candidate.summaryName,
      summaryBody: candidate.summaryBody,
      model: candidate.model,
      tokensUsed: candidate.tokensUsed,
      updatedAt: candidate.updatedAt,
      recencyAt: candidate.recencyAt,
      messageCount: candidate.messageCount,
      ignored: candidate.ignored,
    })
  }
  for (const node of flat) {
    if (!node.imported || typeof persistence.inspect !== 'function') continue
    try {
      const view = await persistence.inspect(node.id)
      const { lastMessageAt } = messageStats(view?.events)
      node.stale = node.lastTime > lastMessageAt + 500
        || candidatesById.get(node.id).parsed.messages.length > messageStats(view?.events).count
    } catch {
      node.stale = false
    }
  }

  const visible = includeSubagents ? flat : flat.filter((s) => !s.isSubagent)
  const visByRaw = new Map(visible.map((s) => [s.rawId, s]))
  const roots = []
  for (const node of visible) {
    const parent = node.parentRawId ? visByRaw.get(node.parentRawId) : undefined
    if (parent !== undefined) parent.children.push(node)
    else roots.push(node)
  }

  const groups = new Map()
  const projectById = new Map(state.projects.map((p) => [p.id, p]))
  const existingWorkspaces = Array.isArray(options.workspaces) ? options.workspaces : []
  const ignoreState = readIgnoreState()
  const syncState = readSyncState()
  const conflictFor = (project) => {
    if (!project || existingWorkspaces.length === 0) return []
    const reasons = new Map()
    const norm = (p) => String(p ?? '').replace(/\/+$/u, '') || '/'
    for (const ws of existingWorkspaces) {
      const hits = []
      if (project.primaryRoot && norm(ws.path) === norm(project.primaryRoot)) hits.push('path')
      if (ws.title === project.name) hits.push('name')
      if (hits.length === 0) continue
      const key = ws.id ?? `${ws.path}\u0000${ws.title}`
      if (!reasons.has(key)) reasons.set(key, { id: ws.id ?? null, title: ws.title ?? '', path: ws.path ?? '', reasons: [] })
      reasons.get(key).reasons.push(...hits)
    }
    return [...reasons.values()]
  }
  for (const node of roots) {
    const key = node.projectId ? `project:${node.projectId}` : `cwd:${node.cwd ?? ''}`
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(node)
  }

  const projects = []
  for (const [key, sessions] of groups) {
    const sorted = sortNewThenImported(sessions)
    let latest = 0
    const sectionNames = new Set()
    const walk = (nodes) => {
      for (const n of nodes) {
        if ((n.createdAt ?? 0) > latest) latest = n.createdAt ?? 0
        for (const section of candidatesById.get(n.id).sections) sectionNames.add(section.name)
        walk(n.children)
      }
    }
    walk(sorted)
    const projectId = key.startsWith('project:') ? key.slice('project:'.length) : null
    const project = projectId ? projectById.get(projectId) || null : null
    const storedDecision = projectId ? syncState.projects?.[projectId]?.workspace?.decision ?? null : null
    const cwd = project?.primaryRoot ?? sorted.find((s) => s.cwd)?.cwd ?? null
    const conflictList = conflictFor(project)
    projects.push({
      projectId,
      id: projectId,
      name: project?.name ?? null,
      cwd,
      label: project?.name || projectLabel(cwd),
      roots: project?.roots ?? (cwd ? [cwd] : []),
      primaryRoot: project?.primaryRoot ?? null,
      conflicts: conflictList,
      decision: storedDecision,
      resolved: storedDecision !== null && conflictList.length > 0,
      ignored: projectId ? ignoreState.projects.has(String(projectId)) : false,
      sections: [...sectionNames],
      sessions: sorted,
      latest,
    })
  }
  projects.sort((a, b) => b.latest - a.latest)
  const sections = catalogSections(state.sections, scan.candidates)
  return {
    projects,
    sections,
    skippedBig: scan.skippedBig,
    unreadable: scan.unreadable,
    skippedArchived: scan.skippedArchived,
    skippedSubagent: scan.skippedSubagent,
    skippedAttached: scan.skippedAttached,
  }
}

/**
 * Strip the legacy `[codex] ` title prefix from imported sessions and apply
 * Codex's own thread name when available. Returns the number of title updates.
 */
export async function cleanupImportedTitles(persistence, codexHome = join(process.env.HOME ?? '', '.codex')) {
  if (persistence === undefined) return 0
  const state = readCodexState(codexHome)
  let changed = 0
  try {
    const headers = await persistence.list()
    for (const header of headers) {
      if (typeof header.id !== 'string' || !header.id.startsWith('codex-')) continue
      const rawId = header.id.slice('codex-'.length)
      const meta = state.threads.get(rawId)
      let events
      try { events = (await persistence.inspect(header.id)).events ?? [] } catch { continue }
      const lastTitle = [...events].reverse().find((e) => e.type === 'session/title')?.data?.title
      let desired = meta?.name || meta?.title || null
      if (!desired && typeof lastTitle === 'string' && lastTitle.startsWith('[codex] ')) {
        desired = lastTitle.slice('[codex] '.length)
      }
      if (!desired || desired === lastTitle) continue
      const last = events[events.length - 1]
      const seq = (typeof last?.seq === 'number' ? last.seq : events.length - 1) + 1
      const time = Math.max(last?.time ?? 0, Date.now())
      try {
        await persistence.append(header.id, [{
          type: 'session/title',
          time,
          seq,
          data: { title: desired, messageSeqs: [], source: { kind: 'user' } },
        }])
        changed += 1
      } catch { /* title cleanup is best-effort */ }
    }
  } catch { /* best-effort title cleanup */ }
  return changed
}

/**
 * Remove all previously imported `codex-*` DSH sessions (and their workspace
 * membership / projection cache) so the next import starts from a clean slate.
 * Live sessions are skipped. Empty workspaces that only held imported sessions
 * are removed; native sessions and workspaces are never touched.
 */
function messageStats(events) {
  let count = 0
  let lastMessageAt = 0
  for (const event of events || []) {
    if (event?.type !== 'user/message' && event?.type !== 'assistant/message') continue
    count += 1
    if (Number.isFinite(event.time) && event.time > lastMessageAt) lastMessageAt = event.time
  }
  return { count, lastMessageAt }
}

async function findDshContinuedSessions(persistence, ids, codexHome) {
  const continued = new Set()
  if (!ids.length || typeof persistence.inspect !== 'function') return continued
  const sync = readSyncState()
  const baselines = sync.sessions || {}
  const runs = sync.runs || []
  for (const id of ids) {
    let events
    try {
      events = (await persistence.inspect(id))?.events ?? []
    } catch { continue }
    const stats = messageStats(events)
    const baseline = baselines[id]
    if (baseline) {
      if (baseline.hasDshContinuation === true) { continued.add(id); continue }
      if (stats.count > (baseline.messageCount ?? 0) || stats.lastMessageAt > (baseline.lastMessageAt ?? 0) + 2000) {
        continued.add(id)
      }
      continue
    }
    // Legacy session without a recorded baseline: only use a run timestamp.
    for (let i = runs.length - 1; i >= 0; i -= 1) {
      const run = runs[i]
      const idsInRun = new Set([...(run.importedIds || []), ...(run.updatedIds || [])])
      if (!idsInRun.has(id)) continue
      if (stats.lastMessageAt > (run.at ?? 0) + 5000) continued.add(id)
      break
    }
  }
  return continued
}

export async function resetImportedSessions(ctx, persistence, codexHome = join(process.env.HOME ?? '', '.codex'), options = {}) {
  persistence = normalizePersistence(persistence)
  const headers = await persistence.list()
  let ids = [...new Set(headers
    .map((h) => h.id)
    .filter((id) => typeof id === 'string' && id.startsWith('codex-')))]
  if (Array.isArray(options.onlyIds)) {
    const only = new Set(options.onlyIds.map(String))
    ids = ids.filter((id) => only.has(id))
  }
  const dshHome = process.env.DSH_HOME || join(homedir(), '.dsh')
  const live = new Set()
  if (ids.length > 0) {
    const agentsSvc = ctx.get('agents')
    const sessionsSvc = ctx.get('sessions')
    if (typeof agentsSvc?.list !== 'function' && typeof sessionsSvc?.list !== 'function') {
      throw new Error('cannot determine live sessions: agents/sessions services unavailable; refusing to reset imports')
    }
    for (const agent of agentsSvc?.list?.() ?? []) {
      for (const id of [agent?.id, agent?.sessionId, agent?.session?.id]) {
        if (typeof id === 'string') live.add(id)
      }
    }
    for (const session of sessionsSvc?.list?.() ?? []) {
      for (const id of [session?.id, session?.sessionId]) {
        if (typeof id === 'string') live.add(id)
      }
    }
  }
  const skippedLive = ids.filter((id) => live.has(id))
  // A session that was continued in DSH is the newest version of itself;
  // keep it (even during full clear) instead of asking which version to keep.
  const continued = await findDshContinuedSessions(persistence, ids, codexHome)
  const keptContinued = ids.filter((id) => !live.has(id) && continued.has(id))
  const targets = new Set(ids.filter((id) => !live.has(id) && !continued.has(id)))

  // Delete session directories first and only act on sessions whose files
  // actually disappeared; missing/failed directories are reported, not counted.
  const sessionsRoot = join(dshHome, 'sessions')
  const removedIds = new Set()
  let removedDirs = 0
  if (targets.size > 0) {
    try {
      for (const bucket of readdirSync(sessionsRoot, { withFileTypes: true })) {
        if (!bucket.isDirectory()) continue
        const bucketDir = join(sessionsRoot, bucket.name)
        for (const entry of readdirSync(bucketDir, { withFileTypes: true })) {
          if (!entry.isDirectory() || !targets.has(entry.name)) continue
          try {
            rmSync(join(bucketDir, entry.name), { recursive: true })
            removedIds.add(entry.name)
            removedDirs += 1
          } catch { /* reported via failedIds */ }
        }
      }
    } catch { /* no sessions root or unreadable */ }
  }
  const failedIds = [...targets].filter((id) => !removedIds.has(id))

  const registry = ctx.get('workspaceRegistry')
  let workspacesDeleted = 0
  const trackedPath = join(dshHome, 'codex-sync-workspaces.json')
  if (registry !== undefined && removedIds.size > 0) {
    for (const id of removedIds) {
      try { await registry.unarchiveSession?.(id) } catch { /* best-effort */ }
      try { await registry.unpinSession?.(id) } catch { /* best-effort */ }
    }
    let tracked = []
    try { tracked = JSON.parse(readFileSync(trackedPath, 'utf8')) } catch { tracked = [] }
    const trackedSet = new Set(Array.isArray(tracked) ? tracked : [])
    for (const workspace of registry.list()) {
      const before = [...(workspace.sessionIds || [])]
      const ownedCodex = before.filter((id) => removedIds.has(id))
      if (ownedCodex.length === 0) continue
      for (const id of ownedCodex) {
        try { await workspace.detachSession(id) } catch { /* best-effort */ }
      }
      const hadOnlyCodex = before.every((id) => removedIds.has(id))
      if (hadOnlyCodex && trackedSet.has(workspace.id) && (workspace.sessionIds || []).length === 0) {
        try { if (await registry.delete(workspace.id)) workspacesDeleted += 1 } catch { /* ignore */ }
      }
    }
  }
  // Clear the in-memory projection cache through the owning domain so a
  // same-id re-import cannot fold from stale cached rows in this process.
  try {
    const domain = ctx.get('storageDomain')?.get?.('session_projcache')
    const table = domain?.table?.('sessions')
    if (removedIds.size > 0 && typeof table?.deleteMany === 'function') await table.deleteMany([...removedIds])
  } catch { /* file cleanup below is a fallback */ }
  const cacheDir = join(dshHome, 'storages', 'session_projcache', 'sessions')
  try {
    for (const entry of readdirSync(cacheDir)) {
      if (entry.endsWith('.json') && removedIds.has(entry.slice(0, -'.json'.length))) {
        try { rmSync(join(cacheDir, entry), { force: true }) } catch { /* ignore */ }
      }
    }
  } catch { /* no cache */ }
  if (options.scope === 'all') {
    try {
      const previous = readSyncState()
      const keepSessions = {}
      for (const id of new Set([...skippedLive, ...keptContinued, ...failedIds])) {
        if (previous.sessions?.[id]) keepSessions[id] = previous.sessions[id]
      }
      writeSyncState({ version: 1, projects: {}, sections: {}, sessions: keepSessions, runs: [] })
    } catch { /* ignore */ }
    try { rmSync(trackedPath, { force: true }) } catch { /* ignore */ }
    if (options.clearIgnore === true) {
      try { rmSync(join(dshHome, 'codex-sync-ignore.json'), { force: true }) } catch { /* ignore */ }
    }
  }
  return { removed: removedIds.size, skippedLive, keptContinued, failedIds, removedDirs, workspacesDeleted }
}

/**
 * Roll back a scoped set of imported Codex sessions. Because DSH session logs
 * are append-only, this deletes whole sessions (newly imported ones), not
 * truncated appended turns. `updatedIds` from a run are never rolled back.
 */
export async function rollbackImport(ctx, persistence, codexHome = join(process.env.HOME ?? '', '.codex'), target = {}) {
  persistence = normalizePersistence(persistence)
  const syncState = readSyncState()
  // Only sessions that were originally created by an import may be selected
  // through the project/raw-id paths. The batch path already carries its own
  // importedIds and never touches updatedIds.
  const newlyImported = new Set(syncState.runs.flatMap((run) => Array.isArray(run.importedIds) ? run.importedIds : []))
  let ids = []
  let projectIds = []
  let note = ''
  if (typeof target.runId === 'string') {
    const run = syncState.runs.find((r) => r.id === target.runId)
    if (!run) return { rolledBack: 0, reason: 'run not found' }
    if (run.rolledBack) return { rolledBack: 0, reason: 'run already rolled back' }
    ids = Array.isArray(run.importedIds) ? run.importedIds : []
    projectIds = run.projectIds || []
    note = 'rollback run'
  } else if (typeof target.projectId === 'string') {
    const state = readCodexState(codexHome)
    const headers = await persistence.list()
    ids = headers
      .filter((h) => typeof h.id === 'string' && h.id.startsWith('codex-'))
      .filter((h) => state.threads.get(h.id.slice('codex-'.length))?.projectId === target.projectId)
      .map((h) => h.id)
    ids = ids.filter((id) => newlyImported.has(id))
    projectIds = [target.projectId]
    note = 'rollback project'
  } else if (typeof target.rawId === 'string') {
    ids = [`codex-${target.rawId}`].filter((id) => newlyImported.has(id))
    note = 'rollback session'
  } else {
    return { rolledBack: 0, reason: 'target.runId | target.projectId | target.rawId required' }
  }
  if (ids.length === 0) return { rolledBack: 0, reason: 'no newly imported sessions to roll back', note }
  const result = await resetImportedSessions(ctx, persistence, codexHome, { onlyIds: ids })
  const complete = result.skippedLive.length === 0 && result.keptContinued.length === 0 && result.failedIds.length === 0
  if (complete) {
    if (typeof target.runId === 'string') {
      try { markRunRolledBack(target.runId, note) } catch { /* ignore */ }
    }
    for (const projectId of projectIds) {
      try { clearProjectDecision(projectId) } catch { /* ignore */ }
    }
  }
  return {
    rolledBack: result.removed,
    removedDirs: result.removedDirs,
    skippedLive: result.skippedLive,
    keptContinued: result.keptContinued,
    failedIds: result.failedIds,
    workspacesDeleted: result.workspacesDeleted,
    complete,
    note,
  }
}

/**
 * Retro-fit every imported session (pi/oc/codex/claude id prefixes) into its
 * cwd-matched workspace, creating missing workspaces. Backs the
 * /attach-workspaces command and the post-import attach step above.
 * @returns {Promise<string[]>} summary lines ('' when workspace service absent).
 */
export async function attachAllImported(ctx, persistence, codexHome = join(process.env.HOME ?? '', '.codex'), options = {}) {
  const registry = ctx.get('workspaceRegistry')
  if (registry === undefined || persistence === undefined) return []
  const state = readCodexState(codexHome)
  await cleanupImportedTitles(persistence, codexHome)
  const sessions = await listImportedSessions(persistence)
  const confirm = new Set((Array.isArray(options.confirmMergeProjects) ? options.confirmMergeProjects : []).map(String))
  const normPath = (value) => {
    if (typeof value !== 'string' || value.length === 0) return ''
    try { return realpathSync(value) } catch { return value.replace(/\/+$/u, '') || '/' }
  }
  const isGeneratedTitle = (title, path) => {
    const base = String(path).split('/').filter(Boolean).pop() ?? String(path)
    return title === base || new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(`).test(title)
  }
  const trackedPath = join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'codex-sync-workspaces.json')
  const trackWorkspace = (id) => {
    if (!id) return
    try {
      const list = JSON.parse(readFileSync(trackedPath, 'utf8'))
      const next = Array.isArray(list) ? list : []
      if (!next.includes(id)) {
        next.push(id)
        writeFileSync(trackedPath, JSON.stringify(next, null, 2))
      }
    } catch {
      try { writeFileSync(trackedPath, JSON.stringify([id], null, 2)) } catch { /* ignore */ }
    }
  }
  const groups = new Map()
  const add = (path, title, projectId, sessionId) => {
    const key = normPath(path)
    if (!key) return
    if (!groups.has(key)) groups.set(key, { path, key, title, projectId, sessionIds: [] })
    const group = groups.get(key)
    if (sessionId) group.sessionIds.push(sessionId)
  }
  for (const session of sessions) {
    const rawId = String(session.id).replace(/^codex-/u, '')
    const meta = state.threads.get(rawId)
    const project = meta?.projectId
      ? state.projects.find((p) => p.id === meta.projectId) || null
      : state.projectForCwd(session.cwd)
    const sessionCwd = normPath(session.cwd)
    if (project?.primaryRoot) {
      const primary = normPath(project.primaryRoot)
      if (sessionCwd && sessionCwd === primary) {
        add(project.primaryRoot, project.name, project.id, session.id)
        continue
      }
      // DSH only attaches a Session to the Workspace whose directory equals
      // its cwd. A project thread from another folder/root stays in that
      // folder's workspace; Workspace Tree in DSH 0.3 nests descendants.
      if (sessionCwd) add(session.cwd, workspaceTitle(session.cwd), project.id, session.id)
      continue
    }
    if (sessionCwd) add(session.cwd, workspaceTitle(session.cwd), null, session.id)
  }
  const lines = []
  for (const group of groups.values()) {
    try {
      const existing = (await registry.resolveByPath(group.path)) ?? null
      const confirmKey = group.projectId || group.key
      if (existing && !confirm.has(String(confirmKey)) && !confirm.has('*') && !confirm.has(group.key)) {
        lines.push(`  [needs-confirm] ${group.title} → existing workspace "${existing.title}" (${group.path}); re-run with confirmMergeProjects for this project`)
        continue
      }
      let workspace = existing
      if (workspace === null) {
        workspace = await registry.create(group.path, group.title)
        trackWorkspace(workspace.id)
      } else if (group.projectId && isGeneratedTitle(workspace.title, group.path)) {
        await workspace.setTitle(group.title)
      }
      let attached = 0
      const skipped = []
      for (const id of group.sessionIds) {
        try {
          await workspace.attachSession(id)
          attached += 1
        } catch (error) {
          skipped.push(`${id} (${error.message})`)
        }
      }
      const action = existing === null ? 'created' : 'merged'
      if (group.projectId && workspace?.id) {
        try {
          setProjectDecision(group.projectId, {
            name: group.title,
            primaryRoot: group.path,
            workspace: { id: workspace.id, path: group.path, decision: action === 'created' ? 'create' : 'merge' },
          })
        } catch { /* best-effort */ }
      }
      lines.push(`  [${action}] ${workspace.title} (${group.path}): ${attached} sessions`)
      if (skipped.length > 0) lines.push(`    [skipped] ${skipped.join('; ')}`)
    } catch (error) {
      if (error?.code === 'ENOENT') {
        lines.push(`  [skipped] ${group.path}: directory missing, sessions stay ungrouped`)
      } else {
        lines.push(`  [failed] ${group.path}: ${error.message}`)
      }
    }
  }
  return lines
}
