import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { BundleInfo, ChangeResult, PluginEntryId, PluginInfo, RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import * as hostMod from '../index.js'
import {
  ATLAS_BUNDLES,
  ATLAS_MANAGER_PACKAGE,
  ATLAS_MEMBERS,
  CONTROL_BY_ID,
  MEMBER_BY_ROW_ID,
  getPresetTarget,
  type AtlasTopic,
} from '../lib/catalog.js'
import {
  executeMutationPlan,
  inspectProfileState,
  listAllBundles,
  planControlToggle,
  planPresetApplication,
  planRightSidebarChoice,
  type ProfileManagerClient,
} from '../lib/planner.js'

function bundle(
  name: string,
  rowIds: readonly string[],
  overrides: Partial<BundleInfo> = {},
): BundleInfo {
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
      moduleName: `@miorin/${rowId}`,
      ...(enabled ? { entryId: `entry:${rowId}` as PluginEntryId } : {}),
    })),
    overrides: [],
    ...overrides,
  }
}

function plugin(rowId: string, enabled: boolean, extra: Partial<PluginInfo> = {}): PluginInfo {
  return {
    entryId: `entry:${rowId}` as PluginEntryId,
    moduleName: `@miorin/${rowId}`,
    enabled,
    fiberPhase: enabled ? 'active' : 'disposed',
    ...extra,
  } as unknown as PluginInfo
}

function ok<T>(value: T): RemoteResult<T> {
  return { ok: true, value }
}

function applied(changed = true): ChangeResult {
  return { changed, application: 'applied' }
}

test('host entry exports package name and inert apply()', () => {
  assert.equal(hostMod.name, '@miorin/dsh-atlas-profile')
  assert.equal(typeof hostMod.apply, 'function')
  hostMod.apply()
})

test('preset targets stay mutually distinct and never force subtle-sidebar or shortcut-swap on', () => {
  for (const isMacOS of [true, false]) {
    const balanced = getPresetTarget('balanced', { isMacOS })
    const workbench = getPresetTarget('workbench', { isMacOS })
    const immersive = getPresetTarget('immersive', { isMacOS })
    const native = getPresetTarget('native', { isMacOS })

    for (const preset of [native, balanced, workbench, immersive]) {
      assert.equal(preset.rows.get('dsh-subtle-sidebar'), false)
      assert.equal(preset.rows.get('dsh-sidebar-shortcut-swap'), false)
      assert.equal(preset.rows.get('dsh-auto-pin-session'), false)
      assert.equal(preset.rows.get('dsh-resonance'), false)
    }

    assert.equal(balanced.rows.get('dsh-vcs-panel'), false)
    assert.equal(workbench.rows.get('dsh-vcs-panel'), true)
    assert.equal(workbench.rightSidebarMode, 'left-sidebar')
    assert.equal(workbench.rows.get('dsh-claudelike-ui'), false)
    assert.equal(immersive.rows.get('dsh-claudelike-ui'), true)
    assert.equal(immersive.rows.get('dsh-session-sounds'), isMacOS)
  }
})

