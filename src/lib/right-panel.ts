import { fields, one, text } from './declaration.js'

export const owner = '@miorin/dsh-aggressive-sidebar'
export const setting = `${owner}#wide-layout`
export type Layout = ReturnType<typeof layout>
export type Mode = Extract<Layout, { enabled: true }>['mode']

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
  return { id: setting, control: 'choice' as const, title: text(item.title, locale), options }
}
