import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, ClientRemote, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { Button, IconCloseOutlineRegular, IconRightUpOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { ConfigForm, ConfigForms, SettingsSectionIconOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import {
  AGGRESSIVE_SIDEBAR_ENTRY_ID, ATLAS_BUNDLES, ATLAS_MANAGER_PACKAGE, ENTRY_ID, SECTION_ID, SECTION_ORDER, type AggressiveOpeningMode,
} from '../lib/catalog.js'
import {
  EMPTY, RIGHT, compose, difference, keys, matches, readSettings, restore, reviewDraft, targets,
  type Draft, type Patch, type Settings,
} from '../lib/choices.js'
import {
  buildMutationPlan, executeMutationPlan, inspectProfileState, listAllBundles,
  type ExecutionNotice, type ExecutionProgress, type MutationPlan, type RightSidebarConfigWriter,
} from '../lib/planner.js'
import { devicePreferences, saveDevice, watchDevice } from './device.js'
import { LABELS } from './labels.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { Chevron, Questions } from './questions.js'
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
type Notice = ExecutionNotice | { kind: 'local' | 'changed' | 'applied' }
type Previous = { patch: Patch; sidebar?: { value: AggressiveOpeningMode; inherited: boolean } }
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
    case 'applied': return t('applied')
    case 'changed': return t('noticeChanged')
    case 'local': return t('noticeLocal')
    case 'restart': return t('noticeRestart')
    case 'overridden': return t('noticeOverridden')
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

function valueLabel(t: Translate, value: Settings[keyof Settings]) {
  return typeof value === 'boolean' ? t(value ? 'after' : 'before') : t(RIGHT[value])
}

export function apply(ctx: ClientContext): void {
  const manager = ctx.remote.pluginManager
  const form = ctx.configForms.get<{ mode?: AggressiveOpeningMode }>(AGGRESSIVE_SIDEBAR_ENTRY_ID)
  const listeners = new Set<() => void>()
  let state: State = { inventory: { kind: 'loading' }, draft: EMPTY }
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
    if (disposed || state.activity) return
    const request = ++sequence
    const inventory = await load()
    if (request === sequence) update({ inventory })
  }
  function read(inventory: Extract<Inventory, { kind: 'ready' }>, narrow = false) {
    const sidebar = form.getSnapshot()
    const snapshot = inspectProfileState(inventory.bundles, inventory.plugins,
      sidebar.status === 'ready' ? sidebar.value?.mode : undefined, { isMacOS: mac, isMobileViewport: narrow })
    return { snapshot, base: readSettings(snapshot, devicePreferences()) }
  }

  async function run(plan: MutationPlan, changes: Patch, base: Settings) {
    if (state.activity || disposed) return
    ++sequence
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
    const inventory = await load()
    const after = inventory.kind === 'ready' ? read(inventory).base : undefined
    const remaining = after ? difference(after, changes) : changes
    const completed = after ? difference(after, previous.patch) : previous.patch
    if (keys(remaining).length && !notice) notice = { kind: 'overridden' }
    update({ inventory, activity: undefined, notice: notice ?? { kind: 'applied' }, restoring: false,
      draft: { scenes: [], edits: remaining },
      previous: keys(completed).length ? { patch: completed, sidebar: previous.sidebar } : state.previous })
  }

  function AtlasProfileSection({ close, useRemoteAccess }: SectionProps) {
    const canListBundles = useRemoteAccess('pluginManager/listBundles')
    const canListPlugins = useRemoteAccess('pluginManager/listPlugins')
    const canList = canListBundles && canListPlugins
    const canToggleBundle = useRemoteAccess('pluginManager/setBundleEnabled')
    const canTogglePlugin = useRemoteAccess('pluginManager/setPluginEnabled')
    const canInstall = useRemoteAccess('pluginManager/installBundle')
    const headingId = useId()
    const [confirmed, setConfirmed] = useState<string>()
    const narrow = useNarrow()
    const { inventory, draft, activity, notice, dismissedIssue, previous } = useSyncExternalStore(subscribe, () => state)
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
    const activating = plan.bundleEnable.filter(name => Object.values(ATLAS_BUNDLES).some(pkg => name === pkg))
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
      setConfirmed(undefined)
      const reviewed = restoring ? next : reviewDraft(base, next)
      const empty = matches(base, compose(base, reviewed))
      update({ draft: empty ? EMPTY : reviewed, notice: undefined, dismissedIssue: undefined, restoring: !empty && restoring })
    }
    const signature = JSON.stringify([changes, plan.installBundles, plan.bundleEnable])
    const confirm = install && signature === confirmed
    // Blockers are derived from the current plan. Dismissing one must never authorize Apply.
    const issueKey = issue && JSON.stringify([issue, signature])
    const feedback = busy || (issueKey && issueKey === dismissedIssue) ? undefined : issue ?? notice
    const blockedReason = issue && message(t, issue)
    const undo = previous && difference(base, previous.patch)
    const restoreButton = !busy && !changed.length && undo && keys(undo).length > 0 &&
      <Button variant="outline" size="sm" data-atlas-undo=""
        onClick={() => change({ scenes: [], edits: undo }, true)}>{t('undo')}</Button>
    return <section data-atlas-profile="" data-ready="" aria-labelledby={headingId} aria-busy={busy}>
      {heading}
      <fieldset disabled={busy || !canTogglePlugin} aria-label={t('title')}>
        <Questions t={t} snapshot={snapshot} settings={settings} mac={mac} narrow={narrow} draft={draft}
          installed={new Set(inventory.bundles.filter(pkg => pkg.installed).map(pkg => pkg.name))}
          layoutStatus={layoutStatus} change={change} openBundle={open} />
      </fieldset>
      {(open || (!feedback && restoreButton)) && <div className="ap-row ap-footer">
        {open && <Button variant="outline" size="sm" className="ap-manage" disabled={busy} data-atlas-profile-escape=""
          onClick={() => open(snapshot.managerInstalled ? ATLAS_MANAGER_PACKAGE : undefined)}>
          {t(snapshot.managerInstalled ? 'manage' : 'pluginList')}<IconRightUpOutlineRegular size={14} />
        </Button>}
        {!feedback && restoreButton}
      </div>}
      {(busy || feedback || changed.length > 0) && <div className="ap-bar ap-row">
        {busy ? <p className="ap-message" role="status"><StateDot state="ongoing" />
          {t(activity === 'configuring' ? 'progressConfiguring' : activity === 'installing' ? 'progressInstalling' : 'progressApplying')}</p> : <>
          {feedback && <div className="ap-feedback">
            <div className="ap-row">
              <div role={feedback.kind === 'applied' ? 'status' : 'alert'} className={`ap-message${feedback.kind === 'applied' ? '' : ' ap-error'}`}>
                <StateDot state={feedback.kind === 'applied' ? 'done' : 'error'} appearance="step" size={16} />
                <span>{message(t, feedback)}</span>
              </div>
              {open && (feedback.kind === 'conflict' || feedback.kind === 'bundleMissing') &&
                <Button variant="outline" size="sm" onClick={() => open()}>{t('openPluginsToFix')}</Button>}
              {restoreButton}
            </div>
            <Button variant="ghost" size="sm" className="ap-icon" data-atlas-dismiss=""
              aria-label={t('dismiss')} title={t('dismiss')} onClick={() => update({ notice: undefined, dismissedIssue: issueKey })}>
              <IconCloseOutlineRegular size={16} />
            </Button>
          </div>}
          {changed.length > 0 && <div data-atlas-changes="">
            {confirm ? <div role="group" aria-label={t('installConfirmTitle')}>
              <h3>{t('installConfirmTitle')}</h3><p>{t('installConfirmDesc')}</p>
              <ul>{plan.installBundles.map(pkg => <li key={pkg}>{pkg}</li>)}</ul>
              <p>{t('activate')}</p>
            </div> : <details open={changed.length <= (narrow ? 2 : 6)}>
              <summary aria-live="polite" aria-description={feedback ? undefined : blockedReason}>
                {t('changes', { count: changed.length })}<Chevron />
              </summary>
              <ul className="ap-changes">{changed.map(key => <li key={key} data-atlas-change={key}>
                <span>{t(key === 'right' ? 'layout' : key === 'filter' && settings.hide ? 'listControl' : key)}</span>
                <span>{key === 'right' && layoutStatus ? layoutStatus : valueLabel(t, base[key])} → <strong>{valueLabel(t, settings[key])}</strong></span>
                <Button size="sm" data-atlas-reset={key} className="ap-icon" aria-label={`${t('reset')} · ${t(key)}`} title={t('reset')}
                  onClick={() => change({ ...draft, edits: { ...draft.edits, [key]: base[key] } })}><IconCloseOutlineRegular size={14} /></Button>
              </li>)}</ul>
            </details>}
            {!confirm && activating.length > 0 && <p className="ap-scope">{t('activate')} {activating.join(', ')}</p>}
            <div className="ap-row ap-actions">
              <Button variant="outline" size="sm" data-atlas-cancel="" title={confirm ? t('cancel') : t('discard')}
                onClick={() => confirm ? setConfirmed(undefined) : change(EMPTY)}>{t('cancel')}</Button>
              <Button variant="primary" size="sm" data-atlas-apply="" data-atlas-confirm={confirm ? '' : undefined}
                title={blockedReason}
                disabled={Boolean(issue || (layoutStatus && changes.right))} onClick={() => {
                  if (issue || (layoutStatus && changes.right)) return
                  if (install && !confirm) return setConfirmed(signature)
                  setConfirmed(undefined)
                  void run(plan, changes, base)
                }}>{confirm ? t('installConfirmButton') : install ? t('installConfirmTitle') : t('applyCount', { count: changed.length })}</Button>
            </div>
          </div>}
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
