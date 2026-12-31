/** Pure shared-draft planner, dependency/conflict resolver, search, and wire validators. */
import {
  CONTRACT_VERSION, checkAllowedKeys, findMatchingOption, isLocalId, isPackageName, isPlainObject,
  isQualifiedId, rowModuleName, sameSaved, targetMatches,
  type Caution, type CollectionSpec, type GroupSpec, type OptionRef, type ParsedSettingItem, type PreferenceScope,
  type PreferenceValue, type SavedPreference, type SettingOption,
} from './contract.js'
import { presetPlatforms, suits, type Platform, type PlatformsOf } from './platform.js'
import type { PackageInstallInfo, PresetSpec } from './presets.js'
import type { SurfaceId } from './surfaces.js'

export const PROFILE_ROUTE = '/api/dsh-atlas-profile'
export const ASSET_ROUTE = '/api/dsh-atlas-profile/asset'
export const EXPORT_ROUTE = `${PROFILE_ROUTE}/export`
export const UNIVERSE_OWNER = '@miorin/dsh-atlas-universe'

export type RowState = 'absent' | 'unselected' | 'disabled' | 'active' | 'multi-row' | 'ambiguous' | 'unverified'
export type GroupToggleState = 'on' | 'partial' | 'off'

export interface BundleStatus {
  owner: string; installed: boolean; enabled: boolean; rowState: RowState
  rowId?: string; entryId?: string; version?: string; source?: string
  metaTitle?: string; metaDescription?: string; problem?: string
}
export interface SnapshotItem extends ParsedSettingItem {
  source: 'installed' | 'preset-fallback'
  rowState?: RowState; rowId?: string
  profileSaved: Record<string, SavedPreference>; profileWritable: Record<string, boolean>
  imageUrl?: string; problem?: string; tweak?: boolean; standalone?: boolean
}
export interface StandaloneSnapshot {
  version: 1; locale: string
  currentProfile?: string
  registries: { expected?: string }
  bundles: Record<string, BundleStatus>; installInfo: Record<string, PackageInstallInfo>
  groups: GroupSpec[]; collections: CollectionSpec[]; presets: PresetSpec[]
  items: SnapshotItem[]; problems: { owner: string; title: string; reason: string }[]
}

export interface ClientItemPreferences {
  bindingEpoch?: number; saved: Record<string, SavedPreference>
  writable: Record<string, boolean>; error?: 'stale' | 'unverified'
}
export type ClientPreferencesMap = Record<string, ClientItemPreferences | undefined>

export interface DraftEntry {
  itemId: string; optionId: string; order: number; source: string
  baselineRowState: RowState; baselineRowId?: string; baselineBindingEpoch?: number
  profileProviderDetached?: true
  baselineProfilePrefs: Record<string, SavedPreference | undefined>
  baselineDevicePrefs: Record<string, SavedPreference | undefined>
  baselineTarget: Record<string, PreferenceValue>
  baselineRequires: OptionRef[]
}
export type DraftState = Record<string, DraftEntry>

export type PlanConflict =
  | { kind: 'cycle'; path: string[] }
  | { kind: 'dangling'; itemId: string; optionId: string; ref: OptionRef }
  | { kind: 'requires-explicit-conflict'; itemId: string; wanted: string; explicit: string; requiredBy: string[] }
  | { kind: 'requires-conflict'; itemId: string; options: [string, string]; paths: [string[], string[]] }
  | { kind: 'mutual-conflict'; itemId: string; optionId: string; against: OptionRef }
  | { kind: 'key-conflict'; owner: string; key: string; items: [string, string] }
  | { kind: 'missing-install-info'; owner: string; itemId: string }
  | { kind: 'stale'; itemId: string; reason: string }
  | { kind: 'unavailable'; itemId: string; reason: string }

export interface PlannedPreferenceChange { prefId: string; scope: PreferenceScope; before?: SavedPreference; after: PreferenceValue }
export interface PlannedInstall { owner: string; registry?: string; title: string; description: string; reasons: string[] }
export interface PlannedChange {
  itemId: string; owner: string; title: string; optionId: string; optionLabel: string
  currentOptionId?: string; currentOptionLabel?: string; explicit: boolean
  enableChange?: 'install-and-enable' | 'enable' | 'disable'
  profilePrefs: PlannedPreferenceChange[]; devicePrefs: PlannedPreferenceChange[]
  requiredBy: string[]; affectedPresets: string[]; affectedDependents: string[]
  baselineRowState: RowState; baselineRowId?: string
  baselineProfilePrefs: Record<string, SavedPreference | undefined>
  baselineDevicePrefs: Record<string, SavedPreference | undefined>
  requires: OptionRef[]; stale: boolean; blocked?: string
}
export interface PresetEvaluation {
  preset: PresetSpec; actualState: GroupToggleState; previewState: GroupToggleState
  missingMembers: string[]; pending: boolean
  /** Members and transitive dependencies needed when enabling this preset. */
  requiredItemIds: string[]
  /** Deduplicated uninstalled package owners needed for this preset (including transitive deps). */
  installOwners: string[]
  /** Subset of `installOwners` already staged to be installed by other draft edits. */
  sharedInstallOwners: string[]
  /** Subset of `installOwners` that enabling this preset would newly add to installs. */
  additionalInstallOwners: string[]
  /** Visual DSH surfaces touched by this preset (falls back to `['none']` when none). */
  surfaces: SurfaceId[]
  /** Settings it turns on that users should read about first, one for each package. Guided choices and shared switches leave such entries out. */
  cautioned: SnapshotItem[]
}
export interface CollectionEvaluation {
  collection: CollectionSpec; members: SnapshotItem[]
  actualState: GroupToggleState; previewState: GroupToggleState; pending: boolean
}
export interface ItemEvaluation {
  item: SnapshotItem; bundle: BundleStatus; rowWillBeActive: boolean; actualOption?: SettingOption; previewOption?: SettingOption
  savedPrefs: Record<string, SavedPreference>; writablePrefs: Record<string, boolean>
  explicitDraft?: DraftEntry; impliedOption?: SettingOption; impliedBy: string[]
  pending: boolean; stale: boolean; blocked?: string
  /** Itself or a setting it requires, as for presets. */
  cautioned: SnapshotItem[]
}
export interface EvaluatedPlan {
  items: Record<string, ItemEvaluation>; presets: PresetEvaluation[]; collections: CollectionEvaluation[]
  changes: PlannedChange[]; installs: PlannedInstall[]; conflicts: PlanConflict[]
  hasHostChanges: boolean; hasDeviceChanges: boolean; canApply: boolean
}
export interface ApplyOperation {
  itemId: string; owner: string; optionId: string; target: Record<string, PreferenceValue>
  requires: OptionRef[]; expectedRowState: RowState; expectedRowId?: string
  expectedProfilePrefs: Record<string, SavedPreference | undefined>; expectedAffected: string[]
}
export interface ApplyCommand {
  version: 1; action: 'apply'; locale: string; ticket?: string
  expectedInstalls: { owner: string; version: string; registry?: string }[]
  operations: ApplyOperation[]
}
export interface PreviewInstallsCommand { version: 1; action: 'preview-installs'; locale: string; owners: string[] }
export interface InstallPreviewPackage {
  owner: string; status: 'ready' | 'already-installed' | 'unavailable' | 'failed'
  version?: string; registry?: string; reason?: string; detail?: string
}
export interface InstallPreviewResponse {
  version: 1; status: 'ready' | 'already-installed' | 'partial' | 'failed'
  ticket?: string; packages: InstallPreviewPackage[]; snapshot?: StandaloneSnapshot
}
export type ItemOutcomeStatus = 'applied' | 'skipped' | 'installed-only' | 'restart-required' | 'stale' | 'conflict' | 'failed' | 'unverified' | 'not-run'
export interface ItemApplyOutcome { itemId: string; owner: string; status: ItemOutcomeStatus; reason?: string; detail?: string }
export interface ApplyResponse {
  version: 1; status: 'applied' | 'partial' | 'stale' | 'conflict' | 'restart-required' | 'failed' | 'unverified'
  outcomes: ItemApplyOutcome[]; snapshot?: StandaloneSnapshot; error?: string
}
export interface PreviewUniverseCommand { version: 1; action: 'preview-universe'; locale: string }
export interface InstallUniverseCommand { version: 1; action: 'install-universe'; locale: string; ticket: string }
export interface UniversePreviewResponse {
  version: 1; status: 'ready' | 'already-installed' | 'unavailable' | 'failed'
  ticket?: string; owner?: typeof UNIVERSE_OWNER; packageVersion?: string; registry?: string; description?: string
  reason?: string; detail?: string; snapshot?: StandaloneSnapshot
}
export interface UniverseInstallResponse {
  version: 1; status: 'applied' | 'already-installed' | 'restart-required' | 'stale' | 'conflict' | 'failed'
  reason?: string; detail?: string; snapshot?: StandaloneSnapshot
}

