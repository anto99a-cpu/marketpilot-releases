/**
 * Moteur de rentabilité. Fonctions pures, testées unitairement.
 *
 * Régimes de TVA :
 *  - none      : la TVA est ignorée (scénario simplifié).
 *  - franchise : aucune TVA n'est collectée ; la TVA payée sur les achats est un coût définitif.
 *                Les services facturés par une plateforme établie dans un autre État (commission, pub)
 *                peuvent donner lieu à une TVA autoliquidée NON récupérable : serviceVatRate.
 *  - normal    : le chiffre d'affaires est ramené HT, les achats aussi (TVA récupérable). La TVA n'est
 *                donc ni un produit ni une charge, et n'est retirée qu'une seule fois de chaque côté.
 */
export type VatRegime = 'none' | 'franchise' | 'normal'

export interface ProfitInput {
  sellPrice: number // TTC, livraison client comprise
  buyPrice: number
  shipping: number
  packaging: number
  customization: number
  costsIncludeVat: boolean
  purchaseVatRate: number
  vatRegime: VatRegime
  vatRate: number
  serviceVatRate: number
  feePct: number
  feeFixed: number
  adPct: number
  paymentPct: number
  fxPct: number
  customs: number
  returnCost: number
  refundCost: number
  otherVariable: number
  subscriptions: number
  otherFixed: number
  units: number
  payoutDelayDays: number
}

export const defaultProfitInput: ProfitInput = {
  sellPrice: 25, buyPrice: 5, shipping: 3, packaging: 0, customization: 0,
  costsIncludeVat: true, purchaseVatRate: 21, vatRegime: 'none', vatRate: 21, serviceVatRate: 0,
  feePct: 14, feeFixed: 0, adPct: 5, paymentPct: 0, fxPct: 0, customs: 0,
  returnCost: 0, refundCost: 0, otherVariable: 0, subscriptions: 0, otherFixed: 0,
  units: 100, payoutDelayDays: 14
}

export interface ProfitResult {
  unit: {
    revenueTtc: number; revenueNet: number; vatCollected: number
    supplier: number; logistics: number; customs: number; fx: number
    marketplaceFees: number; ads: number; payment: number; returns: number; other: number
    grossMargin: number; contribution: number; marginRate: number; netRate: number
  }
  total: {
    revenueTtc: number; revenueNet: number; vatCollected: number; vatDeductible: number; vatDue: number
    supplier: number; logistics: number; marketplaceFees: number; ads: number
    grossMargin: number; contribution: number; fixedCosts: number; preTax: number
  }
  minPrice: number | null
  minPriceWithFixed: number | null
  breakEvenUnits: number | null
  maxAdPct: number
  maxAdAmount: number
  cashNeeded: number
}

export const round2 = (n: number): number => {
  const r = Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100
  return n < 0 ? -r || 0 : r
}
const pct = (n: number) => n / 100

/** Coût supporté réellement pour un montant d'achat, selon le régime. */
export function effectiveCost(amount: number, i: Pick<ProfitInput, 'vatRegime' | 'costsIncludeVat' | 'purchaseVatRate'>): number {
  const r = 1 + pct(i.purchaseVatRate)
  if (i.vatRegime === 'normal') return i.costsIncludeVat ? amount / r : amount
  if (i.vatRegime === 'franchise') return i.costsIncludeVat ? amount : amount * r
  return amount
}

