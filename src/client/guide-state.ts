/** Which view the page shows and where the guide stands. Every open copy of the page shares one state. */
export type ProfileView = 'guide' | 'all'
export interface GuideState { view: ProfileView; step: number; tip: number }

const KEY = 'dsh.atlas-profile.view.v1'

function finished(): boolean {
  try { return localStorage.getItem(KEY) === 'all' } catch { return false }
}

export function createGuide(tipCount: number) {
  let state: GuideState = { view: finished() ? 'all' : 'guide', step: 0, tip: Math.floor(Math.random() * tipCount) }
  const listeners = new Set<() => void>()
  const publish = (patch: Partial<GuideState>) => {
    state = { ...state, ...patch }
    for (const listener of listeners) listener()
  }
  /** Later visits on this device start from all settings. Looking at the guide again does not undo that. */
  const remember = () => {
    try { localStorage.setItem(KEY, 'all') } catch { /* The choice lasts until the page reloads. */ }
  }
  return {
    snapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    show(view: ProfileView) { if (view === 'all') remember(); publish({ view }) },
    go(step: number) { publish({ step }) },
    finish() { remember(); publish({ view: 'all', step: 0 }) },
    remember,
    nextTip() { publish({ tip: (state.tip + 1) % tipCount }) },
  }
}
export type Guide = ReturnType<typeof createGuide>
