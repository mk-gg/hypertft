import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Lock, X } from 'lucide-react'
import { useRoster } from '@/lib/roster'
import type { ItemStat, SetUnit } from '@/lib/types'
import { cn, deltaClass, fmtDelta, iconUrl, initials, norm } from '@/lib/utils'
import { ItemIcon, prettyId, Tile } from './Icon'

/* ── Controller ───────────────────────────────────────────────────────── */

type Anchor = { ref: string; rect: DOMRect; mode: 'hover' | 'touch' }

type CardApi = {
  /** Mouse hover: open after a short delay, close when the pointer leaves. */
  hoverStart: (ref: string, el: Element) => void
  hoverEnd: () => void
  /** Touch press-and-hold: open until dismissed. */
  openTouch: (ref: string, el: Element) => void
  close: () => void
  /** Item stats per unit, published by whichever page has them (the builder). */
  setItemStats: (stats: Map<string, ItemStat[]> | null) => void
}

const Ctx = createContext<CardApi | null>(null)
const HOVER_DELAY = 350

export function UnitCardProvider({ children }: { children: ReactNode }) {
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const [items, setItems] = useState<Map<string, ItemStat[]> | null>(null)
  const timer = useRef<number>(undefined)
  const overCard = useRef(false)

  const close = useCallback(() => { window.clearTimeout(timer.current); setAnchor(null) }, [])
  const api = useMemo<CardApi>(() => ({
    hoverStart: (ref, el) => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setAnchor({ ref, rect: el.getBoundingClientRect(), mode: 'hover' }), HOVER_DELAY)
    },
    hoverEnd: () => {
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => { if (!overCard.current) setAnchor((a) => (a?.mode === 'hover' ? null : a)) }, 120)
    },
    openTouch: (ref, el) => { window.clearTimeout(timer.current); setAnchor({ ref, rect: el.getBoundingClientRect(), mode: 'touch' }) },
    close,
    setItemStats: (m) => setItems(m),
  }), [close])

  // Anything that moves the page under a hover card makes it stale.
  useEffect(() => {
    if (!anchor) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    const onScroll = () => { if (anchor.mode === 'hover') close() }
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, { capture: true }) }
  }, [anchor, close])

  return (
    <Ctx.Provider value={api}>
      {children}
      {anchor && createPortal(
        <Floating
          anchor={anchor}
          items={items}
          onClose={close}
          onEnter={() => { overCard.current = true; window.clearTimeout(timer.current) }}
          onLeave={() => { overCard.current = false; api.hoverEnd() }}
        />,
        document.body,
      )}
    </Ctx.Provider>
  )
}

export function useUnitCard() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useUnitCard outside UnitCardProvider')
  return v
}

/* ── Positioning ──────────────────────────────────────────────────────── */

const CARD_W = 300
const GAP = 10

