/** Devices and operating systems that some settings serve exclusively. Settings declare it; without one they apply everywhere. */
export type Platform = 'mobile' | 'macos' | 'windows' | 'linux'
export const PLATFORMS: readonly Platform[] = ['mobile', 'macos', 'windows', 'linux']

export const isPlatform = (value: unknown): value is Platform => (PLATFORMS as readonly unknown[]).includes(value)

/** A preset belongs to a platform when every member declares that same platform. */
export function presetPlatform(members: readonly string[], platformOf: (itemId: string) => Platform | undefined): Platform | undefined {
  const [first, ...rest] = members.map(platformOf)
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
