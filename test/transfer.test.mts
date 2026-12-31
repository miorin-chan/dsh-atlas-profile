import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import {
  checkArchive, checkClient, exportArchive, exportArchiveWithSummary, exportClient, importArchive,
  inspectArchive, isProfileName, restoreClient, TransferError,
} from '../lib/transfer.js'
import { unzipFiles, zipFiles } from '../lib/transfer-zip.js'

const patch = '# saved\n- id: example\n  disabled: !!js false\n  config: { phrases: [{text: demo}], presets: [fixed] }\n'
const manifest = JSON.stringify({ private: true, dependencies: { example: '1.0.0', off: 'link:../off' }, dsh: { profile: { bundles: ['base', 'example'] } } })
const profile = 'profiles/web/'
const plan = '.dsh/glossary-extract/plan.json'
const blob = Buffer.from([0, 128, 255])
const id = createHash('sha256').update(blob).digest('hex')
const attachment = `storages/dsh-sideby-note-attachments/${id}`
const unit = (name: string, tables: object) => JSON.stringify({ unit: { name, version: 1 }, global: null, tables })
const note = { id: 'n', text: 'saved', done: false, updatedAt: 2, createdAt: 1,
  attachments: [{ id, size: 3, name: 'demo', type: 'application/octet-stream' }] }
const files = {
  [profile + 'package.json']: manifest, [profile + 'cordis.patch.yml']: patch,
  [profile + 'pnpm-lock.yaml']: 'lockfileVersion: \'9.0\'\n',
  'cordis.patch.yml': '- id: locale\n  config: { preference: zh }\n',
  'storages/qwen3_asr.json': unit('qwen3_asr', { choices: { voice: { model: 'demo', hotwords: 'DSH,Atlas' } } }),
  'storages/sideby_note.json': unit('sideby_note', { workspaces: { w: { updatedAt: 2, seededSessionIds: [], items: [note, { ...note, id: 'n2' }] } } }),
  [attachment]: blob,
}
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==', 'base64')
const image = { name: '鲸.gif', dataUrl: `data:image/gif;base64,${gif.toString('base64')}` }
const imageFiles = { 'client/whale-post/image.gif': gif, 'client/whale-post/name.txt': image.name }
const clientFiles = { ...imageFiles, 'client/whale-post/skin.txt': 'custom' }
const invalidArchive = { code: 'invalid', location: 'archive' }
const encoder = new TextEncoder()

function fileMap(files: Record<string, string | Uint8Array>) {
  const entries = new Map<string, Uint8Array>()
  for (const [path, value] of Object.entries(files)) {
    entries.set(path, typeof value === 'string' ? encoder.encode(value) : Uint8Array.from(value))
  }
  return entries
}

function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-transfer-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const path = (...parts: string[]) => join(root, ...parts)
  const put = (file: string, data: string | Uint8Array) => {
    mkdirSync(dirname(path(file)), { recursive: true })
    writeFileSync(path(file), data)
  }
  for (const dir of ['from', 'to', 'terms', 'dest']) mkdirSync(path(dir))
  const run = (...args: string[]) => {
    const result = spawnSync(process.execPath, [
      join(import.meta.dirname, '../lib/transfer-cli.js'), ...args, '--profile', 'web', '--file', 'atlas-profile.zip',
    ], { cwd: root, encoding: 'utf8', env: { ...process.env, DSH_HOME: path('from') } })
    assert.equal(result.signal, null)
    return result
  }
  return { path, put, run }
}

test('offline export defaults to DSH_HOME but import always requires an explicit destination', async t => {
  const { path, put, run } = setup(t)
  for (const [file, value] of Object.entries(files)) put(`from/${file}`, value)
  const exported = run('export')
  assert.equal(exported.status, 0, exported.stderr)
  assert.deepEqual(await unzipFiles(readFileSync(path('atlas-profile.zip'))), fileMap(files))
  const rejected = run('import')
  assert.equal(rejected.status, 1)
  assert.match(rejected.stderr, /Import requires --home/)
})

