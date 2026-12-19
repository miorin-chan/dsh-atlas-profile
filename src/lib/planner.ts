import type { BundleInfo, ChangeResult, ClientRemote, PluginInfo, RemoteResult } from '@deepseek-ai/dsh-api-remotes/client'
import {
  AGGRESSIVE_SIDEBAR_ENTRY_ID,
  ATLAS_BUNDLES,
  ATLAS_MANAGER_PACKAGE,
  ATLAS_MEMBERS,
  ATLAS_TOPICS,
  MEMBER_BY_ROW_ID,
  NPM_REGISTRY,
  membersOfTopic,
  type AggressiveOpeningMode,
  type AtlasMemberSpec,
  type AtlasTopic,
  type RightSidebarChoice,
} from './catalog.js'

export type ProfileManagerClient = Pick<
  ClientRemote['pluginManager'],
  'listBundles' | 'listPlugins' | 'installBundle' | 'setBundleEnabled' | 'setPluginEnabled'
>

/** DSH 0.3.0 has strict positional arity. 0.2.2 and 0.2.3 accept zero arguments. */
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

export interface ProfileSnapshot {
  readonly rows: ReadonlyMap<string, RowSnapshot>
  readonly rightSidebar: RightSidebarChoice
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
  /** Only the requested changes. Defaults of a newly selected bundle are reconciled from its live rows. */
  readonly rowTargets: ReadonlyMap<string, boolean>
  readonly rightSidebarMode?: AggressiveOpeningMode
  readonly conflicts: readonly PlanConflict[]
  readonly missingBundles: readonly string[]
  readonly readOnlyBlocked: boolean
}

export type ExecutionProgress = 'installing' | 'applying' | 'configuring'

export type ExecutionNotice =
  | { readonly kind: 'restart' | 'overridden' | 'unconfirmed' | 'cancelled' | 'readOnly' }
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

export type RightSidebarConfigWriter = (
  mode: AggressiveOpeningMode,
) => Promise<'applied' | 'config-readonly' | 'config-failed'>

interface Inventory {
  readonly bundles: readonly BundleInfo[]
  readonly plugins: readonly PluginInfo[]
}

type BundleRow = BundleInfo['rows'][number]

function declaresMember(bundle: BundleInfo, member: AtlasMemberSpec): boolean {
  return bundle.rows.some(row => row.rowId === member.rowId && row.moduleName === member.packageName)
}

function isAvailable(bundle: BundleInfo): boolean {
  return bundle.availability !== 'missing' && (bundle.enabled || bundle.installed || bundle.availability === 'installation')
}

function providerFor(member: AtlasMemberSpec, bundles: readonly BundleInfo[]): BundleInfo | undefined {
  const providers = bundles.filter(bundle => declaresMember(bundle, member))
  // A dormant bundle can also display the entryId of a live, conflicting provider.
  // Only the selected layer owns the running row. Never replace its installation source.
  return providers.find(bundle => bundle.enabled)
    ?? providers.find(bundle => isAvailable(bundle) && bundle.name === ATLAS_BUNDLES[member.topic])
    ?? providers.find(isAvailable)
    ?? bundles.find(bundle => (bundle.installed || bundle.enabled)
      && (bundle.name === ATLAS_BUNDLES[member.topic] || bundle.name === member.packageName))
}

function livePlugin(row: BundleRow, plugins: readonly PluginInfo[]): PluginInfo | undefined {
  if (row.entryId === undefined) return undefined
  return plugins.find(plugin => plugin.entryId === row.entryId && plugin.moduleName === row.moduleName)
}