interface ItemCtx {
  item: SnapshotItem; bundle: BundleStatus
  saved: Record<string, SavedPreference>; writable: Record<string, boolean>
  actual?: SettingOption; effective?: SettingOption
}

/** Where an entry with these cautioned settings is listed. Still being tried out weighs more than a change to familiar actions. */
export const cautionKind = (cautioned: readonly SnapshotItem[]): Caution['kind'] =>
  cautioned.some(item => item.cautions?.some(c => c.kind === 'experimental')) ? 'experimental' : 'impact'

/** Members and all that turning them on pulls in, dependencies first. */
function withRequired(memberIds: readonly string[], itemOf: (id: string) => SnapshotItem | undefined): string[] {
  const out: string[] = [], seen = new Set<string>()
  const visit = (id: string) => {
    if (seen.has(id)) return
    seen.add(id)
    for (const r of itemOf(id)?.options.find(o => o.id === 'on')?.requires ?? []) visit(r.item)
    out.push(id)
  }
  for (const id of memberIds) visit(id)
  return out
}

/** The settings that turning these on turns on and that users should read about first, deduplicated per owner and caution text. */
function cautionedAmong(ids: readonly string[], itemOf: (id: string) => SnapshotItem | undefined): SnapshotItem[] {
  const byCaution = new Map<string, SnapshotItem>()
  for (const id of withRequired(ids, itemOf)) {
    const item = itemOf(id)
    if (!item?.cautions?.length) continue
    const key = `${item.owner}\0${JSON.stringify(item.cautions)}`
    if (!byCaution.has(key)) byCaution.set(key, item)
  }
  return [...byCaution.values()]
}

const absentBundle = (owner: string): BundleStatus => ({ owner, installed: false, enabled: false, rowState: 'absent' })

function buildContextMap(snapshot: StandaloneSnapshot, clientPrefs: ClientPreferencesMap): Map<string, ItemCtx> {
  const map = new Map<string, ItemCtx>()
  for (const item of snapshot.items) {
    const rawBundle = snapshot.bundles[item.owner] ?? absentBundle(item.owner)
    const bundle: BundleStatus = item.rowState
      ? { ...rawBundle, rowState: item.rowState, ...(item.rowId ? { rowId: item.rowId } : { rowId: undefined }) }
      : rawBundle
    const active = bundle.rowState === 'active', client = clientPrefs[item.id]
    const saved: Record<string, SavedPreference> = {}, writable: Record<string, boolean> = {}
    for (const p of item.preferences) {
      const s = p.scope === 'profile' ? item.profileSaved[p.id] : active ? client?.saved[p.id] : undefined
      saved[p.id] = s ?? { state: 'unavailable', reason: active ? p.id : 'inactive' }
      writable[p.id] = active && Boolean(p.scope === 'profile' ? item.profileWritable[p.id] : client?.writable[p.id])
    }
    const actual = item.control !== 'detail' && !item.problem ? findMatchingOption(item, active, saved, true) : undefined
    map.set(item.id, { item, bundle, saved, writable, actual, effective: actual })
  }
  return map
}

function requiresMet(opt: SettingOption, ctx: ReadonlyMap<string, ItemCtx>, mode: 'actual' | 'effective', seen = new Set<string>()): boolean {
  for (const r of opt.requires) {
    const key = `${r.item}/${r.option}`
    if (seen.has(key)) return false
    seen.add(key)
    const dep = ctx.get(r.item), depOpt = dep?.item.options.find(o => o.id === r.option)
    if (!dep || !depOpt) return false
    if (mode === 'actual') {
      if (!dep.bundle.installed || !targetMatches(depOpt.target, dep.bundle.rowState === 'active', dep.saved, true)) return false
    } else if (dep.effective?.id !== r.option) return false
    if (!requiresMet(depOpt, ctx, mode, seen)) return false
  }
  return true
}

export function selectItemDraft(
  snapshot: StandaloneSnapshot, clientPrefs: ClientPreferencesMap, draft: DraftState,
  itemId: string, optionId: string, source = 'item',
): DraftState {
  const ctx = buildContextMap(snapshot, clientPrefs), c = ctx.get(itemId)
  const opt = c && c.item.control !== 'detail' && !c.item.problem ? c.item.options.find(o => o.id === optionId) : undefined
  if (!c || !opt) return draft
  const next: DraftState = { ...draft }
  if (opt.target.enabled === false) {
    const mod = rowModuleName(c.item.owner, c.item.row)
    for (const peer of snapshot.items) {
      if (peer.control === 'choice' && !peer.scopes.enabled && peer.owner === c.item.owner && rowModuleName(peer.owner, peer.row) === mod) {
        delete next[peer.id]
      }
    }
  }
  if (targetMatches(opt.target, c.bundle.rowState === 'active', c.saved, true) && requiresMet(opt, ctx, 'actual')) {
    delete next[itemId]
    return next
  }
  const order = Object.values(draft).reduce((m, e) => Math.max(m, e.order), 0) + 1
  const baselineProfilePrefs: Record<string, SavedPreference | undefined> = {}
  const baselineDevicePrefs: Record<string, SavedPreference | undefined> = {}
  for (const p of c.item.preferences) (p.scope === 'profile' ? baselineProfilePrefs : baselineDevicePrefs)[p.id] = { ...c.saved[p.id] }
  const epoch = clientPrefs[itemId]?.bindingEpoch
  next[itemId] = {
    itemId, optionId, order, source,
    baselineRowState: c.bundle.rowState, ...(c.bundle.rowId ? { baselineRowId: c.bundle.rowId } : {}),
    ...(epoch !== undefined ? { baselineBindingEpoch: epoch } : {}),
    baselineProfilePrefs, baselineDevicePrefs, baselineTarget: { ...opt.target }, baselineRequires: opt.requires.map(r => ({ ...r })),
  }
  return next
}

