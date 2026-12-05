export { clsx as cn } from 'clsx'

export const API = (import.meta.env.VITE_TFT_API_URL as string | undefined) ?? 'http://localhost:8000'

/**
 * WebP icon from the API's /img proxy, which converts and resizes CDragon
 * PNGs. `size` is the CSS size; we ask for 2x for sharp high-DPI screens.
 */
export function iconUrl(path: string, size = 64): string | null {
  if (!path) return null
  if (/^https?:/.test(path)) return path
  const w = Math.round(size * Math.min(2, Math.max(1, window.devicePixelRatio || 1)))
  return `${API}/img?path=${encodeURIComponent(path)}&w=${w}`
}

export function initials(name: string): string {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return (words[0] ?? '?').slice(0, 2).replace(/^./, (c) => c.toUpperCase())
}

/** Loose key for matching display names / keys / ids from different endpoints. */
export const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

export type Tier = 'S' | 'A' | 'B' | 'C' | 'D'
export function avgToTier(avg: number): Tier {
  if (avg <= 4.25) return 'S'
  if (avg <= 4.5) return 'A'
  if (avg <= 4.75) return 'B'
  if (avg <= 5.0) return 'C'
  return 'D'
}
export const tierVar = (t: Tier) => `var(--tier-${t.toLowerCase()})`

export function deltaClass(delta: number): string {
  return delta <= -0.3 ? 'text-good' : delta < 0 ? 'text-mid' : 'text-muted'
}
export const fmtDelta = (d: number) => `${d > 0 ? '+' : ''}${d.toFixed(2)}`