export function inspectProfileState(
  bundles: readonly BundleInfo[],
  plugins: readonly PluginInfo[],
  rightSidebarConfigMode: AggressiveOpeningMode | undefined,
  options: InspectOptions,
): ProfileSnapshot {
  const rows = new Map<string, RowSnapshot>()
  for (const member of ATLAS_MEMBERS) {
    const owner = providerFor(member, bundles)
    const row = owner?.rows.find(item => item.rowId === member.rowId && item.moduleName === member.packageName)
    const live = owner?.enabled && row ? livePlugin(row, plugins) : undefined
    const missing = owner !== undefined && (!isAvailable(owner) || row === undefined || (owner.enabled && !live))
    const error = owner?.error?.diagnostic || owner?.error?.code
      || (live?.fiberPhase === 'failed' ? live.diagnostic || 'failed' : undefined)
    const readOnlyReason = live?.readOnlyReason ?? owner?.readOnlyReason
    rows.set(member.rowId, {
      rowId: member.rowId,
      topic: member.topic,
      packageName: member.packageName,
      enabled: live?.enabled === true,
      installed: owner !== undefined && isAvailable(owner) && row !== undefined,
      ...(owner && {
        providerBundle: owner.name,
        providerKind: owner.name === ATLAS_BUNDLES[member.topic] ? 'atlas' : 'standalone',
      }),
      ...(live && { entryId: live.entryId }),
      ...(readOnlyReason && { readOnlyReason }),
      ...(missing && { missingBundle: owner.name }),
      ...(error && { error }),
    })
  }

  return {
    rows,
    rightSidebar: rows.get(AGGRESSIVE_SIDEBAR_ENTRY_ID)?.enabled ? rightSidebarConfigMode ?? 'left-sidebar' : 'split',
    managerInstalled: bundles.some(bundle => bundle.name === ATLAS_MANAGER_PACKAGE && isAvailable(bundle)),
    mobileVisible: Boolean(options.isMobileViewport) || bundles.some(bundle => bundle.installed
      && (bundle.name === ATLAS_BUNDLES.mobile || membersOfTopic('mobile').some(member => bundle.name === member.packageName))),
  }
}

/** Even a disabled plugin reserves its row id while its bundle layer is selected. */
function findConflicts(
  { bundles, plugins }: Inventory,
  activations: ReadonlySet<string>,
  targets: ReadonlyMap<string, boolean>,
): PlanConflict[] {
  const selected = new Map<string, string>()
  const conflicts: PlanConflict[] = []
  for (const bundle of bundles) {
    if (!bundle.enabled) continue
    for (const { rowId } of bundle.rows) {
      const existing = selected.get(rowId)
      if (existing && existing !== bundle.name && targets.has(rowId)) {
        conflicts.push({ targetBundle: bundle.name, existingBundle: existing, rowId })
      }
      selected.set(rowId, bundle.name)
    }
  }
  // A profile patch can contribute a row outside all selected bundle layers.
  for (const plugin of plugins) {
    if (plugin.patchId && !selected.has(plugin.patchId)) selected.set(plugin.patchId, plugin.moduleName)
  }
  for (const name of activations) {
    const bundle = bundles.find(item => item.name === name && isAvailable(item))
    const topic = ATLAS_TOPICS.find(key => ATLAS_BUNDLES[key] === name)
    const rows = bundle?.rows ?? (topic ? membersOfTopic(topic) : [])
    for (const { rowId } of rows) {
      const other = selected.get(rowId)
      if (other !== undefined) {
        conflicts.push({ targetBundle: name, existingBundle: other, rowId })
      }
      selected.set(rowId, name)
    }
  }
  return conflicts
}