export function revertItemDraft(draft: DraftState, itemId: string): DraftState {
  if (!Object.hasOwn(draft, itemId)) return draft
  const next = { ...draft }; delete next[itemId]; return next
}

export function togglePresetDraft(snapshot: StandaloneSnapshot, prefs: ClientPreferencesMap, draft: DraftState, presetId: string, enable: boolean): DraftState {
  const preset = snapshot.presets.find(p => p.id === presetId)
  return preset ? preset.members.reduce((d, id) => selectItemDraft(snapshot, prefs, d, id, enable ? 'on' : 'off', `preset:${presetId}`), draft) : draft
}

/** Looks up the platforms each setting is made for. */
export function itemPlatforms(snapshot: StandaloneSnapshot): PlatformsOf {
  const byId = new Map(snapshot.items.map(i => [i.id, i.platforms]))
  return id => byId.get(id)
}

/** Whether to suggest a package here: it serves this device and needs no caution. Packages Profile knows nothing about pass. */
export function suggestable(snapshot: StandaloneSnapshot | undefined, owner: string, device: Platform | undefined): boolean {
  const byId = new Map(snapshot?.items.map(i => [i.id, i])), items = [...byId.values()].filter(i => i.owner === owner)
  return !items.length || items.some(i => suits(i.platforms, device) && !cautionedAmong([i.id], id => byId.get(id)).length)
}

/** Presets that work side by side for most people. The rest answer a particular need, so they are chosen one by one. */
export const COMMON_PRESETS: ReadonlySet<string> = new Set(['projects', 'sidebar-inbox', 'background', 'archive', 'focus', 'mobile'])

/** The common presets to offer on this device. One that would turn on a cautioned setting is left to the user. */
export function commonPresets(snapshot: StandaloneSnapshot, device?: Platform): PresetSpec[] {
  const platformsOf = itemPlatforms(snapshot), byId = new Map(snapshot.items.map(i => [i.id, i]))
  return snapshot.presets.filter(p => COMMON_PRESETS.has(p.id) && suits(presetPlatforms(p.members, platformsOf), device)
    && !cautionedAmong(p.members, id => byId.get(id)).length)
}

/** Stages the common presets of this device. The others stay as they are. */
export function selectCommonPresetsDraft(snapshot: StandaloneSnapshot, prefs: ClientPreferencesMap, draft: DraftState, device?: Platform): DraftState {
  return commonPresets(snapshot, device).reduce((d, preset) => togglePresetDraft(snapshot, prefs, d, preset.id, true), draft)
}

export function toggleGroupDraft(
  snapshot: StandaloneSnapshot, prefs: ClientPreferencesMap, draft: DraftState,
  itemIds: readonly string[], enable: boolean, source = 'group',
): DraftState {
  // A choice names the option that stops its plugin itself, such as the native layout.
  const off = (id: string) => snapshot.items.find(i => i.id === id)?.options.find(o => o.target.enabled === false)?.id ?? 'off'
  return itemIds.reduce((d, id) => selectItemDraft(snapshot, prefs, d, id, enable ? 'on' : off(id), source), draft)
}

/** Populate an editable draft from a pre-apply baseline without writing anything. */
export function restoreBaselineDraft(
  snapshot: StandaloneSnapshot, prefs: ClientPreferencesMap,
  entries: readonly { itemId: string; optionId: string }[],
): DraftState {
  return entries.reduce((d, e) => selectItemDraft(snapshot, prefs, d, e.itemId, e.optionId, 'restore'), {} as DraftState)
}

export function toggleCollectionDraft(snapshot: StandaloneSnapshot, prefs: ClientPreferencesMap, draft: DraftState, colId: string, enable: boolean): DraftState {
  return snapshot.items
    .filter(i => i.source === 'installed' && i.control === 'switch' && !i.problem && i.joins.includes(colId))
    .sort((a, b) => a.id.localeCompare(b.id))
    .reduce((d, m) => selectItemDraft(snapshot, prefs, d, m.id, enable ? 'on' : 'off', `collection:${colId}`), draft)
}

export function sameTarget(a: Record<string, PreferenceValue>, b: Record<string, PreferenceValue>): boolean {
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && a[k] === b[k])
}

function preinstalledMatching(entry: DraftEntry, c: ItemCtx): boolean {
  return entry.baselineRowState === 'absent' && (c.bundle.rowState === 'unselected' || c.bundle.rowState === 'disabled')
}

function staleReasonOf(entry: DraftEntry, c: ItemCtx, opt: SettingOption, clientPrefs: ClientPreferencesMap): string | undefined {
  if (c.item.problem) return c.item.problem
  for (const pref of c.item.preferences) {
    const baseline = pref.scope === 'profile' ? entry.baselineProfilePrefs : entry.baselineDevicePrefs
    if (Object.hasOwn(opt.target, pref.id) && !Object.hasOwn(baseline, pref.id)) return `scope-changed:${pref.id}`
  }
  if (c.bundle.installed && targetMatches(opt.target, c.bundle.rowState === 'active', c.saved, true)) return undefined
  if (entry.profileProviderDetached) return 'provider-remounted'
  if (!sameTarget(entry.baselineTarget, opt.target)) return 'target-changed'
  const sig = (refs: OptionRef[]) => refs.map(r => `${r.item}/${r.option}`).sort().join(',')
  if (sig(entry.baselineRequires) !== sig(opt.requires)) return 'requires-changed'
  if (c.bundle.rowState !== entry.baselineRowState && !preinstalledMatching(entry, c)) return 'row-state-changed'
  if (entry.baselineRowId && c.bundle.rowId !== entry.baselineRowId) return 'row-id-changed'
  if (entry.baselineBindingEpoch !== undefined && c.item.scopes.device && clientPrefs[c.item.id]?.bindingEpoch !== entry.baselineBindingEpoch) return 'provider-remounted'
  for (const p of c.item.preferences) {
    if (!Object.hasOwn(opt.target, p.id)) continue
    const now = c.saved[p.id], before = (p.scope === 'profile' ? entry.baselineProfilePrefs : entry.baselineDevicePrefs)[p.id]
    if (now?.state === 'explicit' && now.value === opt.target[p.id]) continue
    if (c.bundle.rowState === 'active' && !sameSaved(before, now)) return `preference-changed:${p.id}`
  }
}

