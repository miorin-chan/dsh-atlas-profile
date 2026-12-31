import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { MAX_FILE_BYTES, ZipLimitError } from './transfer-zip.js'
import { TransferError, type Directory } from './transfer.js'

export async function stat(path: string) {
  try { return await lstat(path) } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
  }
}

// Never follow links under the selected root. Only fixed paths from the transfer module reach here.
export function directory(root: string): Directory {
  async function locate(path: string, create: boolean) {
    let parent = root
    const parts = path.split('/')
    const file = parts.pop()!
    for (const part of parts) {
      parent = join(parent, part)
      const info = await stat(parent)
      if (info) {
        if (!info.isDirectory()) throw new TransferError('unsafe', path)
      } else if (create) await mkdir(parent, { mode: 0o700 })
      else return
    }
    return join(parent, file)
  }
  return {
    async read(path) {
      const file = await locate(path, false)
      if (!file) return
      const info = await stat(file)
      if (!info) return
      if (!info.isFile()) throw new TransferError('unsafe', path)
      if (info.size > MAX_FILE_BYTES) throw new ZipLimitError(`File too large: ${path}`)
      return readFile(file)
    },
    async create(path, bytes) {
      const file = await locate(path, true)
      try { await writeFile(file!, bytes, { flag: 'wx', mode: 0o600 }) } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new TransferError('conflict', path)
        throw e
      }
    },
  }
}
