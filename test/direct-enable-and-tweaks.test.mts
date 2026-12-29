import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { atlasSettings } from '../index.js'
import {
  buildApplyCommand, evaluatePlan, parseInstallPreviewResponse, parsePreviewInstallsCommand,
  restoreBaselineDraft, searchPlan, selectCommonPresetsDraft, selectItemDraft, toggleGroupDraft, togglePresetDraft,
  type StandaloneSnapshot,
} from '../lib/planner.js'
import { BUNDLED_PACKAGE_FALLBACKS, bundledFallbackItems, fallbackFlagsOf, isStandaloneOwner, isTweakOwner, standardGroups } from '../lib/presets.js'
import { createStandaloneStore } from '../lib/standalone-store.js'

function makeHostFixture(opts: {
  runtime?: string
  inspect?: (spec: string) => Promise<any>
  defaultDisabledOwners?: readonly string[]
  omitDeclarationOwners?: readonly string[]
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-profile-direct-'))
  if (opts.runtime) {
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: opts.runtime }))
  }
  const bundles = new Map<string, { installed: boolean; enabled: boolean; version: string; rowId: string; entryId: string }>()
  const plugins = new Map<string, { enabled: boolean; fiberPhase: 'active' | null }>()
  const inspected: string[] = []
  const installedCalls: Array<{ spec: string; options: any }> = []
  const cleanups: Array<() => void> = []
  let registry: string | null = 'https://registry.npmjs.org/'
  const dirFor = (owner: string) => join(root, owner.replace('/', '__'))

  const writeRealDecl = (owner: string, extraReq = false) => {
    const dir = dirFor(owner)
    mkdirSync(join(dir, 'atlas'), { recursive: true })
    const raw = structuredClone(BUNDLED_PACKAGE_FALLBACKS[owner].declaration()) as any
    if (extraReq) {
      raw.items[0].options[0].requires = [{ item: '@extra/dep#x', option: 'on' }]
    }
    writeFileSync(join(dir, 'atlas/settings.json'), JSON.stringify(raw))
  }

  const ctx: any = {
    get: (k: string) => k === 'profileContext' ? { installAnchor: join(root, 'package.json'), dir: root } : undefined,
    effect: (fn: () => () => void) => cleanups.push(fn()),
    pluginManager: {
      listBundles: async () => [...bundles.entries()].map(([name, b]) => ({
        name, installed: b.installed, enabled: b.enabled, version: b.version,
        rows: [{ rowId: b.rowId, entryId: b.entryId, moduleName: name }], overrides: [],
      })),
      listPlugins: async () => [...bundles.entries()].filter(([, b]) => b.enabled).map(([name, b]) => {
        const p = plugins.get(name) ?? { enabled: true, fiberPhase: 'active' as const }
        return { moduleName: name, entryId: b.entryId, patchId: b.rowId, enabled: p.enabled, fiberPhase: p.fiberPhase }
      }),
      registries: async () => ({ registry, resolved: registry, fallbackRegistries: [] }),
      inspect: opts.inspect ? async (spec: string) => { inspected.push(spec); return opts.inspect!(spec) } : undefined,
      installBundle: async (spec: string, options: any) => {
        installedCalls.push({ spec, options })
        const owner = options.expected?.name ?? spec.replace(/@[^@]+$/, '')
        const version = options.expected?.version ?? '0.1.0'
        mkdirSync(dirFor(owner), { recursive: true })
        if (!opts.omitDeclarationOwners?.includes(owner)) writeRealDecl(owner)
        bundles.set(owner, { installed: true, enabled: options.enabled !== false, version, rowId: `row-${owner}`, entryId: `entry-${owner}` })
        const startDisabled = opts.defaultDisabledOwners?.includes(owner) ?? false
        if (options.enabled !== false) {
          plugins.set(owner, { enabled: !startDisabled, fiberPhase: startDisabled ? null : 'active' })
        }
        return { application: 'applied' }
      },
      setBundleEnabled: async (owner: string, enabled: boolean) => {
        const b = bundles.get(owner)
        assert.ok(b, `missing bundle ${owner}`)
        b.enabled = enabled
        const startDisabled = opts.defaultDisabledOwners?.includes(owner) ?? false
        if (enabled && !plugins.has(owner)) {
          plugins.set(owner, { enabled: !startDisabled, fiberPhase: startDisabled ? null : 'active' })
        }
        return { application: 'applied' }
      },
      setPluginEnabled: async (entryId: string, enabled: boolean) => {
        const match = [...bundles.entries()].find(([, b]) => b.entryId === entryId)
        assert.ok(match, `missing plugin entry ${entryId}`)
        plugins.set(match[0], { enabled, fiberPhase: enabled ? 'active' : null })
        return { application: 'applied' }
      },
    },
  }
  const svc = atlasSettings(ctx, dirFor)
  /** An installed, running package whose declaration went through `edit`, such as an older release. */
  const seedInstalled = (owner: string, edit: (raw: any) => void) => {
    const dir = dirFor(owner), raw = structuredClone(BUNDLED_PACKAGE_FALLBACKS[owner].declaration()) as any
    edit(raw)
    mkdirSync(join(dir, 'atlas'), { recursive: true })
    writeFileSync(join(dir, 'atlas/settings.json'), JSON.stringify(raw))
    bundles.set(owner, { installed: true, enabled: true, version: '0.1.0', rowId: `row-${owner}`, entryId: `entry-${owner}` })
    plugins.set(owner, { enabled: true, fiberPhase: 'active' })
  }
  return {
    svc, inspected, installedCalls, writeRealDecl, seedInstalled,
    setRegistry: (next: string | null) => { registry = next },
    close: () => { cleanups.forEach(fn => fn()); rmSync(root, { recursive: true, force: true }) },
  }
}

