import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'

type Entries = Parameters<SlotRegistry['entriesOfSlot']>[0]

/**
 * HACK: open Settings on one page. DSH 0.3.0-rc.4 gives `openSettings(sectionId)` only to the components that
 * fill `settings.notice` and `settings.launcher`. The account plugin already holds both of those single slots.
 *
 * Read the settings shell's own store instead: `ui-settings-general/src/client`, `sidebar.settings` registration.
 * Its `create` returns one shared instance whose `openSection(id)` selects a page and opens the panel.
 * Two calls returning different instances mean the visible panel is not listening, so report failure.
 * Callers need another destination for `false`. See docs/IMPLEMENTATION.md before upgrading DSH.
 */
export function openSettings(slots: SlotRegistry, section: string): boolean {
  try {
    const store = slots.entriesOfSlot('sidebar.settings' as Entries)[0]?.store
    if (!store || !('create' in store) || typeof store.create !== 'function') return false
    const shell = store.create()
    const open: unknown = shell?.actions?.openSection
    if (typeof open !== 'function' || store.create() !== shell) return false
    open(section)
    return true
  } catch { return false }
}
