import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { BundleInfo, ChangeResult, PluginEntryId, PluginInfo, RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import * as hostMod from '../index.js'
import {
  AGGRESSIVE_SIDEBAR_ENTRY_ID as sidebar,
  ATLAS_BUNDLES,
  ATLAS_MANAGER_PACKAGE,
  ATLAS_MEMBERS,
  ATLAS_TOPICS,
  MEMBER_BY_ROW_ID,
  membersOfTopic,
  type AggressiveOpeningMode,
} from '../lib/catalog.js'
import {
  buildMutationPlan,
  executeMutationPlan,
  inspectProfileState,
  listAllBundles,
  type MutationPlan,
  type ProfileManagerClient,
  type RightSidebarConfigWriter,
} from '../lib/planner.js'

const { visual, continuity } = ATLAS_BUNDLES
const quietMenu = 'dsh-quiet-context-menu'
const vcs = 'dsh-vcs-panel'
const standaloneVcs = '@miorin/dsh-repo-atelier'
const resonance = 'dsh-resonance'
const future = 'dsh-new-member'
const mac = { isMacOS: true }

function moduleOf(id: string): string {
  return MEMBER_BY_ROW_ID.get(id)?.packageName ?? `@miorin/${id}`
}

function bundle(name: string, rowIds: readonly string[], overrides: Partial<BundleInfo> = {}): BundleInfo {
  const enabled = overrides.enabled ?? false
  const installed = overrides.installed ?? true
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
      moduleName: moduleOf(rowId),
      ...(enabled ? { entryId: `entry:${rowId}` as PluginEntryId } : {}),
    })),
    overrides: [],
    ...overrides,
  }
}

function plugin(rowId: string, enabled: boolean, extra: Partial<PluginInfo> = {}): PluginInfo {
  return {
    entryId: `entry:${rowId}` as PluginEntryId,
    moduleName: moduleOf(rowId),
    enabled,
    fiberPhase: enabled ? 'active' : null,
    patchId: rowId,
    ...extra,
  } as PluginInfo
}

function ok<T>(value: T): RemoteResult<T> {
  return { ok: true, value }
}

function applied(target: string, changed = true): ChangeResult {
  return { target, stage: 'enable', changed, application: 'applied' }
}

function makeManager(initial: BundleInfo[] = [], overrides: PluginInfo[] = []) {
  const bundles = new Map(initial.map(item => [item.name, item]))
  const entries = new Map(overrides.map(item => [item.entryId, item]))
  const log: string[] = []
  const progress: string[] = []

  function loadRows(item: BundleInfo) {
    for (const row of item.rows) {
      if (row.entryId && !entries.has(row.entryId)) {
        const enabled = MEMBER_BY_ROW_ID.get(row.rowId)?.defaultInBundle ?? true
        entries.set(row.entryId, plugin(row.rowId, enabled, { moduleName: row.moduleName }))
      }
    }
  }
  for (const item of initial) loadRows(item)
  const inventory = () => ({ bundles: [...bundles.values()], plugins: [...entries.values()] })
  const manager: ProfileManagerClient = {
    async listBundles(...args: unknown[]) {
      assert.deepEqual(args, [{}])
      return ok(inventory().bundles)
    },
    async listPlugins() { return ok(inventory().plugins) },
    async installBundle(name, options) {
      assert.deepEqual(options, { enabled: false, saveExact: true, registry: 'https://registry.npmjs.org/' })
      log.push(`install:${name}`)
      const topic = ATLAS_TOPICS.find(key => ATLAS_BUNDLES[key] === name)!
      bundles.set(name, bundle(name, [...membersOfTopic(topic).map(member => member.rowId), name.split('/')[1]!]))
      return ok(applied(name))
    },
    async setBundleEnabled(name, enabled) {
      log.push(`bundle:${name}=${enabled}`)
      const previous = bundles.get(name)!
      const next = {
        ...previous, enabled,
        rows: previous.rows.map(({ rowId, moduleName }) => ({
          rowId, moduleName, ...(enabled && { entryId: `entry:${rowId}` as PluginEntryId }),
        })),
      }
      bundles.set(name, next)
      if (enabled) loadRows(next)
      else for (const row of previous.rows) if (row.entryId) entries.delete(row.entryId)
      return ok(applied(name, previous.enabled !== enabled))
    },
    async setPluginEnabled(entryId, enabled) {
      log.push(`plugin:${entryId}=${enabled}`)
      const previous = entries.get(entryId)!
      assert.ok(previous)
      entries.set(entryId, { ...previous, enabled, fiberPhase: enabled ? 'active' : null })
      return ok(applied(entryId, previous.enabled !== enabled))
    },
  }
  const plan = (rows: Record<string, boolean>, mode?: AggressiveOpeningMode) => {
    const state = inventory()
    return buildMutationPlan(new Map(Object.entries(rows)), mode, state.bundles, state.plugins)
  }
  const write: RightSidebarConfigWriter = async mode => {
    log.push(`config:${mode}`)
    return 'applied'
  }
  const run = (request: MutationPlan, save = write) => executeMutationPlan(manager, request, save, stage => progress.push(stage))
  const enabled = (id: string) => entries.get(`entry:${id}` as PluginEntryId)?.enabled
  return { manager, inventory, plan, run, enabled, log, progress, bundles, entries }
}

