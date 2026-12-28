import { prefersReducedMotion } from '@miorin/dsh-client-micro-ui/media'

/** Name shared by the page that leaves and the one that arrives, so the browser moves one to the other. */
const NAME = 'atlas-profile'
/** The host commits the destination within a few tasks. Without a place for Profile there, only fade. */
const PATIENCE = 150
const PANEL = '[data-shortcut-modal="settings"]'

/**
 * HACK: the box that scrolls a settings page inside the Settings panel or the side column of Universe.
 * DSH 0.3.0-rc.4 gives that element no name, so look for it from inside.
 * Anywhere else, the page shares its scroll box with other content and has nothing of its own to move.
 */
export function frame(page: Element | null): HTMLElement | undefined {
  const bounds = page?.closest(`${PANEL}, aside`)
  for (let box = bounds && page?.parentElement; box && box !== bounds; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) return box
  }
}

const T = 'var(--ds-transition-duration, .2s)'
const EASE = 'var(--ds-ease-in-out, cubic-bezier(.4, 0, .2, 1))'

/** The Settings panel fades over a page that stays still, as native dialogs do. */
const backdrop = (leaving: boolean) => `
@keyframes ${NAME}-out { to { opacity: 0; } }
@keyframes ${NAME}-in { from { opacity: 0; } }
::view-transition-old(root) { ${leaving ? `z-index: 1; animation: ${NAME}-out ${T} ${EASE} both;` : 'animation: none;'} }
::view-transition-new(root) { ${leaving ? 'animation: none;' : `animation: ${NAME}-in ${T} ${EASE} both;`} }
`

/**
 * The page slides and resizes in between. Text keeps its size, and one layout is almost gone before the other shows.
 * These boxes belong to the root element, where the theme colors are not defined, so read them from the body.
 */
function surface(column: Element) {
  const theme = getComputedStyle(document.body), corners = getComputedStyle(column)
  const token = (name: string, fallback: string) => theme.getPropertyValue(name).trim() || fallback
  return `
@keyframes ${NAME}-lift { 50% { box-shadow: ${token('--dsw-elevation-prominent', 'none')}; } }
::view-transition-group(${NAME}) { z-index: 1; animation-duration: calc(${T} * 1.6); animation-timing-function: ${EASE}; }
::view-transition-image-pair(${NAME}) {
  overflow: clip; border-radius: ${corners.borderRadius}; corner-shape: ${corners.getPropertyValue('corner-shape') || 'round'};
  background: ${token('--dsw-alias-bg-layer-2', 'Canvas')}; animation: ${NAME}-lift calc(${T} * 1.6) ${EASE};
}
::view-transition-old(${NAME}), ::view-transition-new(${NAME}) { inline-size: auto; }
::view-transition-old(${NAME}) { animation: ${NAME}-out calc(${T} * .75) ${EASE} both; }
::view-transition-new(${NAME}) { animation: ${NAME}-in calc(${T} * .95) calc(${T} * .3) ${EASE} both; }
`
}

let gliding = false

/**
 * Make `change`, which moves the settings page `from` one surrounding to the other, as one continuous motion.
 * It runs at once when the browser cannot animate it, the user prefers less motion, or a glide is under way.
 */
export function glide(from: Element | null, change: () => void): void {
  if (gliding || typeof document === 'undefined' || typeof document.startViewTransition !== 'function' ||
    prefersReducedMotion()) return change()
  const old = frame(from)
  const leaving = !!from?.closest(PANEL)
  const arrived = () => {
    // The panel covers Universe, so the column may already be there. Wait until the panel is gone.
    if (leaving && from?.isConnected) return
    return [...document.querySelectorAll('[data-atlas-profile]')].map(frame).find(box => box && box !== old)
  }
  let target: HTMLElement | undefined
  const style = document.createElement('style')
  style.textContent = backdrop(leaving)
  document.head.append(style)
  old?.style.setProperty('view-transition-name', NAME)
  gliding = true
  const transition = document.startViewTransition(async () => {
    const running = new Set(document.getAnimations())
    const column = old?.closest('aside')
    old?.style.removeProperty('view-transition-name')
    change()
    for (const end = performance.now() + PATIENCE; !(target = arrived()) && performance.now() < end;) {
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    const place = column ?? target?.closest('aside')
    if (old && target && place) {
      target.style.setProperty('view-transition-name', NAME)
      style.textContent += surface(place)
    }
    // The glide already brings the new page in. Its own entrance would play a second time underneath.
    for (const animation of document.getAnimations()) {
      if (!running.has(animation) && animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish()
    }
  })
  // A skipped transition still makes the change. Failures inside the change surface through `finished`.
  transition.ready.catch(() => {})
  void transition.finished.finally(() => {
    gliding = false
    style.remove()
    old?.style.removeProperty('view-transition-name')
    target?.style.removeProperty('view-transition-name')
  })
}
