import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { SCENE_PACKAGES, type Command, type Change, type Item } from '../lib/scenes.js'
import { parseDeclaration } from '../lib/contract.js'
import { PROFILE_ROUTE, type StandaloneSnapshot } from '../lib/planner.js'
import {
  BUNDLED_PACKAGE_FALLBACKS, builtinCollections, bundledFallbackItems, bundledInstallInfo,
  bundledPresets, fallbackGroupOf, standardGroups,
} from '../lib/presets.js'

const viewOwner = '@miorin/dsh-session-list-toggle'
const viewSetting = `${viewOwner}#default-view`

const globals = globalThis as Record<string, any>
globals.IS_REACT_ACT_ENVIRONMENT = true
let registration: {
  id: string
  factory: (require: (name: string) => unknown) => { inject: string[], apply: (ctx: unknown) => void }
}
globals.window = { __ModuleLoader__: { load: (entry: typeof registration) => { registration = entry } } }
await import('../client.js')
delete globals.window
assert.equal(registration!.id, '@miorin/dsh-atlas-profile')
const primitives = {
  Button: 'button', StateDot: 'span', Switch: 'switch-stub', Checkbox: 'checkbox-stub',
  Modal: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) =>
    React.createElement('dialog', {}, children, footer),
  IconCheckCircleOutlineRegular: 'svg', IconRefreshOutlineRegular: 'svg', IconChevronUpOutlineRegular: 'svg',
  IconRightUpOutlineRegular: 'svg', IconCloseOutlineRegular: 'svg',
}
const plugin = registration!.factory(id => {
  if (id === 'react') return React
  if (id === 'react/jsx-runtime') return jsx
  if (id === '@deepseek-ai/dsh-client-ui-primitives') return primitives
  throw new Error(`Unexpected client import ${id}`)
})

// Model the endpoint only. Tests drive the built client and never touch the local profile.
function host(t: TestContext, waitForApply?: Promise<void>) {
  const items: Item[] = Object.entries(SCENE_PACKAGES).map(([leaf, packageName]) => ({
    leaf: leaf as Item['leaf'], requests: {}, revisions: {}, actual: 'absent', status: 'idle', packageName,
  }))
  const options = { partial: false, stale: false, offline: false, protocol: 2 as unknown, badPreview: false }
  const writes: Extract<Command, { action: 'apply' }>[] = []
  const get = (leaf: string) => items.find(item => item.leaf === leaf)!
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    if (url.startsWith(`${PROFILE_ROUTE}?`)) return Response.json({ version: 1, managed: true })
    assert.equal(url, '/api/dsh-atlas-requests')
    if (options.offline) throw new Error('Offline')
    if (!init.body) return Response.json({ protocol: options.protocol, items })
    const command: Command & { protocol: number } = JSON.parse(String(init.body))
    assert.equal(command.protocol, 2)
    const applying = command.action === 'apply'
    if (applying) writes.push(command)
    if (applying && waitForApply) await waitForApply
    if ((applying && options.stale) || command.changes.some(c => (get(c.leaf).revisions[c.owner] ?? 0) !== c.revision)) {
      return Response.json({ protocol: 2, items, error: 'stale' }, { status: 409 })
    }
    const target = structuredClone(items)
    const undo: Change[] = []
    const installs = new Set<string>()
    for (const { leaf, owner, demand, revision } of command.changes) {
      const item = target.find(item => item.leaf === leaf)!
      const previous = item.requests[owner] ?? 'release'
      if (previous === demand) continue
      undo.push({ leaf, owner, demand: previous, revision: revision + 1 })
      item.revisions[owner] = revision + 1
      if (demand === 'run') item.requests[owner] = 'run'
      else delete item.requests[owner]
      if (item.status === 'external-stop') continue
      const run = Object.values(item.requests).includes('run')
      if (item.actual === 'absent') installs.add(item.packageName)
      item.status = item.actual === 'absent' ? 'install' : !run ? 'stop' : item.actual === 'running' ? 'satisfied' : 'start'
    }
    if (!applying) {
      if (options.badPreview) target.find(item => item.leaf === 'counts')!.packageName = '@miorin/dsh-atlas-list'
      return Response.json({ protocol: 2, items: target, installs: [...installs] })
    }
    assert.deepEqual(command.installs, [...installs])
    if (target.some(item => item.status === 'stop' && !command.stops.includes(item.leaf))) {
      return Response.json({ protocol: 2, items, error: 'confirmation' }, { status: 409 })
    }
    for (const item of target) {
      if (!options.partial && ['install', 'start', 'stop'].includes(item.status)) {
        item.actual = item.status === 'stop' ? 'stopped' : 'running'
        item.status = 'satisfied'
      }
      Object.assign(get(item.leaf), item)
    }
    return Response.json({ protocol: 2, items, undo, error: options.partial ? 'failed' : undefined }, { status: options.partial ? 500 : 200 })
  })
  return { options, writes, get }
}

async function mount(t: TestContext, denied: string[] = []) {
  const slots = new Map<string, any>()
  const cleanup: Array<() => void> = []
  const injections = new Map<string, (scope: { get(name: string): unknown }) => () => void>()
  const close = t.mock.fn()
  const opened: Array<string | undefined> = []
  const nav = { openBundle: (owner: string) => opened.push(owner), openList: () => opened.push(undefined) }
  const attach = (name: string, service: unknown) => {
    const detach = injections.get(name)!({ get(key) { assert.equal(key, name); return service } })
    cleanup.push(detach)
    return detach
  }
  let labels: Record<string, Record<string, string>> = {}
  plugin.apply({
    get: (key: string) => (key === 'pluginNavigation' ? nav : undefined),
    inject(keys: string[], install: (scope: { get(name: string): unknown }) => () => void) {
      assert.equal(keys.length, 1)
      assert.ok(keys[0].startsWith('atlas:') || keys[0] === 'atlasUniverse')
      injections.set(keys[0], install)
    },
    effect: (mount: () => () => void) => cleanup.push(mount()),
    locale: {
      bind: () => (key: string, args: Record<string, string> = {}) => {
        assert.ok(labels.zh?.[key], `Unknown translation ${key}`)
        return labels.zh[key]!.replace(/\{(\w+)\}/g, (_, name) => String(args[name]))
      },
      register(namespace: string, values: typeof labels) {
        assert.equal(namespace, 'dsh-atlas-profile')
        labels = values
        return () => { labels = {} }
      },
      subscribe: () => () => {},
      getSnapshot: () => ({ active: 'zh', revision: 1 }),
    },
    slots: {
      inject: (_: string, fn: () => unknown) => fn(),
      register(meta: { id: string; name: string }, render: (props: unknown) => React.ReactElement) {
        assert.equal(meta.id, 'atlas-profile')
        slots.set(meta.name, { meta, render })
        return () => slots.delete(meta.name)
      },
    },
  })
  assert.equal(slots.size, 2)
  assert.equal(Object.keys(labels).length, 8)
  for (const language of Object.values(labels)) {
    for (const [key, value] of Object.entries(labels.zh)) {
      assert.ok(language[key], key)
      assert.deepEqual(language[key].match(/\{\w+\}/g)?.sort(), value.match(/\{\w+\}/g)?.sort(), key)
    }
  }
  let renderer: ReactTestRenderer
  const unmount = async () => act(async () => renderer.unmount())
  async function render() {
    let copy: ReactTestRenderer
    await act(async () => {
      copy = create(slots.get('settings.section').render({ close, useRemoteAccess: (name: string) => !denied.includes(name) }))
    })
    return copy!
  }
  async function open() { renderer = await render() }
  // Universe can show the same section while Settings is open. Returns how to close that second copy.
  async function openCopy() {
    const copy = await render()
    return () => act(async () => copy.unmount())
  }
  t.after(async () => {
    await unmount()
    cleanup.forEach(fn => fn())
    assert.equal(slots.size, 0)
    assert.deepEqual(labels, {})
  })
  await open()
  const find = (attribute: string, value: string) => renderer.root.findByProps({ [`data-${attribute}`]: value })
  const action = (value: string) => find('action', value)
  const click = (value: string) => act(async () => { await action(value).props.onClick({ detail: 1 }) })
  const checkbox = (scene: string) => find('scenario', scene).findByType('checkbox-stub' as any).props
  const select = (scene: string) => act(async () => checkbox(scene).onChange())
  const text = () => JSON.stringify(renderer.toJSON())
  const description = (kind: 'change' | 'member', key: string) => find(kind, key).findAllByType('small')
    .map(node => node.children.join('')).join('\n')
  const toggle = (key: string, on: boolean) => act(async () => find('member', key).findByType('switch-stub' as any).props.onChange(on))
  const composite = (key: string) => find('composite', key).findByProps({ className: 'ap-composite-switch' })
  const members = () => renderer.root.findAllByType('div').map(node => node.props['data-member']).filter(Boolean)
  const values = (key: string) => renderer.root.findAll(node => typeof node.type === 'string' && node.props[`data-${key}`] !== undefined)
    .map(node => node.props[`data-${key}`])
  const search = (value: string) => act(async () => find('atlas-search', '').props.onChange({ currentTarget: { value } }))
  return { open, openCopy, close, opened, attach, unmount, find, action, click, checkbox, select, text, description, toggle, composite, members, values, search }
}

function makeStandaloneSnapshot(empty = false): StandaloneSnapshot {
  if (empty) {
    return {
      version: 1, locale: 'zh', registries: {},
      bundles: {}, installInfo: {}, groups: [], collections: [], presets: [], items: [], problems: [],
    }
  }
  const viewDecl = parseDeclaration({
    version: 1, owner: viewOwner,
    preferences: [{ id: 'view', scope: 'device', values: ['all', 'collapsed', 'attention'] }],
    items: [{
      id: 'default-view', control: 'choice', title: { en: 'Default view', zh: '默认视图' },
      options: ['all', 'collapsed', 'attention'].map(id => ({ id, label: { en: id, zh: id }, target: { view: id } })),
    }],
  }, viewOwner, 'zh')
  return {
    version: 1, locale: 'zh', registries: { expected: 'https://registry.npmjs.org/' },
    bundles: {
      [viewOwner]: { owner: viewOwner, installed: true, enabled: true, rowState: 'active', rowId: 'row-list', entryId: 'entry-list' },
    },
    installInfo: {},
    groups: standardGroups('zh'),
    collections: [],
    presets: [],
    items: [{ ...viewDecl.items[0], group: '@miorin/dsh-atlas-profile#find', source: 'installed', profileSaved: {}, profileWritable: {} }],
    problems: [],
  }
}