test('host entry exports package name and inert apply()', () => {
  assert.equal(hostMod.name, '@miorin/dsh-atlas-profile')
  assert.equal(typeof hostMod.apply, 'function')
  hostMod.apply()
})

test('inspection uses actual enabled providers, sidebar mode and installed manager/mobile bundles', () => {
  const empty = inspectProfileState([], [], undefined, mac)
  assert.equal(empty.rows.size, ATLAS_MEMBERS.length)
  assert.equal(empty.rightSidebar, 'split')
  assert.equal(empty.managerInstalled, false)
  assert.equal(empty.mobileVisible, false)
  assert.equal(inspectProfileState([], [], undefined, { ...mac, isMobileViewport: true }).mobileVisible, true)

  const bundles = [
    bundle(continuity, [vcs, resonance]),
    bundle(standaloneVcs, [vcs], { enabled: true }),
    bundle(ATLAS_MANAGER_PACKAGE, ['dsh-atlas-atlas'], { enabled: true }),
    bundle(ATLAS_BUNDLES.mobile, ['dsh-swipe-back']),
    bundle(visual, [sidebar, quietMenu], { enabled: true }),
  ]
  const plugins = [plugin(vcs, true), plugin(sidebar, true), plugin(quietMenu, false)]
  const state = inspectProfileState(bundles, plugins, 'fullscreen', mac)
  assert.equal(state.rows.get(vcs)?.providerKind, 'standalone')
  assert.equal(state.rows.get(vcs)?.providerBundle, standaloneVcs)
  assert.equal(state.rows.get(vcs)?.enabled, true)
  assert.equal(state.rows.get(resonance)?.enabled, false)
  assert.equal(state.rows.get(resonance)?.installed, true)
  assert.equal(state.rows.get(quietMenu)?.providerKind, 'atlas')
  assert.equal(state.rows.get(quietMenu)?.enabled, false)
  assert.equal(state.managerInstalled, true)
  assert.equal(state.mobileVisible, true)
  assert.equal(state.rightSidebar, 'fullscreen')
  assert.equal(inspectProfileState(bundles, plugins, undefined, mac).rightSidebar, 'left-sidebar')
})

test('turning off the sidebar never deactivates an Atlas or changes quiet menu and future siblings', async () => {
  for (const ids of [[sidebar], [sidebar, quietMenu], [sidebar, future], [sidebar, quietMenu, future]]) {
    const h = makeManager([bundle(visual, ids, { enabled: true })])
    const split = h.plan({ [sidebar]: false })
    assert.deepEqual([...split.rowTargets], [[sidebar, false]])
    assert.deepEqual(await h.run(split), { ok: true })
    assert.equal(h.bundles.get(visual)?.enabled, true)
    assert.deepEqual(h.log, [`plugin:entry:${sidebar}=false`])
    for (const sibling of ids.slice(1)) assert.equal(h.enabled(sibling), true)
    assert.deepEqual(await h.run(h.plan({ [sidebar]: false })), { ok: true })
    assert.equal(h.log.length, 1)
  }
})

