import { constants } from 'node:fs'
import { open, realpath, stat } from 'node:fs/promises'
import { extname, join, sep } from 'node:path'
import {
  ACTIVITY_HUB_INBOX, ACTIVITY_HUB_SURFACE, MAX_DECLARATION_BYTES, MAX_RASTER_BYTES, MAX_SVG_BYTES,
  isSafeRelativeAssetPath, parseDeclaration, pickText, validateSvgContent,
} from './contract.js'

export {
  ACTIVITY_HUB_INBOX as inbox,
  ACTIVITY_HUB_SURFACE as surface,
  parseDeclaration,
  pickText as text,
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

async function readBoundedFile(root: string, relPath: string, limit: number): Promise<Buffer> {
  const realRoot = await realpath(root)
  const target = join(realRoot, relPath)
  const realTarget = await realpath(target)
  if (realTarget !== target || !(realTarget === realRoot || realTarget.startsWith(`${realRoot}${sep}`))) {
    throw Error(`Linked or out-of-bundle path: ${relPath}`)
  }
  const file = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const info = await file.stat()
    const current = await stat(target)
    if (!info.isFile() || info.dev !== current.dev || info.ino !== current.ino || await realpath(target) !== target) {
      throw Error(`Invalid file: ${relPath}`)
    }
    if (info.size > limit) throw Error(`Oversized file (${info.size} > ${limit}): ${relPath}`)
    const bytes = Buffer.alloc(info.size + 1)
    const { bytesRead } = await file.read(bytes)
    if (bytesRead !== info.size) throw Error(`Incomplete or changed file: ${relPath}`)
    return bytes.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}

export async function readDeclaration(root: string): Promise<unknown> {
  const bytes = await readBoundedFile(root, 'atlas/settings.json', MAX_DECLARATION_BYTES)
  const raw = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  return JSON.parse(raw)
}

export interface BundleAsset {
  bytes: Buffer
  contentType: 'image/svg+xml; charset=utf-8' | 'image/png' | 'image/webp'
}

export async function readBundleAsset(root: string, relPath: string): Promise<BundleAsset> {
  if (!isSafeRelativeAssetPath(relPath)) throw Error(`Unsafe asset path: ${relPath}`)
  const ext = extname(relPath).toLowerCase()
  if (ext === '.svg') {
    const bytes = await readBoundedFile(root, relPath, MAX_SVG_BYTES)
    const content = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    validateSvgContent(content)
    return { bytes, contentType: 'image/svg+xml; charset=utf-8' }
  }
  if (ext === '.png') {
    const bytes = await readBoundedFile(root, relPath, MAX_RASTER_BYTES)
    if (bytes.length < PNG_MAGIC.length || !bytes.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) {
      throw Error(`Invalid PNG asset: ${relPath}`)
    }
    return { bytes, contentType: 'image/png' }
  }
  if (ext === '.webp') {
    const bytes = await readBoundedFile(root, relPath, MAX_RASTER_BYTES)
    if (bytes.length < 12 || bytes.subarray(0, 4).toString('ascii') !== 'RIFF'
      || bytes.subarray(8, 12).toString('ascii') !== 'WEBP') {
      throw Error(`Invalid WebP asset: ${relPath}`)
    }
    return { bytes, contentType: 'image/webp' }
  }
  throw Error(`Unsupported asset extension: ${relPath}`)
}
