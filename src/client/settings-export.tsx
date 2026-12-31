import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, Checkbox, IconRightUpOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { prefersReducedMotion } from '@miorin/dsh-client-micro-ui/media'
import { exportJson, exportList, settingKey, type ExportEntry, type ExportList } from '../lib/settings-export.js'
import type { Platform } from '../lib/platform.js'
import type { createStandaloneStore } from '../lib/standalone-store.js'
import type { Translate } from './messages.js'
import { Transfer } from './transfer.js'

interface Props {
  store: ReturnType<typeof createStandaloneStore>
  device?: Platform
  t: Translate
  hasDraft: boolean
}

/** Keep the native modal layer in charge of keyboard navigation and returning focus. */
function zoom(surface: HTMLElement | null, button: HTMLButtonElement | null, reverse: boolean) {
  const card = surface?.closest<HTMLElement>('.ap-export-dialog')
  if (!card?.animate || !button || prefersReducedMotion()) return
  const box = button.getBoundingClientRect()
  if (!box.width || !box.height) return
  const transform = `translate(${box.left}px, ${box.top}px) scale(${box.width / card.offsetWidth}, ${box.height / card.offsetHeight})`
  return card.animate([
    { transform, opacity: 0.35, borderRadius: '48px' },
    { transform: 'none', opacity: 1, borderRadius: '0' },
  ], { duration: reverse ? 200 : 300, easing: 'cubic-bezier(.2, 0, 0, 1)',
    direction: reverse ? 'reverse' : 'normal', fill: 'both' })
}

export function SettingsExport({ disabled, ...props }: Props & { disabled: boolean }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null), surface = useRef<HTMLDivElement>(null)
  const animation = useRef<Animation | undefined>(undefined)
  useLayoutEffect(() => {
    if (!open) return
    animation.current = zoom(surface.current, button.current, false)
    return () => { animation.current?.cancel(); animation.current = undefined }
  }, [open])
  function close() {
    // A second close command during the exit must not reverse it back to full screen.
    if (animation.current?.onfinish) return
    if (animation.current?.playState === 'running') {
      animation.current.reverse()
    } else animation.current = zoom(surface.current, button.current, true)
    if (animation.current) animation.current.onfinish = animation.current.oncancel = () => setOpen(false)
    else setOpen(false)
  }
  return <>
    <div className="ap-export-launch">
      <Button ref={button} variant="outline" data-atlas-export-open="" aria-haspopup="dialog"
        disabled={disabled && !open} onClick={() => setOpen(true)}>{props.t('exportSettings')}<IconRightUpOutlineRegular size={16} /></Button>
      <Transfer t={props.t} disabled={disabled || open} download={download} />
    </div>
    {open && <Modal open headless onClose={close} title={props.t('exportSettings')} className="ap-export-dialog">
      <div ref={surface} data-atlas-export="">
        <ExportPage {...props} close={close} />
      </div>
    </Modal>}
  </>
}

function download(json: string, name: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
  try {
    link.href = url
    link.download = name
    link.click()
  } finally { setTimeout(() => URL.revokeObjectURL(url), 30_000) }
}

const groups = { profile: 'exportProfile', device: 'exportDevice', switches: 'exportSwitches' } as const
const reasons = {
  inherited: 'exportInherited', unavailable: 'exportUnavailable', unsupported: 'exportUnsupported',
  platform: 'exportPlatform', missing: 'exportMissing',
} as const
const groupOf = ({ setting }: ExportEntry) => 'enabled' in setting ? 'switches' : setting.scope
type Reading = { state: 'loading' | 'failed' } | { state: 'ready'; list: ExportList; date: string }

