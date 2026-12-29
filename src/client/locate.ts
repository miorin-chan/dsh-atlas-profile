import { prefersReducedMotion } from '@miorin/dsh-client-micro-ui/media'
import { splitQualifiedId } from '../lib/contract.js'
import { suits, type Platform } from '../lib/platform.js'
import type { StandaloneSnapshot } from '../lib/planner.js'
import { frame } from './glide.js'

export const ownersOf = (members: readonly string[]) => [...new Set(members.map(id => splitQualifiedId(id).owner))]

/** Every entry visible on `device` that stands for a package. */
export function entriesOf({ items, problems, presets }: StandaloneSnapshot, owner: string, device?: Platform): { selector: string; title: string }[] {
  const byId = new Map(items.map(i => [i.id, i]))
  const visible = items.filter(item => item.owner === owner && suits(item.platforms, device))
  const visiblePresets = presets.filter(({ members }) =>
    ownersOf(members).includes(owner) && members.every(id => suits(byId.get(id)?.platforms, device)))
  return [
    ...visible.map(({ id, title }) => ({ selector: `[data-atlas-item="${id}"]`, title })),
    ...problems.filter(problem => problem.owner === owner).map(({ title }) => ({ selector: `[data-atlas-problem="${owner}"]`, title })),
    ...visiblePresets.map(({ id, title }) => ({ selector: `[data-preset="${id}"]`, title })),
  ]
}

let lit: Animation | undefined
/** Unfold what covers an entry, bring it to the middle of its own column and light it up. The focus stays where it is. */
export function point(page: Element, row: HTMLElement) {
  // Folds take their full height at once, or the distance could not be measured yet.
  page.setAttribute('data-atlas-still', '')
  for (let fold = row.closest('details'); fold; fold = fold.parentElement?.closest('details') ?? null) fold.open = true
  const box = frame(page)
  if (box) {
    const entry = row.getBoundingClientRect(), view = box.getBoundingClientRect()
    // The apply bar covers the end of the column.
    const room = view.height - (page.querySelector<HTMLElement>('.ap-bar')?.offsetHeight ?? 0) - entry.height
    // Only this column may move. Scrolling into view would take the list beside it along.
    box.scrollBy({ top: entry.top - view.top - Math.max(0, room / 2),
      behavior: prefersReducedMotion() ? 'instant' : 'smooth' })
  }
  page.removeAttribute('data-atlas-still')
  const color = 'color-mix(in srgb, var(--ap-accent) 18%, transparent)'
  // Only the latest match is lit, however fast the clicks come.
  lit?.cancel()
  lit = row.animate([{ backgroundColor: color }, { backgroundColor: color, offset: .6 }, {}], { duration: 1800, pseudoElement: '::before' })
}
