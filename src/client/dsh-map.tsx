/** Shared minimalist wireframe DSH Map showing where Atlas improvements live in the UI. */

import type { KeyboardEvent } from 'react'
import type { SurfaceId } from '../lib/surfaces.js'

interface RegionBox { x: number; y: number; w: number; h: number }

const REGIONS: Readonly<Partial<Record<SurfaceId, RegionBox>>> = {
  'sidebar-list': { x: 6, y: 26, w: 48, h: 76 },
  'sidebar-bottom': { x: 6, y: 110, w: 48, h: 42 },
  titlebar: { x: 62, y: 4, w: 114, h: 14 },
  chat: { x: 66, y: 24, w: 106, h: 94 },
  composer: { x: 74, y: 124, w: 90, h: 28 },
  right: { x: 182, y: 4, w: 54, h: 152 },
  menu: { x: 132, y: 18, w: 42, h: 34 },
}

const LABEL_SIZE = 8

/** Wide enough for CJK at one em and Latin or Cyrillic at a bit over half an em. */
const textWidth = (text: string, size: number) =>
  [...text].reduce((sum, ch) => sum + (ch === ' ' ? .28 : /[\u2e80-\u9fff\uf900-\uffef]/u.test(ch) ? 1 : .56), 0) * size

/** Break a label between words so that it stays inside its region. */
function labelLines(text: string, width: number): string[] {
  const lines: string[] = []
  for (const word of text.split(' ')) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word
    if (lines.length && textWidth(joined, LABEL_SIZE) <= width) lines[lines.length - 1] = joined
    else lines.push(word)
  }
  return lines
}

export interface MapPin { surface: SurfaceId; num: number }

