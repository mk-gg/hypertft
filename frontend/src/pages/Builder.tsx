import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type SetStateAction } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Eraser, Search, Undo2, X } from 'lucide-react'
import { postSuggest } from '@/lib/api'
import type { SetUnit, Suggest } from '@/lib/types'
import { usePatch } from '@/lib/patch'
import { useRoster } from '@/lib/roster'
import { cn, deltaClass, fmtDelta } from '@/lib/utils'
import { ItemIcon, prettyId, Tile, UnitIcon } from '@/components/Icon'
import { PatchSelect } from '@/components/PatchSelect'
import { Card, Empty, Segmented, Skeleton } from '@/components/ui'
import { TraitStrip } from '@/components/TraitStrip'

const ROWS = 4
const COLS = 7
const SLOTS = ROWS * COLS

type Board = (string | null)[] // unit keys by hex index

export function Builder() {
  const roster = useRoster()
  const { patches, patch, setPatch } = usePatch()
  const [params] = useSearchParams()
  const { board, setBoard, reset, undo, canUndo } = useBoardHistory()
  const [seeded, setSeeded] = useState(false)

  // Seed from ?units=key,key once the roster is known.
  useEffect(() => {
    if (seeded || !roster.data) return
    const keys = (params.get('units') ?? '').split(',').map((k) => roster.unit(k)?.key).filter(Boolean) as string[]
    if (keys.length) reset(spread(keys))
    setSeeded(true)
  }, [roster, params, seeded])

  const keys = useMemo(() => board.filter(Boolean) as string[], [board])

  const place = (key: string, at?: number) =>
    setBoard((b) => {
      const next = [...b]
      const target = at ?? next.indexOf(null)
      if (target < 0) return b
      next[target] = key
      return next
    })
  const remove = (i: number) => setBoard((b) => b.map((k, j) => (j === i ? null : k)))
  const move = (from: number, to: number) =>
    setBoard((b) => {
      const next = [...b]
      ;[next[from], next[to]] = [next[to], next[from]]
      return next
    })
  const swapIn = (outRef: string, inRef: string) => {
    const out = roster.unit(outRef)?.key
    const inn = roster.unit(inRef)?.key
    if (!inn) return
    setBoard((b) => {
      const i = out ? b.indexOf(out) : -1
      const next = [...b]
      const target = i >= 0 ? i : next.indexOf(null)
      if (target >= 0) next[target] = inn
      return next
    })
  }
  const loadComp = (refs: string[]) =>
    setBoard(spread(refs.map((r) => roster.unit(r)?.key).filter(Boolean) as string[]))

  return (
    <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 fade-in">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Team builder</h1>
          <p className="mt-1 text-sm text-muted">Pick champions to see how the board performs and what to change.</p>
        </div>
        <PatchSelect patches={patches} value={patch} onChange={setPatch} />
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <BoardView
            board={board}
            onRemove={remove}
            onMove={move}
            onDropUnit={place}
            onClear={() => setBoard(Array(SLOTS).fill(null))}
            onUndo={undo}
            canUndo={canUndo}
          />
          <Picker active={keys} full={keys.length >= SLOTS} onPick={(u) => (keys.includes(u.key) ? setBoard((b) => b.map((k) => (k === u.key ? null : k))) : place(u.key))} />
        </div>
        <Panels units={keys} patch={patch} onAdd={(r) => { const k = roster.unit(r)?.key; if (k) place(k) }} onSwap={swapIn} onLoad={loadComp} />
      </div>
    </main>
  )
}

/** Board state with an undo stack, so removals, clears and loads are safe to try. */
function useBoardHistory() {
  const [board, setRaw] = useState<Board>(() => Array(SLOTS).fill(null))
  const past = useRef<Board[]>([])
  const [depth, setDepth] = useState(0)

  const setBoard = useCallback((next: SetStateAction<Board>) => {
    setRaw((prev) => {
      const value = typeof next === 'function' ? next(prev) : next
      if (value === prev || value.every((k, i) => k === prev[i])) return prev
      past.current = [...past.current.slice(-49), prev]
      setDepth(past.current.length)
      return value
    })
  }, [])
  const undo = useCallback(() => {
    const prev = past.current.pop()
    setDepth(past.current.length)
    if (prev) setRaw(prev)
  }, [])
  const reset = useCallback((b: Board) => { past.current = []; setDepth(0); setRaw(b) }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select')
      if (!typing && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        undo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo])

  return { board, setBoard, reset, undo, canUndo: depth > 0 }
}