test('bundled catalog covers 66 plugins (22 core + 38 tweaks + 6 standalone) across 9 purpose groups', () => {
  assert.equal(Object.keys(BUNDLED_PACKAGE_FALLBACKS).length, 66)
  assert.equal(Object.keys(BUNDLED_PACKAGE_FALLBACKS).filter(isStandaloneOwner).length, 6)
  const groups = standardGroups('zh')
  assert.equal(groups.length, 9)
  assert.ok(groups.some(g => g.id === '@miorin/dsh-atlas-profile#voice' && g.title === '语音与文字处理'))
  const tweakOwners = Object.keys(BUNDLED_PACKAGE_FALLBACKS).filter(isTweakOwner)
  assert.equal(tweakOwners.length, 38)
  // Desktop input is a core multi-platform plugin in #voice with a workflow notice, not a tweak.
  assert.equal(isTweakOwner('@miorin/dsh-desktop-input'), false)
  assert.deepEqual(fallbackFlagsOf('@miorin/dsh-desktop-input', 'en').platforms, ['macos', 'windows', 'linux'])
  // Phone composer tweaks declare mobile platform so group switches never pull them in.
  for (const tweak of ['collapse', 'focus']) assert.deepEqual(fallbackFlagsOf(`@miorin/dsh-mobile-composer-${tweak}`, 'en').platforms, ['mobile'])
})

test('workspace commands is an independent switch with a notice and a menu landmark before installation', () => {
  const owner = '@miorin/dsh-workspace-commands'
  assert.ok(isStandaloneOwner(owner))
  const [item] = bundledFallbackItems(owner, 'zh')
  assert.equal(item.id, `${owner}#enabled`)
  assert.equal(item.control, 'switch')
  assert.equal(item.group, '@miorin/dsh-atlas-profile#workspace')
  assert.deepEqual(item.surface, ['titlebar', 'composer', 'right'])
  assert.equal(item.landmark?.anchor, 'workspace-commands')
  assert.equal(item.cautions?.[0].kind, 'impact')
  assert.deepEqual(item.options.map(o => o.target.enabled), [true, false])
})

