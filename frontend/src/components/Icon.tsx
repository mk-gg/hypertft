import { useState } from 'react'
import { cn, iconUrl, initials } from '@/lib/utils'
import { useRoster } from '@/lib/roster'
import type { SetUnit } from '@/lib/types'

type TileProps = {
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
export function Tile({ name, icon, color, size = 40, className, round }: TileProps) {
  const [broken, setBroken] = useState(false)
  const src = broken ? null : iconUrl(icon, size)
  const ring = color ?? 'var(--line)'
  return (
    <span
      title={name}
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

/** Unit tile looked up from any reference (key, id, or display name). */
export function UnitIcon({ refName, unit, size, className }: { refName?: string; unit?: SetUnit; size?: number; className?: string }) {
  const r = useRoster()
  const u = unit ?? (refName ? r.unit(refName) : undefined)
  const name = u?.name ?? refName ?? '?'
  return <Tile name={name} icon={u?.icon ?? ''} color={u ? r.colorFor(u.cost) : undefined} size={size} className={className} />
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
