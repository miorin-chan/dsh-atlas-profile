import { isDefaultView, parseViewResponse, viewRoute, type DefaultView, type DefaultViewItem } from './default-view.js'

type Saved = { state: 'explicit', value: DefaultView } | { state: 'inherited', value?: DefaultView }
type View = {
  read(): unknown
  write?(value: DefaultView): unknown
  subscribe?(notify: () => void): () => void
}
type Binding = { view: View, live(): boolean }
type Draft = { value: DefaultView, before: Saved, binding: Binding }
type State = {
  mode: 'loading' | 'managed' | 'device' | 'failed'
  item?: DefaultViewItem
  saved?: Saved
  writable?: boolean
  draft?: DefaultView
  busy?: boolean
  applied?: boolean
  error?: 'stale' | 'unverified'
}

function provider(service: unknown): View | undefined {
  if (!service || typeof service !== 'object' || !('version' in service) || service.version !== 1 || !('view' in service)) return
  const { view } = service
  if (view && typeof view === 'object' && 'read' in view && typeof view.read === 'function'
    && (!('write' in view) || typeof view.write === 'function')
    && (!('subscribe' in view) || typeof view.subscribe === 'function')) return view as View
}

// Third-party preference providers can be asynchronous. A timeout leaves a write unconfirmed.
async function bounded<T>(result: T | Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([result, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error('Preference timed out')), 10000)
    })])
  } finally { clearTimeout(timer) }
}

async function read(view: View): Promise<Saved | undefined> {
  try {
    const raw = await bounded(view.read())
    if (!raw || typeof raw !== 'object' || !('state' in raw)) return
    if (raw.state === 'inherited' && !('value' in raw)) return { state: 'inherited' }
    if ((raw.state === 'inherited' || raw.state === 'explicit') && 'value' in raw && isDefaultView(raw.value)) {
      return { state: raw.state, value: raw.value }
    }
  } catch { /* An inaccessible device has no usable baseline. */ }
}

export async function discoverView(locale: string) {
  const bridge = (globalThis as { __DSH_TRANSPORT__?: { fetch?: typeof fetch } }).__DSH_TRANSPORT__
  const fetcher = bridge?.fetch?.bind(bridge) ?? globalThis.fetch.bind(globalThis)
  const response = await fetcher(`${viewRoute}?locale=${encodeURIComponent(locale)}`, {
    cache: 'no-store', signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw Error('Device settings unavailable')
  return parseViewResponse(await response.json())
}

const same = (a: Saved, b?: Saved) => a.state === b?.state && a.value === b.value

/** Owned by one Profile instance in one browser. The Host only supplies the installed declaration. */
export function deviceEditor(discover = discoverView) {
  let state: State = { mode: 'loading' }
  let binding: Binding | undefined, draft: Draft | undefined
  let release: (() => void) | undefined
  let locale = 'en', disposed = false, sequence = 0
  const listeners = new Set<() => void>()
  function publish(next: State) {
    if (disposed) return
    state = next
    for (const listener of listeners) listener()
  }
  function live(token: Binding) { return !disposed && token === binding && token.live() }

  async function refresh(language = locale) {
    locale = language
    if (disposed || state.busy) return
    const turn = ++sequence, token = binding
    try {
      const result = await discover(locale)
      if (disposed || turn !== sequence) return
      if ('managed' in result) {
        draft = undefined
        publish({ mode: 'managed' })
        return
      }
      const item = result.item ?? undefined
      const saved = item?.state === 'active' && token && live(token) ? await read(token.view) : undefined
      if (turn !== sequence || disposed) return
      const valid = token && live(token) ? saved : undefined
      const matched = valid?.state === 'explicit' && valid.value === draft?.value
      const stale = draft && (token !== draft.binding || !valid || (!matched && !same(draft.before, valid)))
      publish({ mode: 'device', item, saved: valid, writable: !!valid && !!token?.view.write,
        draft: draft?.value, error: state.error ?? (stale ? 'stale' : undefined) })
    } catch {
      if (turn === sequence) publish({ mode: 'failed', draft: draft?.value, error: state.error ?? (draft && 'stale') })
    }
  }

  function attach(service: unknown, current: () => unknown) {
    const view = provider(service)
    if (binding || disposed || !view) return () => {}
    const token = binding = { view, live: () => current() === service && provider(service) === view }
    const notify = () => {
      if (live(token) && !state.busy && state.mode === 'device') void refresh()
    }
    let unsubscribe: (() => void) | undefined
    try { unsubscribe = view.subscribe?.(notify) } catch { /* Re-read before every apply even without notices. */ }
    if (sequence && !state.busy) void refresh()
    release = () => {
      if (token !== binding) return
      binding = undefined
      release = undefined
      ++sequence
      publish({ ...state, saved: undefined, writable: false, busy: false, applied: false,
        error: state.error ?? (state.busy ? 'unverified' : draft ? 'stale' : undefined) })
      try { unsubscribe?.() } catch { /* The binding was already invalidated. */ }
      if (!disposed && state.mode === 'loading') void refresh()
    }
    return release
  }

  function select(value: DefaultView) {
    if (disposed || state.busy || state.error || !binding || !live(binding) || !state.saved || !state.writable
      || !state.item?.options.some(o => o.id === value)) return
    draft = state.saved.state === 'explicit' && state.saved.value === value ? undefined
      : { value, before: state.saved, binding }
    publish({ ...state, draft: draft?.value, applied: false })
  }

  async function apply() {
    if (disposed || state.busy || state.error || !draft) return
    const { binding: token, value, before } = draft
    const turn = ++sequence
    publish({ ...state, busy: true })
    let sent = false
    try {
      const result = await discover(locale)
      if (!live(token) || !('item' in result) || result.item?.state !== 'active'
        || !result.item.options.some(o => o.id === value)) throw Error('Setting changed')
      const now = await read(token.view)
      if (!live(token) || !now || !token.view.write) throw Error('Unavailable')
      let saved = now
      if (now.state !== 'explicit' || now.value !== value) {
        if (!same(before, now)) throw Error('Changed elsewhere')
        sent = true
        await bounded(token.view.write(value))
        if (!live(token)) throw Error('Provider changed')
        const after = await read(token.view)
        if (!live(token) || after?.state !== 'explicit' || after.value !== value) throw Error('Unverified')
        saved = after
      }
      if (turn !== sequence) return
      draft = undefined
      publish({ mode: 'device', item: result.item, saved, writable: true, applied: true })
    } catch {
      if (turn !== sequence || disposed) return
      publish({ ...state, busy: false, writable: false, saved: undefined, error: sent ? 'unverified' : 'stale' })
      await refresh()
    }
  }

  return {
    attach, refresh, select, apply,
    cancel() {
      if (state.busy) return
      draft = undefined
      publish({ ...state, draft: undefined, error: undefined, writable: false })
      return refresh()
    },
    snapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    dispose() { disposed = true; ++sequence; listeners.clear(); draft = undefined; release?.() },
  }
}
