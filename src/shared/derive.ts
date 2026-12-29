/** Calculs dérivés des données enregistrées : une seule source de vérité pour toutes les pages. */
import { computeProfit, defaultProfitInput, type ProfitInput, type VatRegime } from './finance.ts'
import { computeScore, defaultWeights, type ScoreResult, type Weights } from './score.ts'
import type { Product, Supplier, SupplierOffer, ProductSource, Comparison, Order, OrderItem, Transaction, Payout } from './types.ts'

export interface AppSettings {
  theme: 'dark' | 'light'; mode: 'manuel' | 'assiste' | 'connecte'; sellerName: string; country: string
  vatRegime: VatRegime; vatRate: number; serviceVatRate: number; costsIncludeVat: boolean
  ebayFeePct: number; ebayFeeFixed: number; amazonFeePct: number; amazonFeeFixed: number; adPct: number; fxPct: number
  minMargin: number; maxAcos: number; staleDays: number; startCash: number; marginalTaxRate: number | null
  weights: Weights; autoBackup: boolean; checkUpdates: boolean; nativeNotifications: boolean; playful: boolean; sidebarCollapsed: boolean; maxAdRate: number
}
export const defaultSettings: AppSettings = {
  theme: 'dark', mode: 'manuel', sellerName: '', country: 'BE', vatRegime: 'franchise', vatRate: 21, serviceVatRate: 21, costsIncludeVat: true,
  ebayFeePct: 11.35, ebayFeeFixed: 0.35, amazonFeePct: 15, amazonFeeFixed: 0, adPct: 5, fxPct: 0,
  minMargin: 5, maxAcos: 30, staleDays: 30, startCash: 0, marginalTaxRate: null, weights: defaultWeights,
  autoBackup: true, checkUpdates: true, nativeNotifications: true, playful: true, sidebarCollapsed: false, maxAdRate: 10
}

export interface ProductData { suppliers: Supplier[]; offers: SupplierOffer[]; sources: ProductSource[]; comparisons: Comparison[] }

/** Coût rendu client en euros pour une unité vendue (offre d'un lot = une unité vendue). */
export function landedCost(o: SupplierOffer): number | null {
  if (o.unitPrice == null || o.shipping == null) return null
  return (o.unitPrice + o.shipping + (o.packaging ?? 0) + (o.customization ?? 0)) * o.fxToEur
}

export function bestOffer(p: Product, d: ProductData): SupplierOffer | undefined {
  const mine = d.offers.filter((o) => o.productId === p.id)
  const chosen = mine.find((o) => o.id === p.selectedOfferId)
  if (chosen) return chosen
  const ok = (o: SupplierOffer) => {
    const s = d.suppliers.find((x) => x.id === o.supplierId)
    return !s?.isRetailer && s?.status !== 'rejete' && o.stock !== 0
  }
  return mine.filter((o) => landedCost(o) != null && ok(o)).sort((a, b) => landedCost(a)! - landedCost(b)!)[0] ?? mine[0]
}

export function profitInput(p: Product, o: SupplierOffer | undefined, s: AppSettings, market: 'ebay' | 'amazon', units = 1): ProfitInput {
  const fx = o?.fxToEur ?? 1
  return {
    ...defaultProfitInput, sellPrice: p.sellPrice ?? 0, buyPrice: (o?.unitPrice ?? 0) * fx, shipping: (o?.shipping ?? 0) * fx,
    packaging: (o?.packaging ?? 0) * fx, customization: (o?.customization ?? 0) * fx, costsIncludeVat: s.costsIncludeVat, purchaseVatRate: s.vatRate,
    vatRegime: s.vatRegime, vatRate: p.vatRate ?? s.vatRate, serviceVatRate: s.serviceVatRate,
    feePct: market === 'ebay' ? (p.ebayFeePct ?? s.ebayFeePct) : (p.amazonFeePct ?? s.amazonFeePct), feeFixed: market === 'ebay' ? s.ebayFeeFixed : s.amazonFeeFixed,
    adPct: p.adPct ?? s.adPct, fxPct: o && o.currency !== 'EUR' ? s.fxPct : 0, customs: p.customsCost ?? 0, returnCost: p.returnCost ?? 0, units
  }
}

export interface Enriched {
  product: Product; offer?: SupplierOffer | undefined; supplier?: Supplier | undefined; cost: number | null
  margin: number | null; marginRate: number | null; marginAmazon: number | null; marginEbay: number | null; maxAdPct: number | null
  amazonPrice: number | null; ebayPrice: number | null; score: ScoreResult
}
export function enrich(p: Product, d: ProductData, s: AppSettings): Enriched {
  const offer = bestOffer(p, d)
  const supplier = offer && d.suppliers.find((x) => x.id === offer.supplierId)
  const cost = offer ? landedCost(offer) : null
  const calc = (m: 'ebay' | 'amazon') => (p.sellPrice != null && cost != null ? computeProfit(profitInput(p, offer, s, m)) : null)
  const e = calc('ebay'), a = calc('amazon')
  const comps = d.comparisons.filter((c) => c.productId === p.id)
  const price = (m: string) => {
    const l = comps.filter((c) => c.marketplace === m && c.price != null)
    const v = (l.some((c) => c.matchConfirmed) ? l.filter((c) => c.matchConfirmed) : l).map((c) => c.price! + (c.shipping ?? 0)).sort((x, y) => x - y)
    return v.length ? v[Math.floor((v.length - 1) / 2)]! : null
  }
  const margin = e?.unit.contribution ?? null, marginRate = e?.unit.marginRate ?? null
  return {
    product: p, offer, supplier, cost, margin, marginRate, marginEbay: margin, marginAmazon: a?.unit.contribution ?? null, maxAdPct: e?.maxAdPct ?? null,
    amazonPrice: price('amazon'), ebayPrice: price('ebay'),
    score: computeScore({ product: p, offer, supplier, sources: d.sources.filter((x) => x.productId === p.id), comparisons: comps, margin, marginRate }, s.weights)
  }
}

