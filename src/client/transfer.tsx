import { useId, useRef, useState, type ReactNode } from 'react'
import {
  Button, IconArchiveOutlineRegular, IconCheckOutlineRegular, IconChevronLeftOutlineRegular, IconDownloadOutlineRegular,
  IconFolderOpenOutlineRegular, IconListPenOutlineRegular, IconMicrophoneOutlineRegular, IconPaperclipOutlineRegular,
  IconRefreshOutlineRegular, IconRightUpOutlineRegular, IconSettingsOutlineRegular, IconShieldOutlineRegular,
  IconSlidersTwoOutlineRegular, IconUploadOutlineRegular, IconWrapLinesOutlineRegular, Input, Modal, SegmentedControl,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { TransferError } from '../lib/transfer.js'
import { imageKey, skinKey } from '../lib/transfer-whale.js'
import { ZipLimitError } from '../lib/transfer-zip.js'
import type { Platform } from '../lib/platform.js'
import type { Translate } from './messages.js'
import { readArchive, usePreview, type Draft, type Selection } from './transfer-preview.js'
import { profileNames } from './transfer-target.js'

type Mode = 'export' | 'import'
type PickDirectory = (options: { mode: 'read' | 'readwrite'; id: string; startIn?: FileSystemDirectoryHandle }) => Promise<FileSystemDirectoryHandle>

function download(bytes: Uint8Array, name: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/zip' }))
  try {
    link.href = url
    link.download = name
    link.click()
  } finally { setTimeout(() => URL.revokeObjectURL(url), 30_000) }
}

const problem = {
  conflict: 'transferConflict', invalid: 'transferInvalid', read: 'transferRead',
  write: 'transferWrite', unsafe: 'transferUnsafe', missing: 'transferMissing',
} as const

function failure(t: Translate, error: unknown) {
  if (error instanceof ZipLimitError) return t('transferZipLimit')
  if (!(error instanceof TransferError)) return t('transferFailed')
  const { code, location, completed, pending } = error
  const place = (key: string) => key === `client/${imageKey}` ? t('transferWhaleImage')
    : key === `client/${skinKey}` ? t('transferWhaleSkin') : key
  return [t(problem[code]), place(location),
    completed.length && t('transferDone', { items: completed.map(place).join(', ') }),
    completed.length && pending.length && t('transferPending', { items: pending.map(place).join(', ') }),
  ].filter(Boolean).join('\n')
}

type Props = { t: Translate; hasDraft: boolean; device?: Platform; currentProfile?: string }
export function Transfer({ disabled, ...props }: Props & { disabled: boolean }) {
  const [open, setOpen] = useState(false)
  return <div className="ap-transfer-launch">
    <Button variant="outline" data-atlas-transfer-open="" aria-haspopup="dialog" disabled={disabled && !open}
      onClick={() => setOpen(true)}>
      {props.t('transferOpen')}<IconRightUpOutlineRegular size={16} />
    </Button>
    {open && <TransferDialog {...props} close={() => setOpen(false)} />}
  </div>
}

function Row({ icon, label, hint, children, field }: {
  icon: ReactNode; label: string; hint?: string; children?: ReactNode; field?: string
}) {
  return <div className="ap-transfer-row" data-transfer-row={field}>
    {icon}<div>{label}{hint && <small>{hint}</small>}</div>
    {children != null && <div className="ap-transfer-value">{children}</div>}
  </div>
}

type Feedback = { kind: 'error' | 'success'; text: string }
const action = {
  file: 'transferChooseFile', name: 'transferTargetProfile', glossary: 'transferGlossary', error: 'transferRetry',
  loading: 'transferBusy', download: 'transferDownload', confirm: 'transferConfirm',
} as const

function TransferDialog({ t, hasDraft, device, currentProfile, close }: Props & { close(): void }) {
  const id = useId()
  const preferred = currentProfile || 'desktop'
  const initial = (relay: boolean): Selection => ({ relay, profile: preferred, glossaries: [] })
  const defaultHome = device === 'windows' ? '%USERPROFILE%\\.dsh' : '~/.dsh'
  const picker = (window as Window & { showDirectoryPicker?: PickDirectory }).showDirectoryPicker
  const [mode, setMode] = useState<Mode>('export')
  const [choices, setChoices] = useState<Record<Mode, Draft>>(() => ({
    export: { ...initial(!picker), mode: 'export' }, import: { ...initial(!picker), mode: 'import' },
  }))
  const [feedback, setFeedback] = useState<Feedback>()
  const [busy, setBusy] = useState(false)
  const running = useRef(false)
  const input = useRef<HTMLInputElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const draft = choices[mode]
  const { home, profile, glossaries, relay } = draft
  const importing = draft.mode === 'import'
  const file = importing ? draft.file : undefined
  const preview = usePreview(draft)
  const archive = preview.kind === 'download' ? preview.archive : file
  const summary = archive?.summary
  const required = file?.summary.glossaries ?? 0
  const done = feedback?.kind === 'success'
  const error = feedback?.kind === 'error' ? feedback.text : preview.kind === 'error' ? failure(t, preview.error) : undefined
  const ready = !busy && !feedback && (preview.kind === 'download' || preview.kind === 'confirm')
  const homeAction = importing ? 'transferPickTarget' : 'transferPickHome'
  const step = preview.kind === 'home' ? homeAction
    : preview.kind === 'name' && !importing ? 'transferProfile' : action[preview.kind]
  const button = busy ? 'transferBusy' : done ? 'transferFinish' : step
  const title = importing ? (relay ? 'transferImportClient' : 'transferImportTitle')
    : (relay ? 'transferExportClient' : 'transferExportTitle')
  const overview = preview.kind === 'download' ? 'transferReadyExport' : preview.kind === 'confirm' ? 'transferReadyImport' : step

  function change(next: Draft) {
    setFeedback(undefined)
    setChoices(previous => ({ ...previous, [mode]: next }))
  }
  function resetPosition() { scroll.current?.scrollTo(0, 0) }
  function leave() { if (!running.current) close() }

  async function perform(task: () => Promise<void>) {
    if (running.current) return
    running.current = true
    setBusy(true)
    try { await task() } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setFeedback({ kind: 'error', text: failure(t, err) })
        resetPosition()
      }
    } finally {
      running.current = false
      setBusy(false)
    }
  }

  function pick(kind: 'home' | 'glossary') {
    if (!picker) return
    void perform(async () => {
      // The browser can remember a starting folder per purpose. It cannot start at an arbitrary path string.
      const dir = await picker.call(window, {
        mode: importing ? 'readwrite' : 'read', id: `atlas-${mode}-${kind}`,
        startIn: kind === 'home' ? home?.dir : glossaries.at(-1),
      })
      if (kind === 'home') {
        const profiles = await profileNames(dir)
        if (!importing && !profiles.length) {
          change({ ...draft, home: undefined, profile: preferred })
          setFeedback({ kind: 'error', text: t('transferNoProfile') })
        } else {
          const name = importing || profiles.includes(profile) ? profile : ''
          change({ ...draft, home: { dir, profiles }, profile: name })
        }
      } else {
        for (const prior of glossaries) {
          if (await prior.isSameEntry(dir)) throw new TransferError('conflict', dir.name)
        }
        change({ ...draft, glossaries: [...glossaries, dir] })
      }
      resetPosition()
    })
  }

  function chooseFile(next: File) {
    if (draft.mode !== 'import') return
    const cleared = { ...draft, file: undefined, glossaries: [] }
    change(cleared)
    void perform(async () => {
      const selected = await readArchive(next, relay)
      change({ ...cleared, file: selected, profile: selected.summary.profile ?? cleared.profile })
      resetPosition()
    })
  }

  function run() {
    if (done) return leave()
    if (feedback?.kind === 'error' && (preview.kind === 'confirm' || preview.kind === 'download')) return change({ ...draft })
    switch (preview.kind) {
      case 'file': return input.current?.click()
      case 'home': return pick('home')
      case 'glossary': return pick('glossary')
      case 'error': return change({ ...draft })
      case 'loading': case 'name': return
      case 'download':
        return void perform(async () => {
          download(preview.archive.bytes, preview.archive.name)
          setFeedback({ kind: 'success', text: t('transferDownloaded') })
          resetPosition()
        })
      case 'confirm':
        return void perform(async () => {
          const count = await preview.write()
          setFeedback({ kind: 'success', text: t('transferImported', { count }) })
          resetPosition()
        })
    }
  }

  const retry = !busy && error && (preview.kind === 'confirm' || preview.kind === 'download')
  const PrimaryIcon = done ? IconCheckOutlineRegular : retry || preview.kind === 'error' ? IconRefreshOutlineRegular
    : preview.kind === 'download' ? IconDownloadOutlineRegular : preview.kind === 'confirm' ? IconUploadOutlineRegular
    : preview.kind === 'file' ? IconArchiveOutlineRegular : IconFolderOpenOutlineRegular
  const showHome = !relay && (!importing || file)
  const profiles = home?.profiles ?? (importing ? [] : Array.from(new Set([preferred, 'desktop', 'web'])))
  const order = t('transferOrder', { count: glossaries.length, total: required })
  const dictionaryCount = importing ? required : glossaries.length
  const size = archive && new Intl.NumberFormat(undefined, { style: 'unit',
    unit: archive.size < 1e6 ? 'kilobyte' : 'megabyte', maximumFractionDigits: 1,
  }).format(archive.size / (archive.size < 1e6 ? 1e3 : 1e6))

  return <Modal open headless title={t('transferOpen')} onClose={leave} className="ap-transfer">
    <header>
      <Button data-modal-autofocus="" data-atlas-transfer-back="" disabled={busy} onClick={leave}
        icon={<IconChevronLeftOutlineRegular size={16} />}>{t('transferBack')}</Button>
      <SegmentedControl<Mode> id={id} label={t('transferOpen')} disabled={busy} value={mode}
        options={[{ value: 'export', label: t('transferExport') }, { value: 'import', label: t('transferImport') }]}
        onChange={next => { setFeedback(undefined); setMode(next); resetPosition() }} />
      <Button variant="primary" data-atlas-transfer-run="" data-atlas-transfer-ready={ready ? '' : undefined}
        disabled={busy || preview.kind === 'loading' || preview.kind === 'name'} icon={<PrimaryIcon size={16} />}
        onClick={run}>{t(retry ? 'transferRetry' : button)}</Button>
    </header>
    <div className="ap-transfer-scroll" ref={scroll} role="tabpanel" id={`${id}-${mode}-panel`} aria-labelledby={`${id}-${mode}`}>
      <div className="ap-transfer-layout">
        <aside>
          <small>Atlas Profile</small>
          <h2>{t(title)}</h2>
          <p>{t(relay ? 'transferRelayHint' : importing ? 'transferImportIntro' : 'transferExportIntro')}</p>
          {!picker && <p className="ap-transfer-warning">{t('transferOffline')}</p>}
          {hasDraft && !importing && !relay && <p className="ap-transfer-warning">{t('transferDraft')}</p>}
          <div className="ap-transfer-info">
            <strong data-atlas-transfer-status="" role="status" className={error ? 'is-error' : done ? 'is-done' : undefined}>
              {busy ? t('transferBusy') : error || feedback?.text || t(overview)}
            </strong>
            {archive && <p data-atlas-transfer-filename="">{archive.name} · {size}</p>}
            {!relay && importing && <p>{t('transferStop')}</p>}
            {preview.kind === 'home' && (!importing || device === 'macos') && <p>
              {t(device === 'macos' ? 'transferHintMac' : 'transferHint')}
            </p>}
            {preview.kind === 'name' && <p>{t(importing ? 'transferNameHint' : 'transferSelectProfile')}</p>}
            {preview.kind === 'glossary' && <p>{order}</p>}
            {!importing && archive && <Button size="sm" disabled={busy} icon={<IconRefreshOutlineRegular size={14} />}
              onClick={() => change({ ...draft })}>{t('transferRefresh')}</Button>}
          </div>
          {picker && <details key={mode} data-atlas-transfer-offline="" open={relay}>
            <summary>{t('transferOfflineTitle')}</summary>
            {!relay && <p>{t('transferRelayHint')}</p>}
            <Button data-atlas-transfer-relay="" variant="outline" size="sm" disabled={busy}
              onClick={() => { change({ ...initial(!relay), mode }); resetPosition() }}>
              {t(relay ? 'transferFull' : 'transferRelay')}
            </Button>
          </details>}
        </aside>
        <div className="ap-transfer-cards">
          {(importing || !relay) && <section>
            <h3>{t(importing ? 'transferDestination' : 'transferSource')}</h3>
            {importing && <Row icon={<IconArchiveOutlineRegular size={19} />} label={t('transferFile')} hint={file?.name}>
              <input ref={input} hidden data-atlas-transfer-file="" type="file" accept=".zip,application/zip" disabled={busy}
                onChange={e => {
                  const next = e.currentTarget.files?.[0]
                  e.currentTarget.value = ''
                  if (next) chooseFile(next)
                }} />
              {file && <Button size="sm" disabled={busy} aria-label={`${t('transferChange')} · ${t('transferFile')}`}
                onClick={() => input.current?.click()}>{t('transferChange')}</Button>}
            </Row>}
            {showHome && <Row field="home" icon={<IconFolderOpenOutlineRegular size={19} />}
              label={t(importing ? 'transferTarget' : 'transferHome')}
              hint={home?.dir.name ?? t(importing ? 'transferReadWrite' : 'transferReadOnly')}>
              {home ? <Button size="sm" data-atlas-transfer-home="" disabled={busy}
                aria-label={`${t('transferChange')} · ${t(importing ? 'transferTarget' : 'transferHome')}`}
                onClick={() => pick('home')}>{t('transferChange')}</Button>
                : <span className="ap-transfer-path">{t('transferDefaultHome', { path: defaultHome })}</span>}
            </Row>}
            {showHome && <Row icon={<IconSlidersTwoOutlineRegular size={19} />}
              label={t(importing ? 'transferTargetProfile' : 'transferProfile')}
              hint={!home ? (importing ? undefined : t('transferPreselect'))
                : importing && !profiles.includes(profile) ? t('transferNewProfile')
                : t('transferProfileCount', { count: profiles.length })}>
              {importing ? <>
                <Input data-atlas-transfer-profile="" aria-label={t('transferTargetProfile')} disabled={busy} value={profile}
                  className="ap-transfer-name" spellCheck={false} list={`${id}-profiles`} aria-invalid={preview.kind === 'name'}
                  onChange={e => change({ ...draft, profile: e.target.value })} />
                <datalist id={`${id}-profiles`}>{profiles.map(p => <option key={p} value={p} />)}</datalist>
              </> : <select data-atlas-transfer-profile="" disabled={busy} value={profile} aria-label={t('transferProfile')}
                onChange={e => change({ ...draft, profile: e.target.value })}>
                {!profile && <option value="" disabled>{t('transferSelectProfile')}</option>}
                {profiles.map(p => <option key={p}>{p}</option>)}
              </select>}
            </Row>}
          </section>}
          {(!importing || file) && <section data-atlas-transfer-summary="">
            <h3>{t(importing ? 'transferContents' : archive ? 'transferWillExport' : 'transferScope')}
              {!archive && <small>{t('transferAvailable')}</small>}
            </h3>
            {!relay && <>
              <Row field="plugins" icon={<IconSettingsOutlineRegular size={19} />} label={t('transferPlugins')} hint={t('transferPluginHint')}>
                {summary && t('transferBundleCount', { count: summary.bundles })}
              </Row>
              <Row field="notes" icon={<IconListPenOutlineRegular size={19} />} label={t('transferNotes')}>
                {summary && (summary.notes === undefined ? t('transferAbsent')
                  : t('transferNoteCount', { notes: summary.notes, files: summary.attachments }))}
              </Row>
              <Row field="voice" icon={<IconMicrophoneOutlineRegular size={19} />} label={t('transferVoice')}>
                {summary && (summary.hotwords === undefined ? t('transferAbsent') : t('transferTermCount', { count: summary.hotwords }))}
              </Row>
            </>}
            <Row field="whale" icon={<IconPaperclipOutlineRegular size={19} />} label={t('transferWhale')}
              hint={t(importing ? 'transferWhaleTo' : 'transferWhaleFrom')}>
              {summary && t(summary.whale ? 'transferIncluded' : 'transferAbsent')}
            </Row>
            {!relay && (!importing || required > 0) && <>
              <Row field="glossary" icon={<IconWrapLinesOutlineRegular size={19} />} label={t('transferDictionary')}
                hint={dictionaryCount ? t('transferGlossaryCount', { count: dictionaryCount }) : t('transferOptional')}>
                {!importing && home &&
                  <Button size="sm" data-atlas-transfer-glossary="" disabled={busy} onClick={() => pick('glossary')}>{t('transferGlossary')}</Button>}
              </Row>
              {glossaries.map((dir, index) => <Row key={index} icon={<IconFolderOpenOutlineRegular size={16} />}
                label={`${index + 1}. ${dir.name}`}>
                <Button size="sm" disabled={busy} aria-label={`${t('transferRemove')} · ${index + 1}. ${dir.name}`}
                  onClick={() => change({ ...draft, glossaries: glossaries.filter(d => d !== dir) })}>
                  {t('transferRemove')}
                </Button>
              </Row>)}
            </>}
          </section>}
          <p className="ap-transfer-note"><IconShieldOutlineRegular size={16} />
            {t(importing && !relay ? 'transferDependency' : 'transferPrivacy')}
          </p>
        </div>
      </div>
    </div>
  </Modal>
}
