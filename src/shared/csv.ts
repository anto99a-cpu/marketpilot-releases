/** Conversion tolérante de valeurs importées (formats belges/français et anglais). */
export function parseNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  let s = String(v ?? '').replace(/[€$£%\s\u00a0\u202f]/g, '')
  if (!s) return null
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.')
  if (c >= 0 && d >= 0) s = c > d ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  else if (c >= 0) s = s.replace(',', '.')
  return /^-?\d*\.?\d+$|^-?\d+\.$/.test(s) ? Number(s) : null
}
export function parseDate(v: unknown): string | null {
  const s = String(v ?? '').trim()
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  let y: number, mo: number, d: number
  if (m) { y = +m[1]!; mo = +m[2]!; d = +m[3]! }
  else if ((m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})/))) { d = +m[1]!; mo = +m[2]!; y = +m[3]! }
  else return null
  const t = new Date(Date.UTC(y, mo - 1, d))
  return t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null
}
/** Neutralise les formules à l'ouverture dans un tableur. */
export const safeCell = (v: unknown): string | number | boolean => {
  if (v == null) return ''
  if (typeof v === 'number' || typeof v === 'boolean') return v
  const s = String(v)
  return /^[=+\-@\t\r]/.test(s) && parseNumber(s) === null ? `'${s}` : s
}
const key = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
export const PRODUCT_COLUMNS: Record<string, string[]> = {
  ref: ['ref', 'reference', 'sku', 'identifiant'], name: ['nom', 'name', 'produit', 'titre', 'title'], category: ['categorie', 'category'],
  sellPrice: ['prixvente', 'prixdevente', 'sellprice', 'price', 'prix'], description: ['description'], dimensions: ['dimensions'], materials: ['matieres', 'matiere', 'materials', 'material'],
  weightG: ['poids', 'poidsg', 'weight'], observedSales: ['ventesobservees', 'ventes', 'sales', 'sold'], reviewsCount: ['avis', 'reviews'], rating: ['note', 'rating'],
  competitorsCount: ['concurrents', 'competitors'], notes: ['notes'], supplier: ['fournisseur', 'supplier'], buyPrice: ['prixachat', 'prixdachat', 'buyprice', 'cost', 'cout'], shipping: ['livraison', 'shipping', 'fraislivraison'], url: ['url', 'lien', 'link']
}
export const ORDER_COLUMNS: Record<string, string[]> = {
  number: ['numero', 'numerocommande', 'commande', 'ordernumber', 'orderid', 'amazonorderid', 'salesrecordnumber', 'numerodecommande'], marketplace: ['marketplace', 'plateforme', 'canal'],
  title: ['produit', 'titre', 'itemtitle', 'productname', 'title', 'titredelobjet'], ref: ['ref', 'reference', 'sku', 'customlabel'], quantity: ['quantite', 'quantity', 'qty', 'quantitypurchased'],
  revenue: ['prixvente', 'prixdevente', 'prix', 'total', 'totalprice', 'itemprice', 'soldfor', 'montant'], goodsCost: ['cout', 'coutfournisseur', 'cost', 'prixachat'], shippingCost: ['livraison', 'fraislivraison'],
  marketplaceFees: ['frais', 'commission', 'fees'], adCost: ['publicite', 'ads'], orderedAt: ['date', 'saledate', 'purchasedate', 'datedevente', 'datedecommande'], tracking: ['suivi', 'tracking', 'trackingnumber', 'numerodesuivi']
}
export function mapColumns(headers: string[], spec: Record<string, string[]>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [field, names] of Object.entries(spec)) {
    const h = names.map((n) => headers.find((x) => key(x) === n)).find(Boolean)
    if (h) out[field] = h
  }
  return out
}
