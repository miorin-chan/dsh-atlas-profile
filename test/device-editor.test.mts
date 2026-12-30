import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { createClientPreferences } from '../lib/client-preferences.js'
import { parseDeclaration, type PreferenceSpec, type SavedPreference } from '../lib/contract.js'
import { createStandaloneStore } from '../lib/standalone-store.js'
import { exportList } from '../lib/settings-export.js'
import type { StandaloneSnapshot } from '../lib/planner.js'

const viewOwner = '@miorin/dsh-session-list-toggle'
const viewSetting = `${viewOwner}#default-view`
const watchedOwner = '@miorin/dsh-watched-sessions'
const watchedSetting = `${watchedOwner}#default-view`
const values = ['all', 'collapsed', 'attention']
const viewSpec: PreferenceSpec = { id: 'view', scope: 'device', values }
const inherited: SavedPreference = { state: 'inherited', value: 'attention' }
const explicit = (value: string): SavedPreference => ({ state: 'explicit', value })

function makeDeviceSnapshot(state: 'active' | 'disabled' = 'active'): StandaloneSnapshot {
  const decl1 = parseDeclaration({
    version: 1, owner: viewOwner, preferences: [viewSpec],
    items: [{
      id: 'default-view', control: 'choice', title: { en: 'Default view' },
      options: values.map(id => ({ id, label: { en: id }, target: { view: id } })),
    }],
  }, viewOwner, 'en')
  const decl2 = parseDeclaration({
    version: 1, owner: watchedOwner, preferences: [viewSpec],
    items: [{
      id: 'default-view', control: 'choice', title: { en: 'Watched view' },
      options: values.map(id => ({ id, label: { en: id }, target: { view: id } })),
    }],
  }, watchedOwner, 'en')
  return {
    version: 1, locale: 'en', registries: {},
    bundles: {
      [viewOwner]: { owner: viewOwner, installed: true, enabled: true, rowState: state },
      [watchedOwner]: { owner: watchedOwner, installed: true, enabled: true, rowState: state },
    },
    installInfo: {}, groups: [], collections: [], presets: [], problems: [],
    items: [
      { ...decl1.items[0], source: 'installed', profileSaved: {}, profileWritable: {} },
      { ...decl2.items[0], source: 'installed', profileSaved: {}, profileWritable: {} },
    ],
  }
}

function fixture() {
  const notices = new Set<() => void>(), writes: string[] = []
  const data = { saved: inherited as unknown, state: 'active' as 'active' | 'disabled', offline: false }
  const injections = new Map<string, (scope: { get(k: string): unknown }) => () => void>()
  const store = createStandaloneStore(
    (key, install) => {
      injections.set(key, install)
      return () => { injections.delete(key) }
    },
    {
      async fetchSnapshot() {
        if (data.offline) throw Error('Offline')
        return makeDeviceSnapshot(data.state)
      },
      async applyHost() { assert.fail('Pure device preference must not POST to Host') },
    },
  )
  const service = {
    version: 1,
    view: {
      read: () => data.saved,
      write(value: string): unknown {
        writes.push(value)
        data.saved = explicit(value)
        for (const notify of notices) notify()
        return undefined
      },
      subscribe(notify: () => void) { notices.add(notify); return () => { notices.delete(notify) } },
    },
  }
  const attach = (key = `atlas:${viewSetting}`, svc: unknown = service) => {
    const install = injections.get(key)
    assert.ok(install, `missing dynamic injection for ${key}`)
    return install({ get: (k: string) => (k === key ? svc : undefined) })
  }
  return { data, store, service, notices, writes, injections, attach }
}

test('export reads the device again, leaves the pending choice alone and refuses stale fallback on failure', async () => {
  const { store, attach, writes, data } = fixture()
  await store.refresh()
  attach()
  await settle()
  store.selectItem(viewSetting, 'collapsed')
  data.saved = explicit('all')
  const current = await store.readCurrent()
  assert.ok(current)
  const list = exportList(current.snapshot, current.devicePrefs, undefined)
  assert.deepEqual(list.entries.map(e => e.setting), [
    { id: viewSetting, preference: 'view', scope: 'device', value: 'all' },
  ])
  data.offline = true
  assert.equal(await store.readCurrent(), undefined)
  assert.equal(store.snapshot().draft[viewSetting].optionId, 'collapsed')
  assert.deepEqual(writes, [])
  store.dispose()
})

test('only explicit values match, preview and repeated apply never duplicate a save, and multiple plugins bind independently', async () => {
  const { store, attach, writes, data } = fixture()
  await store.refresh()
  attach()
  const watchedWrites: string[] = []
  let watchedVal: SavedPreference = explicit('all')
  attach(`atlas:${watchedSetting}`, {
    version: 1,
    view: {
      read: () => watchedVal,
      write: (v: string) => { watchedWrites.push(v); watchedVal = explicit(v) },
    },
  })
  await settle()

  store.selectItem(viewSetting, 'attention')
  store.selectItem(watchedSetting, 'collapsed')
  assert.equal(store.snapshot().draft[viewSetting]?.optionId, 'attention')
  assert.equal(store.snapshot().draft[watchedSetting]?.optionId, 'collapsed')
  assert.deepEqual(writes, [])
  assert.deepEqual(watchedWrites, [])

  await Promise.all([store.apply(), store.apply()])
  assert.deepEqual(writes, ['attention'])
  assert.deepEqual(watchedWrites, ['collapsed'])
  assert.deepEqual(store.snapshot().devicePrefs[viewSetting]?.saved.view, explicit('attention'))
  assert.deepEqual(store.snapshot().devicePrefs[watchedSetting]?.saved.view, explicit('collapsed'))

  // Selecting already-explicit value clears draft with zero writes.
  store.selectItem(viewSetting, 'attention')
  assert.equal(store.snapshot().draft[viewSetting], undefined)

  // Selecting collapsed when externally already explicit collapsed skips write.
  store.selectItem(viewSetting, 'collapsed')
  data.saved = explicit('collapsed')
  await store.apply()
  assert.equal(store.snapshot().draft[viewSetting], undefined)
  assert.deepEqual(writes, ['attention'])
})