export function evaluatePlan(snapshot: StandaloneSnapshot, clientPrefs: ClientPreferencesMap, draft: DraftState): EvaluatedPlan {
  const ctx = buildContextMap(snapshot, clientPrefs)
  const conflicts: PlanConflict[] = []
  const explicit = new Map<string, { entry: DraftEntry; opt: SettingOption; stale?: string }>()
  for (const entry of Object.values(draft).sort((a, b) => a.order - b.order)) {
    const c = ctx.get(entry.itemId), opt = c?.item.options.find(o => o.id === entry.optionId)
    if (!c || !opt) { conflicts.push({ kind: 'stale', itemId: entry.itemId, reason: 'option-missing' }); continue }
    const stale = staleReasonOf(entry, c, opt, clientPrefs)
    if (stale) conflicts.push({ kind: 'stale', itemId: entry.itemId, reason: stale })
    explicit.set(entry.itemId, { entry, opt, stale })
    c.effective = opt
  }

  const implied = new Map<string, { opt: SettingOption; paths: string[][]; requiredBy: Set<string> }>()
  function expand(fromId: string, fromOpt: SettingOption, parents: string[], caller: string) {
    for (const ref of fromOpt.requires) {
      const step = `${ref.item}/${ref.option}`, path = [...parents, step]
      if (parents.includes(step)) { conflicts.push({ kind: 'cycle', path }); continue }
      const dep = ctx.get(ref.item), depOpt = dep?.item.options.find(o => o.id === ref.option)
      if (!dep || !depOpt || dep.item.problem) { conflicts.push({ kind: 'dangling', itemId: fromId, optionId: fromOpt.id, ref }); continue }
      const exp = explicit.get(ref.item)
      if (exp) {
        if (exp.opt.id !== depOpt.id) conflicts.push({ kind: 'requires-explicit-conflict', itemId: ref.item, wanted: depOpt.id, explicit: exp.opt.id, requiredBy: [caller] })
        continue
      }
      const prev = implied.get(ref.item)
      if (prev) {
        if (prev.opt.id !== depOpt.id) conflicts.push({ kind: 'requires-conflict', itemId: ref.item, options: [prev.opt.id, depOpt.id], paths: [prev.paths[0], path] })
        else { prev.paths.push(path); prev.requiredBy.add(caller) }
        continue
      }
      implied.set(ref.item, { opt: depOpt, paths: [path], requiredBy: new Set([caller]) })
      dep.effective = depOpt
      expand(ref.item, depOpt, path, caller)
    }
  }
  for (const [id, { opt }] of explicit) expand(id, opt, [`${id}/${opt.id}`], id)

  // Order-independent mutual conflicts & same-package key conflicts.
  const reported = new Set<string>(), ownerKeys = new Map<string, Map<string, { itemId: string; value: PreferenceValue }>>()
  for (const [id, c] of ctx) {
    if (c.effective) {
      for (const ref of c.effective.conflicts) {
        if (ctx.get(ref.item)?.effective?.id === ref.option) {
          const pair = [`${id}/${c.effective.id}`, `${ref.item}/${ref.option}`].sort().join('::')
          if (!reported.has(pair)) { reported.add(pair); conflicts.push({ kind: 'mutual-conflict', itemId: id, optionId: c.effective.id, against: ref }) }
        }
      }
    }
    const chosen = explicit.get(id)?.opt ?? implied.get(id)?.opt
    if (chosen) {
      const m = ownerKeys.get(c.item.owner) ?? ownerKeys.set(c.item.owner, new Map()).get(c.item.owner)!
      for (const [k, v] of Object.entries(chosen.target)) {
        const scopeKey = k === 'enabled' ? `enabled:${rowModuleName(c.item.owner, c.item.row)}` : k
        const prev = m.get(scopeKey)
        if (prev && prev.value !== v) conflicts.push({ kind: 'key-conflict', owner: c.item.owner, key: k, items: [prev.itemId, id] })
        else if (!prev) m.set(scopeKey, { itemId: id, value: v })
      }
    }
  }

  const effectiveActive = (id: string) => {
    const c = ctx.get(id)
    if (!c) return false
    const chosen = explicit.get(id)?.opt ?? implied.get(id)?.opt
    return chosen && Object.hasOwn(chosen.target, 'enabled') ? chosen.target.enabled === true : c.bundle.rowState === 'active'
  }
  const groupState = (ids: string[], missing: string[]): { actual: GroupToggleState; preview: GroupToggleState } => {
    let act = 0, pre = 0
    for (const id of ids) {
      const c = ctx.get(id), on = c?.item.options.find(o => o.id === 'on')
      if (c && on && c.bundle.installed && c.bundle.rowState === 'active' && requiresMet(on, ctx, 'actual')) act++
      if (c && on && effectiveActive(id) && requiresMet(on, ctx, 'effective')) pre++
    }
    const n = ids.length
    return {
      actual: !act ? 'off' : n > 0 && act === n && !missing.length ? 'on' : 'partial',
      preview: !pre ? 'off' : n > 0 && pre === n ? 'on' : 'partial',
    }
  }

  const itemOf = (id: string) => ctx.get(id)?.item
  const stagedOwners = new Set<string>()
  for (const id of new Set([...explicit.keys(), ...implied.keys()])) {
    const c = ctx.get(id), opt = explicit.get(id)?.opt ?? implied.get(id)?.opt
    if (c && opt?.target.enabled === true && !c.bundle.installed) stagedOwners.add(c.item.owner)
  }
  const presets: PresetEvaluation[] = snapshot.presets.map(preset => {
    const missingMembers = preset.members.filter(id => !(ctx.get(id)?.bundle.installed))
    const { actual, preview } = groupState(preset.members, missingMembers)
    const requiredItemIds = withRequired(preset.members, itemOf)
    const installOwners: string[] = [], seenOwners = new Set<string>()
    const surfaces: SurfaceId[] = [], seenSurfaces = new Set<SurfaceId>()
    for (const id of requiredItemIds) {
      const c = ctx.get(id)
      if (!c) continue
      if (!c.bundle.installed && !seenOwners.has(c.item.owner)) { seenOwners.add(c.item.owner); installOwners.push(c.item.owner) }
      for (const s of c.item.surface ?? ['none']) if (!seenSurfaces.has(s)) { seenSurfaces.add(s); surfaces.push(s) }
    }
    const visualSurfaces = surfaces.filter(s => s !== 'none')
    const sharedInstallOwners = preview === 'on' ? [] : installOwners.filter(owner => stagedOwners.has(owner))
    const additionalInstallOwners = installOwners.filter(owner => !sharedInstallOwners.includes(owner))
    return {
      preset, actualState: actual, previewState: preview, missingMembers,
      pending: preset.members.some(id => explicit.has(id) || implied.has(id)),
      requiredItemIds, installOwners, sharedInstallOwners, additionalInstallOwners,
      surfaces: visualSurfaces.length ? visualSurfaces : ['none'], cautioned: cautionedAmong(preset.members, itemOf),
    }
  })
  const collections: CollectionEvaluation[] = snapshot.collections.map(collection => {
    const members = snapshot.items.filter(i => i.source === 'installed' && i.control === 'switch' && !i.problem && i.joins.includes(collection.id)).sort((a, b) => a.id.localeCompare(b.id))
    const ids = members.map(m => m.id)
    const { actual, preview } = groupState(ids, [])
    return { collection, members, actualState: actual, previewState: preview, pending: ids.some(id => explicit.has(id) || implied.has(id)) }
  })

  const rowTarget = (item: SnapshotItem) => ownerKeys.get(item.owner)?.get(`enabled:${rowModuleName(item.owner, item.row)}`)
  const rowWillBeActive = (c: ItemCtx) => (rowTarget(c.item)?.value ?? (c.bundle.rowState === 'active')) === true

  const rawChanges = new Map<string, PlannedChange>(), installsMap = new Map<string, PlannedInstall>()
  for (const id of new Set([...explicit.keys(), ...implied.keys()])) {
    const exp = explicit.get(id), imp = implied.get(id), c = ctx.get(id)!, opt = (exp?.opt ?? imp!.opt)
    const wantsOn = opt.target.enabled === true, wantsOff = opt.target.enabled === false
    const enableChange = wantsOn && c.bundle.rowState !== 'active' ? (c.bundle.installed ? 'enable' : 'install-and-enable')
      : wantsOff && c.bundle.rowState === 'active' ? 'disable' : undefined
    const profilePrefs: PlannedPreferenceChange[] = [], devicePrefs: PlannedPreferenceChange[] = []
    let blocked = ['multi-row', 'ambiguous', 'unverified'].includes(c.bundle.rowState) ? `bundle-${c.bundle.rowState}` : undefined
    const ownerActive = rowWillBeActive(c)
    for (const p of c.item.preferences) {
      if (!Object.hasOwn(opt.target, p.id)) continue
      const cur = c.saved[p.id], after = opt.target[p.id]
      if (cur?.state === 'explicit' && cur.value === after) continue
      const ch: PlannedPreferenceChange = { prefId: p.id, scope: p.scope, before: cur, after }
      if (p.scope === 'profile') profilePrefs.push(ch)
      else {
        devicePrefs.push(ch)
        if (clientPrefs[id]?.error) blocked ??= `device-${clientPrefs[id]!.error}`
      }
      if (!ownerActive) blocked ??= 'inactive'
      else if (c.bundle.rowState === 'active' && (!c.writable[p.id] || cur?.state === 'unavailable')) blocked ??= `preference-unavailable:${p.id}`
    }
    if (!enableChange && !profilePrefs.length && !devicePrefs.length) continue
    if (enableChange === 'install-and-enable') {
      const info = snapshot.installInfo[c.item.owner]
      if (!info) { blocked ??= 'missing-install-info'; conflicts.push({ kind: 'missing-install-info', owner: c.item.owner, itemId: id }) }
      else {
        const reasons = imp ? [...imp.requiredBy].map(r => ctx.get(r)?.item.title ?? r) : [c.item.title]
        const prev = installsMap.get(c.item.owner)
        if (prev) { for (const reason of reasons) if (!prev.reasons.includes(reason)) prev.reasons.push(reason) }
        else installsMap.set(c.item.owner, { owner: c.item.owner, ...(snapshot.registries.expected ? { registry: snapshot.registries.expected } : {}), title: info.title, description: info.description, reasons })
      }
    }
    if (blocked) conflicts.push({ kind: 'unavailable', itemId: id, reason: blocked })
    const affectedPresets = presets.filter(p => p.preset.members.includes(id) && p.actualState !== p.previewState).map(p => p.preset.id)
    const affectedDependents = c.actual && c.actual.id !== opt.id
      ? [...ctx.values()].filter(p => p.item.id !== id && p.effective && (p.bundle.rowState === 'active' || explicit.has(p.item.id) || implied.has(p.item.id))
        && p.effective.requires.some(r => r.item === id && r.option === c.actual!.id)).map(p => p.item.id).sort()
      : []
    const prefsOf = (scope: PreferenceScope) => Object.fromEntries(c.item.preferences.filter(p => p.scope === scope).map(p => [p.id, c.saved[p.id]]))
    const preinstalled = exp && !exp.stale && preinstalledMatching(exp.entry, c)
    rawChanges.set(id, {
      itemId: id, owner: c.item.owner, title: c.item.title, optionId: opt.id, optionLabel: opt.label,
      currentOptionId: c.actual?.id, currentOptionLabel: c.actual?.label, explicit: Boolean(exp),
      enableChange, profilePrefs, devicePrefs, requiredBy: imp ? [...imp.requiredBy].sort() : [],
      affectedPresets, affectedDependents,
      baselineRowState: preinstalled ? c.bundle.rowState : exp?.entry.baselineRowState ?? c.bundle.rowState,
      baselineRowId: preinstalled ? c.bundle.rowId : exp?.entry.baselineRowId ?? c.bundle.rowId,
      baselineProfilePrefs: exp?.entry.baselineProfilePrefs ?? prefsOf('profile'),
      baselineDevicePrefs: exp?.entry.baselineDevicePrefs ?? prefsOf('device'),
      requires: opt.requires, stale: Boolean(exp?.stale), blocked,
    })
  }

  const changes: PlannedChange[] = [], done = new Set<string>(), stack = new Set<string>()
  // An inactive row must start in this batch before its preferences can be read or written.
  const afterEnable = new Map<string, string[]>()
  for (const [id, ch] of rawChanges) {
    const c = ctx.get(id)!
    if (c.bundle.rowState === 'active' || c.item.scopes.enabled) continue
    const toggle = rowTarget(c.item)
    if (toggle?.value !== true) continue
    const activation = rawChanges.get(toggle.itemId)!
    if (!ch.requires.some(r => r.item === activation.itemId)) {
      ch.requires = [...ch.requires, { item: activation.itemId, option: activation.optionId }]
    }
    afterEnable.set(toggle.itemId, [...(afterEnable.get(toggle.itemId) ?? []), id])
  }
  const ids = [...rawChanges.keys()].sort((a, b) => (explicit.get(a)?.entry.order ?? 1e9) - (explicit.get(b)?.entry.order ?? 1e9) || a.localeCompare(b))
  function emit(id: string) {
    if (done.has(id) || stack.has(id)) return
    stack.add(id)
    const ch = rawChanges.get(id)!
    if (ch.enableChange !== 'disable') {
      for (const dep of ch.requires) if (rawChanges.has(dep.item)) emit(dep.item)
    } else {
      for (const peer of ids) {
        if (peer !== id && rawChanges.get(peer)?.enableChange === 'disable'
          && (rawChanges.get(peer)?.requires.some(r => r.item === id) || ctx.get(peer)?.actual?.requires.some(r => r.item === id))) emit(peer)
      }
    }
    stack.delete(id); done.add(id); changes.push(ch)
    for (const pref of afterEnable.get(id) ?? []) emit(pref)
  }
  ids.forEach(emit)

  const items: Record<string, ItemEvaluation> = {}
  for (const [id, c] of ctx) {
    const exp = explicit.get(id), imp = implied.get(id), ch = rawChanges.get(id)
    items[id] = {
      item: c.item, bundle: c.bundle, rowWillBeActive: rowWillBeActive(c), actualOption: c.actual, previewOption: c.effective,
      savedPrefs: c.saved, writablePrefs: c.writable, explicitDraft: exp?.entry, impliedOption: imp?.opt,
      impliedBy: imp ? [...imp.requiredBy].sort() : [], pending: Boolean(ch), stale: Boolean(exp?.stale), blocked: ch?.blocked ?? c.item.problem,
      cautioned: cautionedAmong([id], itemOf),
    }
  }
  const installs = [...installsMap.values()]
  return {
    items, presets, collections, changes, installs, conflicts,
    hasHostChanges: changes.some(c => Boolean(c.enableChange) || c.profilePrefs.length > 0),
    hasDeviceChanges: changes.some(c => c.devicePrefs.length > 0),
    canApply: changes.length > 0 && conflicts.length === 0 && changes.every(c => !c.stale && !c.blocked),
  }
}

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s_-]/gu, '')

