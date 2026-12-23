import assert from 'node:assert/strict'
import test from 'node:test'
import { devicePlatform, platformOf, presetPlatform, suits } from '../lib/platform.js'
import { bundledPresets } from '../lib/presets.js'

test('a package serves a platform only when a whole word of its name says so', () => {
  assert.equal(platformOf('@miorin/dsh-mobile-full-sidebar'), 'mobile')
  assert.equal(platformOf('@miorin/dsh-ios-top-clearance'), 'mobile')
  assert.equal(platformOf('@someone/dsh-android_back'), 'mobile')
  assert.equal(platformOf('@miorin/dsh-macos-window-projection'), 'macos')
  assert.equal(platformOf('dsh-windows-terminal'), 'windows')
  assert.equal(platformOf('@x/dsh.linux.tray'), 'linux')
  // Swipe back serves phones without saying so, so Profile records it.
  assert.equal(platformOf('@miorin/dsh-swipe-back'), 'mobile')

  // Words that merely contain a platform name, and the scope, do not count.
  for (const owner of ['@miorin/dsh-session-list-toggle', '@x/dsh-macro-keys', '@x/dsh-iosevka-font', '@x/dsh-windowing',
    '@x/dsh-automobile-log', '@mobile/dsh-notes', '@miorin/dsh-swipe-back-extra']) {
    assert.equal(platformOf(owner), undefined, owner)
  }
})

test('a preset belongs to a platform only when all of its members serve it', () => {
  assert.equal(presetPlatform(['@miorin/dsh-mobile-full-sidebar#enabled', '@miorin/dsh-swipe-back#enabled']), 'mobile')
  assert.equal(presetPlatform(['@miorin/dsh-mobile-full-sidebar#enabled', '@miorin/dsh-session-list-toggle#enabled']), undefined)
  assert.equal(presetPlatform(['@miorin/dsh-mobile-full-sidebar#enabled', '@miorin/dsh-macos-window-projection#detail']), undefined)
  assert.equal(presetPlatform([]), undefined)
  assert.deepEqual(bundledPresets('en').filter(p => presetPlatform(p.members)).map(p => p.id), ['mobile'])
  assert.ok(suits(undefined, undefined) && suits(undefined, 'macos') && suits('mobile', 'mobile'))
  assert.ok(!suits('mobile', undefined) && !suits('mobile', 'macos'))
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
