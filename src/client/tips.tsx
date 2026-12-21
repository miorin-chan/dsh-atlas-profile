import { Button, IconRefreshOutlineRegular, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import type { ProfileLabelKey, Translate } from './messages.js'

/** A habit worth trying, why it helps, and at most one thing to do about it. */
export interface Tip { id: string; text: ProfileLabelKey; why: ProfileLabelKey; prompt?: ProfileLabelKey; plugin?: string }
export interface TipAction { label: string; run: () => void }

export const TIPS = [
  { id: 'archive', text: 'tipArchive', why: 'tipArchiveWhy', prompt: 'tipArchivePrompt' },
  { id: 'repeat', text: 'tipRepeat', why: 'tipRepeatWhy', prompt: 'tipRepeatPrompt' },
  { id: 'topic', text: 'tipTopic', why: 'tipTopicWhy', plugin: '@miorin/dsh-session-mention' },
  { id: 'rephrase', text: 'tipRephrase', why: 'tipRephraseWhy', plugin: '@miorin/dsh-session-rewind' },
  { id: 'done', text: 'tipDone', why: 'tipDoneWhy', plugin: '@miorin/dsh-activity-hub' },
  { id: 'unread', text: 'tipUnread', why: 'tipUnreadWhy', plugin: '@miorin/dsh-session-unread' },
  { id: 'note', text: 'tipNote', why: 'tipNoteWhy', plugin: '@miorin/dsh-sideby-note' },
] as const satisfies readonly Tip[]
export type TipId = typeof TIPS[number]['id']

export function TipBody({ tip, action, t, busy }: { tip: Tip; action?: TipAction; t: Translate; busy: boolean }) {
  return <div className="ap-row ap-item ap-tip" data-atlas-tip={tip.id}>
    <span>{t(tip.text)}<small>{t(tip.why)}</small></span>
    {action && <Button variant="ghost" size="sm" className="ap-manage" data-action="tip" disabled={busy} onClick={action.run}>
      {action.label}<IconRightUpOutlineRegular size={14} />
    </Button>}
  </div>
}

/** All settings shows one tip at a time. Only the user moves on to the next. */
export function TipSection({ next, ...body }: Parameters<typeof TipBody>[0] & { next: () => void }) {
  const heading = useId(), { t } = body
  return <section className="ap-more" data-atlas-tips="" aria-labelledby={heading}>
    <div className="ap-row ap-heading">
      <h3 id={heading}>{t('tip')}</h3>
      <Button variant="ghost" size="sm" className="ap-manage" data-action="next-tip" onClick={next}>
        <IconRefreshOutlineRegular size={14} />{t('nextTip')}
      </Button>
    </div>
    <div className="ap-section" aria-live="polite" aria-atomic="true"><TipBody key={body.tip.id} {...body} /></div>
  </section>
}
