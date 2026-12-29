import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Check, Globe, Link2, Plus, Search, Star } from 'lucide-react'
import { landedCost } from '@shared/derive.ts'
import { searchLinks } from '@shared/catalog.ts'
import type { SearchResult } from '@shared/api.ts'
import type { SOURCE_KINDS } from '@shared/schema.ts'
import * as L from '@shared/labels.ts'
import { act, call, save, useEnriched, useList, useMode, useSecrets } from '@/lib/mp.ts'
import { Badge, Bar, Button, Card, Dialog, Empty, Field, Grid, Input, Link, Notice, Page, Segmented, Select, Stat, Stats } from '@/components/ui.tsx'
import { DataTable } from '@/components/table.tsx'
import { Chart } from '@/components/chart.tsx'
import { EntityForm, type F } from '@/components/form.tsx'
import { DASH, date, eur, int, money, today } from '@/lib/format.ts'
import { Status } from '@/lib/view.tsx'
import { nextRef, Thumb } from './products.tsx'
import { tri } from './product.tsx'

type Kind = (typeof SOURCE_KINDS)[number]
const cfg = {
  amazon: { title: 'Chercher en ligne', kinds: ['amazon'] as Kind[], api: 'amazon' as const, key: 'amazon_refresh', note: 'Le catalogue officiel (SP-API) demande un compte vendeur Professionnel et une application approuvée. Il ne renvoie pas les prix.' },
  ebay: { title: 'Chercher en ligne', kinds: ['ebay', 'ebay_sold'] as Kind[], api: 'ebay' as const, key: 'ebay_client_id', note: 'L’API Browse donne les annonces en cours. Les ventes conclues se consultent dans Product Research, avec votre compte vendeur.' },
  aliexpress: { title: 'Chercher en ligne', kinds: ['aliexpress', 'alibaba', 'cj'] as Kind[], api: 'cj' as const, key: 'cj_key', note: 'L’API AliExpress est réservée aux applications approuvées : la recherche y reste manuelle. La recherche directe ci-dessous interroge CJdropshipping, si une clé est configurée.' }
}
const captureFields: F[] = [
  { name: 'productId', label: 'Rattacher au produit', type: 'product', help: 'Vide : un nouveau candidat est créé' }, { name: 'name', label: 'Nom du produit', required: true }, { name: 'url', label: 'Lien de la fiche', type: 'url', required: true }, { name: 'price', label: 'Prix relevé', type: 'number' }, { name: 'currency', label: 'Devise', def: 'EUR', required: true }, { name: 'packQty', label: 'Pièces par lot', type: 'int', min: 1, def: 1, required: true },
  { name: 'rating', label: 'Note', type: 'number', max: 5 }, { name: 'reviews', label: 'Avis', type: 'int' }, { name: 'sold', label: 'Ventes affichées', type: 'int' }, { name: 'category', label: 'Catégorie (nouveau produit)' }
]
const kindOf = (u: string, d: Kind): Kind => (/aliexpress\./.test(u) ? 'aliexpress' : /alibaba\./.test(u) ? 'alibaba' : /cjdropshipping\./.test(u) ? 'cj' : /amazon\./.test(u) ? 'amazon' : /ebay\./.test(u) ? 'ebay' : d)

/** Enregistre une fiche trouvée, comme nouveau candidat ou source d'un produit existant. */
export function CaptureDialog({ init, kind, onClose }: { init: Record<string, unknown> | null; kind: Kind; onClose: () => void }) {
  const products = useList('products'), nav = useNavigate()
  return <Dialog open={!!init} onClose={onClose} title="Enregistrer une fiche trouvée" size="lg">{init && <EntityForm fields={captureFields} initial={init} onCancel={onClose} onSubmit={async (v) => {
    const r = await act(async () => {
      const k = kindOf(String(v.url), kind)
      const pid = (v.productId as string | null) ?? (await save('products', { ref: nextRef(products), name: v.name, category: v.category ?? 'Non classé', status: 'incomplet', imageUrl: null })).id
      await save('productSources', { productId: pid, kind: k, url: v.url, title: v.name, price: v.price, currency: v.currency, packQty: v.packQty, rating: v.rating, reviews: v.reviews, checkedAt: today(), note: 'Relevé par l’utilisateur' })
      if (k === 'amazon' || k === 'ebay') await save('marketplaceComparisons', { productId: pid, marketplace: k, url: v.url, title: v.name, price: v.currency === 'EUR' ? v.price : null, packQty: v.packQty, rating: v.rating, reviews: v.reviews, soldCount: v.sold, observedAt: today(), note: v.currency === 'EUR' ? null : `Prix relevé en ${v.currency}, non converti` })
      return pid
    }, 'Fiche enregistrée')
    if (r) { onClose(); nav(`/produits/${r}?t=sources`) }
  }} />}</Dialog>
}