function deviceHost(t: TestContext, empty = false) {
  const requests: string[] = []
  const snap = makeStandaloneSnapshot(empty)
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url)
    return Response.json(snap)
  })
  const write = t.mock.fn()
  const provider = { version: 1, view: { read: () => ({ state: 'explicit', value: 'all' }), write } }
  const listeners = new Set<() => void>()
  const data: { snapshot?: unknown } = {}
  const service = {
    refresh: t.mock.fn(async () => {}),
    getSnapshot: () => data.snapshot,
    subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify) } },
    open: t.mock.fn(),
  }
  const publish = (snapshot: unknown) => act(async () => {
    data.snapshot = snapshot
    for (const notify of listeners) notify()
  })
  t.after(() => {
    assert.ok(requests.length > 0)
    assert.deepEqual([...new Set(requests)], [`${PROFILE_ROUTE}?locale=zh`])
    assert.equal(write.mock.callCount(), 0)
  })
  return { provider, service, data, publish, listeners, requests }
}

const incompatibleView = { name: viewOwner, compatibility: 'incompatible' }

const ideas = Array.from({ length: 7 }, (_, i) => ({ name: `@test/idea-${i}`, text: `改良建议 ${i}` }))

test('standalone suggestions rotate locally, stay stable on notifications and keep the draft after navigation', async t => {
  const h = deviceHost(t), ui = await mount(t)
  await act(async () => { ui.attach(`atlas:${viewSetting}`, h.provider) })
  await act(async () => { ui.find('view-option', 'collapsed').props.onClick() })
  const snapshot = { members: [incompatibleView] }
  const openDiscovery = t.mock.fn(), suggestions = t.mock.fn((_locale: string) => ideas)
  h.data.snapshot = snapshot
  let detach: () => void
  await act(async () => { detach = ui.attach('atlasUniverse', { ...h.service, suggestions, openDiscovery }) })
  assert.equal(h.listeners.size, 1)
  assert.match(ui.text(), /在万物中查看/)
  assert.match(ui.text(), /还有这些改良可以试试/)
  const initial = ui.values('suggestion')
  assert.equal(new Set(initial).size, 3)
  await h.publish(snapshot)
  assert.deepEqual(ui.values('suggestion'), initial)
  await ui.click('shuffle')
  const batch = ui.values('suggestion')
  assert.equal(new Set([...initial, ...batch]).size, 6)
  await ui.click('shuffle')
  const next = ui.values('suggestion')
  assert.equal(new Set([...initial, ...batch, ...next]).size, 7)
  assert.equal(new Set([...batch, ...next]).size, 6)
  assert.equal(h.service.refresh.mock.callCount(), 1)
  assert.equal(ui.find('atlas-device', viewSetting).props['data-draft'], 'collapsed')
  const row = ui.find('suggestion', next[0])
  assert.equal(row.props['aria-label'], `查看 ${ideas.find(item => item.name === next[0])!.text}`)
  await act(async () => { row.props.onClick() })
  assert.deepEqual(openDiscovery.mock.calls.map(c => c.arguments), [[next[0]]])
  assert.ok(suggestions.mock.calls.every(c => c.arguments[0] === 'zh'))
  assert.equal(h.service.open.mock.callCount(), 0)
  assert.equal(ui.close.mock.callCount(), 1)
  await ui.unmount()
  assert.equal(h.listeners.size, 0)
  await ui.open()
  assert.deepEqual(ui.values('suggestion'), next)
  assert.equal(ui.find('atlas-device', viewSetting).props['data-draft'], 'collapsed')
  await act(async () => { detach() })
  assert.equal(h.listeners.size, 0)
  assert.doesNotMatch(ui.text(), /还有这些改良可以试试|在万物中查看/)
  assert.equal(ui.find('atlas-device', viewSetting).props['data-draft'], 'collapsed')
})

test('reopening settings retains the current batch by name and fills gaps without reshuffling other rows', async t => {
  const h = deviceHost(t), ui = await mount(t)
  h.data.snapshot = { members: [] }
  let choices = ideas
  const service = { ...h.service, suggestions: () => choices, openDiscovery: t.mock.fn() }
  await act(async () => { ui.attach('atlasUniverse', service) })
  await ui.click('shuffle')
  const [viewed, second, third] = ui.values('suggestion')
  const oldShuffle = ui.action('shuffle').props.onClick
  await act(async () => { ui.find('suggestion', viewed).props.onClick() })
  await ui.unmount()
  choices = ideas.filter(item => item.name !== viewed).reverse().map(item => ({ ...item, text: `更新 ${item.text}` }))
  await ui.open()
  const retained = ui.values('suggestion')
  assert.deepEqual(retained.slice(0, 2), [second, third])
  assert.equal(retained.includes(viewed), false)
  assert.equal(new Set(retained).size, 3)
  assert.match(ui.find('suggestion', second).props['aria-label'], /更新/)
  await act(async () => { oldShuffle() })
  await h.publish({ members: [] })
  assert.deepEqual(ui.values('suggestion'), retained)
  await ui.click('shuffle')
  assert.equal(new Set([...retained, ...ui.values('suggestion')]).size, 6)
})

test('empty settings still show valid suggestions, deduplicate names and retire stale actions', async t => {
  const h = deviceHost(t, true), ui = await mount(t)
  assert.deepEqual(ui.values('atlas-suggestions'), [])
  let items: unknown = [null, {}, { name: '', text: '无效' }, { name: 'bad', text: ' ' }, ideas[0], ideas[0]]
  const openDiscovery = t.mock.fn()
  await act(async () => { ui.attach('atlasUniverse', { ...h.service, suggestions: () => items, openDiscovery }) })
  for (const snapshot of [undefined, {}, { members: [], error: 'stale' }]) {
    await h.publish(snapshot)
    assert.deepEqual(ui.values('atlas-suggestions'), [])
  }
  await h.publish({ members: [] })
  assert.deepEqual(ui.values('suggestion'), [ideas[0].name])
  assert.doesNotMatch(ui.text(), /换一批/)
  const view = ui.find('suggestion', ideas[0].name).props.onClick
  items = ideas.slice(1, 5)
  await act(async () => { view() })
  assert.equal(openDiscovery.mock.callCount(), 0)
  assert.equal(ui.close.mock.callCount(), 0)
  await h.publish({ members: [] })
  const initial = ui.values('suggestion')
  assert.equal(initial.includes(ideas[0].name), false)
  await ui.click('shuffle')
  assert.equal(new Set([...initial, ...ui.values('suggestion')]).size, 4)
  for (const invalid of [[], undefined, {}]) {
    items = invalid
    await h.publish({ members: [] })
    assert.deepEqual(ui.values('atlas-suggestions'), [])
  }
})

test('unsupported or failing discovery never suppresses maintenance or closes settings', async t => {
  const h = deviceHost(t), ui = await mount(t)
  h.data.snapshot = { members: [incompatibleView] }
  const fail = () => { throw Error('Disconnected') }
  for (const optional of [{ suggestions: () => ideas }, { suggestions: fail, openDiscovery: fail },
    { suggestions: () => ideas, openDiscovery: fail }]) {
    let detach: () => void
    await act(async () => { detach = ui.attach('atlasUniverse', { ...h.service, ...optional }) })
    assert.match(ui.text(), /在万物中查看/)
    if (optional.openDiscovery && optional.suggestions !== fail) {
      const [name] = ui.values('suggestion')
      await act(async () => { ui.find('suggestion', name).props.onClick() })
      assert.equal(ui.close.mock.callCount(), 0)
    } else assert.deepEqual(ui.values('atlas-suggestions'), [])
    await act(async () => { detach() })
  }
})

test('standalone view only warns for its own confirmed incompatibility, navigates and preserves the draft', async t => {
  const h = deviceHost(t), ui = await mount(t)
  await act(async () => { ui.attach(`atlas:${viewSetting}`, h.provider) })
  await act(async () => { ui.find('view-option', 'collapsed').props.onClick() })
  assert.doesNotMatch(ui.text(), /万物/)
  await act(async () => { ui.attach('atlasUniverse', h.service) })
  assert.equal(h.listeners.size, 1)
  assert.equal(h.service.refresh.mock.callCount(), 1)
  for (const snapshot of [undefined, {}, { members: [] }, { members: [{ ...incompatibleView, name: '@other/provider' }] },
    { members: [{ name: viewOwner, compatibility: 'compatible', check: 'change', direction: 'upgrade' }] },
    { members: [{ name: viewOwner, compatibility: 'unknown', check: 'error' }] },
    { members: [incompatibleView], error: 'unavailable' }, { members: [incompatibleView, incompatibleView] }]) {
    await h.publish(snapshot)
    assert.doesNotMatch(ui.text(), /万物/)
  }
  await h.publish({ members: [incompatibleView] })
  assert.match(ui.text(), /与当前 DSH 不兼容/)
  assert.equal(ui.find('atlas-device', viewSetting).findAllByProps({ 'data-action': 'universe' }).length, 1)
  await ui.click('universe')
  assert.deepEqual(h.service.open.mock.calls.map(c => c.arguments), [[viewOwner]])
  assert.equal(ui.close.mock.callCount(), 1)
  await ui.unmount()
  assert.equal(h.listeners.size, 0)
  await h.publish({ members: [{ name: viewOwner, compatibility: 'compatible' }] })
  await ui.open()
  assert.equal(h.listeners.size, 1)
  assert.equal(h.service.refresh.mock.callCount(), 2)
  assert.doesNotMatch(ui.text(), /万物/)
  assert.equal(ui.find('atlas-device', viewSetting).props['data-draft'], 'collapsed')
  await h.publish({ members: [incompatibleView] })
  const reads = h.requests.length
  await h.publish({ members: [{ name: viewOwner, compatibility: 'compatible' }] })
  assert.equal(h.requests.length, reads + 1)
  assert.doesNotMatch(ui.text(), /万物/)
  assert.equal(ui.find('atlas-device', viewSetting).props['data-draft'], 'collapsed')
})

