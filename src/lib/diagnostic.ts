import type { ChangeResult, ManagementError } from '@deepseek-ai/dsh-plugin-manager'

const MAX_DIAGNOSTIC_CHARS = 600
const ANSI_ESCAPE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g
const URL_USERINFO = /((?:git\+)?https?:\/\/)[^/\s@]+@/gi
const LOCAL_PATH = /(?:file|link):\S+|\/Users\/[^\s:'")]+|\/private\/[^\s:'")]+|\/var\/folders\/[^\s:'")]+|\/tmp\/[^\s:'")]+|[A-Za-z]:\\Users\\[^\s:'")]+/g

const NOISE_LINES: readonly RegExp[] = [
  /^✓ Lockfile passes/,
  /^Progress:/,
  /^Packages:\s*[+-]/,
  /^[+-]+$/,
  /^Packages are cloned from/,
  /^\s*Content-addressable store/,
  /^\s*Virtual store/,
  /^(?:devD|d)ependencies:/,
  /^[+-]\s+\S+\s+\d/,
  /^Done in \d/,
  /^dsh: restored package\.json/,
  /^Added \d+ entr(?:y|ies) to minimumReleaseAgeExclude/,
  /^[╭╰│─]/,
  /Update available!/,
]

/** Strip ANSI escapes, redact URL userinfo and local paths, drop pnpm boilerplate, deduplicate, and bound length. */
export function sanitizeDiagnostic(raw: string, maxChars = MAX_DIAGNOSTIC_CHARS): string | undefined {
  const cleaned = raw.replace(ANSI_ESCAPE, '').replace(/\r/g, '\n')
  const seen = new Set<string>()
  const lines: string[] = []
  for (const part of cleaned.split('\n')) {
    const trimmed = part.trim()
    if (!trimmed || NOISE_LINES.some(re => re.test(trimmed))) continue
    const redacted = trimmed.replace(URL_USERINFO, '$1').replace(LOCAL_PATH, '<local-path>')
    if (!redacted || seen.has(redacted)) continue
    seen.add(redacted)
    lines.push(redacted)
  }
  if (!lines.length) return undefined
  const joined = lines.join('\n')
  if (joined.length <= maxChars) return joined
  return `${joined.slice(0, Math.max(0, maxChars - 1)).trimEnd()}…`
}

function formatIncompatible(items: NonNullable<ManagementError['incompatible']>): string[] {
  return items.map(inc => {
    const reqs = Object.entries(inc.requirements).map(([k, v]) => `${k} ${v}`).join(', ')
    return `${inc.name}@${inc.version}: ${reqs} (DSH ${inc.runtimeVersion})`
  })
}

export function formatChangeFailure(result: ChangeResult): string | undefined {
  const parts: string[] = []
  const output = result.packageResult?.output
  if (output) parts.push(output)
  const outputText = sanitizeDiagnostic(output ?? '', Number.MAX_SAFE_INTEGER) ?? ''
  if (result.error?.diagnostic && !outputText.includes(result.error.diagnostic.trim())) {
    parts.push(result.error.diagnostic)
  }
  const incompatible = result.error?.incompatible ?? result.packageResult?.incompatible
  if (incompatible?.length) {
    for (const line of formatIncompatible(incompatible)) {
      if (!outputText.includes(line.split(':')[0])) parts.push(line)
    }
  }
  if (result.pendingBuilds?.length) parts.push(`allowBuilds: ${result.pendingBuilds.join(', ')}`)
  if (result.error?.platforms?.length) parts.push(`platforms: ${result.error.platforms.join(', ')}`)
  const sanitized = parts.length ? sanitizeDiagnostic(parts.join('\n')) : undefined
  if (sanitized) return sanitized
  const fallback = [result.stage, result.error?.code ?? result.packageResult?.kind ?? result.application, result.failedAt]
    .filter(Boolean).join(' · ')
  return fallback ? sanitizeDiagnostic(fallback) : undefined
}

export function formatErrorDetail(error: unknown): string | undefined {
  const message = error instanceof Error
    ? `${error.message}${error.cause instanceof Error && error.cause.message ? `: ${error.cause.message}` : ''}`
    : String(error)
  return sanitizeDiagnostic(message)
}
