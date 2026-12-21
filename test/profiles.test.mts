import assert from 'node:assert/strict'
import { test } from 'node:test'
import { name, apply } from '../index.js'
import {
  ATLAS_REQUEST_PROTOCOL, SCENE_PACKAGES, edit, request, scenarios, selected, selection, stale, willRun,
  type Change, type Command, type Items,
} from '../lib/scenes.js'

function inventory(): Items {
  return Object.fromEntries(Object.entries(SCENE_PACKAGES).map(([leaf, packageName]) => [leaf, {
    leaf, packageName, requests: {}, revisions: {}, actual: 'absent', status: 'idle',
  }])) as Items
}

test('the profile host can register its lazy settings service without a connection', () => {
  assert.equal(name, '@miorin/dsh-atlas-profile')
  const services = []
  apply({ effect() {}, provide(key, service) { services.push([key, Object.keys(service)]) } })
  assert.deepEqual(services, [['atlasSettings', ['list', 'open', 'openCollection', 'openInbox', 'snapshot', 'apply']]])
})

test('an already running counter still needs its second owner', () => {
  const items = inventory()
  Object.assign(items.counts, { requests: { 'scenario:focus': 'run', user: 'keep' }, actual: 'running', status: 'satisfied' })
  const draft = edit(items, [], 'background', true)
  assert.deepEqual(draft, [
    { owner: 'scenario:background', leaf: 'jobs', demand: 'run', revision: 0 },
    { owner: 'scenario:background', leaf: 'counts', demand: 'run', revision: 0 },
    { owner: 'scenario:background', leaf: 'activity', demand: 'run', revision: 0 },
  ])
  assert.deepEqual(edit(items, draft, 'background', true), draft)
  assert.equal(selection(items, 'background', draft), 'all')
  assert.equal(selection(items, 'focus', draft), 'some')
  assert.deepEqual(edit(items, draft, 'background', false), [])
  assert.deepEqual(items.counts.requests, { 'scenario:focus': 'run', user: 'keep' })
})

test('two tasks can request the same leaf and reset each request separately', () => {
  const items = inventory()
  const draft = edit(items, edit(items, [], 'background', true), 'focus', true)
  assert.equal(draft.length, 6)
  const partial = edit(items, draft, 'focus', false, 'counts')
  assert.equal(selection(items, 'focus', partial), 'some')
  assert.equal(selection(items, 'background', partial), 'all')
  assert.equal(selected(items.counts, 'background', partial), true)
  assert.equal(selected(items.counts, 'focus', partial), false)
  assert.deepEqual(edit(items, partial, 'focus', false), edit(items, [], 'background', true))
  assert.deepEqual(edit(items, [], 'focus', true, 'jobs'), [])
})

test('bulk changes leave startup, personal choices and historical launch revisions alone', async t => {
  const items = inventory()
  t.mock.method(globalThis, 'fetch', async () => Response.json({ protocol: 2, items: Object.values(items) }))
  items.collapsed.revisions['scenario:focus'] = 4
  assert.deepEqual((await request()).items, items)
  assert.deepEqual(edit(items, [], 'habits', true), [])
  for (const alreadyOn of [false, true]) {
    if (alreadyOn) items.collapsed.requests['scenario:focus'] = 'run'
    assert.deepEqual((await request()).items, items)
    assert.equal(selection(items, 'focus', []), 'none')
    const all = scenarios.reduce((draft, scene) => edit(items, draft, scene, true), [] as Change[])
    assert.equal(all.length, 11)
    assert.ok(all.every(c => c.leaf !== 'collapsed' && c.owner !== 'scenario:habits'))
    assert.equal(selected(items.collapsed, 'focus', all), alreadyOn)
    const explicit = edit(items, all, 'focus', !alreadyOn, 'collapsed')
    assert.equal(selection(items, 'focus', explicit), 'all')
    const rest = scenarios.reduce((draft, scene) => edit(items, draft, scene, false), explicit)
    assert.deepEqual(rest, [{ leaf: 'collapsed', owner: 'scenario:focus', demand: alreadyOn ? 'release' : 'run', revision: 4 }])
  }
  items.collapsed.requests['scenario:habits'] = 'run'
  await assert.rejects(request(), /Invalid scene request/)
  assert.deepEqual(edit(items, [], 'habits', true, 'collapsed'), [])
})

