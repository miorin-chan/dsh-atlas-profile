import assert from 'node:assert/strict'
import { test } from 'node:test'
import { name, apply } from '../index.js'
import { edit, request, selected, selection, stale, willRun, type Change, type Items } from '../lib/scenes.js'

function inventory(): Items {
  return Object.fromEntries(['quick', 'history', 'collapsed', 'counts', 'jobs'].map(leaf => [leaf, {
    leaf, packageName: `@example/${leaf}`, requests: {}, revisions: {}, actual: 'absent', status: 'idle',
  }])) as Items
}

test('the profile host registers no second request service', () => {
  assert.equal(name, '@miorin/dsh-atlas-profile')
  assert.equal(apply(), undefined)
})

test('an already running counter still needs its second owner', () => {
  const items = inventory()
  Object.assign(items.counts, { requests: { 'scenario:focus': 'run', user: 'keep' }, actual: 'running', status: 'satisfied' })
  const draft = edit(items, [], 'background', true)
  assert.deepEqual(draft, [
    { owner: 'scenario:background', leaf: 'jobs', demand: 'run', revision: 0 },
    { owner: 'scenario:background', leaf: 'counts', demand: 'run', revision: 0 },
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

test('incomplete inventories, unrelated installs and forged restore owners are rejected', async t => {
  const items = inventory()
  const changes = edit(items, [], 'background', true)
  let payload: unknown
  t.mock.method(globalThis, 'fetch', async () => Response.json(payload))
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
