/** Only the scenario slice of the Atlas request endpoint belongs to this client. */
export const ROUTE = '/api/dsh-atlas-requests'
export const SCENES = {
  focus: ['collapsed', 'quick', 'history', 'counts'],
  background: ['jobs', 'counts'],
} as const
export type Scene = keyof typeof SCENES
export type Leaf = typeof SCENES[Scene][number]
export type Owner = `scenario:${Scene}`
// Topics and individual choices affect the outcome but cannot be edited by a scenario.
export const topics = ['workspace', 'session', 'list', 'visual'] as const
type Requester = Owner | `topic:${typeof topics[number]}`
export type Change = { leaf: Leaf; owner: Owner; demand: 'run' | 'release'; revision: number }
export type Command = { action: 'preview'; changes: Change[] }
  | { action: 'apply'; changes: Change[]; installs: string[]; stops: Leaf[] }
export type Item = {
  leaf: Leaf
  packageName: string
  actual: 'absent' | 'running' | 'stopped'
  status: 'satisfied' | 'idle' | 'cleanup-candidate' | 'external-start' | 'external-stop' | 'removed'
    | 'source-changed' | 'conflict' | 'unverified' | 'install' | 'start' | 'stop'
  requests: Partial<Record<Requester, 'run'>> & { user?: 'run' | 'keep' }
  revisions: Partial<Record<Requester | 'user', number>>
}
export type Items = Record<Leaf, Item>
export type Failure = 'invalid' | 'stale' | 'confirmation' | 'failed' | 'restart-required' | 'unverified' | 'conflict' | 'read-only'
export type Result = { items: Items; error?: Failure; installs: string[]; undo?: Change[] }
export const scenarios = Object.keys(SCENES) as Scene[]
const leaves = [...new Set(Object.values(SCENES).flat())]

export function sceneOf(owner: Owner): Scene {
  return owner === 'scenario:focus' ? 'focus' : 'background'
}

export function selected(item: Item, scene: Scene, changes: Change[]) {
  const owner = `scenario:${scene}` as const
  const edit = changes.find(change => change.leaf === item.leaf && change.owner === owner)
  return (edit?.demand ?? item.requests[owner]) === 'run'
}

export function selection(items: Items, scene: Scene, changes: Change[]) {
  const values = SCENES[scene].map(leaf => selected(items[leaf], scene, changes))
  return values.every(Boolean) ? 'all' : values.some(Boolean) ? 'some' : 'none'
}

/** A repeated edit never rebases an existing request (including a restored request) on a newer revision. */
export function edit(items: Items, draft: Change[], scene: Scene, on: boolean, member?: Leaf): Change[] {
  const owner = `scenario:${scene}` as const
  const demand = on ? 'run' : 'release'
  const changes = draft.slice()
  for (const leaf of SCENES[scene]) {
    if (member && member !== leaf) continue
    const index = changes.findIndex(change => change.owner === owner && change.leaf === leaf)
    if (index !== -1) {
      if (changes[index].demand !== demand) changes.splice(index, 1)
    } else if ((items[leaf].requests[owner] === 'run') !== on) {
      changes.push({ leaf, owner, demand, revision: items[leaf].revisions[owner] ?? 0 })
    }
  }
  return changes
}

export function stale(items: Items, change: Change) {
  return (items[change.leaf].revisions[change.owner] ?? 0) !== change.revision
}

export function approved(plan: Result, changes: Change[]) {
  const touched = new Set(changes.map(change => change.leaf))
  const stops = [...touched].filter(leaf => plan.items[leaf].status === 'stop')
  return { action: 'apply', changes, installs: plan.installs, stops } satisfies Command
}

export function willRun(item: Item, changed: boolean) {
  if (!changed) return item.actual === 'running'
  if (item.status === 'install') return Object.values(item.requests).includes('run')
  if (item.status === 'start' || item.status === 'stop') return item.status === 'start'
  return item.actual === 'running'
}

function validUndo(value: Change) {
  return value && scenarios.some(scene => value.owner === `scenario:${scene}` && SCENES[scene].some(leaf => leaf === value.leaf))
    && (value.demand === 'run' || value.demand === 'release') && Number.isSafeInteger(value.revision) && value.revision >= 0
}

/** A missing manager, partial inventory or invalid undo cannot authorize any writes. */
export async function request(command?: Command, previous?: Items): Promise<Result> {
  const transport = (globalThis as { __DSH_TRANSPORT__?: Pick<typeof globalThis, 'fetch'> }).__DSH_TRANSPORT__ ?? globalThis
  const response = await transport.fetch(ROUTE, command ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(command),
  } : { cache: 'no-store' })
  const data: Omit<Result, 'items'> & { items: Item[] } = await response.json()
  if ((!response.ok && !data.error) || !Array.isArray(data.items)) throw new Error('Atlas unavailable')
  const undo = data.undo
  if (undo && (!Array.isArray(undo) || command?.action !== 'apply' || undo.some(change => !validUndo(change)
    || !command.changes.some(sent => sent.owner === change.owner && sent.leaf === change.leaf
      && sent.demand !== change.demand && sent.revision + 1 === change.revision)))) throw new Error('Invalid undo')
  if (data.error && !data.items.length && previous) return { items: previous, error: data.error, undo, installs: [] }
  const items = {} as Items
  for (const leaf of leaves) {
    const item = data.items.find(item => item.leaf === leaf)
    if (typeof item?.packageName !== 'string' || !item.requests || !item.revisions || !item.status
      || !['running', 'stopped', 'absent'].includes(item.actual)) throw new Error('Incomplete snapshot')
    for (const scene of scenarios) {
      const owner = `scenario:${scene}` as const
      const revision = item.revisions[owner] ?? 0
      if (!Number.isSafeInteger(revision) || revision < 0 || (item.requests[owner] !== undefined && item.requests[owner] !== 'run')) {
        throw new Error('Invalid scene request')
      }
    }
    items[leaf] = item
  }
  if (command?.action === 'preview' && !data.error && (!Array.isArray(data.installs)
    || !data.installs.every(name => command.changes.some(({ leaf }) => items[leaf].packageName === name)))) throw new Error('Invalid preview')
  return { items, error: data.error, undo: data.undo, installs: data.installs ?? [] }
}
