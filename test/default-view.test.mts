import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { atlasSettings, name } from '../index.js'
import { parseSimple } from '../lib/declaration.js'
import { parseViewResponse, viewOwner, viewRoute, viewSetting } from '../lib/default-view.js'

const title = { en: 'Default view', zh: '默认视图' }
const toggle = { id: 'enabled', title: { en: 'Session list' }, control: 'switch', options: [
  { id: 'on', label: { en: 'On' }, target: { enabled: true } },
  { id: 'off', label: { en: 'Off' }, target: { enabled: false } },
] }
const values = ['all', 'collapsed', 'attention']
const preference = { id: 'view', scope: 'device', values }
const options = values.map((id, index) => ({ id, label: { en: id, zh: ['全部', '收起', '需关注'][index] }, target: { view: id } }))
const choice = { id: 'default-view', control: 'choice', title, options }
const doc = { version: 1, owner: viewOwner, preferences: [preference], items: [toggle, choice] }
const expected = { id: viewSetting, owner: viewOwner, title: '默认视图', scope: 'device', control: 'choice',
  options: options.map(o => ({ id: o.id, label: o.label.zh })) }

test('only a compatible device declaration yields a view and the native switch is independent', () => {
  const parse = raw => parseSimple(raw, viewOwner, 'zh-CN')
  assert.deepEqual(parse({ ...doc, items: [choice, toggle] }).view, expected)
  assert.throws(() => parse({ ...doc, version: 2 }), /version/)
  assert.throws(() => parse({ ...doc, owner: 'other' }), /owner/)
  assert.throws(() => parse({ ...doc, items: [toggle, toggle] }), /one item/)
  assert.throws(() => parse({ ...doc, items: [{ ...toggle, id: 'default-view' }] }), /one item/)
  for (const bad of [
    { owner: viewOwner, version: 1, items: [toggle] },
    { ...doc, preferences: [{ ...preference, scope: 'profile' }] },
    { ...doc, preferences: [{ ...preference, values: ['all', 'all', 'other'] }] },
    { ...doc, preferences: [preference, preference] },
    { ...doc, items: [toggle, { ...choice, id: 'other' }] },
    { ...doc, items: [toggle, { ...choice, options: [options[1], ...options.slice(1)] }] },
    ...[{ view: 'collapsed' }, { view: 'all', enabled: true }, { key: 'view', value: 'all' }].map(target => ({
      ...doc, items: [toggle, { ...choice, options: [{ ...options[0], target }, ...options.slice(1)] }],
    })),
  ]) {
    const parsed = parse(bad)
    assert.equal(parsed.control, 'switch')
    assert.equal(parsed.id, `${viewOwner}#enabled`)
    assert.equal(parsed.view, undefined)
  }
})

test('the client parses a detached declaration and rejects mixed responses, saved values and write targets', () => {
  const item = { ...expected, state: 'active' }
  const response = { version: 1, item }
  const copy = structuredClone(response)
  const parsed = parseViewResponse(copy)
  copy.item.options[0].label = 'changed'
  assert.deepEqual(parsed, response)
  for (const valid of [{ version: 1, managed: true }, { version: 1, item: null }]) assert.deepEqual(parseViewResponse(valid), valid)
  for (const bad of [null, {}, { version: 1, managed: false }, { ...response, managed: true }, { ...response, version: 2 },
    ...[{ id: `${viewOwner}#enabled` }, { owner: 'other' }, { title: ' ' }, { state: 'unknown' }, { scope: 'profile' },
      { control: 'switch' }, { saved: 'all' }, { options: [] }, { options }].map(changes => ({ ...response, item: { ...item, ...changes } })),
    ...[{ id: 'other' }, { id: 'collapsed' }, { label: '' }, { target: { enabled: true } }].map(change => ({
      ...response, item: { ...item, options: [{ ...item.options[0], ...change }, ...item.options.slice(1)] },
    })),
  ]) assert.throws(() => parseViewResponse(bad), /Invalid|Unsupported|distinct/)
})

