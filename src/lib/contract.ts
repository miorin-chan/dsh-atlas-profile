/** Generic version 1 Atlas settings contract: pure types, strict parsing, and preference helpers. */

import { PLATFORMS, isPlatform, type Platform } from './platform.js'
import {
  ATLAS_PREFERENCE_CONTRACT_VERSION,
  sameSavedPreference,
  type AtlasPreferenceValue,
  type SavedPreference,
} from './preferences-bridge.js'
import { normalizeSurfaces, type SurfaceId } from './surfaces.js'

export const CONTRACT_VERSION = ATLAS_PREFERENCE_CONTRACT_VERSION
export const PROFILE_OWNER = '@miorin/dsh-atlas-profile'
export const MAX_DECLARATION_BYTES = 256 * 1024
export const MAX_SVG_BYTES = 256 * 1024
export const MAX_RASTER_BYTES = 1024 * 1024
export const PREF_TIMEOUT_MS = 10_000
export const ACTIVITY_HUB_SURFACE = '@miorin/dsh-activity-hub#surface'
export const ACTIVITY_HUB_INBOX = '@miorin/dsh-activity-hub#inbox'

export type LocalizedText = Record<string, string>
export type PreferenceScope = 'profile' | 'device'
export type PreferenceValue = AtlasPreferenceValue
export type SettingControl = 'switch' | 'choice' | 'detail'
export { type SavedPreference }

export interface PreferenceSpec { id: string; scope: PreferenceScope; values: PreferenceValue[] }
export interface OptionRef { item: string; option: string }
export interface SettingOption {
  id: string; label: string; target: Record<string, PreferenceValue>
  requires: OptionRef[]; conflicts: OptionRef[]
}
export interface GroupSpec { id: string; owner: string; title: string; order: number }
export interface CollectionSpec { id: string; owner: string; title: string; description?: string; group?: string }
export interface SettingScopes { enabled: boolean; profile: boolean; device: boolean }
/** What a package asks users to know before they turn it on: a change to familiar actions, or that it is still being tried out. */
export type Caution = { kind: 'impact'; text: string } | { kind: 'experimental' }
export interface ParsedLandmark { text: string; anchor?: string; when?: string }
export interface ParsedSettingItem {
  id: string; localId: string; owner: string; control: SettingControl; title: string
  /** Optional bundle row binding (`"."` for root row, `"./<localId>"` for subpath row). */
  row?: string
  description?: string; keywords: string[]; group?: string; image?: string
  /** DSH interface surfaces where this improvement appears; first is primary. Absent when undeclared. */
  surface?: SurfaceId[]
  /** Optional post-apply guidance text and stable UI anchor (`data-atlas-landmark`). */
  landmark?: ParsedLandmark
  /** Effective flags for this item (package flags merged with optional item flags). Absent when there are none. */
  cautions?: Caution[]
  /** The only devices or operating systems the item is made for. Absent means every device. */
  platforms?: Platform[]
  joins: string[]; options: SettingOption[]; preferences: PreferenceSpec[]; scopes: SettingScopes
}
export interface ParsedDeclaration {
  owner: string; preferences: PreferenceSpec[]; items: ParsedSettingItem[]
  problems: { id?: string; reason: string }[]
}
export interface PreferenceAccessor {
  read(): unknown
  write?(value: PreferenceValue): unknown
  subscribe?(notify: () => void): () => void
}

const PKG = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/
const ID = /^[a-z][a-z0-9-]*$/
const IMAGE_EXT = /\.(?:svg|png|webp)$/i

export const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
export const isPackageName = (v: unknown): v is string => typeof v === 'string' && v.length <= 214 && !v.includes('..') && PKG.test(v)
export const isLocalId = (v: unknown): v is string => typeof v === 'string' && ID.test(v)
export const isRowPath = (v: unknown): v is string =>
  v === '.' || (typeof v === 'string' && v.startsWith('./') && isLocalId(v.slice(2)))

