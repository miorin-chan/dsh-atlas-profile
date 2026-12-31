import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { exportArchive, importArchive, TransferError } from '../lib/transfer.js'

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
const client = JSON.stringify({ format: 'atlas-profile-client', version: 1, entries: [
  ['client/dsh.whale-post.custom-image.v1', JSON.stringify({ name: 'a.gif', dataUrl: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==' })],
  ['client/dsh.whale-post.skin.v1', 'custom'],
] })

function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'atlas-transfer-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const path = (...parts: string[]) => join(root, ...parts)
  const put = (file: string, data: string | Buffer) => {
    mkdirSync(dirname(path(file)), { recursive: true })
    writeFileSync(path(file), data)
  }
  for (const dir of ['from', 'to', 'terms', 'dest']) mkdirSync(path(dir))
  const run = (...args: string[]) => {
    const result = spawnSync(process.execPath, [join(import.meta.dirname, '../lib/transfer-cli.js'), ...args, '--profile', 'web', '--file', 'archive'], { cwd: root, encoding: 'utf8' })
    assert.equal(result.signal, null)
    return result
  }
  return { path, put, run }
}

test('offline round trip keeps original storage bytes and excludes local approvals, credentials and unused blobs', t => {
  const { path, put, run } = setup(t)
  for (const [file, value] of Object.entries(files)) put(`from/${file}`, value)
  put('from/profiles/web/pnpm-workspace.yaml', 'nodeLinker: hoisted\nallowBuilds: { example: true }\n')
  for (const file of ['.credentials.yaml', '.env', 'profiles/web/compatibility.json', 'storages/dsh-sideby-note-attachments/orphan']) put(`from/${file}`, 'NEVER')
  put('client.json', client)
  put(`terms/${plan}`, JSON.stringify({ rules: [{ from: 'a', to: 'A' }] }))
  const exported = run('export', '--home', 'from', '--client', 'client.json', '--glossary', 'terms')
  assert.equal(exported.status, 0, exported.stderr)
  const json = readFileSync(path('archive'), 'utf8')
  assert.doesNotMatch(json, /NEVER|allowBuilds/)
  assert.equal(JSON.parse(json).entries.filter(([key]: [string]) => key === `home/${attachment}`).length, 1)
  const imported = run('import', '--home', 'to', '--client', 'restored.json', '--glossary', 'dest')
  assert.equal(imported.status, 0, imported.stderr)
  for (const [file, value] of Object.entries(files)) assert.deepEqual(readFileSync(path('to', file)), Buffer.from(value))
  assert.deepEqual(readFileSync(path('dest', plan)), readFileSync(path('terms', plan)))
  assert.equal(readFileSync(path('restored.json'), 'utf8'), client)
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

function fixture() {
  const values = new Map<string, Uint8Array>()
  const home = {
    read: async (path: string) => values.get(path),
    create: async (path: string, bytes: Uint8Array) => { values.set(path, bytes) },
  }
  return { values, home, profile: 'web', glossaries: [] }
}

test('untrusted paths, permissions, duplicate entries and damaged notes never reach the destination', async () => {
  const source = fixture(), target = fixture()
  for (const [file, raw] of Object.entries(files)) source.values.set(file, Buffer.from(raw))
  const json = await exportArchive(source)
  for (const [location, value, code] of [['home/../../extra', 'injected', 'invalid'],
    ['profile/cordis.patch.yml', '- id: permission\n  disabled: true', 'unsafe'],
    ['profile/cordis.patch.yml', '- id: x\n  config: {apiKey: hidden}', 'unsafe'],
    ['profile/cordis.patch.yml', '- id: [', 'invalid'],
    [`home/${attachment}`, 'YWJj', 'invalid'], [`home/${attachment}`, null, 'missing']] as const) {
    const archive = JSON.parse(json)
    archive.entries = archive.entries.filter(([key]: [string]) => key !== location)
    if (value !== null) archive.entries.push([location, value])
    await assert.rejects(importArchive(target, JSON.stringify(archive)), { code })
  }
  const duplicate = JSON.parse(json)
  duplicate.entries.push(duplicate.entries[0])
  await assert.rejects(importArchive(target, JSON.stringify(duplicate)), { code: 'invalid' })
  assert.equal(target.values.size, 0)
  source.values.delete(attachment)
  await assert.rejects(exportArchive(source), { code: 'missing', location: `home/${attachment}` })
})

test('an interrupted write reports confirmed and pending locations and can be retried', async () => {
  const source = fixture(), target = fixture()
  for (const [file, raw] of Object.entries(files)) source.values.set(file, Buffer.from(raw))
  const json = await exportArchive(source)
  const write = target.home.create
  target.home.create = async (file, bytes) => {
    if (file === 'cordis.patch.yml') throw Error('read only')
    await write(file, bytes)
  }
  await assert.rejects(importArchive(target, json), e => {
    assert.ok(e instanceof TransferError)
    assert.equal(e.code, 'write')
    assert.deepEqual(e.completed, ['profile/package.json', 'profile/cordis.patch.yml', 'profile/pnpm-lock.yaml'])
    assert.equal(e.pending[0], 'home/cordis.patch.yml')
    return true
  })
  target.home.create = write
  assert.equal(await importArchive(target, json), Object.keys(files).length)
  assert.equal(await exportArchive(target), json)
})
