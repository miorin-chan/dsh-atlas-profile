import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { clientJson, exportArchive, importArchive, restoreClient, TransferError, type Directory } from './transfer.js'

const usage = [
  'node lib/transfer-cli.js export|import --home DSH_HOME --profile NAME --file ARCHIVE',
  '  [--glossary PERSONAL_ROOT ...] [--client CLIENT_JSON]',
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

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    home: { type: 'string' }, profile: { type: 'string' }, file: { type: 'string' },
    glossary: { type: 'string', multiple: true }, client: { type: 'string' }, help: { type: 'boolean' },
  } })
  if (values.help) return console.log(usage)
  const [action] = positionals
  const { home, profile, file, client } = values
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
    if (client) await restoreClient(relay, await readFile(client, 'utf8'))
    const json = await exportArchive(target)
    await writeFile(file, json, { flag: 'wx', mode: 0o600 })
    console.log(`export: ${resolve(file)}`)
  } else {
    if (client && await stat(client)) throw new TransferError('conflict', 'client')
    const count = await importArchive(target, await readFile(file, 'utf8'))
    if (client) {
      try { await writeFile(client, await clientJson(relay), { flag: 'wx', mode: 0o600 }) } catch {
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
