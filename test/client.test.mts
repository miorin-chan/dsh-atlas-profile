import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { test, type TestContext } from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import {
  assertEightLocaleParity,
  createMemoryStorage,
  createTestContext,
  loadClientBundle,
} from '@miorin/dsh-plugin-test-kit'
import { parseDeclaration } from '../lib/contract.js'
import { PROFILE_ROUTE, type StandaloneSnapshot } from '../lib/planner.js'
import {
  BUNDLED_PACKAGE_FALLBACKS, builtinCollections, bundledFallbackItems, bundledInstallInfo,
  bundledPresets, fallbackGroupOf, isStandaloneOwner, isTweakOwner, standardGroups,
} from '../lib/presets.js'
import { canonicalGroup, fallbackSurfacesOf } from '../lib/surfaces.js'

const viewOwner = '@miorin/dsh-session-list-toggle'
const viewSetting = `${viewOwner}#default-view`

const globals = globalThis as Record<string, any>
globals.IS_REACT_ACT_ENVIRONMENT = true
const primitives = {
  Button: 'button', StateDot: 'span', Switch: 'switch-stub', Checkbox: 'checkbox-stub',
  Modal: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) =>
    React.createElement('dialog', {}, children, footer),
  IconCheckCircleOutlineRegular: 'svg', IconCheckOutlineRegular: 'svg', IconChevronDownOutlineRegular: 'svg', IconSearchOutlineRegular: 'svg', IconRefreshOutlineRegular: 'svg', IconChevronUpOutlineRegular: 'svg',
  IconArchiveOutlineRegular: 'svg', IconRightUpOutlineRegular: 'svg', IconCloseOutlineRegular: 'svg', IconFlatListOutlineRegular: 'svg',
}
const load = () => loadClientBundle(new URL('../client.js', import.meta.url), {
  expectedId: '@miorin/dsh-atlas-profile',
  react: React,
  jsxRuntime: jsx,
  primitives,
})
const { plugin } = load()

const viewKey = 'dsh.atlas-profile.view.v1'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

/** Profile reads the device once, when its page loads. Call this before `mount`. */
function onDevice(t: TestContext, userAgent: string, maxTouchPoints = 0) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent, platform: '', maxTouchPoints } })
  t.after(() => { previous ? Object.defineProperty(globalThis, 'navigator', previous) : delete globals.navigator })
}

/** Most tests cover all settings. Pass an empty store to start like a first visit, in the guide. */
async function mount(t: TestContext, denied: string[] = [], shell?: unknown, storage = createMemoryStorage({ [viewKey]: 'all' })) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  t.after(() => { previous ? Object.defineProperty(globalThis, 'localStorage', previous) : delete globals.localStorage })
  const close = t.mock.fn()
  const opened: Array<string | undefined> = []
  const startSession = t.mock.fn((_workspace: unknown, _draft: { prompt: string; whenDraftExists: string }) => {})
  const nav = { openBundle: (owner: string) => opened.push(owner), openList: () => opened.push(undefined) }
  const ctx = createTestContext({
    activeLocale: 'zh',
    services: {
      pluginNavigation: nav,
      uiWorkspace: { startSession },
    },
  })
  if (shell) {
    const rawSlots = Object.getPrototypeOf(ctx.slots) as typeof ctx.slots
    const baseEntriesOfSlot = rawSlots.entriesOfSlot
    rawSlots.entriesOfSlot = (name: string) => (name === 'sidebar.settings' ? [shell] : baseEntriesOfSlot(name))
  }
  const attach = (name: string, service: unknown) => {
    ctx.setService(name, service)
    return () => {
      if (ctx.get(name) === service) ctx.removeService(name)
    }
  }
  plugin.apply(ctx)
  assert.equal(ctx.slots.size, 3)
  for (const name of ['settings.section', 'settings.section.icon', 'shell.overlay']) {
    assert.equal(ctx.slots.require(name).options.id, 'atlas-profile')
  }
  let renderer: ReactTestRenderer
  const unmount = async () => act(async () => renderer.unmount())
  async function render(leave: () => void = close) {
    let copy: ReactTestRenderer
    await act(async () => {
      copy = create(React.createElement(ctx.slots.require('settings.section').component, {
        close: leave,
        useRemoteAccess: (name: string) => !denied.includes(name),
        t: ctx.locale.bind('dsh-atlas-profile.panel'),
      }))
    })
    return copy!
  }
  async function open(leave?: () => void) { renderer = await render(leave) }
  // Universe can show the same section while Settings is open. Returns how to close that second copy.
  async function openCopy() {
    const copy = await render()
    return () => act(async () => copy.unmount())
  }
  t.after(async () => {
    await unmount()
    await ctx.dispose()
    ctx.assertClean()
  })
  await open()
  // Only the first appearance waits for `client.panel.js`.
  await act(async () => { await settle() })
  const texts = ctx.locale.getNamespace('dsh-atlas-profile.panel')!
  assertEightLocaleParity(texts)
  // The name of the page shows before its dictionaries load, so the entry repeats it.
  assert.deepEqual(
    ctx.locale.getNamespace('dsh-atlas-profile'),
    Object.fromEntries(Object.entries(texts).map(([locale, { nav }]) => [locale, { nav }])),
  )
  const find = (attribute: string, value: string) => renderer.root.findByProps({ [`data-${attribute}`]: value })
  const action = (value: string) => find('action', value)
  const click = (value: string) => act(async () => { await action(value).props.onClick({ detail: 1 }) })
  const text = () => JSON.stringify(renderer.toJSON())
  const values = (key: string) => renderer.root.findAll(node => typeof node.type === 'string' && node.props[`data-${key}`] !== undefined)
    .map(node => node.props[`data-${key}`])
  const search = (value: string) => act(async () => find('atlas-search', '').props.onChange({ currentTarget: { value } }))
  const step = (id: string) => act(async () => find('atlas-step', id).props.onClick())
  const show = (view: 'guide' | 'all') => act(async () => find('atlas-view', view).props.onClick())
  return { open, openCopy, close, opened, startSession, attach, unmount, find, action, click, text, values, search, step, show, slots: ctx.slots }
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

test('the browser files leave the bundled preset data to the Host', async () => {
  const sources = (await Promise.all(['client.js.map', 'client.panel.js.map'].map(async file => (
    JSON.parse(await readFile(new URL(`../${file}`, import.meta.url), 'utf8')) as { sources: string[] }
  )))).flatMap(map => map.sources)
  assert.ok(sources.includes('src/lib/contract.ts'), 'the source map names the modules esbuild inlines')
  assert.deepEqual(sources.filter(name => /\/(?:presets|catalog-data)\.ts$/.test(name)), [])
})

test('the page loads when Settings first shows it', async () => {
  const { size } = await stat(new URL('../client.js', import.meta.url))
  assert.ok(size < 16 * 1024, `client.js should hold only the entry (<16 KiB), got ${size} bytes`)
  const { plugin, loadedChunks } = load()
  const ctx = createTestContext()
  plugin.apply(ctx)
  let overlay: ReactTestRenderer
  await act(async () => { overlay = create(React.createElement(ctx.slots.require('shell.overlay').component)) })
  await act(async () => { await settle() })
  assert.equal(overlay!.toJSON(), null)
  assert.deepEqual(loadedChunks, [], 'neither the startup nor the idle overlay needs the page')

  const props = { close() {}, useRemoteAccess: () => false, t: ctx.locale.bind('dsh-atlas-profile.panel') }
  let page: ReactTestRenderer
  await act(async () => { page = create(React.createElement(ctx.slots.require('settings.section').component, props)) })
  await act(async () => { await settle() })
  assert.deepEqual(loadedChunks, ['client.panel.js'])
  assert.ok(page!.root.findByProps({ 'data-atlas-profile': '' }))
  await act(async () => {
    page.unmount()
    overlay.unmount()
  })
  await ctx.dispose()
  ctx.assertClean()
})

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
  assert.doesNotMatch(ui.text(), /在万物中查看/)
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
    assert.doesNotMatch(ui.text(), /在万物中查看/)
  }
})

test('denied read access skips discovery reads and keeps read and install permissions independent', async t => {
  const posts: unknown[] = []
  const snap = buildBundledSnap([])
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') posts.push(init.body)
    return Response.json(snap)
  })
  for (const denied of [['pluginManager/listBundles'], ['pluginManager/listPlugins']]) {
    const ui = await mount(t, denied)
    assert.match(ui.text(), /当前会话无权/)
    const refresh = t.mock.fn(async () => {})
    await act(async () => {
      ui.attach('atlasUniverse', {
        refresh, getSnapshot() {}, subscribe() { return () => {} }, open() {},
        suggestions: () => ideas, openDiscovery() {},
      })
    })
    assert.equal(refresh.mock.callCount(), 0)
    assert.doesNotMatch(ui.text(), /万物/)
    await ui.unmount()
  }
  const noInstall = await mount(t, ['pluginManager/installBundle'])
  await act(async () => noInstall.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  assert.match(noInstall.text(), /所选功能中有只读项/)
  assert.equal(noInstall.action('apply').props.disabled, true)
  assert.equal(posts.length, 0)
})

test('mixed collection switch follows the clicked half, keyboard keys and suppresses drag clicks', async t => {
  const snap = buildBundledSnap(
    ['@miorin/dsh-activity-hub#surface', '@miorin/dsh-activity-hub#approval'],
    { uncautioned: true },
  )
  t.mock.method(globalThis, 'fetch', async () => Response.json(snap))
  const ui = await mount(t)
  const summary = () => ui.find('collection', '@miorin/dsh-activity-hub#inbox').findByProps({ className: 'ap-composite-switch' })
  const mixed = () => summary().findByProps({ role: 'checkbox' }).props
  const checked = () => summary().findByType('switch-stub' as any).props.checked
  const toggleQuestion = (next: boolean) => act(async () => {
    ui.find('atlas-item', '@miorin/dsh-activity-hub#question').findByType('switch-stub' as any).props.onChange(next)
  })
  const currentTarget = { getBoundingClientRect: () => ({ left: 100, width: 52 }) }
  const click = (clientX: number) => act(async () => mixed().onClick({ currentTarget, clientX, detail: 1, timeStamp: 110 }))
  const capture = (detail = 1, timeStamp = 110) => {
    let prevented = false, stopped = false
    summary().parent!.props.onClickCapture({
      detail, timeStamp,
      preventDefault() { prevented = true }, stopPropagation() { stopped = true },
    })
    assert.equal(prevented, stopped)
    return stopped
  }
  const drag = (delta: number) => act(async () => {
    summary().parent!.props.onPointerDownCapture()
    mixed().onPointerDown({ currentTarget, pointerId: 1, clientX: 126, button: 0 })
    mixed().onPointerMove({ pointerId: 1, clientX: 126 + delta })
    mixed().onPointerUp({ pointerId: 1, clientX: 126 + delta, timeStamp: 100 })
  })

  assert.equal(mixed()['aria-checked'], 'mixed')
  await click(125)
  assert.equal(checked(), false)
  await toggleQuestion(true)
  assert.equal(mixed()['aria-checked'], 'mixed')
  await click(126)
  assert.equal(checked(), true)
  await toggleQuestion(false)
  await drag(-5)
  assert.equal(capture(), true)
  assert.equal(mixed()['aria-checked'], 'mixed')
  await drag(-6)
  assert.equal(checked(), false)
  assert.equal(capture(0), false, 'keyboard activation is independent of drag clicks')
  assert.equal(capture(), true, 'a touch click can hit the new native switch')
  assert.equal(capture(), false, 'only one trailing click is suppressed')
  await toggleQuestion(true)
  await drag(6)
  assert.equal(checked(), true)
  summary().parent!.props.onPointerDownCapture()
  assert.equal(capture(), false, 'a new press must work immediately')
  await toggleQuestion(false)
  await act(async () => mixed().onKeyDown({ key: 'Home', preventDefault() {} }))
  assert.equal(checked(), false)
  await toggleQuestion(true)
  assert.equal(mixed().autoFocus, false)
  await act(async () => summary().props.onFocus())
  await act(async () => mixed().onKeyDown({ key: 'End', preventDefault() {} }))
  assert.equal(checked(), true)
  assert.equal(summary().findByType('switch-stub' as any).props.autoFocus, true, 'the native switch takes over focus')
  await toggleQuestion(false)
  assert.equal(mixed().autoFocus, true, 'and hands it back')
  await act(async () => summary().props.onBlur())
  await toggleQuestion(true)
  assert.equal(summary().findByType('switch-stub' as any).props.autoFocus, false)
})