test('mixing startup, search, history, counts, file preview and sidebar choices preserves the earlier changes', async () => {
  const h = makeManager([
    bundle(visual, ['dsh-subtle-sidebar', sidebar, quietMenu, future], { enabled: true }),
    bundle(ATLAS_BUNDLES.workspace, ['workspace-switcher', 'dsh-preview-file-navigation', 'workspace-title-badge'], { enabled: true }),
  ], [plugin(sidebar, false), plugin('workspace-switcher', false), plugin('dsh-preview-file-navigation', false)])
  const first = {
    'dsh-subtle-sidebar': true,
    'workspace-switcher': true,
    'dsh-session-title-history': true,
    'dsh-collapsed-sidebar-status': true,
  }
  const initial = h.plan(first)
  assert.deepEqual(initial.installBundles, [ATLAS_BUNDLES.session, ATLAS_BUNDLES.list])
  assert.deepEqual(await h.run(initial), { ok: true })
  for (const id of Object.keys(first)) assert.equal(h.enabled(id), true)
  assert.equal(h.enabled('dsh-session-workspace-label'), false)
  assert.equal(h.enabled('dsh-next-actions'), false)
  assert.equal(h.enabled('workspace-title-badge'), true)
  h.log.length = 0
  const second = h.plan({ 'dsh-preview-file-navigation': true, [sidebar]: true }, 'left-sidebar')
  assert.deepEqual(second.installBundles, [])
  assert.deepEqual(await h.run(second), { ok: true })
  assert.deepEqual(h.log, ['plugin:entry:dsh-preview-file-navigation=true', `plugin:entry:${sidebar}=true`, 'config:left-sidebar'])
  for (const id of [...Object.keys(first), quietMenu, future]) assert.equal(h.enabled(id), true)
  h.log.length = 0
  assert.deepEqual(await h.run(h.plan({ 'dsh-preview-file-navigation': false, [sidebar]: false })), { ok: true })
  assert.deepEqual(h.log, ['plugin:entry:dsh-preview-file-navigation=false', `plugin:entry:${sidebar}=false`])
  for (const id of [...Object.keys(first), quietMenu, future]) assert.equal(h.enabled(id), true)
})

test('fresh installation activates only the chosen functions and preserves the aggregate runtime', async () => {
  const h = makeManager()
  const request = h.plan({ [sidebar]: true }, 'fullscreen')
  assert.deepEqual(request.installBundles, [visual])
  assert.deepEqual(request.bundleEnable, [visual])
  assert.deepEqual([...request.rowTargets], [[sidebar, true]])
  assert.deepEqual(await h.run(request), { ok: true })
  assert.deepEqual(h.progress, ['installing', 'applying', 'configuring'])
  assert.deepEqual(h.log, [
    `install:${visual}`, `bundle:${visual}=true`, 'plugin:entry:dsh-peak-clock=false',
    `plugin:entry:${quietMenu}=false`, 'config:fullscreen',
  ])
  assert.equal(h.enabled('dsh-atlas-visual'), true)
  for (const member of membersOfTopic('visual')) assert.equal(h.enabled(member.rowId), member.rowId === sidebar)
})

test('fresh and inactive bundles reconcile actual unknown rows, settings subpaths and opt-in defaults', async () => {
  const dormant = bundle(continuity, [vcs, resonance, future, 'dsh-atlas-continuity', 'aggregate-settings'])
  dormant.rows.at(-1)!.moduleName = `${continuity}/settings`
  for (const installed of [false, true]) {
    const h = makeManager(installed ? [dormant] : [])
    h.manager.installBundle = async () => {
      h.bundles.set(continuity, dormant)
      return ok(applied(continuity))
    }
    const request = h.plan({ [resonance]: true })
    assert.deepEqual(request.installBundles, installed ? [] : [continuity])
    assert.deepEqual(await h.run(request), { ok: true })
    assert.deepEqual(h.log, [
      `bundle:${continuity}=true`, `plugin:entry:${vcs}=false`,
      `plugin:entry:${future}=false`, `plugin:entry:${resonance}=true`,
    ])
    assert.equal(h.enabled('dsh-atlas-continuity'), true)
    assert.equal(h.enabled('aggregate-settings'), true)
  }
})

