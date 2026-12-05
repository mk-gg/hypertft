import type { Patches, SetData, Suggest, TopComps } from './types'

const BASE = (import.meta.env.VITE_TFT_API_URL as string | undefined) ?? 'http://localhost:8000'

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message) }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', accept: 'application/json', ...init?.headers },
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    const detail = typeof body.detail === 'string' ? body.detail : res.statusText
    throw new ApiError(res.status, detail)
  }
  return res.json() as Promise<T>
}

const q = (patch?: string) => (patch ? `patch=${encodeURIComponent(patch)}` : '')

export const getSet = () => api<SetData>('/meta/set')
export const getPatches = () => api<Patches>('/comp/patches')
export const getTopComps = (patch?: string, minN = 1, limit = 100) =>
  api<TopComps>(`/comp/top?${q(patch)}&min_n=${minN}&limit=${limit}`)

/** `units` must be roster keys from /meta/set, never display names. */
export const postSuggest = (units: string[], patch?: string, limit = 8) =>
  api<Suggest>(`/comp/suggest?${q(patch)}`, {
    method: 'POST',
    body: JSON.stringify({ units, limit }),
  })
