import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'

interface Props {
  label: string
  describedBy: string
  disabled?: boolean
  onChange: (all: boolean) => void
}

export function CompositeSummary({ state, children, ...props }: Props & {
  state: 'all' | 'some' | 'none'
  children: ReactNode
}) {
  // Touch can retarget the drag's click to the replacement switch or the summary itself.
  const suppressClickUntil = useRef(0)
  // Keep focus on this row when the button changes, without taking it from a child toggle.
  const [focused, setFocused] = useState(false)
  return <summary onPointerDownCapture={() => { suppressClickUntil.current = 0 }} onClickCapture={event => {
    if (!event.detail || event.timeStamp >= suppressClickUntil.current) return
    suppressClickUntil.current = 0
    event.preventDefault()
    event.stopPropagation()
  }}>
    {children}
    <span className="ap-composite-switch" onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
      {state === 'some' ? <MixedSwitch {...props} autoFocus={focused}
        onDragEnd={time => { suppressClickUntil.current = time + 300 }} />
        : <Switch {...props} checked={state === 'all'} autoFocus={focused} />}
    </span>
  </summary>
}

// Atlas Dev's CollectionSwitch gestures, starting at the middle stop. Only checkboxes support mixed.
const step = 16
function MixedSwitch({ label, describedBy, disabled, onChange, autoFocus, onDragEnd }: Props & {
  autoFocus: boolean
  onDragEnd: (time: number) => void
}) {
  const start = useRef<{ id: number; x: number; moved: boolean }>(undefined)
  const [position, setPosition] = useState<number>()
  function reset() {
    start.current = undefined
    setPosition(undefined)
  }
  return <button type="button" className="ap-tri" role="checkbox" aria-checked="mixed"
    aria-label={label} aria-describedby={describedBy} autoFocus={autoFocus} disabled={disabled}
    style={{ '--ap-pos': position ?? 0.5 } as CSSProperties} data-dragging={position !== undefined || undefined}
    onPointerDown={event => {
      if (disabled || event.button !== 0 || start.current) return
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
      onDragEnd(event.timeStamp)
      const delta = event.clientX - press.x
      if (!disabled && Math.abs(delta) >= 6) onChange(delta > 0)
    }} onPointerCancel={reset} onLostPointerCapture={reset}
    onClick={event => {
      if (disabled) return
      if (!event.detail) return onChange(true)
      const box = event.currentTarget.getBoundingClientRect()
      onChange(event.clientX >= box.left + box.width / 2)
    }} onKeyDown={event => {
      if (disabled || !['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      onChange(event.key === 'End' || event.key === 'ArrowRight')
    }}><span aria-hidden="true" /></button>
}
