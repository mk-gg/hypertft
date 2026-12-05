import { useRef, useState, type HTMLAttributes } from 'react'
import { cn, iconUrl, initials } from '@/lib/utils'
import { useRoster } from '@/lib/roster'
import type { SetUnit } from '@/lib/types'
import { useUnitCard } from './UnitCard'

type TileProps = Omit<HTMLAttributes<HTMLSpanElement>, 'color'> & {
  name: string
  icon: string
  color?: string
  size?: number
  className?: string
  round?: boolean
}

/**
 * Square icon with a quiet fallback: while CDragon lags a new set many
 * icons are empty (or 404), so we show initials on a tinted tile instead.
 */
export function Tile({ name, icon, color, size = 40, className, round, style, ...rest }: TileProps) {
  const [broken, setBroken] = useState(false)
  const src = broken ? null : iconUrl(icon, size)
  const ring = color ?? 'var(--line)'
  return (
    <span
      title={name}
      {...rest}
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden',
        round ? 'rounded-full' : 'rounded-lg',
        className,
      )}
      style={{
        width: size,
        height: size,
        boxShadow: `inset 0 0 0 2px ${ring}`,
        background: src ? 'var(--surface-2)' : `color-mix(in oklch, ${ring} 22%, var(--surface))`,
        ...style,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          loading="lazy"
          onError={() => setBroken(true)}
          className="h-full w-full object-cover p-[2px]"
          style={{ borderRadius: 'inherit' }}
        />
      ) : (
        <span
          className="font-semibold tracking-tight"
          style={{ fontSize: Math.max(9, size * 0.32), color: `color-mix(in oklch, ${ring} 75%, var(--fg))` }}
        >
          {initials(name)}
        </span>
      )}
    </span>
  )
}

/**
 * Unit tile looked up from any reference (key, id, or display name).
 * Hovering opens the unit card; on touch, press and hold opens it (unless
 * `hold` is off because the parent handles holds itself, e.g. for dragging).
 */
export function UnitIcon({ refName, unit, size, className, hold = true }: { refName?: string; unit?: SetUnit; size?: number; className?: string; hold?: boolean }) {
  const r = useRoster()
  const card = useUnitCard()
  const u = unit ?? (refName ? r.unit(refName) : undefined)
  const name = u?.name ?? refName ?? '?'
  const ref = u?.key ?? refName ?? name
  const press = useRef<{ t: number; x: number; y: number } | null>(null)

  const cancel = () => { if (press.current) window.clearTimeout(press.current.t); press.current = null }
  return (
    <Tile
      name={name}
      icon={u?.icon ?? ''}
      color={u ? r.colorFor(u.cost) : undefined}
      size={size}
      className={cn(hold && 'no-callout', className)}
      title={undefined}
      aria-label={name}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') card.hoverStart(ref, e.currentTarget) }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') card.hoverEnd() }}
      onPointerDown={(e) => {
        if (!hold || e.pointerType === 'mouse') return
        const el = e.currentTarget
        cancel()
        press.current = {
          x: e.clientX,
          y: e.clientY,
          t: window.setTimeout(() => {
            press.current = null
            navigator.vibrate?.(8)
            card.openTouch(ref, el)
            suppressNextClick()
          }, 400),
        }
      }}
      onPointerMove={(e) => { const p = press.current; if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) cancel() }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onContextMenu={(e) => { if (hold) e.preventDefault() }}
    />
  )
}

/** Swallow the click that a long-press would otherwise turn into (e.g. following a link). */
function suppressNextClick() {
  const stop = (e: Event) => { e.preventDefault(); e.stopPropagation() }
  window.addEventListener('click', stop, { capture: true, once: true })
  window.setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 600)
}

export function ItemIcon({ refName, size = 28 }: { refName: string; size?: number }) {
  const r = useRoster()
  const it = r.item(refName)
  const name = it?.name ?? prettyId(refName)
  return <Tile name={name} icon={it?.icon ?? ''} size={size} />
}

export function prettyId(id: string) {
  return id.replace(/^TFT\d*_?(Item_)?/i, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
}
