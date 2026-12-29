import { Component, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link as RLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Bell, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun } from 'lucide-react'
import { SPACES, spaceOf, tabOf, type Space } from './nav.ts'
import { LevelChip, Party, tint } from './components/play.tsx'
import { UpdateButton } from './components/update.tsx'
import { act, setSettings, useList, useSettings } from './lib/mp.ts'
import { Button, cn, ConfirmHost, Dialog, Empty, IconButton, Input, Tip, TooltipProvider } from './components/ui.tsx'
import { Home } from './pages/home.tsx'

const l = <K extends string>(f: () => Promise<Record<K, React.ComponentType>>, k: K) => lazy(async () => ({ default: (await f())[k] }))
const products = () => import('./pages/products.tsx'), research = () => import('./pages/research.tsx'), selling = () => import('./pages/selling.tsx'), sales = () => import('./pages/sales.tsx'), finance = () => import('./pages/finance.tsx'), ads = () => import('./pages/ads.tsx'), guide = () => import('./pages/guide.tsx'), admin = () => import('./pages/admin.tsx')
const routes: [string, React.ComponentType][] = [
  ['/', Home], ['/chiffres', l(() => import('./pages/dashboard.tsx'), 'Dashboard')], ['/lancement', l(guide, 'Launch')], ['/guide', l(guide, 'Guide')], ['/objectifs', l(finance, 'Goals')],
  ['/navigateur', l(() => import('./pages/browser.tsx'), 'Browser')], ['/assistant', l(() => import('./pages/assistant.tsx'), 'Assistant')],
  ['/gagnants', l(products, 'Winners')], ['/produits', l(products, 'Catalog')], ['/favoris', l(products, 'Favorites')], ['/produits/:id', l(() => import('./pages/product.tsx'), 'ProductPage')],
  ['/recherche/:source', l(research, 'Research')], ['/comparateur', l(research, 'Comparator')], ['/concurrence', l(research, 'Competition')],
  ['/annonces/creer', l(selling, 'ListingCreator')], ['/annonces', l(selling, 'Listings')], ['/seo', l(selling, 'Seo')],
  ['/commandes', l(sales, 'Orders')], ['/fournisseurs', l(sales, 'Suppliers')], ['/logistique', l(sales, 'Logistics')], ['/retours', l(sales, 'Returns')],
  ['/ebay-ads', l(ads, 'EbayAds')], ['/amazon-ads', l(ads, 'AmazonAds')], ['/studio', l(() => import('./pages/studio.tsx'), 'Studio')],
  ['/calculateur', l(finance, 'CalculatorPage')], ['/simulateur', l(finance, 'Simulator')], ['/tresorerie', l(finance, 'Cash')], ['/revenus', l(finance, 'Ledger')], ['/fiscalite', l(finance, 'Tax')], ['/rapports', l(finance, 'Reports')],
  ['/notifications', l(admin, 'Notifications')], ['/connexions', l(admin, 'Connections')], ['/parametres', l(admin, 'SettingsPage')], ['/sauvegardes', l(admin, 'Backups')]
]

class Boundary extends Component<{ children: ReactNode; at: string }, { e: Error | null; at: string }> {
  override state = { e: null as Error | null, at: this.props.at }
  static getDerivedStateFromError(e: Error) { return { e } }
  static getDerivedStateFromProps(p: { at: string }, s: { at: string }) { return p.at !== s.at ? { e: null, at: p.at } : null }
  override render() { return this.state.e ? <div className="p-8" data-crash><Empty title="Cette page a rencontré une erreur" action={<Button onClick={() => this.setState({ e: null })}>Réessayer</Button>}>{this.state.e.message}</Empty></div> : this.props.children }
}

