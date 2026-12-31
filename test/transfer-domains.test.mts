import assert from 'node:assert/strict'
import test from 'node:test'
import { noteAttachments, validateVoice } from '../lib/transfer-domains.js'

function unit(name: string, tables: unknown, global: unknown = null) {
  return JSON.stringify({ unit: { name, version: 1 }, global, tables })
}

const file = { id: 'a'.repeat(64), name: 'photo.png', type: 'image/png', size: 3 }
const note = { id: 'n1', done: false, createdAt: 1, updatedAt: 2, text: '', attachments: [file] }
const session = { updatedAt: 2, items: [note] }
const voice = { model: 'qwen3-asr-0.6b-gguf', backend: 'gguf', idleTimeoutMs: 0, hotwords: 'Atlas, DSH' }

test('accepts empty native domains and rejects foreign or broken documents without quoting their text', () => {
  assert.equal(noteAttachments(unit('sideby_note', {})).size, 0)
  validateVoice(unit('qwen3_asr', { choices: {} }))
  assert.throws(() => noteAttachments(unit('qwen3_asr', {})), /Invalid v1/)
  assert.throws(() => validateVoice(JSON.stringify({ unit: { name: 'qwen3_asr', version: 2 }, global: null, tables: {} })), /Invalid v1/)
  assert.throws(() => noteAttachments(unit('sideby_note', { sessions: null })), /Invalid v1/)
  assert.throws(() => validateVoice('private document'), { message: 'Invalid storage JSON' })
})

test('collects referenced blobs once across both note tables and refuses incomplete migrations', () => {
  const tables = {
    sessions: { s: session },
    workspaces: { w: { updatedAt: 3, seededSessionIds: ['s'], items: [
      { ...note, id: 'n2', attachments: [file, { ...file, id: 'b'.repeat(64), size: 5 }] },
    ] } },
    forwarded: { w: { n1: true } },
  }
  assert.deepEqual(noteAttachments(unit('sideby_note', tables, { version: 1, domainImport: 'complete' })),
    new Map([[file.id, 3], ['b'.repeat(64), 5]]))
  assert.throws(() => noteAttachments(unit('sideby_note', tables, { domainImport: {} })), /Pending note migration/)
})

test('rejects unsafe, inconsistent or incomplete attachment metadata before resolving paths', () => {
  for (const attachments of [
    [{ ...file, id: '../x' }], [{ ...file, size: 0 }], [{ ...file, size: 26 * 1024 * 1024 }],
    [{ ...file, type: 'bad mime' }], [file, { ...file, size: 4 }],
  ]) {
    const row = { ...session, items: [{ ...note, attachments }] }
    assert.throws(() => noteAttachments(unit('sideby_note', { sessions: { s: row } })), /Invalid v1/)
  }
})

test('validates native voice choices, including string hotwords and the model fields stored beside them', () => {
  const text = (fields: object) => unit('qwen3_asr', { choices: { voice: { ...voice, ...fields } } })
  validateVoice(text({}))
  for (const bad of [{ hotwords: ['Atlas'] }, { hotwords: 'x'.repeat(65) }, { model: false }, { backend: 'other' }, { idleTimeoutMs: -1 }]) {
    assert.throws(() => validateVoice(text(bad)), /Invalid v1/)
  }
})
