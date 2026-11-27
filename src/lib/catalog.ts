/** Canonical Atlas catalog, experience profiles, and high-level control definitions. */

export const PACKAGE = '@miorin/dsh-atlas-profile'
export const ENTRY_ID = 'dsh-atlas-profile'
export const SECTION_ID = 'atlas-profile'
export const SECTION_ORDER = 5
export const ATLAS_MANAGER_PACKAGE = '@miorin/dsh-atlas-atlas'
export const AGGRESSIVE_SIDEBAR_ENTRY_ID = 'dsh-aggressive-sidebar'
export const NPM_REGISTRY = 'https://registry.npmjs.org/'

export const ATLAS_BUNDLES = {
  workspace: '@miorin/dsh-atlas-workspace',
  session: '@miorin/dsh-atlas-session',
  list: '@miorin/dsh-atlas-list',
  continuity: '@miorin/dsh-atlas-continuity',
  visual: '@miorin/dsh-atlas-visual',
  plugin: '@miorin/dsh-atlas-plugin',
  mobile: '@miorin/dsh-atlas-mobile',
} as const

export type AtlasTopic = keyof typeof ATLAS_BUNDLES
export const ATLAS_TOPICS = Object.keys(ATLAS_BUNDLES) as readonly AtlasTopic[]

export interface AtlasMemberSpec {
  readonly rowId: string
  readonly packageName: string
  readonly topic: AtlasTopic
  readonly defaultInBundle: boolean
}

