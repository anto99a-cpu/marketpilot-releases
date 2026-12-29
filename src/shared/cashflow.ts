/** Simulation de trésorerie jour par jour (dropshipping sans stock). */
export interface CashInput {
  startCash: number
  sellPrice: number
  feesPct: number // commissions + pub retenues sur le versement
  costPerOrder: number
  ordersPerDay: number
  payoutDelay: number
  supplierDelay: number
  reservePct: number
  reserveDays: number
  refundPct: number
  refundDelay: number
  fixedMonthly: number
  days: number
}
export const defaultCashInput: CashInput = {
  startCash: 500, sellPrice: 25, feesPct: 19, costPerOrder: 8, ordersPerDay: 3, payoutDelay: 14, supplierDelay: 0,
  reservePct: 0, reserveDays: 30, refundPct: 3, refundDelay: 10, fixedMonthly: 39, days: 90
}
export interface CashDay {
  day: number; payouts: number; reserveReleased: number; supplier: number; refunds: number; fixed: number
  balance: number; pending: number
}
export interface CashResult {
  rows: CashDay[]
  minBalance: number
  minDay: number
  maxNeed: number // apport nécessaire pour ne jamais passer sous zéro
  maxPending: number
  firstNegativeDay: number | null
  recoveryDay: number | null // premier jour où la trésorerie repasse durablement au-dessus du départ
  endBalance: number
  maxOrdersPerDay: number | null // null = non limité par la trésorerie dans la plage testée
}

function run(i: CashInput): Omit<CashResult, 'maxOrdersPerDay'> {
  const rows: CashDay[] = []
  let balance = i.startCash
  let min = i.startCash, minDay = 0, maxPending = 0, firstNeg: number | null = i.startCash < 0 ? 0 : null
  const net = i.sellPrice * (1 - i.feesPct / 100)
  const reserve = net * (i.reservePct / 100)
  const o = i.ordersPerDay
  let pending = 0
  for (let d = 1; d <= i.days; d++) {
    // Les commandes ont lieu chaque jour à partir du jour 1.
    const payouts = d - i.payoutDelay >= 1 ? o * (net - reserve) : 0
    const reserveReleased = d - i.payoutDelay - i.reserveDays >= 1 ? o * reserve : 0
    const supplier = d - i.supplierDelay >= 1 ? o * i.costPerOrder : 0
    const refunds = d - i.refundDelay >= 1 ? o * (i.refundPct / 100) * i.sellPrice : 0
    const fixed = (d - 1) % 30 === 0 ? i.fixedMonthly : 0
    pending += o * net - payouts - reserveReleased
    // Prudent : les sorties du jour sont payées avant de recevoir les versements du jour.
    const low = balance - supplier - refunds - fixed
    balance = low + payouts + reserveReleased
    if (low < min - 1e-9) { min = low; minDay = d }
    if (low < -1e-9 && firstNeg === null) firstNeg = d
    maxPending = Math.max(maxPending, pending)
    rows.push({ day: d, payouts, reserveReleased, supplier, refunds, fixed, balance, pending })
  }
  let recoveryDay: number | null = null
  for (let k = rows.length - 1; k >= 0; k--) {
    if (rows[k]!.balance >= i.startCash) recoveryDay = rows[k]!.day
    else break
  }
  return { rows, minBalance: min, minDay, maxNeed: Math.max(0, -min), maxPending, firstNegativeDay: firstNeg, recoveryDay, endBalance: balance }
}

export function simulateCash(i: CashInput): CashResult {
  const LIMIT = 10000
  const ok = (n: number) => run({ ...i, ordersPerDay: n }).minBalance >= -1e-9
  let max: number | null
  if (ok(LIMIT)) max = null
  else if (!ok(0)) max = 0
  else {
    let lo = 0, hi = LIMIT
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ok(m)) lo = m; else hi = m }
    max = lo
  }
  return { ...run(i), maxOrdersPerDay: max }
}
