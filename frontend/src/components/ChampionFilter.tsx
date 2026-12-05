import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Search, X } from 'lucide-react'
import type { SetUnit } from '@/lib/types'
import { useRoster } from '@/lib/roster'
import { cn, norm } from '@/lib/utils'
import { UnitIcon } from '@/components/Icon'

/**
 * Search box that collects champions as icon chips. Typing shows matches;
 * Enter or click adds one, Backspace on an empty box removes the last.
 */
export function ChampionFilter({ value, onChange, placeholder = 'Search champions' }: {
  value: string[]
  onChange: (keys: string[]) => void
  placeholder?: string
}) {
  const roster = useRoster()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  const chosen = value.map((k) => roster.unit(k)).filter((u): u is SetUnit => !!u)
  const needle = norm(q)
  const options = useMemo(() => {
    if (!needle) return []
    const units = roster.data?.units ?? []
    return units
      .filter((u) => !value.includes(u.key) && norm(u.name).includes(needle))
      .sort((a, b) => Number(!norm(a.name).startsWith(needle)) - Number(!norm(b.name).startsWith(needle)) || a.name.localeCompare(b.name))
      .slice(0, 8)
  }, [needle, roster.data, value])

  const add = (u: SetUnit) => {
    onChange([...value, u.key])
    setQ('')
    setActive(0)
    input.current?.focus()
  }
  const remove = (key: string) => onChange(value.filter((k) => k !== key))

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, options.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter' && options[active]) { e.preventDefault(); add(options[active]) }
    else if (e.key === 'Escape') { setQ(''); setOpen(false) }
    else if (e.key === 'Backspace' && !q && value.length) remove(value[value.length - 1])
  }

  const showList = open && !!needle

  return (
    <div className="relative min-w-[220px] flex-1">
      <div
        onClick={() => input.current?.focus()}
        className="flex min-h-[38px] w-full cursor-text flex-wrap items-center gap-1.5 rounded-xl bg-surface py-1 pl-3 pr-1.5 focus-within:ring-2 focus-within:ring-accent/40"
      >
        <Search size={15} className="shrink-0 text-muted" />
        <input
          ref={input}
          value={q}
          onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true) }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKey}
          placeholder={chosen.length ? 'Add champion' : placeholder}
          aria-label="Search champions"
          role="combobox"
          aria-expanded={showList}
          className="min-w-[90px] flex-1 bg-transparent py-1 text-sm placeholder:text-muted focus:outline-none"
        />
        {chosen.map((u) => (
          <button
            key={u.key}
            type="button"
            onClick={(e) => { e.stopPropagation(); remove(u.key) }}
            title={`Remove ${u.name}`}
            aria-label={`Remove ${u.name}`}
            className="group relative rounded-lg"
          >
            <UnitIcon unit={u} size={28} hold={false} className="block" />
            <span className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-fg text-bg group-hover:flex">
              <X size={9} strokeWidth={3} />
            </span>
          </button>
        ))}
        {(chosen.length > 0 || q) && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setQ(''); onChange([]) }}
            aria-label="Clear search"
            className="rounded p-1 text-muted hover:text-fg"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {showList && (
        <ul role="listbox" className="absolute left-0 right-0 top-full z-30 mt-1 max-h-80 overflow-auto rounded-xl border border-line bg-bg p-1 shadow-lg scroll-thin">
          {options.length ? options.map((u, i) => (
            <li key={u.key} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => add(u)}
                onMouseEnter={() => setActive(i)}
                className={cn('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm', i === active && 'bg-surface')}
              >
                <UnitIcon unit={u} size={26} hold={false} />
                <span className="flex-1 truncate">{u.name}</span>
                <span className="text-xs text-muted tabular">{u.cost}g</span>
              </button>
            </li>
          )) : (
            <li className="px-3 py-2 text-sm text-muted">No champion matches “{q}”</li>
          )}
        </ul>
      )}
    </div>
  )
}
