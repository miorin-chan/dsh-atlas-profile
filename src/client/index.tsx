import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, ClientRemote, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button, IconCheckCircleOutlineRegular, IconCloseOutlineRegular, IconRefreshOutlineRegular,
  IconRightUpOutlineRegular, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { ConfigForm, ConfigForms, SettingsSectionIconOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import {
  AGGRESSIVE_SIDEBAR_ENTRY_ID, ATLAS_MANAGER_PACKAGE, ENTRY_ID, SECTION_ID, SECTION_ORDER, type AggressiveOpeningMode,
} from '../lib/catalog.js'
import {
  EMPTY, compose, difference, keys, matches, readSettings, restore, reviewDraft, targets,
  type Draft, type Patch, type Settings,
} from '../lib/choices.js'
import {
  buildMutationPlan, executeMutationPlan, inspectProfileState, listAllBundles, readAfterWrite,
  type ExecutionNotice, type ExecutionProgress, type MutationPlan, type RightSidebarConfigWriter,
} from '../lib/planner.js'
import { PendingChanges } from './changes.js'
import { devicePreferences, saveDevice, watchDevice } from './device.js'
import { LABELS } from './labels.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { Questions } from './questions.js'
import { CSS } from './styles.js'

const NS = ENTRY_ID
const SECTION_SLOT = 'settings.section'
const ICON_SLOT = 'settings.section.icon'
export const inject = ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-atlas-profile': ProfileLabelKey
  }
}

type ClientContext = Pick<Context, 'effect' | 'on'> & Partial<Pick<Context, 'get'>> & {
  locale: LocaleRuntime
  slots: SlotRegistry
  remote: ClientRemote
  configForms: ConfigForms
}
type SectionProps = PropsRuntime<typeof SECTION_SLOT> & PropsLocale<typeof NS>
type SidebarForm = ConfigForm<{ mode?: AggressiveOpeningMode }>
type Inventory = { kind: 'loading' | 'failed' }
  | { kind: 'ready'; bundles: readonly BundleInfo[]; plugins: readonly PluginInfo[] }
type Notice = ExecutionNotice | { kind: 'local' | 'changed' } | { kind: 'applied'; count: number }
type Previous = { patch: Patch; sidebar?: { value: AggressiveOpeningMode; inherited: boolean } }
type Verification = { changes: Patch; previous: Previous; notice?: Notice; dismissed?: boolean }
interface State {
  inventory: Inventory
  activity?: ExecutionProgress
  notice?: Notice
  dismissedIssue?: string
  previous?: Previous
  draft: Draft
  restoring?: boolean
}

function detectMacOS() {
  const platform = globalThis.document?.documentElement?.dataset?.platform
  if (platform) return platform === 'darwin'
  return /mac/i.test(globalThis.navigator?.platform ?? globalThis.navigator?.userAgent ?? '')
}
function useNarrow() {
  const detect = () => globalThis.innerWidth < 768
  const [narrow, setNarrow] = useState(detect)
  useEffect(() => {
    const resize = () => setNarrow(detect())
    globalThis.addEventListener?.('resize', resize)
    return () => globalThis.removeEventListener?.('resize', resize)
  }, [])
  return narrow
}
function AtlasSectionIcon({ size }: SettingsSectionIconOwnerProps) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="8" r="6.1" />
    <polygon points="10.4,5.6 8.9,8.9 5.6,10.4 7.1,7.1" />
  </svg>
}

async function waitForForm(form: SidebarForm) {
  if (form.getSnapshot().status === 'ready') return
  await new Promise<void>(resolve => {
    const timer = setTimeout(finish, 3000)
    const unsubscribe = form.subscribe(() => { if (form.getSnapshot().status === 'ready') finish() })
    function finish() {
      clearTimeout(timer)
      unsubscribe()
      resolve()
    }
  })
}
function message(t: Translate, notice: Notice): string {
  switch (notice.kind) {
    case 'applied': return t('applied', { count: notice.count })
    case 'changed': return t('noticeChanged')
    case 'local': return t('noticeLocal')
    case 'restart': return t('noticeRestart')
    case 'overridden': return t('noticeOverridden')
    case 'unconfirmed': return t('noticeUnconfirmed')
    case 'cancelled': return t('noticeCancelled')
    case 'readOnly': return t('noticeReadOnly')
    case 'bundleMissing': return t('noticeBundleMissing', { detail: notice.detail ?? '' })
    case 'conflict': return t('noticeConflict', { bundle: notice.bundle, row: notice.row })
    case 'installFailed': return t('noticeInstallFailed', { detail: notice.detail ?? '' })
    case 'applyFailed': return t('noticeApplyFailed', { detail: notice.detail ?? '' })
    case 'configReadOnly': return t('noticeConfigReadOnly')
    case 'configFailed': return t('noticeConfigFailed')
  }
}

