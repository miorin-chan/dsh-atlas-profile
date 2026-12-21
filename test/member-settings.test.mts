import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { SCENE_PACKAGES } from '../lib/scenes.js'

// Exercise DSH's pinned slot ledger, including shadowing, asynchronous notifications and cascade.
const modules = new Map<string, any>([['react', React], ['react/jsx-runtime', jsx], ['@deepseek-ai/dsh-client-ui-primitives', {}]])
const globals = globalThis as Record<string, any>
globals.window = { __ModuleLoader__: { load({ id, factory }: { id: string; factory: (require: (id: string) => unknown) => unknown }) {
  modules.set(id, factory(name => modules.get(name)))
} } }
await import('@deepseek-ai/dsh-client-ui-slots/client')
await import('../client.js')
delete globals.window

test('inline settings follow live package owners and release only the private registrations', async () => {
  const { SlotCore } = modules.get('@deepseek-ai/dsh-client-ui-slots')
  const slots = new SlotCore()
  const source = 'plugins.bundle.config'
  const member = 'dsh-atlas-profile.member-settings'
  slots.register({ name: 'root', children: {
    'settings.section': { kind: 'list', scope: 'root' },
    'settings.section.icon': { kind: 'list', scope: 'root', inline: true },
    'settings.general.item': { kind: 'list', scope: 'root' },
    [source]: { kind: 'keyed', scope: 'root' },
  } }, () => null)
  slots.inject = (_: string, setup: () => unknown) => setup()
  const key = SCENE_PACKAGES.activity
  const inject = () => assert.fail('inject only when expanded')
  const store = { create: () => assert.fail('create only when expanded') }
  const panel = () => assert.fail('render only when expanded')
  const remove = slots.register({ name: source, key, module: key, registrant: 'Nv', locale: 'activity', inject, store }, panel)
  const other = SCENE_PACKAGES.sounds
  slots.register({ name: source, key: other, registrant: other }, panel)
  slots.register({ name: source, key: SCENE_PACKAGES.brand, module: SCENE_PACKAGES.brand,
    children: { 'brand.child': { kind: 'single', scope: 'root' } } }, panel)
  for (const name of ['@miorin/dsh-atlas-profile', '@miorin/dsh-atlas-atlas', '@example/unrelated']) {
    slots.register({ name: source, key: name, module: name }, panel)
  }
  const cleanup: Array<() => void> = []
  modules.get('@miorin/dsh-atlas-profile').apply({
    inject() {},
    slots, effect: (setup: () => () => void) => cleanup.push(setup()),
    locale: { bind: () => (label: string) => label, register: () => () => {} },
  })
  const entries = () => slots.entriesOfSlot(member)
  assert.equal(entries().length, 1)
  const [first] = entries()
  assert.equal(first.options.key, key)
  assert.equal(first.inject, inject)
  assert.equal(first.store, store)
  assert.equal(first.locale, 'activity')

  const unshadow = slots.register({ name: source, key, module: '@example/unrelated', registrant: key, priority: -1 }, panel)
  await Promise.resolve()
  assert.deepEqual(entries(), [])
  unshadow()
  await Promise.resolve()
  assert.equal(entries()[0]?.options.key, key)
  remove()
  await Promise.resolve()
  assert.deepEqual(entries(), [])
  slots.register({ name: source, key, module: key, locale: 'replacement' }, panel)
  await Promise.resolve()
  assert.equal(entries()[0]?.locale, 'replacement')
  const skin = { name: 'settings.general.item', id: 'claude-skin', module: SCENE_PACKAGES.skin, inject }
  slots.register({ ...skin, id: 'another-switch' }, panel)
  const removeOther = slots.register({ ...skin, module: '@example/unrelated', priority: -1 }, panel)
  slots.register(skin, panel)
  await Promise.resolve()
  assert.equal(entries().length, 1)
  removeOther()
  await Promise.resolve()
  assert.equal(entries().length, 2)
  assert.equal(entries()[1]?.options.key, SCENE_PACKAGES.skin)
  assert.equal(entries()[1]?.inject, inject)
  cleanup.reverse().forEach(dispose => dispose())
  assert.equal(slots.spec(member), undefined)
  assert.deepEqual(entries(), [])
  assert.ok(slots.entriesOfSlot(source).some((entry: { locale?: string }) => entry.locale === 'replacement'))
})
