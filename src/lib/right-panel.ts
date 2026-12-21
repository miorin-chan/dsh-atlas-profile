import { constants } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'

export const owner = '@miorin/dsh-aggressive-sidebar'
export const setting = `${owner}#wide-layout`
export type Layout = ReturnType<typeof layout>
export type Mode = Extract<Layout, { enabled: true }>['mode']

function fields(value: unknown, path: string, ...allowed: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).length !== allowed.length || !allowed.every(key => Object.hasOwn(value, key))) {
    throw Error(`Invalid ${path} fields`)
  }
  return value as Record<string, unknown>
}

function one(value: unknown, path: string): unknown {
  if (!Array.isArray(value) || value.length !== 1) throw Error(`Expected one ${path}`)
  return value[0]
}

function text(value: unknown, locale: string): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Missing localized text')
  const labels = new Map<string, unknown>(Object.entries(value))
  const label = labels.get(locale) ?? labels.get(locale.split('-')[0]) ?? labels.get('en')
  if (typeof label !== 'string' || !label.trim()) throw Error('Invalid localized text')
  return label
}

// Bind each stable option to its meaning here. The writer accepts no raw target or storage path.
function layout(id: unknown, raw: unknown) {
  if (id === 'native') {
    const { enabled } = fields(raw, 'native target', 'enabled')
    if (enabled === false) return { id, enabled } as const
  } else {
    const { enabled, mode } = fields(raw, 'layout target', 'enabled', 'mode')
    if (enabled === true && id === 'keep-left' && mode === 'left-sidebar') return { id, enabled, mode } as const
    if (enabled === true && id === 'full' && mode === 'fullscreen') return { id, enabled, mode } as const
  }
  throw Error('Incompatible layout target')
}

export function parseLayout(input: unknown, locale: string) {
  const doc = fields(input, 'settings', 'version', 'owner', 'preferences', 'items')
  if (doc.version !== 1 || doc.owner !== owner) throw Error('Incompatible settings version or owner')
  const pref = fields(one(doc.preferences, 'preference'), 'preference', 'id', 'scope', 'values')
  const item = fields(one(doc.items, 'item'), 'item', 'id', 'control', 'title', 'options')
  if (item.id !== 'wide-layout' || item.control !== 'choice' || !Array.isArray(item.options)) throw Error('Missing wide-layout')
  const options = item.options.map(raw => {
    const { id, label, target } = fields(raw, 'option', 'id', 'label', 'target')
    return { ...layout(id, target), label: text(label, locale) }
  })
  if (options.length !== 3 || new Set(options.map(o => o.id)).size !== 3) throw Error('Expected three distinct layouts')
  const modes = options.flatMap(o => o.enabled ? [o.mode] : [])
  const values = pref.values
  if (pref.id !== 'mode' || pref.scope !== 'profile' || !Array.isArray(values) || values.length !== modes.length
    || !modes.every(mode => values.includes(mode))) throw Error('Invalid mode declaration')
  return { title: text(item.title, locale), options }
}

export async function readLayout(root: string, locale: string) {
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
    return parseLayout(JSON.parse(raw), locale)
  } finally { await file.close() }
}
