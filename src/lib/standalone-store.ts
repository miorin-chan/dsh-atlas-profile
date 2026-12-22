/** Client-side state store for the standalone Atlas Profile settings page. */
import { createClientPreferences } from './client-preferences.js'
import {
  PROFILE_ROUTE, buildApplyCommand, evaluatePlan, parseApplyResponse, parseSnapshotResponse,
  parseUniverseInstallResponse, parseUniversePreviewResponse, revertItemDraft, selectItemDraft,
  toggleCollectionDraft, togglePresetDraft,
  type ApplyCommand, type ApplyResponse, type ClientPreferencesMap, type DraftState,
  type EvaluatedPlan, type ItemApplyOutcome, type StandaloneSnapshot,
  type UniverseInstallResponse, type UniversePreviewResponse,
} from './planner.js'
import type { PreferenceSpec } from './contract.js'

export interface StandaloneStoreState {
  mode: 'loading' | 'standalone' | 'failed'
  snapshot?: StandaloneSnapshot; devicePrefs: ClientPreferencesMap
  draft: DraftState; plan?: EvaluatedPlan; busy: boolean; refreshing?: boolean
  applyingPhase?: 'installing' | 'applying'; outcomes?: ItemApplyOutcome[]
  notice?: { count: number; status: ApplyResponse['status'] }
  dismissedNotice?: boolean; error?: 'load-failed' | 'stale' | 'unverified'
}

export interface StandaloneTransport {
  fetchSnapshot(locale: string): Promise<StandaloneSnapshot>
  applyHost(command: ApplyCommand): Promise<ApplyResponse>
  previewUniverse?(locale: string): Promise<UniversePreviewResponse>
  installUniverse?(locale: string, ticket: string): Promise<UniverseInstallResponse>
}
export type DeviceInjector = (key: string, install: (scope: { get(k: string): unknown }) => () => void) => (() => void) | { dispose?(): void } | void

const fetcher = (): typeof fetch => {
  const bridge = (globalThis as { __DSH_TRANSPORT__?: { fetch?: typeof fetch } }).__DSH_TRANSPORT__
  return bridge?.fetch?.bind(bridge) ?? globalThis.fetch.bind(globalThis)
}

