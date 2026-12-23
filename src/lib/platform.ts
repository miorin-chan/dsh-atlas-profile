/** Devices and operating systems that some settings serve exclusively. Settings without one apply everywhere. */
import { splitQualifiedId } from './contract.js'

export type Platform = 'mobile' | 'macos' | 'windows' | 'linux'
export const PLATFORMS: readonly Platform[] = ['mobile', 'macos', 'windows', 'linux']

const NAME_TOKENS: Readonly<Record<string, Platform>> = {
  mobile: 'mobile', phone: 'mobile', ios: 'mobile', iphone: 'mobile', android: 'mobile',
  macos: 'macos', mac: 'macos', windows: 'windows', linux: 'linux',
}
/** Bundled packages that serve one platform without naming it. */
const KNOWN_PLATFORMS: Readonly<Record<string, Platform>> = { '@miorin/dsh-swipe-back': 'mobile' }

/** The platform a package serves, read from its name: `@miorin/dsh-mobile-full-sidebar` serves phones. */
export function platformOf(owner: string): Platform | undefined {
  if (Object.hasOwn(KNOWN_PLATFORMS, owner)) return KNOWN_PLATFORMS[owner]
  const token = owner.slice(owner.lastIndexOf('/') + 1).toLowerCase().split(/[-_.]/u).find(part => Object.hasOwn(NAME_TOKENS, part))
  return token ? NAME_TOKENS[token] : undefined
}

export const itemPlatform = (itemId: string): Platform | undefined => platformOf(splitQualifiedId(itemId).owner)

/** A preset belongs to a platform when every member serves that same platform. */
export function presetPlatform(members: readonly string[]): Platform | undefined {
  const [first, ...rest] = members.map(itemPlatform)
  return first && rest.every(p => p === first) ? first : undefined
}

/** Whether something for `target` suits a device on `device`. Settings for no platform suit every device. */
export const suits = (target: Platform | undefined, device: Platform | undefined): boolean => !target || target === device

export interface NavigatorLike {
  userAgent?: string; platform?: string; maxTouchPoints?: number
  userAgentData?: { mobile?: boolean; platform?: string }
}

/** The platform of the device showing this page. Tablets and unknown devices have none. */
export function devicePlatform(nav: NavigatorLike | undefined): Platform | undefined {
  if (!nav) return
  const ua = nav.userAgent ?? '', os = `${nav.userAgentData?.platform ?? ''} ${nav.platform ?? ''}`.toLowerCase()
  if (nav.userAgentData?.mobile === true || /iPhone|iPod|Android.+Mobile|Windows Phone/iu.test(ua)) return 'mobile'
  if (/android|ipad/u.test(os) || /Android|iPad/u.test(ua)) return
  // iPadOS asks for desktop pages as a Mac. Only a Mac lacks a touch screen.
  if (/\bmac/u.test(os) || /Macintosh/u.test(ua)) return (nav.maxTouchPoints ?? 0) > 1 ? undefined : 'macos'
  if (/\bwin/u.test(os) || /Windows/u.test(ua)) return 'windows'
  if (/\b(?:linux|x11)/u.test(os) || /Linux|X11/u.test(ua)) return 'linux'
}
