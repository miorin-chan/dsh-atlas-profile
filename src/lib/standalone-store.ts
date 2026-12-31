/** Client-side state store for the standalone Atlas Profile settings page. */
import { createClientPreferences } from './client-preferences.js'
import { formatErrorDetail } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import {
  PROFILE_ROUTE, buildApplyCommandForChanges, evaluatePlan, parseApplyResponse,
  parseInstallPreviewResponse, parseSnapshotResponse, parseUniverseInstallResponse,
  parseUniversePreviewResponse, restoreBaselineDraft, revertItemDraft, selectCommonPresetsDraft, selectItemDraft,
  toggleCollectionDraft, toggleGroupDraft, togglePresetDraft,
  type ApplyCommand, type ApplyResponse, type ClientPreferencesMap, type DraftState,
  type EvaluatedPlan, type InstallPreviewResponse, type ItemApplyOutcome, type PlannedChange,
  type StandaloneSnapshot, type UniverseInstallResponse, type UniversePreviewResponse,
} from './planner.js'
import { bounded, CONTRACT_VERSION, isPlainObject, rowModuleName, type PreferenceSpec } from './contract.js'
import type { Platform } from './platform.js'

export interface ApplyingProgress {
  current: number
  total: number
  title: string
  phase: 'installing' | 'applying'
}

export interface AppliedSummary {
  /** Pre-apply options for items that succeeded, so they can be placed back into an editable draft. */
  baseline: { itemId: string; optionId: string }[]
  /** Items enabled or updated in the last apply (excluding disable-only changes). */
  appliedItemIds: string[]
  /** Presets newly enabled/completed in the last apply, for related recommendations. */
  appliedPresetIds: string[]
}

export interface StandaloneStoreState {
  mode: 'loading' | 'standalone' | 'failed'
  snapshot?: StandaloneSnapshot; devicePrefs: ClientPreferencesMap
  draft: DraftState; plan?: EvaluatedPlan; busy: boolean; refreshing?: boolean
  applyingPhase?: 'installing' | 'applying'
  applyingProgress?: ApplyingProgress
  outcomes?: ItemApplyOutcome[]
  notice?: { count: number; status: ApplyResponse['status'] }
  lastApplied?: AppliedSummary
  dismissedNotice?: boolean; error?: 'load-failed' | 'stale' | 'unverified'; errorDetail?: string
}

export interface StandaloneTransport {
  fetchSnapshot(locale: string): Promise<StandaloneSnapshot>
  applyHost(command: ApplyCommand): Promise<ApplyResponse>
  previewInstalls?(locale: string, owners: string[]): Promise<InstallPreviewResponse>
  previewUniverse?(locale: string): Promise<UniversePreviewResponse>
  installUniverse?(locale: string, ticket: string): Promise<UniverseInstallResponse>
}
export type DeviceInjector = (key: string, install: (scope: { get(k: string): unknown }) => () => void) => (() => void) | { dispose?(): void } | void

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

const defaultFetcher: FetchLike = (input, init) => {
  const bridge = (globalThis as { __DSH_TRANSPORT__?: { fetch?: FetchLike } }).__DSH_TRANSPORT__
  const send = bridge?.fetch?.bind(bridge) ?? globalThis.fetch.bind(globalThis)
  return send(input, init)
}

