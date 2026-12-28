import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { PlannedInstall } from '../lib/planner.js'

type Suggestion = { name: string; text: string }

// Optional Client service. Profile uses local status, workflow notices and navigation.
interface Universe {
  refresh(): Promise<void>
  getSnapshot(): { members: { name: string; compatibility: string }[]; error?: string } | undefined
  subscribe(listener: () => void): () => void
  open(name: string): void
  workflowBadge?(name: string, title: string): ReactNode
  suggestions?(locale: string): readonly Suggestion[]
  openDiscovery?(name: string): void
  openHome?(): void
  embeds?(close: () => void): boolean
  unfold?(name: string): boolean
  linked?(): boolean
  follow?(show: Follow): () => void
  locate?(entry: string, owners: readonly string[]): void
}
/** Show the entry of a package that comes up on this turn, and tell which of them it is. */
type Follow = (owner: string, turn: number) => { title: string; index: number; total: number } | undefined
type Linkable = Universe & Required<Pick<Universe, 'linked' | 'follow' | 'locate'>>

function available(value: unknown): value is Universe {
  return !!value && typeof value === 'object'
    && 'refresh' in value && typeof value.refresh === 'function'
    && 'getSnapshot' in value && typeof value.getSnapshot === 'function'
    && 'subscribe' in value && typeof value.subscribe === 'function'
    && 'open' in value && typeof value.open === 'function'
}

export type WorkflowBadge = (pkg: PlannedInstall) => ReactNode

/** The local notice is useful even when Universe cannot read the current inventory. */
export function workflowBadge(service: unknown): WorkflowBadge | undefined {
  if (!available(service) || typeof service.workflowBadge !== 'function') return
  return ({ owner, title }) => {
    try { return service.workflowBadge?.(owner, title) } catch { return null }
  }
}

/**
 * Where the heading link leads while Universe is running. Only the `close` a settings page receives tells
 * its surroundings apart, so Universe recognizes the one it handed out itself.
 */
export function universeLink(service: unknown, close: () => void): {
  inside: boolean; open: () => void
  /** Show the settings of a package in the list of plugins. Tells whether Universe does. */
  unfold?: (owner: string) => boolean
} | undefined {
  if (!available(service) || typeof service.openHome !== 'function') return
  try {
    const inside = service.embeds?.(close) === true
    return { inside, open: () => service.openHome?.(), ...inside && typeof service.unfold === 'function' && {
      unfold(owner: string) {
        try { return service.unfold?.(owner) === true } catch { return false }
      },
    } }
  } catch { /* Settings remain usable without Universe. */ }
}

function linkable(service: unknown): service is Linkable {
  return available(service) && [service.linked, service.follow, service.locate].every(method => typeof method === 'function')
}

/**
 * Two-way locating with the plugin list. Only the copy of this page inside Universe takes part.
 * `show` answers a click in the list. While the mode is on, the returned function sends a click on this page there.
 */
export function useLink(service: unknown, close: () => void, show: Follow): Linkable['locate'] | undefined {
  const side = linkable(service) && universeLink(service, close)?.inside ? service : undefined
  const answer = useRef(show)
  useLayoutEffect(() => { answer.current = show })
  useEffect(() => side?.follow((owner, turn) => answer.current(owner, turn)), [side])
  const subscribe = useCallback((notify: () => void) => side?.subscribe(notify) ?? (() => {}), [side])
  const linked = useSyncExternalStore(subscribe, () => side?.linked() === true)
  return linked ? (entry, owners) => side?.locate(entry, owners) : undefined
}

function inventory(service: Universe) {
  try {
    const snapshot = service.getSnapshot()
    if (snapshot && !snapshot.error && Array.isArray(snapshot.members)) return snapshot.members
  } catch { /* The service may have disappeared. */ }
}

function incompatibleSet(members: ReturnType<typeof inventory>): ReadonlySet<string> {
  const counts = new Map<string, number>()
  const flagged = new Set<string>()
  for (const member of members ?? []) {
    if (typeof member?.name !== 'string') continue
    counts.set(member.name, (counts.get(member.name) ?? 0) + 1)
    if (member.compatibility === 'incompatible') flagged.add(member.name)
  }
  const unique = new Set<string>()
  for (const name of flagged) {
    if (counts.get(name) === 1) unique.add(name)
  }
  return unique
}

function suggestions(service: Universe, locale: string, accept: (name: string) => boolean) {
  const choices = new Map<string, string>()
  try {
    if (typeof service.openDiscovery !== 'function') return
    const items = service.suggestions?.(locale)
    if (!Array.isArray(items)) return
    for (const item of items) {
      if (typeof item?.name === 'string' && item.name.trim() && typeof item.text === 'string' && item.text.trim() && accept(item.name)) {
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

export interface UniverseActions {
  service: Universe
  locale: string
  incompatible: ReadonlySet<string>
  maintain(owner: string): boolean
  batch: Suggestion[]
  shuffle?: () => void
  offers(name: string): boolean
  open(name: string): boolean
}

export function useUniverse(
  service: unknown,
  locale: string,
  queue: ReturnType<typeof createSuggestionQueue>,
  refreshView?: () => Promise<void>,
  /** Leaves out suggestions for other devices, and those that users should read about first. */
  accept: (name: string) => boolean = () => true,
): UniverseActions | undefined {
  const [tools, setTools] = useState<UniverseActions>()
  useEffect(() => {
    setTools(undefined)
    if (!available(service)) return
    let live = true
    let warnedKey = ''
    const maintain = (owner: string) => {
      if (!live || !incompatibleSet(inventory(service)).has(owner)) return false
      try { service.open(owner); return true } catch { return false }
    }
    const offers = (name: string) => Boolean(live && inventory(service) && suggestions(service, locale, accept)?.has(name))
    const open = (name: string) => {
      if (!offers(name)) return false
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
      const incompatible = incompatibleSet(members)
      const nextKey = [...incompatible].sort().join(',')
      if (warnedKey && nextKey !== warnedKey && incompatible.size < warnedKey.split(',').filter(Boolean).length) {
        void refreshView?.()
      }
      warnedKey = nextKey
      if (!members) return setTools(undefined)
      const { batch, more } = queue.read(suggestions(service, locale, accept))
      setTools({ service, locale, incompatible, maintain, batch, shuffle: more ? shuffle : undefined, offers, open })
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
  }, [service, locale, queue, refreshView, accept])
  if (tools && tools.service === service && tools.locale === locale) return tools
}
