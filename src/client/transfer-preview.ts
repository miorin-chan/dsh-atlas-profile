import { useEffect, useState } from 'react'
import {
  checkArchive, checkClient, exportClient, exportArchiveWithSummary, importArchive, inspectArchive, isProfileName,
  restoreClient, type TransferSummary,
} from '../lib/transfer.js'
import { MAX_ZIP_BYTES, ZipLimitError } from '../lib/transfer-zip.js'
import { browserTarget, client } from './transfer-target.js'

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
  if (!draft.home) return { kind: 'home' }
  if (!isProfileName(draft.profile)) return { kind: 'name' }
  if (draft.mode === 'import' && draft.glossaries.length !== draft.file?.summary.glossaries) return { kind: 'glossary' }
}

async function prepare(draft: Draft): Promise<Preview> {
  const target = !draft.relay && draft.home ? browserTarget(draft.home.dir, draft.profile, draft.glossaries) : undefined
  if (draft.mode === 'import') {
    if (!draft.file) return { kind: 'file' }
    const { bytes } = draft.file
    if (target) await checkArchive(target, bytes)
    else await checkClient(client, bytes)
    // The write path repeats validation and conflict checks against the exact previewed bytes.
    return { kind: 'confirm', write: () => target ? importArchive(target, bytes) : restoreClient(client, bytes) }
  }
  const name = target ? 'atlas-profile.zip' : 'atlas-client.zip'
  const { bytes, summary } = target ? await exportArchiveWithSummary(target) : await clientSnapshot()
  return { kind: 'download', archive: { name, bytes, summary, size: bytes.byteLength } }
}

async function clientSnapshot() {
  const bytes = await exportClient(client)
  return { bytes, summary: await inspectArchive(bytes, true) }
}

/** Never enable a write or download from a previous selection, even for one render. */
export function usePreview(draft: Draft): Preview {
  const [reading, setReading] = useState<{ draft: Draft; result: Preview }>()
  useEffect(() => {
    setReading(undefined)
    if (missing(draft)) return
    let active = true
    const finish = (result: Preview) => { if (active) setReading({ draft, result }) }
    // Allow typing a new destination name without rechecking the archive on every keystroke.
    const timer = setTimeout(() => {
      void prepare(draft).then(finish, error => finish({ kind: 'error', error }))
    }, draft.mode === 'import' ? 180 : 0)
    return () => { active = false; clearTimeout(timer) }
  }, [draft])
  return missing(draft) ?? (reading?.draft === draft ? reading.result : { kind: 'loading' })
}
