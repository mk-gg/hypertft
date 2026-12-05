export { clsx as cn } from 'clsx'

export function iconUrl(path: string): string | null {
  if (!path) return null
  if (/^https?:/.test(path)) return path
  return `https://raw.communitydragon.org/latest/game/${path.toLowerCase().replace(/\.tex$/, '.png')}`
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
