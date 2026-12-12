import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, ClientRemote, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button,
  IconRightUpOutlineRegular,
  Modal,
  SegmentedControl,
  StateDot,
  Switch,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { ConfigForm, ConfigForms, SettingsSectionIconOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import {
  AGGRESSIVE_SIDEBAR_ENTRY_ID,
  ATLAS_MANAGER_PACKAGE,
  CONTROL_GROUPS,
  ENTRY_ID,
  PROFILE_IDS,
  SECTION_ID,
  SECTION_ORDER,
  type AggressiveOpeningMode,
  type ControlGroupId,
  type ControlId,
  type ProfileId,
  type RightSidebarChoice,
} from '../lib/catalog.js'
import {
  executeMutationPlan,
  inspectProfileState,
  listAllBundles,
  planControlToggle,
  planPresetApplication,
  planRightSidebarChoice,
  type ExecutionNotice,
  type ExecutionProgress,
  type MutationPlan,
  type RightSidebarConfigWriter,
} from '../lib/planner.js'
import { LABELS, type ProfileLabelKey } from './labels.js'
import { CSS } from './styles.js'

const NS = ENTRY_ID
const SECTION_SLOT = 'settings.section'
const ICON_SLOT = 'settings.section.icon'
const CONFIG_FORM_WAIT_MS = 3_000

export const inject = ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-atlas-profile': ProfileLabelKey
  }
}

interface SidebarSettings {
  readonly mode?: AggressiveOpeningMode
}

type ClientContext = Pick<Context, 'effect' | 'on'> & Partial<Pick<Context, 'get'>> & {
  locale: LocaleRuntime
  slots: SlotRegistry
  remote: ClientRemote
  configForms: ConfigForms
}

type SectionProps = PropsRuntime<typeof SECTION_SLOT> & PropsLocale<typeof NS>

type InventoryState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ready'; readonly bundles: readonly BundleInfo[]; readonly plugins: readonly PluginInfo[] }

interface PendingInstallConfirmation {
  readonly plan: MutationPlan
  readonly title: string
}

const PROFILE_TITLE_KEYS: Readonly<Record<ProfileId, ProfileLabelKey>> = {
  native: 'profileNativeTitle',
  balanced: 'profileBalancedTitle',
  workbench: 'profileWorkbenchTitle',
  immersive: 'profileImmersiveTitle',
}

const PROFILE_DESC_KEYS: Readonly<Record<ProfileId, ProfileLabelKey>> = {
  native: 'profileNativeDesc',
  balanced: 'profileBalancedDesc',
  workbench: 'profileWorkbenchDesc',
  immersive: 'profileImmersiveDesc',
}

const GROUP_TITLE_KEYS: Readonly<Record<ControlGroupId, ProfileLabelKey>> = {
  appearance: 'groupAppearance',
  navigation: 'groupNavigation',
  conversation: 'groupConversation',
  continuity: 'groupContinuity',
  modes: 'groupModes',
  mobile: 'groupMobile',
}

const CONTROL_COPY_KEYS: Readonly<Record<ControlId, { readonly title: ProfileLabelKey; readonly desc: ProfileLabelKey }>> = {
  claudeSkin: { title: 'ctrlClaudeSkinTitle', desc: 'ctrlClaudeSkinDesc' },
  rightSidebar: { title: 'ctrlRightSidebarTitle', desc: 'ctrlRightSidebarDesc' },
  hideAccountCard: { title: 'ctrlHideAccountTitle', desc: 'ctrlHideAccountDesc' },
  sidebarBrand: { title: 'ctrlSidebarBrandTitle', desc: 'ctrlSidebarBrandDesc' },
  peakPricing: { title: 'ctrlPeakPricingTitle', desc: 'ctrlPeakPricingDesc' },
  subtleSidebar: { title: 'ctrlSubtleSidebarTitle', desc: 'ctrlSubtleSidebarDesc' },
  workspaceSuite: { title: 'ctrlWorkspaceTitle', desc: 'ctrlWorkspaceDesc' },
  listSuite: { title: 'ctrlListTitle', desc: 'ctrlListDesc' },
  sessionTools: { title: 'ctrlSessionToolsTitle', desc: 'ctrlSessionToolsDesc' },
  nextActions: { title: 'ctrlNextActionsTitle', desc: 'ctrlNextActionsDesc' },
  sessionSounds: { title: 'ctrlSessionSoundsTitle', desc: 'ctrlSessionSoundsDesc' },
  autoPin: { title: 'ctrlAutoPinTitle', desc: 'ctrlAutoPinDesc' },
  vcsPanel: { title: 'ctrlVcsTitle', desc: 'ctrlVcsDesc' },
  sidebyNote: { title: 'ctrlSidebyTitle', desc: 'ctrlSidebyDesc' },
  resonanceMode: { title: 'ctrlResonanceTitle', desc: 'ctrlResonanceDesc' },
  mobileSuite: { title: 'ctrlMobileTitle', desc: 'ctrlMobileDesc' },
}

