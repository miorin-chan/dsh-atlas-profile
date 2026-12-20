import { LIST_PREFERENCE_KEYS as storageKeys, readListFlag, writeListFlag } from '@miorin/dsh-session-list/preferences'
import type { DevicePreferences, LocalSetting, Patch } from '../lib/choices.js'

const settings: LocalSetting[] = ['hide', 'countSearch']

function deviceStorage(): Storage | undefined {
  // Accessing the getter can fail before any Storage method is called.
  try { return globalThis.window?.localStorage } catch { return undefined }
}

export function devicePreferences(): DevicePreferences {
  const storage = deviceStorage()
  return {
    hide: readListFlag(storage, storageKeys.hide),
    countSearch: readListFlag(storage, storageKeys.countSearch),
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

// Browsers only notify other windows. Ask the owner in this window to reread its preference too.
function notifyOwner(event: StorageEventInit) {
  window.dispatchEvent(new StorageEvent('storage', event))
}

export function saveDevice(patch: Patch): boolean {
  return settings.every(field => {
    const enabled = patch[field]
    return enabled === undefined || writeListFlag(deviceStorage(), storageKeys[field], enabled, notifyOwner)
  })
}