test('previewInstalls resolves DSH release-line versions, issues per-owner tickets, and directly enables legacy and default-disabled bundles', async t => {
  const legacyOwner = '@miorin/dsh-session-title-history'
  const reduceMotion = '@miorin/dsh-reduce-motion'
  const host = makeHostFixture({
    runtime: '0.3.0-rc.4',
    defaultDisabledOwners: [reduceMotion],
    omitDeclarationOwners: [legacyOwner],
    inspect: async spec => {
      if (spec.endsWith('@dsh-0.3.0')) return { status: 'refused', problem: 'not-found', reason: 'missing tag' }
      const owner = spec.slice(0, spec.lastIndexOf('@'))
      return {
        status: 'accepted', kind: 'registry', name: owner,
        version: owner === legacyOwner ? '0.1.9' : '0.1.2',
        bundle: true, registry: 'https://registry.npmjs.org/',
      }
    },
  })
  t.after(() => host.close())

  // Wire validator accepts valid preview-installs command and rejects empty/bad ones.
  assert.deepEqual(
    parsePreviewInstallsCommand({ version: 1, action: 'preview-installs', locale: 'zh', owners: [legacyOwner, reduceMotion, legacyOwner] }),
    { version: 1, action: 'preview-installs', locale: 'zh', owners: [legacyOwner, reduceMotion] },
  )
  assert.throws(() => parsePreviewInstallsCommand({ version: 1, action: 'preview-installs', locale: 'zh', owners: [] }))

  const snap = await host.svc.snapshot('zh')
  const preview = parseInstallPreviewResponse(await host.svc.previewInstalls('zh', [legacyOwner, reduceMotion]))
  assert.equal(preview.status, 'ready')
  assert.ok(preview.ticket)
  assert.deepEqual(preview.packages, [
    { owner: legacyOwner, status: 'ready', version: '0.1.9', registry: 'https://registry.npmjs.org/' },
    { owner: reduceMotion, status: 'ready', version: '0.1.2', registry: 'https://registry.npmjs.org/' },
  ])
  assert.deepEqual([...host.inspected].sort(), [
    `${legacyOwner}@dsh-0.3.0`, `${legacyOwner}@latest`,
    `${reduceMotion}@dsh-0.3.0`, `${reduceMotion}@latest`,
  ].sort())

  const resolved: Record<string, { version: string; registry?: string }> = {
    [legacyOwner]: { version: '0.1.9', registry: 'https://registry.npmjs.org/' },
    [reduceMotion]: { version: '0.1.2', registry: 'https://registry.npmjs.org/' },
  }
  let draft = selectItemDraft(snap, {}, {}, `${legacyOwner}#enabled`, 'on')
  draft = selectItemDraft(snap, {}, draft, `${reduceMotion}#enabled`, 'on')
  const plan = evaluatePlan(snap, {}, draft)

  // Apply progressively one owner per call using the same confirmed batch ticket.
  for (const ch of plan.changes) {
    const singlePlan = { ...plan, changes: [ch], installs: plan.installs.filter(i => i.owner === ch.owner) }
    const cmd = buildApplyCommand(snap, singlePlan, preview.ticket, resolved)
    const res = await host.svc.apply(cmd)
    assert.equal(res.status, 'applied', `${ch.owner} should install and enable cleanly`)
    assert.equal(res.outcomes[0].status, 'applied')
  }

  // Both the legacy bundle without atlas/settings.json AND the default-disabled bundle are installed, ACTIVE, and still visible in snapshot!
  const after = await host.svc.snapshot('zh')
  assert.equal(after.bundles[legacyOwner]?.rowState, 'active')
  assert.equal(after.bundles[reduceMotion]?.rowState, 'active')
  assert.ok(after.items.some(i => i.id === `${legacyOwner}#enabled` && i.source === 'installed'))
  assert.ok(after.items.some(i => i.id === `${reduceMotion}#enabled` && i.source === 'installed'))
  assert.equal(host.installedCalls.every(c => c.options.saveExact === true), true)
  assert.deepEqual(host.installedCalls.map(c => c.spec).sort(), [
    `${legacyOwner}@0.1.9`,
    `${reduceMotion}@0.1.2`,
  ].sort())
})

