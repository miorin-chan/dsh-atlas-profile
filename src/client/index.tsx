import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button, IconCheckCircleOutlineRegular, IconCloseOutlineRegular, IconRefreshOutlineRegular,
  IconRightUpOutlineRegular, StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { SettingsSectionIconOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useId, useSyncExternalStore } from 'react'
import { approved, request, stale, type Change, type Failure, type Items, type Result } from '../lib/scenes.js'
import { applyPreferences, loadPreferences, stalePreference, type PrefChange, type Preferences } from '../lib/preferences.js'
import { createStandaloneStore } from '../lib/standalone-store.js'
import { memberSettingsChildren, mountMemberSettings, type MemberSettingsRuntime } from './member-settings.js'
import { PendingChanges } from './changes.js'
import { LABELS } from './labels.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { Questions } from './questions.js'
import { StandaloneProfile } from './standalone.js'
import { CSS } from './styles.js'
import { Suggestions } from './suggestions.js'
import { createSuggestionQueue, useUniverse } from './universe.js'

const NS = 'dsh-atlas-profile'
const SECTION_SLOT = 'settings.section'
const ICON_SLOT = 'settings.section.icon'
const section = { id: 'atlas-profile', order: 5 }
export const inject = ['locale', 'slots']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-atlas-profile': ProfileLabelKey
  }
}

type ClientContext = Pick<Context, 'effect' | 'inject'> & Partial<Pick<Context, 'get'>> & {
  locale: LocaleRuntime
  slots: SlotRegistry
}
type SectionProps = PropsRuntime<typeof SECTION_SLOT> & PropsLocale<typeof NS> & MemberSettingsRuntime
interface State {
  universe?: unknown
  items?: Items
  draft: Change[]
  prefs: Preferences
  prefDraft: PrefChange[]
  prefUndo?: PrefChange[]
  plan?: Result
  undo?: Change[]
  restoring?: boolean
  busy?: boolean
  issue?: Failure
  dismissed?: Failure
  notice?: { count: number; error?: Failure }
}

function message(t: Translate, error: Failure): string {
  switch (error) {
    case 'voiceRequired': return t('needsVoice')
    case 'stale': case 'conflict': return t(error)
    case 'confirmation': return t('noticeChanged')
    case 'restart-required': return t('noticeRestart')
    case 'read-only': return t('noticeReadOnly')
    case 'unverified': return t('noticeUnconfirmed')
    default: return t('failed')
  }
}

function AtlasSectionIcon({ size }: SettingsSectionIconOwnerProps) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="8" r="6.1" />
    <polygon points="10.4,5.6 8.9,8.9 5.6,10.4 7.1,7.1" />
  </svg>
}

