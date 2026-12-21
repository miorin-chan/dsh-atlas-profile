import { constants } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { isDefaultView, viewOwner, viewSetting, type DefaultViewItem } from './default-view.js'

export function fields(value: unknown, path: string, ...allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).length !== allowed.length || !allowed.every(key => Object.hasOwn(value, key))) {
    throw Error(`Invalid ${path} fields`)
  }
  return value as Record<string, unknown>
}

export function one(value: unknown, path: string): unknown {
  if (!Array.isArray(value) || value.length !== 1) throw Error(`Expected one ${path}`)
  return value[0]
}

export function text(value: unknown, locale: string): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Missing localized text')
  const labels = new Map<string, unknown>(Object.entries(value))
  const label = labels.get(locale) ?? labels.get(locale.split('-')[0]) ?? labels.get('en')
  if (typeof label !== 'string' || !label.trim()) throw Error('Invalid localized text')
  return label
}

export const surface = '@miorin/dsh-activity-hub#surface'
export const inbox = '@miorin/dsh-activity-hub#inbox'

// Only the public hub switch is needed today. Never turn an arbitrary reference into a write.
function switchOption(raw: unknown, locale: string) {
  const linked = !!raw && typeof raw === 'object' && 'requires' in raw
  const option = fields(raw, 'option', 'id', 'label', 'target', ...(linked ? ['requires'] : []))
  const { enabled } = fields(option.target, 'switch target', 'enabled')
  const label = text(option.label, locale)
  if (option.id === 'off' && enabled === false && !linked) return { id: option.id, label, enabled } as const
  if (option.id !== 'on' || enabled !== true) throw Error('Incompatible switch target')
  if (linked) {
    const ref = fields(one(option.requires, 'requirement'), 'requirement', 'item', 'option')
    if (ref.item !== surface || ref.option !== 'on') throw Error('Unsupported requirement')
  }
  return { id: option.id, label, enabled, requires: linked ? surface : undefined } as const
}

function parseView(preferences: unknown, raw: unknown, locale: string): Omit<DefaultViewItem, 'state'> {
  const pref = fields(one(preferences, 'preference'), 'preference', 'id', 'scope', 'values')
  if (pref.id !== 'view' || pref.scope !== 'device' || !Array.isArray(pref.values)
    || pref.values.length !== 3 || !pref.values.every(isDefaultView) || new Set(pref.values).size !== 3) {
    throw Error('Invalid view preference')
  }
  const item = fields(raw, 'view item', 'id', 'control', 'title', 'options')
  if (item.id !== 'default-view' || item.control !== 'choice' || !Array.isArray(item.options)
    || item.options.length !== 3) throw Error('Invalid view item')
  const options = item.options.map(raw => {
    const { id, label, target } = fields(raw, 'view option', 'id', 'label', 'target')
    if (!isDefaultView(id) || fields(target, 'view target', 'view').view !== id) throw Error('Invalid view target')
    return { id, label: text(label, locale) }
  })
  if (new Set(options.map(o => o.id)).size !== 3) throw Error('Expected three distinct views')
  return { owner: viewOwner, id: viewSetting, title: text(item.title, locale), control: 'choice', scope: 'device', options }
}

export function parseSimple(input: unknown, owner: string, locale: string) {
  const list = owner === viewOwner
  const preferences = list && !!input && typeof input === 'object' && 'preferences' in input
  const doc = fields(input, 'settings', 'version', 'owner', 'items', ...(preferences ? ['preferences'] : []))
  if (doc.version !== 1 || doc.owner !== owner) throw Error('Incompatible settings version or owner')
  const items = list && Array.isArray(doc.items) ? doc.items : undefined
  const raw = one(items ? items.filter(i => i?.id === 'enabled') : doc.items, 'item')
  if (!raw || typeof raw !== 'object') throw Error('Invalid item')
  const detail = 'control' in raw && raw.control === 'detail'
  const joined = 'joins' in raw
  const item = fields(raw, 'item', 'id', 'control', 'title', ...(detail ? [] : joined ? ['options', 'joins'] : ['options']))
  if (typeof item.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(item.id)) throw Error('Invalid item id')
  const id = `${owner}#${item.id}`, title = text(item.title, locale)
  if (detail) return { id, title, control: 'detail' } as const
  if (item.control !== 'switch' || !Array.isArray(item.options)) throw Error('Expected switch')
  const options = item.options.map(o => switchOption(o, locale))
  const on = options.find(o => o.enabled)
  if (options.length !== 2 || !on || !options.some(o => !o.enabled)) throw Error('Expected on and off')
  if (on.requires && on.requires === id) throw Error('Circular requirement')
  if (joined && (one(item.joins, 'group') !== inbox || !on.requires)) throw Error('Invalid inbox member')
  let view: Omit<DefaultViewItem, 'state'> | undefined
  if (items?.length === 2) {
    try { view = parseView(doc.preferences, items.find(i => i !== raw), locale) }
    catch { /* An incompatible device preference must not disable the native switch. */ }
  }
  return { id, title, control: 'switch', options, requires: on.requires, group: joined ? inbox : undefined, view } as const
}

export async function readDeclaration(root: string): Promise<unknown> {
  const path = join(await realpath(root), 'atlas/settings.json')
  if (await realpath(path) !== path) throw Error('Linked settings path')
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const limit = 256 * 1024
    const info = await file.stat()
    const current = await stat(path)
    if (!info.isFile() || info.dev !== current.dev || info.ino !== current.ino || await realpath(path) !== path) {
      throw Error('Invalid settings file')
    }
    if (info.size > limit) throw Error('Oversized settings')
    const bytes = Buffer.alloc(info.size + 1)
    const { bytesRead } = await file.read(bytes)
    if (bytesRead !== info.size) throw Error('Incomplete or changed settings')
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, bytesRead))
    return JSON.parse(raw)
  } finally { await file.close() }
}
