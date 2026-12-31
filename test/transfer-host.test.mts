import assert from 'node:assert/strict'
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { type TestContext } from 'node:test'
import type { HostEffectScopeLike, HostFetchRouteLike, RouteDisposer } from '@miorin/dsh-http-bridge/host'
import { apply } from '../index.js'
import { unzipFiles } from '../lib/transfer-zip.js'

const path = '/api/dsh-atlas-profile/export'
const url = `http://localhost${path}`

function fixture(t: TestContext) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'atlas-export-'))
  t.after(() => rmSync(root, { recursive: true }))
  const home = join(root, 'home'), profiles = join(home, 'profiles')
  function profile(dir: string, patch: string) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ dsh: { profile: { bundles: [] } } }))
    writeFileSync(join(dir, 'cordis.patch.yml'), patch)
  }
  profile(join(profiles, 'current'), '[]')
  profile(join(profiles, 'chosen'), '- id: selected')
  profile(join(profiles, 'sensitive'), '- id: sample\n  config: { apiKey: private-marker }')
  profile(join(root, 'outside'), '- id: outside-marker')
  symlinkSync(join(root, 'outside'), join(profiles, 'linked'), 'junction')
  mkdirSync(join(profiles, '.hidden'))
  writeFileSync(join(profiles, 'file'), '')

  const routes = new Map<string, HostFetchRouteLike>()
  const effect = (start: () => RouteDisposer) => t.after(start())
  apply({
    pluginManager: {}, effect, provide() {},
    get(key: string) {
      if (key === 'profileContext') return { home, name: 'current', dir: join(profiles, 'current'), installAnchor: join(root, 'package.json') }
    },
    inject(keys: string[], install: (scope: HostEffectScopeLike) => void) {
      assert.deepEqual(keys, ['connection'])
      install({ effect, connection: { fetch: { register(route) {
        routes.set(route.path, route)
        return () => { routes.delete(route.path) }
      } } } })
    },
  } as any)
  const route = routes.get(path)
  assert.ok(route)
  const post = (body: unknown, type = 'application/json') => route.fetch(new Request(url, {
    method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body),
  }))
  const snapshot = () => readdirSync(root, { recursive: true }).sort().map(file => [
    file, lstatSync(join(root, file), { bigint: true }).ctimeNs,
  ])
  const before = snapshot()
  return { home, root, route, post, assertUnchanged: () => assert.deepEqual(snapshot(), before) }
}

test('Host lists real profiles in the running home and serves the selected profile as a read-only ZIP', async t => {
  const { home, route, post, assertUnchanged } = fixture(t)
  const listing = await route.fetch(new Request(url))
  assert.equal(listing.status, 200)
  assert.deepEqual(await listing.json(), { home, profiles: ['chosen', 'current', 'sensitive'] })
  const response = await post({ profile: 'chosen' })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/zip')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const files = await unzipFiles(new Uint8Array(await response.arrayBuffer()))
  assert.equal(new TextDecoder().decode(files.get('profiles/chosen/cordis.patch.yml')), '- id: selected')
  assertUnchanged()
})

test('Host accepts only a JSON profile name and rejects filesystem paths and writes', async t => {
  const { root, route, post, assertUnchanged } = fixture(t)
  assert.equal((await route.fetch(new Request(url, { method: 'DELETE' }))).status, 405)
  assert.equal((await post({ profile: 'chosen' }, 'text/plain')).status, 415)
  for (const body of [
    { profile: 'chosen', home: root }, { profile: 'chosen', path: join(root, 'out.zip') },
    { profile: '../../outside' }, { profile: 123 }, {},
  ]) assert.equal((await post(body)).status, 400, JSON.stringify(body))
  assertUnchanged()
})

test('Host refuses missing, sensitive and linked profiles without returning file contents', async t => {
  const { post, assertUnchanged } = fixture(t)
  for (const profile of ['missing', 'sensitive', 'linked']) {
    const response = await post({ profile })
    assert.equal(response.ok, false, profile)
    assert.doesNotMatch(await response.text(), /private-marker|outside-marker/)
  }
  assertUnchanged()
})
