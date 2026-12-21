import { edit, selected, type Change, type Items, type Leaf, type Source } from './scenes.js'

// A leaf has one home. Multiple source switches within it edit distinct saved requests.
export const directory = {
  findGroup: ['quick', 'history', 'archive', 'badge', 'workspaceLabel', 'views', 'watched', 'drafts', 'autoPin', 'afterArchive'],
  notifyGroup: ['approvals', 'questions', 'jobs', 'activity', 'counts', 'unread', 'sounds', 'whale'],
  inputGroup: ['mobileFocus', 'queue', 'nextActions', 'translate', 'quiet'],
  continueGroup: ['notes', 'caesura', 'mention', 'distill', 'rewind'],
  readGroup: ['preview', 'atelier', 'iceberg'],
  assistantGroup: ['preset', 'agentPreset', 'modelPresets', 'acp', 'byo'],
  voiceGroup: ['qwen', 'dictation', 'glossary', 'localModels'],
  layoutGroup: ['aggressive', 'collapsed', 'brand', 'hideAccount', 'skin', 'swipe', 'clearance'],
  pluginGroup: ['panel', 'entry', 'tabOrder', 'pluginSearch', 'audit'],
  miscGroup: ['clock', 'resonance', 'swap'],
} as const satisfies Record<string, readonly Leaf[]>
export type Group = keyof typeof directory
export const groupNames = Object.keys(directory) as Group[]

export const composites = {
  inbox: { source: 'habits', choices: ['approvals', 'questions', 'jobs'] },
  identity: { source: 'projects', choices: ['badge', 'workspaceLabel'] },
  files: { source: 'files', choices: ['preview', 'atelier'] },
} as const satisfies Record<string, { source: Source; choices: readonly Leaf[] }>
export type Composite = keyof typeof composites
export const compositeNames = Object.keys(composites) as Composite[]

export function chosen(items: Items, draft: Change[], key: Composite): Leaf[] {
  const { source, choices } = composites[key]
  return choices.filter(leaf => selected(items[leaf], source, draft))
}

export const hubUsers: readonly Leaf[] = [...composites.inbox.choices, 'whale']
export function choose(items: Items, draft: Change[], source: Source, leaf: Leaf, on: boolean) {
  const next = edit(items, draft, source, on, leaf)
  if (source === 'habits' && hubUsers.includes(leaf)) {
    // The shared surface belongs to this selection only. Background and topic owners are independent.
    return edit(items, next, 'habits', hubUsers.some(key => selected(items[key], 'habits', next)), 'activity')
  }
  if (on && source === 'focus' && leaf === 'history') return edit(items, next, 'focus', true, 'quick')
  if (on && source === 'background' && leaf === 'jobs') return edit(items, next, 'background', true, 'activity')
  return next
}

export function chooseSet(items: Items, draft: Change[], key: Composite, targets: readonly Leaf[]) {
  const { source, choices } = composites[key]
  return choices.reduce<Change[]>((next, leaf) => choose(items, next, source, leaf, targets.includes(leaf)), draft)
}