test('the settings section loads under a desktop transport object without fetch', async t => {
  const prev = globals.__DSH_TRANSPORT__
  globals.__DSH_TRANSPORT__ = { ownHost: true, streamBaseUrl: 'http://127.0.0.1:1/' }
  t.after(() => {
    if (prev === undefined) delete globals.__DSH_TRANSPORT__
    else globals.__DSH_TRANSPORT__ = prev
  })
  const snap = buildBundledSnap([])
  t.mock.method(globalThis, 'fetch', async () => Response.json(snap))
  const ui = await mount(t)
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  assert.match(ui.text(), /找回会话/)
  assert.doesNotMatch(ui.text(), /无法读取/)
  await act(async () => ui.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'on')
})

function mockPreviewInstalls(cmd: { owners: string[] }, snap: StandaloneSnapshot) {
  return {
    version: 1, status: 'ready', ticket: 'test-ticket',
    packages: cmd.owners.map(owner => ({
      owner,
      status: snap.bundles[owner]?.installed ? 'already-installed' : 'ready',
      version: '0.1.0',
      ...(snap.registries.expected ? { registry: snap.registries.expected } : {}),
    })),
  }
}

function buildBundledSnap(
  activeOwners: string[],
  opts: {
    /** Drops what the plugins ask users to know, for tests about shared switches and guide steps that would otherwise stay empty. */
    uncautioned?: boolean
    wideMode?: { state: 'explicit' | 'inherited'; value: 'left-sidebar' | 'fullscreen' } | { state: 'unavailable'; reason: string }
    extraItems?: StandaloneSnapshot['items']
    extraBundles?: StandaloneSnapshot['bundles']
  } = {},
): StandaloneSnapshot {
  const installInfo = bundledInstallInfo('zh')
  const bundles: StandaloneSnapshot['bundles'] = {}
  const itemsById = new Map<string, StandaloneSnapshot['items'][number]>()
  for (const owner of Object.keys(BUNDLED_PACKAGE_FALLBACKS)) {
    const fallbackItems = bundledFallbackItems(owner, 'zh')
    const hasPerItem = activeOwners.some(key => key.startsWith(`${owner}#`))
    const ownerActive = activeOwners.includes(owner)
    const active = ownerActive || hasPerItem
    const installed = active || Boolean(opts.extraBundles?.[owner]?.installed)
    bundles[owner] = {
      owner, installed: active, enabled: active, rowState: active ? 'active' : 'absent',
      ...(active ? { rowId: `row-${owner}`, entryId: `entry-${owner}` } : {}),
      metaTitle: installInfo[owner].title, metaDescription: installInfo[owner].description,
    }
    for (const item of fallbackItems) {
      const itemRowState = item.row !== undefined
        ? (active ? (hasPerItem ? (activeOwners.includes(item.id) ? 'active' : 'disabled') : 'active') : 'absent')
        : undefined
      itemsById.set(item.id, {
        ...item,
        group: canonicalGroup(item.group ?? fallbackGroupOf(owner), owner),
        surface: item.surface ?? fallbackSurfacesOf(owner),
        ...(item.row !== undefined ? { rowState: itemRowState, ...(itemRowState !== 'absent' ? { rowId: `row-${item.id}` } : {}) } : {}),
        ...(isTweakOwner(owner) ? { tweak: true } : {}),
        ...(isStandaloneOwner(owner) ? { standalone: true } : {}),
        ...(owner === '@miorin/dsh-aggressive-sidebar' && active ? { imageUrl: '/api/dsh-atlas-profile/asset?owner=x&path=atlas/a.svg' } : {}),
        source: installed ? 'installed' : 'preset-fallback',
        profileSaved: owner === '@miorin/dsh-aggressive-sidebar' && opts.wideMode ? { mode: opts.wideMode } : {},
        profileWritable: owner === '@miorin/dsh-aggressive-sidebar' && active ? { mode: true } : {},
      })
    }
  }
  if (opts.uncautioned) for (const [id, { cautions: _, ...item }] of itemsById) itemsById.set(id, item)
  if (opts.extraBundles) Object.assign(bundles, opts.extraBundles)
  if (opts.extraItems) for (const item of opts.extraItems) itemsById.set(item.id, item)
  return {
    version: 1, locale: 'zh', registries: { expected: 'https://registry.npmjs.org/' },
    bundles, installInfo, groups: standardGroups('zh'), collections: builtinCollections('zh'),
    presets: bundledPresets('zh'), items: [...itemsById.values()], problems: [],
  }
}

test('the install review shows one Universe workflow badge for a plugin shared by two presets', async t => {
  const snap = buildBundledSnap([])
  const owner = '@miorin/dsh-archived-session-viewer'
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (!init?.body) return Response.json(snap)
    const command = JSON.parse(String(init.body))
    assert.equal(command.action, 'preview-installs')
    return Response.json(mockPreviewInstalls(command, snap))
  })
  const ui = await mount(t)
  let detach: () => void
  await act(async () => {
    detach = ui.attach('atlasUniverse', {
      refresh: async () => {}, getSnapshot: () => undefined, subscribe: () => () => {}, open() {},
      workflowBadge(name: string, title: string) {
        return name === owner ? React.createElement('button', { 'data-notice': title }) : null
      },
    })
  })
  for (const id of ['archive', 'focus']) {
    await act(async () => ui.find('preset', id).findByType('checkbox-stub' as any).props.onChange())
  }
  assert.deepEqual(ui.values('notice'), [], 'settings, presets and their pending changes have no package badges')
  await ui.click('apply')
  assert.deepEqual(ui.values('notice'), [snap.installInfo[owner].title])
  await act(async () => detach())
  assert.deepEqual(ui.values('notice'), [])
  await ui.click('cancel-install')
  assert.ok(ui.values('atlas-change').includes(`${owner}#enabled`))
})

test('standalone profile previews offline presets, confirms installs with cancel focus, and merges shared drafts', async t => {
  const applyPosts: Array<{ operations: Array<{ itemId: string; owner: string }>; ticket?: string }> = []
  const previewPosts: Array<{ owners: string[] }> = []
  let currentSnap = buildBundledSnap([])
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') {
      assert.equal(url, `${PROFILE_ROUTE}?locale=zh`)
      return Response.json(currentSnap)
    }
    assert.equal(url, PROFILE_ROUTE)
    const cmd = JSON.parse(String(init.body))
    if (cmd.action === 'preview-installs') {
      previewPosts.push(cmd)
      return Response.json(mockPreviewInstalls(cmd, currentSnap))
    }
    applyPosts.push(cmd)
    return Response.json({
      version: 1, status: 'applied',
      outcomes: cmd.operations.map((op: { itemId: string; owner: string }) => ({ itemId: op.itemId, owner: op.owner, status: 'applied' })),
      snapshot: currentSnap,
    })
  })

  // 1. Fresh offline profile: presets show incremental install counts, search filters, install modal inspects versions and defaults focus to cancel.
  const ui = await mount(t)
  assert.match(ui.text(), /将安装 3 个插件/)
  await ui.search('旧标题')
  assert.ok(ui.find('preset', 'focus'))
  await ui.search('')
  assert.equal(previewPosts.length, 0)

  const focusBox = ui.find('preset', 'focus').findByType('checkbox-stub' as any).props
  await act(async () => focusBox.onChange())
  assert.equal(previewPosts.length, 0)
  await ui.click('apply') // Opens install review modal and inspects live versions
  assert.equal(previewPosts.length, 1)
  assert.match(ui.text(), /@miorin\/dsh-workspace-switcher@/)
  assert.match(ui.text(), /https:\/\/registry\.npmjs\.org\//)
  assert.equal(ui.action('cancel-install').props['data-modal-autofocus'], '')
  await ui.click('cancel-install')
  assert.equal(applyPosts.length, 0)
  await ui.click('cancel')
  assert.equal(applyPosts.length, 0)

  // 2. Shared draft: all 5 active -> turn off focus -> complete projects -> the switcher disappears from pending changes!
  await ui.unmount()
  currentSnap = buildBundledSnap([
    '@miorin/dsh-workspace-switcher',
    '@miorin/dsh-session-title-history',
    '@miorin/dsh-archived-session-viewer',
    '@miorin/dsh-workspace-title-badge',
    '@miorin/dsh-session-workspace-label',
    '@miorin/dsh-aggressive-sidebar',
  ])
  await ui.open()
  assert.match(ui.text(), /\/api\/dsh-atlas-profile\/asset/)
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'on')
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'on')

  await act(async () => ui.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'partial')
  await act(async () => ui.find('preset', 'projects').findByType('checkbox-stub' as any).props.onChange())
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'on')
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'partial')

  await ui.click('preview')
  const pendingIds = ui.values('atlas-change').sort()
  assert.deepEqual(pendingIds, [
    '@miorin/dsh-archived-session-viewer#enabled',
    '@miorin/dsh-session-title-history#enabled',
  ])

  // Single-item revert removes archived-session-viewer, leaving only session-title-history, then apply posts 1 op!
  await act(async () => ui.find('atlas-reset', '@miorin/dsh-archived-session-viewer#enabled').props.onClick({ detail: 1 }))
  assert.deepEqual(ui.values('atlas-change'), ['@miorin/dsh-session-title-history#enabled'])
  await ui.click('apply')
  assert.equal(applyPosts.length, 1)
  assert.equal(applyPosts[0].operations.length, 1)
  assert.equal(applyPosts[0].operations[0].itemId, '@miorin/dsh-session-title-history#enabled')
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
  await act(async () => ui.find('preset', 'background').findByType('checkbox-stub' as any).props.onChange())
  assert.match(preview('start').props['aria-label'], /收起时显示会话状态计数/)

  await act(async () => ui.find('atlas-item', '@miorin/dsh-subtle-sidebar#enabled').findByType('switch-stub' as any).props.onChange(false))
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

