import { useId, useRef, useState, type ReactNode } from 'react'
import {
  Button, DisclosureRow, FailureNotice, IconArchiveOutlineRegular, IconChevronDownOutlineRegular, IconChevronLeftOutlineRegular,
  IconDownloadOutlineRegular,
  IconFolderOpenOutlineRegular, IconListPenOutlineRegular, IconMicrophoneOutlineRegular, IconPaperclipOutlineRegular,
  IconRefreshOutlineRegular, IconRightUpOutlineRegular, IconSettingsOutlineRegular, IconShieldOutlineRegular,
  IconSlidersTwoOutlineRegular, IconUploadOutlineRegular, IconWrapLinesOutlineRegular, Input, Menu, Modal, PathLabel, SegmentedTabs,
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
    <Button className="ap-section" data-atlas-transfer-open="" aria-haspopup="dialog" disabled={disabled && !open}
      onClick={() => setOpen(true)}>
      <IconArchiveOutlineRegular size={16} />{props.t('transferOpen')}<IconRightUpOutlineRegular size={18} />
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

function ProfileControl({ label, placeholder, value, profiles, editable, disabled, invalid, onChange }: {
  label: string; placeholder: string; value: string; profiles: string[]; editable: boolean
  disabled: boolean; invalid: boolean; onChange(value: string): void
}) {
  const [open, setOpen] = useState(false)
  return <div className="ap-transfer-profile">
    {editable && <Input data-atlas-transfer-profile="" aria-label={label} disabled={disabled} value={value}
      className="ap-transfer-name" spellCheck={false} aria-invalid={invalid} onChange={e => onChange(e.target.value)} />}
    {profiles.length > 0 && <Menu open={open} onClose={() => setOpen(false)} portal align="end" autoFocus
      className="ap-transfer-anchor" listClassName="ap-transfer-menu" maxVisibleRows={8}
      items={profiles.map(id => ({ id, label: id }))} selectedId={value}
      onSelect={name => { setOpen(false); if (name !== value) onChange(name) }}
      anchor={<Button data-atlas-transfer-profile={editable ? undefined : ''} data-value={value}
        className="ap-transfer-selector" disabled={disabled} aria-haspopup="menu" aria-expanded={open}
        aria-label={editable ? placeholder : `${label} · ${value || placeholder}`} onClick={() => setOpen(!open)}>
        {!editable && <span>{value || placeholder}</span>}
        <IconChevronDownOutlineRegular size={16} aria-hidden="true" />
      </Button>} />}
  </div>
}

function Offline({ t, relay, busy, toggle }: { t: Translate; relay: boolean; busy: boolean; toggle(): void }) {
  const [open, setOpen] = useState(false)
  if (relay) return <Button size="sm" disabled={busy} data-atlas-transfer-relay="" onClick={toggle}>
    {t('transferFull')}
  </Button>
  return <div data-atlas-transfer-offline="">
    <DisclosureRow icon={<IconChevronDownOutlineRegular size={16} />} title={t('transferOfflineTitle')}
      expandable expandOnRowClick open={open} onToggle={() => setOpen(!open)}>
      <p>{t('transferRelayHint')}</p>
      <Button data-atlas-transfer-relay="" variant="outline" size="sm" disabled={busy} onClick={toggle}>
        {t('transferRelay')}
      </Button>
    </DisclosureRow>
  </div>
}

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
  const recheck = preview.kind === 'error' || preview.kind === 'download' || preview.kind === 'confirm'
  const ready = !busy && !feedback && (preview.kind === 'download' || preview.kind === 'confirm')
  const inactive = importing ? 'export' : 'import'
  const overview = {
    home: importing ? 'transferReadWrite' : 'transferReadOnly', file: 'transferImportIntro',
    name: importing ? 'transferTargetProfile' : 'transferSelectProfile', glossary: 'transferSelectGlossaries',
    loading: 'transferBusy', download: 'transferReadyExport', confirm: 'transferReadyImport',
  } as const
  const title = importing ? (relay ? 'transferImportClient' : 'transferImportTitle')
    : (relay ? 'transferExportClient' : 'transferExportTitle')
  const PrimaryIcon = importing ? IconUploadOutlineRegular : IconDownloadOutlineRegular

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
    if (!ready) return
    void perform(async () => {
      if (preview.kind === 'download') {
        download(preview.archive.bytes, preview.archive.name)
        setFeedback({ kind: 'success', text: t('transferDownloaded') })
      } else if (preview.kind === 'confirm') {
        const count = await preview.write()
        setFeedback({ kind: 'success', text: t('transferImported', { count }) })
      }
      resetPosition()
    })
  }

  const showHome = !relay && (!importing || file)
  const profiles = home?.profiles ?? (importing ? [] : Array.from(new Set([preferred, 'desktop', 'web'])))
  const glossaryHint = importing ? t('transferOrder', { count: glossaries.length, total: required })
    : glossaries.length ? t('transferGlossaryCount', { count: glossaries.length }) : t('transferOptional')
  const size = archive && new Intl.NumberFormat(undefined, { style: 'unit',
    unit: archive.size < 1e6 ? 'kilobyte' : 'megabyte', maximumFractionDigits: 1,
  }).format(archive.size / (archive.size < 1e6 ? 1e3 : 1e6))

  return <Modal open headless title={t('transferOpen')} onClose={leave} className="ap-transfer">
    <header>
      <Button data-modal-autofocus="" data-atlas-transfer-back="" disabled={busy} onClick={leave}
        icon={<IconChevronLeftOutlineRegular size={16} />}>{t('transferBack')}</Button>
      <Button variant="primary" data-atlas-transfer-run="" data-atlas-transfer-ready={ready ? '' : undefined}
        disabled={!ready} aria-busy={busy || preview.kind === 'loading'} icon={<PrimaryIcon size={16} />}
        onClick={run}>{t(importing ? 'transferImport' : 'transferExport')}</Button>
    </header>
    <div className="ap-transfer-navigation" inert={busy}>
      <SegmentedTabs<Mode> className="ap-transfer-tabs" label={t('transferOpen')} value={mode}
        items={[
          { value: 'export', label: t('transferExport'), id: `${id}-export`, panelId: `${id}-export-panel` },
          { value: 'import', label: t('transferImport'), id: `${id}-import`, panelId: `${id}-import-panel` },
        ]}
        onChange={next => {
          if (next === mode || running.current) return
          setFeedback(undefined)
          setMode(next)
          resetPosition()
        }} />
    </div>
    <div role="tabpanel" hidden id={`${id}-${inactive}-panel`} aria-labelledby={`${id}-${inactive}`} />
    <div className="ap-transfer-scroll" ref={scroll} role="tabpanel" tabIndex={0} id={`${id}-${mode}-panel`} aria-labelledby={`${id}-${mode}`}>
      <div className="ap-transfer-layout">
        <aside>
          <h2>{t(title)}</h2>
          {!picker && <p className="ap-transfer-warning">{t('transferOffline')}</p>}
          <div className="ap-transfer-info">
            <div data-atlas-transfer-status="">
              {error && !busy ? <FailureNotice message={error} data-atlas-transfer-retry
                retryLabel={recheck ? t('transferRetry') : undefined} onRetry={() => change({ ...draft })} />
                : <strong role="status" className={done ? 'is-done' : undefined}>
                  {busy ? t('transferBusy') : feedback?.text ?? (preview.kind !== 'error' && t(overview[preview.kind]))}
                </strong>}
            </div>
            {archive && <p data-atlas-transfer-filename="">{archive.name} · {size}</p>}
            {importing && !relay && file && !done && <p className="ap-transfer-warning">{t('transferStop')}</p>}
            {!busy && !error && preview.kind === 'home' && device === 'macos' && <p>{t('transferHintMac')}</p>}
            {preview.kind === 'name' && importing && <p>{t('transferNameHint')}</p>}
            {hasDraft && !importing && !relay && !done && profile === preferred &&
              <p className="ap-transfer-warning">{t('transferDraft')}</p>}
            {!importing && archive && !error && <Button size="sm" disabled={busy} icon={<IconRefreshOutlineRegular size={14} />}
              onClick={() => change({ ...draft })}>{t('transferRefresh')}</Button>}
          </div>
          {picker && <Offline key={mode} t={t} relay={relay} busy={busy}
            toggle={() => { change({ ...initial(!relay), mode }); resetPosition() }} />}
        </aside>
        <div className="ap-transfer-cards">
          {(importing || !relay) && <section>
            <h3>{t(importing ? 'transferDestination' : 'transferSource')}</h3>
            <div className="ap-transfer-card">
              {importing && <Row icon={<IconArchiveOutlineRegular size={19} />} label={t('transferFile')} hint={file?.name}>
                <input ref={input} hidden data-atlas-transfer-file="" type="file" accept=".zip,application/zip" disabled={busy}
                  onChange={e => {
                    const next = e.currentTarget.files?.[0]
                    e.currentTarget.value = ''
                    if (next) chooseFile(next)
                  }} />
                <Button size="sm" variant="outline" data-atlas-transfer-choose-file="" disabled={busy}
                  aria-label={file ? `${t('transferChange')} · ${t('transferFile')}` : undefined}
                  onClick={() => input.current?.click()}>{t(file ? 'transferChange' : 'transferChooseFile')}</Button>
              </Row>}
              {showHome && <Row field="home" icon={<IconFolderOpenOutlineRegular size={19} />}
                label={t(importing ? 'transferTarget' : 'transferHome')}>
                <PathLabel id={`${id}-home`} path={home?.dir.name ?? defaultHome} />
                <Button size="sm" variant="outline" data-atlas-transfer-home="" disabled={busy} aria-describedby={`${id}-home`}
                  aria-label={home ? `${t('transferChange')} · ${t(importing ? 'transferTarget' : 'transferHome')}`
                    : t(importing ? 'transferPickTarget' : 'transferPickHome')}
                  onClick={() => pick('home')}>{t(home ? 'transferChange' : 'transferChoose')}</Button>
              </Row>}
              {showHome && <Row icon={<IconSlidersTwoOutlineRegular size={19} />}
                label={t(importing ? 'transferTargetProfile' : 'transferProfile')}
                hint={!home ? undefined : importing && !profiles.includes(profile) ? t('transferNewProfile')
                  : t('transferProfileCount', { count: profiles.length })}>
                <ProfileControl label={t(importing ? 'transferTargetProfile' : 'transferProfile')} placeholder={t('transferSelectProfile')}
                  editable={importing} invalid={preview.kind === 'name'} profiles={profiles} value={profile} disabled={busy}
                  onChange={name => change({ ...draft, profile: name })} />
              </Row>}
            </div>
          </section>}
          {(!importing || file) && <section data-atlas-transfer-summary="">
            <h3>{t(importing ? 'transferContents' : archive ? 'transferWillExport' : 'transferScope')}
              {!archive && <small>{t('transferAvailable')}</small>}
            </h3>
            <div className="ap-transfer-card">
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
                <Row field="glossary" icon={<IconWrapLinesOutlineRegular size={19} />} label={t('transferDictionary')} hint={glossaryHint}>
                  {(!importing || glossaries.length < required) &&
                    <Button variant="outline" size="sm" data-atlas-transfer-glossary="" disabled={busy} onClick={() => pick('glossary')}>{t('transferGlossary')}</Button>}
                </Row>
                {glossaries.map((dir, index) => <Row key={index} icon={<IconFolderOpenOutlineRegular size={16} />}
                  label={`${index + 1}. ${dir.name}`}>
                  <Button size="sm" disabled={busy} aria-label={`${t('transferRemove')} · ${index + 1}. ${dir.name}`}
                    onClick={() => change({ ...draft, glossaries: glossaries.filter(d => d !== dir) })}>
                    {t('transferRemove')}
                  </Button>
                </Row>)}
              </>}
            </div>
          </section>}
          <p className="ap-transfer-note"><IconShieldOutlineRegular size={16} />
            {t(importing && !relay ? 'transferDependency' : 'transferPrivacy')}
          </p>
        </div>
      </div>
    </div>
  </Modal>
}