function Floating({ anchor, items, onClose, onEnter, onLeave }: {
  anchor: Anchor
  items: Map<string, ItemStat[]> | null
  onClose: () => void
  onEnter: () => void
  onLeave: () => void
}) {
  const roster = useRoster()
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const unit = roster.unit(anchor.ref)
  const touch = anchor.mode === 'touch'

  useLayoutEffect(() => {
    if (touch || !ref.current) return
    const h = ref.current.offsetHeight
    const r = anchor.rect
    const vw = window.innerWidth
    const vh = window.innerHeight
    // Prefer the right of the anchor, then the left, then below.
    let left = r.right + GAP
    if (left + CARD_W > vw - 8) left = r.left - GAP - CARD_W
    if (left < 8) left = Math.min(Math.max(8, r.left + r.width / 2 - CARD_W / 2), vw - CARD_W - 8)
    let top = r.top + r.height / 2 - h / 2
    top = Math.min(Math.max(64, top), vh - h - 8)
    setPos({ left, top })
  }, [anchor, touch])

  const stats = unit && items ? findStats(items, unit) : undefined

  if (touch) {
    return (
      <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/35 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] fade-in sm:items-center" onClick={onClose}>
        <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm">
          <CardBody unitRef={anchor.ref} unit={unit} stats={stats} onClose={onClose} />
        </div>
      </div>
    )
  }
  return (
    <div
      ref={ref}
      role="tooltip"
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      className="fixed z-[60] fade-in"
      style={{ width: CARD_W, left: pos?.left ?? -9999, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      <CardBody unitRef={anchor.ref} unit={unit} stats={stats} />
    </div>
  )
}

function findStats(items: Map<string, ItemStat[]>, unit: SetUnit) {
  for (const k of [unit.key, unit.name, unit.id]) {
    const s = items.get(norm(k))
    if (s) return s
  }
  return undefined
}

/* ── Card ─────────────────────────────────────────────────────────────── */

/** CDragon ability text carries markup like <magicDamage>; show plain text. */
function plain(desc: string) {
  return desc.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim()
}

function CardBody({ unitRef, unit, stats, onClose }: { unitRef: string; unit?: SetUnit; stats?: ItemStat[]; onClose?: () => void }) {
  const roster = useRoster()
  const name = unit?.name ?? unitRef
  const color = unit ? roster.colorFor(unit.cost) : 'var(--line)'
  const art = unit?.splash ? iconUrl(unit.splash, 300) : null
  const [artBroken, setArtBroken] = useState(false)
  const ab = unit?.ability
  const traits = unit?.traits ?? []
  const missing = !ab && !unit?.role && !traits.length

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-bg text-fg shadow-2xl" style={{ boxShadow: `0 0 0 1px color-mix(in oklch, ${color} 35%, transparent), 0 20px 50px rgba(0,0,0,.25)` }}>
      {/* Header */}
      <div className="relative h-28 overflow-hidden" style={{ background: `linear-gradient(135deg, color-mix(in oklch, ${color} 40%, var(--surface)), var(--surface))` }}>
        {art && !artBroken ? (
          <img src={art} alt="" onError={() => setArtBroken(true)} className="absolute inset-0 h-full w-full object-cover object-top" />
        ) : (
          <span className="absolute -right-2 -top-4 select-none text-[96px] font-black leading-none opacity-15" style={{ color }}>{initials(name)}</span>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-3">
          <Tile name={name} icon={unit?.icon ?? ''} color={color} size={44} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold leading-tight">{name}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted">
              {unit && (
                <span className="inline-flex items-center gap-1 font-semibold tabular" style={{ color }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                  {unit.cost}
                </span>
              )}
              {unit?.role && <span className="truncate">{unit.role}</span>}
            </p>
          </div>
          {onClose && (
            <button onClick={onClose} aria-label="Close" className="grid h-7 w-7 place-items-center rounded-lg bg-bg/70 text-muted hover:text-fg">
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 p-3 pt-2">
        {traits.length > 0 && (
          <ul className="flex flex-col gap-1.5">
            {traits.map((t) => {
              const tr = roster.trait(t)
              return (
                <li key={t} className="flex items-center gap-2 text-sm">
                  <Tile name={tr?.name ?? t} icon={tr?.icon ?? ''} size={20} round />
                  {tr?.name ?? t}
                </li>
              )
            })}
          </ul>
        )}

        {ab && (
          <div>
            <div className="mb-1.5 flex items-center gap-2.5">
              <Tile name={ab.name} icon={ab.icon ?? ''} size={34} />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{ab.name}</div>
                {ab.mana != null && (
                  <div className="text-xs text-accent tabular">{ab.initial_mana != null ? `${ab.initial_mana} / ` : ''}{ab.mana} mana</div>
                )}
              </div>
            </div>
            <p className="whitespace-pre-line text-xs leading-relaxed text-muted">{plain(ab.desc)}</p>
          </div>
        )}

        {unit?.unlock && (
          <div className="rounded-xl bg-surface px-3 py-2">
            <div className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold"><Lock size={12} /> Unlock condition</div>
            <p className="text-xs leading-relaxed text-muted">{unit.unlock}</p>
          </div>
        )}

        {missing && (
          <p className="text-xs leading-relaxed text-muted">Traits and ability details for this set aren’t available yet.</p>
        )}

        {stats && stats.length > 0 && (
          <div>
            <h4 className="mb-1.5 text-xs font-medium text-muted">Best items on this board</h4>
            <div className="flex gap-1.5">
              {stats.slice(0, 5).map((s) => (
                <div key={s.item} title={`${roster.item(s.item)?.name ?? prettyId(s.item)} · avg ${s.avg.toFixed(2)} · ${s.n} games`} className="flex w-12 flex-col items-center gap-0.5">
                  <ItemIcon refName={s.item} size={30} />
                  <span className={cn('text-[11px] font-medium tabular', deltaClass(s.delta))}>{fmtDelta(s.delta)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