/** Conditions minimales avant de déclarer un produit « Conforme et validé ». */
export function validationIssues(e: Enriched, sources: ProductSource[]): string[] {
  const out = [...e.score.blockReasons]
  if (e.score.confidence < 70) out.push(`Confiance des données de ${e.score.confidence} % (70 % requis)`)
  if (!sources.some((x) => x.productId === e.product.id && !x.isSearch && x.status === 'ok')) out.push('Aucune fiche source directe vérifiée')
  if (e.margin == null || e.margin <= 0) out.push('Marge non calculable ou négative')
  if (e.supplier?.status !== 'valide') out.push('Fournisseur non validé')
  if (e.offer?.neutralPack !== true && e.offer?.brandedPack !== true) out.push('Colis neutre ou personnalisé non confirmé')
  return out
}

export const orderMargin = (o: Order) => o.revenue - o.refunded - o.vat - o.goodsCost - o.shippingCost - o.marketplaceFees - o.adCost - o.otherCost

export interface Period { from: string; to: string } // dates ISO incluses (AAAA-MM-JJ)
export const inPeriod = (iso: string | null | undefined, p: Period) => !!iso && iso.slice(0, 10) >= p.from && iso.slice(0, 10) <= p.to
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export type PeriodKey = 'jour' | 'semaine' | 'mois' | 'trimestre' | 'annee' | 'perso'
export function periodOf(k: Exclude<PeriodKey, 'perso'>, now = new Date()): Period {
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate()
  switch (k) {
    case 'jour': return { from: ymd(now), to: ymd(now) }
    case 'semaine': { const w = (now.getDay() + 6) % 7; return { from: ymd(new Date(y, m, d - w)), to: ymd(new Date(y, m, d - w + 6)) } }
    case 'mois': return { from: ymd(new Date(y, m, 1)), to: ymd(new Date(y, m + 1, 0)) }
    case 'trimestre': { const q = Math.floor(m / 3) * 3; return { from: ymd(new Date(y, q, 1)), to: ymd(new Date(y, q + 3, 0)) } }
    case 'annee': return { from: `${y}-01-01`, to: `${y}-12-31` }
  }
}

export interface FinanceData { orders: Order[]; items: OrderItem[]; transactions: Transaction[]; payouts: Payout[] }
export function financeSummary(d: FinanceData, p: Period, s: Pick<AppSettings, 'startCash'>) {
  const o = d.orders.filter((x) => inPeriod(x.orderedAt, p))
  const t = d.transactions.filter((x) => inPeriod(x.date, p))
  const sum = <X,>(l: X[], f: (x: X) => number) => l.reduce((a, x) => a + f(x), 0)
  const neutral = ['apport', 'retrait', 'tva', 'impots']
  const margin = sum(o, orderMargin)
  const income = sum(t.filter((x) => x.kind === 'revenu' && !neutral.includes(x.category)), (x) => x.amount)
  const expenses = sum(t.filter((x) => x.kind === 'depense' && !neutral.includes(x.category)), (x) => x.amount)
  const adsTx = sum(t.filter((x) => x.kind === 'depense' && x.category === 'publicite'), (x) => x.amount)
  // Trésorerie : versements reçus et mouvements saisis, moins ce qui a été payé aux fournisseurs.
  const paidSupplier = d.orders.filter((x) => !['recue', 'payee', 'fournisseur_a_payer'].includes(x.status))
  const cash = s.startCash + sum(d.payouts.filter((x) => x.status === 'recu'), (x) => x.amount)
    + sum(d.transactions, (x) => (x.kind === 'revenu' ? x.amount : -x.amount)) - sum(paidSupplier, (x) => x.goodsCost + x.shippingCost)
  return {
    count: o.length, revenue: sum(o, (x) => x.revenue), goods: sum(o, (x) => x.goodsCost), shipping: sum(o, (x) => x.shippingCost),
    feesAmazon: sum(o.filter((x) => x.marketplace === 'amazon'), (x) => x.marketplaceFees), feesEbay: sum(o.filter((x) => x.marketplace === 'ebay'), (x) => x.marketplaceFees),
    ads: sum(o, (x) => x.adCost) + adsTx, vat: sum(o, (x) => x.vat), refunded: sum(o, (x) => x.refunded), margin, income, expenses, profit: margin + income - expenses,
    cash, pendingPayouts: sum(d.payouts.filter((x) => x.status !== 'recu'), (x) => x.amount), orders: o
  }
}

/** Projection linéaire du rythme constaté ; null si l'historique est insuffisant. */
export function forecast(orders: Order[], now = new Date(), minOrders = 5) {
  const from = ymd(new Date(now.getTime() - 30 * 864e5))
  const l = orders.filter((o) => o.orderedAt.slice(0, 10) > from && o.orderedAt.slice(0, 10) <= ymd(now))
  if (l.length < minOrders) return null
  const revenue = l.reduce((a, o) => a + o.revenue, 0), margin = l.reduce((a, o) => a + orderMargin(o), 0)
  return { basis: l.length, monthRevenue: revenue, monthMargin: margin, yearRevenue: revenue * 12, yearMargin: margin * 12 }
}