test('Universe disposal, stale snapshots, refresh failures and reattachment leave no stale warnings or duplicate listeners', async t => {
  const h = deviceHost(t), ui = await mount(t)
  h.data.snapshot = { members: [incompatibleView] }
  const pending = Promise.withResolvers<void>()
  let detach: () => void
  await act(async () => { detach = ui.attach('atlasUniverse', { ...h.service, refresh: () => pending.promise }) })
  assert.doesNotMatch(ui.text(), /万物/)
  await act(async () => { detach(); pending.resolve() })
  assert.equal(h.listeners.size, 0)
  for (const failed of [{}, { ...h.service, refresh: async () => { throw Error('Unavailable') } },
    { ...h.service, getSnapshot() { throw Error('Unavailable') } }]) {
    await act(async () => { detach = ui.attach('atlasUniverse', failed) })
    assert.doesNotMatch(ui.text(), /万物/)
    await act(async () => { detach() })
  }
  for (let i = 0; i < 2; i++) {
    await act(async () => { detach = ui.attach('atlasUniverse', h.service) })
    assert.equal(h.listeners.size, 1)
    const [old] = h.listeners
    assert.match(ui.text(), /在万物中查看/)
    await act(async () => { detach() })
    await act(async () => { old() })
    assert.equal(h.listeners.size, 0)
    assert.doesNotMatch(ui.text(), /万物/)
  }
})

test('managed settings skip older Universe services and denied access skips all discovery reads', async t => {
  host(t)
  const managed = await mount(t), denied = await mount(t, ['pluginManager/listBundles'])
  for (const ui of [managed, denied]) {
    const refresh = t.mock.fn(async () => {})
    const discovery = ui === denied ? { suggestions: () => ideas, openDiscovery() {} } : {}
    await act(async () => { ui.attach('atlasUniverse', { refresh, getSnapshot() {}, subscribe() {}, open() {}, ...discovery }) })
    assert.equal(refresh.mock.callCount(), 0)
    assert.doesNotMatch(ui.text(), /万物/)
  }
})

function managedDiscovery(t: TestContext) {
  const listeners = new Set<() => void>()
  const service = {
    refresh: t.mock.fn(async () => {}), getSnapshot: () => ({ members: [incompatibleView] }),
    subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify) } },
    suggestions: () => ideas, openDiscovery: t.mock.fn(), open: t.mock.fn(),
  }
  return { service, listeners }
}

test('managed suggestions follow settings, precede the action bar and preserve pending changes on return', async t => {
  const h = host(t), ui = await mount(t), { service, listeners } = managedDiscovery(t)
  await ui.select('focus')
  await ui.click('preview')
  const changes = ui.values('change')
  assert.ok(changes.length > 1)
  let detach: () => void
  await act(async () => { detach = ui.attach('atlasUniverse', service) })
  const text = ui.text()
  assert.ok(text.lastIndexOf('"data-group"') < text.indexOf('"data-atlas-suggestions"'))
  assert.ok(text.indexOf('"data-atlas-suggestions"') < text.indexOf('"ap-bar"'))
  assert.doesNotMatch(text, /会话列表视图与当前 DSH 不兼容/)
  const initial = ui.values('suggestion')
  await ui.click('shuffle')
  const batch = ui.values('suggestion')
  assert.equal(new Set([...initial, ...batch]).size, 6)
  assert.equal(ui.action('preview').props['aria-expanded'], true)
  assert.equal(service.refresh.mock.callCount(), 1)
  await act(async () => { ui.find('suggestion', batch[0]).props.onClick() })
  assert.deepEqual(service.openDiscovery.mock.calls.map(c => c.arguments), [[batch[0]]])
  assert.equal(ui.close.mock.callCount(), 1)
  await ui.unmount()
  assert.equal(listeners.size, 0)
  await ui.open()
  assert.equal(listeners.size, 1)
  assert.deepEqual(ui.values('suggestion'), batch)
  assert.deepEqual(ui.values('change'), changes)
  await act(async () => { detach() })
  assert.equal(listeners.size, 0)
  assert.deepEqual(ui.values('suggestion'), [])
  assert.deepEqual(ui.values('change'), changes)
  assert.deepEqual(h.writes, [])
})

test('managed suggestions remain available for reading and pause during a confirmed apply', async t => {
  const pending = Promise.withResolvers<void>()
  const h = host(t, pending.promise), { service } = managedDiscovery(t)
  const readOnly = await mount(t, ['pluginManager/setBundleEnabled', 'pluginManager/installBundle'])
  await act(async () => { readOnly.attach('atlasUniverse', service) })
  assert.ok(readOnly.find('error', 'read-only'))
  await readOnly.click('shuffle')
  const [name] = readOnly.values('suggestion')
  await act(async () => { readOnly.find('suggestion', name).props.onClick() })
  assert.equal(service.openDiscovery.mock.callCount(), 1)
  assert.deepEqual(h.writes, [])
  await readOnly.unmount()
  const ui = await mount(t)
  await act(async () => { ui.attach('atlasUniverse', service) })
  await ui.select('focus')
  await ui.click('apply')
  await ui.click('confirm')
  const [visible] = ui.values('suggestion')
  assert.equal(ui.action('shuffle').props.disabled, true)
  assert.equal(ui.find('suggestion', visible).props.disabled, true)
  await act(async () => { pending.resolve() })
  assert.equal(ui.action('shuffle').props.disabled, false)
  assert.equal(ui.find('suggestion', visible).props.disabled, false)
  assert.equal(h.writes.length, 1)
})

test('ten groups give every member a single home, with searchable scenarios, plugin names and one link', async t => {
  const h = host(t), ui = await mount(t)
  assert.equal(ui.values('group').length, 10)
  assert.equal(ui.values('leaf').length, 55)
  assert.deepEqual(ui.values('leaf').sort(), Object.keys(SCENE_PACKAGES).sort())
  assert.equal(ui.find('leaf', 'swap').findAllByType('switch-stub' as any).length, 0)
  await ui.search('杂项')
  assert.deepEqual(ui.values('leaf'), ['clock', 'resonance', 'swap'])
  await ui.search('浮鲸传信')
  assert.deepEqual(ui.values('leaf'), ['whale'])
  await ui.search('在多个项目间切换')
  assert.deepEqual(ui.values('leaf'), ['badge', 'workspaceLabel', 'views'])
  await ui.search('dsh-plugin-search')
  assert.deepEqual(ui.values('leaf'), ['pluginSearch'])
  await ui.search('no such atlas module')
  assert.deepEqual(ui.values('leaf'), [])
  assert.equal(h.writes.length, 0)
})

test('draft glossary and local instruct models are discoverable and independently requestable without voice input', async t => {
  const h = host(t)
  h.get('qwen').needsVoiceInput = true
  const ui = await mount(t)
  await ui.search('口述润色')
  assert.deepEqual(ui.values('leaf'), ['dictation'])
  for (const [leaf, pkg, terms] of [
    ['glossary', '@miorin/dsh-draft-glossary', ['草稿术语校对', 'Glossaire du brouillon', 'glossary', '术语表']],
    ['localModels', '@miorin/dsh-local-instruct-models', ['本地指令模型', 'Lokale Instruct-Modelle', 'dsh-local-instruct-models', 'GGUF']],
  ] as const) {
    for (const term of terms) {
      await ui.search(term)
      assert.deepEqual(ui.values('leaf'), [leaf])
    }
    const writes = h.writes.length
    await ui.toggle(`habits:${leaf}`, true)
    await ui.click('apply')
    await ui.click('confirm')
    assert.deepEqual(h.writes[writes].installs, [pkg])
    assert.deepEqual(h.writes[writes].changes, [{ leaf, owner: 'scenario:habits', revision: 0, demand: 'run' }])
    await ui.click('restore')
    await ui.click('apply')
    assert.equal(h.get(leaf).actual, 'stopped')
  }
})

test('layout illustrations belong to Appearance and layout and follow filtered draft edits', async t => {
  const h = host(t), ui = await mount(t)
  const figures = () => ui.values('atlas-preview')
  const layout = () => ui.find('group', 'layoutGroup')
  assert.deepEqual(figures(), ['start', 'open'])
  assert.equal(layout().props.open, false)
  assert.equal(layout().findAllByType('figure').length, 2)
  await ui.search('布局示意')
  assert.deepEqual(ui.values('leaf'), ['aggressive', 'collapsed'])
  assert.equal(layout().props.open, true)
  assert.deepEqual(figures(), ['start', 'open'])
  for (const query of ['布局预览', '预览', '预览示意图']) {
    await ui.search(query)
    assert.deepEqual(figures(), ['start', 'open'])
  }
  await ui.toggle('focus:collapsed', true)
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'compact')
  await ui.search('侧栏品牌')
  assert.deepEqual(figures(), [])
  assert.deepEqual(ui.values('atlas-example'), ['brand'])
  await ui.search('全屏')
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'compact')
  await ui.search('')
  await ui.click('cancel')
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'browse')
  assert.equal(h.writes.length, 0)
})

test('feature examples stay in their own rows without duplicating controls or shared sources', async t => {
  const h = host(t), ui = await mount(t)
  const examples = ui.values('atlas-example')
  assert.deepEqual(examples, ui.values('leaf').filter(key => !['quiet', 'collapsed', 'aggressive', 'panel', 'swap'].includes(key)))
  for (const leaf of examples) {
    const image = ui.find('leaf', leaf).findByProps({ 'data-atlas-example': leaf })
    assert.equal(image.type, 'svg')
    assert.equal(image.props['aria-hidden'], 'true')
    assert.equal(image.props.focusable, 'false')
    assert.equal(image.findAllByType('button').length, 0)
  }
  await ui.search('入木三分')
  assert.deepEqual(ui.values('atlas-example'), ['autoPin'])
  assert.deepEqual(ui.values('atlas-preview'), [])
  assert.equal(h.writes.length, 0)
})

