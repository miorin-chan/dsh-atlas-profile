import { useRef, useState } from 'react'
import { Button, Checkbox, IconRightUpOutlineRegular, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { exportArchive, importArchive, TransferError } from '../lib/transfer.js'
import type { Translate } from './messages.js'
import { browserTarget, exportClient, importClient } from './transfer-target.js'

type Mode = 'export' | 'import'
type PickDirectory = (options: { mode: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>

function download(json: string, name: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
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
  if (!(error instanceof TransferError)) return t('transferFailed')
  const { code, location, completed, pending } = error
  return [t(problem[code]), location,
    completed.length && t('transferDone', { items: completed.join(', ') }),
    pending.length && t('transferPending', { items: pending.join(', ') }),
  ].filter(Boolean).join('\n')
}

export function Transfer({ t, disabled }: { t: Translate; disabled: boolean }) {
  const [open, setOpen] = useState(false)
  return <div className="ap-transfer-launch">
    <Button variant="outline" data-atlas-transfer-open="" aria-haspopup="dialog" disabled={disabled && !open}
      onClick={() => setOpen(true)}>
      {t('transferOpen')}<IconRightUpOutlineRegular size={16} />
    </Button>
    {open && <TransferDialog t={t} close={() => setOpen(false)} />}
  </div>
}

function TransferDialog({ t, close }: { t: Translate; close(): void }) {
  const browser = window as Window & { showDirectoryPicker?: PickDirectory }
  const [mode, setMode] = useState<Mode>('export')
  const [home, setHome] = useState<FileSystemDirectoryHandle>()
  const [profile, setProfile] = useState('desktop')
  const [glossaries, setGlossaries] = useState<FileSystemDirectoryHandle[]>([])
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ error: boolean; message: string }>()
  const running = useRef(false)
  const canPick = typeof browser.showDirectoryPicker === 'function'
  const [relay, setRelay] = useState(false)
  const full = canPick && !relay
  const importing = mode === 'import'
  const ready = (!full || (home && profile.trim())) && (!importing || file)

  async function perform(action: () => Promise<void>) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setResult(undefined)
    try { await action() } catch (error) {
      setResult({ error: true, message: failure(t, error) })
    } finally {
      setBusy(false)
      running.current = false
    }
  }

  function pick(kind: 'home' | 'glossary') {
    void perform(async () => {
      const dir = await browser.showDirectoryPicker!({ mode: importing ? 'readwrite' : 'read' }).catch(error => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) throw error
      })
      if (!dir) return
      if (kind === 'home') return setHome(dir)
      for (const prior of glossaries) {
        if (await prior.isSameEntry(dir)) throw new TransferError('conflict', dir.name)
      }
      setGlossaries([...glossaries, dir])
    })
  }

  function run() {
    if (!ready) return
    void perform(async () => {
      const target = full && home ? browserTarget(home, profile.trim(), glossaries) : undefined
      if (importing && file) {
        const json = await file.text()
        const count = target ? await importArchive(target, json) : await importClient(json)
        setResult({ error: false, message: t('transferImported', { count }) })
      } else {
        const json = target ? await exportArchive(target) : await exportClient()
        download(json, target ? 'atlas-profile.json' : 'atlas-client.json')
        setResult({ error: false, message: t('transferDownloaded') })
      }
    })
  }

  return <Modal open title={t('transferTitle')} closeLabel={t('close')} onClose={() => { if (!running.current) close() }}
    className="ap-install-dialog ap-transfer" contentClassName="ap-install-content"
    footer={<div className="ap-actions">
      <Button disabled={busy} onClick={close}>{t('close')}</Button>
      <Button variant="primary" data-atlas-transfer-run="" disabled={busy || !ready} onClick={run}>
        {t(importing ? 'transferImport' : 'transferDownload')}
      </Button>
    </div>}>
    <div className="ap-transfer-body">
      <div className="ap-actions">
        {(['export', 'import'] as const).map(action => <Button key={action} size="sm" variant={mode === action ? 'outline' : 'ghost'}
          aria-pressed={mode === action} data-atlas-transfer-mode={action} disabled={busy}
          data-modal-autofocus={action === 'export' ? '' : undefined} onClick={() => {
            if (mode === action) return
            setMode(action); setHome(undefined); setGlossaries([]); setFile(undefined); setResult(undefined)
          }}>{t(action === 'import' ? 'transferImport' : 'transferExport')}</Button>)}
      </div>
      {canPick ? <Checkbox label={t('transferRelay')} checked={relay} disabled={busy} onChange={value => {
        setRelay(value); setResult(undefined); setFile(undefined)
      }} /> : <p>{t('transferOffline')}</p>}
      <p className={importing ? 'ap-warning' : undefined}>{t(importing ? 'transferTrust' : 'transferPrivacy')}</p>
      {full && <>
        <div className="ap-actions">
          <Button size="sm" variant="outline" data-atlas-transfer-home="" disabled={busy} onClick={() => pick('home')}>{t('transferHome')}</Button>
          {home && <span>{home.name}</span>}
        </div>
        <label>{t('transferProfile')}
          <Input data-atlas-transfer-profile="" value={profile} disabled={busy} placeholder="desktop / web" spellCheck={false}
            onChange={e => { setProfile(e.target.value); setResult(undefined) }} />
        </label>
        <div>
          <Button size="sm" variant="outline" data-atlas-transfer-glossary="" disabled={busy} onClick={() => pick('glossary')}>{t('transferGlossary')}</Button>
          <p>{t('transferOrder')}</p>
          {glossaries.length > 0 && <ol>{glossaries.map((dir, i) => <li key={i}>
            {dir.name} <Button size="sm" disabled={busy} onClick={() => {
              setGlossaries(glossaries.filter((_, n) => n !== i)); setResult(undefined)
            }}>{t('transferRemove')}</Button>
          </li>)}</ol>}
        </div>
      </>}
      {importing && <label>{t('transferFile')}
        <input key={full ? 'full' : 'client'} type="file" data-atlas-transfer-file="" accept=".json,application/json" disabled={busy}
          onChange={e => { setFile(e.target.files?.[0]); setResult(undefined) }} />
      </label>}
      <div data-atlas-transfer-status="" className={result?.error ? 'ap-error' : undefined} role="status">
        {busy ? t('transferBusy') : result?.message}
      </div>
    </div>
  </Modal>
}