function spread(keys: string[]): Board {
  const b: Board = Array(SLOTS).fill(null)
  // Fill from the back row forward, centred — reads like a real board.
  const order = Array.from({ length: SLOTS }, (_, i) => i).sort(
    (a, z) => Math.floor(z / COLS) - Math.floor(a / COLS) || Math.abs((a % COLS) - 3) - Math.abs((z % COLS) - 3),
  )
  keys.slice(0, SLOTS).forEach((k, i) => (b[order[i]] = k))
  return b
}

/* ── Board ────────────────────────────────────────────────────────────── */

function BoardView({ board, onRemove, onMove, onDropUnit, onClear, onUndo, canUndo }: {
  board: Board
  onRemove: (i: number) => void
  onMove: (from: number, to: number) => void
  onDropUnit: (key: string, at: number) => void
  onClear: () => void
  onUndo: () => void
  canUndo: boolean
}) {
  const roster = useRoster()
  const [over, setOver] = useState<number | null>(null)
  const count = board.filter(Boolean).length

  const drop = (i: number) => (e: DragEvent) => {
    e.preventDefault()
    setOver(null)
    const from = e.dataTransfer.getData('hex')
    const key = e.dataTransfer.getData('unit')
    if (from) onMove(Number(from), i)
    else if (key) onDropUnit(key, i)
  }

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-medium">Board <span className="ml-1 text-muted tabular">{count}</span></h2>
        <div className="flex items-center gap-1">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted transition-colors hover:bg-surface hover:text-fg disabled:pointer-events-none disabled:opacity-40"
        >
          <Undo2 size={13} /> Undo
        </button>
        <button
          onClick={onClear}
          disabled={!count}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-muted transition-colors hover:bg-surface hover:text-fg disabled:pointer-events-none disabled:opacity-40"
        >
          <Eraser size={13} /> Clear
        </button>
        </div>
      </div>
      <div className="mx-auto w-full max-w-[560px]">
        {Array.from({ length: ROWS }).map((_, r) => (
          <div key={r} className={cn('-mt-[2.2%] grid grid-cols-7 gap-[1.6%] first:mt-0', r % 2 && 'translate-x-[7.1%]')} style={{ width: '93%' }}>
            {Array.from({ length: COLS }).map((_, c) => {
              const i = r * COLS + c
              const key = board[i]
              const u = key ? roster.unit(key) : undefined
              return (
                <div
                  key={c}
                  onDragOver={(e) => { e.preventDefault(); setOver(i) }}
                  onDragLeave={() => setOver((o) => (o === i ? null : o))}
                  onDrop={drop(i)}
                  className="relative aspect-[0.88] w-full"
                >
                  <div
                    className={cn(
                      'absolute inset-0 transition-colors duration-150',
                      over === i ? 'bg-accent-soft' : key ? 'bg-transparent' : 'bg-surface',
                    )}
                    style={{ clipPath: HEX }}
                  />
                  {key && (
                    <button
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('hex', String(i))}
                      onClick={() => onRemove(i)}
                      title={`${u?.name ?? key} — click to remove, drag to move`}
                      aria-label={`Remove ${u?.name ?? key}`}
                      className="group/hex absolute inset-0 grid place-items-center transition-transform duration-150 hover:scale-[1.04] active:scale-95 fade-in"
                      style={{ clipPath: HEX, background: u ? roster.colorFor(u.cost) : 'var(--line)' }}
                    >
                      <span className="absolute inset-[3px] grid place-items-center overflow-hidden bg-surface" style={{ clipPath: HEX }}>
                        <HexFace unit={u} name={u?.name ?? key} />
                        <span className="absolute inset-0 grid place-items-center bg-black/45 text-white opacity-0 transition-opacity duration-150 group-hover/hex:opacity-100">
                          <X size={18} strokeWidth={2.5} />
                        </span>
                      </span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {!count ? (
        <p className="mt-3 text-center text-xs text-muted">Tap or drag champions from below onto the board.</p>
      ) : count === SLOTS ? (
        <p className="mt-3 text-center text-xs text-muted">The board is full. Remove a champion to add another.</p>
      ) : null}
      <TraitStrip keys={board.filter(Boolean) as string[]} />
    </Card>
  )
}

const HEX = 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)'

function HexFace({ unit, name }: { unit?: SetUnit; name: string }) {
  const roster = useRoster()
  return (
    <span className="flex h-full w-full items-center justify-center [&>span]:!h-full [&>span]:!w-full [&>span]:!rounded-none [&>span]:!shadow-none">
      <Tile name={name} icon={unit?.icon ?? ''} color={unit ? roster.colorFor(unit.cost) : undefined} size={64} />
    </span>
  )
}

/* ── Champion picker ──────────────────────────────────────────────────── */

function Picker({ active, full, onPick }: { active: string[]; full: boolean; onPick: (u: SetUnit) => void }) {
  const roster = useRoster()
  const [q, setQ] = useState('')
  const [cost, setCost] = useState<number | 'all'>('all')
  const units = roster.data?.units ?? []

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return units
      .filter((u) => cost === 'all' || u.cost === cost)
      .filter((u) => !needle || u.name.toLowerCase().includes(needle) || u.traits.some((t) => (roster.trait(t)?.name ?? t).toLowerCase().includes(needle)))
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name))
  }, [units, q, cost, roster])

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[180px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search champions or traits"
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
          value={cost}
          onChange={setCost}
          className="max-w-full overflow-x-auto scroll-thin"
          options={[
            { value: 'all' as const, label: 'All' },
            ...roster.costs.map((c) => ({
              value: c,
              title: `${c}-cost`,
              label: (
                <span className="inline-flex items-center gap-1.5 tabular">
                  <span className="h-2 w-2 rounded-full" style={{ background: roster.colorFor(c) }} />
                  {c}
                </span>
              ),
            })),
          ]}
        />
      </div>
      {!roster.data ? (
        <Skeleton rows={2} h={64} />
      ) : !shown.length ? (
        <Empty title="No champions match" />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-x-2 gap-y-3">
          {shown.map((u) => {
            const on = active.includes(u.key)
            return (
              <button
                key={u.key}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('unit', u.key)}
                onClick={() => onPick(u)}
                aria-pressed={on}
                disabled={full && !on}
                className={cn('group flex flex-col disabled:opacity-40 disabled:pointer-events-none items-center gap-1 rounded-xl p-1 transition-all duration-150 hover:bg-surface active:scale-95', on && 'bg-accent-soft')}
              >
                <UnitIcon unit={u} size={48} className="transition-transform group-hover:-translate-y-0.5" />
                <span className="w-full truncate text-center text-[11px] leading-tight text-muted group-hover:text-fg">{u.name}</span>
              </button>
            )
          })}
        </div>
      )}
    </Card>
  )
}

/* ── Recommendation panels ────────────────────────────────────────────── */

type Tab = 'comps' | 'add' | 'swap' | 'items'

function Panels({ units, patch, onAdd, onSwap, onLoad }: {
  units: string[]
  patch: string
  onAdd: (ref: string) => void
  onSwap: (out: string, inn: string) => void
  onLoad: (refs: string[]) => void
}) {
  const [tab, setTab] = useState<Tab>('comps')
  const [res, setRes] = useState<Suggest | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sig = units.slice().sort().join(',')

  useEffect(() => {
    if (!units.length) { setRes(null); setError(null); return }
    const t = setTimeout(() => {
      setLoading(true)
      postSuggest(units, patch || undefined, 8)
        .then((r) => { setRes(r); setError(null) })
        .catch((e: Error) => setError(e.message))
        .finally(() => setLoading(false))
    }, 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, patch])

  return (
    <Card className="flex flex-col self-start overflow-hidden lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)]">
      <div className="border-b border-line p-3">
        <Segmented
          size="sm"
          value={tab}
          onChange={setTab}
          className="flex w-full [&>button]:flex-1"
          options={[
            { value: 'comps', label: 'Comps' },
            { value: 'add', label: 'Add' },
            { value: 'swap', label: 'Swap' },
            { value: 'items', label: 'Items' },
          ]}
        />
        {res && res.superset_avg != null && (
          <p className="mt-3 px-1 text-xs text-muted">
            Boards containing these units average <span className="font-semibold text-fg tabular">{res.superset_avg.toFixed(2)}</span>
            <span className="tabular"> · {res.superset_n} games</span>
          </p>
        )}
      </div>
      <div className={cn('min-h-[240px] overflow-y-auto scroll-thin transition-opacity', loading && res && 'opacity-60')}>
        {!units.length ? (
          <Empty title="Your board is empty" hint="Add a few champions and suggestions will show up here." />
        ) : error ? (
          <Empty title="Couldn’t load suggestions" hint={error} />
        ) : !res ? (
          <Skeleton rows={4} />
        ) : tab === 'comps' ? (
          <CompsList res={res} onLoad={onLoad} />
        ) : tab === 'add' ? (
          <List
            empty="No additions found for this board."
            rows={res.additions.map((a) => ({
              key: a.unit,
              left: <UnitRow refName={a.unit} />,
              avg: a.avg, delta: a.delta, n: a.n,
              onClick: () => onAdd(a.unit),
            }))}
          />
        ) : tab === 'swap' ? (
          <List
            empty="No swaps found for this board."
            rows={res.mutations.map((m) => ({
              key: m.unit_out + m.unit_in,
              left: (
                <span className="flex items-center gap-2">
                  <UnitIcon refName={m.unit_out} size={30} className="opacity-60" />
                  <span className="text-muted">→</span>
                  <UnitRow refName={m.unit_in} />
                </span>
              ),
              avg: m.avg, delta: m.delta, n: m.n,
              onClick: () => onSwap(m.unit_out, m.unit_in),
            }))}
          />
        ) : (
          <ItemsList res={res} />
        )}
      </div>
    </Card>
  )
}

function UnitRow({ refName }: { refName: string }) {
  const r = useRoster()
  return (
    <span className="flex min-w-0 items-center gap-2">
      <UnitIcon refName={refName} size={30} />
      <span className="truncate text-sm">{r.unit(refName)?.name ?? refName}</span>
    </span>
  )
}

function Stat({ avg, delta, n }: { avg: number; delta: number; n: number }) {
  return (
    <span className="shrink-0 text-right">
      <span className={cn('block text-sm font-semibold tabular', deltaClass(delta))}>{fmtDelta(delta)}</span>
      <span className="block text-[11px] text-muted tabular">{avg.toFixed(2)} · {n}</span>
    </span>
  )
}

function List({ rows, empty }: { rows: { key: string; left: React.ReactNode; avg: number; delta: number; n: number; onClick: () => void }[]; empty: string }) {
  if (!rows.length) return <Empty title={empty} />
  return (
    <ul className="p-2">
      {rows.map((r) => (
        <li key={r.key}>
          <button onClick={r.onClick} className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-surface fade-in">
            {r.left}
            <Stat avg={r.avg} delta={r.delta} n={r.n} />
          </button>
        </li>
      ))}
    </ul>
  )
}

function CompsList({ res, onLoad }: { res: Suggest; onLoad: (refs: string[]) => void }) {
  if (!res.suggested_comps.length) return <Empty title="No similar comps yet" hint="Try a different combination or an earlier patch." />
  return (
    <ul className="flex flex-col gap-1 p-2">
      {res.suggested_comps.map((c, i) => {
        const missing = new Set(c.missing)
        return (
          <li key={i}>
            <button onClick={() => onLoad(c.units)} title="Load onto board" className="w-full rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-surface fade-in">
              <div className="mb-2 flex items-baseline justify-between text-xs">
                <span className="text-muted">{Math.round(c.similarity * 100)}% match</span>
                <span className="tabular"><span className="font-semibold">{c.exact_avg.toFixed(2)}</span><span className="text-muted"> · {c.exact_n}</span></span>
              </div>
              <div className="flex flex-wrap gap-1">
                {c.units.map((u) => (
                  <span key={u} className={cn(missing.has(u) && 'opacity-45')}>
                    <UnitIcon refName={u} size={30} />
                  </span>
                ))}
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function ItemsList({ res }: { res: Suggest }) {
  const roster = useRoster()
  const [mode, setMode] = useState<'exact' | 'super'>('exact')
  const data = (mode === 'exact' ? res.exact_items : res.super_items).filter((u) => u.items.length)
  return (
    <div className="p-3">
      <Segmented size="sm" value={mode} onChange={setMode} options={[{ value: 'exact', label: 'Exact' }, { value: 'super', label: 'Superset' }]} />
      {!data.length ? (
        <Empty title="No item data yet" hint="Item stats need more games for this board." />
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          {data.map((u) => (
            <div key={u.unit} className="fade-in">
              <div className="mb-1.5 flex items-center gap-2">
                <UnitIcon refName={u.unit} size={24} />
                <span className="text-xs font-medium">{roster.unit(u.unit)?.name ?? u.unit}</span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-1 scroll-thin">
                {u.items.slice(0, 8).map((it) => (
                  <div key={it.item} title={`${roster.item(it.item)?.name ?? prettyId(it.item)} · avg ${it.avg.toFixed(2)} · ${it.n} games`} className="flex w-14 shrink-0 flex-col items-center gap-1 rounded-lg p-1 hover:bg-surface">
                    <ItemIcon refName={it.item} size={30} />
                    <span className={cn('text-[11px] font-medium tabular', deltaClass(it.delta))}>{fmtDelta(it.delta)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
