import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Bell, CalendarCheck, ChevronRight, Heart, Layers, PartyPopper, RotateCcw, Send, Truck, type LucideIcon } from 'lucide-react'
import { financeSummary, periodOf } from '@shared/derive.ts'
import { nextStep, POINTS, quest, toSort } from '@shared/progress.ts'
import { phases } from '@shared/guide.ts'
import { useEnriched, useList, useReady, useSettings } from '@/lib/mp.ts'
import { Button, cn } from '@/components/ui.tsx'
import { JourneyMap, ProductArt, stopName, tint, Trophies, useProgress } from '@/components/play.tsx'
import { useThumbs } from './products.tsx'
import { eur, today } from '@/lib/format.ts'
import { marginTone } from '@/lib/view.tsx'

/** Accueil : où j'en suis, quoi faire maintenant, et rien d'autre. */
export function Home() {
  const nav = useNavigate(), s = useSettings(), p = useProgress(), all = useEnriched(), sources = useList('productSources'), comps = useList('marketplaceComparisons'), orders = useList('orders'), items = useList('orderItems'), tx = useList('financialTransactions'), payouts = useList('payouts'), returns = useList('returns'), notes = useList('notifications').filter((n) => !n.read), thumb = useThumbs(), ready = useReady('orders') && p.ready
  const next = nextStep(p.done), f = financeSummary({ orders, items, transactions: tx, payouts }, periodOf('mois'), s), h = new Date().getHours()
  const kept = useMemo(() => all.filter((e) => e.product.favorite && !e.product.archived && e.product.status !== 'rejete').map((e) => { const q = quest(e, sources, comps.some((c) => c.productId === e.product.id && c.matchConfirmed && c.price != null)); return { e, q, n: q.filter((x) => x.done).length } }).filter((x) => x.n < x.q.length).sort((a, b) => b.n - a.n), [all, sources, comps])
  if (!ready) return null
  const left = all.filter((e) => toSort(e.product)).length, send = orders.filter((o) => ['recue', 'payee', 'fournisseur_a_payer'].includes(o.status)).length, late = orders.filter((o) => !!o.dueAt && o.dueAt.slice(0, 10) < today() && !['livree', 'remboursee', 'retour', 'litige'].includes(o.status)).length, back = returns.filter((r) => ['demande', 'accepte', 'recu', 'litige'].includes(r.status)).length
  const pl = (n: number, a: string, b: string) => `${n} ${n > 1 ? b : a}`
  const todo = ([
    [late, Truck, 'var(--neg)', pl(late, 'commande en retard', 'commandes en retard'), 'Prévenez le client avant qu’il ne demande.', '/commandes'],
    [send, Send, 'var(--h-blue)', pl(send, 'commande à transmettre', 'commandes à transmettre'), 'Le fournisseur attend votre commande.', '/commandes'],
    [back, RotateCcw, 'var(--h-pink)', pl(back, 'retour à traiter', 'retours à traiter'), 'Suivez le remboursement et l’avoir.', '/retours'],
    [left, Layers, 'var(--h-orange)', pl(left, 'idée à trier', 'idées à trier'), 'Une carte à la fois : on garde ou on écarte.', '/gagnants?tri=1'],
    [notes.length, Bell, 'var(--h-violet)', pl(notes.length, 'alerte à lire', 'alertes à lire'), notes[0]?.title ?? '', '/notifications']
  ] as [number, LucideIcon, string, string, string, string][]).filter((x) => x[0] > 0)
  const pi = next ? phases.indexOf(next.phase) : -1
  return <div className="mx-auto flex w-full max-w-[1720px] flex-col gap-6 p-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-4xl font-bold">{h < 18 ? 'Bonjour' : 'Bonsoir'}</h1><p className="mt-1 text-base text-mut">{next ? `${p.steps.done} étape${p.steps.done > 1 ? 's' : ''} sur ${p.steps.total} terminée${p.steps.done > 1 ? 's' : ''}. Prochain arrêt : ${stopName(pi).toLowerCase().replace('ebay', 'eBay').replace('amazon', 'Amazon')}.` : 'Votre parcours de lancement est terminé.'}</p></div></header>
    <JourneyMap done={p.done} onPick={(i) => { const ph = phases[i]!; nav(`/lancement?e=${(ph.steps.find((x) => !p.done.has(x.id)) ?? ph.steps[0]!).id}`) }} />
    <div className="grid items-stretch gap-5 lg:grid-cols-[1.15fr_1fr]">
      <section className="flex flex-col rounded-3xl bg-acc-strong p-7 text-white" aria-label="Prochaine mission">{next ? <><span className="font-medium text-white/85">Votre prochaine mission</span><h2 className="mt-1 text-3xl leading-tight font-bold">{next.step.title}</h2><p className="mt-2 max-w-[60ch] text-base text-white/90">{next.step.simple}</p><div className="mt-auto flex flex-wrap items-center gap-4 pt-6"><Button size="lg" className="border-0 bg-white text-[#3730a3] hover:bg-white/90" onClick={() => nav(`/lancement?e=${next.step.id}`)}>C’est parti<ArrowRight /></Button>{s.playful && <span className="font-medium text-white/90">+{POINTS.step} points</span>}</div></>
        : <><span className="flex items-center gap-2 font-medium text-white/85"><PartyPopper className="size-5" />Parcours terminé</span><h2 className="mt-1 text-3xl font-bold">Vous avez franchi toutes les étapes</h2><p className="mt-2 text-base text-white/90">Continuez avec de nouveaux produits et suivez vos chiffres.</p><div className="mt-auto pt-6"><Button size="lg" className="border-0 bg-white text-[#3730a3] hover:bg-white/90" onClick={() => nav('/gagnants')}>Trouver un produit</Button></div></>}</section>
      <section className="rounded-3xl border bg-card p-5" aria-label="À faire aujourd’hui"><h2 className="mb-2 px-2 text-xl font-semibold">Et aussi</h2>{todo.length ? <ul className="flex flex-col">{todo.slice(0, 4).map(([, I, c, t, d, to]) => <li key={t}><button type="button" onClick={() => nav(to)} className="flex w-full items-center gap-4 rounded-2xl p-2.5 text-left hover:bg-raise"><span style={tint(c)} className="tint flex size-12 shrink-0 items-center justify-center rounded-2xl"><I className="size-5.5" /></span><span className="min-w-0 flex-1"><span className="block font-title text-base font-semibold">{t}</span><span className="block truncate text-mut">{d}</span></span><ChevronRight className="size-5 shrink-0 text-mut" /></button></li>)}</ul> : <p className="flex items-center gap-3 p-3 text-mut"><CalendarCheck className="size-5 text-pos-ink" />Rien d’urgent. Profitez-en pour avancer sur le parcours.</p>}</section>
    </div>
    {orders.length > 0 && <section aria-label="Ce mois-ci" className="rounded-3xl border bg-card p-6"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">Ce mois-ci</h2><Button size="sm" variant="ghost" onClick={() => nav('/chiffres')}>Voir tous les chiffres<ArrowRight /></Button></div><dl className="mt-3 grid grid-cols-2 gap-6 lg:grid-cols-4">{([['Bénéfice estimé, avant impôts', eur(f.profit), marginTone(f.profit)], ['Chiffre d’affaires', eur(f.revenue), ''], ['Commandes', String(f.count), ''], ['Trésorerie disponible', eur(f.cash), f.cash < 0 ? 'text-neg-ink' : '']] as const).map(([l, v, t]) => <div key={l}><dt className="text-mut">{l}</dt><dd className={cn('num font-title text-3xl font-bold', t)}>{v}</dd></div>)}</dl></section>}
    <section aria-label="Mes produits en cours"><div className="mb-3 flex items-baseline justify-between gap-3"><h2 className="text-xl font-semibold">Mes produits en cours</h2>{kept.length > 3 && <Button size="sm" variant="ghost" onClick={() => nav('/favoris')}>Tous mes favoris</Button>}</div>
      {kept.length ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{kept.slice(0, 3).map(({ e, q, n }) => { const go = q.find((x) => !x.done)!; return <button key={e.product.id} type="button" onClick={() => nav(`/produits/${e.product.id}`)} className="flex items-center gap-4 rounded-3xl border bg-card p-4 text-left transition-colors hover:border-line2 hover:bg-raise/50"><ProductArt p={e.product} url={thumb(e)} className="size-20 rounded-2xl" /><span className="min-w-0 flex-1"><span className="block truncate font-title text-lg font-semibold">{e.product.name}</span><span className="block truncate text-mut">Ensuite : {go.title.toLowerCase()}</span><Dots n={n} of={q.length} className="mt-2" /></span></button> })}</div>
        : <div className="flex flex-wrap items-center gap-4 rounded-3xl border border-dashed p-5"><span style={tint('var(--h-pink)')} className="tint flex size-12 items-center justify-center rounded-2xl"><Heart className="size-6" /></span><p className="min-w-60 flex-1 text-mut">Gardez une idée avec le cœur : elle apparaîtra ici avec sa prochaine étape.</p>{left > 0 && <Button onClick={() => nav('/gagnants?tri=1')}>Trier les idées</Button>}</div>}</section>
    {s.playful && <Trophies />}
  </div>
}
export const Dots = ({ n, of, className }: { n: number; of: number; className?: string }) => <span role="img" aria-label={`${n} étapes sur ${of}`} className={cn('flex items-center gap-1', className)}>{Array.from({ length: of }, (_, i) => <span key={i} className={cn('h-2 max-w-6 flex-1 rounded-full', i < n ? 'bg-pos' : 'bg-line2')} />)}<span className="num ml-1.5 text-xs text-mut">{n}/{of}</span></span>