test('standalone UI renders per-item outcomes, intercepts Escape in search, preserves details toggles, disables collection switches when read-only, and shows honest install source', async t => {
  const posts: Array<Record<string, unknown>> = []
  const extraGroup = (id: string, owner: string, title: string) => ({
    bundle: { owner, installed: true, enabled: false, rowState: 'disabled' as const, rowId: `row-${owner}`, entryId: `entry-${owner}`, metaTitle: title },
    item: {
      id: `${owner}#enabled`, localId: 'enabled', owner, control: 'switch' as const, title, keywords: [], group: `@miorin/dsh-atlas-profile#${id}`, joins: [],
      options: [{ id: 'on', label: '开启', target: { enabled: true }, requires: [], conflicts: [] }, { id: 'off', label: '关闭', target: { enabled: false }, requires: [], conflicts: [] }],
      preferences: [], scopes: { enabled: true, profile: false, device: false }, source: 'installed' as const, profileSaved: {}, profileWritable: {},
    },
  })
  const inputItem = extraGroup('writing', '@community/custom-input', '自定义输入扩展')
  const readItem = extraGroup('workspace', '@community/custom-read', '自定义阅读扩展')
  const findItem = extraGroup('sessions', '@community/custom-find', '自定义查找扩展')
  const layoutItem = extraGroup('layout', '@community/custom-layout', '自定义外观扩展')
  let nextApplyResponse: ((cmd: { operations: Array<{ itemId: string; owner: string }> }) => unknown) | undefined
  let currentSnap: StandaloneSnapshot = {
    ...buildBundledSnap(['@miorin/dsh-activity-hub'], {
      uncautioned: true,
      extraBundles: {
        [inputItem.bundle.owner]: inputItem.bundle, [readItem.bundle.owner]: readItem.bundle,
        [findItem.bundle.owner]: findItem.bundle, [layoutItem.bundle.owner]: layoutItem.bundle,
      },
      extraItems: [inputItem.item, readItem.item, findItem.item, layoutItem.item],
    }),
    registries: { expected: 'https://registry.npmjs.org/' },
  }
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') return Response.json(currentSnap)
    const cmd = JSON.parse(String(init.body))
    if (cmd.action === 'preview-installs') return Response.json(mockPreviewInstalls(cmd, currentSnap))
    posts.push(cmd)
    return Response.json(nextApplyResponse ? nextApplyResponse(cmd) : { version: 1, status: 'applied', outcomes: [], snapshot: currentSnap })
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
  const inputGroup = () => ui.find('group', '@miorin/dsh-atlas-profile#writing')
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
  await ui.search('自定义输入扩展')
  assert.equal(inputGroup().props.open, true)
  await ui.search('')
  assert.equal(inputGroup().props.open, false)
  assert.equal(layoutGroup().props.open, true)
  await ui.click('cancel')

  // 3. Install modal shows honest expected source without strict-registry checkbox; cancelling preserves draft across reopening,
  // and reopening locks Apply while the fresh snapshot is still in flight.
  await act(async () => ui.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  await ui.click('apply')
  assert.match(ui.text(), /预计来源：https:\/\/registry\.npmjs\.org\//)
  assert.equal(ui.action('confirm').props.disabled, undefined)
  assert.equal(posts.length, 0)
  await ui.click('cancel-install')
  assert.equal(posts.length, 0)
  await ui.unmount()
  let releaseRefresh!: () => void
  const origFetch = globalThis.fetch
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') await new Promise<void>(r => { releaseRefresh = r })
    return origFetch(url, init)
  })
  await ui.open()
  assert.equal(ui.action('apply').props.disabled, true)
  await act(async () => { releaseRefresh() })
  assert.equal(ui.action('apply').props.disabled, undefined)
  t.mock.method(globalThis, 'fetch', origFetch)
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'on')
  await ui.click('apply')
  const scripted: Record<string, { status: string; outcomes: Array<{ itemId: string; owner: string; status: string; reason?: string; detail?: string }> }> = {
    '@miorin/dsh-workspace-switcher#enabled': {
      status: 'applied',
      outcomes: [{ itemId: '@miorin/dsh-workspace-switcher#enabled', owner: '@miorin/dsh-workspace-switcher', status: 'applied' }],
    },
    '@miorin/dsh-session-title-history#enabled': {
      status: 'partial',
      outcomes: [{ itemId: '@miorin/dsh-session-title-history#enabled', owner: '@miorin/dsh-session-title-history', status: 'installed-only', reason: 'extra-requires' }],
    },
    '@miorin/dsh-archived-session-viewer#enabled': {
      status: 'unverified',
      outcomes: [
        { itemId: '@miorin/dsh-archived-session-viewer#enabled', owner: '@miorin/dsh-archived-session-viewer', status: 'not-run', reason: 'dependency-failed' },
        { itemId: inputItem.item.id, owner: inputItem.bundle.owner, status: 'restart-required' },
        { itemId: readItem.item.id, owner: readItem.bundle.owner, status: 'unverified', detail: 'provider timed out at /api/dsh-atlas-profile' },
      ],
    },
  }
  nextApplyResponse = cmd => ({ version: 1, ...scripted[cmd.operations[0].itemId], snapshot: currentSnap })
  await ui.click('confirm')
  assert.equal(posts.length, 3)

  // 4. Per-item outcomes render every item status and installed-only explanation; dismissing hides outcomes while keeping remaining draft & unverified lock.
  assert.deepEqual(ui.values('atlas-outcome'), [
    '@miorin/dsh-workspace-switcher#enabled',
    '@miorin/dsh-session-title-history#enabled',
    '@miorin/dsh-archived-session-viewer#enabled',
    inputItem.item.id,
    readItem.item.id,
  ])
  assert.equal(ui.find('atlas-outcome', '@miorin/dsh-workspace-switcher#enabled').props['data-outcome-status'], 'applied')
  assert.equal(ui.find('atlas-outcome', '@miorin/dsh-session-title-history#enabled').props['data-outcome-status'], 'installed-only')
  assert.equal(ui.find('atlas-outcome', '@miorin/dsh-archived-session-viewer#enabled').props['data-outcome-status'], 'not-run')
  assert.equal(ui.find('atlas-outcome', inputItem.item.id).props['data-outcome-status'], 'restart-required')
  assert.equal(ui.find('atlas-outcome', readItem.item.id).props['data-outcome-status'], 'unverified')
  assert.match(ui.text(), /已生效/)
  assert.match(ui.text(), /仅安装待启用/)
  assert.match(ui.text(), /已安装，请核对新声明后再启用/)
  assert.match(ui.text(), /尚未执行/)
  assert.match(ui.text(), /需要重启/)
  assert.match(ui.text(), /待核实/)
  assert.equal(ui.find('atlas-outcome-detail', readItem.item.id).children.join(''), 'provider timed out at /api/dsh-atlas-profile')
  assert.deepEqual(ui.values('atlas-outcome-detail'), [
    '@miorin/dsh-archived-session-viewer#enabled',
    readItem.item.id,
  ])
  await ui.click('dismiss')
  assert.deepEqual(ui.values('atlas-outcome'), [])
  // Unfinished items stay in pending draft after dismiss and apply remains locked while unverified.
  assert.equal(ui.action('apply').props.disabled, true)
  await ui.click('cancel')

  // 5. CompositeSummary propagates disabled in read-only mode (both Switch and KnobTriSwitch).
  await ui.unmount()
  const ro = await mount(t, ['pluginManager/setBundleEnabled'])
  const inboxSwitch = ro.find('collection', '@miorin/dsh-activity-hub#inbox')
    .findByProps({ className: 'ap-composite-switch' }).findByType('switch-stub' as any)
  assert.equal(inboxSwitch.props.disabled, true)
  await ro.unmount()
  // Flip one installed inbox subplugin row to disabled so collection renders KnobTriSwitch ('some') and stays disabled in read-only mode.
  currentSnap = {
    ...currentSnap,
    items: currentSnap.items.map(i => i.id === '@miorin/dsh-activity-hub#question' ? { ...i, rowState: 'disabled' as const } : i),
  }
  const roMixed = await mount(t, ['pluginManager/setBundleEnabled'])
  const mixedBtn = roMixed.find('collection', '@miorin/dsh-activity-hub#inbox').findByProps({ role: 'checkbox' })
  assert.equal(mixedBtn.props.disabled, true)
  await act(async () => mixedBtn.props.onClick({ detail: 0 }))
  assert.equal(roMixed.values('atlas-change').length, 0)
})

const shellWith = (create: () => unknown) => ({ options: {}, store: { create } })
const link = (ui: Awaited<ReturnType<typeof mount>>) => {
  const [to, ...others] = ui.values('atlas-profile-escape')
  assert.deepEqual(others, [])
  return { to, follow: () => act(async () => ui.find('atlas-profile-escape', to).props.onClick()) }
}

test('the heading link leads to Universe from Settings and to the plugin list without it', async t => {
  const h = deviceHost(t, true), ui = await mount(t)
  assert.equal(link(ui).to, 'pluginList')
  assert.match(ui.text(), /打开插件管理/)
  await link(ui).follow()
  assert.deepEqual(ui.opened, [undefined])
  assert.equal(ui.close.mock.callCount(), 1)

  const order: string[] = []
  ui.close.mock.mockImplementation(() => { order.push('close') })
  let detach!: () => void
  await act(async () => { detach = ui.attach('atlasUniverse', { ...h.service, openHome: () => order.push('universe'), embeds: () => false }) })
  assert.match(ui.text(), /打开万物/)
  await link(ui).follow()
  assert.deepEqual(order, ['close', 'universe'], 'Settings closes before the page behind it changes')
  assert.deepEqual(ui.opened, [undefined])

  await act(async () => detach())
  assert.equal(link(ui).to, 'pluginList')
  await act(async () => { ui.attach('atlasUniverse', h.service) })
  assert.equal(link(ui).to, 'pluginList', 'a Universe that cannot be opened is not offered')
})

test('the change behind the heading link is animated once, and runs plainly when motion is unwelcome', async t => {
  const h = deviceHost(t, true), ui = await mount(t), order: string[] = []
  await act(async () => { ui.attach('atlasUniverse', { ...h.service, openHome: () => order.push('universe'), embeds: () => false }) })
  let still = false
  const styles: unknown[] = [], updates: (() => Promise<void>)[] = [], entrance = t.mock.fn(), endless = t.mock.fn()
  const animation = (endTime: number, finish: () => void) => ({ effect: { getComputedTiming: () => ({ endTime }) }, finish })
  let animations: unknown[] = []
  const previous = { document: globals.document, matchMedia: globals.matchMedia }
  t.after(() => Object.assign(globals, previous))
  let finish!: () => void
  globals.matchMedia = () => ({ matches: still })
  globals.document = {
    head: { append: (style: unknown) => styles.push(style) },
    createElement: () => ({ remove() { styles.splice(styles.indexOf(this), 1) } }),
    querySelectorAll: () => [], getAnimations: () => animations,
    startViewTransition(update: () => Promise<void>) {
      updates.push(update)
      return { ready: Promise.reject(new Error('skipped')), finished: new Promise<void>(resolve => { finish = resolve }) }
    },
  }
  await link(ui).follow()
  assert.deepEqual([order, updates.length, styles.length], [[], 1, 1], 'the old view is captured first')
  await link(ui).follow()
  assert.deepEqual([order.splice(0), updates.length], [['universe'], 1], 'a second request does not restart it')
  const update = updates[0]!()
  animations = [animation(200, entrance), animation(Infinity, endless)]
  await update
  assert.deepEqual(order.splice(0), ['universe'])
  assert.deepEqual([entrance.mock.callCount(), endless.mock.callCount()], [1, 0])
  finish()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(styles.length, 0)

  still = true
  await link(ui).follow()
  assert.deepEqual([order.splice(0), updates.length], [['universe'], 1])
  still = false
  await link(ui).follow()
  assert.equal(updates.length, 2, 'the next request is animated again')
  finish()
  await new Promise(resolve => setImmediate(resolve))
})

test('the copy inside Universe leads to its own Settings page and leaves other surroundings alone', async t => {
  const h = deviceHost(t, true), sections: string[] = [], stay = t.mock.fn()
  const instance = { actions: { openSection: (id: string) => { sections.push(id) } } }
  const ui = await mount(t, [], shellWith(() => instance))
  const openHome = t.mock.fn()
  await act(async () => { ui.attach('atlasUniverse', { ...h.service, openHome, embeds: (close: unknown) => close === stay }) })
  assert.equal(link(ui).to, 'openUniverse')
  await ui.unmount()
  await ui.open(stay)
  assert.match(ui.text(), /在设置中打开/)
  await link(ui).follow()
  assert.deepEqual(sections, ['atlas-profile'])
  assert.deepEqual(ui.opened, [])
  assert.equal(stay.mock.callCount() + openHome.mock.callCount() + ui.close.mock.callCount(), 0)
})

