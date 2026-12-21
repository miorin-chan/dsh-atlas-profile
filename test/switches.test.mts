import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { atlasSettings } from '../index.js'
import { parseDeclaration } from '../lib/contract.js'
import { inbox, surface } from '../lib/declaration.js'

const owner = '@local/independent', id = `${owner}#compact`, hub = surface.split('#')[0]
const title = { en: 'Compact', zh: '紧凑' }
const on = { id: 'on', label: { en: 'On' }, target: { enabled: true } }
const off = { id: 'off', label: { en: 'Off' }, target: { enabled: false } }
const linked = { ...on, requires: [{ item: surface, option: 'on' }] }
const item = { id: 'compact', title, control: 'switch', options: [off, on] }
const doc = { version: 1, owner, items: [item] }

test('a switch parses both polarities and rejects invalid targets or self-references', () => {
  const [parsed] = parseDeclaration(doc, owner, 'zh-CN', { strict: true }).items
  assert.equal(parsed.title, '紧凑')
  assert.equal(parsed.id, id)
  assert.deepEqual(parsed.options.map(o => [o.id, o.target.enabled]), [['off', false], ['on', true]])
  for (const bad of [{ ...doc, version: 0 }, { ...doc, owner: 'another' }, { ...doc, items: [] },
    { ...doc, items: [item, item] }]) {
    assert.throws(() => parseDeclaration(bad, owner, 'en', { strict: true }))
  }
  for (const option of [off, { ...on, match: on.target }, { ...on, set: on.target },
    { ...on, target: { enabled: true, mode: 'full' } }, { ...on, target: off.target },
    { ...on, target: { enabled: 1 } }, { ...on, requires: [{ item: id, option: 'on' }] }]) {
    assert.throws(() => parseDeclaration({ ...doc, items: [{ ...item, options: [off, option] }] }, owner, 'en', { strict: true }))
  }
  for (const change of [{ control: 'detail' }, { joins: ['unrelated'] }, { id: 'a#b' }]) {
    assert.throws(() => parseDeclaration({ ...doc, items: [{ ...item, ...change }] }, owner, 'en', { strict: true }))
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
  const bundles: any[] = [], writes: any[] = []
  function add(name: string, declaration: object, active = false) {
    const path = join(root, name, 'atlas')
    mkdirSync(path, { recursive: true })
    const save = (value: object) => writeFileSync(join(path, 'settings.json'), JSON.stringify(value))
    save(declaration)
    const row = { rowId: `patch-${name}`, entryId: `entry-${name}`, moduleName: name }
    const bundle = { name, rows: [row], installed: true, enabled: active, running: active, overrides: [] }
    bundles.push(bundle)
    return { bundle, row, save }
  }
  const pm = {
    listBundles: async () => bundles,
    listPlugins: async () => bundles.filter(b => b.enabled).map(b => ({
      ...b.rows[0], patchId: b.rows[0].rowId, enabled: b.running, fiberPhase: b.running ? 'active' : null,
    })),
    setBundleEnabled: async (name: string, enabled: boolean) => {
      writes.push([name, enabled])
      bundles.find(b => b.name === name).enabled = enabled
      return { application: 'applied' }
    },
    setPluginEnabled: async (entry: string, enabled: boolean) => {
      writes.push([entry, enabled])
      bundles.find(b => b.rows[0].entryId === entry).running = enabled
      return { application: 'applied' }
    },
  }
  const catalog = atlasSettings({
    pluginManager: pm,
    effect() {},
    get() { assert.fail('No preference read') },
  } as any, name => join(root, name))
  return { catalog, pm, add, writes }
}

test('an unknown package joins without a catalog change, invalid siblings and detail rows cannot write', async t => {
  const { catalog, add, writes } = fixture(t)
  const { row, bundle } = add(owner, doc)
  add('invalid', doc)
  add('info', { version: 1, owner: 'info', items: [{ id: 'show', control: 'detail', title }] })
  const rows = await catalog.list('de')
  assert.deepEqual(rows.map(r => [r.owner, r.control]), [[owner, 'switch'], ['info', 'detail'], ['invalid', 'detail']])
  assert.equal(rows[0].title, 'Compact')
  assert.equal(rows[2].problem, 'unavailable')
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
  await assert.rejects(catalog.open(detail.id as string), /read-only/)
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

const provider = { ...doc, owner: hub, items: [{ ...item, id: 'surface' }] }
const collector = (pkg: string) => ({ ...doc, owner: pkg, items: [{ ...item, joins: [inbox], options: [off, linked] }] })

test('inbox and arbitrary open collections coalesce shared hubs, freeze members and keep outside consumers active', async t => {
  const { catalog, add, writes } = fixture(t)
  const center = add(hub, provider)
  const peer = add('outside', { ...doc, owner: 'outside', items: [{ ...item, options: [off, linked] }] }, true)
  await assert.rejects(catalog.openInbox(), /No installed/)
  const one = add('a', collector('a')), two = add('b', collector('b'))
  const group = await catalog.openInbox('zh-CN')
  assert.equal(group.state, 'off')
  assert.deepEqual(group.members.map(m => m.title), ['紧凑', '紧凑'])
  const preview = group.select('on')
  assert.deepEqual(preview.map(p => p.id), [surface, 'a#compact', 'b#compact'])
  assert.deepEqual(preview[0].requiredBy, ['a#compact', 'b#compact'])
  assert.deepEqual(group.select('off'), [])
  assert.throws(() => group.select('other' as any), /Unknown option/)
  await assert.rejects(group.apply(), /select/)
  group.select('on')
  const late = add('c', collector('c'))
  group.members.push({ id: 'outside#compact', title: 'outside', state: 'active' })
  assert.deepEqual(writes, [])
  assert.deepEqual(await group.apply(), { state: 'on' })
  assert.equal(group.draft, undefined)
  assert.deepEqual(writes, [[hub, true], [center.row.entryId, true], ['a', true], [one.row.entryId, true],
    ['b', true], [two.row.entryId, true]])
  assert.equal(late.bundle.enabled, false)
  const next = await catalog.openInbox()
  assert.equal(next.state, 'partial')
  assert.equal(next.running, 2)
  assert.deepEqual(next.select('on').map(p => p.id), ['c#compact'])
  assert.deepEqual(next.select('off').map(p => p.id), ['a#compact', 'b#compact'])
  await next.apply()
  assert.equal(center.bundle.running, true)
  assert.equal(peer.bundle.running, true)
  assert.equal(late.bundle.enabled, false)
  assert.equal((await catalog.openInbox()).state, 'off')

  // Arbitrary third-party open collection works without hardcoding inbox.
  const customCol = '@community/pack#widgets'
  add('@community/w1', { version: 1, owner: '@community/w1', items: [{ ...item, joins: [customCol] }] })
  const custom = await catalog.openCollection(customCol, 'en')
  assert.equal(custom.state, 'off')
  custom.select('on')
  assert.deepEqual(await custom.apply(), { state: 'on' })
})

test('missing hub blocks completion but allows stopping an orphan collector', async t => {
  const { catalog, add, writes } = fixture(t)
  const leaf = add(owner, collector(owner), true)
  const start = await catalog.openInbox()
  assert.equal(start.state, 'partial')
  assert.equal(start.hub, undefined)
  start.select('on')
  await assert.rejects(start.apply(), /Requires/)
  assert.equal(start.draft, 'on')
  assert.deepEqual(writes, [])
  const stop = await catalog.openInbox()
  stop.select('off')
  await stop.apply()
  assert.deepEqual(writes, [[leaf.row.entryId, false]])
})

test('check the whole scope before starting the hub and refuse expanded changes', async t => {
  const { catalog, add, writes } = fixture(t)
  add(hub, provider)
  add('a', collector('a'))
  const last = add('z', collector('z'), true)
  const expired = await catalog.openInbox()
  expired.select('on')
  last.bundle.running = false
  await assert.rejects(expired.apply(), /Plugin changed/)
  const changed = await catalog.openInbox()
  changed.select('on')
  last.save({ ...doc, owner: 'z', items: [{ ...item, options: [off, linked] }] })
  await assert.rejects(changed.apply(), /Inbox changed/)
  assert.equal(changed.draft, 'on')
  assert.deepEqual(writes, [])
})

test('interrupted inbox apply retains progress, rereading skips completed and externally satisfied rows', async t => {
  const { catalog, pm, add, writes } = fixture(t)
  add(hub, provider, true)
  add('a', collector('a'))
  const b = add('b', collector('b')), c = add('c', collector('c'))
  const original = pm.setPluginEnabled
  pm.setPluginEnabled = async (entry: string, enabled: boolean) => entry === b.row.entryId ? { application: 'failed' } : original(entry, enabled)
  const first = await catalog.openInbox()
  first.select('on')
  await assert.rejects(first.apply(), /failed/)
  assert.deepEqual(first.completed, ['a#compact'])
  assert.equal(first.draft, 'on')
  await assert.rejects(first.apply(), /select/)
  assert.equal(c.bundle.enabled, false)
  pm.setPluginEnabled = original
  const retry = await catalog.openInbox()
  assert.deepEqual(retry.select('on').map(p => p.id), ['b#compact', 'c#compact'])
  c.bundle.enabled = c.bundle.running = true
  await retry.apply()
  assert.deepEqual(writes, [['a', true], ['entry-a', true], ['b', true], ['entry-b', true]])
  assert.equal((await catalog.openInbox()).state, 'on')
})

test('a concurrent stop of a previously confirmed member prevents group success', async t => {
  const { catalog, pm, add, writes } = fixture(t)
  add(hub, provider, true)
  const a = add('a', collector('a'), true)
  add('b', collector('b'))
  const original = pm.setPluginEnabled
  pm.setPluginEnabled = async (entry: string, enabled: boolean) => {
    a.bundle.running = false
    return original(entry, enabled)
  }
  const batch = await catalog.openInbox()
  batch.select('on')
  await assert.rejects(batch.apply(), /Inbox result unverified: a#compact/)
  assert.equal(batch.draft, 'on')
  assert.deepEqual(writes, [['b', true], ['entry-b', true]])
})