test('only a partially selected composite replaces its native switch, including after a reset', async t => {
  const h = host(t), ui = await mount(t)
  for (const [key, member] of [['inbox', 'habits:approvals'], ['identity', 'projects:badge'], ['files', 'files:preview']] as const) {
    const summary = () => ui.composite(key)
    const native = () => {
      assert.equal(summary().findAllByProps({ role: 'checkbox' }).length, 0)
      return summary().findByType('switch-stub' as any).props
    }
    const { label, describedBy } = native()
    assert.equal(native().checked, false)
    await act(async () => native().onChange(true))
    assert.equal(native().checked, true)
    await ui.toggle(member, false)
    assert.equal(summary().findAllByType('switch-stub' as any).length, 0)
    const mixed = summary().findByProps({ role: 'checkbox' }).props
    assert.equal(mixed['aria-checked'], 'mixed')
    assert.equal(mixed['aria-label'], label)
    assert.equal(mixed['aria-describedby'], describedBy)
    assert.equal(mixed.autoFocus, false)
    await act(async () => mixed.onClick({ detail: 0 }))
    assert.equal(native().checked, true)
    await act(async () => native().onChange(false))
    assert.equal(native().checked, false)
    await ui.toggle(member, true)
    await act(async () => ui.find('atlas-reset', member).props.onClick({ detail: 1 }))
    assert.equal(native().checked, false)
    if (ui.values('change').length) await ui.click('cancel')
  }
  assert.equal(h.writes.length, 0)
})

test('a mixed switch follows the clicked half and suppresses drag clicks even after switching to native', async t => {
  const h = host(t), ui = await mount(t)
  const summary = () => ui.composite('files')
  const mixed = () => summary().findByProps({ role: 'checkbox' }).props
  const checked = () => summary().findByType('switch-stub' as any).props.checked
  const currentTarget = { getBoundingClientRect: () => ({ left: 100, width: 52 }) }
  const click = (clientX: number) => act(async () => mixed().onClick({ currentTarget, clientX, detail: 1, timeStamp: 110 }))
  const capture = (detail = 1, timeStamp = 110) => {
    let prevented = false, stopped = false
    summary().parent!.props.onClickCapture({ detail, timeStamp,
      preventDefault() { prevented = true }, stopPropagation() { stopped = true } })
    assert.equal(prevented, stopped)
    return stopped
  }
  const drag = (delta: number) => act(async () => {
    summary().parent!.props.onPointerDownCapture()
    mixed().onPointerDown({ currentTarget, pointerId: 1, clientX: 126, button: 0 })
    mixed().onPointerMove({ pointerId: 1, clientX: 126 + delta })
    mixed().onPointerUp({ pointerId: 1, clientX: 126 + delta, timeStamp: 100 })
  })
  await ui.toggle('files:preview', true)
  await click(125)
  assert.equal(checked(), false)
  await ui.toggle('files:preview', true)
  await click(126)
  assert.equal(checked(), true)
  await ui.toggle('files:preview', false)
  await drag(-5)
  assert.equal(capture(), true)
  assert.equal(mixed()['aria-checked'], 'mixed')
  await drag(-6)
  assert.equal(checked(), false)
  assert.equal(capture(0), false, 'keyboard activation is independent of drag clicks')
  assert.equal(capture(), true, 'a touch click can hit the new native switch')
  assert.equal(capture(), false, 'only one trailing click is suppressed')
  await ui.toggle('files:preview', true)
  await drag(6)
  assert.equal(checked(), true)
  summary().parent!.props.onPointerDownCapture()
  assert.equal(capture(), false, 'a new press must work immediately')
  await ui.toggle('files:preview', false)
  await drag(7)
  assert.equal(capture(1, 401), false, 'a missing click expires')
  assert.equal(h.writes.length, 0)
})

test('mixed inbox ignores supporting members, repairs a reset dependency and restores a partial mix', async t => {
  const h = host(t), ui = await mount(t)
  const tri = () => ui.find('composite', 'inbox').findByProps({ role: 'checkbox' }).props
  const native = () => ui.composite('inbox').findByType('switch-stub' as any).props
  const key = (key: string) => act(async () => tri().onKeyDown({ key, preventDefault() {} }))
  await ui.toggle('habits:approvals', true)
  assert.equal(tri()['aria-checked'], 'mixed')
  assert.deepEqual(ui.values('change').sort(), ['habits:activity', 'habits:approvals'])
  await act(async () => ui.find('atlas-reset', 'habits:activity').props.onClick({ detail: 1 }))
  await act(async () => ui.find('repair', 'activity').props.onClick())
  await ui.toggle('habits:whale', true)
  await key('Home')
  assert.equal(native().checked, false)
  assert.deepEqual(ui.values('change').sort(), ['habits:activity', 'habits:whale'])
  await act(async () => ui.find('composite', 'inbox').findByProps({ 'data-mix': 'inbox' }).props.onClick())
  assert.equal(tri()['aria-checked'], 'mixed')
  await key('End')
  assert.equal(native().checked, true)
  assert.deepEqual(ui.values('change').sort(), ['habits:activity', 'habits:approvals', 'habits:jobs', 'habits:questions', 'habits:whale'])
  assert.equal(h.writes.length, 0)
})

test('device choices stage, cancel, apply and restore without claiming an inactive scene', async t => {
  const h = host(t), data = new Map<string, string>()
  globals.window = { location: { href: 'https://example.invalid/' }, dispatchEvent() {}, StorageEvent: class {},
    localStorage: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, v: string) => data.set(key, v) } }
  t.after(() => { delete globals.window })
  const ui = await mount(t)
  const option = (name: string, value: string) => act(async () => ui.find('pref', name).findByProps({ 'data-choice': value }).props.onClick())
  const illustration = (name: string) => ui.find('atlas-example', name).findAllByType('rect')
    .map(({ props: { x, y, width, height } }) => [x, y, width, height])
  const attention = illustration('views'), watched = illustration('watched')
  await option('viewMode', 'viewAll')
  assert.notDeepEqual(illustration('views'), attention)
  await option('viewMode', 'viewCollapsed')
  const collapsed = illustration('views')
  assert.notDeepEqual(collapsed, attention)
  await act(async () => ui.find('pref', 'hideList').findByType('switch-stub' as any).props.onChange(true))
  assert.notDeepEqual(illustration('views'), collapsed)
  assert.deepEqual(illustration('watched'), watched)
  await option('watchedView', 'viewCollapsed')
  assert.notDeepEqual(illustration('watched'), watched)
  await ui.click('cancel')
  assert.deepEqual(illustration('views'), attention)
  assert.deepEqual(illustration('watched'), watched)
  assert.deepEqual(ui.values('change'), [])
  await option('viewMode', 'viewCollapsed')
  assert.deepEqual(ui.values('change'), ['viewMode'])
  await ui.click('cancel')
  assert.equal(data.size, 0)
  await option('viewMode', 'viewCollapsed')
  await ui.click('apply')
  assert.deepEqual([...data.values()], ['collapsed'])
  await ui.click('restore')
  await ui.click('apply')
  assert.deepEqual([...data.values()], ['attention'])
  assert.equal(h.writes.length, 0)
})

test('the settings section loads under a desktop transport object without fetch', async t => {
  const globals = globalThis as { __DSH_TRANSPORT__?: unknown }
  const previous = globals.__DSH_TRANSPORT__
  globals.__DSH_TRANSPORT__ = { ownHost: true, streamBaseUrl: 'http://127.0.0.1:1/' }
  t.after(() => {
    if (previous === undefined) delete globals.__DSH_TRANSPORT__
    else globals.__DSH_TRANSPORT__ = previous
  })
  const h = host(t), ui = await mount(t)
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  assert.match(ui.text(), /快速找回会话/)
  assert.doesNotMatch(ui.text(), /无法读取来源/)
  await ui.select('focus')
  assert.equal(ui.checkbox('focus').checked, true)
  assert.equal(h.writes.length, 0)
})

test('all cards leave startup alone and habits stay editable across preview, apply and restore', async t => {
  const h = host(t), ui = await mount(t)
  assert.equal(new Set(ui.members().map(key => key.split(':')[1])).size, 54)
  assert.ok(ui.members().includes('focus:collapsed'))
  for (const scene of ['focus', 'background', 'projects', 'files']) await ui.select(scene)
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'browse')
  assert.match(ui.find('atlas-preview', 'open').props['aria-label'], /浏览本轮和工作区文件/)
  await ui.toggle('habits:drafts', true)
  await ui.toggle('habits:aggressive', true)
  assert.equal(ui.find('atlas-preview', 'open').props['data-mode'], 'wide')
  await ui.click('apply')
  assert.doesNotMatch(ui.text(), /@miorin\/dsh-subtle-sidebar/)
  await ui.click('confirm')
  assert.equal(h.writes[0].changes.length, 13)
  assert.equal(h.writes[0].installs.length, 12)
  assert.equal(h.get('collapsed').actual, 'absent')
  assert.deepEqual(h.get('drafts').requests, { 'scenario:habits': 'run' })
  await ui.click('restore')
  assert.ok(ui.find('change', 'files:preview'))
  await act(async () => ui.find('atlas-reset', 'habits:drafts').props.onClick({ detail: 1 }))
  await ui.click('apply')
  assert.equal(h.get('drafts').actual, 'running')
  assert.equal(h.get('preview').actual, 'stopped')
  assert.equal(h.get('badge').actual, 'stopped')
})

test('startup stays independent of full and partial selection, including an old request', async t => {
  const h = host(t)
  Object.assign(h.get('collapsed'), { actual: 'running', status: 'satisfied', requests: { 'scenario:focus': 'run' }, revisions: { 'scenario:focus': 9 } })
  const ui = await mount(t)
  assert.match(ui.description('member', 'focus:collapsed'), /启动布局/)
  assert.equal(ui.checkbox('focus').indeterminate, false)
  await ui.toggle('focus:quick', true)
  await ui.select('focus')
  await ui.select('focus')
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'compact')
  await ui.toggle('focus:collapsed', false)
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'browse')
  await ui.click('apply')
  assert.deepEqual(h.writes[0].changes, [{ leaf: 'collapsed', owner: 'scenario:focus', revision: 9, demand: 'release' }])
  await ui.click('restore')
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'compact')
  await ui.click('apply')
  assert.equal(h.get('collapsed').actual, 'running')
})

test('background jobs only appear with the activity hub', async t => {
  host(t)
  const ui = await mount(t)
  await ui.select('background')
  assert.match(ui.find('atlas-preview', 'start').props['aria-label'], /汇总后台任务/)
  await ui.toggle('background:activity', false)
  assert.match(ui.text(), /开启侧栏中控台后/)
  assert.doesNotMatch(ui.find('atlas-preview', 'start').props['aria-label'], /汇总后台任务/)
})

