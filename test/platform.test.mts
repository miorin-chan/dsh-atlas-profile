import assert from 'node:assert/strict'
import test from 'node:test'
import { parseDeclaration } from '../lib/contract.js'
import { devicePlatform, homePlatform, isPlatform, presetPlatforms, suits } from '../lib/platform.js'
import { bundledPresets, fallbackFlagsOf } from '../lib/presets.js'

const phoneItems = ['dsh-mobile-full-sidebar', 'dsh-mobile-swipe-back', 'dsh-ios-top-clearance', 'dsh-mobile-composer-collapse', 'dsh-mobile-composer-focus']
  .map(name => `@miorin/${name}#enabled`)
const title = { en: 'Fixture' }
const declare = (owner: string, platforms?: unknown) => parseDeclaration({
  version: 1, owner, ...(platforms === undefined ? {} : { flags: { platforms } }), items: [{ id: 'detail', control: 'detail', title }],
}, owner, 'en', { strict: true }).items[0]
const bundled = (itemId: string) => fallbackFlagsOf(itemId.split('#')[0], 'en').platforms

test('a setting is made for a platform only when its package declares one, never because of the package name', () => {
  assert.deepEqual(declare('@x/plain', ['mobile']).platforms, ['mobile'])
  assert.deepEqual(declare('@x/plain', ['macos', 'windows']).platforms, ['macos', 'windows'])
  assert.equal(declare('@x/dsh-mobile-notes').platforms, undefined)
  assert.equal(declare('@x/dsh-macos-tray').platforms, undefined)
  assert.ok(isPlatform('linux') && !isPlatform('android'))
})

test('bundled declarations carry the platforms for installed versions that predate the flag', () => {
  assert.deepEqual(phoneItems.map(bundled), phoneItems.map(() => ['mobile']))
  assert.equal(bundled('@miorin/dsh-session-list-toggle#enabled'), undefined)
  assert.equal(bundled('@x/dsh-mobile-notes#enabled'), undefined)
})

test('a preset is made for the platforms that all of its members share', () => {
  const lookup = (id: string) => bundled(id) ?? (id === '@x/tray#detail' ? ['macos'] as const
    : id === '@x/keys#detail' ? ['macos', 'windows', 'linux'] as const : undefined)
  assert.deepEqual(presetPlatforms(phoneItems.slice(0, 2), lookup), ['mobile'])
  assert.deepEqual(presetPlatforms(['@x/keys#detail', '@x/tray#detail'], lookup), ['macos'])
  assert.equal(presetPlatforms([phoneItems[0], '@miorin/dsh-session-list-toggle#enabled'], lookup), undefined)
  assert.equal(presetPlatforms([phoneItems[0], '@x/tray#detail'], lookup), undefined)
  assert.equal(presetPlatforms([], lookup), undefined)
  assert.deepEqual(bundledPresets('en').filter(p => presetPlatforms(p.members, lookup)).map(p => p.id), ['mobile'])
})

test('a device suits what is made for it, and several platforms still share one section', () => {
  assert.ok(suits(undefined, undefined) && suits(undefined, 'macos') && suits(['macos', 'linux'], 'linux'))
  assert.ok(!suits(['mobile'], undefined) && !suits(['macos', 'linux'], 'windows'))
  assert.equal(homePlatform(undefined, 'macos'), undefined)
  assert.equal(homePlatform(['macos', 'linux'], 'linux'), 'linux')
  assert.equal(homePlatform(['macos', 'linux'], 'mobile'), 'macos')
  assert.equal(homePlatform(['macos', 'linux'], undefined), 'macos')
})

test('the device platform follows what the browser reports, with tablets and unknown devices on none', () => {
  const ua = {
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
    pixel: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    tablet: 'Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  }
  assert.equal(devicePlatform({ userAgent: ua.iphone, maxTouchPoints: 5 }), 'mobile')
  assert.equal(devicePlatform({ userAgent: ua.pixel, maxTouchPoints: 5 }), 'mobile')
  assert.equal(devicePlatform({ userAgent: ua.tablet, userAgentData: { mobile: true, platform: 'Android' } }), 'mobile')
  assert.equal(devicePlatform({ userAgent: ua.mac, platform: 'MacIntel', maxTouchPoints: 0 }), 'macos')
  assert.equal(devicePlatform({ userAgent: ua.windows, platform: 'Win32' }), 'windows')
  assert.equal(devicePlatform({ userAgent: ua.linux, platform: 'Linux x86_64' }), 'linux')
  assert.equal(devicePlatform({ userAgent: '', userAgentData: { mobile: false, platform: 'macOS' } }), 'macos')

  // An Android tablet, an iPad asking for the desktop page, Node.js on a Mac and a missing navigator have none.
  assert.equal(devicePlatform({ userAgent: ua.tablet, maxTouchPoints: 10 }), undefined)
  assert.equal(devicePlatform({ userAgent: ua.mac, platform: 'MacIntel', maxTouchPoints: 5 }), undefined)
  assert.equal(devicePlatform({ userAgent: 'Node.js/22', platform: 'darwin' }), undefined)
  assert.equal(devicePlatform(undefined), undefined)
})