test('offline round trip keeps original storage bytes and excludes local approvals, credentials and unused blobs', async t => {
  const { path, put, run } = setup(t)
  for (const [file, value] of Object.entries(files)) put(`from/${file}`, value)
  put('from/profiles/web/pnpm-workspace.yaml', 'nodeLinker: hoisted\nallowBuilds: { example: true }\n')
  for (const file of ['.credentials.yaml', '.env', 'profiles/web/compatibility.json', 'storages/dsh-sideby-note-attachments/orphan']) put(`from/${file}`, 'NEVER')
  put('atlas-client.zip', await zipFiles(fileMap(clientFiles)))
  const rules = JSON.stringify({ rules: [{ from: 'a', to: 'A' }] })
  put(`terms/${plan}`, rules)
  const exported = run('export', '--home', 'from', '--client', 'atlas-client.zip', '--glossary', 'terms')
  assert.equal(exported.status, 0, exported.stderr)
  const archive = await unzipFiles(readFileSync(path('atlas-profile.zip')))
  assert.deepEqual(archive, fileMap({
    ...files, ...clientFiles, [`glossaries/1/${plan}`]: rules, [profile + 'pnpm-workspace.yaml']: 'nodeLinker: hoisted\n',
  }))
  const imported = run('import', '--home', 'to', '--client', 'restored.zip', '--glossary', 'dest')
  assert.equal(imported.status, 0, imported.stderr)
  for (const [file, value] of Object.entries(files)) assert.deepEqual(readFileSync(path('to', file)), Buffer.from(value))
  assert.deepEqual(readFileSync(path('dest', plan)), readFileSync(path('terms', plan)))
  assert.deepEqual(await unzipFiles(readFileSync(path('restored.zip'))), fileMap(clientFiles))
  assert.equal(readFileSync(path('to/profiles/web/pnpm-workspace.yaml'), 'utf8'), 'nodeLinker: hoisted\n')
})

test('file conflicts anywhere abort before writes and symbolic links cannot redirect an import', t => {
  const { path, put, run } = setup(t)
  for (const [file, value] of Object.entries(files)) put(`from/${file}`, value)
  assert.equal(run('export', '--home', 'from').status, 0)
  for (const [i, file] of ['profiles/web/cordis.patch.yml', 'storages/qwen3_asr.json'].entries()) {
    const dest = `conflict${i}`
    put(`${dest}/${file}`, 'untouched')
    const result = run('import', '--home', dest)
    assert.equal(result.status, 1)
    assert.ok(result.stderr.includes(`conflict: ${file.replace(profile, 'profile/')}`) || result.stderr.includes(`conflict: home/${file}`))
    assert.equal(readFileSync(path(dest, file), 'utf8'), 'untouched')
    assert.equal(existsSync(path(dest, 'profiles/web/package.json')), false)
  }
  symlinkSync(path('dest'), path('to/profiles'), 'junction')
  assert.match(run('import', '--home', 'to').stderr, /unsafe: profiles/)
  assert.equal(existsSync(path('dest/web')), false)
})

function fixture(initial: Record<string, string | Uint8Array> = {}) {
  const values = fileMap(initial)
  const home = {
    read: async (path: string) => values.get(path),
    create: async (path: string, bytes: Uint8Array) => { values.set(path, bytes) },
  }
  return { values, home, profile: 'web', glossaries: [] }
}

test('inspection summarizes validated files and distinguishes complete and client ZIPs', async () => {
  const source = fixture(files), browser = fixture()
  const terms = fixture({ [plan]: '{"rules":[]}' })
  const client = await zipFiles(fileMap(clientFiles))
  await restoreClient(browser.home, client)
  const { bytes, summary } = await exportArchiveWithSummary({ ...source, client: browser.home, glossaries: [terms.home] })
  assert.deepEqual(summary, { profile: 'web', bundles: 2, notes: 2, attachments: 1, hotwords: 2, whale: true, glossaries: 1 })
  assert.deepEqual(await inspectArchive(bytes, false), summary)
  assert.deepEqual(await inspectArchive(client, true), {
    profile: undefined, bundles: 0, notes: undefined, attachments: 0, hotwords: undefined, whale: true, glossaries: 0,
  })
  await assert.rejects(inspectArchive(bytes, true), invalidArchive)
  await assert.rejects(inspectArchive(client, false), invalidArchive)
})

