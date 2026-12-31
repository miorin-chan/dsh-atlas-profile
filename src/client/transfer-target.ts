import { clientJson, restoreClient, TransferError, type Directory, type TransferTarget } from '../lib/transfer.js'

const client: Directory = {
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

export const exportClient = () => clientJson(client)
export const importClient = (json: string) => restoreClient(client, json)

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

export function browserTarget(home: FileSystemDirectoryHandle, profile: string, glossaries: FileSystemDirectoryHandle[]): TransferTarget {
  return { home: directory(home), profile, glossaries: glossaries.map(directory), client }
}
