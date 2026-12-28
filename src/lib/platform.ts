/** Devices and operating systems a package can be made for. It declares them; without any it suits them all. */
export type Platform = 'mobile' | 'macos' | 'windows' | 'linux'
export const PLATFORMS: readonly Platform[] = ['mobile', 'macos', 'windows', 'linux']

export const isPlatform = (value: unknown): value is Platform => (PLATFORMS as readonly unknown[]).includes(value)

export type PlatformsOf = (itemId: string) => readonly Platform[] | undefined

/** A preset is made for the platforms that all of its members share. One that reaches further belongs to none. */
export function presetPlatforms(members: readonly string[], platformsOf: PlatformsOf): readonly Platform[] | undefined {
  const [first, ...rest] = members.map(platformsOf)
  const shared = first?.filter(platform => rest.every(platforms => platforms?.includes(platform)))
  return shared?.length ? shared : undefined
}

/** Whether something made for `platforms` suits a device on `device`. Without platforms it suits every device. */
export const suits = (platforms: readonly Platform[] | undefined, device: Platform | undefined): boolean =>
  !platforms || device !== undefined && platforms.includes(device)

/** The one section that lists something made for several platforms: this device's when it is among them. */
export const homePlatform = (platforms: readonly Platform[] | undefined, device: Platform | undefined): Platform | undefined =>
  suits(platforms, device) ? platforms && device : platforms?.[0]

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
