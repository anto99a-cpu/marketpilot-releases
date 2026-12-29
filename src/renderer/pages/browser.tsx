import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Calculator, Columns2, Copy, ExternalLink, Globe, History, Link2, Loader, Plus, RotateCw, Star, X } from 'lucide-react'
import type { TabState } from '@shared/api.ts'
import { sites } from '@shared/guide.ts'
import * as L from '@shared/labels.ts'
import { act, call, qc, save, useEnriched, useList } from '@/lib/mp.ts'
import { Button, cn, Dialog, Empty, Field, IconButton, Input, Select } from '@/components/ui.tsx'
import { dateTime, host, today } from '@/lib/format.ts'
import { copy } from './selling.tsx'
import { MiniCalc } from './finance.tsx'

/** Sélection conservée quand on quitte la page : les onglets, eux, vivent dans le processus principal. */
const mem = { left: null as string | null, right: null as string | null, split: false, calc: false, pid: '', ratio: 0.5, seen: '' }
const toUrl = (s: string) => { const t = s.trim(); return /^https?:\/\//i.test(t) ? t : /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(t) ? `https://${t}` : `https://duckduckgo.com/?q=${encodeURIComponent(t)}` }
const kindOf = (u: string): string => { const h = host(u) ?? ''; return /ebay\./.test(h) ? (/LH_Sold=1/.test(u) ? 'ebay_sold' : 'ebay') : /amazon\./.test(h) ? 'amazon' : /aliexpress\./.test(h) ? 'aliexpress' : /alibaba\./.test(h) ? 'alibaba' : /cjdropshipping\./.test(h) ? 'cj' : 'autre' }

export function Browser() {
  const [sp, setSp] = useSearchParams(), [tabs, setTabs] = useState<TabState[]>([]), [st, setSt] = useState({ ...mem }), [focus, setFocus] = useState<'left' | 'right'>('left'), [panel, setPanel] = useState<'sites' | 'history' | 'link' | null>(null), [overlay, setOverlay] = useState(false)
  const all = useEnriched(), L1 = useRef<HTMLDivElement>(null), R1 = useRef<HTMLDivElement>(null), known = useRef<Set<string> | null>(null), stRef = useRef(st), foc = useRef(focus)
  foc.current = focus
  const up = useCallback((p: Partial<typeof mem>) => { stRef.current = { ...stRef.current, ...p }; Object.assign(mem, stRef.current); setSt(stRef.current) }, [])
  const show = useCallback((id: string, side: 'left' | 'right' = foc.current) => { const s = stRef.current; if (!s.split) up({ left: id }); else if (side === 'left') up({ left: id, ...(s.right === id ? { right: s.left } : {}) }); else up({ right: id, ...(s.left === id ? { left: s.right } : {}) }) }, [up])
  useEffect(() => {
    const recv = (l: TabState[]) => {
      setTabs(l); const ids = new Set(l.map((t) => t.id)), fresh = known.current ? l.filter((t) => !known.current!.has(t.id)) : []
      known.current = ids
      const s = stRef.current, fix: Partial<typeof mem> = {}
      if (s.left && !ids.has(s.left)) fix.left = l.find((t) => t.id !== s.right)?.id ?? null
      if (s.right && !ids.has(s.right)) fix.right = null
      if (Object.keys(fix).length) up(fix)
      if (fresh.length) show(fresh.at(-1)!.id); else if (!stRef.current.left && l.length) up({ left: l.find((t) => t.id !== stRef.current.right)?.id ?? null })
    }
    void call('browser:state').then(recv)
    return window.mp.on('browser:tabs', (t) => recv(t as TabState[]))
  }, [show, up])
  const go = (u: string) => act(() => call('browser:open', u))
  // Ouverture demandée par une autre page (?u=…&p=…), une seule fois.
  useEffect(() => { const u = sp.get('u'), p = sp.get('p'); if (p) up({ pid: p, calc: true }); if (u && mem.seen !== `${u}|${window.history.state?.key}`) { mem.seen = `${u}|${window.history.state?.key}`; void go(u) } if (u || p) setSp({}, { replace: true }) }, [sp])
  // Les vues web passent au-dessus de l'interface : elles sont masquées dès qu'une boîte ou un menu s'ouvre.
  useEffect(() => { const t = () => setOverlay(!!document.querySelector('[role=dialog],[role=menu]')); const o = new MutationObserver(t); o.observe(document.body, { childList: true }); t(); return () => o.disconnect() }, [])
  const hidden = overlay || panel !== null
  const push = useCallback(() => {
    const s = stRef.current, r = (el: HTMLDivElement | null, id: string | null) => { if (!el || !id) return []; const b = el.getBoundingClientRect(); return [{ id, x: b.left, y: b.top, width: b.width, height: b.height }] }
    void window.mp.invoke('browser:layout', hidden ? [] : [...r(L1.current, s.left), ...(s.split ? r(R1.current, s.right) : [])])
  }, [hidden])
  useLayoutEffect(() => { push(); const o = new ResizeObserver(push); if (L1.current) o.observe(L1.current); if (R1.current) o.observe(R1.current); window.addEventListener('resize', push); return () => { o.disconnect(); window.removeEventListener('resize', push) } }, [push, st, tabs])
  useEffect(() => () => { void window.mp.invoke('browser:layout', []) }, [])
  const cur = tabs.find((t) => t.id === (st.split && focus === 'right' ? st.right : st.left)), drag = (e: React.PointerEvent) => { const box = e.currentTarget.parentElement!.getBoundingClientRect(); setOverlay(true); const mv = (m: PointerEvent) => up({ ratio: Math.min(0.8, Math.max(0.2, (m.clientX - box.left) / box.width)) }), end = () => { window.removeEventListener('pointermove', mv); setOverlay(false) }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end, { once: true }) }
  const pane = (side: 'left' | 'right') => { const id = st[side], t = tabs.find((x) => x.id === id); return <section aria-label={side === 'left' ? 'Panneau gauche' : 'Panneau droit'} className="flex min-w-0 flex-col" style={{ flex: st.split ? (side === 'left' ? st.ratio : 1 - st.ratio) : 1 }}>
    {st.split && <button type="button" onClick={() => setFocus(side)} className={cn('flex h-7 shrink-0 items-center gap-2 border-b px-3 text-left text-xs', focus === side ? 'bg-acc-soft text-ink' : 'text-mut')}><span className="truncate">{t?.title || (t ? host(t.url) : 'Panneau vide : cliquez ici, puis choisissez un onglet')}</span></button>}
    <div ref={side === 'left' ? L1 : R1} className="min-h-0 flex-1 bg-bg">{t?.error ? <Empty icon={Globe} title="Page non affichée" action={<div className="flex justify-center gap-2"><Button icon={RotateCw} onClick={() => act(() => call('browser:act', t.id, 'reload'))}>Réessayer</Button><Button icon={ExternalLink} onClick={() => act(() => call('browser:act', t.id, 'external'))}>Ouvrir dans mon navigateur</Button></div>}>{t.error}<br />{t.url}</Empty> : !t && !st.split ? <Start go={go} /> : null}</div></section> }
  return <div className="flex h-full flex-col">
    <div role="tablist" aria-label="Onglets" className="flex h-9 shrink-0 items-end gap-1 overflow-x-auto border-b bg-bg2 px-2">{tabs.map((t) => { const on = t.id === st.left || (st.split && t.id === st.right); return <div key={t.id} className={cn('flex h-8 max-w-56 min-w-28 items-center rounded-t-md border border-b-0 pr-1', on ? 'bg-card' : 'border-transparent text-mut hover:bg-raise', cur?.id === t.id && 'border-acc')}><button type="button" role="tab" aria-selected={on} title={t.url} className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5 text-left" onClick={() => show(t.id)}>{t.loading && <Loader className="size-3 shrink-0 animate-spin" />}<span className="truncate">{t.title || host(t.url) || 'Nouvel onglet'}</span></button><button type="button" aria-label="Fermer l’onglet" className="rounded p-0.5 hover:bg-line" onClick={() => call('browser:act', t.id, 'close')}><X className="size-3.5" /></button></div> })}<IconButton label="Nouvel onglet" icon={Plus} onClick={() => setPanel('sites')} /></div>
    <div className="flex h-11 shrink-0 items-center gap-1 border-b bg-card px-2"><IconButton label="Page précédente" icon={ArrowLeft} disabled={!cur?.canGoBack} onClick={() => act(() => call('browser:act', cur!.id, 'back'))} /><IconButton label="Page suivante" icon={ArrowRight} disabled={!cur?.canGoForward} onClick={() => act(() => call('browser:act', cur!.id, 'forward'))} /><IconButton label={cur?.loading ? 'Arrêter' : 'Actualiser'} icon={cur?.loading ? X : RotateCw} disabled={!cur} onClick={() => act(() => call('browser:act', cur!.id, cur!.loading ? 'stop' : 'reload'))} />
      <Address key={cur?.id ?? 'none'} url={cur?.url ?? ''} go={(u) => (cur ? act(() => call('browser:act', cur.id, 'reload', u)) : go(u))} /><Fav tab={cur} /><IconButton label="Copier le lien" icon={Copy} disabled={!cur} onClick={() => copy(cur!.url, 'Lien')} /><IconButton label="Associer à un produit" icon={Link2} disabled={!cur?.url} onClick={() => setPanel('link')} /><IconButton label="Ouvrir dans mon navigateur" icon={ExternalLink} disabled={!cur} onClick={() => act(() => call('browser:act', cur!.id, 'external'))} />
      <span className="mx-1 h-5 border-l" /><IconButton label="Favoris et historique" icon={History} onClick={() => { void qc.invalidateQueries({ queryKey: ['list', 'bookmarks'] }); setPanel('history') }} /><Button size="sm" variant={st.split ? 'primary' : 'outline'} icon={Columns2} aria-pressed={st.split} onClick={() => { const s = !st.split; up({ split: s, right: s ? st.right ?? tabs.find((t) => t.id !== st.left)?.id ?? null : st.right }); setFocus(s && !st.right ? 'right' : 'left') }}>Côte à côte</Button><Button size="sm" variant={st.calc ? 'primary' : 'outline'} icon={Calculator} aria-pressed={st.calc} onClick={() => up({ calc: !st.calc })}>Calculateur</Button></div>
    <div className="flex min-h-0 flex-1">{pane('left')}{st.split && <><div role="separator" aria-orientation="vertical" aria-label="Redimensionner" onPointerDown={drag} className="w-1.5 shrink-0 cursor-col-resize bg-line hover:bg-acc" />{pane('right')}</>}</div>
    {st.calc && <div className="max-h-56 shrink-0 overflow-y-auto border-t bg-card"><div className="flex items-center gap-2 px-4 pt-3"><Select aria-label="Produit du calculateur" className="w-96" value={st.pid} empty="Sans produit" options={all.map((e) => [e.product.id, `${e.product.ref} · ${e.product.name}`])} onChange={(e) => up({ pid: e.target.value })} /></div><MiniCalc pid={st.pid || null} /></div>}
    <Dialog open={panel === 'sites'} onClose={() => setPanel(null)} title="Nouvel onglet" size="lg"><Start go={(u) => { setPanel(null); return go(u) }} compact /></Dialog>
    <HistoryDialog open={panel === 'history'} onClose={() => setPanel(null)} go={(u) => { setPanel(null); void go(u) }} />
    {panel === 'link' && cur && <LinkDialog tab={cur} pid={st.pid} onClose={() => setPanel(null)} />}
  </div>
}
function Address({ url, go }: { url: string; go: (u: string) => unknown }) {
  const [v, setV] = useState(url), f = useRef(false)
  useEffect(() => { if (!f.current) setV(url) }, [url])
  return <form className="mx-1 min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { f.current = false; void go(toUrl(v)) } }}><Input aria-label="Adresse" value={v} placeholder="Adresse ou recherche" onFocus={(e) => { f.current = true; e.target.select() }} onBlur={() => { f.current = false; setV(url) }} onChange={(e) => setV(e.target.value)} /></form>
}
function Fav({ tab }: { tab: TabState | undefined }) {
  const b = useList('bookmarks').find((x) => x.kind === 'favori' && x.url === tab?.url)
  return <IconButton label={b ? 'Retirer des favoris' : 'Ajouter aux favoris'} disabled={!tab?.url} onClick={() => act<unknown>(() => (b ? call('db:remove', 'bookmarks', [b.id]) : save('bookmarks', { kind: 'favori', url: tab!.url, title: tab!.title })), b ? 'Favori retiré' : 'Ajouté aux favoris')}><Star className={cn('size-4', b && 'fill-acc text-acc')} /></IconButton>
}
function Start({ go, compact }: { go: (u: string) => unknown; compact?: boolean }) {
  const [v, setV] = useState(''), fav = useList('bookmarks').filter((b) => b.kind === 'favori')
  return <div className={cn('mx-auto flex flex-col gap-5', compact ? '' : 'h-full max-w-4xl overflow-y-auto p-8')}>{!compact && <div><h1 className="text-xl font-semibold">Navigateur de travail</h1><p className="mt-1 text-mut">Ouvrez plusieurs sites, comparez deux fiches et calculez la marge en dessous. Les pages sont isolées : elles n’ont accès ni à vos fichiers, ni à vos clés, ni à MarketPilot.</p></div>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (v.trim()) void go(toUrl(v)) }}><Input autoFocus={compact} aria-label="Adresse à ouvrir" placeholder="Adresse ou recherche" value={v} onChange={(e) => setV(e.target.value)} /><Button variant="primary" type="submit">Ouvrir</Button></form>
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{[...new Set(sites.map((s) => s[0]))].map((g) => <div key={g}><h2 className="mb-1 text-xs font-medium text-mut">{g}</h2><ul>{sites.filter((s) => s[0] === g).map(([, l, u]) => <li key={u}><button type="button" className="w-full rounded-md px-2 py-1 text-left hover:bg-raise" onClick={() => go(u)}>{l}</button></li>)}</ul></div>)}</div>
    {fav.length > 0 && <div><h2 className="mb-1 text-xs font-medium text-mut">Favoris</h2><div className="flex flex-wrap gap-1.5">{fav.map((b) => <Button key={b.id} size="sm" icon={Star} onClick={() => go(b.url)}>{(b.title || host(b.url) || b.url).slice(0, 40)}</Button>)}</div></div>}
    {!compact && <p className="text-xs text-mut">Si un site refuse l’affichage intégré, il s’ouvre dans votre navigateur habituel et le lien reste ici. Certains sites, dont Google, refusent la connexion à un compte dans une fenêtre intégrée : connectez-vous alors dans votre navigateur.</p>}</div>
}
function HistoryDialog({ open, onClose, go }: { open: boolean; onClose: () => void; go: (u: string) => void }) {
  const l = useList('bookmarks'), [q, setQ] = useState(''), f = useMemo(() => [...l].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((b) => `${b.title} ${b.url}`.toLowerCase().includes(q.toLowerCase())).slice(0, 200), [l, q])
  return <Dialog open={open} onClose={onClose} title="Favoris et historique" size="lg" footer={<Button variant="danger" onClick={() => act(() => call('db:remove', 'bookmarks', l.filter((b) => b.kind === 'historique').map((b) => b.id)), 'Historique effacé')}>Effacer l’historique</Button>}><Input type="search" aria-label="Rechercher" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />{(['favori', 'historique'] as const).map((k) => <section key={k} className="mt-4"><h3 className="mb-1 font-semibold">{k === 'favori' ? 'Favoris' : 'Historique'}</h3><ul>{f.filter((b) => b.kind === k).map((b) => <li key={b.id} className="flex items-center gap-2 rounded-md px-2 hover:bg-raise"><button type="button" className="flex min-w-0 flex-1 gap-3 py-1.5 text-left" onClick={() => go(b.url)}><span className="truncate">{b.title || b.url}</span><span className="ml-auto shrink-0 text-xs text-mut">{host(b.url)} {k === 'historique' && dateTime(b.createdAt)}</span></button><IconButton label="Supprimer" icon={X} onClick={() => act(() => call('db:remove', 'bookmarks', [b.id]))} /></li>)}{!f.some((b) => b.kind === k) && <li className="px-2 text-mut">Rien ici.</li>}</ul></section>)}</Dialog>
}
function LinkDialog({ tab, pid, onClose }: { tab: TabState; pid: string; onClose: () => void }) {
  const all = useEnriched(), [p, setP] = useState(pid), [k, setK] = useState(kindOf(tab.url)), [t, setT] = useState(tab.title), [s, setS] = useState(/[?&](q|k|_nkw|SearchText|keyword)=|\/w\/|\/s\?|wholesale/i.test(tab.url)), [ok, setOk] = useState(false)
  return <Dialog open onClose={onClose} title="Associer cette page à un produit" desc={tab.url.slice(0, 160)} size="md" footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" disabled={!p} onClick={async () => { if (await act(() => save('productSources', { productId: p, kind: k, title: t || null, url: tab.url, isSearch: s, status: ok && !s ? 'ok' : 'non_verifie', ...(ok && !s ? { checkedAt: today() } : {}) }), 'Lien enregistré sur la fiche')) onClose() }}>Associer</Button></>}><div className="flex flex-col gap-3"><Field label="Produit" htmlFor="lp"><Select id="lp" value={p} empty="Choisir un produit" options={all.map((e) => [e.product.id, `${e.product.ref} · ${e.product.name}`])} onChange={(e) => setP(e.target.value)} /></Field><Field label="Type de lien" htmlFor="lk"><Select id="lk" value={k} options={L.sourceKind} onChange={(e) => setK(e.target.value)} /></Field><Field label="Intitulé" htmlFor="lt"><Input id="lt" value={t} onChange={(e) => setT(e.target.value)} /></Field><label className="flex items-center gap-2"><input type="checkbox" checked={s} onChange={(e) => setS(e.target.checked)} />C’est une page de résultats de recherche, pas une fiche produit</label><label className="flex items-center gap-2"><input type="checkbox" checked={ok && !s} disabled={s} onChange={(e) => setOk(e.target.checked)} />J’ai vérifié que c’est bien le même produit (dimensions, matière, quantité)</label></div></Dialog>
}