test('a missing protocol invalidates a pending installation and a wrong package blocks the next preview', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = host(t), ui = await mount(t)
  await ui.select('background')
  await ui.click('apply')
  assert.ok(ui.action('confirm'))
  h.options.protocol = undefined
  await act(async () => t.mock.timers.tick(1700))
  assert.ok(ui.find('error', 'failed'))
  assert.doesNotMatch(ui.text(), /"data-action":"confirm"/)
  assert.ok(ui.action('apply').props.disabled)
  await ui.click('apply')
  h.options.protocol = 2
  h.options.badPreview = true
  await act(async () => t.mock.timers.tick(1700))
  assert.ok(ui.find('error', 'failed'))
  assert.ok(ui.action('apply').props.disabled)
  await ui.click('apply')
  assert.deepEqual(h.writes, [])
  assert.equal(ui.checkbox('background').checked, true)
  h.options.badPreview = false
  await act(async () => t.mock.timers.tick(1700))
  await ui.click('apply')
  await ui.click('confirm')
  assert.equal(h.writes.length, 1)
})

test('closing one of two open copies keeps the other refreshing at the same pace', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  host(t)
  const ui = await mount(t)
  const reads = () => (globalThis.fetch as unknown as ReturnType<typeof t.mock.fn>).mock.calls
    .filter(call => call.arguments[0] === '/api/dsh-atlas-requests').length
  const tick = (ms: number) => act(async () => t.mock.timers.tick(ms))
  // The remaining copy can read before or after the one that closes.
  for (const elapsed of [0, 500, 1500, 1700, 2300]) {
    await tick(700)
    const closeCopy = await ui.openCopy()
    await tick(elapsed)
    await closeCopy()
    for (let round = 0; round < 3; round++) {
      const before = reads()
      await tick(1600)
      assert.equal(reads(), before + 1, `read ${round + 1} after closing a copy opened for ${elapsed} ms`)
    }
  }
  await ui.unmount()
  const closed = reads()
  await tick(5000)
  assert.equal(reads(), closed, 'nothing reads once every copy is closed')
  await ui.open()
  await tick(1600)
  assert.equal(reads(), closed + 2, 'reopening starts one loop again')
})

test('draft, individual reset, install cancellation, reopen and discard never apply requests', async t => {
  const h = host(t), ui = await mount(t)
  await ui.select('focus')
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'browse')
  await ui.click('preview')
  assert.equal(ui.action('preview').props['aria-expanded'], true)
  await act(async () => ui.find('atlas-reset', 'focus:counts').props.onClick({ detail: 1 }))
  assert.equal(ui.checkbox('focus').indeterminate, true)
  await ui.click('apply')
  assert.match(ui.text(), /@miorin\/dsh-workspace-switcher/)
  assert.doesNotMatch(ui.text(), /@miorin\/dsh-collapsed-sidebar-status/)
  await ui.click('cancel-install')
  await ui.unmount()
  await ui.open()
  assert.equal(ui.checkbox('focus').indeterminate, true)
  await ui.click('cancel')
  assert.equal(ui.checkbox('focus').checked, false)
  assert.deepEqual(h.writes, [])
})

test('restore is editable and preserves another window’s later request for the same counter', async t => {
  const h = host(t), a = await mount(t), b = await mount(t)
  await a.select('focus')
  await a.click('apply')
  await a.click('confirm')
  await a.click('dismiss')
  await b.select('background')
  assert.match(b.text(), /继续运行/)
  await b.click('apply')
  await b.click('confirm')
  await a.click('restore')
  assert.equal(a.action('preview').props['aria-expanded'], true)
  assert.match(a.text(), /继续运行 · 请求启用 · 让助手在后台工作/)
  await a.click('cancel')
  assert.equal(h.writes.length, 2)
  await a.click('restore')
  await a.click('apply')
  assert.deepEqual(h.get('counts').requests, { 'scenario:background': 'run' })
  assert.equal(h.get('counts').actual, 'running')
  assert.equal(h.get('collapsed').actual, 'absent')
  assert.equal(h.writes.length, 3)
})

test('both scenes share running plugins with List, Session and independent choices without claiming their requests', async t => {
  const h = host(t)
  for (const leaf of ['history', 'jobs', 'counts', 'activity']) {
    const topic = leaf === 'history' ? 'topic:session' : 'topic:list'
    Object.assign(h.get(leaf), { actual: 'running', status: 'satisfied',
      requests: { [topic]: 'run', user: leaf === 'counts' ? 'run' : 'keep' }, revisions: { [topic]: 3, user: 1 } })
  }
  const ui = await mount(t)
  assert.equal(ui.checkbox('focus').indeterminate, false)
  assert.equal(ui.checkbox('background').checked, false)
  assert.match(ui.description('member', 'focus:history'), /请求启用 · 会话模块化改良计划 · 独立保留安装/)
  assert.match(ui.description('member', 'background:jobs'), /请求启用 · 列表模块化改良计划 · 独立保留安装/)
  assert.match(ui.description('member', 'focus:counts'), /请求启用 · 列表模块化改良计划 \/ 独立启用/)
  await ui.select('focus')
  await ui.select('background')
  await ui.click('preview')
  assert.equal(ui.description('change', 'focus:counts'), '继续运行 · 请求启用 · 让助手在后台工作 / 列表模块化改良计划 / 独立启用')
  await ui.click('apply')
  await ui.click('confirm')
  assert.deepEqual(h.writes[0].installs, ['@miorin/dsh-workspace-switcher'])
  assert.equal(h.writes[0].changes.length, 6)
  assert.match(ui.description('member', 'background:counts'), /快速找回会话 \/ 让助手在后台工作 \/ 列表模块化改良计划 \/ 独立启用/)
  await ui.click('restore')
  assert.match(ui.description('member', 'background:counts'), /待应用 · 未请求 · 继续运行/)
  for (const count of ['focus:counts', 'background:counts']) {
    assert.equal(ui.description('change', count), '继续运行 · 请求启用 · 列表模块化改良计划 / 独立启用')
  }
  assert.equal(ui.description('change', 'focus:history'), '继续运行 · 请求启用 · 会话模块化改良计划 · 独立保留安装')
  assert.equal(ui.description('change', 'background:jobs'), '继续运行 · 请求启用 · 列表模块化改良计划 · 独立保留安装')
  assert.match(ui.find('atlas-preview', 'start').props['aria-label'], /汇总后台任务/)
  await ui.click('apply')
  assert.deepEqual(h.writes[1].stops, ['quick'])
  for (const command of h.writes) assert.ok(command.changes.every(c => c.owner.startsWith('scenario:')))
  assert.deepEqual(h.get('counts').requests, { 'topic:list': 'run', user: 'run' })
  assert.deepEqual(h.get('history').requests, { 'topic:session': 'run', user: 'keep' })
  assert.deepEqual(h.get('jobs').requests, { 'topic:list': 'run', user: 'keep' })
  for (const leaf of ['history', 'jobs', 'counts']) assert.equal(h.get(leaf).actual, 'running')
  assert.doesNotMatch(ui.description('member', 'focus:counts'), /快速找回会话|让助手在后台工作/)
})

test('topic-owned members stay active through a scene withdrawal and its inverse', async t => {
  const h = host(t)
  const shared = [
    ['collapsed', 'topic:visual', '外观模块化改良计划'],
    ['quick', 'topic:workspace', '工作区模块化改良计划'],
    ['history', 'topic:session', '会话模块化改良计划'],
    ['counts', 'topic:list', '列表模块化改良计划'],
    ['jobs', 'topic:list', '列表模块化改良计划'],
    ['activity', 'topic:list', '列表模块化改良计划'],
  ] as const
  for (const [leaf, topic] of shared) {
    Object.assign(h.get(leaf), { actual: 'running', status: 'satisfied', requests: { [topic]: 'run' }, revisions: { [topic]: 5 } })
  }
  const ui = await mount(t, ['pluginManager/installBundle'])
  assert.match(ui.text(), /你的工作空间/)
  for (const scene of ['focus', 'background']) {
    assert.equal(ui.checkbox(scene).checked, false)
    assert.equal(ui.checkbox(scene).indeterminate, false)
    await ui.select(scene)
  }
  for (const [leaf, topic, name] of shared) {
    const key = `${leaf === 'jobs' || leaf === 'activity' ? 'background' : 'focus'}:${leaf}`
    assert.equal(ui.find('member', key).props['data-owners'], topic)
    if (leaf === 'collapsed') {
      assert.doesNotMatch(ui.description('member', key), /待应用/)
      continue
    }
    assert.equal(ui.description('member', key), `当前 · 运行中 · 请求启用 · ${name}\n待应用 · 请求启用`)
  }
  await ui.click('apply')
  await ui.select('focus')
  await ui.select('background')
  await ui.click('preview')
  for (const [leaf, , name] of shared) {
    if (leaf === 'collapsed') continue
    const key = `${leaf === 'jobs' || leaf === 'activity' ? 'background' : 'focus'}:${leaf}`
    assert.match(ui.description('member', key), /待应用 · 未请求 · 继续运行/)
    assert.equal(ui.description('change', key), `继续运行 · 请求启用 · ${name}`)
  }
  assert.equal(ui.find('atlas-preview', 'start').props['data-mode'], 'compact')
  assert.match(ui.find('atlas-preview', 'start').props['aria-label'], /快捷搜索/)
  await ui.click('apply')
  for (const [leaf, topic] of shared) assert.deepEqual(h.get(leaf).requests, { [topic]: 'run' })
  await ui.click('restore')
  assert.equal(ui.description('change', 'focus:quick'), '继续运行 · 请求启用 · 工作区模块化改良计划')
  assert.doesNotMatch(ui.text(), /"data-change":"focus:collapsed"/)
  await ui.click('apply')
  assert.equal(h.writes.length, 3)
  for (const command of h.writes) {
    assert.deepEqual(command.installs, [])
    assert.deepEqual(command.stops, [])
    assert.equal(command.changes.length, 6)
    assert.ok(command.changes.every(change => change.owner.startsWith('scenario:')))
  }
  for (const [leaf, topic] of shared) {
    assert.equal(h.get(leaf).actual, 'running')
    assert.equal(h.get(leaf).requests[topic], 'run')
    assert.equal(h.get(leaf).revisions[topic], 5)
  }
})

