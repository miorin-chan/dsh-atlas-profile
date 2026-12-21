export const viewOwner = '@miorin/dsh-session-list-toggle'
export const viewSetting = `${viewOwner}#default-view`
export const viewRoute = '/api/dsh-atlas-default-view'

export type DefaultView = 'all' | 'collapsed' | 'attention'

export function isDefaultView(value: unknown): value is DefaultView {
  return value === 'all' || value === 'collapsed' || value === 'attention'
}

export type DefaultViewItem = {
  owner: typeof viewOwner, id: typeof viewSetting, title: string, control: 'choice', scope: 'device',
  state: 'unselected' | 'disabled' | 'active', options: { id: DefaultView, label: string }[],
}

export type ViewResponse = { version: 1, item: DefaultViewItem | null } | { version: 1, managed: true }

function record(value: unknown, ...keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== keys.length
    || keys.some(key => !Object.hasOwn(value, key))) throw Error('Invalid default view fields')
  return value as Record<string, unknown>
}

export function parseViewResponse(input: unknown): ViewResponse {
  const managed = !!input && typeof input === 'object' && 'managed' in input
  const reply = record(input, 'version', managed ? 'managed' : 'item')
  if (reply.version !== 1) throw Error('Unsupported default view version')
  if (managed) {
    if (reply.managed !== true) throw Error('Invalid managed profile')
    return { version: 1, managed: true }
  }
  if (reply.item === null) return { version: 1, item: null }
  const { owner, id, title, control, scope, state, options } = record(reply.item,
    'owner', 'id', 'title', 'control', 'scope', 'state', 'options')
  if (owner !== viewOwner || id !== viewSetting || typeof title !== 'string' || !title.trim()
    || control !== 'choice' || scope !== 'device' || !Array.isArray(options) || options.length !== 3
    || (state !== 'unselected' && state !== 'disabled' && state !== 'active')) throw Error('Invalid default view item')
  const choices = options.map(raw => {
    const { id, label } = record(raw, 'id', 'label')
    if (!isDefaultView(id) || typeof label !== 'string' || !label.trim()) throw Error('Invalid default view option')
    return { id, label }
  })
  if (new Set(choices.map(o => o.id)).size !== 3) throw Error('Expected three distinct views')
  return { version: 1, item: { owner, id, title, control, scope, state, options: choices } }
}
