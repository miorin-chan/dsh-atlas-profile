import assert from 'node:assert/strict'
import test from 'node:test'
import { inflateRawSync } from 'node:zlib'
import { Uint8ArrayReader, Uint8ArrayWriter, ZipWriter } from '@zip.js/zip.js/lib/zip-core-native.js'
import { MAX_FILE_BYTES, MAX_TOTAL_BYTES, unzipFiles, zipFiles } from '../lib/transfer-zip.js'

const data = Uint8Array.of(0, 128, 255)

// A STORE fixture with the CRC and sizes in both headers for targeted corruption tests.
async function stored(...paths: string[]) {
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false, level: 0, dataDescriptor: false })
  for (const path of paths) {
    await writer.add(path, path.endsWith('/') ? undefined : new Uint8ArrayReader(data))
  }
  return Buffer.from(await writer.close())
}

test('ZIP output uses standard raw DEFLATE and preserves paths and arbitrary bytes', async () => {
  const files = new Map([['profiles/web/package.json', data], ['词库/空', new Uint8Array()]])
  const zip = Buffer.from(await zipFiles(files))
  assert.equal(zip.readUInt32LE(0), 0x04034b50)
  assert.equal(zip.readUInt16LE(8), 8)
  const offset = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28)
  assert.deepEqual(inflateRawSync(zip.subarray(offset)), Buffer.from(data))
  assert.deepEqual(await unzipFiles(zip), files)
  const empty = await zipFiles(new Map())
  assert.equal(Buffer.from(empty).readUInt32LE(0), 0x06054b50)
  assert.deepEqual(await unzipFiles(empty), new Map())
  assert.deepEqual(await unzipFiles(await stored('dir/', 'dir/f')), new Map([['dir/f', data]]))
})

test('rejects corrupt payloads, truncated ZIP files and inconsistent local names', async () => {
  const zip = await stored('file')
  const offset = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28)
  zip[offset] ^= 1
  await assert.rejects(unzipFiles(zip), /CRC32/)
  zip[offset] ^= 1
  await assert.rejects(unzipFiles(zip.subarray(0, -1)), /[Ee]nd of central directory/)
  zip[30] ^= 1
  await assert.rejects(unzipFiles(zip), /[Aa]mbiguous/)
})

test('rejects unsafe and aliased paths on both sides of the codec', async () => {
  for (const path of ['../f', '/f', 'C:/f', 'a\\f', 'a//f', 'a/./f', 'f\0']) {
    await assert.rejects(zipFiles(new Map([[path, data]])), /Invalid ZIP path/)
    await assert.rejects(unzipFiles(await stored(path)), /Unsafe filename|Invalid ZIP path/)
  }
  for (const paths of [['a', 'A'], ['a', 'a/file'], ['a/file', 'a']]) {
    await assert.rejects(zipFiles(new Map(paths.map(path => [path, data]))), /Conflicting ZIP paths/)
    await assert.rejects(unzipFiles(await stored(...paths)), /Conflicting ZIP paths/)
  }
})

test('rejects duplicate entries, symlinks and encrypted flags before extracting files', async () => {
  const duplicate = await stored('first', 'other')
  duplicate.write('first', duplicate.indexOf('other'))
  duplicate.write('first', duplicate.lastIndexOf('other'))
  await assert.rejects(unzipFiles(duplicate), /Conflicting ZIP paths/)
  const zip = await stored('file')
  const central = zip.readUInt32LE(zip.length - 6)
  zip.writeUInt32LE(0o120777 * 65536, central + 38)
  await assert.rejects(unzipFiles(zip), /Unsupported ZIP entry/)
  zip.writeUInt32LE(0, central + 38)
  zip[central + 8] |= 1
  await assert.rejects(unzipFiles(zip), /Unsupported ZIP entry/)
})

test('bounds entry counts, single files and total expanded bytes before compression or extraction', async () => {
  const empty = new Uint8Array()
  const many = new Map(Array.from({ length: 4097 }, (_, i) => [String(i), empty] as const))
  await assert.rejects(zipFiles(many), /Too many ZIP entries/)
  const large = new Uint8Array(MAX_FILE_BYTES + 1)
  await assert.rejects(zipFiles(new Map([['large', large]])), /ZIP content too large/)
  const size = large.subarray(1)
  const files = new Map(Array.from({ length: MAX_TOTAL_BYTES / MAX_FILE_BYTES + 1 }, (_, i) => [String(i), size] as const))
  await assert.rejects(zipFiles(files), /ZIP content too large/)
  const zip = await stored('large')
  const central = zip.readUInt32LE(zip.length - 6)
  zip.writeUInt32LE(MAX_FILE_BYTES + 1, central + 24)
  await assert.rejects(unzipFiles(zip), /ZIP content too large/)
  zip.writeUInt32LE(1, central + 24)
  zip.writeUInt32LE(1, 22)
  await assert.rejects(unzipFiles(zip), /Invalid uncompressed size/)
})
