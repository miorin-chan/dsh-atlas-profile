import { useEffect, useState } from 'react'
import {
  checkArchive, checkClient, exportClient, exportArchiveWithSummary, importArchive, inspectArchive, isProfileName,
  restoreClient, type TransferSummary,
} from '../lib/transfer.js'
import { MAX_ZIP_BYTES, ZipLimitError } from '../lib/transfer-zip.js'
import { browserTarget, client } from './transfer-target.js'
import { exportedHome, runningHome, type HostHome } from './transfer-host.js'

export interface Archive { name: string; bytes: Uint8Array; size: number; summary: TransferSummary }
export interface Selection {
  relay: boolean
  profile: string
  home?: { dir: FileSystemDirectoryHandle; profiles: string[] }
  glossaries: FileSystemDirectoryHandle[]
}
export type Draft = Selection & ({ mode: 'export' } | { mode: 'import'; file?: Archive })

export async function readArchive(file: File, relay: boolean): Promise<Archive> {
  if (file.size > MAX_ZIP_BYTES) throw new ZipLimitError('ZIP archive too large')
  const bytes = new Uint8Array(await file.arrayBuffer())
  return { name: file.name, bytes, size: file.size, summary: await inspectArchive(bytes, relay) }
}

type Preview =
  | { kind: 'file' | 'home' | 'name' | 'glossary' | 'loading' }
  | { kind: 'error'; error: unknown }
  | { kind: 'download'; archive: Archive }
  | { kind: 'confirm'; write(): Promise<number> }

function missing(draft: Draft): Preview | undefined {
  if (draft.mode === 'import' && !draft.file) return { kind: 'file' }
  if (draft.relay) return
  if (!draft.home) return draft.mode === 'import' ? { kind: 'home' } : undefined
  if (!isProfileName(draft.profile)) return { kind: 'name' }
  if (draft.mode === 'import' && draft.glossaries.length !== draft.file?.summary.glossaries) return { kind: 'glossary' }
}

async function prepare(draft: Draft, signal: AbortSignal, showHome: (home: HostHome) => void): Promise<Preview> {
  const { home, profile, glossaries, relay } = draft
  if (draft.mode === 'import') {
    const target = home && !relay ? browserTarget(home.dir, profile, glossaries) : undefined
    if (!draft.file) return { kind: 'file' }
    const { bytes } = draft.file
    if (target) await checkArchive(target, bytes)
    else await checkClient(client, bytes)
    // The write path repeats validation and conflict checks against the exact previewed bytes.
    return { kind: 'confirm', write: () => target ? importArchive(target, bytes) : restoreClient(client, bytes) }
  }
  const source = home?.dir
  if (!relay && !source) {
    const current = await runningHome(signal)
    if (signal.aborted) throw signal.reason
    showHome(current)
    if (!current.profiles.includes(profile)) return { kind: 'name' }
  }
  const name = relay ? 'atlas-client.zip' : 'atlas-profile.zip'
  const { bytes, summary } = relay ? await clientSnapshot()
    : await exportArchiveWithSummary(browserTarget(source ?? await exportedHome(profile, signal), profile, glossaries))
  return { kind: 'download', archive: { name, bytes, summary, size: bytes.byteLength } }
}

async function clientSnapshot() {
  const bytes = await exportClient(client)
  return { bytes, summary: await inspectArchive(bytes, true) }
}

/** Never enable a write or download from a previous selection, even for one render. */
export function usePreview(draft: Draft) {
  const [host, setHost] = useState<HostHome>()
  const [reading, setReading] = useState<{ draft: Draft; result: Preview }>()
  useEffect(() => {
    setReading(undefined)
    if (missing(draft)) return
    const controller = new AbortController()
    const { signal } = controller
    const finish = (result: Preview) => { if (!signal.aborted) setReading({ draft, result }) }
    // Allow typing a new destination name without rechecking the archive on every keystroke.
    const timer = setTimeout(() => {
      void prepare(draft, signal, setHost).then(finish, error => finish({ kind: 'error', error }))
    }, draft.mode === 'import' ? 180 : 0)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [draft])
  const preview: Preview = missing(draft) ?? (reading?.draft === draft ? reading.result : { kind: 'loading' })
  return { preview, host: draft.mode === 'export' && !draft.home && !draft.relay ? host : undefined }
}
