import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Search, X } from 'lucide-react'
import { getTopComps } from '@/lib/api'
import type { TopComp } from '@/lib/types'
import { usePatch } from '@/lib/patch'
import { useRoster } from '@/lib/roster'
import { useMedia } from '@/lib/useMedia'
import { avgToTier, cn, tierVar, type Tier } from '@/lib/utils'
import { UnitIcon } from '@/components/Icon'
import { PatchSelect } from '@/components/PatchSelect'
import { Card, Empty, Segmented, Skeleton } from '@/components/ui'

const TIERS: { tier: Tier; label: string }[] = [
  { tier: 'S', label: 'avg ≤ 4.25' },
  { tier: 'A', label: '4.25 – 4.50' },
  { tier: 'B', label: '4.50 – 4.75' },
  { tier: 'C', label: '4.75 – 5.00' },
  { tier: 'D', label: 'avg > 5.00' },
]

export function TierList() {
  const { patches, patch, setPatch } = usePatch()
  const roster = useRoster()
  const wide = useMedia('(min-width: 640px)')
  const [comps, setComps] = useState<TopComp[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [minN, setMinN] = useState(3)
  const [q, setQ] = useState('')

  useEffect(() => {
    if (!patch) return
    setComps(null)
    setError(null)
    getTopComps(patch, minN, 100)
      .then((r) => setComps(r.comps))
      .catch((e: Error) => { setError(e.message); setComps([]) })
  }, [patch, minN])

  const nameOf = (u: string) => roster.unit(u)?.name ?? u
  const needle = q.trim().toLowerCase()
  const matches = (u: string) => !!needle && nameOf(u).toLowerCase().includes(needle)

  const grouped = useMemo(() => {
    const list = (comps ?? []).filter((c) => !needle || c.units.some((u) => nameOf(u).toLowerCase().includes(needle)))
    return TIERS.map((t) => ({ ...t, comps: list.filter((c) => avgToTier(c.exact_avg) === t.tier) })).filter((g) => g.comps.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comps, needle, roster])
  const shown = grouped.reduce((n, g) => n + g.comps.length, 0)

  const builderLink = (c: TopComp) =>
    `/builder?units=${encodeURIComponent(c.units.map((u) => roster.unit(u)?.key ?? u).join(','))}${patch && patch !== patches?.latest ? `&patch=${patch}` : ''}`

  return (
    <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 fade-in">
      <div className="mb-5">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Tier list</h1>
        <p className="mt-1 text-sm text-muted">
          Team comps ranked by average placement (1st is best, 8th is worst)
          {patch ? <> on patch <span className="tabular">{patch}</span></> : null}. Tap a comp to open it in the builder.
        </p>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find comps with a champion"
            className="w-full rounded-xl bg-surface py-2 pl-9 pr-8 text-sm placeholder:text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          />
          {q && (
            <button onClick={() => setQ('')} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-fg">
              <X size={14} />
            </button>
          )}
        </label>
        <Segmented
          size="sm"
          value={minN}
          onChange={setMinN}
          options={[1, 3, 10, 25].map((n) => ({ value: n, label: `${n}+ games`, title: `Only comps with at least ${n} games` }))}
        />
        <PatchSelect patches={patches} value={patch} onChange={setPatch} />
      </div>

      {comps === null ? (
        <Card><Skeleton rows={6} /></Card>
      ) : error ? (
        <Card><Empty title="No stats for this patch yet" hint={error} /></Card>
      ) : !comps.length ? (
        <Card><Empty title="Not enough games yet" hint="Comps appear once they have enough ranked games. Try a lower games filter or check back later." /></Card>
      ) : !shown ? (
        <Card><Empty title={`No comps with “${q}”`} hint="Try another champion, or a lower games filter." /></Card>
      ) : (
        <div className="flex flex-col gap-4">
          {grouped.map((g) => (
            <Card key={g.tier} className="overflow-hidden">
              <div className="flex items-baseline gap-2 border-b border-line px-4 py-2.5 sm:px-5">
                <span className="text-lg font-bold leading-none" style={{ color: tierVar(g.tier) }}>{g.tier}</span>
                <span className="text-xs text-muted tabular">{g.label}</span>
                <span className="ml-auto text-xs text-muted tabular">{g.comps.length} {g.comps.length === 1 ? 'comp' : 'comps'}</span>
              </div>
              <ul>
                {g.comps.map((c) => (
                  <li key={c.units.join('|')} className="border-b border-line/60 last:border-b-0">
                    <Link
                      to={builderLink(c)}
                      className="group flex items-center gap-3 px-3 py-3 transition-colors hover:bg-surface focus-visible:bg-surface focus-visible:outline-none sm:gap-4 sm:px-5"
                    >
                      <div className="flex min-w-0 flex-1 flex-wrap gap-x-1 gap-y-1.5 sm:gap-x-1.5">
                        {c.units.map((u) => (
                          <span key={u} className="flex w-9 flex-col items-center gap-0.5 sm:w-11">
                            <span className={cn('rounded-lg transition-shadow', matches(u) && 'ring-2 ring-accent ring-offset-2 ring-offset-bg')}>
                              <UnitIcon refName={u} size={wide ? 40 : 34} className="block" />
                            </span>
                            <span className={cn('hidden w-full truncate text-center text-[10px] leading-tight sm:block', matches(u) ? 'font-medium text-fg' : 'text-muted')}>
                              {nameOf(u)}
                            </span>
                          </span>
                        ))}
                      </div>
                      <div className="w-[4.5rem] shrink-0 text-right">
                        <div className="text-base font-semibold tabular" style={{ color: tierVar(g.tier) }}>{c.exact_avg.toFixed(2)}</div>
                        <PlacementBar avg={c.exact_avg} />
                        <div className="mt-0.5 text-[11px] text-muted tabular">{c.exact_n} games</div>
                      </div>
                      <ArrowRight size={16} className="hidden shrink-0 text-muted opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100 sm:block" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </main>
  )
}

/** Where the average sits between 1st and 8th place. */
function PlacementBar({ avg }: { avg: number }) {
  const pct = Math.min(100, Math.max(0, ((avg - 1) / 7) * 100))
  return (
    <div className="relative ml-auto mt-1 h-1 w-14 rounded-full bg-surface-2" title={`Average placement ${avg.toFixed(2)} of 8`}>
      <span className="absolute top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg/70" style={{ left: `${pct}%` }} />
    </div>
  )
}
