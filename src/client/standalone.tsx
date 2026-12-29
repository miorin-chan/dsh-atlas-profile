import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject, type SyntheticEvent } from 'react'
import {
  Button, Checkbox, IconCheckCircleOutlineRegular, IconChevronDownOutlineRegular, IconChevronUpOutlineRegular,
  IconCloseOutlineRegular, IconFlatListOutlineRegular, IconRightUpOutlineRegular, IconSearchOutlineRegular, Modal, StateDot, Switch,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { findMatchingOption, rowModuleName, type Caution } from '../lib/contract.js'
import { formatErrorDetail, sanitizeDiagnostic } from '@miorin/dsh-plugin-manager-ui/diagnostic'
import { homePlatform, PLATFORMS, presetPlatforms, suits, type Platform } from '../lib/platform.js'
import {
  cautionKind, commonPresets, itemPlatforms, searchPlan, UNIVERSE_OWNER,
  type ApplyResponse, type CollectionEvaluation, type EvaluatedPlan, type InstallPreviewPackage,
  type ItemApplyOutcome, type ItemEvaluation, type PlannedInstall, type PresetEvaluation, type SnapshotItem,
} from '../lib/planner.js'
import type { createStandaloneStore, StandaloneStoreState } from '../lib/standalone-store.js'
import { NON_CANVAS_SURFACES, surfaceLabels, type SurfaceId } from '../lib/surfaces.js'
import { CompositeSummary } from './composite-switch.js'
import { DshMap } from './dsh-map.js'
import type { Guide, ProfileView } from './guide-state.js'
import { GuideView, openSteps, REVIEW_STEP, STEPS, iconDataUri } from './guide.js'
import { entriesOf, ownersOf, point } from './locate.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { PlatformIcon } from '@miorin/dsh-client-micro-ui/platform-icon'
import { LAYOUT_PREVIEW_ITEMS, StandaloneLayoutPreview } from './preview.js'
import type { Spotlight } from './spotlight.js'
import { Suggestions } from './suggestions.js'
import { TIPS, TipSection, type Tip, type TipAction } from './tips.js'
import { UndoIcon } from './undo-icon.js'
import { UniverseBanner } from './universe-banner.js'
import { useLink, workflowBadge, type UniverseActions, type WorkflowBadge } from './universe.js'

type Store = ReturnType<typeof createStandaloneStore>

/** Its detail-only plugins need a model download. The guide points to them at the end. */
const SETUP_GROUP = '@miorin/dsh-atlas-profile#writing'

const PLATFORM_LABEL: Record<Platform, ProfileLabelKey> = {
  mobile: 'platformMobile', macos: 'platformMacos', windows: 'platformWindows', linux: 'platformLinux',
}

const CAUTION_LABEL: Record<Caution['kind'], ProfileLabelKey> = { impact: 'cautionImpact', experimental: 'cautionExperimental' }

function feedbackText(t: Translate, status: ApplyResponse['status'], count: number): string {
  switch (status) {
    case 'applied': return t('applied', { count })
    case 'restart-required': return t('noticeRestart')
    case 'stale': return t('deviceStale')
    case 'conflict': return t('noticeChanged')
    case 'unverified': return t('deviceUnverified')
    case 'partial': return [count && t('applied', { count }), t('failed')].filter(Boolean).join(' · ')
    default: return t('failed')
  }
}

const OUTCOME_KEY: Record<ItemApplyOutcome['status'], ProfileLabelKey> = {
  applied: 'outcomeApplied', skipped: 'outcomeSkipped', 'installed-only': 'outcomeInstalledOnly',
  'restart-required': 'outcomeRestart', stale: 'outdated', conflict: 'outcomeConflict',
  unverified: 'outcomeUnverified', failed: 'outcomeFailed', 'not-run': 'outcomeNotRun',
}

function outcomeDetail(o: ItemApplyOutcome): string | undefined {
  if (o.detail) return sanitizeDiagnostic(o.detail)
  if (o.reason && o.status !== 'installed-only' && /^[a-z0-9-]+(?::[a-z0-9_.-]+)?$/.test(o.reason)) return o.reason
  return undefined
}

type InstallModalPhase =
  | { kind: 'loading' }
  | { kind: 'ready'; ticket?: string; packages: InstallPreviewPackage[] }
  | { kind: 'already' }
  | { kind: 'error'; packages: InstallPreviewPackage[]; detail?: string }

function InstallModal({ store, t, installs, badge, onApply }: {
  store: Store; t: Translate; installs: readonly PlannedInstall[]; badge?: WorkflowBadge
  onApply: (ticket?: string, resolved?: Record<string, { version: string; registry?: string }>) => void
}) {
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<InstallModalPhase>({ kind: 'loading' })
  const turn = useRef(0)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const snapshotInstalls = useRef(installs)
  if (!open) snapshotInstalls.current = installs
  useEffect(() => {
    if (open && phase.kind === 'ready') cancelRef.current?.focus()
  }, [open, phase.kind])

  async function lookup(list: readonly PlannedInstall[]) {
    const current = ++turn.current
    setPhase({ kind: 'loading' })
    try {
      const res = await store.previewInstalls(list.map(p => p.owner))
      if (turn.current !== current) return
      if (res.status === 'already-installed') setPhase({ kind: 'already' })
      else if (res.status === 'ready') setPhase({ kind: 'ready', ticket: res.ticket, packages: res.packages })
      else setPhase({ kind: 'error', packages: res.packages })
    } catch (err) {
      if (turn.current === current) setPhase({ kind: 'error', packages: [], detail: formatErrorDetail(err) })
    }
  }

  const openModal = () => {
    snapshotInstalls.current = installs
    setOpen(true)
    void lookup(installs)
  }
  const cancel = () => {
    turn.current++
    setOpen(false)
  }
  const infoByOwner = new Map(snapshotInstalls.current.map(p => [p.owner, p]))
  const displayList: readonly InstallPreviewPackage[] = phase.kind === 'ready' || phase.kind === 'error'
    ? (phase.packages.length ? phase.packages : snapshotInstalls.current.map((p): InstallPreviewPackage => ({ owner: p.owner, status: 'failed', version: p.version, registry: p.registry })))
    : []

  return <>
    <Button variant="primary" data-action="apply" data-atlas-apply="" aria-haspopup="dialog" onClick={openModal}>{t('reviewInstall')}</Button>
    {open && <Modal open onClose={cancel} title={t('installConfirmTitle')} closeLabel={t('cancel')}
      description={t('standaloneInstallDesc')} className="ap-install-dialog" contentClassName="ap-install-content"
      footer={<div className="ap-actions">
        <Button ref={cancelRef} variant="outline" data-action="cancel-install" data-atlas-install-cancel="" data-modal-autofocus="" onClick={cancel}>{t('cancel')}</Button>
        {phase.kind === 'ready' && <Button variant="primary" data-action="confirm" data-atlas-confirm=""
          onClick={() => {
            const resolved: Record<string, { version: string; registry?: string }> = {}
            for (const p of phase.packages) {
              if (p.status === 'ready' && p.version) resolved[p.owner] = { version: p.version, ...(p.registry ? { registry: p.registry } : {}) }
            }
            const ticket = phase.ticket
            cancel()
            onApply(ticket, resolved)
          }}>{t('installConfirmButton')}</Button>}
        {phase.kind === 'already' && <Button variant="primary" data-action="confirm" data-atlas-confirm=""
          onClick={() => { cancel(); onApply() }}>{t('installConfirmButton')}</Button>}
        {phase.kind === 'error' && <Button variant="primary" data-action="retry-install"
          onClick={() => void lookup(snapshotInstalls.current)}>{t('retry')}</Button>}
      </div>}>
      {phase.kind === 'loading' && <p className="ap-message" role="status"><StateDot state="ongoing" />{t('installChecking')}</p>}
      {phase.kind === 'already' && <p className="ap-message" role="status"><IconCheckCircleOutlineRegular className="ap-success" size={18} />{t('installPkgAlready')}</p>}
      {(phase.kind === 'ready' || phase.kind === 'error') && <>
        {phase.kind === 'error' && <>
          <p className="ap-message ap-error" role="alert"><StateDot state="error" appearance="step" size={16} /><span>{t('installPreviewUnavailable')}</span></p>
          {phase.detail && <pre className="ap-outcome-detail" data-atlas-error-detail="">{phase.detail}</pre>}
        </>}
        <ul>{displayList.map(res => {
          const pkg = infoByOwner.get(res.owner)
          const ver = res.version ?? pkg?.version
          const reg = res.registry ?? pkg?.registry
          const failed = res.status === 'unavailable' || res.status === 'failed'
          const detail = res.detail ? sanitizeDiagnostic(res.detail) : undefined
          return <li key={res.owner} data-install-status={res.status}>
            <strong>{pkg?.title ?? res.owner}</strong>{pkg && badge?.(pkg)}
            <span className="ap-install-meta"><code>{ver ? `${res.owner}@${ver}` : res.owner}</code></span>
            {pkg?.description && <span className="ap-install-meta">{pkg.description}</span>}
            {res.status === 'already-installed' && <span className="ap-install-meta">{t('installPkgAlready')}</span>}
            {failed && <span className="ap-install-meta ap-warning">{t('installPkgUnavailable')}</span>}
            {failed && detail && <pre className="ap-outcome-detail" data-atlas-error-detail={res.owner}>{detail}</pre>}
            {!failed && res.status !== 'already-installed' && reg && <span className="ap-install-meta">{t('expectedSource', { source: reg })}</span>}
            {pkg && pkg.reasons.length > 0 && <span className="ap-install-meta">{t('requiredByItems', { names: pkg.reasons.join(' · ') })}</span>}
          </li>
        })}</ul>
      </>}
    </Modal>}
  </>
}

/** In the guide the bar also moves between steps. Only its review step applies the draft. */
interface GuideNav { review: boolean; back?: () => void; next: () => void; skip?: { label: ProfileLabelKey; run: () => void }; toReview: () => void; finish: () => void }

function StandaloneBar({ store, state, plan, t, canToggle, canInstall, titlesById, presetsById, nav, badge }: {
  store: Store; state: StandaloneStoreState; plan: EvaluatedPlan; t: Translate
  canToggle: boolean; canInstall: boolean
  titlesById: ReadonlyMap<string, string>; presetsById: ReadonlyMap<string, string>; nav?: GuideNav; badge?: WorkflowBadge
}) {
  const listId = useId(), listRef = useRef<HTMLUListElement>(null), toggleRef = useRef<HTMLButtonElement>(null)
  const focusRow = useRef<number | undefined>(undefined)
  const [unfolded, setExpanded] = useState(false)
  const editing = Boolean(nav && !nav.review), expanded = !nav && unfolded
  const { busy, notice, dismissedNotice, error, applyingPhase, applyingProgress, outcomes } = state
  const count = plan.changes.length
  const review = Boolean(plan.conflicts.length || plan.changes.some(c => c.stale || c.blocked))
  useLayoutEffect(() => { if (review) setExpanded(true) }, [review])
  useLayoutEffect(() => {
    const i = focusRow.current; focusRow.current = undefined
    if (expanded && i !== undefined && count > 0) listRef.current?.children[Math.min(i, count - 1)]?.querySelector('button')?.focus({ preventScroll: i === 0 })
  }, [expanded, count])

  const blockedReason = error === 'unverified' ? t('deviceUnverified') : error === 'stale' ? t('deviceStale')
    : (plan.hasHostChanges && !canToggle) || (plan.installs.length > 0 && !canInstall) ? t('noticeReadOnly')
      : plan.conflicts.length ? t('conflict') : undefined
  const canApply = !busy && !state.refreshing && !blockedReason && plan.canApply
  const installing = plan.installs.length > 0
  const showFeedback = Boolean(notice && !dismissedNotice)
  const isErr = Boolean(notice && notice.status !== 'applied')
  if (!busy && !showFeedback && !count && !error && !nav) return null

  const busyText = applyingProgress && applyingProgress.total > 1
    ? t(applyingProgress.phase === 'installing' ? 'progressInstallingStep' : 'progressApplyingStep', {
      current: applyingProgress.current, total: applyingProgress.total, title: applyingProgress.title,
    })
    : t(applyingPhase === 'installing' ? 'progressInstalling' : 'progressApplying')

  return <div className="ap-bar" data-atlas-bar="" data-review={nav?.review ? '' : undefined}>
    {busy ? <p className="ap-message" role="status"><StateDot state="ongoing" />{busyText}<progress
      value={applyingProgress && applyingProgress.total > 1 ? applyingProgress.current - 1 : undefined}
      max={applyingProgress && applyingProgress.total > 1 ? applyingProgress.total : undefined} /></p> : <>
      {showFeedback && notice && <>
        <div className="ap-row ap-feedback" data-error={isErr ? notice.status : undefined}>
          <div role={isErr ? 'alert' : 'status'} className={`ap-message${isErr ? ' ap-error' : ''}`}>
            {isErr ? <StateDot state="error" appearance="step" size={16} /> : <IconCheckCircleOutlineRegular className="ap-success" size={18} />}
            <span>{feedbackText(t, notice.status, notice.count)}</span>
          </div>
          <div className="ap-actions">
            {!isErr && !count && state.lastApplied?.baseline.length ? <Button variant="ghost" size="sm" data-atlas-restore-previous=""
              onClick={() => store.restoreLastApplied()}>{t('restoreAction')}</Button> : null}
            <Button variant="ghost" className="ap-icon" data-atlas-dismiss="" data-action="dismiss" aria-label={t('dismiss')} title={t('dismiss')} onClick={() => store.dismissNotice()}>
              <IconCloseOutlineRegular size={16} />
            </Button>
          </div>
        </div>
        {outcomes && outcomes.length > 0 && <ul className="ap-outcomes" data-atlas-outcomes="" aria-label={t('outcomes', { count: outcomes.length })}>
          {outcomes.map(o => {
            const warn = o.status !== 'applied' && o.status !== 'skipped'
            const detail = warn ? outcomeDetail(o) : undefined
            return <li key={o.itemId} data-atlas-outcome={o.itemId} data-outcome-status={o.status}>
              <span>{titlesById.get(o.itemId) ?? o.itemId}{o.status === 'installed-only' && <small>{t('installedOnly')}</small>}</span>
              <span className={warn ? 'ap-warning' : undefined}>{t(OUTCOME_KEY[o.status])}</span>
              {detail && <pre className="ap-outcome-detail" data-atlas-outcome-detail={o.itemId}>{detail}</pre>}
            </li>
          })}
        </ul>}
      </>}
      {(count > 0 || error || nav) && <div data-atlas-changes="" onKeyDown={e => {
        if (expanded && !nav && e.key === 'Escape' && e.currentTarget.contains(e.target as Node)) { e.preventDefault(); setExpanded(false); toggleRef.current?.focus({ preventScroll: true }) }
      }}>
        {count > 0 && !nav && <ul className="ap-changes" hidden={!expanded} id={listId} ref={listRef} aria-label={t('changes', { count })}>
          {plan.changes.map((ch, idx) => {
            const valId = `${listId}-${idx}`
            const action = ch.enableChange === 'install-and-enable' ? t('install') : ch.enableChange === 'enable' ? t('enable') : ch.enableChange === 'disable' ? t('disable') : undefined
            const reqNames = ch.requiredBy.map(id => titlesById.get(id) ?? id).join(' · ')
            const depNames = ch.affectedDependents.map(id => titlesById.get(id) ?? id).join(' · ')
            const presetNames = ch.affectedPresets.map(id => presetsById.get(id) ?? id).join(' · ')
            return <li key={ch.itemId} data-change={ch.itemId} data-atlas-change={ch.itemId}>
              <span>{ch.title}</span>
              <span id={valId}>
                {!ch.stale && ch.currentOptionLabel && <>{ch.currentOptionLabel} → </>}<strong>{ch.optionLabel}</strong>
                {ch.stale ? <small className="ap-warning" data-stale="">{t('outdated')}</small> : <>
                  {action && <small>{action}</small>}
                  {reqNames && <small>{t('requiredByItems', { names: reqNames })}</small>}
                  {depNames && <small className="ap-warning">{t('affectsItems', { names: depNames })}</small>}
                  {presetNames && <small>{presetNames}</small>}
                </>}
              </span>
              {ch.explicit && <Button variant="ghost" size="sm" data-atlas-reset={ch.itemId} className="ap-icon" title={t('reset')}
                aria-label={`${t('reset')} · ${ch.title}`} aria-describedby={valId} onClick={e => { if (e.detail === 0) focusRow.current = idx; store.revertItem(ch.itemId) }}>
                <UndoIcon />
              </Button>}
            </li>
          })}
        </ul>}
        <div className="ap-row ap-controls">
          {editing && nav && count > 0 && <Button variant="ghost" className="ap-back" data-action="review" onClick={nav.toReview}>{t('draftShortcut', { count })}</Button>}
          {!editing && nav?.back && <Button variant="ghost" className="ap-back" data-action="back" onClick={nav.back}>{t('back')}</Button>}
          {count > 0 && !nav && <Button variant="ghost" ref={toggleRef} data-action="preview" data-atlas-details="" aria-expanded={expanded} aria-controls={listId} aria-description={blockedReason}
            onClick={e => { if (!expanded && e.detail === 0) focusRow.current = 0; setExpanded(!expanded) }}>
            {installing ? t(expanded ? 'hideCount' : 'showCount', { count }) : t(expanded ? 'hideChanges' : 'showChanges')}
            <IconChevronUpOutlineRegular className="ap-chevron" size={14} />
          </Button>}
          <div className="ap-actions" aria-live="polite">
            {editing && nav ? <>
              {nav.skip && <Button variant="ghost" data-action="skip" onClick={nav.skip.run}>{t(nav.skip.label)}</Button>}
              {nav.back && <Button variant="outline" data-action="back" onClick={nav.back}>{t('back')}</Button>}
              <Button variant="primary" data-action="next" onClick={nav.next}>{t('next')}</Button>
            </> : <>
              {(count > 0 || error) && <Button variant="outline" data-action="cancel" data-atlas-cancel="" title={t('discard')} onClick={() => void store.cancel()}>{t('cancel')}</Button>}
              {nav && !count && <Button variant="primary" data-action="finish" onClick={nav.finish}>{t('finish')}</Button>}
              {count > 0 && (installing && canApply
                ? <InstallModal store={store} t={t} installs={plan.installs} badge={badge} onApply={(ticket, resolved) => void store.apply(ticket, resolved)} />
                : <Button variant="primary" data-action="apply" data-atlas-apply="" title={blockedReason} disabled={!canApply} onClick={() => void store.apply()}>
                  {installing ? t('reviewInstall') : t('applyCount', { count })}
                </Button>)}
            </>}
          </div>
        </div>
      </div>}
      {blockedReason && !showFeedback && <p className="ap-message ap-error" role="alert"><StateDot state="warning" /><span>{blockedReason}</span></p>}
      {state.errorDetail && (blockedReason || notice?.status === 'unverified') && <pre className="ap-outcome-detail" data-atlas-error-detail="">{state.errorDetail}</pre>}
    </>}
  </div>
}

export function StandaloneProfile({ store, state, t, locale = 'en', canToggle, canInstall, open, openUniverse, inList, close, universe, page, service, guide, allowGuide = true, spotlight, startDraft, device }: {
  store: Store; state: StandaloneStoreState; t: Translate; locale?: string; canToggle: boolean; canInstall: boolean
  /** The platform of this device. Settings for other platforms wait at the bottom of the page. */
  device?: Platform
  /** Guide stays in Settings; Universe side-by-side and narrow Profile tab hide the Guide tab. */
  allowGuide?: boolean
  spotlight?: Spotlight
  open?: (owner?: string) => void; openUniverse?: () => void; close: () => void; universe?: UniverseActions
  /** Whether `open` stays on this page and unfolds the plugin in the list. */
  inList: boolean
  /** The whole page and the Universe service, to lead to entries on either side. */
  page: RefObject<HTMLElement | null>; service?: unknown
  guide: Guide; startDraft?: (prompt: string) => void
}) {
  const id = useId(), [query, setQuery] = useState(''), inputRef = useRef<HTMLInputElement>(null)
  const [surfaceFilter, setSurfaceFilter] = useState<SurfaceId | undefined>(undefined)
  const [surfaceOpen, setSurfaceOpen] = useState(false)
  const surfaceTriggerRef = useRef<HTMLButtonElement>(null), surfacePopRef = useRef<HTMLDivElement>(null)
  const [tweaksOnly, setTweaksOnly] = useState(false)
  /** Whether the view switch shares the line of the search field, measured whenever a search begins. */
  const [beside, setBeside] = useState(false)
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({})
  const sLabels = useMemo(() => surfaceLabels(locale), [locale])
  const { view: rawView, phase, step, tip, declined, visited, universeDismissed, presetsFolded } = useSyncExternalStore(guide.subscribe, guide.snapshot)
  const view: ProfileView = allowGuide ? rawView : 'all'
  useEffect(() => {
    if (!surfaceOpen || view !== 'all' || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (!target || surfaceTriggerRef.current?.contains(target) || surfacePopRef.current?.contains(target)) return
      setSurfaceOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setSurfaceOpen(false)
      surfaceTriggerRef.current?.focus({ preventScroll: true })
    }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [surfaceOpen, view])
  const askRef = useRef<HTMLHeadingElement>(null), viewRef = useRef<HTMLButtonElement>(null)
  // Leaving a control that goes away moves the focus to what replaces it.
  const arrive = useRef<'ask' | 'view' | undefined>(undefined)
  useLayoutEffect(() => {
    const target = arrive.current === 'ask' ? askRef.current : arrive.current ? viewRef.current : undefined
    arrive.current = undefined
    target?.focus()
  }, [view, phase, step, query])
  const { mode, snapshot, plan, busy, refreshing } = state
  const handledNotice = useRef(state.notice)
  useEffect(() => {
    if (state.notice === handledNotice.current) return
    handledNotice.current = state.notice
    if (view !== 'guide' || state.notice?.status !== 'applied') return
    if (phase === 'steps' && (state.lastApplied?.appliedItemIds.length ?? 0) > 0) guide.complete()
    else guide.remember()
  }, [view, phase, state.notice, state.lastApplied, guide])
  const [target, setTarget] = useState<string>()
  const locate = useLink(mode === 'standalone' && plan ? service : undefined, close, (owner, turn) => {
    const entries = snapshot ? entriesOf(snapshot, owner) : []
    if (!entries.length) return
    const index = turn % entries.length, { selector, title } = entries[index]
    // Only this view has every entry, and only without active filters.
    if (view !== 'all') guide.show('all')
    setQuery(''); setSurfaceFilter(undefined); setTweaksOnly(false)
    setTarget(selector)
    return { title, index, total: entries.length }
  })
  useLayoutEffect(() => {
    const row = target && page.current?.querySelector<HTMLElement>(target)
    if (!page.current || !row) return
    setTarget(undefined)
    point(page.current, row)
  }, [target, view, query, surfaceFilter, tweaksOnly, page])
  const locked = busy || Boolean(refreshing)
  const toggleDisabled = locked || !canToggle || state.error === 'unverified'

  if (mode === 'loading') return <><p className="ap-message" role="status"><StateDot state="ongoing" />{t('loading')}</p><Suggestions tools={universe} t={t} busy={busy} close={close} /></>
  if (mode === 'failed' || !snapshot || !plan) {
    return <>
      <p className="ap-message" role="status"><StateDot state="warning" />{t('deviceLoadFailed')}</p>
      {state.errorDetail && <pre className="ap-outcome-detail" data-atlas-error-detail="">{state.errorDetail}</pre>}
      <div className="ap-actions"><Button variant="outline" size="sm" data-action="retry" onClick={() => void store.refresh()}>{t('retry')}</Button></div>
      <Suggestions tools={universe} t={t} busy={busy} close={close} />
    </>
  }

  const searching = Boolean(query.trim())
  const previewTerms = [t('preview'), t('start'), t('open'), '布局预览', '示意图', 'layout preview']
  const matched = searchPlan(snapshot, query, Object.fromEntries([
    ...LAYOUT_PREVIEW_ITEMS.map(k => [k, previewTerms] as const),
    ...snapshot.items.flatMap(i => i.platforms ? [[i.id, i.platforms.map(p => t(PLATFORM_LABEL[p]))] as const] : []),
  ]))
  const detailsProps = (key: string, defaultOpen: boolean) => ({
    open: searching || (openMap[key] ?? defaultOpen),
    onToggle: (e: SyntheticEvent<HTMLDetailsElement>) => {
      if (searching) return
      const next = e.currentTarget.open
      setOpenMap(prev => (prev[key] ?? defaultOpen) === next ? prev : { ...prev, [key]: next })
    },
  })
  const titlesById = new Map(snapshot.items.map(i => [i.id, i.title]))
  const platformsOf = itemPlatforms(snapshot)
  const isCautioned = (item: SnapshotItem) => plan.items[item.id].cautioned.length > 0
  const presetsById = new Map(snapshot.presets.map(p => [p.id, p.title]))
  const visiblePresets = plan.presets.filter(p => matched.presetIds.has(p.preset.id))
  // A switch for the whole collection would turn on what its cautioned members change. Without it every member stands alone.
  const visibleCollections = plan.collections.filter(c => c.members.length > 0 && !c.members.some(isCautioned) && matched.collectionIds.has(c.collection.id))
  const inCollection = new Set(visibleCollections.flatMap(c => c.members.map(m => m.id)))

  const detailLabel = t(inList ? 'showInList' : 'detailOnly'), DetailIcon = inList ? IconFlatListOutlineRegular : IconRightUpOutlineRegular
  const detailBtn = (owner: string, title: string, installed: boolean) => installed && open ? (
    <Button variant="ghost" size="sm" className="ap-icon" data-atlas-profile-detail={owner} title={`${detailLabel} · ${title}`} aria-label={`${detailLabel} · ${title}`} onClick={() => open(owner)}>
      <DetailIcon size={16} />
    </Button>
  ) : null

  const incompatBanner = (owner: string) => universe?.incompatible.has(owner) ? (
    <div className="ap-row" data-atlas-incompatible={owner}>
      <span className="ap-message" role="status"><StateDot state="warning" />{t('incompatiblePlugin')}</span>
      <Button variant="ghost" size="sm" data-action="universe" disabled={busy} onClick={() => { if (universe.maintain(owner)) close() }}>
        {t('viewUniverse')}<IconRightUpOutlineRegular size={14} />
      </Button>
    </div>
  ) : null

  /** Covers a row while the list beside this page is linked. The row then leads there, and its controls stay above. */
  const locator = (id: string, title: string, owners: readonly string[]) => locate && <button type="button" className="ap-locate"
    data-atlas-locate={id} aria-label={t('locate', { title })} onClick={() => locate(id, owners)} />

  /** What to know before turning this on, in the words of its plugin. */
  const cautionNotes = (cautioned: readonly SnapshotItem[], self?: string) => cautioned.flatMap(item => (item.cautions ?? []).flatMap(c => c.kind === 'impact'
    ? [<small key={item.id} className="ap-caution"><strong>{item.id === self ? t('cautionImpact') : item.title}</strong>{c.text}</small>] : []))

  /** What the plugin is made for, as icons beside the title. The heading of a platform section already tells it. */
  const platformIcons = ({ platforms }: SnapshotItem, section?: Platform) => {
    if (!platforms || platforms.every(p => p === section)) return null
    const label = t('platformNote', { names: platforms.map(p => t(PLATFORM_LABEL[p])).join(' · ') })
    return <span className="ap-platforms" role="img" aria-label={label} title={label} data-atlas-made-for={platforms.join(' ')}>
      {platforms.map(p => <PlatformIcon key={p} platform={p} size={14} />)}
    </span>
  }

  /** `noted` adds what the plugin asks users to know. Its first setting in a list carries it for the rest. */
  function renderItem(ev: ItemEvaluation, noted = false, section?: Platform) {
    const { item, bundle, previewOption, savedPrefs, writablePrefs, explicitDraft, pending, stale, blocked, cautioned } = ev
    const cover = locator(item.id, item.title, [item.owner]), note = noted && cautionNotes(cautioned, item.id), icons = platformIcons(item, section)
    if (item.control === 'detail') {
      return <div key={item.id} className="ap-row ap-link" data-atlas-item={item.id} data-state={bundle.rowState}>
        {cover}
        <span className="ap-copy">
          {item.imageUrl && <img className="ap-item-image" src={item.imageUrl} alt="" />}
          <span>{item.title}{icons}{item.description && <small>{item.description}</small>}{note}{item.problem && <small className="ap-warning">{item.problem}</small>}{incompatBanner(item.owner)}</span>
        </span>
        {detailBtn(item.owner, item.title, bundle.installed)}
      </div>
    }
    if (item.control === 'switch') {
      const reqNames = item.options.find(o => o.id === 'on')?.requires.map(r => titlesById.get(r.item) ?? r.item).join(' · ')
      const status = [!bundle.installed && t('absent'), bundle.installed && bundle.rowState !== 'active' && t('stopped'), pending && t('pending')].filter(Boolean).join(' · ')
      return <div key={item.id} className="ap-feature" data-atlas-item={item.id} data-state={bundle.rowState}>
        {cover}
        <div className="ap-toggle">
          <div className="ap-row-tools">{detailBtn(item.owner, item.title, bundle.installed)}</div>
          <label>
            <span className="ap-copy">
              {item.imageUrl && <img className="ap-item-image" src={item.imageUrl} alt="" />}
              <span>
                {item.title}{icons}{status && <span className={`ap-state${pending ? ' ap-pending' : ''}`}>{status}</span>}
                {item.description && <small>{item.description}</small>}
                {note}
                {reqNames && <small>{t('requiresItems', { names: reqNames })}</small>}
                {(stale || blocked) && <small className="ap-warning">{stale ? t('outdated') : blocked}</small>}
              </span>
            </span>
            <Switch label={item.title} checked={previewOption?.id === 'on'} disabled={toggleDisabled || Boolean(item.problem)}
              onChange={on => store.selectItem(item.id, on ? 'on' : 'off')} />
          </label>
        </div>
        {incompatBanner(item.owner)}
      </div>
    }
    const pureDev = item.scopes.device && !item.scopes.enabled && !item.scopes.profile
    const primary = item.preferences[0], saved = primary ? savedPrefs[primary.id] : undefined
    const displayOpt = findMatchingOption(item, bundle.rowState === 'active', savedPrefs, false)
    const pressed = explicitDraft?.optionId ?? ev.impliedOption?.id ?? displayOpt?.id
    const itemErr = state.devicePrefs[item.id]?.error ?? (stale ? 'stale' : undefined)
    const devWritable = item.preferences.filter(p => p.scope === 'device').every(p => writablePrefs[p.id] && savedPrefs[p.id]?.state !== 'unavailable')
    const ownerStagedOn = Object.values(plan!.items).some(other =>
      other.item.owner === item.owner
      && rowModuleName(other.item.owner, other.item.row) === rowModuleName(item.owner, item.row)
      && other.previewOption?.target.enabled === true)
    const disabled = locked || Boolean(item.problem) || state.error === 'unverified' || Boolean(itemErr)
      || (pureDev ? (bundle.rowState === 'active' ? !devWritable : !ownerStagedOn || !canToggle) : !canToggle)
    const savedLabel = primary && saved && saved.state !== 'unavailable' ? [saved.state === 'explicit' ? t('deviceSaved') : t('deviceDefault'), displayOpt?.label].filter(Boolean).join(' · ') : undefined
    const statusMsg = pureDev
      ? (bundle.rowState !== 'active' ? t(ownerStagedOn ? 'preferencePendingEnable' : 'preferenceRunHint') : saved?.state === 'unavailable' ? t('preferenceUnavailable') : savedLabel)
      : (!bundle.installed ? t('absent') : savedLabel)
    return <div key={item.id} className="ap-feature" data-atlas-item={item.id} data-state={bundle.rowState}>
      {cover}
      <div className="ap-wide" data-atlas-device={item.scopes.device ? item.id : undefined} data-saved={saved?.state ?? (item.scopes.device ? 'unavailable' : undefined)}
        data-value={saved && 'value' in saved ? String(saved.value) : undefined} data-draft={explicitDraft?.optionId} data-error={itemErr}>
        <div className="ap-row ap-pref">
          <span className="ap-copy">{item.imageUrl && <img className="ap-item-image" src={item.imageUrl} alt="" />}<span>{item.title}{icons}{pending && <span className="ap-state ap-pending">{t('pending')}</span>}</span></span>
          <div className="ap-segments" role="group" aria-label={item.title}>
            {item.options.map(o => <button key={o.id} type="button" data-option={o.id} data-view-option={item.scopes.device ? o.id : undefined}
              aria-pressed={pressed === o.id} disabled={disabled} onClick={() => store.selectItem(item.id, o.id)}>{o.label}</button>)}
          </div>
        </div>
        {incompatBanner(item.owner)}
        {item.description && !(pureDev && universe?.incompatible.has(item.owner)) && <small>{item.description}</small>}
        {note}
        <div className="ap-row ap-device-status"><p role="status">{statusMsg}</p>{detailBtn(item.owner, item.title, bundle.installed)}</div>
        {itemErr && <p role="alert" className="ap-warning">{t(itemErr === 'unverified' ? 'deviceUnverified' : 'deviceStale')}</p>}
      </div>
    </div>
  }

  function renderCollection(c: CollectionEvaluation) {
    const descId = `${id}-col-${c.collection.id}`
    const st = c.previewState === 'on' ? 'all' : c.previewState === 'partial' ? 'some' : 'none'
    const sub = c.previewState === 'on' ? t('allOn') : c.previewState === 'off' ? t('allOff') : c.members.filter(m => plan!.items[m.id]?.previewOption?.id === 'on').map(m => m.title).join(' · ') || t('partial')
    return <details key={c.collection.id} className="ap-composite" data-collection={c.collection.id}
      {...detailsProps(`c:${c.collection.id}`, false)}>
      <CompositeSummary state={st} label={c.collection.title} describedBy={descId}
        disabled={toggleDisabled} onChange={all => store.toggleCollection(c.collection.id, all)}>
        <IconChevronUpOutlineRegular className="ap-chevron" size={14} />
        <span>{c.collection.title}<small id={descId} className={c.pending ? 'ap-pending' : undefined}>{sub}</small></span>
      </CompositeSummary>
      {c.members.map(m => renderItem(plan!.items[m.id]))}
    </details>
  }

  function renderPreset(
    { preset, previewState, pending, requiredItemIds, installOwners, sharedInstallOwners, additionalInstallOwners, surfaces, cautioned }: PresetEvaluation,
    hover?: { onEnter: () => void; onLeave: () => void; onToggle?: () => void },
  ) {
    const primarySurface = surfaces.find(s => s !== 'none')
    const sharedSet = new Set(sharedInstallOwners)
    const installBadge = !installOwners.length ? undefined
      : sharedInstallOwners.length > 0
        ? (additionalInstallOwners.length > 0
          ? t('sharedInstallNote', { shared: sharedInstallOwners.length, extra: additionalInstallOwners.length })
          : t('sharedInstallOnly', { shared: sharedInstallOwners.length }))
        : t('willInstallCount', { count: installOwners.length })
    const meta = [previewState === 'partial' && t('partial'), pending && t('pending')].filter(Boolean).join(' · ')
    return <div key={preset.id} className="ap-scene" data-preset={preset.id} data-state={previewState}
      onMouseEnter={hover?.onEnter} onMouseLeave={hover?.onLeave} onFocus={hover?.onEnter} onBlur={hover?.onLeave}>
      {locator(preset.id, preset.title, ownersOf(preset.members))}
      <Checkbox label={preset.title} checked={previewState === 'on'} indeterminate={previewState === 'partial'}
        disabled={toggleDisabled} onChange={() => { hover?.onToggle?.(); store.togglePreset(preset.id, previewState !== 'on') }} />
      <small>{preset.description}</small>
      {cautionNotes(cautioned)}
      <div className="ap-chips">
        {requiredItemIds.map(mid => {
          const ev = plan!.items[mid]
          if (!ev) return null
          const icon = iconDataUri(ev.item.owner), isShared = sharedSet.has(ev.item.owner)
          return <span key={mid} className={`ap-chip${isShared ? ' ap-chip-shared' : ''}${ev.bundle.installed ? ' ap-chip-have' : ''}`}>
            {icon && <img src={icon} alt="" />}<span>{ev.item.title}</span>
          </span>
        })}
      </div>
      {(installBadge || primarySurface || meta) && <div className="ap-scene-foot">
        {installBadge && <span>{installBadge}</span>}
        {primarySurface && <span>{t('filterLocationActive', { name: sLabels[primarySurface] })}</span>}
        {meta && <span className={pending ? 'ap-pending' : undefined}>{meta}</span>}
      </div>}
    </div>
  }

  function tipAction({ prompt, plugin }: Tip, onScreen: readonly string[] = [], allowUniverseJump = true): TipAction | undefined {
    if (prompt) return startDraft && { label: t('draftRule'), run: () => startDraft(t(prompt)) }
    if (!plugin) return
    const item = snapshot!.items.find(i => i.owner === plugin)
    if (item) return onScreen.includes(item.id) ? undefined : { label: item.title, run: () => { arrive.current = 'view'; setQuery(item.title); guide.show('all') } }
    if (allowUniverseJump && universe?.offers(plugin)) return { label: t('viewUniverse'), run: () => { if (universe.open(plugin)) close() } }
  }

  const showUniverseBanner = !snapshot.bundles[UNIVERSE_OWNER]?.installed && !service
  const viewSwitch = allowGuide ? <div className="ap-segments ap-views" role="group" aria-label={t('viewLabel')}>
    {(['guide', 'all'] satisfies ProfileView[]).map(value => <button key={value} ref={view === value ? viewRef : undefined} type="button"
      data-atlas-view={value} aria-pressed={view === value} onClick={() => guide.show(value)}>{t(value === 'guide' ? 'guide' : 'allSettings')}</button>)}
  </div> : null
  const bar = (nav?: GuideNav) => <StandaloneBar key={nav ? nav.review ? 'review' : 'steps' : 'all'} store={store} state={state} plan={plan} t={t}
    canToggle={canToggle} canInstall={canInstall} titlesById={titlesById} presetsById={presetsById} nav={nav} badge={workflowBadge(service)} />

  if (view === 'guide') {
    const go = (next: number, markVisited?: string) => { arrive.current = 'ask'; guide.go(next, markVisited) }
    const needsSetup = snapshot.items.some(i => i.source === 'installed' && i.control === 'detail' && i.group === SETUP_GROUP && !isCautioned(i))
    const common = new Set(commonPresets(snapshot, device).map(p => p.id))
    const canQuickSelect = !toggleDisabled && plan.presets.some(p => common.has(p.preset.id) && p.previewState !== 'on')
    // A step can lose its choices between visits. The next one that still has some stands in.
    const steps = openSteps(plan, device), current = steps.find(i => i >= step) ?? REVIEW_STEP
    const position = steps.indexOf(current), curStep = STEPS[current]
    const showBar = phase === 'steps'
    return <>
      <div className="ap-toolbar">{viewSwitch}</div>
      <GuideView phase={phase} index={current} steps={steps} snapshot={snapshot} plan={plan} device={device} t={t} locale={locale} busy={busy}
        declined={declined} visited={visited} lastApplied={state.lastApplied} askRef={askRef}
        onStart={() => { arrive.current = 'ask'; guide.start() }}
        onQuickCommon={canQuickSelect ? () => { store.selectRecommended(device); go(REVIEW_STEP) } : undefined}
        onBrowseAll={() => { arrive.current = 'view'; guide.finish() }}
        go={next => go(next)}
        onDeclineStep={(stepId, activeIds) => {
          guide.setDeclined(stepId, true)
          if (activeIds.length) store.toggleGroup(activeIds, false, `decline:${stepId}`)
        }}
        onClearDecline={stepId => guide.setDeclined(stepId, false)}
        tipAction={(tipItem, onScreen) => tipAction(tipItem, onScreen, false)}
        renderPreset={renderPreset}
        renderItem={renderItem}
        onRevertItem={itemId => store.revertItem(itemId)}
        onTakeMeThere={(stops, idx) => { close(); spotlight?.start(stops, idx) }}
        onRestorePrevious={state.lastApplied?.baseline.length ? () => { store.restoreLastApplied(); go(REVIEW_STEP) } : undefined}
        onFinishDone={() => { arrive.current = 'view'; guide.finish() }}
        onOpenRelated={owner => {
          const item = snapshot.items.find(i => i.owner === owner)
          if (item) { arrive.current = 'view'; setQuery(item.title); guide.show('all') }
          else if (universe?.open(owner)) close()
        }}
        more={needsSetup ? () => {
          arrive.current = 'view'
          setOpenMap(prev => ({ ...prev, [`g:${SETUP_GROUP}`]: true }))
          guide.show('all')
        } : undefined} />
      {showBar && bar({
        review: current === REVIEW_STEP,
        back: position > 0 ? () => go(steps[position - 1]) : undefined,
        next: () => go(steps[position + 1], curStep.id),
        // Skipping leaves every page under this label behind.
        skip: curStep.kind === 'review' ? undefined : {
          label: curStep.kind === 'boost' ? 'skipBoost' : 'skipQuestion',
          run: () => go(steps.slice(position).find(i => STEPS[i].label !== curStep.label) ?? REVIEW_STEP, curStep.id),
        },
        toReview: () => go(REVIEW_STEP, curStep.id),
        finish: () => { arrive.current = 'view'; guide.finish() },
      })}
    </>
  }

  // ---- All Settings (unified 8-purpose groups + location filter + tweaks-only pill + bottom platform section) ----
  const filtering = searching || Boolean(surfaceFilter) || tweaksOnly
  const matchesSurface = (surfaces: readonly SurfaceId[] | undefined) => !surfaceFilter || (surfaces ?? ['none']).includes(surfaceFilter)
  const matchesItem = (i: SnapshotItem) => matched.itemIds.has(i.id) && matchesSurface(i.surface) && (!tweaksOnly || Boolean(i.tweak))
  // Everything outside the cautioned section can be turned on without a second thought.
  const worryFree = (i: SnapshotItem) => !isCautioned(i) && matchesItem(i)

  const surfaceCounts: Partial<Record<SurfaceId, number>> = {}
  for (const i of snapshot.items) {
    if (!matched.itemIds.has(i.id) || (tweaksOnly && !i.tweak)) continue
    for (const s of i.surface ?? ['none']) surfaceCounts[s] = (surfaceCounts[s] ?? 0) + 1
  }

  const shownPresets = tweaksOnly ? [] : visiblePresets.filter(p => matchesSurface(p.surfaces))
  const mainPresets = shownPresets.filter(p => !p.cautioned.length && !presetPlatforms(p.preset.members, platformsOf))
  const knownGroups = new Set(snapshot.groups.map(g => g.id))
  const sections = snapshot.groups.flatMap(g => {
    const cols = tweaksOnly ? [] : visibleCollections.filter(c => c.collection.group === g.id && c.members.some(m => matchesItem(m)))
    const colMembers = new Set(cols.flatMap(c => c.members.map(m => m.id)))
    const items = snapshot.items.filter(i => i.group === g.id && !i.platforms && worryFree(i) && !colMembers.has(i.id)).map(i => plan.items[i.id])
    return cols.length || items.length ? [{ id: g.id, title: g.title, cols, items, hasInstalled: cols.length > 0 || items.some(e => e.item.source === 'installed') }] : []
  })
  const ungroupedCols = tweaksOnly ? [] : visibleCollections.filter(c => (!c.collection.group || !knownGroups.has(c.collection.group)) && c.members.some(m => matchesItem(m)))
  const ungroupedItems = snapshot.items.filter(i => (!i.group || !knownGroups.has(i.group)) && !i.platforms && worryFree(i) && !inCollection.has(i.id)).map(i => plan.items[i.id])
  const visibleProblems = filtering ? [] : snapshot.problems.filter(p => !query.trim() || `${p.title} ${p.owner}`.toLowerCase().includes(query.trim().toLowerCase()))
  if (ungroupedCols.length || ungroupedItems.length || visibleProblems.length) {
    sections.push({ id: 'other', title: t('otherGroup'), cols: ungroupedCols, items: ungroupedItems, hasInstalled: true })
  }
  const installedSectionCount = sections.filter(s => s.hasInstalled).length
  // A setting made for other devices changes nothing here. It waits with its platform, whatever it would change there.
  const cautionsHere = (cautioned: readonly SnapshotItem[], platforms: readonly Platform[] | undefined) => cautioned.length > 0 && suits(platforms, device)
  const platformSections = [...PLATFORMS].sort((a, b) => Number(b === device) - Number(a === device)).flatMap(platform => {
    const presets = shownPresets.filter(p => !cautionsHere(p.cautioned, presetPlatforms(p.preset.members, platformsOf))
      && homePlatform(presetPlatforms(p.preset.members, platformsOf), device) === platform)
    const items = snapshot.items.filter(i => homePlatform(i.platforms, device) === platform && matchesItem(i)
      && !cautionsHere(plan.items[i.id].cautioned, i.platforms) && !inCollection.has(i.id)).map(i => plan.items[i.id])
    return presets.length || items.length ? [{ platform, presets, items }] : []
  })
  const cautionSections = (['impact', 'experimental'] as const).flatMap(kind => {
    const presets = shownPresets.filter(p => cautionsHere(p.cautioned, presetPlatforms(p.preset.members, platformsOf)) && cautionKind(p.cautioned) === kind)
    const items = snapshot.items.filter(i => cautionsHere(plan.items[i.id].cautioned, i.platforms) && cautionKind(plan.items[i.id].cautioned) === kind && matchesItem(i))
      .map(i => plan.items[i.id])
    return presets.length || items.length ? [{ kind, presets, items }] : []
  })

  /** Settings of one package stand together, so the first carries the note for all of them. */
  const leads = (items: readonly ItemEvaluation[], i: number) => items[i - 1]?.item.owner !== items[i].item.owner

  /** What a folded title still tells: how many are on, and how many wait to be applied. */
  const foldNote = (on: readonly boolean[], entries: readonly { pending: boolean }[]) => {
    const count = entries.filter(e => e.pending).length
    return <small>
      {on.length > 0 && t('groupOnCount', { on: on.filter(Boolean).length, total: on.length })}{on.length > 0 && count > 0 && ' · '}
      {count > 0 && <span className="ap-pending">{t('pendingCount', { count })}</span>}
    </small>
  }

  return <>
    <div className="ap-toolbar" data-beside={beside ? '' : undefined}>
      {viewSwitch}
      <div className="ap-filter-bar">
        <div className="ap-search">
          <IconSearchOutlineRegular size={14} />
          <input ref={inputRef} type="search" data-atlas-search="" value={query} onChange={e => setQuery(e.currentTarget.value)}
            onFocus={e => {
              const field = e.currentTarget.closest<HTMLElement>('.ap-filter-bar'), views = field?.previousElementSibling as HTMLElement | null | undefined
              setBeside(Boolean(field && views && views.offsetTop === field.offsetTop))
            }}
            onKeyDown={e => { if (e.key === 'Escape' && query) { e.stopPropagation(); e.preventDefault(); setQuery('') } }}
            placeholder={t('searchSettings')} aria-label={t('searchSettings')} />
          {query && <button type="button" aria-label={t('clearSearch')} onClick={() => { setQuery(''); inputRef.current?.focus() }}>
            <IconCloseOutlineRegular size={14} />
          </button>}
        </div>
        <div className="ap-filter-controls">
          <button ref={surfaceTriggerRef} type="button" className={`ap-pill${surfaceFilter ? ' on' : ''}`} data-atlas-filter-surface=""
            aria-expanded={surfaceOpen} aria-label={surfaceFilter && t('filterLocationActive', { name: sLabels[surfaceFilter] })}
            onClick={() => setSurfaceOpen(o => !o)}>
            {surfaceFilter ? sLabels[surfaceFilter] : t('filterLocation')}<IconChevronDownOutlineRegular size={12} />
          </button>
          <button type="button" className={`ap-pill${tweaksOnly ? ' on' : ''}`} data-atlas-filter-tweaks=""
            aria-pressed={tweaksOnly} onClick={() => setTweaksOnly(v => !v)}>
            {t('filterTweaksOnly')}
          </button>
        </div>
      </div>
    </div>
    {surfaceOpen && <div ref={surfacePopRef} className="ap-surface-pop" data-atlas-surface-popover="">
      <DshMap counts={surfaceCounts} selected={surfaceFilter} labels={sLabels} size="lg" ariaLabel={t('filterLocation')}
        onSelect={s => { setSurfaceFilter(prev => prev === s ? undefined : s); setSurfaceOpen(false) }} />
      <div className="ap-surface-side">
        <p>{t('filterLocationHint')}</p>
        <div className="ap-chips">
          {NON_CANVAS_SURFACES.map(s => <button key={s} type="button"
            className={`ap-chip ap-chip-btn${surfaceFilter === s ? ' on' : ''}`} data-surface-choice={s}
            onClick={() => { setSurfaceFilter(prev => prev === s ? undefined : s); setSurfaceOpen(false) }}>
            {sLabels[s]}{surfaceCounts[s] ? ` ${surfaceCounts[s]}` : ''}
          </button>)}
        </div>
        {surfaceFilter && <button type="button" className="ap-link-btn" onClick={() => { setSurfaceFilter(undefined); setSurfaceOpen(false) }}>{t('filterClear')}</button>}
      </div>
    </div>}
    {!universeDismissed && <UniverseBanner show={showUniverseBanner} onDismiss={guide.dismissUniverse}
      store={store} t={t} canInstall={canInstall} locked={locked} openUniverse={openUniverse} openPlugins={open ? () => open() : undefined} />}
    {!mainPresets.length && !sections.length && !cautionSections.length && !platformSections.length && <p className="ap-message">{t('noMatches')}</p>}
    {mainPresets.length > 0 && <details className="ap-scenes" data-atlas-presets="" open={filtering || !presetsFolded}
      onToggle={e => { if (!filtering) guide.foldPresets(!e.currentTarget.open) }}>
      {/* The click comes before the change. The page itself knows the state even when two clicks outrun the toggle event. */}
      <summary onClick={e => { if (!filtering) guide.rememberFold(e.currentTarget.closest('details')!.open) }}>
        <h3>{t('workspaceHeading')}</h3>
        <IconChevronUpOutlineRegular className="ap-chevron" size={14} />
        {foldNote(mainPresets.map(p => p.previewState === 'on'), mainPresets)}
      </summary>
      <div className="ap-scene-list">
        {mainPresets.map(p => renderPreset(p))}
      </div>
    </details>}
    {sections.length > 0 && <section className="ap-more" data-atlas-groups="">
      <h3 className="ap-heading">{t('adjust')}</h3>
      <div className="ap-section">
        {sections.map(sec => {
          const switchItems = [
            ...sec.items.filter(e => e.item.control === 'switch' && !e.item.problem),
            ...sec.cols.flatMap(c => c.members.map(m => plan.items[m.id]).filter(e => e && e.item.control === 'switch' && !e.item.problem)),
          ]
          const onCount = switchItems.filter(e => e.previewOption?.id === 'on').length
          const pendingCount = sec.items.filter(e => e.pending).length + sec.cols.reduce((n, c) => n + c.members.filter(m => plan.items[m.id]?.pending).length, 0)
          const defaultOpen = filtering || (sec.hasInstalled && installedSectionCount <= 3)
          const groupToggleIds = switchItems.map(e => e.item.id)
          const triState = !groupToggleIds.length ? undefined : onCount === groupToggleIds.length ? 'all' : onCount === 0 ? 'none' : 'some'
          const countLabel = groupToggleIds.length > 0 ? t('groupOnCount', { on: onCount, total: groupToggleIds.length }) : undefined
          const descId = `${id}-grp-${sec.id}`
          return <details key={sec.id} className={`ap-group ap-item${triState ? ' ap-composite' : ''}`} data-group={sec.id}
            {...detailsProps(`g:${sec.id}`, defaultOpen)}>
            {triState ? <CompositeSummary state={triState} label={sec.title} describedBy={descId} disabled={toggleDisabled}
              onChange={all => store.toggleGroup(groupToggleIds, all, `group:${sec.id}`)}>
              <IconChevronUpOutlineRegular className="ap-chevron" size={14} />
              <span>{sec.title}<small id={descId}>
                {countLabel}{pendingCount > 0 && <>{' · '}<span className="ap-pending">{t('pendingCount', { count: pendingCount })}</span></>}
              </small></span>
            </CompositeSummary> : <summary>
              <IconChevronUpOutlineRegular className="ap-chevron" size={14} />
              <span>{sec.title}</span>
              {pendingCount > 0 && <small className="ap-pending">{t('pendingCount', { count: pendingCount })}</small>}
            </summary>}
            <StandaloneLayoutPreview groupId={sec.id} visibleItems={sec.items} plan={plan} t={t} />
            {sec.cols.map(renderCollection)}
            {sec.items.map(ev => renderItem(ev))}
            {sec.id === 'other' && visibleProblems.map(p => <div key={p.owner} className="ap-row ap-link" data-atlas-problem={p.owner}>
              {locator(p.owner, p.title, [p.owner])}
              <span>{p.title}<small className="ap-warning">{p.reason}</small></span>{detailBtn(p.owner, p.title, true)}
            </div>)}
          </details>
        })}
      </div>
    </section>}
    <TipSection tip={TIPS[tip]} action={tipAction(TIPS[tip])} t={t} busy={busy} next={guide.nextTip} />
    <Suggestions tools={universe} t={t} busy={busy} close={close} />
    {universeDismissed && <UniverseBanner show={showUniverseBanner} variant="quiet"
      store={store} t={t} canInstall={canInstall} locked={locked} openUniverse={openUniverse} openPlugins={open ? () => open() : undefined} />}
    {cautionSections.length > 0 && <section className="ap-more" data-atlas-cautions="">
      <div className="ap-tweaks-head">
        <h3>{t('cautionHeading')}</h3>
        <p>{t('cautionDesc')}</p>
      </div>
      <div className="ap-section">
        {cautionSections.map(({ kind, presets, items }) => {
          const switches = items.filter(e => e.item.control === 'switch' && !e.item.problem)
          return <details key={kind} className="ap-group ap-item" data-caution={kind} {...detailsProps(`w:${kind}`, filtering)}>
            <summary><IconChevronUpOutlineRegular className="ap-chevron" size={14} /><span>{t(CAUTION_LABEL[kind])}</span>
              {foldNote(switches.map(e => e.previewOption?.id === 'on'), items)}</summary>
            {presets.length > 0 && <div className="ap-scene-list">{presets.map(p => renderPreset(p))}</div>}
            {items.map((ev, i) => renderItem(ev, leads(items, i)))}
          </details>
        })}
      </div>
    </section>}
    {platformSections.length > 0 && <section className="ap-more" data-atlas-platforms="">
      <div className="ap-tweaks-head">
        <h3>{t('platformHeading')}</h3>
        <p>{t('platformDesc')}</p>
      </div>
      <div className="ap-section">
        {platformSections.map(({ platform, presets, items }) => {
          const here = platform === device, pendingCount = items.filter(e => e.pending).length
          const note = [here && t('thisDevice'), pendingCount > 0 && t('pendingCount', { count: pendingCount })].filter(Boolean).join(' · ')
          return <details key={platform} className="ap-group ap-item" data-platform={platform} {...detailsProps(`p:${platform}`, filtering || here)}>
            <summary><IconChevronUpOutlineRegular className="ap-chevron" size={14} />
              <span className="ap-platforms"><PlatformIcon platform={platform} size={14} /></span><span>{t(PLATFORM_LABEL[platform])}</span>
              {note && <small className={pendingCount > 0 ? 'ap-pending' : undefined}>{note}</small>}</summary>
            {presets.length > 0 && <div className="ap-scene-list">{presets.map(p => renderPreset(p))}</div>}
            {items.map((ev, i) => renderItem(ev, leads(items, i), platform))}
          </details>
        })}
      </div>
    </section>}
    {bar()}
  </>
}
