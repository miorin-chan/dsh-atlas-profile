import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type { BundleInfo, ChangeResult, PluginEntryId, PluginInfo } from '@deepseek-ai/dsh-plugin-manager'
import { jsonResponse, readJsonBody, registerFetchRoutes } from '@miorin/dsh-http-bridge/host'
import { exportRoute } from './transfer.js'
import {
  ACTIVITY_HUB_INBOX, bounded, isPackageName, isSafeRelativeAssetPath, parseDeclaration, pickText,
  preferenceAccessor, readPreference, rowModuleName, sameSaved, splitQualifiedId, targetMatches,
  type CollectionSpec, type ParsedDeclaration, type ParsedSettingItem, type PreferenceAccessor,
  type PreferenceValue, type SavedPreference, type SettingOption,
} from '../lib/contract.js'
import { readBundleAsset, readDeclaration } from '../lib/declaration.js'
import { formatChangeFailure, formatErrorDetail, sanitizeDiagnostic } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import {
  ASSET_ROUTE, PROFILE_ROUTE, UNIVERSE_OWNER, parseApplyCommand, parseInstallUniverseCommand,
  parsePreviewInstallsCommand, parsePreviewUniverseCommand, sameTarget,
  type ApplyCommand, type ApplyResponse, type BundleStatus, type InstallPreviewPackage,
  type InstallPreviewResponse, type ItemApplyOutcome, type SnapshotItem, type StandaloneSnapshot,
  type UniverseInstallResponse, type UniversePreviewResponse,
} from '../lib/planner.js'
import {
  BUNDLED_PACKAGE_FALLBACKS, builtinCollections, bundledFallbackItems, bundledInstallInfo,
  bundledPresets, fallbackFlagsOf, fallbackGroupOf, isStandaloneOwner, isTweakOwner, standardGroups,
} from '../lib/presets.js'
import { canonicalGroup, fallbackLandmarkOf, fallbackSurfacesOf } from '../lib/surfaces.js'

export const name = '@miorin/dsh-atlas-profile'
export const inject = ['pluginManager', 'profileContext'] satisfies (keyof Context | 'profileContext')[]
type Injected = (typeof inject)[number]
type PluginContext = Pick<Context, Extract<Injected, keyof Context> | 'effect' | 'inject' | 'provide'> & {
  // @deepseek-ai/dsh-app-boot exposes these paths through ProfileContext at startup.
  get(key: Injected & 'profileContext'): { readonly home: string; readonly name: string; readonly dir: string; readonly installAnchor: string } | undefined
  get(key: `atlas:${string}`): unknown
}

const MAX_POST_BYTES = 64 * 1024

function safeMeta(raw: unknown, locale: string, fallback: string): string {
  if (typeof raw === 'string' && raw.trim()) return raw.trim()
  try { return pickText(raw, locale) } catch { return fallback }
}

function resolveBundleRow(
  base: Omit<BundleStatus, 'rowState'>,
  bundle: BundleInfo,
  targetRow: BundleInfo['rows'][number],
  bundles: BundleInfo[],
  plugins: PluginInfo[],
): BundleStatus {
  const { entryId, rowId, moduleName } = targetRow
  if (bundles.some(b => b !== bundle && b.enabled && (b.overrides.includes(rowId) || b.rows.some(r => r.rowId === rowId || r.moduleName === moduleName)))) {
    return { ...base, rowState: 'ambiguous', rowId, problem: 'ambiguous-row' }
  }
  const rows = plugins.filter(p => p.moduleName === moduleName || p.patchId === rowId)
  if (!bundle.enabled && !rows.length) return { ...base, rowState: 'unselected', rowId }
  const [cur] = rows
  if (!bundle.enabled || rows.length !== 1 || cur.moduleName !== moduleName || cur.entryId !== entryId || cur.patchId !== rowId) {
    return { ...base, rowState: 'ambiguous', rowId, problem: 'ambiguous-row' }
  }
  if (cur.enabled ? cur.fiberPhase !== 'active' : cur.fiberPhase !== null) return { ...base, rowState: 'unverified', rowId, entryId, problem: `fiber:${cur.fiberPhase}` }
  return { ...base, rowState: cur.enabled ? 'active' : 'disabled', rowId, entryId }
}

function inspectBundleStatus(bundle: BundleInfo, bundles: BundleInfo[], plugins: PluginInfo[], locale: string): BundleStatus {
  const owner = bundle.name
  const metaTitle = safeMeta(bundle.meta?.title, locale, owner)
  const metaDescription = bundle.meta?.description !== undefined ? safeMeta(bundle.meta.description, locale, '') || undefined : undefined
  const base = {
    owner, installed: bundle.installed, enabled: bundle.enabled,
    ...(bundle.version ? { version: bundle.version } : {}), ...(bundle.source ? { source: bundle.source } : {}),
    metaTitle, ...(metaDescription ? { metaDescription } : {}),
  }
  if (!bundle.installed) return { ...base, rowState: 'absent' }
  if (bundle.error) return { ...base, rowState: 'unverified', problem: bundle.error.code }
  if (bundle.rows.length > 1) return { ...base, rowState: 'multi-row' }
  if (bundle.rows.length !== 1 || bundle.overrides.length || bundle.rows[0].moduleName !== owner) return { ...base, rowState: 'unverified', problem: 'unsupported-rows' }
  return resolveBundleRow(base, bundle, bundle.rows[0], bundles, plugins)
}

function inspectItemStatus(
  item: ParsedSettingItem,
  baseStatus: BundleStatus,
  bundle: BundleInfo | undefined,
  bundles: BundleInfo[],
  plugins: PluginInfo[],
): BundleStatus {
  if (!item.row) return baseStatus
  const { rowId: _rowId, entryId: _entryId, problem: _problem, ...cleanBase } = baseStatus
  if (!bundle || !bundle.installed) return { ...cleanBase, rowState: 'absent' }
  if (bundle.error) return { ...cleanBase, rowState: 'unverified', problem: bundle.error.code }
  if (bundle.overrides.length) return { ...cleanBase, rowState: 'unverified', problem: 'unsupported-rows' }
  const moduleName = rowModuleName(bundle.name, item.row)
  const matches = bundle.rows.filter(r => r.moduleName === moduleName)
  if (matches.length !== 1) return { ...cleanBase, rowState: 'unverified', problem: 'unsupported-rows' }
  return resolveBundleRow(cleanBase, bundle, matches[0], bundles, plugins)
}

/** The bundle that provides Universe: its own, or another one that includes it as a component. A disabled one still counts. */
function universeCarrier(bundles: BundleInfo[]): BundleInfo | undefined {
  const present = bundles.filter(b => b.installed || b.enabled)
  return present.find(b => b.name === UNIVERSE_OWNER) ?? present.find(b => b.rows.some(row => row.moduleName === UNIVERSE_OWNER))
}

function singleRow(s: BundleStatus): { state: 'unselected' | 'disabled' | 'active'; rowId: string; entry?: PluginEntryId } {
  if (s.rowState === 'multi-row') throw Error('Expected one installed single-row bundle')
  if (s.rowState === 'ambiguous') throw Error('Ambiguous plugin row')
  if (s.rowState === 'unverified' || s.rowState === 'absent' || !s.rowId) throw Error(`Unverified plugin state: ${s.problem ?? s.rowState}`)
  if (s.rowState === 'unselected') return { state: 'unselected', rowId: s.rowId }
  if (!s.entryId) throw Error('Missing plugin entry')
  return { state: s.rowState, rowId: s.rowId, entry: s.entryId as PluginEntryId }
}

