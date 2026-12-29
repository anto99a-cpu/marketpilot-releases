import { describe, expect, it } from 'vitest'
import { phases } from '../../src/shared/guide.ts'
import { LEVELS, nextStep, progress, quest, toSort } from '../../src/shared/progress.ts'
import type { Enriched } from '../../src/shared/derive.ts'
import type { Listing, Order, Product, ProductSource } from '../../src/shared/types.ts'

const E = (p: Partial<Product>, x: Partial<Enriched> = {}) => ({ product: { id: 'p', status: 'incomplet', archived: false, favorite: false, ...p }, cost: null, margin: null, score: { blockReasons: [], confidence: 0 }, ...x }) as unknown as Enriched
const none = { done: new Set<string>(), all: [], sources: [], listings: [], orders: [] }
describe('progression', () => {
  it('part de zéro et ne donne aucun trophée sans action, même sans produit', () => {
    const r = progress(none); expect([r.points, r.level, r.trophies.filter((t) => t.got).length]).toEqual([0, 0, 0]); expect(r.toNext).toBe(LEVELS[1]![0])
  })
  it('compte étapes, tri, annonces et livraisons ; ignore les archives', () => {
    const r = progress({ ...none, done: new Set([phases[0]!.steps[0]!.id, 'inconnue']), all: [E({ favorite: true }), E({ status: 'rejete' }), E({}), E({ archived: true })], listings: [{ status: 'active' }, { status: 'brouillon' }] as Listing[], orders: [{ status: 'livree', revenue: 10, refunded: 0, vat: 0, goodsCost: 12, shippingCost: 0, marketplaceFees: 0, adCost: 0, otherCost: 0 }] as unknown as Order[] })
    expect(r.points).toBe(10 + 4 + 40 + 20); expect(r.left).toBe(1)
    const got = r.trophies.filter((t) => t.got).map((t) => t.id); expect(got).toContain('servi'); expect(got).not.toContain('vert') // vente à perte
  })
  it('dernier niveau : ratio plein, rien à atteindre', () => { const r = progress({ ...none, orders: Array.from({ length: 70 }, () => ({ status: 'livree' })) as Order[] }); expect([r.next, r.ratio]).toEqual([null, 1]) })
  it('prochaine étape dans l’ordre, puis null', () => { expect(nextStep(new Set())!.step.id).toBe('p1-statut'); expect(nextStep(new Set(phases.flatMap((p) => p.steps.map((s) => s.id))))).toBeNull() })
  it('tri : gardée, écartée, archivée ou avancée n’est plus à trier', () => { expect([E({}), E({ favorite: true }), E({ status: 'rejete' }), E({ archived: true }), E({ status: 'contacter' })].map((e) => toSort(e.product))).toEqual([true, false, false, false, false]) })
  it('quête : une recherche générique ne vaut pas une fiche vérifiée', () => {
    const src = (isSearch: boolean) => [{ productId: 'p', isSearch, status: 'ok' }] as ProductSource[], f = (s: ProductSource[]) => quest(E({ sellPrice: 20 }, { cost: 8, margin: -1, offer: { deliveryMax: 9, neutralPack: null } as never }), s, false).filter((x) => x.done).map((x) => x.id)
    expect(f(src(true))).toEqual(['offre']); expect(f(src(false))).toEqual(['offre', 'source'])
  })
})
