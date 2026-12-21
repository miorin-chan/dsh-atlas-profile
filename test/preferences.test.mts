import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import {
  applyPreferences, editPreference, loadPreferences, stalePreference, type PrefChange,
} from '../src/lib/preferences.ts'

const list = 'dsh.session-list-toggle.default-view.v1'
const hidden = 'dsh.session-list-toggle.hide-list.v1'
const watched = 'dsh.watched-sessions.default-view.v1'
const counts = 'dsh.collapsed-sidebar-status.use-switcher.v1'
const sidebar = 'dsh-aggressive-sidebar'

function browser(t: TestContext) {
  const data = new Map<string, string>()
  const writes: string[] = []
  const events: StorageEvent[] = []
  const storage = {
    getItem(key: string) { return data.get(key) ?? null },
    setItem(key: string, value: string) { writes.push(key); data.set(key, value) },
  }
  const page = {
    location: { href: 'https://example.invalid/' }, localStorage: storage,
    StorageEvent: class {
      constructor(type: string, init: StorageEventInit) { Object.assign(this, init, { type }) }
    },
    dispatchEvent(event: StorageEvent) { events.push(event) },
  }
  const globals = globalThis as { window?: unknown }
  const previous = globals.window
  globals.window = page
  t.after(() => {
    if (previous === undefined) delete globals.window
    else globals.window = previous
  })
  return { data, writes, events, storage, page }
}

function profile() {
  const state = {
    status: 'ready', writable: true, revision: 7, value: { mode: 'left-sidebar' },
    base: { mode: 'left-sidebar' }, user: {} as { mode?: string },
  }
  const namespaces = [{ ns: sidebar }]
  const reads: string[] = []
  type Op = { op: 'set' | 'unset'; path: string[]; value?: string }
  const writes: Array<{ ops: Op[]; revision: number }> = []
  const form = {
    getSnapshot: () => state,
    async mutate(ops: Op[], revision: number) {
      writes.push({ ops, revision })
      if (revision !== state.revision) return false
      state.user = ops[0].op === 'unset' ? {} : { mode: ops[0].value }
      state.value = { ...state.base, ...state.user }
      state.revision++
      return true
    },
  }
  const forms = {
    describe: () => ({ getSnapshot: () => ({ view: { namespaces } }) }),
    get(ns: string) { reads.push(ns); return form },
  }
  const ctx = { get: (name: string) => name === 'configForms' ? forms : undefined } as Parameters<typeof loadPreferences>[0]
  return { ctx, namespaces, form, state, reads, writes }
}

test('only served, ready, writable sidebar settings with a valid revision are editable', async () => {
  assert.deepEqual(await loadPreferences({}), {})
  const { ctx, namespaces, reads, state, writes } = profile()
  namespaces[0].ns = 'other-profile'
  assert.deepEqual(await loadPreferences(ctx), {})
  assert.deepEqual(reads, [])
  namespaces[0].ns = sidebar
  for (const invalid of [{ status: 'loading' }, { status: 'unavailable' }, { writable: false },
    { revision: -1 }, { revision: NaN }, { value: { mode: 'future' } }]) {
    const original = { ...state }
    Object.assign(state, invalid)
    const prefs = await loadPreferences(ctx)
    assert.deepEqual(prefs, {})
    assert.deepEqual(editPreference(prefs, [], 'wideMode', 'wideFull'), [])
    Object.assign(state, original)
  }
  assert.deepEqual(await loadPreferences(ctx), { wideMode: 'wideLeft', wideRevision: 7 })
  assert.ok(reads.every(ns => ns === sidebar))
  assert.deepEqual(writes, [])
})

test('drafts never persist, rebase a repeated edit or accept a value from a different control', async t => {
  const { data, writes, events } = browser(t)
  const prefs = await loadPreferences({})
  assert.deepEqual(prefs, { viewMode: 'viewAttention', watchedView: 'viewAll', hideList: 'offLabel', clickCounts: 'countList' })
  const draft = editPreference(prefs, [], 'viewMode', 'viewCollapsed')
  assert.deepEqual(editPreference(prefs, draft, 'hideList', 'countQuick'), draft)
  assert.deepEqual(editPreference(prefs, draft, 'viewMode', 'viewAttention'), [])
  data.set(list, 'collapsed')
  const next = await loadPreferences({})
  const updated = editPreference(next, draft, 'viewMode', 'viewAll')
  assert.deepEqual(updated, [{ key: 'viewMode', before: 'viewAttention', after: 'viewAll' }])
  assert.equal(stalePreference(next, updated[0]), true)
  assert.equal(draft[0].after, 'viewCollapsed')
  assert.deepEqual(writes, [])
  assert.deepEqual(events, [])
})