export function buildMutationPlan(
  targetRows: ReadonlyMap<string, boolean>,
  rightSidebarMode: AggressiveOpeningMode | undefined,
  bundles: readonly BundleInfo[],
  plugins: readonly PluginInfo[],
): MutationPlan {
  const { rows } = inspectProfileState(bundles, plugins, undefined, { isMacOS: false })
  const requested = new Map(targetRows)
  if (requested.get(AGGRESSIVE_SIDEBAR_ENTRY_ID) === false) rightSidebarMode = undefined
  if (rightSidebarMode !== undefined) requested.set(AGGRESSIVE_SIDEBAR_ENTRY_ID, true)
  const install = new Set<string>()
  const enable = new Set<string>()
  const missing = new Set<string>()
  const rowTargets = new Map<string, boolean>()
  let readOnlyBlocked = false

  for (const [id, desired] of requested) {
    const row = rows.get(id)
    if (!row) {
      missing.add(id)
      continue
    }
    const owner = bundles.find(bundle => bundle.name === row.providerBundle)
    const configuring = id === AGGRESSIVE_SIDEBAR_ENTRY_ID && rightSidebarMode !== undefined
    if (row.missingBundle) {
      missing.add(`${row.missingBundle} (${id})`)
      continue
    }
    if (row.error && (desired || owner?.error)) {
      missing.add(`${row.providerBundle} (${id}, ${row.error})`)
      continue
    }
    if (row.enabled === desired && !configuring) continue
    if (row.readOnlyReason) readOnlyBlocked = true
    rowTargets.set(id, desired)
    if (!desired || owner?.enabled) continue
    if (owner) {
      enable.add(owner.name)
    } else {
      install.add(ATLAS_BUNDLES[row.topic])
      enable.add(ATLAS_BUNDLES[row.topic])
    }
  }

  return {
    installBundles: ATLAS_TOPICS.map(topic => ATLAS_BUNDLES[topic]).filter(name => install.has(name)),
    bundleEnable: [...enable],
    rowTargets,
    ...(rightSidebarMode !== undefined && { rightSidebarMode }),
    conflicts: findConflicts({ bundles, plugins }, enable, requested),
    missingBundles: [...missing],
    readOnlyBlocked,
  }
}

function blocker(plan: MutationPlan): ExecutionNotice | undefined {
  const conflict = plan.conflicts[0]
  if (conflict) return { kind: 'conflict', bundle: conflict.existingBundle, row: conflict.rowId }
  if (plan.missingBundles.length > 0) return { kind: 'bundleMissing', detail: plan.missingBundles.join(', ') }
  if (plan.readOnlyBlocked) return { kind: 'readOnly' }
}

function unwrapRemote<T>(answer: RemoteResult<T>): T {
  if (!answer.ok) throw new Error(answer.error.message)
  return answer.value
}

async function readInventory(manager: ProfileManagerClient): Promise<Inventory> {
  const [bundles, plugins] = await Promise.all([listAllBundles(manager), manager.listPlugins()])
  return { bundles: unwrapRemote(bundles), plugins: unwrapRemote(plugins) }
}

function outcome(change: ChangeResult, failure: 'installFailed' | 'applyFailed'): ExecutionNotice | undefined {
  switch (change.application) {
    case 'applied': return
    case 'restart-required': return { kind: 'restart' }
    case 'overridden': return { kind: 'overridden' }
    case 'cancelled': return { kind: 'cancelled' }
    case 'failed': return { kind: failure, detail: change.error?.diagnostic || change.packageResult?.kind || change.error?.code }
  }
}

function failure(kind: 'installFailed' | 'applyFailed' | 'configFailed', error: unknown): ExecutionNotice {
  return { kind, detail: error instanceof Error ? error.message : String(error) }
}

/** Never expand an earlier confirmation when installation or another client changed the inventory. */
function recheck(plan: MutationPlan, inventory: Inventory, allowInstall: boolean): MutationPlan | ExecutionNotice {
  const current = buildMutationPlan(plan.rowTargets, plan.rightSidebarMode, inventory.bundles, inventory.plugins)
  const additional = current.installBundles.find(name => !allowInstall || !plan.installBundles.includes(name))
    ?? current.bundleEnable.find(name => !plan.bundleEnable.includes(name))
  return blocker(current) ?? (additional ? { kind: 'bundleMissing', detail: additional } : current)
}

interface RowChange {
  readonly plugin: PluginInfo
  readonly desired: boolean
}

