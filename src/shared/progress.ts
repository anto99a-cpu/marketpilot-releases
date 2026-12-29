/** Progression ludique : tout est déduit des données réelles, rien n'est enregistré à part ni inventé. */
import { orderMargin, validationIssues, type Enriched } from './derive.ts'
import { phases, type Phase, type Step } from './guide.ts'
import type { Listing, Order, Product, ProductSource } from './types.ts'

/** Une idée est triée dès qu'elle est gardée, écartée ou que le travail dessus a commencé. */
export const toSort = (p: Product) => !p.archived && !p.favorite && (p.status === 'a_rechercher' || p.status === 'incomplet')
export const isValid = (e: Enriched, sources: ProductSource[]) => !e.product.archived && ['valide', 'pret', 'publie'].includes(e.product.status) && !validationIssues(e, sources).length

export const POINTS = { step: 10, sort: 2, valid: 60, listing: 40, delivered: 20 }
export const LEVELS: [number, string][] = [[0, 'Curieux'], [80, 'Explorateur'], [200, 'Apprenti'], [400, 'Vendeur'], [700, 'Commerçant'], [1200, 'Pilote']]
export type TrophyId = 'pas' | 'regle' | 'nez' | 'tri' | 'enquete' | 'choix' | 'vitrine' | 'vente' | 'servi' | 'vert'
export interface Trophy { id: TrophyId; name: string; how: string; got: boolean; now: number; goal: number }
export interface ProgressInput { done: Set<string>; all: Enriched[]; sources: ProductSource[]; listings: Listing[]; orders: Order[] }

export function progress(d: ProgressInput) {
  const steps = phases.flatMap((p) => p.steps), nd = steps.filter((s) => d.done.has(s.id)).length
  const act = d.all.filter((e) => !e.product.archived), sorted = act.filter((e) => !toSort(e.product)).length, valid = d.all.filter((e) => isValid(e, d.sources)).length
  const active = d.listings.filter((l) => l.status === 'active').length, delivered = d.orders.filter((o) => o.status === 'livree')
  const points = nd * POINTS.step + sorted * POINTS.sort + valid * POINTS.valid + active * POINTS.listing + delivered.length * POINTS.delivered
  let level = 0; LEVELS.forEach(([min], i) => { if (points >= min) level = i })
  const from = LEVELS[level]![0], to = LEVELS[level + 1]?.[0] ?? null, p1 = phases[0]!.steps
  const t = (id: TrophyId, name: string, how: string, now: number, goal: number): Trophy => ({ id, name, how, now: Math.min(now, goal), goal, got: goal > 0 && now >= goal })
  return {
    points, level, name: LEVELS[level]![1], next: LEVELS[level + 1]?.[1] ?? null, toNext: to === null ? 0 : to - points, ratio: to === null ? 1 : (points - from) / (to - from), steps: { done: nd, total: steps.length }, sorted, left: act.length - sorted,
    trophies: [
      t('pas', 'Premier pas', 'Terminer une étape du parcours', nd, 1),
      t('nez', 'Fin nez', 'Trier 10 idées de produits', sorted, 10),
      t('tri', 'Grand tri', 'Trier toutes les idées', sorted, act.length),
      t('enquete', 'Enquête bouclée', 'Obtenir le prix et la livraison d’un fournisseur', act.filter((e) => e.cost != null).length, 1),
      t('regle', 'En règle', 'Terminer la première étape du parcours', p1.filter((s) => d.done.has(s.id)).length, p1.length),
      t('choix', 'Bon choix', 'Valider un produit', valid, 1),
      t('vitrine', 'Vitrine ouverte', 'Mettre une annonce en ligne', active, 1),
      t('vente', 'Première vente', 'Recevoir une commande', d.orders.length, 1),
      t('servi', 'Client servi', 'Livrer une commande', delivered.length, 1),
      t('vert', 'Dans le vert', 'Dégager une marge positive sur vos commandes livrées', delivered.reduce((a, o) => a + orderMargin(o), 0) > 0 ? 1 : 0, 1)
    ] satisfies Trophy[]
  }
}
/** Prochaine étape du parcours, dans l'ordre. */
export function nextStep(done: Set<string>): { phase: Phase; step: Step } | null {
  for (const phase of phases) for (const step of phase.steps) if (!done.has(step.id)) return { phase, step }
  return null
}

export interface QuestStep { id: string; title: string; why: string; done: boolean; go: 'edit' | 'offres' | 'sources' | 'marche' | 'score' | 'fournisseurs' }
/** Le chemin d'une fiche, de l'idée au produit validé. */
export function quest(e: Enriched, sources: ProductSource[], compared: boolean): QuestStep[] {
  const p = e.product, mine = sources.filter((x) => x.productId === p.id)
  return [
    { id: 'offre', title: 'Trouver un fournisseur', why: 'Notez son prix, la livraison et le délai. Sans cela, aucune marge ne peut être calculée.', done: e.cost != null && e.offer?.deliveryMax != null, go: 'offres' },
    { id: 'source', title: 'Vérifier la fiche du fournisseur', why: 'Ouvrez la page et confirmez dimensions, matière et quantité.', done: mine.some((x) => !x.isSearch && x.status === 'ok'), go: 'sources' },
    { id: 'marche', title: 'Comparer avec le marché', why: 'Confirmez au moins une annonce eBay ou Amazon strictement équivalente.', done: compared, go: 'marche' },
    { id: 'demande', title: 'Mesurer la demande', why: 'Relevez les ventes conclues sur 90 jours et le nombre de concurrents.', done: p.observedSales != null && p.competitorsCount != null, go: 'edit' },
    { id: 'prix', title: 'Fixer un prix qui rapporte', why: 'Choisissez un prix de vente qui laisse une marge positive.', done: p.sellPrice != null && (e.margin ?? 0) > 0, go: 'edit' },
    { id: 'colis', title: 'Confirmer le colis neutre', why: 'Demandez par écrit un colis neutre ou à votre nom, sans facture d’un tiers.', done: e.offer?.neutralPack === true || e.offer?.brandedPack === true, go: 'offres' },
    { id: 'fournisseur', title: 'Valider le fournisseur', why: 'Accord écrit, retours et fiabilité : passez sa fiche au statut « Validé ».', done: e.supplier?.status === 'valide', go: 'fournisseurs' },
    { id: 'valider', title: 'Valider le produit', why: 'Dernier contrôle avant de créer l’annonce.', done: isValid(e, sources), go: 'score' }
  ]
}