export function Research() {
  const { source = 'ebay' } = useParams(), c = cfg[source as keyof typeof cfg] ?? cfg.ebay
  const [sp] = useSearchParams(), nav = useNavigate(), { api } = useMode(), secrets = useSecrets()
  const [q, setQ] = useState(sp.get('q') ?? ''), [res, setRes] = useState<{ total: number | null; items: SearchResult[] } | null>(null), [err, setErr] = useState(''), [cap, setCap] = useState<Record<string, unknown> | null>(null)
  useEffect(() => { setRes(null); setErr('') }, [source])
  const configured = !!secrets[c.key], links = searchLinks(q.trim(), q.trim())
  const products = useList('products'), sources = useList('productSources')
  const rows = useMemo(() => { const m = new Map(products.map((p) => [p.id, p])); return sources.filter((s) => c.kinds.includes(s.kind) && !s.isSearch).map((s) => ({ s, p: m.get(s.productId) })).filter((x) => x.p) }, [products, sources, c])
  const run = async () => { setErr(''); try { setRes(await call('integrations:search', c.api, q.trim())) } catch (e) { setRes(null); setErr((e as Error).message) } }
  const targets: [string, string][] = source === 'amazon' ? [['Amazon.com.be', links.amazon], ['Amazon.fr', links.amazon.replace('.com.be', '.fr')]] : source === 'aliexpress' ? [['AliExpress', links.aliexpress], ['Alibaba', links.alibaba], ['CJdropshipping', links.cj]] : [['eBay en cours', links.ebay], ['eBay ventes terminées', links.ebay_sold], ['Product Research', 'https://www.ebay.com/sh/research']]
  return <Page title={c.title} desc={c.note} actions={<><Segmented label="Site" value={source} onChange={(v) => nav(`/recherche/${v}${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)} options={[['ebay', 'eBay'], ['amazon', 'Amazon'], ['aliexpress', 'AliExpress et fournisseurs']]} /><Button icon={Plus} variant="primary" onClick={() => setCap({ name: q })}>Enregistrer une fiche</Button></>}>
    <Card title="Rechercher" actions={<Badge>Internet requis</Badge>}>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (api && configured && q.trim()) void run() }}>
        <Field label={source === 'aliexpress' ? 'Mots-clés, de préférence en anglais' : 'Mots-clés'} htmlFor="rq" className="min-w-72 flex-1"><Input id="rq" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={source === 'aliexpress' ? 'ex. packing cubes compression' : 'ex. organisateur de valise'} /></Field>
        {targets.map(([l, u]) => <Button key={l} icon={Globe} disabled={!q.trim() && !u.endsWith('/sh/research')} onClick={() => nav(`/navigateur?u=${encodeURIComponent(u)}`)}>{l}</Button>)}
        <Button type="submit" variant="primary" icon={Search} disabled={!q.trim() || !api || !configured} onClick={(e) => { e.preventDefault(); return run() }}>Recherche directe {{ ebay: 'eBay', cj: 'CJ', amazon: 'Amazon' }[c.api]}</Button>
      </form>
      {(!api || !configured) && <p className="mt-3 text-mut">Recherche directe indisponible : {!configured ? 'clé API non configurée' : 'passez en mode connecté'}. <button type="button" className="text-acc-ink hover:underline" onClick={() => nav('/connexions')}>Ouvrir Connexions</button>. La recherche dans le navigateur de travail fonctionne sans clé.</p>}
      {err && <Notice tone="neg" className="mt-3" title="La recherche a échoué">{err}</Notice>}
    </Card>
    {res && <DataTable name={`Résultats ${c.api}`} rows={res.items} getId={(r) => r.externalId} empty={<Empty title="Aucun résultat">Essayez des mots plus généraux.</Empty>} toolbar={<span className="text-mut">{res.total != null ? `${int(res.total)} annonces au total` : ''}</span>} cols={[
      { id: 't', label: 'Annonce', v: (r) => r.title, cell: (r) => <div className="flex items-center gap-2.5"><Thumb url={r.image} /><div className="max-w-xl"><Link url={r.url}>{r.title}</Link></div></div> }, { id: 'p', label: 'Prix', align: 'right', v: (r) => r.price, cell: (r) => money(r.price, r.currency) }, { id: 'l', label: 'Livraison', align: 'right', v: (r) => r.shipping, cell: (r) => money(r.shipping, r.currency) }, { id: 's', label: 'Vendeur', v: (r) => r.seller }, { id: 'c', label: 'Pays', v: (r) => r.country },
      { id: 'a', label: '', v: () => null, noExport: true, sortable: false, align: 'right', cell: (r) => <Button size="sm" icon={Plus} onClick={() => setCap({ name: r.title, url: r.url, price: r.price, currency: r.currency ?? 'EUR' })}>Enregistrer</Button> }]} />}
    <DataTable name={`Fiches ${c.kinds[0]} enregistrées`} rows={rows} getId={(x) => x.s.id} onRow={(x) => nav(`/produits/${x.p!.id}?t=sources`)} sort={[{ id: 'r', desc: true }]} facets={[{ id: 'st', label: 'Vérification', options: L.sourceStatus, get: (x) => x.s.status }, ...(c.kinds.length > 1 ? [{ id: 'k', label: 'Site', options: Object.fromEntries(c.kinds.map((k) => [k, L.sourceKind[k]!])), get: (x: (typeof rows)[number]) => x.s.kind }] : [])]}
      empty={<Empty icon={Link2} title="Aucune fiche enregistrée">Ouvrez une recherche ci-dessus puis enregistrez une fiche intéressante.</Empty>}
      cols={[{ id: 'p', label: 'Produit', v: (x) => `${x.p!.ref} ${x.p!.name}`, cell: (x) => <><span className="text-mut">{x.p!.ref}</span> {x.p!.name}</> }, { id: 'k', label: 'Site', v: (x) => L.sourceKind[x.s.kind] }, { id: 't', label: 'Fiche', v: (x) => x.s.title, cell: (x) => <div className="max-w-md" onClick={(e) => e.stopPropagation()}><Link url={x.s.url}>{x.s.title || x.s.url}</Link></div> }, { id: 'pr', label: 'Prix relevé', align: 'right', v: (x) => x.s.price, cell: (x) => money(x.s.price, x.s.currency) }, { id: 'q', label: 'Lot', align: 'right', v: (x) => x.s.packQty }, { id: 'n', label: 'Note', align: 'right', v: (x) => x.s.rating }, { id: 'r', label: 'Avis', align: 'right', v: (x) => x.s.reviews, cell: (x) => int(x.s.reviews) }, { id: 's', label: 'Vérification', v: (x) => L.sourceStatus[x.s.status], cell: (x) => <Status v={x.s.status} labels={L.sourceStatus} /> }, { id: 'u', label: 'Adresse', v: (x) => x.s.url, hidden: true }]} />
    <CaptureDialog init={cap} kind={c.kinds[0]!} onClose={() => setCap(null)} />
  </Page>
}

export function Comparator() {
  const [sp, setSp] = useSearchParams(), nav = useNavigate(), all = useEnriched(), offers = useList('supplierOffers'), suppliers = useList('suppliers')
  const withOffers = all.filter((e) => offers.some((o) => o.productId === e.product.id)), pid = sp.get('p') ?? withOffers[0]?.product.id ?? '', e = all.find((x) => x.product.id === pid)
  const list = offers.filter((o) => o.productId === pid).map((o) => ({ o, s: suppliers.find((x) => x.id === o.supplierId)!, c: landedCost(o) })).filter((x) => x.s).sort((a, b) => (a.c ?? 1e9) - (b.c ?? 1e9))
  /** Points de vigilance : le prix seul ne suffit jamais. */
  const flags = (x: (typeof list)[number]) => [x.s.isRetailer && 'Détaillant : non conforme après la vente', x.s.status !== 'valide' && 'Fournisseur non validé', x.o.stock === 0 && 'Rupture de stock', x.o.neutralPack !== true && x.o.brandedPack !== true && 'Colis neutre non confirmé', !x.o.returnAddress && 'Adresse de retour inconnue', x.o.deliveryMax == null && 'Délai inconnu', (x.o.minQty ?? 1) > 1 && `Minimum ${x.o.minQty} pièces`, !x.s.complianceDocs && 'Documents de conformité absents'].filter((y): y is string => !!y)
  const ok = list.filter((x) => x.c != null && !x.s.isRetailer && x.s.status !== 'rejete' && x.o.stock !== 0).sort((a, b) => flags(a).length - flags(b).length || a.c! - b.c!)[0]
  return <Page title="Comparer les offres" desc="Coût total rendu client, délai et garanties, offre par offre." actions={<Select aria-label="Produit" className="w-80" value={pid} empty="Choisir un produit" onChange={(x) => setSp({ p: x.target.value })} options={all.filter((x) => !x.product.archived).map((x) => [x.product.id, `${x.product.ref} · ${x.product.name}${offers.some((o) => o.productId === x.product.id) ? '' : ' (aucune offre)'}`])} />}>
    {!e || !list.length ? <Card><Empty title={e ? 'Aucune offre à comparer pour ce produit' : 'Aucune offre fournisseur enregistrée'} action={e && <Button variant="primary" onClick={() => nav(`/produits/${pid}?t=offres`)}>Saisir une offre</Button>}>Demandez un prix à au moins deux fournisseurs, puis saisissez prix, livraison et délai dans l’onglet Offres du produit.</Empty></Card> : <>
      {ok && <Notice tone="acc" title={`Meilleur dossier : ${ok.s.name}, ${eur(ok.c)}`} action={e.offer?.id !== ok.o.id && <Button size="sm" onClick={() => act(() => save('products', { id: pid, selectedOfferId: ok.o.id }), 'Offre retenue')}>Retenir</Button>}>{flags(ok).length ? `Reste à régler : ${flags(ok).join(', ')}.` : 'Aucun point de vigilance.'} Le classement privilégie les garanties, puis le coût.</Notice>}
      <Grid min={320}>{list.map((x) => <Card key={x.o.id} title={x.s.name} sub={[x.s.country, L.supplierStatus[x.s.status]].filter(Boolean).join(', ')} actions={e.offer?.id === x.o.id ? <Badge tone="pos">Offre retenue</Badge> : <Button size="sm" icon={Star} onClick={() => act(() => save('products', { id: pid, selectedOfferId: x.o.id }), 'Offre retenue')}>Retenir</Button>}>
        <div className="num text-2xl font-semibold tracking-tight">{eur(x.c)}</div><p className="mb-3 text-xs text-mut">rendu client{x.o.packQty > 1 ? `, lot de ${x.o.packQty}` : ''}</p>
        {([['Prix', x.o.unitPrice], ['Livraison', x.o.shipping], ['Emballage', (x.o.packaging ?? 0) + (x.o.customization ?? 0)]] as [string, number | null][]).map(([l, v]) => <div key={l} className="mb-2"><div className="flex justify-between text-xs"><span className="text-mut">{l}</span><span className="num">{money(v, x.o.currency)}</span></div><Bar label={l} value={(v ?? 0) * x.o.fxToEur} max={Math.max(...list.map((y) => y.c ?? 0), 0.01)} /></div>)}
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 border-t pt-3">{([['Délai', x.o.deliveryMax != null ? `${x.o.deliveryMin ?? x.o.deliveryMax}–${x.o.deliveryMax} jours` : DASH], ['Expédié de', x.o.shipsFrom ?? DASH], ['Stock', int(x.o.stock)], ['Colis neutre', tri(x.o.neutralPack)], ['Fiabilité', x.s.reliability != null ? `${x.s.reliability} / 100` : DASH], ['Vérifié le', date(x.o.checkedAt)]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-mut">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
        <ul className="mt-3 flex flex-wrap gap-1 border-t pt-3">{flags(x).map((f) => <li key={f}><Badge tone={f.startsWith('Détaillant') || f.startsWith('Rupture') ? 'neg' : 'warn'}>{f}</Badge></li>)}{!flags(x).length && <li><Badge tone="pos"><Check className="size-3" />Dossier complet</Badge></li>}</ul></Card>)}</Grid></>}
    <DataTable name="Fournisseurs" rows={suppliers} getId={(s) => s.id} onRow={(s) => nav(`/fournisseurs?s=${s.id}`)} cols={[{ id: 'n', label: 'Fournisseur', v: (s) => s.name, cell: (s) => <span className="font-medium">{s.name}</span> }, { id: 'p', label: 'Pays', v: (s) => s.country }, { id: 'e', label: 'Entrepôts', hidden: true, v: (s) => s.warehouses }, { id: 'u', label: 'À l’unité', v: (s) => tri(s.singleUnit) }, { id: 'b', label: 'Blind dropshipping', v: (s) => tri(s.blindDropship) }, { id: 'w', label: 'White label', hidden: true, v: (s) => tri(s.whiteLabel) }, { id: 'c', label: 'Emballage perso.', hidden: true, v: (s) => tri(s.customPackaging) }, { id: 'a', label: 'API', hidden: true, v: (s) => tri(s.apiAvailable) }, { id: 'o', label: 'Offres', align: 'right', v: (s) => offers.filter((o) => o.supplierId === s.id).length }, { id: 'f', label: 'Fiabilité', align: 'right', v: (s) => s.reliability }, { id: 's', label: 'Statut', v: (s) => L.supplierStatus[s.status], cell: (s) => <Status v={s.isRetailer ? 'rejete' : s.status} labels={s.isRetailer ? { rejete: 'Détaillant' } : L.supplierStatus} /> }]} />
  </Page>
}

export function Competition() {
  const [sp, setSp] = useSearchParams(), nav = useNavigate(), all = useEnriched(), comps = useList('marketplaceComparisons')
  const have = all.filter((e) => comps.some((c) => c.productId === e.product.id && c.price != null)), pid = sp.get('p') ?? have[0]?.product.id ?? '', e = all.find((x) => x.product.id === pid), l = comps.filter((c) => c.productId === pid && c.price != null)
  const unit = l.map((c) => c.price! / c.packQty).sort((a, b) => a - b), med = unit.length ? unit[Math.floor((unit.length - 1) / 2)]! : null, my = e?.product.sellPrice != null ? e.product.sellPrice / (e.offer?.packQty ?? 1) : null
  const pos = my != null && unit.length ? unit.filter((u) => u < my).length : null
  return <Page title="La concurrence" desc="Prix relevés, ramenés à la pièce pour comparer des lots différents." actions={<><Select aria-label="Produit" className="w-80" value={pid} empty="Choisir un produit" onChange={(x) => setSp({ p: x.target.value })} options={all.filter((x) => !x.product.archived).map((x) => [x.product.id, `${x.product.ref} · ${x.product.name}`])} />{e && <Button onClick={() => nav(`/produits/${pid}?t=marche`)}>Ajouter un concurrent</Button>}</>}>
    {!e || !l.length ? <Card><Empty title="Aucun prix concurrent pour ce produit" action={e && <Button variant="primary" onClick={() => nav(`/produits/${pid}?t=marche`)}>Ajouter un comparable</Button>}>Relevez trois à cinq annonces équivalentes sur Amazon et eBay.</Empty></Card> : <>
      <Stats><Stat label="Annonces relevées" value={l.length} sub={`${l.filter((c) => c.matchConfirmed).length} équivalence(s) confirmée(s)`} /><Stat label="Prix médian par pièce" value={eur(med)} sub={`de ${eur(unit[0])} à ${eur(unit.at(-1))}`} /><Stat label="Votre prix par pièce" value={eur(my)} sub={pos == null ? 'Renseignez votre prix de vente' : `${pos} annonce(s) moins chère(s)`} /><Stat label="Concurrents observés" value={int(e.product.competitorsCount)} sub="saisi sur la fiche" /><Stat label="Ventes observées" value={int(e.product.observedSales)} sub="saisi sur la fiche" /></Stats>
      {l.some((c) => !c.matchConfirmed) && <Notice tone="warn">Certaines équivalences ne sont pas confirmées. Ces prix servent d’ordre de grandeur, pas de référence.</Notice>}
      <Chart title="Prix par pièce" nature="releve" kind="bar" horizontal xLabel="Annonce" height={Math.max(160, l.length * 38 + 40)} fmt={eur} series={[{ key: 'v', label: 'Prix par pièce' }]} data={[...l.map((c) => ({ x: `${L.market[c.marketplace]} · ${(c.title ?? 'Annonce').slice(0, 22)}`, full: c.title ?? '', v: c.price! / c.packQty, dim: c.matchConfirmed ? 0 : 1 })), ...(my != null ? [{ x: 'Votre prix', full: 'Votre prix', v: my, dim: 0 }] : [])]} />
    </>}
    <DataTable name="Concurrence" rows={all.filter((x) => !x.product.archived)} getId={(x) => x.product.id} onRow={(x) => setSp({ p: x.product.id })} sort={[{ id: 'r', desc: true }]} cols={[{ id: 'p', label: 'Produit', v: (x) => `${x.product.ref} ${x.product.name}` }, { id: 'n', label: 'Annonces relevées', align: 'right', v: (x) => comps.filter((c) => c.productId === x.product.id).length }, { id: 'a', label: 'Amazon médian', align: 'right', v: (x) => x.amazonPrice, cell: (x) => eur(x.amazonPrice) }, { id: 'e', label: 'eBay médian', align: 'right', v: (x) => x.ebayPrice, cell: (x) => eur(x.ebayPrice) }, { id: 'v', label: 'Votre prix', align: 'right', v: (x) => x.product.sellPrice, cell: (x) => eur(x.product.sellPrice) }, { id: 'c', label: 'Concurrents', align: 'right', v: (x) => x.product.competitorsCount, cell: (x) => int(x.product.competitorsCount) }, { id: 'r', label: 'Avis du comparable', align: 'right', v: (x) => x.product.reviewsCount, cell: (x) => int(x.product.reviewsCount) }]} />
  </Page>
}