test('silent changes in source, value, readability or activation cannot authorize a stale write', async () => {
  for (const changed of [inherited, explicit('all'), { state: 'unavailable' }, null, { state: 'explicit', value: 'bad' }, 'stop']) {
    const { store, attach, data, writes } = fixture()
    data.saved = explicit('attention')
    await store.refresh()
    attach()
    await settle()
    store.selectItem(viewSetting, 'collapsed')
    if (changed === 'stop') data.state = 'disabled'
    else data.saved = changed
    await store.apply()
    assert.equal(store.snapshot().notice?.status, 'stale')
    assert.equal(store.snapshot().draft[viewSetting]?.optionId, 'collapsed')
    assert.deepEqual(writes, [])
  }
})

test('disabled, incompatible and read-only providers keep the declaration without a writable baseline', async () => {
  for (const svc of [undefined, { version: 2, view: { read: () => inherited } },
    { version: 1, view: { read: () => inherited } }, { version: 1, view: { read: () => { throw Error('Denied') } } }]) {
    const prefs = createClientPreferences()
    prefs.attach(viewSetting, [viewSpec], svc, () => svc)
    await settle()
    assert.equal(Boolean(prefs.snapshot()[viewSetting]?.writable.view), false)
    const res = await prefs.applyPreference(viewSetting, 'view', 'all')
    assert.notEqual(res.status, 'applied')
  }
})

test('both load orders, remounts and late reads keep at most one subscription and the newest result', async () => {
  const notices = new Set<() => void>()
  let currentSaved: unknown = inherited
  const service = {
    version: 1,
    view: {
      read: () => currentSaved,
      write: () => {},
      subscribe(notify: () => void) { notices.add(notify); return () => { notices.delete(notify) } },
    },
  }
  const prefs = createClientPreferences()
  const late = Promise.withResolvers<unknown>()
  currentSaved = late.promise
  const detach = prefs.attach(viewSetting, [viewSpec], service, () => service)
  await settle()
  const [oldNotice] = notices
  assert.equal(notices.size, 1)
  detach()
  assert.equal(notices.size, 0)
  currentSaved = explicit('all')
  const stop = prefs.attach(viewSetting, [viewSpec], service, () => service)
  await settle()
  const current = prefs.snapshot()
  assert.deepEqual(current[viewSetting]?.saved.view, explicit('all'))
  late.resolve(inherited)
  oldNotice()
  detach()
  await settle()
  assert.deepEqual(prefs.snapshot()[viewSetting]?.saved.view, explicit('all'))
  assert.equal(notices.size, 1)
  prefs.dispose()
  assert.equal(notices.size, 0)
  stop()
})

test('a late write confirmation cannot clear or replay a draft after remount', async () => {
  const { store, data, service, attach, writes } = fixture()
  const pending = Promise.withResolvers<void>()
  service.view.write = (value: string) => { writes.push(value); return pending.promise }
  await store.refresh()
  const detach = attach()
  await settle()
  store.selectItem(viewSetting, 'all')
  const applying = store.apply()
  await settle()
  detach()
  data.saved = explicit('collapsed')
  attach()
  await settle()
  pending.resolve()
  await applying
  assert.equal(store.snapshot().error, 'unverified')
  assert.equal(store.snapshot().draft[viewSetting]?.optionId, 'all')
  await store.apply()
  assert.deepEqual(writes, ['all'])
})

test('timeout, failed or lost write stays unconfirmed through failed refresh until canceled and checked', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const mode of ['timeout', 'throw', 'lost']) {
    const { store, data, service, attach, writes } = fixture()
    service.view.write = (value: string) => {
      writes.push(value)
      if (mode === 'timeout') return new Promise(() => {})
      if (mode === 'throw') throw Error('Storage denied')
    }
    await store.refresh()
    attach()
    await settle()
    store.selectItem(viewSetting, 'collapsed')
    const applying = store.apply()
    await settle()
    t.mock.timers.tick(10000)
    await applying
    assert.equal(store.snapshot().error, 'unverified')
    data.offline = true
    await store.refresh()
    assert.equal(store.snapshot().error, 'unverified')
    await store.apply()
    assert.deepEqual(writes, ['collapsed'])
    data.offline = false
    await store.cancel()
    assert.equal(store.snapshot().draft[viewSetting], undefined)
    assert.deepEqual(store.snapshot().devicePrefs[viewSetting]?.saved.view, inherited)
  }
})