test('Workspace and Visual join a pending restore independently of the original focus revision', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = host(t), ui = await mount(t)
  await ui.select('focus')
  await ui.toggle('focus:collapsed', true)
  await ui.click('apply')
  await ui.click('confirm')
  await ui.click('restore')
  for (const [leaf, topic] of [['quick', 'topic:workspace'], ['collapsed', 'topic:visual']] as const) {
    assert.match(ui.description('change', `focus:${leaf}`), /将停用/)
    h.get(leaf).requests[topic] = 'run'
    h.get(leaf).revisions[topic] = 1
  }
  await act(async () => t.mock.timers.tick(1700))
  assert.equal(ui.description('change', 'focus:quick'), '继续运行 · 请求启用 · 工作区模块化改良计划')
  assert.equal(ui.description('change', 'focus:collapsed'), '继续运行 · 请求启用 · 外观模块化改良计划')
  assert.ok(!ui.action('apply').props.disabled)
  h.get('quick').revisions['scenario:focus'] = 3
  await act(async () => t.mock.timers.tick(1700))
  assert.equal(ui.description('change', 'focus:quick'), '此项已变更')
  assert.ok(ui.action('apply').props.disabled)
  assert.equal(h.writes.length, 1)
  await act(async () => ui.find('atlas-reset', 'focus:quick').props.onClick({ detail: 1 }))
  await ui.click('apply')
  assert.deepEqual(h.writes[1].stops, ['history', 'counts'])
  assert.deepEqual(h.get('quick').requests, { 'scenario:focus': 'run', 'topic:workspace': 'run' })
  assert.deepEqual(h.get('collapsed').requests, { 'topic:visual': 'run' })
})

test('a later topic request refreshes the restore, but a changed scene revision blocks it even after an ABA edit', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = host(t), ui = await mount(t)
  await ui.select('background')
  await ui.click('apply')
  await ui.click('confirm')
  await ui.click('restore')
  assert.match(ui.description('change', 'background:counts'), /将停用/)
  const counts = h.get('counts')
  counts.requests['topic:list'] = 'run'
  counts.revisions['topic:list'] = 1
  await act(async () => t.mock.timers.tick(1700))
  assert.equal(ui.description('change', 'background:counts'), '继续运行 · 请求启用 · 列表模块化改良计划')
  assert.ok(!ui.action('apply').props.disabled)
  counts.revisions['scenario:background'] = 3
  await act(async () => t.mock.timers.tick(1700))
  assert.ok(ui.find('error', 'stale'))
  assert.ok(ui.action('apply').props.disabled)
  assert.equal(ui.description('change', 'background:counts'), '此项已变更')
  await act(async () => ui.find('atlas-reset', 'background:counts').props.onClick({ detail: 1 }))
  await ui.click('apply')
  assert.deepEqual(h.writes[1].changes.map(change => change.leaf), ['jobs', 'activity'])
  assert.deepEqual(counts.requests, { 'scenario:background': 'run', 'topic:list': 'run' })
  assert.equal(counts.actual, 'running')
})

test('a Session withdrawal during restore needs a new stop approval even if the user keeps installation', async t => {
  const h = host(t), history = h.get('history')
  Object.assign(h.get('quick'), { actual: 'running', status: 'satisfied', requests: { 'scenario:focus': 'run' } })
  Object.assign(history, { actual: 'running', status: 'satisfied', requests: { 'topic:session': 'run', user: 'keep' },
    revisions: { 'topic:session': 1, user: 1 } })
  const ui = await mount(t)
  await act(async () => ui.find('member', 'focus:history').findByType('switch-stub' as any).props.onChange(true))
  await ui.click('apply')
  await ui.click('restore')
  assert.match(ui.description('change', 'focus:history'), /继续运行 · 请求启用 · 会话模块化改良计划/)
  delete history.requests['topic:session']
  history.revisions['topic:session'] = 2
  await ui.click('apply')
  assert.ok(ui.find('error', 'confirmation'))
  assert.deepEqual(h.writes[1].stops, [])
  assert.equal(history.actual, 'running')
  assert.equal(ui.description('change', 'focus:history'), '将停用，保留安装 · 独立保留安装')
  assert.doesNotMatch(ui.description('member', 'focus:history'), /继续运行|会话模块化改良计划/)
  await ui.click('apply')
  assert.deepEqual(h.writes[2].stops, ['history'])
  assert.equal(history.actual, 'stopped')
  assert.deepEqual(history.requests, { user: 'keep' })
})

test('same-source conflicts close the confirmation dialog and block writes even after dismissal', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const h = host(t), ui = await mount(t)
  await ui.select('focus')
  await ui.click('apply')
  h.get('counts').revisions['scenario:focus'] = 2
  await act(async () => t.mock.timers.tick(1700))
  assert.ok(ui.find('error', 'stale'))
  assert.equal(ui.action('preview').props['aria-expanded'], true)
  assert.ok(ui.find('change', 'focus:counts').findByProps({ 'data-stale': '' }))
  assert.doesNotMatch(ui.text(), /"data-action":"confirm"/)
  await ui.click('dismiss')
  assert.equal(ui.action('apply').props.disabled, true)
  await act(async () => ui.find('atlas-reset', 'focus:counts').props.onClick({ detail: 1 }))
  assert.equal(ui.checkbox('focus').indeterminate, true)
  assert.ok(!ui.action('apply').props.disabled)
  assert.match(ui.text(), /待应用/)
  await ui.click('cancel')
  assert.equal(h.writes.length, 0)
})

test('a concurrent withdrawal cannot turn a reviewed shared counter into an unapproved stop', async t => {
  const h = host(t)
  Object.assign(h.get('counts'), { actual: 'running', status: 'satisfied',
    requests: { 'scenario:focus': 'run', 'scenario:background': 'run' } })
  const ui = await mount(t)
  const toggle = ui.find('member', 'focus:counts').findByType('switch-stub' as any)
  await act(async () => toggle.props.onChange(false))
  assert.match(ui.text(), /继续运行/)
  delete h.get('counts').requests['scenario:background']
  await ui.click('apply')
  assert.ok(ui.find('error', 'confirmation'))
  assert.equal(h.get('counts').actual, 'running')
  assert.match(ui.text(), /将停用，保留安装/)
  await ui.click('apply')
  assert.equal(h.get('counts').actual, 'stopped')
})

test('an apply rejected at the host leaves the draft open and creates no restore record', async t => {
  const h = host(t), ui = await mount(t)
  await ui.select('background')
  await ui.click('apply')
  h.options.stale = true
  await ui.click('confirm')
  assert.ok(ui.find('error', 'stale'))
  assert.ok(ui.action('cancel'))
  assert.deepEqual(h.get('counts').requests, {})
  assert.doesNotMatch(ui.text(), /"data-action":"restore"/)
})

test('a partially executed batch keeps the host inverse and shows the unmet state', async t => {
  const h = host(t), ui = await mount(t)
  h.options.partial = true
  await ui.select('background')
  await ui.click('apply')
  await ui.click('confirm')
  assert.match(ui.text(), /请求已保存/)
  await ui.click('restore')
  assert.ok(ui.find('change', 'background:counts'))
  assert.equal(h.writes.length, 1)
})

test('manual stop remains visible despite an enabled request and successful submission', async t => {
  const h = host(t)
  Object.assign(h.get('counts'), { status: 'external-stop', actual: 'stopped',
    requests: { 'topic:list': 'run' }, revisions: { 'topic:list': 1 } })
  const ui = await mount(t)
  const toggle = ui.find('member', 'focus:counts').findByType('switch-stub' as any)
  await act(async () => toggle.props.onChange(true))
  assert.equal(ui.checkbox('focus').indeterminate, true)
  await ui.click('apply')
  assert.match(ui.text(), /已手动停用/)
  assert.ok(ui.find('error', 'unverified'))
  assert.equal(h.get('counts').actual, 'stopped')
  await ui.click('restore')
  assert.match(ui.description('change', 'focus:counts'), /已手动停用.*列表模块化改良计划/)
  assert.doesNotMatch(ui.description('member', 'focus:counts'), /继续运行/)
  await ui.click('apply')
  assert.deepEqual(h.get('counts').requests, { 'topic:list': 'run' })
  assert.equal(h.get('counts').actual, 'stopped')
})

test('read and installation permissions remain independent', async t => {
  const h = host(t)
  const a = await mount(t, ['pluginManager/listPlugins'])
  assert.match(a.text(), /当前会话无权/)
  const b = await mount(t, ['pluginManager/installBundle'])
  await b.select('focus')
  assert.ok(b.find('error', 'read-only'))
  assert.equal(b.action('apply').props.disabled, true)
  assert.equal(h.writes.length, 0)
})

function buildBundledSnap(
  activeOwners: string[],
  opts: {
    wideMode?: { state: 'explicit' | 'inherited'; value: 'left-sidebar' | 'fullscreen' } | { state: 'unavailable'; reason: string }
    extraItems?: StandaloneSnapshot['items']
    extraBundles?: StandaloneSnapshot['bundles']
  } = {},
): StandaloneSnapshot {
  const installInfo = bundledInstallInfo('zh')
  const bundles: StandaloneSnapshot['bundles'] = { ...opts.extraBundles }
  const items: StandaloneSnapshot['items'] = []
  for (const owner of Object.keys(BUNDLED_PACKAGE_FALLBACKS)) {
    const active = activeOwners.includes(owner)
    bundles[owner] = {
      owner, installed: active, enabled: active, rowState: active ? 'active' : 'absent',
      ...(active ? { rowId: `row-${owner}`, entryId: `entry-${owner}` } : {}),
      metaTitle: installInfo[owner].title, metaDescription: installInfo[owner].description,
    }
    for (const item of bundledFallbackItems(owner, 'zh')) {
      items.push({
        ...item,
        group: item.group ?? fallbackGroupOf(owner),
        ...(owner === '@miorin/dsh-aggressive-sidebar' && active ? { imageUrl: '/api/dsh-atlas-profile/asset?owner=x&path=atlas/a.svg' } : {}),
        source: active ? 'installed' : 'preset-fallback',
        profileSaved: owner === '@miorin/dsh-aggressive-sidebar' && opts.wideMode ? { mode: opts.wideMode } : {},
        profileWritable: owner === '@miorin/dsh-aggressive-sidebar' && active ? { mode: true } : {},
      })
    }
  }
  if (opts.extraItems) items.push(...opts.extraItems)
  return {
    version: 1, locale: 'zh', registries: { expected: 'https://registry.npmjs.org/' },
    bundles, installInfo, groups: standardGroups('zh'), collections: builtinCollections('zh'),
    presets: bundledPresets('zh'), items, problems: [],
  }
}

