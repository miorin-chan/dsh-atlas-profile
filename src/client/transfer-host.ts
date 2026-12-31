import { createLazyTransportFetch } from '@miorin/dsh-http-bridge/client'
import { EXPORT_ROUTE } from '../lib/planner.js'
import { isProfileName, TransferError, type Directory } from '../lib/transfer.js'
import { unzipFiles, ZipLimitError } from '../lib/transfer-zip.js'

export interface HostHome { home: string; profiles: string[] }
const request = createLazyTransportFetch()

export async function runningHome(signal: AbortSignal): Promise<HostHome> {
  const response = await request(EXPORT_ROUTE, { cache: 'no-store', signal })
  if (!response.ok) throw new TransferError('read', 'profiles')
  const { home, profiles } = await response.json()
  if (typeof home !== 'string' || !home || !Array.isArray(profiles)
    || !profiles.every(name => typeof name === 'string' && isProfileName(name))) throw new TransferError('invalid', 'profiles')
  return { home, profiles }
}

/** Only the validated home snapshot crosses the bridge. Browser data stays on this device. */
export async function exportedHome(profile: string, signal: AbortSignal): Promise<Directory> {
  const response = await request(EXPORT_ROUTE, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ profile }), signal,
  })
  if (!response.ok) {
    if (response.status === 413) throw new ZipLimitError('ZIP content too large')
    if (response.status === 422) {
      const { code, location } = await response.json()
      if (typeof location === 'string' && (code === 'missing' || code === 'invalid' || code === 'unsafe' || code === 'read')) {
        throw new TransferError(code, location)
      }
    }
    throw new TransferError('read', 'profile')
  }
  const files = await unzipFiles(new Uint8Array(await response.arrayBuffer()))
  return {
    async read(path) { return files.get(path) },
    async create() { throw new TransferError('unsafe', 'profile') },
  }
}