export function searchPlan(
  snapshot: StandaloneSnapshot,
  query: string,
  extraTerms?: Readonly<Record<string, readonly string[]>>,
) {
  const q = norm(query)
  if (!q) {
    return {
      presetIds: new Set(snapshot.presets.map(p => p.id)),
      collectionIds: new Set(snapshot.collections.map(c => c.id)),
      itemIds: new Set(snapshot.items.map(i => i.id)),
    }
  }
  const groups = new Map(snapshot.groups.map(g => [g.id, g.title])), titles = new Map(snapshot.items.map(i => [i.id, i.title]))
  const itemIds = new Set(snapshot.items.filter(i => {
    const b = snapshot.bundles[i.owner]
    return norm([
      i.title, i.description, i.owner, i.id, b?.metaTitle, b?.metaDescription,
      i.group && groups.get(i.group), ...i.keywords, ...(extraTerms?.[i.id] ?? []), ...i.options.map(o => o.label),
    ].filter(Boolean).join(' ')).includes(q)
  }).map(i => i.id))
  const presetIds = new Set(snapshot.presets.filter(p => p.members.some(id => itemIds.has(id)) || norm([p.title, p.description, p.id, ...p.members.map(id => titles.get(id) ?? id)].join(' ')).includes(q)).map(p => p.id))
  const collectionIds = new Set(snapshot.collections.filter(c => snapshot.items.some(i => i.joins.includes(c.id) && itemIds.has(i.id)) || norm([c.title, c.description, c.id].filter(Boolean).join(' ')).includes(q)).map(c => c.id))
  return { presetIds, collectionIds, itemIds }
}