test('beside a linked list every entry leads there, and a package leads back to each of its entries in turn', async t => {
  onDevice(t, MAC)
  t.mock.method(globalThis, 'fetch', async () => Response.json(buildBundledSnap([viewOwner])))
  const stay = () => {}, listeners = new Set<() => void>(), locate = t.mock.fn()
  let linked = false, show: ((owner: string, turn: number) => unknown) | undefined
  const universe = {
    refresh: async () => {}, getSnapshot: () => undefined, open() {}, openHome() {}, embeds: (close: unknown) => close === stay,
    subscribe(notify: () => void) { listeners.add(notify); return () => { listeners.delete(notify) } },
    linked: () => linked, locate,
    follow(next: typeof show) { show = next; return () => { show = undefined } },
  }
  const link = (on: boolean) => act(async () => { linked = on; for (const notify of [...listeners]) notify() })
  const ask = async (owner: string, turn: number) => {
    let place: unknown
    await act(async () => { place = show!(owner, turn) })
    return place as { title: string; index: number; total: number } | undefined
  }

  // Settings shows its own copy. It neither answers the list nor covers its rows.
  const ui = await mount(t, [], undefined, createMemoryStorage())
  let detach: () => void
  await act(async () => { detach = ui.attach('atlasUniverse', universe) })
  await link(true)
  assert.equal(show, undefined)
  assert.deepEqual(ui.values('atlas-locate'), [])
  await ui.unmount()
  await link(false)
  await ui.open(stay)
  assert.ok(show)
  assert.deepEqual(ui.values('atlas-locate'), [], 'rows keep their own clicks until the mode is on')

  await link(true)
  // Inside Universe side-by-side mode, the Guide tab is never shown — always All settings.
  assert.deepEqual(ui.values('atlas-guide'), [])
  assert.deepEqual(ui.values('atlas-view'), [])
  const cover = ui.find('atlas-locate', 'projects')
  assert.equal(cover.props['aria-label'], '在列表中定位「切换项目」')
  await act(async () => cover.props.onClick())
  assert.deepEqual(locate.mock.calls.at(-1)!.arguments, ['projects',
    ['@miorin/dsh-workspace-switcher', '@miorin/dsh-workspace-title-badge', '@miorin/dsh-session-workspace-label']])
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'off', 'the preset itself is left alone')

  // A search hides other entries; locating clears the search and cycles through every entry.
  const own = await ask(viewOwner, 0)
  assert.deepEqual([own!.index, ui.values('atlas-guide')], [0, []])
  await ui.search('zzz')
  assert.ok(!ui.values('atlas-item').length)
  const places = [own, await ask(viewOwner, 1), await ask(viewOwner, 2), await ask(viewOwner, 3)]
  assert.equal(ui.find('atlas-search', '').props.value, '')
  assert.deepEqual(places.map(place => [place!.index, place!.total]), [[0, 4], [1, 4], [2, 4], [3, 4]])
  assert.equal(places[3]!.title, '精简会话列表', 'presets come after the settings of the package')
  assert.deepEqual(await ask(viewOwner, 4), own, 'the turns start over')
  assert.equal(await ask('@test/unknown', 0), undefined)
  assert.equal(await ask('@miorin/dsh-mobile-utilities', 0), undefined, 'incompatible platform plugin stays hidden on Mac')
  assert.equal((await ask('@miorin/dsh-macos-window-projection', 0))?.total, 1)

  await act(async () => ui.find('atlas-locate', viewSetting).props.onClick())
  assert.deepEqual(locate.mock.calls.at(-1)!.arguments, [viewSetting, [viewOwner]])
  assert.deepEqual(new Set(ui.values('atlas-locate')), new Set([...ui.values('atlas-item'), ...ui.values('preset')]))
  await act(async () => detach())
  assert.equal(show, undefined)
  assert.deepEqual(ui.values('atlas-locate'), [])

  // An earlier Universe offers no such mode.
  const { follow: _, ...earlier } = universe
  await act(async () => { ui.attach('atlasUniverse', earlier) })
  assert.deepEqual(ui.values('atlas-locate'), [])
})

test('inside Universe a setting unfolds its plugin in the list, and opens the details everywhere else', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(buildBundledSnap([viewOwner])))
  const stay = t.mock.fn(), asked: string[] = []
  let answer: () => unknown = () => true
  const universe = { refresh: async () => {}, getSnapshot: () => undefined, subscribe: () => () => {}, open() {}, openHome() {},
    embeds: (close: unknown) => close === stay, unfold(name: string) { asked.push(name); return answer() } }
  const ui = await mount(t)
  let detach: () => void
  await act(async () => { detach = ui.attach('atlasUniverse', universe) })
  const button = () => ui.find('atlas-item', viewSetting).findByProps({ 'data-atlas-profile-detail': viewOwner, size: 'sm' }).props
  const follow = () => act(async () => button().onClick())
  assert.match(button()['aria-label'], /^前往插件详情 · /)
  await follow()
  assert.deepEqual([asked, ui.opened.splice(0), ui.close.mock.callCount()], [[], [viewOwner], 1], 'Settings leads to the details')
  await ui.unmount()

  await ui.open(stay)
  assert.match(button()['aria-label'], /^在列表中展开 · /)
  assert.equal(button().title, button()['aria-label'])
  await follow()
  assert.deepEqual([asked.splice(0), ui.opened, stay.mock.callCount()], [[viewOwner], [], 0])
  for (const refuse of [() => false, () => undefined, () => { throw new Error('gone') }]) {
    answer = refuse
    await follow()
    assert.deepEqual([asked.splice(0), ui.opened.splice(0)], [[viewOwner], [viewOwner]])
  }

  // An earlier Universe embeds the page as well, but cannot unfold.
  await act(async () => detach())
  const { unfold: _, ...earlier } = universe
  await act(async () => { ui.attach('atlasUniverse', earlier) })
  assert.match(button()['aria-label'], /^前往插件详情 · /)
  await follow()
  assert.deepEqual([asked, ui.opened], [[], [viewOwner]])
})

test('an unfamiliar settings shell falls back to the package page of Profile', async t => {
  const h = deviceHost(t, true), stay = () => {}
  const broken: Record<string, unknown> = {
    'no shell': undefined,
    'no store': { options: {} },
    'renamed action': shellWith(() => ({ actions: {} })),
    'separate instances': shellWith(() => ({ actions: { openSection: () => {} } })),
    'throwing store': shellWith(() => { throw new Error('changed') }),
  }
  for (const [name, shell] of Object.entries(broken)) {
    const ui = await mount(t, [], shell)
    await act(async () => { ui.attach('atlasUniverse', { ...h.service, openHome() {}, embeds: () => true }) })
    await ui.unmount()
    await ui.open(stay)
    await link(ui).follow()
    assert.deepEqual(ui.opened, ['@miorin/dsh-atlas-profile'], name)
  }
})

test('the guide asks one question at a time, only drafts until review, and steps aside once finished', async t => {
  const posts: Array<{ operations: Array<{ itemId: string }> }> = []
  let activeOwners = ['@miorin/dsh-activity-hub']
  let currentSnap = buildBundledSnap(activeOwners)
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') return Response.json(currentSnap)
    const cmd = JSON.parse(String(init.body))
    if (cmd.action === 'preview-installs') return Response.json(mockPreviewInstalls(cmd, currentSnap))
    posts.push(cmd)
    activeOwners = [...new Set([...activeOwners, ...cmd.operations.map((op: { owner: string }) => op.owner)])]
    currentSnap = buildBundledSnap(activeOwners)
    return Response.json({
      version: 1, status: 'applied', snapshot: currentSnap,
      outcomes: cmd.operations.map((op: { itemId: string; owner: string }) => ({ itemId: op.itemId, owner: op.owner, status: 'applied' })),
    })
  })
  const storage = createMemoryStorage()
  const ui = await mount(t, [], undefined, storage)
  const pick = (id: string) => act(async () => ui.find('preset', id).findByType('checkbox-stub' as any).props.onChange())

  // A first visit starts on the welcome card with zero jump links, zero Universe banner, and 3 clear paths.
  assert.deepEqual(ui.values('atlas-guide'), ['welcome'])
  assert.deepEqual(ui.values('atlas-profile-escape'), [])
  assert.deepEqual(ui.values('atlas-companion-banner'), [])
  assert.ok(ui.find('atlas-quick-select', ''))
  assert.equal(storage.length, 0)

  // Start the guide -> Question 1 (projects), with explicit negative answer card & fixed Next button.
  await act(async () => ui.find('atlas-guide-start', '').props.onClick())
  assert.deepEqual(ui.values('atlas-guide'), ['projects'])
  assert.deepEqual(ui.values('preset'), ['projects'])
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'off')
  assert.ok(ui.find('atlas-step-none', 'projects'))
  assert.match(ui.text(), /将安装 3 个插件/)
  assert.match(ui.text(), /下一步/)
  assert.match(ui.text(), /跳过此题/)

  // Answering "Not needed" when nothing is active marks declined without writing to draft.
  await act(async () => ui.find('atlas-step-none', 'projects').props.onClick())
  assert.equal(ui.find('atlas-step-none', 'projects').props['aria-pressed'], true)
  assert.equal(posts.length, 0)

  await pick('projects')
  assert.equal(ui.find('atlas-step-none', 'projects').props['aria-pressed'], false)
  assert.ok(ui.values('action').includes('review'))
  await ui.click('next')
  assert.deepEqual(ui.values('preset'), ['background', 'changes', 'reading'])
  // Activity hub already runs, so one of the choices is partly on without a draft of its own.
  assert.equal(ui.find('preset', 'background').props['data-state'], 'partial')

  // Both views edit one draft. Coming back resumes the same step.
  await ui.show('all')
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'on')
  assert.deepEqual(ui.values('atlas-guide'), [])
  assert.equal(storage.getItem(viewKey), 'all')
  await ui.show('guide')
  assert.deepEqual(ui.values('atlas-guide'), ['waiting'])

  await ui.step('wrap-up')
  assert.deepEqual(ui.values('preset'), ['archive', 'focus', 'continue'])
  await ui.click('back')
  assert.deepEqual(ui.values('atlas-guide'), ['writing'])

  // Reopening Settings stands at the same step with the same draft.
  await ui.unmount()
  await ui.open()
  assert.deepEqual(ui.values('atlas-guide'), ['writing'])
  assert.ok(ui.values('action').includes('review'))

  // Review step expands every change directly in the page body without unfolding the bar.
  await ui.click('review')
  assert.deepEqual(ui.values('atlas-guide'), ['review'])
  assert.deepEqual(ui.values('atlas-review-change').sort(), [
    '@miorin/dsh-session-workspace-label#enabled', '@miorin/dsh-workspace-switcher#enabled', '@miorin/dsh-workspace-title-badge#enabled',
  ])
  assert.equal(posts.length, 0)
  await ui.click('apply')
  assert.equal(posts.length, 0)
  await ui.click('confirm')
  assert.equal(posts.length, 3)
  assert.deepEqual(posts.map(p => p.operations.length), [1, 1, 1])

  // Applying transitions to the Done screen with "Take me there" and "Put previous settings back in draft".
  assert.deepEqual(ui.values('atlas-guide'), ['done'])
  assert.match(ui.text(), /配好了/)
  assert.ok(ui.find('atlas-tour-all', ''))
  assert.ok(ui.find('atlas-restore-previous', ''))

  // Clicking "Put previous settings back in draft" stages previous values into draft on Review without writing!
  await act(async () => ui.find('atlas-restore-previous', '').props.onClick())
  assert.deepEqual(ui.values('atlas-guide'), ['review'])
  assert.equal(posts.length, 3)
  assert.equal(ui.values('atlas-review-change').length, 3)
  await ui.click('cancel')
  await ui.click('finish')
  assert.deepEqual(ui.values('atlas-guide'), [])
  assert.ok(ui.find('atlas-search', ''))
  await ui.show('guide')
  assert.deepEqual(ui.values('atlas-guide'), ['welcome'])
})

test('settings notifications refresh visible saved views and preserve conflicting drafts across remounts', async t => {
  const snap = buildBundledSnap([viewOwner])
  const view = snap.items.find(i => i.id === viewSetting)!
  view.profileSaved.view = { state: 'explicit', value: 'attention' }
  view.profileWritable.view = true
  let reads = 0
  t.mock.method(globalThis, 'fetch', async () => { reads++; return Response.json(snap) })
  const ui = await mount(t)
  const notify = new Set<(ns: string) => void>()
  const remote = { $on(event: string, fn: (ns: string) => void) {
    assert.equal(event, 'settings/document-updated')
    notify.add(fn)
    return () => notify.delete(fn)
  } }
  const publish = (ns: string) => act(async () => { for (const fn of notify) fn(ns) })
  const detach = ui.attach('remote', remote)
  assert.equal(notify.size, 1)
  const applied = t.mock.fn()
  ui.attach(`atlas:${viewSetting}`, { version: 1, view: { applied } })
  const entry = () => ui.find('atlas-item', viewSetting).findByProps({ className: 'ap-wide' }).props
  const before = reads
  await publish('other-settings')
  assert.equal(reads, before)
  await act(async () => ui.find('atlas-item', viewSetting).findByProps({ 'data-option': 'all' }).props.onClick())
  view.profileSaved.view = { state: 'explicit', value: 'collapsed' }
  await publish('dsh-session-list-toggle')
  assert.equal(entry()['data-value'], 'collapsed')
  assert.equal(entry()['data-draft'], 'all')
  assert.equal(entry()['data-error'], 'stale')
  assert.equal(ui.action('apply').props.disabled, true)
  assert.equal(applied.mock.callCount(), 0)
  detach()
  assert.equal(notify.size, 0)
  ui.attach('remote', remote)
  assert.equal(notify.size, 1)
  const afterRemount = reads
  await publish('dsh-watched-sessions')
  assert.equal(reads, afterRemount + 1)
  await ui.unmount()
  const closed = reads
  await publish('dsh-watched-sessions')
  assert.equal(reads, closed)
})

