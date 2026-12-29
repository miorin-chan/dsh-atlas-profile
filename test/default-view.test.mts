import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test, { type TestContext } from 'node:test'
import { atlasSettings, name } from '../index.js'
import { ASSET_ROUTE, PROFILE_ROUTE, buildApplyCommand, evaluatePlan, selectItemDraft, togglePresetDraft } from '../lib/planner.js'

const viewOwner = '@miorin/dsh-session-list-toggle'
const viewSetting = `${viewOwner}#default-view`
const title = { en: 'Default view', zh: '默认视图' }
const toggle = {
  id: 'enabled', title: { en: 'Session list', zh: '会话列表视图' }, control: 'switch',
  options: [
    { id: 'on', label: { en: 'On', zh: '开启' }, target: { enabled: true } },
    { id: 'off', label: { en: 'Off', zh: '关闭' }, target: { enabled: false } },
  ],
}
const values = ['all', 'collapsed', 'attention']
const preference = { id: 'view', scope: 'device', values }
const options = values.map((id, index) => ({ id, label: { en: id, zh: ['全部', '收起', '需关注'][index] }, target: { view: id } }))
const choice = { id: 'default-view', control: 'choice', title, options, image: 'atlas/view.svg' }
const doc = { version: 1, owner: viewOwner, preferences: [preference], items: [toggle, choice] }

function fixture(t: TestContext) {
  const base = realpathSync(tmpdir()), root = mkdtempSync(join(base, 'atlas-api-'))
  t.after(() => {
    assert.equal(realpathSync(root), root)
    assert.equal(dirname(root), base)
    assert.match(root, /\/atlas-api-\w+$/)
    rmSync(root, { recursive: true })
  })
  const pkgRoot = (owner: string) => join(root, owner)
  function writePkg(owner: string, declaration: object, svg?: string) {
    mkdirSync(join(pkgRoot(owner), 'atlas'), { recursive: true })
    writeFileSync(join(pkgRoot(owner), 'atlas/settings.json'), JSON.stringify(declaration))
    if (svg) writeFileSync(join(pkgRoot(owner), 'atlas/view.svg'), svg)
  }
  const goodSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>'
  writePkg(viewOwner, doc, goodSvg)

  const profileBundle = { name, installed: true, enabled: true, overrides: [], rows: [] as any[] }
  const bundles: any[] = [
    profileBundle,
    {
      name: viewOwner, installed: true, enabled: false, running: false, overrides: [],
      rows: [{ moduleName: viewOwner, rowId: 'session-list', entryId: 'entry-list' }],
    },
  ]
  const writes: any[] = []
  const installs: any[] = []
  let registryReads = 0
  const pm = {
    listBundles: async () => bundles,
    listPlugins: async () => bundles.filter(b => b.enabled && b.rows.length).map(b => ({
      ...b.rows[0], patchId: b.rows[0].rowId, enabled: Boolean(b.running), fiberPhase: b.running ? 'active' : null,
    })),
    registries: async () => { registryReads++; return { registry: 'https://registry.npmjs.org/', fallbackRegistries: [], resolved: null } },
    async inspect(spec: string) {
      const owner = spec.slice(0, spec.lastIndexOf('@'))
      return { status: 'accepted', kind: 'registry', name: owner, version: '0.1.0', bundle: true, registry: 'https://registry.npmjs.org/' }
    },
    async setBundleEnabled(owner: string, enabled: boolean) {
      writes.push(['bundle', owner, enabled])
      bundles.find(b => b.name === owner).enabled = enabled
      return { application: 'applied' }
    },
    async setPluginEnabled(entry: string, enabled: boolean) {
      writes.push(['plugin', entry, enabled])
      bundles.find(b => b.rows[0]?.entryId === entry).running = enabled
      return { application: 'applied' }
    },
    async installBundle(spec: string, opts: { expected?: { name: string; version: string } }) {
      installs.push([spec, opts])
      const owner = opts.expected!.name
      const row = { moduleName: owner, rowId: `row-${owner}`, entryId: `entry-${owner}` }
      bundles.push({ name: owner, installed: true, enabled: false, running: false, overrides: [], rows: [row] })
      return { application: 'applied', bundle: owner, version: opts.expected!.version }
    },
  }
  const routes = new Map<string, any>()
  let dispose: (() => void) | undefined
  const unregisters: (() => void | Promise<void>)[] = []
  const catalog = atlasSettings({
    pluginManager: pm,
    effect(start: () => () => void) { dispose = start() },
    get() { return undefined },
    inject(keys: string[], install: (scope: any) => void) {
      assert.deepEqual(keys, ['connection'])
      install({
        effect(start: () => () => void) { unregisters.push(start()) },
        connection: { fetch: { register(value: any) { routes.set(value.path, value); return () => { routes.delete(value.path) } } } },
      })
    },
  } as any, pkgRoot)

  const getProfile = (locale = 'zh-CN', method = 'GET') =>
    routes.get(PROFILE_ROUTE).fetch(new Request(`http://localhost${PROFILE_ROUTE}?locale=${locale}`, { method }))
  const postProfile = (body: unknown, contentType = 'application/json') =>
    routes.get(PROFILE_ROUTE).fetch(new Request(`http://localhost${PROFILE_ROUTE}`, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }))
  const getAsset = (owner: string, relPath: string) =>
    routes.get(ASSET_ROUTE).fetch(new Request(`http://localhost${ASSET_ROUTE}?owner=${encodeURIComponent(owner)}&path=${encodeURIComponent(relPath)}`))

  return { catalog, pm, bundles, profileBundle, writes, installs, registryReads: () => registryReads, routes, writePkg, getProfile, postProfile, getAsset, dispose: () => dispose?.(), unregisters }
}

