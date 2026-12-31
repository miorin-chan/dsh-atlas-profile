/// <reference lib="dom.asynciterable" />
import { isProfileName, TransferError, type Directory, type TransferTarget } from '../lib/transfer.js'
import { MAX_FILE_BYTES, ZipLimitError } from '../lib/transfer-zip.js'

export const client: Directory = {
  async read(key) {
    const raw = localStorage.getItem(key)
    if (raw !== null) return new TextEncoder().encode(raw)
  },
  async create(key, bytes) {
    if (localStorage.getItem(key) !== null) throw new TransferError('conflict', key)
    localStorage.setItem(key, new TextDecoder().decode(bytes))
    window.dispatchEvent(new StorageEvent('storage', { key }))
  },
}

/** Look only in the selected home. A new import destination need not exist yet. */
export async function profileNames(home: FileSystemDirectoryHandle): Promise<string[]> {
  let profiles: FileSystemDirectoryHandle
  try { profiles = await home.getDirectoryHandle('profiles') } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') return []
    throw err
  }
  const names: string[] = []
  for await (const [name, entry] of profiles) {
    if (entry.kind === 'directory' && isProfileName(name)) names.push(name)
  }
  return names.sort()
}

function directory(root: FileSystemDirectoryHandle): Directory {
  async function parent(path: string, create: boolean) {
    const parts = path.split('/')
    const name = parts.pop()!
    let dir = root
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create })
    return { dir, name }
  }
  return {
    async read(path) {
      try {
        const { dir, name } = await parent(path, false)
        const file = await (await dir.getFileHandle(name)).getFile()
        if (file.size > MAX_FILE_BYTES) throw new ZipLimitError('ZIP content too large')
        return new Uint8Array(await file.arrayBuffer())
      } catch (e) {
        if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e
      }
    },
    async create(path, bytes) {
      const { dir, name } = await parent(path, true)
      try {
        await dir.getFileHandle(name)
        throw new TransferError('conflict', path)
      } catch (e) {
        if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e
      }
      const handle = await dir.getFileHandle(name, { create: true })
      const writer = await handle.createWritable()
      try {
        if ((await handle.getFile()).size) throw new TransferError('conflict', path)
        await writer.write(bytes.slice())
        await writer.close()
      } catch (e) {
        await writer.abort().catch(() => {})
        throw e
      }
    },
  }
}

export function browserTarget(home: FileSystemDirectoryHandle | Directory, profile: string, glossaries: FileSystemDirectoryHandle[]): TransferTarget {
  return { home: 'read' in home ? home : directory(home), profile, glossaries: glossaries.map(directory), client }
}