export function computeProfit(i: ProfitInput): ProfitResult {
  const units = Math.max(0, i.units)
  const keep = i.vatRegime === 'normal' ? 1 / (1 + pct(i.vatRate)) : 1
  // En régime normal la TVA autoliquidée est déductible (neutre) ; en franchise elle est un coût.
  const svc = i.vatRegime === 'franchise' ? 1 + pct(i.serviceVatRate) : 1
  const revenueNet = i.sellPrice * keep
  const vatCollected = i.sellPrice - revenueNet
  const supplier = effectiveCost(i.buyPrice, i)
  const logistics = effectiveCost(i.shipping + i.packaging + i.customization, i)
  const fx = (supplier + effectiveCost(i.shipping, i)) * pct(i.fxPct)
  const marketplaceFees = (i.sellPrice * pct(i.feePct) + i.feeFixed) * svc
  const ads = i.sellPrice * pct(i.adPct) * svc
  const payment = i.sellPrice * pct(i.paymentPct)
  const returns = i.returnCost + i.refundCost
  const grossMargin = revenueNet - supplier - logistics - i.customs - fx
  const contribution = grossMargin - marketplaceFees - ads - payment - returns - i.otherVariable
  const fixedCosts = i.subscriptions + i.otherFixed

  // contribution(P) est affine en P : P * k - variableFixe
  const adK = pct(i.adPct) * svc
  const kNoAd = keep - pct(i.feePct) * svc - pct(i.paymentPct)
  const k = kNoAd - adK
  const absorbed = supplier + logistics + i.customs + fx + i.feeFixed * svc + returns + i.otherVariable
  const minPrice = k > 0 ? absorbed / k : null
  const minPriceWithFixed = k > 0 && units > 0 ? (absorbed + fixedCosts / units) / k : null
  const beforeAds = contribution + ads
  const maxAdAmount = Math.max(0, beforeAds)
  const maxAdPct = i.sellPrice > 0 ? Math.max(0, (beforeAds / (i.sellPrice * svc)) * 100) : 0

  const vatDeductible = i.vatRegime !== 'normal' ? 0
    : (i.costsIncludeVat
      ? (i.buyPrice + i.shipping + i.packaging + i.customization) - supplier - logistics
      : (supplier + logistics) * pct(i.purchaseVatRate))
  const upfront = (i.buyPrice + i.shipping + i.packaging + i.customization) *
    (i.costsIncludeVat || i.vatRegime === 'none' ? 1 : 1 + pct(i.purchaseVatRate)) + i.customs + fx

  return {
    unit: {
      revenueTtc: i.sellPrice, revenueNet, vatCollected, supplier, logistics, customs: i.customs, fx,
      marketplaceFees, ads, payment, returns, other: i.otherVariable, grossMargin, contribution,
      marginRate: i.sellPrice > 0 ? (contribution / i.sellPrice) * 100 : 0,
      netRate: revenueNet > 0 ? (contribution / revenueNet) * 100 : 0
    },
    total: {
      revenueTtc: i.sellPrice * units, revenueNet: revenueNet * units,
      vatCollected: vatCollected * units, vatDeductible: vatDeductible * units,
      vatDue: (vatCollected - vatDeductible) * units,
      supplier: supplier * units, logistics: logistics * units,
      marketplaceFees: marketplaceFees * units, ads: ads * units,
      grossMargin: grossMargin * units, contribution: contribution * units,
      fixedCosts, preTax: contribution * units - fixedCosts
    },
    minPrice, minPriceWithFixed,
    breakEvenUnits: contribution > 0 ? Math.ceil(round2(fixedCosts) / contribution - 1e-9) : null,
    maxAdPct, maxAdAmount,
    cashNeeded: upfront * (units / 30) * Math.max(0, i.payoutDelayDays) + fixedCosts
  }
}

/** Unités à vendre pour atteindre un objectif de résultat mensuel. */
export function unitsForGoal(goal: number, contribution: number, fixed = 0): number | null {
  if (contribution <= 0) return null
  return Math.ceil((goal + fixed) / contribution - 1e-9)
}

export interface Scenario { key: 'pessimiste' | 'realiste' | 'optimiste'; label: string; volume: number; price: number; ads: number; returns: number }
export const defaultScenarios: Scenario[] = [
  { key: 'pessimiste', label: 'Pessimiste', volume: 0.6, price: 0.95, ads: 1.5, returns: 2 },
  { key: 'realiste', label: 'Réaliste', volume: 1, price: 1, ads: 1, returns: 1 },
  { key: 'optimiste', label: 'Optimiste', volume: 1.3, price: 1, ads: 0.8, returns: 0.7 }
]
export function applyScenario(i: ProfitInput, s: Scenario): ProfitInput {
  return {
    ...i, units: Math.round(i.units * s.volume), sellPrice: i.sellPrice * s.price, adPct: i.adPct * s.ads,
    returnCost: i.returnCost * s.returns, refundCost: i.refundCost * s.returns
  }
}