test('editing a restore preserves its original revision, including change-then-revert in another window', () => {
  const items = inventory()
  const undo: Change[] = [{ leaf: 'counts', owner: 'scenario:focus', demand: 'release', revision: 2 }]
  items.counts.requests = { 'scenario:focus': 'run', 'scenario:background': 'run' }
  items.counts.revisions = { 'scenario:focus': 2, 'scenario:background': 7 }
  assert.equal(stale(items, undo[0]), false)
  items.counts.revisions['scenario:focus'] = 4
  const draft = edit(items, undo, 'focus', false)
  assert.deepEqual(draft, undo)
  assert.equal(stale(items, draft[0]), true)
  assert.deepEqual(edit(items, draft, 'focus', true, 'counts'), [])
  assert.equal(edit(items, [], 'focus', false)[0].revision, 4)
})

test('layout reflects only touched plans, and honors manual overrides', () => {
  const item = inventory().counts
  item.requests['scenario:focus'] = 'run'
  item.status = 'install'
  assert.equal(willRun(item, false), false)
  assert.equal(willRun(item, true), true)
  item.actual = 'stopped'
  item.status = 'external-stop'
  assert.equal(willRun(item, true), false)
  item.actual = 'running'
  item.status = 'stop'
  assert.equal(willRun(item, false), true)
  assert.equal(willRun(item, true), false)
})

test('require protocol 2 on reads, previews and apply responses including empty error snapshots', async t => {
  assert.equal(ATLAS_REQUEST_PROTOCOL, 2)
  const items = inventory(), changes = edit(items, [], 'background', true)
  const preview = { action: 'preview', changes } as const
  const apply = { action: 'apply', changes, installs: [], stops: [] } satisfies Command
  let protocol: unknown = 2
  const posts: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const body = init.body && JSON.parse(String(init.body))
    if (body) posts.push(body)
    return body?.action === 'apply' ? Response.json({ protocol, items: [], error: 'stale' }, { status: 409 })
      : Response.json({ protocol, items: Object.values(items), installs: [] })
  })
  assert.deepEqual((await request()).items, items)
  assert.deepEqual((await request(preview)).items, items)
  assert.equal((await request(apply, items)).error, 'stale')
  assert.deepEqual(posts, [{ ...preview, protocol: 2 }, { ...apply, protocol: 2 }])
  for (protocol of [undefined, null, '2', 0, 1]) {
    await assert.rejects(request(), /Invalid Atlas protocol/)
    await assert.rejects(request(preview), /Invalid Atlas protocol/)
    await assert.rejects(request(apply, items), /Invalid Atlas protocol/)
  }
})

test('use the page fetch when the desktop transport has no fetch method and keep a supplied transport', async t => {
  const items = inventory()
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    calls.push(`page:${url}`)
    return Response.json({ protocol: 2, items: Object.values(items) })
  })
  const globals = globalThis as { __DSH_TRANSPORT__?: unknown }
  const previous = globals.__DSH_TRANSPORT__
  try {
    globals.__DSH_TRANSPORT__ = { ownHost: true, streamBaseUrl: 'http://127.0.0.1:1/' }
    assert.deepEqual((await request()).items, items)
    assert.deepEqual(calls, ['page:/api/dsh-atlas-requests'])
    const bridge = {
      owner: 'desktop-transport',
      fetch(this: { owner: string }, url: string) {
        assert.equal(this.owner, 'desktop-transport')
        calls.push(`bridge:${url}`)
        return Promise.resolve(Response.json({ protocol: 2, items: Object.values(items) }))
      },
    }
    globals.__DSH_TRANSPORT__ = bridge
    assert.deepEqual((await request()).items, items)
    assert.deepEqual(calls, ['page:/api/dsh-atlas-requests', 'bridge:/api/dsh-atlas-requests'])
  } finally {
    if (previous === undefined) delete globals.__DSH_TRANSPORT__
    else globals.__DSH_TRANSPORT__ = previous
  }
})

