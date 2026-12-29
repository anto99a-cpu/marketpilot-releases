import { randomUUID } from 'node:crypto'
import { eq, desc, getTableColumns, inArray } from 'drizzle-orm'
import type { SQLiteTable, SQLiteColumn } from 'drizzle-orm/sqlite-core'
import { z } from 'zod'
import { tables, type Entity, type Row } from '../shared/schema.ts'
import { enrich, defaultSettings, landedCost, validationIssues, type AppSettings } from '../shared/derive.ts'
import type { Db } from './db.ts'

/** Tables que l'interface ne peut pas écrire directement. */
export const READ_ONLY: ReadonlySet<Entity> = new Set(['auditLogs', 'priceHistory', 'productScores', 'userSettings', 'generatedImages'])
const URL_FIELDS = new Set(['url', 'website', 'imageUrl', 'sourceUrl', 'trackingUrl', 'baseUrl'])
export const httpUrl = z.string().trim().max(4000).refine((s) => { try { return ['http:', 'https:'].includes(new URL(s).protocol) } catch { return false } }, 'Adresse web invalide (http ou https attendu)')

const GATED = new Set(['valide', 'pret', 'publie'])
type AnyTable = SQLiteTable & { id: SQLiteColumn; createdAt: SQLiteColumn }
export const isEntity = (e: unknown): e is Entity => typeof e === 'string' && Object.hasOwn(tables, e)
const cache = new Map<Entity, z.ZodObject>()
/** Schéma de validation déduit des colonnes : types, énumérations, champs requis, longueurs, URL. */
export function schemaFor(entity: Entity): z.ZodObject {
  const hit = cache.get(entity)
  if (hit) return hit
  const shape: Record<string, z.ZodType> = {}
  for (const [key, col] of Object.entries(getTableColumns(tables[entity] as AnyTable))) {
    if (['id', 'createdAt', 'updatedAt'].includes(key)) continue
    let s: z.ZodType
    if (URL_FIELDS.has(key)) s = httpUrl
    else if (col.enumValues?.length) s = z.enum(col.enumValues as [string, ...string[]])
    else if (col.dataType === 'boolean') s = z.boolean()
    else if (col.dataType === 'number') s = col.getSQLType() === 'integer' ? z.number().int() : z.number()
    else s = z.string().max(50000)
    if (!col.notNull) s = z.preprocess((v) => (v === '' ? null : v), s.nullable().optional())
    else if (col.hasDefault) s = s.optional() as z.ZodType
    else if (s instanceof z.ZodString) s = s.min(1, 'Champ obligatoire')
    shape[key] = s
  }
  const o = z.object(shape).strict()
  cache.set(entity, o)
  return o
}

const NON_NEGATIVE = ['sellPrice', 'unitPrice', 'regularPrice', 'shipping', 'packaging', 'customization', 'price', 'amount', 'revenue', 'goodsCost', 'shippingCost', 'stock', 'quantity', 'deliveryMin', 'deliveryMax', 'refundAmount', 'returnCost', 'spend', 'clicks', 'impressions', 'dailyBudget', 'bid', 'competitorsCount', 'observedSales', 'weightG']
function businessRules(entity: Entity, d: Record<string, unknown>) {
  for (const k of NON_NEGATIVE) if (typeof d[k] === 'number' && (d[k] as number) < 0) throw new UserError(`Valeur négative refusée : ${k}`)
  for (const k of ['reliability', 'demandIndex']) if (typeof d[k] === 'number' && ((d[k] as number) < 0 || (d[k] as number) > 100)) throw new UserError(`${k} doit être compris entre 0 et 100`)
  if (typeof d.rating === 'number' && ((d.rating as number) < 0 || (d.rating as number) > 5)) throw new UserError('La note doit être comprise entre 0 et 5')
  if (entity === 'supplierOffers' && typeof d.deliveryMin === 'number' && typeof d.deliveryMax === 'number' && d.deliveryMin > d.deliveryMax) throw new UserError('Le délai minimal dépasse le délai maximal')
  if (typeof d.notes === 'string' || typeof d.shipTo === 'string') {
    const t = `${d.notes ?? ''} ${d.shipTo ?? ''}`
    for (const m of t.match(/\b(?:\d[ -]?){13,19}\b/g) ?? []) if (luhn(m.replace(/\D/g, ''))) throw new UserError('Un numéro de carte bancaire semble présent : MarketPilot refuse de l’enregistrer.')
  }
}
export function luhn(n: string): boolean {
  let s = 0
  for (let i = 0; i < n.length; i++) { let d = +n[n.length - 1 - i]!; if (i % 2) { d *= 2; if (d > 9) d -= 9 } s += d }
  return n.length >= 13 && s % 10 === 0
}
export class UserError extends Error {}