export function rowModuleName(owner: string, row?: string): string {
  return !row || row === '.' ? owner : `${owner}/${row.slice(2)}`
}
export const isQualifiedId = (v: unknown): v is string => {
  if (typeof v !== 'string') return false
  const i = v.indexOf('#')
  return i > 0 && i === v.lastIndexOf('#') && isPackageName(v.slice(0, i)) && isLocalId(v.slice(i + 1))
}

export function splitQualifiedId(id: string): { owner: string; localId: string } {
  if (!isQualifiedId(id)) throw Error(`Invalid setting id: ${id}`)
  const i = id.indexOf('#')
  return { owner: id.slice(0, i), localId: id.slice(i + 1) }
}

export function isSafeRelativeAssetPath(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 240 || value.startsWith('/') || value.includes('\\') || !IMAGE_EXT.test(value)) {
    return false
  }
  return value.split('/').every(s => s.length > 0 && s !== '.' && s !== '..' && !/[\x00-\x1f]/.test(s))
}

export function validateSvgContent(text: string): void {
  if (!/<svg\b/i.test(text) || !/<\/svg\s*>/i.test(text)) throw Error('SVG must contain a root <svg> element')
  if (/<(?:script|foreignObject|iframe|object|embed|applet|link|meta)\b/i.test(text)) throw Error('SVG contains forbidden elements')
  if (/\son[a-z]+\s*=/i.test(text)) throw Error('SVG contains inline event handlers')
  if (/javascript\s*:/i.test(text)) throw Error('SVG contains javascript: URI')
  if (/(?:href|src)\s*=\s*["']\s*(?:https?:|\/\/|data:|file:)/i.test(text)) throw Error('SVG contains external references')
  if (/url\(\s*["']?\s*(?:https?:|\/\/|data:|file:)/i.test(text)) throw Error('SVG contains external url()')
  if (/@import\b/i.test(text)) throw Error('SVG contains @import')
}

export function checkAllowedKeys(v: unknown, path: string, required: readonly string[], optional: readonly string[] = []): Record<string, unknown> {
  if (!isPlainObject(v)) throw Error(`Expected object for ${path}`)
  const allowed = new Set([...required, ...optional])
  for (const k of Object.keys(v)) if (!allowed.has(k)) throw Error(`Unsupported ${path} field: ${k}`)
  for (const k of required) if (!Object.hasOwn(v, k)) throw Error(`Missing ${path} field: ${k}`)
  return v
}

export function pickText(value: unknown, locale: string, path = 'localized text'): string {
  if (!isPlainObject(value)) throw Error(`Missing ${path}`)
  const entries = Object.entries(value)
  if (!entries.length) throw Error(`Empty ${path}`)
  for (const [lang, raw] of entries) {
    if (!lang.trim() || typeof raw !== 'string' || !raw.trim()) throw Error(`Invalid ${path}.${lang}`)
  }
  const map = new Map<string, string>(entries as [string, string][])
  const label = map.get(locale) ?? map.get(locale.split('-')[0]) ?? map.get('en')
  if (!label) throw Error(`Missing English fallback for ${path}`)
  return label
}

function parseKeywords(value: unknown, path: string): string[] {
  if (!isPlainObject(value) || !Object.keys(value).length) throw Error(`Invalid ${path}`)
  const collected = new Set<string>()
  for (const [lang, raw] of Object.entries(value)) {
    if (!lang.trim() || !Array.isArray(raw) || !raw.length) throw Error(`Invalid ${path}.${lang}`)
    for (const term of raw) {
      if (typeof term !== 'string' || !term.trim()) throw Error(`Invalid term in ${path}.${lang}`)
      collected.add(term.trim())
    }
  }
  return [...collected]
}

function parsePreference(raw: unknown, index: number): PreferenceSpec {
  const pref = checkAllowedKeys(raw, `preferences[${index}]`, ['id', 'scope', 'values'])
  if (!isLocalId(pref.id) || pref.id === 'enabled') throw Error(`Invalid preference id: ${String(pref.id)}`)
  if (pref.scope !== 'profile' && pref.scope !== 'device') throw Error(`Invalid scope on preference ${pref.id}`)
  if (!Array.isArray(pref.values) || pref.values.length < 2) throw Error(`Preference ${pref.id} needs at least two values`)
  const seen = new Set<PreferenceValue>()
  for (const v of pref.values) {
    if ((typeof v !== 'boolean' && (typeof v !== 'string' || !v.trim())) || seen.has(v)) throw Error(`Invalid value on preference ${pref.id}`)
    seen.add(v)
  }
  return { id: pref.id, scope: pref.scope, values: [...seen] }
}

function parseRefs(raw: unknown, path: string, selfId: string): OptionRef[] {
  if (!Array.isArray(raw) || !raw.length) throw Error(`Expected non-empty array for ${path}`)
  const seen = new Set<string>(), refs: OptionRef[] = []
  for (const entry of raw) {
    const ref = checkAllowedKeys(entry, path, ['item', 'option'])
    if (!isQualifiedId(ref.item) || !isLocalId(ref.option) || ref.item === selfId) throw Error(`Invalid reference in ${path}`)
    const key = `${ref.item}/${ref.option}`
    if (seen.has(key)) throw Error(`Duplicate reference in ${path}: ${key}`)
    seen.add(key)
    refs.push({ item: ref.item, option: ref.option })
  }
  return refs
}

function parseOption(raw: unknown, itemId: string, control: 'switch' | 'choice', prefs: ReadonlyMap<string, PreferenceSpec>, locale: string): SettingOption {
  const opt = checkAllowedKeys(raw, `${itemId} option`, ['id', 'label', 'target'], ['requires', 'conflicts'])
  if (!isLocalId(opt.id)) throw Error(`Invalid option id on ${itemId}`)
  const label = pickText(opt.label, locale, `${itemId}.${opt.id}.label`)
  if (!isPlainObject(opt.target) || !Object.keys(opt.target).length) throw Error(`Invalid target on ${itemId}.${opt.id}`)
  const entries = Object.entries(opt.target)
  const target: Record<string, PreferenceValue> = {}
  if (control === 'switch') {
    if ((opt.id !== 'on' && opt.id !== 'off') || entries.length !== 1 || entries[0][0] !== 'enabled' || entries[0][1] !== (opt.id === 'on')) {
      throw Error(`Incompatible switch target on ${itemId}.${opt.id}`)
    }
    target.enabled = opt.id === 'on'
  } else {
    for (const [k, v] of entries) {
      if (k === 'enabled') {
        if (typeof v !== 'boolean') throw Error(`Invalid enabled target on ${itemId}.${opt.id}`)
        target.enabled = v
      } else {
        const spec = prefs.get(k)
        if (!spec || (typeof v !== 'string' && typeof v !== 'boolean') || !spec.values.includes(v)) {
          throw Error(`Invalid target ${k} on ${itemId}.${opt.id}`)
        }
        target[k] = v
      }
    }
  }
  const requires = opt.requires !== undefined ? parseRefs(opt.requires, `${itemId}.${opt.id}.requires`, itemId) : []
  const conflicts = opt.conflicts !== undefined ? parseRefs(opt.conflicts, `${itemId}.${opt.id}.conflicts`, itemId) : []
  const reqKeys = new Set(requires.map(r => `${r.item}/${r.option}`))
  if (conflicts.some(c => reqKeys.has(`${c.item}/${c.option}`))) throw Error(`Option ${itemId}.${opt.id} both requires and conflicts`)
  return { id: opt.id, label, target, requires, conflicts }
}

function parseSurface(raw: unknown, path: string): SurfaceId[] {
  if (!Array.isArray(raw) || !raw.length) throw Error(`Invalid ${path}`)
  const values: string[] = []
  for (const entry of raw) {
    if (typeof entry !== 'string' || !entry.trim()) throw Error(`Invalid ${path}`)
    values.push(entry.trim())
  }
  return normalizeSurfaces(values)
}

function parseLandmark(raw: unknown, path: string, locale: string): ParsedLandmark {
  const obj = checkAllowedKeys(raw, path, ['text'], ['anchor', 'when'])
  const text = pickText(obj.text, locale, `${path}.text`)
  const anchor = obj.anchor !== undefined ? (isLocalId(obj.anchor) ? obj.anchor : (() => { throw Error(`Invalid ${path}.anchor`) })()) : undefined
  const when = obj.when !== undefined ? pickText(obj.when, locale, `${path}.when`) : undefined
  return { text, ...(anchor ? { anchor } : {}), ...(when ? { when } : {}) }
}

function parseItem(
  raw: unknown,
  owner: string,
  prefs: ReadonlyMap<string, PreferenceSpec>,
  locale: string,
  pkgFlags: Pick<ParsedSettingItem, 'cautions' | 'platforms'> = {},
): ParsedSettingItem {
  if (!isPlainObject(raw)) throw Error('Item must be an object')
  const control = raw.control
  if (control !== 'switch' && control !== 'choice' && control !== 'detail') throw Error(`Unsupported control: ${String(control)}`)
  const optFields = ['description', 'keywords', 'group', 'image', 'surface', 'landmark', 'flags']
  const item = control === 'detail'
    ? checkAllowedKeys(raw, 'detail item', ['id', 'control', 'title'], optFields)
    : checkAllowedKeys(raw, `${control} item`, ['id', 'control', 'title', 'options'], control === 'switch' ? [...optFields, 'row', 'joins'] : [...optFields, 'row'])
  if (!isLocalId(item.id)) throw Error(`Invalid item id: ${String(item.id)}`)
  const id = `${owner}#${item.id}`
  const title = pickText(item.title, locale, `${id}.title`)
  const description = item.description !== undefined ? pickText(item.description, locale, `${id}.description`) : undefined
  const keywords = item.keywords !== undefined ? parseKeywords(item.keywords, `${id}.keywords`) : []
  const group = item.group !== undefined ? (isQualifiedId(item.group) ? item.group : (() => { throw Error(`Invalid group on ${id}`) })()) : undefined
  const image = item.image !== undefined ? (isSafeRelativeAssetPath(item.image) ? item.image : (() => { throw Error(`Unsafe image on ${id}`) })()) : undefined
  const surface = item.surface !== undefined ? parseSurface(item.surface, `${id}.surface`) : undefined
  const landmark = item.landmark !== undefined ? parseLandmark(item.landmark, `${id}.landmark`, locale) : undefined
  const mergedFlags = mergeFlags(pkgFlags, parseFlags(item.flags, locale, `${id}.flags`))
  if (control === 'detail') {
    return {
      id, localId: item.id, owner, control, title, ...(description ? { description } : {}), keywords, ...(group ? { group } : {}),
      ...(image ? { image } : {}), ...(surface ? { surface } : {}), ...(landmark ? { landmark } : {}), ...mergedFlags,
      joins: [], options: [], preferences: [], scopes: { enabled: false, profile: false, device: false },
    }
  }
  const row = item.row !== undefined ? (isRowPath(item.row) ? item.row : (() => { throw Error(`Invalid row on ${id}`) })()) : undefined
  const joins: string[] = []
  if (control === 'switch' && item.joins !== undefined) {
    if (!Array.isArray(item.joins) || !item.joins.length) throw Error(`Invalid joins on ${id}`)
    const seen = new Set<string>()
    for (const ref of item.joins) {
      if (!isQualifiedId(ref) || seen.has(ref)) throw Error(`Invalid joins ref on ${id}`)
      seen.add(ref); joins.push(ref)
    }
  }
  if (!Array.isArray(item.options)) throw Error(`Missing options on ${id}`)
  const options = item.options.map(o => parseOption(o, id, control, prefs, locale))
  const seenOpts = new Set(options.map(o => o.id))
  if (seenOpts.size !== options.length) throw Error(`Duplicate option on ${id}`)
  if (control === 'switch') {
    if (options.length !== 2 || !seenOpts.has('on') || !seenOpts.has('off')) throw Error(`Switch ${id} requires on and off`)
  } else {
    if (options.length < 2) throw Error(`Choice ${id} requires at least two options`)
    for (let i = 0; i < options.length; i++) {
      for (let j = i + 1; j < options.length; j++) {
        if (!Object.entries(options[i].target).some(([k, v]) => Object.hasOwn(options[j].target, k) && options[j].target[k] !== v)) {
          throw Error(`Ambiguous options ${options[i].id} and ${options[j].id} on ${id}`)
        }
      }
    }
  }
  const usedPrefs = new Set<string>()
  let enabled = false
  for (const opt of options) for (const k of Object.keys(opt.target)) k === 'enabled' ? (enabled = true) : usedPrefs.add(k)
  const preferences = [...usedPrefs].map(k => prefs.get(k)!)
  return {
    id, localId: item.id, owner, control, title, ...(row ? { row } : {}), ...(description ? { description } : {}), keywords, ...(group ? { group } : {}),
    ...(image ? { image } : {}), ...(surface ? { surface } : {}), ...(landmark ? { landmark } : {}), ...mergedFlags,
    joins, options, preferences,
    scopes: { enabled, profile: preferences.some(p => p.scope === 'profile'), device: preferences.some(p => p.scope === 'device') },
  }
}

/** Unique platforms in one fixed order, so their icons look the same everywhere. */
function parsePlatforms(raw: unknown, path = 'flags'): Platform[] {
  if (!Array.isArray(raw) || !raw.length || !raw.every(isPlatform)
    || raw.some((p, i) => i > 0 && PLATFORMS.indexOf(raw[i - 1]) >= PLATFORMS.indexOf(p))) throw Error(`Invalid ${path}.platforms`)
  return raw
}

export function parseFlags(raw: unknown, locale: string, path = 'flags'): Pick<ParsedSettingItem, 'cautions' | 'platforms'> {
  if (raw === undefined) return {}
  const flags = checkAllowedKeys(raw, path, [], ['workflowImpact', 'experimental', 'platforms'])
  if (flags.experimental !== undefined && flags.experimental !== true) throw Error(`Invalid ${path}.experimental`)
  const cautions: Caution[] = [
    ...(flags.workflowImpact !== undefined ? [{ kind: 'impact' as const, text: pickText(flags.workflowImpact, locale, `${path}.workflowImpact`) }] : []),
    ...(flags.experimental ? [{ kind: 'experimental' as const }] : []),
  ]
  return { ...(cautions.length ? { cautions } : {}), ...(flags.platforms !== undefined ? { platforms: parsePlatforms(flags.platforms, path) } : {}) }
}

function mergeFlags(
  pkg: Pick<ParsedSettingItem, 'cautions' | 'platforms'>,
  own: Pick<ParsedSettingItem, 'cautions' | 'platforms'>,
): Pick<ParsedSettingItem, 'cautions' | 'platforms'> {
  const impact = own.cautions?.find(c => c.kind === 'impact') ?? pkg.cautions?.find(c => c.kind === 'impact')
  const experimental = Boolean(own.cautions?.some(c => c.kind === 'experimental') || pkg.cautions?.some(c => c.kind === 'experimental'))
  const cautions: Caution[] = [...(impact ? [impact] : []), ...(experimental ? [{ kind: 'experimental' as const }] : [])]
  const platforms = own.platforms ?? pkg.platforms
  return { ...(cautions.length ? { cautions } : {}), ...(platforms ? { platforms } : {}) }
}

export function parseDeclaration(input: unknown, expectedOwner: string, locale = 'en', options: { strict?: boolean } = {}): ParsedDeclaration {
  const strict = options.strict ?? false
  const doc = checkAllowedKeys(input, 'settings', ['version', 'owner', 'items'], ['preferences', 'flags'])
  if (doc.version !== CONTRACT_VERSION) throw Error(`Unsupported settings version: ${String(doc.version)}`)
  if (!isPackageName(expectedOwner) || doc.owner !== expectedOwner) throw Error('Incompatible settings owner')
  // Without a reliable answer to what users should know first, the whole package stays out.
  const flags = parseFlags(doc.flags, locale)
  if (!Array.isArray(doc.items) || !doc.items.length) throw Error('Expected at least one setting item')

  const problems: { id?: string; reason: string }[] = []
  const prefsById = new Map<string, PreferenceSpec>()
  if (doc.preferences !== undefined) {
    if (!Array.isArray(doc.preferences)) {
      if (strict) throw Error('Expected preferences array')
      problems.push({ reason: 'Expected preferences array' })
    } else {
      const seen = new Set<string>()
      for (const [i, raw] of doc.preferences.entries()) {
        try {
          const pref = parsePreference(raw, i)
          if (seen.has(pref.id)) {
            if (strict) throw Error(`Duplicate preference id: ${pref.id}`)
            prefsById.delete(pref.id)
            problems.push({ id: pref.id, reason: `Duplicate preference id: ${pref.id}` })
          } else { seen.add(pref.id); prefsById.set(pref.id, pref) }
        } catch (err) {
          if (strict) throw err
          problems.push({ reason: err instanceof Error ? err.message : String(err) })
        }
      }
    }
  }

  const items: ParsedSettingItem[] = [], seenItems = new Set<string>(), dupes = new Set<string>()
  for (const raw of doc.items) {
    const rawId = isPlainObject(raw) && typeof raw.id === 'string' ? `${expectedOwner}#${raw.id}` : undefined
    try {
      const item = parseItem(raw, expectedOwner, prefsById, locale, flags)
      if (seenItems.has(item.id)) {
        if (strict) throw Error(`Duplicate item id: ${item.id}`)
        dupes.add(item.id); problems.push({ id: item.id, reason: `Duplicate item id: ${item.id}` })
      } else { seenItems.add(item.id); items.push(item) }
    } catch (err) {
      if (strict) throw err
      problems.push({ ...(rawId ? { id: rawId } : {}), reason: err instanceof Error ? err.message : String(err) })
    }
  }
  const uniqueItems = dupes.size ? items.filter(i => !dupes.has(i.id)) : items
  if (!uniqueItems.length && problems.length) throw Error(problems[0].reason)
  return { owner: expectedOwner, preferences: [...prefsById.values()], items: uniqueItems, problems }
}

// ---- Shared preference comparison, timeout, accessor & option-matching helpers ----

export const sameSaved = sameSavedPreference

export async function bounded<T>(result: T | Promise<T>, timeoutMs = PREF_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([result, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error('Preference timed out')), timeoutMs)
    })])
  } finally { clearTimeout(timer) }
}