export function apply(ctx: ClientContext): void {
  const manager = ctx.remote.pluginManager
  const form = ctx.configForms.get<{ mode?: AggressiveOpeningMode }>(AGGRESSIVE_SIDEBAR_ENTRY_ID)
  const listeners = new Set<() => void>()
  let state: State = { inventory: { kind: 'loading' }, draft: EMPTY }
  let pending: Verification | undefined
  let refreshQueued = false
  let sequence = 0
  let disposed = false
  let observing = false
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  const subscribeSidebar = (listener: () => void) => form.subscribe(listener)
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const currentLocale = () => {
    const { active, revision } = ctx.locale.getSnapshot()
    return `${active}:${revision}`
  }
  const t: Translate = ctx.locale.bind(NS)
  const mac = detectMacOS()

  function update(changes: Partial<State>) {
    if (disposed) return
    state = { ...state, ...changes }
    for (const listener of [...listeners]) listener()
  }
  async function load(): Promise<Inventory> {
    try {
      const [bundles, plugins] = await Promise.all([listAllBundles(manager), manager.listPlugins()])
      if (bundles.ok && plugins.ok) return { kind: 'ready', bundles: bundles.value, plugins: plugins.value }
    } catch { /* Render a retry action for transport failures as well as RPC failures. */ }
    return { kind: 'failed' }
  }
  async function refresh() {
    if (disposed) return
    if (state.activity) {
      refreshQueued = true
      return
    }
    const request = ++sequence
    const inventory = await load()
    if (request !== sequence) return
    if (pending) finish(inventory, pending)
    else update({ inventory })
  }
  function read(inventory: Extract<Inventory, { kind: 'ready' }>, narrow = false) {
    const sidebar = form.getSnapshot()
    const snapshot = inspectProfileState(inventory.bundles, inventory.plugins,
      sidebar.status === 'ready' ? sidebar.value?.mode : undefined, { isMacOS: mac, isMobileViewport: narrow })
    return { snapshot, base: readSettings(snapshot, devicePreferences()) }
  }

  // Keep the original values until a later inventory event or a manual retry confirms the write.
  function finish(inventory: Inventory, verification: Verification) {
    if (inventory.kind !== 'ready') {
      pending = verification
      update({ inventory, activity: undefined })
      return
    }
    const { changes, previous, notice } = verification
    const after = read(inventory).base
    const remaining = difference(after, changes)
    const completed = difference(after, previous.patch)
    const outstanding = keys(remaining).length > 0
    const checking = !notice || notice.kind === 'unconfirmed' || notice.kind === 'overridden'
    pending = checking && outstanding ? verification : undefined
    const result: Notice = checking && !outstanding ? { kind: 'applied', count: keys(changes).length }
      : notice ?? { kind: 'unconfirmed' }
    update({ inventory, activity: undefined, notice: verification.dismissed ? undefined : result, restoring: false,
      draft: { scenes: [], edits: remaining },
      previous: keys(completed).length ? { patch: completed, sidebar: previous.sidebar } : state.previous })
  }

  async function run(plan: MutationPlan, changes: Patch, base: Settings) {
    if (state.activity || disposed) return
    ++sequence
    pending = undefined
    const previous: Previous = { patch: restore(base, changes) }
    const restoring = state.restoring && state.previous?.patch.right === changes.right ? state.previous?.sidebar : undefined
    update({ activity: 'applying', notice: undefined, dismissedIssue: undefined })
    const write: RightSidebarConfigWriter = async mode => {
      await waitForForm(form)
      const before = form.getSnapshot()
      if (before.status !== 'ready' || disposed) return 'config-failed'
      const current = before.value?.mode ?? 'left-sidebar'
      if (current === mode) return 'applied'
      if (!before.writable) return 'config-readonly'
      const inherited = !before.user || !Object.hasOwn(before.user, 'mode')
      const saved = restoring?.inherited && restoring.value === mode ? await form.unset('mode') : await form.set('mode', mode)
      if (saved) previous.sidebar = { value: current, inherited }
      const after = form.getSnapshot()
      return saved && after.status === 'ready' && (after.value?.mode ?? 'left-sidebar') === mode ? 'applied' : 'config-failed'
    }
    let notice: Notice | undefined
    try {
      // A confirmation cannot authorize replacing an updated setting or adding another install.
      const current = await load()
      if (disposed) return
      const lostLayout = changes.right !== undefined && base.right !== 'split' && form.getSnapshot().status !== 'ready'
      if (current.kind !== 'ready' || lostLayout || !matches(read(current).base, previous.patch)) {
        update({ inventory: current, activity: undefined, notice: { kind: 'changed' } })
        return
      }
      // A disabled plugin has no served namespace. Restore its old mode before disabling it again.
      if (restoring && changes.right === 'split' && await write(restoring.value) !== 'applied') {
        notice = { kind: 'configFailed' }
      } else {
        const result = await executeMutationPlan(manager, plan, write, activity => update({ activity }))
        notice = result.notice
        if (result.ok && !disposed && !saveDevice(changes)) notice = { kind: 'local' }
      }
    } catch (error) {
      notice = { kind: 'applyFailed', detail: error instanceof Error ? error.message : String(error) }
    }
    const inventory = await readAfterWrite(() => {
      refreshQueued = false
      return load()
    }, current => !disposed && (current.kind !== 'ready'
      || ((!notice || notice.kind === 'overridden') && !matches(read(current).base, changes))))
    if (disposed) return
    finish(inventory, { changes, previous, notice })
    if (refreshQueued && pending) await refresh()
  }

  function AtlasProfileSection({ close, useRemoteAccess }: SectionProps) {
    const canListBundles = useRemoteAccess('pluginManager/listBundles')
    const canListPlugins = useRemoteAccess('pluginManager/listPlugins')
    const canList = canListBundles && canListPlugins
    const canToggleBundle = useRemoteAccess('pluginManager/setBundleEnabled')
    const canTogglePlugin = useRemoteAccess('pluginManager/setPluginEnabled')
    const canInstall = useRemoteAccess('pluginManager/installBundle')
    const headingId = useId()
    const narrow = useNarrow()
    const { inventory, draft, activity, notice, dismissedIssue, previous, restoring } = useSyncExternalStore(subscribe, () => state)
    const sidebar = useSyncExternalStore(subscribeSidebar, () => form.getSnapshot())
    useSyncExternalStore(subscribeLocale, currentLocale)
    useEffect(() => {
      if (!canList) return
      observing = true
      void refresh()
      const unwatch = watchDevice(() => update({}))
      return () => { observing = false; unwatch() }
    }, [canList])
    const heading = <h2 id={headingId}>{t('title')}</h2>
    if (!canList || inventory.kind !== 'ready') {
      return <section data-atlas-profile="" aria-labelledby={headingId}>{heading}
        <p className="ap-message" role="status">
          <StateDot state={!canList || inventory.kind === 'failed' ? 'warning' : 'ongoing'} />
          {t(!canList ? 'readDenied' : inventory.kind === 'failed' ? 'loadFailed' : 'loading')}
        </p>
        {canList && inventory.kind === 'failed' && <Button variant="outline" size="sm" onClick={refresh}>{t('retry')}</Button>}
      </section>
    }
    const { snapshot, base } = read(inventory, narrow)
    const layoutStatus = base.right !== 'split' && sidebar.status !== 'ready'
      ? t(sidebar.status === 'loading' ? 'loading' : 'loadFailed') : undefined
    const settings = compose(base, draft)
    const changes = difference(base, settings)
    const changed = keys(changes)
    const { rows, mode } = targets(changes)
    const plan = buildMutationPlan(rows, mode, inventory.bundles, inventory.plugins)
    const busy = activity !== undefined
    const install = plan.installBundles.length > 0
    const canEdit = canTogglePlugin && (!plan.bundleEnable.length || canToggleBundle) && (!install || canInstall)
    const conflict = plan.conflicts[0]
    const issue: Notice | undefined = conflict ? { kind: 'conflict', bundle: conflict.existingBundle, row: conflict.rowId }
      : plan.missingBundles.length ? { kind: 'bundleMissing', detail: plan.missingBundles.join(', ') }
        : plan.readOnlyBlocked || !canEdit ? { kind: 'readOnly' }
          : mode && sidebar.status === 'ready' && !sidebar.writable && sidebar.value?.mode !== mode ? { kind: 'configReadOnly' } : undefined
    const nav = ctx.get?.('pluginNavigation')
    const open = nav?.openBundle && nav.openList ? (name?: string) => {
      close()
      if (name) nav.openBundle(name)
      else nav.openList()
    } : undefined
    const change = (next: Draft, restoring = state.restoring && next.edits.right === previous?.patch.right) => {
      if (state.activity) return
      pending = undefined
      const reviewed = restoring ? next : reviewDraft(base, next)
      const empty = matches(base, compose(base, reviewed))
      update({ draft: empty ? EMPTY : reviewed, notice: undefined, dismissedIssue: undefined, restoring: !empty && restoring })
    }
    const signature = JSON.stringify([changes, plan.installBundles, plan.bundleEnable])
    // Blockers are derived from the current plan. Dismissing one must never authorize Apply.
    const issueKey = issue && JSON.stringify([issue, signature])
    const feedback = busy || (issueKey && issueKey === dismissedIssue) ? undefined : issue ?? notice
    const feedbackError = feedback && feedback.kind !== 'applied' && feedback.kind !== 'unconfirmed'
    const blockedReason = issue ? message(t, issue) : changes.right ? layoutStatus : undefined
    const undo = previous && difference(base, previous.patch)
    const restoreButton = !busy && !changed.length && undo && keys(undo).length > 0 &&
      <Button variant="ghost" data-atlas-undo="" onClick={() => change({ scenes: [], edits: undo }, true)}>
        <IconRefreshOutlineRegular size={16} />{t('undo')}
      </Button>
    return <section data-atlas-profile="" data-ready="" aria-labelledby={headingId} aria-busy={busy}>
      <div className="ap-row ap-title">
        {heading}
        {open && <Button variant="ghost" size="sm" className="ap-manage" disabled={busy} data-atlas-profile-escape=""
          onClick={() => open(snapshot.managerInstalled ? ATLAS_MANAGER_PACKAGE : undefined)}>
          {t(snapshot.managerInstalled ? 'manage' : 'pluginList')}<IconRightUpOutlineRegular size={14} />
        </Button>}
      </div>
      <fieldset disabled={busy || !canTogglePlugin} aria-label={t('title')}>
        <Questions t={t} snapshot={snapshot} settings={settings} mac={mac} narrow={narrow} draft={draft}
          installed={new Set(inventory.bundles.filter(pkg => pkg.installed).map(pkg => pkg.name))}
          layoutStatus={layoutStatus} change={change} openBundle={open} />
      </fieldset>
      {!feedback && restoreButton && <div className="ap-footer">{restoreButton}</div>}
      {(busy || feedback || changed.length > 0) && <div className="ap-bar">
        {busy ? <p className="ap-message" role="status"><StateDot state="ongoing" />
          {t(activity === 'configuring' ? 'progressConfiguring' : activity === 'installing' ? 'progressInstalling' : 'progressApplying')}</p> : <>
          {feedback && <div className="ap-row ap-feedback">
            <div role={feedbackError ? 'alert' : 'status'} className={`ap-message${feedbackError ? ' ap-error' : ''}`}>
              {feedback.kind === 'applied' ? <IconCheckCircleOutlineRegular className="ap-success" size={18} />
                : <StateDot state={feedbackError ? 'error' : 'warning'} appearance="step" size={16} />}
              <span>{message(t, feedback)}</span>
            </div>
            <div className="ap-actions">
              {feedback.kind === 'unconfirmed' &&
                <Button variant="outline" size="sm" data-atlas-recheck="" onClick={refresh}>{t('recheck')}</Button>}
              {open && (feedback.kind === 'conflict' || feedback.kind === 'bundleMissing') &&
                <Button variant="outline" size="sm" onClick={() => open()}>{t('openPluginsToFix')}</Button>}
              {restoreButton}
              <Button variant="ghost" className="ap-icon" data-atlas-dismiss=""
                aria-label={t('dismiss')} title={t('dismiss')} onClick={() => {
                  if (pending) pending.dismissed = true
                  update({ notice: undefined, dismissedIssue: issueKey })
                }}>
                <IconCloseOutlineRegular size={16} />
              </Button>
            </div>
          </div>}
          {changed.length > 0 && <PendingChanges t={t} base={base} settings={settings} changed={changed} plan={plan}
            signature={signature} blockedReason={blockedReason} layoutStatus={layoutStatus} restoring={restoring}
            onCancel={() => change(EMPTY)} onReset={key => change({ ...draft, edits: { ...draft.edits, [key]: base[key] } })}
            onApply={() => { if (!blockedReason) return run(plan, changes, base) }} />}
        </>}
      </div>}
    </section>
  }

  ctx.effect(() => {
    const disposeLocale = ctx.locale.register(NS, LABELS)
    const refreshIfObserved = () => { if (observing) void refresh() }
    const disposeChanged = ctx.remote.$on('plugin-manager/changed', refreshIfObserved)
    const disposeReset = ctx.on('connection/reset', refreshIfObserved)
    const disposeSection = ctx.slots.inject(SECTION_SLOT, () => ctx.slots.register({
      name: SECTION_SLOT, id: SECTION_ID, order: SECTION_ORDER, label: () => t('nav'), locale: NS,
    }, (props: SectionProps) => <><style>{CSS}</style><AtlasProfileSection {...props} /></>))
    const disposeIcon = ctx.slots.inject(ICON_SLOT, () => ctx.slots.register({
      name: ICON_SLOT, id: SECTION_ID, order: SECTION_ORDER,
    }, AtlasSectionIcon))
    return () => {
      disposed = true
      disposeIcon()
      disposeSection()
      disposeReset()
      disposeChanged()
      disposeLocale()
      listeners.clear()
    }
  }, `${NS}: settings section`)
}
