/**
 * What runs when Profile is first shown: the settings page, the marks that the page puts on other
 * parts of the window, what both remember between visits, and their dictionaries. The build writes
 * this module, and what only it needs, to `client.panel.js`.
 */

import type { PluginContext } from './index.js'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type {} from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-settings/types'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { Button, IconRightUpOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useId, useRef, useSyncExternalStore } from 'react'
import { createLazyTransportFetch } from '@miorin/dsh-http-bridge/client'
import { devicePlatform } from '../lib/platform.js'
import { suggestable } from '../lib/planner.js'
import { createHttpTransport, createStandaloneStore } from '../lib/standalone-store.js'
import { glide } from './glide.js'
import { createGuide } from './guide-state.js'
import { PACKAGE, PANEL_NS, section } from './identity.js'
import type { Translate } from './messages.js'
import { openSettings } from './open-settings.js'
import { createSpotlight, SpotlightOverlay } from './spotlight.js'
import { StandaloneProfile } from './standalone.js'
import { CSS } from './styles.js'
import { TIPS } from './tips.js'
import { createSuggestionQueue, universeLink, useUniverse } from './universe.js'

export { LABELS } from './labels.js'

export type SectionProps = PropsRuntime<'settings.section'>
/** The service of Universe while that plugin runs. */
export interface UniverseSource {
  subscribe(listener: () => void): () => void
  getSnapshot(): unknown
}

/** The page keeps its draft, its guide and its suggestions while Settings is closed. */
export function createProfile(ctx: PluginContext, universe: UniverseSource) {
  const t: Translate = ctx.locale.bind(PANEL_NS)
  const standalone = createStandaloneStore(
    (serviceKey, install) => ctx.inject([serviceKey], install),
    createHttpTransport(createLazyTransportFetch()),
    key => ctx.get(key),
  )
  // Settings and Universe can show the same store at the same time. Subscribe only once.
  let readers = 0
  ctx.inject(['remote'], scope => scope.remote.$on('settings/document-updated', ns => {
    if (readers && (ns === 'dsh-session-list-toggle' || ns === 'dsh-watched-sessions')) standalone.invalidate()
  }))
  const suggestionQueue = createSuggestionQueue()
  const guide = createGuide(TIPS.length)
  const spotlight = createSpotlight()
  const device = devicePlatform(globalThis.navigator)
  // Universe suggests packages. Profile knows the platforms and cautions of those it has settings for, installed or bundled.
  const accept = (name: string) => suggestable(standalone.snapshot().snapshot, name, device)
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const currentLocale = () => {
    const { active, revision } = ctx.locale.getSnapshot()
    return `${active}:${revision}`
  }

  function AtlasProfileSection({ close, useRemoteAccess }: SectionProps) {
    const canRead = useRemoteAccess('pluginManager/listBundles') && useRemoteAccess('pluginManager/listPlugins')
    const canToggle = useRemoteAccess('pluginManager/setBundleEnabled')
    const canInstall = useRemoteAccess('pluginManager/installBundle')
    const headingId = useId()
    const page = useRef<HTMLElement>(null)
    const language = useSyncExternalStore(subscribeLocale, currentLocale)
    const universeSvc = useSyncExternalStore(universe.subscribe, universe.getSnapshot)
    const standaloneState = useSyncExternalStore(standalone.subscribe, standalone.snapshot)
    const guideState = useSyncExternalStore(guide.subscribe, guide.snapshot)
    const tools = useUniverse(
      canRead && standaloneState.mode === 'standalone' ? universeSvc : undefined,
      ctx.locale.getSnapshot().active,
      suggestionQueue,
      standalone.refresh,
      accept,
    )
    useEffect(() => {
      if (!canRead) return
      readers++
      void standalone.refresh(ctx.locale.getSnapshot().active)
      return () => { readers-- }
    }, [canRead, language])
    const nav = ctx.get?.('pluginNavigation')
    const home = universeLink(universeSvc, close)
    const allowGuide = !home?.inside
    const inGuide = allowGuide && guideState.view === 'guide'
    const open = nav?.openBundle && nav.openList ? (owner?: string) => {
      if (owner && home?.unfold?.(owner)) return
      close()
      if (owner) nav.openBundle(owner)
      else nav.openList()
    } : undefined
    // The prompt waits in a new session. Only the user sends it.
    const workspace: { startSession?: (workspaceId: undefined, draft: { prompt: string; whenDraftExists: 'append' }) => void } | undefined
      = ctx.get?.('uiWorkspace')
    const startDraft = typeof workspace?.startSession === 'function' ? (prompt: string) => {
      close()
      workspace.startSession?.(undefined, { prompt, whenDraftExists: 'append' })
    } : undefined
    const openUniverse = home && !home.inside ? () => glide(page.current, () => { close(); home.open() }) : undefined
    // Guide stays focused with no jump link to Universe or Plugins; side-by-side and All settings keep their link.
    const link: { to: 'openSettings' | 'openUniverse' | 'pluginList'; go: () => void } | undefined = inGuide ? undefined
      : home?.inside
      ? { to: 'openSettings', go: () => glide(page.current, () => {
          if (!openSettings(ctx.slots, section.id)) nav?.openBundle?.(PACKAGE)
        }) }
      : openUniverse ? { to: 'openUniverse', go: openUniverse }
      : open && { to: 'pluginList', go: () => open() }
    const heading = <div className="ap-row ap-title">
      <h2 id={headingId}>{t('title')}</h2>
      {link && <Button variant="ghost" size="sm" className="ap-manage" disabled={standaloneState.busy}
        data-atlas-profile-escape={link.to} onClick={link.go}>
        {t(link.to)}<IconRightUpOutlineRegular size={14} />
      </Button>}
    </div>
    if (!canRead) {
      return <section ref={page} data-atlas-profile="" aria-labelledby={headingId}>
        {heading}
        <p className="ap-message" role="status"><StateDot state="warning" />{t('readDenied')}</p>
      </section>
    }
    return <section ref={page} data-atlas-profile="" data-standalone="" aria-labelledby={headingId}
      aria-busy={Boolean(standaloneState.busy || standaloneState.refreshing)}>
      {heading}
      <StandaloneProfile store={standalone} state={standaloneState} t={t} locale={ctx.locale.getSnapshot().active}
        canToggle={canToggle} canInstall={canInstall} open={open} openUniverse={openUniverse} inList={Boolean(home?.unfold)} close={close} universe={tools}
        page={page} service={universeSvc}
        guide={guide} allowGuide={allowGuide} spotlight={spotlight} startDraft={startDraft} device={device} />
    </section>
  }

  function AtlasSpotlight() {
    useSyncExternalStore(subscribeLocale, currentLocale)
    return <SpotlightOverlay spotlight={spotlight} t={t} locale={ctx.locale.getSnapshot().active} />
  }

  return {
    Section: (props: SectionProps) => <><style>{CSS}</style><AtlasProfileSection {...props} /></>,
    Spotlight: AtlasSpotlight,
    dispose() {
      spotlight.close()
      standalone.dispose()
    },
  }
}
