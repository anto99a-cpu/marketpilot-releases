import { type Candidate, type SeedTax, candidates, linkUrl, searchLinks, seedSuppliers, seedTax, RESEARCH_DATE } from '../shared/catalog.ts'
import type { Repo } from './repo.ts'

/** Base initiale : 50 candidats, fournisseurs à évaluer, paramètres fiscaux. Aucune vente ni offre fictive. */
export async function seed(repo: Repo) {
  if (await repo.get('userSettings', 'seeded')) return
  repo.journal = false
  try { await repo.db.tx(async () => {
    for (const s of seedSuppliers) await repo.put('suppliers', { ...s })
    for (const t of seedTax) await repo.put('taxSettings', { ...t })
    for (const c of candidates) await addCandidate(repo, c)
    await repo.put('userSettings', { id: 'seeded', value: RESEARCH_DATE }, { internal: true })
    await remember(repo)
  }) } finally { repo.journal = true }
  await repo.audit('application', null, 'base initiale', { produits: candidates.length })
}

async function addCandidate(repo: Repo, c: Candidate) {
  const priced = c.links.filter((l) => l[3] != null)
  const top = c.links.find((l) => l[6] != null)
  const p = await repo.put('products', {
    ref: `MP-${String(c.n).padStart(3, '0')}`, name: c.name, category: c.cat, status: priced.length ? 'incomplet' : 'a_rechercher', description: c.desc,
    keywords: c.fr, returnRisk: c.ret, regulatoryRisk: c.reg, regulatoryNote: c.regNote ?? null, seasonality: c.season ?? null, reviewsCount: top?.[6] ?? null, rating: top?.[5] ?? null,
    notes: 'Candidat de départ. Risques et saisonnalité : appréciation éditoriale à confirmer. Avis relevés sur le produit comparable le plus commenté.'
  })
  for (const l of c.links) {
    const kind = ({ amz: 'amazon', ali: 'aliexpress', cj: 'cj', alibaba: 'alibaba', ebay: 'ebay' } as const)[l[0]]
    const cur = l[0] === 'amz' ? 'EUR' : l[1] === '1005012005273932' ? 'EUR' : 'USD'
    await repo.put('productSources', { productId: p.id, kind, url: linkUrl(l), title: l[2], price: l[3] ?? null, currency: l[3] != null ? cur : null, packQty: l[4] ?? null, rating: l[5] ?? null, reviews: l[6] ?? null,
      note: l[3] != null ? `Prix indicatif lu dans un index de recherche le ${RESEARCH_DATE}, à confirmer sur la page.` : 'Fiche trouvée par recherche web ; prix non relevé.' })
    if (l[0] === 'amz' && l[3] != null) await repo.put('marketplaceComparisons', { productId: p.id, marketplace: 'amazon', url: linkUrl(l), title: l[2], price: l[3], packQty: l[4] ?? 1, reviews: l[6] ?? null, rating: l[5] ?? null, matchConfirmed: false, observedAt: RESEARCH_DATE, note: 'Prix indicatif, équivalence non vérifiée.' })
  }
  const s = searchLinks(c.fr, c.en)
  for (const [kind, url] of Object.entries(s)) if (kind === 'ebay_sold' || !c.links.some((l) => ({ amz: 'amazon', ali: 'aliexpress', cj: 'cj', alibaba: 'alibaba', ebay: 'ebay' })[l[0]] === kind))
    await repo.put('productSources', { productId: p.id, kind, url, title: `Recherche : ${kind.startsWith('a') && kind !== 'amazon' || kind === 'cj' ? c.en : c.fr}`, isSearch: true, note: 'Recherche générique, pas une fiche produit.' })
}

const refOf = (c: Candidate) => `MP-${String(c.n).padStart(3, '0')}`
const taxKey = (t: { year: number; key: string }) => `${t.year}:${t.key}`
const taxSign = (t: Pick<SeedTax, 'value' | 'label' | 'sourceUrl' | 'note'>) => JSON.stringify([t.value, t.label, t.sourceUrl, t.note])
interface Known { refs: string[]; suppliers: string[]; tax: Record<string, string> }
/** Contenu déjà proposé : un élément supprimé par l'utilisateur n'est donc jamais recréé. */
const remember = (repo: Repo) => repo.put('userSettings', { id: 'contenu', value: JSON.stringify({ refs: candidates.map(refOf), suppliers: seedSuppliers.map((s) => s.name), tax: Object.fromEntries(seedTax.map((t) => [taxKey(t), taxSign(t)])) } satisfies Known) }, { internal: true })
/** Bases créées par la version 1.0.0, qui ne gardait pas cette liste. */
const V100 = { count: 50, suppliers: 7, years: [2026, 2027] }

/** Après une mise à jour : ajoute les nouveautés du catalogue et actualise les repères fiscaux jamais modifiés à la main. */
export async function syncContent(repo: Repo): Promise<{ added: number; updated: number }> {
  const row = await repo.get('userSettings', 'contenu')
  const known: Known = row ? (JSON.parse(row.value) as Known) : { refs: candidates.filter((c) => c.n <= V100.count).map(refOf), suppliers: seedSuppliers.slice(0, V100.suppliers).map((s) => s.name), tax: {} }
  const [products, suppliers, taxes] = [await repo.list('products'), await repo.list('suppliers'), await repo.list('taxSettings')]
  const out = { added: 0, updated: 0 }
  repo.journal = false
  try { await repo.db.tx(async () => {
    for (const c of candidates) if (!known.refs.includes(refOf(c)) && !products.some((p) => p.ref === refOf(c))) { await addCandidate(repo, c); out.added++ }
    for (const s of seedSuppliers) if (!known.suppliers.includes(s.name) && !suppliers.some((x) => x.name === s.name)) { await repo.put('suppliers', { ...s }); out.added++ }
    for (const t of seedTax) {
      const cur = taxes.find((x) => taxKey(x) === taxKey(t)), before = known.tax[taxKey(t)]
      const seen = row ? before !== undefined : V100.years.includes(t.year)
      if (!cur) { if (!seen) { await repo.put('taxSettings', { ...t }); out.added++ } continue }
      const untouched = before !== undefined ? taxSign(cur as SeedTax) === before : cur.createdAt === cur.updatedAt
      if (untouched && taxSign(cur as SeedTax) !== taxSign(t)) { await repo.put('taxSettings', { id: cur.id, ...t }); out.updated++ }
    }
    await remember(repo)
  }) } finally { repo.journal = true }
  if (out.added || out.updated) await repo.audit('application', null, 'nouveautés ajoutées', out)
  return out
}