/** Validate the whole set before touching any entry. Re-read after writes to detect ineffective changes. */
function rowChanges(
  inventory: Inventory,
  targets: ReadonlyMap<string, boolean>,
): RowChange[] | ExecutionNotice {
  const changes: RowChange[] = []
  for (const [id, desired] of targets) {
    const providers = inventory.bundles.filter(bundle => bundle.enabled && bundle.rows.some(row => row.rowId === id))
    if (providers.length > 1) return { kind: 'conflict', bundle: providers[1]!.name, row: id }
    const bundle = providers[0]
    const row = bundle?.rows.find(item => item.rowId === id)
    const plugin = row && livePlugin(row, inventory.plugins)
    const member = MEMBER_BY_ROW_ID.get(id)
    if (!bundle || !plugin || (member && plugin.moduleName !== member.packageName)) {
      return { kind: 'bundleMissing', detail: id }
    }
    if (bundle.error) return { kind: 'applyFailed', detail: bundle.error.diagnostic || bundle.error.code }
    if (desired && plugin.fiberPhase === 'failed') return { kind: 'applyFailed', detail: plugin.diagnostic || id }
    if (plugin.enabled === desired) continue
    if (bundle.readOnlyReason || plugin.readOnlyReason) return { kind: 'readOnly' }
    changes.push({ plugin, desired })
  }
  return changes
}

/** A live reload can publish its inventory after the write returns. Only retry reads. */
export async function readAfterWrite<T>(read: () => Promise<T>, needsRetry: (value: T) => boolean): Promise<T> {
  let value = await read()
  for (const delay of [80, 240, 500]) {
    if (!needsRetry(value)) break
    await new Promise(resolve => setTimeout(resolve, delay))
    value = await read()
  }
  return value
}

async function applyRows(
  manager: ProfileManagerClient,
  inventory: Inventory,
  targets: ReadonlyMap<string, boolean>,
  changed?: PluginInfo[],
): Promise<Inventory | ExecutionNotice> {
  const changes = rowChanges(inventory, targets)
  if (!Array.isArray(changes)) return changes
  if (changes.length === 0) return inventory
  // Close newly exposed defaults before starting any requested opt-ins.
  for (const { plugin, desired } of changes.sort((a, b) => Number(a.desired) - Number(b.desired))) {
    const result = unwrapRemote(await manager.setPluginEnabled(plugin.entryId, desired))
    if (result.changed) changed?.push(plugin)
    const notice = outcome(result, 'applyFailed')
    if (notice) return notice
  }
  const checked = await readAfterWrite(async () => {
    const latest = await readInventory(manager).catch(() => undefined)
    if (!latest) return undefined
    return { latest, remaining: rowChanges(latest, targets) }
  }, result => !result || (Array.isArray(result.remaining) && result.remaining.length > 0))
  if (!checked) return { kind: 'unconfirmed' }
  const { latest, remaining } = checked
  if (!Array.isArray(remaining)) return remaining
  return remaining.length ? { kind: 'unconfirmed' } : latest
}

/** Only compensate the layer this operation just selected. Leave prior selections and their configs alone. */
async function restoreSelection(
  manager: ProfileManagerClient,
  name: string,
  changed: readonly PluginInfo[],
  notice: ExecutionNotice,
): Promise<ExecutionNotice> {
  const failed: string[] = []
  for (const plugin of [...changed].reverse()) {
    try {
      const restored = unwrapRemote(await manager.setPluginEnabled(plugin.entryId, plugin.enabled))
      if (restored.application !== 'applied' && restored.application !== 'restart-required') failed.push(plugin.entryId)
    } catch { failed.push(plugin.entryId) }
  }
  try {
    const restored = unwrapRemote(await manager.setBundleEnabled(name, false))
    if (restored.application !== 'applied' && restored.application !== 'restart-required') failed.push(name)
  } catch { failed.push(name) }
  return failed.length ? { kind: 'applyFailed', detail: `${notice.kind} (${failed.join(', ')})` } : notice
}

/**
 * DSH only exposes setPluginEnabled for live entries. An unselected layer has no editable rows.
 * Read the actual layer immediately after selecting it, including members newer than this catalog.
 */