test('selected and dormant standalone providers are reused without disabling the layer on restore', async () => {
  for (const id of [vcs, resonance, 'workspace-switcher']) {
    const name = moduleOf(id)
    const h = makeManager([bundle(name, [id])])
    const request = h.plan({ [id]: true })
    assert.deepEqual(request.installBundles, [])
    assert.deepEqual(request.bundleEnable, [name])
    assert.deepEqual(await h.run(request), { ok: true })
    assert.equal(h.enabled(id), true)
    h.log.length = 0
    assert.deepEqual(await h.run(h.plan({ [id]: false })), { ok: true })
    assert.deepEqual(await h.run(h.plan({ [id]: true })), { ok: true })
    assert.deepEqual(h.log, [`plugin:entry:${id}=false`, `plugin:entry:${id}=true`])
    assert.equal(h.bundles.get(name)?.enabled, true)
  }
})

test('active providers reserve even disabled rows, and unrelated disabled bundles do not conflict', async () => {
  for (const [id, requested, targetBundle] of [
    [vcs, resonance, continuity], [resonance, vcs, continuity],
    ['dsh-iceberg', 'workspace-switcher', ATLAS_BUNDLES.workspace],
    ['dsh-archived-session-viewer', 'dsh-session-title-history', ATLAS_BUNDLES.session],
    ['dsh-question-inbox', 'dsh-watched-sessions', ATLAS_BUNDLES.list],
    ['dsh-whale-post', 'dsh-watched-sessions', ATLAS_BUNDLES.list],
  ] as const) {
    const name = moduleOf(id)
    for (const enabled of [true, false]) {
      const h = makeManager([bundle(name, [id], { enabled: true })], [plugin(id, enabled)])
      const request = h.plan({ [requested]: true })
      assert.deepEqual(request.conflicts, [{ targetBundle, existingBundle: name, rowId: id }])
      assert.deepEqual(await h.run(request), { ok: false, notice: { kind: 'conflict', bundle: name, row: id } })
      assert.deepEqual(h.log, [])
    }
    const dormant = makeManager([bundle(name, [id])])
    assert.equal(dormant.plan({ [requested]: true }).conflicts.length, 0)
  }
})

test('candidate bundles cannot both insert an unknown row or silently claim an existing id', async () => {
  const h = makeManager([bundle(visual, [sidebar, future]), bundle(continuity, [vcs, future])])
  assert.equal((await h.run(h.plan({ [sidebar]: true, [vcs]: true }))).notice?.kind, 'conflict')
  assert.deepEqual(h.log, [])
  const other = bundle('other', [], { enabled: true, rows: [{ rowId: vcs, moduleName: 'other' }] })
  const collision = makeManager([other])
  assert.equal((await collision.run(collision.plan({ [vcs]: true }))).notice?.kind, 'conflict')
  assert.deepEqual(collision.log, [])
  const direct = makeManager([], [plugin(vcs, false)])
  assert.deepEqual(await direct.run(direct.plan({ [resonance]: true })), {
    ok: false, notice: { kind: 'conflict', bundle: standaloneVcs, row: vcs },
  })
  assert.deepEqual(direct.log, [])
})

test('an interrupted install stops before selection, configuration or other member changes', async () => {
  for (const [application, kind] of [
    ['cancelled', 'cancelled'], ['overridden', 'overridden'], ['failed', 'installFailed'], ['restart-required', 'restart'],
  ] as const) {
    const h = makeManager([bundle(continuity, [vcs], { enabled: true })])
    h.manager.installBundle = async target => ok({ target, stage: 'install', changed: false, application })
    const result = await h.run(h.plan({ [sidebar]: true, [vcs]: false }, 'fullscreen'))
    assert.equal(result.ok, false)
    assert.equal(result.notice?.kind, kind)
    assert.deepEqual(h.log, [])
    assert.equal(h.enabled(vcs), true)
  }
  const h = makeManager()
  h.manager.installBundle = async () => { throw new Error('disconnected') }
  assert.deepEqual(await h.run(h.plan({ [sidebar]: true })), {
    ok: false, notice: { kind: 'installFailed', detail: 'disconnected' },
  })
})

test('rechecks actual installed rows before activation, including additions and missing targets', async () => {
  for (const [rows, kind] of [[[sidebar, future], 'conflict'], [[quietMenu], 'bundleMissing'], [[], 'bundleMissing']] as const) {
    const h = makeManager([bundle('other', [future], { enabled: true })])
    h.manager.installBundle = async name => {
      h.log.push(`install:${name}`)
      h.bundles.set(name, bundle(name, rows))
      return ok(applied(name))
    }
    const request = h.plan({ [sidebar]: true }, 'fullscreen')
    assert.equal((await h.run(request)).notice?.kind, kind)
    assert.deepEqual(h.log, [`install:${visual}`])
    assert.equal(h.bundles.get(visual)?.enabled, false)
    assert.equal(h.enabled(future), true)
  }
})

