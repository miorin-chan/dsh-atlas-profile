import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { atlasSettings } from '../index.js'
import { UNIVERSE_OWNER } from '../lib/planner.js'

function makeHost(opts: {
  runtime?: string
  bundles?: any[]
  registry?: string | null
  inspect?: (spec: string) => Promise<any>
  installBundle?: (spec: string, options: any) => Promise<any>
}) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-profile-uv-'))
  if (opts.runtime) {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh', version: opts.runtime }))
  }
  let bundles = opts.bundles ?? []
  let registry = opts.registry === undefined ? 'https://registry.npmjs.org/' : opts.registry
  const inspected: string[] = []
  const installed: Array<{ spec: string; options: any }> = []
  const cleanups: Array<() => void> = []
  const ctx: any = {
    get: (k: string) => k === 'profileContext' ? { installAnchor: join(dir, 'package.json'), dir } : undefined,
    effect: (fn: () => () => void) => cleanups.push(fn()),
    pluginManager: {
      listBundles: async () => bundles,
      listPlugins: async () => [],
      registries: async () => ({ registry, resolved: registry, fallbackRegistries: [] }),
      inspect: opts.inspect ? async (spec: string) => { inspected.push(spec); return opts.inspect!(spec) } : undefined,
      installBundle: async (spec: string, options: any) => {
        installed.push({ spec, options })
        if (opts.installBundle) return opts.installBundle(spec, options)
        bundles = [...bundles, { name: UNIVERSE_OWNER, installed: true, enabled: true, version: options.expected?.version ?? '0.1.0', rows: [{ rowId: 'r1', entryId: 'e1', moduleName: UNIVERSE_OWNER }], overrides: [] }]
        return { application: 'applied' }
      },
    },
  }
  const svc = atlasSettings(ctx, () => dir)
  return {
    svc, inspected, installed,
    setRegistry: (next: string | null) => { registry = next },
    setBundles: (next: any[]) => { bundles = next },
    close: () => { cleanups.forEach(fn => fn()); rmSync(dir, { recursive: true, force: true }) },
  }
}

test('previewUniverse prefers DSH release-line tag, falls back to @latest, and installs with single-use ticket', async t => {
  const host = makeHost({
    runtime: '0.3.0-rc.4',
    inspect: async spec => spec.endsWith('@dsh-0.3.0')
      ? { status: 'refused', problem: 'not-found', reason: 'missing tag' }
      : { status: 'accepted', kind: 'registry', name: UNIVERSE_OWNER, version: '0.1.0', bundle: true, registry: 'https://registry.npmjs.org/' },
  })
  t.after(() => host.close())

  const preview = await host.svc.previewUniverse('zh')
  assert.equal(preview.status, 'ready')
  assert.equal(preview.owner, UNIVERSE_OWNER)
  assert.equal(preview.packageVersion, '0.1.0')
  assert.equal(preview.registry, 'https://registry.npmjs.org/')
  assert.deepEqual(host.inspected, [`${UNIVERSE_OWNER}@dsh-0.3.0`, `${UNIVERSE_OWNER}@latest`])

  const applied = await host.svc.installUniverse('zh', preview.ticket!)
  assert.equal(applied.status, 'applied')
  assert.equal(applied.snapshot?.bundles[UNIVERSE_OWNER]?.installed, true)
  assert.deepEqual(host.installed, [{
    spec: `${UNIVERSE_OWNER}@0.1.0`,
    options: { enabled: true, saveExact: true, expected: { name: UNIVERSE_OWNER, version: '0.1.0' }, registry: 'https://registry.npmjs.org/' },
  }])

  // Reusing the consumed ticket is rejected as stale.
  const replay = await host.svc.installUniverse('zh', preview.ticket!)
  assert.equal(replay.status, 'stale')
})

