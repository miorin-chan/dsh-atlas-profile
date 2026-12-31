export const imageKey = 'dsh.whale-post.custom-image.v1'
export const skinKey = 'dsh.whale-post.skin.v1'

// Match Whale Post's stored asset limits and its SVG upload checks, without rendering the image.
function validImage(raw: string): boolean {
  const asset: unknown = JSON.parse(raw)
  if (!asset || typeof asset !== 'object' || !('name' in asset) || !('dataUrl' in asset)) return false
  const { name, dataUrl } = asset
  if (typeof name !== 'string' || !name.trim() || name.length > 160) return false
  if (typeof dataUrl !== 'string' || dataUrl.length > 560_000) return false
  const match = /^data:image\/(png|webp|gif|jpeg|svg\+xml);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
  if (!match) return false
  const bytes = atob(match[2])
  if (btoa(bytes) !== match[2]) return false
  if (match[1] !== 'svg+xml') return true

  const svg = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bytes, c => c.charCodeAt(0)))
  return /<svg[\s>]/i.test(svg)
    && !/<(?:script|foreignObject|iframe|object|embed)\b/i.test(svg)
    && !/\bon[a-z]+\s*=/i.test(svg)
    && !/(?:href|xlink:href)\s*=\s*['"]\s*(?:javascript|data\s*:\s*text\/html)/i.test(svg)
}

export function validateWhale(key: string, raw: string): void {
  if (key === skinKey && raw === 'custom') return
  try {
    if (key === imageKey && typeof raw === 'string' && validImage(raw)) return
  } catch {
    // JSON and decoder errors can include the original input.
  }
  throw Error('Invalid Whale Post asset or selection')
}
