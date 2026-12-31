// Native single-file storage domains. Keep the original text for transfer, even for empty tables.
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid v1 storage domain')
}

function record(value: unknown): Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Record<string, unknown>
}

function domain(text: string, name: string, tables: string[]) {
  let raw: unknown
  try { raw = JSON.parse(text) } catch { throw Error('Invalid storage JSON') }
  const doc = record(raw), unit = record(doc.unit), data = record(doc.tables)
  check(unit.name === name && unit.version === 1)
  check(Object.keys(data).every(key => tables.includes(key)))
  const rows = (key: string) => Object.values(record(data[key] === undefined ? {} : data[key])).map(record)
  return { global: doc.global, rows }
}

const id = (value: unknown) => typeof value === 'string' && value.length > 0

function collectNote(raw: unknown, files: Map<string, number>) {
  const note = record(raw)
  check(id(note.id) && typeof note.text === 'string' && typeof note.done === 'boolean')
  check(Number.isFinite(note.createdAt) && Number.isFinite(note.updatedAt))
  check(note.completedAt === undefined || Number.isFinite(note.completedAt))
  check(note.linkedSessionId === undefined || (typeof note.linkedSessionId === 'string' && note.linkedSessionId.trim()))
  const { attachments = [] } = note
  check(Array.isArray(attachments) && attachments.length <= 10 && (note.text.trim() || attachments.length))
  for (const rawFile of attachments) {
    const { id, size, name, type } = record(rawFile)
    check(typeof id === 'string' && /^[a-f0-9]{64}$/.test(id))
    check(typeof size === 'number' && Number.isInteger(size) && size >= 1 && size <= 25 * 1024 * 1024)
    check(typeof name === 'string' && name.length > 0 && name.length <= 255)
    check(typeof type === 'string' && type.length <= 127 && /^(?:[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*)?$/.test(type))
    check(!files.has(id) || files.get(id) === size)
    files.set(id, size)
  }
}

export function inspectNotes(text: string) {
  const { global, rows } = domain(text, 'sideby_note', ['sessions', 'workspaces', 'forwarded'])
  if (global !== null) {
    const prefs = record(global)
    check(prefs.version === undefined || prefs.version === 1)
    if (prefs.domainImport !== undefined && prefs.domainImport !== 'complete') throw Error('Pending note migration')
    check(prefs.sidebyNoteScopeMode === undefined || prefs.sidebyNoteScopeMode === 'workspace' || prefs.sidebyNoteScopeMode === 'global')
    check(prefs.scopeMode === undefined || prefs.scopeMode === 'workspace' || prefs.scopeMode === 'session')
    check(prefs.sendShortcut === undefined || prefs.sendShortcut === 'enter' || prefs.sendShortcut === 'ctrl-enter')
    check(prefs.forwardPrefix === undefined || (typeof prefs.forwardPrefix === 'string' && prefs.forwardPrefix.length <= 80))
    if (prefs.migration !== undefined) {
      const migration = record(prefs.migration)
      check(typeof migration.complete === 'boolean' && Number.isFinite(migration.at) && typeof migration.source === 'string')
    }
  }
  const files = new Map<string, number>()
  let count = 0
  for (const table of ['sessions', 'workspaces']) {
    for (const row of rows(table)) {
      check(Number.isFinite(row.updatedAt) && Array.isArray(row.items))
      if (table === 'workspaces') {
        check(row.workspaceId === undefined || id(row.workspaceId))
        const seeds = row.seededSessionIds
        check(Array.isArray(seeds) && seeds.length <= 200 && seeds.every(id))
      } else check(row.sessionId === undefined || id(row.sessionId))
      for (const note of row.items) collectNote(note, files)
      count += row.items.length
    }
  }
  for (const row of rows('forwarded')) check(Object.entries(row).every(([key, value]) => key && value === true))
  return { count, files }
}

export function inspectVoice(text: string): number {
  const { global, rows } = domain(text, 'qwen3_asr', ['choices'])
  check(global === null)
  let count = 0
  for (const { model, backend, idleTimeoutMs, hotwords } of rows('choices')) {
    check(typeof model === 'string')
    check(backend === undefined || backend === 'gguf' || backend === 'mlx' || backend === 'onnx')
    check(idleTimeoutMs === undefined || (typeof idleTimeoutMs === 'number' && Number.isInteger(idleTimeoutMs)
      && idleTimeoutMs >= 0 && idleTimeoutMs <= 2_147_483_647))
    if (hotwords === undefined) continue
    check(typeof hotwords === 'string' && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(hotwords))
    const terms = hotwords.split(/[,，、;；\r\n]+/).map(term => term.trim().replace(/[ \t]+/g, ' ')).filter(Boolean)
    const distinct = new Set(terms.map(term => term.toLowerCase()))
    check(terms.every(term => term.length <= 64) && distinct.size <= 32)
    count += distinct.size
  }
  return count
}
