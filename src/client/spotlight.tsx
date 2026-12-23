/** Post-apply spotlight coach marks mounted on `shell.overlay` so they outlive the Settings modal. */

import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { surfaceLabels, type SurfaceId } from '../lib/surfaces.js'
import { DshMap } from './dsh-map.js'
import type { Translate } from './messages.js'
import { SPOTLIGHT_CSS } from './styles.js'

export interface SpotlightStop {
  itemId: string
  title: string
  text: string
  when?: string
  anchor?: string
  surfaces: readonly SurfaceId[]
}

interface SpotlightState { stops: readonly SpotlightStop[]; index: number }

/** Conservative host-UI fallbacks for native surfaces when a plugin does not render its own landmark attribute. */
const HOST_ANCHORS: Readonly<Record<string, readonly string[]>> = {
  'sidebar-list': ['[data-slot="sidebar.workspaces"]', '[data-sidebar-sessions]', 'aside nav', 'aside [role="list"]'],
  'session-menu': ['[data-session-menu-trigger]', 'header button[aria-haspopup="menu"]'],
  'right-panel': ['[data-rightbar-col]', '[data-panel="right"]'],
  'workspace-switcher': ['button[aria-label*="搜索"]', 'button[aria-label*="Search"]'],
  'activity-hub': ['section.dah', '[data-dsh-activity-hub-pill]'],
  'collapsed-sidebar-status': ['[data-dsh-collapsed-sidebar-status-pill]'],
  'workspace-title-badge': ['[data-session-workspace-label]'],
}

function visibleElement(selector: string): HTMLElement | undefined {
  if (typeof document === 'undefined') return undefined
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const r = el.getBoundingClientRect()
    if (r.width >= 6 && r.height >= 6 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth) {
      return el
    }
  }
}

function findLandmarkElement(anchor?: string): HTMLElement | undefined {
  if (!anchor) return undefined
  const exact = visibleElement(`[data-atlas-landmark="${anchor}"]`)
  if (exact) return exact
  for (const sel of HOST_ANCHORS[anchor] ?? []) {
    const hit = visibleElement(sel)
    if (hit) return hit
  }
}

export function createSpotlight() {
  let state: SpotlightState | undefined
  const listeners = new Set<() => void>()
  const emit = () => { for (const l of listeners) l() }
  return {
    snapshot: () => state,
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l) } },
    start(stops: readonly SpotlightStop[], index = 0) {
      if (!stops.length) { state = undefined; emit(); return }
      state = { stops, index: Math.max(0, Math.min(index, stops.length - 1)) }
      emit()
    },
    next() {
      if (!state) return
      state = state.index + 1 < state.stops.length ? { ...state, index: state.index + 1 } : undefined
      emit()
    },
    close() { if (state) { state = undefined; emit() } },
  }
}
export type Spotlight = ReturnType<typeof createSpotlight>

export function SpotlightOverlay({ spotlight, t, locale }: { spotlight: Spotlight; t: Translate; locale: string }) {
  const state = useSyncExternalStore(spotlight.subscribe, spotlight.snapshot)
  const [rect, setRect] = useState<DOMRect>()
  const stop = state ? state.stops[state.index] : undefined

  useLayoutEffect(() => {
    if (!stop) { setRect(undefined); return }
    const measure = () => {
      const el = findLandmarkElement(stop.anchor)
      setRect(el ? el.getBoundingClientRect() : undefined)
    }
    // Wait a tick for the Settings modal close transition to reveal the underlying UI.
    measure()
    const timer = window.setTimeout(measure, 120)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [stop])

  useEffect(() => {
    if (!stop) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); spotlight.close() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [stop, spotlight])

  if (!state || !stop) return null
  const labels = surfaceLabels(locale)
  const hasMore = state.index + 1 < state.stops.length
  const pad = 6
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const cardW = Math.min(340, vw - 32), cardH = 190
  const cardStyle = rect ? (() => {
    const fitsRight = rect.right + 16 + cardW <= vw
    const fitsLeft = rect.left - cardW - 16 >= 16
    const left = Math.max(16, Math.min(vw - cardW - 16,
      fitsRight ? rect.right + 16 : fitsLeft ? rect.left - cardW - 16 : rect.left))
    const top = fitsRight || fitsLeft
      ? Math.max(16, Math.min(vh - cardH - 20, rect.top))
      : rect.bottom + 14 + cardH <= vh
        ? rect.bottom + 14
        : Math.max(16, rect.top - cardH - 14)
    return { left, top, width: cardW }
  })() : undefined

  return <div className="ap-spot-root" data-atlas-spotlight={stop.itemId} role="dialog" aria-modal="false" aria-label={stop.title}>
    <style>{SPOTLIGHT_CSS}</style>
    <div className="ap-spot-veil" onClick={() => spotlight.close()} />
    {rect && <div className="ap-spot-ring" style={{
      left: Math.max(2, rect.left - pad), top: Math.max(2, rect.top - pad),
      width: rect.width + pad * 2, height: rect.height + pad * 2,
    }} />}
    <div className={`ap-spot-card ${rect ? '' : 'ap-spot-fallback'}`} style={cardStyle}>
      <div className="ap-spot-kicker">{t('spotlightStep', { current: state.index + 1, total: state.stops.length })}</div>
      <strong>{stop.title}</strong>
      <p>{stop.text}</p>
      {stop.when && <small>{stop.when}</small>}
      {!rect && <div className="ap-spot-map">
        <DshMap active={stop.surfaces} labels={labels} size="sm" ariaLabel={stop.surfaces.map(s => labels[s]).join(' · ')} />
      </div>}
      <div className="ap-spot-actions">
        <small>{t('spotlightEsc')}</small>
        {hasMore ? <>
          <Button variant="ghost" size="sm" data-action="spotlight-close" onClick={() => spotlight.close()}>{t('spotlightEnd')}</Button>
          <Button variant="primary" size="sm" data-action="spotlight-next" onClick={() => spotlight.next()}>{t('spotlightNext')}</Button>
        </> : <Button variant="primary" size="sm" data-action="spotlight-done" onClick={() => spotlight.close()}>{t('spotlightDone')}</Button>}
      </div>
    </div>
  </div>
}