export function preferenceAccessor(service: unknown, prefId: string): PreferenceAccessor | undefined {
  if (!isPlainObject(service) || service.version !== CONTRACT_VERSION || !Object.hasOwn(service, prefId)) return
  const raw = service[prefId]
  if (isPlainObject(raw) && typeof raw.read === 'function'
    && (!('write' in raw) || typeof raw.write === 'function')
    && (!('subscribe' in raw) || typeof raw.subscribe === 'function')) {
    return raw as unknown as PreferenceAccessor
  }
}

export async function readPreference(accessor: PreferenceAccessor | undefined, spec: PreferenceSpec): Promise<SavedPreference> {
  if (!accessor) return { state: 'unavailable', reason: spec.id }
  try {
    const raw = await bounded(accessor.read())
    if (isPlainObject(raw) && raw.state === 'inherited' && (!('value' in raw) || raw.value === undefined)) {
      return { state: 'inherited' }
    }
    if (isPlainObject(raw) && (raw.state === 'explicit' || raw.state === 'inherited')
      && (typeof raw.value === 'string' || typeof raw.value === 'boolean') && spec.values.includes(raw.value)) {
      return { state: raw.state, value: raw.value }
    }
  } catch { /* A failed read never authorizes a write. */ }
  return { state: 'unavailable', reason: spec.id }
}

export function targetMatches(
  target: Readonly<Record<string, PreferenceValue>>,
  active: boolean,
  saved: Readonly<Record<string, SavedPreference | undefined>>,
  requireExplicit = true,
): boolean {
  for (const [k, expected] of Object.entries(target)) {
    if (k === 'enabled') { if (active !== expected) return false; continue }
    const cur = saved[k]
    if (!cur || cur.state === 'unavailable' || (requireExplicit && cur.state !== 'explicit') || cur.value !== expected) return false
  }
  return true
}

export function findMatchingOption(
  item: Pick<ParsedSettingItem, 'options'>,
  active: boolean,
  saved: Readonly<Record<string, SavedPreference | undefined>>,
  requireExplicit = true,
): SettingOption | undefined {
  return item.options.find(opt => targetMatches(opt.target, active, saved, requireExplicit))
}