export interface Cipher { enc(s: string): string; dec(s: string): string }

export class Repo {
  constructor(public db: Db, private cipher: Cipher) {}
  private t(e: Entity): AnyTable { return tables[e] as unknown as AnyTable }

  async list<E extends Entity>(e: E, limit = 20000): Promise<Row<E>[]> {
    const rows = (await this.db.orm.select().from(this.t(e)).orderBy(desc(this.t(e).createdAt)).limit(limit)) as Row<E>[]
    if (e === 'orders') for (const r of rows as Row<'orders'>[]) if (r.shipTo) r.shipTo = this.cipher.dec(r.shipTo)
    return rows
  }
  async get<E extends Entity>(e: E, id: string): Promise<Row<E> | undefined> {
    return (await this.db.orm.select().from(this.t(e)).where(eq(this.t(e).id, id)).limit(1))[0] as Row<E> | undefined
  }
  /** Coupé pendant l'initialisation pour ne pas noyer le journal. */
  journal = true
  async audit(entity: string, entityId: string | null, action: string, detail?: unknown) {
    if (!this.journal) return
    const now = new Date().toISOString()
    await this.db.orm.insert(tables.auditLogs).values({ id: randomUUID(), createdAt: now, updatedAt: now, entity, entityId, action, detail: detail === undefined ? null : JSON.stringify(detail).slice(0, 4000) })
  }

  /** Création ou mise à jour partielle. Validation stricte, historique, journal et recalcul du score. */
  async put<E extends Entity>(e: E, input: Record<string, unknown>, opts: { internal?: boolean } = {}): Promise<Row<E>> {
    if (READ_ONLY.has(e) && !opts.internal) throw new UserError('Table en lecture seule')
    const { id: rawId, createdAt: _c, updatedAt: _u, ...rest } = input
    const id = rawId === undefined || rawId === null ? null : z.string().min(1).max(100).parse(rawId)
    const old = id ? await this.get(e, id) : undefined
    const sch = schemaFor(e)
    const parsed = (old ? sch.partial() : sch).safeParse(rest)
    if (!parsed.success) { const i = parsed.error.issues[0]!; throw new UserError(`${i.path.join('.') || 'Donnée'} : ${i.message}`) }
    const data = parsed.data as Record<string, unknown>
    businessRules(e, old ? { ...(old as object), ...data } : data)
    if (e === 'products' && GATED.has(String(data.status)) && !GATED.has(String((old as Row<'products'> | undefined)?.status))) await this.gate(id, data)
    if (e === 'orders' && typeof data.shipTo === 'string' && data.shipTo) data.shipTo = this.cipher.enc(data.shipTo)
    const now = new Date().toISOString()
    const finalId = id ?? randomUUID()
    if (old) await this.db.orm.update(this.t(e)).set({ ...data, updatedAt: now } as never).where(eq(this.t(e).id, finalId))
    else await this.db.orm.insert(this.t(e)).values({ ...data, id: finalId, createdAt: now, updatedAt: now } as never)
    const row = (await this.get(e, finalId))!
    await this.after(e, old as Record<string, unknown> | undefined, row as unknown as Record<string, unknown>)
    if (!['bookmarks', 'notifications', 'priceHistory', 'productScores', 'userSettings'].includes(e))
      await this.audit(e, finalId, old ? 'modification' : 'création', e === 'orders' ? { champs: Object.keys(data) } : data)
    if (e === 'orders') { const r = row as Row<'orders'>; if (r.shipTo) r.shipTo = this.cipher.dec(r.shipTo) }
    return row
  }