export function App() {
  const s = useSettings(), nav = useNavigate(), loc = useLocation(), [q, setQ] = useState(false)
  const unread = useList('notifications').filter((n) => !n.read).length
  const small = s.sidebarCollapsed
  useEffect(() => { document.documentElement.dataset.theme = s.theme }, [s.theme])
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setQ(true) } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [])
  useEffect(() => { document.querySelector('main')?.scrollTo(0, 0) }, [loc.pathname])
  const space = spaceOf(loc.pathname), here = tabOf(loc.pathname)
  const item = (x: Space) => { const on = x === space, I = x.icon, n = x.id === 'reglages' ? unread : 0
    const a = <RLink key={x.id} to={x.tabs[0]![0]} aria-label={x.label} aria-current={on ? 'page' : undefined} style={tint(x.color)} className={cn('flex items-center gap-3 rounded-2xl p-1.5 font-title text-base font-semibold', small && 'justify-center', on ? 'bg-raise text-ink' : 'text-mut hover:bg-raise/60 hover:text-ink')}><span className={cn('relative flex shrink-0 items-center justify-center rounded-xl', x.tool ? 'size-8' : 'size-10', on ? 'fill' : x.tool ? '' : 'tint')}><I className={x.tool ? 'size-4.5' : 'size-5'} strokeWidth={2} />{n > 0 && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-bg2 bg-neg" />}</span>{!small && <span className="truncate">{x.label}</span>}</RLink>
    return small ? <Tip key={x.id} text={x.label}>{a}</Tip> : a }
  return (
    <TooltipProvider delayDuration={350}>
      <div className="flex h-full">
        <aside className={cn('flex shrink-0 flex-col border-r bg-bg2', small ? 'w-19' : 'w-56')}>
          <div className={cn('flex h-16 shrink-0 items-center', small ? 'justify-center' : 'gap-2.5 px-4')}><Logo />{!small && <span className="font-title text-xl font-bold">MarketPilot</span>}</div>
          <nav aria-label="Navigation principale" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-2">{SPACES.filter((x) => !x.tool).map(item)}<div className="mt-auto flex flex-col gap-0.5 pt-4">{SPACES.filter((x) => x.tool).map(item)}</div></nav>
          {s.playful && <div className="shrink-0 border-t p-2.5"><LevelChip small={small} onClick={() => nav('/')} /></div>}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 shrink-0 items-center gap-3 border-b bg-bg2 px-4">
            <IconButton label={small ? 'Déployer le menu' : 'Réduire le menu'} icon={small ? PanelLeftOpen : PanelLeftClose} onClick={() => act(() => setSettings({ sidebarCollapsed: !small }))} />
            {space.tabs.length > 1 && <nav aria-label={`Pages : ${space.label}`} style={tint(space.color)} className="flex min-w-0 gap-0.5 overflow-x-auto py-1">{space.tabs.map(([to, label]) => <RLink key={to} to={to} aria-current={to === here ? 'page' : undefined} className={cn('rounded-full px-3 py-1.5 font-medium whitespace-nowrap', to === here ? 'tint' : 'text-mut hover:bg-raise hover:text-ink')}>{label}</RLink>)}</nav>}
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <UpdateButton />
              <IconButton label="Rechercher une page ou un produit (Ctrl K)" icon={Search} onClick={() => setQ(true)} />
              <IconButton label={s.theme === 'dark' ? 'Thème clair' : 'Thème sombre'} icon={s.theme === 'dark' ? Sun : Moon} onClick={() => act(() => setSettings({ theme: s.theme === 'dark' ? 'light' : 'dark' }))} />
              <div className="relative"><IconButton label={`Notifications (${unread} non lues)`} icon={Bell} onClick={() => nav('/notifications')} />{unread > 0 && <span className="pointer-events-none absolute top-1 right-1 size-2 rounded-full bg-neg" />}</div>
            </div>
          </header>
          <main style={tint(space.color)} className={cn('min-h-0 flex-1', loc.pathname === '/navigateur' ? 'overflow-hidden' : 'overflow-y-auto')}><Boundary at={loc.pathname}><Suspense fallback={null}><Routes>{routes.map(([p, C]) => <Route key={p} path={p} element={<C />} />)}<Route path="*" element={<Empty title="Page introuvable" />} /></Routes></Suspense></Boundary></main>
        </div>
      </div>
      {s.playful && <Party />}
      <Palette open={q} onClose={() => setQ(false)} />
      <ConfirmHost />
      <Toaster theme={s.theme} position="bottom-right" toastOptions={{ style: { background: 'var(--raise)', border: '1px solid var(--line2)', color: 'var(--ink)', fontFamily: 'inherit' } }} />
    </TooltipProvider>
  )
}
export const Logo = () => <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden><rect width="32" height="32" rx="7" fill="#6366F1" /><path d="M7 23V10l9 8 9-8v13" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinejoin="round" strokeLinecap="round" /></svg>

function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0), nav = useNavigate(), products = useList('products')
  const all = useMemo(() => [...SPACES.flatMap((g) => g.tabs.map(([to, label]) => ({ to, label, sub: g.label }))), { to: '/recherche/amazon', label: 'Chercher sur Amazon', sub: 'Produits' }, { to: '/recherche/aliexpress', label: 'Chercher sur AliExpress', sub: 'Produits' }, ...products.map((p) => ({ to: `/produits/${p.id}`, label: p.name, sub: p.ref }))], [products])
  const n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const hits = all.filter((x) => n(`${x.label} ${x.sub}`).includes(n(q))).slice(0, 12)
  useEffect(() => { setI(0) }, [q])
  useEffect(() => { if (open) setQ('') }, [open])
  const go = (to: string) => { nav(to); onClose() }
  return <Dialog open={open} onClose={onClose} title="Aller à" size="sm">
    <Input autoFocus value={q} placeholder="Page ou produit" aria-label="Page ou produit" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(i + 1, hits.length - 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(0, i - 1)) } if (e.key === 'Enter' && hits[i]) go(hits[i].to) }} />
    <div className="mt-2 flex flex-col">{hits.map((h, k) => <button key={h.to} type="button" onMouseEnter={() => setI(k)} onClick={() => go(h.to)} className={cn('flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left', k === i && 'bg-raise')}><span className="truncate">{h.label}</span><span className="shrink-0 text-xs text-mut">{h.sub}</span></button>)}{!hits.length && <p className="p-3 text-mut">Aucun résultat.</p>}</div>
  </Dialog>
}
