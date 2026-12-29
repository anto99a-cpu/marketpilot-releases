import { Bot, CircleHelp, Coins, Globe, House, Map, Package, Settings, Store, Truck, type LucideIcon } from 'lucide-react'

/** Un espace regroupe des pages : une entrée dans le menu, des onglets à l'intérieur. */
export interface Space { id: string; label: string; icon: LucideIcon; color: string; tabs: [string, string][]; tool?: boolean }
export const SPACES: Space[] = [
  { id: 'accueil', label: 'Accueil', icon: House, color: 'var(--acc)', tabs: [['/', 'Accueil']] },
  { id: 'parcours', label: 'Mon parcours', icon: Map, color: 'var(--h-violet)', tabs: [['/lancement', 'Mon parcours']] },
  { id: 'produits', label: 'Produits', icon: Package, color: 'var(--h-orange)', tabs: [['/gagnants', 'Idées'], ['/favoris', 'Favoris'], ['/produits', 'Catalogue'], ['/recherche/ebay', 'Chercher en ligne'], ['/fournisseurs', 'Fournisseurs'], ['/comparateur', 'Comparer les offres'], ['/concurrence', 'Concurrence']] },
  { id: 'vendre', label: 'Vendre', icon: Store, color: 'var(--h-pink)', tabs: [['/annonces', 'Mes annonces'], ['/annonces/creer', 'Créer une annonce'], ['/studio', 'Images'], ['/seo', 'Référencement'], ['/ebay-ads', 'Pub eBay'], ['/amazon-ads', 'Pub Amazon']] },
  { id: 'commandes', label: 'Commandes', icon: Truck, color: 'var(--h-blue)', tabs: [['/commandes', 'Commandes'], ['/logistique', 'Colis et messages'], ['/retours', 'Retours']] },
  { id: 'argent', label: 'Argent', icon: Coins, color: 'var(--h-green)', tabs: [['/chiffres', 'Mes chiffres'], ['/calculateur', 'Calculer une marge'], ['/simulateur', 'Simuler'], ['/tresorerie', 'Trésorerie'], ['/revenus', 'Revenus et dépenses'], ['/fiscalite', 'Impôts et TVA'], ['/objectifs', 'Objectifs'], ['/rapports', 'Rapports']] },
  { id: 'assistant', label: 'Assistant', icon: Bot, color: 'var(--h-teal)', tabs: [['/assistant', 'Assistant']], tool: true },
  { id: 'navigateur', label: 'Navigateur', icon: Globe, color: 'var(--h-teal)', tabs: [['/navigateur', 'Navigateur']], tool: true },
  { id: 'aide', label: 'Aide', icon: CircleHelp, color: 'var(--h-teal)', tabs: [['/guide', 'Aide']], tool: true },
  { id: 'reglages', label: 'Réglages', icon: Settings, color: 'var(--h-teal)', tabs: [['/parametres', 'Paramètres'], ['/connexions', 'Connexions'], ['/sauvegardes', 'Sauvegardes'], ['/notifications', 'Notifications']], tool: true }
]
/** Onglet actif : la recherche en ligne couvre trois sites, une fiche produit appartient au catalogue. */
export const tabOf = (path: string) => (path.startsWith('/recherche/') ? '/recherche/ebay' : path.startsWith('/produits/') ? '/produits' : path)
export const spaceOf = (path: string) => SPACES.find((s) => s.tabs.some(([to]) => to === tabOf(path))) ?? SPACES[0]!