function fixture(t: TestContext) {
  const base = realpathSync(tmpdir()), root = mkdtempSync(join(base, 'atlas-view-'))
  t.after(() => {
    assert.equal(realpathSync(root), root)
    assert.equal(dirname(root), base)
    assert.match(root, /\/atlas-view-\w+$/)
    rmSync(root, { recursive: true })
  })
  mkdirSync(join(root, 'atlas'))
  const save = value => writeFileSync(join(root, 'atlas/settings.json'), JSON.stringify(value))
  save(doc)
  const row = { moduleName: viewOwner, rowId: 'session-list', entryId: 'entry' }
  const plugin = { ...row, patchId: row.rowId, enabled: false, fiberPhase: null }
  const bundle = { name: viewOwner, installed: true, enabled: false, overrides: [], rows: [row] }
  const profile = { name, installed: true, enabled: true, overrides: [], rows: [] }
  const writes = []
  const pm = {
    listBundles: async () => [profile, bundle],
    listPlugins: async () => bundle.enabled ? [plugin] : [],
    async setPluginEnabled(entry, enabled) {
      writes.push([entry, enabled])
      Object.assign(plugin, { enabled, fiberPhase: enabled ? 'active' : null })
      return { application: 'applied' }
    },
  }
  let route, dispose, unregister
  const catalog = atlasSettings({
    pluginManager: pm,
    effect(start) { dispose = start() },
    get() { assert.fail('the host must never inspect device storage') },
    inject(keys, install) {
      assert.deepEqual(keys, ['connection'])
      install({ effect(start) { unregister = start() }, connection: { fetch: {
        register(value) { route = value; return () => { route = undefined } },
      } } })
    },
  }, owner => { assert.equal(owner, viewOwner); return root })
  const request = (method = 'GET') => route.fetch(new Request(`http://localhost${viewRoute}?locale=zh-CN`, { method }))
  return { catalog, pm, save, get route() { return route }, request, bundle, profile, writes, dispose, unregister }
}

test('discovery lists a device choice independent from native activation, including before first start', async t => {
  const { catalog, bundle, request, save, writes } = fixture(t)
  const [row, view] = await catalog.list('zh-CN')
  assert.equal(row.id, `${viewOwner}#enabled`)
  assert.deepEqual(view, { ...expected, state: 'unselected' })
  assert.deepEqual(await (await request()).json(), { version: 1, item: view })
  await assert.rejects(catalog.open(viewSetting), /read-only/)
  bundle.enabled = true
  assert.deepEqual(await (await request()).json(), { version: 1, item: { ...expected, state: 'disabled' } })
  assert.deepEqual(writes, [])
  const sw = await catalog.open(row.id)
  sw.select('on')
  await sw.apply()
  assert.deepEqual(await (await request()).json(), { version: 1, item: { ...expected, state: 'active' } })
  save({ ...doc, preferences: [] })
  assert.deepEqual(await (await request()).json(), { version: 1, item: null })
  assert.deepEqual((await catalog.list()).map(i => i.id), [row.id])
  const stop = await catalog.open(row.id)
  stop.select('off')
  await stop.apply()
  assert.deepEqual(writes, [['entry', true], ['entry', false]])
})

test('the exact GET endpoint only publishes metadata for an independent profile and releases on disposal', async t => {
  const f = fixture(t)
  assert.equal(f.route.path, '/api/dsh-atlas-default-view')
  assert.deepEqual(f.route.methods, ['GET'])
  assert.equal((await f.request('POST')).status, 405)
  f.profile.enabled = false
  const managed = await f.request()
  assert.equal(managed.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await managed.json(), { version: 1, managed: true })
  f.profile.enabled = true
  f.bundle.installed = false
  assert.deepEqual(await (await f.request()).json(), { version: 1, item: null })
  f.pm.listBundles = async () => { throw Error('inventory unavailable') }
  assert.equal((await f.request()).status, 503)
  f.dispose()
  assert.equal((await f.request()).status, 503)
  f.unregister()
  assert.equal(f.route, undefined)
  assert.deepEqual(f.writes, [])
})