  /** « Conforme et validé », « Prêt à publier » et « Publié » exigent des preuves suffisantes, quel que soit l'écran utilisé. */
  private async gate(id: string | null, data: Record<string, unknown>) {
    const p = id && (await this.get('products', id))
    if (!p) throw new UserError('Enregistrez d’abord le produit, son offre et ses sources avant de le valider.')
    const [suppliers, offers, sources, comparisons, s] = await Promise.all([this.list('suppliers'), this.list('supplierOffers'), this.list('productSources'), this.list('marketplaceComparisons'), this.settings()])
    const issues = validationIssues(enrich({ ...p, ...data } as Row<'products'>, { suppliers, offers, sources, comparisons }, s), sources)
    if (issues.length) throw new UserError(`${p.ref} ne peut pas être validé : ${issues.join(' ; ')}.`)
  }

  private async after(e: Entity, old: Record<string, unknown> | undefined, row: Record<string, unknown>) {
    if (e === 'supplierOffers') {
      const h = [['achat', 'unitPrice'], ['livraison', 'shipping'], ['stock', 'stock'], ['delai', 'deliveryMax']] as const
      for (const [kind, k] of h) {
        const before = (old?.[k] ?? null) as number | null, now = (row[k] ?? null) as number | null
        if (now !== null && before !== now) await this.put('priceHistory', { productId: row.productId, offerId: row.id, kind, oldValue: before, newValue: now }, { internal: true })
      }
      if (old) await this.offerAlerts(old as Row<'supplierOffers'>, row as Row<'supplierOffers'>)
    }
    if (e === 'products' && old?.sellPrice !== row.sellPrice && row.sellPrice != null)
      await this.put('priceHistory', { productId: row.id, offerId: null, kind: 'vente', oldValue: (old?.sellPrice ?? null) as number | null, newValue: row.sellPrice }, { internal: true })
    const pid = e === 'products' ? row.id : ['supplierOffers', 'productSources', 'marketplaceComparisons'].includes(e) ? row.productId : null
    if (typeof pid === 'string') await this.rescore(pid)
  }

  private async offerAlerts(old: Row<'supplierOffers'>, o: Row<'supplierOffers'>) {
    const p = await this.get('products', o.productId)
    if (!p) return
    const a = landedCost(old), b = landedCost(o)
    const day = new Date().toISOString().slice(0, 10)
    const route = `/produits/${p.id}`
    if (a != null && b != null && Math.abs(a - b) > 0.004) {
      const e = await this.enriched(p.id)
      const up = b > a
      const low = e?.margin != null && e.margin < (await this.settings()).minMargin
      await this.notify({ kind: up ? 'prix_hausse' : 'prix_baisse', severity: up && low ? 'critique' : up ? 'attention' : 'info', route, dedupe: `prix:${o.id}:${b}:${day}`,
        title: `${up ? 'Hausse' : 'Baisse'} du coût fournisseur : ${p.name}`, body: `${a.toFixed(2)} € → ${b.toFixed(2)} €. Nouvelle marge : ${e?.margin != null ? `${e.margin.toFixed(2)} €` : 'non calculable'}.${up && low ? ' Envisagez de modifier le prix de vente ou de suspendre l’annonce.' : ''}` })
    }
    if (old.stock !== 0 && o.stock === 0) await this.notify({ kind: 'rupture', severity: 'critique', route, dedupe: `rupture:${o.id}:${day}`, title: `Rupture de stock fournisseur : ${p.name}`, body: 'Suspendez l’annonce ou choisissez une autre offre.' })
    if (old.deliveryMax != null && o.deliveryMax != null && o.deliveryMax > old.deliveryMax) await this.notify({ kind: 'delai', severity: 'attention', route, dedupe: `delai:${o.id}:${o.deliveryMax}`, title: `Délai allongé : ${p.name}`, body: `${old.deliveryMax} → ${o.deliveryMax} jours.` })
  }