test('a disappearing target forces rollback and an intervening activation preserves all other choices', async () => {
  const lost = makeManager([bundle(visual, [sidebar, quietMenu])])
  const select = lost.manager.setBundleEnabled
  lost.manager.setBundleEnabled = async (name, enabled) => {
    if (enabled) lost.bundles.set(name, bundle(name, [quietMenu]))
    return select(name, enabled)
  }
  const result = await lost.run(lost.plan({ [sidebar]: true }, 'fullscreen'))
  assert.equal(result.notice?.kind, 'bundleMissing')
  assert.deepEqual(lost.log, [`bundle:${visual}=true`, `bundle:${visual}=false`])

  const concurrent = makeManager([bundle(visual, [sidebar, quietMenu])])
  const activate = concurrent.manager.setBundleEnabled
  concurrent.manager.setBundleEnabled = async (name, enabled) => {
    await activate(name, enabled)
    return ok(applied(name, false))
  }
  assert.deepEqual(await concurrent.run(concurrent.plan({ [sidebar]: true })), { ok: true })
  assert.equal(concurrent.enabled(quietMenu), true)
  assert.deepEqual(concurrent.log, [`bundle:${visual}=true`])
})

test('a stale request cannot implicitly install, disable siblings of a newly active provider, or claim a new collision', async () => {
  const h = makeManager([bundle(visual, [sidebar, quietMenu])])
  const request = h.plan({ [sidebar]: true })
  h.bundles.clear()
  assert.equal((await h.run(request)).notice?.kind, 'bundleMissing')
  assert.deepEqual(h.log, [])
  const current = makeManager([bundle(visual, [sidebar, quietMenu], { enabled: true })], [plugin(sidebar, false)])
  assert.deepEqual(await current.run(request), { ok: true })
  assert.deepEqual(current.log, [`plugin:entry:${sidebar}=true`])
  assert.equal(current.enabled(quietMenu), true)
  const conflicting = makeManager([bundle(visual, [sidebar, quietMenu]), bundle('other', [quietMenu], { enabled: true })])
  assert.equal((await conflicting.run(request)).notice?.kind, 'conflict')
  assert.deepEqual(conflicting.log, [])
})

test('missing, stale and read-only states prevent partial application before installation or configuration', async () => {
  for (const item of [
    bundle(visual, [quietMenu]), bundle(visual, [quietMenu], { enabled: true }),
    bundle(visual, [], { availability: 'missing' }), bundle(visual, [sidebar], { enabled: true, rows: [{ rowId: sidebar, moduleName: moduleOf(sidebar) }] }),
  ]) {
    const h = makeManager([item])
    assert.equal((await h.run(h.plan({ [sidebar]: true, [resonance]: true }, 'fullscreen'))).notice?.kind, 'bundleMissing')
    assert.deepEqual(h.log, [])
  }
  for (const h of [
    makeManager([bundle(visual, [sidebar], { readOnlyReason: 'management-required' })]),
    makeManager([bundle(visual, [sidebar], { enabled: true })], [plugin(sidebar, false, { readOnlyReason: 'unaddressable' })]),
  ]) {
    assert.deepEqual(await h.run(h.plan({ [sidebar]: true, [resonance]: true }, 'fullscreen')), { ok: false, notice: { kind: 'readOnly' } })
    assert.deepEqual(h.log, [])
  }
  const fresh = makeManager()
  assert.deepEqual(await fresh.run(fresh.plan({ [quietMenu]: false })), { ok: true })
  assert.deepEqual(fresh.log, [])
})

