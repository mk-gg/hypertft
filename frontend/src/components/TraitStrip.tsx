import { useMemo } from 'react'
import { useRoster } from '@/lib/roster'
import type { SetTrait } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Tile } from './Icon'

type Count = { ref: string; trait?: SetTrait; name: string; count: number; active: number; next?: number }

/**
 * Trait counts for the units on the board. Each unique champion counts once.
 *
 * Traits from /meta/set don't carry breakpoints yet, so this shows plain
 * counts. When the API adds `breakpoints` (e.g. [2, 4, 6]) to a trait, the
 * strip highlights active traits and shows progress to the next tier with
 * no further changes.
 */
export function TraitStrip({ keys }: { keys: string[] }) {
  const roster = useRoster()

  const counts = useMemo<Count[]>(() => {
    const m = new Map<string, Count>()
    for (const key of new Set(keys)) {
      for (const ref of roster.unit(key)?.traits ?? []) {
        const trait = roster.trait(ref)
        const id = trait?.id ?? ref
        const c = m.get(id) ?? { ref, trait, name: trait?.name ?? ref, count: 0, active: 0 }
        c.count++
        m.set(id, c)
      }
    }
    for (const c of m.values()) {
      const bps = (c.trait?.breakpoints ?? []).slice().sort((a, b) => a - b)
      c.active = bps.filter((b) => b <= c.count).length
      c.next = bps.find((b) => b > c.count)
    }
    return [...m.values()].sort((a, b) => b.active - a.active || b.count - a.count || a.name.localeCompare(b.name))
  }, [keys, roster])

  if (!keys.length) return null

  return (
    <div className="mt-4 border-t border-line pt-3">
      <h3 className="mb-2 text-xs font-medium text-muted">Traits</h3>
      {!counts.length ? (
        <p className="text-xs text-muted">Trait data for this set isn’t available yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {counts.map((c) => {
            const hasBps = !!c.trait?.breakpoints?.length
            const on = !hasBps || c.active > 0
            return (
              <li
                key={c.trait?.id ?? c.ref}
                title={hasBps ? `${c.name}: ${c.count}${c.next ? ` / ${c.next}` : ''}` : `${c.name}: ${c.count}`}
                className={cn(
                  'flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2.5 text-xs transition-colors fade-in',
                  on ? 'bg-surface text-fg' : 'bg-transparent text-muted ring-1 ring-line',
                  hasBps && c.active > 0 && 'bg-accent-soft text-accent ring-1 ring-accent/30',
                )}
              >
                <Tile name={c.name} icon={c.trait?.icon ?? ''} size={20} round />
                <span className="max-w-[9rem] truncate">{c.name}</span>
                <span className="font-semibold tabular">
                  {c.count}
                  {hasBps && c.next ? <span className="font-normal text-muted">/{c.next}</span> : null}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
