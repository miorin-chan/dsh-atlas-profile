import assert from 'node:assert/strict'
import { getEventListeners } from 'node:events'
import { test, type TestContext } from 'node:test'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { act, create, type ReactTestRenderer, type ReactTestInstance } from 'react-test-renderer'
import { ATLAS_BUNDLES, ATLAS_MEMBERS, MEMBER_BY_ROW_ID } from '../lib/catalog.js'
import { compose, EMPTY, SCENES, toggleScene, difference, targets } from '../lib/choices.js'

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
// Exercise the owner callbacks here. The Web regression drives the actual controls, including focus and touch.
const primitives = {
  Button: 'button', StateDot: 'span', Switch: 'switch-stub', Checkbox: 'checkbox-stub', SegmentedControl: 'segments-stub',
  Modal: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) =>
    React.createElement('dialog', {}, children, footer),
  IconCheckCircleOutlineRegular: 'svg', IconRefreshOutlineRegular: 'svg',
  IconCheckOutlineRegular: 'svg', IconChevronDownOutlineRegular: 'svg', IconChevronUpOutlineRegular: 'svg',
  IconChecklistOutlineRegular: 'svg', IconFilesDiffOutlineRegular: 'svg', IconLayersOutlineRegular: 'svg',
  IconListPenOutlineRegular: 'svg', IconNewChatOutlineRegular: 'svg', IconPersonalizationOutlineRegular: 'svg',
  IconPlusOutlineRegular: 'svg', IconRightUpOutlineRegular: 'svg', IconSlidersTwoOutlineRegular: 'svg', IconCloseOutlineRegular: 'svg',
}
const plugin = registration!.factory(id => {
  if (id === 'react') return React
  if (id === 'react/jsx-runtime') return jsx
  if (id === '@deepseek-ai/dsh-client-ui-primitives') return primitives
  throw new Error(`Unexpected client import ${id}`)
})

const { visual, list, workspace, session } = ATLAS_BUNDLES
const right = 'dsh-aggressive-sidebar'
const manager = '@miorin/dsh-atlas-atlas'
type Options = {
  selected?: string[]
  enabled?: string[]
  mode?: 'left-sidebar' | 'fullscreen'
  unavailable?: boolean
  failSave?: boolean
  failList?: boolean
  deny?: string[]
  readOnly?: boolean
}

