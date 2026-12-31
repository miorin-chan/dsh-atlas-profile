import { inspectManifest, object, UnsafeConfiguration, validateLock, validatePatch, workspaceSettings } from './transfer-config.js'
import { inspectNotes, inspectVoice } from './transfer-domains.js'
import { imageKey, skinKey, validateWhale } from './transfer-whale.js'
import { glossary, isProfileName, pack, unpack } from './transfer-files.js'
import { MAX_TOTAL_BYTES, ZipLimitError } from './transfer-zip.js'

export { isProfileName }

type Failure = 'conflict' | 'invalid' | 'read' | 'write' | 'unsafe' | 'missing'
export class TransferError extends Error {
  completed: string[] = []
  pending: string[] = []
  constructor(readonly code: Failure, readonly location: string) {
    super(`${code}: ${location}`)
  }
}

// Paths are generated here, never taken from the archive or a saved configuration.
export interface Directory {
  read(path: string): Promise<Uint8Array | undefined>
  create(path: string, bytes: Uint8Array): Promise<void>
}
export interface TransferTarget {
  home: Directory
  profile: string
  glossaries: Directory[]
  client?: Directory
}
export type TransferSummary = {
  profile: string | undefined
  bundles: number
  notes: number | undefined
  attachments: number
  hotwords: number | undefined
  whale: boolean
  glossaries: number
}

const manifest = 'profile/package.json'
const notes = 'home/storages/sideby_note.json'
const voice = 'home/storages/qwen3_asr.json'
const blobs = 'home/storages/dsh-sideby-note-attachments/'
const workspace = 'profile/pnpm-workspace.yaml'
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const encoder = new TextEncoder()
type Entry = [location: string, value: Uint8Array]

function equal(current: Uint8Array | undefined, value: Uint8Array) {
  return current?.length === value.length && current.every((byte, index) => byte === value[index])
}

// Browser assets are rebuilt from two ZIP files. The original JSON key order is immaterial.
function matches(location: string, current: Uint8Array, value: Uint8Array) {
  if (equal(current, value)) return true
  if (location !== `client/${imageKey}`) return false
  try {
    const saved = object(JSON.parse(decoder.decode(current)))
    const incoming = object(JSON.parse(decoder.decode(value)))
    return saved.name === incoming.name && saved.dataUrl === incoming.dataUrl
  } catch { return false }
}

function fileAt(target: TransferTarget, location: string): [Directory, string] {
  if (location.startsWith('profile/')) return [target.home, `profiles/${target.profile}/${location.slice(8)}`]
  if (location.startsWith('home/')) return [target.home, location.slice(5)]
  if (location.startsWith('glossary/')) return [target.glossaries[Number(location.slice(9)) - 1], glossary]
  if (!target.client) throw new TransferError('missing', 'client')
  return [target.client, location.slice(7)]
}

async function read(target: TransferTarget, location: string) {
  const [root, path] = fileAt(target, location)
  try {
    return await root.read(path)
  } catch (e) {
    if (e instanceof TransferError || e instanceof ZipLimitError) throw e
    throw new TransferError('read', location)
  }
}

function validateGlossary(text: string) {
  const { rules } = object(JSON.parse(text))
  if (!Array.isArray(rules)) throw Error()
  for (const rule of rules) {
    const { from, to } = object(rule)
    if (typeof from !== 'string' || !(to === null || typeof to === 'string')) throw Error()
  }
}

