const nf = (o: Intl.NumberFormatOptions) => new Intl.NumberFormat('fr-BE', o)
const E2 = nf({ style: 'currency', currency: 'EUR' }), E0 = nf({ style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }), N = nf({ maximumFractionDigits: 0 }), N1 = nf({ maximumFractionDigits: 1 }), N2 = nf({ maximumFractionDigits: 2 })
export const DASH = '—'
type V = number | null | undefined
const g = (f: Intl.NumberFormat) => (v: V) => (v == null || !Number.isFinite(v) ? DASH : f.format(Object.is(v, -0) || Math.abs(v) < 1e-9 ? 0 : v))
export const eur = g(E2), eur0 = g(E0), int = g(N), dec = g(N1), dec2 = g(N2)
export const pct = (v: V) => (v == null || !Number.isFinite(v) ? DASH : `${N1.format(v)} %`)
export const date = (s: string | null | undefined) => (s ? new Date(s.length === 10 ? `${s}T12:00:00` : s).toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : DASH)
export const dateTime = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' }) : DASH)
export const money = (v: V, c: string | null | undefined) => (v == null ? DASH : nf({ style: 'currency', currency: c && /^[A-Z]{3}$/.test(c) ? c : 'EUR' }).format(v))
export const today = () => new Date().toLocaleDateString('sv-SE')
export const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return u } }