function detectMacOS(): boolean {
  const docPlatform = (globalThis as { document?: { documentElement?: { dataset?: { platform?: string } } } })
    .document?.documentElement?.dataset?.platform
  if (docPlatform === 'darwin') return true
  if (typeof docPlatform === 'string' && docPlatform !== '') return false
  const navPlatform = (globalThis as { navigator?: { platform?: string; userAgent?: string } }).navigator
  return /mac/i.test(navPlatform?.platform ?? navPlatform?.userAgent ?? '')
}

function detectMobileViewport(): boolean {
  const win = globalThis as {
    innerWidth?: number
    matchMedia?: (query: string) => { matches: boolean }
  }
  if (typeof win.innerWidth === 'number' && win.innerWidth > 0 && win.innerWidth < 768) return true
  if (typeof win.matchMedia === 'function') {
    try {
      return win.matchMedia('(max-width: 767px)').matches || win.matchMedia('(pointer: coarse)').matches
    } catch {
      return false
    }
  }
  return false
}

function useIsMobileViewport(): boolean {
  const [mobile, setMobile] = useState(detectMobileViewport)

  useEffect(() => {
    const win = globalThis as {
      addEventListener?: (type: string, listener: () => void) => void
      removeEventListener?: (type: string, listener: () => void) => void
      matchMedia?: (query: string) => {
        addEventListener?: (type: string, listener: () => void) => void
        removeEventListener?: (type: string, listener: () => void) => void
        addListener?: (listener: () => void) => void
        removeListener?: (listener: () => void) => void
      }
    }
    const update = () => {
      setMobile(detectMobileViewport())
    }
    win.addEventListener?.('resize', update)
    const cleanups: Array<() => void> = []
    for (const query of ['(max-width: 767px)', '(pointer: coarse)']) {
      try {
        const mql = win.matchMedia?.(query)
        if (!mql) continue
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', update)
          cleanups.push(() => mql.removeEventListener?.('change', update))
        } else if (typeof mql.addListener === 'function') {
          mql.addListener(update)
          cleanups.push(() => mql.removeListener?.(update))
        }
      } catch {
        // Ignore unsupported media queries in headless test environments.
      }
    }
    update()
    return () => {
      win.removeEventListener?.('resize', update)
      for (const dispose of cleanups) dispose()
    }
  }, [])

  return mobile
}

function AtlasSectionIcon({ size }: SettingsSectionIconOwnerProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="8" cy="8" r="6.1" />
      <polygon points="10.4,5.6 8.9,8.9 5.6,10.4 7.1,7.1" />
    </svg>
  )
}

async function waitForConfigFormReady(form: ConfigForm<SidebarSettings>): Promise<void> {
  const snap = form.getSnapshot()
  if (snap.status === 'ready') return
  await new Promise<void>((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const finish = () => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      unsubscribe()
      resolve()
    }
    const unsubscribe = form.subscribe(() => {
      if (form.getSnapshot().status === 'ready') finish()
    })
    timer = setTimeout(finish, CONFIG_FORM_WAIT_MS)
  })
}