test('a read-only or missing newly exposed default rolls back only the newly activated bundle', async () => {
  for (const kind of ['readOnly', 'bundleMissing']) {
    const h = makeManager([bundle(visual, [sidebar, future]), bundle(continuity, [vcs], { enabled: true })])
    const activate = h.manager.setBundleEnabled
    h.manager.setBundleEnabled = async (name, enabled) => {
      const result = await activate(name, enabled)
      const id = `entry:${future}` as PluginEntryId
      if (enabled && kind === 'readOnly') h.entries.set(id, plugin(future, true, { readOnlyReason: 'unaddressable' }))
      else h.entries.delete(id)
      return result
    }
    const result = await h.run(h.plan({ [sidebar]: true, [vcs]: false }, 'left-sidebar'))
    assert.equal(result.ok, false)
    assert.equal(result.notice?.kind, kind)
    assert.deepEqual(h.log, [`bundle:${visual}=true`, `bundle:${visual}=false`])
    assert.equal(h.bundles.get(visual)?.enabled, false)
    assert.equal(h.enabled(vcs), true)
  }
})

test('failure during default reconciliation restores changed member overrides and deselects only that Atlas', async () => {
  const h = makeManager([bundle(visual, [sidebar, quietMenu, future])])
  const toggle = h.manager.setPluginEnabled
  h.manager.setPluginEnabled = async (entry, enabled) => {
    if (entry === `entry:${future}`) return ok({
      target: entry, stage: 'enable', changed: false, application: 'failed',
      error: { code: 'operation-error', diagnostic: 'write rejected' },
    })
    return toggle(entry, enabled)
  }
  const result = await h.run(h.plan({ [sidebar]: true }, 'fullscreen'))
  assert.deepEqual(result, { ok: false, notice: { kind: 'applyFailed', detail: 'write rejected' } })
  assert.deepEqual(h.log, [
    `bundle:${visual}=true`, `plugin:entry:${quietMenu}=false`, `plugin:entry:${quietMenu}=true`, `bundle:${visual}=false`,
  ])
})

test('failed activation respects changed and the manager application result, including restart and rollback failures', async () => {
  for (const [application, kind] of [
    ['failed', 'applyFailed'], ['cancelled', 'cancelled'], ['overridden', 'overridden'], ['restart-required', 'restart'],
  ] as const) {
    for (const changed of [true, false]) {
      const h = makeManager([bundle(visual, [sidebar])])
      h.manager.setBundleEnabled = async (target, enabled) => {
        h.log.push(`bundle:${enabled}`)
        return ok(enabled ? { target, stage: 'enable', changed, application } : applied(target))
      }
      const result = await h.run(h.plan({ [sidebar]: true }, 'fullscreen'))
      assert.equal(result.ok, false)
      assert.equal(result.notice?.kind, kind)
      assert.deepEqual(h.log, changed ? ['bundle:true', 'bundle:false'] : ['bundle:true'])
    }
  }
  const rejected = makeManager([bundle(visual, [sidebar])])
  rejected.manager.setBundleEnabled = async target => ok({ target, stage: 'enable', changed: true, application: 'failed' })
  const result = await rejected.run(rejected.plan({ [sidebar]: true }))
  assert.equal(result.notice?.kind, 'applyFailed')
  assert.ok(result.notice?.kind === 'applyFailed' && result.notice.detail?.includes(visual))
})

test('only explicit overrides report priority conflicts, and ineffective writes stop before configuration', async () => {
  for (const kind of ['unconfirmed', 'overridden', 'applyFailed', 'restart']) {
    const h = makeManager([bundle(visual, [sidebar], { enabled: true })], [plugin(sidebar, false)])
    h.manager.setPluginEnabled = async entry => {
      if (kind === 'applyFailed') h.entries.set(entry, plugin(sidebar, true, { fiberPhase: 'failed', diagnostic: 'failed to start' }))
      if (kind === 'overridden') return ok({ target: entry, stage: 'enable', changed: true, application: 'overridden' })
      if (kind === 'restart') return ok({ target: entry, stage: 'enable', changed: true, application: 'restart-required' })
      return ok(applied(entry))
    }
    const result = await h.run(h.plan({ [sidebar]: true }, 'fullscreen'))
    assert.equal(result.ok, false)
    assert.equal(result.notice?.kind, kind)
    assert.deepEqual(h.log, [])
    assert.equal(h.bundles.get(visual)?.enabled, true)
  }
})

