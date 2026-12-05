import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getSet } from './api'
import type { SetData, SetItem, SetTrait, SetUnit } from './types'
import { costColor } from './costs'
import { norm } from './utils'

type Roster = {
  data: SetData | null
  error: string | null
  costs: number[]
  /** Resolve a unit from a key, id or display name (comp stats use names). */
  unit: (ref: string) => SetUnit | undefined
  trait: (ref: string) => SetTrait | undefined
  item: (ref: string) => SetItem | undefined
  colorFor: (cost: number) => string
}

const Ctx = createContext<Roster | null>(null)

function index<T>(list: T[], keys: (t: T) => string[]) {
  const m = new Map<string, T>()
  for (const t of list) for (const k of keys(t)) if (k && !m.has(norm(k))) m.set(norm(k), t)
  return m
}

export function RosterProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<SetData | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    getSet().then(setData).catch((e: Error) => setError(e.message))
  }, [])

  const value = useMemo<Roster>(() => {
    const units = index(data?.units ?? [], (u) => [u.key, u.name, u.id])
    const traits = index(data?.traits ?? [], (t) => [t.id, t.name])
    const items = index(data?.items ?? [], (i) => [i.id, i.name])
    const costs = data?.costs?.length ? [...data.costs].sort((a, b) => a - b) : []
    return {
      data,
      error,
      costs,
      unit: (r) => units.get(norm(r)),
      trait: (r) => traits.get(norm(r)),
      item: (r) => items.get(norm(r)),
      colorFor: (c) => costColor(c, costs.length ? costs : [c]),
    }
  }, [data, error])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useRoster() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useRoster outside RosterProvider')
  return v
}
