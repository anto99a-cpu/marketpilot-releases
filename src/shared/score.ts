import type { Product, Supplier, SupplierOffer, ProductSource, Comparison } from './types.ts'

export interface Weights { demand: number; profit: number; competition: number; supplier: number; delivery: number; risk: number }
export const defaultWeights: Weights = { demand: 25, profit: 25, competition: 15, supplier: 15, delivery: 10, risk: 10 }
export type CriterionKey = keyof Weights
export const criterionLabels: Record<CriterionKey, string> = {
  demand: 'Demande commerciale', profit: 'Rentabilité', competition: 'Niveau de concurrence',
  supplier: 'Fiabilité du fournisseur', delivery: 'Qualité de la livraison', risk: 'Risque de retour et conformité'
}
export interface Criterion { key: CriterionKey; label: string; max: number; points: number; known: boolean; detail: string }
export interface ScoreResult {
  total: number; rawTotal: number; confidence: number; criteria: Criterion[]
  blocked: boolean; blockReasons: string[]; level: string; insufficient: boolean; missing: string[]
}
export interface ScoreContext {
  product: Product; offer?: SupplierOffer | undefined; supplier?: Supplier | undefined
  sources: ProductSource[]; comparisons: Comparison[]
  marginRate: number | null; margin: number | null; now?: Date
}

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const logScale = (n: number, max: number) => clamp(Math.log10(1 + n) / Math.log10(1 + max))
export const MIN_CONFIDENCE = 50
export const INSUFFICIENT_CAP = 69

export function levelOf(score: number): string {
  if (score >= 85) return 'Potentiel excellent'
  if (score >= 70) return 'Potentiel intéressant'
  if (score >= 55) return 'À approfondir'
  if (score >= 40) return 'Potentiel faible'
  return 'À éviter'
}

export function computeScore(c: ScoreContext, w: Weights = defaultWeights): ScoreResult {
  const p = c.product
  const now = c.now ?? new Date()
  const f = (n: number) => n.toLocaleString('fr-BE', { maximumFractionDigits: 1 })
  const criteria: Criterion[] = []
  const add = (key: CriterionKey, value: number | null, detail: string) =>
    criteria.push({ key, label: criterionLabels[key], max: w[key], points: value === null ? 0 : clamp(value) * w[key], known: value !== null, detail })

  const demand: number[] = []
  const dd: string[] = []
  if (p.observedSales != null) { demand.push(logScale(p.observedSales, 1000)); dd.push(`${p.observedSales} ventes observées`) }
  if (p.demandIndex != null) { demand.push(p.demandIndex / 100); dd.push(`indice de demande ${p.demandIndex}/100`) }
  if (p.reviewsCount != null && !demand.length) { demand.push(logScale(p.reviewsCount, 5000) * 0.8); dd.push(`${p.reviewsCount} avis (indicateur indirect, plafonné à 80 %)`) }
  add('demand', demand.length ? demand.reduce((a, b) => a + b, 0) / demand.length : null, dd.join(', ') || 'Aucune donnée de demande')

  add('profit', c.marginRate == null || c.margin == null ? null : 0.6 * clamp(c.marginRate / 35) + 0.4 * clamp(c.margin / 10),
    c.marginRate == null ? 'Prix de vente ou offre fournisseur manquants' : `marge ${f(c.margin ?? 0)} € soit ${f(c.marginRate)} % (plein score à 35 % et 10 €)`)
  add('competition', p.competitorsCount == null ? null : 1 - clamp((logScale(p.competitorsCount, 1000) - logScale(10, 1000)) / (1 - logScale(10, 1000))),
    p.competitorsCount == null ? 'Nombre de concurrents non relevé' : `${p.competitorsCount} concurrents observés`)
  add('supplier', c.supplier?.reliability == null ? null : c.supplier.reliability / 100,
    c.supplier?.reliability == null ? 'Fiabilité du fournisseur non évaluée' : `${c.supplier.name} : ${c.supplier.reliability}/100`)
  const dmax = c.offer?.deliveryMax
  add('delivery', dmax == null ? null : 1 - clamp((dmax - 3) / 17), dmax == null ? 'Délai non renseigné' : `livraison en ${dmax} jours au plus`)
  const lvl: Record<string, number> = { faible: 1, moyen: 0.5, eleve: 0 }
  const rr = p.returnRisk ? lvl[p.returnRisk] : undefined
  const rg = p.regulatoryRisk ? lvl[p.regulatoryRisk] : undefined
  add('risk', rr === undefined || rg === undefined ? null : (rr + rg) / 2, `retour : ${p.returnRisk ?? 'inconnu'}, réglementaire : ${p.regulatoryRisk ?? 'inconnu'}`)

  const checks: [string, number, boolean][] = [
    ['Prix fournisseur', 12, c.offer?.unitPrice != null],
    ['Frais de livraison', 8, c.offer?.shipping != null],
    ['Délai de livraison', 6, dmax != null],
    ['Offre vérifiée il y a moins de 30 jours', 10, fresh(c.offer?.checkedAt, 30, now)],
    ['Prix de vente', 6, p.sellPrice != null],
    ['Comparaison Amazon ou eBay à référence équivalente', 14, c.comparisons.some((x) => x.price != null && x.matchConfirmed)],
    ['Donnée de demande', 12, demand.length > 0],
    ['Nombre de concurrents', 8, p.competitorsCount != null],
    ['Fiche fournisseur directe vérifiée', 10, c.sources.some((s) => !s.isSearch && s.status === 'ok' && ['aliexpress', 'alibaba', 'cj', 'eu_supplier'].includes(s.kind))],
    ['Fournisseur évalué', 6, c.supplier?.reliability != null],
    ['Risques évalués', 4, rr !== undefined && rg !== undefined],
    ['Dimensions et matières', 4, !!p.dimensions && !!p.materials]
  ]
  const confidence = checks.reduce((a, [, pts, ok]) => a + (ok ? pts : 0), 0)
  const missing = checks.filter(([, , ok]) => !ok).map(([l]) => l)

  const blockReasons: string[] = []
  if (p.blockRegulatory) blockReasons.push('Problème réglementaire signalé')
  if (p.blockCounterfeit) blockReasons.push('Risque de contrefaçon')
  if (p.blockPolicy) blockReasons.push('Incompatible avec les politiques marketplace')
  if (c.supplier?.isRetailer) blockReasons.push('Le fournisseur est un détaillant ou une marketplace grand public : modèle interdit par eBay et Amazon')

  const sum = w.demand + w.profit + w.competition + w.supplier + w.delivery + w.risk
  const rawTotal = sum > 0 ? (criteria.reduce((a, x) => a + x.points, 0) / sum) * 100 : 0
  const insufficient = confidence < MIN_CONFIDENCE
  const capped = insufficient ? Math.min(rawTotal, INSUFFICIENT_CAP) : rawTotal
  const blocked = blockReasons.length > 0
  const total = Math.round(capped)
  return { total, rawTotal, confidence, criteria, blocked, blockReasons, insufficient, missing,
    level: blocked ? 'Bloqué' : insufficient ? 'Données insuffisantes' : levelOf(total) }
}

export function fresh(iso: string | null | undefined, days: number, now = new Date()): boolean {
  if (!iso) return false
  const t = Date.parse(iso)
  return Number.isFinite(t) && now.getTime() - t <= days * 864e5
}
