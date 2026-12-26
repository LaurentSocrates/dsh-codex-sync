/**
 * Regression coverage for the export picker filtering and the rollback
 * selectors. Kept dependency-free so the two host-side fixes can be tested
 * without a DSH install.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rollbackImport } from '../lib/import-service.js'

function rollbackFixture(t, {
  importedIds,
  runProjectIds = [],
  projects = {},
  threadProject = null,
}) {
  const home = mkdtempSync(join(tmpdir(), 'codex-sync-rollback-home-'))
  const codexHome = mkdtempSync(join(tmpdir(), 'codex-sync-rollback-codex-'))
  const previousHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  t.after(() => {
    if (previousHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = previousHome
    rmSync(home, { recursive: true, force: true })
    rmSync(codexHome, { recursive: true, force: true })
  })

  const syncStatePath = join(home, 'codex-sync-syncstate.json')
  writeFileSync(syncStatePath, JSON.stringify({
    version: 1,
    projects,
    sections: {},
    runs: [{
      id: 'run-test',
      at: Date.now(),
      importedIds,
      updatedIds: ['codex-keep'],
      projectIds: runProjectIds,
      sectionIds: [],
      mode: 'interactive',
    }],
  }, null, 2))

  if (threadProject) {
    writeFileSync(join(codexHome, '.codex-global-state.json'), JSON.stringify({
      'local-projects': {
        [threadProject.projectId]: {
          name: threadProject.projectName,
          rootPaths: [threadProject.cwd],
        },
      },
      'thread-project-assignments': Object.fromEntries(
        threadProject.rawIds.map((rawId) => [rawId, { projectId: threadProject.projectId }]),
      ),
    }))
  }

  const ids = [...new Set([...importedIds, 'codex-keep', 'native-1'])]
  for (const id of ids.filter((value) => value.startsWith('codex-'))) {
    const dir = join(home, 'sessions', 'bucket', id)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'session.v4.jsonl'), '')
  }
  const persistence = { async list() { return ids.map((id) => ({ id })) } }
  const cacheDeletes = []
  const ctx = {
    get(key) {
      if (key === 'agents') return { list: () => [] }
      if (key === 'storageDomain') {
        return {
          get() {
            return {
              table() {
                return { async deleteMany(ids) { cacheDeletes.push(...ids) } }
              },
            }
          },
        }
      }
      return undefined
    },
  }
  return { home, codexHome, persistence, ctx, syncStatePath, cacheDeletes }
}

test('rollbackImport: rawId removes only a session recorded as newly imported', async (t) => {
  const { codexHome, persistence, ctx, cacheDeletes } = rollbackFixture(t, {
    importedIds: ['codex-abc'],
  })

  const result = await rollbackImport(ctx, persistence, codexHome, { rawId: 'abc' })
  assert.equal(result.rolledBack, 1)
  assert.equal(result.note, 'rollback session')
  assert.deepEqual(cacheDeletes, ['codex-abc'], 'only the requested imported session is removed')
})

test('rollbackImport: projectId resolves its imported sessions through Codex metadata', async (t) => {
  const { codexHome, persistence, ctx, syncStatePath } = rollbackFixture(t, {
    importedIds: ['codex-abc'],
    runProjectIds: ['p1'],
    projects: { p1: { name: 'Project', workspace: { decision: 'merge' } } },
    threadProject: {
      projectId: 'p1',
      projectName: 'Project',
      cwd: '/tmp/project',
      rawIds: ['abc'],
    },
  })

  const result = await rollbackImport(ctx, persistence, codexHome, { projectId: 'p1' })
  assert.equal(result.rolledBack, 1)
  assert.equal(result.note, 'rollback project')
  const state = JSON.parse(readFileSync(syncStatePath, 'utf8'))
  assert.equal(state.projects.p1, undefined, 'the project decision should be cleared')
})

test('rollbackImport: unknown rawId does not fall back to deleting a native or pre-existing session', async (t) => {
  const { codexHome, persistence, ctx } = rollbackFixture(t, {
    importedIds: ['codex-abc'],
  })

  const result = await rollbackImport(ctx, persistence, codexHome, { rawId: 'native-1' })
  assert.equal(result.rolledBack, 0)
  assert.equal(result.reason, 'no newly imported sessions to roll back')
})

test('client bundle: export mode uses the export catalog groups (they have no projectId)', () => {
  const source = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
  assert.match(
    source,
    /const tabProjects = isExport\s*\?\s*catalogProjects\s*:\s*tab === 'sections'/,
    'export mode must not filter catalog groups by projectId',
  )
})
