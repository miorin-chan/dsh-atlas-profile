import { Button, IconCheckCircleOutlineRegular, IconCheckOutlineRegular, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState, type ReactNode, type Ref } from 'react'
import { suggestable, type EvaluatedPlan, type PlannedChange, type PresetEvaluation, type StandaloneSnapshot } from '../lib/planner.js'
import { presetPlatform, suits, type Platform } from '../lib/platform.js'
import type { AppliedSummary } from '../lib/standalone-store.js'
import { surfaceLabels, type SurfaceId } from '../lib/surfaces.js'
import { DshMap, type MapPin } from './dsh-map.js'
import type { GuidePhase } from './guide-state.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { PRESET_ICONS } from './preset-icons.js'
import { LAYOUT_GROUP, StandaloneLayoutPreview, WIDE_ITEM } from './preview.js'
import type { SpotlightStop } from './spotlight.js'
import { TIPS, TipBody, type Tip, type TipAction, type TipId } from './tips.js'
import { UndoIcon } from './undo-icon.js'

const LIST_VIEW_ITEM = '@miorin/dsh-session-list-toggle#default-view'

interface Step {
  id: string; label: ProfileLabelKey; ask: ProfileLabelKey; why: ProfileLabelKey; noneLabel: ProfileLabelKey
  items: readonly string[]; presets: readonly string[]; tip?: TipId
}
export const STEPS: readonly Step[] = [
  { id: 'projects', label: 'stepProjects', ask: 'askProjects', why: 'whyProjects', noneLabel: 'noneProjects', items: [], presets: ['projects'], tip: 'topic' },
  { id: 'waiting', label: 'stepWaiting', ask: 'askWaiting', why: 'whyWaiting', noneLabel: 'noneWaiting', items: [], presets: ['sidebar-inbox', 'background', 'changes'], tip: 'done' },
  { id: 'wrap-up', label: 'stepWrapUp', ask: 'askWrapUp', why: 'whyWrapUp', noneLabel: 'noneWrapUp', items: [], presets: ['archive', 'focus', 'continue'], tip: 'archive' },
  { id: 'window', label: 'stepWindow', ask: 'askWindow', why: 'whyWindow', noneLabel: 'noneWindow', items: [WIDE_ITEM, LIST_VIEW_ITEM], presets: ['session-list', 'mobile'], tip: 'note' },
  { id: 'review', label: 'stepReview', ask: 'askReview', why: 'reviewSub', noneLabel: 'noneWrapUp', items: [], presets: [] },
]
export const REVIEW_STEP = STEPS.length - 1

export const iconDataUri = (owner: string): string | undefined => {
  const svg = PRESET_ICONS[owner]
  return svg ? `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` : undefined
}

/** Settings this step can edit now. Device preferences join as soon as their plugin is active or staged to enable. Cautioned ones wait in All settings. */
function editable(step: Step, plan: EvaluatedPlan): string[] {
  return step.items.filter(id => {
    const ev = plan.items[id]
    if (!ev || ev.item.problem || ev.cautioned.length) return false
    if (ev.item.scopes.enabled || ev.bundle.rowState === 'active') return true
    return Object.values(plan.items).some(
      other => other.item.owner === ev.item.owner && other.previewOption?.target.enabled === true,
    )
  })
}

/** Presets this step offers on this device. Those with a cautioned member wait in All settings. */
function offered(step: Step, plan: EvaluatedPlan, device: Platform | undefined): PresetEvaluation[] {
  const platformOf = (id: string) => plan.items[id]?.item.platform
  return plan.presets.filter(p => step.presets.includes(p.preset.id) && !p.cautioned.length && suits(presetPlatform(p.preset.members, platformOf), device))
}

/** The steps with something to choose on this device, and the review that ends them. */
export function openSteps(plan: EvaluatedPlan, device: Platform | undefined): number[] {
  return STEPS.flatMap((step, i) => i === REVIEW_STEP || offered(step, plan, device).length || editable(step, plan).length ? [i] : [])
}

function stepSelectedCount(step: Step, plan: EvaluatedPlan, device: Platform | undefined): number {
  const presets = offered(step, plan, device).filter(p => p.previewState !== 'off').length
  const items = editable(step, plan).filter(id => plan.items[id].pending || plan.items[id].previewOption?.target.enabled === true).length
  return presets + items
}