test('only a confirmed profile view change switches the page that applied it', async t => {
  const snap = buildBundledSnap([viewOwner])
  const view = snap.items.find(i => i.id === viewSetting)!
  view.profileSaved.view = { state: 'inherited', value: 'attention' }
  view.profileWritable.view = true
  let status: 'applied' | 'stale' | 'skipped' = 'stale'
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return Response.json(snap)
    const { operations } = JSON.parse(String(init.body))
    assert.deepEqual(operations.map((op: any) => op.target), [{ view: 'collapsed' }])
    if (status !== 'stale') view.profileSaved.view = { state: 'explicit', value: 'collapsed' }
    return Response.json({ version: 1, status: status === 'stale' ? 'stale' : 'applied', snapshot: snap,
      outcomes: [{ owner: viewOwner, itemId: viewSetting, status }] })
  })
  const ui = await mount(t), applied: string[] = []
  const detach = ui.attach(`atlas:${viewSetting}`, { version: 1, view: { applied: (value: string) => applied.push(value) } })
  const choose = () => act(async () => ui.find('atlas-item', viewSetting).findByProps({ 'data-option': 'collapsed' }).props.onClick())
  await choose()
  await ui.click('apply')
  assert.deepEqual(applied, [])
  await ui.click('cancel')
  status = 'skipped'
  await choose()
  await ui.click('apply')
  assert.deepEqual(applied, [])
  view.profileSaved.view = { state: 'inherited', value: 'attention' }
  await ui.unmount()
  await ui.open()
  status = 'applied'
  await choose()
  assert.deepEqual(applied, [])
  await ui.click('apply')
  assert.deepEqual(applied, ['collapsed'])
  assert.match(ui.text(), /已保存到配置档/)

  // A local viewer can fail after the write. Keep the saved result and show the local failure.
  detach()
  ui.attach(`atlas:${viewSetting}`, { version: 1, view: { applied() { throw Error('Sidebar unavailable') } } })
  view.profileSaved.view = { state: 'inherited', value: 'attention' }
  await ui.unmount()
  await ui.open()
  await choose()
  await ui.click('apply')
  assert.equal(ui.find('atlas-outcome', viewSetting).props['data-outcome-status'], 'applied')
  assert.match(ui.text(), /已保存，但未能切换本页视图/)
  assert.equal(ui.find('atlas-outcome-detail', viewSetting).props.children, 'Sidebar unavailable')
})

test('the guide offers preferences only while their plugin runs, and leads to plugins that need their own setup', async t => {
  let currentSnap = buildBundledSnap([], { uncautioned: true })
  t.mock.method(globalThis, 'fetch', async () => Response.json(currentSnap))
  const ui = await mount(t, [], undefined, createMemoryStorage())
  const listView = '@miorin/dsh-session-list-toggle#default-view', wide = '@miorin/dsh-aggressive-sidebar#wide-layout'

  await act(async () => ui.find('atlas-guide-start', '').props.onClick())
  await ui.step('window')
  assert.deepEqual(ui.values('atlas-item'), [wide])
  assert.deepEqual(ui.values('atlas-preview'), ['start', 'open'])
  // Away from a phone, the guide keeps its phone preset to itself.
  assert.deepEqual(ui.values('preset'), ['session-list'])
  await act(async () => ui.find('option', 'keep-left').props.onClick())
  assert.equal(ui.find('atlas-preview', 'open').props['data-mode'], 'wide')
  await ui.step('review')
  assert.deepEqual(ui.values('atlas-more'), [])
  await ui.click('cancel')
  assert.match(ui.text(), /还没有要做的更改/)

  await ui.unmount()
  const voice = '@miorin/dsh-qwen3-asr'
  currentSnap = buildBundledSnap(['@miorin/dsh-session-list-toggle'], {
    uncautioned: true,
    extraBundles: { [voice]: { owner: voice, installed: true, enabled: false, rowState: 'disabled', metaTitle: '语音输入（Qwen3-ASR）' } },
  })
  await ui.open()
  await ui.step('window')
  assert.deepEqual(ui.values('atlas-item'), [wide, listView])
  await ui.step('review')
  await ui.click('more')
  assert.deepEqual(ui.values('atlas-guide'), [])
  assert.equal(ui.find('group', '@miorin/dsh-atlas-profile#voice').props.open, true)
})

test('the guide leaves out a step with nothing to choose, and a visit resumes at the next one', async t => {
  onDevice(t, IPHONE, 5)
  const snap = buildBundledSnap([])
  let presets = snap.presets
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...snap, presets }))
  const ui = await mount(t, [], undefined, createMemoryStorage())
  assert.match(ui.text(), /6 个问题，约一分钟/)
  await act(async () => ui.find('atlas-guide-start', '').props.onClick())
  assert.deepEqual(ui.values('atlas-step'), ['projects', 'waiting', 'writing', 'wrap-up', 'agents', 'window', 'boost-sidebar', 'review'])
  await ui.step('waiting')
  assert.deepEqual(ui.values('atlas-guide'), ['waiting'])

  // After an update the page can load the new client while the host still runs the previous version.
  await ui.unmount()
  presets = snap.presets.filter(p => !['background', 'changes', 'reading'].includes(p.id))
  await ui.open()
  assert.deepEqual(ui.values('atlas-step'), ['projects', 'writing', 'wrap-up', 'agents', 'window', 'boost-sidebar', 'review'])
  assert.deepEqual(ui.values('atlas-guide'), ['writing'])
  await ui.click('back')
  assert.deepEqual(ui.values('atlas-guide'), ['projects'])
  await ui.click('next')
  assert.deepEqual(ui.values('atlas-guide'), ['writing'])
})

test('the guide ends by introducing every plugin that changes habits, with none of them chosen', async t => {
  onDevice(t, MAC)
  const trial = '@x/dsh-trial', keys = '@miorin/dsh-close-shortcuts', pin = '@miorin/dsh-auto-pin-session'
  const snap = buildBundledSnap([], {
    extraBundles: { [trial]: { owner: trial, installed: true, enabled: false, rowState: 'disabled', rowId: 'row-trial', entryId: 'entry-trial' } },
    extraItems: [{
      id: `${trial}#enabled`, localId: 'enabled', owner: trial, control: 'switch', title: '试验插件', keywords: [], group: '@miorin/dsh-atlas-profile#layout',
      cautions: [{ kind: 'experimental' }], joins: [],
      options: [{ id: 'on', label: '开启', target: { enabled: true }, requires: [], conflicts: [] }, { id: 'off', label: '关闭', target: { enabled: false }, requires: [], conflicts: [] }],
      preferences: [], scopes: { enabled: true, profile: false, device: false }, source: 'installed', profileSaved: {}, profileWritable: {},
    }],
  })
  t.mock.method(globalThis, 'fetch', async () => Response.json(snap))
  const ui = await mount(t, [], undefined, createMemoryStorage())
  assert.match(ui.text(), /6 个问题[\s\S]*改变默认操作的功能/)
  await act(async () => ui.find('atlas-guide-start', '').props.onClick())
  assert.deepEqual(ui.values('atlas-step'), ['projects', 'waiting', 'writing', 'wrap-up', 'agents', 'window', 'boost-sidebar', 'review'])

  // Three pages share one place in the stepper. Each plugin stands on one of them, with its notice.
  const watched = '@miorin/dsh-watched-sessions', skin = '@miorin/dsh-claudelike-ui', motion = '@miorin/dsh-reduce-motion'
  const cards = () => ui.values('atlas-boost').map(owner => {
    const card = ui.find('atlas-boost', owner)
    assert.equal(card.findAllByProps({ className: 'ap-caution' }).length, 1, owner)
    assert.equal(card.props['data-on'], undefined, owner)
    return owner
  })
  await ui.step('boost-sidebar')
  assert.match(ui.text(), /侧栏换种默认方式？/)
  const first = cards()
  assert.ok(first.includes(watched))
  await ui.click('next')
  assert.deepEqual(ui.values('atlas-guide'), ['boost-window'])
  assert.equal(ui.find('atlas-step', 'boost-sidebar').props['aria-current'], 'step')
  const second = cards()
  await ui.click('next')
  assert.deepEqual(ui.values('atlas-guide'), ['boost-appearance'])
  assert.equal(ui.find('atlas-step', 'boost-sidebar').props['aria-current'], 'step')
  const third = cards()
  assert.deepEqual(third.sort(), [skin, motion].sort())
  const expected = snap.items.filter(i => i.owner !== trial && i.cautions && (!i.platforms || i.platforms.includes('macos'))).map(i => i.owner)
  assert.deepEqual([...first, ...second, ...third].sort(), [...new Set(expected)].sort())
  assert.ok(first.includes(pin) && second.includes(keys))
  assert.ok(!ui.values('action').includes('review'), 'nothing is drafted')

  // A choice is drafted, counted under the shared step, and taken back by the negative answer.
  await ui.click('back')
  assert.deepEqual(ui.values('atlas-guide'), ['boost-window'])
  await act(async () => ui.find('atlas-boost', keys).findByType('switch-stub' as any).props.onChange(true))
  assert.equal(ui.find('atlas-boost', keys).props['data-on'], '')
  assert.match(JSON.stringify(ui.find('atlas-step', 'boost-sidebar').findByType('small').props.children), /1/)
  await act(async () => ui.find('atlas-step-none', 'boost-window').props.onClick())
  assert.equal(ui.find('atlas-boost', keys).props['data-on'], undefined)
  assert.ok(!ui.values('action').includes('review'))

  // Enabling watched sessions unlocks its default view inline, and declining clears both.
  await ui.click('back')
  assert.deepEqual(ui.values('atlas-guide'), ['boost-sidebar'])
  const watchedCard = () => ui.find('atlas-boost', watched)
  assert.deepEqual(watchedCard().findAll(n => typeof n.type === 'string' && n.props['data-atlas-item']).map(n => n.props['data-atlas-item']), [`${watched}#enabled`])
  await act(async () => watchedCard().findByType('switch-stub' as any).props.onChange(true))
  assert.deepEqual(watchedCard().findAll(n => typeof n.type === 'string' && n.props['data-atlas-item']).map(n => n.props['data-atlas-item']), [`${watched}#enabled`, `${watched}#default-view`])
  assert.equal(watchedCard().findAllByProps({ className: 'ap-caution' }).length, 1, 'one notice for the package')
  await act(async () => watchedCard().findByProps({ 'data-option': 'attention' }).props.onClick())
  assert.ok(ui.values('action').includes('review'))
  await act(async () => ui.find('atlas-step-none', 'boost-sidebar').props.onClick())
  assert.equal(watchedCard().props['data-on'], undefined)
  assert.ok(!ui.values('action').includes('review'), 'declining clears both the switch and the profile preference')

  // Skipping from the first page passes the second and third ones too.
  await ui.click('skip')
  assert.deepEqual(ui.values('atlas-guide'), ['review'])
})

