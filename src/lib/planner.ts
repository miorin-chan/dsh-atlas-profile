import type { BundleInfo, ChangeResult, ClientRemote, PluginInfo, RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import {
  ATLAS_BUNDLES,
  ATLAS_MANAGER_PACKAGE,
  ATLAS_MEMBERS,
  ATLAS_TOPICS,
  CONTROL_BY_ID,
  CONTROL_GROUPS,
  MEMBER_BY_ROW_ID,
  NPM_REGISTRY,
  PROFILE_IDS,
  getPresetTarget,
  membersOfTopic,
  type AggressiveOpeningMode,
  type AtlasTopic,
  type ControlId,
  type ProfileId,
  type RightSidebarChoice,
} from './catalog.js'

export type ProfileManagerClient = Pick<
  ClientRemote['pluginManager'],
  'listBundles' | 'listPlugins' | 'installBundle' | 'setBundleEnabled' | 'setPluginEnabled'
>

/**
 * Call Client `pluginManager.listBundles({})` for DSH 0.3.0+ strict positional arity,
 * falling back to 0 arguments when running on legacy DSH 0.2.2/0.2.3 gateways.
 */
export async function listAllBundles(
  manager: Pick<ProfileManagerClient, 'listBundles'>,
): ReturnType<ProfileManagerClient['listBundles']> {
  try {
    return await manager.listBundles({})
  } catch (error) {
    if (error instanceof Error && /expected 0 argument/.test(error.message)) {
      return await (manager.listBundles as () => ReturnType<ProfileManagerClient['listBundles']>)()
    }
    throw error
  }
}

export interface RowSnapshot {
  readonly rowId: string
  readonly topic: AtlasTopic
  readonly packageName: string
  readonly enabled: boolean
  readonly installed: boolean
  readonly providerBundle?: string
  readonly providerKind?: 'atlas' | 'standalone'
  readonly entryId?: string
  readonly readOnlyReason?: string
  readonly missingBundle?: string
  readonly error?: string
}

export interface ControlSnapshot {
  readonly id: ControlId
  readonly status: 'on' | 'off' | 'partial'
  readonly enabledCount: number
  readonly totalCount: number
  readonly installed: boolean
  readonly readOnly: boolean
  readonly error?: string
  readonly detailBundle?: string
  readonly rightSidebarChoice?: RightSidebarChoice
}

export type ActiveProfileMatch =
  | { readonly kind: 'exact'; readonly id: ProfileId }
  | { readonly kind: 'custom'; readonly nearest: ProfileId; readonly diffCount: number }

export interface ProfileSnapshot {
  readonly rows: ReadonlyMap<string, RowSnapshot>
  readonly controls: ReadonlyMap<ControlId, ControlSnapshot>
  readonly rightSidebar: RightSidebarChoice
  readonly activeProfile: ActiveProfileMatch
  readonly managerInstalled: boolean
  readonly mobileVisible: boolean
}

export interface PlanConflict {
  readonly targetBundle: string
  readonly existingBundle: string
  readonly rowId: string
}

export interface MutationPlan {
  readonly installBundles: readonly string[]
  readonly bundleEnable: readonly string[]
  readonly bundleDisable: readonly string[]
  readonly rowTargets: ReadonlyMap<string, boolean>
  readonly rightSidebarMode?: AggressiveOpeningMode
  readonly conflicts: readonly PlanConflict[]
  readonly missingBundles: readonly string[]
  readonly readOnlyBlocked: boolean
}

export type ExecutionProgress = 'installing' | 'applying' | 'configuring'

export type ExecutionNotice =
  | { readonly kind: 'restart' | 'overridden' | 'cancelled' | 'readOnly' }
  | { readonly kind: 'bundleMissing'; readonly detail?: string }
  | { readonly kind: 'conflict'; readonly bundle: string; readonly row: string }
  | { readonly kind: 'installFailed' | 'applyFailed' | 'configFailed'; readonly detail?: string }
  | { readonly kind: 'configReadOnly' }

export interface ExecutionResult {
  readonly ok: boolean
  readonly notice?: ExecutionNotice
}

export interface InspectOptions {
  readonly isMacOS: boolean
  readonly isMobileViewport?: boolean
}

const TIE_BREAK_ORDER: readonly ProfileId[] = ['balanced', 'workbench', 'immersive', 'native']

function isBundleAvailable(bundle: BundleInfo | undefined): boolean {
  return bundle !== undefined && bundle.installed && bundle.availability !== 'missing'
}

function buildPluginMap(plugins: readonly PluginInfo[]): ReadonlyMap<string, PluginInfo> {
  return new Map(plugins.map(entry => [entry.entryId, entry]))
}

function findRowProviders(
  bundles: readonly BundleInfo[],
  rowId: string,
): { readonly active?: BundleInfo; readonly installedAtlas?: BundleInfo; readonly installedStandalone?: BundleInfo; readonly missing?: BundleInfo } {
  let active: BundleInfo | undefined
  let installedAtlas: BundleInfo | undefined
  let installedStandalone: BundleInfo | undefined
  let missing: BundleInfo | undefined

  const member = MEMBER_BY_ROW_ID.get(rowId)
  const atlasPkg = member ? ATLAS_BUNDLES[member.topic] : undefined

  for (const bundle of bundles) {
    if (!bundle.rows.some(row => row.rowId === rowId)) continue
    if (bundle.enabled && active === undefined) {
      active = bundle
    }
    if (bundle.installed && bundle.availability === 'missing') {
      missing ??= bundle
      continue
    }
    if (!bundle.installed) continue
    if (bundle.name === atlasPkg) {
      installedAtlas = bundle
    } else {
      installedStandalone ??= bundle
    }
  }
  return { active, installedAtlas, installedStandalone, missing }
}

export function inspectProfileState(
  bundles: readonly BundleInfo[],
  plugins: readonly PluginInfo[],
  rightSidebarConfigMode: AggressiveOpeningMode | undefined,
  options: InspectOptions,
): ProfileSnapshot {
  const pluginByEntryId = buildPluginMap(plugins)
  const rows = new Map<string, RowSnapshot>()

  for (const member of ATLAS_MEMBERS) {
    const atlasPkg = ATLAS_BUNDLES[member.topic]
    const providers = findRowProviders(bundles, member.rowId)
    const owner = providers.active ?? providers.installedAtlas ?? providers.installedStandalone

    let enabled = false
    let entryId: string | undefined
    let readOnlyReason: string | undefined
    let error: string | undefined

    if (providers.active !== undefined) {
      const bundle = providers.active
      const rowInfo = bundle.rows.find(row => row.rowId === member.rowId)
      entryId = rowInfo?.entryId
      const live = entryId ? pluginByEntryId.get(entryId) : undefined
      enabled = live?.enabled === true
      readOnlyReason = live?.readOnlyReason ?? bundle.readOnlyReason
      if (bundle.error !== undefined) {
        error = bundle.error.diagnostic || bundle.error.code
      } else if (live?.fiberPhase === 'failed') {
        error = live.diagnostic || 'failed'
      }
    } else if (owner !== undefined) {
      readOnlyReason = owner.readOnlyReason
      if (owner.error !== undefined) {
        error = owner.error.diagnostic || owner.error.code
      }
    }

    rows.set(member.rowId, {
      rowId: member.rowId,
      topic: member.topic,
      packageName: member.packageName,
      enabled,
      installed: owner !== undefined && owner.availability !== 'missing',
      ...(owner !== undefined ? {
        providerBundle: owner.name,
        providerKind: owner.name === atlasPkg ? 'atlas' : 'standalone',
      } : {}),
      ...(entryId !== undefined ? { entryId } : {}),
      ...(readOnlyReason !== undefined ? { readOnlyReason } : {}),
      ...(providers.missing !== undefined && owner === undefined ? { missingBundle: providers.missing.name } : {}),
      ...(error !== undefined ? { error } : {}),
    })
  }

  const aggressiveOn = rows.get('dsh-aggressive-sidebar')?.enabled === true
  const rightSidebar: RightSidebarChoice = !aggressiveOn
    ? 'split'
    : (rightSidebarConfigMode === 'fullscreen' ? 'fullscreen' : 'left-sidebar')

  const controls = new Map<ControlId, ControlSnapshot>()
  for (const group of CONTROL_GROUPS) {
    for (const control of group.controls) {
      let enabledCount = 0
      let installedCount = 0
      let readOnly = false
      let firstError: string | undefined
      let detailBundle: string | undefined

      for (const rowId of control.rowIds) {
        const row = rows.get(rowId)
        if (!row) continue
        if (row.enabled) enabledCount += 1
        if (row.installed) installedCount += 1
        if (row.readOnlyReason !== undefined) readOnly = true
        if (firstError === undefined && row.error !== undefined) firstError = row.error
        if (detailBundle === undefined && row.enabled && row.providerBundle !== undefined) {
          detailBundle = row.providerBundle
        }
      }

      const totalCount = control.rowIds.length
      const status: ControlSnapshot['status'] =
        enabledCount === 0 ? 'off' : enabledCount === totalCount ? 'on' : 'partial'

      controls.set(control.id, {
        id: control.id,
        status,
        enabledCount,
        totalCount,
        installed: installedCount === totalCount,
        readOnly,
        ...(firstError !== undefined ? { error: firstError } : {}),
        ...(detailBundle !== undefined ? { detailBundle } : {}),
        ...(control.id === 'rightSidebar' ? { rightSidebarChoice: rightSidebar } : {}),
      })
    }
  }

  let exactId: ProfileId | undefined
  let bestNearest: ProfileId = 'native'
  let bestDiff = Number.POSITIVE_INFINITY

  for (const profileId of TIE_BREAK_ORDER) {
    const target = getPresetTarget(profileId, { isMacOS: options.isMacOS })
    let diffCount = 0
    for (const [rowId, want] of target.rows) {
      const actual = rows.get(rowId)?.enabled === true
      if (actual !== want) diffCount += 1
    }
    if (
      target.rightSidebarMode !== undefined
      && target.rows.get('dsh-aggressive-sidebar') === true
      && aggressiveOn
      && rightSidebar !== target.rightSidebarMode
    ) {
      diffCount += 1
    }
    if (diffCount === 0 && exactId === undefined) {
      exactId = profileId
    }
    if (diffCount < bestDiff) {
      bestDiff = diffCount
      bestNearest = profileId
    }
  }

  const activeProfile: ActiveProfileMatch = exactId !== undefined
    ? { kind: 'exact', id: exactId }
    : { kind: 'custom', nearest: bestNearest, diffCount: bestDiff }

  const managerInstalled = bundles.some(
    bundle => bundle.name === ATLAS_MANAGER_PACKAGE && isBundleAvailable(bundle),
  )

  const mobileBundleNames = new Set([
    ATLAS_BUNDLES.mobile,
    '@miorin/dsh-swipe-back',
    '@miorin/dsh-ios-top-clearance',
  ])
  const mobileVisible = Boolean(options.isMobileViewport) || bundles.some(
    bundle => mobileBundleNames.has(bundle.name) && bundle.installed,
  )

  return {
    rows,
    controls,
    rightSidebar,
    activeProfile,
    managerInstalled,
    mobileVisible,
  }
}

function candidateRowIdsForBundle(bundlesByName: ReadonlyMap<string, BundleInfo>, bundleName: string): Set<string> {
  const existing = bundlesByName.get(bundleName)
  if (existing !== undefined && existing.rows.length > 0) {
    return new Set(existing.rows.map(row => row.rowId))
  }
  const topic = ATLAS_TOPICS.find(t => ATLAS_BUNDLES[t] === bundleName)
  if (topic !== undefined) {
    return new Set(membersOfTopic(topic).map(member => member.rowId))
  }
  return new Set()
}

export function buildMutationPlan(
  targetRows: ReadonlyMap<string, boolean>,
  rightSidebarMode: AggressiveOpeningMode | undefined,
  bundles: readonly BundleInfo[],
  plugins: readonly PluginInfo[],
): MutationPlan {
  const snapshot = inspectProfileState(bundles, plugins, rightSidebarMode, { isMacOS: true })
  const bundlesByName = new Map(bundles.map(bundle => [bundle.name, bundle]))
  const installSet = new Set<string>()
  const enableSet = new Set<string>()
  const disableSet = new Set<string>()
  const missingSet = new Set<string>()
  const rowTargets = new Map<string, boolean>()
  let readOnlyBlocked = false

  // Determine which topics are affected by targetRows
  const touchedTopics = new Set<AtlasTopic>()
  for (const rowId of targetRows.keys()) {
    const member = MEMBER_BY_ROW_ID.get(rowId)
    if (member !== undefined) touchedTopics.add(member.topic)
  }

  for (const topic of touchedTopics) {
    const atlasPkg = ATLAS_BUNDLES[topic]
    const atlasBundle = bundlesByName.get(atlasPkg)
    const topicMembers = membersOfTopic(topic)

    const effectiveDesired = new Map<string, boolean>()
    for (const member of topicMembers) {
      const want = targetRows.get(member.rowId) ?? (snapshot.rows.get(member.rowId)?.enabled === true)
      effectiveDesired.set(member.rowId, want)
    }

    const desiredOnMembers = topicMembers.filter(m => effectiveDesired.get(m.rowId) === true)
    const desiredOffMembers = topicMembers.filter(m => effectiveDesired.get(m.rowId) === false)

    // Handle standalone bundles providing rows in this topic that need to be turned OFF
    for (const member of desiredOffMembers) {
      const providers = findRowProviders(bundles, member.rowId)
      if (providers.active !== undefined && providers.active.name !== atlasPkg) {
        const standalone = providers.active
        const standaloneAllOff = standalone.rows.every(r => effectiveDesired.get(r.rowId) === false)
        if (standaloneAllOff) {
          disableSet.add(standalone.name)
          if (standalone.readOnlyReason !== undefined) readOnlyBlocked = true
        } else {
          rowTargets.set(member.rowId, false)
          const live = member.rowId ? snapshot.rows.get(member.rowId) : undefined
          if (live?.readOnlyReason !== undefined) readOnlyBlocked = true
        }
      }
    }

    if (desiredOnMembers.length === 0) {
      if (atlasBundle?.enabled === true) {
        disableSet.add(atlasPkg)
        if (atlasBundle.readOnlyReason !== undefined) readOnlyBlocked = true
      }
      continue
    }

    // Check which desired ON members are NOT already provided by an active or installed standalone bundle
    const standaloneToEnable = new Set<string>()
    let needsAtlasBundle = false
    for (const member of desiredOnMembers) {
      const providers = findRowProviders(bundles, member.rowId)
      if (providers.active !== undefined) {
        if (providers.active.name === atlasPkg) {
          needsAtlasBundle = true
        } else {
          rowTargets.set(member.rowId, true)
        }
        continue
      }
      // If Atlas bundle is already installed, prefer it; otherwise use installed standalone if available.
      if (isBundleAvailable(atlasBundle)) {
        needsAtlasBundle = true
      } else if (providers.installedStandalone !== undefined) {
        standaloneToEnable.add(providers.installedStandalone.name)
        rowTargets.set(member.rowId, true)
      } else {
        needsAtlasBundle = true
      }
    }

    for (const pkg of standaloneToEnable) {
      const bundle = bundlesByName.get(pkg)
      if (bundle?.readOnlyReason !== undefined) readOnlyBlocked = true
      enableSet.add(pkg)
    }

    if (needsAtlasBundle) {
      if (atlasBundle === undefined || (atlasBundle.availability === 'missing' && !atlasBundle.installed)) {
        installSet.add(atlasPkg)
        enableSet.add(atlasPkg)
      } else if (atlasBundle.installed && atlasBundle.availability === 'missing') {
        missingSet.add(atlasPkg)
      } else {
        if (atlasBundle.readOnlyReason !== undefined) readOnlyBlocked = true
        if (!atlasBundle.enabled) {
          enableSet.add(atlasPkg)
        }
      }

      for (const member of topicMembers) {
        const want = effectiveDesired.get(member.rowId)!
        const providers = findRowProviders(bundles, member.rowId)
        if (providers.active !== undefined && providers.active.name !== atlasPkg) {
          // Handled via standalone above (if ON, left active; if OFF, disabled/turned off).
          continue
        }
        rowTargets.set(member.rowId, want)
        if (atlasBundle?.enabled === true) {
          const live = snapshot.rows.get(member.rowId)
          if (live !== undefined && live.enabled !== want && live.readOnlyReason !== undefined) {
            readOnlyBlocked = true
          }
        }
      }
    }
  }

  // Conflict detection against currently enabled bundles that will remain enabled
  const conflicts = findConflicts(bundles, enableSet, disableSet, bundlesByName)

  return {
    installBundles: ATLAS_TOPICS.map(t => ATLAS_BUNDLES[t]).filter(pkg => installSet.has(pkg)),
    bundleEnable: [...enableSet],
    bundleDisable: [...disableSet],
    rowTargets,
    ...(rightSidebarMode !== undefined ? { rightSidebarMode } : {}),
    conflicts,
    missingBundles: [...missingSet],
    readOnlyBlocked,
  }
}

function findConflicts(
  bundles: readonly BundleInfo[],
  enableSet: ReadonlySet<string>,
  disableSet: ReadonlySet<string>,
  bundlesByName: ReadonlyMap<string, BundleInfo>,
): PlanConflict[] {
  const conflicts: PlanConflict[] = []
  for (const pkg of enableSet) {
    const candidateRows = candidateRowIdsForBundle(bundlesByName, pkg)
    if (candidateRows.size === 0) continue
    for (const other of bundles) {
      if (!other.enabled || other.name === pkg || disableSet.has(other.name)) continue
      const match = other.rows.find(row => candidateRows.has(row.rowId))
      if (match !== undefined) {
        conflicts.push({
          targetBundle: pkg,
          existingBundle: other.name,
          rowId: match.rowId,
        })
      }
    }
  }
  return conflicts
}

export function planPresetApplication(
  presetId: ProfileId,
  bundles: readonly BundleInfo[],
  plugins: readonly PluginInfo[],
  options: { readonly isMacOS: boolean },
): MutationPlan {
  const target = getPresetTarget(presetId, options)
  return buildMutationPlan(target.rows, target.rightSidebarMode, bundles, plugins)
}

export function planControlToggle(
  controlId: ControlId,
  desired: boolean,
  bundles: readonly BundleInfo[],
  plugins: readonly PluginInfo[],
): MutationPlan {
  const spec = CONTROL_BY_ID.get(controlId)
  if (spec === undefined) {
    return {
      installBundles: [],
      bundleEnable: [],
      bundleDisable: [],
      rowTargets: new Map(),
      conflicts: [],
      missingBundles: [],
      readOnlyBlocked: false,
    }
  }
  const targetRows = new Map<string, boolean>()
  for (const rowId of spec.rowIds) {
    targetRows.set(rowId, desired)
  }
  return buildMutationPlan(targetRows, undefined, bundles, plugins)
}

export function planRightSidebarChoice(
  choice: RightSidebarChoice,
  bundles: readonly BundleInfo[],
  plugins: readonly PluginInfo[],
): MutationPlan {
  if (choice === 'split') {
    return planControlToggle('rightSidebar', false, bundles, plugins)
  }
  const targetRows = new Map<string, boolean>([['dsh-aggressive-sidebar', true]])
  return buildMutationPlan(targetRows, choice, bundles, plugins)
}

function resultDetail(result: ChangeResult): string | undefined {
  return result.error?.diagnostic || result.packageResult?.kind || result.error?.code
}

function unwrapRemote<T>(answer: RemoteResult<T>): T {
  if (!answer.ok) throw new Error(answer.error.message)
  return answer.value
}

export type RightSidebarConfigWriter = (
  mode: AggressiveOpeningMode,
) => Promise<'applied' | 'config-readonly' | 'config-failed'>

export async function executeMutationPlan(
  manager: ProfileManagerClient,
  plan: MutationPlan,
  writeRightSidebarMode: RightSidebarConfigWriter,
  onProgress: (stage: ExecutionProgress) => void,
): Promise<ExecutionResult> {
  if (plan.missingBundles.length > 0) {
    return { ok: false, notice: { kind: 'bundleMissing', detail: plan.missingBundles.join(', ') } }
  }
  if (plan.conflicts.length > 0) {
    const first = plan.conflicts[0]!
    return { ok: false, notice: { kind: 'conflict', bundle: first.existingBundle, row: first.rowId } }
  }
  if (plan.readOnlyBlocked) {
    return { ok: false, notice: { kind: 'readOnly' } }
  }

  let restartRequired = false
  let overridden = false

  if (plan.installBundles.length > 0) {
    onProgress('installing')
    for (const pkg of plan.installBundles) {
      try {
        const result = unwrapRemote(await manager.installBundle(pkg, {
          registry: NPM_REGISTRY,
          saveExact: true,
          enabled: false,
        }))
        if (result.application === 'restart-required') {
          restartRequired = true
        } else if (result.application === 'cancelled') {
          return { ok: false, notice: { kind: 'cancelled' } }
        } else if (result.application === 'overridden') {
          return { ok: false, notice: { kind: 'overridden' } }
        } else if (result.application === 'failed' && result.error?.code !== 'already-installed') {
          return { ok: false, notice: { kind: 'installFailed', detail: resultDetail(result) } }
        }
      } catch (error) {
        return {
          ok: false,
          notice: { kind: 'installFailed', detail: error instanceof Error ? error.message : String(error) },
        }
      }
    }
  }

  onProgress('applying')

  try {
    const currentBundles = unwrapRemote(await listAllBundles(manager))
    const bundlesByName = new Map(currentBundles.map(bundle => [bundle.name, bundle]))
    const enableSet = new Set(plan.bundleEnable)
    const disableSet = new Set(plan.bundleDisable)

    // Re-check conflicts after any fresh installation
    const postInstallConflicts = findConflicts(currentBundles, enableSet, disableSet, bundlesByName)
    if (postInstallConflicts.length > 0) {
      const first = postInstallConflicts[0]!
      return { ok: false, notice: { kind: 'conflict', bundle: first.existingBundle, row: first.rowId } }
    }

    for (const pkg of plan.bundleDisable) {
      const bundle = bundlesByName.get(pkg)
      if (!bundle?.enabled) continue
      const result = unwrapRemote(await manager.setBundleEnabled(pkg, false))
      if (result.application === 'restart-required') {
        restartRequired = true
      } else if (result.application === 'overridden') {
        overridden = true
      } else if (result.application === 'cancelled') {
        return { ok: false, notice: { kind: 'cancelled' } }
      } else if (result.application === 'failed') {
        return { ok: false, notice: { kind: 'applyFailed', detail: resultDetail(result) } }
      }
    }

    for (const pkg of plan.bundleEnable) {
      const bundle = bundlesByName.get(pkg)
      if (bundle === undefined || bundle.availability === 'missing') {
        if (restartRequired) continue
        return { ok: false, notice: { kind: 'bundleMissing', detail: pkg } }
      }
      if (bundle.enabled) continue
      if (bundle.error !== undefined) {
        return { ok: false, notice: { kind: 'applyFailed', detail: bundle.error.diagnostic || bundle.error.code } }
      }
      const result = unwrapRemote(await manager.setBundleEnabled(pkg, true))
      if (result.application === 'restart-required') {
        restartRequired = true
      } else if (result.application === 'overridden') {
        overridden = true
      } else if (result.application === 'cancelled') {
        return { ok: false, notice: { kind: 'cancelled' } }
      } else if (result.application === 'failed') {
        if (result.changed) {
          try { await manager.setBundleEnabled(pkg, false) } catch { /* Best effort rollback. */ }
        }
        return { ok: false, notice: { kind: 'applyFailed', detail: resultDetail(result) } }
      }
    }

    if (plan.rowTargets.size > 0) {
      const [latestBundles, latestPlugins] = await Promise.all([
        listAllBundles(manager).then(unwrapRemote),
        manager.listPlugins().then(unwrapRemote),
      ])
      const pluginByEntryId = buildPluginMap(latestPlugins)
      const liveEntryByRow = new Map<string, PluginInfo>()

      for (const bundle of latestBundles) {
        if (!bundle.enabled) continue
        for (const row of bundle.rows) {
          if (!row.entryId || liveEntryByRow.has(row.rowId)) continue
          const live = pluginByEntryId.get(row.entryId)
          if (live !== undefined) liveEntryByRow.set(row.rowId, live)
        }
      }

      for (const [rowId, desired] of plan.rowTargets) {
        const live = liveEntryByRow.get(rowId)
        if (live === undefined) {
          // When enabling/installing a bundle requires a restart, its fibers are not live yet.
          if (restartRequired) continue
          continue
        }
        if (live.enabled === desired) continue
        if (live.readOnlyReason !== undefined) {
          return { ok: false, notice: { kind: 'readOnly' } }
        }
        const result = unwrapRemote(await manager.setPluginEnabled(live.entryId, desired))
        if (result.application === 'restart-required') {
          restartRequired = true
        } else if (result.application === 'overridden') {
          overridden = true
        } else if (result.application === 'cancelled') {
          return { ok: false, notice: { kind: 'cancelled' } }
        } else if (result.application === 'failed') {
          return { ok: false, notice: { kind: 'applyFailed', detail: resultDetail(result) } }
        }
      }
    }
  } catch (error) {
    return {
      ok: false,
      notice: { kind: 'applyFailed', detail: error instanceof Error ? error.message : String(error) },
    }
  }

  if (plan.rightSidebarMode !== undefined && !restartRequired) {
    onProgress('configuring')
    const configOutcome = await writeRightSidebarMode(plan.rightSidebarMode)
    if (configOutcome === 'config-readonly') {
      return { ok: false, notice: { kind: 'configReadOnly' } }
    }
    if (configOutcome === 'config-failed') {
      return { ok: false, notice: { kind: 'configFailed' } }
    }
  }

  if (restartRequired) {
    return { ok: true, notice: { kind: 'restart' } }
  }
  if (overridden) {
    return { ok: false, notice: { kind: 'overridden' } }
  }
  return { ok: true }
}