function ExportPage({ store, t, device, hasDraft, close }: Props & { close(): void }) {
  const [reading, setReading] = useState<Reading>({ state: 'loading' })
  const [revision, setRevision] = useState(0)
  const [selection, setSelection] = useState(new Map<string, boolean>())
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let current = true
    setReading({ state: 'loading' })
    setNotice('')
    void store.readCurrent().then(data => {
      if (!current) return
      if (!data) return setReading({ state: 'failed' })
      setReading({ state: 'ready', list: exportList(data.snapshot, data.devicePrefs, device), date: new Date().toISOString() })
    })
    return () => { current = false }
  }, [store, device, revision])

  const entries = reading.state === 'ready' ? reading.list.entries : []
  const selected = (e: ExportEntry) => selection.get(settingKey(e.setting)) ?? (groupOf(e) !== 'device')
  const chosen = entries.filter(selected).map(e => e.setting)
  const json = reading.state === 'ready' ? exportJson(chosen, reading.date) : ''
  function select(rows: ExportEntry[], checked: boolean) {
    const next = new Map(selection)
    for (const e of rows) next.set(settingKey(e.setting), checked)
    setSelection(next)
    setNotice('')
  }
  function save() {
    if (reading.state !== 'ready' || !chosen.length) return
    try {
      download(json, `atlas-${reading.date.slice(0, 10)}.atlas.json`)
      setNotice(t('exportStarted', { count: chosen.length }))
    } catch { setNotice(t('exportFailed')) }
  }
  const valueText = (v: string | boolean) => typeof v === 'boolean' ? t(v ? 'exportOn' : 'exportOff') : v
  return <>
    <header>
      <Button variant="ghost" data-modal-autofocus="" data-atlas-export-back="" onClick={close}>
        <span aria-hidden="true">←</span>{t('exportBack')}
      </Button>
      <Button variant="primary" data-atlas-export-download="" disabled={!chosen.length} onClick={save}>
        {t('exportDownload')}{chosen.length > 0 && ` · ${chosen.length}`}
      </Button>
    </header>
    <div className="ap-export-scroll">
      <div className="ap-export-layout">
        <div className="ap-export-overview">
          <small>{t('exportScope')}</small>
          <h2>{t('exportSettings')}</h2>
          <p>{t('exportIntro')}</p>
          {hasDraft && <p className="ap-export-draft">{t('exportDraft')}</p>}
          {reading.state === 'ready' && <>
            <strong aria-live="polite">{t('exportSelected', { selected: chosen.length, total: entries.length })}</strong>
            <div className="ap-export-actions">
              <Button size="sm" variant="outline" disabled={chosen.length === entries.length} onClick={() => select(entries, true)}>{t('exportSelectAll')}</Button>
              <Button size="sm" disabled={!chosen.length} onClick={() => select(entries, false)}>{t('exportClear')}</Button>
            </div>
            <details className="ap-export-preview">
              <summary>{t('exportPreview')}</summary>
              <pre tabIndex={0}>{json}</pre>
            </details>
          </>}
          {reading.state !== 'loading' && <Button size="sm" onClick={() => setRevision(n => n + 1)}>{t('exportRefresh')}</Button>}
          <p role="status">{notice}</p>
        </div>
        <div className="ap-export-list">
          {reading.state !== 'ready' ? <p role="status">{t(reading.state === 'failed' ? 'deviceLoadFailed' : 'loading')}</p> : <>
            {!entries.length && <p>{t('exportEmpty')}</p>}
            {Object.entries(groups).map(([group, label]) => {
              const rows = entries.filter(e => groupOf(e) === group)
              if (!rows.length) return null
              const count = rows.filter(selected).length
              return <section key={group} data-export-group={group}>
                <div className="ap-export-row ap-export-group">
                  <Checkbox label={t(label)} checked={count === rows.length} indeterminate={count > 0 && count < rows.length}
                    onChange={checked => select(rows, checked)} />
                  <small>{count} / {rows.length}</small>
                </div>
                {rows.map(e => {
                  const s = e.setting
                  const value = 'enabled' in s ? valueText(s.enabled) : e.label ?? valueText(s.value)
                  return <div className="ap-export-row" key={settingKey(s)}>
                    <div>
                      <Checkbox label={e.title} title={`${e.title} · ${value}`} checked={selected(e)} onChange={checked => select([e], checked)} />
                      <small>{s.id}{'preference' in s && ` · ${s.preference}`}</small>
                    </div>
                    <span>{value}</span>
                  </div>
                })}
              </section>
            })}
            {!!reading.list.excluded.length && <section className="ap-export-skipped">
              <h3>{t('exportExcluded')} · {reading.list.excluded.length}</h3>
              {Object.entries(reasons).map(([reason, label]) => {
                const rows = reading.list.excluded.filter(e => e.reason === reason)
                return rows.length ? <details key={reason}>
                  <summary>{t(label)} · {rows.length}</summary>
                  {rows.map(({ title, id }, index) => <div key={`${id}:${index}`}>{title}<small>{id}</small></div>)}
                </details> : null
              })}
            </section>}
          </>}
        </div>
      </div>
    </div>
  </>
}
