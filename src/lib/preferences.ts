import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'

const views = ['viewAll', 'viewAttention', 'viewCollapsed'] as const
export const PREF_OPTIONS = {
  wideMode: ['wideLeft', 'wideFull'],
  viewMode: views,
  hideList: ['offLabel', 'onLabel'],
  watchedView: views,
  clickCounts: ['countList', 'countQuick'],
} as const
export type PrefKey = keyof typeof PREF_OPTIONS
export type PrefValue = typeof PREF_OPTIONS[PrefKey][number]
export type Preferences = Partial<Record<PrefKey, PrefValue>> & { wideRevision?: number }
export type PrefChange = {
  key: PrefKey
  before: PrefValue
  after: PrefValue
  revision?: number
  unset?: true
}
type Client = Partial<Pick<Context, 'get'>>
type PrefResult = {
  prefs: Preferences
  undo: PrefChange[]
  failed: PrefChange[]
  error?: 'stale' | 'failed' | 'unverified'
}

const encoded = {
  wideLeft: 'left-sidebar', wideFull: 'fullscreen',
  viewAll: 'all', viewAttention: 'attention', viewCollapsed: 'collapsed',
  offLabel: 'false', onLabel: 'true', countList: 'false', countQuick: 'true',
} satisfies Record<PrefValue, string>

// The two browser plugins document separate v1 defaults. The two boolean keys use
// the same storage/event contract as @miorin/dsh-session-list/preferences.
const device = {
  viewMode: { key: 'dsh.session-list-toggle.default-view.v1', fallback: 'viewAttention' },
  hideList: { key: 'dsh.session-list-toggle.hide-list.v1', fallback: 'offLabel' },
  watchedView: { key: 'dsh.watched-sessions.default-view.v1', fallback: 'viewAll' },
  clickCounts: { key: 'dsh.collapsed-sidebar-status.use-switcher.v1', fallback: 'countList' },
} as const
type DeviceKey = keyof typeof device

function valid(key: PrefKey, value: unknown): value is PrefValue {
  return typeof key === 'string' && Object.hasOwn(PREF_OPTIONS, key) && PREF_OPTIONS[key].some(option => option === value)
}

function decode(key: PrefKey, raw: unknown) {
  return PREF_OPTIONS[key].find(option => encoded[option] === raw)
}

const sidebar = 'dsh-aggressive-sidebar'

function readSidebar(ctx: Client) {
  try {
    const forms = ctx.get?.('configForms')
    if (!forms) return
    // The shared mirror is already maintained by Settings. Never start a new
    // describe request to probe an inactive plugin or use a cached removed form.
    const mirror = forms.describe().getSnapshot()
    if (mirror.error || !mirror.view?.namespaces.some(row => row.ns === sidebar)) return
    const form = forms.get<{ mode: unknown }>(sidebar)
    const { status, writable, value, revision, user, base } = form.getSnapshot()
    const mode = decode('wideMode', value?.mode)
    if (status !== 'ready' || writable !== true || !mode || typeof form.mutate !== 'function'
      || revision === undefined || !Number.isSafeInteger(revision) || revision < 0) return
    const inherited = !(user && typeof user === 'object' && Object.hasOwn(user, 'mode'))
    const fallback = base && typeof base === 'object' && 'mode' in base ? decode('wideMode', base.mode) : undefined
    return { form, mode, revision, inherited, fallback }
  } catch {
    return undefined
  }
}

function readDevice(key: DeviceKey) {
  if (typeof window === 'undefined') return
  try {
    const storage = window.localStorage
    const raw = storage.getItem(device[key].key)
    const value = raw === null ? device[key].fallback : decode(key, raw)
    if (value && typeof storage.setItem === 'function') return { storage, raw, value }
  } catch {
    // The browser can deny access to storage, or to a single key.
  }
}

function snapshot(wide: ReturnType<typeof readSidebar>): Preferences {
  const prefs: Preferences = wide ? { wideMode: wide.mode, wideRevision: wide.revision } : {}
  for (const key of Object.keys(device) as DeviceKey[]) {
    const entry = readDevice(key)
    if (entry) prefs[key] = entry.value
  }
  return prefs
}

