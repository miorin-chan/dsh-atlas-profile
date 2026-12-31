import { parseDocument, stringify } from 'yaml'

export class UnsafeConfiguration extends Error {}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('object')
  return value as Record<string, unknown>
}

// Use YAML only as data. Preserve the original text (including comments and !!js) on disk.
function yaml(text: string): unknown {
  const doc = parseDocument(text, { prettyErrors: false, logLevel: 'silent' })
  if (doc.errors.length || doc.warnings.some(w => w.code !== 'TAG_RESOLVE_FAILED' || !w.message.includes('tag:yaml.org,2002:js'))) throw Error('yaml')
  return doc.toJS({ maxAliasCount: 50 })
}

// Never export known credential and policy fields or accept them through an edited archive.
// Free text is private even when it passes these checks.
function checkFields(value: unknown): void {
  if (typeof value === 'string' && /(?:[a-z]+:[/][/][^/ ]+:[^/ ]+@|-----BEGIN .*PRIVATE KEY-----|Bearer +[^ ]+)/i.test(value)) throw new UnsafeConfiguration()
  if (!value || typeof value !== 'object') return
  for (const [key, child] of Object.entries(value)) {
    const field = key.toLowerCase().replace(/[-_.]/g, '')
    if (/(?:password|passwd|apikey|accesstoken|refreshtoken|authtoken|privatekey|secret|clientsecret|credentials?|authorization|cookie|token)$/.test(field)
      || /^(?:skipconfirmations|allowbuilds|dangerouslyallowallbuilds|onlybuiltdependencies|permissions?)$/.test(field)
      || (key === 'id' && /^(?:permission|approval|sandbox-policy|credentials(?:-local)?)$/.test(String(child)))) throw new UnsafeConfiguration()
    checkFields(child)
  }
}

export function inspectManifest(text: string): number {
  const manifest = object(JSON.parse(text))
  const bundles = object(object(manifest.dsh).profile).bundles
  if (!Array.isArray(bundles) || bundles.some(name => typeof name !== 'string' || !name.trim())) throw Error('bundles')
  if (Object.values(object(manifest.dependencies ?? {})).some(spec => typeof spec !== 'string')) throw Error('dependencies')
  if (manifest.scripts || manifest.pnpm) throw new UnsafeConfiguration()
  checkFields(manifest)
  return bundles.length
}

export function validatePatch(text: string) {
  const rows = yaml(text)
  if (!Array.isArray(rows)) throw Error('patch')
  for (const row of rows) {
    const { id, insert } = object(row)
    if (insert !== undefined ? !Array.isArray(insert) : typeof id !== 'string' || !id.trim()) throw Error('row')
  }
  checkFields(rows)
}

export function validateLock(text: string) {
  const lock = object(yaml(text))
  if (!lock.lockfileVersion) throw Error('lock')
  checkFields(lock)
}

// The same file also holds machine-local pnpm build approvals. Carry only linker settings.
export function workspaceSettings(text: string): string {
  const settings = object(yaml(text))
  const { packages, nodeLinker, autoInstallPeers } = settings
  if (packages !== undefined && (!Array.isArray(packages) || packages.length !== 1 || packages[0] !== '.')) throw new UnsafeConfiguration()
  if (nodeLinker !== undefined && !['hoisted', 'isolated', 'pnp'].includes(String(nodeLinker))) throw Error('linker')
  if (autoInstallPeers !== undefined && typeof autoInstallPeers !== 'boolean') throw Error('peers')
  return Object.keys(settings).every(key => ['packages', 'nodeLinker', 'autoInstallPeers'].includes(key))
    ? text : stringify({ packages, nodeLinker, autoInstallPeers })
}