test('inspectProfileState identifies exact presets, custom nearest, standalone providers, and partial groups', () => {
  const empty = inspectProfileState([], [], undefined, { isMacOS: true })
  assert.equal(empty.activeProfile.kind, 'exact')
  assert.equal(empty.activeProfile.kind === 'exact' && empty.activeProfile.id, 'native')
  assert.equal(empty.rightSidebar, 'split')
  assert.equal(empty.mobileVisible, false)

  // Construct exact balanced state
  const balancedBundles = [
    bundle(ATLAS_BUNDLES.workspace, ['workspace-switcher', 'dsh-preview-file-navigation', 'workspace-title-badge', 'workspace-default-preset'], { enabled: true }),
    bundle(ATLAS_BUNDLES.list, ['dsh-session-list-toggle', 'dsh-session-draft', 'dsh-watched-sessions', 'dsh-background-jobs-sidebar', 'dsh-collapsed-sidebar-status'], { enabled: true }),
    bundle(ATLAS_BUNDLES.session, [
      'dsh-next-actions', 'dsh-session-caesura', 'dsh-preset-switch', 'dsh-session-sounds',
      'dsh-session-title-history', 'dsh-session-rewind', 'dsh-message-translate',
      'dsh-composer-queue-indicator', 'dsh-auto-pin-session',
    ], { enabled: true }),
  ]
  const balancedPlugins = [
    plugin('workspace-switcher', true),
    plugin('dsh-preview-file-navigation', true),
    plugin('workspace-title-badge', true),
    plugin('workspace-default-preset', true),
    plugin('dsh-session-list-toggle', true),
    plugin('dsh-session-draft', true),
    plugin('dsh-watched-sessions', true),
    plugin('dsh-background-jobs-sidebar', true),
    plugin('dsh-collapsed-sidebar-status', true),
    plugin('dsh-preset-switch', true),
    plugin('dsh-session-title-history', true),
    plugin('dsh-session-rewind', true),
    plugin('dsh-message-translate', true),
    plugin('dsh-composer-queue-indicator', true),
    plugin('dsh-session-caesura', true),
    plugin('dsh-next-actions', false),
    plugin('dsh-session-sounds', false),
    plugin('dsh-auto-pin-session', false),
  ]
  const balancedSnap = inspectProfileState(balancedBundles, balancedPlugins, undefined, { isMacOS: true })
  assert.deepEqual(balancedSnap.activeProfile, { kind: 'exact', id: 'balanced' })
  assert.equal(balancedSnap.controls.get('sessionTools')?.status, 'on')
  assert.equal(balancedSnap.controls.get('nextActions')?.status, 'off')

  // Partial state when 2 of 6 quiet session tools are disabled
  const partialPlugins = balancedPlugins.map(entry =>
    entry.entryId === 'entry:dsh-message-translate' || entry.entryId === 'entry:dsh-session-rewind'
      ? { ...entry, enabled: false }
      : entry,
  )
  const partialSnap = inspectProfileState(balancedBundles, partialPlugins, undefined, { isMacOS: true })
  assert.equal(partialSnap.controls.get('sessionTools')?.status, 'partial')
  assert.equal(partialSnap.controls.get('sessionTools')?.enabledCount, 4)
  assert.equal(partialSnap.controls.get('sessionTools')?.totalCount, 6)
  assert.deepEqual(partialSnap.activeProfile, { kind: 'custom', nearest: 'balanced', diffCount: 2 })

  // Standalone provider + mobile detection + managerInstalled
  const standaloneSnap = inspectProfileState(
    [
      bundle('@miorin/dsh-repo-atelier', ['dsh-vcs-panel'], { enabled: true }),
      bundle(ATLAS_MANAGER_PACKAGE, ['dsh-atlas-atlas'], { enabled: true }),
      bundle(ATLAS_BUNDLES.mobile, ['dsh-swipe-back', 'dsh-ios-top-clearance'], { enabled: false }),
    ],
    [plugin('dsh-vcs-panel', true)],
    undefined,
    { isMacOS: false },
  )
  assert.equal(standaloneSnap.controls.get('vcsPanel')?.status, 'on')
  assert.equal(standaloneSnap.rows.get('dsh-vcs-panel')?.providerKind, 'standalone')
  assert.equal(standaloneSnap.managerInstalled, true)
  assert.equal(standaloneSnap.mobileVisible, true)
})

