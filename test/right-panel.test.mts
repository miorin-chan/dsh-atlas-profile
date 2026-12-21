import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { atlasSettings } from '../index.js'
import { parseDeclaration } from '../lib/contract.js'
import { readDeclaration } from '../lib/declaration.js'

const owner = '@miorin/dsh-aggressive-sidebar'
const setting = `${owner}#wide-layout`

function settings(pkg = owner, id = 'wide-layout') {
  return {
    version: 1,
    owner: pkg,
    preferences: [{ id: 'mode', scope: 'profile', values: ['fullscreen', 'left-sidebar'] }],
    items: [{
      id,
      control: 'choice',
      title: { en: 'Panel', zh: '右栏' },
      options: [
        { id: 'full', label: { en: 'Full' }, target: { enabled: true, mode: 'fullscreen' } },
        { id: 'native', label: { en: 'Original' }, target: { enabled: false } },
        { id: 'keep-left', label: { en: 'Left' }, target: { enabled: true, mode: 'left-sidebar' } },
      ],
    }],
  }
}

test('parse a reordered declaration into detached options with language fallback', () => {
  const raw = settings()
  const [parsed] = parseDeclaration(raw, owner, 'zh-CN', { strict: true }).items
  raw.items[0].options[0].target.mode = 'bad'
  assert.equal(parsed.title, '右栏')
  assert.deepEqual(parsed.options[0].target, { enabled: true, mode: 'fullscreen' })
  assert.equal(parsed.options[0].label, 'Full')
  assert.deepEqual(parsed.options[1].target, { enabled: false })
})

test('reject old contracts, incompatible choices and ambiguous option targets', () => {
  const doc = settings(), [item] = doc.items, [full, native] = item.options
  for (const bad of [
    { ...doc, version: 2 },
    { ...doc, owner: 'other' },
    { ...doc, schema: '1.0' },
    { ...doc, items: [item, item] },
    { ...doc, preferences: [{ ...doc.preferences[0], values: ['fullscreen', 'fullscreen'] }] },
  ]) {
    assert.throws(() => parseDeclaration(bad, owner, 'en', { strict: true }))
  }
  for (const bad of [
    { ...full, match: full.target, set: full.target },
    { ...full, target: { ...full.target, other: true } },
    { ...full, target: { enabled: true, mode: 'left-sidebar' } },
    { ...native, target: { enabled: false, mode: 'fullscreen' } },
    native,
  ]) {
    const copy = settings()
    copy.items[0].options[0] = bad as typeof copy.items[0]['options'][0]
    assert.throws(() => parseDeclaration(copy, owner, 'en', { strict: true }))
  }
})

function directory(t: TestContext) {
  const base = realpathSync(tmpdir()), root = mkdtempSync(join(base, 'atlas-layout-'))
  t.after(() => {
    assert.equal(realpathSync(root), root)
    assert.equal(dirname(root), base)
    assert.match(root, /\/atlas-layout-\w+$/)
    rmSync(root, { recursive: true })
  })
  return root
}

test('bound the installed file and never follow links outside the bundle', async t => {
  const root = directory(t), file = join(root, 'atlas/settings.json')
  mkdirSync(join(root, 'atlas'))
  await assert.rejects(readDeclaration(root), { code: 'ENOENT' })
  writeFileSync(file, Buffer.alloc(256 * 1024 + 1))
  await assert.rejects(readDeclaration(root), /Oversized/)
  const linked = directory(t)
  symlinkSync(join(root, 'atlas'), join(linked, 'atlas'))
  await assert.rejects(readDeclaration(linked), /Linked/)
})

