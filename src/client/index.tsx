/**
 * The Client entry: the place of Profile in Settings, and the marks it can put on the window.
 *
 * Every page loads this module, so the settings page stays out of it: `panel-chunk.tsx` brings the
 * page, its stores and its dictionaries when Settings first shows it.
 */

import type { Context } from '@deepseek-ai/cordis'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SettingsSectionIconOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useSyncExternalStore } from 'react'
import { PANEL_NS, section } from './identity.js'
import { createLazyPart, LazyPanel, type PanelFile } from '@miorin/dsh-client-micro-ui/lazy-panel'
import type { ProfileLabelKey } from './messages.js'
import { NAV_LABELS } from './nav-labels.js'
import type { SectionProps } from './panel-chunk.js'

/** `panel-chunk.tsx`, which the build writes to `client.panel.js`. */
declare const __DSH_LOAD_PANEL__: PanelFile<typeof import('./panel-chunk.js')>

const NS = 'dsh-atlas-profile'
const SECTION_SLOT = 'settings.section'
const ICON_SLOT = 'settings.section.icon'
const OVERLAY_SLOT = 'shell.overlay'
export const inject = ['locale', 'slots'] satisfies (keyof Context)[]
export type PluginContext = Pick<Context, (typeof inject)[number] | 'effect' | 'get' | 'inject'>

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-atlas-profile': 'nav'
    'dsh-atlas-profile.panel': ProfileLabelKey
  }
  interface SlotMap {
    'shell.overlay': { kind: 'list'; scope: 'root' }
  }
}

function AtlasSectionIcon({ size }: SettingsSectionIconOwnerProps) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="8" r="6.1" />
    <polygon points="10.4,5.6 8.9,8.9 5.6,10.4 7.1,7.1" />
  </svg>
}

export function apply(ctx: PluginContext): void {
  const t = ctx.locale.bind(NS)
  // Universe comes and goes on its own. Follow it from the start, so that the page knows it from its first moment.
  const universeListeners = new Set<() => void>()
  let universe: unknown
  let disposed = false
  const setUniverse = (next: unknown) => {
    if (disposed || universe === next) return
    universe = next
    for (const listener of universeListeners) listener()
  }
  ctx.inject(['atlasUniverse'], (scope: Pick<Context, 'get'>) => {
    const svc = scope.get('atlasUniverse')
    setUniverse(svc)
    return () => { if (universe === svc) setUniverse(undefined) }
  })

  const panel = createLazyPart(__DSH_LOAD_PANEL__, ({ createProfile, LABELS }) => {
    const profile = createProfile(ctx, {
      subscribe(listener) {
        universeListeners.add(listener)
        return () => { universeListeners.delete(listener) }
      },
      getSnapshot: () => universe,
    })
    const unregister = ctx.locale.register(PANEL_NS, LABELS)
    return [profile, () => {
      profile.dispose()
      unregister()
    }]
  })

  function AtlasProfileSection({ t, ...props }: SectionProps & PropsLocale<typeof PANEL_NS>) {
    return <LazyPanel part={panel} t={t} Button={Button}>{({ Section }) => <Section {...props} />}</LazyPanel>
  }

  /** Only the page starts the marks, so nothing shows before it has loaded. */
  function AtlasSpotlight() {
    const state = useSyncExternalStore(panel.subscribe, panel.getSnapshot)
    return state.status === 'ready' ? <state.part.Spotlight /> : null
  }

  ctx.effect(() => {
    const disposeLocale = ctx.locale.register(NS, NAV_LABELS)
    const disposeSection = ctx.slots.inject(SECTION_SLOT, () => ctx.slots.register({
      name: SECTION_SLOT, ...section, label: () => t('nav'), locale: PANEL_NS,
    }, AtlasProfileSection))
    const disposeIcon = ctx.slots.inject(ICON_SLOT, () => ctx.slots.register({ name: ICON_SLOT, ...section }, AtlasSectionIcon))
    const disposeOverlay = ctx.slots.inject(OVERLAY_SLOT, () => ctx.slots.register({
      name: OVERLAY_SLOT, id: section.id, locale: PANEL_NS,
    }, AtlasSpotlight))
    return () => {
      disposed = true
      panel.dispose()
      disposeOverlay()
      disposeIcon()
      disposeSection()
      disposeLocale()
      universeListeners.clear()
    }
  }, `${NS}: settings section`)
}