test('standalone GET publishes localized items, device choices, bundled fallbacks and safe assets', async t => {
  const f = fixture(t)
  assert.ok(f.routes.has(PROFILE_ROUTE))
  assert.ok(f.routes.has(ASSET_ROUTE))

  const res = await f.getProfile('zh-CN')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const snap = await res.json()
  assert.equal(snap.version, 1)
  assert.equal(snap.registries.expected, 'https://registry.npmjs.org/')
  assert.equal((await f.getProfile('zh-CN')).status, 200)
  assert.equal(f.registryReads(), 1)
  const view = snap.items.find((i: any) => i.id === viewSetting)
  assert.equal(view.title, '默认视图')
  assert.equal(view.scopes.device, true)
  assert.equal(view.imageUrl, `${ASSET_ROUTE}?owner=${encodeURIComponent(viewOwner)}&path=${encodeURIComponent('atlas/view.svg')}`)
  await assert.rejects(f.catalog.open(viewSetting), /read-only/)

  // Valid declared asset serves with strict sandbox CSP; undeclared/unsafe paths return 400/404.
  const asset = await f.getAsset(viewOwner, 'atlas/view.svg')
  assert.equal(asset.status, 200)
  assert.equal(asset.headers.get('content-type'), 'image/svg+xml; charset=utf-8')
  assert.match(asset.headers.get('content-security-policy')!, /sandbox/)
  assert.equal(asset.headers.get('x-content-type-options'), 'nosniff')
  assert.equal((await f.getAsset(viewOwner, 'atlas/other.svg')).status, 404)
  assert.equal((await f.getAsset(viewOwner, '../escape.svg')).status, 400)
  assert.equal((await f.getProfile('zh-CN', 'DELETE')).status, 405)
  assert.equal((await f.postProfile('{}', 'text/plain')).status, 415)
  assert.deepEqual(f.writes, [])
  f.dispose()
  assert.equal((await f.getProfile()).status, 503)
  await Promise.all(f.unregisters.map(fn => fn()))
  assert.equal(f.routes.size, 0)
})

test('standalone POST apply validates baselines, installs missing bundles and checks post-install declarations', async t => {
  const f = fixture(t)
  const snap = await (await f.getProfile('zh-CN')).json()

  // Toggle focus preset (all 3 members missing).
  const draft = togglePresetDraft(snap, {}, {}, 'focus', true)
  const plan = evaluatePlan(snap, {}, draft)
  const previewRes = await f.postProfile({
    version: 1, action: 'preview-installs', locale: 'zh-CN', owners: plan.installs.map(i => i.owner),
  })
  assert.equal(previewRes.status, 200)
  const preview = await previewRes.json()
  assert.equal(preview.status, 'ready')
  const resolved = Object.fromEntries(preview.packages.map((p: { owner: string; version: string; registry?: string }) => [
    p.owner, { version: p.version, ...(p.registry ? { registry: p.registry } : {}) },
  ]))
  const unknownTicketRes = await f.postProfile(buildApplyCommand(snap, plan, 'expired-or-unknown', resolved))
  assert.equal(unknownTicketRes.status, 409)
  assert.equal((await unknownTicketRes.json()).status, 'stale')
  assert.equal(f.installs.length, 0)
  const cmd = buildApplyCommand(snap, plan, preview.ticket, resolved)

  // Prepare real declarations that installed bundles will have on disk:
  // workspace-switcher & archived-session-viewer match; session-title-history introduces an unexpected extra dependency!
  const swDoc = (owner: string, extraReq = false) => ({
    version: 1, owner,
    items: [{
      id: 'enabled', control: 'switch', title: { en: owner },
      options: [
        { id: 'on', label: { en: 'On' }, target: { enabled: true }, ...(extraReq ? { requires: [{ item: '@extra/dep#x', option: 'on' }] } : {}) },
        { id: 'off', label: { en: 'Off' }, target: { enabled: false } },
      ],
    }],
  })
  f.writePkg('@miorin/dsh-workspace-switcher', swDoc('@miorin/dsh-workspace-switcher'))
  f.writePkg('@miorin/dsh-archived-session-viewer', swDoc('@miorin/dsh-archived-session-viewer'))
  f.writePkg('@miorin/dsh-session-title-history', swDoc('@miorin/dsh-session-title-history', true))

  const beforeApplyReads = f.registryReads()
  const res = await f.postProfile(cmd)
  assert.equal(res.status, 200)
  assert.equal(f.registryReads(), beforeApplyReads + 1)
  const applied = await res.json()
  assert.equal(applied.status, 'partial')
  assert.equal(f.installs.length, 3)
  const historyOutcome = applied.outcomes.find((o: any) => o.owner === '@miorin/dsh-session-title-history')
  assert.equal(historyOutcome.status, 'installed-only')
  assert.equal(historyOutcome.reason, 'extra-requires')
  // The other two were installed AND enabled!
  assert.equal(applied.snapshot.bundles['@miorin/dsh-workspace-switcher'].rowState, 'active')
  assert.equal(applied.snapshot.bundles['@miorin/dsh-archived-session-viewer'].rowState, 'active')
  assert.equal(applied.snapshot.bundles['@miorin/dsh-session-title-history'].rowState, 'unselected')

  // Stale baseline rejects with 409 before mutating anything.
  const staleCmd = buildApplyCommand(snap, evaluatePlan(snap, {}, selectItemDraft(snap, {}, {}, `${viewOwner}#enabled`, 'on')))
  f.bundles[1].enabled = true // externally changed from unselected to disabled
  const staleRes = await f.postProfile(staleCmd)
  assert.equal(staleRes.status, 409)
  assert.equal((await staleRes.json()).status, 'stale')
})
