import type { Enriched, AppSettings } from './derive.ts'
import { unitsForGoal } from './finance.ts'
import { suggestedRate } from './ads.ts'
import { supplierMessage, buildListing } from './listing.ts'
import type { Supplier } from './types.ts'

export interface AssistantContext { items: Enriched[]; suppliers: Supplier[]; settings: AppSettings; fixedMonthly: number }
export interface Answer { text: string; sources: string[]; assumptions: string[]; matched: boolean }

const eur = (n: number | null) => (n == null ? 'inconnu' : `${n.toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`)
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ')
const num = (q: string) => { const m = q.replace(/(\d)[\s\u00a0\u202f](?=\d{3})/g, '$1').match(/(\d+(?:[.,]\d+)?)/); return m ? Number(m[1]!.replace(',', '.')) : null }

/** Retrouve les produits cités, par référence ou par mots du nom. */
export function mentioned(q: string, items: Enriched[]): Enriched[] {
  const n = norm(q)
  const words = new Set(n.split(/[^a-z0-9]+/).filter((w) => w.length > 3))
  return items.map((e) => {
    const nn = norm(e.product.name)
    if (n.includes(nn) || new RegExp(`\\b${norm(e.product.ref)}\\b`).test(n)) return { e, r: 1 }
    const w = nn.split(/[^a-z0-9]+/).filter((x) => x.length > 3)
    return { e, r: w.length ? w.filter((x) => words.has(x)).length / w.length : 0 }
  }).filter((x) => x.r >= 0.6).sort((a, b) => b.r - a.r).map((x) => x.e)
}