export function apply(ctx: ClientContext): void {
  const t: Translate = ctx.locale.bind(NS)
  const standalone = createStandaloneStore((serviceKey, install) => ctx.inject([serviceKey], install))
  const suggestionQueue = createSuggestionQueue()
  const listeners = new Set<() => void>()
  let state: State = { draft: [], prefs: {}, prefDraft: [] }
  let generation = 0
  let disposed = false
  let copies = 0
  let stopPolling: (() => void) | undefined
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const currentLocale = () => {
    const { active, revision } = ctx.locale.getSnapshot()
    return `${active}:${revision}`
  }
  function update(patch: Partial<State>) {
    if (disposed) return
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }

  ctx.inject(['atlasUniverse'], scope => {
    const universe = scope.get('atlasUniverse')
    update({ universe })
    return () => { if (state.universe === universe) update({ universe: undefined }) }
  })

  // Re-read committed owners independently of the draft. A preview contains simulated requests.
  async function refresh() {
    if (disposed || state.busy) return
    const seq = ++generation
    const { draft, prefDraft } = state
    try {
      const [{ items, error }, prefs] = await Promise.all([request(), loadPreferences(ctx)])
      if (seq !== generation) return
      const issue = error ?? (draft.some(change => stale(items, change)) || prefDraft.some(c => stalePreference(prefs, c)) ? 'stale' : undefined)
      if (issue || !draft.length) {
        update({ items, prefs, issue, plan: !issue && prefDraft.length ? { items, installs: [] } : undefined })
        return
      }
      if (state.plan && JSON.stringify(items) === JSON.stringify(state.items) && JSON.stringify(prefs) === JSON.stringify(state.prefs)) return
      const plan = await request({ action: 'preview', changes: draft }, items)
      if (seq !== generation) return
      const stops = state.plan && approved(state.plan, draft).stops
      const newStop = stops && approved(plan, draft).stops.some(leaf => !stops.includes(leaf))
      update({ items, prefs, issue: plan.error, plan: plan.error ? undefined : plan,
        notice: newStop ? { count: 0, error: 'confirmation' } : state.notice })
    } catch {
      if (seq === generation) update({ plan: undefined, issue: 'failed' })
    }
  }

  function poll() {
    let live = true
    let timer: ReturnType<typeof setTimeout> | undefined
    async function observe() {
      await refresh()
      if (live && !disposed) timer = setTimeout(observe, 1600)
    }
    void observe()
    return () => { live = false; ++generation; clearTimeout(timer) }
  }

  // Settings and Universe can show this section at the same time. One loop serves every open copy.
  function watch() {
    if (!copies++) stopPolling = poll()
    return () => { if (!--copies) stopPolling?.() }
  }

  function change(draft: Change[], prefDraft = state.prefDraft, restoring = false) {
    if (state.busy || disposed) return
    ++generation
    update({ draft, prefDraft, restoring, plan: undefined, issue: undefined, notice: undefined, dismissed: undefined })
    if (draft.length || prefDraft.length) void refresh()
  }

  async function run(plan: Result) {
    if (disposed || state.busy || state.issue || state.plan !== plan) return
    ++generation
    const { draft: changes, prefDraft } = state
    update({ busy: true, notice: undefined, dismissed: undefined })
    try {
      if (prefDraft.length) {
        const prefs = await loadPreferences(ctx)
        if (disposed) return
        if (prefDraft.some(c => stalePreference(prefs, c))) {
          update({ prefs, busy: false, plan: undefined, issue: 'stale' })
          return
        }
      }
      const result: Result = changes.length ? await request(approved(plan, changes), state.items) : plan
      if (disposed) return
      // Execution can fail after commit. Only the host's inverse authorizes a restore.
      if (result.undo?.length || !changes.length) {
        const unmet = changes.some(({ leaf }) => {
          const item = result.items[leaf]
          return Object.values(item.requests).includes('run') !== (item.actual === 'running')
        })
        // A failed batch can already have committed source changes. Keep its inverse and the untouched preference draft.
        const sourceError = result.error ?? (unmet ? 'unverified' : undefined)
        const saved = !sourceError && prefDraft.length ? await applyPreferences(ctx, prefDraft).catch(() => undefined) : undefined
        const remaining = saved?.failed ?? prefDraft
        const count = (result.undo?.length ?? 0) + (saved?.undo.length ?? 0)
        const error = sourceError ?? saved?.error ?? (remaining.length ? 'failed' : undefined)
        update({ items: result.items, draft: [], prefs: saved?.prefs ?? state.prefs, prefDraft: remaining,
          plan: undefined, restoring: false, ...(count ? { undo: result.undo, prefUndo: saved?.undo } : {}),
          busy: false, notice: { count, error } })
        if (error && listeners.size) void refresh()
        return
      }
      update({ busy: false, items: result.items, plan: undefined, notice: { count: 0, error: result.error ?? 'unverified' } })
    } catch {
      update({ busy: false, plan: undefined, notice: { count: 0, error: 'failed' } })
    }
    if (listeners.size) void refresh()
  }

  function AtlasProfileSection({ close, useRemoteAccess, renderSlot }: SectionProps) {
    const list = useRemoteAccess('pluginManager/listBundles')
    const plugins = useRemoteAccess('pluginManager/listPlugins')
    const toggle = useRemoteAccess('pluginManager/setBundleEnabled')
    const install = useRemoteAccess('pluginManager/installBundle')
    const canRead = list && plugins
    const headingId = useId()
    const { items, busy, draft, undo, notice, issue, plan, dismissed, restoring, prefs, prefDraft, prefUndo, universe } = useSyncExternalStore(subscribe, () => state)
    const pending = draft.length + prefDraft.length > 0
    const language = useSyncExternalStore(subscribeLocale, currentLocale)
    const standaloneState = useSyncExternalStore(standalone.subscribe, standalone.snapshot)
    const ready = standaloneState.mode === 'standalone' || (standaloneState.mode === 'managed' && !!items)
    const tools = useUniverse(
      canRead && ready ? universe : undefined,
      ctx.locale.getSnapshot().active,
      suggestionQueue,
      standaloneState.mode === 'standalone' ? standalone.refresh : undefined,
    )
    useEffect(() => {
      if (canRead) void standalone.refresh(ctx.locale.getSnapshot().active)
    }, [canRead, language])
    useEffect(() => {
      if (canRead && standaloneState.mode === 'managed') return watch()
    }, [canRead, standaloneState.mode])
    const nav = ctx.get?.('pluginNavigation')
    const open = nav?.openBundle && nav.openList ? (name?: string) => {
      close()
      if (name) nav.openBundle(name)
      else nav.openList()
    } : undefined
    const heading = <div className="ap-row ap-title">
      <h2 id={headingId}>{t('title')}</h2>
      {open && <Button variant="ghost" size="sm" className="ap-manage" disabled={busy || standaloneState.busy} data-atlas-profile-escape=""
        onClick={() => open(items ? '@miorin/dsh-atlas-atlas' : undefined)}>
        {t(items ? 'manage' : 'pluginList')}<IconRightUpOutlineRegular size={14} />
      </Button>}
    </div>
    if (canRead && standaloneState.mode !== 'managed') {
      return <section data-atlas-profile="" data-standalone="" aria-labelledby={headingId} aria-busy={Boolean(standaloneState.busy || standaloneState.refreshing)}>
        {heading}
        <StandaloneProfile store={standalone} state={standaloneState} t={t}
          canToggle={toggle} canInstall={install} open={open} close={close} universe={tools} />
      </section>
    }
    if (!canRead || !items) {
      return <section data-atlas-profile="" aria-labelledby={headingId}>{heading}
        <p className="ap-message" role="status">
          <StateDot state={!canRead || issue ? 'warning' : 'ongoing'} />
          {t(!canRead ? 'readDenied' : issue ? 'loadFailed' : 'loading')}
        </p>
        {canRead && issue && <Button variant="outline" size="sm" onClick={refresh}>{t('retry')}</Button>}
      </section>
    }
    const blocker = !toggle || (!install && plan?.installs.length) ? 'read-only' : issue
    const blockedReason = blocker ? message(t, blocker) : !plan ? t('loading') : undefined
    const error = blocker ?? notice?.error
    const feedback = error && error !== dismissed ? [notice?.count && t('saved'), message(t, error)].filter(Boolean).join(' ')
      : !error && notice ? t('applied', { count: notice.count }) : undefined
    const restoreButton = !busy && !pending && (undo?.length || prefUndo?.length) ?
      <Button variant="ghost" data-atlas-undo="" data-action="restore" onClick={() => change(undo ?? [], prefUndo ?? [], true)}>
        <IconRefreshOutlineRegular size={16} />{t('undo')}
      </Button> : null
    return <section data-atlas-profile="" data-ready="" aria-labelledby={headingId} aria-busy={Boolean(busy)}>
      {heading}
      <fieldset disabled={busy || !toggle} aria-label={t('title')}>
        <Questions t={t} items={items} preview={plan?.items} draft={draft} change={change} openBundle={open}
          renderSlot={renderSlot} prefs={prefs} prefDraft={prefDraft} />
      </fieldset>
      <Suggestions tools={tools} t={t} busy={busy} close={close} />
      {!feedback && restoreButton && <div className="ap-footer">{restoreButton}</div>}
      {(busy || feedback || pending) && <div className="ap-bar">
        {busy ? <p className="ap-message" role="status"><StateDot state="ongoing" />
          {t(plan?.installs.length ? 'progressInstalling' : 'progressApplying')}<progress /></p> : <>
          {feedback && <div className="ap-row ap-feedback" data-error={error}>
            <div role={error ? 'alert' : 'status'} className={`ap-message${error ? ' ap-error' : ''}`}>
              {error ? <StateDot state="error" appearance="step" size={16} /> : <IconCheckCircleOutlineRegular className="ap-success" size={18} />}
              <span>{feedback}</span>
            </div>
            <div className="ap-actions">
              {restoreButton}
              <Button variant="ghost" className="ap-icon" data-atlas-dismiss="" data-action="dismiss" aria-label={t('dismiss')}
                title={t('dismiss')} onClick={() => update({ notice: undefined, dismissed: error })}>
                <IconCloseOutlineRegular size={16} />
              </Button>
            </div>
          </div>}
          {pending && <PendingChanges t={t} items={items} changed={draft} plan={plan} prefs={prefs} prefDraft={prefDraft}
            review={error === 'stale' || error === 'confirmation'}
            blockedReason={blockedReason} restoring={restoring} onCancel={() => change([], [])}
            onResetPref={target => change(draft, prefDraft.filter(c => c !== target))}
            onReset={target => change(draft.filter(change => change !== target))}
            onApply={() => { if (plan && !blockedReason) void run(plan) }} />}
        </>}
      </div>}
    </section>
  }

  ctx.effect(() => {
    const disposeLocale = ctx.locale.register(NS, LABELS)
    const disposeSection = ctx.slots.inject(SECTION_SLOT, () => {
      const disposeEntry = ctx.slots.register({
        name: SECTION_SLOT, ...section, label: () => t('nav'), locale: NS, children: memberSettingsChildren,
      }, (props: SectionProps) => <><style>{CSS}</style><AtlasProfileSection {...props} /></>)
      const disposeMembers = mountMemberSettings(ctx.slots)
      return () => { disposeMembers(); disposeEntry() }
    })
    const disposeIcon = ctx.slots.inject(ICON_SLOT, () => ctx.slots.register({ name: ICON_SLOT, ...section }, AtlasSectionIcon))
    return () => {
      disposed = true
      standalone.dispose()
      stopPolling?.()
      disposeIcon()
      disposeSection()
      disposeLocale()
      listeners.clear()
    }
  }, `${NS}: settings section`)
}