test('malformed or duplicate entries and stale changes reject the entire draft before the first write', async t => {
  const { data, writes } = browser(t)
  const good = editPreference(await loadPreferences({}), [], 'viewMode', 'viewAll')
  for (const other of [good[0], { key: '__proto__', before: 'offLabel', after: 'onLabel' },
    { key: 'hideList', before: 'offLabel', after: 'countList' }, { key: 'hideList', before: 'offLabel', after: 'offLabel' },
    { key: 'hideList', before: 'offLabel', after: 'onLabel', unset: true }]) {
    const result = await applyPreferences({}, [...good, other] as PrefChange[])
    assert.equal(result.error, 'failed')
    assert.deepEqual(result.undo, [])
  }
  const draft = editPreference(await loadPreferences({}), good, 'hideList', 'onLabel')
  data.set(hidden, 'true')
  const stale = await applyPreferences({}, draft)
  assert.equal(stale.error, 'stale')
  assert.deepEqual(stale.failed, draft)
  assert.deepEqual(stale.undo, [])
  assert.deepEqual(writes, [])
})

test('device edits reach the active window, keep the two defaults separate and preserve unrelated state', async t => {
  const { data, events, writes, storage } = browser(t)
  data.set('dsh.watched-sessions.v1', '["pinned"]')
  data.set(list, 'all')
  const before = await loadPreferences({})
  let draft = editPreference(before, [], 'viewMode', 'viewCollapsed')
  draft = editPreference(before, draft, 'hideList', 'onLabel')
  draft = editPreference(before, draft, 'watchedView', 'viewAttention')
  draft = editPreference(before, draft, 'clickCounts', 'countQuick')
  const result = await applyPreferences({}, draft)
  assert.equal(result.error, undefined)
  assert.deepEqual(result.failed, [])
  assert.deepEqual(writes, [list, hidden, watched, counts])
  assert.deepEqual(events.map(event => [event.key, event.oldValue, event.newValue]), [
    [list, 'all', 'collapsed'], [hidden, null, 'true'], [watched, null, 'attention'], [counts, null, 'true'],
  ])
  assert.ok(events.every(event => event.type === 'storage' && event.storageArea === storage))
  assert.deepEqual(result.prefs, { viewMode: 'viewCollapsed', hideList: 'onLabel', watchedView: 'viewAttention', clickCounts: 'countQuick' })
  assert.equal(result.undo.length, 4)
  const restored = await applyPreferences({}, result.undo)
  assert.deepEqual(restored.prefs, before)
  assert.deepEqual(restored.undo, draft)
  assert.equal(data.get('dsh.watched-sessions.v1'), '["pinned"]')
})

test('the sidebar uses a revision fence and restores inherited and explicitly selected values differently', async () => {
  for (const inherited of [true, false]) {
    const { ctx, state, writes } = profile()
    if (!inherited) state.user = { mode: 'left-sidebar' }
    const draft = editPreference(await loadPreferences(ctx), [], 'wideMode', 'wideFull')
    const saved = await applyPreferences(ctx, draft)
    assert.equal(saved.error, undefined)
    assert.equal(saved.prefs.wideMode, 'wideFull')
    assert.deepEqual(writes, [{ ops: [{ op: 'set', path: ['mode'], value: 'fullscreen' }], revision: 7 }])
    const restored = await applyPreferences(ctx, saved.undo)
    assert.equal(restored.prefs.wideMode, 'wideLeft')
    assert.deepEqual(writes[1], { ops: [inherited ? { op: 'unset', path: ['mode'] }
      : { op: 'set', path: ['mode'], value: 'left-sidebar' }], revision: 8 })
    assert.equal(Object.hasOwn(state.user, 'mode'), !inherited)
    assert.equal((await applyPreferences(ctx, draft)).error, 'stale')
    assert.equal(writes.length, 2)
  }
})