// Generate every location from the allowlist, referenced attachments and consecutive glossary slots.
async function collect(source: TransferTarget | Awaited<ReturnType<typeof unpack>>, clientOnly: boolean) {
  const archive = 'slots' in source
  if (!archive && !clientOnly && !isProfileName(source.profile)) throw new TransferError('invalid', 'profile')
  const entries: Entry[] = []
  const summary: TransferSummary = {
    profile: clientOnly ? undefined : source.profile, bundles: 0, notes: undefined, attachments: 0,
    hotwords: undefined, whale: false, glossaries: 0,
  }
  let total = 0
  async function get(location: string) {
    if (archive) return source.slots.get(location)
    const bytes = await read(source, location)
    total += bytes?.byteLength ?? 0
    if (total > MAX_TOTAL_BYTES) throw new ZipLimitError('ZIP content too large')
    return bytes
  }
  async function take<T>(location: string, check: (raw: string) => T, required = false) {
    const bytes = await get(location)
    if (bytes === undefined) {
      if (required) throw new TransferError('missing', location)
      return
    }
    try {
      const raw = decoder.decode(bytes)
      if (!archive && location === `client/${skinKey}` && raw !== 'custom') return
      const result = check(raw)
      const value = location === workspace ? workspaceSettings(raw) : raw
      if (archive && value !== raw) throw new UnsafeConfiguration()
      entries.push([location, value === raw ? bytes : encoder.encode(value)])
      return result
    } catch (e) {
      throw new TransferError(e instanceof UnsafeConfiguration ? 'unsafe' : 'invalid', location)
    }
  }

  if (!clientOnly) {
    await take(manifest, text => { summary.bundles = inspectManifest(text) }, true)
    await take('profile/cordis.patch.yml', validatePatch, true)
    await take('profile/pnpm-lock.yaml', validateLock)
    await take(workspace, () => {})
    await take('home/cordis.patch.yml', validatePatch)
    summary.hotwords = await take(voice, inspectVoice)
    const storage = await take(notes, inspectNotes)
    summary.notes = storage?.count
    summary.attachments = storage?.files.size ?? 0
    for (const [id, size] of storage?.files ?? []) {
      const location = blobs + id
      const bytes = await get(location)
      if (!bytes) throw new TransferError('missing', location)
      if (bytes.length !== size) throw new TransferError('invalid', location)
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== id) throw new TransferError('invalid', location)
      entries.push([location, bytes])
    }
    for (let i = 1; ; i++) {
      const location = `glossary/${i}`
      if (archive ? !source.slots.has(location) : i > source.glossaries.length) break
      await take(location, validateGlossary, true)
      summary.glossaries++
    }
  }

  if (archive || source.client) {
    for (const key of [imageKey, skinKey]) {
      const location = `client/${key}`
      await take(location, raw => {
        validateWhale(key, raw)
        if (key === imageKey) summary.whale = true
      })
    }
  }
  if (archive && entries.length !== source.slots.size) {
    throw new TransferError('invalid', clientOnly ? 'client' : 'archive')
  }
  return { entries, summary }
}

function failure(error: unknown, entries: Entry[], done: Set<string>): never {
  if (error instanceof TransferError) {
    error.completed = [...done]
    error.pending = entries.map(([location]) => location).filter(location => !done.has(location))
  }
  throw error
}

async function preflight(target: TransferTarget, bytes: Uint8Array, clientOnly: boolean) {
  if (!clientOnly && !isProfileName(target.profile)) throw new TransferError('invalid', 'profile')
  const { entries, summary } = await decode(bytes, clientOnly)
  if (target.glossaries.length < summary.glossaries) throw new TransferError('missing', 'glossary')
  if (target.glossaries.length > summary.glossaries) throw new TransferError('missing', `glossary/${summary.glossaries + 1}`)
  const done = new Set<string>()
  try {
    for (const [location, value] of entries) {
      const current = await read(target, location)
      if (current === undefined) continue
      if (!matches(location, current, value)) throw new TransferError('conflict', location)
      done.add(location)
    }
    return { entries, done }
  } catch (e) {
    failure(e, entries, done)
  }
}

async function restore(target: TransferTarget, bytes: Uint8Array, clientOnly: boolean) {
  const { entries, done } = await preflight(target, bytes, clientOnly)
  try {
    for (const entry of entries) {
      const [location, value] = entry
      if (done.has(location)) continue
      const [root, path] = fileAt(target, location)
      try {
        await root.create(path, value)
        if (!equal(await read(target, location), value)) throw Error()
      } catch (e) {
        if (e instanceof TransferError) throw new TransferError(e.code, location)
        throw new TransferError('write', location)
      }
      done.add(location)
    }
    return done.size
  } catch (e) {
    failure(e, entries, done)
  }
}

const clientTarget = (client: Directory): TransferTarget => ({ home: client, profile: '', client, glossaries: [] })

async function decode(bytes: Uint8Array, clientOnly: boolean) {
  const files = await unpack(bytes, clientOnly).catch(error => {
    if (error instanceof ZipLimitError) throw error
    throw new TransferError('invalid', 'archive')
  })
  return collect(files, clientOnly)
}

export async function inspectArchive(bytes: Uint8Array, clientOnly: boolean): Promise<TransferSummary> {
  return (await decode(bytes, clientOnly)).summary
}

export async function exportArchiveWithSummary(target: TransferTarget) {
  const { entries, summary } = await collect(target, false)
  return { bytes: await pack(entries, target.profile), summary }
}

export async function exportArchive(target: TransferTarget): Promise<Uint8Array> {
  return (await exportArchiveWithSummary(target)).bytes
}

export async function exportClient(client: Directory) {
  const { entries } = await collect(clientTarget(client), true)
  return pack(entries, '')
}

export async function checkArchive(target: TransferTarget, bytes: Uint8Array): Promise<void> {
  await preflight(target, bytes, false)
}

export async function checkClient(client: Directory, bytes: Uint8Array): Promise<void> {
  await preflight(clientTarget(client), bytes, true)
}

export async function importArchive(target: TransferTarget, bytes: Uint8Array): Promise<number> {
  return restore(target, bytes, false)
}

export async function restoreClient(client: Directory, bytes: Uint8Array) {
  return restore(clientTarget(client), bytes, true)
}