export function apply(ctx: PluginContext): void {
  const { installAnchor, dir, name: currentProfile } = ctx.get('profileContext')!
  ctx.provide('atlasSettings', atlasSettings(ctx, owner => {
    const { resolveBundleDir } = createRequire(installAnchor)('@deepseek-ai/dsh-app-boot')
    return resolveBundleDir('atlas', owner, installAnchor, dir)
  }, currentProfile))
}

export function atlasSettings(ctx: PluginContext, root: (owner: string) => string, currentProfile?: string) {
  const pm = ctx.pluginManager
  let active = true
  const universeTickets = new Map<string, { spec: string; version: string; registry?: string; expectedRegistry?: string; at: number }>()
  const installTickets = new Map<string, {
    at: number; expectedRegistry?: string
    plans: Map<string, { spec: string; version: string; registry?: string; saveExact: boolean }>
  }>()
  ctx.effect(() => () => { active = false; universeTickets.clear(); installTickets.clear() })

  function live(bindings?: ReadonlyMap<string, PreferenceAccessor>, itemId?: string) {
    if (!active) throw Error('Setting binding changed; read again')
    if (bindings?.size && itemId) {
      const svc = ctx.get(`atlas:${itemId}`)
      for (const [id, expected] of bindings) if (preferenceAccessor(svc, id) !== expected) throw Error('Setting binding changed; read again')
    }
  }

  async function loadInventory(locale: string, knownBundles?: BundleInfo[]) {
    live()
    const bundles = knownBundles ?? await pm.listBundles()
    const plugins = await pm.listPlugins()
    const installed = bundles.filter(b => b.installed && b.name !== name)
    const bundleByOwner = new Map(installed.map(b => [b.name, b]))
    const statusByOwner = new Map(installed.map(b => [b.name, inspectBundleStatus(b, bundles, plugins, locale)]))
    const itemStatus = (item: ParsedSettingItem) =>
      inspectItemStatus(item, statusByOwner.get(item.owner)!, bundleByOwner.get(item.owner), bundles, plugins)
    const declCache = new Map<string, Promise<ParsedDeclaration>>()
    const assetCache = new Map<string, Promise<boolean>>()

    const declaration = (owner: string) => {
      if (!statusByOwner.has(owner)) return Promise.reject(Error('Unknown installed bundle'))
      let p = declCache.get(owner)
      if (!p) {
        p = readDeclaration(root(owner)).then(
          raw => parseDeclaration(raw, owner, locale),
          err => {
            if (err instanceof Error && 'code' in err && err.code === 'ENOENT' && Object.hasOwn(BUNDLED_PACKAGE_FALLBACKS, owner)) {
              return parseDeclaration(BUNDLED_PACKAGE_FALLBACKS[owner].declaration(), owner, locale, { strict: true })
            }
            throw err
          },
        )
        declCache.set(owner, p)
      }
      return p
    }
    const validAsset = (owner: string, rel: string) => {
      const k = `${owner}\0${rel}`
      let p = assetCache.get(k)
      if (!p) { p = readBundleAsset(root(owner), rel).then(() => true, () => false); assetCache.set(k, p) }
      return p
    }
    async function readProfilePrefs(item: ParsedSettingItem, status: BundleStatus) {
      const saved: Record<string, SavedPreference> = {}, writable: Record<string, boolean> = {}
      const bindings = new Map<string, PreferenceAccessor>()
      const specs = item.preferences.filter(p => p.scope === 'profile')
      if (!specs.length || status.rowState !== 'active') return { saved, writable, bindings }
      const svc = ctx.get(`atlas:${item.id}`)
      for (const spec of specs) {
        const acc = preferenceAccessor(svc, spec.id)
        if (acc) bindings.set(spec.id, acc)
        saved[spec.id] = await readPreference(acc, spec)
        writable[spec.id] = Boolean(acc?.write && saved[spec.id].state !== 'unavailable')
      }
      live(bindings, item.id)
      return { saved, writable, bindings }
    }
    return { bundles, installed, statusByOwner, itemStatus, declaration, validAsset, readProfilePrefs }
  }
  type Inv = Awaited<ReturnType<typeof loadInventory>>

  async function collectInstalled(inv: Inv, locale = 'en') {
    const items: SnapshotItem[] = [], problems: { owner: string; title: string; reason: string }[] = []
    const perBundle = await Promise.all(inv.installed.map(async b => {
      const owner = b.name, status = inv.statusByOwner.get(owner)!
      try {
        const parsed = await inv.declaration(owner)
        const resolved: SnapshotItem[] = []
        for (const [idx, item] of parsed.items.entries()) {
          const rowStatus = inv.itemStatus(item)
          const okImg = item.image ? await inv.validAsset(owner, item.image) : false
          const imageUrl = okImg && item.image ? `${ASSET_ROUTE}?owner=${encodeURIComponent(owner)}&path=${encodeURIComponent(item.image)}` : undefined
          const { saved, writable } = await inv.readProfilePrefs(item, rowStatus)
          const problem = item.control !== 'detail' && (item.scopes.enabled || item.scopes.profile)
            && ['multi-row', 'ambiguous', 'unverified'].includes(rowStatus.rowState) ? (rowStatus.problem ?? rowStatus.rowState) : undefined
          // Installed versions that predate these fields keep the fallback Profile bundles for them.
          const fallback = fallbackFlagsOf(owner, locale, item.id)
          const { cautions = fallback.cautions, platforms = fallback.platforms } = item
          const surface = item.surface ?? fallbackSurfacesOf(owner)
          const landmark = item.landmark ?? fallbackLandmarkOf(item.id, locale)
          const group = canonicalGroup(item.group ?? fallbackGroupOf(owner), owner)
          resolved.push({
            ...item, description: item.description ?? (idx === 0 ? status.metaDescription : undefined), group,
            ...(item.row !== undefined ? { rowState: rowStatus.rowState, ...(rowStatus.rowId ? { rowId: rowStatus.rowId } : {}) } : {}),
            ...(platforms ? { platforms } : {}), surface, ...(landmark ? { landmark } : {}), ...(cautions ? { cautions } : {}),
            ...(isTweakOwner(owner) ? { tweak: true } : {}),
            ...(isStandaloneOwner(owner) ? { standalone: true } : {}),
            ...(okImg ? { image: item.image, imageUrl } : { image: undefined }),
            source: 'installed', profileSaved: saved, profileWritable: writable, ...(problem ? { problem } : {}),
          })
        }
        return { resolved }
      } catch (err) {
        if (err instanceof Error && 'code' in err && err.code === 'ENOENT') return null
        return { problem: { owner, title: status.metaTitle ?? owner, reason: formatErrorDetail(err) ?? 'unavailable' } }
      }
    }))
    live()
    const byId = new Map<string, SnapshotItem[]>()
    for (const e of perBundle) {
      if (!e) continue
      if ('problem' in e && e.problem) { problems.push(e.problem); continue }
      for (const item of e.resolved!) { (byId.get(item.id) ?? byId.set(item.id, []).get(item.id)!).push(item); items.push(item) }
    }
    for (const [id, bucket] of byId) if (bucket.length > 1) for (const i of bucket) i.problem = `duplicate-id:${id}`
    return { items, problems }
  }

  let registryCache: { value: string | undefined; at: number } | undefined
  let registryInFlight: Promise<string | undefined> | undefined
  async function expectedRegistry(fresh = false): Promise<string | undefined> {
    if (!fresh && registryCache && Date.now() - registryCache.at < 30_000) return registryCache.value
    if (!fresh && registryInFlight) return registryInFlight
    const task: Promise<string | undefined> = (async () => {
      try {
        const r = await pm.registries?.()
        const value = r ? (r.registry ?? r.resolved ?? r.fallbackRegistries?.[0] ?? undefined) : undefined
        registryCache = { value, at: Date.now() }
        return value
      } catch { return undefined }
    })().finally(() => { if (registryInFlight === task) registryInFlight = undefined })
    registryInFlight = task
    return task
  }

  async function snapshot(locale = 'en', knownBundles?: BundleInfo[], freshRegistry = false): Promise<StandaloneSnapshot> {
    const inv = await loadInventory(locale, knownBundles)
    const { items: installedItems, problems } = await collectInstalled(inv, locale)
    const bundles: Record<string, BundleStatus> = Object.fromEntries(inv.statusByOwner)
    const carrier = universeCarrier(inv.bundles)
    if (carrier && !bundles[UNIVERSE_OWNER]) {
      bundles[UNIVERSE_OWNER] = { owner: UNIVERSE_OWNER, installed: true, enabled: carrier.enabled, rowState: 'unverified', problem: 'component' }
    }
    const installInfo = bundledInstallInfo(locale), items = [...installedItems]
    for (const owner of Object.keys(BUNDLED_PACKAGE_FALLBACKS)) {
      if (inv.statusByOwner.has(owner)) continue
      bundles[owner] = { owner, installed: false, enabled: false, rowState: 'absent', metaTitle: installInfo[owner]?.title ?? owner, metaDescription: installInfo[owner]?.description }
      for (const item of bundledFallbackItems(owner, locale)) {
        items.push({
          ...item,
          ...(isTweakOwner(owner) ? { tweak: true } : {}),
          ...(isStandaloneOwner(owner) ? { standalone: true } : {}),
          source: 'preset-fallback',
          profileSaved: {},
          profileWritable: {},
        })
      }
    }
    const cols = new Map<string, CollectionSpec>(builtinCollections(locale).map(c => [c.id, c]))
    for (const item of items) {
      for (const id of item.joins) if (!cols.has(id)) cols.set(id, { id, owner: splitQualifiedId(id).owner, title: id })
    }
    const expected = await expectedRegistry(freshRegistry)
    live()
    return {
      version: 1, locale, registries: expected ? { expected } : {}, bundles, installInfo,
      ...(currentProfile ? { currentProfile } : {}),
      groups: standardGroups(locale), collections: [...cols.values()].sort((a, b) => a.id.localeCompare(b.id)),
      presets: bundledPresets(locale), items, problems,
    }
  }

  // ---- Shared native toggle + profile preference execution ----

  async function quietUnwantedSiblings(
    owner: string,
    wantedModules: ReadonlySet<string>,
    locale: string,
  ): Promise<{ application: ChangeResult['application'] | 'unverified'; reason?: string; detail?: string }> {
    const freshInv = await loadInventory(locale)
    const decl = await freshInv.declaration(owner).catch(() => undefined)
    for (const peerItem of decl?.items ?? []) {
      if (!peerItem.scopes.enabled) continue
      if (wantedModules.has(rowModuleName(owner, peerItem.row))) continue
      const st = freshInv.itemStatus(peerItem)
      if (st.rowState === 'active' && st.entryId) {
        const offRes = await pm.setPluginEnabled(st.entryId as PluginEntryId, false)
        if (offRes.application !== 'applied') {
          return { application: offRes.application, reason: offRes.restartReason ?? offRes.error?.code ?? offRes.application, detail: formatChangeFailure(offRes) }
        }
      }
    }
    return { application: 'applied' }
  }

  async function runNativeToggle(
    owner: string,
    row: ReturnType<typeof singleRow>,
    enable: boolean,
    reloadRow: () => Promise<ReturnType<typeof singleRow>>,
    wantedModules?: ReadonlySet<string>,
    locale = 'en',
  ): Promise<{ application: ChangeResult['application'] | 'unverified'; reason?: string; detail?: string }> {
    if (!enable) {
      if (row.state !== 'active') return { application: 'applied' }
      const res = await pm.setPluginEnabled(row.entry!, false)
      return res.application === 'applied'
        ? { application: 'applied' }
        : { application: res.application, reason: res.restartReason ?? res.error?.code ?? res.application, detail: formatChangeFailure(res) }
    }
    let cur = row
    if (cur.state === 'unselected') {
      const res = await pm.setBundleEnabled(owner, true)
      if (res.application !== 'applied') {
        return { application: res.application, reason: res.restartReason ?? res.error?.code ?? res.application, detail: formatChangeFailure(res) }
      }
      if (wantedModules) {
        const quiet = await quietUnwantedSiblings(owner, wantedModules, locale)
        if (quiet.application !== 'applied') return quiet
      }
      cur = await reloadRow()
      if (cur.state === 'unselected') return { application: 'unverified', reason: 'unselected' }
    }
    if (cur.state === 'disabled') {
      const res = await pm.setPluginEnabled(cur.entry!, true)
      if (res.application !== 'applied') {
        return { application: res.application, reason: res.restartReason ?? res.error?.code ?? res.application, detail: formatChangeFailure(res) }
      }
    }
    return { application: 'applied' }
  }

  async function writeProfilePrefs(
    item: ParsedSettingItem, target: Record<string, PreferenceValue>,
    liveSaved: Record<string, SavedPreference>, liveBindings: ReadonlyMap<string, PreferenceAccessor>,
    beforeSaved?: Record<string, SavedPreference | undefined>, beforeBindings?: ReadonlyMap<string, PreferenceAccessor>,
  ) {
    for (const spec of item.preferences) {
      if (spec.scope !== 'profile' || !Object.hasOwn(target, spec.id)) continue
      const desired = target[spec.id], cur = liveSaved[spec.id], binding = liveBindings.get(spec.id)
      if (!binding || !cur || cur.state === 'unavailable') throw Error('Mode unavailable')
      if (cur.state === 'explicit' && cur.value === desired) continue
      if (beforeSaved && Object.hasOwn(beforeSaved, spec.id) && beforeSaved[spec.id]
        && ((beforeBindings && beforeBindings.get(spec.id) !== binding) || !sameSaved(beforeSaved[spec.id], cur))) {
        throw Error('Mode changed; read again')
      }
      if (!binding.write) throw Error('Read-only mode')
      live(liveBindings, item.id)
      try { await bounded(binding.write(desired)) }
      catch (cause) { throw Error('Mode write unverified; read again', { cause }) }
      live(liveBindings, item.id)
    }
  }

  // ---- In-process `atlasSettings` API (`list`, `open`, `openCollection`, `openInbox`) ----

  async function list(locale = 'en') {
    const inv = await loadInventory(locale)
    const { items, problems } = await collectInstalled(inv)
    return [
      ...items.map(item => {
        const s = inv.statusByOwner.get(item.owner)!
        const state = item.control === 'detail' && s.rowState === 'multi-row'
          ? (s.enabled ? undefined : 'unselected')
          : (item.rowState ?? s.rowState)
        if (item.problem) return { owner: item.owner, control: 'detail' as const, title: s.metaTitle ?? item.owner, problem: 'unavailable' as const }
        const base = {
          owner: item.owner, id: item.id, title: item.title, state, control: item.control,
          ...(item.description ? { description: item.description } : {}),
          ...(item.keywords.length ? { keywords: item.keywords } : {}),
          ...(item.group ? { section: item.group } : {}), ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
        }
        if (item.control === 'detail') return base
        if (item.control === 'switch') return { ...base, group: item.joins[0], joins: item.joins, requires: item.options.find(o => o.id === 'on')?.requires[0]?.item }
        const scope = item.scopes.device && !item.scopes.enabled && !item.scopes.profile ? 'device' : item.scopes.profile && !item.scopes.device ? 'profile' : 'mixed'
        return { ...base, scope, options: item.options.map(({ id, label }) => ({ id, label })), preferences: item.preferences }
      }),
      ...problems.map(p => ({ owner: p.owner, control: 'detail' as const, title: p.title, problem: 'unavailable' as const })),
    ]
  }

  async function readItemSnap(id: string, inv: Inv, readPrefs = true) {
    const { owner } = splitQualifiedId(id)
    const baseStatus = inv.statusByOwner.get(owner)
    if (!baseStatus) throw Error('Unknown installed bundle')
    const item = (await inv.declaration(owner)).items.find(i => i.id === id)
    if (!item || item.control === 'detail' || item.scopes.device) throw Error('Unknown or read-only setting')
    const status = inv.itemStatus(item)
    const row = singleRow(status)
    const onOpt = item.options.find(o => o.id === 'on')

    async function checkReqs(opt: SettingOption): Promise<boolean> {
      for (const r of opt.requires) {
        try {
          const { owner: depOwner } = splitQualifiedId(r.item)
          if (!inv.statusByOwner.has(depOwner)) return false
          const depItem = (await inv.declaration(depOwner)).items.find(i => i.id === r.item)
          if (!depItem) return false
          const depStatus = inv.itemStatus(depItem)
          if (depStatus.rowState !== 'active') return false
          const depOpt = depItem.options.find(o => o.id === r.option)
          if (!depOpt || !targetMatches(depOpt.target, true, (await inv.readProfilePrefs(depItem, depStatus)).saved, true)) return false
        } catch { return false }
      }
      return true
    }

    const ready = onOpt ? await checkReqs(onOpt) : true
    const affected: string[] = []
    if (row.state === 'active') {
      const actOpt = item.options.find(o => o.target.enabled === true)
      if (actOpt) {
        for (const peer of inv.installed) {
          if (!peer.enabled) continue
          try {
            for (const pi of (await inv.declaration(peer.name)).items) {
              if (pi.id === id || inv.itemStatus(pi).rowState !== 'active') continue
              if (pi.options.find(o => o.target.enabled === true)?.requires.some(r => r.item === id && r.option === actOpt.id)) affected.push(pi.id)
            }
          } catch { /* Only report verified consumers. */ }
        }
      }
    }
    const { saved: savedPrefs, bindings } = readPrefs && row.state === 'active'
      ? await inv.readProfilePrefs(item, status)
      : { saved: {} as Record<string, SavedPreference>, bindings: new Map<string, PreferenceAccessor>() }
    const profSpecs = item.preferences.filter(p => p.scope === 'profile')
    return {
      owner, row, item, bindings, savedPrefs, ready, affected: affected.sort(), checkReqs,
      requires: onOpt?.requires[0]?.item,
      saved: profSpecs.length === 1 && row.state === 'active' ? savedPrefs[profSpecs[0].id] : undefined,
    }
  }
  type ItemSnap = Awaited<ReturnType<typeof readItemSnap>>

  function editItem(before: ItemSnap, locale: string, wantedModules?: ReadonlySet<string>) {
    const { owner, item } = before, { id, title, options } = item
    const selected = options.find(o => (o.target.enabled !== true || before.ready) && targetMatches(o.target, before.row.state === 'active', before.savedPrefs, true))?.id

    async function execute(opt: SettingOption) {
      const refresh = async () => {
        const next = await readItemSnap(id, await loadInventory(locale), opt.target.enabled !== false)
        const sameReqs = JSON.stringify(options.find(o => o.id === opt.id)?.requires ?? []) === JSON.stringify(next.item.options.find(o => o.id === opt.id)?.requires ?? [])
        if (next.row.rowId !== before.row.rowId || next.item.row !== item.row || next.item.control !== item.control || next.item.joins.join(',') !== item.joins.join(',')
          || !sameReqs || (opt.target.enabled === false && next.affected.some(k => !before.affected.includes(k)))) throw Error('Setting changed; read again')
        if (opt.requires.length && !(await next.checkReqs(opt))) throw Error(`Requires ${opt.requires[0].item}`)
        live(next.bindings, id)
        return next
      }
      let now = await refresh()
      if (targetMatches(opt.target, now.row.state === 'active', now.savedPrefs, true)) return now
      if (now.row.state !== before.row.state || now.row.entry !== before.row.entry) throw Error('Plugin changed; read again')
      if (typeof opt.target.enabled === 'boolean') {
        const wanted = opt.target.enabled ? (wantedModules ?? new Set([rowModuleName(owner, item.row)])) : undefined
        const app = await runNativeToggle(owner, now.row, opt.target.enabled, async () => (await refresh()).row, wanted, locale)
        if (app.application === 'unverified') throw Error('Bundle selection unverified')
        if (app.application !== 'applied') throw Error(`Native switch: ${app.detail ?? app.application}`)
        now = await refresh()
        if (opt.target.enabled ? now.row.state !== 'active' : now.row.state !== 'disabled') {
          throw Error(opt.target.enabled ? 'Start unverified' : 'Stop unverified')
        }
      }
      if (!now.item.preferences.some(p => p.scope === 'profile' && Object.hasOwn(opt.target, p.id))) return now
      await writeProfilePrefs(now.item, opt.target, now.savedPrefs, now.bindings, before.savedPrefs, before.bindings)
      const after = await refresh()
      for (const [k, b] of now.bindings) if (after.bindings.get(k) !== b) throw Error('Setting binding changed; read again')
      if (!targetMatches(opt.target, after.row.state === 'active', after.savedPrefs, true)) throw Error('Mode write unverified')
      return after
    }

    let choice: SettingOption | undefined, consumed = false
    return {
      id, title, selected, options: options.map(({ id, label }) => ({ id, label })),
      requires: before.requires, ready: before.ready, affected: [...before.affected],
      state: before.row.state, saved: before.saved && { ...before.saved }, savedPrefs: { ...before.savedPrefs },
      get draft() { return choice?.id },
      select(optionId: string) {
        if (consumed) throw Error('Read and select an option first')
        choice = options.find(o => o.id === optionId)
        if (!choice) throw Error('Unknown option')
      },
      async apply() {
        if (consumed || !choice) throw Error('Read and select an option first')
        consumed = true
        const after = await execute(choice)
        live(after.bindings, id)
        choice = undefined
        return after.saved ? { state: after.row.state, saved: after.saved } : { state: after.row.state }
      },
    }
  }

  async function open(id: string, locale = 'en') { return editItem(await readItemSnap(id, await loadInventory(locale)), locale) }

  async function openCollection(colId: string, locale = 'en') {
    const inv = await loadInventory(locale)
    const ids = (await collectInstalled(inv)).items.filter(i => i.control === 'switch' && !i.problem && i.joins.includes(colId)).map(i => i.id).sort()
    if (!ids.length) throw Error('No installed inbox members')
    const members = await Promise.all(ids.map(id => readItemSnap(id, inv)))
    const reqIds = [...new Set(members.flatMap(m => m.item.options.find(o => o.id === 'on')?.requires.map(r => r.item) ?? []))].sort()
    const hubs: ItemSnap[] = []
    for (const r of reqIds) try { hubs.push(await readItemSnap(r, inv)) } catch { /* Missing dep only blocks enabling. */ }
    live()
    const running = members.filter(m => m.row.state === 'active').length
    const state = !running ? 'off' : running === members.length && hubs.length === reqIds.length && hubs.every(h => h.row.state === 'active') ? 'on' : 'partial'
    type Choice = 'on' | 'off'
    let draft: Choice | undefined, consumed = false
    const completed: string[] = []
    const scope = (c: Choice) => c === 'on' ? [...hubs, ...members] : members
    const done = (m: ItemSnap, c: Choice) => (m.row.state === 'active') === (c === 'on')
    async function verify(targets: ItemSnap[], c: Choice, final: boolean) {
      const nextInv = await loadInventory(locale)
      for (const b of targets) {
        const n = await readItemSnap(b.item.id, nextInv, false)
        if (n.item.control !== 'switch' || n.row.rowId !== b.row.rowId || n.item.joins.join(',') !== b.item.joins.join(',') || n.requires !== b.requires) throw Error('Inbox changed; read again')
        if ((n.row.state === 'active') === (c === 'on')) continue
        if (final) throw Error(`Inbox result unverified: ${n.item.id}`)
        if (n.row.state !== b.row.state || n.row.entry !== b.row.entry) throw Error('Plugin changed; read again')
      }
      live()
    }
    return {
      id: colId, state, running, requires: reqIds[0], hub: hubs.find(h => h.item.id === reqIds[0])?.row.state,
      members: members.map(({ item, row }) => ({ id: item.id, title: item.title, state: row.state })),
      get draft() { return draft }, get completed() { return [...completed] },
      select(c: Choice) {
        if (consumed) throw Error('Read and select an option first')
        draft = undefined
        if (c !== 'on' && c !== 'off') throw Error('Unknown option')
        draft = c
        return scope(c).filter(m => !done(m, c)).map(({ item, row }) => ({
          id: item.id, title: item.title, from: row.state, to: c,
          requiredBy: reqIds.includes(item.id) ? members.filter(m => m.item.options.find(o => o.id === 'on')?.requires.some(r => r.item === item.id)).map(m => m.item.id) : [],
        }))
      },
      async apply() {
        if (consumed || !draft) throw Error('Read and select an option first')
        consumed = true
        const c = draft
        if (c === 'on' && hubs.length !== reqIds.length) throw Error(`Requires ${reqIds[0]}`)
        const targets = scope(c)
        await verify(targets, c, false)
        const selectedOwners = new Set<string>()
        for (const t of targets) {
          if (done(t, c)) continue
          let current = t
          if (c === 'on' && t.row.state === 'unselected' && selectedOwners.has(t.owner)) {
            const refreshed = await readItemSnap(t.item.id, await loadInventory(locale), false)
            if (refreshed.row.rowId !== t.row.rowId || refreshed.item.row !== t.item.row) throw Error('Plugin changed; read again')
            current = refreshed
          }
          const wanted = c === 'on'
            ? new Set(targets.filter(x => x.owner === t.owner).map(x => rowModuleName(x.owner, x.item.row)))
            : undefined
          const v = editItem(current, locale, wanted); v.select(c); await v.apply()
          if (c === 'on' && t.row.state === 'unselected') selectedOwners.add(t.owner)
          completed.push(t.item.id)
        }
        await verify(targets, c, true)
        draft = undefined
        return { state: c }
      },
    }
  }

  // ---- Batch standalone apply engine (`POST /api/dsh-atlas-profile`) ----

  async function applyBatch(raw: unknown): Promise<ApplyResponse> {
    let cmd: ApplyCommand
    try { cmd = parseApplyCommand(raw) }
    catch (err) { return { version: 1, status: 'failed', outcomes: [], error: err instanceof Error ? err.message : 'invalid' } }
    const bundles = await pm.listBundles()
    const before = await snapshot(cmd.locale, bundles, cmd.expectedInstalls.length > 0)
    const byId = new Map(before.items.map(i => [i.id, i]))
    const expectedInstalls = new Map(cmd.expectedInstalls.map(e => [e.owner, e]))
    const abort = (status: ApplyResponse['status'], itemId: string, owner: string, reason: string): ApplyResponse => ({
      version: 1, status, outcomes: [{ itemId, owner, status: status === 'conflict' ? 'conflict' : 'stale', reason }], snapshot: before,
    })

    const neededInstalls = new Set<string>()
    const alreadySatisfiedBefore = new Set<string>()
    const ticketEntry = cmd.ticket ? installTickets.get(cmd.ticket) : undefined
    const ticketExpired = Boolean(cmd.ticket && (!ticketEntry || Date.now() - ticketEntry.at > 600_000))
    for (const op of cmd.operations) {
      const item = byId.get(op.itemId), b = before.bundles[op.owner]
      const option = item?.options.find(o => o.id === op.optionId)
      if (!item || !b || item.problem || !option) return abort('stale', op.itemId, op.owner, 'missing')
      if (item.scopes.device || !sameTarget(option.target, op.target)) {
        return abort('conflict', op.itemId, op.owner, 'declaration-changed')
      }
      const rowState = item.rowState ?? b.rowState
      const rowId = item.row !== undefined ? item.rowId : b.rowId
      if (b.installed && targetMatches(op.target, rowState === 'active', item.profileSaved, true)) {
        alreadySatisfiedBefore.add(op.itemId)
        continue
      }
      if (rowState !== op.expectedRowState || (op.expectedRowId && rowId !== op.expectedRowId)) return abort('stale', op.itemId, op.owner, 'row-changed')
      if (!b.installed) {
        if (op.target.enabled === true) {
          const exp = expectedInstalls.get(op.owner), info = before.installInfo[op.owner]
          if (!cmd.ticket || ticketExpired || !ticketEntry) return abort('stale', op.itemId, op.owner, 'ticket-expired')
          if (ticketEntry.expectedRegistry && before.registries.expected !== ticketEntry.expectedRegistry) {
            return abort('conflict', op.itemId, op.owner, 'registry-changed')
          }
          const plan = ticketEntry.plans.get(op.owner)
          const expectedReg = plan?.registry ?? ticketEntry.expectedRegistry
          if (!exp || !info || !plan || exp.version !== plan.version || exp.registry !== expectedReg) {
            return abort('conflict', op.itemId, op.owner, 'install-changed')
          }
          neededInstalls.add(op.owner)
        }
      } else {
        if (['multi-row', 'ambiguous', 'unverified'].includes(rowState)) return abort('conflict', op.itemId, op.owner, rowState)
        if (rowState === 'active') {
          for (const [k, v] of Object.entries(op.target)) {
            if (k === 'enabled') continue
            const cur = item.profileSaved[k]
            if (!(cur?.state === 'explicit' && cur.value === v) && !sameSaved(op.expectedProfilePrefs[k], cur)) return abort('stale', op.itemId, op.owner, `preference-changed:${k}`)
          }
          if (op.target.enabled === false) {
            for (const peer of before.items) {
              const peerRowState = peer.rowState ?? before.bundles[peer.owner]?.rowState
              if (peer.id === op.itemId || peer.source !== 'installed' || peerRowState !== 'active') continue
              if (cmd.operations.some(o => o.itemId === peer.id && o.target.enabled === false)) continue
              if (peer.options.find(o => o.target.enabled === true)?.requires.some(r => r.item === op.itemId) && !op.expectedAffected.includes(peer.id)) {
                return abort('stale', op.itemId, op.owner, `affected-expanded:${peer.id}`)
              }
            }
          }
        }
      }
    }
    if (neededInstalls.size !== expectedInstalls.size || [...neededInstalls].some(o => !expectedInstalls.has(o))) {
      return { version: 1, status: 'conflict', snapshot: before, outcomes: cmd.operations.map(o => ({ itemId: o.itemId, owner: o.owner, status: 'conflict', reason: 'install-scope-changed' })) }
    }

    const outcomes: ItemApplyOutcome[] = [], installed = new Set<string>(), failed = new Set<string>()
    const installFailures = new Map<string, { status: 'restart-required' | 'failed'; reason?: string; detail?: string }>()
    const declMismatchByItem = new Map<string, 'extra-requires' | 'declaration-changed'>()
    const wantedModulesByOwner = new Map<string, Set<string>>()
    const getWantedModules = (owner: string): ReadonlySet<string> => {
      const existing = wantedModulesByOwner.get(owner)
      if (existing) return existing
      const set = new Set<string>()
      for (const peerOp of cmd.operations) {
        if (peerOp.owner === owner && peerOp.target.enabled === true) {
          set.add(rowModuleName(owner, byId.get(peerOp.itemId)?.row))
        }
      }
      wantedModulesByOwner.set(owner, set)
      return set
    }
    let restart = false, unverified = false

    for (const op of cmd.operations) {
      if (restart || op.requires.some(r => failed.has(r.item))) {
        outcomes.push({ itemId: op.itemId, owner: op.owner, status: 'not-run', reason: restart ? 'restart-required' : 'dependency-failed' })
        failed.add(op.itemId); continue
      }
      try {
        if (neededInstalls.has(op.owner) && !installed.has(op.owner)) {
          const priorFailure = installFailures.get(op.owner)
          if (priorFailure) {
            outcomes.push({ itemId: op.itemId, owner: op.owner, ...priorFailure })
            failed.add(op.itemId); continue
          }
          const exp = expectedInstalls.get(op.owner)!
          const ticketPlan = cmd.ticket ? ticketEntry?.plans.get(op.owner) : undefined
          if (!ticketPlan) throw Error('unverified:missing-ticket')
          if (cmd.ticket && ticketEntry) {
            ticketEntry.plans.delete(op.owner)
            if (ticketEntry.plans.size === 0) installTickets.delete(cmd.ticket)
          }
          const installSpec = ticketPlan.spec
          const installVersion = ticketPlan.version
          const installRegistry = ticketPlan.registry
          const saveExact = ticketPlan.saveExact
          const res = await pm.installBundle(installSpec, {
            enabled: false, saveExact, expected: { name: exp.owner, version: installVersion },
            ...(installRegistry ? { registry: installRegistry } : {}),
          })
          if (res.application !== 'applied') {
            if (res.application === 'restart-required') restart = true
            const detail = formatChangeFailure(res)
            const failure = {
              status: res.application === 'restart-required' ? 'restart-required' as const : 'failed' as const,
              reason: res.restartReason ?? res.error?.code ?? res.application,
              ...(detail ? { detail } : {}),
            }
            installFailures.set(op.owner, failure)
            outcomes.push({ itemId: op.itemId, owner: op.owner, ...failure })
            failed.add(op.itemId); continue
          }
          installed.add(op.owner)
          const freshDecl = await (await loadInventory(cmd.locale)).declaration(op.owner).catch(() => undefined)
          const ownerWanted = new Set<string>()
          for (const peerOp of cmd.operations) {
            if (peerOp.owner !== op.owner) continue
            const freshItem = freshDecl?.items.find(i => i.id === peerOp.itemId)
            const freshOpt = freshItem?.options.find(o => o.id === peerOp.optionId)
            const knownReqs = new Set(peerOp.requires.map(r => `${r.item}/${r.option}`))
            const extraReq = freshOpt?.requires.some(r => !knownReqs.has(`${r.item}/${r.option}`))
            if (!freshOpt || extraReq || freshItem?.scopes.device || !sameTarget(freshOpt.target, peerOp.target)) {
              declMismatchByItem.set(peerOp.itemId, extraReq ? 'extra-requires' : 'declaration-changed')
            } else if (peerOp.target.enabled === true) {
              ownerWanted.add(rowModuleName(op.owner, freshItem?.row))
            }
          }
          wantedModulesByOwner.set(op.owner, ownerWanted)
        }
        const mismatch = declMismatchByItem.get(op.itemId)
        if (mismatch) {
          outcomes.push({ itemId: op.itemId, owner: op.owner, status: op.target.enabled === true ? 'installed-only' : 'conflict', reason: mismatch })
          failed.add(op.itemId); continue
        }
        const snap = await readItemSnap(op.itemId, await loadInventory(cmd.locale), op.target.enabled !== false)
        if (targetMatches(op.target, snap.row.state === 'active', snap.savedPrefs, true)) {
          outcomes.push({ itemId: op.itemId, owner: op.owner, status: alreadySatisfiedBefore.has(op.itemId) || op.target.enabled === undefined ? 'skipped' : 'applied' })
          continue
        }
        if (typeof op.target.enabled === 'boolean' && (snap.row.state === 'active') !== op.target.enabled) {
          const app = await runNativeToggle(
            op.owner,
            snap.row,
            op.target.enabled,
            async () => (await readItemSnap(op.itemId, await loadInventory(cmd.locale), false)).row,
            op.target.enabled ? getWantedModules(op.owner) : undefined,
            cmd.locale,
          )
          if (app.application !== 'applied') {
            if (app.application === 'restart-required') restart = true
            if (app.application === 'unverified') unverified = true
            outcomes.push({
              itemId: op.itemId, owner: op.owner,
              status: app.application === 'restart-required' ? 'restart-required' : app.application === 'unverified' ? 'unverified' : 'failed',
              ...(app.reason ? { reason: app.reason } : {}),
              ...(app.detail ? { detail: app.detail } : {}),
            })
            failed.add(op.itemId); continue
          }
        }
        if (snap.item.preferences.some(p => p.scope === 'profile' && Object.hasOwn(op.target, p.id))) {
          const liveSnap = await readItemSnap(op.itemId, await loadInventory(cmd.locale), true)
          if (liveSnap.row.state !== 'active') throw Error('unverified:inactive')
          await writeProfilePrefs(liveSnap.item, op.target, liveSnap.savedPrefs, liveSnap.bindings, op.expectedRowState === 'active' ? op.expectedProfilePrefs : undefined)
        }
        const verified = await readItemSnap(op.itemId, await loadInventory(cmd.locale), op.target.enabled !== false)
        if (!targetMatches(op.target, verified.row.state === 'active', verified.savedPrefs, true)) throw Error('unverified:readback')
        outcomes.push({ itemId: op.itemId, owner: op.owner, status: 'applied' })
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'failed'
        const detail = formatErrorDetail(err)
        const isUnv = /unverified|binding changed|timed out|unavailable/i.test(msg)
        if (isUnv) unverified = true
        const outcomeStatus = /changed/.test(msg) ? 'stale' as const : isUnv ? 'unverified' as const : 'failed' as const
        outcomes.push({ itemId: op.itemId, owner: op.owner, status: outcomeStatus, reason: outcomeStatus, ...(detail ? { detail } : {}) })
        failed.add(op.itemId)
      }
    }

    const after = await snapshot(cmd.locale).catch(() => undefined)
    const status: ApplyResponse['status'] = outcomes.every(o => o.status === 'applied' || o.status === 'skipped') ? 'applied'
      : restart ? 'restart-required' : unverified ? 'unverified' : outcomes.some(o => o.status === 'applied') ? 'partial' : 'failed'
    return { version: 1, status, outcomes, ...(after ? { snapshot: after } : {}) }
  }

  async function previewInstalls(locale = 'en', owners: readonly string[]): Promise<InstallPreviewResponse> {
    live()
    const bundles = await pm.listBundles()
    const installedOwners = new Set(bundles.filter(b => b.installed).map(b => b.name))
    const currentRegistry = await expectedRegistry(true)
    const fallbackInfo = bundledInstallInfo(locale)
    const tag = dshReleaseTag()
    const uniqueOwners = [...new Set(owners)]
    const results = new Map<string, { pkg: InstallPreviewPackage; plan?: { spec: string; version: string; registry?: string; saveExact: boolean } }>()

    async function inspectOne(owner: string) {
      if (installedOwners.has(owner)) {
        results.set(owner, { pkg: { owner, status: 'already-installed' } })
        return
      }
      const fallback = fallbackInfo[owner]
      if (!fallback) {
        results.set(owner, { pkg: { owner, status: 'unavailable', reason: 'unknown-package' } })
        return
      }
      if (typeof pm.inspect !== 'function') {
        results.set(owner, { pkg: { owner, status: 'failed', reason: 'unavailable' } })
        return
      }
      const candidates = [...(tag ? [`${owner}@${tag}`] : []), `${owner}@latest`]
      let lastProblem = 'unknown'
      let lastDetail: string | undefined
      for (let i = 0; i < candidates.length; i++) {
        const spec = candidates[i]
        let res
        try { res = await pm.inspect(spec, undefined, AbortSignal.timeout(15_000)) }
        catch (err) { lastProblem = 'network'; lastDetail = formatErrorDetail(err); break }
        live()
        if (res.status === 'accepted') {
          if (res.bundle === false || !res.version || (res.name && res.name !== owner)) {
            lastProblem = 'not-a-bundle'
            lastDetail = sanitizeDiagnostic(`Expected bundle ${owner}, got ${res.name ?? owner}@${res.version ?? '?'}`)
            break
          }
          const displayRegistry = res.registry ?? currentRegistry
          results.set(owner, {
            pkg: { owner, status: 'ready', version: res.version, ...(displayRegistry ? { registry: displayRegistry } : {}) },
            plan: { spec: `${owner}@${res.version}`, version: res.version, ...(res.registry ? { registry: res.registry } : {}), saveExact: true },
          })
          return
        }
        if (res.problem === 'already-installed') {
          results.set(owner, { pkg: { owner, status: 'already-installed' } })
          return
        }
        lastProblem = res.problem
        lastDetail = typeof res.reason === 'string' ? sanitizeDiagnostic(res.reason) : undefined
        if (res.problem === 'not-found' && i + 1 < candidates.length) continue
        break
      }
      results.set(owner, {
        pkg: { owner, status: lastProblem === 'not-found' ? 'unavailable' : 'failed', reason: lastProblem, ...(lastDetail ? { detail: lastDetail } : {}) },
      })
    }

    const queue = [...uniqueOwners]
    const workers = Array.from({ length: Math.min(5, queue.length) }, async () => {
      while (queue.length > 0) {
        const next = queue.shift()
        if (next) await inspectOne(next)
      }
    })
    await Promise.all(workers)
    live()

    const packages = uniqueOwners.map(o => results.get(o)!.pkg)
    const plans = new Map<string, { spec: string; version: string; registry?: string; saveExact: boolean }>()
    for (const o of uniqueOwners) {
      const p = results.get(o)?.plan
      if (p) plans.set(o, p)
    }
    const anyAlready = packages.some(p => p.status === 'already-installed')
    const anyFailed = packages.some(p => p.status === 'unavailable' || p.status === 'failed')
    const allAlready = packages.length > 0 && packages.every(p => p.status === 'already-installed')
    let ticket: string | undefined
    if (plans.size > 0 && !anyFailed) {
      const now = Date.now()
      for (const [k, v] of installTickets) if (now - v.at > 600_000) installTickets.delete(k)
      while (installTickets.size >= 16) installTickets.delete(installTickets.keys().next().value!)
      ticket = randomUUID()
      installTickets.set(ticket, { at: now, ...(currentRegistry ? { expectedRegistry: currentRegistry } : {}), plans })
    }
    const status: InstallPreviewResponse['status'] = allAlready ? 'already-installed'
      : !anyFailed ? 'ready'
      : plans.size > 0 ? 'partial' : 'failed'
    const freshSnapshot = anyAlready ? await snapshot(locale, await pm.listBundles()) : undefined
    return { version: 1, status, packages, ...(ticket ? { ticket } : {}), ...(freshSnapshot ? { snapshot: freshSnapshot } : {}) }
  }

  // ---- Companion Atlas Universe review & install ----

  function dshReleaseTag(): string | undefined {
    try {
      const anchor = ctx.get?.('profileContext')?.installAnchor
      if (!anchor) return undefined
      const path = anchor.endsWith('.json') ? anchor : join(anchor, 'package.json')
      const manifest = JSON.parse(readFileSync(path, 'utf8')) as { name?: unknown; version?: unknown }
      if (manifest.name !== '@deepseek-ai/dsh' || typeof manifest.version !== 'string') return undefined
      const m = /^(\d+)\.(\d+)\.(\d+)/.exec(manifest.version)
      if (!m) return undefined
      return m[1] === '0' ? `dsh-0.${m[2]}.${m[3]}` : `dsh-${m[1]}.${m[2]}`
    } catch { return undefined }
  }

  async function previewUniverse(locale = 'en'): Promise<UniversePreviewResponse> {
    live()
    const bundles = await pm.listBundles()
    if (universeCarrier(bundles)) {
      return { version: 1, status: 'already-installed', snapshot: await snapshot(locale, bundles) }
    }
    if (typeof pm.inspect !== 'function') return { version: 1, status: 'failed', reason: 'unavailable' }
    const tag = dshReleaseTag()
    const candidates = [...(tag ? [`${UNIVERSE_OWNER}@${tag}`] : []), `${UNIVERSE_OWNER}@latest`]
    let lastProblem = 'unknown'
    let lastDetail: string | undefined
    for (let i = 0; i < candidates.length; i++) {
      const spec = candidates[i]
      let res
      try { res = await pm.inspect(spec, undefined, AbortSignal.timeout(15_000)) }
      catch (err) { lastProblem = 'network'; lastDetail = formatErrorDetail(err); break }
      live()
      if (res.status === 'accepted') {
        if (res.bundle === false || !res.version || (res.name && res.name !== UNIVERSE_OWNER)) {
          lastProblem = 'not-a-bundle'
          lastDetail = sanitizeDiagnostic(`Expected bundle ${UNIVERSE_OWNER}, got ${res.name ?? UNIVERSE_OWNER}@${res.version ?? '?'}`)
          break
        }
        const displayRegistry = res.registry ?? await expectedRegistry(true)
        live()
        const now = Date.now()
        for (const [k, v] of universeTickets) if (now - v.at > 600_000) universeTickets.delete(k)
        while (universeTickets.size >= 16) universeTickets.delete(universeTickets.keys().next().value!)
        const ticket = randomUUID()
        universeTickets.set(ticket, {
          spec: `${UNIVERSE_OWNER}@${res.version}`, version: res.version, ...(res.registry ? { registry: res.registry } : {}),
          ...(displayRegistry ? { expectedRegistry: displayRegistry } : {}), at: now,
        })
        return {
          version: 1, status: 'ready', ticket, owner: UNIVERSE_OWNER, packageVersion: res.version,
          ...(displayRegistry ? { registry: displayRegistry } : {}),
          ...(res.description ? { description: res.description } : {}),
        }
      }
      if (res.problem === 'already-installed') {
        return { version: 1, status: 'already-installed', snapshot: await snapshot(locale) }
      }
      lastProblem = res.problem
      lastDetail = typeof res.reason === 'string' ? sanitizeDiagnostic(res.reason) : undefined
      if (res.problem === 'not-found' && i + 1 < candidates.length) continue
      break
    }
    return { version: 1, status: lastProblem === 'not-found' ? 'unavailable' : 'failed', reason: lastProblem, ...(lastDetail ? { detail: lastDetail } : {}) }
  }

  async function installUniverse(locale = 'en', ticket: string): Promise<UniverseInstallResponse> {
    live()
    const plan = universeTickets.get(ticket)
    universeTickets.delete(ticket)
    if (!plan || Date.now() - plan.at > 600_000) {
      return { version: 1, status: 'stale', reason: 'expired', snapshot: await snapshot(locale).catch(() => undefined) }
    }
    const bundles = await pm.listBundles()
    if (universeCarrier(bundles)) {
      return { version: 1, status: 'already-installed', snapshot: await snapshot(locale, bundles) }
    }
    const currentRegistry = await expectedRegistry(true)
    if (plan.expectedRegistry && currentRegistry !== plan.expectedRegistry) {
      return { version: 1, status: 'conflict', reason: 'registry-changed', snapshot: await snapshot(locale, bundles) }
    }
    try {
      const res = await pm.installBundle(plan.spec, {
        enabled: true, saveExact: true, expected: { name: UNIVERSE_OWNER, version: plan.version },
        ...(plan.registry ? { registry: plan.registry } : {}),
      })
      live()
      const after = await snapshot(locale).catch(() => undefined)
      if (res.application === 'applied') {
        if (after && !after.bundles[UNIVERSE_OWNER]?.installed) {
          return { version: 1, status: 'failed', reason: 'unverified', detail: `${UNIVERSE_OWNER} is missing after installBundle`, snapshot: after }
        }
        return { version: 1, status: 'applied', ...(after ? { snapshot: after } : {}) }
      }
      if (res.application === 'restart-required') {
        return { version: 1, status: 'restart-required', ...(res.restartReason ? { reason: res.restartReason } : {}), ...(after ? { snapshot: after } : {}) }
      }
      const detail = formatChangeFailure(res)
      if (res.pendingBuilds?.length || res.packageResult?.kind === 'build-blocked') {
        return { version: 1, status: 'failed', reason: 'scripts', ...(detail ? { detail } : {}), ...(after ? { snapshot: after } : {}) }
      }
      if (res.error?.code === 'unexpected-package') {
        return { version: 1, status: 'stale', reason: 'unexpected-package', ...(detail ? { detail } : {}), ...(after ? { snapshot: after } : {}) }
      }
      return { version: 1, status: 'failed', reason: res.error?.code ?? res.application, ...(detail ? { detail } : {}), ...(after ? { snapshot: after } : {}) }
    } catch (err) {
      const after = await snapshot(locale).catch(() => undefined)
      const detail = formatErrorDetail(err)
      return { version: 1, status: 'failed', reason: 'failed', ...(detail ? { detail } : {}), ...(after ? { snapshot: after } : {}) }
    }
  }

  // ---- HTTP routes ----

  ctx.inject?.(['connection'], (scope: Pick<Context, 'connection' | 'effect'>) => {
    const home = ctx.get('profileContext')?.home
    const noStore = { 'Cache-Control': 'no-store' }
    registerFetchRoutes(scope, [
      ...(home ? [exportRoute(home)] : []),
      {
        path: PROFILE_ROUTE,
        methods: ['GET', 'POST'],
        requestBody: 'buffered',
        async handle(req, { url }) {
          if (req.method === 'GET') {
            try { const reply = await snapshot(url.searchParams.get('locale') || 'en'); live(); return jsonResponse(reply) }
            catch { return new Response(null, { status: 503, headers: noStore }) }
          }
          const body = await readJsonBody(req, {
            maxBytes: MAX_POST_BYTES,
            formatError: failure => jsonResponse({
              version: 1,
              status: 'failed',
              outcomes: [],
              error: failure.status === 415 ? 'invalid-content-type' : failure.status === 413 ? 'payload-too-large' : 'invalid',
            }, failure.status),
          })
          if (!body.ok) return body.response
          try {
            const payload = body.value
            const action = payload && typeof payload === 'object' && !Array.isArray(payload) ? (payload as { action?: unknown }).action : undefined
            if (action === 'preview-installs') {
              const cmd = parsePreviewInstallsCommand(payload)
              const result = await previewInstalls(cmd.locale, cmd.owners)
              live()
              return jsonResponse(result)
            }
            if (action === 'preview-universe') {
              const cmd = parsePreviewUniverseCommand(payload)
              const result = await previewUniverse(cmd.locale)
              live()
              return jsonResponse(result)
            }
            if (action === 'install-universe') {
              const cmd = parseInstallUniverseCommand(payload)
              const result = await installUniverse(cmd.locale, cmd.ticket)
              live()
              return jsonResponse(result, result.status === 'stale' || result.status === 'conflict' ? 409 : 200)
            }
            const result = await applyBatch(payload)
            live()
            return jsonResponse(result, result.status === 'stale' || result.status === 'conflict' ? 409 : 200)
          } catch { return jsonResponse({ version: 1, status: 'failed', outcomes: [], error: 'invalid' }, 400) }
        },
      },
      {
        path: ASSET_ROUTE,
        methods: ['GET'],
        requestBody: 'buffered',
        async handle(_req, { url }) {
          const owner = url.searchParams.get('owner'), rel = url.searchParams.get('path')
          if (!isPackageName(owner) || !isSafeRelativeAssetPath(rel)) return new Response(null, { status: 400, headers: noStore })
          try {
            const inv = await loadInventory('en')
            if (!inv.statusByOwner.has(owner) || !(await inv.declaration(owner)).items.some(i => i.image === rel)) return new Response(null, { status: 404, headers: noStore })
            const asset = await readBundleAsset(root(owner), rel)
            live()
            return new Response(new Uint8Array(asset.bytes), {
              status: 200,
              headers: { ...noStore, 'Content-Type': asset.contentType, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" },
            })
          } catch { return new Response(null, { status: 404, headers: noStore }) }
        },
      },
    ], { description: 'Atlas standalone profile API' })
  })

  return { list, open, openCollection, openInbox: (locale = 'en') => openCollection(ACTIVITY_HUB_INBOX, locale), snapshot, apply: applyBatch, previewInstalls, previewUniverse, installUniverse }
}
