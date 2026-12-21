import { createRequire } from 'node:module'
import type { Context } from '@deepseek-ai/cordis'
import type { ChangeResult, PluginEntryId } from '@deepseek-ai/dsh-plugin-manager'
import { owner, readLayout, setting, type Layout, type Mode } from '../lib/right-panel.js'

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

function matches(target: Layout, row: Row, saved?: Saved) {
  if (!target.enabled) return row.state !== 'active'
  return row.state === 'active' && saved?.state === 'explicit' && saved.value === target.mode
}

export function apply(ctx: Context): void {
  ctx.provide('atlasRightPanel', rightPanel(ctx, () => {
    const { installAnchor, dir } = ctx.get('profileContext')!
    const { resolveBundleDir } = createRequire(installAnchor)('@deepseek-ai/dsh-app-boot')
    return resolveBundleDir('atlas', owner, installAnchor, dir)
  }))
}

export function rightPanel(ctx: Context, root: () => string) {
  const pm = ctx.pluginManager
  const current = () => preference(ctx.get(`atlas:${setting}`))
  let active = true
  ctx.effect(() => () => { active = false })

  function live(binding?: Preference) {
    if (!active || (binding && current() !== binding)) throw Error('Layout binding changed; read again')
  }

  async function inventory(): Promise<Row> {
    const bundles = await pm.listBundles()
    const matches = bundles.filter(b => b.name === owner && b.installed)
    const [bundle] = matches
    if (matches.length !== 1 || bundle.error || bundle.rows.length !== 1 || bundle.overrides.length
      || bundle.rows[0].moduleName !== owner) throw Error('Expected one installed single-row sidebar')
    const { entryId, rowId } = bundle.rows[0]
    if (bundles.some(b => b !== bundle && b.enabled && b.rows.some(r => r.rowId === rowId || r.moduleName === owner))) {
      throw Error('Ambiguous sidebar row')
    }
    if (!bundle.enabled) return { state: 'unselected' }
    const rows = (await pm.listPlugins()).filter(p => p.moduleName === owner)
    const [row] = rows
    if (rows.length !== 1 || row.entryId !== entryId || row.patchId !== rowId) throw Error('Missing or ambiguous sidebar row')
    if (row.enabled !== (row.fiberPhase === 'active')) throw Error(`Unverified sidebar state: ${row.fiberPhase}`)
    return { state: row.enabled ? 'active' : 'disabled', entry: row.entryId }
  }

  async function snapshot(locale: string, withMode = true) {
    live()
    const row = await inventory()
    const layout = await readLayout(root(), locale)
    const running = withMode && row.state === 'active'
    const binding = running ? current() : undefined
    const saved = running ? await readMode(binding) : undefined
    live(binding)
    return { row, layout, binding, saved }
  }

  async function open(locale = 'en') {
    const before = await snapshot(locale)
    const { title, options } = before.layout
    const selected = options.find(o => matches(o, before.row, before.saved))?.id

    async function execute(target: Layout) {
      let now = await snapshot(locale, target.enabled)
      if (matches(target, now.row, now.saved)) return now
      if (now.row.state !== before.row.state || now.row.entry !== before.row.entry) throw Error('Sidebar changed; read again')
      if (!target.enabled) {
        if (now.row.state !== 'active') return now
        applied(await pm.setPluginEnabled(now.row.entry, false))
        now = await snapshot(locale, false)
        if (now.row.state !== 'disabled') throw Error('Stop unverified')
        return now
      }
      if (now.row.state === 'unselected') {
        applied(await pm.setBundleEnabled(owner, true))
        now = await snapshot(locale)
        if (now.row.state === 'unselected') throw Error('Bundle selection unverified')
      }
      if (now.row.state === 'disabled') {
        applied(await pm.setPluginEnabled(now.row.entry, true))
        now = await snapshot(locale)
      }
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
      const after = await snapshot(locale)
      if (after.binding !== binding || !matches(target, after.row, after.saved)) throw Error('Mode write unverified')
      return after
    }

    let choice: Layout | undefined
    let consumed = false
    return {
      title, selected, options: options.map(({ id, label }) => ({ id, label })),
      state: before.row.state, saved: before.saved && { ...before.saved },
      get draft() { return choice?.id },
      select(id: string) {
        if (consumed) throw Error('Read and select a layout first')
        choice = options.find(o => o.id === id)
        if (!choice) throw Error('Unknown layout')
      },
      async apply() {
        if (consumed || !choice) throw Error('Read and select a layout first')
        consumed = true
        const { row, saved, binding } = await execute(choice)
        live(binding)
        choice = undefined
        return saved ? { state: row.state, saved } : { state: row.state }
      },
    }
  }
  return { open }
}
