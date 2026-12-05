import { Info } from 'lucide-react'
import { useRoster } from '@/lib/roster'

export function SetNotice() {
  const { data, error } = useRoster()
  if (error)
    return (
      <Bar>Couldn’t load the set roster ({error}). Is the API running?</Bar>
    )
  if (!data || data.complete) return null
  return (
    <Bar>
      Set {data.set_number} is new — some names, traits and icons are still filling in while the
      game data catches up.
    </Bar>
  )
}

function Bar({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto mt-4 max-w-6xl px-4 fade-in">
      <p className="flex items-start gap-2 rounded-xl bg-surface px-3.5 py-2.5 text-xs leading-relaxed text-muted">
        <Info size={14} className="mt-0.5 shrink-0" />
        <span>{children}</span>
      </p>
    </div>
  )
}
