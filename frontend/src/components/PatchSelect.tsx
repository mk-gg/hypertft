import { ChevronDown } from 'lucide-react'
import type { Patches } from '@/lib/types'

export function PatchSelect({ patches, value, onChange }: { patches: Patches | null; value: string; onChange: (p: string) => void }) {
  const list = patches?.patches ?? []
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Patch</span>
      <select
        value={value}
        disabled={!list.length}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-lg border border-line bg-bg py-1.5 pl-3 pr-8 text-sm tabular transition-colors hover:bg-surface focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50"
      >
        {!list.length && <option>No data</option>}
        {list.map((p) => (
          <option key={p} value={p}>
            Patch {p}{p === patches?.latest ? ' · latest' : ''}
          </option>
        ))}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute right-2.5 text-muted" />
    </label>
  )
}
