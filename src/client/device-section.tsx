import { Button, IconRightUpOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import type { deviceEditor } from '../lib/device-editor.js'
import type { Translate } from './messages.js'
import { useViewMaintenance } from './universe.js'

type Editor = ReturnType<typeof deviceEditor>

export function DeviceSection({ editor, view, t, open, close, universe }: {
  editor: Editor, view: ReturnType<Editor['snapshot']>, t: Translate, open?: (owner: string) => void,
  close(): void, universe?: unknown,
}) {
  const maintain = useViewMaintenance(universe, editor.refresh)
  if (view.mode === 'loading') return <p role="status">{t('loading')}</p>
  const { item, saved, busy, draft, error, writable } = view
  const label = item?.options.find(option => option.id === saved?.value)?.label
  const title = item?.title ?? t('viewMode')
  const source = saved?.state === 'explicit' ? t('deviceSaved') : t('deviceDefault')
  const unavailable = view.mode === 'failed' ? t('deviceLoadFailed') : t('deviceUnavailable')
  return <div className="ap-section ap-wide" data-atlas-device="" aria-busy={!!busy}
    data-saved={saved?.state ?? 'unavailable'} data-value={saved?.value} data-draft={draft} data-error={error}>
    <div className="ap-row ap-pref">
      <span>{title}</span>
      {item && <div className="ap-segments" role="group" aria-label={title}>
        {item.options.map(option => <button key={option.id} type="button" data-view-option={option.id}
          aria-pressed={(draft ?? saved?.value) === option.id} disabled={!!busy || !writable || !!error}
          onClick={() => editor.select(option.id)}>{option.label}</button>)}
      </div>}
    </div>
    {maintain ? <div className="ap-row">
      <span className="ap-message" role="status"><StateDot state="warning" />{t('deviceIncompatible')}</span>
      <Button variant="ghost" size="sm" data-action="universe" disabled={busy}
        onClick={() => { if (maintain()) close() }}>{t('viewUniverse')}<IconRightUpOutlineRegular size={14} /></Button>
    </div> : <small>{t('deviceHint')}</small>}
    <div className="ap-row ap-device-status">
      <p role="status">{!saved ? !maintain && unavailable : [source, label].filter(Boolean).join(' · ')}
        {view.applied && ` · ${t('applied', { count: 1 })}`}
        {busy && ` · ${t('progressApplying')}`}
      </p>
      {!draft && !writable && <div className="ap-actions">
        {item && open && <Button variant="ghost" size="sm" onClick={() => open(item.owner)}>{t('options')}</Button>}
        <Button variant="outline" size="sm" data-action="retry" onClick={() => void editor.refresh()}>{t('retry')}</Button>
      </div>}
      {draft && <div className="ap-actions">
        <Button variant="ghost" size="sm" disabled={busy} data-action="cancel" onClick={() => void editor.cancel()}>{t('cancel')}</Button>
        <Button size="sm" disabled={!!busy || !writable || !!error} data-action="apply" onClick={() => void editor.apply()}>
          {t('applyCount', { count: 1 })}
        </Button>
      </div>}
    </div>
    {error && <p role="alert">{t(error === 'stale' ? 'deviceStale' : 'deviceUnverified')}</p>}
  </div>
}
