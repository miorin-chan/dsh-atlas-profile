import { useRef, useState, type CSSProperties } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'

interface Props {
  label: string
  describedBy: string
  onChange: (all: boolean) => void
}

export function CompositeSwitch({ state, ...props }: Props & { state: 'all' | 'some' | 'none' }) {
  // Keep focus on this row when the button changes, without taking it from a child toggle.
  const [focused, setFocused] = useState(false)
  return <span className="ap-composite-switch" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
    {state === 'some' ? <MixedSwitch {...props} autoFocus={focused} />
      : <Switch {...props} checked={state === 'all'} autoFocus={focused} />}
  </span>
}

// Atlas Dev's CollectionSwitch gestures, starting at the middle stop. Only checkboxes support mixed.
const step = 16
function MixedSwitch({ label, describedBy, onChange, autoFocus }: Props & { autoFocus: boolean }) {
  const start = useRef<{ id: number; x: number; moved: boolean }>(undefined)
  const suppressClick = useRef(0)
  const [position, setPosition] = useState<number>()
  function reset() {
    start.current = undefined
    setPosition(undefined)
  }
  return <button type="button" className="ap-tri" role="checkbox" aria-checked="mixed"
    aria-label={label} aria-describedby={describedBy} autoFocus={autoFocus}
    style={{ '--ap-pos': position ?? 0.5 } as CSSProperties} data-dragging={position !== undefined || undefined}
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
      setPosition(Math.max(0, Math.min(1, 0.5 + delta / (2 * step))))
    }}
    onPointerUp={event => {
      const press = start.current
      if (!press || press.id !== event.pointerId) return
      reset()
      if (!press.moved) return
      suppressClick.current = event.timeStamp + 300
      const delta = event.clientX - press.x
      if (Math.abs(delta) >= 6) onChange(delta > 0)
    }} onPointerCancel={reset} onLostPointerCapture={reset}
    onClick={event => {
      if (event.detail && event.timeStamp < suppressClick.current) return
      if (!event.detail) return onChange(true)
      const box = event.currentTarget.getBoundingClientRect()
      onChange(event.clientX >= box.left + box.width / 2)
    }} onKeyDown={event => {
      if (!['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      onChange(event.key === 'End' || event.key === 'ArrowRight')
    }}><span aria-hidden="true" /></button>
}
