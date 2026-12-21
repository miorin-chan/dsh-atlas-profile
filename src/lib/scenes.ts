/** Only the scenario slice of the Atlas request endpoint belongs to this client. */
export const ROUTE = '/api/dsh-atlas-requests'
export const ATLAS_REQUEST_PROTOCOL = 2
export const SCENES = {
  focus: ['quick', 'history', 'counts'],
  background: ['jobs', 'counts', 'activity'],
  projects: ['badge', 'workspaceLabel', 'views'],
  files: ['preview', 'atelier'],
} as const
export type Scene = keyof typeof SCENES
// Owners are stable across changes to the visible directory. A task can only edit its own requests.
export const members = { ...SCENES, focus: [...SCENES.focus, 'collapsed'], habits: [
  'drafts', 'notes', 'caesura', 'watched', 'sounds', 'queue', 'rewind', 'translate', 'agentPreset', 'nextActions',
  'preset', 'resonance', 'clock', 'quiet', 'swipe', 'clearance', 'brand', 'hideAccount', 'skin', 'autoPin', 'aggressive',
  'archive', 'afterArchive', 'approvals', 'questions', 'whale', 'unread', 'mobileFocus', 'mention', 'distill',
  'iceberg', 'modelPresets', 'acp', 'byo', 'qwen', 'dictation', 'glossary', 'localModels', 'panel', 'entry', 'tabOrder', 'pluginSearch', 'audit',
  'activity', 'jobs', 'quick',
] } as const
export type Source = keyof typeof members
export type Leaf = typeof members[Source][number] | 'swap'
// Bind each scenario member to the same independent package as the manager's catalog.
export const SCENE_PACKAGES = {
  collapsed: '@miorin/dsh-subtle-sidebar',
  quick: '@miorin/dsh-workspace-switcher',
  history: '@miorin/dsh-session-title-history',
  counts: '@miorin/dsh-collapsed-sidebar-status',
  jobs: '@miorin/dsh-background-jobs-sidebar',
  activity: '@miorin/dsh-activity-hub',
  badge: '@miorin/dsh-workspace-title-badge', workspaceLabel: '@miorin/dsh-session-workspace-label',
  views: '@miorin/dsh-session-list-toggle', preview: '@miorin/dsh-preview-file-navigation', atelier: '@miorin/dsh-repo-atelier',
  drafts: '@miorin/dsh-session-draft', notes: '@miorin/dsh-sideby-note', caesura: '@miorin/dsh-session-caesura',
  watched: '@miorin/dsh-watched-sessions', sounds: '@miorin/dsh-session-sounds', queue: '@miorin/dsh-composer-queue-indicator',
  rewind: '@miorin/dsh-session-rewind', translate: '@miorin/dsh-message-translate', agentPreset: '@miorin/dsh-agent-preset-switch',
  nextActions: '@miorin/dsh-next-actions', preset: '@miorin/dsh-workspace-default-preset', resonance: '@miorin/dsh-resonance',
  clock: '@miorin/dsh-peak-clock', quiet: '@miorin/dsh-quiet-context-menu', swipe: '@miorin/dsh-swipe-back',
  clearance: '@miorin/dsh-ios-top-clearance', brand: '@miorin/dsh-sidebar-brand', hideAccount: '@miorin/dsh-hide-signed-in-card',
  skin: '@miorin/dsh-claudelike-ui', autoPin: '@miorin/dsh-auto-pin-session', aggressive: '@miorin/dsh-aggressive-sidebar',
  archive: '@miorin/dsh-archived-session-viewer', afterArchive: '@miorin/dsh-workspace-after-archive',
  approvals: '@miorin/dsh-approval-inbox', questions: '@miorin/dsh-question-inbox', whale: '@miorin/dsh-whale-post',
  unread: '@miorin/dsh-session-unread', mobileFocus: '@miorin/dsh-mobile-composer-focus', mention: '@miorin/dsh-session-mention',
  distill: '@miorin/dsh-session-distill', iceberg: '@miorin/dsh-iceberg', modelPresets: '@miorin/dsh-model-presets',
  acp: '@miorin/dsh-acp-agents', byo: '@miorin/dsh-byo-service-hosts', qwen: '@miorin/dsh-qwen3-asr',
  dictation: '@miorin/dsh-dictation-refine', glossary: '@miorin/dsh-draft-glossary', localModels: '@miorin/dsh-local-instruct-models',
  panel: '@miorin/dsh-plugin-panel-toggle', entry: '@miorin/dsh-plugin-entry',
  tabOrder: '@miorin/dsh-plugin-tab-order', pluginSearch: '@miorin/dsh-plugin-search', audit: '@miorin/dsh-plugin-security-audit',
  swap: '@miorin/dsh-sidebar-shortcut-swap',
} satisfies Record<Leaf, string>
export type Owner = `scenario:${Source}`
// Topics and individual choices affect the outcome but cannot be edited by a scenario.
export const topics = ['workspace', 'session', 'list', 'continuity', 'visual', 'plugin', 'mobile', 'runtime', 'voice'] as const
type Requester = Owner | `topic:${typeof topics[number]}`
export type Change = { leaf: Leaf; owner: Owner; demand: 'run' | 'release'; revision: number }
export type Command = { action: 'preview'; changes: Change[] }
  | { action: 'apply'; changes: Change[]; installs: string[]; stops: Leaf[] }
const statuses = ['satisfied', 'idle', 'cleanup-candidate', 'external-start', 'external-stop', 'removed',
  'source-changed', 'conflict', 'unverified', 'install', 'start', 'stop'] as const
