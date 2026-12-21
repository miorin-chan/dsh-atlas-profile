import { useEffect, useState } from 'react'
import { viewOwner } from '../lib/default-view.js'

type Suggestion = { name: string, text: string }

// Optional Client service. Profile only uses local status and navigation.
interface Universe {
  refresh(): Promise<void>
  getSnapshot(): { members: { name: string, compatibility: string }[], error?: string } | undefined
  subscribe(listener: () => void): () => void
  open(name: string): void
  suggestions?(locale: string): readonly Suggestion[]
  openDiscovery?(name: string): void
}

function available(value: unknown): value is Universe {
  return !!value && typeof value === 'object'
    && 'refresh' in value && typeof value.refresh === 'function'
    && 'getSnapshot' in value && typeof value.getSnapshot === 'function'
    && 'subscribe' in value && typeof value.subscribe === 'function'
    && 'open' in value && typeof value.open === 'function'
}

function inventory(service: Universe) {
  try {
    const snapshot = service.getSnapshot()
    if (snapshot && !snapshot.error && Array.isArray(snapshot.members)) return snapshot.members
  } catch { /* The service may have disappeared. */ }
}

function incompatible(members: ReturnType<typeof inventory>) {
  const matches = members?.filter(member => member?.name === viewOwner)
  return matches?.length === 1 && matches[0].compatibility === 'incompatible'
}

function suggestions(service: Universe, locale: string) {
  const choices = new Map<string, string>()
  try {
    if (typeof service.openDiscovery !== 'function') return
    const items = service.suggestions?.(locale)
    if (!Array.isArray(items)) return
    for (const item of items) {
      if (typeof item?.name === 'string' && item.name.trim() && typeof item.text === 'string' && item.text.trim()) {
        choices.set(item.name, item.text)
      }
    }
  } catch { return }
  return choices
}

// Owned by Profile's Client instance. Closing Settings keeps only names, never stale labels or actions.
export function createSuggestionQueue() {
  let names: string[] = []
  const size = 3
  return {
    rotate() { names.push(...names.splice(0, size)) },
    read(choices?: Map<string, string>) {
      if (!choices) return { batch: [], more: false }
      names = names.filter(name => choices.has(name))
      const known = new Set(names)
      const added = [...choices.keys()].filter(name => !known.has(name))
      while (added.length) {
        const index = Math.floor(Math.random() * added.length)
        names.push(added[index])
        added[index] = added[added.length - 1]
        added.pop()
      }
      const batch = names.slice(0, size).map(name => ({ name, text: choices.get(name)! }))
      return { batch, more: names.length > size }
    },
  }
}

type UniverseActions = {
  service: Universe, locale: string, maintain?: () => boolean,
  batch: Suggestion[], shuffle?: () => void, open(name: string): boolean,
}

export function useUniverse(service: unknown, locale: string, queue: ReturnType<typeof createSuggestionQueue>,
  refreshView?: () => Promise<void>) {
  const [tools, setTools] = useState<UniverseActions>()
  useEffect(() => {
    setTools(undefined)
    if (!available(service)) return
    if (!refreshView && (typeof service.suggestions !== 'function' || typeof service.openDiscovery !== 'function')) return
    let live = true, warned = false
    const maintain = () => {
      if (!live || !incompatible(inventory(service))) return false
      try { service.open(viewOwner); return true } catch { return false }
    }
    const open = (name: string) => {
      if (!live || !inventory(service) || !suggestions(service, locale)?.has(name)) return false
      try {
        if (!service.openDiscovery) return false
        service.openDiscovery(name)
        return true
      } catch { return false }
    }
    const shuffle = () => {
      if (!live) return
      queue.rotate()
      read()
    }
    const read = () => {
      if (!live) return
      const members = inventory(service)
      const next = !!refreshView && incompatible(members)
      if (warned && !next) void refreshView?.()
      warned = next
      if (!members) return setTools(undefined)
      const { batch, more } = queue.read(suggestions(service, locale))
      setTools({ service, locale, maintain: next ? maintain : undefined, batch, shuffle: more ? shuffle : undefined, open })
    }
    let unsubscribe: (() => void) | undefined
    const start = async () => {
      try {
        // Do not display a cached warning before Universe has re-read the local inventory.
        await service.refresh()
        if (!live) return
        unsubscribe = service.subscribe(read)
        read()
      } catch { /* Settings remain usable without Universe. */ }
    }
    void start()
    return () => {
      live = false
      try { unsubscribe?.() } catch { /* Already detached. */ }
    }
  }, [service, locale, queue, refreshView])
  if (tools && tools.service === service && tools.locale === locale) return tools
}
