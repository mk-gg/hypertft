import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getPatches } from './api'
import type { Patches } from './types'

let cache: Promise<Patches> | null = null

/** Selected patch lives in the URL (?patch=) so links are shareable. */
export function usePatch() {
  const [params, setParams] = useSearchParams()
  const [patches, setPatches] = useState<Patches | null>(null)
  useEffect(() => {
    cache ??= getPatches()
    cache.then(setPatches).catch(() => setPatches({ latest: '', patches: [] }))
  }, [])
  const selected = params.get('patch') || patches?.latest || ''
  const setPatch = (p: string) => {
    const next = new URLSearchParams(params)
    if (!p || p === patches?.latest) next.delete('patch')
    else next.set('patch', p)
    setParams(next, { replace: true })
  }
  return { patches, patch: selected, setPatch }
}