test('tips draft a prompt without sending it, point at known plugins and stay plain text otherwise', async t => {
  t.mock.method(Math, 'random', () => 0)
  const mention = '@miorin/dsh-session-mention', rewind = '@miorin/dsh-session-rewind'
  const known: StandaloneSnapshot['items'][number] = {
    id: `${mention}#enabled`, localId: 'enabled', owner: mention, control: 'switch', title: '引用到新对话', keywords: [], group: '@miorin/dsh-atlas-profile#continue', joins: [],
    options: [{ id: 'on', label: '开启', target: { enabled: true }, requires: [], conflicts: [] }, { id: 'off', label: '关闭', target: { enabled: false }, requires: [], conflicts: [] }],
    preferences: [], scopes: { enabled: true, profile: false, device: false }, source: 'installed', profileSaved: {}, profileWritable: {},
  }
  const snap = buildBundledSnap([], {
    uncautioned: true,
    extraBundles: { [mention]: { owner: mention, installed: true, enabled: false, rowState: 'disabled', rowId: 'row-mention', entryId: 'entry-mention' } }, extraItems: [known],
  })
  t.mock.method(globalThis, 'fetch', async () => Response.json(snap))
  const ui = await mount(t)

  // The draft of settings survives leaving for a new session.
  await act(async () => ui.find('preset', 'focus').findByType('checkbox-stub' as any).props.onChange())
  assert.deepEqual(ui.values('atlas-tip'), ['archive'])
  await ui.click('tip')
  assert.equal(ui.close.mock.callCount(), 1)
  assert.equal(ui.startSession.mock.callCount(), 1)
  const [workspace, draft] = ui.startSession.mock.calls[0].arguments
  assert.equal(workspace, undefined)
  assert.equal(draft.whenDraftExists, 'append')
  assert.match(draft.prompt, /AGENTS\.md.*我确认后再写入/)
  assert.equal(ui.find('preset', 'focus').props['data-state'], 'on')
  await ui.click('cancel')

  await ui.click('next-tip')
  assert.deepEqual(ui.values('atlas-tip'), ['repeat'])
  await ui.click('next-tip')
  assert.deepEqual(ui.values('atlas-tip'), ['topic'])
  await ui.click('tip')
  assert.equal(ui.find('atlas-search', '').props.value, '引用到新对话')
  assert.deepEqual(ui.values('atlas-item'), [`${mention}#enabled`])

  // Bundled tweaks (like dsh-session-rewind) now link directly into All settings even without Universe.
  await ui.click('next-tip')
  assert.deepEqual(ui.values('atlas-tip'), ['rephrase'])
  assert.ok(ui.values('action').includes('tip'))
  // Advance to the note tip (dsh-sideby-note), which is now bundled directly in Profile.
  await ui.click('next-tip') // done
  await ui.click('next-tip') // unread
  await ui.click('next-tip') // note
  assert.deepEqual(ui.values('atlas-tip'), ['note'])
  assert.ok(ui.values('action').includes('tip'))
  await ui.click('tip')
  assert.equal(ui.find('atlas-search', '').props.value, '边记部')
  assert.deepEqual(ui.values('atlas-item'), ['@miorin/dsh-sideby-note#enabled'])
  await ui.search('')

  // The guide does not repeat a choice that is already on the page, and never jumps to Universe.
  await ui.show('guide')
  await act(async () => ui.find('atlas-guide-start', '').props.onClick())
  await ui.step('waiting')
  assert.deepEqual(ui.values('atlas-tip'), ['done'])
  assert.ok(!ui.values('action').includes('tip'))
  await ui.step('writing')
  assert.deepEqual(ui.values('atlas-tip'), ['note'])
  assert.ok(!ui.values('action').includes('tip'), 'sideby-note is already on the writing step')
  await ui.step('projects')
  await ui.click('tip')
  assert.deepEqual(ui.values('atlas-guide'), [])
  assert.equal(ui.find('atlas-search', '').props.value, '引用到新对话')
})

test('Universe banner stays out of guide, is dismissible in All settings, and hides once installed', async t => {
  const universe = '@miorin/dsh-atlas-universe'
  const baseSnap = buildBundledSnap([])
  const installedSnap = buildBundledSnap([], {
    extraBundles: { [universe]: { owner: universe, installed: true, enabled: true, rowState: 'active', version: '0.1.0', rowId: 'row-uv', entryId: 'entry-uv' } },
  })
  const disabledSnap = buildBundledSnap([], {
    extraBundles: { [universe]: { owner: universe, installed: true, enabled: false, rowState: 'disabled', version: '0.1.0', rowId: 'row-uv', entryId: 'entry-uv' } },
  })

  const posts: unknown[] = []
  let snap = baseSnap
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init?: { method?: string; body?: string }) => {
    if (init?.method !== 'POST') return Response.json(snap)
    const body = JSON.parse(init.body!)
    posts.push(body)
    if (body.action === 'preview-universe') {
      return Response.json({
        version: 1, status: 'ready', ticket: 't-1', owner: universe, packageVersion: '0.1.0',
        registry: 'https://registry.npmjs.org/',
      })
    }
    if (body.action === 'install-universe') {
      assert.equal(body.ticket, 't-1')
      snap = installedSnap
      return Response.json({ version: 1, status: 'applied', snapshot: installedSnap })
    }
    throw new Error(`Unexpected POST ${JSON.stringify(body)}`)
  })

  // Guide stays clean: no Universe banner and no jump link. Switching to All settings reveals the banner.
  const storage = createMemoryStorage()
  const ui = await mount(t, [], undefined, storage)
  assert.deepEqual(ui.values('atlas-companion-banner'), [])
  await ui.show('all')
  assert.deepEqual(ui.values('atlas-companion-banner'), ['universe'])
  assert.match(ui.text(), /万物模块化改良计划.*插件管理器/)
  assert.equal(posts.length, 0)

  // Selecting a preset writes a draft; installing Universe must preserve that draft.
  await act(async () => ui.find('preset', 'projects').findByType('checkbox-stub' as any).props.onChange())
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'on')

  await act(async () => { ui.find('atlas-companion-install', 'universe').props.onClick() })
  assert.equal(posts.length, 1)
  assert.match(ui.text(), /0\.1\.0/)
  assert.match(ui.text(), /https:\/\/registry\.npmjs\.org\//)
  await ui.click('confirm-universe')
  assert.equal(posts.length, 2)
  assert.match(ui.text(), /万物已安装并启用/)
  // Banner disappears immediately once snapshot reports Universe installed, while modal stays for completion.
  assert.deepEqual(ui.values('atlas-companion-banner'), [])
  // Pending draft in Profile survived Universe installation.
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'on')

  // Once the Universe service attaches, the completion dialog offers a one-click jump to Universe.
  const openHome = t.mock.fn()
  await act(async () => { ui.attach('atlasUniverse', {
    refresh: async () => {}, getSnapshot: () => ({ members: [] }), subscribe: () => () => {}, open: () => {},
    openHome, embeds: () => false,
  }) })
  await ui.click('open-universe')
  assert.equal(openHome.mock.callCount(), 1)
  assert.equal(ui.close.mock.callCount(), 1)

  // Dismissing the banner remembers locally and collapses it into a quiet footer line.
  await ui.unmount()
  snap = baseSnap
  const dismissStore = createMemoryStorage({ [viewKey]: 'all' })
  const uiDismiss = await mount(t, [], undefined, dismissStore)
  assert.deepEqual(uiDismiss.values('atlas-companion-banner'), ['universe'])
  await uiDismiss.click('dismiss-universe-banner')
  assert.deepEqual(uiDismiss.values('atlas-companion-banner'), [])
  assert.deepEqual(uiDismiss.values('atlas-companion-quiet'), ['universe'])
  assert.equal(dismissStore.getItem('dsh.atlas-profile.dismiss-universe.v1'), '1')
  await uiDismiss.unmount()

  // Installed but disabled Universe must not show the install banner.
  snap = disabledSnap
  const ui2 = await mount(t)
  assert.deepEqual(ui2.values('atlas-companion-banner'), [])

  // Read-only session disables the install button on the banner.
  await ui2.unmount()
  snap = baseSnap
  const ui3 = await mount(t, ['pluginManager/installBundle'])
  assert.deepEqual(ui3.values('atlas-companion-banner'), ['universe'])
  assert.equal(ui3.find('atlas-companion-install', 'universe').props.disabled, true)
})

test('unified purpose groups, location and tweaks-only filters, guide quick-common, and install preview retry', async t => {
  onDevice(t, MAC)
  let failPreview = true
  const currentSnap = buildBundledSnap([], { uncautioned: true })
  t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
    if (!init?.method || init.method === 'GET') return Response.json(currentSnap)
    const cmd = JSON.parse(String(init.body))
    if (cmd.action === 'preview-installs') {
      if (failPreview) {
        return Response.json({
          version: 1, status: 'partial',
          packages: cmd.owners.map((owner: string, idx: number) => idx === 0
            ? { owner, status: 'unavailable', reason: 'not-found' }
            : { owner, status: 'ready', version: '0.1.0', registry: 'https://registry.npmjs.org/' }),
        })
      }
      return Response.json(mockPreviewInstalls(cmd, currentSnap))
    }
    return Response.json({ version: 1, status: 'applied', outcomes: [], snapshot: currentSnap })
  })

  // 1. Fresh guide welcome: quick-common stages presets and jumps to review. Choosing the list preset unlocks list-view on step 4.
  const ui = await mount(t, [], undefined, createMemoryStorage())
  assert.deepEqual(ui.values('atlas-guide'), ['welcome'])
  await act(async () => { ui.find('atlas-quick-select', '').props.onClick() })
  assert.deepEqual(ui.values('atlas-guide'), ['review'])
  await ui.step('window')
  assert.deepEqual(ui.values('atlas-item'), ['@miorin/dsh-aggressive-sidebar#wide-layout'])
  await act(async () => ui.find('preset', 'session-list').findByType('checkbox-stub' as any).props.onChange())
  assert.deepEqual(ui.values('atlas-item'), [
    '@miorin/dsh-aggressive-sidebar#wide-layout',
    '@miorin/dsh-session-list-toggle#default-view',
  ])
  const listViewButtons = ui.find('atlas-item', '@miorin/dsh-session-list-toggle#default-view')
    .findAll(n => n.type === 'button' && n.props['data-option'] !== undefined)
  assert.equal(listViewButtons.every(b => b.props.disabled === false), true)
  await act(async () => listViewButtons[0].props.onClick())
  assert.match(ui.text(), /插件启用后将一并应用此偏好/)

  // 2. All settings uses unified 9 purpose groups (including Voice and text processing) with location & tweaks-only filters.
  await ui.show('all')
  await ui.click('cancel')
  assert.equal(ui.values('group').length, 9)
  const itemIds = ui.values('atlas-item')
  assert.equal(new Set(itemIds).size, itemIds.length)

  // Group tri-state switch in Voice skips standalone tools (qwen3-asr, dictation-refine) and toggles only non-standalone items.
  const voiceGroupSwitch = ui.find('group', '@miorin/dsh-atlas-profile#voice').findByType('summary').findByType('switch-stub' as any)
  await act(async () => voiceGroupSwitch.props.onChange(true))
  assert.deepEqual(ui.values('atlas-change').sort(), ['@miorin/dsh-desktop-input#enabled', '@miorin/dsh-draft-glossary#enabled'])
  await act(async () => voiceGroupSwitch.props.onChange(false))
  assert.deepEqual(ui.values('atlas-change'), [])

  // Tweaks-only pill hides presets and shows only lightweight tweaks.
  await act(async () => ui.find('atlas-filter-tweaks', '').props.onClick())
  assert.deepEqual(ui.values('atlas-presets'), [])
  assert.ok(ui.values('atlas-item').includes('@miorin/dsh-plugin-search#enabled'))
  assert.ok(!ui.values('atlas-item').includes('@miorin/dsh-session-title-history#enabled'))
  await act(async () => ui.find('atlas-filter-tweaks', '').props.onClick())

  // Surface map filter narrows items to the selected region, and closes on Escape (stopping propagation) or outside click.
  const prevDoc = globalThis.document
  const docListeners = new Map<string, Set<(e: any) => void>>()
  ;(globalThis as any).document = {
    addEventListener(type: string, fn: any) { (docListeners.get(type) ?? docListeners.set(type, new Set()).get(type)!).add(fn) },
    removeEventListener(type: string, fn: any) { docListeners.get(type)?.delete(fn) },
  }
  t.after(() => { (globalThis as any).document = prevDoc })
  await act(async () => ui.find('atlas-filter-surface', '').props.onClick())
  assert.ok(ui.find('atlas-surface-popover', ''))
  let prevented = false, stopped = false
  await act(async () => {
    for (const fn of docListeners.get('keydown') ?? []) {
      fn({ key: 'Escape', preventDefault() { prevented = true }, stopPropagation() { stopped = true } })
    }
  })
  assert.equal(prevented, true, 'Escape prevents default')
  assert.equal(stopped, true, 'Escape stops propagation so Settings modal stays open')
  assert.deepEqual(ui.values('atlas-surface-popover'), [])

  await act(async () => ui.find('atlas-filter-surface', '').props.onClick())
  assert.ok(ui.find('atlas-surface-popover', ''))
  await act(async () => {
    for (const fn of docListeners.get('mousedown') ?? []) fn({ target: {} })
  })
  assert.deepEqual(ui.values('atlas-surface-popover'), [], 'outside mousedown dismisses popover')

  await act(async () => ui.find('atlas-filter-surface', '').props.onClick())
  await act(async () => ui.find('map-region', 'sidebar-list').props.onClick())
  assert.ok(ui.values('atlas-item').includes('@miorin/dsh-session-title-history#enabled'))
  assert.ok(!ui.values('atlas-item').includes('@miorin/dsh-plugin-search#enabled'))

  // Places that the map cannot draw are chosen beside it, and a second choice clears the filter.
  await act(async () => ui.find('atlas-filter-surface', '').props.onClick())
  await act(async () => ui.find('surface-choice', 'pages').props.onClick())
  assert.ok(ui.values('atlas-item').includes('@miorin/dsh-plugin-search#enabled'))
  assert.ok(!ui.values('atlas-item').includes('@miorin/dsh-session-title-history#enabled'))
  await act(async () => ui.find('atlas-filter-surface', '').props.onClick())
  await act(async () => ui.find('surface-choice', 'pages').props.onClick())

  // Group selection includes the shared client and all three utility rows.
  const pluginGroupSwitch = ui.find('group', '@miorin/dsh-atlas-profile#plugins').findByType('summary').findByType('switch-stub' as any)
  await act(async () => pluginGroupSwitch.props.onChange(true))
  assert.deepEqual(ui.values('atlas-change').sort(), [
    '@miorin/dsh-plugin-search#enabled', '@miorin/dsh-plugin-security-audit#enabled',
    ...['entry', 'panel-toggle', 'surface', 'tab-order'].map(id => `@miorin/dsh-plugin-utilities#${id}`),
  ])

  // 3. Install modal shows unavailable package error and succeeds after retry without closing.
  await ui.click('apply')
  assert.match(ui.text(), /未找到兼容版本/)
  assert.ok(ui.action('retry-install'))
  failPreview = false
  await ui.click('retry-install')
  assert.ok(ui.action('confirm'))
  await ui.click('cancel-install')
})