test('standalone profile previews offline presets, confirms installs with cancel focus, and merges shared drafts', async t => {
  const posts: unknown[] = []
  let currentSnap = buildBundledSnap([])
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') {
      assert.equal(url, `${PROFILE_ROUTE}?locale=zh`)
      return Response.json(currentSnap)
    }
    assert.equal(url, PROFILE_ROUTE)
    const cmd = JSON.parse(String(init.body))
    posts.push(cmd)
    return Response.json({
      version: 1, status: 'applied',
      outcomes: cmd.operations.map((op: { itemId: string; owner: string }) => ({ itemId: op.itemId, owner: op.owner, status: 'applied' })),
      snapshot: currentSnap,
    })
  })

  // 1. Fresh offline profile: presets show missing counts, search filters, install modal defaults focus to cancel.
  const ui = await mount(t)
  assert.match(ui.text(), /缺少 3 项/)
  await ui.search('旧标题')
  assert.ok(ui.find('preset', 'focus'))
  await ui.search('')

  const focusBox = ui.find('preset', 'focus').findByType('checkbox-stub' as any).props
  await act(async () => focusBox.onChange())
  await ui.click('apply') // Opens install review modal
  assert.match(ui.text(), /@miorin\/dsh-workspace-switcher@/)
  assert.match(ui.text(), /https:\/\/registry\.npmjs\.org\//)
  assert.equal(ui.action('cancel-install').props['data-modal-autofocus'], '')
  await ui.click('cancel-install')
  assert.equal(posts.length, 0)
  await ui.click('cancel')
  assert.equal(posts.length, 0)

  // 2. Shared draft: all 5 active -> turn off focus -> complete background -> counts disappears from pending changes!
  await ui.unmount()
  currentSnap = buildBundledSnap([
    '@miorin/dsh-workspace-switcher',
    '@miorin/dsh-session-title-history',
    '@miorin/dsh-collapsed-sidebar-status',
    '@miorin/dsh-background-jobs-sidebar',
    '@miorin/dsh-activity-hub',
    '@miorin/dsh-aggressive-sidebar',
  ])
  await ui.open()
  assert.match(ui.text(), /\/api\/dsh-atlas-profile\/asset/)
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'on')
  assert.equal(ui.find('preset', 'background').props['data-state'], 'on')

  await act(async () => ui.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  assert.equal(ui.find('preset', 'background').props['data-state'], 'partial')
  await act(async () => ui.find('preset', 'background').findByType('checkbox-stub' as any).props.onChange())
  assert.equal(ui.find('preset', 'background').props['data-state'], 'on')
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'partial')

  await ui.click('preview')
  const pendingIds = ui.values('atlas-change').sort()
  assert.deepEqual(pendingIds, [
    '@miorin/dsh-session-title-history#enabled',
    '@miorin/dsh-workspace-switcher#enabled',
  ])

  // Single-item revert removes workspace-switcher, leaving only session-title-history, then apply posts 1 op!
  await act(async () => ui.find('atlas-reset', '@miorin/dsh-workspace-switcher#enabled').props.onClick({ detail: 1 }))
  assert.deepEqual(ui.values('atlas-change'), ['@miorin/dsh-session-title-history#enabled'])
  await ui.click('apply')
  assert.equal(posts.length, 1)
  assert.equal((posts[0] as any).operations.length, 1)
  assert.equal((posts[0] as any).operations[0].itemId, '@miorin/dsh-session-title-history#enabled')
})

test('standalone layout preview reflects inherited defaults, cross-plugin drafts, search filters, and cancel restoration', async t => {
  const posts: unknown[] = []
  const layoutSwitch = (owner: string, title: string) => ({
    bundle: { owner, installed: true, enabled: false, rowState: 'disabled' as const, rowId: `row-${owner}`, entryId: `entry-${owner}`, metaTitle: title },
    item: {
      id: `${owner}#enabled`, localId: 'enabled', owner, control: 'switch' as const, title, keywords: [], group: '@miorin/dsh-atlas-profile#layout', joins: [],
      options: [{ id: 'on', label: '开启', target: { enabled: true }, requires: [], conflicts: [] }, { id: 'off', label: '关闭', target: { enabled: false }, requires: [], conflicts: [] }],
      preferences: [], scopes: { enabled: true, profile: false, device: false }, source: 'installed' as const, profileSaved: {}, profileWritable: {},
    },
  })
  const subtle = layoutSwitch('@miorin/dsh-subtle-sidebar', '启动时收起左栏')
  const skin = layoutSwitch('@miorin/dsh-claudelike-ui', 'Claude 风格 UI 皮肤')
  const hideItem: StandaloneSnapshot['items'][number] = {
    id: '@miorin/dsh-session-list-toggle#hide-list', localId: 'hide-list', owner: '@miorin/dsh-session-list-toggle',
    control: 'choice', title: '隐藏会话列表', keywords: ['常规列表'], group: '@miorin/dsh-atlas-profile#find', joins: [],
    options: [{ id: 'off', label: '关闭', target: { hidden: false }, requires: [], conflicts: [] }, { id: 'on', label: '开启', target: { hidden: true }, requires: [], conflicts: [] }],
    preferences: [{ id: 'hidden', scope: 'device', values: [false, true] }], scopes: { enabled: false, profile: false, device: true },
    source: 'installed', profileSaved: {}, profileWritable: {},
  }
  const makeSnap = (active: string[] = [], wideMode?: Parameters<typeof buildBundledSnap>[1]['wideMode']) => buildBundledSnap(active, {
    wideMode,
    extraBundles: { [subtle.bundle.owner]: subtle.bundle, [skin.bundle.owner]: skin.bundle },
    extraItems: [subtle.item, skin.item, ...(active.includes('@miorin/dsh-session-list-toggle') ? [hideItem] : [])],
  })

  let currentSnap = makeSnap()
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') return Response.json(currentSnap)
    posts.push(JSON.parse(String(init.body)))
    return Response.json({ version: 1, status: 'applied', outcomes: [], snapshot: currentSnap })
  })

  const ui = await mount(t)
  const preview = (kind: 'start' | 'open') => ui.find('atlas-preview', kind)
  const wideBtn = (opt: string) => ui.find('atlas-item', '@miorin/dsh-aggressive-sidebar#wide-layout').findByProps({ 'data-option': opt })

  // 1. Offline baseline -> wide-layout draft -> cancel restores diagram and switches together.
  assert.deepEqual(ui.values('atlas-preview'), ['start', 'open'])
  assert.equal(preview('start').props['data-mode'], 'browse')
  assert.equal(preview('open').props['data-mode'], 'split')

  await act(async () => wideBtn('full').props.onClick())
  assert.equal(preview('open').props['data-mode'], 'full')
  assert.match(preview('open').props['aria-label'], /全屏/)
  assert.equal(preview('start').props['data-mode'], 'browse')

  await act(async () => wideBtn('keep-left').props.onClick())
  assert.equal(preview('open').props['data-mode'], 'wide')

  await ui.click('cancel')
  assert.equal(preview('open').props['data-mode'], 'split')
  assert.equal(posts.length, 0)

  // 2. Cross-plugin drafts: subtle-sidebar + presets (focus / background) update diagrams live and revert cleanly.
  await act(async () => ui.find('atlas-item', '@miorin/dsh-subtle-sidebar#enabled').findByType('switch-stub' as any).props.onChange(true))
  assert.equal(preview('start').props['data-mode'], 'compact')
  await act(async () => ui.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  assert.match(preview('start').props['aria-label'], /快捷搜索/)
  assert.match(preview('start').props['aria-label'], /收起时显示会话状态计数/)

  await act(async () => ui.find('atlas-item', '@miorin/dsh-subtle-sidebar#enabled').findByType('switch-stub' as any).props.onChange(false))
  await act(async () => ui.find('preset', 'background').findByType('checkbox-stub' as any).props.onChange())
  assert.equal(preview('start').props['data-mode'], 'browse')
  assert.match(preview('start').props['aria-label'], /汇总后台任务/)

  await ui.click('cancel')
  assert.equal(preview('start').props['data-mode'], 'browse')
  assert.doesNotMatch(preview('start').props['aria-label'], /快捷搜索|汇总后台任务/)

  // 3. Search filtering hides layout preview when neither wide-layout nor subtle-sidebar matches, and restores on matching query.
  await ui.search('Claude')
  assert.ok(ui.find('group', '@miorin/dsh-atlas-profile#layout'))
  assert.deepEqual(ui.values('atlas-preview'), [])
  await ui.search('右栏')
  assert.deepEqual(ui.values('atlas-preview'), ['start', 'open'])
  await ui.search('')

  // 4. Inherited left-sidebar default & unavailable mode both render 'wide' (not 'split' or 'full'), and native draft + revert works.
  await ui.unmount()
  currentSnap = makeSnap(['@miorin/dsh-aggressive-sidebar', '@miorin/dsh-session-list-toggle'], { state: 'inherited', value: 'left-sidebar' })
  await ui.open()
  assert.equal(preview('open').props['data-mode'], 'wide')
  await act(async () => wideBtn('native').props.onClick())
  assert.equal(preview('open').props['data-mode'], 'split')
  await ui.click('preview')
  await act(async () => ui.find('atlas-reset', '@miorin/dsh-aggressive-sidebar#wide-layout').props.onClick({ detail: 1 }))
  assert.equal(preview('open').props['data-mode'], 'wide')

  // Device hide-list preference hides regular list rows in the SVG only while list plugin is enabled.
  const hideProvider = {
    version: 1,
    hidden: { read: () => ({ state: 'inherited', value: false }), write: () => {}, subscribe: () => () => {} },
  }
  await act(async () => { ui.attach('atlas:@miorin/dsh-session-list-toggle#hide-list', hideProvider) })
  const hasSessionRows = () => preview('start').findAllByProps({ transform: 'translate(0 18)' }).length > 0
  assert.equal(hasSessionRows(), true)
  await act(async () => ui.find('atlas-device', '@miorin/dsh-session-list-toggle#hide-list').findByProps({ 'data-option': 'on' }).props.onClick())
  assert.equal(hasSessionRows(), false)
  await act(async () => ui.find('atlas-item', '@miorin/dsh-session-list-toggle#enabled').findByType('switch-stub' as any).props.onChange(false))
  assert.equal(hasSessionRows(), true)
  await ui.click('cancel')

  await ui.unmount()
  currentSnap = makeSnap(['@miorin/dsh-aggressive-sidebar'], { state: 'unavailable', reason: 'mode' })
  await ui.open()
  assert.equal(preview('open').props['data-mode'], 'wide')
  assert.equal(posts.length, 0)
})

