import { describe, expect, it } from 'vitest'
import { computeProfit, defaultProfitInput as d, round2, unitsForGoal, applyScenario, defaultScenarios } from '../../src/shared/finance.ts'
import { simulateCash, defaultCashInput as c } from '../../src/shared/cashflow.ts'
import { acos, roas, cpa, cpcCampaign, generalCampaign, suggestedRate } from '../../src/shared/ads.ts'

describe('rentabilité', () => {
  it('retrouve exactement 12,25 € dans le scénario imposé', () => {
    const r = computeProfit({ ...d, sellPrice: 25, buyPrice: 8, shipping: 0, feePct: 14, adPct: 5, vatRegime: 'none' })
    expect(r.unit.contribution).toBe(12.25)
    expect(round2(r.unit.marketplaceFees)).toBe(3.5)
    expect(r.unit.ads).toBe(1.25)
    expect(r.unit.marginRate).toBe(49)
  })
  it('régime normal : TVA retirée une seule fois côté vente et côté achat', () => {
    const r = computeProfit({ ...d, sellPrice: 121, buyPrice: 60.5, shipping: 0, feePct: 0, adPct: 0, vatRegime: 'normal', costsIncludeVat: true, units: 1 })
    expect(round2(r.unit.revenueNet)).toBe(100)
    expect(round2(r.unit.supplier)).toBe(50)
    expect(round2(r.unit.contribution)).toBe(50)
    expect(round2(r.total.vatDue)).toBe(10.5) // 21 collectée - 10,50 déductible
    // Contrôle par la trésorerie : 121 encaissés - 60,50 payés - 10,50 versés à l'État = 50
    expect(round2(121 - 60.5 - r.total.vatDue)).toBe(50)
  })
  it('régime normal : saisir HT ou TTC donne le même résultat', () => {
    const a = computeProfit({ ...d, buyPrice: 12.1, shipping: 0, vatRegime: 'normal', costsIncludeVat: true })
    const b = computeProfit({ ...d, buyPrice: 10, shipping: 0, vatRegime: 'normal', costsIncludeVat: false })
    expect(a.unit.contribution).toBeCloseTo(b.unit.contribution, 10)
    expect(a.total.vatDue).toBeCloseTo(b.total.vatDue, 10)
    expect(a.cashNeeded).toBeCloseTo(b.cashNeeded, 10)
  })
  it('franchise : TVA sur achats non récupérable, TVA autoliquidée comptée comme coût', () => {
    const r = computeProfit({ ...d, sellPrice: 25, buyPrice: 10, shipping: 0, vatRegime: 'franchise', costsIncludeVat: false, serviceVatRate: 21, feePct: 10, adPct: 0 })
    expect(r.unit.revenueNet).toBe(25)
    expect(round2(r.unit.supplier)).toBe(12.1)
    expect(round2(r.unit.marketplaceFees)).toBe(3.03)
    expect(r.total.vatDue).toBe(0)
  })
  it.each(['none', 'franchise', 'normal'] as const)('prix minimal et pub maximale annulent la marge (%s)', (vatRegime) => {
    const i = { ...d, vatRegime, serviceVatRate: 21, feeFixed: 0.35, paymentPct: 1, fxPct: 2, customs: 3, returnCost: 0.5, otherVariable: 0.2, subscriptions: 40, units: 50 }
    const r = computeProfit(i)
    expect(computeProfit({ ...i, sellPrice: r.minPrice! }).unit.contribution).toBeCloseTo(0, 9)
    expect(computeProfit({ ...i, sellPrice: r.minPriceWithFixed! }).total.preTax).toBeCloseTo(0, 7)
    expect(computeProfit({ ...i, adPct: r.maxAdPct }).unit.contribution).toBeCloseTo(0, 9)
  })
  it('seuil de rentabilité et objectif', () => {
    const r = computeProfit({ ...d, subscriptions: 39 })
    expect(r.breakEvenUnits).toBe(4)
    expect(unitsForGoal(1000, 12.25)).toBe(82)
    expect(unitsForGoal(1000, 0)).toBeNull()
    expect(unitsForGoal(12.25, 12.25)).toBe(1)
  })
  it('frais impossibles : aucun prix rentable', () => expect(computeProfit({ ...d, feePct: 80, adPct: 30 }).minPrice).toBeNull())
  it('zéro vente et prix nul ne produisent pas de NaN', () => {
    const r = computeProfit({ ...d, sellPrice: 0, units: 0 })
    for (const v of [...Object.values(r.unit), ...Object.values(r.total)]) expect(Number.isFinite(v)).toBe(true)
  })
  it('scénarios ordonnés', () => {
    const [p, m, o] = defaultScenarios.map((s) => computeProfit(applyScenario(d, s)).total.preTax)
    expect(p!).toBeLessThan(m!); expect(m!).toBeLessThan(o!)
  })
  it('arrondi monétaire', () => { expect(round2(1.005)).toBe(1.01); expect(round2(-0.001)).toBe(0) })
})

