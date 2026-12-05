/**
 * Optional fields are not sent by the API yet; the unit card shows each one
 * as soon as `/meta/set` includes it.
 */
export type SetUnit = {
  key: string
  id: string
  name: string
  cost: number
  traits: string[]
  icon: string
  splash?: string
  role?: string
  ability?: { name: string; desc: string; icon?: string; mana?: number; initial_mana?: number }
  unlock?: string
}
/** `breakpoints` is not sent by the API yet; the trait strip uses it when present. */
export type SetTrait = { id: string; name: string; icon: string; breakpoints?: number[] }
export type SetItem = { id: string; name: string; icon: string }

export type SetData = {
  set_number: number
  roster_set: number
  complete: boolean
  roster_source: string
  patch: string
  costs: number[]
  units: SetUnit[]
  traits: SetTrait[]
  items: SetItem[]
}

export type Patches = { latest: string; patches: string[] }

export type TopComp = { units: string[]; exact_avg: number; exact_n: number; super_avg: number; super_n: number }
export type TopComps = { patch: string; total: number; comps: TopComp[] }

export type SuggestedComp = { units: string[]; missing: string[]; exact_avg: number; exact_n: number; similarity: number }
export type Mutation = { unit_out: string; unit_in: string; avg: number; delta: number; n: number }
export type Addition = { unit: string; avg: number; delta: number; n: number }
export type ItemStat = { item: string; avg: number; delta: number; n: number }
export type UnitItems = { unit: string; items: ItemStat[] }

export type Suggest = {
  board: string[]
  patch: string
  threshold_used: number
  superset_avg: number | null
  superset_n: number
  suggested_comps: SuggestedComp[]
  additions: Addition[]
  mutations: Mutation[]
  exact_items: UnitItems[]
  super_items: UnitItems[]
}
