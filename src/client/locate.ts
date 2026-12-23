import { splitQualifiedId } from '../lib/contract.js'
import type { StandaloneSnapshot } from '../lib/planner.js'
import { frame } from './glide.js'

export const ownersOf = (members: readonly string[]) => [...new Set(members.map(id => splitQualifiedId(id).owner))]

/** Every entry that stands for a package (or a `preset:<id>` target from Universe starter routes). */
export function entriesOf({ items, problems, presets }: StandaloneSnapshot, owner: string): { selector: string; title: string }[] {
  if (owner.startsWith('preset:')) {
    const preset = presets.find(p => p.id === owner.slice('preset:'.length))
    return preset ? [{ selector: `[data-preset="${preset.id}"]`, title: preset.title }] : []
  }
  return [
    ...items.filter(item => item.owner === owner).map(({ id, title }) => ({ selector: `[data-atlas-item="${id}"]`, title })),
    ...problems.filter(problem => problem.owner === owner).map(({ title }) => ({ selector: `[data-atlas-problem="${owner}"]`, title })),
    ...presets.filter(({ members }) => ownersOf(members).includes(owner)).map(({ id, title }) => ({ selector: `[data-preset="${id}"]`, title })),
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
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }
  page.removeAttribute('data-atlas-still')
  const color = 'color-mix(in srgb, var(--ap-accent) 18%, transparent)'
  // Only the latest match is lit, however fast the clicks come.
  lit?.cancel()
  lit = row.querySelector(':scope > .ap-locate')
    ? row.animate([{ backgroundColor: color }, { backgroundColor: color, offset: .6 }, {}], { duration: 1800, pseudoElement: '::before' })
    : row.animate([
      { backgroundColor: color, boxShadow: '0 0 0 2px var(--ap-accent)' },
      { backgroundColor: color, boxShadow: '0 0 0 2px var(--ap-accent)', offset: .6 },
      {},
    ], { duration: 1800 })
}