export type Item = {
  leaf: Leaf
  packageName: string
  actual: 'absent' | 'running' | 'stopped'
  needsVoiceInput?: true
  status: typeof statuses[number]
  requests: Partial<Record<Requester, 'run'>> & { user?: 'run' | 'keep' }
  revisions: Partial<Record<Requester | 'user', number>>
}
export type Items = Record<Leaf, Item>
export type Failure = 'invalid' | 'stale' | 'confirmation' | 'failed' | 'restart-required' | 'unverified' | 'conflict' | 'read-only' | 'voiceRequired'
export type Result = { items: Items; error?: Failure; installs: string[]; undo?: Change[] }
export const scenarios = Object.keys(SCENES) as Scene[]
export const sources = Object.keys(members) as Source[]
const leaves = Object.keys(SCENE_PACKAGES) as Leaf[]

export function sceneOf(owner: Owner): Source {
  return owner.slice('scenario:'.length) as Source
}

export function selected(item: Item, scene: Source, changes: Change[]) {
  const owner = `scenario:${scene}` as const
  const edit = changes.find(change => change.leaf === item.leaf && change.owner === owner)
  return (edit?.demand ?? item.requests[owner]) === 'run'
}

export function selection(items: Items, scene: Scene, changes: Change[]) {
  const values = SCENES[scene].map(leaf => selected(items[leaf], scene, changes))
  return values.every(Boolean) ? 'all' : values.some(Boolean) ? 'some' : 'none'
}

/** A repeated edit never rebases an existing request (including a restored request) on a newer revision. */
export function edit(items: Items, draft: Change[], scene: Source, on: boolean, member?: Leaf): Change[] {
  const owner = `scenario:${scene}` as const
  const demand = on ? 'run' : 'release'
  const changes = draft.slice()
  const targets = member === undefined ? (scene === 'habits' ? [] : SCENES[scene])
    : members[scene].filter(leaf => leaf === member)
  for (const leaf of targets) {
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

function validChange(value: Change) {
  return value && sources.some(scene => value.owner === `scenario:${scene}` && members[scene].some(leaf => leaf === value.leaf))
    && (value.demand === 'run' || value.demand === 'release') && Number.isSafeInteger(value.revision) && value.revision >= 0
}

function uniqueSubset<T>(values: T[], allowed: Set<T>) {
  return Array.isArray(values) && new Set(values).size === values.length && values.every(value => allowed.has(value))
}

/** A missing manager, partial inventory or invalid undo cannot authorize any writes. */
export async function request(command?: Command, previous?: Items): Promise<Result> {
  if (command && !command.changes.every(validChange)) throw new Error('Invalid scene change')
  if (command?.action === 'apply') {
    const touched = command.changes.map(change => change.leaf)
    if (!uniqueSubset(command.installs, new Set(touched.map(leaf => SCENE_PACKAGES[leaf])))
      || !uniqueSubset(command.stops, new Set(touched))) throw new Error('Invalid scene approval')
  }
  const bridge = (globalThis as { __DSH_TRANSPORT__?: Partial<Pick<typeof globalThis, 'fetch'>> }).__DSH_TRANSPORT__
  const transport = bridge?.fetch?.bind(bridge) ?? globalThis.fetch.bind(globalThis)
  const response = await transport(ROUTE, command ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...command, protocol: ATLAS_REQUEST_PROTOCOL }),
  } : { cache: 'no-store' })
  const data: Omit<Result, 'items'> & { protocol: unknown; items: Item[] } = await response.json()
  if (data?.protocol !== ATLAS_REQUEST_PROTOCOL) throw new Error('Invalid Atlas protocol')
  if ((!response.ok && !data.error) || !Array.isArray(data.items)) throw new Error('Atlas unavailable')
  const undo = data.undo
  if (undo !== undefined && (!Array.isArray(undo) || command?.action !== 'apply' || undo.some(change => !validChange(change)
    || !command.changes.some(sent => sent.owner === change.owner && sent.leaf === change.leaf
      && sent.demand !== change.demand && sent.revision + 1 === change.revision)))) throw new Error('Invalid undo')
  if (data.error && !data.items.length && previous) return { items: previous, error: data.error, undo, installs: [] }
  const items = {} as Items
  for (const leaf of leaves) {
    const matches = data.items.filter(item => item?.leaf === leaf || item?.packageName === SCENE_PACKAGES[leaf])
    const item = matches[0]
    if (matches.length !== 1 || item.leaf !== leaf || item.packageName !== SCENE_PACKAGES[leaf]
      || !item.requests || typeof item.requests !== 'object' || Array.isArray(item.requests)
      || !item.revisions || typeof item.revisions !== 'object' || Array.isArray(item.revisions) || !statuses.includes(item.status)
      || !['running', 'stopped', 'absent'].includes(item.actual)) throw new Error('Incomplete snapshot')
    for (const scene of sources) {
      const owner = `scenario:${scene}` as const
      const revision = item.revisions[owner]
      if ((revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0))
        || (item.requests[owner] !== undefined && item.requests[owner] !== 'run')
        || ((revision !== undefined || item.requests[owner] !== undefined) && !members[scene].some(member => member === leaf))) {
        throw new Error('Invalid scene request')
      }
    }
    items[leaf] = item
  }
  if (command?.action === 'preview' && !data.error) {
    const expected = new Set(command.changes.filter(({ leaf }) => items[leaf].status === 'install')
      .map(({ leaf }) => SCENE_PACKAGES[leaf]))
    if (!uniqueSubset(data.installs, expected) || data.installs.length !== expected.size) throw new Error('Invalid preview')
  }
  return { items, error: data.error, undo: data.undo, installs: data.installs ?? [] }
}
