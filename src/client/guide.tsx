import { Button, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { ReactNode, Ref } from 'react'
import { presetPlatform, suits, type Platform } from '../lib/platform.js'
import type { EvaluatedPlan, PresetEvaluation } from '../lib/planner.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { LAYOUT_GROUP, StandaloneLayoutPreview, WIDE_ITEM } from './preview.js'
import { TIPS, TipBody, type Tip, type TipAction, type TipId } from './tips.js'

const LIST_VIEW_ITEM = '@miorin/dsh-session-list-toggle#default-view'

interface Step { id: string; label: ProfileLabelKey; ask: ProfileLabelKey; items: readonly string[]; presets: readonly string[]; tip?: TipId }
export const STEPS: readonly Step[] = [
  { id: 'projects', label: 'stepProjects', ask: 'askProjects', items: [], presets: ['projects'], tip: 'topic' },
  { id: 'waiting', label: 'stepWaiting', ask: 'askWaiting', items: [], presets: ['sidebar-inbox', 'background'], tip: 'done' },
  { id: 'wrap-up', label: 'stepWrapUp', ask: 'askWrapUp', items: [], presets: ['archive', 'focus'], tip: 'archive' },
  { id: 'window', label: 'stepWindow', ask: 'askWindow', items: [WIDE_ITEM, LIST_VIEW_ITEM], presets: ['mobile'], tip: 'note' },
  { id: 'review', label: 'stepReview', ask: 'askReview', items: [], presets: [] },
]
export const REVIEW_STEP = STEPS.length - 1

/** Settings this step can edit now. Device preferences join as soon as their plugin is active or staged to enable. */
function editable(step: Step, plan: EvaluatedPlan): string[] {
  return step.items.filter(id => {
    const ev = plan.items[id]
    if (!ev || ev.item.problem) return false
    if (ev.item.scopes.enabled || ev.bundle.rowState === 'active') return true
    return Object.values(plan.items).some(
      other => other.item.owner === ev.item.owner && other.previewOption?.target.enabled === true,
    )
  })
}

/** Presets this step offers on this device. Until DSH restarts after an update, the host may not offer the newest presets yet. */
function offered(step: Step, plan: EvaluatedPlan, device: Platform | undefined): PresetEvaluation[] {
  const platformOf = (id: string) => plan.items[id]?.item.platform
  return plan.presets.filter(p => step.presets.includes(p.preset.id) && suits(presetPlatform(p.preset.members, platformOf), device))
}

/** Whether anything this step offers is on or about to change. Otherwise moving on means skipping it. */
export function answered(index: number, plan: EvaluatedPlan, device: Platform | undefined): boolean {
  const step = STEPS[index]
  return offered(step, plan, device).some(p => p.previewState !== 'off' || p.pending)
    || editable(step, plan).some(id => plan.items[id].pending || plan.items[id].previewOption?.target.enabled === true)
}

export function GuideView({ index, plan, device, t, busy, askRef, go, renderPreset, renderItem, tipAction, more, onSelectRecommended }: {
  index: number; plan: EvaluatedPlan; device: Platform | undefined; t: Translate; busy: boolean; askRef: Ref<HTMLHeadingElement>; go: (step: number) => void
  renderPreset: (preset: PresetEvaluation) => ReactNode; renderItem: (id: string) => ReactNode
  tipAction: (tip: Tip, onScreen: readonly string[]) => TipAction | undefined
  /** Leads to installed plugins the guide leaves out because they need a download or their own permission. */
  more?: () => void
  /** Stages every bundled preset that suits this device into the shared draft in one click. */
  onSelectRecommended?: () => void
}) {
  const step = STEPS[index], items = editable(step, plan), presets = offered(step, plan, device)
  const tip = TIPS.find(entry => entry.id === step.tip)
  const onScreen = [...items, ...presets.flatMap(p => p.preset.members)]
  return <div className="ap-guide" data-atlas-guide={step.id}>
    <div className="ap-steps" role="group" aria-label={t('guideSteps')}>
      {STEPS.map(({ id, label }, i) => <button key={id} type="button" data-atlas-step={id}
        aria-current={i === index ? 'step' : undefined} onClick={() => go(i)}>{i + 1} {t(label)}</button>)}
    </div>
    <div className="ap-step" key={step.id}>
      <div className="ap-row ap-step-head">
        <h3 ref={askRef} tabIndex={-1}>{t(step.ask)}</h3>
        {index < REVIEW_STEP && onSelectRecommended && <Button variant="outline" size="sm" data-atlas-quick-select="" disabled={busy}
          onClick={onSelectRecommended}>{t('selectRecommended')}</Button>}
      </div>
      {items.length > 0 && <div className="ap-section">
        <StandaloneLayoutPreview groupId={LAYOUT_GROUP} visibleItems={items.map(id => plan.items[id])} plan={plan} t={t} />
        {items.map(renderItem)}
      </div>}
      {presets.length > 0 && <div className="ap-section ap-scenes"><div className="ap-scene-list">{presets.map(renderPreset)}</div></div>}
      {tip && <TipBody tip={tip} action={tipAction(tip, onScreen)} t={t} busy={busy} />}
      {index === REVIEW_STEP && <>
        <p>{t(plan.changes.length ? 'reviewHint' : 'reviewEmpty')}</p>
        {more && <div className="ap-row ap-item ap-tip" data-atlas-more="">
          <span>{t('needsSetup')}</span>
          <Button variant="ghost" size="sm" className="ap-manage" data-action="more" onClick={more}>
            {t('allSettings')}<IconRightUpOutlineRegular size={14} />
          </Button>
        </div>}
      </>}
    </div>
  </div>
}
