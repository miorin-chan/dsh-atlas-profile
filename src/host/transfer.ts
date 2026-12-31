import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { jsonResponse, readJsonObjectBody, type FetchRouteSpec } from '@miorin/dsh-http-bridge/host'
import { directory, stat } from '../lib/transfer-directory.js'
import { exportArchive, isProfileName, TransferError } from '../lib/transfer.js'
import { ZipLimitError } from '../lib/transfer-zip.js'
import { EXPORT_ROUTE } from '../lib/planner.js'

/** DSH admits only the owner to exact fetch routes. The caller never supplies a filesystem path. */
export function exportRoute(home: string): FetchRouteSpec {
  const root = join(home, 'profiles')
  return {
    path: EXPORT_ROUTE, methods: ['GET', 'POST'],
    async handle(request) {
      try {
        if (request.method === 'GET') {
          if (!(await stat(root))?.isDirectory()) throw new TransferError('read', 'profiles')
          const entries = await readdir(root, { withFileTypes: true })
          const profiles = entries.filter(e => e.isDirectory() && isProfileName(e.name)).map(e => e.name).sort()
          return jsonResponse({ home, profiles })
        }
        const body = await readJsonObjectBody(request, { maxBytes: 1024 })
        if (!body.ok) return body.response
        const { profile } = body.value
        if (Object.keys(body.value).length !== 1 || typeof profile !== 'string' || !isProfileName(profile)) {
          return jsonResponse({ code: 'invalid', location: 'profile' }, 400)
        }
        const bytes = await exportArchive({ home: directory(home), profile, glossaries: [] })
        return new Response(bytes, { headers: { 'Content-Type': 'application/zip', 'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff' } })
      } catch (error) {
        if (error instanceof ZipLimitError) return jsonResponse({ code: 'limit' }, 413)
        if (error instanceof TransferError) return jsonResponse({ code: error.code, location: error.location }, 422)
        return jsonResponse({ code: 'read', location: 'profiles' }, 500)
      }
    },
  }
}