const left = { state: 'explicit', value: 'left-sidebar' }
function fixture(t: TestContext, pkg = owner, itemLocalId = 'wide-layout') {
  const root = directory(t), file = join(root, 'atlas/settings.json')
  mkdirSync(join(root, 'atlas'))
  writeFileSync(file, JSON.stringify(settings(pkg, itemLocalId)))
  const row = { entryId: 'entry', rowId: 'row', moduleName: pkg }
  const bundle = { name: pkg, installed: true, enabled: true, rows: [row], overrides: [] }
  const writes: string[] = []
  const api = { version: 1, mode: { read: () => left, write: (mode: string) => { writes.push(mode) } } }
  let dispose: (() => void) | undefined
  const itemId = `${pkg}#${itemLocalId}`
  const catalog = atlasSettings({
    get: (key: string) => (key === `atlas:${itemId}` ? api : undefined),
    effect: (start: () => () => void) => { dispose = start() },
    pluginManager: {
      listBundles: async () => [bundle],
      listPlugins: async () => [{ ...row, patchId: row.rowId, enabled: true, fiberPhase: 'active' }],
      setPluginEnabled: async () => { writes.push('toggle'); return { application: 'overridden' } },
    },
  } as any, () => root)
  return { panel: { open: () => catalog.open(itemId) }, api, file, bundle, writes, dispose: () => dispose?.() }
}

test('works generically for any third-party package declaring a profile-scoped choice preference', async t => {
  const thirdParty = '@community/custom-pane'
  const f = fixture(t, thirdParty, 'pane-mode')
  let stored = 'left-sidebar'
  f.api.mode.read = () => ({ state: 'explicit', value: stored })
  f.api.mode.write = (mode: string) => { f.writes.push(mode); stored = mode }
  const view = await f.panel.open()
  assert.equal(view.selected, 'keep-left')
  view.select('full')
  const res = await view.apply()
  assert.deepEqual(res, { state: 'active', saved: { state: 'explicit', value: 'fullscreen' } })
  assert.deepEqual(f.writes, ['fullscreen'])
})

test('a missing declaration at apply, a multi-row bundle or an invalid selection cannot mutate state', async t => {
  const { panel, file, bundle, writes } = fixture(t)
  const view = await panel.open()
  view.select('full')
  assert.throws(() => view.select('bad'), /Unknown option/)
  await assert.rejects(view.apply(), /select/)
  view.select('native')
  writeFileSync(file, '{}')
  await assert.rejects(view.apply(), /Missing settings/)
  writeFileSync(file, JSON.stringify(settings()))
  bundle.rows.push(bundle.rows[0])
  await assert.rejects(panel.open(), /single-row/)
  assert.deepEqual(writes, [])
})

test('unreadable or incompatible preferences preserve choices and cannot authorize writes', async t => {
  const { panel, api, writes } = fixture(t)
  api.version = 2
  const view = await panel.open()
  assert.equal(view.selected, undefined)
  assert.equal(view.saved?.state, 'unavailable')
  view.select('full')
  await assert.rejects(view.apply(), /unavailable/)
  assert.equal(view.draft, 'full')
  api.version = 1
  api.mode.read = () => { throw Error('unreadable') }
  const stop = await panel.open()
  stop.select('native')
  await assert.rejects(stop.apply(), /overridden/)
  assert.deepEqual(writes, ['toggle'])
})

test('removing an explicit default during editing conflicts even though its display did not change', async t => {
  const { panel, api, writes } = fixture(t)
  const draft = await panel.open()
  draft.select('full')
  api.mode.read = () => ({ ...left, state: 'inherited' })
  await assert.rejects(draft.apply(), /Mode changed/)
  assert.equal(draft.draft, 'full')
  assert.deepEqual(writes, [])
})

test('a successful call without a matching readback is unverified and cannot be replayed', async t => {
  const { panel, writes } = fixture(t)
  const draft = await panel.open()
  draft.select('full')
  await assert.rejects(draft.apply(), /unverified/)
  await assert.rejects(draft.apply(), /Read and select/)
  assert.deepEqual(writes, ['fullscreen'])
})

test('ignore a late read after Profile exits and a late write after the provider remounts', async t => {
  const { panel, api, writes, dispose } = fixture(t)
  const draft = await panel.open()
  draft.select('full')
  const called = Promise.withResolvers<void>(), done = Promise.withResolvers<void>()
  api.mode.write = async (mode: string) => { writes.push(mode); called.resolve(); await done.promise }
  const pending = draft.apply()
  await called.promise
  api.mode = { ...api.mode }
  done.resolve()
  await assert.rejects(pending, /binding changed/)
  assert.deepEqual(writes, ['fullscreen'])
  api.mode.read = async () => { dispose(); return left }
  await assert.rejects(panel.open(), /binding changed/)
})
