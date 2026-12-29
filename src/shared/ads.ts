export const acos = (spend: number, revenue: number) => (revenue > 0 ? (spend / revenue) * 100 : null)
export const roas = (spend: number, revenue: number) => (spend > 0 ? revenue / spend : null)
export const cpa = (spend: number, orders: number) => (orders > 0 ? spend / orders : null)

/** Campagne générale eBay : coût = prix × taux, seulement sur les ventes attribuées. */
export function generalCampaign(price: number, marginBeforeAds: number, rate: number, attributedShare = 100) {
  const costPerAttributed = price * (rate / 100)
  return {
    costPerAttributed,
    marginAttributed: marginBeforeAds - costPerAttributed,
    blendedMargin: marginBeforeAds - costPerAttributed * (attributedShare / 100),
    maxRate: price > 0 ? Math.max(0, (marginBeforeAds / price) * 100) : 0
  }
}

/** Taux prudent : au plus la moitié du taux maximal rentable, jamais au-delà du plafond choisi. */
export function suggestedRate(maxRate: number, cap = 10, floor = 2): number | null {
  const r = Math.min(maxRate / 2, cap)
  return r < floor ? null : Math.round(r * 10) / 10
}

export interface CpcInput { cpc: number; dailyBudget: number; conversion: number; price: number; marginBeforeAds: number; days: number }
export function cpcCampaign(i: CpcInput) {
  const spend = i.dailyBudget * i.days
  const clicks = i.cpc > 0 ? spend / i.cpc : 0
  const orders = clicks * (i.conversion / 100)
  const revenue = orders * i.price
  const breakEvenAcos = i.price > 0 ? (i.marginBeforeAds / i.price) * 100 : 0
  return {
    spend, clicks, orders, revenue,
    cpa: cpa(spend, orders), acos: acos(spend, revenue), roas: roas(spend, revenue),
    breakEvenAcos, profit: orders * i.marginBeforeAds - spend,
    maxCpc: Math.max(0, i.marginBeforeAds * (i.conversion / 100))
  }
}
