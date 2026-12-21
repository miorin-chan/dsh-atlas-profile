import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { deviceEditor } from '../lib/device-editor.js'
import { viewOwner, viewSetting, type DefaultView, type DefaultViewItem } from '../lib/default-view.js'

const values: DefaultView[] = ['all', 'collapsed', 'attention']
const item: DefaultViewItem = { id: viewSetting, owner: viewOwner, title: 'Default view', state: 'active',
  control: 'choice', scope: 'device', options: values.map(id => ({ id, label: id })) }
const inherited = { state: 'inherited', value: 'attention' }
const explicit = (value: DefaultView) => ({ state: 'explicit', value })

function fixture() {
  const notices = new Set<() => void>(), writes: DefaultView[] = []
  const data = { saved: inherited as unknown, item: structuredClone(item), offline: false }
  const editor = deviceEditor(async () => {
    if (data.offline) throw Error('Offline')
    return { version: 1, item: data.item }
  })
  const service = { version: 1, view: {
    read: () => data.saved,
    write(value: DefaultView): unknown {
      writes.push(value)
      data.saved = explicit(value)
      for (const notify of notices) notify()
      return undefined
    },
    subscribe(notify: () => void) { notices.add(notify); return () => { notices.delete(notify) } },
  } }
  return { data, editor, service, notices, writes, attach: () => editor.attach(service, () => service) }
}

test('only explicit values match, preview and repeated apply never duplicate a save', async () => {
  const { editor, attach, writes, data } = fixture()
  attach()
  await editor.refresh()
  editor.select('attention')
  assert.equal(editor.snapshot().draft, 'attention')
  assert.deepEqual(writes, [])
  await Promise.all([editor.apply(), editor.apply()])
  assert.deepEqual(writes, ['attention'])
  assert.deepEqual(editor.snapshot().saved, explicit('attention'))
  editor.select('attention')
  assert.equal(editor.snapshot().draft, undefined)
  editor.select('collapsed')
  data.saved = explicit('collapsed')
  await editor.apply()
  assert.equal(editor.snapshot().draft, undefined)
  assert.deepEqual(writes, ['attention'])
})

test('silent changes in source, value, readability or activation cannot authorize a stale write', async () => {
  for (const changed of [inherited, explicit('all'), { state: 'unavailable' }, null, { state: 'explicit', value: 'bad' }, 'stop']) {
    const { editor, attach, data, writes } = fixture()
    data.saved = explicit('attention')
    attach()
    await editor.refresh()
    editor.select('collapsed')
    if (changed === 'stop') data.item.state = 'disabled'
    else data.saved = changed
    await editor.apply()
    assert.equal(editor.snapshot().error, 'stale')
    assert.equal(editor.snapshot().draft, 'collapsed')
    await editor.apply()
    assert.deepEqual(writes, [])
  }
})

test('disabled, incompatible and read-only providers keep the declaration without a writable baseline', async () => {
  for (const service of [undefined, { version: 2, view: { read: () => inherited } },
    { version: 1, view: { read: () => inherited } }, { version: 1, view: { read: () => { throw Error('Denied') } } }]) {
    const { editor } = fixture()
    editor.attach(service, () => service)
    await editor.refresh()
    assert.deepEqual(editor.snapshot().item, item)
    assert.equal(editor.snapshot().writable, false)
    editor.select('all')
    assert.equal(editor.snapshot().draft, undefined)
  }
})

test('both load orders, remounts and late reads keep at most one subscription and the newest result', async () => {
  const { editor, data, notices, attach } = fixture()
  await editor.refresh()
  assert.equal(editor.snapshot().saved, undefined)
  const late = Promise.withResolvers<unknown>()
  data.saved = late.promise
  const detach = attach()
  await settle()
  const [oldNotice] = notices
  assert.equal(notices.size, 1)
  detach()
  assert.equal(notices.size, 0)
  data.saved = explicit('all')
  const stop = attach()
  await settle()
  const current = editor.snapshot()
  assert.deepEqual(current.saved, data.saved)
  late.resolve(inherited)
  oldNotice()
  detach()
  await settle()
  assert.equal(editor.snapshot(), current)
  assert.equal(notices.size, 1)
  editor.dispose()
  assert.equal(notices.size, 0)
  stop()
})

test('a late write confirmation cannot clear or replay a draft after remount', async () => {
  const { editor, data, service, attach, writes } = fixture()
  const pending = Promise.withResolvers<void>()
  service.view.write = value => { writes.push(value); return pending.promise }
  const detach = attach()
  await editor.refresh()
  editor.select('all')
  const applying = editor.apply()
  await settle()
  detach()
  data.saved = explicit('collapsed')
  attach()
  await settle()
  pending.resolve()
  await applying
  assert.deepEqual(editor.snapshot().saved, data.saved)
  assert.equal(editor.snapshot().error, 'unverified')
  assert.equal(editor.snapshot().draft, 'all')
  await editor.apply()
  assert.deepEqual(writes, ['all'])
})

test('timeout, failed or lost write stays unconfirmed through failed refresh until canceled and checked', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  for (const mode of ['timeout', 'throw', 'lost']) {
    const { editor, data, service, attach, writes } = fixture()
    service.view.write = value => {
      writes.push(value)
      if (mode === 'timeout') return new Promise(() => {})
      if (mode === 'throw') throw Error('Storage denied')
    }
    attach()
    await editor.refresh()
    editor.select('collapsed')
    const applying = editor.apply()
    await settle()
    t.mock.timers.tick(10000)
    await applying
    assert.equal(editor.snapshot().error, 'unverified')
    data.offline = true
    await editor.refresh()
    assert.equal(editor.snapshot().mode, 'failed')
    assert.equal(editor.snapshot().error, 'unverified')
    await editor.apply()
    assert.deepEqual(writes, ['collapsed'])
    data.offline = false
    await editor.cancel()
    assert.equal(editor.snapshot().draft, undefined)
    assert.deepEqual(editor.snapshot().saved, inherited)
  }
})
