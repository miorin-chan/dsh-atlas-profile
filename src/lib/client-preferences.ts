/** Generic browser-side manager for contract-declared device preferences (`atlas:<itemId>`). */
import {
  bounded, preferenceAccessor, readPreference, sameSaved,
  type PreferenceAccessor, type PreferenceSpec, type PreferenceValue, type SavedPreference,
} from './contract.js'
import type { ClientItemPreferences, ClientPreferencesMap } from './planner.js'

interface AttachedItem {
  itemId: string; epoch: number; service: unknown; current: () => unknown
  accessors: Map<string, { spec: PreferenceSpec; accessor: PreferenceAccessor }>
  unsubscribes: (() => void)[]; sequence: number; busy: boolean
}

export type DeviceWriteResult =
  | { status: 'applied' | 'skipped'; saved: SavedPreference }
  | { status: 'stale' | 'unverified' | 'failed'; saved?: SavedPreference }

export function createClientPreferences(onExternalChange?: (itemId: string) => void) {
  const attached = new Map<string, AttachedItem>()
  const stateByItem = new Map<string, ClientItemPreferences>()
  const listeners = new Set<() => void>()
  let disposed = false, nextEpoch = 0, cached: ClientPreferencesMap = {}

  function emit() {
    if (disposed) return
    cached = Object.fromEntries(stateByItem)
    for (const listener of listeners) listener()
  }

  function setItem(itemId: string, next: ClientItemPreferences) {
    stateByItem.set(itemId, next)
    emit()
  }

  function isLive(b: AttachedItem): boolean {
    if (disposed || attached.get(b.itemId) !== b) return false
    const cur = b.current()
    if (cur !== b.service) return false
    for (const [id, { accessor }] of b.accessors) if (preferenceAccessor(cur, id) !== accessor) return false
    return true
  }

  async function readItem(itemId: string): Promise<ClientItemPreferences | undefined> {
    const b = attached.get(itemId)
    if (!b || !isLive(b)) return stateByItem.get(itemId)
    const seq = ++b.sequence
    const saved: Record<string, SavedPreference> = {}, writable: Record<string, boolean> = {}
    for (const [id, { spec, accessor }] of b.accessors) {
      const val = await readPreference(accessor, spec)
      if (disposed || seq !== b.sequence || !isLive(b)) return stateByItem.get(itemId)
      saved[id] = val
      writable[id] = val.state !== 'unavailable' && typeof accessor.write === 'function'
    }
    const prev = stateByItem.get(itemId)
    const next: ClientItemPreferences = { bindingEpoch: b.epoch, saved, writable, ...(prev?.error ? { error: prev.error } : {}) }
    setItem(itemId, next)
    return next
  }

  function attach(itemId: string, specs: readonly PreferenceSpec[], service: unknown, current: () => unknown): () => void {
    const deviceSpecs = specs.filter(s => s.scope === 'device')
    if (disposed || attached.has(itemId) || !deviceSpecs.length) return () => {}
    const accessors = new Map<string, { spec: PreferenceSpec; accessor: PreferenceAccessor }>()
    for (const spec of deviceSpecs) {
      const accessor = preferenceAccessor(service, spec.id)
      if (accessor) accessors.set(spec.id, { spec, accessor })
    }
    if (!accessors.size) return () => {}
    const b: AttachedItem = { itemId, epoch: ++nextEpoch, service, current, accessors, unsubscribes: [], sequence: 0, busy: false }
    attached.set(itemId, b)
    const notify = () => {
      if (isLive(b) && !b.busy) void readItem(itemId).then(() => { if (isLive(b)) onExternalChange?.(itemId) })
    }
    for (const { accessor } of accessors.values()) {
      try { const u = accessor.subscribe?.(notify); if (typeof u === 'function') b.unsubscribes.push(u) }
      catch { /* Re-read before every write even without live notifications. */ }
    }
    void readItem(itemId)
    return () => {
      if (attached.get(itemId) !== b) return
      attached.delete(itemId); b.sequence++
      for (const u of b.unsubscribes) try { u() } catch { /* Already detached. */ }
      b.unsubscribes.length = 0
      const error = stateByItem.get(itemId)?.error ?? (b.busy ? 'unverified' : undefined)
      setItem(itemId, {
        bindingEpoch: b.epoch,
        saved: Object.fromEntries(deviceSpecs.map(s => [s.id, { state: 'unavailable' as const, reason: 'detached' }])),
        writable: Object.fromEntries(deviceSpecs.map(s => [s.id, false])),
        ...(error ? { error } : {}),
      })
    }
  }

  function markError(itemId: string, error: 'stale' | 'unverified') {
    const prev = stateByItem.get(itemId)
    setItem(itemId, { ...(prev?.bindingEpoch !== undefined ? { bindingEpoch: prev.bindingEpoch } : {}), saved: prev?.saved ?? {}, writable: prev?.writable ?? {}, error })
  }

  async function applyPreference(itemId: string, prefId: string, targetValue: PreferenceValue, expectedBefore?: SavedPreference): Promise<DeviceWriteResult> {
    const b = attached.get(itemId), entry = b?.accessors.get(prefId)
    if (!b || !entry || !isLive(b)) return { status: 'stale' }
    if (stateByItem.get(itemId)?.error) return { status: stateByItem.get(itemId)!.error! }
    if (!entry.spec.values.includes(targetValue) || typeof entry.accessor.write !== 'function') return { status: 'failed' }
    const seq = ++b.sequence
    b.busy = true
    let sent = false
    const saveOne = (val: SavedPreference, error?: 'stale') => {
      const prev = stateByItem.get(itemId)
      setItem(itemId, { bindingEpoch: b.epoch, saved: { ...prev?.saved, [prefId]: val }, writable: { ...prev?.writable, [prefId]: true }, ...(error ? { error } : {}) })
    }
    try {
      const now = await readPreference(entry.accessor, entry.spec)
      if (!isLive(b) || seq !== b.sequence || now.state === 'unavailable') return { status: 'stale', saved: now }
      if (now.state === 'explicit' && now.value === targetValue) { saveOne(now); return { status: 'skipped', saved: now } }
      if (expectedBefore && !sameSaved(expectedBefore, now)) { saveOne(now, 'stale'); return { status: 'stale', saved: now } }
      sent = true
      await bounded(entry.accessor.write(targetValue))
      if (!isLive(b) || seq !== b.sequence) { markError(itemId, 'unverified'); return { status: 'unverified' } }
      const after = await readPreference(entry.accessor, entry.spec)
      if (!isLive(b) || seq !== b.sequence || after.state !== 'explicit' || after.value !== targetValue) {
        markError(itemId, 'unverified'); return { status: 'unverified', saved: after }
      }
      saveOne(after)
      return { status: 'applied', saved: after }
    } catch {
      const status = sent ? 'unverified' : 'stale'
      markError(itemId, status)
      return { status }
    } finally { b.busy = false }
  }

  function isReady(itemId: string): boolean {
    const b = attached.get(itemId), item = stateByItem.get(itemId)
    if (!b || !item || !isLive(b) || item.error) return false
    for (const id of b.accessors.keys()) {
      if (!item.writable[id] || item.saved[id]?.state === 'unavailable') return false
    }
    return b.accessors.size > 0
  }

  function waitForReady(itemId: string, timeoutMs = 5_000): Promise<boolean> {
    if (disposed) return Promise.resolve(false)
    if (isReady(itemId)) return Promise.resolve(true)
    return new Promise(resolve => {
      let done = false
      const finish = (ok: boolean) => {
        if (done) return
        done = true
        clearTimeout(timer)
        listeners.delete(check)
        resolve(ok)
      }
      const check = () => { if (disposed) finish(false); else if (isReady(itemId)) finish(true) }
      const timer = setTimeout(() => finish(isReady(itemId)), timeoutMs)
      listeners.add(check)
      if (attached.has(itemId)) void readItem(itemId).then(check)
    })
  }

  return {
    attach, readItem, applyPreference, waitForReady,
    refreshAll: () => Promise.all([...attached.keys()].map(readItem)),
    clearError(itemId?: string) {
      let changed = false
      for (const [id, e] of stateByItem) {
        if ((!itemId || id === itemId) && e.error) {
          stateByItem.set(id, { ...(e.bindingEpoch !== undefined ? { bindingEpoch: e.bindingEpoch } : {}), saved: e.saved, writable: e.writable })
          changed = true
        }
      }
      if (changed) emit()
    },
    snapshot: () => cached,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    dispose() {
      disposed = true
      for (const b of attached.values()) { b.sequence++; for (const u of b.unsubscribes) try { u() } catch {} }
      attached.clear(); stateByItem.clear(); listeners.clear()
    },
  }
}