test('planPresetApplication and planControlToggle preserve sibling rows and avoid unnecessary installs', () => {
  // Single toggle inside uninstalled Visual Atlas must turn siblings OFF explicitly
  const claudePlan = planControlToggle('claudeSkin', true, [], [])
  assert.deepEqual(claudePlan.installBundles, [ATLAS_BUNDLES.visual])
  assert.deepEqual(claudePlan.bundleEnable, [ATLAS_BUNDLES.visual])
  assert.equal(claudePlan.rowTargets.get('dsh-claudelike-ui'), true)
  assert.equal(claudePlan.rowTargets.get('dsh-aggressive-sidebar'), false)
  assert.equal(claudePlan.rowTargets.get('dsh-peak-clock'), false)
  assert.equal(claudePlan.rowTargets.get('dsh-subtle-sidebar'), false)

  // Standalone installed-disabled bundle is reused instead of installing Continuity Atlas
  const reusePlan = planControlToggle(
    'vcsPanel',
    true,
    [bundle('@miorin/dsh-repo-atelier', ['dsh-vcs-panel'], { enabled: false })],
    [],
  )
  assert.deepEqual(reusePlan.installBundles, [])
  assert.deepEqual(reusePlan.bundleEnable, ['@miorin/dsh-repo-atelier'])

  // Standalone enabled VCS + turning on sidebyNote triggers explicit conflict
  const conflictPlan = planControlToggle(
    'sidebyNote',
    true,
    [bundle('@miorin/dsh-repo-atelier', ['dsh-vcs-panel'], { enabled: true })],
    [plugin('dsh-vcs-panel', true)],
  )
  assert.equal(conflictPlan.conflicts.length, 1)
  assert.deepEqual(conflictPlan.conflicts[0], {
    targetBundle: ATLAS_BUNDLES.continuity,
    existingBundle: '@miorin/dsh-repo-atelier',
    rowId: 'dsh-vcs-panel',
  })

  // Workbench preset from clean profile installs 5 core Atlas bundles and sets rightSidebarMode
  const workbenchPlan = planPresetApplication('workbench', [], [], { isMacOS: true })
  assert.deepEqual(workbenchPlan.installBundles, [
    ATLAS_BUNDLES.workspace,
    ATLAS_BUNDLES.session,
    ATLAS_BUNDLES.list,
    ATLAS_BUNDLES.continuity,
    ATLAS_BUNDLES.visual,
  ])
  assert.equal(workbenchPlan.rightSidebarMode, 'left-sidebar')
  assert.equal(workbenchPlan.rowTargets.get('dsh-aggressive-sidebar'), true)
  assert.equal(workbenchPlan.rowTargets.get('dsh-claudelike-ui'), false)
  assert.equal(workbenchPlan.rowTargets.get('dsh-next-actions'), true)
  assert.equal(workbenchPlan.rowTargets.get('dsh-auto-pin-session'), false)
  assert.equal(workbenchPlan.rowTargets.get('dsh-resonance'), false)

  // Turning on Resonance mode installs Continuity Atlas with VCS & Sideby Note kept OFF explicitly
  const resonancePlan = planControlToggle('resonanceMode', true, [], [])
  assert.deepEqual(resonancePlan.installBundles, [ATLAS_BUNDLES.continuity])
  assert.deepEqual(resonancePlan.bundleEnable, [ATLAS_BUNDLES.continuity])
  assert.equal(resonancePlan.rowTargets.get('dsh-resonance'), true)
  assert.equal(resonancePlan.rowTargets.get('dsh-vcs-panel'), false)
  assert.equal(resonancePlan.rowTargets.get('dsh-sideby-note'), false)

  // Standalone disabled @miorin/dsh-resonance is reused instead of installing Continuity Atlas
  const reuseResonancePlan = planControlToggle(
    'resonanceMode',
    true,
    [bundle('@miorin/dsh-resonance', ['dsh-resonance'], { enabled: false })],
    [],
  )
  assert.deepEqual(reuseResonancePlan.installBundles, [])
  assert.deepEqual(reuseResonancePlan.bundleEnable, ['@miorin/dsh-resonance'])

  // Standalone enabled @miorin/dsh-resonance triggers conflict when turning on another Continuity control
  const resonanceConflictPlan = planControlToggle(
    'vcsPanel',
    true,
    [bundle('@miorin/dsh-resonance', ['dsh-resonance'], { enabled: true })],
    [plugin('dsh-resonance', true)],
  )
  assert.equal(resonanceConflictPlan.conflicts.length, 1)
  assert.deepEqual(resonanceConflictPlan.conflicts[0], {
    targetBundle: ATLAS_BUNDLES.continuity,
    existingBundle: '@miorin/dsh-resonance',
    rowId: 'dsh-resonance',
  })
})

