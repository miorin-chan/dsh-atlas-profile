import { useRef, useState, type ReactNode } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { KnobTriSwitch } from '@miorin/dsh-plugin-knobs-ui'
import { PROFILE_OWNER } from '../lib/contract.js'

interface Props {
  label: string
  describedBy: string
  disabled?: boolean
  onChange: (all: boolean) => void
}

/** A native switch at both ends; a partly on group shows the shared three-position switch instead. */
export function CompositeSummary({ state, children, onChange, ...props }: Props & {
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
      {state === 'some' ? <KnobTriSwitch {...props} scope={PROFILE_OWNER} state="mixed" autoFocus={focused}
        onTarget={target => onChange(target === 'on')}
        onDragEnd={until => { suppressClickUntil.current = until }} />
        : <Switch {...props} checked={state === 'all'} onChange={onChange} autoFocus={focused} />}
    </span>
  </summary>
}
