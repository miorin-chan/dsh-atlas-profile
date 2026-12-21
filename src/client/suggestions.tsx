import { Button, IconRefreshOutlineRegular, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useId } from 'react'
import type { Translate } from './messages.js'
import type { useUniverse } from './universe.js'

export function Suggestions({ tools, t, busy, close }: {
  tools: ReturnType<typeof useUniverse>, t: Translate, busy?: boolean, close(): void,
}) {
  const heading = useId()
  if (!tools?.batch.length) return null
  return <section className="ap-more" data-atlas-suggestions="" aria-labelledby={heading}>
    <div className="ap-row ap-heading">
      <h3 id={heading}>{t('suggestions')}</h3>
      {tools.shuffle && <Button variant="ghost" size="sm" className="ap-manage" data-action="shuffle"
        disabled={busy} onClick={tools.shuffle}>
        <IconRefreshOutlineRegular size={14} />{t('shuffle')}
      </Button>}
    </div>
    <div className="ap-section" aria-live="polite" aria-atomic="true">
      {tools.batch.map(({ name, text }) => <div key={name} className="ap-row ap-item">
        <span>{text}</span>
        <Button variant="ghost" size="sm" className="ap-manage" disabled={busy} data-suggestion={name}
          aria-label={`${t('viewSuggestion')} ${text}`} onClick={() => { if (tools.open(name)) close() }}>
          {t('viewSuggestion')}<IconRightUpOutlineRegular size={14} />
        </Button>
      </div>)}
    </div>
  </section>
}
