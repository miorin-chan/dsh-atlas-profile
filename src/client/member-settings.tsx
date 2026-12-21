import type {} from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import { Button, IconRightUpOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsRenderSlots, PropsRuntime, SlotMap, StoredEntry } from '@deepseek-ai/dsh-client-ui-slots'
import { createContext, useContext, type FunctionComponent } from 'react'
import { SCENE_PACKAGES } from '../lib/scenes.js'
import type { Translate } from './messages.js'

const SOURCE = 'plugins.bundle.config'
const GENERAL = 'settings.general.item'
const MEMBER = 'dsh-atlas-profile.member-settings'
const packages = new Set<string>(Object.values(SCENE_PACKAGES))
const InlineSettings = createContext<Translate | null>(null)

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    [MEMBER]: SlotMap[typeof SOURCE]
  }
}

export const memberSettingsChildren = { [MEMBER]: { kind: 'keyed', scope: 'root' } } as const
export type MemberSettingsRuntime = Partial<PropsRenderSlots<typeof MEMBER>>

// Only the Plugins page can dispatch SOURCE. As in dsh-aggregate, give the section its own
// keyed child, keeping each entry's erased injection, locale and store together for DSH to bind.
type RegisterMember = (
  options: { name: typeof MEMBER; key: string } & Pick<StoredEntry, 'inject' | 'locale' | 'store'>,
  component: FunctionComponent<PropsRuntime<typeof SOURCE>>,
) => () => void

function mirror(slots: SlotRegistry, key: string, entry: StoredEntry) {
  const { component, children, inject, locale, store } = entry
  // Loader module is the owning package. The diagnostic registrant can be a minified function name.
  if (entry.module !== key || typeof component !== 'function' || component === MemberSettings
    || (children && Object.keys(children).length) || entry.select !== undefined
    || (inject !== undefined && typeof inject !== 'function') || (locale !== undefined && typeof locale !== 'string')
    || (store !== undefined && typeof store?.create !== 'function')) return

  const Panel = component as FunctionComponent<PropsRuntime<typeof SOURCE>>
  const Row = component as FunctionComponent<PropsRuntime<typeof GENERAL>>
  return (slots.register as RegisterMember)({ name: MEMBER, key, inject, locale, store }, function MemberPanel(props) {
    const t = useContext(InlineSettings)
    if (!t || props.view !== 'page') return null
    const { view, form, ...general } = props
    return <div data-dsh-aggregate-member={key} data-atlas-member-settings={key}>
      <style>{`
        [data-atlas-member-settings] { min-width: 0; container-type: inline-size; }
        [data-atlas-member-settings] > .ap-warning { margin-block: 6px; }
        [data-atlas-member-settings]:not(:has(> :not(style,.ap-warning))) { display: none; }
      `}</style>
      <p className="ap-warning">{t('ownSave')}</p>
      {entry.options.id === 'claude-skin' ? <Row {...general} /> : <Panel {...props} />}
    </div>
  })
}

/** Install after the section declares its children. Registration does not mount a member's React tree. */
export function mountMemberSettings(slots: SlotRegistry): () => void {
  const declaration = slots.spec?.(MEMBER)
  if (!declaration || typeof slots.entriesOfSlot !== 'function' || typeof slots.subscribe !== 'function') return () => {}

  const mounted = new Map<string, { entry: StoredEntry; dispose: () => void }>()
  let stopped = false
  const sync = () => {
    if (stopped || slots.spec(MEMBER) !== declaration) return
    const source = slots.spec(SOURCE)
    const active = new Map<string, StoredEntry>()
    if (source?.kind === 'keyed' && source.scope === 'root' && !source.inject) {
      for (const entry of slots.entriesOfSlot(SOURCE)) {
        const key = entry.options.key
        if (key && packages.has(key)) active.set(key, entry)
      }
    }
    // The skin publishes a General switch instead of a bundle form. Its row takes no owner props.
    const general = slots.spec(GENERAL)
    if (!active.has(SCENE_PACKAGES.skin) && general?.kind === 'list' && general.scope === 'root' && !general.inject) {
      const skin = slots.entriesOfSlot(GENERAL).find(entry => entry.options.id === 'claude-skin')
      if (skin?.module === SCENE_PACKAGES.skin) active.set(SCENE_PACKAGES.skin, skin)
    }
    for (const [key, current] of mounted) {
      if (active.get(key) === current.entry) continue
      current.dispose()
      mounted.delete(key)
    }
    for (const [key, entry] of active) {
      if (mounted.has(key)) continue
      try {
        const dispose = mirror(slots, key, entry)
        if (dispose) mounted.set(key, { entry, dispose })
      } catch (error) {
        console.warn(`Could not embed settings for ${key}`, error)
      }
    }
  }
  const unsubscribe = slots.subscribe(SOURCE, sync)
  const unsubscribeGeneral = slots.subscribe(GENERAL, sync)
  sync()
  return () => {
    stopped = true
    unsubscribe()
    unsubscribeGeneral()
    for (const current of mounted.values()) current.dispose()
    mounted.clear()
  }
}

/** The caller mounts this outlet only inside an expanded row for a running member. */
export function MemberSettings({ packageName, t, openBundle, renderSlot }: MemberSettingsRuntime & {
  packageName: string
  t: Translate
  openBundle?: (name: string) => void
}) {
  if (useContext(InlineSettings) || !packages.has(packageName)) return null
  const fallback = openBundle && <Button variant="ghost" size="sm" title={packageName} onClick={() => openBundle(packageName)}>
    {t('options')}<IconRightUpOutlineRegular size={14} />
  </Button>
  if (typeof renderSlot !== 'function') return fallback ?? null
  return <InlineSettings.Provider value={t}>
    {renderSlot(MEMBER, { view: 'page' }, { entryKey: packageName, fallback })}
  </InlineSettings.Provider>
}