function harness(options: Options = {}) {
  const selected = new Set(options.selected ?? [visual, list, workspace, session, manager])
  const installed = new Set(selected)
  const enabled = new Set(options.enabled)
  const actions: string[] = []
  const slots = new Map<string, any>()
  const cleanup: Array<() => void> = []
  const events = new Map<string, Set<() => void>>()
  const on = (event: string, fn: () => void) => {
    if (!events.has(event)) events.set(event, new Set())
    const set = events.get(event)!
    set.add(fn)
    return () => set.delete(fn)
  }
  const emit = (event: string) => events.get(event)?.forEach(fn => fn())
  const ok = <T>(value: T) => ({ ok: true, value })
  const members = (name: string) => ATLAS_MEMBERS.filter(m => ATLAS_BUNDLES[m.topic] === name || m.packageName === name)
  let mode = options.mode
  const readForm = () => ({
    value: { mode: mode ?? 'left-sidebar' }, status: enabled.has(right) && !options.unavailable ? 'ready' : 'unavailable',
    user: mode ? { mode } : undefined, writable: !options.readOnly,
  })
  let snapshot = readForm()
  function changed(action: string) {
    actions.push(action)
    snapshot = readForm()
    emit('form')
    emit('plugin-manager/changed')
    return ok({ changed: true, application: 'applied' })
  }
  const form = {
    getSnapshot() { assert.equal(this, form); return snapshot },
    subscribe(fn: () => void) { assert.equal(this, form); return on('form', fn) },
    async set(field: string, next: typeof mode) {
      assert.equal(field, 'mode')
      if (options.failSave) return false
      mode = next
      changed(`mode=${next}`)
      return true
    },
    async unset(field: string) {
      assert.equal(field, 'mode')
      mode = undefined
      changed('inherit')
      return true
    },
  }
  const locale = { revision: 1, active: 'zh' }
  let labels: Record<string, Record<string, string>> = {}
  const ctx = {
    on,
    effect: (mount: () => () => void) => cleanup.push(mount()),
    locale: {
      bind: () => (key: string, args: Record<string, string> = {}) => {
        assert.ok(labels[locale.active]?.[key], `Unknown translation ${key}`)
        return labels[locale.active][key]!.replace(/\{(\w+)\}/g, (_, name) => String(args[name]))
      },
      register(namespace: string, values: typeof labels) {
        assert.equal(namespace, 'dsh-atlas-profile')
        labels = values
        return () => { labels = {} }
      },
      subscribe: (fn: () => void) => on('locale', fn),
      getSnapshot: () => locale,
    },
    slots: {
      inject: (_: string, fn: () => unknown) => fn(),
      register(meta: { id: string; name: string }, render: (props: unknown) => React.ReactElement) {
        assert.equal(meta.id, 'atlas-profile')
        slots.set(meta.name, { meta, render })
        return () => slots.delete(meta.name)
      },
    },
    get: (key: string) => key === 'pluginNavigation' ? {
      openBundle: (name: string) => actions.push(`open:${name}`), openList: () => actions.push('list'),
    } : undefined,
    configForms: { get: (id: string) => { assert.equal(id, right); return form } },
    remote: {
      $on: on,
      pluginManager: {
        async listBundles(...args: unknown[]) {
          assert.deepEqual(args, [{}])
          if (options.failList) throw new Error('offline')
          return ok([...installed].map(name => ({
            name, installed: true, enabled: selected.has(name), availability: 'profile', overrides: [],
            rows: members(name).map(m => ({ rowId: m.rowId, moduleName: m.packageName, entryId: `entry:${m.rowId}` })),
          })))
        },
        async listPlugins() {
          return ok([...selected].flatMap(members).map(m => ({
            entryId: `entry:${m.rowId}`, moduleName: m.packageName, enabled: enabled.has(m.rowId),
          })))
        },
        async installBundle(name: string, options: { enabled: boolean }) {
          assert.equal(options.enabled, false)
          installed.add(name)
          return changed(`install:${name}`)
        },
        async setBundleEnabled(name: string, active: boolean) {
          if (active) {
            selected.add(name)
            for (const member of members(name)) if (member.defaultInBundle) enabled.add(member.rowId)
          } else selected.delete(name)
          return changed(`bundle:${name}=${active}`)
        },
        async setPluginEnabled(id: string, active: boolean) {
          const row = id.slice(6)
          assert.ok(MEMBER_BY_ROW_ID.has(row))
          if (active) enabled.add(row)
          else enabled.delete(row)
          return changed(`${row}=${active}`)
        },
      },
    },
  }
  plugin.apply(ctx)
  const section = slots.get('settings.section')
  let renderer: ReactTestRenderer
  async function mount() {
    await act(async () => {
      renderer = create(section.render({ close: () => actions.push('close'), useRemoteAccess: (name: string) => !options.deny?.includes(name) }))
    })
  }
  const nodes = (attribute: string, value?: string) => {
    if (attribute === 'right') return renderer.root.findAllByType(primitives.SegmentedControl)
    const rows = renderer.root.findAll((node: ReactTestInstance) =>
      node.props?.[`data-atlas-${attribute}`] !== undefined && (value === undefined || node.props[`data-atlas-${attribute}`] === value))
    if (attribute === 'scene') return rows.map(node => node.findByType(primitives.Checkbox))
    if (attribute === 'toggle') return rows.map(node => node.findByType(primitives.Switch))
    return rows
  }
  const one = (key: string, value?: string) => {
    const found = nodes(key, value)
    assert.ok(found.length > 0, `${key} ${value ?? ''} not found`)
    return found[0]!
  }
  async function click(key: string, value?: string) {
    const target = one(key, value)
    assert.ok(!target.props.disabled, `${key} is disabled`)
    await act(async () => {
      if (key === 'right') target.props.onChange(value)
      else if (key === 'scene' || key === 'toggle') target.props.onChange(!target.props.checked)
      else await target.props.onClick({ detail: 1 })
    })
  }
  async function unmount() { await act(async () => renderer?.unmount()) }
  async function dispose() {
    await unmount()
    cleanup.forEach(fn => fn())
    assert.equal(slots.size, 0)
    assert.deepEqual(labels, {})
    for (const [event, set] of events) assert.equal(set.size, 0, `listener leaked for ${event}`)
  }
  return { mount, unmount, actions, enabled, dispose, labels, slots, one, nodes, click, manager: ctx.remote.pluginManager,
    notify: () => emit('plugin-manager/changed'),
    en: () => { locale.active = 'en'; emit('locale') },
    text: () => JSON.stringify(renderer.toJSON()),
    changes: () => nodes('change').map(node => node.props['data-atlas-change']).sort(),
  }
}