test('platform-specific settings only show on matching devices and fold into purpose groups directly', async t => {
  onDevice(t, MAC)
  const mac = '@miorin/dsh-macos-window-projection', notes = '@x/dsh-mobile-notes', tray = '@x/dsh-tray'
  const phoneItems = ['surface', 'full-sidebar', 'swipe-back', 'ios-top-clearance', 'composer-collapse', 'composer-focus']
    .map(id => `@miorin/dsh-mobile-utilities#${id}`)
  const snap = buildBundledSnap([], {
    uncautioned: true,
    extraBundles: {
      [notes]: { owner: notes, installed: true, enabled: true, rowState: 'active', metaTitle: '手机便笺' },
      [tray]: { owner: tray, installed: true, enabled: true, rowState: 'active', metaTitle: '托盘' },
    },
    extraItems: [{
      id: `${tray}#detail`, localId: 'detail', owner: tray, control: 'detail', title: '托盘', keywords: [], group: '@miorin/dsh-atlas-profile#layout',
      platforms: ['macos', 'windows'], joins: [], options: [], preferences: [], scopes: { enabled: false, profile: false, device: false }, source: 'installed', profileSaved: {}, profileWritable: {},
    }, {
      // A package name proves nothing. Without a declared platform this setting stays among the main sections.
      id: `${notes}#detail`, localId: 'detail', owner: notes, control: 'detail', title: '手机便笺', keywords: [], group: '@miorin/dsh-atlas-profile#shortcuts',
      joins: [], options: [], preferences: [], scopes: { enabled: false, profile: false, device: false }, source: 'installed', profileSaved: {}, profileWritable: {},
    }],
  })
  t.mock.method(globalThis, 'fetch', async () => Response.json(snap))
  const ui = await mount(t)
  const inside = (attribute: string, value: string, key: string) => ui.find(attribute, value)
    .findAll(node => typeof node.type === 'string' && node.props[`data-${key}`] !== undefined).map(node => node.props[`data-${key}`])

  // No separate platform section exists. Mac-compatible platform plugins live right inside their purpose groups.
  assert.deepEqual(ui.values('atlas-platforms'), [])
  assert.deepEqual(ui.values('platform'), [])
  assert.ok(!ui.values('preset').includes('mobile'))
  for (const id of phoneItems) assert.ok(!ui.values('atlas-item').includes(id), `${id} must stay hidden on Mac`)
  assert.ok(inside('group', '@miorin/dsh-atlas-profile#workspace', 'atlas-item').includes(`${mac}#enabled`))
  assert.ok(inside('group', '@miorin/dsh-atlas-profile#layout', 'atlas-item').includes(`${tray}#detail`))
  assert.ok(inside('group', '@miorin/dsh-atlas-profile#voice', 'atlas-item').includes('@miorin/dsh-desktop-input#enabled'))
  assert.ok(inside('group', '@miorin/dsh-atlas-profile#shortcuts', 'atlas-item').includes('@miorin/dsh-close-shortcuts#enabled'))
  assert.ok(inside('group', '@miorin/dsh-atlas-profile#shortcuts', 'atlas-item').includes(`${notes}#detail`))
  assert.equal(ui.find('atlas-made-for', 'macos windows').props['aria-label'], '面向平台：macOS · Windows')
  assert.equal(ui.find('atlas-made-for', 'macos windows linux').props['aria-label'], '面向平台：macOS · Windows · Linux')
  const itemIds = ui.values('atlas-item')
  assert.equal(new Set(itemIds).size, itemIds.length)

  // Search strictly hides incompatible platforms while finding matching ones.
  await ui.search('侧滑')
  assert.deepEqual(ui.values('atlas-item'), [])
  await ui.search('windows')
  assert.deepEqual(ui.values('atlas-item').sort(), ['@miorin/dsh-desktop-input#enabled', `${tray}#detail`])
  await ui.search('')

  // Surface counts on the DSH map include only plugins that suit this Mac.
  await act(async () => ui.find('atlas-filter-surface', '').props.onClick())
  const rightCount = ui.find('atlas-surface-popover', '')
    .findByProps({ 'data-map-region': 'right' })
    .findAllByType('text').flatMap(node => node.children).join('')
  const expectedRight = snap.items.filter(i => (!i.platforms || i.platforms.includes('macos')) && (i.surface ?? ['none']).includes('right')).length
  assert.equal(rightCount, `右栏 ${expectedRight}`)
  await act(async () => ui.find('atlas-surface-popover', '').findByProps({ 'data-map-region': 'right' }).props.onClick())
  assert.ok(ui.values('atlas-item').includes(`${mac}#enabled`))
  await act(async () => ui.find('atlas-filter-surface', '').props.onClick())
  await act(async () => ui.find('atlas-surface-popover', '').findByProps({ 'data-map-region': 'right' }).props.onClick())

  // Universe suggestions for another platform stay out of view.
  await act(async () => { ui.attach('atlasUniverse', {
    refresh: async () => {}, getSnapshot: () => ({ members: [] }), subscribe: () => () => {}, open: () => {}, openDiscovery: () => {},
    suggestions: () => [{ name: '@miorin/dsh-mobile-utilities', text: '移动端工具' }, { name: '@x/dsh-android-share', text: '安卓分享' }, { name: '@miorin/dsh-sideby-note', text: '随手记笔记' }],
  }) })
  assert.deepEqual(ui.values('suggestion').sort(), ['@miorin/dsh-sideby-note', '@x/dsh-android-share'])

  // The guide and its quick-common skip the phone preset on a Mac.
  await ui.show('guide')
  await act(async () => { ui.find('atlas-quick-select', '').props.onClick() })
  await ui.step('window')
  assert.deepEqual(ui.values('preset'), ['session-list'])
  await ui.show('all')
  assert.equal(ui.find('preset', 'projects').props['data-state'], 'on')
})

test('on a phone the phone preset sits at the top and in the guide, while desktop plugins stay hidden', async t => {
  onDevice(t, IPHONE, 5)
  t.mock.method(globalThis, 'fetch', async () => Response.json(buildBundledSnap([])))
  const ui = await mount(t, [], undefined, createMemoryStorage())
  await act(async () => { ui.find('atlas-quick-select', '').props.onClick() })
  await ui.step('window')
  assert.deepEqual(ui.values('preset'), ['session-list', 'mobile'])
  assert.equal(ui.find('preset', 'mobile').props['data-state'], 'on')

  await ui.show('all')
  assert.deepEqual(ui.values('atlas-platforms'), [])
  assert.ok(ui.values('preset').includes('mobile'))
  assert.ok(!ui.values('atlas-item').includes('@miorin/dsh-macos-window-projection#enabled'))
  assert.ok(!ui.values('atlas-item').includes('@miorin/dsh-desktop-input#enabled'))
  assert.ok(!ui.values('atlas-item').includes('@miorin/dsh-close-shortcuts#enabled'))
  // Here the phone composer settings have an effect, so they stand with the others to read about first.
  const cautioned = ui.find('caution', 'impact').findAll(node => typeof node.type === 'string' && node.props['data-atlas-made-for'] === 'mobile')
  assert.equal(cautioned.length, 2)
})

test('settings users should read about first wait in a section of their own, out of every shared switch', async t => {
  onDevice(t, MAC)
  const trial = '@x/dsh-trial'
  const snap = buildBundledSnap([], {
    extraBundles: { [trial]: { owner: trial, installed: true, enabled: false, rowState: 'disabled', rowId: 'row-trial', entryId: 'entry-trial' } },
    extraItems: [{
      id: `${trial}#enabled`, localId: 'enabled', owner: trial, control: 'switch', title: '试验插件', keywords: [], group: '@miorin/dsh-atlas-profile#layout',
      cautions: [{ kind: 'experimental' }], joins: [],
      options: [{ id: 'on', label: '开启', target: { enabled: true }, requires: [], conflicts: [] }, { id: 'off', label: '关闭', target: { enabled: false }, requires: [], conflicts: [] }],
      preferences: [], scopes: { enabled: true, profile: false, device: false }, source: 'installed', profileSaved: {}, profileWritable: {},
    }],
  })
  const cautionedHere = snap.items.filter(i => i.cautions && (!i.platforms || i.platforms.includes('macos'))).map(i => i.id)
  const forPhones = snap.items.filter(i => i.cautions && i.platforms?.includes('mobile')).map(i => i.id)
  t.mock.method(globalThis, 'fetch', async () => Response.json(snap))
  const ui = await mount(t)
  const inside = (kind: string, key: string) => ui.find('caution', kind)
    .findAll(node => typeof node.type === 'string' && node.props[`data-${key}`] !== undefined).map(node => node.props[`data-${key}`])

  // Incompatible phone items are strictly hidden; compatible cautioned items appear only under cautions.
  assert.deepEqual(ui.values('caution'), ['impact', 'experimental'])
  assert.deepEqual(ui.values('atlas-platforms'), [])
  assert.deepEqual(inside('experimental', 'atlas-item'), [`${trial}#enabled`])
  assert.equal(forPhones.length, 2)
  for (const id of forPhones) assert.ok(!ui.values('atlas-item').includes(id))
  assert.deepEqual([...inside('impact', 'atlas-item'), `${trial}#enabled`].sort(), [...cautionedHere].sort())
  assert.deepEqual(inside('impact', 'preset'), ['sidebar-inbox'])
  assert.ok(ui.find('atlas-presets', '').findAll(node => typeof node.type === 'string' && node.props['data-preset'] === 'session-list').length === 1)
  for (const id of [
    '@miorin/dsh-claudelike-ui#enabled',
    '@miorin/dsh-macos-window-projection#enabled',
    '@miorin/dsh-watched-sessions#enabled',
    '@miorin/dsh-watched-sessions#default-view',
    '@miorin/dsh-reduce-motion#enabled',
  ]) {
    assert.ok(inside('impact', 'atlas-item').includes(id), id)
  }
  for (const attribute of ['atlas-item', 'preset']) {
    const all = ui.values(attribute)
    assert.equal(new Set(all).size, all.length, attribute)
  }

  // Each package says once what to know, however many settings it has.
  const notes = ui.find('caution', 'impact').findAll(n => n.type === 'div' && n.props['data-atlas-item'])
    .flatMap(row => row.findAllByProps({ className: 'ap-caution' }).map(() => String(row.props['data-atlas-item']).split('#')[0]))
  assert.deepEqual([...notes].sort(), [...new Set(cautionedHere.map(id => id.split('#')[0]))].filter(owner => owner !== trial).sort())

  // Every group switch together leaves all cautioned items as they are.
  for (const group of ui.values('group')) {
    const [shared] = ui.find('group', group).findByType('summary').findAllByType('switch-stub' as any)
    if (shared) await act(async () => shared.props.onChange(true))
  }
  assert.ok(ui.values('atlas-change').length > 20)
  assert.deepEqual(ui.values('atlas-change').filter(id => cautionedHere.includes(id)), [])

  // One of them turns on by hand.
  await act(async () => ui.find('atlas-item', `${trial}#enabled`).findByType('switch-stub' as any).props.onChange(true))
  assert.ok(ui.values('atlas-change').includes(`${trial}#enabled`))
})