test('executeMutationPlan installs, enables, converges rows, writes mode, and handles rollback/conflicts', async () => {
  const installed = new Map<string, { enabled: boolean; rowStates: Map<string, boolean> }>()
  const log: string[] = []
  let writtenMode: string | undefined

  const manager: ProfileManagerClient = {
    async listBundles(...args: unknown[]) {
      if (args.length !== 1) {
        throw new Error(`client api: pluginManager/listBundles expected 1 argument(s), got ${args.length}`)
      }
      assert.deepEqual(args[0], {})
      return ok([...installed.entries()].map(([name, state]) => {
        const topic = (Object.keys(ATLAS_BUNDLES) as Array<keyof typeof ATLAS_BUNDLES>)
          .find(k => ATLAS_BUNDLES[k] === name)!
        const rows = ATLAS_MEMBERS.filter(m => m.topic === topic).map(m => m.rowId)
        return bundle(name, rows, { enabled: state.enabled })
      }))
    },
    async listPlugins() {
      const list: PluginInfo[] = []
      for (const [, state] of installed) {
        if (!state.enabled) continue
        for (const [rowId, rowEnabled] of state.rowStates) {
          list.push(plugin(rowId, rowEnabled))
        }
      }
      return ok(list)
    },
    async installBundle(spec) {
      log.push(`install:${spec}`)
      const topic = (Object.keys(ATLAS_BUNDLES) as Array<keyof typeof ATLAS_BUNDLES>)
        .find(k => ATLAS_BUNDLES[k] === spec)!
      const rowStates = new Map<string, boolean>(
        ATLAS_MEMBERS.filter(m => m.topic === topic).map(m => [m.rowId, m.defaultInBundle]),
      )
      installed.set(spec, { enabled: false, rowStates })
      return ok(applied())
    },
    async setBundleEnabled(name, enabled) {
      log.push(`bundle:${name}=${enabled}`)
      const state = installed.get(name)
      if (!state) return ok({ changed: false, application: 'failed', error: { code: 'not-bundle' } })
      state.enabled = enabled
      return ok(applied())
    },
    async setPluginEnabled(entryId, enabled) {
      log.push(`plugin:${entryId}=${enabled}`)
      const rowId = entryId.replace(/^entry:/, '')
      for (const [, state] of installed) {
        if (state.rowStates.has(rowId)) state.rowStates.set(rowId, enabled)
      }
      return ok(applied())
    },
  }

  const plan = planRightSidebarChoice('fullscreen', [], [])
  const progress: string[] = []
  const result = await executeMutationPlan(
    manager,
    plan,
    async (mode) => {
      writtenMode = mode
      return 'applied'
    },
    stage => progress.push(stage),
  )

  assert.deepEqual(result, { ok: true })
  assert.deepEqual(progress, ['installing', 'applying', 'configuring'])
  assert.equal(writtenMode, 'fullscreen')
  assert.ok(log.includes(`install:${ATLAS_BUNDLES.visual}`))
  assert.ok(log.includes(`bundle:${ATLAS_BUNDLES.visual}=true`))
  // dsh-peak-clock defaulted to true in visual bundle, so planner explicitly turns it false
  assert.ok(log.includes('plugin:entry:dsh-peak-clock=false'))
  // dsh-aggressive-sidebar defaulted to true in visual bundle, so no redundant setPluginEnabled needed
  assert.ok(!log.includes('plugin:entry:dsh-aggressive-sidebar=false'))

  const snapAfter = inspectProfileState(
    (await manager.listBundles({}) as { ok: true; value: BundleInfo[] }).value,
    (await manager.listPlugins() as { ok: true; value: PluginInfo[] }).value,
    'fullscreen',
    { isMacOS: true },
  )
  assert.equal(snapAfter.rightSidebar, 'fullscreen')
  assert.equal(snapAfter.controls.get('peakPricing')?.status, 'off')

  // Switching back to split disables the visual bundle cleanly
  const splitPlan = planRightSidebarChoice(
    'split',
    (await manager.listBundles({}) as { ok: true; value: BundleInfo[] }).value,
    (await manager.listPlugins() as { ok: true; value: PluginInfo[] }).value,
  )
  assert.deepEqual(splitPlan.bundleDisable, [ATLAS_BUNDLES.visual])
  const splitResult = await executeMutationPlan(manager, splitPlan, async () => 'applied', () => {})
  assert.deepEqual(splitResult, { ok: true })
  assert.equal(installed.get(ATLAS_BUNDLES.visual)?.enabled, false)

  // Legacy 0.2.2/0.2.3 0-arg gateway fallback and non-arity rejection propagation
  const legacyCalls: unknown[][] = []
  const legacyRes = await listAllBundles({
    async listBundles(...args: unknown[]) {
      legacyCalls.push(args)
      if (args.length !== 0) {
        throw new Error(`client api: pluginManager/listBundles expected 0 argument(s), got ${args.length}`)
      }
      return ok([])
    },
  })
  assert.equal(legacyRes.ok, true)
  assert.deepEqual(legacyCalls, [[{}], []])

  let errorCalls = 0
  await assert.rejects(
    () => listAllBundles({
      async listBundles() {
        errorCalls += 1
        throw new Error('gateway/internal')
      },
    }),
    /gateway\/internal/,
  )
  assert.equal(errorCalls, 1)
})