export function buildApplyCommandForChanges(
  snapshot: StandaloneSnapshot,
  plan: EvaluatedPlan,
  subset: readonly PlannedChange[],
  ticket?: string,
  resolvedVersions?: Readonly<Record<string, { version: string; registry?: string }>>,
): ApplyCommand {
  const items = new Map(snapshot.items.map(i => [i.id, i]))
  const hostOps = subset.filter(c => Boolean(c.enableChange) || c.profilePrefs.length > 0)
  const owners = new Set(hostOps.filter(c => c.enableChange === 'install-and-enable').map(c => c.owner))
  return {
    version: 1, action: 'apply', locale: snapshot.locale, ...(ticket ? { ticket } : {}),
    expectedInstalls: plan.installs.filter(i => owners.has(i.owner)).map(i => {
      const resolved = resolvedVersions?.[i.owner]
      if (!ticket || !resolved?.version) throw Error(`Missing confirmed install preview for ${i.owner}`)
      const registry = resolved.registry ?? i.registry
      return { owner: i.owner, version: resolved.version, ...(registry ? { registry } : {}) }
    }),
    operations: hostOps.map(ch => {
      const item = items.get(ch.itemId)!, opt = item.options.find(o => o.id === ch.optionId)!
      const target: Record<string, PreferenceValue> = {}
      if (Object.hasOwn(opt.target, 'enabled')) target.enabled = opt.target.enabled
      for (const p of item.preferences) if (p.scope === 'profile' && Object.hasOwn(opt.target, p.id)) target[p.id] = opt.target[p.id]
      return {
        itemId: ch.itemId, owner: ch.owner, optionId: ch.optionId, target, requires: ch.requires,
        expectedRowState: ch.baselineRowState, ...(ch.baselineRowId ? { expectedRowId: ch.baselineRowId } : {}),
        expectedProfilePrefs: ch.baselineProfilePrefs, expectedAffected: ch.affectedDependents,
      }
    }),
  }
}

export function buildApplyCommand(
  snapshot: StandaloneSnapshot,
  plan: EvaluatedPlan,
  ticket?: string,
  resolvedVersions?: Readonly<Record<string, { version: string; registry?: string }>>,
): ApplyCommand {
  return buildApplyCommandForChanges(snapshot, plan, plan.changes, ticket, resolvedVersions)
}

const VALID_ROWS = new Set<RowState>(['absent', 'unselected', 'disabled', 'active', 'multi-row', 'ambiguous', 'unverified'])

function validSaved(raw: unknown): SavedPreference {
  if (!isPlainObject(raw)) throw Error('Invalid saved preference')
  if (raw.state === 'unavailable' && typeof raw.reason === 'string') return { state: 'unavailable', reason: raw.reason }
  if (raw.state === 'inherited') {
    if (raw.value === undefined) return { state: 'inherited' }
    if (typeof raw.value === 'string' || typeof raw.value === 'boolean') return { state: 'inherited', value: raw.value }
  }
  if (raw.state === 'explicit' && (typeof raw.value === 'string' || typeof raw.value === 'boolean')) return { state: 'explicit', value: raw.value }
  throw Error('Invalid saved preference')
}