test('a rejected form write never authorizes undo, even if another window picked the same value', async () => {
  const { ctx, state, form } = profile()
  const draft = editPreference(await loadPreferences(ctx), [], 'wideMode', 'wideFull')
  form.mutate = async () => {
    state.revision++
    state.value.mode = 'fullscreen'
    return false
  }
  const result = await applyPreferences(ctx, draft)
  assert.equal(result.error, 'stale')
  assert.deepEqual(result.failed, draft)
  assert.deepEqual(result.undo, [])
})

test('an unconfirmed host write cannot authorize an inverse or subsequent device writes', async t => {
  const { ctx, form } = profile()
  const { writes } = browser(t)
  const prefs = await loadPreferences(ctx)
  const draft = editPreference(prefs, editPreference(prefs, [], 'wideMode', 'wideFull'), 'clickCounts', 'countQuick')
  form.mutate = async () => true
  const result = await applyPreferences(ctx, draft)
  assert.equal(result.error, 'unverified')
  assert.deepEqual(result.failed, draft)
  assert.deepEqual(result.undo, [])
  assert.deepEqual(writes, [])
})

test('a later revision in the same batch cannot become the basis of an inverse', async t => {
  const { ctx, state } = profile()
  const { page } = browser(t)
  page.dispatchEvent = () => { state.revision += 2 }
  const prefs = await loadPreferences(ctx)
  const draft = editPreference(prefs, editPreference(prefs, [], 'wideMode', 'wideFull'), 'hideList', 'onLabel')
  const result = await applyPreferences(ctx, draft)
  assert.equal(result.error, 'unverified')
  assert.deepEqual(result.failed, [draft[0]])
  assert.deepEqual(result.undo.map(c => c.key), ['hideList'])
})

test('a device change during an async host write preserves the other window’s edit', async t => {
  const { ctx, form } = profile()
  const { data, writes } = browser(t)
  const save = form.mutate
  form.mutate = async (ops, revision) => {
    data.set(list, 'collapsed')
    return save(ops, revision)
  }
  const prefs = await loadPreferences(ctx)
  const draft = editPreference(prefs, editPreference(prefs, [], 'wideMode', 'wideFull'), 'viewMode', 'viewAll')
  const result = await applyPreferences(ctx, draft)
  assert.equal(result.error, 'stale')
  assert.deepEqual(result.failed, [draft[1]])
  assert.deepEqual(result.undo.map(c => c.key), ['wideMode'])
  assert.equal(result.prefs.viewMode, 'viewCollapsed')
  assert.deepEqual(writes, [])
})

test('only verified writes enter restore when persistence is blocked or ignores a write', async t => {
  const { storage, data, events } = browser(t)
  const save = storage.setItem
  for (const failure of ['failed', 'unverified']) {
    data.clear()
    storage.setItem = (key, value) => {
      if (key !== counts) save(key, value)
      else if (failure === 'failed') throw new Error('quota')
    }
    const prefs = await loadPreferences({})
    const draft = editPreference(prefs, editPreference(prefs, [], 'hideList', 'onLabel'), 'clickCounts', 'countQuick')
    const result = await applyPreferences({}, draft)
    assert.equal(result.error, failure)
    assert.deepEqual(result.failed, [draft[1]])
    assert.deepEqual(result.undo, [{ key: 'hideList', before: 'onLabel', after: 'offLabel' }])
    assert.equal(result.prefs.clickCounts, 'countList')
    assert.ok(events.every(event => event.key === hidden))
    data.set(hidden, 'false')
    assert.equal((await applyPreferences({}, result.undo)).error, 'stale')
  }
})

test('unreadable or unknown values cannot authorize fallback writes', async t => {
  const { storage, data, writes } = browser(t)
  const read = storage.getItem
  storage.getItem = key => {
    if (key === counts) throw new Error('access denied')
    return read(key)
  }
  data.set(watched, 'future-view')
  const prefs = await loadPreferences({})
  assert.deepEqual(prefs, { viewMode: 'viewAttention', hideList: 'offLabel' })
  assert.deepEqual(editPreference(prefs, [], 'clickCounts', 'countQuick'), [])
  assert.deepEqual(editPreference(prefs, [], 'watchedView', 'viewAll'), [])
  assert.deepEqual(writes, [])
})
