import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Check, ExternalLink, Globe, TriangleAlert } from 'lucide-react'
import { amazonAdSteps, ebayAdSteps, phases, sites, type Step } from '@shared/guide.ts'
import { act, open, save, useList } from '@/lib/mp.ts'
import { Badge, Bar, Button, Card, Checkbox, cn, Empty, Field, Input, Notice, Page, Textarea } from '@/components/ui.tsx'
import { date, today } from '@/lib/format.ts'

export function useSteps() {
  const l = useList('guideSteps'), m = useMemo(() => new Map(l.map((x) => [x.id, x])), [l])
  return { get: (id: string) => m.get(id), done: (id: string) => !!m.get(id)?.done, set: (id: string, p: Record<string, unknown>) => act(() => save('guideSteps', { id, ...p })) }
}
/** Une étape complète : explication, procédure, prérequis, coûts, erreurs, lien officiel, notes, date de vérification. */
export function StepView({ s, next }: { s: Step; next?: (() => void) | undefined }) {
  const st = useSteps(), row = st.get(s.id), [notes, setNotes] = useState(''), nav = useNavigate(), checked = row?.verifiedAt ?? s.checked
  useEffect(() => { setNotes(row?.notes ?? '') }, [s.id, row?.notes])
  const List = ({ t, l, warn }: { t: string; l: string[]; warn?: boolean }) => l.length ? <section><h4 className="mb-1.5 font-semibold">{t}</h4><ul className="flex flex-col gap-1.5">{l.map((x) => <li key={x} className="flex gap-2"><span className={cn('mt-0.5 shrink-0', warn ? 'text-warn-ink' : 'text-mut')}>{warn ? <TriangleAlert className="size-3.5" /> : <Check className="size-3.5" />}</span>{x}</li>)}</ul></section> : null
  return <article className="flex max-w-4xl flex-col gap-5 leading-relaxed">
    <header><h3 className="text-lg font-semibold">{s.title}</h3><p className="mt-1 text-base text-mut">{s.simple}</p></header>
    <section><h4 className="mb-2 font-semibold">Procédure</h4><ol className="flex flex-col gap-2">{s.how.map((h, i) => <li key={h} className="flex gap-3"><span className="num flex size-5 shrink-0 items-center justify-center rounded-full bg-raise text-xs font-medium">{i + 1}</span><span>{h}</span></li>)}</ol></section>
    <div className="grid gap-5 md:grid-cols-2"><div className="flex flex-col gap-5"><List t="Prérequis" l={s.pre} /><section><h4 className="mb-1.5 font-semibold">Coûts</h4><p>{s.cost}</p></section></div><List t="Erreurs fréquentes" l={s.errors} warn /></div>
    <div className="flex flex-wrap items-center gap-2"><Button icon={ExternalLink} onClick={() => open(s.url)}>{s.urlLabel}</Button><Button variant="ghost" icon={Globe} onClick={() => nav(`/navigateur?u=${encodeURIComponent(s.url)}`)}>Ouvrir ici</Button>{s.route && <Button variant="ghost" icon={ArrowRight} onClick={() => nav(s.route![1])}>{s.route[0]}</Button>}</div>
    <Field label="Notes personnelles" htmlFor={`n-${s.id}`}><Textarea id={`n-${s.id}`} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => { if (notes !== (row?.notes ?? '')) void st.set(s.id, { notes: notes || null }) }} /></Field>
    <footer className="flex flex-wrap items-center gap-3 border-t pt-4"><Button variant={row?.done ? 'outline' : 'primary'} icon={Check} onClick={async () => { await st.set(s.id, { done: !row?.done }); if (!row?.done) next?.() }}>{row?.done ? 'Marquer non terminée' : 'Marquer terminée'}</Button><span className="ml-auto text-mut">{checked ? `Informations vérifiées le ${date(checked)}` : 'À vérifier sur la page officielle'}</span><Button size="sm" onClick={() => st.set(s.id, { verifiedAt: today() })}>Vérifié aujourd’hui</Button></footer>
  </article>
}

