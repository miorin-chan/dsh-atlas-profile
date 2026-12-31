import { imageKey, skinKey } from './transfer-whale.js'
import { unzipFiles, zipFiles } from './transfer-zip.js'

export const glossary = '.dsh/glossary-extract/plan.json'
export function isProfileName(name: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) && !name.endsWith('.')
}

const whale = 'client/whale-post/'
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
type Files = Map<string, Uint8Array>

/** Keep the DSH home tree directly usable. Only browser storage needs a file representation. */
export function pack(entries: [string, Uint8Array][], profile: string) {
  const files: Files = new Map()
  for (const [location, bytes] of entries) {
    if (location.startsWith('profile/')) files.set(`profiles/${profile}/${location.slice(8)}`, bytes)
    else if (location.startsWith('home/')) files.set(location.slice(5), bytes)
    else if (location.startsWith('glossary/')) files.set(`glossaries/${location.slice(9)}/${glossary}`, bytes)
    else if (location === `client/${skinKey}`) files.set(whale + 'skin.txt', bytes)
    else if (location === `client/${imageKey}`) {
      // The stored data URL was validated before collection. Never use the supplied name as a path.
      const { name, dataUrl } = JSON.parse(decoder.decode(bytes)) as { name: string; dataUrl: string }
      const ext = dataUrl.slice(11, dataUrl.indexOf(';')).replace('svg+xml', 'svg')
      files.set(whale + 'name.txt', encoder.encode(name))
      files.set(`${whale}image.${ext}`, Uint8Array.from(atob(dataUrl.split(',')[1]), c => c.charCodeAt(0)))
    } else throw Error('Unknown transfer location')
  }
  return zipFiles(files)
}

/** Translate ZIP names to logical slots. The collector validates each slot and refuses leftovers. */
export async function unpack(bytes: Uint8Array, clientOnly: boolean) {
  const files = await unzipFiles(bytes)
  const slots: Files = new Map()
  let profile: string | undefined
  for (const [path, data] of files) {
    if (path.startsWith(whale)) {
      const part = path.slice(whale.length)
      if (part === 'skin.txt') slots.set(`client/${skinKey}`, data)
      else if (part !== 'name.txt') {
        const ext = /^image[.](png|gif|webp|jpeg|svg)$/.exec(part)?.[1]
        const name = files.get(whale + 'name.txt')
        if (!ext || !name || name.length > 640 || data.length > 420_000 || slots.has(`client/${imageKey}`)) throw Error('Invalid image')
        let binary = ''
        for (let i = 0; i < data.length; i += 32768) binary += String.fromCharCode(...data.subarray(i, i + 32768))
        const mime = ext === 'svg' ? 'svg+xml' : ext
        const dataUrl = `data:image/${mime};base64,${btoa(binary)}`
        slots.set(`client/${imageKey}`, encoder.encode(JSON.stringify({ dataUrl, name: decoder.decode(name) })))
      }
    } else if (clientOnly) throw Error('Expected browser assets only')
    else if (path.startsWith('profiles/')) {
      const [, name, file, ...extra] = path.split('/')
      if (!file || extra.length || !isProfileName(name) || (profile && name !== profile)) throw Error('Invalid profile path')
      profile = name
      slots.set(`profile/${file}`, data)
    } else if (path.startsWith('glossaries/')) {
      const index = path.split('/')[1]
      if (!/^[1-9][0-9]*$/.test(index) || path !== `glossaries/${index}/${glossary}`) throw Error('Invalid glossary path')
      slots.set(`glossary/${index}`, data)
    } else slots.set(`home/${path}`, data)
  }
  if (files.has(whale + 'name.txt') && !slots.has(`client/${imageKey}`)) throw Error('Missing image')
  if (!clientOnly && !profile) throw Error('Missing profile')
  return { slots, profile }
}
