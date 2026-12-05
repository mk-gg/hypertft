import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { getTopComps } from '@/lib/api'
import type { TopComp } from '@/lib/types'
import { usePatch } from '@/lib/patch'
import { useRoster } from '@/lib/roster'
import { avgToTier, tierVar, type Tier } from '@/lib/utils'
import { UnitIcon } from '@/components/Icon'
import { PatchSelect } from '@/components/PatchSelect'
import { Card, Empty, Segmented, Skeleton } from '@/components/ui'

const TIERS: Tier[] = ['S', 'A', 'B', 'C', 'D']

export function TierList() {
  const { patches, patch, setPatch } = usePatch()
  const roster = useRoster()
  const [comps, setComps] = useState<TopComp[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [minN, setMinN] = useState(3)

  useEffect(() => {
    if (!patch) return
    setComps(null)
    setError(null)
    getTopComps(patch, minN, 100)
      .then((r) => setComps(r.comps))
      .catch((e: Error) => { setError(e.message); setComps([]) })
  }, [patch, minN])

  const grouped = useMemo(() => {
    const g = new Map<Tier, TopComp[]>()
    for (const c of comps ?? []) {
      const t = avgToTier(c.exact_avg)
      g.set(t, [...(g.get(t) ?? []), c])
    }
    return TIERS.filter((t) => g.has(t)).map((t) => [t, g.get(t)!] as const)
  }, [comps])

  const keysFor = (c: TopComp) => c.units.map((u) => roster.unit(u)?.key ?? u).join(',')

  return (
    <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 fade-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Tier list</h1>
          <p className="mt-1 text-sm text-muted">
            Team comps ranked by average placement{patch ? <> on patch <span className="tabular">{patch}</span></> : null}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            value={minN}
            onChange={setMinN}
            options={[1, 3, 10, 25].map((n) => ({ value: n, label: `${n}+`, title: `At least ${n} games` }))}
          />
          <PatchSelect patches={patches} value={patch} onChange={setPatch} />
        </div>
      </div>

      <Card className="overflow-hidden">
        {comps === null ? (
          <Skeleton rows={6} />
        ) : error ? (
          <Empty title="No stats for this patch yet" hint={error} />
        ) : !comps.length ? (
          <Empty title="Not enough games yet" hint="Comps appear once they have enough ranked games. Try a lower sample filter or check back later." />
        ) : (
          grouped.map(([tier, list]) => (
            <div key={tier} className="border-b border-line last:border-b-0">
              {list.map((c, i) => (
                <div key={i} className="group flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-surface sm:gap-4 sm:px-5">
                  <span
                    className="w-6 shrink-0 text-center text-lg font-bold"
                    style={{ color: tierVar(tier), visibility: i === 0 ? 'visible' : 'hidden' }}
                  >
                    {tier}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap gap-1">
                    {c.units.map((u) => (
                      <UnitIcon key={u} refName={u} size={36} />
                    ))}
                  </div>
                  <div className="w-16 shrink-0 text-right">
                    <div className="text-sm font-semibold tabular">{c.exact_avg.toFixed(2)}</div>
                    <div className="text-[11px] text-muted tabular">{c.exact_n} games</div>
                  </div>
                  <Link
                    to={`/builder?units=${encodeURIComponent(keysFor(c))}`}
                    title="Open in builder"
                    className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-muted opacity-0 transition-all hover:bg-surface-2 hover:text-fg group-hover:opacity-100 sm:grid"
                  >
                    <ArrowRight size={16} />
                  </Link>
                </div>
              ))}
            </div>
          ))
        )}
      </Card>
    </main>
  )
}