test('previewInstalls rejects registry drift before installing and single-pass store apply writes device preference after install', async t => {
  const listOwner = '@miorin/dsh-session-list-toggle'
  const host = makeHostFixture({
    runtime: '0.3.0-rc.4',
    inspect: async spec => {
      const owner = spec.slice(0, spec.lastIndexOf('@'))
      return { status: 'accepted', kind: 'registry', name: owner, version: '0.1.4', bundle: true, registry: 'https://registry.npmjs.org/' }
    },
  })
  t.after(() => host.close())

  // Hosts without pluginManager.inspect fail preview instead of inventing an offline version.
  const noInspect = makeHostFixture()
  t.after(() => noInspect.close())
  const unavailablePreview = await noInspect.svc.previewInstalls('zh', ['@miorin/dsh-reduce-motion'])
  assert.equal(unavailablePreview.status, 'failed')
  assert.equal(unavailablePreview.ticket, undefined)
  assert.deepEqual(unavailablePreview.packages, [{ owner: '@miorin/dsh-reduce-motion', status: 'failed', reason: 'unavailable' }])

  // 1. Registry drift check on ticketed apply.
  const initialSnap = await host.svc.snapshot('zh')
  const driftPreview = await host.svc.previewInstalls('zh', [listOwner])
  assert.equal(driftPreview.status, 'ready')
  host.setRegistry('https://mirror.example/')
  const driftPlan = evaluatePlan(initialSnap, {}, selectItemDraft(initialSnap, {}, {}, `${listOwner}#enabled`, 'on'))
  const driftRes = await host.svc.apply(buildApplyCommand(initialSnap, driftPlan, driftPreview.ticket, {
    [listOwner]: { version: '0.1.4', registry: 'https://registry.npmjs.org/' },
  }))
  assert.equal(driftRes.status, 'conflict')
  assert.equal(host.installedCalls.length, 0)
  host.setRegistry('https://registry.npmjs.org/')

  // 2. Single-pass install + enable + device preference write via standalone store!
  const injections = new Map<string, (scope: { get(k: string): unknown }) => () => void>()
  const writes: string[] = []
  let savedView: { state: 'inherited' | 'explicit'; value: string } = { state: 'inherited', value: 'attention' }
  const progressSeen: Array<{ current: number; total: number; phase: string }> = []
  const store = createStandaloneStore(
    (key, install) => {
      injections.set(key, install)
      return () => { injections.delete(key) }
    },
    {
      fetchSnapshot: locale => host.svc.snapshot(locale),
      previewInstalls: (locale, owners) => host.svc.previewInstalls(locale, owners),
      applyHost: async cmd => {
        const res = await host.svc.apply(cmd)
        // Simulate DSH hot-loading the newly enabled client plugin right after host enables it.
        if (res.status === 'applied' && cmd.operations.some(op => op.owner === listOwner && op.target.enabled === true)) {
          setTimeout(() => {
            const key = `atlas:${listOwner}#default-view`
            const svc = {
              version: 1,
              view: {
                read: () => savedView,
                write: (v: string) => { writes.push(v); savedView = { state: 'explicit', value: v } },
              },
            }
            injections.get(key)?.({ get: (k: string) => k === key ? svc : undefined })
          }, 15)
        }
        return res
      },
    },
  )
  t.after(() => store.dispose())
  store.subscribe(() => {
    const p = store.snapshot().applyingProgress
    if (p) progressSeen.push({ current: p.current, total: p.total, phase: p.phase })
  })

  await store.refresh('zh')
  // Stage both enabling dsh-session-list-toggle AND changing its default-view in one single draft!
  store.selectItem(`${listOwner}#enabled`, 'on')
  store.selectItem(`${listOwner}#default-view`, 'collapsed')
  const staged = store.snapshot().plan!
  assert.equal(staged.canApply, true)
  assert.deepEqual(staged.conflicts, [])
  assert.equal(staged.changes.length, 2)

  const preview = await store.previewInstalls([listOwner])
  assert.equal(preview.status, 'ready')
  await store.apply(preview.ticket, { [listOwner]: { version: '0.1.4', registry: 'https://registry.npmjs.org/' } })

  const done = store.snapshot()
  assert.equal(done.notice?.status, 'applied')
  assert.equal(done.notice?.count, 2)
  assert.deepEqual(writes, ['collapsed'])
  assert.equal(done.snapshot?.bundles[listOwner]?.rowState, 'active')
  assert.deepEqual(done.devicePrefs[`${listOwner}#default-view`]?.saved.view, { state: 'explicit', value: 'collapsed' })
  assert.ok(progressSeen.some(p => p.current === 1 && p.total === 2 && p.phase === 'installing'))
  assert.ok(progressSeen.some(p => p.current === 2 && p.total === 2 && p.phase === 'applying'))
})

