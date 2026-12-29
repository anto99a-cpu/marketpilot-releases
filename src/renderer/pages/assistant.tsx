import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Copy, Eraser, Send } from 'lucide-react'
import { aiContext, localAnswer, type Answer } from '@shared/assistant.ts'
import { inPeriod, periodOf } from '@shared/derive.ts'
import { call, useEnriched, useList, useMode, useSecrets, useSettings } from '@/lib/mp.ts'
import { Badge, Button, cn, IconButton, Notice, Page, Segmented, Textarea } from '@/components/ui.tsx'
import { copy } from './selling.tsx'

interface Msg { role: 'user' | 'assistant'; text: string; local?: Answer; ai?: string; error?: boolean }
let memory: Msg[] = []
const ASK = ['Quels sont mes cinq produits les plus intéressants ?', 'Quels produits ont une marge supérieure à 10 € ?', 'Quels fournisseurs proposent des colis neutres ?', 'Combien dois-je vendre pour atteindre 2 000 € de marge mensuelle ?', 'Quel taux publicitaire maximal puis-je utiliser ?', 'Quels produits dois-je retirer ?', 'Quels produits nécessitent trop de trésorerie ?', 'Quels produits ont des données insuffisantes ?', 'Génère une annonce eBay pour MP-001', 'Prépare un message pour contacter un fournisseur pour MP-002', 'Compare MP-001, MP-002 et MP-003', 'Prépare une stratégie de lancement sur 30 jours']
export function Assistant() {
  const [m, setM] = useState<Msg[]>(memory), [q, setQ] = useState(''), [busy, setBusy] = useState(false), items = useEnriched(), suppliers = useList('suppliers'), settings = useSettings(), tx = useList('financialTransactions'), conf = useList('aiConfigurations').find((c) => c.purpose === 'texte'), sec = useSecrets(), { ai } = useMode(), nav = useNavigate(), end = useRef<HTMLDivElement>(null)
  const can = ai && !!conf?.model && (!!sec[conf.provider] || conf.provider === 'openai'), [engine, setEngine] = useState<'local' | 'ia'>('local')
  useEffect(() => { memory = m; end.current?.scrollIntoView({ block: 'end' }) }, [m, busy])
  // Charges fixes : moyenne mensuelle des abonnements et logiciels saisis cette année.
  const fixedMonthly = tx.filter((t) => t.kind === 'depense' && ['abonnement', 'logiciel', 'comptable'].includes(t.category) && inPeriod(t.date, periodOf('annee'))).reduce((a, t) => a + t.amount, 0) / (new Date().getMonth() + 1)
  const ctx = { items, suppliers, settings, fixedMonthly }
  const ask = async (text: string) => {
    const t = text.trim(); if (!t || busy) return
    setQ(''); const next: Msg[] = [...m, { role: 'user', text: t }]; setM(next)
    if (engine === 'local' || !can) { const a = localAnswer(t, ctx); setM([...next, { role: 'assistant', text: a.text, local: a }]); return }
    setBusy(true)
    const hist = next.filter((x) => !x.error).slice(-20)
    while (hist[0]?.role === 'assistant') hist.shift()
    try { setM([...next, { role: 'assistant', text: await call('ai:chat', hist.map((x) => ({ role: x.role, text: x.text })), aiContext(ctx)), ai: conf!.model! }]) } catch (e) { setM([...next, { role: 'assistant', text: (e as Error).message, error: true }]) } finally { setBusy(false) }
  }
  return <Page title="Assistant commercial" desc="Répond à partir de vos données locales, et indique toujours sur quoi il s’appuie." actions={<><Segmented label="Moteur" value={can ? engine : 'local'} onChange={(v) => { if (v === 'ia' && !can) nav('/connexions'); else setEngine(v) }} options={[['local', 'Calcul local'], ['ia', can ? 'IA' : 'IA (à configurer)']]} />{m.length > 0 && <Button icon={Eraser} onClick={() => setM([])}>Effacer</Button>}</>}>
    {engine === 'ia' && can && <Notice>Vos questions et un résumé du catalogue, des fournisseurs et des paramètres sont envoyés à {conf!.provider === 'gemini' ? 'Google' : conf!.provider === 'anthropic' ? 'Anthropic' : 'l’API configurée'}. Aucune donnée client n’est transmise.</Notice>}
    <div className="flex min-h-[calc(100vh-240px)] flex-col gap-4"><div className="flex-1">{m.length === 0 ? <div className="mx-auto max-w-4xl pt-6"><div className="mb-4 flex items-center gap-2 text-base font-medium"><Bot className="size-5 text-acc-ink" />Que voulez-vous savoir ?</div><div className="grid gap-2 md:grid-cols-2">{ASK.map((a) => <button key={a} type="button" onClick={() => ask(a)} className="rounded-md border bg-card px-3 py-2.5 text-left hover:border-line2 hover:bg-raise">{a}</button>)}</div></div> : <div role="log" aria-live="polite" className="mx-auto flex max-w-4xl flex-col gap-4">{m.map((x, i) => x.role === 'user' ? <div key={i} className="max-w-[80%] self-end rounded-lg bg-acc-soft px-3.5 py-2">{x.text}</div> : <div key={i} className={cn('rounded-lg border bg-card p-4', x.error && 'border-neg')}><div className="mb-2 flex items-center gap-2"><Badge tone={x.error ? 'neg' : x.ai ? 'acc' : 'neutral'}>{x.error ? 'Erreur' : x.ai ? 'Réponse IA, à vérifier' : 'Calcul local'}</Badge><span className="ml-auto"><IconButton label="Copier la réponse" icon={Copy} onClick={() => copy(x.text, 'Réponse')} /></span></div><div className="select leading-relaxed whitespace-pre-line">{x.text}</div>{x.local && (x.local.sources.length > 0 || x.local.assumptions.length > 0) && <div className="mt-3 grid gap-3 border-t pt-3 text-xs text-mut md:grid-cols-2">{x.local.sources.length > 0 && <div><b className="text-ink">Données utilisées</b><ul>{x.local.sources.map((s) => <li key={s}>{s}</li>)}</ul></div>}{x.local.assumptions.length > 0 && <div><b className="text-ink">Hypothèses</b><ul>{x.local.assumptions.map((s) => <li key={s}>{s}</li>)}</ul></div>}</div>}{x.local && !x.local.matched && !can && <Button size="sm" className="mt-3" onClick={() => nav('/connexions')}>Configurer une IA</Button>}</div>)}{busy && <div className="text-mut">Réponse en cours…</div>}<div ref={end} /></div>}</div>
      <form className="sticky bottom-0 mx-auto flex w-full max-w-4xl items-end gap-2 bg-bg pb-2" onSubmit={(e) => { e.preventDefault(); void ask(q) }}><Textarea aria-label="Votre question" className="min-h-11" rows={1} value={q} placeholder="Posez une question sur vos produits, fournisseurs ou marges" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(q) } }} /><Button type="submit" variant="primary" icon={Send} className="h-11" disabled={!q.trim() || busy}>Envoyer</Button></form></div></Page>
}