export const ATLAS_MEMBERS: readonly AtlasMemberSpec[] = [
  // Workspace Atlas
  { rowId: 'workspace-switcher', packageName: '@miorin/dsh-workspace-switcher', topic: 'workspace', defaultInBundle: true },
  { rowId: 'dsh-preview-file-navigation', packageName: '@miorin/dsh-preview-file-navigation', topic: 'workspace', defaultInBundle: true },
  { rowId: 'workspace-title-badge', packageName: '@miorin/dsh-workspace-title-badge', topic: 'workspace', defaultInBundle: true },
  { rowId: 'workspace-default-preset', packageName: '@miorin/dsh-workspace-default-preset', topic: 'workspace', defaultInBundle: true },

  // Session Atlas
  { rowId: 'dsh-next-actions', packageName: '@miorin/dsh-next-actions', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-session-caesura', packageName: '@miorin/dsh-session-caesura', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-preset-switch', packageName: '@miorin/dsh-preset-switch', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-session-sounds', packageName: '@miorin/dsh-session-sounds', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-session-title-history', packageName: '@miorin/dsh-session-title-history', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-session-rewind', packageName: '@miorin/dsh-session-rewind', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-message-translate', packageName: '@miorin/dsh-message-translate', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-composer-queue-indicator', packageName: '@miorin/dsh-composer-queue-indicator', topic: 'session', defaultInBundle: true },
  { rowId: 'dsh-auto-pin-session', packageName: '@miorin/dsh-auto-pin-session', topic: 'session', defaultInBundle: true },

  // List Atlas
  { rowId: 'dsh-session-list-toggle', packageName: '@miorin/dsh-session-list-toggle', topic: 'list', defaultInBundle: true },
  { rowId: 'dsh-session-draft', packageName: '@miorin/dsh-session-draft', topic: 'list', defaultInBundle: true },
  { rowId: 'dsh-watched-sessions', packageName: '@miorin/dsh-watched-sessions', topic: 'list', defaultInBundle: true },
  { rowId: 'dsh-background-jobs-sidebar', packageName: '@miorin/dsh-background-jobs-sidebar', topic: 'list', defaultInBundle: true },
  { rowId: 'dsh-collapsed-sidebar-status', packageName: '@miorin/dsh-collapsed-sidebar-status', topic: 'list', defaultInBundle: true },

  // Continuity Atlas
  { rowId: 'dsh-vcs-panel', packageName: '@miorin/dsh-vcs-panel', topic: 'continuity', defaultInBundle: true },
  { rowId: 'dsh-sideby-note', packageName: '@miorin/dsh-sideby-note', topic: 'continuity', defaultInBundle: true },
  { rowId: 'dsh-resonance', packageName: '@miorin/dsh-resonance', topic: 'continuity', defaultInBundle: false },

  // Visual Atlas
  { rowId: 'dsh-claudelike-ui', packageName: '@miorin/dsh-claudelike-ui', topic: 'visual', defaultInBundle: false },
  { rowId: 'dsh-hide-signed-in-card', packageName: '@miorin/dsh-hide-signed-in-card', topic: 'visual', defaultInBundle: false },
  { rowId: 'dsh-sidebar-brand', packageName: '@miorin/dsh-sidebar-brand', topic: 'visual', defaultInBundle: false },
  { rowId: 'dsh-aggressive-sidebar', packageName: '@miorin/dsh-aggressive-sidebar', topic: 'visual', defaultInBundle: true },
  { rowId: 'dsh-subtle-sidebar', packageName: '@miorin/dsh-subtle-sidebar', topic: 'visual', defaultInBundle: false },
  { rowId: 'dsh-sidebar-shortcut-swap', packageName: '@miorin/dsh-sidebar-shortcut-swap', topic: 'visual', defaultInBundle: false },
  { rowId: 'dsh-peak-pricing-sidebar', packageName: '@miorin/dsh-peak-pricing-sidebar', topic: 'visual', defaultInBundle: true },

  // Plugin Atlas
  { rowId: 'dsh-plugin-panel-toggle', packageName: '@miorin/dsh-plugin-panel-toggle', topic: 'plugin', defaultInBundle: true },
  { rowId: 'dsh-plugin-entry', packageName: '@miorin/dsh-plugin-entry', topic: 'plugin', defaultInBundle: true },
  { rowId: 'dsh-local-plugin-reload', packageName: '@miorin/dsh-local-plugin-reload', topic: 'plugin', defaultInBundle: true },
  { rowId: 'dsh-plugin-security-audit', packageName: '@miorin/dsh-plugin-security-audit', topic: 'plugin', defaultInBundle: true },

  // Mobile Atlas
  { rowId: 'dsh-swipe-back', packageName: '@miorin/dsh-swipe-back', topic: 'mobile', defaultInBundle: true },
  { rowId: 'dsh-ios-top-clearance', packageName: '@miorin/dsh-ios-top-clearance', topic: 'mobile', defaultInBundle: true },
]

export const MEMBER_BY_ROW_ID: ReadonlyMap<string, AtlasMemberSpec> = new Map(
  ATLAS_MEMBERS.map(member => [member.rowId, member]),
)

export function membersOfTopic(topic: AtlasTopic): readonly AtlasMemberSpec[] {
  return ATLAS_MEMBERS.filter(member => member.topic === topic)
}

export type AggressiveOpeningMode = 'left-sidebar' | 'fullscreen'
export type RightSidebarChoice = 'split' | AggressiveOpeningMode

export type ProfileId = 'native' | 'balanced' | 'workbench' | 'immersive'
export const PROFILE_IDS: readonly ProfileId[] = ['native', 'balanced', 'workbench', 'immersive']

const WORKSPACE_ROWS = membersOfTopic('workspace').map(m => m.rowId)
const LIST_ROWS = membersOfTopic('list').map(m => m.rowId)
const QUIET_SESSION_ROWS = [
  'dsh-preset-switch',
  'dsh-session-title-history',
  'dsh-session-rewind',
  'dsh-message-translate',
  'dsh-composer-queue-indicator',
  'dsh-session-caesura',
] as const
const CORE_TOPICS: readonly AtlasTopic[] = ['workspace', 'list', 'session', 'continuity', 'visual']

export interface PresetTarget {
  readonly rows: ReadonlyMap<string, boolean>
  readonly rightSidebarMode?: AggressiveOpeningMode
}

export function getPresetTarget(
  presetId: ProfileId,
  options: { readonly isMacOS: boolean },
): PresetTarget {
  const rows = new Map<string, boolean>()

  if (presetId === 'native') {
    for (const member of ATLAS_MEMBERS) {
      rows.set(member.rowId, false)
    }
    return { rows }
  }

  for (const topic of CORE_TOPICS) {
    for (const member of membersOfTopic(topic)) {
      rows.set(member.rowId, false)
    }
  }

  // Balanced baseline: zero-intrusion navigation & conversation ergonomics.
  for (const rowId of WORKSPACE_ROWS) rows.set(rowId, true)
  for (const rowId of LIST_ROWS) rows.set(rowId, true)
  for (const rowId of QUIET_SESSION_ROWS) rows.set(rowId, true)

  if (presetId === 'balanced') {
    return { rows }
  }

  // Workbench additions: VCS + Sideby Note + Next Actions + Wide Right Sidebar.
  rows.set('dsh-vcs-panel', true)
  rows.set('dsh-sideby-note', true)
  rows.set('dsh-next-actions', true)
  rows.set('dsh-aggressive-sidebar', true)

  if (presetId === 'workbench') {
    return { rows, rightSidebarMode: 'left-sidebar' }
  }

  // Immersive additions: strong visual suite + macOS sounds (subtle-sidebar stays opt-in).
  rows.set('dsh-claudelike-ui', true)
  rows.set('dsh-hide-signed-in-card', true)
  rows.set('dsh-sidebar-brand', true)
  rows.set('dsh-peak-pricing-sidebar', true)
  rows.set('dsh-session-sounds', options.isMacOS)

  return { rows, rightSidebarMode: 'left-sidebar' }
}

export type ControlGroupId = 'appearance' | 'navigation' | 'conversation' | 'continuity' | 'modes' | 'mobile'

export type ControlId =
  | 'claudeSkin'
  | 'rightSidebar'
  | 'hideAccountCard'
  | 'sidebarBrand'
  | 'peakPricing'
  | 'subtleSidebar'
  | 'workspaceSuite'
  | 'listSuite'
  | 'sessionTools'
  | 'nextActions'
  | 'sessionSounds'
  | 'autoPin'
  | 'vcsPanel'
  | 'sidebyNote'
  | 'resonanceMode'
  | 'mobileSuite'

export interface ControlSpec {
  readonly id: ControlId
  readonly group: ControlGroupId
  readonly kind: 'switch' | 'segmented'
  readonly topic: AtlasTopic
  readonly rowIds: readonly string[]
  readonly macOnly?: boolean
  readonly detailBundleFallback?: string
}

export interface ControlGroupSpec {
  readonly id: ControlGroupId
  readonly controls: readonly ControlSpec[]
  readonly contextual?: 'mobile'
}

export const CONTROL_GROUPS: readonly ControlGroupSpec[] = [
  {
    id: 'appearance',
    controls: [
      {
        id: 'claudeSkin',
        group: 'appearance',
        kind: 'switch',
        topic: 'visual',
        rowIds: ['dsh-claudelike-ui'],
      },
      {
        id: 'rightSidebar',
        group: 'appearance',
        kind: 'segmented',
        topic: 'visual',
        rowIds: ['dsh-aggressive-sidebar'],
      },
      {
        id: 'hideAccountCard',
        group: 'appearance',
        kind: 'switch',
        topic: 'visual',
        rowIds: ['dsh-hide-signed-in-card'],
      },
      {
        id: 'sidebarBrand',
        group: 'appearance',
        kind: 'switch',
        topic: 'visual',
        rowIds: ['dsh-sidebar-brand'],
        detailBundleFallback: '@miorin/dsh-atlas-visual',
      },
      {
        id: 'peakPricing',
        group: 'appearance',
        kind: 'switch',
        topic: 'visual',
        rowIds: ['dsh-peak-pricing-sidebar'],
      },
      {
        id: 'subtleSidebar',
        group: 'appearance',
        kind: 'switch',
        topic: 'visual',
        rowIds: ['dsh-subtle-sidebar'],
      },
    ],
  },
  {
    id: 'navigation',
    controls: [
      {
        id: 'workspaceSuite',
        group: 'navigation',
        kind: 'switch',
        topic: 'workspace',
        rowIds: WORKSPACE_ROWS,
      },
      {
        id: 'listSuite',
        group: 'navigation',
        kind: 'switch',
        topic: 'list',
        rowIds: LIST_ROWS,
        detailBundleFallback: '@miorin/dsh-atlas-list',
      },
    ],
  },
  {
    id: 'conversation',
    controls: [
      {
        id: 'sessionTools',
        group: 'conversation',
        kind: 'switch',
        topic: 'session',
        rowIds: QUIET_SESSION_ROWS,
      },
      {
        id: 'nextActions',
        group: 'conversation',
        kind: 'switch',
        topic: 'session',
        rowIds: ['dsh-next-actions'],
      },
      {
        id: 'sessionSounds',
        group: 'conversation',
        kind: 'switch',
        topic: 'session',
        rowIds: ['dsh-session-sounds'],
        macOnly: true,
      },
      {
        id: 'autoPin',
        group: 'conversation',
        kind: 'switch',
        topic: 'session',
        rowIds: ['dsh-auto-pin-session'],
      },
    ],
  },
  {
    id: 'continuity',
    controls: [
      {
        id: 'vcsPanel',
        group: 'continuity',
        kind: 'switch',
        topic: 'continuity',
        rowIds: ['dsh-vcs-panel'],
      },
      {
        id: 'sidebyNote',
        group: 'continuity',
        kind: 'switch',
        topic: 'continuity',
        rowIds: ['dsh-sideby-note'],
      },
    ],
  },
  {
    id: 'modes',
    controls: [
      {
        id: 'resonanceMode',
        group: 'modes',
        kind: 'switch',
        topic: 'continuity',
        rowIds: ['dsh-resonance'],
      },
    ],
  },
  {
    id: 'mobile',
    contextual: 'mobile',
    controls: [
      {
        id: 'mobileSuite',
        group: 'mobile',
        kind: 'switch',
        topic: 'mobile',
        rowIds: membersOfTopic('mobile').map(m => m.rowId),
      },
    ],
  },
]

export const CONTROL_BY_ID: ReadonlyMap<ControlId, ControlSpec> = new Map(
  CONTROL_GROUPS.flatMap(group => group.controls.map(control => [control.id, control])),
)
