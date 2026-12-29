import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, Clock, Heart, Undo2, X } from 'lucide-react'
import type { Enriched } from '@shared/derive.ts'
import * as L from '@shared/labels.ts'
import { toSort } from '@shared/progress.ts'
import { act, save, useList } from '@/lib/mp.ts'
import { Badge, Button, cn, Link, type Tone } from '@/components/ui.tsx'
import { celebrate, ProductArt } from '@/components/play.tsx'
import { useThumbs } from './products.tsx'
import { eur, int } from '@/lib/format.ts'

type Way = 'garder' | 'ecarter' | 'tard'
const RISK: Record<string, Tone> = { faible: 'pos', moyen: 'warn', eleve: 'neg' }
/** Tri des idées, une carte à la fois. Chaque choix est réversible. */
export function SortDeck({ all, onClose }: { all: Enriched[]; onClose: () => void }) {
  const nav = useNavigate(), thumb = useThumbs(), sources = useList('productSources')
  const [later, setLater] = useState<string[]>([]), [out, setOut] = useState<Way | null>(null), [last, setLast] = useState<{ id: string; way: Way; status: string } | null>(null), [n, setN] = useState({ garder: 0, ecarter: 0 }), busy = useRef(false)
  const left = all.filter((e) => toSort(e.product)), queue = [...left.filter((e) => !later.includes(e.product.id)), ...later.flatMap((id) => left.filter((e) => e.product.id === id))], e = queue[0], total = all.filter((x) => !x.product.archived).length
  const pick = async (way: Way) => {
    if (!e || busy.current) return
    busy.current = true; setOut(way); await new Promise((r) => setTimeout(r, 170))
    const id = e.product.id
    if (way === 'tard') { setLater((l) => [...l.filter((x) => x !== id), id]); setLast(null) }
    else if (await act(() => save('products', way === 'garder' ? { id, favorite: true } : { id, status: 'rejete' }))) { setLast({ id, way, status: e.product.status }); setN((c) => ({ ...c, [way]: c[way] + 1 })); if (left.length === 1) celebrate() }
    setOut(null); busy.current = false
  }
  const undo = async () => { if (!last || busy.current) return; busy.current = true; if (await act(() => save('products', last.way === 'garder' ? { id: last.id, favorite: false } : { id: last.id, status: last.status }))) { setN((c) => ({ ...c, [last.way]: c[last.way as 'garder'] - 1 })); setLater((l) => l.filter((x) => x !== last.id)); setLast(null) } busy.current = false }
  const keys = useRef({ pick, undo }); keys.current = { pick, undo }
  useEffect(() => { const h = (ev: KeyboardEvent) => { if (ev.repeat || document.querySelector('[role=dialog]') || (ev.target as HTMLElement).matches?.('input,textarea,select')) return; const w = ({ ArrowLeft: 'ecarter', ArrowRight: 'garder', ArrowDown: 'tard' } as Record<string, Way>)[ev.key]; if (w) { ev.preventDefault(); void keys.current.pick(w) } else if (ev.key === 'Backspace') void keys.current.undo() }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [])
  const Fact = ({ l, children }: { l: string; children: ReactNode }) => <div><dt className="text-xs text-mut">{l}</dt><dd className="mt-0.5 font-title text-lg font-semibold">{children}</dd></div>
  const p = e?.product, link = p && sources.find((x) => x.productId === p.id && !x.isSearch)
  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 p-6">
    <header className="flex items-center gap-4"><Button variant="ghost" icon={ArrowLeft} onClick={onClose}>Toutes les idées</Button><div className="flex-1"><div role="progressbar" aria-label="Idées triées" aria-valuenow={total - left.length} aria-valuemax={total} className="h-3 overflow-hidden rounded-full bg-line"><div className="fill h-full rounded-full transition-[width] duration-200" style={{ width: `${total ? ((total - left.length) / total) * 100 : 0}%` }} /></div></div><span className="num font-medium">{left.length > 1 ? `Encore ${left.length}` : left.length ? 'La dernière' : 'Terminé'}</span></header>
    <h1 className="text-center text-3xl font-bold">{p ? 'Cette idée vous plaît ?' : 'Tout est trié'}</h1>
    {p ? <>
      <div className="relative"><span aria-hidden className="absolute inset-x-8 -bottom-4 h-24 rounded-3xl border bg-card opacity-50" /><span aria-hidden className="absolute inset-x-4 -bottom-2 h-24 rounded-3xl border bg-card opacity-80" />
        <article key={p.id + later.length} className={cn('deck-in relative rounded-3xl border bg-card p-6', out && 'deck-out')} style={out ? { transform: { garder: 'translateX(180px) rotate(7deg)', ecarter: 'translateX(-180px) rotate(-7deg)', tard: 'translateY(70px)' }[out] } : undefined}>
          <div className="flex gap-6"><ProductArt p={p} url={thumb(e)} className="size-44 rounded-3xl max-lg:size-32" /><div className="min-w-0 flex-1"><span className="text-mut">{p.category}</span><h2 className="mt-0.5 text-2xl leading-tight font-bold">{p.name}</h2><p className="mt-2 text-base">{p.description}</p>{link && <Link url={link.url} className="mt-3">Voir un produit comparable</Link>}</div></div>
          <dl className="mt-6 grid grid-cols-2 gap-4 border-t pt-5 sm:grid-cols-4"><Fact l="Prix Amazon indicatif">{e!.amazonPrice != null ? eur(e!.amazonPrice) : 'Non relevé'}</Fact><Fact l="Avis du comparable">{p.reviewsCount != null ? int(p.reviewsCount) : 'Non relevé'}</Fact><Fact l="Risque de retour">{p.returnRisk ? <Badge tone={RISK[p.returnRisk]!} className="text-sm">{L.risk[p.returnRisk]}</Badge> : 'Inconnu'}</Fact><Fact l="Risque réglementaire">{p.regulatoryRisk ? <Badge tone={RISK[p.regulatoryRisk]!} className="text-sm">{L.risk[p.regulatoryRisk]}</Badge> : 'Inconnu'}</Fact></dl>
          {p.regulatoryNote && <p className="mt-4 text-mut">{p.regulatoryNote}</p>}
        </article></div>
      <div className="mt-3 flex items-start justify-center gap-7">{([['ecarter', 'Écarter', '←', X, 'border-neg/50 text-neg-ink hover:bg-neg/12', 'size-16'], ['tard', 'Plus tard', '↓', Clock, 'text-mut hover:bg-raise', 'size-13 mt-1.5'], ['garder', 'Garder', '→', Heart, 'border-transparent bg-[var(--h-pink)] text-white hover:brightness-110', 'size-16']] as const).map(([w, l, k, I, c, z]) => <div key={w} className="flex w-24 flex-col items-center gap-2"><button type="button" aria-label={l} onClick={() => void pick(w)} className={cn('flex items-center justify-center rounded-full border-2 transition active:scale-90', z, c)}><I className="size-7" strokeWidth={2.5} /></button><span className="font-medium">{l} <kbd className="ml-0.5 rounded-md border px-1.5 font-sans text-xs text-mut">{k}</kbd></span></div>)}</div>
      <div className="flex h-9 justify-center">{last && <Button variant="ghost" icon={Undo2} onClick={() => void undo()}>Annuler le dernier choix</Button>}</div>
      <p className="text-center text-xs text-mut">Prix et avis lus par recherche web le 29 décembre 2026, à confirmer. Une idée écartée se retrouve dans « Écartées ».</p>
    </> : <div className="flex flex-col items-center gap-4 rounded-3xl border bg-card p-10 text-center"><p className="text-base text-mut">{n.garder + n.ecarter > 0 ? `Cette fois : ${n.garder} gardée${n.garder > 1 ? 's' : ''}, ${n.ecarter} écartée${n.ecarter > 1 ? 's' : ''}.` : 'Aucune idée en attente.'} Choisissez-en une ou deux à creuser, pas davantage pour commencer.</p><div className="flex gap-2"><Button variant="primary" size="lg" icon={Heart} onClick={() => nav('/favoris')}>Voir mes favoris</Button>{last && <Button size="lg" icon={Undo2} onClick={() => void undo()}>Annuler le dernier choix</Button>}</div></div>}
  </div>
}