test('each scenario member has a unique and exact package identity among unrelated manager rows', async t => {
  const items = inventory()
  const rows = [...Object.values(items), { leaf: 'other', packageName: '@miorin/dsh-other' }]
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ protocol: 2, items: rows }))
  assert.deepEqual((await request()).items, items)
  for (const row of Object.values(items)) {
    const name = row.packageName
    row.packageName = '@miorin/dsh-atlas-list'
    await assert.rejects(request(), /Incomplete snapshot/)
    row.packageName = name
    rows.push(row)
    await assert.rejects(request(), /Incomplete snapshot/)
    rows.pop()
  }
  items.jobs.requests['scenario:focus'] = 'run'
  await assert.rejects(request(), /Invalid scene request/)
  const calls = fetch.mock.callCount()
  const changes = [{ leaf: 'jobs', owner: 'scenario:focus', demand: 'run', revision: 0 }] satisfies Change[]
  await assert.rejects(request({ action: 'apply', changes, installs: [], stops: [] }), /Invalid scene change/)
  assert.equal(fetch.mock.callCount(), calls)
})

test('preview requires exactly the planned installs and approvals cannot reach other members', async t => {
  const items = inventory(), changes = edit(items, [], 'background', true)
  items.jobs.status = items.counts.status = 'install'
  const { jobs, counts, quick } = SCENE_PACKAGES
  let installs = [jobs, counts]
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ protocol: 2, items: Object.values(items), installs }))
  const preview = { action: 'preview', changes } satisfies Command
  assert.deepEqual((await request(preview)).installs, installs)
  for (installs of [[jobs], [jobs, jobs], [counts, quick]]) {
    await assert.rejects(request(preview), /Invalid preview/)
  }
  const calls = fetch.mock.callCount()
  await assert.rejects(request({ action: 'apply', changes, installs: [quick], stops: [] }), /Invalid scene approval/)
  await assert.rejects(request({ action: 'apply', changes, installs: [], stops: ['quick'] }), /Invalid scene approval/)
  assert.equal(fetch.mock.callCount(), calls)
})

test('incomplete inventories, unrelated installs and forged restore owners are rejected', async t => {
  const items = inventory()
  const changes = edit(items, [], 'background', true)
  let payload: object
  t.mock.method(globalThis, 'fetch', async () => Response.json({ protocol: 2, ...payload }))
  payload = { items: Object.values(items) }
  assert.deepEqual((await request()).items, items)
  payload = { items: [] }
  await assert.rejects(request(), /Incomplete snapshot/)
  payload = { items: Object.values(items), installs: [items.quick.packageName] }
  await assert.rejects(request({ action: 'preview', changes }), /Invalid preview/)
  for (const owner of ['scenario:focus', 'topic:list', 'user']) {
    payload = { items: Object.values(items), undo: [{ leaf: 'counts', owner, revision: 1, demand: 'release' }] }
    await assert.rejects(request({ action: 'apply', changes, installs: [], stops: [] }), /Invalid undo/)
  }
  const focusChanges = edit(items, [], 'focus', true)
  for (const [leaf, owner] of [['quick', 'topic:workspace'], ['collapsed', 'topic:visual'], ['history', 'topic:session']]) {
    payload = { items: Object.values(items), undo: [{ leaf, owner, revision: 1, demand: 'release' }] }
    await assert.rejects(request({ action: 'apply', changes: focusChanges, installs: [], stops: [] }), /Invalid undo/)
  }
  payload = { items: [], error: 'unverified', undo: [{ leaf: 'counts', owner: 'scenario:background', revision: 1, demand: 'release' }] }
  const result = await request({ action: 'apply', changes, installs: [], stops: [] }, items)
  assert.equal(result.undo?.length, 1)
  assert.equal(result.error, 'unverified')
})
