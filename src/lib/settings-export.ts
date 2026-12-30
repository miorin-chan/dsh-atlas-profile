import { isLocalId, isQualifiedId, type PreferenceScope, type PreferenceValue } from './contract.js'
import { suits, type Platform } from './platform.js'
import type { ClientPreferencesMap, StandaloneSnapshot } from './planner.js'

/** The file deliberately has no slots for bundle sources, diagnostics, labels, or the draft. */
export type ExportSetting =
  | { id: string; enabled: boolean }
  | { id: string; preference: string; scope: PreferenceScope; value: PreferenceValue }

export interface ExportEntry { title: string; setting: ExportSetting; label?: string }
type Exclusion = 'missing' | 'platform' | 'unsupported' | 'unavailable' | 'inherited'
interface Excluded { title: string; id: string; reason: Exclusion }
export interface ExportList { entries: ExportEntry[]; excluded: Excluded[] }

export function settingKey(setting: ExportSetting): string {
  return 'enabled' in setting ? setting.id : `${setting.id}:${setting.scope}:${setting.preference}`
}

/** Take only values vouched for by the local declaration and a verified installed row. */
export function exportList(snapshot: StandaloneSnapshot, client: ClientPreferencesMap, device: Platform | undefined): ExportList {
  const entries: ExportEntry[] = [], excluded: Excluded[] = []
  const covered = new Set<string>()
  for (const item of snapshot.items) {
    const { id, owner, title } = item
    covered.add(owner)
    if (owner === '@miorin/dsh-atlas-dev') continue
    const bundle = snapshot.bundles[owner]
    const row = item.rowState ?? bundle?.rowState
    if (!bundle?.installed || item.source !== 'installed' || row === 'absent') {
      excluded.push({ title, id, reason: 'missing' })
    } else if (!suits(item.platforms, device)) {
      excluded.push({ title, id, reason: 'platform' })
    } else if (item.control === 'detail') {
      excluded.push({ title, id, reason: 'unsupported' })
    } else if (item.problem || !isQualifiedId(id) || id !== `${owner}#${item.localId}`
      || (row !== 'active' && row !== 'disabled' && row !== 'unselected')) {
      excluded.push({ title, id, reason: 'unavailable' })
    } else {
      if (item.scopes.enabled) entries.push({ title, setting: { id, enabled: row === 'active' } })
      for (const { id: preference, scope, values } of item.preferences) {
        const saved = scope === 'profile' ? item.profileSaved[preference] : client[id]?.saved[preference]
        const field = { title, id: `${id} · ${preference}` }
        if (row !== 'active' || !saved || saved.state === 'unavailable' || (scope === 'device' && client[id]?.error)) {
          excluded.push({ ...field, reason: 'unavailable' })
        } else if (saved.state === 'inherited') {
          excluded.push({ ...field, reason: 'inherited' })
        } else {
          const { value } = saved
          if (!isLocalId(preference) || !values.includes(value) || (typeof value !== 'boolean'
            && (typeof value !== 'string' || !/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(value)))) {
            excluded.push({ ...field, reason: 'unsupported' })
            continue
          }
          const matches = item.options.filter(opt => opt.target[preference] === value)
          entries.push({ title, setting: { id, preference, scope, value }, label: matches.length === 1 ? matches[0].label : undefined })
        }
      }
    }
  }
  const problems = new Set(snapshot.problems.map(p => p.owner))
  for (const bundle of Object.values(snapshot.bundles)) {
    const id = bundle.owner
    if (bundle.installed && !covered.has(id) && id !== '@miorin/dsh-atlas-dev') {
      excluded.push({ title: bundle.metaTitle ?? id, id, reason: problems.has(id) ? 'unavailable' : 'unsupported' })
    }
  }
  return { entries, excluded }
}

export function exportJson(settings: ExportSetting[], exportedAt: string): string {
  return JSON.stringify({ format: 'atlas-profile', version: 1, exportedAt, settings }, null, 2) + '\n'
}