test('standalone UI renders per-item outcomes, intercepts Escape in search, preserves details toggles, disables collection switches when read-only, and handles strict registry', async t => {
  const posts: Array<Record<string, unknown>> = []
  const extraGroup = (id: string, owner: string, title: string) => ({
    bundle: { owner, installed: true, enabled: false, rowState: 'disabled' as const, rowId: `row-${owner}`, entryId: `entry-${owner}`, metaTitle: title },
    item: {
      id: `${owner}#enabled`, localId: 'enabled', owner, control: 'switch' as const, title, keywords: [], group: `@miorin/dsh-atlas-profile#${id}`, joins: [],
      options: [{ id: 'on', label: '开启', target: { enabled: true }, requires: [], conflicts: [] }, { id: 'off', label: '关闭', target: { enabled: false }, requires: [], conflicts: [] }],
      preferences: [], scopes: { enabled: true, profile: false, device: false }, source: 'installed' as const, profileSaved: {}, profileWritable: {},
    },
  })
  const inputItem = extraGroup('input', '@miorin/dsh-quick-phrases', '常用附言')
  const readItem = extraGroup('read', '@miorin/dsh-preview-file-navigation', '工作区文件')
  let strictUnavailable = true
  let nextApplyResponse: (() => unknown) | undefined
  let currentSnap: StandaloneSnapshot = {
    ...buildBundledSnap(['@miorin/dsh-approval-inbox', '@miorin/dsh-activity-hub'], {
      extraBundles: { [inputItem.bundle.owner]: inputItem.bundle, [readItem.bundle.owner]: readItem.bundle },
      extraItems: [inputItem.item, readItem.item],
    }),
    registries: { expected: 'https://registry.npmjs.org/', strictUnavailable: true },
  }
  const makeSnap = () => ({ ...currentSnap, registries: { expected: 'https://registry.npmjs.org/', ...(strictUnavailable ? { strictUnavailable: true } : {}) } })
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') return Response.json(makeSnap())
    const cmd = JSON.parse(String(init.body))
    posts.push(cmd)
    return Response.json(nextApplyResponse ? nextApplyResponse() : { version: 1, status: 'applied', outcomes: [], snapshot: makeSnap() })
  })

  // 1. Search matches 布局示意 and Escape clears non-empty search without bubbling, while empty Escape bubbles normally.
  const ui = await mount(t)
  await ui.search('布局示意')
  assert.deepEqual(ui.values('atlas-preview'), ['start', 'open'])
  let stopped = 0, prevented = 0
  const searchKey = (key: string) => act(async () => ui.find('atlas-search', '').props.onKeyDown({
    key, stopPropagation() { stopped++ }, preventDefault() { prevented++ },
  }))
  await searchKey('Escape')
  assert.equal(stopped, 1)
  assert.equal(prevented, 1)
  assert.equal(ui.find('atlas-search', '').props.value, '')
  await searchKey('Escape')
  assert.equal(stopped, 1)

  // 2. Manual <details> toggle survives re-renders & search/clear round-trip (including keeping a pending group collapsed).
  const layoutGroup = () => ui.find('group', '@miorin/dsh-atlas-profile#layout')
  const inputGroup = () => ui.find('group', '@miorin/dsh-atlas-profile#input')
  assert.equal(layoutGroup().props.open, false) // > 3 installed groups start collapsed
  await act(async () => inputGroup().props.onToggle({ currentTarget: { open: true } }))
  assert.equal(inputGroup().props.open, true)
  await act(async () => ui.find('atlas-item', inputItem.item.id).findByType('switch-stub' as any).props.onChange(true))
  assert.equal(inputGroup().props.open, true)
  // Manually collapse a group that has pending edits; it stays collapsed across re-renders and shows pending count.
  await act(async () => inputGroup().props.onToggle({ currentTarget: { open: false } }))
  assert.equal(inputGroup().props.open, false)
  await act(async () => layoutGroup().props.onToggle({ currentTarget: { open: true } }))
  assert.equal(inputGroup().props.open, false)
  assert.equal(layoutGroup().props.open, true)
  // Search opens all matching groups, and clearing search restores prior manual states.
  await ui.search('常用附言')
  assert.equal(inputGroup().props.open, true)
  await ui.search('')
  assert.equal(inputGroup().props.open, false)
  assert.equal(layoutGroup().props.open, true)
  await ui.click('cancel')

  // 3. Strict registry (P7): strictUnavailable pauses installs with warning, disables confirm, opens Plugins cleanly, zero POSTs.
  await act(async () => ui.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  await ui.click('apply')
  assert.equal(ui.action('confirm').props.disabled, false)
  const strictBox = () => ui.find('atlas-strict-option', '').findByType('checkbox-stub' as any)
  await act(async () => strictBox().props.onChange(true))
  assert.equal(ui.action('confirm').props.disabled, true)
  assert.ok(ui.find('atlas-strict-blocked', ''))
  assert.equal(posts.length, 0)
  await ui.click('open-plugins')
  assert.deepEqual(ui.opened, [undefined])
  assert.equal(ui.close.mock.callCount(), 1)
  assert.equal(posts.length, 0)
  // Draft is still preserved after returning from Plugins (P8); when strictUnavailable is false, confirming sends strictRegistry: true.
  strictUnavailable = false
  await ui.unmount()
  await ui.open()
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'on')
  await ui.click('apply')
  await act(async () => strictBox().props.onChange(true))
  assert.equal(ui.action('confirm').props.disabled, false)
  nextApplyResponse = () => ({
    version: 1, status: 'partial',
    outcomes: [
      { itemId: '@miorin/dsh-workspace-switcher#enabled', owner: '@miorin/dsh-workspace-switcher', status: 'applied' },
      { itemId: '@miorin/dsh-session-title-history#enabled', owner: '@miorin/dsh-session-title-history', status: 'installed-only', reason: 'extra-requires' },
      { itemId: '@miorin/dsh-collapsed-sidebar-status#enabled', owner: '@miorin/dsh-collapsed-sidebar-status', status: 'not-run', reason: 'dependency-failed' },
      { itemId: inputItem.item.id, owner: inputItem.bundle.owner, status: 'restart-required' },
      { itemId: readItem.item.id, owner: readItem.bundle.owner, status: 'unverified' },
    ],
    snapshot: makeSnap(),
  })
  await ui.click('confirm')
  assert.equal(posts.length, 1)
  assert.equal(posts[0].strictRegistry, true)

  // 4. Per-item outcomes render every item status and installed-only explanation; dismissing hides outcomes while keeping remaining draft & unverified lock.
  assert.deepEqual(ui.values('atlas-outcome'), [
    '@miorin/dsh-workspace-switcher#enabled',
    '@miorin/dsh-session-title-history#enabled',
    '@miorin/dsh-collapsed-sidebar-status#enabled',
    inputItem.item.id,
    readItem.item.id,
  ])
  assert.equal(ui.find('atlas-outcome', '@miorin/dsh-workspace-switcher#enabled').props['data-outcome-status'], 'applied')
  assert.equal(ui.find('atlas-outcome', '@miorin/dsh-session-title-history#enabled').props['data-outcome-status'], 'installed-only')
  assert.equal(ui.find('atlas-outcome', '@miorin/dsh-collapsed-sidebar-status#enabled').props['data-outcome-status'], 'not-run')
  assert.equal(ui.find('atlas-outcome', inputItem.item.id).props['data-outcome-status'], 'restart-required')
  assert.equal(ui.find('atlas-outcome', readItem.item.id).props['data-outcome-status'], 'unverified')
  assert.match(ui.text(), /已生效/)
  assert.match(ui.text(), /仅安装待启用/)
  assert.match(ui.text(), /已安装，请核对新声明后再启用/)
  assert.match(ui.text(), /尚未执行/)
  assert.match(ui.text(), /需要重启/)
  assert.match(ui.text(), /待核实/)
  await ui.click('dismiss')
  assert.deepEqual(ui.values('atlas-outcome'), [])
  // Unfinished items stay in pending draft after dismiss and apply remains locked while unverified.
  assert.equal(ui.action('apply').props.disabled, true)
  await ui.click('cancel')

  // 5. CompositeSummary propagates disabled in read-only mode (both Switch and MixedSwitch).
  await ui.unmount()
  const ro = await mount(t, ['pluginManager/setBundleEnabled'])
  const inboxSwitch = ro.find('collection', '@miorin/dsh-activity-hub#inbox')
    .findByProps({ className: 'ap-composite-switch' }).findByType('switch-stub' as any)
  assert.equal(inboxSwitch.props.disabled, true)
  await ro.unmount()
  // Add a second installed disabled inbox member so collection renders MixedSwitch ('some') and stays disabled in read-only mode.
  currentSnap = {
    ...currentSnap,
    bundles: {
      ...currentSnap.bundles,
      '@miorin/dsh-question-inbox': { owner: '@miorin/dsh-question-inbox', installed: true, enabled: false, rowState: 'disabled', rowId: 'row-q', entryId: 'entry-q' },
    },
    items: currentSnap.items.map(i => i.owner === '@miorin/dsh-question-inbox' ? { ...i, source: 'installed' as const } : i),
  }
  const roMixed = await mount(t, ['pluginManager/setBundleEnabled'])
  const mixedBtn = roMixed.find('collection', '@miorin/dsh-activity-hub#inbox').findByProps({ role: 'checkbox' })
  assert.equal(mixedBtn.props.disabled, true)
  await act(async () => mixedBtn.props.onClick({ detail: 0 }))
  assert.equal(roMixed.values('atlas-change').length, 0)
})