test('legacy JSON archives and client exports are rejected before any write', async () => {
  const target = fixture()
  const archive = Buffer.from(JSON.stringify({ format: 'atlas-profile-transfer', version: 1, entries: [
    ['profile/package.json', manifest], ['profile/cordis.patch.yml', patch],
  ] }))
  const client = Buffer.from(JSON.stringify({ format: 'atlas-profile-client', version: 1, entries: [
    ['client/dsh.whale-post.custom-image.v1', JSON.stringify(image)], ['client/dsh.whale-post.skin.v1', 'custom'],
  ] }))
  await assert.rejects(importArchive(target, archive), invalidArchive)
  await assert.rejects(restoreClient(target.home, client), invalidArchive)
  assert.equal(target.values.size, 0)
})

test('inspection distinguishes absent storage from empty tables and counts normalized hotwords', async () => {
  const source = fixture({ [profile + 'package.json']: manifest, [profile + 'cordis.patch.yml']: patch })
  const inspect = async () => inspectArchive(await exportArchive(source), false)
  const empty = { profile: 'web', bundles: 2, notes: undefined, attachments: 0, hotwords: undefined, whale: false, glossaries: 0 }
  assert.deepEqual(await inspect(), empty)
  source.values.set('storages/sideby_note.json', Buffer.from(unit('sideby_note', {})))
  source.values.set('storages/qwen3_asr.json', Buffer.from(unit('qwen3_asr', {})))
  assert.deepEqual(await inspect(), { ...empty, notes: 0, hotwords: 0 })
  source.values.set('storages/qwen3_asr.json', Buffer.from(unit('qwen3_asr', {
    choices: { voice: { model: 'demo', hotwords: 'Atlas，dsh、 ATLAS ; DSH' } },
  })))
  assert.equal((await inspect()).hotwords, 2)
})

test('inspection accepts only consecutive, fully validated glossary slots', async () => {
  const rules = JSON.stringify({ rules: [{ from: 'demo', to: null }] })
  const withSlot = (slot: string, value: string) => zipFiles(fileMap({
    ...files, [`glossaries/1/${plan}`]: rules, [`glossaries/${slot}/${plan}`]: value,
  }))
  const bytes = await withSlot('2', rules)
  assert.equal((await inspectArchive(bytes, false)).glossaries, 2)
  for (const slot of ['0', '02', '3', '9999999999999']) {
    await assert.rejects(inspectArchive(await withSlot(slot, rules), false), invalidArchive)
  }
  const broken = await withSlot('2', JSON.stringify({ rules: [{ from: 'demo', to: 1 }] }))
  await assert.rejects(inspectArchive(broken, false), { code: 'invalid', location: 'glossary/2' })
})

test('archive checks are read-only and import checks the final glossary again before any write', async () => {
  const terms = fixture({ [plan]: '{"rules":[]}' })
  const bytes = await exportArchive({ ...fixture(files), glossaries: [terms.home] })
  const destination = fixture(), glossary = fixture()
  const target = { ...destination, glossaries: [glossary.home] }
  await assert.rejects(checkArchive(destination, bytes), { code: 'missing', location: 'glossary' })
  assert.ok(isProfileName('web-2.1_test'))
  assert.ok(!isProfileName('../web'))
  await assert.rejects(checkArchive({ ...target, profile: '../web' }, bytes), { code: 'invalid', location: 'profile' })
  await assert.rejects(checkArchive({ ...target, profile: 'web.' }, bytes), { code: 'invalid', location: 'profile' })
  await checkArchive(target, bytes)
  assert.equal(destination.values.size + glossary.values.size, 0)
  glossary.values.set(plan, Buffer.from('keep'))
  const conflict = { code: 'conflict', location: 'glossary/1' }
  await assert.rejects(importArchive(target, bytes), conflict)
  await assert.rejects(checkArchive(target, bytes), conflict)
  assert.equal(destination.values.size, 0)
  assert.equal(glossary.values.get(plan)?.toString(), 'keep')
})

