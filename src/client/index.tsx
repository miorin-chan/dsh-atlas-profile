import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { Button, IconRightUpOutlineRegular, StateDot } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { SettingsSectionIconOwnerProps } from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useId, useRef, useSyncExternalStore } from 'react'
import { createLazyTransportFetch } from '@miorin/dsh-http-bridge/client'
import { devicePlatform } from '../lib/platform.js'
import { packageSuits } from '../lib/planner.js'
import { createHttpTransport, createStandaloneStore } from '../lib/standalone-store.js'
import { glide } from './glide.js'
import { createGuide } from './guide-state.js'
import { LABELS } from './labels.js'
import type { ProfileLabelKey, Translate } from './messages.js'
import { openSettings } from './open-settings.js'
import { createSpotlight, SpotlightOverlay } from './spotlight.js'
import { StandaloneProfile } from './standalone.js'
import { CSS } from './styles.js'
import { TIPS } from './tips.js'
import { createSuggestionQueue, universeLink, useUniverse } from './universe.js'

const PACKAGE = '@miorin/dsh-atlas-profile'
const NS = 'dsh-atlas-profile'
const SECTION_SLOT = 'settings.section'
const ICON_SLOT = 'settings.section.icon'
const OVERLAY_SLOT = 'shell.overlay'
const section = { id: 'atlas-profile', order: 5 }
export const inject = ['locale', 'slots']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-atlas-profile': ProfileLabelKey
  }
  interface SlotMap {
    'shell.overlay': { kind: 'list'; scope: 'root' }
  }
}

type ClientContext = Pick<Context, 'effect' | 'inject'> & Partial<Pick<Context, 'get'>> & {
  locale: LocaleRuntime
  slots: SlotRegistry
}
type SectionProps = PropsRuntime<typeof SECTION_SLOT> & PropsLocale<typeof NS>

function AtlasSectionIcon({ size }: SettingsSectionIconOwnerProps) {
  return <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="8" cy="8" r="6.1" />
    <polygon points="10.4,5.6 8.9,8.9 5.6,10.4 7.1,7.1" />
  </svg>
}

export function apply(ctx: ClientContext): void {
  const t: Translate = ctx.locale.bind(NS)
  const standalone = createStandaloneStore(
    (serviceKey, install) => ctx.inject([serviceKey], install),
    createHttpTransport(createLazyTransportFetch()),
  )
  const suggestionQueue = createSuggestionQueue()
  const guide = createGuide(TIPS.length)
  const spotlight = createSpotlight()
  const device = devicePlatform(globalThis.navigator)
  // Universe suggests packages. Profile knows the platforms of those it has settings for, installed or bundled.
  const suitsDevice = (name: string) => packageSuits(standalone.snapshot().snapshot, name, device)
  const universeListeners = new Set<() => void>()
  let universe: unknown
  let disposed = false
  const subscribeUniverse = (listener: () => void) => {
    universeListeners.add(listener)
    return () => { universeListeners.delete(listener) }
  }
  const setUniverse = (next: unknown) => {
    if (disposed || universe === next) return
    universe = next
    for (const listener of universeListeners) listener()
  }
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const currentLocale = () => {
    const { active, revision } = ctx.locale.getSnapshot()
    return `${active}:${revision}`
  }

  ctx.inject(['atlasUniverse'], scope => {
    const svc = scope.get('atlasUniverse')
    setUniverse(svc)
    return () => { if (universe === svc) setUniverse(undefined) }
  })

  function AtlasProfileSection({ close, useRemoteAccess }: SectionProps) {
    const canRead = useRemoteAccess('pluginManager/listBundles') && useRemoteAccess('pluginManager/listPlugins')
    const canToggle = useRemoteAccess('pluginManager/setBundleEnabled')
    const canInstall = useRemoteAccess('pluginManager/installBundle')
    const headingId = useId()
    const page = useRef<HTMLElement>(null)
    const language = useSyncExternalStore(subscribeLocale, currentLocale)
    const universeSvc = useSyncExternalStore(subscribeUniverse, () => universe)
    const standaloneState = useSyncExternalStore(standalone.subscribe, standalone.snapshot)
    const guideState = useSyncExternalStore(guide.subscribe, guide.snapshot)
    const tools = useUniverse(
      canRead && standaloneState.mode === 'standalone' ? universeSvc : undefined,
      ctx.locale.getSnapshot().active,
      suggestionQueue,
      standalone.refresh,
      suitsDevice,
    )
    useEffect(() => {
      if (canRead) void standalone.refresh(ctx.locale.getSnapshot().active)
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

  ctx.effect(() => {
    const disposeLocale = ctx.locale.register(NS, LABELS)
    const disposeSection = ctx.slots.inject(SECTION_SLOT, () => ctx.slots.register({
      name: SECTION_SLOT, ...section, label: () => t('nav'), locale: NS,
    }, (props: SectionProps) => <><style>{CSS}</style><AtlasProfileSection {...props} /></>))
    const disposeIcon = ctx.slots.inject(ICON_SLOT, () => ctx.slots.register({ name: ICON_SLOT, ...section }, AtlasSectionIcon))
    const disposeOverlay = ctx.slots.inject(OVERLAY_SLOT, () => ctx.slots.register({
      name: OVERLAY_SLOT, id: section.id, locale: NS,
    }, AtlasSpotlight))
    return () => {
      disposed = true
      spotlight.close()
      standalone.dispose()
      disposeOverlay()
      disposeIcon()
      disposeSection()
      disposeLocale()
      universeListeners.clear()
    }
  }, `${NS}: settings section`)
}