test('mode-only changes avoid redundant plugin writes and propagate config rejection or transport failures', async () => {
  const h = makeManager([bundle(visual, [sidebar, quietMenu], { enabled: true })])
  const request = h.plan({}, 'fullscreen')
  assert.deepEqual(await h.run(request), { ok: true })
  assert.deepEqual(h.log, ['config:fullscreen'])
  assert.equal((await h.run(request, async () => 'config-readonly')).notice?.kind, 'configReadOnly')
  assert.equal((await h.run(request, async () => 'config-failed')).notice?.kind, 'configFailed')
  assert.equal((await h.run(request, async () => { throw new Error('form closed') })).notice?.kind, 'configFailed')
  assert.equal(h.enabled(quietMenu), true)
})

test('legacy zero-arity listBundles fallback never retries unrelated failures', async () => {
  const calls: unknown[][] = []
  const legacy = await listAllBundles({
    async listBundles(...args: unknown[]) {
      calls.push(args)
      if (args.length !== 0) throw new Error(`client api: pluginManager/listBundles expected 0 argument(s), got ${args.length}`)
      return ok([])
    },
  })
  assert.equal(legacy.ok, true)
  assert.deepEqual(calls, [[{}], []])
  let errorCalls = 0
  await assert.rejects(() => listAllBundles({
    async listBundles() {
      errorCalls += 1
      throw new Error('gateway/internal')
    },
  }), /gateway\/internal/)
  assert.equal(errorCalls, 1)
})

function unquoteYaml(value: string): string {
  return value.trim().replace(/^['"]|['"]$/gu, '')
}

// Match only generated member rows. Runtime Atlas also contains nested profile ids in member config.
function declaredPlugins(text: string): Map<string, boolean> {
  const members = new Map<string, boolean>()
  const plugins = text.split(/^plugins:\s*$/mu)[1] ?? ''
  for (const line of plugins.split(/^  - name:\s*/mu).slice(1)) {
    const name = unquoteYaml(line.split(/\r?\n/u)[0]!)
    members.set(name, !/^    enabled: false\s*$/mu.test(line))
  }
  return members
}

function declaredRows(text: string): Map<string, { name: string; disabled: boolean }> {
  const rows = new Map<string, { name: string; disabled: boolean }>()
  for (const line of text.split(/^    - id:\s*/mu).slice(1)) {
    const id = unquoteYaml(line.split(/\r?\n/u)[0]!)
    const name = unquoteYaml(line.match(/^      name:\s*(.+)$/mu)?.[1] ?? '')
    rows.set(id, { name, disabled: /^      disabled: true\s*$/mu.test(line) })
  }
  return rows
}

test('the catalog and sibling aggregate manifests agree in both directions, including runtime and quiet menu', () => {
  assert.equal(new Set(ATLAS_MEMBERS.map(member => member.rowId)).size, ATLAS_MEMBERS.length)
  assert.equal(ATLAS_TOPICS.length, 8)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-peak-pricing-sidebar'), undefined)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-peak-clock')?.defaultInBundle, true)
  assert.equal(MEMBER_BY_ROW_ID.get(quietMenu)?.defaultInBundle, true)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-session-workspace-label')?.topic, 'list')
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-iceberg')?.defaultInBundle, false)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-archived-session-viewer')?.defaultInBundle, true)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-question-inbox')?.defaultInBundle, true)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-whale-post')?.defaultInBundle, false)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-acp-agents')?.defaultInBundle, false)
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-byo-service-hosts')?.defaultInBundle, false)
  const root = fileURLToPath(new URL('..', import.meta.url))
  for (const topic of ATLAS_TOPICS) {
    const dir = path.resolve(root, '..', `dsh-atlas-${topic}`)
    if (!existsSync(dir)) continue
    const aggregate = declaredPlugins(readFileSync(path.join(dir, 'aggregate.yml'), 'utf8'))
    const patch = declaredRows(readFileSync(path.join(dir, 'cordis.patch.yml'), 'utf8'))
    const members = membersOfTopic(topic)
    assert.deepEqual(aggregate, new Map(members.map(member => [member.packageName, member.defaultInBundle])), topic)
    assert.equal(patch.get(`dsh-atlas-${topic}`)?.name, ATLAS_BUNDLES[topic])
    patch.delete(`dsh-atlas-${topic}`)
    assert.deepEqual(patch, new Map(members.map(member => [member.rowId, {
      name: member.packageName, disabled: !member.defaultInBundle,
    }])), topic)
  }
})