describe('trésorerie', () => {
  const b = { ...c, sellPrice: 20, feesPct: 10, costPerOrder: 10, ordersPerDay: 1, payoutDelay: 5, supplierDelay: 0, refundPct: 0, fixedMonthly: 0, reservePct: 0, days: 60 }
  it('besoin maximal = commandes payées avant le premier versement', () => {
    const r = simulateCash({ ...b, startCash: 100 })
    // J1 à J6 payés avant de recevoir le versement de J6 : 6 × 10
    expect(r.minBalance).toBe(40); expect(r.minDay).toBe(6); expect(r.firstNegativeDay).toBeNull()
    expect(r.maxOrdersPerDay).toBe(1)
    expect(simulateCash({ ...b, startCash: 120 }).maxOrdersPerDay).toBe(2)
  })
  it('détecte le solde négatif et l’apport nécessaire', () => {
    const r = simulateCash({ ...b, startCash: 25 })
    expect(r.firstNegativeDay).toBe(3); expect(r.maxNeed).toBe(35)
    expect(simulateCash({ ...b, startCash: 60 }).firstNegativeDay).toBeNull()
  })
  it('conserve l’argent : solde + en attente = départ + marge', () => {
    const r = simulateCash({ ...b, startCash: 1000, reservePct: 10, reserveDays: 7 })
    const last = r.rows.at(-1)!
    expect(last.balance + last.pending).toBeCloseTo(1000 + 60 * (18 - 10), 6)
  })
  it('marge négative : jamais récupéré', () => expect(simulateCash({ ...b, startCash: 100, costPerOrder: 30 }).recoveryDay).toBeNull())
  it('aucune limite si le fournisseur est payé après le versement', () => expect(simulateCash({ ...b, startCash: 1, supplierDelay: 10 }).maxOrdersPerDay).toBeNull())
})

describe('publicité', () => {
  it('formules', () => { expect(acos(20, 100)).toBe(20); expect(roas(20, 100)).toBe(5); expect(cpa(20, 4)).toBe(5); expect(acos(5, 0)).toBeNull(); expect(roas(0, 5)).toBeNull() })
  it('campagne générale', () => { const r = generalCampaign(25, 13.5, 10); expect(r.costPerAttributed).toBe(2.5); expect(r.marginAttributed).toBe(11); expect(r.maxRate).toBe(54) })
  it('taux conseillé prudent', () => { expect(suggestedRate(54)).toBe(10); expect(suggestedRate(12)).toBe(6); expect(suggestedRate(3)).toBeNull() })
  it('CPC : profit nul au CPC maximal', () => {
    const r = cpcCampaign({ cpc: 0.3, dailyBudget: 10, conversion: 5, price: 25, marginBeforeAds: 10, days: 30 })
    expect(r.maxCpc).toBe(0.5); expect(r.breakEvenAcos).toBe(40)
    expect(cpcCampaign({ cpc: r.maxCpc, dailyBudget: 10, conversion: 5, price: 25, marginBeforeAds: 10, days: 30 }).profit).toBeCloseTo(0, 9)
  })
})