export function createHttpTransport(): StandaloneTransport {
  return {
    async fetchSnapshot(locale: string) {
      const res = await fetcher()(`${PROFILE_ROUTE}?locale=${encodeURIComponent(locale)}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
      if (!res.ok) throw Error(`Snapshot unavailable (${res.status})`)
      return parseSnapshotResponse(await res.json())
    },
    async applyHost(command: ApplyCommand) {
      const res = await fetcher()(PROFILE_ROUTE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(command), signal: AbortSignal.timeout(120_000),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw Error(`Apply failed (${res.status})`)
      return parseApplyResponse(data)
    },
    async previewUniverse(locale: string) {
      const res = await fetcher()(PROFILE_ROUTE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, action: 'preview-universe', locale }),
        signal: AbortSignal.timeout(20_000),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw Error(`Preview failed (${res.status})`)
      return parseUniversePreviewResponse(data)
    },
    async installUniverse(locale: string, ticket: string) {
      const res = await fetcher()(PROFILE_ROUTE, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ version: 1, action: 'install-universe', locale, ticket }),
        signal: AbortSignal.timeout(120_000),
      })
      const data = await res.json().catch(() => null)
      if (!data) throw Error(`Install failed (${res.status})`)
      return parseUniverseInstallResponse(data)
    },
  }
}

export function createStandaloneStore(injectDevice?: DeviceInjector, transport: StandaloneTransport = createHttpTransport()) {
  let disposed = false, locale = 'en', sequence = 0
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

  function recompute(patch: Partial<StandaloneStoreState> = {}) {
    const snap = 'snapshot' in patch ? patch.snapshot : state.snapshot
    const dev = 'devicePrefs' in patch ? patch.devicePrefs! : prefs.snapshot()
    const draft = 'draft' in patch ? patch.draft! : state.draft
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

  async function refresh(nextLocale = locale): Promise<void> {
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
      recompute({ mode: 'standalone', snapshot: reply, refreshing: false, error: state.error === 'load-failed' ? undefined : state.error })
    } catch {
      if (!disposed && turn === sequence) publish({ ...state, mode: state.snapshot ? 'standalone' : 'failed', refreshing: false, error: state.error ?? 'load-failed' })
    }
  }

  function editDraft(fn: (snap: StandaloneSnapshot, dev: ClientPreferencesMap, draft: DraftState) => DraftState) {
    if (disposed || state.busy || state.refreshing || !state.snapshot || state.error === 'unverified') return
    recompute({ draft: fn(state.snapshot, prefs.snapshot(), state.draft), notice: undefined, outcomes: undefined, dismissedNotice: false })
  }

  async function apply(): Promise<void> {
    if (disposed || state.busy || !state.snapshot || !state.plan?.canApply || state.error === 'unverified') return
    const { snapshot, plan } = state, turn = ++sequence
    publish({ ...state, busy: true, applyingPhase: plan.installs.length ? 'installing' : 'applying', notice: undefined, outcomes: undefined, dismissedNotice: false })
    let draft = { ...state.draft }, latest = snapshot, appliedCount = 0, lockUnverified = false, hasFreshSnap = false
    let status: ApplyResponse['status'] = 'applied'
    const outcomes: ItemApplyOutcome[] = [], failedOwners = new Set<string>()
    const recordOutcome = (next: ItemApplyOutcome) => {
      const idx = outcomes.findIndex(o => o.itemId === next.itemId)
      if (idx === -1) { outcomes.push(next); return }
      const prev = outcomes[idx]
      if (next.status === 'skipped' && prev.status === 'applied') return
      outcomes[idx] = next
    }
    try {
      if (plan.hasHostChanges) {
        const reply = await transport.applyHost(buildApplyCommand(snapshot, plan))
        if (disposed || turn !== sequence) return
        if (reply.snapshot) { latest = reply.snapshot; hasFreshSnap = true; syncWatchers(latest) }
        for (const o of reply.outcomes) {
          recordOutcome(o)
          const hasDev = plan.changes.find(c => c.itemId === o.itemId)?.devicePrefs.length
          if (o.status === 'applied') { appliedCount++; if (!hasDev) delete draft[o.itemId] }
          else if (o.status === 'skipped') { if (!hasDev) delete draft[o.itemId] }
          else { failedOwners.add(o.owner); if (o.status === 'unverified') lockUnverified = true }
        }
        if (reply.status !== 'applied') { status = reply.status; if (reply.status === 'unverified') lockUnverified = true }
      }
      const devChanges = plan.changes.filter(c => c.devicePrefs.length > 0)
      if (devChanges.length && !['stale', 'conflict', 'restart-required'].includes(status)) {
        const fresh = await transport.fetchSnapshot(locale).catch(() => undefined)
        if (disposed || turn !== sequence) return
        if (fresh) { latest = fresh; hasFreshSnap = true; syncWatchers(latest) }
        for (const ch of devChanges) {
          if (failedOwners.has(ch.owner)) { recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: 'not-run' }); continue }
          const liveItem = latest.items.find(i => i.id === ch.itemId)
          if (latest.bundles[ch.owner]?.rowState !== 'active' || !liveItem?.options.some(o => o.id === ch.optionId)) {
            recordOutcome({ itemId: ch.itemId, owner: ch.owner, status: 'stale', reason: 'inactive' })
            if (status === 'applied') status = 'stale'
            continue
          }
          let failed: ItemApplyOutcome | undefined, wrote = false
          for (const p of ch.devicePrefs) {
            const r = await prefs.applyPreference(ch.itemId, p.prefId, p.after, ch.baselineDevicePrefs[p.prefId])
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
    } catch { if (disposed || turn !== sequence) return; status = 'unverified'; lockUnverified = true }

    if (!hasFreshSnap || status !== 'applied' || lockUnverified) {
      const verified = await transport.fetchSnapshot(locale).catch(() => undefined)
      if (disposed || turn !== sequence) return
      if (verified) { latest = verified; syncWatchers(latest) }
    }
    await prefs.refreshAll()
    if (disposed || turn !== sequence) return
    recompute({
      mode: 'standalone', snapshot: latest, draft, busy: false, applyingPhase: undefined, outcomes,
      notice: { count: appliedCount, status }, dismissedNotice: false,
      error: lockUnverified ? 'unverified' : status === 'stale' ? 'stale' : undefined,
    })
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
    prefs, refresh, apply, previewUniverse, installUniverse,
    selectItem: (id: string, opt: string) => editDraft((s, d, dr) => selectItemDraft(s, d, dr, id, opt)),
    togglePreset: (id: string, on: boolean) => editDraft((s, d, dr) => togglePresetDraft(s, d, dr, id, on)),
    toggleCollection: (id: string, on: boolean) => editDraft((s, d, dr) => toggleCollectionDraft(s, d, dr, id, on)),
    revertItem(id: string) { if (!disposed && !state.busy) { prefs.clearError(id); recompute({ draft: revertItemDraft(state.draft, id), notice: undefined, outcomes: undefined, dismissedNotice: false }) } },
    async cancel() { if (!disposed && !state.busy) { prefs.clearError(); recompute({ draft: {}, refreshing: true, notice: undefined, outcomes: undefined, dismissedNotice: false, error: undefined }); await refresh() } },
    dismissNotice() { if (!disposed) publish({ ...state, dismissedNotice: true }) },
    snapshot: () => state,
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
    dispose() { disposed = true; ++sequence; unsubPrefs(); for (const w of watchers.values()) w.dispose(); watchers.clear(); prefs.dispose(); listeners.clear() },
  }
}