test('registers only the settings page, icon, required services and eight complete dictionaries', async () => {
  const h = harness()
  assert.deepEqual(plugin.inject, ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms'])
  const { meta } = h.slots.get('settings.section')
  assert.equal(meta.order, 5)
  assert.equal(h.slots.get('settings.section.icon').meta.order, meta.order)
  assert.equal(meta.label(), '模块化改良计划')
  assert.equal(h.slots.get('settings.section.icon').render({ size: 16 }).props.width, 16)
  assert.deepEqual(Object.keys(h.labels).sort(), ['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh'])
  for (const [lang, labels] of Object.entries(h.labels)) {
    assert.deepEqual(Object.keys(labels).sort(), Object.keys(h.labels.en!).sort())
    for (const [key, text] of Object.entries(labels)) {
      assert.ok(text.trim())
      assert.deepEqual(text.match(/\{\w+\}/g)?.sort(), h.labels.en![key]!.match(/\{\w+\}/g)?.sort(), `${lang}.${key}`)
    }
  }
  await h.mount()
  assert.equal(h.nodes('preview').length, 2)
  assert.equal(h.one('profile-escape').parent?.findByType('h2').children[0], '模块化改良计划')
  assert.equal(h.nodes('scene').length, 0)
  assert.deepEqual(h.one('right').props.options.map((item: {value: string}) => item.value), ['split', 'left-sidebar', 'fullscreen'])
  await act(async () => h.en())
  assert.equal(meta.label(), 'Atlas')
  assert.match(h.text(), /Modular Improvement Plan/)
  await h.click('profile-escape')
  assert.deepEqual(h.actions, ['close', `open:${manager}`])
  await h.dispose()
})

test('scenes combine without binding a profile, preserve shared choices and honor later edits', () => {
  let draft = toggleScene(toggleScene(EMPTY, 'background'), 'focus')
  draft = toggleScene(draft, 'background')
  assert.deepEqual(compose({}, draft), SCENES.focus)
  draft = toggleScene({ ...draft, edits: { quick: false, right: 'fullscreen', skin: true } }, 'files')
  const preview = compose({}, draft)
  assert.deepEqual(preview, { ...SCENES.focus, quick: false, ...SCENES.files, skin: true })
  assert.deepEqual([...targets(difference({ ...SCENES.focus, skin: true, right: 'fullscreen' }, preview)).rows], [
    ['workspace-switcher', false], ['dsh-preview-file-navigation', true], [right, true],
  ])
})

test('projects and background compose across owners and leave sound, shortcuts, skin and pinning alone', async () => {
  const enabled = ['dsh-subtle-sidebar', 'dsh-sidebar-shortcut-swap', 'dsh-claudelike-ui', 'dsh-hide-signed-in-card']
  const h = harness({ enabled })
  await h.mount()
  await h.click('scenes')
  await h.click('scene', 'projects')
  await h.click('scene', 'background')
  assert.deepEqual(h.changes(), ['badge', 'counts', 'filter', 'history', 'jobs', 'quick', 'subtitle'])
  await h.click('apply')
  assert.equal(h.actions.length, 7)
  for (const scene of ['projects', 'background']) {
    const checkbox = h.one('scene', scene)
    assert.equal(checkbox.props.checked, true)
    assert.equal(checkbox.props.disabled, true)
    assert.equal(checkbox.props.indeterminate, false)
  }
  for (const id of enabled) assert.ok(h.enabled.has(id))
  assert.ok(!h.enabled.has('dsh-auto-pin-session'))
  assert.ok(!h.enabled.has('dsh-session-sounds'))
  assert.ok(h.enabled.has('dsh-session-workspace-label'))
  await h.dispose()
})

test('native scene checkboxes show partial choices and switches only change the preview', async () => {
  const h = harness()
  await h.mount()
  await h.click('scenes')
  await h.click('scene', 'focus')
  await h.click('scene', 'files')
  assert.equal(h.one('scene', 'focus').props.checked, true)
  assert.equal(h.one('scene', 'files').props.indeterminate, false)
  assert.equal(h.one('right').props.value, 'left-sidebar')
  await h.click('right', 'fullscreen')
  assert.equal(h.one('scene', 'files').props.indeterminate, true)
  await h.click('question', 'navigation')
  await h.click('toggle', 'collapsed')
  assert.equal(h.one('scene', 'focus').props.indeterminate, true)
  assert.equal(h.one('toggle', 'collapsed').props.checked, false)
  await h.click('scene', 'focus')
  assert.equal(h.one('scene', 'focus').props.checked, false)
  assert.deepEqual(h.changes(), ['right', 'tree'])
  await h.click('cancel')
  assert.deepEqual(h.actions, [])
  await h.dispose()
})

test('the compact toolbar keeps detail disclosure and per-setting reverts separate from applying', async () => {
  const h = harness()
  await h.mount()
  await h.click('scenes')
  await h.click('scene', 'focus')
  await h.click('scene', 'files')
  const list = () => h.one('changes').findByType('ul')
  assert.equal(h.one('details').props['aria-expanded'], false)
  assert.equal(h.one('details').props['aria-controls'], list().props.id)
  assert.equal(list().props.hidden, true)
  assert.equal(h.one('apply').children[0], '应用 6 项')
  assert.equal(h.one('apply').props.variant, 'primary')
  assert.equal(h.one('cancel').props.variant, 'outline')
  await h.click('details')
  assert.equal(list().props.hidden, false)
  assert.equal(h.one('reset', 'right').props['aria-label'], '还原此项 · 右栏布局')
  await h.click('reset', 'right')
  assert.equal(h.one('right').props.value, 'split')
  assert.equal(h.one('details').props['aria-expanded'], true)
  assert.equal(h.one('apply').children[0], '应用 5 项')
  await h.click('details')
  assert.deepEqual(h.changes(), ['collapsed', 'counts', 'history', 'quick', 'tree'])
  assert.deepEqual(h.actions, [])
  await h.click('apply')
  assert.match(h.text(), /已应用 5 项更改/)
  assert.equal(h.actions.length, 5)
  await h.click('undo')
  assert.equal(h.one('details').props['aria-expanded'], true)
  await h.click('cancel')
  assert.equal(h.nodes('changes').length, 0)
  assert.equal(h.nodes('undo').length, 1)
  assert.equal(h.actions.length, 5)
  await h.dispose()
})

test('list controls open the owning plugin settings without changing any sidebar defaults', async () => {
  const h = harness({ enabled: ['dsh-session-list-toggle', 'dsh-watched-sessions', 'dsh-preview-file-navigation', 'dsh-background-jobs-sidebar'] })
  await h.mount()
  await h.click('question', 'list')
  assert.equal(h.one('toggle', 'filter').props.label, '会话列表视图')
  const links = h.nodes('profile-detail').filter(node => [list, workspace].includes(node.props['data-atlas-profile-detail']))
  for (const [key, owner] of [['filter', list], ['watched', list], ['jobs', list], ['tree', workspace]]) {
    const link = links.find(node => node.parent?.props['data-atlas-toggle'] === key)
    assert.equal(link?.props['data-atlas-profile-detail'], owner)
    await act(async () => link!.props.onClick())
    assert.deepEqual(h.actions.splice(0), ['close', `open:${owner}`])
  }
  assert.deepEqual(h.changes(), [])
  await h.dispose()

  const missing = harness({ selected: [] })
  await missing.mount()
  await missing.click('question', 'list')
  assert.equal(missing.nodes('profile-detail').length, 0)
  await missing.dispose()
})

test('removing a required owner drops the pending device edit without changing unrelated choices', async () => {
  const h = harness()
  await h.mount()
  await h.click('question', 'list')
  await h.click('option', 'favorites')
  assert.deepEqual(h.changes(), ['filter', 'hide', 'watched'])
  await h.click('details')
  assert.match(h.text(), /列表控制（用于隐藏普通列表）/)
  await h.click('reset', 'filter')
  assert.deepEqual(h.changes(), ['watched'])
  await h.click('question', 'navigation')
  await h.click('option', 'compact')
  await h.click('toggle', 'countSearch')
  assert.ok(h.changes().includes('countSearch'))
  await h.click('reset', 'quick')
  assert.deepEqual(h.changes(), ['collapsed', 'counts', 'history', 'watched'])
  await h.click('cancel')
  assert.deepEqual(h.actions, [])
  await h.dispose()
})

test('realistic mix only adds files and changes fullscreen, cancel is inert, undo survives reopening', async () => {
  const enabled = [right, 'dsh-quiet-context-menu', 'dsh-subtle-sidebar', 'workspace-switcher', 'dsh-session-title-history',
    'dsh-session-draft', 'dsh-session-list-toggle', 'dsh-collapsed-sidebar-status', 'dsh-hide-signed-in-card']
  const h = harness({ enabled, mode: 'fullscreen' })
  await h.mount()
  await h.click('scenes')
  assert.equal(h.one('scene', 'focus').props.disabled, true)
  await h.click('scene', 'files')
  assert.deepEqual(h.changes(), ['right', 'tree'])
  assert.equal(h.one('preview', 'open').props['data-mode'], 'left-sidebar')
  await h.click('cancel')
  assert.deepEqual(h.actions, [])
  assert.equal(h.one('preview', 'open').props['data-mode'], 'fullscreen')
  await h.click('scene', 'files')
  await h.click('apply')
  assert.deepEqual(h.actions, ['dsh-preview-file-navigation=true', 'mode=left-sidebar'])
  await h.unmount()
  await h.mount()
  await h.click('undo')
  assert.deepEqual(h.changes(), ['right', 'tree'])
  assert.equal(h.actions.length, 2)
  await h.click('apply')
  assert.deepEqual([...h.enabled], enabled)
  assert.equal(h.actions.at(-1), 'mode=fullscreen')
  await h.dispose()
})

const subtle = 'dsh-subtle-sidebar'

async function disableStartupCollapse(h: ReturnType<typeof harness>) {
  await h.mount()
  await h.click('question', 'navigation')
  await h.click('toggle', 'collapsed')
  assert.deepEqual(h.changes(), ['collapsed'])
  await h.click('apply')
  assert.deepEqual(h.actions, [`${subtle}=false`])
}

test('closing the startup sidebar switch tolerates stale member and final reads without repeating the write', async () => {
  for (const staleReads of [[1, 2], [2]]) {
    const h = harness({ enabled: [subtle] })
    const list = h.manager.listPlugins
    const before = await list()
    let reads = 0
    h.manager.listPlugins = async () => !h.enabled.has(subtle) && staleReads.includes(++reads) ? before : list()
    await disableStartupCollapse(h)
    assert.match(h.text(), /已应用 1 项更改/)
    assert.deepEqual(h.changes(), [])
    assert.equal(h.one('toggle', 'collapsed').props.checked, false)
    await h.click('undo')
    assert.deepEqual(h.changes(), ['collapsed'])
    await h.dispose()
  }
})

test('a late plugin change reconciles an unconfirmed write, including its undo record', async () => {
  const h = harness({ enabled: [subtle] })
  const list = h.manager.listPlugins
  const before = await list()
  h.manager.listPlugins = async () => before
  await disableStartupCollapse(h)
  assert.match(h.text(), /尚未确认/)
  assert.doesNotMatch(h.text(), /更高优先级/)
  assert.deepEqual(h.changes(), ['collapsed'])
  h.manager.listPlugins = list
  await act(async () => h.notify())
  assert.match(h.text(), /已应用 1 项更改/)
  assert.deepEqual(h.changes(), [])
  await h.click('undo')
  assert.deepEqual(h.changes(), ['collapsed'])
  assert.deepEqual(h.actions, [`${subtle}=false`])
  await h.dispose()
})

test('a failed final inventory read recovers without claiming an override or losing undo', async () => {
  const h = harness({ enabled: [subtle] })
  const list = h.manager.listPlugins
  let reads = 0
  h.manager.listPlugins = async () => {
    if (!h.enabled.has(subtle) && ++reads >= 2) throw new Error('offline')
    return list()
  }
  await disableStartupCollapse(h)
  assert.match(h.text(), /读取插件状态失败/)
  h.manager.listPlugins = list
  await act(async () => h.notify())
  assert.match(h.text(), /已应用 1 项更改/)
  assert.deepEqual(h.changes(), [])
  await h.click('undo')
  assert.deepEqual(h.changes(), ['collapsed'])
  await h.dispose()
})

test('a transport error on the first member read retries only the inventory', async () => {
  const h = harness({ enabled: [subtle] })
  const list = h.manager.listPlugins
  let reads = 0
  h.manager.listPlugins = async () => {
    if (!h.enabled.has(subtle) && ++reads === 1) throw new Error('connection reset')
    return list()
  }
  await disableStartupCollapse(h)
  assert.match(h.text(), /已应用 1 项更改/)
  assert.deepEqual(h.changes(), [])
  await h.click('undo')
  assert.deepEqual(h.changes(), ['collapsed'])
  await h.dispose()
})

test('a change event during the last stale read triggers a fresh check', async () => {
  const h = harness({ enabled: [subtle] })
  const list = h.manager.listPlugins
  const before = await list()
  let reads = 0
  h.manager.listPlugins = async () => {
    if (h.enabled.has(subtle) || ++reads === 1 || reads > 5) return list()
    if (reads === 5) h.notify()
    return before
  }
  await disableStartupCollapse(h)
  assert.match(h.text(), /已应用 1 项更改/)
  assert.deepEqual(h.changes(), [])
  await h.dispose()
})

test('checking an unconfirmed change again updates the draft without writing', async () => {
  const h = harness({ enabled: [subtle] })
  const list = h.manager.listPlugins
  const before = await list()
  h.manager.listPlugins = async () => before
  await disableStartupCollapse(h)
  assert.equal(h.one('profile').findAllByProps({ role: 'alert' }).length, 0)
  assert.equal(h.one('recheck').children[0], '重新核对')
  h.manager.listPlugins = list
  await h.click('recheck')
  assert.match(h.text(), /已应用 1 项更改/)
  assert.deepEqual(h.changes(), [])
  assert.deepEqual(h.actions, [`${subtle}=false`])
  await h.dispose()
})

test('an explicit override stays visible while the requested change is outstanding', async () => {
  const h = harness({ enabled: [subtle] })
  h.manager.setPluginEnabled = async () => {
    h.actions.push(`${subtle}=false`)
    return { ok: true, value: { changed: true, application: 'overridden' } }
  }
  await disableStartupCollapse(h)
  assert.match(h.text(), /DSH 报告部分更改被覆盖/)
  assert.deepEqual(h.changes(), ['collapsed'])
  await h.click('dismiss')
  await act(async () => h.notify())
  assert.equal(h.nodes('dismiss').length, 0)
  await h.click('cancel')
  await act(async () => h.notify())
  assert.deepEqual(h.changes(), [])
  assert.equal(h.nodes('undo').length, 0)
  await h.dispose()
})

test('restoring a layout without a user override clears the override before disabling its owner', async () => {
  const h = harness()
  await h.mount()
  await h.click('right', 'fullscreen')
  await h.click('apply')
  await h.click('undo')
  await h.click('apply')
  assert.deepEqual(h.actions, [`${right}=true`, 'mode=fullscreen', 'inherit', `${right}=false`])
  await h.dispose()
})

test('dismissing a result survives reopening, keeps restore available and allows the next result', async () => {
  const h = harness({ enabled: [right], mode: 'left-sidebar' })
  await h.mount()
  await h.click('right', 'fullscreen')
  assert.equal(h.nodes('dismiss').length, 0)
  await h.click('apply')
  assert.match(h.text(), /已应用 1 项更改/)
  assert.equal(h.one('dismiss').props['aria-label'], '关闭提示')
  await h.click('dismiss')
  assert.doesNotMatch(h.text(), /已应用 1 项更改/)
  await h.unmount()
  await h.mount()
  assert.equal(h.nodes('dismiss').length, 0)
  assert.equal(h.one('right').props.value, 'fullscreen')
  await h.click('undo')
  assert.deepEqual(h.actions, ['mode=fullscreen'])
  assert.deepEqual(h.changes(), ['right'])
  await h.click('apply')
  assert.deepEqual(h.actions, ['mode=fullscreen', 'mode=left-sidebar'])
  assert.match(h.text(), /已应用 1 项更改/)
  await act(async () => h.en())
  assert.match(h.text(), /Changes applied \(1\)/)
  assert.equal(h.one('dismiss').props.title, 'Dismiss message')
  await h.dispose()
})

test('acknowledging a blocker keeps the draft blocked and only dismisses this selection', async () => {
  const h = harness({ selected: [], deny: ['pluginManager/installBundle'] })
  await h.mount()
  await h.click('right', 'fullscreen')
  assert.match(h.text(), /所选功能中有只读项/)
  await h.click('dismiss')
  await h.unmount()
  await h.mount()
  assert.equal(h.nodes('dismiss').length, 0)
  assert.equal(h.one('apply').props.disabled, true)
  assert.match(h.one('apply').props.title, /只读/)
  assert.match(h.one('details').props['aria-description'], /只读/)
  assert.deepEqual(h.changes(), ['right'])
  await h.click('right', 'left-sidebar')
  assert.equal(h.nodes('dismiss').length, 1)
  assert.equal(h.one('apply').props.disabled, true)
  await h.click('cancel')
  assert.deepEqual(h.actions, [])
  await h.dispose()
})

test('only confirms the missing bundles and does not apply on dismissal', async () => {
  const h = harness({ selected: [] })
  await h.mount()
  await h.click('scenes')
  await h.click('scene', 'focus')
  await h.click('scene', 'files')
  assert.deepEqual(h.changes(), ['collapsed', 'counts', 'history', 'quick', 'right', 'tree'])
  assert.equal(h.one('apply').children[0], '核对安装项')
  assert.equal(h.one('details').children[0], '查看 6 项更改')
  await h.click('apply')
  assert.equal(h.nodes('confirm').length, 1)
  assert.deepEqual(h.one('profile').findByType('dialog').findAllByType('code').map(node => node.children[0]),
    [workspace, session, list, visual])
  assert.equal(h.nodes('dismiss').length, 0)
  await h.click('install-cancel')
  assert.equal(h.nodes('confirm').length, 0)
  assert.equal(h.changes().length, 6)
  assert.deepEqual(h.actions, [])
  await h.click('apply')
  await h.click('confirm')
  assert.deepEqual(h.actions.filter(a => a.startsWith('install:')), [workspace, session, list, visual].map(name => `install:${name}`))
  assert.deepEqual([...h.enabled].sort(), [right, 'dsh-collapsed-sidebar-status', 'dsh-preview-file-navigation',
    'dsh-session-title-history', 'dsh-subtle-sidebar', 'workspace-switcher'])
  assert.equal(h.nodes('changes').length, 0)
  await h.dispose()
})

test('changing the plan or losing permission invalidates the open installation prompt', async () => {
  const deny: string[] = []
  const h = harness({ selected: [], deny })
  await h.mount()
  await h.click('right', 'fullscreen')
  await h.click('apply')
  assert.equal(h.nodes('confirm').length, 1)
  await h.click('right', 'left-sidebar')
  await h.click('right', 'fullscreen')
  assert.equal(h.nodes('confirm').length, 0)
  await h.click('apply')
  deny.push('pluginManager/installBundle')
  await act(async () => h.en())
  assert.equal(h.nodes('confirm').length, 0)
  await h.click('dismiss')
  assert.equal(h.one('apply').props.disabled, true)
  assert.deepEqual(h.changes(), ['right'])
  assert.deepEqual(h.actions, [])
  await h.dispose()
})

test('an unreadable active sidebar never assumes a layout and still allows unrelated changes', async () => {
  const h = harness({ enabled: [right], mode: 'fullscreen', unavailable: true })
  await h.mount()
  assert.equal(h.nodes('preview', 'open').length, 0)
  assert.equal(h.nodes('right').length, 0)
  await h.click('scenes')
  assert.ok(h.one('scene', 'files').props.disabled)
  await h.click('scene', 'background')
  await h.click('apply')
  assert.deepEqual(h.actions.sort(), ['dsh-background-jobs-sidebar=true', 'dsh-collapsed-sidebar-status=true'])
  await h.dispose()
})

test('readback keeps only outstanding changes after a rejected mode save', async () => {
  const h = harness({ enabled: [right], mode: 'fullscreen', failSave: true })
  await h.mount()
  await h.click('scenes')
  await h.click('scene', 'files')
  await h.click('apply')
  assert.deepEqual(h.changes(), ['right'])
  assert.match(h.text(), /无法保存右栏/)
  await h.click('dismiss')
  assert.doesNotMatch(h.text(), /无法保存右栏/)
  assert.deepEqual(h.changes(), ['right'])
  assert.deepEqual(h.actions, ['dsh-preview-file-navigation=true'])
  await h.click('apply')
  assert.match(h.text(), /无法保存右栏/)
  await h.click('cancel')
  await h.click('undo')
  assert.deepEqual(h.changes(), ['tree'])
  await h.dispose()
})

const hideKey = 'dsh.session-list-toggle.hide-list.v1'
const countSearchKey = 'dsh.collapsed-sidebar-status.use-switcher.v1'
const deviceOwners = ['dsh-watched-sessions', 'dsh-session-list-toggle', 'dsh-collapsed-sidebar-status', 'workspace-switcher']

function deviceWindow(t: TestContext) {
  const data = new Map<string, string>()
  const localStorage = {
    deniedKey: undefined as string | undefined,
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) {
      if (key === this.deniedKey) throw new Error('denied')
      data.set(key, value)
    },
  }
  const win = Object.assign(new EventTarget(), { localStorage })
  globals.window = win
  globals.StorageEvent = class extends Event { constructor(type: string, init: object) { super(type); Object.assign(this, init) } }
  t.after(() => { delete globals.window; delete globals.StorageEvent })
  return { win, data, localStorage }
}