test('unified group toggle, incremental preset installs, restoreBaselineDraft and selectCommonPresetsDraft work cleanly', async t => {
  const host = makeHostFixture()
  t.after(() => host.close())
  const snap: StandaloneSnapshot = await host.svc.snapshot('zh')

  // Toggling lightweight switches in the activity group pulls in whale-post's required Activity hub automatically.
  const activityTweaks = snap.items
    .filter(i => i.group === '@miorin/dsh-atlas-profile#activity' && i.tweak && !i.platforms && i.control === 'switch')
    .map(i => i.id)
  const activityDraft = toggleGroupDraft(snap, {}, {}, activityTweaks, true)
  const activityPlan = evaluatePlan(snap, {}, activityDraft)
  assert.equal(activityPlan.canApply, true)
  assert.ok(activityPlan.installs.some(i => i.owner === '@miorin/dsh-activity-hub'))
  assert.ok(activityPlan.installs.some(i => i.owner === '@miorin/dsh-whale-post'))

  // Search matches unified group titles and member titles.
  assert.ok(searchPlan(snap, '插件管理').itemIds.has('@miorin/dsh-plugin-search#enabled'))
  assert.ok(searchPlan(snap, '浮鲸传信').itemIds.has('@miorin/dsh-whale-post#enabled'))

  // Incremental preset install accounting deduplicates the shared activity-hub bundle.
  const inboxDraft = togglePresetDraft(snap, {}, {}, 'sidebar-inbox', true)
  const afterInbox = evaluatePlan(snap, {}, inboxDraft)
  const inboxEval = afterInbox.presets.find(p => p.preset.id === 'sidebar-inbox')!
  const bgEval = afterInbox.presets.find(p => p.preset.id === 'background')!
  assert.equal(inboxEval.installOwners.length, 1)
  assert.equal(bgEval.sharedInstallOwners.length, 1)
  assert.deepEqual(bgEval.additionalInstallOwners, ['@miorin/dsh-collapsed-sidebar-status', '@miorin/dsh-session-sounds'])

  // restoreBaselineDraft stages old values into draft without mutating host state.
  const restored = restoreBaselineDraft(snap, {}, [{ itemId: '@miorin/dsh-session-title-history#enabled', optionId: 'on' }])
  assert.equal(Object.keys(restored).length, 1)
  assert.equal(restored['@miorin/dsh-session-title-history#enabled'].source, 'restore')

  // Away from a phone, quick-select stages the common presets for every device that need no caution and leaves the others alone (9 packages including the hub).
  const desktopPlan = evaluatePlan(snap, {}, selectCommonPresetsDraft(snap, {}, {}, 'macos'))
  assert.equal(desktopPlan.canApply, true)
  assert.equal(desktopPlan.installs.length, 9)
  assert.deepEqual(desktopPlan.presets.filter(p => p.previewState !== 'on').map(p => p.preset.id), ['sidebar-inbox', 'changes', 'continue', 'session-list', 'models', 'reading', 'notes', 'voice', 'mobile'])
  assert.equal(evaluatePlan(snap, {}, selectCommonPresetsDraft(snap, {}, {})).installs.length, 9)

  // On a phone it adds the phone preset as well (12 packages), still with zero conflicts.
  const allPresetsPlan = evaluatePlan(snap, {}, selectCommonPresetsDraft(snap, {}, {}, 'mobile'))
  assert.equal(allPresetsPlan.canApply, true)
  assert.equal(allPresetsPlan.installs.length, 12)
  assert.equal(allPresetsPlan.presets.find(p => p.preset.id === 'mobile')!.previewState, 'on')

  // Choosing every preset on top still has no conflict.
  const everything = evaluatePlan(snap, {}, snap.presets.reduce((d, p) => togglePresetDraft(snap, {}, d, p.id, true), {}))
  assert.equal(everything.canApply, true)
  assert.ok(everything.presets.every(p => p.previewState === 'on'))

  // Sanity: selecting a single preset still matches togglePresetDraft.
  const focusPlan = evaluatePlan(snap, {}, togglePresetDraft(snap, {}, {}, 'focus', true))
  assert.equal(focusPlan.installs.length, 3)
})

