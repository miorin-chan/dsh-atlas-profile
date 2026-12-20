/** Official providers used for discovery before installation. Live bundle rows own their membership. */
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
  runtime: '@miorin/dsh-atlas-runtime',
} as const

export type AtlasTopic = keyof typeof ATLAS_BUNDLES
export const ATLAS_TOPICS = Object.keys(ATLAS_BUNDLES) as readonly AtlasTopic[]

export interface AtlasMemberSpec {
  readonly rowId: string
  readonly packageName: string
  readonly topic: AtlasTopic
  readonly defaultInBundle: boolean
}

// Some published modules retained a historical patch id on rename.
const members = {
  workspace: [
    ['workspace-switcher', true, 'dsh-workspace-switcher'], ['dsh-preview-file-navigation', true],
    ['workspace-title-badge', true, 'dsh-workspace-title-badge'], ['workspace-default-preset', true, 'dsh-workspace-default-preset'],
    ['dsh-workspace-after-archive', true], ['dsh-iceberg', false],
  ],
  session: [
    ['dsh-next-actions', true], ['dsh-session-caesura', true], ['dsh-preset-switch', true, 'dsh-agent-preset-switch'],
    ['dsh-model-presets', true], ['dsh-session-sounds', true],
    ['dsh-session-title-history', true], ['dsh-session-rewind', true], ['dsh-session-mention', true],
    ['dsh-archived-session-viewer', true], ['dsh-message-translate', true],
    ['dsh-composer-queue-indicator', true], ['dsh-auto-pin-session', true],
  ],
  list: [
    ['dsh-session-list-toggle', true], ['dsh-session-draft', true], ['dsh-session-workspace-label', true],
    ['dsh-watched-sessions', true], ['dsh-activity-hub', true], ['dsh-approval-inbox', true], ['dsh-question-inbox', true],
    ['dsh-background-jobs-sidebar', true], ['dsh-collapsed-sidebar-status', true], ['dsh-whale-post', false],
  ],
  continuity: [['dsh-vcs-panel', true, 'dsh-repo-atelier'], ['dsh-sideby-note', true], ['dsh-resonance', false]],
  visual: [
    ['dsh-claudelike-ui', false], ['dsh-sidebar-brand', false], [AGGRESSIVE_SIDEBAR_ENTRY_ID, true],
    ['dsh-subtle-sidebar', false], ['dsh-sidebar-shortcut-swap', false], ['dsh-peak-clock', true],
    ['dsh-hide-signed-in-card', false], ['dsh-quiet-context-menu', true],
  ],
  plugin: [
    ['dsh-plugin-panel-toggle', true], ['dsh-plugin-entry', true], ['dsh-plugin-tab-order', true],
    ['dsh-plugin-search', true], ['dsh-local-plugin-reload', true], ['dsh-plugin-security-audit', true],
  ],
  mobile: [['dsh-swipe-back', true], ['dsh-ios-top-clearance', true], ['dsh-mobile-composer-focus', true]],
  runtime: [['dsh-byo-service-hosts', false], ['dsh-acp-agents', false]],
} as const satisfies Record<AtlasTopic, readonly (readonly [string, boolean, string?])[]>

export type MemberId = (typeof members)[AtlasTopic][number][0]
export const ATLAS_MEMBERS: readonly AtlasMemberSpec[] = ATLAS_TOPICS.flatMap(topic =>
  members[topic].map(([rowId, defaultInBundle, module]) => ({
    rowId, topic, defaultInBundle, packageName: `@miorin/${module ?? rowId}`,
  })),
)
export const MEMBER_BY_ROW_ID: ReadonlyMap<string, AtlasMemberSpec> = new Map(
  ATLAS_MEMBERS.map(member => [member.rowId, member]),
)

export function membersOfTopic(topic: AtlasTopic): readonly AtlasMemberSpec[] {
  return ATLAS_MEMBERS.filter(member => member.topic === topic)
}

export type AggressiveOpeningMode = 'left-sidebar' | 'fullscreen'
export type RightSidebarChoice = 'split' | AggressiveOpeningMode
