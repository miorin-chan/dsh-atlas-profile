import { object, UnsafeConfiguration, validateLock, validateManifest, validatePatch, workspaceSettings } from './transfer-config.js'
import { noteAttachments, validateVoice } from './transfer-domains.js'
import { imageKey, skinKey, validateWhale } from './transfer-whale.js'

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

const manifest = 'profile/package.json'
const notes = 'home/storages/sideby_note.json'
const voice = 'home/storages/qwen3_asr.json'
const blobs = 'home/storages/dsh-sideby-note-attachments/'
const glossary = '.dsh/glossary-extract/plan.json'
const workspace = 'profile/pnpm-workspace.yaml'
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
const encoder = new TextEncoder()
type Entry = [location: string, value: string]

function base64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(binary)
}

const bytesFor = ([location, value]: Entry) => location.startsWith(blobs)
  ? Uint8Array.from(atob(value), c => c.charCodeAt(0)) : encoder.encode(value)

function parse(json: string, format: string): Map<string, string> {
  try {
    const file = object(JSON.parse(json))
    if (file.format !== format || file.version !== 1 || !Array.isArray(file.entries)) throw Error()
    const data = new Map<string, string>()
    for (const pair of file.entries) {
      if (!Array.isArray(pair) || pair.length !== 2 || pair.some(part => typeof part !== 'string') || data.has(pair[0])) throw Error()
      data.set(pair[0], pair[1])
    }
    return data
  } catch { throw new TransferError('invalid', 'archive') }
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
    const bytes = await root.read(path)
    if (bytes !== undefined) return location.startsWith(blobs) ? base64(bytes) : decoder.decode(bytes)
  } catch (e) {
    throw e instanceof TransferError ? e : new TransferError('read', location)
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

// Use the same allowlist and reference walk for both directions. Resolve all input before writing.
async function collect(target: TransferTarget, archive?: Map<string, string>): Promise<Entry[]> {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(target.profile)) throw new TransferError('invalid', 'profile')
  const entries: Entry[] = []
  async function take(location: string, check: (raw: string) => unknown, required = false) {
    const raw = archive ? archive.get(location) : await read(target, location)
    if (raw === undefined) {
      if (required) throw new TransferError('missing', location)
      return
    }
    try {
      await check(raw)
      const value = location === workspace ? workspaceSettings(raw) : raw
      if (archive && value !== raw) throw new UnsafeConfiguration()
      entries.push([location, value])
    } catch (e) {
      throw new TransferError(e instanceof UnsafeConfiguration ? 'unsafe' : 'invalid', location)
    }
  }
  await take(manifest, validateManifest, true)
  await take('profile/cordis.patch.yml', validatePatch, true)
  await take('profile/pnpm-lock.yaml', validateLock)
  await take(workspace, () => {})
  await take('home/cordis.patch.yml', validatePatch)
  await take(voice, validateVoice)
  let attachments = new Map<string, number>()
  await take(notes, text => { attachments = noteAttachments(text) })
  for (const [id, size] of attachments) {
    const location = blobs + id
    await take(location, async text => {
      const bytes = bytesFor([location, text])
      if (bytes.length !== size) throw Error()
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
      if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== id) throw Error()
    }, true)
  }
  for (let i = 1; i <= target.glossaries.length; i++) await take(`glossary/${i}`, validateGlossary, true)
  if (target.client || archive) entries.push(...await clientEntries(target, archive))
  if (archive && entries.length !== archive.size) {
    const seen = new Set(entries.map(([location]) => location))
    const missing = [...archive.keys()].some(key => key.startsWith('glossary/') && !seen.has(key))
    throw missing ? new TransferError('missing', 'glossary') : new TransferError('invalid', 'archive')
  }
  return entries
}

async function clientEntries(target: TransferTarget, archive?: Map<string, string>) {
  const entries: Entry[] = []
  for (const key of [imageKey, skinKey]) {
    const location = `client/${key}`
    const raw = archive ? archive.get(location) : await read(target, location)
    if (raw === undefined || (!archive && key === skinKey && raw !== 'custom')) continue
    try { validateWhale(key, raw) } catch { throw new TransferError('invalid', location) }
    entries.push([location, raw])
  }
  return entries
}

async function restore(target: TransferTarget, entries: Entry[]) {
  const done = new Set<string>()
  try {
    // A known conflict, even at the last entry, leaves the whole target untouched.
    for (const [location, value] of entries) {
      const current = await read(target, location)
      if (current !== undefined && current !== value) throw new TransferError('conflict', location)
      if (current === value) done.add(location)
    }
    for (const entry of entries) {
      const [location, value] = entry
      if (done.has(location)) continue
      const [root, path] = fileAt(target, location)
      try {
        await root.create(path, bytesFor(entry))
        if (await read(target, location) !== value) throw Error()
      } catch (e) {
        if (e instanceof TransferError) throw new TransferError(e.code, location)
        throw new TransferError('write', location)
      }
      done.add(location)
    }
    return done.size
  } catch (e) {
    if (e instanceof TransferError) {
      e.completed = [...done]
      e.pending = entries.map(([location]) => location).filter(location => !done.has(location))
    }
    throw e
  }
}

const format = 'atlas-profile-transfer'
const clientFormat = 'atlas-profile-client'
export async function exportArchive(target: TransferTarget): Promise<string> {
  return JSON.stringify({ format, version: 1, entries: await collect(target) })
}

export async function importArchive(target: TransferTarget, json: string): Promise<number> {
  return restore(target, await collect(target, parse(json, format)))
}

const clientOnly = (client: Directory): TransferTarget => ({ home: client, profile: '', client, glossaries: [] })

export async function clientJson(client: Directory) {
  return JSON.stringify({ format: clientFormat, version: 1, entries: await clientEntries(clientOnly(client)) })
}

export async function restoreClient(client: Directory, json: string) {
  const archive = parse(json, clientFormat)
  const entries = await clientEntries(clientOnly(client), archive)
  if (entries.length !== archive.size) throw new TransferError('invalid', 'client')
  return restore(clientOnly(client), entries)
}