export function createHttpTransport(fetchImpl: FetchLike = defaultFetcher): StandaloneTransport {
  return {
    async fetchSnapshot(locale: string) {
      const res = await fetchImpl(`${PROFILE_ROUTE}?locale=${encodeURIComponent(locale)}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
      if (!res.ok) throw Error(`Snapshot unavailable (HTTP ${res.status})`)
      return parseSnapshotResponse(await res.json())
    },
    async applyHost(command: ApplyCommand) {
      const res = await fetchImpl(PROFILE_ROUTE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(command), signal: AbortSignal.timeout(90_000),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw Error(`Apply failed (HTTP ${res.status})`)
      if (!res.ok && typeof data === 'object' && data !== null && typeof (data as { error?: unknown }).error === 'string' && !Array.isArray((data as { outcomes?: unknown }).outcomes)) {
        throw Error(`Apply failed (HTTP ${res.status}: ${(data as { error: string }).error})`)
      }
      return parseApplyResponse(data)
    },
    async previewInstalls(locale: string, owners: string[]) {
      const res = await fetchImpl(PROFILE_ROUTE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, action: 'preview-installs', locale, owners }),
        signal: AbortSignal.timeout(30_000),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw Error(`Preview installs failed (HTTP ${res.status})`)
      return parseInstallPreviewResponse(data)
    },
    async previewUniverse(locale: string) {
      const res = await fetchImpl(PROFILE_ROUTE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, action: 'preview-universe', locale }),
        signal: AbortSignal.timeout(20_000),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw Error(`Preview failed (HTTP ${res.status})`)
      return parseUniversePreviewResponse(data)
    },
    async installUniverse(locale: string, ticket: string) {
      const res = await fetchImpl(PROFILE_ROUTE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, action: 'install-universe', locale, ticket }),
        signal: AbortSignal.timeout(120_000),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw Error(`Install failed (HTTP ${res.status})`)
      return parseUniverseInstallResponse(data)
    },
  }
}

export function createStandaloneStore(
  injectDevice?: DeviceInjector, transport: StandaloneTransport = createHttpTransport(),
  getPageService?: (key: `atlas:${string}`) => unknown,
) {
  // A Host write updates the default for future pages. Only the initiating page switches now.
  async function switchView(ch: PlannedChange) {
    const view = ch.profilePrefs.find(p => p.prefId === 'view')
    if (!view || !ch.itemId.endsWith('#default-view')) return
    const service = getPageService?.(`atlas:${ch.itemId}`)
    if (service == null) return
    if (!isPlainObject(service) || service.version !== CONTRACT_VERSION || !isPlainObject(service.view) || typeof service.view.applied !== 'function') {
      throw Error('Invalid atlas view.applied service')
    }
    await bounded(service.view.applied(view.after))
  }

  let disposed = false, locale = 'en', sequence = 0
  let refreshAfterApply = false
  const listeners = new Set<() => void>()
  const watchers = new Map<string, { specsKey: string; dispose: () => void }>()
  const prefs = createClientPreferences(() => { if (!disposed && !state.busy) recompute() })
  let state: StandaloneStoreState = { mode: 'loading', devicePrefs: prefs.snapshot(), draft: {}, busy: false }
  const unsubPrefs = prefs.subscribe(() => { if (!disposed) recompute({ devicePrefs: prefs.snapshot() }) })

  function publish(next: StandaloneStoreState) {
    if (disposed) return
    state = next
    for (const l of listeners) l()
  }

  // Keep a draft tied to the provider it was read from, even if a restart restores the same value.
  function reconcileProviders(snap: StandaloneSnapshot, draft: DraftState): DraftState {
    let next = draft
    for (const entry of Object.values(draft)) {
      if (entry.profileProviderDetached || entry.baselineRowState !== 'active') continue
      const keys = Object.keys(entry.baselineProfilePrefs).filter(key => {
        const saved = entry.baselineProfilePrefs[key]
        return saved && saved.state !== 'unavailable' && Object.hasOwn(entry.baselineTarget, key)
      })
      if (!keys.length) continue
      const item = snap.items.find(i => i.id === entry.itemId)
      if (item && (item.rowState ?? snap.bundles[item.owner]?.rowState) === 'active'
        && keys.every(key => item.profileSaved[key] && item.profileSaved[key].state !== 'unavailable')) continue
      if (next === draft) next = { ...draft }
      next[entry.itemId] = { ...entry, profileProviderDetached: true }
    }
    return next
  }

  function recompute(patch: Partial<StandaloneStoreState> = {}) {
    const snap = 'snapshot' in patch ? patch.snapshot : state.snapshot
    const dev = 'devicePrefs' in patch ? patch.devicePrefs! : prefs.snapshot()
    const current = patch.draft ?? state.draft
    const draft = patch.snapshot ? reconcileProviders(patch.snapshot, current) : current
    publish({ ...state, ...patch, snapshot: snap, devicePrefs: dev, draft, plan: snap ? evaluatePlan(snap, dev, draft) : undefined })
  }

  function syncWatchers(snap: StandaloneSnapshot) {
    if (!injectDevice || disposed) return
    const wanted = new Map<string, PreferenceSpec[]>()
    for (const i of snap.items) if (i.scopes.device && !i.problem) wanted.set(i.id, i.preferences.filter(p => p.scope === 'device'))
    for (const [id, w] of watchers) {
      const next = wanted.get(id)
      if (!next || w.specsKey !== JSON.stringify(next)) { w.dispose(); watchers.delete(id) }
    }
    for (const [id, specs] of wanted) {
      if (watchers.has(id)) continue
      const key = `atlas:${id}`
      let detach: (() => void) | undefined
      const handle = injectDevice(key, scope => {
        detach?.()
        detach = prefs.attach(id, specs, scope.get(key), () => scope.get(key))
        return () => { detach?.(); detach = undefined }
      })
      watchers.set(id, { specsKey: JSON.stringify(specs), dispose: () => { detach?.(); detach = undefined; typeof handle === 'function' ? handle() : handle?.dispose?.() } })
    }
  }

  async function readCurrent(nextLocale = locale) {
    locale = nextLocale
    if (disposed || state.busy) return
    const turn = ++sequence
    if (state.snapshot && !state.refreshing) publish({ ...state, refreshing: true })
    try {
      const reply = await transport.fetchSnapshot(locale)
      if (disposed || turn !== sequence) return
      syncWatchers(reply)
      await prefs.refreshAll()
      if (disposed || turn !== sequence) return
      recompute({ mode: 'standalone', snapshot: reply, refreshing: false, error: state.error === 'load-failed' ? undefined : state.error, ...(state.error === 'load-failed' ? { errorDetail: undefined } : {}) })
      // A failed or superseded read must never fall back to the last successful export.
      return { snapshot: reply, devicePrefs: prefs.snapshot() }
    } catch (err) {
      if (!disposed && turn === sequence) publish({ ...state, mode: state.snapshot ? 'standalone' : 'failed', refreshing: false, error: state.error ?? 'load-failed', errorDetail: formatErrorDetail(err) })
    }
  }

  async function refresh(nextLocale = locale): Promise<void> { await readCurrent(nextLocale) }

  function invalidate() {
    if (state.busy) refreshAfterApply = true
    else void refresh()
  }

  function editDraft(fn: (snap: StandaloneSnapshot, dev: ClientPreferencesMap, draft: DraftState) => DraftState) {
    if (disposed || state.busy || state.refreshing || !state.snapshot || state.error === 'unverified') return
    recompute({ draft: fn(state.snapshot, prefs.snapshot(), state.draft), notice: undefined, outcomes: undefined, dismissedNotice: false, errorDetail: undefined })
  }

  async function apply(
    ticket?: string,
    resolvedVersions?: Readonly<Record<string, { version: string; registry?: string }>>,
  ): Promise<void> {
    if (disposed || state.busy || !state.snapshot || !state.plan?.canApply || state.error === 'unverified') return
    const { snapshot, plan } = state, turn = ++sequence
    const preBaseline = new Map<string, string>()
    const enabledOrUpdated = new Set<string>()
    for (const ch of plan.changes) {
      const ev = plan.items[ch.itemId]
      const prevOpt = ev?.actualOption?.id ?? (ch.enableChange === 'install-and-enable' || ch.enableChange === 'enable' ? 'off' : undefined)
      if (prevOpt && ev?.item.options.some(o => o.id === prevOpt)) preBaseline.set(ch.itemId, prevOpt)
      if (ch.enableChange !== 'disable') enabledOrUpdated.add(ch.itemId)
    }
    const targetPresets = plan.presets.filter(p => p.previewState === 'on' && p.actualState !== 'on').map(p => p.preset.id)
    const hostChanges = plan.changes.filter(c => Boolean(c.enableChange) || c.profilePrefs.length > 0)
    const devChanges = plan.changes.filter(c => c.devicePrefs.length > 0)
    // Group host changes by owner in topological order so large batches progress one package at a time.
    const hostGroups: PlannedChange[][] = []
    for (const ch of hostChanges) {
      const prev = hostGroups[hostGroups.length - 1]
      if (prev && prev[0].owner === ch.owner) prev.push(ch)
      else hostGroups.push([ch])
    }
    const totalSteps = hostGroups.length + devChanges.length
    let stepIndex = 0
    publish({
      ...state, busy: true, applyingPhase: plan.installs.length ? 'installing' : 'applying',
      ...(totalSteps > 0 ? {
        applyingProgress: {
          current: 1, total: totalSteps,
          title: (hostGroups[0]?.[0] ?? devChanges[0]).title,
          phase: (hostGroups[0]?.some(c => c.enableChange === 'install-and-enable')) ? 'installing' : 'applying',
        },
      } : {}),
      notice: undefined, outcomes: undefined, dismissedNotice: false,
    })
    let draft = { ...state.draft }, latest = snapshot, appliedCount = 0, lockUnverified = false, hasFreshSnap = false
    let status: ApplyResponse['status'] = 'applied', restart = false, aborted = false
    let errorDetail: string | undefined
    const outcomes: ItemApplyOutcome[] = [], failedOwners = new Set<string>(), failedItems = new Set<string>()
    const freshlyEnabledOwners = new Set<string>(), freshlyEnabledModules = new Set<string>()
    const recordOutcome = (next: ItemApplyOutcome) => {
      const idx = outcomes.findIndex(o => o.itemId === next.itemId)
      if (idx === -1) { outcomes.push(next); return }
      const prev = outcomes[idx]
      if (next.status === 'skipped' && prev.status === 'applied') return
      outcomes[idx] = next
    }
    const foldStatus = (next: ApplyResponse['status']) => {
      if (next === 'applied') return
      if (next === 'unverified') { status = 'unverified'; lockUnverified = true; return }
      if (next === 'restart-required') { restart = true; if (status !== 'unverified') status = 'restart-required'; return }
      if (next === 'stale' || next === 'conflict') { aborted = true; if (status === 'applied') status = next; return }
      if (status === 'applied') status = appliedCount > 0 ? 'partial' : next
      else if (status === 'failed' && appliedCount > 0) status = 'partial'
    }
    try {
      for (const group of hostGroups) {
        stepIndex++
        const depFailed = group.some(ch => ch.requires.some(r => failedItems.has(r.item)))
        if (restart || depFailed || aborted) {
          for (const ch of group) {
            recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: 'not-run', reason: restart ? 'restart-required' : 'dependency-failed' })
            failedItems.add(ch.itemId); failedOwners.add(ch.owner)
          }
          continue
        }
        const phase: 'installing' | 'applying' = group.some(c => c.enableChange === 'install-and-enable') ? 'installing' : 'applying'
        publish({
          ...state, snapshot: latest, draft, busy: true, applyingPhase: phase,
          applyingProgress: { current: stepIndex, total: totalSteps, title: group[0].title, phase },
        })
        const reply = await transport.applyHost(buildApplyCommandForChanges(snapshot, plan, group, ticket, resolvedVersions))
        if (disposed || turn !== sequence) return
        if (reply.snapshot) { latest = reply.snapshot; hasFreshSnap = true; syncWatchers(latest) }
        for (const o of reply.outcomes) {
          recordOutcome(o)
          const ch = group.find(c => c.itemId === o.itemId && c.owner === o.owner)
          if (o.status === 'applied' || o.status === 'skipped') {
            if (o.status === 'applied') {
              appliedCount++
              if (ch?.profilePrefs.length) {
                try { await switchView(ch) }
                catch (err) {
                  recordOutcome({ ...o, reason: 'view-switch-failed', detail: formatErrorDetail(err) })
                }
                if (disposed || turn !== sequence) return
              }
            }
            if (ch?.enableChange === 'install-and-enable' || ch?.enableChange === 'enable') {
              const row = latest.items.find(i => i.id === o.itemId)?.row ?? snapshot.items.find(i => i.id === o.itemId)?.row
              freshlyEnabledModules.add(rowModuleName(o.owner, row))
              if (!row) freshlyEnabledOwners.add(o.owner)
            }
            if (!ch?.devicePrefs.length) delete draft[o.itemId]
          } else {
            failedItems.add(o.itemId); failedOwners.add(o.owner)
            if (o.status === 'unverified') lockUnverified = true
            if (o.status === 'restart-required') restart = true
          }
        }
        foldStatus(reply.status)
      }
      if (devChanges.length && !['stale', 'conflict', 'restart-required'].includes(status)) {
        const fresh = await transport.fetchSnapshot(locale).catch(() => undefined)
        if (disposed || turn !== sequence) return
        if (fresh) { latest = fresh; hasFreshSnap = true; syncWatchers(latest) }
        for (const ch of devChanges) {
          stepIndex++
          if (failedOwners.has(ch.owner)) { recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: 'not-run' }); continue }
          publish({
            ...state, snapshot: latest, draft, busy: true, applyingPhase: 'applying',
            applyingProgress: { current: stepIndex, total: totalSteps, title: ch.title, phase: 'applying' },
          })
          const liveItem = latest.items.find(i => i.id === ch.itemId)
          const option = liveItem?.options.find(o => o.id === ch.optionId)
          if (!liveItem || !option || (liveItem.rowState ?? latest.bundles[ch.owner]?.rowState) !== 'active') {
            recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: 'stale', reason: 'inactive' })
            if (status === 'applied') status = 'stale'
            continue
          }
          if (ch.devicePrefs.some(p => option.target[p.prefId] !== p.after
            || !liveItem.preferences.some(s => s.id === p.prefId && s.scope === 'device'))) {
            recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: 'conflict', reason: 'declaration-changed' })
            foldStatus('conflict')
            continue
          }
          const justEnabled = freshlyEnabledModules.has(rowModuleName(ch.owner, liveItem?.row)) || freshlyEnabledOwners.has(ch.owner)
          if (justEnabled) {
            const ready = await prefs.waitForReady(ch.itemId, 5_000)
            if (disposed || turn !== sequence) return
            if (!ready) {
              recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: 'unverified', reason: 'provider-timeout' })
              foldStatus('unverified')
              continue
            }
          }
          let failed: ItemApplyOutcome | undefined, wrote = false
          for (const p of ch.devicePrefs) {
            const expectedBefore = justEnabled ? undefined : ch.baselineDevicePrefs[p.prefId]
            const r = await prefs.applyPreference(ch.itemId, p.prefId, p.after, expectedBefore)
            if (disposed || turn !== sequence) return
            if (r.status === 'applied') wrote = true
            else if (r.status !== 'skipped') { if (r.status === 'unverified') lockUnverified = true; failed = { itemId: ch.itemId, owner: ch.owner, status: r.status, reason: p.prefId }; break }
          }
          if (failed) {
            recordOutcome(failed)
            status = failed.status === 'unverified' ? 'unverified' : failed.status === 'stale' && status === 'applied' ? 'stale' : status === 'applied' ? (appliedCount > 0 ? 'partial' : 'failed') : status
          } else { if (wrote) appliedCount++; recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: wrote ? 'applied' : 'skipped' }); delete draft[ch.itemId] }
        }
      }
    } catch (err) {
      if (disposed || turn !== sequence) return
      status = 'unverified'; lockUnverified = true
      errorDetail = formatErrorDetail(err)
    }

    if (!hasFreshSnap || status !== 'applied' || lockUnverified) {
      const verified = await transport.fetchSnapshot(locale).catch(() => undefined)
      if (disposed || turn !== sequence) return
      if (verified) { latest = verified; syncWatchers(latest) }
    }
    await prefs.refreshAll()
    if (disposed || turn !== sequence) return
    const appliedOk = new Set(outcomes.filter(o => o.status === 'applied').map(o => o.itemId))
    const appliedItemIds = [...enabledOrUpdated].filter(id => appliedOk.has(id))
    const baseline = [...preBaseline.entries()].filter(([id]) => appliedOk.has(id)).map(([itemId, optionId]) => ({ itemId, optionId }))
    const lastApplied: AppliedSummary | undefined = appliedOk.size > 0
      ? { baseline, appliedItemIds, appliedPresetIds: status === 'applied' ? targetPresets : [] }
      : state.lastApplied
    recompute({
      mode: 'standalone', snapshot: latest, draft, busy: false, applyingPhase: undefined, applyingProgress: undefined, outcomes,
      notice: { count: appliedCount, status }, lastApplied, dismissedNotice: false,
      error: lockUnverified ? 'unverified' : status === 'stale' ? 'stale' : undefined,
      errorDetail,
    })
    if (refreshAfterApply) {
      refreshAfterApply = false
      await refresh()
    }
  }

  async function previewInstalls(owners: string[]): Promise<InstallPreviewResponse> {
    if (disposed || !owners.length) return { version: 1, status: 'failed', packages: [] }
    if (!transport.previewInstalls) {
      return {
        version: 1,
        status: 'failed',
        packages: owners.map(owner => ({ owner, status: 'failed' as const, reason: 'unavailable' })),
      }
    }
    const reply = await transport.previewInstalls(locale, owners)
    if (!disposed && reply.snapshot) { syncWatchers(reply.snapshot); recompute({ snapshot: reply.snapshot }) }
    return reply
  }

  async function previewUniverse(): Promise<UniversePreviewResponse> {
    if (disposed || !transport.previewUniverse) return { version: 1, status: 'failed', reason: 'unavailable' }
    const reply = await transport.previewUniverse(locale)
    if (!disposed && reply.snapshot) { syncWatchers(reply.snapshot); recompute({ snapshot: reply.snapshot }) }
    return reply
  }

  async function installUniverse(ticket: string): Promise<UniverseInstallResponse> {
    if (disposed || !transport.installUniverse) return { version: 1, status: 'failed', reason: 'unavailable' }
    const reply = await transport.installUniverse(locale, ticket)
    if (!disposed && reply.snapshot) { syncWatchers(reply.snapshot); recompute({ snapshot: reply.snapshot }) }
    return reply
  }

  return {
    prefs, refresh, invalidate, readCurrent, apply, previewInstalls, previewUniverse, installUniverse,
    selectItem: (id: string, opt: string) => editDraft((s, d, dr) => selectItemDraft(s, d, dr, id, opt)),
    togglePreset: (id: string, on: boolean) => editDraft((s, d, dr) => togglePresetDraft(s, d, dr, id, on)),
    selectRecommended: (device?: Platform) => editDraft((s, d, dr) => selectCommonPresetsDraft(s, d, dr, device)),
    toggleGroup: (ids: readonly string[], on: boolean, source?: string) => editDraft((s, d, dr) => toggleGroupDraft(s, d, dr, ids, on, source)),
    toggleCollection: (id: string, on: boolean) => editDraft((s, d, dr) => toggleCollectionDraft(s, d, dr, id, on)),
    restoreLastApplied() {
      if (disposed || state.busy || state.refreshing || !state.snapshot || !state.lastApplied?.baseline.length || state.error === 'unverified') return
      recompute({ draft: restoreBaselineDraft(state.snapshot, prefs.snapshot(), state.lastApplied.baseline), notice: undefined, outcomes: undefined, dismissedNotice: false })
    },
    revertItem(id: string) { if (!disposed && !state.busy) { prefs.clearError(id); recompute({ draft: revertItemDraft(state.draft, id), notice: undefined, outcomes: undefined, dismissedNotice: false }) } },
    async cancel() { if (!disposed && !state.busy) { prefs.clearError(); recompute({ draft: {}, refreshing: true, notice: undefined, outcomes: undefined, dismissedNotice: false, error: undefined, errorDetail: undefined }); await refresh() } },
    dismissNotice() { if (!disposed) publish({ ...state, dismissedNotice: true }) },
    snapshot: () => state,
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
    dispose() { disposed = true; ++sequence; unsubPrefs(); for (const w of watchers.values()) w.dispose(); watchers.clear(); prefs.dispose(); listeners.clear() },
  }
}