test('installed settings carry their own cautions, and versions without flags keep the bundled ones', async t => {
  const host = makeHostFixture()
  t.after(() => host.close())
  const pin = '@miorin/dsh-auto-pin-session', sidebar = '@miorin/dsh-aggressive-sidebar'
  host.seedInstalled(pin, raw => { delete raw.flags })
  host.seedInstalled(sidebar, raw => { raw.flags = { experimental: true } })
  const snap: StandaloneSnapshot = await host.svc.snapshot('zh')
  const item = (from: StandaloneSnapshot, owner: string) => from.items.find(i => i.owner === owner && i.source === 'installed')
  assert.equal(item(snap, pin)?.cautions?.[0].kind, 'impact')
  assert.deepEqual(item(snap, sidebar)!.cautions, [{ kind: 'experimental' }])

  // Flags Profile cannot read keep only that package's settings out.
  host.seedInstalled(sidebar, raw => { raw.flags = { experimental: 'yes' } })
  const broken: StandaloneSnapshot = await host.svc.snapshot('zh')
  assert.ok(!item(broken, sidebar))
  assert.ok(item(broken, pin))
})

test('an installed declaration decides the platforms, and one without the flag keeps the bundled platforms', async t => {
  const host = makeHostFixture()
  t.after(() => host.close())
  const swipe = '@miorin/dsh-mobile-swipe-back', sidebar = '@miorin/dsh-mobile-full-sidebar'
  // An older swipe back release lacks the flag. A full-width sidebar build claims macOS instead of phones.
  host.seedInstalled(swipe, raw => { delete raw.flags })
  host.seedInstalled(sidebar, raw => { raw.flags = { platforms: ['macos'] } })
  const snap: StandaloneSnapshot = await host.svc.snapshot('zh')
  const setting = (id: string) => snap.items.find(i => i.id === id)
  assert.equal(setting(`${swipe}#enabled`)?.source, 'installed')
  assert.deepEqual(setting(`${swipe}#enabled`)?.platforms, ['mobile'])
  assert.deepEqual(setting(`${sidebar}#enabled`)?.platforms, ['macos'])

  // An invalid platform only takes down that package's settings.
  host.seedInstalled(sidebar, raw => { raw.flags = { platforms: ['ios'] } })
  const broken: StandaloneSnapshot = await host.svc.snapshot('zh')
  assert.equal(broken.items.some(i => i.id === `${sidebar}#enabled` && i.source === 'installed'), false)
  assert.deepEqual(broken.items.find(i => i.id === `${swipe}#enabled`)?.platforms, ['mobile'])
})