function unquoteYaml(value: string): string {
  return value.trim().replace(/^['"]|['"]$/gu, '')
}

function parseAggregatePlugins(content: string): ReadonlyMap<string, boolean> {
  const plugins = new Map<string, boolean>()
  let inPlugins = false
  let currentName: string | undefined
  let currentEnabled = true

  const flush = () => {
    if (currentName !== undefined) {
      plugins.set(currentName, currentEnabled)
      currentName = undefined
      currentEnabled = true
    }
  }

  for (const rawLine of content.split(/\r?\n/u)) {
    const trimmed = rawLine.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    if (!/^\s/u.test(rawLine)) {
      flush()
      inPlugins = trimmed === 'plugins:'
      continue
    }
    if (!inPlugins) continue
    const nameMatch = trimmed.match(/^- name:\s*(.+)$/u)
    if (nameMatch) {
      flush()
      currentName = unquoteYaml(nameMatch[1]!)
      continue
    }
    const enabledMatch = trimmed.match(/^enabled:\s*(true|false)$/u)
    if (enabledMatch && currentName !== undefined) {
      currentEnabled = enabledMatch[1] === 'true'
    }
  }
  flush()
  return plugins
}

function parsePatchInsertRows(content: string): ReadonlyMap<string, { readonly name: string; readonly disabled: boolean }> {
  const rows = new Map<string, { readonly name: string; readonly disabled: boolean }>()
  let currentId: string | undefined
  let currentName = ''
  let currentDisabled = false

  const flush = () => {
    if (currentId !== undefined) {
      rows.set(currentId, { name: currentName, disabled: currentDisabled })
      currentId = undefined
      currentName = ''
      currentDisabled = false
    }
  }

  for (const rawLine of content.split(/\r?\n/u)) {
    const trimmed = rawLine.trim()
    if (trimmed === '' || trimmed.startsWith('#') || trimmed === '- insert:') continue
    const idMatch = trimmed.match(/^- id:\s*(.+)$/u)
    if (idMatch) {
      flush()
      currentId = unquoteYaml(idMatch[1]!)
      continue
    }
    if (currentId === undefined) continue
    const nameMatch = trimmed.match(/^name:\s*(.+)$/u)
    if (nameMatch) {
      currentName = unquoteYaml(nameMatch[1]!)
      continue
    }
    const disabledMatch = trimmed.match(/^disabled:\s*(true|false)$/u)
    if (disabledMatch) {
      currentDisabled = disabledMatch[1] === 'true'
    }
  }
  flush()
  return rows
}

test('peakPricing targets dsh-peak-clock and ATLAS_MEMBERS stays consistent with sibling aggregate manifests', () => {
  const peakControl = CONTROL_BY_ID.get('peakPricing')
  assert.deepEqual(peakControl?.rowIds, ['dsh-peak-clock'])
  const peakMember = MEMBER_BY_ROW_ID.get('dsh-peak-clock')
  assert.deepEqual(peakMember, {
    rowId: 'dsh-peak-clock',
    packageName: '@miorin/dsh-peak-clock',
    topic: 'visual',
    defaultInBundle: true,
  })
  assert.equal(MEMBER_BY_ROW_ID.get('dsh-peak-pricing-sidebar'), undefined)

  for (const isMacOS of [true, false]) {
    assert.equal(getPresetTarget('immersive', { isMacOS }).rows.get('dsh-peak-clock'), true)
    assert.equal(getPresetTarget('workbench', { isMacOS }).rows.get('dsh-peak-clock'), false)
    assert.equal(getPresetTarget('immersive', { isMacOS }).rows.has('dsh-peak-pricing-sidebar'), false)
  }

  const packageRoot = fileURLToPath(new URL('..', import.meta.url))
  const parsedSiblings = new Map<AtlasTopic, {
    readonly aggregate: ReadonlyMap<string, boolean>
    readonly patch: ReadonlyMap<string, { readonly name: string; readonly disabled: boolean }>
  } | null>()

  for (const member of ATLAS_MEMBERS) {
    let sibling = parsedSiblings.get(member.topic)
    if (sibling === undefined) {
      const siblingDir = path.resolve(packageRoot, '..', `dsh-atlas-${member.topic}`)
      const aggregatePath = path.join(siblingDir, 'aggregate.yml')
      const patchPath = path.join(siblingDir, 'cordis.patch.yml')
      sibling = existsSync(aggregatePath) && existsSync(patchPath)
        ? {
          aggregate: parseAggregatePlugins(readFileSync(aggregatePath, 'utf8')),
          patch: parsePatchInsertRows(readFileSync(patchPath, 'utf8')),
        }
        : null
      parsedSiblings.set(member.topic, sibling)
    }
    if (sibling === null) continue

    assert.equal(
      sibling.aggregate.has(member.packageName),
      true,
      `${member.packageName} must appear in ../dsh-atlas-${member.topic}/aggregate.yml`,
    )
    assert.equal(
      sibling.aggregate.get(member.packageName),
      member.defaultInBundle,
      `${member.packageName} defaultInBundle must match aggregate.yml enabled`,
    )
    const patchRow = sibling.patch.get(member.rowId)
    assert.ok(
      patchRow !== undefined,
      `${member.rowId} must appear in ../dsh-atlas-${member.topic}/cordis.patch.yml`,
    )
    assert.equal(
      patchRow.name,
      member.packageName,
      `${member.rowId} in ../dsh-atlas-${member.topic}/cordis.patch.yml must reference ${member.packageName}`,
    )
    assert.equal(
      patchRow.disabled,
      !member.defaultInBundle,
      `${member.rowId} disabled flag in cordis.patch.yml must match !defaultInBundle`,
    )
  }
})
