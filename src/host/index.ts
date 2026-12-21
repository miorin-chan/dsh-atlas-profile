import { createRequire } from 'node:module'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type { BundleInfo, ChangeResult, PluginEntryId, PluginInfo } from '@deepseek-ai/dsh-plugin-manager'
import { inbox, parseSimple, readDeclaration, surface, text } from '../lib/declaration.js'
import { viewOwner, viewRoute, type DefaultViewItem, type ViewResponse } from '../lib/default-view.js'
import { owner as sidebar, parseLayout, setting, type Layout, type Mode } from '../lib/right-panel.js'

export const name = '@miorin/dsh-atlas-profile'
export const inject = ['pluginManager', 'profileContext']

type Saved = { state: 'explicit', value: Mode } | { state: 'inherited', value?: Mode } | { state: 'unavailable', reason: string }
type Row = { state: 'unselected', entry?: never } | { state: 'disabled' | 'active', entry: PluginEntryId }
type Preference = { read(): unknown, write?(mode: Mode): Promise<void> | void }

function preference(service: unknown): Preference | undefined {
  if (!service || typeof service !== 'object' || !('version' in service) || service.version !== 1
    || !('mode' in service)) return
  const { mode } = service
  if (mode && typeof mode === 'object' && 'read' in mode && typeof mode.read === 'function'
    && (!('write' in mode) || typeof mode.write === 'function')) return mode as Preference
}

async function readMode(mode: Preference | undefined): Promise<Saved> {
  try {
    const raw = await mode?.read()
    if (raw && typeof raw === 'object' && 'state' in raw && raw.state === 'inherited' && !('value' in raw)) {
      return { state: 'inherited' }
    }
    if (raw && typeof raw === 'object' && 'state' in raw && 'value' in raw
      && (raw.state === 'explicit' || raw.state === 'inherited')
      && (raw.value === 'left-sidebar' || raw.value === 'fullscreen')) return { state: raw.state, value: raw.value }
  } catch { /* A failed read never authorizes a write. */ }
  return { state: 'unavailable', reason: 'mode' }
}

function applied(change: ChangeResult) {
  if (change.application !== 'applied') throw Error(`Native switch: ${change.application}`)
}

type Item = ReturnType<typeof parseSimple | typeof parseLayout>
type Target = Layout | Extract<Item, { control: 'switch' }>['options'][number]

function matches(target: Target, row: Row, saved?: Saved) {
  if (!target.enabled) return row.state !== 'active'
  return row.state === 'active' && (!('mode' in target) || (saved?.state === 'explicit' && saved.value === target.mode))
}

export function apply(ctx: Context): void {
  ctx.provide('atlasSettings', atlasSettings(ctx, owner => {
    const { installAnchor, dir } = ctx.get('profileContext')!
    const { resolveBundleDir } = createRequire(installAnchor)('@deepseek-ai/dsh-app-boot')
    return resolveBundleDir('atlas', owner, installAnchor, dir)
  }))
}

function nativeRow(owner: string, bundles: BundleInfo[], plugins: PluginInfo[]): { row: Row, rowId: string } {
  const candidates = bundles.filter(b => b.name === owner && b.installed)
  const [bundle] = candidates
  if (candidates.length !== 1 || bundle.error || bundle.rows.length !== 1 || bundle.overrides.length
    || bundle.rows[0].moduleName !== owner) throw Error('Expected one installed single-row bundle')
  const { entryId, rowId } = bundle.rows[0]
  if (bundles.some(b => b !== bundle && b.enabled && (b.overrides.includes(rowId)
    || b.rows.some(r => r.rowId === rowId || r.moduleName === owner)))) throw Error('Ambiguous plugin row')
  const rows = plugins.filter(p => p.moduleName === owner || p.patchId === rowId)
  if (!bundle.enabled && !rows.length) return { row: { state: 'unselected' }, rowId }
  const [current] = rows
  if (!bundle.enabled || rows.length !== 1 || current.moduleName !== owner || current.entryId !== entryId
    || current.patchId !== rowId) throw Error('Missing or ambiguous plugin row')
  if (current.enabled ? current.fiberPhase !== 'active' : current.fiberPhase !== null) {
    throw Error(`Unverified plugin state: ${current.fiberPhase}`)
  }
  return { row: { state: current.enabled ? 'active' : 'disabled', entry: current.entryId }, rowId }
}

