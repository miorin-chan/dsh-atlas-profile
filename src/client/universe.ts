import { useEffect, useState } from 'react'
import { viewOwner } from '../lib/default-view.js'

// Optional Client service. Profile only uses local status and navigation.
interface Universe {
  refresh(): Promise<void>
  getSnapshot(): { members: { name: string, compatibility: string }[], error?: string } | undefined
  subscribe(listener: () => void): () => void
  open(name: string): void
}

function available(value: unknown): value is Universe {
  return !!value && typeof value === 'object'
    && 'refresh' in value && typeof value.refresh === 'function'
    && 'getSnapshot' in value && typeof value.getSnapshot === 'function'
    && 'subscribe' in value && typeof value.subscribe === 'function'
    && 'open' in value && typeof value.open === 'function'
}

function incompatible(service: Universe) {
  try {
    const snapshot = service.getSnapshot()
    if (!snapshot || snapshot.error || !Array.isArray(snapshot.members)) return false
    const matches = snapshot.members.filter(member => member?.name === viewOwner)
    return matches.length === 1 && matches[0].compatibility === 'incompatible'
  } catch { return false }
}

export function useViewMaintenance(service: unknown, refreshView: () => Promise<void>) {
  const [problem, setProblem] = useState<Universe>()
  useEffect(() => {
    setProblem(undefined)
    if (!available(service)) return
    let live = true, warned = false
    const read = () => {
      if (!live) return
      const next = incompatible(service)
      if (warned && !next) void refreshView()
      warned = next
      setProblem(next ? service : undefined)
    }
    let unsubscribe: (() => void) | undefined
    const start = async () => {
      try {
        // Do not display a cached warning before Universe has re-read the local inventory.
        await service.refresh()
        if (!live) return
        unsubscribe = service.subscribe(read)
        read()
      } catch { /* The device editor remains usable without Universe. */ }
    }
    void start()
    return () => {
      live = false
      try { unsubscribe?.() } catch { /* Already detached. */ }
    }
  }, [service, refreshView])
  if (!problem || problem !== service) return
  return () => {
    if (!incompatible(problem)) return false
    try { problem.open(viewOwner); return true } catch { return false }
  }
}
