import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ExcelJS from 'exceljs'
import { zipSync } from 'fflate'
import { openDb, type Db } from '../../src/main/db.ts'
import { Repo, luhn } from '../../src/main/repo.ts'
import { seed, syncContent } from '../../src/main/seed.ts'
import { runChecks } from '../../src/main/watch.ts'
import { createBackup, prepareRestore, swapIn, type Paths } from '../../src/main/backup.ts'
import { toCsv, toHtml, toXlsx } from '../../src/main/exporter.ts'
import { validationIssues, financeSummary, forecast, periodOf } from '../../src/shared/derive.ts'
import { mapColumns, ORDER_COLUMNS, parseDate, parseNumber, safeCell } from '../../src/shared/csv.ts'
import { buildListing, buildImagePrompt, fit } from '../../src/shared/listing.ts'
import { localAnswer, aiContext } from '../../src/shared/assistant.ts'
import { computeScore } from '../../src/shared/score.ts'

let dir: string, db: Db, repo: Repo, p: Paths
const cipher = { enc: (s: string) => `enc:${Buffer.from(s).toString('base64')}`, dec: (s: string) => Buffer.from(s.slice(4), 'base64').toString() }
// La base semée est préparée une fois puis copiée pour chaque test.
let template: string
beforeAll(async () => {
  template = mkdtempSync(join(tmpdir(), 'mpt-')); const d = await openDb(join(template, 't.db'), 'drizzle'); await seed(new Repo(d, cipher)); d.close()
})
afterAll(() => rmSync(template, { recursive: true, force: true }))
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'mp-')); p = { root: dir, db: join(dir, 'marketpilot.db'), images: join(dir, 'images'), backups: join(dir, 'b') }
  mkdirSync(p.images); copyFileSync(join(template, 't.db'), p.db); db = await openDb(p.db, 'drizzle'); repo = new Repo(db, cipher)
})
afterEach(() => { repo.db.close(); rmSync(dir, { recursive: true, force: true }) })
const product = async (ref = 'MP-001') => (await repo.list('products')).find((x) => x.ref === ref)!
async function complete() {
  const pr = await product()
  const s = await repo.put('suppliers', { name: 'Grossiste Test', status: 'valide', reliability: 90, blindDropship: true })
  const o = await repo.put('supplierOffers', { productId: pr.id, supplierId: s.id, unitPrice: 4, shipping: 2, deliveryMin: 2, deliveryMax: 5, stock: 50, neutralPack: true, checkedAt: new Date().toISOString() })
  await repo.put('products', { id: pr.id, sellPrice: 25, dimensions: '20 x 10 cm', materials: 'ABS', competitorsCount: 20, observedSales: 400, selectedOfferId: o.id })
  return { pr, s, o }
}