test('Apply notifies this window once per changed device key and retries only outstanding edits', async t => {
  const { win, data, localStorage } = deviceWindow(t)
  const events: StorageEvent[] = []
  win.addEventListener('storage', event => events.push(event as StorageEvent))
  const h = harness({ enabled: deviceOwners })
  await h.mount()
  await h.click('question', 'list')
  await h.click('option', 'favorites')
  assert.deepEqual(h.changes(), ['hide'])
  await h.click('question', 'navigation')
  await h.click('toggle', 'countSearch')
  assert.equal(data.size, 0)
  assert.equal(events.length, 0)
  await h.click('apply')
  assert.deepEqual(events.map(e => [e.key, e.oldValue, e.newValue]), [
    [hideKey, null, 'true'], [countSearchKey, null, 'true'],
  ])
  for (const event of events) assert.equal(event.storageArea, localStorage)
  assert.deepEqual([...data.values()], ['true', 'true'])
  assert.deepEqual(h.actions, [])
  await h.click('undo')
  localStorage.deniedKey = hideKey
  await h.click('apply')
  assert.match(h.text(), /存储权限/)
  assert.deepEqual(h.changes(), ['countSearch', 'hide'])
  assert.equal(events.length, 2)
  localStorage.deniedKey = countSearchKey
  await h.click('apply')
  assert.match(h.text(), /存储权限/)
  assert.deepEqual(h.changes(), ['countSearch'])
  assert.deepEqual([...data.values()], ['false', 'true'])
  assert.equal(events.length, 3)
  localStorage.deniedKey = undefined
  await h.click('apply')
  assert.deepEqual([...data.values()], ['false', 'false'])
  assert.deepEqual(events.slice(2).map(e => [e.key, e.oldValue, e.newValue]), [
    [hideKey, 'true', 'false'], [countSearchKey, 'true', 'false'],
  ])
  assert.deepEqual(h.changes(), [])
  await h.dispose()
})