export function DshMap({
  active = [],
  hovered = [],
  pins = [],
  counts,
  selected,
  onSelect,
  labels,
  showLabels = false,
  size = 'md',
  ariaLabel,
}: {
  active?: readonly SurfaceId[]
  hovered?: readonly SurfaceId[]
  pins?: readonly MapPin[]
  counts?: Partial<Record<SurfaceId, number>>
  selected?: SurfaceId
  onSelect?: (surface: SurfaceId) => void
  labels: Readonly<Record<SurfaceId, string>>
  showLabels?: boolean
  size?: 'sm' | 'md' | 'lg'
  ariaLabel?: string
}) {
  const onSet = new Set(active)
  if (selected) onSet.add(selected)
  const hintSet = new Set(hovered.filter(s => !onSet.has(s)))
  // Text replaces the skeleton lines, so the two never overlap. The menu floats over the chat and stays unlabelled.
  const labelled = showLabels || Boolean(counts)
  const showMenu = !labelled && (onSet.has('menu') || hintSet.has('menu') || pins.some(p => p.surface === 'menu'))
  const interactive = Boolean(onSelect)

  const handleKey = (id: SurfaceId) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect?.(id) }
  }

  return <svg className={`ap-map ap-map-${size}`} viewBox="0 0 240 160" role={interactive ? 'group' : 'img'}
    aria-label={ariaLabel ?? labels['sidebar-list']} data-atlas-map="">
    <rect className="ap-map-frame" x="0.6" y="0.6" width="238.8" height="158.8" rx="10" />
    <path className="ap-map-pane" d="M10.6 1.2h48.4v157.6H10.6a10 10 0 0 1-10-10V11.2a10 10 0 0 1 10-10z" />
    <path className="ap-map-pane" d="M229 1.2a10 10 0 0 1 10 10v137.6a10 10 0 0 1-10 10h-50V1.2z" />
    {!labelled && <rect className="ap-map-box" x="74" y="124" width="90" height="28" rx="8" />}
    {!labelled && <>
      <rect className="ap-map-strong" x="8" y="9" width="26" height="5" rx="2.5" />
      {[30, 40, 50, 60, 70, 80, 90].map((y, i) => <rect key={y} className="ap-map-bar" x={i % 3 === 0 ? 8 : 13} y={y} width={i % 3 === 0 ? 34 : 30} height="4" rx="2" />)}
      <rect className="ap-map-bar" x="8" y="116" width="40" height="4" rx="2" />
      <rect className="ap-map-bar" x="8" y="126" width="34" height="4" rx="2" />
      <rect className="ap-map-bar" x="8" y="136" width="38" height="4" rx="2" />
      <rect className="ap-map-strong" x="66" y="8.5" width="40" height="5" rx="2.5" />
      <circle className="ap-map-strong" cx="163.5" cy="11" r="1.4" />
      <circle className="ap-map-strong" cx="168" cy="11" r="1.4" />
      <circle className="ap-map-strong" cx="172.5" cy="11" r="1.4" />
      <rect className="ap-map-bar" x="120" y="30" width="48" height="12" rx="6" />
      <rect className="ap-map-bar" x="70" y="50" width="86" height="4" rx="2" />
      <rect className="ap-map-bar" x="70" y="58" width="96" height="4" rx="2" />
      <rect className="ap-map-bar" x="70" y="66" width="70" height="4" rx="2" />
      <rect className="ap-map-bar" x="128" y="80" width="40" height="12" rx="6" />
      <rect className="ap-map-bar" x="70" y="100" width="90" height="4" rx="2" />
      <rect className="ap-map-bar" x="70" y="108" width="60" height="4" rx="2" />
      <rect className="ap-map-bar" x="80" y="131" width="40" height="4" rx="2" />
      <circle className="ap-map-strong" cx="155" cy="144" r="4" />
      <rect className="ap-map-strong" x="186" y="9" width="24" height="5" rx="2.5" />
      {[24, 32, 40, 48, 60, 68, 76].map(y => <rect key={y} className="ap-map-bar" x="186" y={y} width={y % 16 === 0 ? 44 : 36} height="4" rx="2" />)}
    </>}
    {showMenu && <g>
      <rect className="ap-map-box" x="132" y="18" width="42" height="34" rx="5" />
      <rect className="ap-map-bar" x="137" y="24" width="30" height="3.5" rx="1.75" />
      <rect className="ap-map-bar" x="137" y="32" width="26" height="3.5" rx="1.75" />
      <rect className="ap-map-bar" x="137" y="40" width="30" height="3.5" rx="1.75" />
    </g>}
    {(Object.entries(REGIONS) as [SurfaceId, RegionBox][]).map(([id, r]) => {
      if (id === 'menu' && !showMenu) return null
      const isOn = onSet.has(id), isHint = hintSet.has(id), count = counts?.[id]
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, room = r.w - 4
      const lines = labelled ? labelLines(count !== undefined ? `${labels[id]} ${count}` : labels[id], room) : []
      return <g key={id} data-map-region={id} data-state={isOn ? 'on' : isHint ? 'hint' : 'idle'}
        className={interactive ? 'ap-map-hit' : undefined}
        role={interactive ? 'button' : undefined} tabIndex={interactive ? 0 : undefined}
        aria-pressed={interactive ? selected === id : undefined}
        aria-label={interactive ? (count !== undefined ? `${labels[id]} (${count})` : labels[id]) : undefined}
        onClick={interactive ? () => onSelect?.(id) : undefined}
        onKeyDown={interactive ? handleKey(id) : undefined}>
        <rect className={`ap-map-r ${isOn ? 'on' : isHint ? 'hint' : labelled ? 'area' : ''}`} x={r.x} y={r.y} width={r.w} height={r.h} rx="4" />
        {lines.map((line, i) => <text key={i} className={`ap-map-lbl ${isOn ? 'on' : ''}`} x={cx} y={cy + .5 + (i - (lines.length - 1) / 2) * 10}
          {...textWidth(line, LABEL_SIZE) > room ? { textLength: room, lengthAdjust: 'spacingAndGlyphs' } : {}}>{line}</text>)}
      </g>
    })}
    {pins.map(({ surface, num }) => {
      const r = REGIONS[surface]
      if (!r) return null
      // Inside the corner, where the frame cannot cut it off. The menu takes its lower corner, clear of the title bar's pin.
      const x = r.x + r.w - 7, y = surface === 'menu' ? r.y + r.h - 7 : r.y + 7
      return <g key={`${surface}-${num}`} className="ap-map-pin" aria-hidden="true">
        <circle cx={x} cy={y} r="6.4" />
        <text x={x} y={y + .4}>{num}</text>
      </g>
    })}
  </svg>
}