export function atlasSettings(ctx: Context, root: (owner: string) => string) {
  const pm = ctx.pluginManager
  const current = () => preference(ctx.get(`atlas:${setting}`))
  let active = true
  ctx.effect(() => () => { active = false })

  function live(binding?: Preference) {
    if (!active || (binding && current() !== binding)) throw Error('Setting binding changed; read again')
  }

  async function inventory(locale: string, knownBundles?: BundleInfo[]) {
    live()
    const bundles = knownBundles ?? await pm.listBundles()
    const plugins = await pm.listPlugins()
    const installed = bundles.filter(b => b.installed && b.name !== name)
    async function parse(owner: string) {
      if (!installed.some(b => b.name === owner)) throw Error('Unknown installed bundle')
      const raw = await readDeclaration(root(owner))
      return owner === sidebar ? parseLayout(raw, locale) : parseSimple(raw, owner, locale)
    }
    // Share a single parse within one inventory read, never across previews or writes.
    const declarations = new Map<string, Promise<Item>>()
    function declaration(owner: string) {
      const pending = declarations.get(owner) ?? parse(owner)
      declarations.set(owner, pending)
      return pending
    }
    async function read(owner: string) {
      const item = await declaration(owner)
      if (item.control === 'detail') throw Error('Unknown or read-only setting')
      return { owner, item, ...nativeRow(owner, bundles, plugins) }
    }
    return { installed, read, declaration, rowFor: (owner: string) => nativeRow(owner, bundles, plugins).row }
  }

  type Inventory = Awaited<ReturnType<typeof inventory>>

  function deviceChoice(item: Item, state: Row['state']): DefaultViewItem | null {
    return item.control === 'switch' && item.view ? { ...item.view, state } : null
  }

  async function viewResponse(locale: string): Promise<ViewResponse> {
    live()
    const bundles = await pm.listBundles()
    if (!bundles.some(b => b.name === name && b.installed && b.enabled)) return { version: 1, managed: true }
    const { read } = await inventory(locale, bundles)
    try {
      const { item, row } = await read(viewOwner)
      return { version: 1, item: deviceChoice(item, row.state) }
    } catch { return { version: 1, item: null } }
  }

  // Only the localized declaration crosses this route. Device storage stays in the client.
  ctx.inject?.(['connection'], scope => {
    scope.effect(() => scope.connection.fetch.register({
      path: viewRoute, methods: ['GET'], requestBody: 'buffered',
      async fetch(request) {
        const headers = { 'Cache-Control': 'no-store' }
        if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } })
        const locale = new URL(request.url).searchParams.get('locale') || 'en'
        try {
          const reply = await viewResponse(locale)
          live()
          return Response.json(reply, { headers })
        } catch { return new Response(null, { status: 503, headers }) }
      },
    }), 'Atlas default view')
  })

  async function list(locale = 'en') {
    return describe(await inventory(locale), locale)
  }

  async function describe({ installed, declaration, rowFor }: Inventory, locale: string) {
    const results = await Promise.all(installed.map(async ({ name: owner, meta, rows, enabled }) => {
      try {
        const item = await declaration(owner)
        // A detail links to the whole bundle. Its rows need not share a single state.
        const state = item.control === 'detail' && rows.length > 1
          ? (enabled ? undefined : 'unselected') : rowFor(owner).state
        const base = { owner, id: item.id, title: item.title, state, control: item.control }
        if (item.control !== 'switch') return [base]
        const toggle = { ...base, group: item.group, requires: item.requires }
        const view = state && deviceChoice(item, state)
        return view ? [toggle, view] : [toggle]
      } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return []
        const label = meta?.title ?? owner
        let title = owner
        try { title = typeof label === 'string' ? label : text(label, locale) }
        catch { /* Malformed metadata in one bundle must not hide its peers. */ }
        return [{ owner, control: 'detail' as const, title, problem: 'unavailable' as const }]
      }
    }))
    live()
    return results.flat()
  }

  async function snapshot(id: string, { read, installed }: Inventory, withMode = true) {
    const { owner, row, rowId, item } = await read(id.split('#')[0])
    if (item.id !== id) throw Error('Unknown or read-only setting')
    const requires = item.control === 'switch' ? item.requires : undefined
    const group = item.control === 'switch' ? item.group : undefined
    let ready = !requires
    if (requires) {
      try {
        const hub = await read(requires.split('#')[0])
        ready = hub.item.id === requires && hub.item.control === 'switch' && hub.row.state === 'active'
      } catch { /* A missing dependency cannot prevent turning the collector off. */ }
    }
    const affected: string[] = []
    if (id === surface && row.state === 'active') {
      for (const bundle of installed.filter(b => b.enabled && b.name !== owner)) {
        try {
          const peer = await read(bundle.name)
          if (peer.item.control === 'switch' && peer.item.requires === id && peer.row.state === 'active') affected.push(peer.item.id)
        } catch { /* Only report verified consumers. */ }
      }
    }
    const running = item.control === 'choice' && withMode && row.state === 'active'
    const binding = running ? current() : undefined
    const saved = running ? await readMode(binding) : undefined
    live(binding)
    return { owner, row, rowId, item, binding, saved, requires, group, ready, affected }
  }

  async function open(id: string, locale = 'en') {
    return edit(await snapshot(id, await inventory(locale)), locale)
  }

  type Snapshot = Awaited<ReturnType<typeof snapshot>>

  function edit(before: Snapshot, locale: string) {
    const { owner, item, requires } = before
    const { id, title, options } = item
    const selected = options.find(o => (!o.enabled || before.ready) && matches(o, before.row, before.saved))?.id

    async function execute(target: Target) {
      async function refresh() {
        const next = await snapshot(id, await inventory(locale), target.enabled)
        if (next.rowId !== before.rowId || next.requires !== requires || next.group !== before.group || next.item.control !== item.control
          || (!target.enabled && next.affected.some(key => !before.affected.includes(key)))) throw Error('Setting changed; read again')
        if (target.enabled && !next.ready) throw Error(`Requires ${requires}`)
        live(next.binding)
        return next
      }
      let now = await refresh()
      if (matches(target, now.row, now.saved)) return now
      if (now.row.state !== before.row.state || now.row.entry !== before.row.entry) throw Error('Plugin changed; read again')
      if (!target.enabled) {
        if (now.row.state !== 'active') return now
        applied(await pm.setPluginEnabled(now.row.entry, false))
        now = await refresh()
        if (now.row.state !== 'disabled') throw Error('Stop unverified')
        return now
      }
      if (now.row.state === 'unselected') {
        applied(await pm.setBundleEnabled(owner, true))
        now = await refresh()
        if (now.row.state === 'unselected') throw Error('Bundle selection unverified')
      }
      if (now.row.state === 'disabled') {
        applied(await pm.setPluginEnabled(now.row.entry, true))
        now = await refresh()
      }
      if (now.row.state !== 'active') throw Error('Start unverified')
      if (!('mode' in target)) return now
      const { binding, saved } = now
      if (!binding || !saved || saved.state === 'unavailable') throw Error('Mode unavailable')
      if (matches(target, now.row, saved)) return now
      if (before.saved && (before.binding !== binding || before.saved.state !== saved.state || before.saved.value !== saved.value)) {
        throw Error('Mode changed; read again')
      }
      if (!binding.write) throw Error('Read-only mode')
      live(binding)
      try { await binding.write(target.mode) }
      catch (cause) { throw Error('Mode write unverified; read again', { cause }) }
      live(binding)
      const after = await refresh()
      if (after.binding !== binding || !matches(target, after.row, after.saved)) throw Error('Mode write unverified')
      return after
    }

    let choice: Target | undefined
    let consumed = false
    return {
      id, title, selected, options: options.map(({ id, label }) => ({ id, label })),
      requires, ready: before.ready, affected: [...before.affected],
      state: before.row.state, saved: before.saved && { ...before.saved },
      get draft() { return choice?.id },
      select(id: string) {
        if (consumed) throw Error('Read and select an option first')
        choice = options.find(o => o.id === id)
        if (!choice) throw Error('Unknown option')
      },
      async apply() {
        if (consumed || !choice) throw Error('Read and select an option first')
        consumed = true
        const { row, saved, binding } = await execute(choice)
        live(binding)
        choice = undefined
        return saved ? { state: row.state, saved } : { state: row.state }
      },
    }
  }

  async function openInbox(locale = 'en') {
    const current = await inventory(locale)
    const rows = await describe(current, locale)
    const ids = rows.flatMap(r => 'id' in r && 'group' in r && r.group === inbox ? [r.id] : []).sort()
    if (!ids.length) throw Error('No installed inbox members')
    const members = await Promise.all(ids.map(id => snapshot(id, current)))
    const hub = rows.some(r => 'id' in r && r.id === surface && r.control === 'switch')
      ? await snapshot(surface, current) : undefined
    live()
    const running = members.filter(m => m.row.state === 'active').length
    const state = !running ? 'off' : running === members.length && hub?.row.state === 'active' ? 'on' : 'partial'
    type Choice = 'on' | 'off'
    let draft: Choice | undefined
    let consumed = false
    const completed: string[] = []
    const scope = (choice: Choice) => choice === 'on' && hub ? [hub, ...members] : members
    const satisfied = (m: Snapshot, choice: Choice) => (m.row.state === 'active') === (choice === 'on')

    // Check every reviewed row before the first effect. Only the original IDs participate,
    // even if another plugin has since joined the open group.
    async function verify(targets: Snapshot[], choice: Choice, final: boolean) {
      const { read } = await inventory(locale)
      for (const before of targets) {
        const { row, rowId, item } = await read(before.owner)
        if (item.control !== 'switch' || item.id !== before.item.id || rowId !== before.rowId
          || item.group !== before.group || item.requires !== before.requires) throw Error('Inbox changed; read again')
        if ((row.state === 'active') === (choice === 'on')) continue
        if (final) throw Error(`Inbox result unverified: ${item.id}`)
        if (row.state !== before.row.state || row.entry !== before.row.entry) throw Error('Plugin changed; read again')
      }
      live()
    }

    return {
      id: inbox, state, running, requires: surface, hub: hub?.row.state,
      members: members.map(({ item, row }) => ({ id: item.id, title: item.title, state: row.state })),
      get draft() { return draft },
      get completed() { return [...completed] },
      select(choice: Choice) {
        if (consumed) throw Error('Read and select an option first')
        draft = undefined
        if (choice !== 'on' && choice !== 'off') throw Error('Unknown option')
        draft = choice
        return scope(choice).filter(m => !satisfied(m, choice)).map(({ item, row }) => ({
          id: item.id, title: item.title, from: row.state, to: choice, requiredBy: item.id === surface ? [...ids] : [],
        }))
      },
      async apply() {
        if (consumed || !draft) throw Error('Read and select an option first')
        consumed = true
        const choice = draft
        if (choice === 'on' && !hub) throw Error(`Requires ${surface}`)
        const targets = scope(choice)
        await verify(targets, choice, false)
        for (const target of targets) {
          if (satisfied(target, choice)) continue
          const view = edit(target, locale)
          view.select(choice)
          await view.apply()
          completed.push(target.item.id)
        }
        await verify(targets, choice, true)
        draft = undefined
        return { state: choice }
      },
    }
  }
  return { list, open, openInbox }
}
