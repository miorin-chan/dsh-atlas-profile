/** Which view the page shows, where the guide stands, and local dismissal state. */
export type ProfileView = 'guide' | 'all'
export type GuidePhase = 'welcome' | 'steps' | 'done'
export interface GuideState {
  view: ProfileView
  phase: GuidePhase
  step: number
  tip: number
  /** Steps where the user explicitly chose "not needed" so the stepper shows that choice. */
  declined: Readonly<Record<string, boolean>>
  /** Steps the user has already passed through without selecting anything. */
  visited: Readonly<Record<string, boolean>>
  /** Whether the user chose "don't show again" on the Universe recommendation banner. */
  universeDismissed: boolean
  /** Whether the presets above all settings are folded. */
  presetsFolded: boolean
}

const KEY = 'dsh.atlas-profile.view.v1'
const DISMISS_UNIVERSE_KEY = 'dsh.atlas-profile.dismiss-universe.v1'
const FOLD_PRESETS_KEY = 'dsh.atlas-profile.fold-presets.v1'

function readStorage(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
function writeStorage(key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* Lasts until reload when storage is unavailable. */ }
}

export function createGuide(tipCount: number) {
  let state: GuideState = {
    view: readStorage(KEY) === 'all' ? 'all' : 'guide',
    phase: 'welcome',
    step: 0,
    tip: Math.floor(Math.random() * tipCount),
    declined: {},
    visited: {},
    universeDismissed: readStorage(DISMISS_UNIVERSE_KEY) === '1',
    presetsFolded: readStorage(FOLD_PRESETS_KEY) === '1',
  }
  const listeners = new Set<() => void>()
  const publish = (patch: Partial<GuideState>) => {
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }
  /** Later visits on this device start from all settings. Looking at the guide again does not undo that. */
  const remember = () => writeStorage(KEY, 'all')
  return {
    snapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    show(view: ProfileView) {
      if (view === 'all') remember()
      publish({ view, ...(view === 'guide' && state.phase === 'done' ? { phase: 'welcome', step: 0 } : {}) })
    },
    start() { publish({ phase: 'steps', step: 0 }) },
    go(step: number, markVisited?: string) {
      const visited = markVisited ? { ...state.visited, [markVisited]: true } : state.visited
      publish({ phase: 'steps', step, visited })
    },
    setDeclined(stepId: string, declined: boolean) {
      const next = { ...state.declined }
      if (declined) next[stepId] = true
      else delete next[stepId]
      publish({ declined: next })
    },
    complete() { remember(); publish({ phase: 'done' }) },
    finish() { remember(); publish({ view: 'all', phase: 'welcome', step: 0 }) },
    remember,
    dismissUniverse() { writeStorage(DISMISS_UNIVERSE_KEY, '1'); publish({ universeDismissed: true }) },
    foldPresets(presetsFolded: boolean) { if (presetsFolded !== state.presetsFolded) publish({ presetsFolded }) },
    /** Keeps the user's own choice for later visits. Pointing at a preset also unfolds them, but only for now. */
    rememberFold(presetsFolded: boolean) { writeStorage(FOLD_PRESETS_KEY, presetsFolded ? '1' : '0') },
    nextTip() { publish({ tip: (state.tip + 1) % tipCount }) },
  }
}
export type Guide = ReturnType<typeof createGuide>
