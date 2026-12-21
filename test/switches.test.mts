import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { atlasSettings } from '../index.js'
import { parseSimple, surface } from '../lib/declaration.js'

const owner = '@local/independent', id = `${owner}#compact`, hub = surface.split('#')[0]
const title = { en: 'Compact', zh: '紧凑' }
const on = { id: 'on', label: { en: 'On' }, target: { enabled: true } }
const off = { id: 'off', label: { en: 'Off' }, target: { enabled: false } }
const linked = { ...on, requires: [{ item: surface, option: 'on' }] }
const item = { id: 'compact', title, control: 'switch', options: [off, on] }
const doc = { version: 1, owner, items: [item] }

test('a switch parses both polarities and has no preference or arbitrary write surface', () => {
  const parsed = parseSimple(doc, owner, 'zh-CN')
  assert.equal(parsed.title, '紧凑')
  assert.equal(parsed.id, id)
  assert.deepEqual(parsed.options.map(o => [o.id, o.enabled]), [['off', false], ['on', true]])
  for (const bad of [{ ...doc, version: 0 }, { ...doc, owner: 'another' }, { ...doc, items: [] },
    { ...doc, preferences: [] }, { ...doc, items: [item, item] }]) {
    assert.throws(() => parseSimple(bad, owner, 'en'), /settings|one item/)
  }
  for (const option of [off, { ...on, match: on.target }, { ...on, set: on.target },
    { ...on, target: { enabled: true, mode: 'full' } }, { ...on, target: off.target },
    { ...on, target: { enabled: 1 } }, { ...on, requires: [{ item: id, option: 'on' }] },
    { ...on, requires: [{ item: surface, option: 'off' }] }, { ...on, conflicts: [] }]) {
    assert.throws(() => parseSimple({ ...doc, items: [{ ...item, options: [off, option] }] }, owner, 'en'),
      /target|on and off|option fields|requirement/)
  }
  for (const change of [{ control: 'detail' }, { joins: ['unrelated'] }, { id: 'a#b' }]) {
    assert.throws(() => parseSimple({ ...doc, items: [{ ...item, ...change }] }, owner, 'en'), /fields|member|item id/)
  }
})

function fixture(t: TestContext) {
  const base = realpathSync(tmpdir()), root = mkdtempSync(join(base, 'atlas-switch-'))
  t.after(() => {
    assert.equal(realpathSync(root), root)
    assert.equal(dirname(root), base)
    assert.match(root, /\/atlas-switch-\w+$/)
    rmSync(root, { recursive: true })
  })
  const bundles = [], writes = []
  function add(name: string, declaration: object, active = false) {
    const path = join(root, name, 'atlas')
    mkdirSync(path, { recursive: true })
    const save = value => writeFileSync(join(path, 'settings.json'), JSON.stringify(value))
    save(declaration)
    const row = { rowId: `patch-${name}`, entryId: `entry-${name}`, moduleName: name }
    const bundle = { name, rows: [row], installed: true, enabled: active, running: active, overrides: [] }
    bundles.push(bundle)
    return { bundle, row, save }
  }
  const pm = {
    listBundles: async () => bundles,
    listPlugins: async () => bundles.filter(b => b.enabled).map(b => ({ ...b.rows[0], patchId: b.rows[0].rowId,
      enabled: b.running, fiberPhase: b.running ? 'active' : null })),
    setBundleEnabled: async (name, enabled) => {
      writes.push([name, enabled])
      bundles.find(b => b.name === name).enabled = enabled
      return { application: 'applied' }
    },
    setPluginEnabled: async (entry, enabled) => {
      writes.push([entry, enabled])
      bundles.find(b => b.rows[0].entryId === entry).running = enabled
      return { application: 'applied' }
    },
  }
  const catalog = atlasSettings({ pluginManager: pm, effect() {}, get() { assert.fail('No preference read') } }, name => join(root, name))
  return { catalog, pm, add, writes }
}

