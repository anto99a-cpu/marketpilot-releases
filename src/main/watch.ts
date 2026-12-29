import type { Repo } from './repo.ts'
import { enrich, ymd } from '../shared/derive.ts'
import { acos } from '../shared/ads.ts'

/** Contrôles locaux : exécutés au démarrage, à la demande et toutes les 30 min tant que l'application est ouverte. */
export async function runChecks(repo: Repo, now = new Date()): Promise<number> {
  const [products, suppliers, offers, sources, comparisons, orders, payouts, listings, campaigns, metrics, tax, s] = await Promise.all([
    repo.list('products'), repo.list('suppliers'), repo.list('supplierOffers'), repo.list('productSources'), repo.list('marketplaceComparisons'), repo.list('orders'), repo.list('payouts'),
    repo.list('marketplaceListings'), repo.list('advertisingCampaigns'), repo.list('advertisingMetrics'), repo.list('taxSettings'), repo.settings()])
  const today = ymd(now), week = `${now.getFullYear()}-${Math.floor((now.getTime() - Date.UTC(now.getFullYear(), 0, 1)) / 6048e5)}`
  let n = 0
  const add = async (kind: string, severity: 'info' | 'attention' | 'critique', title: string, body: string, route: string, key: string) => { if (await repo.notify({ kind, severity, title, body, route, dedupe: `${kind}:${key}` })) n++ }
  const d = { suppliers, offers, sources, comparisons }
  for (const p of products) {
    if (p.archived || p.status === 'rejete') continue
    const e = enrich(p, d, s)
    const live = ['valide', 'pret', 'publie'].includes(p.status) || listings.some((l) => l.productId === p.id && l.status === 'active')
    if (e.margin != null && e.margin < s.minMargin && live) await add('marge', 'critique', `Marge insuffisante : ${p.name}`, `Marge estimée de ${e.margin.toFixed(2)} €, minimum fixé à ${s.minMargin} €.`, `/produits/${p.id}`, `${p.id}:${e.margin.toFixed(2)}`)
    if (live && e.offer && (!e.offer.checkedAt || now.getTime() - Date.parse(e.offer.checkedAt) > s.staleDays * 864e5)) await add('donnees_anciennes', 'attention', `Données à rafraîchir : ${p.name}`, `Offre fournisseur non vérifiée depuis plus de ${s.staleDays} jours.`, `/produits/${p.id}`, `${p.id}:${week}`)
    if (e.score.blocked && live) await add('bloque', 'critique', `Produit bloqué mais actif : ${p.name}`, e.score.blockReasons.join(', '), `/produits/${p.id}`, p.id)
    if (!e.score.blocked && !e.score.insufficient && e.score.total >= 70 && !live) await add('opportunite', 'info', `Opportunité : ${p.name}`, `Score ${e.score.total}/100, confiance ${e.score.confidence} %.`, `/produits/${p.id}`, `${p.id}:${e.score.total}`)
  }
  const toCheck = products.filter((p) => p.status === 'echantillon' || p.status === 'contacter')
  if (toCheck.length) await add('a_verifier', 'info', `${toCheck.length} produit(s) attendent une action`, 'Fournisseur à contacter ou échantillon à vérifier.', '/produits', `${week}:${toCheck.length}`)
  for (const o of orders) if (o.dueAt && o.dueAt.slice(0, 10) < today && !['livree', 'remboursee', 'retour', 'litige'].includes(o.status)) await add('retard', 'critique', `Commande en retard : ${o.number}`, `Livraison attendue le ${o.dueAt.slice(0, 10)}.`, '/commandes', o.id)
  for (const p of payouts) if (p.status !== 'recu' && p.expectedAt && p.expectedAt.slice(0, 10) <= today) await add('versement', 'attention', `Versement ${p.marketplace} attendu`, `${p.amount.toFixed(2)} € prévus le ${p.expectedAt.slice(0, 10)}. Vérifiez votre compte.`, '/tresorerie', p.id)
  for (const c of campaigns.filter((x) => x.status === 'active')) {
    const m = metrics.filter((x) => x.campaignId === c.id && !x.negative)
    const a = acos(m.reduce((q, x) => q + x.spend, 0), m.reduce((q, x) => q + x.revenue, 0)), spend = m.reduce((q, x) => q + x.spend, 0)
    if ((a != null && a > s.maxAcos) || (a == null && spend > 10)) await add('pub', 'attention', `Publicité trop coûteuse : ${c.name}`, a == null ? `${spend.toFixed(2)} € dépensés sans vente attribuée.` : `ACoS de ${a.toFixed(1)} %, plafond de ${s.maxAcos} %.`, c.marketplace === 'ebay' ? '/ebay-ads' : '/amazon-ads', `${c.id}:${week}`)
  }
  const broken = sources.filter((x) => x.status === 'casse' && !x.isSearch)
  if (broken.length) await add('lien', 'attention', `${broken.length} lien(s) indisponible(s)`, 'Remplacez ou archivez les fiches concernées.', '/produits', broken.map((x) => x.id).sort().join().slice(0, 200))
  // Échéances de TVA : rappels génériques, à confirmer dans l'espace fiscal.
  if (s.vatRegime === 'normal' && [1, 4, 7, 10].includes(now.getMonth() + 1) && now.getDate() <= 25) await add('echeance', 'attention', 'Déclaration de TVA trimestrielle', 'Vérifiez la date limite officielle auprès du SPF Finances ou de votre comptable.', '/fiscalite', `tva:${now.getFullYear()}-${now.getMonth()}`)
  if (s.vatRegime === 'franchise' && now.getMonth() < 3) await add('echeance', 'info', 'Listing annuel des clients assujettis', 'Vérifiez si vous devez le déposer et sa date limite auprès du SPF Finances.', '/fiscalite', `listing:${now.getFullYear()}`)
  const cur = tax.filter((t) => t.year === now.getFullYear())
  if (!cur.length || cur.some((t) => t.value == null)) await add('echeance', 'attention', `Paramètres fiscaux ${now.getFullYear()} à compléter`, 'Certains montants officiels ne sont pas renseignés pour l’année en cours.', '/fiscalite', `tax:${now.getFullYear()}`)
  return n
}