export function parseSnapshotResponse(input: unknown): StandaloneSnapshot {
  if (!isPlainObject(input) || input.version !== CONTRACT_VERSION) throw Error('Unsupported profile snapshot version')
  checkAllowedKeys(input, 'snapshot', ['version', 'locale', 'registries', 'bundles', 'installInfo', 'groups', 'collections', 'presets', 'items', 'problems'], ['tweakGroups', 'currentProfile'])
  if (input.currentProfile !== undefined && (typeof input.currentProfile !== 'string' || !input.currentProfile.trim())) {
    throw Error('Invalid current profile')
  }
  if (typeof input.locale !== 'string' || !input.locale.trim() || !isPlainObject(input.registries) || !isPlainObject(input.bundles) || !isPlainObject(input.installInfo)
    || !Array.isArray(input.groups) || !Array.isArray(input.collections) || !Array.isArray(input.presets) || !Array.isArray(input.items) || !Array.isArray(input.problems)
    || (input.tweakGroups !== undefined && !Array.isArray(input.tweakGroups))) {
    throw Error('Invalid snapshot payload')
  }
  for (const [owner, b] of Object.entries(input.bundles)) {
    if (!isPackageName(owner) || !isPlainObject(b) || b.owner !== owner || !VALID_ROWS.has(b.rowState as RowState)) throw Error(`Invalid bundle status: ${owner}`)
  }
  for (const [owner, info] of Object.entries(input.installInfo)) {
    if (!isPackageName(owner)) throw Error(`Invalid installInfo owner: ${owner}`)
    const entry = checkAllowedKeys(info, `installInfo[${owner}]`, ['owner', 'title', 'description'])
    if (entry.owner !== owner || typeof entry.title !== 'string' || typeof entry.description !== 'string') {
      throw Error(`Invalid installInfo entry: ${owner}`)
    }
  }
  for (const item of input.items) {
    if (!isPlainObject(item)) throw Error('Invalid snapshot item')
    if (item.rowState !== undefined && !VALID_ROWS.has(item.rowState as RowState)) throw Error('Invalid snapshot item rowState')
    if (item.rowId !== undefined && typeof item.rowId !== 'string') throw Error('Invalid snapshot item rowId')
  }
  return structuredClone(input) as unknown as StandaloneSnapshot
}

export function parseApplyCommand(input: unknown): ApplyCommand {
  const cmd = checkAllowedKeys(input, 'apply command', ['version', 'action', 'locale', 'expectedInstalls', 'operations'], ['ticket'])
  if (cmd.version !== CONTRACT_VERSION || cmd.action !== 'apply' || typeof cmd.locale !== 'string' || !cmd.locale.trim()
    || (cmd.ticket !== undefined && (typeof cmd.ticket !== 'string' || !cmd.ticket.trim()))
    || !Array.isArray(cmd.expectedInstalls) || !Array.isArray(cmd.operations) || !cmd.operations.length) throw Error('Invalid apply command')
  const expectedInstalls = cmd.expectedInstalls.map((raw, i) => {
    const e = checkAllowedKeys(raw, `expectedInstalls[${i}]`, ['owner', 'version'], ['registry'])
    if (!isPackageName(e.owner) || typeof e.version !== 'string' || !e.version.trim() || (e.registry !== undefined && typeof e.registry !== 'string')) throw Error(`Invalid install[${i}]`)
    return { owner: e.owner, version: e.version, ...(e.registry ? { registry: e.registry } : {}) }
  })
  if (expectedInstalls.length > 0 && (typeof cmd.ticket !== 'string' || !cmd.ticket.trim())) {
    throw Error('Install apply command requires a preview ticket')
  }
  const operations: ApplyOperation[] = cmd.operations.map((raw, i) => {
    const op = checkAllowedKeys(raw, `operations[${i}]`, ['itemId', 'owner', 'optionId', 'target', 'requires', 'expectedRowState', 'expectedProfilePrefs', 'expectedAffected'], ['expectedRowId'])
    if (!isQualifiedId(op.itemId) || !isPackageName(op.owner) || !op.itemId.startsWith(`${op.owner}#`) || !isLocalId(op.optionId)
      || !VALID_ROWS.has(op.expectedRowState as RowState) || (op.expectedRowId !== undefined && typeof op.expectedRowId !== 'string')
      || !isPlainObject(op.target) || !Object.keys(op.target).length || !Array.isArray(op.requires) || !Array.isArray(op.expectedAffected)
      || !isPlainObject(op.expectedProfilePrefs)) throw Error(`Invalid operation[${i}]`)
    const target: Record<string, PreferenceValue> = {}
    for (const [k, v] of Object.entries(op.target)) {
      if (typeof v !== 'string' && typeof v !== 'boolean') throw Error(`Invalid target[${i}]`)
      target[k] = v
    }
    const requires = op.requires.map(r => {
      const ref = checkAllowedKeys(r, 'ref', ['item', 'option'])
      if (!isQualifiedId(ref.item) || !isLocalId(ref.option)) throw Error('Invalid ref')
      return { item: ref.item, option: ref.option }
    })
    if (!op.expectedAffected.every(isQualifiedId)) throw Error('Invalid expectedAffected')
    const expectedProfilePrefs: Record<string, SavedPreference | undefined> = {}
    for (const [k, v] of Object.entries(op.expectedProfilePrefs)) if (v !== undefined) expectedProfilePrefs[k] = validSaved(v)
    return {
      itemId: op.itemId, owner: op.owner, optionId: op.optionId, target, requires,
      expectedRowState: op.expectedRowState as RowState, ...(op.expectedRowId !== undefined ? { expectedRowId: op.expectedRowId } : {}),
      expectedProfilePrefs, expectedAffected: [...(op.expectedAffected as string[])],
    }
  })
  return { version: 1, action: 'apply', locale: cmd.locale, ...(typeof cmd.ticket === 'string' ? { ticket: cmd.ticket } : {}), expectedInstalls, operations }
}

export function parsePreviewInstallsCommand(input: unknown): PreviewInstallsCommand {
  const cmd = checkAllowedKeys(input, 'preview installs command', ['version', 'action', 'locale', 'owners'])
  if (cmd.version !== CONTRACT_VERSION || cmd.action !== 'preview-installs' || typeof cmd.locale !== 'string' || !cmd.locale.trim()
    || !Array.isArray(cmd.owners) || !cmd.owners.length || cmd.owners.length > 128 || !cmd.owners.every(isPackageName)) {
    throw Error('Invalid preview-installs command')
  }
  return { version: 1, action: 'preview-installs', locale: cmd.locale, owners: [...new Set(cmd.owners)] }
}

const VALID_PREVIEW_PKG = new Set<InstallPreviewPackage['status']>(['ready', 'already-installed', 'unavailable', 'failed'])
const VALID_PREVIEW_RESP = new Set<InstallPreviewResponse['status']>(['ready', 'already-installed', 'partial', 'failed'])

