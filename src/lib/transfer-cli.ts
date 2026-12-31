import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { MAX_FILE_BYTES, MAX_ZIP_BYTES, ZipLimitError } from './transfer-zip.js'
import { exportClient, exportArchive, importArchive, restoreClient, TransferError, type Directory } from './transfer.js'

const usage = [
  'node lib/transfer-cli.js export|import [--home DSH_HOME] --profile NAME --file ARCHIVE.zip',
  '  [--glossary PERSONAL_ROOT ...] [--client CLIENT_ZIP]',
  'Export defaults to $DSH_HOME or ~/.dsh. Import requires --home.',
  'Use trusted archives only. Stop the destination DSH first. Existing different data is never replaced.',
].join('\n')

async function stat(path: string) {
  try { return await lstat(path) } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
  }
}

// Never follow links under the selected root. Only fixed paths from the transfer module reach here.
function directory(root: string): Directory {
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

async function readZip(path: string) {
  const info = await stat(path)
  if (!info?.isFile()) throw new TransferError('read', 'archive')
  if (info.size > MAX_ZIP_BYTES) throw new ZipLimitError('ZIP archive too large')
  return readFile(path)
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    home: { type: 'string' }, profile: { type: 'string' }, file: { type: 'string' },
    glossary: { type: 'string', multiple: true }, client: { type: 'string' }, help: { type: 'boolean' },
  } })
  if (values.help) return console.log(usage)
  const [action] = positionals
  const { profile, file, client } = values
  const configured = process.env.DSH_HOME
  const source = configured?.trim() ? configured : '~/.dsh'
  const selected = values.home ?? (action === 'export' ? source : undefined)
  const home = selected === '~' ? homedir() : selected?.startsWith('~/') || selected?.startsWith('~\\')
    ? join(homedir(), selected.slice(2)) : selected
  if (!home || !profile || !file || positionals.length !== 1 || !['export', 'import'].includes(action)) throw Error(usage)
  const roots = await Promise.all((values.glossary ?? []).map(path => realpath(path)))
  if (new Set(roots).size !== roots.length) throw new TransferError('invalid', 'glossary')
  const data = new Map<string, Uint8Array>()
  const relay: Directory = {
    async read(key) { return data.get(key) },
    async create(key, bytes) { data.set(key, bytes) },
  }
  const target = { home: directory(await realpath(home)), profile, glossaries: roots.map(directory), client: client ? relay : undefined }
  if (action === 'export') {
    if (client) await restoreClient(relay, await readZip(client))
    const bytes = await exportArchive(target)
    await writeFile(file, bytes, { flag: 'wx', mode: 0o600 })
    console.log(`export: ${resolve(file)}`)
  } else {
    if (client && await stat(client)) throw new TransferError('conflict', 'client')
    const count = await importArchive(target, await readZip(file))
    if (client) {
      try { await writeFile(client, await exportClient(relay), { flag: 'wx', mode: 0o600 }) } catch {
        throw Error(`written: ${count - data.size} files; pending: ${client}`)
      }
    }
    console.log(`import: ${count} (${data.size} client entries)`)
  }
}

main().catch(error => {
  console.error(error.message)
  if (error instanceof TransferError) {
    if (error.completed.length) console.error('confirmed:', ...error.completed)
    if (error.pending.length) console.error('pending:', ...error.pending)
  }
  process.exitCode = 1
})
