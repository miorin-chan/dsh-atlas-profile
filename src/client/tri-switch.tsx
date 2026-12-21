import { useRef, useState, type CSSProperties } from 'react'

// Same 16px steps, click halves and drag thresholds as Atlas Dev's collection switch.
// Mixed is reported as a checkbox state. It cannot be selected as a third command.
export function TriSwitch({ state, label, onChange }: {
  state: 'all' | 'some' | 'none'; label: string; onChange: (all: boolean) => void
}) {
  const start = useRef<{ id: number; x: number; moved: boolean }>(undefined)
  const suppressClick = useRef(0)
  const [position, setPosition] = useState<number>()
  const base = state === 'all' ? 32 : state === 'some' ? 16 : 0
  function reset() {
    start.current = undefined
    setPosition(undefined)
  }
  function commit(all: boolean) {
    if (state !== (all ? 'all' : 'none')) onChange(all)
  }
  return <button type="button" className="ap-tri" role="checkbox" aria-label={label}
    aria-checked={state === 'some' ? 'mixed' : state === 'all'} data-state={state}
    style={{ '--ap-pos': (position ?? base) / 32 } as CSSProperties} data-dragging={position !== undefined || undefined}
    onPointerDown={event => {
      if (event.button !== 0 || start.current) return
      suppressClick.current = 0
      start.current = { id: event.pointerId, x: event.clientX, moved: false }
      event.currentTarget.setPointerCapture?.(event.pointerId)
    }}
    onPointerMove={event => {
      const press = start.current
      if (!press || press.id !== event.pointerId) return
      const delta = event.clientX - press.x
      if (!press.moved && Math.abs(delta) <= 3) return
      press.moved = true
      setPosition(Math.max(0, Math.min(32, base + delta)))
    }}
    onPointerUp={event => {
      const press = start.current
      if (!press || press.id !== event.pointerId) return
      reset()
      if (!press.moved) return
      suppressClick.current = event.timeStamp + 300
      const delta = event.clientX - press.x
      if (state !== 'some' || Math.abs(delta) >= 6) commit(base + delta >= 16)
    }} onPointerCancel={reset} onLostPointerCapture={reset}
    onClick={event => {
      if (event.detail && event.timeStamp < suppressClick.current) return
      if (!event.detail || state !== 'some') return commit(state !== 'all')
      const box = event.currentTarget.getBoundingClientRect()
      commit(event.clientX >= box.left + box.width / 2)
    }} onKeyDown={event => {
      if (!['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      commit(event.key === 'End' || event.key === 'ArrowRight')
    }}><span aria-hidden="true" /></button>
}