export function parseInstallPreviewResponse(input: unknown): InstallPreviewResponse {
  const res = checkAllowedKeys(input, 'install preview response', ['version', 'status', 'packages'], ['ticket', 'snapshot'])
  if (res.version !== CONTRACT_VERSION || typeof res.status !== 'string' || !VALID_PREVIEW_RESP.has(res.status as InstallPreviewResponse['status'])
    || !Array.isArray(res.packages)) {
    throw Error('Invalid install preview response')
  }
  const packages: InstallPreviewPackage[] = res.packages.map((raw, i) => {
    const p = checkAllowedKeys(raw, `packages[${i}]`, ['owner', 'status'], ['version', 'registry', 'reason', 'detail'])
    if (!isPackageName(p.owner) || typeof p.status !== 'string' || !VALID_PREVIEW_PKG.has(p.status as InstallPreviewPackage['status'])) {
      throw Error(`Invalid install preview package[${i}]`)
    }
    if (p.detail !== undefined && typeof p.detail !== 'string') throw Error(`Invalid install preview package[${i}].detail`)
    return {
      owner: p.owner, status: p.status as InstallPreviewPackage['status'],
      ...(typeof p.version === 'string' && p.version ? { version: p.version } : {}),
      ...(typeof p.registry === 'string' && p.registry ? { registry: p.registry } : {}),
      ...(typeof p.reason === 'string' && p.reason ? { reason: p.reason } : {}),
      ...(typeof p.detail === 'string' && p.detail ? { detail: p.detail } : {}),
    }
  })
  const snapshot = res.snapshot !== undefined ? parseSnapshotResponse(res.snapshot) : undefined
  return {
    version: 1, status: res.status as InstallPreviewResponse['status'], packages,
    ...(typeof res.ticket === 'string' && res.ticket.trim() ? { ticket: res.ticket } : {}),
    ...(snapshot ? { snapshot } : {}),
  }
}

export function parseApplyResponse(input: unknown): ApplyResponse {
  const res = checkAllowedKeys(input, 'apply response', ['version', 'status', 'outcomes'], ['snapshot', 'error'])
  if (res.version !== CONTRACT_VERSION || typeof res.status !== 'string' || !Array.isArray(res.outcomes)) throw Error('Invalid apply response')
  const outcomes: ItemApplyOutcome[] = res.outcomes.map((raw, i) => {
    if (!isPlainObject(raw) || typeof raw.itemId !== 'string' || typeof raw.owner !== 'string' || typeof raw.status !== 'string') {
      throw Error(`Invalid apply outcome[${i}]`)
    }
    if (raw.detail !== undefined && typeof raw.detail !== 'string') throw Error(`Invalid apply outcome[${i}].detail`)
    return {
      itemId: raw.itemId, owner: raw.owner, status: raw.status as ItemApplyOutcome['status'],
      ...(typeof raw.reason === 'string' && raw.reason ? { reason: raw.reason } : {}),
      ...(typeof raw.detail === 'string' && raw.detail ? { detail: raw.detail } : {}),
    }
  })
  const snapshot = res.snapshot !== undefined ? parseSnapshotResponse(res.snapshot) : undefined
  return {
    version: 1, status: res.status as ApplyResponse['status'], outcomes,
    ...(snapshot ? { snapshot } : {}), ...(typeof res.error === 'string' ? { error: res.error } : {}),
  }
}

export function parsePreviewUniverseCommand(input: unknown): PreviewUniverseCommand {
  const cmd = checkAllowedKeys(input, 'preview universe command', ['version', 'action', 'locale'])
  if (cmd.version !== CONTRACT_VERSION || cmd.action !== 'preview-universe' || typeof cmd.locale !== 'string' || !cmd.locale.trim()) {
    throw Error('Invalid preview-universe command')
  }
  return { version: 1, action: 'preview-universe', locale: cmd.locale }
}

export function parseInstallUniverseCommand(input: unknown): InstallUniverseCommand {
  const cmd = checkAllowedKeys(input, 'install universe command', ['version', 'action', 'locale', 'ticket'])
  if (cmd.version !== CONTRACT_VERSION || cmd.action !== 'install-universe' || typeof cmd.locale !== 'string' || !cmd.locale.trim()
    || typeof cmd.ticket !== 'string' || !cmd.ticket.trim()) {
    throw Error('Invalid install-universe command')
  }
  return { version: 1, action: 'install-universe', locale: cmd.locale, ticket: cmd.ticket }
}

const VALID_UNIVERSE_PREVIEW = new Set<UniversePreviewResponse['status']>(['ready', 'already-installed', 'unavailable', 'failed'])
const VALID_UNIVERSE_INSTALL = new Set<UniverseInstallResponse['status']>(['applied', 'already-installed', 'restart-required', 'stale', 'conflict', 'failed'])

export function parseUniversePreviewResponse(input: unknown): UniversePreviewResponse {
  const res = checkAllowedKeys(input, 'universe preview response', ['version', 'status'], ['ticket', 'owner', 'packageVersion', 'registry', 'description', 'reason', 'detail', 'snapshot'])
  if (res.version !== CONTRACT_VERSION || typeof res.status !== 'string' || !VALID_UNIVERSE_PREVIEW.has(res.status as UniversePreviewResponse['status'])) {
    throw Error('Invalid universe preview response')
  }
  const status = res.status as UniversePreviewResponse['status']
  const snapshot = res.snapshot !== undefined ? parseSnapshotResponse(res.snapshot) : undefined
  if (res.detail !== undefined && typeof res.detail !== 'string') throw Error('Invalid universe preview response detail')
  if (status === 'ready') {
    if (typeof res.ticket !== 'string' || !res.ticket.trim() || res.owner !== UNIVERSE_OWNER || typeof res.packageVersion !== 'string' || !res.packageVersion.trim()) {
      throw Error('Invalid ready universe preview')
    }
    return {
      version: 1, status, ticket: res.ticket, owner: UNIVERSE_OWNER, packageVersion: res.packageVersion,
      ...(typeof res.registry === 'string' && res.registry ? { registry: res.registry } : {}),
      ...(typeof res.description === 'string' && res.description ? { description: res.description } : {}),
    }
  }
  return {
    version: 1, status,
    ...(typeof res.reason === 'string' ? { reason: res.reason } : {}),
    ...(typeof res.detail === 'string' && res.detail ? { detail: res.detail } : {}),
    ...(snapshot ? { snapshot } : {}),
  }
}

export function parseUniverseInstallResponse(input: unknown): UniverseInstallResponse {
  const res = checkAllowedKeys(input, 'universe install response', ['version', 'status'], ['reason', 'detail', 'snapshot'])
  if (res.version !== CONTRACT_VERSION || typeof res.status !== 'string' || !VALID_UNIVERSE_INSTALL.has(res.status as UniverseInstallResponse['status'])) {
    throw Error('Invalid universe install response')
  }
  if (res.detail !== undefined && typeof res.detail !== 'string') throw Error('Invalid universe install response detail')
  const snapshot = res.snapshot !== undefined ? parseSnapshotResponse(res.snapshot) : undefined
  return {
    version: 1, status: res.status as UniverseInstallResponse['status'],
    ...(typeof res.reason === 'string' ? { reason: res.reason } : {}),
    ...(typeof res.detail === 'string' && res.detail ? { detail: res.detail } : {}),
    ...(snapshot ? { snapshot } : {}),
  }
}