function assignPins(items: readonly { surfaces: readonly SurfaceId[] }[]): { pins: MapPin[]; pinOf: (surfaces: readonly SurfaceId[]) => number | undefined } {
  const map = new Map<SurfaceId, number>()
  const pins: MapPin[] = []
  for (const entry of items) {
    const primary = entry.surfaces.find(s => s !== 'none' && s !== 'pages' && s !== 'mobile')
    if (!primary || map.has(primary)) continue
    const num = pins.length + 1
    map.set(primary, num)
    pins.push({ surface: primary, num })
  }
  return {
    pins,
    pinOf: surfaces => {
      const primary = surfaces.find(s => s !== 'none' && s !== 'pages' && s !== 'mobile')
      return primary ? map.get(primary) : undefined
    },
  }
}

export function GuideView({
  phase, index, steps, snapshot, plan, device, t, locale, busy, declined, visited, lastApplied,
  askRef, onStart, onQuickCommon, onBrowseAll, go, onDeclineStep, onClearDecline,
  renderPreset, renderItem, onRevertItem, tipAction, more, onTakeMeThere, onRestorePrevious, onFinishDone, onOpenRelated,
}: {
  /** The step on screen, one of `steps`. */
  phase: GuidePhase; index: number; steps: readonly number[]; snapshot: StandaloneSnapshot; plan: EvaluatedPlan
  device: Platform | undefined; t: Translate; locale: string; busy: boolean
  declined: Readonly<Record<string, boolean>>; visited: Readonly<Record<string, boolean>>
  lastApplied?: AppliedSummary; askRef: Ref<HTMLHeadingElement>
  onStart: () => void; onQuickCommon?: () => void; onBrowseAll: () => void
  go: (step: number) => void
  onDeclineStep: (stepId: string, activeItemIds: readonly string[]) => void
  onClearDecline: (stepId: string) => void
  renderPreset: (preset: PresetEvaluation, hover?: { onEnter: () => void; onLeave: () => void; onToggle?: () => void }) => ReactNode
  renderItem: (id: string) => ReactNode
  onRevertItem: (id: string) => void
  tipAction: (tip: Tip, onScreen: readonly string[]) => TipAction | undefined
  more?: () => void
  onTakeMeThere: (stops: readonly SpotlightStop[], startIndex?: number) => void
  onRestorePrevious?: () => void
  onFinishDone: () => void
  onOpenRelated?: (owner: string) => void
}) {
  const [hoveredSurfaces, setHoveredSurfaces] = useState<readonly SurfaceId[]>([])
  const labels = surfaceLabels(locale)

  // ---- Welcome screen ----
  if (phase === 'welcome') {
    const activePreset = plan.presets.find(p => p.actualState !== 'off' && !p.cautioned.length)
    const activeCount = activePreset
      ? activePreset.preset.members.filter(id => plan.items[id]?.bundle.rowState === 'active').length
      : 0
    return <div className="ap-guide ap-welcome" data-atlas-guide="welcome">
      <section className="ap-welcome-hero">
        <div className="ap-welcome-copy">
          <h3 ref={askRef} tabIndex={-1}>{t('welcomeHeading')}</h3>
          <p>{t('welcomeDesc')}</p>
          {activePreset && activeCount > 0 && <p className="ap-already">
            <span className="ap-dot-ok" aria-hidden="true" />
            <span>{t('welcomeAlready', { title: activePreset.preset.title, count: activeCount })}</span>
          </p>}
        </div>
        <figure className="ap-welcome-map">
          <DshMap labels={labels} showLabels size="lg" ariaLabel={t('welcomeMapCaption')} />
          <figcaption>{t('welcomeMapCaption')}</figcaption>
        </figure>
      </section>
      <div className="ap-paths">
        <div className="ap-path">
          <div className="ap-path-copy"><strong>{t('pathStart')}</strong><small>{t('pathStartDesc', { count: steps.length - 1 })}</small></div>
          <Button variant="primary" data-atlas-guide-start="" onClick={onStart}>{t('pathStartBtn')}</Button>
        </div>
        {onQuickCommon && <div className="ap-path">
          <div className="ap-path-copy"><strong>{t('pathCommon')}</strong><small>{t('pathCommonDesc')}</small></div>
          <Button variant="outline" data-atlas-quick-select="" disabled={busy} onClick={onQuickCommon}>{t('pathCommonBtn')}</Button>
        </div>}
        <div className="ap-path">
          <div className="ap-path-copy"><strong>{t('pathBrowse')}</strong><small>{t('pathBrowseDesc')}</small></div>
          <Button variant="ghost" data-atlas-guide-browse="" onClick={onBrowseAll}>{t('allSettings')}</Button>
        </div>
      </div>
      <p className="ap-assure">{t('welcomeAssure')}</p>
    </div>
  }

  // ---- Done screen (after apply) ----
  if (phase === 'done') {
    const appliedItems = (lastApplied?.appliedItemIds ?? []).map(id => plan.items[id]).filter(Boolean)
    const stops: SpotlightStop[] = appliedItems.map(ev => ({
      itemId: ev.item.id,
      title: ev.item.title,
      text: ev.item.landmark?.text ?? ev.item.description ?? ev.item.title,
      when: ev.item.landmark?.when,
      anchor: ev.item.landmark?.anchor,
      surfaces: ev.item.surface ?? ['none'],
    }))
    const { pins, pinOf } = assignPins(stops)
    const tourable = stops.filter(s => Boolean(s.anchor))
    const relatedOwners = [...new Set((lastApplied?.appliedPresetIds ?? []).flatMap(pid => snapshot.presets.find(p => p.id === pid)?.related ?? []))]
      .filter(owner => !snapshot.bundles[owner]?.installed && suggestable(snapshot, owner, device))
      .slice(0, 4)

    return <div className="ap-guide ap-done" data-atlas-guide="done">
      <section className="ap-done-hero">
        <div className="ap-done-copy">
          <div className="ap-done-ok"><IconCheckCircleOutlineRegular size={18} />{t('doneBadge')}</div>
          <h3 ref={askRef} tabIndex={-1}>{t('doneHeading')}</h3>
          <p>{t('doneDesc')}</p>
        </div>
        <DshMap active={pins.map(p => p.surface)} pins={pins} labels={labels} size="md" ariaLabel={t('doneHeading')} />
      </section>
      {stops.length > 0 && <div className="ap-done-list">
        {stops.map((stop, idx) => {
          const pin = pinOf(stop.surfaces), ev = plan.items[stop.itemId]
          const icon = ev ? iconDataUri(ev.item.owner) : undefined
          return <div key={stop.itemId} className="ap-done-row" data-atlas-done-item={stop.itemId}>
            <span className="ap-pin-badge" data-empty={pin ? undefined : ''} aria-hidden="true">{pin}</span>
            {icon && <img className="ap-chip-icon" src={icon} alt="" />}
            <div className="ap-done-text">
              <strong>{stop.title}</strong>
              <small>{stop.text}</small>
            </div>
            {stop.anchor
              ? <Button variant="outline" size="sm" data-atlas-take-me={stop.itemId} onClick={() => onTakeMeThere([stop])}>{t('takeMeThere')}</Button>
              : stop.when && <small className="ap-done-when">{stop.when}</small>}
          </div>
        })}
      </div>}
      <div className="ap-done-actions">
        {tourable.length > 1 && <Button variant="primary" data-atlas-tour-all="" onClick={() => onTakeMeThere(tourable)}>
          {t('tourAll', { count: tourable.length })}
        </Button>}
        <Button variant={tourable.length > 1 ? 'ghost' : 'primary'} data-action="done-all-settings" onClick={onFinishDone}>{t('doneLater')}</Button>
        {onRestorePrevious && lastApplied?.baseline.length ? <span className="ap-restore-wrap">
          {t('restorePrefix')}{' '}
          <button type="button" className="ap-link-btn" data-atlas-restore-previous="" onClick={onRestorePrevious}>{t('restoreAction')}</button>
        </span> : null}
      </div>
      {relatedOwners.length > 0 && <div className="ap-related" data-atlas-related="">
        <small>{t('relatedHeading')}</small>
        <div className="ap-chips">
          {relatedOwners.map(owner => {
            const title = snapshot.installInfo[owner]?.title ?? snapshot.bundles[owner]?.metaTitle ?? owner
            const icon = iconDataUri(owner)
            return <button key={owner} type="button" className="ap-chip ap-chip-btn" disabled={!onOpenRelated}
              onClick={() => onOpenRelated?.(owner)}>
              {icon && <img src={icon} alt="" />}<span>{title}</span>
            </button>
          })}
        </div>
      </div>}
    </div>
  }

  // ---- Stepper header ----
  const step = STEPS[index]
  const stepper = <div className="ap-steps" role="group" aria-label={t('guideSteps')}>
    {steps.map((i, position) => {
      const s = STEPS[i]
      const selected = i < REVIEW_STEP ? stepSelectedCount(s, plan, device) : 0
      const isDeclined = i < REVIEW_STEP && Boolean(declined[s.id]) && selected === 0
      const answered = selected > 0 || isDeclined
      const sub = i === REVIEW_STEP ? undefined
        : selected > 0 ? t('stepSelected', { count: selected })
        : isDeclined ? t('stepDeclined')
        : visited[s.id] && i !== index ? t('stepSkipped') : undefined
      return <button key={s.id} type="button" data-atlas-step={s.id} data-done={answered && i !== index ? '' : undefined}
        aria-current={i === index ? 'step' : undefined} onClick={() => go(i)}>
        <span className="ap-step-num" aria-hidden="true">{answered && i !== index ? <IconCheckOutlineRegular size={12} /> : position + 1}</span>
        <span className="ap-step-lbl">{t(s.label)}{sub && <small>{sub}</small>}</span>
      </button>
    })}
  </div>

  // ---- Review step ----
  if (index === REVIEW_STEP) {
    const groups = ([
      { heading: 'statInstall', list: plan.changes.filter(c => c.enableChange === 'install-and-enable') },
      { heading: 'statEnable', list: plan.changes.filter(c => c.enableChange === 'enable') },
      { heading: 'statPref', list: plan.changes.filter(c => !c.enableChange && (c.profilePrefs.length > 0 || c.devicePrefs.length > 0)) },
      { heading: 'statDisable', list: plan.changes.filter(c => c.enableChange === 'disable') },
    ] satisfies { heading: ProfileLabelKey; list: PlannedChange[] }[]).filter(g => g.list.length > 0)
    // Numbered in the order the groups list them.
    const changeSurfaces = groups.flatMap(g => g.list).map(c => ({ change: c, surfaces: plan.items[c.itemId]?.item.surface ?? (['none'] as const) }))
    const { pins, pinOf } = assignPins(changeSurfaces)
    const activeSurfaces = [...new Set(changeSurfaces.flatMap(x => x.surfaces).filter(s => s !== 'none'))]

    const renderGroup = ({ heading, list }: typeof groups[number]) => <div key={heading} className="ap-rv-group">
      <div className="ap-rv-head">{t(heading)}</div>
      {list.map(ch => {
        const ev = plan.items[ch.itemId], surfaces = ev?.item.surface ?? ['none']
        const pin = pinOf(surfaces), primary = surfaces[0], icon = iconDataUri(ch.owner)
        const presetNames = ch.affectedPresets.map(pid => snapshot.presets.find(p => p.id === pid)?.title).filter(Boolean).join(' · ')
        const prefVal = [...ch.profilePrefs, ...ch.devicePrefs].length > 0
          ? `${ch.currentOptionLabel ? `${ch.currentOptionLabel} → ` : ''}${ch.optionLabel}` : undefined
        return <div key={ch.itemId} className="ap-rv-row" data-atlas-review-change={ch.itemId}>
          {icon && <img className="ap-chip-icon" src={icon} alt="" />}
          <div className="ap-rv-copy">
            <strong>{ch.title}</strong>
            {presetNames && <small>{presetNames}</small>}
          </div>
          {prefVal && <span className="ap-rv-val">{prefVal}</span>}
          {primary && primary !== 'none' && <span className="ap-loc">{pin && <span className="ap-pin-badge" aria-hidden="true">{pin}</span>}{labels[primary]}</span>}
          {ch.explicit && <Button variant="ghost" size="sm" className="ap-icon" data-atlas-reset={ch.itemId}
            title={t('reset')} aria-label={`${t('reset')} · ${ch.title}`} onClick={() => onRevertItem(ch.itemId)}>
            <UndoIcon />
          </Button>}
        </div>
      })}
    </div>

    return <div className="ap-guide" data-atlas-guide="review">
      {stepper}
      <div className="ap-step" key="review">
        <section className="ap-rv-top">
          <div className="ap-rv-summary">
            <h3 ref={askRef} tabIndex={-1}>{t('reviewHeading')}</h3>
            <p>{t(plan.changes.length ? 'reviewSub' : 'reviewEmpty')}</p>
            {plan.changes.length > 0 && <div className="ap-stats">
              {groups.map(({ heading, list }) => <div key={heading}><strong>{list.length}</strong><small>{t(heading)}</small></div>)}
            </div>}
          </div>
          <DshMap active={activeSurfaces} pins={pins} labels={labels} size="sm" ariaLabel={t('reviewHeading')} />
        </section>
        {groups.map(renderGroup)}
        {plan.changes.length > 0 && <p className="ap-assure">{t('reviewReassure')}</p>}
        {more && <div className="ap-row ap-item ap-tip" data-atlas-more="">
          <span>{t('needsSetup')}</span>
          <Button variant="ghost" size="sm" className="ap-manage" data-action="more" onClick={more}>
            {t('allSettings')}<IconRightUpOutlineRegular size={14} />
          </Button>
        </div>}
      </div>
    </div>
  }

  // ---- Question steps ----
  const items = editable(step, plan), presets = offered(step, plan, device)
  const tip = TIPS.find(entry => entry.id === step.tip)
  const onScreen = [...items, ...presets.flatMap(p => p.preset.members)]
  const activeStepItemIds = [
    ...presets.flatMap(p => p.preset.members.filter(id => plan.items[id]?.previewOption?.target.enabled === true)),
    ...items.filter(id => plan.items[id]?.previewOption?.target.enabled === true),
  ]
  const activeItemNames = [...new Set(activeStepItemIds)].map(id => plan.items[id]?.item.title ?? id)
  const noneActive = activeStepItemIds.length === 0
  const noneSelected = Boolean(declined[step.id]) && noneActive

  const selectedSurfaces: SurfaceId[] = [...new Set([
    ...presets.filter(p => p.previewState !== 'off').flatMap(p => p.surfaces),
    ...items.filter(id => plan.items[id]?.pending || plan.items[id]?.previewOption?.target.enabled === true).flatMap(id => plan.items[id]?.item.surface ?? []),
  ].filter(s => s !== 'none'))]

  const places = (surfaces: readonly SurfaceId[]) => surfaces.map(s => labels[s]).join(' · ')
  const hoveredPlaces = hoveredSurfaces.filter(s => s !== 'none' && !selectedSurfaces.includes(s))
  const selectedText = selectedSurfaces.length ? t('mapSelected', { places: places(selectedSurfaces) })
    : stepSelectedCount(step, plan, device) ? t('mapSelected', { places: t('mapNoSpot') }) : t('mapEmpty')

  return <div className="ap-guide" data-atlas-guide={step.id}>
    {stepper}
    <div className="ap-step" key={step.id}>
      <div className="ap-step-head">
        <h3 ref={askRef} tabIndex={-1}>{t(step.ask)}</h3>
        <p className="ap-step-why">{t(step.why)}</p>
      </div>
      <div className="ap-qgrid">
        <div className="ap-qleft">
          {items.length > 0 && <div className="ap-section">
            <StandaloneLayoutPreview groupId={LAYOUT_GROUP} visibleItems={items.map(id => plan.items[id])} plan={plan} t={t} />
            {items.map(renderItem)}
          </div>}
          {presets.length > 0 && <div className="ap-scene-stack">
            {presets.map(p => renderPreset(p, {
              onEnter: () => setHoveredSurfaces(p.surfaces),
              onLeave: () => setHoveredSurfaces([]),
              onToggle: () => onClearDecline(step.id),
            }))}
          </div>}
          <button type="button" className="ap-none-card" data-atlas-step-none={step.id} aria-pressed={noneSelected}
            disabled={busy} onClick={() => onDeclineStep(step.id, [...new Set(activeStepItemIds)])}>
            <span className="ap-none-box" aria-hidden="true">{noneSelected && <IconCheckOutlineRegular size={12} />}</span>
            <span className="ap-none-copy">
              <strong>{t(step.noneLabel)}</strong>
              <small>{noneActive ? t('noneKeepDesc') : t('noneDisableDesc', { names: activeItemNames.join(' · ') })}</small>
            </span>
          </button>
        </div>
        <aside className="ap-qmap">
          <DshMap active={selectedSurfaces} hovered={hoveredSurfaces} labels={labels} size="md" ariaLabel={selectedText} />
          <ul className="ap-legend">
            <li>{selectedSurfaces.length > 0 && <span className="ap-sw on" />}{selectedText}</li>
            {hoveredPlaces.length > 0 && <li><span className="ap-sw hint" />{t('mapHovered', { places: places(hoveredPlaces) })}</li>}
          </ul>
          {tip && <div className="ap-tip-aside"><TipBody tip={tip} action={tipAction(tip, onScreen)} t={t} busy={busy} /></div>}
        </aside>
      </div>
    </div>
  </div>
}
