import { AGGRESSIVE_SIDEBAR_ENTRY_ID, type MemberId, type RightSidebarChoice } from './catalog.js'
import type { ProfileSnapshot } from './planner.js'

/** Each setting has one owner, even when it appears in several tasks. */
export const MEMBERS = {
  collapsed: 'dsh-subtle-sidebar', quick: 'workspace-switcher', history: 'dsh-session-title-history',
  counts: 'dsh-collapsed-sidebar-status', filter: 'dsh-session-list-toggle', draft: 'dsh-session-draft',
  subtitle: 'dsh-session-workspace-label', watched: 'dsh-watched-sessions', tree: 'dsh-preview-file-navigation',
  jobs: 'dsh-background-jobs-sidebar', badge: 'workspace-title-badge', defaultPreset: 'workspace-default-preset',
  sounds: 'dsh-session-sounds', queue: 'dsh-composer-queue-indicator', autoPin: 'dsh-auto-pin-session',
  next: 'dsh-next-actions', caesura: 'dsh-session-caesura', rewind: 'dsh-session-rewind',
  preset: 'dsh-preset-switch', translate: 'dsh-message-translate', note: 'dsh-sideby-note',
  vcs: 'dsh-vcs-panel', resonance: 'dsh-resonance', skin: 'dsh-claudelike-ui',
  brand: 'dsh-sidebar-brand', account: 'dsh-hide-signed-in-card', clock: 'dsh-peak-clock',
  context: 'dsh-quiet-context-menu', swipe: 'dsh-swipe-back', inset: 'dsh-ios-top-clearance',
} as const satisfies Record<string, MemberId>
export type Feature = keyof typeof MEMBERS
export type LocalSetting = 'hide' | 'countSearch'
export type DevicePreferences = Record<LocalSetting, boolean>
export type Settings = Record<Feature, boolean> & DevicePreferences & { right: RightSidebarChoice }
export type Setting = keyof Settings
export type Patch = Partial<Settings>
export const RIGHT = { split: 'split', 'left-sidebar': 'wide', fullscreen: 'full' } as const
export const MODES = Object.keys(RIGHT) as RightSidebarChoice[]

export function readSettings(snapshot: ProfileSnapshot, device: DevicePreferences): Settings {
  const features = Object.fromEntries(Object.entries(MEMBERS).map(([key, id]) => [key, snapshot.rows.get(id)?.enabled === true]))
  return { ...features as Record<Feature, boolean>, ...device, right: snapshot.rightSidebar }
}

export const NAVIGATION = {
  browse: { collapsed: false, quick: false },
  both: { collapsed: false, quick: true },
  compact: { collapsed: true, quick: true, history: true, counts: true },
} as const satisfies Record<string, Patch>
export const LIST = {
  original: { filter: false, draft: false, subtitle: false, hide: false },
  details: { filter: false, draft: true, subtitle: true, hide: false },
  attention: { filter: true, draft: true, hide: false },
  favorites: { filter: true, watched: true, hide: true },
} as const satisfies Record<string, Patch>

export const SCENES = {
  focus: NAVIGATION.compact,
  projects: { quick: true, history: true, badge: true, subtitle: true, filter: true, hide: false },
  files: { tree: true, right: 'left-sidebar' },
  background: { jobs: true, counts: true },
} as const satisfies Record<string, Patch>
export type Scene = keyof typeof SCENES
export const GROUPS = [
  { id: 'progress', action: 'track', patch: SCENES.background, items: ['jobs', 'counts', 'sounds', 'autoPin'] },
  { id: 'review', action: 'inspect', patch: { tree: true, vcs: true }, items: ['tree', 'vcs', 'badge', 'defaultPreset'] },
  { id: 'resume', action: 'pickUp', patch: { draft: true, note: true }, items: ['draft', 'note', 'caesura', 'history'] },
  { id: 'conversation', action: 'revise', patch: { rewind: true, history: true }, items: ['rewind', 'translate', 'queue', 'preset', 'next'] },
  { id: 'appearance', action: 'quiet', patch: { brand: true, account: true }, items: ['skin', 'brand', 'account', 'clock', 'context'] },
  { id: 'extras', items: ['resonance', 'swipe', 'inset'] },
] as const satisfies readonly { id: string; action?: string; patch?: Patch; items: readonly Feature[] }[]

export function keys<T extends object>(value: T) {
  return Object.keys(value) as (keyof T)[]
}
export function matches(settings: Settings, patch: Patch) {
  return keys(patch).every(key => settings[key] === patch[key])
}
export function difference(base: Settings, patch: Patch): Patch {
  return Object.fromEntries(keys(patch).filter(key => base[key] !== patch[key]).map(key => [key, patch[key]]))
}
export function restore(base: Settings, patch: Patch): Patch {
  return Object.fromEntries(keys(patch).map(key => [key, base[key]]))
}

export interface Draft {
  readonly scenes: readonly Scene[]
  readonly edits: Patch
}
export const EMPTY: Draft = { scenes: [], edits: {} }

// Keep contributions separate so removing one scene leaves the others (including shared counts) intact.
export function compose(base: Settings, draft: Draft): Settings {
  const combined = draft.scenes.reduce<Settings>((value, id) => ({ ...value, ...SCENES[id] }), base)
  return { ...combined, ...draft.edits }
}

/** Removing a dependency also drops its pending device edit. Undo can still restore dormant preferences. */
export function reviewDraft(base: Settings, draft: Draft): Draft {
  const next = compose(base, draft)
  const edits = { ...draft.edits }
  if (!next.filter && next.hide && !base.hide) delete edits.hide
  if ((!next.quick || !next.counts) && next.countSearch && !base.countSearch) delete edits.countSearch
  return { ...draft, edits }
}
export function toggleScene(draft: Draft, id: Scene): Draft {
  if (draft.scenes.includes(id)) return { ...draft, scenes: draft.scenes.filter(item => item !== id) }
  const edits = { ...draft.edits }
  for (const key of keys(SCENES[id])) delete edits[key]
  return { scenes: [...draft.scenes, id], edits }
}

export function targets(changes: Patch) {
  const rows = new Map<string, boolean>()
  for (const key of keys(MEMBERS)) {
    const enabled = changes[key]
    if (enabled !== undefined) rows.set(MEMBERS[key], enabled)
  }
  if (changes.right !== undefined) rows.set(AGGRESSIVE_SIDEBAR_ENTRY_ID, changes.right !== 'split')
  return { rows, mode: changes.right === 'split' ? undefined : changes.right }
}