test('previewUniverse and installUniverse reject already-installed, registry drift, scripts and unexpected packages', async t => {
  const host = makeHost({
    runtime: '0.3.0-rc.4',
    inspect: async () => ({ status: 'accepted', kind: 'registry', name: UNIVERSE_OWNER, version: '0.1.0', bundle: true, registry: 'https://registry.npmjs.org/' }),
  })
  t.after(() => host.close())

  // Registry drift between preview and install returns conflict without calling installBundle.
  const p1 = await host.svc.previewUniverse('en')
  assert.equal(p1.status, 'ready')
  host.setRegistry('https://mirror.example/')
  const drift = await host.svc.installUniverse('en', p1.ticket!)
  assert.equal(drift.status, 'conflict')
  assert.equal(host.installed.length, 0)

  // Already-installed bundle short-circuits preview without touching the registry.
  host.setBundles([{ name: UNIVERSE_OWNER, installed: true, enabled: false, version: '0.1.0', rows: [{ rowId: 'r1', moduleName: UNIVERSE_OWNER }], overrides: [] }])
  const beforeInspects = host.inspected.length
  const already = await host.svc.previewUniverse('en')
  assert.equal(already.status, 'already-installed')
  assert.equal(host.inspected.length, beforeInspects)

  // A bundle that includes Universe as a component counts as well, even with its switch off.
  const carrier = { name: '@miorin/dsh-atlas', installed: true, enabled: false, version: '0.1.0', overrides: [] as string[] }
  host.setRegistry('https://registry.npmjs.org/')
  host.setBundles([])
  const p0 = await host.svc.previewUniverse('en')
  assert.equal(p0.status, 'ready')
  assert.equal((await host.svc.snapshot('en')).bundles[UNIVERSE_OWNER], undefined)
  host.setBundles([{ ...carrier, rows: [{ rowId: 'dsh-atlas-universe', moduleName: UNIVERSE_OWNER }] }])
  const late = await host.svc.installUniverse('en', p0.ticket!)
  assert.equal(late.status, 'already-installed')
  assert.equal(late.snapshot?.bundles[UNIVERSE_OWNER]?.installed, true)
  assert.equal((await host.svc.previewUniverse('en')).status, 'already-installed')
  assert.equal(host.installed.length, 0)
  // Neither an unrelated bundle nor one that was only offered counts.
  for (const other of [
    { ...carrier, rows: [{ rowId: 'dsh-atlas-profile', moduleName: '@miorin/dsh-atlas-profile' }] },
    { ...carrier, installed: false, rows: [{ rowId: 'dsh-atlas-universe', moduleName: UNIVERSE_OWNER }] },
  ]) {
    host.setBundles([other])
    assert.equal((await host.svc.previewUniverse('en')).status, 'ready')
  }

  // Build-blocked scripts and unexpected-package map cleanly and preserve diagnostics.
  const hostBlocked = makeHost({
    inspect: async () => ({ status: 'accepted', kind: 'registry', name: UNIVERSE_OWNER, version: '0.1.0', bundle: true, registry: 'https://registry.npmjs.org/' }),
    installBundle: async () => ({ application: 'failed', pendingBuilds: [UNIVERSE_OWNER] }),
  })
  t.after(() => hostBlocked.close())
  const p2 = await hostBlocked.svc.previewUniverse('zh')
  const blocked = await hostBlocked.svc.installUniverse('zh', p2.ticket!)
  assert.equal(blocked.status, 'failed')
  assert.equal(blocked.reason, 'scripts')
  assert.equal(blocked.detail, `allowBuilds: ${UNIVERSE_OWNER}`)

  const hostMoved = makeHost({
    inspect: async () => ({ status: 'accepted', kind: 'registry', name: UNIVERSE_OWNER, version: '0.1.0', bundle: true, registry: 'https://registry.npmjs.org/' }),
    installBundle: async () => ({
      application: 'failed',
      error: { code: 'unexpected-package' },
      packageResult: { output: 'dsh: installation rejected: @miorin/dsh-atlas-universe@0.0.9 is installed where @miorin/dsh-atlas-universe@0.1.0 was expected' },
    }),
  })
  t.after(() => hostMoved.close())
  const p3 = await hostMoved.svc.previewUniverse('zh')
  const moved = await hostMoved.svc.installUniverse('zh', p3.ticket!)
  assert.equal(moved.status, 'stale')
  assert.equal(moved.reason, 'unexpected-package')
  assert.match(moved.detail ?? '', /installation rejected/)
})