test('a second flag already updated during Apply receives no duplicate write or notification', async t => {
  const { win, data, localStorage } = deviceWindow(t)
  const write = t.mock.method(localStorage, 'setItem')
  const events: (string | null)[] = []
  win.addEventListener('storage', event => {
    const { key } = event as StorageEvent
    events.push(key)
    if (key === hideKey) data.set(countSearchKey, 'true')
  })
  const h = harness({ enabled: deviceOwners })
  await h.mount()
  await h.click('question', 'list')
  await h.click('toggle', 'hide')
  await h.click('question', 'navigation')
  await h.click('toggle', 'countSearch')
  assert.deepEqual(h.changes(), ['countSearch', 'hide'])
  await h.click('apply')
  assert.deepEqual(write.mock.calls.map(call => call.arguments), [[hideKey, 'true']])
  assert.deepEqual(events, [hideKey])
  assert.deepEqual(h.changes(), [])
  await h.dispose()
})

test('storage and focus refresh device preferences without discarding a draft or writing the other key', async t => {
  const { win, data, localStorage } = deviceWindow(t)
  const write = t.mock.method(localStorage, 'setItem')
  const notify = (key: string | null) => act(async () => { win.dispatchEvent(new StorageEvent('storage', { key })) })
  const h = harness({ enabled: deviceOwners })
  await h.mount()
  await h.click('question', 'list')
  data.set(hideKey, 'true')
  await notify('unrelated')
  assert.equal(h.one('toggle', 'hide').props.checked, false)
  await notify(hideKey)
  assert.equal(h.one('toggle', 'hide').props.checked, true)
  data.clear()
  await notify(null)
  assert.equal(h.one('toggle', 'hide').props.checked, false)
  await h.click('toggle', 'hide')
  await h.click('question', 'navigation')
  data.set(countSearchKey, 'true')
  await notify(countSearchKey)
  assert.equal(h.one('toggle', 'countSearch').props.checked, true)
  data.set(countSearchKey, '1')
  await act(async () => { win.dispatchEvent(new Event('focus')) })
  assert.equal(h.one('toggle', 'countSearch').props.checked, false)
  assert.deepEqual(h.changes(), ['hide'])
  assert.equal(write.mock.callCount(), 0)
  await h.click('apply')
  assert.deepEqual(write.mock.calls.map(call => call.arguments), [[hideKey, 'true']])
  assert.equal(data.get(countSearchKey), '1')
  await h.dispose()
  for (const type of ['storage', 'focus']) assert.equal(getEventListeners(win, type).length, 0)
})