  onNotify: (n: { title: string; body: string | null }) => void = () => {}
  async notify(n: { kind: string; severity: 'info' | 'attention' | 'critique'; title: string; body: string; route: string; dedupe: string }): Promise<boolean> {
    const dup = await this.db.orm.select({ id: tables.notifications.id }).from(tables.notifications).where(eq(tables.notifications.dedupe, n.dedupe)).limit(1)
    if (dup.length) return false
    await this.put('notifications', n)
    this.onNotify(n)
    return true
  }

  async enriched(productId: string) {
    const [p, suppliers, offers, sources, comparisons, s] = await Promise.all([
      this.get('products', productId), this.list('suppliers'),
      this.db.orm.select().from(tables.supplierOffers).where(eq(tables.supplierOffers.productId, productId)),
      this.db.orm.select().from(tables.productSources).where(eq(tables.productSources.productId, productId)),
      this.db.orm.select().from(tables.marketplaceComparisons).where(eq(tables.marketplaceComparisons.productId, productId)), this.settings()])
    return p && enrich(p, { suppliers, offers, sources, comparisons }, s)
  }
  /** Historise le score uniquement lorsqu'il change. */
  async rescore(productId: string) {
    const e = await this.enriched(productId)
    if (!e) return
    const T = tables.productScores
    const last = (await this.db.orm.select().from(T).where(eq(T.productId, productId)).orderBy(desc(T.createdAt)).limit(1))[0]
    if (last && last.total === e.score.total && last.confidence === e.score.confidence && last.blocked === e.score.blocked) return
    await this.put('productScores', { productId, total: e.score.total, confidence: e.score.confidence, blocked: e.score.blocked, detail: JSON.stringify(e.score.criteria) }, { internal: true })
  }

  async remove(e: Entity, ids: string[]) {
    if (['auditLogs', 'userSettings', 'generatedImages'].includes(e)) throw new UserError('Suppression non autorisée ici')
    try { await this.db.orm.delete(this.t(e)).where(inArray(this.t(e).id, ids)) }
    catch (err) { if (/FOREIGN KEY/i.test(String((err as Error).cause ?? err))) throw new UserError('Élément utilisé ailleurs : supprimez d’abord les offres qui y sont liées.'); throw err }
    await this.audit(e, ids.length === 1 ? ids[0]! : null, 'suppression', { ids })
  }

  async settings(): Promise<AppSettings> {
    const r = await this.get('userSettings', 'app')
    const v = r ? (JSON.parse(r.value) as Partial<AppSettings>) : {}
    return { ...defaultSettings, ...v, weights: { ...defaultSettings.weights, ...v.weights } }
  }
  async setSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const n = settingsSchema.parse({ ...(await this.settings()), ...patch }) as AppSettings
    await this.put('userSettings', { id: 'app', value: JSON.stringify(n) }, { internal: true })
    return n
  }
}
const pct = z.number().min(0).max(100), money = z.number().min(0).max(1e9)
export const settingsSchema = z.object({
  theme: z.enum(['dark', 'light']), mode: z.enum(['manuel', 'assiste', 'connecte']), sellerName: z.string().max(200), country: z.string().max(3),
  vatRegime: z.enum(['none', 'franchise', 'normal']), vatRate: pct, serviceVatRate: pct, costsIncludeVat: z.boolean(),
  ebayFeePct: pct, ebayFeeFixed: money, amazonFeePct: pct, amazonFeeFixed: money, adPct: pct, fxPct: pct, minMargin: money, maxAcos: pct,
  staleDays: z.number().int().min(1).max(3650), startCash: z.number().min(-1e9).max(1e9), marginalTaxRate: pct.nullable(),
  weights: z.object({ demand: pct, profit: pct, competition: pct, supplier: pct, delivery: pct, risk: pct }).refine((w) => Object.values(w).reduce((a, b) => a + b, 0) > 0, 'Au moins une pondération doit être positive'),
  autoBackup: z.boolean(), checkUpdates: z.boolean(), nativeNotifications: z.boolean(), playful: z.boolean(), sidebarCollapsed: z.boolean(), maxAdRate: pct
})
