import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import type { BundleInfo, ChangeResult, PluginEntryId, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import * as ReactNamespace from 'react'
import * as ReactJsxRuntime from 'react/jsx-runtime'
import { createElement } from 'react'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

let registration: {
  id: string
  factory: (require: (id: string) => unknown) => { inject: readonly string[]; apply: (ctx: unknown) => void }
}
;(globalThis as Record<string, unknown>).window = {
  __ModuleLoader__: {
    load(entry: typeof registration) {
      registration = entry
    },
  },
}
await import('../client.js')
delete (globalThis as Record<string, unknown>).window
assert.equal(registration!.id, '@miorin/dsh-atlas-profile')

const testRequire = createRequire(import.meta.url)

function SwitchStub({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  disabled?: boolean
}) {
  return createElement('button', {
    type: 'button',
    role: 'switch',
    'aria-label': label,
    'aria-checked': checked,
    disabled,
    onClick: () => { if (!disabled) onChange(!checked) },
  })
}

function SegmentedControlStub({
  id,
  value,
  options,
  onChange,
  label,
  disabled,
}: {
  id: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (next: string) => void
  label: string
  disabled?: boolean
}) {
  return createElement(
    'div',
    { role: 'tablist', id, 'aria-label': label, 'data-value': value },
    options.map(option =>
      createElement('button', {
        key: option.value,
        type: 'button',
        role: 'tab',
        'aria-selected': option.value === value,
        disabled,
        'data-segment': option.value,
        onClick: () => {
          if (!disabled && option.value !== value) onChange(option.value)
        },
      }, option.label),
    ),
  )
}

const testPrimitivesStub = {
  Button: ({
    icon,
    children,
    variant,
    size,
    ...rest
  }: Record<string, unknown>) => createElement('button', {
    type: 'button',
    'data-button-variant': variant,
    'data-button-size': size,
    ...rest,
  }, icon as never, children as never),
  IconRightUpOutlineRegular: (props: Record<string, unknown>) => createElement('svg', props),
  Modal: ({
    open,
    onClose,
    title,
    description,
    children,
    footer,
    closeLabel,
  }: Record<string, unknown>) => (open
    ? createElement('div', {
      'data-primitive-modal': '',
      'data-modal-close-label': closeLabel,
      'aria-label': title,
      'aria-description': description,
      onClose,
    }, children as never, footer as never)
    : null),
  SegmentedControl: SegmentedControlStub,
  StateDot: ({ state, size }: Record<string, unknown>) => createElement('span', {
    'data-state-dot': state,
    'data-state-dot-size': size,
  }),
  Switch: SwitchStub,
}

const plugin = registration!.factory((id) => {
  if (id === '@deepseek-ai/dsh-client-ui-primitives') return testPrimitivesStub
  if (id === 'react') return ReactNamespace
  if (id === 'react/jsx-runtime') return ReactJsxRuntime
  return testRequire(id)
})

function bundle(
  name: string,
  rowIds: readonly string[],
  enabled: boolean,
  installed = true,
): BundleInfo {
  return {
    name,
    official: false,
    availability: installed ? 'profile' : 'missing',
    enabled,
    installed,
    optional: false,
    removable: installed && !enabled,
    rows: rowIds.map(rowId => ({
      rowId,
      moduleName: `@miorin/${rowId}`,
      ...(enabled ? { entryId: `entry:${rowId}` as PluginEntryId } : {}),
    })),
    overrides: [],
  }
}

function makePlugin(rowId: string, enabled: boolean): PluginInfo {
  return {
    entryId: `entry:${rowId}` as PluginEntryId,
    moduleName: `@miorin/${rowId}`,
    enabled,
    fiberPhase: enabled ? 'active' : 'disposed',
  } as unknown as PluginInfo
}

function createHarness(options: {
  initialBundles?: BundleInfo[]
  initialPlugins?: PluginInfo[]
  initialMode?: 'left-sidebar' | 'fullscreen'
  deniedPermissions?: ReadonlySet<string>
  failList?: boolean | 'throw'
  listBundlesArity?: 'strict-030' | 'legacy-023'
  locale?: 'zh' | 'en'
} = {}) {
  let activeLocale = options.locale ?? 'zh'
  let localeSnapshotObj = { active: activeLocale, revision: 1 }
  const bundles = [...(options.initialBundles ?? [])]
  const plugins = [...(options.initialPlugins ?? [])]
  let mode: 'left-sidebar' | 'fullscreen' | undefined = options.initialMode ?? 'left-sidebar'
  let modeStatus: 'loading' | 'ready' | 'unavailable' = bundles.some(b => b.enabled && b.rows.some(r => r.rowId === 'dsh-aggressive-sidebar'))
    ? 'ready'
    : 'unavailable'

  const effects: Array<() => void> = []
  const locales = new Map<string, Record<string, Record<string, string>>>()
  const localeListeners = new Set<() => void>()
  const formListeners = new Set<() => void>()
  const eventListeners = new Map<string, Set<() => void>>()
  const slots = new Map<string, { name: string; options: Record<string, unknown>; render: (p: Record<string, unknown>) => unknown }>()
  const actions: string[] = []
  const openedBundles: string[] = []
  let openedList = 0
  let closedCount = 0

  const emitEvent = (event: string) => {
    for (const listener of eventListeners.get(event) ?? []) listener()
  }

  let formSnapshot = {
    status: modeStatus,
    value: modeStatus === 'ready' ? { mode } : undefined,
    base: undefined,
    user: undefined,
    revision: 1,
    writable: true,
  }
  const updateFormSnapshot = () => {
    formSnapshot = {
      status: modeStatus,
      value: modeStatus === 'ready' ? { mode } : undefined,
      base: undefined,
      user: undefined,
      revision: 1,
      writable: true,
    }
    for (const listener of formListeners) listener()
  }

  const form = {
    store: {
      listeners: formListeners,
      read: () => formSnapshot,
    },
    getSnapshot(this: { store: { read: () => typeof formSnapshot } }) {
      return this.store.read()
    },
    subscribe(this: { store: { listeners: Set<() => void> } }, listener: () => void) {
      this.store.listeners.add(listener)
      return () => { this.store.listeners.delete(listener) }
    },
    mutate: async () => true,
    set: async (field: string, value: unknown) => {
      if (field === 'mode' && (value === 'left-sidebar' || value === 'fullscreen')) {
        mode = value
        actions.push(`config:mode=${value}`)
        updateFormSnapshot()
      }
      return true
    },
    unset: async () => true,
  }

  const BUNDLE_ROWS: Record<string, string[]> = {
    '@miorin/dsh-atlas-workspace': ['workspace-switcher', 'dsh-preview-file-navigation', 'workspace-title-badge', 'workspace-default-preset'],
    '@miorin/dsh-atlas-list': ['dsh-session-list-toggle', 'dsh-session-draft', 'dsh-watched-sessions', 'dsh-background-jobs-sidebar', 'dsh-collapsed-sidebar-status'],
    '@miorin/dsh-atlas-session': [
      'dsh-next-actions', 'dsh-session-caesura', 'dsh-preset-switch', 'dsh-session-sounds',
      'dsh-session-title-history', 'dsh-session-rewind', 'dsh-message-translate',
      'dsh-composer-queue-indicator', 'dsh-auto-pin-session',
    ],
    '@miorin/dsh-atlas-continuity': ['dsh-vcs-panel', 'dsh-sideby-note', 'dsh-resonance'],
    '@miorin/dsh-atlas-visual': [
      'dsh-claudelike-ui', 'dsh-hide-signed-in-card', 'dsh-sidebar-brand',
      'dsh-aggressive-sidebar', 'dsh-subtle-sidebar', 'dsh-sidebar-shortcut-swap', 'dsh-peak-clock',
    ],
  }

  const ctx = {
    effect(install: () => (() => void) | void) {
      const dispose = install()
      if (typeof dispose === 'function') effects.push(dispose)
      return dispose
    },
    on(event: string, listener: () => void) {
      let set = eventListeners.get(event)
      if (!set) { set = new Set(); eventListeners.set(event, set) }
      set.add(listener)
      return () => set!.delete(listener)
    },
    get(key: string) {
      if (key === 'pluginNavigation') {
        return {
          openBundle: (name: string) => { openedBundles.push(name) },
          openList: () => { openedList += 1 },
        }
      }
      return undefined
    },
    locale: {
      register(ns: string, dict: Record<string, Record<string, string>>) {
        locales.set(ns, dict)
        return () => locales.delete(ns)
      },
      bind(ns: string) {
        return (key: string, params?: Record<string, unknown>) => {
          const dict = locales.get(ns)?.[activeLocale] ?? locales.get(ns)?.en ?? {}
          let text = dict[key] ?? key
          if (params) {
            for (const [k, v] of Object.entries(params)) {
              text = text.replaceAll(`{${k}}`, String(v))
            }
          }
          return text
        }
      },
      subscribe(listener: () => void) {
        localeListeners.add(listener)
        return () => localeListeners.delete(listener)
      },
      getSnapshot() {
        return localeSnapshotObj
      },
    },
    slots: {
      inject(_owner: string, register: () => () => void) {
        return register()
      },
      register(options: { name: string; id: string } & Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
        const key = `${options.name}:${options.id}`
        slots.set(key, { name: options.name, options, render })
        return () => slots.delete(key)
      },
    },
    configForms: {
      get: () => form,
    },
    remote: {
      $on: (event: string, listener: () => void) => ctx.on(event, listener),
      pluginManager: {
        async listBundles(...args: unknown[]) {
          const arity = options.listBundlesArity ?? 'strict-030'
          if (arity === 'strict-030' && args.length !== 1) {
            throw new Error(`client api: pluginManager/listBundles expected 1 argument(s), got ${args.length}`)
          }
          if (arity === 'legacy-023' && args.length !== 0) {
            throw new Error(`client api: pluginManager/listBundles expected 0 argument(s), got ${args.length}`)
          }
          if (options.failList === 'throw') throw new Error('transport unavailable')
          if (options.failList) return { ok: false, error: { message: 'boom' } }
          return { ok: true, value: bundles.map(b => ({ ...b })) }
        },
        async listPlugins() {
          if (options.failList) return { ok: false, error: { message: 'boom' } }
          return { ok: true, value: plugins.map(p => ({ ...p })) }
        },
        async installBundle(spec: string) {
          actions.push(`install:${spec}`)
          const rowIds = BUNDLE_ROWS[spec] ?? []
          bundles.push(bundle(spec, rowIds, false, true))
          return { ok: true, value: { changed: true, application: 'applied' } as ChangeResult }
        },
        async setBundleEnabled(name: string, enabled: boolean) {
          actions.push(`bundle:${name}=${enabled}`)
          const idx = bundles.findIndex(b => b.name === name)
          if (idx === -1) return { ok: false, error: { message: 'missing' } }
          const rowIds = bundles[idx]!.rows.map(r => r.rowId)
          bundles[idx] = bundle(name, rowIds, enabled, true)
          if (enabled) {
            for (const rowId of rowIds) {
              if (!plugins.some(p => p.entryId === `entry:${rowId}`)) {
                const defaultOn = name === '@miorin/dsh-atlas-visual'
                  ? (rowId === 'dsh-aggressive-sidebar' || rowId === 'dsh-peak-clock')
                  : name === '@miorin/dsh-atlas-continuity'
                    ? rowId !== 'dsh-resonance'
                    : true
                plugins.push(makePlugin(rowId, defaultOn))
              }
            }
            if (rowIds.includes('dsh-aggressive-sidebar')) {
              modeStatus = 'ready'
              updateFormSnapshot()
            }
          }
          emitEvent('plugin-manager/changed')
          return { ok: true, value: { changed: true, application: 'applied' } as ChangeResult }
        },
        async setPluginEnabled(entryId: PluginEntryId, enabled: boolean) {
          actions.push(`plugin:${entryId}=${enabled}`)
          const target = plugins.find(p => p.entryId === entryId)
          if (target) {
            (target as { enabled: boolean }).enabled = enabled
          }
          emitEvent('plugin-manager/changed')
          return { ok: true, value: { changed: true, application: 'applied' } as ChangeResult }
        },
      },
    },
  }

  plugin.apply(ctx)

  const sectionEntry = slots.get('settings.section:atlas-profile')!
  const iconEntry = slots.get('settings.section.icon:atlas-profile')!
  const denied = options.deniedPermissions ?? new Set<string>()
  const sectionProps = {
    close: () => { closedCount += 1 },
    useRemoteAccess: (perm: string) => !denied.has(perm),
  }

  return {
    ctx,
    effects,
    locales,
    slots,
    sectionEntry,
    iconEntry,
    actions,
    openedBundles,
    getOpenedList: () => openedList,
    getClosedCount: () => closedCount,
    setLocale(next: 'zh' | 'en') {
      activeLocale = next
      localeSnapshotObj = { active: next, revision: localeSnapshotObj.revision + 1 }
      for (const listener of localeListeners) listener()
    },
    renderSection() {
      return sectionEntry.render(sectionProps)
    },
    dispose() {
      for (const d of effects) d()
    },
  }
}

test('declares required Cordis services and complete 8-locale parity', () => {
  assert.deepEqual([...plugin.inject], ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms'])

  const harness = createHarness()
  const labels = harness.locales.get('dsh-atlas-profile')!
  assert.ok(labels !== undefined)
  const baseKeys = Object.keys(labels.en!).sort()
  assert.deepEqual(Object.keys(labels).sort(), ['de', 'en', 'es', 'fr', 'ja', 'pt', 'ru', 'zh'])
  for (const [lang, dict] of Object.entries(labels)) {
    assert.deepEqual(Object.keys(dict).sort(), baseKeys, `locale ${lang} must match en keys`)
    for (const [key, val] of Object.entries(dict)) {
      assert.ok(typeof val === 'string' && val.trim() !== '', `empty label ${lang}.${key}`)
    }
  }
  assert.equal('applyProfile' in labels.en!, false)
  assert.equal(labels.zh?.nav, '模块化改良计划')
  assert.equal(labels.en?.nav, 'Atlas')
  assert.equal(labels.zh?.title, '模块化改良计划')
  assert.equal(labels.en?.title, 'Modular Improvement Plan')
  harness.dispose()
})

test('mounts settings.section and icon at order 5 and cleans up completely on dispose', () => {
  const harness = createHarness()
  assert.equal(harness.sectionEntry.options.id, 'atlas-profile')
  assert.equal(harness.sectionEntry.options.order, 5)
  assert.equal((harness.sectionEntry.options.label as () => string)(), '模块化改良计划')
  assert.equal(harness.iconEntry.options.id, 'atlas-profile')

  harness.setLocale('en')
  assert.equal((harness.sectionEntry.options.label as () => string)(), 'Atlas')

  let iconTree!: ReactTestRenderer
  act(() => {
    iconTree = create(harness.iconEntry.render({ size: 16, active: true }) as never)
  })
  assert.equal(iconTree.root.findByType('svg').props.width, 16)
  act(() => { iconTree.unmount() })

  harness.dispose()
  assert.equal(harness.slots.size, 0)
  assert.equal(harness.locales.size, 0)
})

test('renders profiles, asks confirmation before npm install, converges Balanced preset, and navigates cleanly', async () => {
  const harness = createHarness({
    initialBundles: [bundle('@miorin/dsh-atlas-atlas', ['dsh-atlas-atlas'], true)],
  })
  let renderer!: ReactTestRenderer
  await act(async () => {
    renderer = create(harness.renderSection() as never)
    await Promise.resolve()
    await Promise.resolve()
  })

  // Active status initially Native
  const statusPill = renderer.root.find(node => node.props?.['data-atlas-profile-status'] !== undefined)
  assert.match(String(statusPill.children[0]), /原生精简/)

  // Clicking Balanced opens install confirmation modal first
  const balancedCard = renderer.root.find(node => node.props?.['data-profile'] === 'balanced')
  await act(async () => {
    balancedCard.props.onClick()
  })
  const modal = renderer.root.find(node => node.props?.['data-primitive-modal'] !== undefined)
  const installItems = modal.findAllByType('li').map(li => li.children[0])
  assert.deepEqual(installItems, [
    '@miorin/dsh-atlas-workspace',
    '@miorin/dsh-atlas-session',
    '@miorin/dsh-atlas-list',
  ])

  // Confirm install & apply
  const confirmBtn = modal.findAllByType('button').find(b => b.children.includes('安装并应用'))!
  await act(async () => {
    confirmBtn.props.onClick()
    await new Promise(resolve => setTimeout(resolve, 20))
  })

  assert.ok(harness.actions.includes('install:@miorin/dsh-atlas-workspace'))
  assert.ok(harness.actions.includes('install:@miorin/dsh-atlas-session'))
  assert.ok(harness.actions.includes('install:@miorin/dsh-atlas-list'))
  assert.ok(harness.actions.includes('plugin:entry:dsh-next-actions=false'))
  assert.ok(harness.actions.includes('plugin:entry:dsh-session-sounds=false'))
  assert.ok(harness.actions.includes('plugin:entry:dsh-auto-pin-session=false'))

  const updatedPill = renderer.root.find(node => node.props?.['data-atlas-profile-status'] !== undefined)
  assert.match(String(updatedPill.children[0]), /轻度增益/)

  // Toggle SegmentedControl to fullscreen and verify config write
  const fullscreenTab = renderer.root.find(node => node.props?.['data-segment'] === 'fullscreen')
  await act(async () => {
    fullscreenTab.props.onClick()
  })
  const modal2 = renderer.root.find(node => node.props?.['data-primitive-modal'] !== undefined)
  const confirmBtn2 = modal2.findAllByType('button').find(b => b.children.includes('安装并应用'))!
  await act(async () => {
    confirmBtn2.props.onClick()
    await new Promise(resolve => setTimeout(resolve, 20))
  })
  assert.ok(harness.actions.includes('config:mode=fullscreen'))

  // Escape hatch closes settings and opens dsh-atlas-atlas
  const escapeBtn = renderer.root.find(node => node.props?.['data-atlas-profile-escape'] !== undefined)
  await act(async () => {
    escapeBtn.props.onClick()
  })
  assert.equal(harness.getClosedCount(), 1)
  assert.deepEqual(harness.openedBundles, ['@miorin/dsh-atlas-atlas'])

  harness.dispose()
})

test('handles read-only access and failed inventory load gracefully', async () => {
  const deniedHarness = createHarness({
    deniedPermissions: new Set(['pluginManager/listBundles']),
  })
  let deniedRenderer!: ReactTestRenderer
  await act(async () => {
    deniedRenderer = create(deniedHarness.renderSection() as never)
  })
  assert.match(JSON.stringify(deniedRenderer.toJSON()), /无权读取或调整/)
  deniedHarness.dispose()

  const failedHarness = createHarness({ failList: true })
  let failedRenderer!: ReactTestRenderer
  await act(async () => {
    failedRenderer = create(failedHarness.renderSection() as never)
    await Promise.resolve()
  })
  assert.match(JSON.stringify(failedRenderer.toJSON()), /读取插件状态失败/)
  failedHarness.dispose()

  const thrownHarness = createHarness({ failList: 'throw' })
  let thrownRenderer!: ReactTestRenderer
  await act(async () => {
    thrownRenderer = create(thrownHarness.renderSection() as never)
    await Promise.resolve()
  })
  assert.match(JSON.stringify(thrownRenderer.toJSON()), /读取插件状态失败/)
  thrownHarness.dispose()

  const legacyHarness = createHarness({ listBundlesArity: 'legacy-023' })
  let legacyRenderer!: ReactTestRenderer
  await act(async () => {
    legacyRenderer = create(legacyHarness.renderSection() as never)
    await Promise.resolve()
    await Promise.resolve()
  })
  const legacyJson = JSON.stringify(legacyRenderer.toJSON())
  assert.doesNotMatch(legacyJson, /读取插件状态失败/)
  assert.match(legacyJson, /当前方案：原生精简/)
  legacyHarness.dispose()
})

test('shows partial count, scopes customize link to fine-tune rows, and displays conflict alert with fix button', async () => {
  const harness = createHarness({
    initialBundles: [
      bundle('@miorin/dsh-atlas-session', [
        'dsh-next-actions', 'dsh-session-caesura', 'dsh-preset-switch', 'dsh-session-sounds',
        'dsh-session-title-history', 'dsh-session-rewind', 'dsh-message-translate',
        'dsh-composer-queue-indicator', 'dsh-auto-pin-session',
      ], true),
      bundle('@miorin/dsh-repo-atelier', ['dsh-vcs-panel'], true),
      bundle('@miorin/dsh-atlas-visual', [
        'dsh-claudelike-ui', 'dsh-hide-signed-in-card', 'dsh-sidebar-brand',
        'dsh-aggressive-sidebar', 'dsh-subtle-sidebar', 'dsh-sidebar-shortcut-swap', 'dsh-peak-clock',
      ], true),
    ],
    initialPlugins: [
      makePlugin('dsh-preset-switch', true),
      makePlugin('dsh-session-title-history', true),
      makePlugin('dsh-session-rewind', true),
      makePlugin('dsh-message-translate', true),
      makePlugin('dsh-composer-queue-indicator', false),
      makePlugin('dsh-session-caesura', false),
      makePlugin('dsh-next-actions', false),
      makePlugin('dsh-session-sounds', false),
      makePlugin('dsh-auto-pin-session', false),
      makePlugin('dsh-vcs-panel', true),
      makePlugin('dsh-claudelike-ui', true),
      makePlugin('dsh-hide-signed-in-card', false),
      makePlugin('dsh-sidebar-brand', true),
      makePlugin('dsh-aggressive-sidebar', false),
      makePlugin('dsh-subtle-sidebar', false),
      makePlugin('dsh-sidebar-shortcut-swap', false),
      makePlugin('dsh-peak-clock', false),
    ],
  })

  let renderer!: ReactTestRenderer
  await act(async () => {
    renderer = create(harness.renderSection() as never)
    await Promise.resolve()
    await Promise.resolve()
  })

  // Partial count shown for 4/6 quiet session tools
  const text = JSON.stringify(renderer.toJSON())
  assert.match(text, /已启用 4\/6/)

  // Only sidebarBrand has a customize link (not claudeSkin or vcsPanel)
  const detailLinks = renderer.root.findAll(node => node.props?.['data-atlas-profile-detail'] !== undefined)
  assert.deepEqual(detailLinks.map(n => n.props['data-atlas-profile-detail']), ['@miorin/dsh-atlas-visual'])

  // Dedicated Modes & Workbenches group renders Resonance mode switch
  const modesGroup = renderer.root.find(node => node.props?.['data-group'] === 'modes')
  assert.equal(modesGroup.findByType('h3').children.join(''), '专项模式')
  const resonanceSwitch = modesGroup.find(node => node.props?.role === 'switch' && node.props?.['aria-label'] === '共鸣模式（空间共读）')
  assert.equal(resonanceSwitch.props['aria-checked'], false)

  // Turning on sidebyNote while standalone @miorin/dsh-repo-atelier is active immediately surfaces conflict banner without installing
  const vcsSwitch = renderer.root.find(node => node.props?.role === 'switch' && node.props?.['aria-label'] === '版本工作台（Git / jj）')
  assert.equal(vcsSwitch.props['aria-checked'], true)
  const sidebySwitch = renderer.root.find(node => node.props?.role === 'switch' && node.props?.['aria-label'] === '工作区边记部')
  await act(async () => {
    sidebySwitch.props.onClick()
    await new Promise(resolve => setTimeout(resolve, 20))
  })
  const alertEl = renderer.root.find(node => node.props?.role === 'alert')
  assert.match(alertEl.findByType('span').children.join(''), /@miorin\/dsh-repo-atelier/)

  const fixBtn = alertEl.findByType('button')
  await act(async () => {
    fixBtn.props.onClick()
  })
  assert.equal(harness.getClosedCount(), 1)
  assert.equal(harness.getOpenedList(), 1)

  harness.dispose()
})