export function apply(ctx: ClientContext): void {
  const manager = ctx.remote.pluginManager
  const sidebarForm = ctx.configForms.get<SidebarSettings>(AGGRESSIVE_SIDEBAR_ENTRY_ID)
  const listeners = new Set<() => void>()
  let inventory: InventoryState = { kind: 'loading' }
  let activity: ExecutionProgress | undefined
  let notice: ExecutionNotice | undefined
  let viewSnapshot: {
    readonly inventory: InventoryState
    readonly activity: ExecutionProgress | undefined
    readonly notice: ExecutionNotice | undefined
  } = { inventory, activity, notice }
  let refreshSeq = 0
  let observing = false
  let disposed = false

  function emit(): void {
    if (disposed) return
    viewSnapshot = { inventory, activity, notice }
    for (const listener of [...listeners]) listener()
  }

  function subscribeStore(listener: () => void): () => void {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  async function refresh(): Promise<void> {
    const seq = ++refreshSeq
    try {
      const [bundlesRes, pluginsRes] = await Promise.all([
        listAllBundles(manager),
        manager.listPlugins(),
      ])
      if (seq !== refreshSeq || disposed) return
      if (!bundlesRes.ok || !pluginsRes.ok) {
        inventory = { kind: 'failed' }
      } else {
        inventory = { kind: 'ready', bundles: bundlesRes.value, plugins: pluginsRes.value }
      }
    } catch {
      if (seq !== refreshSeq || disposed) return
      inventory = { kind: 'failed' }
    }
    emit()
  }

  const writeRightSidebarMode: RightSidebarConfigWriter = async (mode) => {
    await waitForConfigFormReady(sidebarForm)
    const snap = sidebarForm.getSnapshot()
    if (snap.status !== 'ready') return 'config-failed'
    if (!snap.writable) return 'config-readonly'
    if (snap.value?.mode === mode) return 'applied'
    try {
      const saved = await sidebarForm.set('mode', mode)
      return saved ? 'applied' : 'config-failed'
    } catch {
      return 'config-failed'
    }
  }

  async function runPlan(plan: MutationPlan): Promise<void> {
    if (activity !== undefined || disposed) return
    notice = undefined
    activity = plan.installBundles.length > 0 ? 'installing' : 'applying'
    emit()
    try {
      const outcome = await executeMutationPlan(
        manager,
        plan,
        writeRightSidebarMode,
        (stage) => {
          activity = stage
          emit()
        },
      )
      notice = outcome.notice
    } finally {
      activity = undefined
      await refresh()
    }
  }

  const getPluginNavigation = () => (typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : undefined)
  const subscribeSidebar = (listener: () => void) => sidebarForm.subscribe(listener)
  const sidebarSnapshot = () => sidebarForm.getSnapshot()
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const localeSnapshot = () => {
    const snap = ctx.locale.getSnapshot()
    return `${snap.active}:${snap.revision}`
  }
  const t = ctx.locale.bind(NS)

  function renderNoticeMessage(current: ExecutionNotice): {
    readonly tone: 'error' | 'warning' | 'info'
    readonly text: string
    readonly fixable: boolean
  } {
    switch (current.kind) {
      case 'restart':
        return { tone: 'warning', text: t('noticeRestart'), fixable: false }
      case 'overridden':
        return { tone: 'warning', text: t('noticeOverridden'), fixable: false }
      case 'cancelled':
        return { tone: 'info', text: t('noticeCancelled'), fixable: false }
      case 'readOnly':
        return { tone: 'warning', text: t('noticeReadOnly'), fixable: false }
      case 'bundleMissing':
        return { tone: 'error', text: t('noticeBundleMissing', { detail: current.detail ?? '' }), fixable: true }
      case 'conflict':
        return { tone: 'error', text: t('noticeConflict', { bundle: current.bundle, row: current.row }), fixable: true }
      case 'installFailed':
        return { tone: 'error', text: t('noticeInstallFailed', { detail: current.detail ?? '' }), fixable: false }
      case 'applyFailed':
        return { tone: 'error', text: t('noticeApplyFailed', { detail: current.detail ?? '' }), fixable: false }
      case 'configReadOnly':
        return { tone: 'warning', text: t('noticeConfigReadOnly'), fixable: false }
      case 'configFailed':
        return { tone: 'error', text: t('noticeConfigFailed'), fixable: false }
    }
  }

  function AtlasProfileSection({ close, useRemoteAccess }: SectionProps) {
    const canList = useRemoteAccess('pluginManager/listBundles')
    const canToggleBundle = useRemoteAccess('pluginManager/setBundleEnabled')
    const canTogglePlugin = useRemoteAccess('pluginManager/setPluginEnabled')
    const canInstall = useRemoteAccess('pluginManager/installBundle')
    const canEdit = canToggleBundle && canTogglePlugin

    const [confirmPending, setConfirmPending] = useState<PendingInstallConfirmation>()
    const headingId = useId()

    const { inventory: currentInventory, activity: currentActivity, notice: currentNotice } = useSyncExternalStore(
      subscribeStore,
      () => viewSnapshot,
    )
    const sidebarSnap = useSyncExternalStore(subscribeSidebar, sidebarSnapshot)
    useSyncExternalStore(subscribeLocale, localeSnapshot)

    useEffect(() => {
      if (!canList) return
      observing = true
      void refresh()
      return () => { observing = false }
    }, [canList])

    const nav = getPluginNavigation()
    const canNavigate = typeof nav?.openBundle === 'function' && typeof nav?.openList === 'function'
    const isMacOS = detectMacOS()
    const isMobileViewport = useIsMobileViewport()

    if (!canList) {
      return (
        <section data-atlas-profile="" aria-labelledby={headingId}>
          <h2 id={headingId} className="dsh-atlas-profile-title">{t('title')}</h2>
          <p className="dsh-atlas-profile-status-msg">{t('readDenied')}</p>
        </section>
      )
    }

    if (currentInventory.kind === 'loading') {
      return (
        <section data-atlas-profile="" aria-labelledby={headingId}>
          <h2 id={headingId} className="dsh-atlas-profile-title">{t('title')}</h2>
          <p className="dsh-atlas-profile-status-msg" role="status">{t('loading')}</p>
        </section>
      )
    }

    if (currentInventory.kind === 'failed') {
      return (
        <section data-atlas-profile="" aria-labelledby={headingId}>
          <h2 id={headingId} className="dsh-atlas-profile-title">{t('title')}</h2>
          <p className="dsh-atlas-profile-status-msg" role="alert">{t('loadFailed')}</p>
          <Button variant="outline" size="sm" className="dsh-atlas-profile-retry" onClick={() => { void refresh() }}>
            {t('retry')}
          </Button>
        </section>
      )
    }

    const { bundles, plugins } = currentInventory
    const rightSidebarConfigMode = sidebarSnap.status === 'ready' ? sidebarSnap.value?.mode : undefined
    const snapshot = inspectProfileState(bundles, plugins, rightSidebarConfigMode, {
      isMacOS,
      isMobileViewport,
    })
    const busy = currentActivity !== undefined

    function submitPlan(plan: MutationPlan, title: string): void {
      if (busy || !canEdit) return
      if (plan.conflicts.length === 0 && plan.missingBundles.length === 0 && !plan.readOnlyBlocked && plan.installBundles.length > 0) {
        if (!canInstall) {
          notice = { kind: 'readOnly' }
          emit()
          return
        }
        setConfirmPending({ plan, title })
        return
      }
      void runPlan(plan)
    }

    function handleProfileSelect(profileId: ProfileId): void {
      if (snapshot.activeProfile.kind === 'exact' && snapshot.activeProfile.id === profileId) return
      const plan = planPresetApplication(profileId, bundles, plugins, { isMacOS })
      submitPlan(plan, t(PROFILE_TITLE_KEYS[profileId]))
    }

    function handleControlToggle(controlId: ControlId, next: boolean): void {
      const plan = planControlToggle(controlId, next, bundles, plugins)
      submitPlan(plan, t(CONTROL_COPY_KEYS[controlId].title))
    }

    function handleRightSidebarChange(choice: RightSidebarChoice): void {
      if (choice === snapshot.rightSidebar) return
      const plan = planRightSidebarChoice(choice, bundles, plugins)
      submitPlan(plan, t('ctrlRightSidebarTitle'))
    }

    function openTargetBundle(bundleName?: string): void {
      if (!canNavigate || nav === undefined) return
      close()
      if (bundleName) nav.openBundle(bundleName)
      else nav.openList()
    }

    const statusLabel = snapshot.activeProfile.kind === 'exact'
      ? t('statusExact', { profile: t(PROFILE_TITLE_KEYS[snapshot.activeProfile.id]) })
      : t('statusCustom', { profile: t(PROFILE_TITLE_KEYS[snapshot.activeProfile.nearest]) })

    const activeNotice = currentNotice ? renderNoticeMessage(currentNotice) : undefined

    const progressText = currentActivity === 'installing'
      ? t('progressInstalling')
      : currentActivity === 'configuring'
        ? t('progressConfiguring')
        : currentActivity === 'applying'
          ? t('progressApplying')
          : undefined

    return (
      <section data-atlas-profile="" aria-labelledby={headingId}>
        <div className="dsh-atlas-profile-header">
          <div className="dsh-atlas-profile-title-row">
            <h2 id={headingId} className="dsh-atlas-profile-title">{t('title')}</h2>
            <span
              className="dsh-atlas-profile-pill"
              data-atlas-profile-status=""
              data-exact={snapshot.activeProfile.kind === 'exact' ? '' : undefined}
            >
              {statusLabel}
            </span>
          </div>
          <p className="dsh-atlas-profile-subtitle">{t('subtitle')}</p>
        </div>

        {progressText !== undefined && (
          <div className="dsh-atlas-profile-activity" role="status" aria-live="polite">
            <StateDot state="ongoing" size={12} />
            <span>{progressText}</span>
          </div>
        )}

        {activeNotice !== undefined && (
          <div
            className="dsh-atlas-profile-notice"
            data-tone={activeNotice.tone}
            role={activeNotice.tone === 'error' ? 'alert' : 'status'}
          >
            <span>{activeNotice.text}</span>
            {activeNotice.fixable && canNavigate && (
              <Button variant="outline" size="sm" onClick={() => openTargetBundle(undefined)}>
                {t('openPluginsToFix')}
              </Button>
            )}
          </div>
        )}

        <div>
          <h3 className="dsh-atlas-profile-section-head">{t('profilesHeading')}</h3>
          <div className="dsh-atlas-profile-grid" role="group" aria-label={t('profilesHeading')}>
            {PROFILE_IDS.map((profileId) => {
              const isActive = snapshot.activeProfile.kind === 'exact' && snapshot.activeProfile.id === profileId
              const isRecommended = profileId === 'balanced'
              return (
                <button
                  key={profileId}
                  type="button"
                  className="dsh-atlas-profile-card"
                  data-profile={profileId}
                  data-active={isActive ? 'true' : undefined}
                  aria-pressed={isActive}
                  disabled={busy || (!isActive && !canEdit)}
                  onClick={() => handleProfileSelect(profileId)}
                >
                  <div className="dsh-atlas-profile-card-top">
                    <span className="dsh-atlas-profile-card-title-wrap">
                      <span className="dsh-atlas-profile-card-title">{t(PROFILE_TITLE_KEYS[profileId])}</span>
                    </span>
                    {isActive ? (
                      <span className="dsh-atlas-profile-badge" data-active="true">{t('activeBadge')}</span>
                    ) : isRecommended ? (
                      <span className="dsh-atlas-profile-badge">{t('recommendedBadge')}</span>
                    ) : null}
                  </div>
                  <p className="dsh-atlas-profile-card-desc">{t(PROFILE_DESC_KEYS[profileId])}</p>
                </button>
              )
            })}
          </div>
        </div>

        {CONTROL_GROUPS.map((group) => {
          if (group.contextual === 'mobile' && !snapshot.mobileVisible) return null
          return (
            <div key={group.id} className="dsh-atlas-profile-group" data-group={group.id}>
              <h3 className="dsh-atlas-profile-section-head">{t(GROUP_TITLE_KEYS[group.id])}</h3>
              <div className="dsh-atlas-profile-rows">
                {group.controls.map((control) => {
                  const state = snapshot.controls.get(control.id)
                  const status = state?.status ?? 'off'
                  const copy = CONTROL_COPY_KEYS[control.id]
                  const macLockedOff = control.macOnly === true && !isMacOS && status === 'off'
                  const disabled = busy || !canEdit || (state?.readOnly ?? false) || macLockedOff
                  const detailTarget = control.detailBundleFallback !== undefined && status !== 'off'
                    ? (state?.detailBundle ?? control.detailBundleFallback)
                    : undefined

                  return (
                    <div
                      key={control.id}
                      className="dsh-atlas-profile-row"
                      data-control={control.id}
                      data-control-kind={control.kind}
                      data-muted={macLockedOff ? 'true' : undefined}
                    >
                      <div className="dsh-atlas-profile-row-copy">
                        <div className="dsh-atlas-profile-row-title-line">
                          <span className="dsh-atlas-profile-row-title">{t(copy.title)}</span>
                          {status === 'partial' && state !== undefined && (
                            <span className="dsh-atlas-profile-partial">
                              {t('partialCount', { enabled: state.enabledCount, total: state.totalCount })}
                            </span>
                          )}
                          {macLockedOff && (
                            <span className="dsh-atlas-profile-badge">{t('ctrlSessionSoundsMacHint')}</span>
                          )}
                        </div>
                        <span className="dsh-atlas-profile-row-desc">{t(copy.desc)}</span>
                        {state?.error && (
                          <span className="dsh-atlas-profile-row-error">{state.error}</span>
                        )}
                      </div>
                      <div className="dsh-atlas-profile-row-control">
                        {detailTarget && canNavigate && (
                          <button
                            type="button"
                            className="dsh-atlas-profile-link-btn"
                            data-atlas-profile-detail={detailTarget}
                            onClick={() => openTargetBundle(detailTarget)}
                          >
                            <span>{t('customizeLink')}</span>
                            <IconRightUpOutlineRegular size={11} aria-hidden />
                          </button>
                        )}
                        {control.kind === 'segmented' ? (
                          <SegmentedControl<RightSidebarChoice>
                            id={`${headingId}-right-sidebar`}
                            value={snapshot.rightSidebar}
                            label={t(copy.title)}
                            disabled={disabled}
                            options={[
                              { value: 'split', label: t('rightSidebarSplit') },
                              { value: 'left-sidebar', label: t('rightSidebarWide') },
                              { value: 'fullscreen', label: t('rightSidebarFullscreen') },
                            ]}
                            onChange={handleRightSidebarChange}
                          />
                        ) : (
                          <Switch
                            checked={status === 'on'}
                            label={t(copy.title)}
                            disabled={disabled}
                            onChange={(next) => {
                              if (!disabled) handleControlToggle(control.id, next)
                            }}
                          />
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}

        <div className="dsh-atlas-profile-footer">
          <p className="dsh-atlas-profile-footer-hint">{t('footerHint')}</p>
          {canNavigate && (
            <Button
              variant="outline"
              size="sm"
              data-atlas-profile-escape=""
              icon={<IconRightUpOutlineRegular size={12} aria-hidden />}
              onClick={() => openTargetBundle(snapshot.managerInstalled ? ATLAS_MANAGER_PACKAGE : undefined)}
            >
              {t(snapshot.managerInstalled ? 'openAtlasManager' : 'openPluginList')}
            </Button>
          )}
        </div>

        <Modal
          open={confirmPending !== undefined}
          onClose={() => setConfirmPending(undefined)}
          title={confirmPending ? `${t('installConfirmTitle')} · ${confirmPending.title}` : t('installConfirmTitle')}
          description={t('installConfirmDesc')}
          closeLabel={t('closeDialog')}
          footer={
            <>
              <Button
                variant="ghost"
                size="sm"
                data-modal-autofocus=""
                onClick={() => setConfirmPending(undefined)}
              >
                {t('cancel')}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={busy || confirmPending === undefined}
                onClick={() => {
                  if (!confirmPending || busy) return
                  const pending = confirmPending
                  setConfirmPending(undefined)
                  void runPlan(pending.plan)
                }}
              >
                {t('installConfirmButton')}
              </Button>
            </>
          }
        >
          {confirmPending !== undefined && (
            <ul className="dsh-atlas-profile-install-list">
              {confirmPending.plan.installBundles.map(pkg => (
                <li key={pkg}>{pkg}</li>
              ))}
            </ul>
          )}
        </Modal>
      </section>
    )
  }

  ctx.effect(() => {
    const disposeLocale = ctx.locale.register(NS, LABELS)
    const refreshIfObserved = () => {
      if (observing) void refresh()
    }
    const disposeChanged = ctx.remote.$on('plugin-manager/changed', refreshIfObserved)
    const disposeReset = ctx.on('connection/reset', refreshIfObserved)

    const disposeSection = ctx.slots.inject(SECTION_SLOT, () => ctx.slots.register({
      name: SECTION_SLOT,
      id: SECTION_ID,
      order: SECTION_ORDER,
      label: () => t('nav'),
      locale: NS,
    }, (props: SectionProps) => (
      <>
        <style>{CSS}</style>
        <AtlasProfileSection {...props} />
      </>
    )))

    const disposeIcon = ctx.slots.inject(ICON_SLOT, () => ctx.slots.register({
      name: ICON_SLOT,
      id: SECTION_ID,
    }, AtlasSectionIcon))

    return () => {
      disposed = true
      disposeIcon()
      disposeSection()
      disposeReset()
      disposeChanged()
      disposeLocale()
    }
  }, `${NS}: settings section`)
}