async function activate(
  manager: ProfileManagerClient,
  source: BundleInfo,
  plan: MutationPlan,
): Promise<Inventory | ExecutionNotice> {
  const name = source.name
  const result = unwrapRemote(await manager.setBundleEnabled(name, true))
  const notice = outcome(result, 'applyFailed')
  // Another client may have enabled the bundle since preflight. Do not touch its defaults.
  if (!result.changed) return notice ?? readInventory(manager)
  const changed: PluginInfo[] = []
  if (notice) return restoreSelection(manager, name, changed, notice)
  try {
    const inventory = await readInventory(manager)
    const bundle = inventory.bundles.find(item => item.name === name && item.enabled)
    const missing = source.rows.find(row => plan.rowTargets.has(row.rowId)
      && !bundle?.rows.some(live => live.rowId === row.rowId && live.moduleName === row.moduleName))
    if (!bundle || missing) {
      return restoreSelection(manager, name, changed, { kind: 'bundleMissing', detail: missing?.rowId ?? name })
    }
    const targets = new Map<string, boolean>()
    const aggregate = ATLAS_TOPICS.some(topic => ATLAS_BUNDLES[topic] === name)
    for (const row of bundle.rows) {
      // The aggregate's own runtime and its subpaths own the settings UI, not a member choice.
      if (!plan.rowTargets.has(row.rowId)
        && (!aggregate || row.moduleName === name || row.moduleName.startsWith(`${name}/`))) continue
      targets.set(row.rowId, plan.rowTargets.get(row.rowId) ?? false)
    }
    const settled = await applyRows(manager, inventory, targets, changed)
    return 'kind' in settled ? restoreSelection(manager, name, changed, settled) : settled
  } catch (error) {
    return restoreSelection(manager, name, changed, failure('applyFailed', error))
  }
}

export async function executeMutationPlan(
  manager: ProfileManagerClient,
  plan: MutationPlan,
  writeRightSidebarMode: RightSidebarConfigWriter,
  onProgress: (stage: ExecutionProgress) => void,
): Promise<ExecutionResult> {
  const blocked = blocker(plan)
  if (blocked) return { ok: false, notice: blocked }
  if (plan.rowTargets.size === 0 && plan.rightSidebarMode === undefined) return { ok: true }
  let stage: 'installFailed' | 'applyFailed' | 'configFailed' = 'applyFailed'
  try {
    let inventory = await readInventory(manager)
    const preflight = recheck(plan, inventory, true)
    if ('kind' in preflight) return { ok: false, notice: preflight }

    if (preflight.installBundles.length) {
      stage = 'installFailed'
      onProgress('installing')
      for (const name of preflight.installBundles) {
        const result = unwrapRemote(await manager.installBundle(name, {
          registry: NPM_REGISTRY,
          saveExact: true,
          enabled: false,
        }))
        const notice = outcome(result, stage)
        if (notice && result.error?.code !== 'already-installed') return { ok: false, notice }
      }
      inventory = await readInventory(manager)
    }

    stage = 'applyFailed'
    onProgress('applying')
    for (const name of plan.bundleEnable) {
      const current = recheck(plan, inventory, false)
      if ('kind' in current) return { ok: false, notice: current }
      if (!current.bundleEnable.includes(name)) continue
      const source = inventory.bundles.find(bundle => bundle.name === name)
      if (!source) return { ok: false, notice: { kind: 'bundleMissing', detail: name } }
      const settled = await activate(manager, source, plan)
      if ('kind' in settled) return { ok: false, notice: settled }
      inventory = settled
    }
    const applied = await applyRows(manager, inventory, plan.rowTargets)
    if ('kind' in applied) return { ok: false, notice: applied }

    if (plan.rightSidebarMode !== undefined) {
      stage = 'configFailed'
      onProgress('configuring')
      const saved = await writeRightSidebarMode(plan.rightSidebarMode)
      if (saved !== 'applied') return { ok: false, notice: { kind: saved === 'config-readonly' ? 'configReadOnly' : 'configFailed' } }
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, notice: failure(stage, error) }
  }
}
