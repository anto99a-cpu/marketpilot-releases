import { useMemo } from 'react'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { Api, Channel, Result } from '@shared/api.ts'
import type { Entity, Row } from '@shared/schema.ts'
import { defaultSettings, enrich, type AppSettings, type Enriched, type ProductData } from '@shared/derive.ts'

declare global { interface Window { mp: { invoke(c: string, ...a: unknown[]): Promise<Result<unknown>>; on(e: string, cb: (p: unknown) => void): () => void } } }

export const qc = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchOnWindowFocus: false, networkMode: 'always' } } })
const WRITES = /^(db:(save|bulk|remove)|orders:|settings:set|secrets:(set|delete)|images:(import|generate|saveLocal|status|remove)|links:|privacy|backup:(create|restore|export)|integrations:(ebayOrders|cjSync)|notifications)/

/** Appel du processus principal. Les erreurs deviennent des exceptions lisibles ; les écritures rafraîchissent les vues. */
export async function call<C extends Channel>(c: C, ...a: Parameters<Api[C]>): Promise<ReturnType<Api[C]>> {
  const r = await window.mp.invoke(c, ...a)
  if (!r.ok) throw new Error(r.error)
  if (WRITES.test(c)) await qc.invalidateQueries()
  return r.value as ReturnType<Api[C]>
}
/** Exécute une action et affiche le résultat réel, succès ou échec. */
export async function act<T>(f: () => Promise<T>, ok?: string | ((v: T) => string | null)): Promise<T | undefined> {
  try { const v = await f(); const m = typeof ok === 'function' ? ok(v) : ok; if (m) toast.success(m); return v } catch (e) { toast.error((e as Error).message); return undefined }
}
export const save = <E extends Entity>(e: E, row: Record<string, unknown>) => call('db:save', e, row) as Promise<Row<E>>

const EMPTY: never[] = []
export function useList<E extends Entity>(e: E): Row<E>[] {
  const q = useQuery({ queryKey: ['list', e], queryFn: () => call('db:list', e) })
  return (q.data ?? EMPTY) as Row<E>[]
}
export function useReady(e: Entity) { return useQuery({ queryKey: ['list', e], queryFn: () => call('db:list', e) }).isSuccess }
export function useSettings(): AppSettings { return useQuery({ queryKey: ['settings'], queryFn: () => call('settings:get') }).data ?? defaultSettings }
export const useSecrets = () => useQuery({ queryKey: ['secrets'], queryFn: () => call('secrets:status') }).data ?? {}
export const setSettings = (p: Partial<AppSettings>) => call('settings:set', p)

const group = <T extends { productId: string }>(l: T[]) => { const m = new Map<string, T[]>(); for (const x of l) { const g = m.get(x.productId); if (g) g.push(x); else m.set(x.productId, [x]) } return m }
export function useEnriched(): Enriched[] {
  const products = useList('products'), suppliers = useList('suppliers'), offers = useList('supplierOffers'), sources = useList('productSources'), comparisons = useList('marketplaceComparisons'), s = useSettings()
  return useMemo(() => {
    const o = group(offers), so = group(sources), c = group(comparisons)
    return products.map((p) => enrich(p, { suppliers, offers: o.get(p.id) ?? [], sources: so.get(p.id) ?? [], comparisons: c.get(p.id) ?? [] } satisfies ProductData, s)).sort((a, b) => a.product.ref.localeCompare(b.product.ref, 'fr', { numeric: true }))
  }, [products, suppliers, offers, sources, comparisons, s])
}
/** Fonctions soumises au mode choisi par l'utilisateur. */
export function useMode() {
  const { mode } = useSettings()
  return { mode, ai: mode !== 'manuel', api: mode === 'connecte' }
}
export const open = (url: string) => act(() => call('app:external', url))
