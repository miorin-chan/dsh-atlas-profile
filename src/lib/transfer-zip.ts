import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader, ZipWriter, type FileEntry } from '@zip.js/zip.js/lib/zip-core-native.js'

const codec = { useWebWorkers: false, useCompressionStream: true }
const MiB = 1024 * 1024
const maxEntries = 4096
export const MAX_FILE_BYTES = 64 * MiB
export const MAX_TOTAL_BYTES = 256 * MiB
export const MAX_ZIP_BYTES = 272 * MiB

export class ZipLimitError extends Error {}

function checkArchiveSize(bytes: Uint8Array) {
  if (bytes.byteLength > MAX_ZIP_BYTES) throw new ZipLimitError('ZIP archive too large')
}

// Use the same limits and portable relative paths in both directions.
function entryValidator() {
  let count = 0, total = 0
  const files = new Set<string>(), directories = new Set<string>()
  return (name: string, size: number, directory = false) => {
    if (++count > maxEntries) throw new ZipLimitError('Too many ZIP entries')
    total += size
    if (size > MAX_FILE_BYTES || total > MAX_TOTAL_BYTES) throw new ZipLimitError('ZIP content too large')
    if (name.length > 1024 || /[\x00-\x1f\x7f:\\]/.test(name) || directory !== name.endsWith('/')) {
      throw Error('Invalid ZIP path')
    }
    const parts = (directory ? name.slice(0, -1) : name).normalize('NFC').toLowerCase().split('/')
    if (parts.length > 32) throw Error('Invalid ZIP path')
    let path = ''
    for (const [i, part] of parts.entries()) {
      if (!part || /[. ]$/.test(part)) throw Error('Invalid ZIP path')
      path = path ? `${path}/${part}` : part
      if (files.has(path)) throw Error('Conflicting ZIP paths')
      if (directory || i < parts.length - 1) directories.add(path)
    }
    if (!directory) {
      if (directories.has(path)) throw Error('Conflicting ZIP paths')
      files.add(path)
    }
  }
}

export async function zipFiles(files: Map<string, Uint8Array>): Promise<Uint8Array> {
  const validate = entryValidator()
  const entries: [string, Uint8ArrayReader][] = []
  for (const [name, bytes] of files) {
    validate(name, bytes.byteLength)
    entries.push([name, new Uint8ArrayReader(bytes)])
  }
  const writer = new ZipWriter(new Uint8ArrayWriter(), { ...codec, level: 6 })
  for (const [name, reader] of entries) await writer.add(name, reader)
  const archive = await writer.close()
  checkArchiveSize(archive)
  return archive
}

export async function unzipFiles(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  checkArchiveSize(bytes)
  const reader = new ZipReader(new Uint8ArrayReader(bytes), {
    ...codec, strictness: 'strict', checkCrc32: true, checkOverlappingEntry: true,
  })
  try {
    // Finish checking the central directory before allocating any decompressed file.
    const validate = entryValidator()
    const entries: FileEntry[] = []
    for await (const entry of reader.getEntriesGenerator()) {
      validate(entry.filename, entry.uncompressedSize, entry.directory)
      const type = (entry.unixMode ?? 0) & 0o170000
      if (entry.encrypted || entry.symlink || (type && type !== (entry.directory ? 0o040000 : 0o100000))
        || (entry.compressionMethod !== 0 && entry.compressionMethod !== 8)) {
        throw Error('Unsupported ZIP entry')
      }
      if (entry.directory) {
        if (entry.uncompressedSize || entry.compressedSize || entry.crc32) throw Error('Invalid ZIP directory')
      } else entries.push(entry)
    }
    const files = new Map<string, Uint8Array>()
    for (const entry of entries) {
      // zip.js bounds the actual output by the checked uncompressedSize during inflation.
      files.set(entry.filename, await entry.getData(new Uint8ArrayWriter(1)))
    }
    return files
  } finally {
    await reader.close()
  }
}