test('the workspace presets fold, stay folded on this device and unfold for a search', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(buildBundledSnap([])))
  const storage = createMemoryStorage({ [viewKey]: 'all' })
  const ui = await mount(t, [], undefined, storage)
  const presets = () => ui.find('atlas-presets', '').props
  const toggle = (open: boolean) => act(async () => presets().onToggle({ currentTarget: { open } }))
  const press = () => act(async () => ui.find('atlas-presets', '').findByType('summary').props.onClick({ currentTarget: { closest: () => presets() } }))
  assert.equal(presets().open, true)
  await press()
  await toggle(false)
  assert.equal(presets().open, false)

  // Unfolding for a search is not the user's choice, so clearing the search folds them again.
  await ui.search('归档')
  assert.equal(presets().open, true)
  await press()
  await toggle(true)
  await ui.search('')
  assert.equal(presets().open, false)

  // Locating a preset unfolds them for now, and the next visit still starts folded.
  await toggle(true)
  assert.equal(presets().open, true)
  await ui.unmount()
  const later = await mount(t, [], undefined, storage)
  assert.equal(later.find('atlas-presets', '').props.open, false)
})

test('SpotlightOverlay mounts on shell.overlay, highlights exact landmarks or falls back to DSH Map, advances and closes on Esc', async t => {
  const prevWin = globalThis.window, prevDoc = globalThis.document
  const keyListeners = new Set<(e: any) => void>()
  let landmarkEl: any
  const fakeWin = {
    innerWidth: 1280, innerHeight: 800,
    setTimeout: () => 1, clearTimeout: () => {},
    addEventListener(type: string, fn: any) { if (type === 'keydown') keyListeners.add(fn) },
    removeEventListener(type: string, fn: any) { if (type === 'keydown') keyListeners.delete(fn) },
  }
  const fakeDoc = {
    querySelectorAll(sel: string) {
      return landmarkEl && sel === '[data-atlas-landmark="activity-hub"]' ? [landmarkEl] : []
    },
  }
  ;(globalThis as any).window = fakeWin
  ;(globalThis as any).document = fakeDoc
  t.after(() => { (globalThis as any).window = prevWin; (globalThis as any).document = prevDoc })

  const owners = ['@miorin/dsh-activity-hub', '@miorin/dsh-collapsed-sidebar-status']
  const enabledSet = new Set<string>()
  const makeSnap = () => {
    const s = buildBundledSnap(owners)
    for (const o of owners) {
      const on = enabledSet.has(o)
      s.bundles[o] = { ...s.bundles[o], enabled: on, rowState: on ? 'active' : 'disabled' }
    }
    s.items = s.items.map(item => (
      item.row !== undefined && owners.includes(item.owner)
        ? { ...item, rowState: enabledSet.has(item.owner) ? 'active' : 'disabled' }
        : item
    ))
    return s
  }
  let cur = makeSnap()
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init?: { body?: string }) => {
    const body = init?.body ? JSON.parse(init.body) : undefined
    if (body?.operations) {
      for (const o of body.operations) enabledSet.add(o.owner)
      cur = makeSnap()
      return Response.json({ version: 1, status: 'applied', outcomes: body.operations.map((o: any) => ({ itemId: o.itemId, owner: o.owner, status: 'applied' })), snapshot: cur })
    }
    return Response.json(cur)
  })

  // Mount both the Settings section AND the shell.overlay Spotlight component.
  const ui = await mount(t, [], undefined, createMemoryStorage())
  const overlayEntry = ui.slots.get('shell.overlay')
  assert.ok(overlayEntry)
  let overlayTree: ReturnType<typeof create>
  await act(async () => { overlayTree = create(React.createElement(overlayEntry.component, {})) })
  try {
    assert.equal(overlayTree!.toJSON(), null, 'renders nothing at idle')

  // 1. Apply a single tourable item first: Done screen keeps inline Take-me-there without a duplicate bottom tour button.
  await act(async () => { ui.find('atlas-guide-start', '').props.onClick() })
  await ui.show('all')
  await act(async () => ui.find('atlas-item', '@miorin/dsh-activity-hub#surface').findByType('switch-stub' as any).props.onChange(true))
  await ui.show('guide')
  await ui.step('review')
  await ui.click('apply')
  assert.deepEqual(ui.values('atlas-guide'), ['done'])
  assert.ok(ui.find('atlas-take-me', '@miorin/dsh-activity-hub#surface'))
  assert.deepEqual(ui.values('atlas-tour-all'), [], 'single tourable item does not render duplicate bottom tour button')
  assert.equal(ui.action('done-all-settings').props.variant, 'primary')

  // Narrow viewport single-stop Spotlight: avoids covering target (below when top, above when bottom) and hides duplicate close button.
  fakeWin.innerWidth = 390
  fakeWin.innerHeight = 844
  landmarkEl = { getBoundingClientRect: () => ({ left: 80, top: 12, right: 310, bottom: 48, width: 230, height: 36 }) }
  await act(async () => { ui.find('atlas-take-me', '@miorin/dsh-activity-hub#surface').props.onClick() })
  assert.equal(overlayTree!.root.findAllByProps({ 'data-action': 'spotlight-close' }).length, 0, 'single stop hides duplicate close button')
  assert.equal(overlayTree!.root.findAllByProps({ 'data-action': 'spotlight-done' }).length, 1)
  const topCard = overlayTree!.root.findByProps({ className: 'ap-spot-card ' })
  assert.ok(topCard.props.style.top >= 48 + 14, `expected card below top target, got top=${topCard.props.style.top}`)
  await act(async () => { overlayTree!.root.findByProps({ 'data-action': 'spotlight-done' }).props.onClick() })

  landmarkEl = { getBoundingClientRect: () => ({ left: 10, top: 740, right: 380, bottom: 800, width: 370, height: 60 }) }
  await act(async () => { ui.find('atlas-take-me', '@miorin/dsh-activity-hub#surface').props.onClick() })
  const bottomCard = overlayTree!.root.findByProps({ className: 'ap-spot-card ' })
  assert.ok(bottomCard.props.style.top + 190 <= 740, `expected card above bottom target, got top=${bottomCard.props.style.top}`)
  await act(async () => { overlayTree!.root.findByProps({ 'data-action': 'spotlight-done' }).props.onClick() })

  // Restore desktop viewport and apply both items via Guide to test multi-stop tour.
  fakeWin.innerWidth = 1280
  fakeWin.innerHeight = 800
  await ui.click('done-all-settings')
  enabledSet.clear()
  cur = makeSnap()
  await ui.unmount()
  await ui.open()
  await ui.show('guide')
  await act(async () => { ui.find('atlas-guide-start', '').props.onClick() })
  await ui.show('all')
  await act(async () => ui.find('atlas-item', '@miorin/dsh-activity-hub#surface').findByType('switch-stub' as any).props.onChange(true))
  await act(async () => ui.find('atlas-item', '@miorin/dsh-collapsed-sidebar-status#enabled').findByType('switch-stub' as any).props.onChange(true))
  await ui.show('guide')
  await ui.step('review')
  await ui.click('apply')
  assert.deepEqual(ui.values('atlas-guide'), ['done'])

  // 2. Exact DOM hit for activity-hub -> draws spotlight ring (no fallback map) and shows both End and Next on stop 1.
  landmarkEl = { getBoundingClientRect: () => ({ left: 10, top: 700, right: 230, bottom: 760, width: 220, height: 60 }) }
  await act(async () => { ui.find('atlas-tour-all', '').props.onClick() })
  assert.equal(ui.close.mock.callCount(), 3, 'closes Settings modal when starting spotlight')
  assert.ok(overlayTree!.root.findAllByProps({ className: 'ap-spot-ring' }).length === 1, 'draws ring around live landmark')
  assert.equal(overlayTree!.root.findAllByProps({ 'data-atlas-map': '' }).length, 0, 'no fallback map when element is visible')
  assert.equal(overlayTree!.root.findAllByProps({ 'data-action': 'spotlight-close' }).length, 1, 'multi-stop intermediate step keeps End button')
  assert.equal(overlayTree!.root.findAllByProps({ 'data-action': 'spotlight-next' }).length, 1)

  // 3. Advance to stop 2 (collapsed-sidebar-status not visible) -> renders graceful DSH Map fallback card and hides End button.
  await act(async () => { overlayTree!.root.findByProps({ 'data-action': 'spotlight-next' }).props.onClick() })
  assert.equal(overlayTree!.root.findAllByProps({ className: 'ap-spot-ring' }).length, 0)
  assert.equal(overlayTree!.root.findAllByProps({ 'data-atlas-map': '' }).length, 1, 'renders DSH Map fallback when hidden')
  assert.equal(overlayTree!.root.findAllByProps({ 'data-action': 'spotlight-close' }).length, 0, 'final stop hides duplicate End button')
  assert.equal(overlayTree!.root.findAllByProps({ 'data-action': 'spotlight-done' }).length, 1)

  // 4. Pressing Escape closes Spotlight cleanly.
  await act(async () => { for (const fn of keyListeners) fn({ key: 'Escape', preventDefault() {}, stopPropagation() {} }) })
  assert.equal(overlayTree!.toJSON(), null, 'Escape dismisses Spotlight')
  } finally {
    await act(async () => { overlayTree.unmount() })
  }
})

test('a search takes over the place of the view switch only when both share a line', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(buildBundledSnap([])))
  const ui = await mount(t), toolbar = () => ui.find('atlas-search', '').parent!.parent!.parent!
  const focus = (views: { offsetTop: number } | null) => act(async () => ui.find('atlas-search', '').props.onFocus({
    currentTarget: { closest: () => ({ offsetTop: 40, previousElementSibling: views }) },
  }))
  assert.equal(toolbar().props.className, 'ap-toolbar')
  assert.equal(toolbar().props['data-beside'], undefined)
  await focus({ offsetTop: 40 })
  assert.equal(toolbar().props['data-beside'], '')
  await focus({ offsetTop: 0 })
  assert.equal(toolbar().props['data-beside'], undefined, 'a switch on its own line stays')
  await focus({ offsetTop: 40 })
  await focus(null)
  assert.equal(toolbar().props['data-beside'], undefined, 'Universe shows the settings without a switch')
})
