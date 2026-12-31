import assert from 'node:assert/strict'
import test from 'node:test'
import { imageKey, skinKey, validateWhale } from '../lib/transfer-whale.js'

const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='
const image = (dataUrl: string, name = 'whale') => JSON.stringify({ name, dataUrl })
const svg = (text: string) => image(`data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`)
const invalid = { name: 'Error', message: 'Invalid Whale Post asset or selection' }

test('Whale Post accepts only its image and raw custom selection, independently', () => {
  validateWhale('dsh.whale-post.skin.v1', 'custom')
  validateWhale('dsh.whale-post.custom-image.v1', image(gif))
  assert.throws(() => validateWhale(skinKey, 'classic'), invalid)
  assert.throws(() => validateWhale('unrelated', image(gif)), invalid)
})

test('malformed or oversized images fail without exposing their contents', () => {
  for (const raw of [
    'private input', 'null', image(gif, ' '), image(gif, 'x'.repeat(161)),
    image('data:text/html;base64,YQ=='), image('data:image/png;base64,A'),
    image('data:image/png;base64,' + 'A'.repeat(560_000)),
  ]) assert.throws(() => validateWhale(imageKey, raw), invalid)
})

test('Whale Post checks decoded SVG before accepting it', () => {
  validateWhale(imageKey, svg('<svg><title>鲸</title></svg>'))
  for (const text of ['<html/>', '<svg><script/></svg>', '<svg onload="run()"/>', '<svg><a href="javascript:run()"/></svg>']) {
    assert.throws(() => validateWhale(imageKey, svg(text)), invalid)
  }
})
