import type { DevicePreferences, LocalSetting, Patch } from '../lib/choices.js'

// Both owners read the literal 'true' and subscribe to storage events for their v1 key.
// dsh-session-list-toggle/src/client/preferences.ts and dsh-collapsed-sidebar-status/src/client/use-switcher.ts.
const storageKeys = {
  hide: 'dsh.session-list-toggle.hide-list.v1',
  countSearch: 'dsh.collapsed-sidebar-status.use-switcher.v1',
} as const
const settings: LocalSetting[] = ['hide', 'countSearch']

export function devicePreferences(): DevicePreferences {
  try {
    const storage = window.localStorage
    return { hide: storage.getItem(storageKeys.hide) === 'true', countSearch: storage.getItem(storageKeys.countSearch) === 'true' }
  } catch {
    return { hide: false, countSearch: false }
  }
}

export function watchDevice(listener: () => void) {
  if (typeof window === 'undefined') return () => {}
  const sync = (event: StorageEvent) => {
    if (event.key === null || settings.some(key => storageKeys[key] === event.key)) listener()
  }
  window.addEventListener('storage', sync)
  window.addEventListener('focus', listener)
  return () => {
    window.removeEventListener('storage', sync)
    window.removeEventListener('focus', listener)
  }
}

export function saveDevice(patch: Patch): boolean {
  try {
    for (const field of settings) {
      if (patch[field] === undefined) continue
      const key = storageKeys[field]
      const storageArea = window.localStorage
      const oldValue = storageArea.getItem(key)
      const newValue = String(patch[field])
      if (newValue === oldValue) continue
      storageArea.setItem(key, newValue)
      // Browsers only notify other windows. Ask the owner in this window to reread its preference too.
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea }))
    }
    return true
  } catch {
    return false
  }
}