/** Missing keys have no safe editor in this scope. Re-check on every refresh. */
export async function loadPreferences(ctx: Client): Promise<Preferences> {
  return snapshot(readSidebar(ctx))
}

/** A repeated edit keeps its original comparison, including on a restore draft. */
export function editPreference(prefs: Preferences, draft: readonly PrefChange[], key: PrefKey, value: PrefValue): PrefChange[] {
  const changes = draft.slice()
  const index = changes.findIndex(change => change.key === key)
  const previous = changes[index]
  const before = previous?.before ?? prefs[key]
  if (!valid(key, before) || !valid(key, value) || previous?.after === value) return changes
  if (value === before) {
    if (previous) changes.splice(index, 1)
  } else if (previous) changes[index] = { ...previous, after: value }
  else if (key !== 'wideMode') changes.push({ key, before, after: value })
  else if (prefs.wideRevision !== undefined) changes.push({ key, before, after: value, revision: prefs.wideRevision })
  return changes
}

export function stalePreference(prefs: Preferences, change: PrefChange): boolean {
  return prefs[change.key] !== change.before || (change.key === 'wideMode' && prefs.wideRevision !== change.revision)
}

function validChange(change: PrefChange) {
  return change && valid(change.key, change.before) && valid(change.key, change.after) && change.before !== change.after
    && (change.key === 'wideMode'
      ? Number.isSafeInteger(change.revision) && (change.unset === undefined || change.unset === true)
      : change.revision === undefined && change.unset === undefined)
}

/** Check the whole draft before writing, then recheck each device key immediately
 * before writing. The settings service performs its own atomic revision check. */
export async function applyPreferences(ctx: Client, draft: readonly PrefChange[]): Promise<PrefResult> {
  const wide = readSidebar(ctx)
  const prefs = snapshot(wide)
  const changes = Array.from(draft, change => ({ ...change }))
  if (!changes.every(validChange) || new Set(changes.map(c => c.key)).size !== changes.length) {
    return { prefs, failed: changes, undo: [], error: 'failed' }
  }
  if (changes.some(change => stalePreference(prefs, change) || (change.unset && wide?.fallback !== change.after))) {
    return { prefs, failed: changes, undo: [], error: 'stale' }
  }

  const written = new Set<PrefKey>()
  let savedRevision: number | undefined
  let error: PrefResult['error']
  for (const { key, before, after, revision, unset } of changes) {
    try {
      if (key === 'wideMode') {
        const accepted = await wide?.form.mutate([unset ? { op: 'unset', path: ['mode'] }
          : { op: 'set', path: ['mode'], value: encoded[after] }], revision)
        if (accepted !== true) {
          error = readSidebar(ctx)?.revision !== revision ? 'stale' : 'failed'
          break
        }
        const saved = readSidebar(ctx)
        if (saved?.mode !== after || saved.revision === revision) {
          error = 'unverified'
          break
        }
        savedRevision = saved.revision
        written.add(key)
      } else {
        const current = readDevice(key)
        if (!current || current.value !== before) {
          error = 'stale'
          break
        }
        const { storage, raw } = current
        const storageKey = device[key].key
        storage.setItem(storageKey, encoded[after])
        if (readDevice(key)?.raw !== encoded[after]) {
          error = 'unverified'
          break
        }
        written.add(key)
        // Browser storage events are automatic in other windows only.
        window.dispatchEvent(new window.StorageEvent('storage', {
          key: storageKey, oldValue: raw, newValue: encoded[after], storageArea: storage, url: window.location.href,
        }))
      }
    } catch {
      error = written.has(key) || key === 'wideMode' ? 'unverified' : 'failed'
      break
    }
  }

  const actual = await loadPreferences(ctx)
  const undo: PrefChange[] = []
  const failed: PrefChange[] = []
  for (const change of changes) {
    const { key, before, after } = change
    if (!written.has(key) || actual[key] !== after || (key === 'wideMode' && actual.wideRevision !== savedRevision)) {
      failed.push(change)
      error ??= 'unverified'
      continue
    }
    const inverse: PrefChange = { key, before: after, after: before }
    if (key === 'wideMode') {
      inverse.revision = actual.wideRevision
      if (wide?.inherited && wide.fallback === before) inverse.unset = true
    }
    undo.push(inverse)
  }
  return { prefs: actual, undo, failed, error }
}