describe('base et règles', () => {
  it('sème 50 candidats sans vente ni offre fictive, une seule fois', async () => {
    await seed(repo)
    const l = await repo.list('products')
    expect(l).toHaveLength(50); expect(new Set(l.map((x) => x.ref)).size).toBe(50)
    expect(l.every((x) => ['incomplet', 'a_rechercher'].includes(x.status))).toBe(true)
    for (const e of ['orders', 'supplierOffers', 'marketplaceListings', 'financialTransactions'] as const) expect(await repo.list(e)).toHaveLength(0)
    const src = await repo.list('productSources')
    expect(src.every((s) => s.status === 'non_verifie')).toBe(true)
    expect(src.filter((s) => /\/s\?k=|SearchText|_nkw=|\/w\/wholesale|\/search\//.test(s.url)).every((s) => s.isSearch)).toBe(true)
    expect(src.filter((s) => s.isSearch).every((s) => s.price === null)).toBe(true)
  })
  it('crée, modifie, supprime et persiste après fermeture', async () => {
    const n = await repo.put('products', { ref: 'X-1', name: 'Test', category: 'Divers' })
    await repo.put('products', { id: n.id, name: 'Test modifié' })
    repo.db.close(); repo.db = await openDb(p.db, 'drizzle')
    expect((await repo.get('products', n.id))?.name).toBe('Test modifié')
    await repo.remove('products', [n.id])
    expect(await repo.get('products', n.id)).toBeUndefined()
    expect((await repo.list('auditLogs')).filter((a) => a.entityId === n.id).map((a) => a.action).sort()).toEqual(['création', 'modification', 'suppression'].sort())
  })
  it('refuse les données invalides', async () => {
    await expect(repo.put('products', { ref: 'Y', name: '', category: 'a' })).rejects.toThrow()
    await expect(repo.put('products', { ref: 'Y', name: 'a', category: 'a', sellPrice: -2 })).rejects.toThrow(/négative/)
    await expect(repo.put('products', { ref: 'Y', name: 'a', category: 'a', inconnu: 1 })).rejects.toThrow()
    await expect(repo.put('products', { ref: 'MP-001', name: 'a', category: 'a' })).rejects.toThrow()
    await expect(repo.put('productSources', { productId: (await product()).id, kind: 'ebay', url: 'javascript:alert(1)' })).rejects.toThrow(/Adresse/)
    await expect(repo.put('auditLogs', { entity: 'x', action: 'y' })).rejects.toThrow(/lecture seule/)
  })
  it('résiste aux injections SQL', async () => {
    const s = "'); DROP TABLE products; --"
    const n = await repo.put('products', { ref: s, name: s, category: 'a' })
    expect((await repo.get('products', n.id))?.name).toBe(s); expect((await repo.list('products')).length).toBe(51)
  })
  it('annule entièrement une transaction en échec', async () => {
    await expect(db.tx(async () => { await repo.put('products', { ref: 'Z', name: 'z', category: 'z' }); throw new Error('stop') })).rejects.toThrow('stop')
    expect((await repo.list('products')).some((x) => x.ref === 'Z')).toBe(false)
  })
  it('chiffre les coordonnées et refuse une carte bancaire', async () => {
    const o = await repo.put('orders', { number: '1', marketplace: 'ebay', orderedAt: '2026-12-01', shipTo: 'Jean Test' })
    expect(o.shipTo).toBe('Jean Test')
    expect((db.raw.prepare('SELECT ship_to s FROM orders').get() as { s: string }).s).toMatch(/^enc:/)
    expect(JSON.stringify(await repo.list('auditLogs'))).not.toContain('Jean Test')
    expect(luhn('4242424242424242')).toBe(true)
    await expect(repo.put('orders', { id: o.id, notes: '4242 4242 4242 4242' })).rejects.toThrow(/carte/)
  })
})

describe('offres, scores, alertes', () => {
  it('historise le prix, recalcule la marge et alerte', async () => {
    const { pr, o } = await complete()
    const before = (await repo.enriched(pr.id))!
    await repo.put('supplierOffers', { id: o.id, unitPrice: 14, stock: 0 })
    const after = (await repo.enriched(pr.id))!
    expect(before.margin! - after.margin!).toBeCloseTo(10, 6)
    expect((await repo.list('priceHistory')).some((h) => h.kind === 'achat' && h.oldValue === 4 && h.newValue === 14)).toBe(true)
    const k = (await repo.list('notifications')).map((n) => n.kind)
    expect(k).toContain('prix_hausse'); expect(k).toContain('rupture')
  })
  it('un candidat sans données n’obtient jamais un bon score', async () => {
    const e = (await repo.enriched((await product('MP-017')).id))!
    expect(e.score.insufficient).toBe(true); expect(e.score.total).toBeLessThan(40); expect(e.score.level).toBe('Données insuffisantes')
  })
  it('bloque un produit non conforme ou acheté chez un détaillant', async () => {
    const { pr, o } = await complete()
    expect((await repo.enriched(pr.id))!.score.blocked).toBe(false)
    const ali = (await repo.list('suppliers')).find((s) => s.isRetailer)!
    await repo.put('supplierOffers', { id: o.id, supplierId: ali.id })
    const e = (await repo.enriched(pr.id))!
    expect(e.score.blocked).toBe(true); expect(e.score.level).toBe('Bloqué'); expect(validationIssues(e, await repo.list('productSources')).length).toBeGreaterThan(0)
  })
  it('refuse la validation sans preuves, puis l’accepte une fois le dossier complet', async () => {
    const { pr } = await complete()
    await expect(repo.put('products', { id: pr.id, status: 'valide' })).rejects.toThrow(/source directe/)
    await expect(repo.put('products', { ref: 'N', name: 'n', category: 'c', status: 'publie' })).rejects.toThrow(/Enregistrez/)
    const src = (await repo.list('productSources')).find((s) => s.productId === pr.id && !s.isSearch)!
    await repo.put('productSources', { id: src.id, status: 'ok', checkedAt: new Date().toISOString() })
    const c = (await repo.list('marketplaceComparisons')).find((x) => x.productId === pr.id)
    if (c) await repo.put('marketplaceComparisons', { id: c.id, matchConfirmed: true })
    expect((await repo.put('products', { id: pr.id, status: 'valide' })).status).toBe('valide')
  })
  it('score parfait = 100 et pondérations modifiables', async () => {
    const { pr } = await complete()
    const e = (await repo.enriched(pr.id))!
    const x = { ...e.product, observedSales: 1000, competitorsCount: 5, returnRisk: 'faible' as const, regulatoryRisk: 'faible' as const }
    const ctx = { product: x, offer: { ...e.offer!, deliveryMax: 3 }, supplier: { ...e.supplier!, reliability: 100 }, sources: [{ ...(await repo.list('productSources'))[0]!, kind: 'cj' as const, isSearch: false, status: 'ok' as const }], comparisons: [{ ...(await repo.list('marketplaceComparisons'))[0]!, matchConfirmed: true }], margin: 12, marginRate: 40 }
    const s = computeScore(ctx); expect(s.total).toBe(100); expect(s.confidence).toBe(100); expect(s.level).toBe('Potentiel excellent')
    expect(computeScore({ ...ctx, margin: 0, marginRate: 0 }, { demand: 0, profit: 100, competition: 0, supplier: 0, delivery: 0, risk: 0 }).total).toBe(0)
  })
  it('contrôles : retard, versement, pub ; sans doublon', async () => {
    await repo.put('orders', { number: 'R1', marketplace: 'ebay', orderedAt: '2026-01-01', dueAt: '2026-01-10' })
    await repo.put('payouts', { marketplace: 'ebay', amount: 10, expectedAt: '2026-01-05' })
    const c = await repo.put('advertisingCampaigns', { name: 'C', marketplace: 'ebay', type: 'prioritaire', status: 'active' })
    await repo.put('advertisingMetrics', { campaignId: c.id, date: '2026-01-01', spend: 50, revenue: 100, orders: 1, clicks: 10 })
    expect(await runChecks(repo)).toBeGreaterThanOrEqual(3)
    expect(await runChecks(repo)).toBe(0)
    const k = (await repo.list('notifications')).map((n) => n.kind); for (const x of ['retard', 'versement', 'pub']) expect(k).toContain(x)
  })
})

describe('sauvegarde et restauration', () => {
  it('restaure exactement l’état sauvegardé, images comprises', async () => {
    writeFileSync(join(p.images, 'a.png'), 'img')
    const b = await createBackup(db, p)
    await repo.remove('products', [(await product()).id]); rmSync(join(p.images, 'a.png'))
    const r = prepareRestore(b.path, p); expect(r.products).toBe(50)
    db.close(); swapIn(r.staged, p); repo.db = await openDb(p.db, 'drizzle')
    expect(await repo.list('products')).toHaveLength(50); expect(readFileSync(join(p.images, 'a.png'), 'utf8')).toBe('img')
  })
  it('refuse une archive invalide sans toucher aux données', async () => {
    const f = join(dir, 'x.mpbackup'); writeFileSync(f, 'n’importe quoi'); expect(() => prepareRestore(f, p)).toThrow(/lisible/)
    writeFileSync(f, zipSync({ 'marketpilot.db': Buffer.from('pas une base') })); expect(() => prepareRestore(f, p)).toThrow(/refusée/)
    expect(await repo.list('products')).toHaveLength(50)
  })
  it('ignore les chemins piégés', async () => {
    const b = await createBackup(db, p)
    const { unzipSync } = await import('fflate')
    writeFileSync(b.path, zipSync({ ...unzipSync(readFileSync(b.path)), 'images/../../evil.png': Buffer.from('x') }))
    prepareRestore(b.path, p); expect(existsSync(join(dir, '..', 'evil.png'))).toBe(false); expect(existsSync(join(dir, 'evil.png'))).toBe(false)
  })
})

describe('import, export, textes', () => {
  const sheet = { name: 'Produits', columns: [{ key: 'n', label: 'Nom' }, { key: 'p', label: 'Prix' }], rows: [{ n: '=HYPERLINK("x")', p: 12.5 }] }
  it('nombres et dates belges', () => {
    expect(parseNumber('1.234,50 €')).toBe(1234.5); expect(parseNumber('1,234.50')).toBe(1234.5); expect(parseNumber('12,5')).toBe(12.5); expect(parseNumber('abc')).toBeNull()
    expect(parseDate('31/12/2026')).toBe('2026-12-31'); expect(parseDate('31/02/2026')).toBeNull(); expect(parseDate('2026-01-05T10:00')).toBe('2026-01-05')
    expect(mapColumns(['Numéro de commande', 'Quantité'], ORDER_COLUMNS)).toEqual({ number: 'Numéro de commande', quantity: 'Quantité' })
  })
  it('neutralise les formules et produit un XLSX lisible', async () => {
    expect(safeCell('=1+1')).toBe("'=1+1"); expect(safeCell('-5')).toBe('-5'); expect(toCsv(sheet)).toContain("'=HYPERLINK"); expect(toCsv(sheet)).toContain('12,5')
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load((await toXlsx([sheet])) as never)
    expect(wb.worksheets[0]!.getCell('B2').value).toBe(12.5); expect(wb.worksheets[0]!.getCell('A2').type).toBe(ExcelJS.ValueType.String)
    expect(toHtml('t', [{ ...sheet, rows: [{ n: '<script>', p: 1 }] }])).not.toContain('<script>')
  })
  it('annonces dans les limites, sans propriété inventée', async () => {
    const pr = { ...(await product()), features: 'Longue caractéristique très détaillée '.repeat(10) }
    for (const marketplace of ['ebay', 'amazon'] as const) for (const lang of ['fr', 'en', 'nl', 'de', 'es', 'it'] as const) {
      const l = buildListing({ product: pr, marketplace, lang, tone: 'neutre', highlights: [] })
      expect(l.title.length).toBeLessThanOrEqual(marketplace === 'ebay' ? 80 : 200); expect(l.missing).toContain('Matières'); expect(l.description).not.toMatch(/undefined|null/)
    }
    expect(buildListing({ product: pr, marketplace: 'ebay', lang: 'fr', tone: 'neutre', highlights: ['certifié CE', 'pour PlayStation'] }).warnings.join()).toMatch(/playstation/)
    expect(fit('un deux trois', 8)).toBe('un deux')
    expect(buildImagePrompt(pr, 'infographie', 'infographie')).toContain('Do not add any text')
  })
  it('assistant local : réponses sourcées', async () => {
    const { pr } = await complete()
    const ctx = { items: await Promise.all((await repo.list('products')).map(async (x) => (await repo.enriched(x.id))!)), suppliers: await repo.list('suppliers'), settings: await repo.settings(), fixedMonthly: 0 }
    const m = ctx.items.find((x) => x.product.id === pr.id)!.margin!
    const ask = (q: string) => localAnswer(q, ctx)
    expect(ask('Quels produits ont une marge supérieure à 10 € ?').text).toContain('MP-001')
    expect(ask('Combien dois-je vendre pour atteindre 2 000 € de marge mensuelle ?').text).toContain(`${Math.ceil(2000 / m)} ventes`)
    expect(ask('Quels fournisseurs proposent des colis neutres ?').text).toContain('Grossiste Test')
    for (const q of ['Quels sont mes cinq produits les plus intéressants ?', 'Quel taux publicitaire maximal puis-je utiliser ?', 'Quels produits dois-je retirer ?', 'Quels produits nécessitent trop de trésorerie ?', 'Quels produits ont des données insuffisantes ?', 'Génère une annonce eBay pour MP-001', 'Prépare un message pour contacter ce fournisseur', 'Compare MP-001, MP-002 et MP-003', 'Prépare une stratégie de lancement sur 30 jours']) expect(ask(q).matched, q).toBe(true)
    expect(ask('Quelle heure est-il ?').matched).toBe(false)
    expect(aiContext(ctx)).not.toMatch(/shipTo|ship_to/)
  })
  it('synthèse financière et prévision', async () => {
    const o = await repo.put('orders', { number: 'F1', marketplace: 'ebay', orderedAt: '2026-06-10', revenue: 25, goodsCost: 6, shippingCost: 2, marketplaceFees: 3.5, adCost: 1.25, status: 'livree' })
    const t = await repo.put('financialTransactions', { date: '2026-06-01', kind: 'depense', category: 'abonnement', label: 'x', amount: 5 })
    const f = financeSummary({ orders: [o], items: [], transactions: [t], payouts: [] }, { from: '2026-06-01', to: '2026-06-30' }, { startCash: 100 })
    expect(f.margin).toBe(12.25); expect(f.profit).toBe(7.25); expect(f.cash).toBe(87)
    expect(forecast([o], new Date('2026-06-15'))).toBeNull()
    expect(periodOf('trimestre', new Date(2026, 4, 5))).toEqual({ from: '2026-04-01', to: '2026-06-30' }); expect(periodOf('semaine', new Date(2026, 11, 29))).toEqual({ from: '2026-12-28', to: '2027-01-03' })
  })
  it('mise à jour du contenu : ajoute, actualise l’intact, respecte les choix de l’utilisateur', async () => {
    expect(await syncContent(repo)).toEqual({ added: 0, updated: 0 })
    const k = JSON.parse((await repo.get('userSettings', 'contenu'))!.value) as { refs: string[]; suppliers: string[]; tax: Record<string, string> }
    const prods = await repo.list('products'), tax = await repo.list('taxSettings'), at = (y: number, key: string) => tax.find((t) => t.year === y && t.key === key)!
    // Simule une ancienne version : MP-050 et un seuil n'existaient pas encore, un autre seuil avait une ancienne valeur.
    await repo.remove('products', [prods.find((x) => x.ref === 'MP-050')!.id, prods.find((x) => x.ref === 'MP-049')!.id])
    await repo.remove('taxSettings', [at(2027, 'tva_franchise').id])
    k.refs = k.refs.filter((x) => x !== 'MP-050'); delete k.tax['2027:tva_franchise']
    const old = await repo.put('taxSettings', { id: at(2026, 'tva_franchise').id, value: 24000 }); k.tax['2026:tva_franchise'] = JSON.stringify([old.value, old.label, old.sourceUrl, old.note])
    await repo.put('taxSettings', { id: at(2026, 'bce_cout').id, value: 99 }) // choix de l'utilisateur
    await repo.put('userSettings', { id: 'contenu', value: JSON.stringify(k) }, { internal: true })
    expect(await syncContent(repo)).toEqual({ added: 2, updated: 1 })
    const refs = (await repo.list('products')).map((x) => x.ref), t2 = await repo.list('taxSettings')
    expect(refs).toContain('MP-050'); expect(refs).not.toContain('MP-049') // supprimé par l'utilisateur
    expect(t2.find((t) => t.year === 2026 && t.key === 'tva_franchise')!.value).toBe(25000); expect(t2.find((t) => t.key === 'bce_cout' && t.year === 2026)!.value).toBe(99)
    expect(await syncContent(repo)).toEqual({ added: 0, updated: 0 })
  })
})