test('a matching browser image is reused regardless of JSON property order', async () => {
  const key = 'dsh.whale-post.custom-image.v1'
  const client = await zipFiles(fileMap(imageFiles))
  for (const value of [image, { dataUrl: image.dataUrl, name: image.name }]) {
    const stored = JSON.stringify(value)
    const { home, values } = fixture({ [key]: stored })
    assert.equal(await restoreClient(home, client), 1)
    assert.equal(Buffer.from(values.get(key)!).toString(), stored)
  }
})

test('client ZIPs preserve original image bytes and filename without requiring a skin selection', async () => {
  const { home, values } = fixture()
  await restoreClient(home, await zipFiles(fileMap(imageFiles)))
  assert.deepEqual([...values.keys()], ['dsh.whale-post.custom-image.v1'])
  assert.deepEqual(JSON.parse(Buffer.from(values.get('dsh.whale-post.custom-image.v1')!).toString()), image)
  assert.deepEqual(await unzipFiles(await exportClient(home)), fileMap(imageFiles))
})

test('client checks validate the asset, never write and cannot authorize a later conflict', async () => {
  const { home, values } = fixture()
  const client = await zipFiles(fileMap(clientFiles))
  const broken = await zipFiles(fileMap({ ...clientFiles, 'client/whale-post/image.gif': new Uint8Array() }))
  await assert.rejects(inspectArchive(broken, true), { code: 'invalid' })
  await checkClient(home, client)
  assert.equal(values.size, 0)
  const key = 'dsh.whale-post.skin.v1'
  values.set(key, Buffer.from('keep'))
  const conflict = { code: 'conflict', location: `client/${key}` }
  await assert.rejects(restoreClient(home, client), conflict)
  await assert.rejects(checkClient(home, client), conflict)
  assert.deepEqual([...values], [[key, Buffer.from('keep')]])
})

test('unexpected files, unsafe patches and damaged attachments never reach the destination', async () => {
  const source = fixture(files), target = fixture()
  const config = profile + 'cordis.patch.yml'
  for (const [file, value, code, location] of [
    ['.credentials.yaml', 'injected', 'invalid', 'archive'],
    [config, '- id: permission\n  disabled: true', 'unsafe', 'profile/cordis.patch.yml'],
    [config, '- id: x\n  config: {apiKey: hidden}', 'unsafe', 'profile/cordis.patch.yml'],
    [config, '- id: [', 'invalid', 'profile/cordis.patch.yml'],
    [attachment, blob.subarray(1), 'invalid', `home/${attachment}`],
    [attachment, Buffer.from('abc'), 'invalid', `home/${attachment}`],
    [attachment, null, 'missing', `home/${attachment}`],
  ] as const) {
    const entries = fileMap(files)
    if (value === null) entries.delete(file)
    else entries.set(file, typeof value === 'string' ? encoder.encode(value) : value)
    const bytes = await zipFiles(entries)
    await assert.rejects(inspectArchive(bytes, false), { code, location })
    await assert.rejects(importArchive(target, bytes), { code, location })
  }
  assert.equal(target.values.size, 0)
  source.values.delete(attachment)
  await assert.rejects(exportArchive(source), { code: 'missing', location: `home/${attachment}` })
})

test('an interrupted write reports confirmed and pending locations and can be retried', async () => {
  const source = fixture(files), target = fixture()
  const archive = await exportArchive(source)
  const write = target.home.create
  target.home.create = async (file, bytes) => {
    if (file === 'cordis.patch.yml') throw Error('read only')
    await write(file, bytes)
  }
  await assert.rejects(importArchive(target, archive), e => {
    assert.ok(e instanceof TransferError)
    assert.equal(e.code, 'write')
    assert.deepEqual(e.completed, ['profile/package.json', 'profile/cordis.patch.yml', 'profile/pnpm-lock.yaml'])
    assert.equal(e.pending[0], 'home/cordis.patch.yml')
    return true
  })
  target.home.create = write
  assert.equal(await importArchive(target, archive), Object.keys(files).length)
  assert.deepEqual(await unzipFiles(await exportArchive(target)), await unzipFiles(archive))
})