test('a missing window or a denied localStorage getter keeps the device change pending', async t => {
  t.after(() => { delete globals.window })
  const denied = Object.defineProperty(new EventTarget(), 'localStorage', { get() { throw new Error('blocked') } })
  for (const win of [undefined, denied]) {
    if (win) globals.window = win
    const h = harness({ enabled: deviceOwners })
    await h.mount()
    await h.click('question', 'list')
    assert.equal(h.one('toggle', 'hide').props.checked, false)
    await h.click('toggle', 'hide')
    await h.click('apply')
    assert.match(h.text(), /存储权限/)
    assert.deepEqual(h.changes(), ['hide'])
    assert.deepEqual(h.actions, [])
    await h.dispose()
  }
})

test('conflict, read-only, permission and loading failures never silently apply', async () => {
  for (const [opts, pattern] of [
    [{ failList: true }, /读取插件状态失败/], [{ deny: ['pluginManager/listPlugins'] }, /无权读取/],
    [{ selected: ['@miorin/dsh-quiet-context-menu'] }, /重复项/], [{ enabled: [right], readOnly: true }, /只读/],
    [{ selected: [], deny: ['pluginManager/installBundle'] }, /只读/],
  ] as const) {
    const h = harness(opts)
    await h.mount()
    if (h.nodes('right').length) {
      await h.click('right', 'fullscreen')
      assert.equal(h.one('apply').props.disabled, true)
    }
    assert.match(h.text(), pattern)
    assert.deepEqual(h.actions, [])
    await h.dispose()
  }
})