export function localAnswer(question: string, c: AssistantContext): Answer {
  const q = norm(question)
  const active = c.items.filter((e) => !e.product.archived)
  const known = active.filter((e) => e.margin != null)
  const line = (e: Enriched) => `• ${e.product.ref} ${e.product.name} — score ${e.score.total}/100, confiance ${e.score.confidence} %, marge ${eur(e.margin)}`
  const ans = (text: string, sources: string[], assumptions: string[] = []): Answer => ({ text, sources, assumptions, matched: true })
  const feeHyp = `Frais eBay ${c.settings.ebayFeePct} % + ${c.settings.ebayFeeFixed} € et publicité ${c.settings.adPct} % par défaut (Paramètres)`
  const found = mentioned(question, active)
  const has = (...w: string[]) => w.some((x) => q.includes(x))

  if (has('strategie', 'plan de lancement', '30 jours')) {
    const top = [...active].filter((e) => !e.score.blocked).sort((a, b) => b.score.total - a.score.total || b.score.confidence - a.score.confidence).slice(0, 5)
    return ans(`Plan de lancement sur 30 jours\n\nJours 1 à 5 : terminer les étapes administratives de l'Assistant de lancement et créer le compte vendeur.\nJours 3 à 10 : contacter au moins trois fournisseurs pour ces candidats :\n${top.map(line).join('\n')}\nJours 8 à 15 : commander un échantillon des deux meilleurs, mesurer le délai réel et contrôler le colis.\nJours 14 à 18 : obtenir un accord écrit (vendeur officiel, facture neutre, retours) et les documents de conformité.\nJours 18 à 22 : publier 2 à 3 annonces, sans publicité, puis vérifier les coûts réels.\nJours 22 à 30 : tester une campagne générale sous le taux maximal rentable et suivre la trésorerie chaque jour.`, ['Produits, scores et confiance enregistrés dans MarketPilot'], ['Calendrier indicatif : les délais de vérification des comptes varient.'])
  }
  if (has('annonce') && has('genere', 'redige', 'cree', 'prepare', 'ecris')) {
    const e = found[0]
    if (!e) return ans('Précisez le produit par son nom ou sa référence (par exemple « annonce eBay pour MP-007 »).', [])
    const m = q.includes('amazon') ? 'amazon' as const : 'ebay' as const
    const l = buildListing({ product: e.product, marketplace: m, lang: 'fr', tone: 'neutre', highlights: [], offer: e.offer })
    return ans(`${l.title}\n\n${l.description}\n\nÀ compléter avant publication : ${l.missing.join(', ') || 'rien'}.`, [`Fiche ${e.product.ref}`], ['Annonce issue d’un modèle local, sans IA.'])
  }
  if (has('message', 'contacter')) {
    const e = found[0]
    return ans(supplierMessage(e?.product.name ?? '[nom du produit]', c.settings.sellerName), e ? [`Fiche ${e.product.ref}`] : [])
  }
  if (has('compare') ) {
    if (found.length < 2) return ans('Citez au moins deux produits par leur référence, par exemple « Compare MP-001, MP-007 et MP-028 ».', [])
    return ans(found.slice(0, 5).map((e) => `${e.product.ref} ${e.product.name}\n  Score ${e.score.total}/100 (${e.score.level}), confiance ${e.score.confidence} %\n  Coût rendu client ${eur(e.cost)}, prix ${eur(e.product.sellPrice)}, marge ${eur(e.margin)}\n  Risques : retour ${e.product.returnRisk ?? 'inconnu'}, réglementaire ${e.product.regulatoryRisk ?? 'inconnu'}`).join('\n\n'), found.slice(0, 5).map((e) => `Fiche ${e.product.ref}`), [feeHyp])
  }
  if (has('taux publicitaire', 'taux de pub', 'publicite', 'publicitaire')) {
    const l = (found.length ? found : known).filter((e) => e.maxAdPct != null).slice(0, 10)
    if (!l.length) return ans('Impossible à calculer : renseignez un prix de vente et une offre fournisseur complète (prix et livraison).', [])
    return ans(l.map((e) => { const s = suggestedRate(e.maxAdPct!, c.settings.maxAdRate); return `• ${e.product.ref} ${e.product.name} : ${e.maxAdPct!.toFixed(1)} % au maximum avant de perdre de l'argent${s ? `, ${s} % conseillé` : ', publicité déconseillée'}` }).join('\n'), ['Prix de vente et offre fournisseur retenue'], [feeHyp, 'Taux conseillé : moitié du maximum, plafonné dans les Paramètres.'])
  }
  if (has('tresorerie')) {
    const l = [...active].filter((e) => e.cost != null).sort((a, b) => b.cost! - a.cost!).slice(0, 5)
    return ans(l.length ? `Produits mobilisant le plus de trésorerie par commande :\n${l.map((e) => `• ${e.product.ref} ${e.product.name} : ${eur(e.cost)} à avancer`).join('\n')}` : 'Aucune offre fournisseur complète : le besoin de trésorerie ne peut pas être calculé.', ['Offres fournisseurs'], ['Paiement immédiat du fournisseur et versement ultérieur par la marketplace.'])
  }
  if (has('insuffisant', 'incomplet', 'manquant')) {
    const l = active.filter((e) => e.score.insufficient)
    return ans(`${l.length} produit(s) sur ${active.length} ont une confiance inférieure à 50 %.\n${l.slice(0, 10).map((e) => `• ${e.product.ref} ${e.product.name} (${e.score.confidence} %) : ${e.score.missing.slice(0, 4).join(', ')}`).join('\n')}${l.length > 10 ? `\n… et ${l.length - 10} autres` : ''}`, ['Indicateur de confiance de chaque fiche'])
  }
  if (has('colis neutre', 'neutre', 'blind')) {
    const l = c.suppliers.filter((s) => s.blindDropship)
    const maybe = c.suppliers.filter((s) => s.blindDropship == null && !s.isRetailer)
    return ans(`${l.length ? `Colis neutres confirmés :\n${l.map((s) => `• ${s.name}`).join('\n')}` : 'Aucun fournisseur n’a encore de colis neutre confirmé dans vos données.'}${maybe.length ? `\n\nÀ interroger : ${maybe.map((s) => s.name).join(', ')}.` : ''}`, ['Fiches fournisseurs'])
  }
  if (has('retirer', 'supprimer', 'abandonner')) {
    const l = active.filter((e) => e.score.blocked || (e.margin != null && e.margin < c.settings.minMargin))
    return ans(l.length ? `À retirer ou à renégocier :\n${l.map((e) => `• ${e.product.ref} ${e.product.name} : ${e.score.blocked ? e.score.blockReasons.join(', ') : `marge de ${eur(e.margin)} sous votre minimum de ${eur(c.settings.minMargin)}`}`).join('\n')}` : 'Aucun produit calculable n’est sous votre marge minimale ni bloqué.', ['Marges, blocages et marge minimale des Paramètres'], [feeHyp, `${active.length - known.length} produit(s) sans marge calculable ne sont pas évalués.`])
  }
  if (has('combien', 'atteindre', 'objectif') && num(q) != null) {
    const goal = num(q)!
    const l = (found.length ? found : [...known].sort((a, b) => b.margin! - a.margin!)).filter((e) => (e.margin ?? 0) > 0).slice(0, 5)
    if (!l.length) return ans('Aucun produit n’a de marge positive calculable. Complétez un prix de vente et une offre fournisseur.', [])
    return ans(`Pour ${eur(goal)} par mois après ${eur(c.fixedMonthly)} de charges fixes :\n${l.map((e) => `• ${e.product.ref} ${e.product.name} : ${unitsForGoal(goal, e.margin!, c.fixedMonthly)} ventes à ${eur(e.margin)} de marge`).join('\n')}`, ['Marges calculées et abonnements saisis dans les dépenses'], [feeHyp, 'Avant impôts et cotisations. Projection, pas une garantie.'])
  }
  if (has('marge') && num(q) != null) {
    const n = num(q)!
    const below = has('inferieure', 'moins de', 'sous')
    const l = known.filter((e) => (below ? e.margin! < n : e.margin! > n)).sort((a, b) => b.margin! - a.margin!)
    return ans(l.length ? l.map(line).join('\n') : `Aucun produit n’a une marge ${below ? 'inférieure' : 'supérieure'} à ${eur(n)}.`, ['Prix de vente et offre fournisseur retenue'], [feeHyp, `${active.length - known.length} produit(s) sans marge calculable sont exclus.`])
  }
  if (has('meilleur', 'interessant', 'top', 'potentiel')) {
    const n = num(q) ?? (has('cinq') ? 5 : has('dix') ? 10 : has('trois') ? 3 : 5)
    const l = [...active].filter((e) => !e.score.blocked).sort((a, b) => b.score.total - a.score.total || b.score.confidence - a.score.confidence).slice(0, n)
    return ans(`${l.map(line).join('\n')}${l.some((e) => e.score.insufficient) ? '\n\nAttention : ce classement repose en partie sur des données insuffisantes. Il ne démontre pas une rentabilité.' : ''}`, ['MarketPilot Score et indicateur de confiance'], [feeHyp])
  }
  return { matched: false, sources: [], assumptions: [], text: 'Je n’ai pas de réponse locale à cette question. Je sais répondre sur : meilleurs produits, marges, colis neutres, objectif de ventes, taux publicitaire, produits à retirer, trésorerie, données insuffisantes, annonces, messages fournisseurs, comparaisons et plan sur 30 jours. Configurez une IA dans Connexions API pour les questions libres.' }
}

/** Contexte envoyé à une IA externe : aucune donnée client, aucun secret. */
export function aiContext(c: AssistantContext): string {
  const l = c.items.filter((e) => !e.product.archived).map((e) => ({
    ref: e.product.ref, nom: e.product.name, categorie: e.product.category, statut: e.product.status, prix: e.product.sellPrice, cout_rendu: e.cost, marge: e.margin && Math.round(e.margin * 100) / 100,
    pub_max_pct: e.maxAdPct && Math.round(e.maxAdPct * 10) / 10, score: e.score.total, confiance_pct: e.score.confidence, manquant: e.score.missing, bloque: e.score.blockReasons, fournisseur: e.supplier?.name
  }))
  return JSON.stringify({ produits: l, fournisseurs: c.suppliers.map((s) => ({ nom: s.name, pays: s.country, colis_neutre: s.blindDropship, fiabilite: s.reliability, statut: s.status, detaillant: s.isRetailer })), hypotheses: { frais_ebay_pct: c.settings.ebayFeePct, frais_amazon_pct: c.settings.amazonFeePct, pub_pct: c.settings.adPct, regime_tva: c.settings.vatRegime, charges_fixes_mensuelles: c.fixedMonthly } })
}