test('an unknown package joins without a catalog change, invalid siblings and detail rows cannot write', async t => {
  const { catalog, add, writes } = fixture(t)
  const { row, bundle } = add(owner, doc)
  add('invalid', doc)
  add('info', { version: 1, owner: 'info', items: [{ id: 'show', control: 'detail', title }] })
  const rows = await catalog.list('de')
  assert.deepEqual(rows.map(r => [r.owner, r.control]), [[owner, 'switch'], ['invalid', 'detail'], ['info', 'detail']])
  assert.equal(rows[0].title, 'Compact')
  assert.equal(rows[1].problem, 'unavailable')
  await assert.rejects(catalog.open('info#show'), /read-only/)
  await assert.rejects(catalog.open('invalid#compact'), /owner/)
  await assert.rejects(catalog.open(`${owner}#other`), /Unknown/)
  const view = await catalog.open(id)
  view.select('on')
  view.select('off')
  await view.apply()
  assert.deepEqual(writes, [])
  for (const target of ['on', 'on', 'off', 'off', 'on']) {
    const draft = await catalog.open(id)
    draft.select(target)
    await draft.apply()
    assert.equal((await catalog.open(id)).selected, target)
  }
  assert.equal(bundle.enabled, true)
  assert.deepEqual(writes, [[owner, true], [row.entryId, true], [row.entryId, false], [row.entryId, true]])
})

test('multi-row bundles expose one localized detail, never a synthetic switch or shared active state', async t => {
  const { catalog, add, writes } = fixture(t)
  const { bundle, save } = add(owner, { ...doc, items: [{ id: 'show', control: 'detail', title }] })
  bundle.rows.push({ rowId: 'second', entryId: 'second', moduleName: `${owner}/extra` })
  const bad = add('invalid', doc)
  bad.bundle.meta = { title: {} }
  const [detail, fallback] = await catalog.list('zh-CN')
  assert.deepEqual(detail, { owner, id: `${owner}#show`, title: '紧凑', state: 'unselected', control: 'detail' })
  assert.equal(fallback.title, 'invalid')
  bundle.enabled = true
  assert.equal((await catalog.list())[0].state, undefined)
  await assert.rejects(catalog.open(detail.id), /read-only/)
  save(doc)
  await assert.rejects(catalog.open(id), /single-row/)
  assert.equal((await catalog.list())[0].problem, 'unavailable')
  assert.deepEqual(writes, [])
})

test('a changed row, newly required dependency and conflicting native row cannot expand the preview', async t => {
  const { catalog, add, writes } = fixture(t)
  const { row, save } = add(owner, doc)
  const draft = await catalog.open(id)
  draft.select('on')
  row.rowId = 'replacement'
  await assert.rejects(draft.apply(), /changed/)
  assert.equal(draft.draft, 'on')
  const second = await catalog.open(id)
  second.select('on')
  save({ ...doc, items: [{ ...item, options: [off, linked] }] })
  await assert.rejects(second.apply(), /changed/)
  const other = add('other', {}, true)
  other.row.rowId = row.rowId
  await assert.rejects(catalog.open(id), /Ambiguous/)
  assert.deepEqual(writes, [])
})

test('new consumers invalidate a stop preview, absent hub blocks only enabling', async t => {
  const { catalog, add, writes } = fixture(t)
  const leaf = add(owner, { ...doc, items: [{ ...item, options: [off, linked] }] })
  const view = await catalog.open(id)
  view.select('on')
  await assert.rejects(view.apply(), /Requires/)
  const provider = add(hub, { ...doc, owner: hub, items: [{ ...item, id: 'surface' }] }, true)
  const stop = await catalog.open(surface)
  stop.select('off')
  leaf.bundle.enabled = leaf.bundle.running = true
  await assert.rejects(stop.apply(), /changed/)
  assert.deepEqual((await catalog.open(surface)).affected, [id])
  assert.deepEqual(writes, [])
  provider.bundle.running = false
  const pending = await catalog.open(id)
  assert.equal(pending.selected, undefined)
  pending.select('off')
  await pending.apply()
  assert.deepEqual(writes, [[leaf.row.entryId, false]])
})

test('a claimed activation without readback cannot be replayed', async t => {
  const { catalog, pm, add, writes } = fixture(t)
  add(owner, doc)
  pm.setPluginEnabled = async () => ({ application: 'applied' })
  const view = await catalog.open(id)
  view.select('on')
  await assert.rejects(view.apply(), /Start unverified/)
  await assert.rejects(view.apply(), /Read and select/)
  assert.equal(view.draft, 'on')
  assert.deepEqual(writes, [[owner, true]])
})