export function Launch() {
  const [sp, setSp] = useSearchParams(), st = useSteps(), all = phases.flatMap((p) => p.steps), nd = all.filter((s) => st.done(s.id)).length
  const [fallback] = useState(() => sp.get('e')), id = sp.get('e') ?? fallback ?? all.find((s) => !st.done(s.id))?.id ?? all[0]!.id, i = Math.max(0, all.findIndex((s) => s.id === id)), cur = all[i]!, ph = phases.find((p) => p.steps.includes(cur))!
  return <Page title="Assistant de lancement" desc="De l’inscription à la première commande, étape par étape." actions={<div className="w-64"><div className="mb-1 flex justify-between text-xs"><span className="text-mut">Progression</span><span className="num">{nd} sur {all.length}</span></div><Bar label="Progression globale" value={nd} max={all.length} tone="pos" /></div>}>
    <div className="grid items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
      <nav aria-label="Étapes" className="rounded-lg border bg-card p-2 lg:sticky lg:top-4 lg:max-h-[calc(100vh-170px)] lg:overflow-y-auto">{phases.map((p, k) => { const n = p.steps.filter((s) => st.done(s.id)).length; return <details key={p.id} open={p === ph || undefined} className="group"><summary className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 font-medium hover:bg-raise"><span>{k + 1}. {p.title}</span><span className={cn('num text-xs', n === p.steps.length ? 'text-pos-ink' : 'text-mut')}>{n}/{p.steps.length}</span></summary><ul className="mb-2 pl-1">{p.steps.map((s) => <li key={s.id} className={cn('flex items-center gap-2 rounded-md px-2 py-1', s === cur && 'bg-raise')}><Checkbox label={`${s.title} terminée`} checked={st.done(s.id)} onChange={(v) => void st.set(s.id, { done: v })} /><button type="button" aria-current={s === cur ? 'step' : undefined} className={cn('flex-1 text-left', s !== cur && 'text-mut hover:text-ink')} onClick={() => setSp({ e: s.id }, { replace: true })}>{s.title}</button></li>)}</ul></details> })}</nav>
      <Card title={`Phase ${phases.indexOf(ph) + 1} : ${ph.title}`} sub={ph.goal}><StepView key={cur.id} s={cur} next={all[i + 1] && (() => setSp({ e: all[i + 1]!.id }, { replace: true }))} /></Card>
    </div></Page>
}

const HELP: [string, string, string, string][] = [
  ['Choisir un premier produit', 'Ouvrez Produits gagnants, triez par score, puis complétez la fiche : offre fournisseur, livraison réelle, prix observés, équivalence des articles. Un produit ne devient « Validé » qu’une fois toutes les conditions remplies.', '/gagnants', 'Produits gagnants'],
  ['Calculer une marge', 'Le calculateur part du produit choisi et de vos frais. Vérifiez toujours commission et livraison dans votre compte vendeur.', '/calculateur', 'Calculateur'],
  ['Préparer une annonce', 'Choisissez produit, marketplace et langue. Le texte est construit à partir des caractéristiques saisies ; les informations manquantes sont signalées.', '/annonces/creer', 'Créateur d’annonces'],
  ['Traiter une commande', 'Importez ou saisissez la commande, puis « Transmettre » : MarketPilot prépare le message, vous commandez et payez vous-même.', '/commandes', 'Commandes'],
  ['Vérifier votre trésorerie', 'Simulez le décalage entre le paiement du fournisseur et le versement de la marketplace avant d’augmenter le volume.', '/tresorerie', 'Trésorerie'],
  ['Protéger vos données', 'Une copie automatique est créée chaque jour où l’application est ouverte. Exportez-en régulièrement une sur un autre support.', '/sauvegardes', 'Sauvegardes']
]
const RULES = ['Vous devez être le vendeur officiel : votre nom sur la facture, vos conditions, votre service client.', 'Acheter chez un détaillant ou une autre marketplace après la vente pour livrer directement le client est interdit par eBay et par Amazon.', 'Aucun emballage, facture ou prospectus d’un tiers ne doit parvenir au client.', 'Vous restez responsable des retours, de la garantie légale et de la sécurité du produit.', 'Une origine, une valeur ou un contenu inexact sur une déclaration douanière est une fraude.']
export function Guide() {
  const [q, setQ] = useState(''), nav = useNavigate(), st = useSteps(), n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const all = [...phases.map((p) => ({ t: p.title, l: p.steps, to: (s: Step) => `/lancement?e=${s.id}` })), { t: 'eBay Ads', l: ebayAdSteps, to: () => '/ebay-ads?t=guide' }, { t: 'Amazon Ads', l: amazonAdSteps, to: () => '/amazon-ads?t=guide' }], hits = q.trim() ? all.map((g) => ({ ...g, l: g.l.filter((s) => n([s.title, s.simple, ...s.how, ...s.errors].join(' ')).includes(n(q.trim()))) })).filter((g) => g.l.length) : all
  return <Page title="Guide complet" desc="Mode d’emploi, règles du dropshipping et toutes les procédures." actions={<Input type="search" className="w-80" placeholder="Rechercher dans le guide" aria-label="Rechercher dans le guide" value={q} onChange={(e) => setQ(e.target.value)} />}>
    {!q && <><div className="grid items-start gap-4 xl:grid-cols-[1.4fr_1fr]"><Card title="Utiliser MarketPilot au quotidien"><ol className="divide-y">{HELP.map(([t, d, to, l]) => <li key={t} className="flex items-center gap-4 py-2.5 first:pt-0 last:pb-0"><div className="flex-1"><div className="font-medium">{t}</div><p className="text-mut">{d}</p></div><Button size="sm" onClick={() => nav(to)}>{l}</Button></li>)}</ol></Card>
      <Card title="Règles à respecter"><ul className="flex flex-col gap-2.5">{RULES.map((r) => <li key={r} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-pos-ink" />{r}</li>)}</ul></Card></div>
      <Card title="Sites utiles"><div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">{[...new Set(sites.map((s) => s[0]))].map((g) => <div key={g}><h4 className="mb-1 font-medium">{g}</h4><ul>{sites.filter((s) => s[0] === g).map(([, l, u]) => <li key={u}><button type="button" className="inline-flex items-center gap-1 py-0.5 text-acc-ink hover:underline" onClick={() => open(u)}>{l}<ExternalLink className="size-3" /></button></li>)}</ul></div>)}</div></Card></>}
    {hits.length === 0 && <Empty title="Aucun résultat">Essayez un autre mot, par exemple TVA, retour ou EAN.</Empty>}
    <Card title="Procédures" pad={false}><div className="divide-y">{hits.map((g) => <details key={g.t} open={!!q || undefined} className="px-4 py-2.5"><summary className="flex cursor-pointer items-center justify-between font-medium"><span>{g.t}</span><span className="num text-xs text-mut">{g.l.length} étapes</span></summary><ul className="mt-2 mb-1 flex flex-col">{g.l.map((s) => <li key={s.id}><button type="button" className="flex w-full items-start gap-3 rounded-md px-2 py-2 text-left hover:bg-raise" onClick={() => nav(g.to(s))}><span className="flex-1"><span className="font-medium">{s.title}</span><span className="block text-mut">{s.simple}</span></span>{st.done(s.id) && <Badge tone="pos">Terminée</Badge>}</button></li>)}</ul></details>)}</div></Card>
    <Notice>Les montants et seuils datés se trouvent dans Fiscalité belge, où ils sont modifiables. En cas d’écart, la source officielle prime.</Notice></Page>
}
