import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Papa from 'papaparse'
import { Archive, ArchiveRestore, Calculator, GitCompareArrows, Heart, MoreHorizontal, PenLine, Plus, Search, SlidersHorizontal, Shuffle, Trash2, Trophy, Upload, Package } from 'lucide-react'
import { type Enriched } from '@shared/derive.ts'
import { isValid, quest, toSort } from '@shared/progress.ts'
import { mapColumns, parseNumber, PRODUCT_COLUMNS } from '@shared/csv.ts'
import * as L from '@shared/labels.ts'
import { act, call, save, useEnriched, useList, useReady, useSettings } from '@/lib/mp.ts'
import { Badge, Button, Card, cn, confirm, Dialog, Empty, Field, Fold, IconButton, Input, Menu, MenuTrigger, Notice, NumField, Page, Segmented, Select, Switch } from '@/components/ui.tsx'
import { catColor, ProductArt, tint } from '@/components/play.tsx'
import { DataTable, MiniTable, type Col } from '@/components/table.tsx'
import { EntityDialog } from '@/components/form.tsx'
import { removeRows } from '@/components/entity.tsx'
import { productFields } from '@/lib/fields.ts'
import { DASH, date, eur, int, pct } from '@/lib/format.ts'
import { marginTone, ProductStatus, Score } from '@/lib/view.tsx'
import { Dots } from './home.tsx'
import { SortDeck } from './sort.tsx'

export const Thumb = ({ url, className }: { url: string | null | undefined; className?: string }) => <span className={cn('flex size-9 shrink-0 items-center justify-center overflow-hidden rounded border bg-raise text-mut', className)}>{url ? <img src={url} alt="" className="size-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none' }} /> : <Package className="size-4" strokeWidth={1.5} />}</span>
/** Vignette : image validée du studio, sinon adresse saisie. */
export function useThumbs() {
  const imgs = useList('generatedImages')
  return useMemo(() => { const m = new Map<string, string>(); for (const i of imgs) if (i.productId && i.status === 'validee' && (!m.has(i.productId) || i.kind !== 'reference')) m.set(i.productId, `mp://media/${i.file}`); return (e: Enriched) => m.get(e.product.id) ?? e.product.imageUrl }, [imgs])
}
const demand = (e: Enriched) => e.product.observedSales ?? null

function useCols(menu: (e: Enriched) => React.ReactNode, min: number): Col<Enriched>[] {
  const thumb = useThumbs()
  return useMemo(() => [
    { id: 'fav', label: '', v: (e) => (e.product.favorite ? 1 : 0), noExport: true, sortable: false, width: 34, cell: (e) => <IconButton label={e.product.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} onClick={(x) => { x.stopPropagation(); void act(() => save('products', { id: e.product.id, favorite: !e.product.favorite })) }}><Heart className={e.product.favorite ? 'fill-acc text-acc' : ''} /></IconButton> },
    { id: 'ref', label: 'Réf.', hidden: true, v: (e) => e.product.ref, cell: (e) => <span className="whitespace-nowrap">{e.product.ref}</span> },
    { id: 'name', label: 'Produit', v: (e) => e.product.name, cell: (e) => <div className="flex min-w-56 items-center gap-2.5"><ProductArt p={e.product} url={thumb(e)} className="size-11" /><div><div className="font-title text-base leading-tight font-semibold">{e.product.name}</div><div className="text-xs text-mut">{e.product.category}</div></div></div> },
    { id: 'category', label: 'Catégorie', v: (e) => e.product.category, hidden: true },
    { id: 'supplier', label: 'Fournisseur', v: (e) => e.supplier?.name },
    { id: 'buy', label: 'Achat', hidden: true, align: 'right', v: (e) => (e.offer?.unitPrice != null ? e.offer.unitPrice * e.offer.fxToEur : null), cell: (e) => eur(e.offer?.unitPrice != null ? e.offer.unitPrice * e.offer.fxToEur : null) },
    { id: 'ship', label: 'Livraison', hidden: true, align: 'right', v: (e) => (e.offer?.shipping != null ? e.offer.shipping * e.offer.fxToEur : null), cell: (e) => eur(e.offer?.shipping != null ? e.offer.shipping * e.offer.fxToEur : null) },
    { id: 'delay', label: 'Délai max.', align: 'right', v: (e) => e.offer?.deliveryMax, cell: (e) => (e.offer?.deliveryMax != null ? `${e.offer.deliveryMax} j` : DASH), hidden: true },
    { id: 'sell', label: 'Vente', align: 'right', v: (e) => e.product.sellPrice, cell: (e) => eur(e.product.sellPrice) },
    { id: 'market', label: 'Prix Amazon relevé', align: 'right', v: (e) => e.amazonPrice, cell: (e) => eur(e.amazonPrice) },
    { id: 'marketE', label: 'Prix eBay relevé', align: 'right', v: (e) => e.ebayPrice, cell: (e) => eur(e.ebayPrice), hidden: true },
    { id: 'margin', label: 'Marge', align: 'right', v: (e) => e.margin, cell: (e) => <span className={marginTone(e.margin, min)}>{eur(e.margin)}</span> },
    { id: 'rate', label: 'Taux', hidden: true, align: 'right', v: (e) => e.marginRate, cell: (e) => pct(e.marginRate) },
    { id: 'demand', label: 'Ventes obs.', hidden: true, align: 'right', v: demand, cell: (e) => int(demand(e)) },
    { id: 'reviews', label: 'Avis', align: 'right', v: (e) => e.product.reviewsCount, cell: (e) => int(e.product.reviewsCount), hidden: true },
    { id: 'comp', label: 'Concurrents', hidden: true, align: 'right', v: (e) => e.product.competitorsCount, cell: (e) => int(e.product.competitorsCount) },
    { id: 'score', label: 'Score', align: 'center', v: (e) => e.score.total, cell: (e) => <Score e={e} /> },
    { id: 'conf', label: 'Confiance', hidden: true, align: 'right', v: (e) => e.score.confidence, cell: (e) => `${e.score.confidence} %` },
    { id: 'status', label: 'Statut', v: (e) => L.productStatus[e.product.status], cell: (e) => <ProductStatus v={e.product.status} /> },
    { id: 'verified', label: 'Vérifié le', v: (e) => e.offer?.checkedAt?.slice(0, 10) ?? e.product.verifiedAt, cell: (e) => date(e.offer?.checkedAt ?? e.product.verifiedAt), hidden: true },
    { id: 'act', label: '', v: () => null, noExport: true, sortable: false, align: 'right', cell: (e) => <span onClick={(x) => x.stopPropagation()}>{menu(e)}</span> }
  ], [menu, min, thumb])
}

function ProductTable({ rows, manage, name, empty, toolbar }: { rows: Enriched[]; manage?: boolean; name: string; empty?: React.ReactNode; toolbar?: React.ReactNode }) {
  const nav = useNavigate(), s = useSettings(), [cmp, setCmp] = useState<Enriched[] | null>(null), [bulk, setBulk] = useState<{ l: Enriched[]; clear: () => void } | null>(null)
  const cols = useCols(useMemo(() => (e: Enriched) => <Menu trigger={<MenuTrigger label="Actions" icon={MoreHorizontal} />} items={[
    { label: 'Calculer la rentabilité', icon: Calculator, onSelect: () => nav(`/calculateur?p=${e.product.id}`) }, { label: 'Créer une annonce', icon: PenLine, onSelect: () => nav(`/annonces/creer?p=${e.product.id}`) }, 'sep',
    { label: e.product.archived ? 'Désarchiver' : 'Archiver', icon: e.product.archived ? ArchiveRestore : Archive, onSelect: () => void act(() => save('products', { id: e.product.id, archived: !e.product.archived })) },
    { label: 'Supprimer', icon: Trash2, danger: true, onSelect: () => void removeRows('products', [e.product.id], `« ${e.product.name} »`) }]} />, [nav]), s.minMargin)
  const cats = Object.fromEntries([...new Set(rows.map((e) => e.product.category))].sort().map((c) => [c, c]))
  return <>
    <DataTable rows={rows} cols={cols} name={name} getId={(e) => e.product.id} onRow={(e) => nav(`/produits/${e.product.id}`)} sort={[{ id: 'score', desc: true }]} empty={empty} toolbar={toolbar} pageSize={50} extraSearch={(e) => `${e.product.keywords ?? ''} ${e.product.description ?? ''}`}
      facets={[{ id: 'cat', label: 'Toutes les catégories', options: cats, get: (e) => e.product.category }, { id: 'status', label: 'Tous les statuts', options: L.productStatus, get: (e) => e.product.status }, { id: 'risk', label: 'Risque réglementaire', options: L.risk, get: (e) => e.product.regulatoryRisk },
        { id: 'state', label: 'État des données', options: { ok: 'Marge calculable', ko: 'Données insuffisantes', block: 'Bloqués' }, get: (e) => [e.margin != null ? 'ok' : '', e.score.insufficient ? 'ko' : '', e.score.blocked ? 'block' : ''] }]}
      bulk={(l, clear) => <><Button size="sm" icon={GitCompareArrows} disabled={l.length < 2 || l.length > 6} title="De 2 à 6 produits" onClick={() => setCmp(l)}>Comparer</Button><Button size="sm" icon={Heart} onClick={() => act(() => call('db:bulk', 'products', l.map((e) => ({ id: e.product.id, favorite: true }))), 'Ajoutés aux favoris')}>Favoris</Button>
        {manage && <><Button size="sm" icon={SlidersHorizontal} onClick={() => setBulk({ l, clear })}>Modifier</Button><Button size="sm" icon={Archive} onClick={async () => { await act(() => call('db:bulk', 'products', l.map((e) => ({ id: e.product.id, archived: true }))), 'Archivés'); clear() }}>Archiver</Button><Button size="sm" variant="danger" icon={Trash2} onClick={async () => { if (await removeRows('products', l.map((e) => e.product.id), '')) clear() }}>Supprimer</Button></>}</>} />
    <CompareDialog rows={cmp} onClose={() => setCmp(null)} />
    {bulk && <BulkDialog {...bulk} onClose={() => setBulk(null)} />}
  </>
}
function CompareDialog({ rows, onClose }: { rows: Enriched[] | null; onClose: () => void }) {
  const l = rows ?? []
  const line = (label: string, f: (e: Enriched) => React.ReactNode) => [label, ...l.map(f)]
  return <Dialog open={!!rows} onClose={onClose} title="Comparaison de produits" size="xl"><MiniTable head={['', ...l.map((e) => e.product.ref)]} rows={[
    line('Produit', (e) => <span className="whitespace-normal">{e.product.name}</span>), line('Score', (e) => <Score e={e} wide />), line('Confiance', (e) => `${e.score.confidence} %`), line('Fournisseur', (e) => e.supplier?.name ?? DASH), line('Coût rendu client', (e) => eur(e.cost)), line('Prix de vente', (e) => eur(e.product.sellPrice)),
    line('Marge eBay', (e) => <span className={marginTone(e.marginEbay)}>{eur(e.marginEbay)}</span>), line('Marge Amazon', (e) => <span className={marginTone(e.marginAmazon)}>{eur(e.marginAmazon)}</span>), line('Taux de marge', (e) => pct(e.marginRate)), line('Publicité maximale', (e) => pct(e.maxAdPct)), line('Prix Amazon relevé', (e) => eur(e.amazonPrice)), line('Prix eBay relevé', (e) => eur(e.ebayPrice)),
    line('Ventes observées', (e) => int(e.product.observedSales)), line('Concurrents', (e) => int(e.product.competitorsCount)), line('Délai maximal', (e) => (e.offer?.deliveryMax != null ? `${e.offer.deliveryMax} jours` : DASH)), line('Dimensions', (e) => e.product.dimensions ?? DASH), line('Matières', (e) => e.product.materials ?? DASH), line('Pièces par lot', (e) => int(e.offer?.packQty)),
    line('Risque de retour', (e) => (e.product.returnRisk ? L.risk[e.product.returnRisk] : DASH)), line('Risque réglementaire', (e) => (e.product.regulatoryRisk ? L.risk[e.product.regulatoryRisk] : DASH))]} /></Dialog>
}
function BulkDialog({ l, clear, onClose }: { l: Enriched[]; clear: () => void; onClose: () => void }) {
  const [k, setK] = useState('status'), [v, setV] = useState('')
  const num = ['adPct', 'sellPrice', 'vatRate', 'ebayFeePct', 'amazonFeePct'].includes(k), opts = { status: L.productStatus, returnRisk: L.risk, regulatoryRisk: L.risk }[k]
  const ok = v !== '' && (!num || parseNumber(v) !== null)
  return <Dialog open onClose={onClose} title={`Modifier ${l.length} produits`} size="sm" footer={<><Button onClick={onClose}>Annuler</Button><Button variant="primary" disabled={!ok} onClick={async () => { const r = await act(() => call('db:bulk', 'products', l.map((e) => ({ id: e.product.id, [k]: num ? parseNumber(v) : v }))), (n) => `${n} produits modifiés`); if (r) { clear(); onClose() } }}>Appliquer</Button></>}>
    <div className="flex flex-col gap-3"><Field label="Champ" htmlFor="bk"><Select id="bk" value={k} onChange={(e) => { setK(e.target.value); setV('') }} options={{ status: 'Statut', category: 'Catégorie', sellPrice: 'Prix de vente (€)', adPct: 'Publicité (%)', vatRate: 'TVA (%)', ebayFeePct: 'Commission eBay (%)', amazonFeePct: 'Commission Amazon (%)', returnRisk: 'Risque de retour', regulatoryRisk: 'Risque réglementaire' }} /></Field>
      <Field label="Nouvelle valeur" htmlFor="bv">{opts ? <Select id="bv" value={v} onChange={(e) => setV(e.target.value)} options={opts} empty="Choisir" /> : <Input id="bv" value={v} onChange={(e) => setV(e.target.value)} inputMode={num ? 'decimal' : 'text'} />}</Field><p className="text-xs text-mut">Si un seul produit ne remplit pas les conditions, rien n’est modifié.</p></div></Dialog>
}

/** Import CSV : correspondance des colonnes contrôlée avant écriture. */
function ImportDialog({ file, onClose }: { file: { name: string; text: string } | null; onClose: () => void }) {
  const products = useList('products'), suppliers = useList('suppliers'), [err, setErr] = useState<string[]>([]), [ov, setOv] = useState<Record<string, string>>({})
  const p = useMemo(() => (file ? Papa.parse<Record<string, string>>(file.text.replace(/^\ufeff/, ''), { header: true, skipEmptyLines: true }) : null), [file])
  const heads = p?.meta.fields ?? [], map = { ...mapColumns(heads, PRODUCT_COLUMNS), ...ov }
  const lab: Record<string, string> = { ref: 'Référence', name: 'Nom', category: 'Catégorie', sellPrice: 'Prix de vente', description: 'Description', dimensions: 'Dimensions', materials: 'Matières', weightG: 'Poids (g)', observedSales: 'Ventes observées', reviewsCount: 'Avis', rating: 'Note', competitorsCount: 'Concurrents', notes: 'Notes', supplier: 'Fournisseur', buyPrice: 'Prix d’achat', shipping: 'Livraison', url: 'Lien source' }
  const run = async () => {
    const errors: string[] = []; let ok = 0
    const byRef = new Map(products.map((x) => [x.ref, x.id])), sup = new Map(suppliers.map((x) => [x.name.toLowerCase(), x.id]))
    let next = Math.max(0, ...products.map((x) => +(x.ref.match(/^MP-(\d+)$/)?.[1] ?? 0)))
    for (const [i, r] of (p?.data ?? []).entries()) {
      const g = (k: string) => (map[k] ? r[map[k]]?.trim() || null : null), n = (k: string) => { const t = g(k); if (t === null) return undefined; const v = parseNumber(t); if (v === null) throw new Error(`« ${t} » n’est pas un nombre (${lab[k]})`); return v }
      try {
        const name = g('name'); if (!name) throw new Error('nom manquant')
        const ref = g('ref') ?? `MP-${String(++next).padStart(3, '0')}`, id = byRef.get(ref)
        const row: Record<string, unknown> = { ref, name, ...(id ? { id } : { category: 'Non classé', status: 'incomplet' }) }
        for (const k of ['category', 'description', 'dimensions', 'materials', 'notes']) { const v = g(k); if (v) row[k] = v }
        for (const k of ['sellPrice', 'weightG', 'rating']) { const v = n(k); if (v !== undefined) row[k] = v }
        for (const k of ['observedSales', 'reviewsCount', 'competitorsCount']) { const v = n(k); if (v !== undefined) row[k] = Math.round(v) }
        const buy = n('buyPrice'), ship = n('shipping'), sn = g('supplier')
        const saved = (await window.mp.invoke('db:save', 'products', row)) as { ok: boolean; value?: { id: string }; error?: string }
        if (!saved.ok) throw new Error(saved.error)
        byRef.set(ref, saved.value!.id)
        if (sn && buy !== undefined) {
          let sid = sup.get(sn.toLowerCase())
          if (!sid) { sid = (await save('suppliers', { name: sn, sourceNote: `Import CSV ${file!.name}` })).id; sup.set(sn.toLowerCase(), sid) }
          await save('supplierOffers', { productId: saved.value!.id, supplierId: sid, unitPrice: buy, shipping: ship ?? null, note: `Import CSV ${file!.name}` })
        }
        const url = g('url'); if (url) await save('productSources', { productId: saved.value!.id, kind: 'autre', url })
        ok++
      } catch (e) { errors.push(`Ligne ${i + 2} : ${(e as Error).message}`) }
    }
    await act(() => call('notifications:run'), `${ok} produit(s) importé(s)${errors.length ? `, ${errors.length} erreur(s)` : ''}`)
    if (errors.length) setErr(errors); else close()
  }
  const close = () => { setErr([]); setOv({}); onClose() }
  return <Dialog open={!!file} onClose={close} title="Importer des produits" desc={file && `${file.name}, ${p?.data.length ?? 0} lignes. Une référence existante est mise à jour.`} size="lg" footer={<><Button onClick={close}>{err.length ? 'Fermer' : 'Annuler'}</Button>{!err.length && <Button variant="primary" disabled={!map.name || !p?.data.length} onClick={run}>Importer</Button>}</>}>
    {err.length > 0 ? <Notice tone="warn" title={`${err.length} ligne(s) non importée(s)`}><ul className="mt-1 max-h-72 overflow-y-auto">{err.map((x) => <li key={x}>{x}</li>)}</ul></Notice> : <>
      {!map.name && <Notice tone="neg" className="mb-3">Choisissez la colonne qui contient le nom du produit.</Notice>}
      <div className="grid grid-cols-3 gap-3">{Object.keys(PRODUCT_COLUMNS).map((k) => <Field key={k} label={lab[k]} htmlFor={`im-${k}`}><Select id={`im-${k}`} value={map[k] ?? ''} empty="Ignorer" options={heads.map((h) => [h, h])} onChange={(e) => setOv({ ...ov, [k]: e.target.value })} /></Field>)}</div></>}
  </Dialog>
}

export const nextRef = (l: { ref: string }[]) => `MP-${String(Math.max(0, ...l.map((x) => +(x.ref.match(/^MP-(\d+)$/)?.[1] ?? 0))) + 1).padStart(3, '0')}`

export function Catalog() {
  const all = useEnriched(), nav = useNavigate(), [arch, setArch] = useState<'actifs' | 'archives'>('actifs'), [edit, setEdit] = useState<Record<string, unknown> | null>(null), [file, setFile] = useState<{ name: string; text: string } | null>(null)
  const rows = useMemo(() => all.filter((e) => e.product.archived === (arch === 'archives')), [all, arch])
  return <Page title="Catalogue" desc="Toutes vos fiches. Cochez-en plusieurs pour les comparer ou les modifier." actions={<><Segmented label="Affichage" options={[['actifs', 'Actifs'], ['archives', `Archives (${all.filter((e) => e.product.archived).length})`]]} value={arch} onChange={setArch} /><Button icon={Upload} onClick={async () => { const f = await act(() => call('file:openCsv')); if (f) setFile(f) }}>Importer un CSV</Button><Button variant="primary" icon={Plus} onClick={() => setEdit({ ref: nextRef(all.map((e) => e.product)) })}>Nouveau produit</Button></>}>
    <ProductTable rows={rows} manage name="Catalogue" empty={<Empty icon={Package} title={arch === 'archives' ? 'Aucun produit archivé' : 'Le catalogue est vide'}>Créez une fiche ou importez un fichier CSV.</Empty>} />
    <EntityDialog entity="products" fields={productFields} row={edit} onClose={() => setEdit(null)} title="Nouveau produit" onSaved={(r) => nav(`/produits/${r.id}`)} />
    <ImportDialog file={file} onClose={() => setFile(null)} />
  </Page>
}
/** Carte d'un produit : l'essentiel, son avancement, et rien de vide. */
export function ProductCards({ rows, empty, limit = 24 }: { rows: Enriched[]; empty?: React.ReactNode; limit?: number }) {
  const nav = useNavigate(), thumb = useThumbs(), s = useSettings(), sources = useList('productSources'), comps = useList('marketplaceComparisons'), [n, setN] = useState(limit)
  if (!rows.length) return <Card>{empty ?? <Empty icon={Search} title="Aucun produit">Élargissez vos filtres.</Empty>}</Card>
  return <><ul className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' }}>{rows.slice(0, n).map((e) => { const p = e.product, q = quest(e, sources, comps.some((c) => c.productId === p.id && c.matchConfirmed && c.price != null)), k = q.filter((x) => x.done).length
    return <li key={p.id} data-card={p.ref} className="group relative flex flex-col overflow-hidden rounded-3xl border bg-card transition duration-100 hover:-translate-y-0.5 hover:border-line2"><button type="button" onClick={() => nav(`/produits/${p.id}`)} className="flex flex-1 flex-col text-left"><ProductArt p={p} url={thumb(e)} className="h-32 w-full rounded-none [&>svg]:size-14" />
      <span className="flex flex-1 flex-col gap-1 p-4"><span className="text-xs text-mut">{p.category}</span><span className="font-title text-lg leading-tight font-semibold">{p.name}</span><span className="mt-auto flex items-end justify-between gap-3 pt-3">{e.margin != null ? <span><span className="block text-xs text-mut">Marge estimée</span><span className={cn('num font-title text-xl font-semibold', marginTone(e.margin, s.minMargin))}>{eur(e.margin)}</span></span> : <span><span className="block text-xs text-mut">Prix Amazon indicatif</span><span className="num font-title text-xl font-semibold">{e.amazonPrice != null ? eur(e.amazonPrice) : 'Non relevé'}</span></span>}{e.score.blocked ? <Badge tone="neg">Bloqué</Badge> : p.status === 'rejete' ? <Badge tone="neg">Écarté</Badge> : ['valide', 'pret', 'publie'].includes(p.status) ? <ProductStatus v={p.status} /> : null}</span><Dots n={k} of={q.length} className="mt-2" /></span></button>
      <button type="button" aria-label={p.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} aria-pressed={p.favorite} onClick={() => act(() => save('products', { id: p.id, favorite: !p.favorite }))} className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-card text-mut transition active:scale-90 hover:text-[var(--h-pink)]"><Heart className={cn('size-5', p.favorite && 'fill-[var(--h-pink)] text-[var(--h-pink)]')} /></button></li> })}</ul>
    {rows.length > n && <Button className="self-center" onClick={() => setN(n + 24)}>Afficher plus ({rows.length - n})</Button>}</>
}
export function Favorites() {
  const nav = useNavigate(), all = useEnriched(), rows = useMemo(() => all.filter((e) => e.product.favorite && !e.product.archived), [all]), marks = useList('bookmarks').filter((b) => b.kind === 'favori')
  return <Page title="Mes favoris" desc="Les idées que vous avez gardées, avec leur avancement."><ProductCards rows={rows} empty={<Empty icon={Heart} title="Aucun favori pour l’instant" action={<Button variant="primary" icon={Shuffle} onClick={() => nav('/gagnants?tri=1')}>Trier les idées</Button>}>Gardez une idée pendant le tri, ou cliquez sur le cœur d’une carte.</Empty>} />
    {marks.length > 0 && <Card title="Pages web gardées"><ul className="flex flex-col divide-y">{marks.map((b) => <li key={b.id} className="flex items-center gap-2 py-1.5"><button type="button" className="min-w-0 flex-1 truncate text-left text-acc-ink hover:underline" onClick={() => nav(`/navigateur?u=${encodeURIComponent(b.url)}`)}>{b.title || b.url}</button><IconButton label="Retirer" icon={Trash2} onClick={() => act(() => call('db:remove', 'bookmarks', [b.id]))} /></li>)}</ul></Card>}</Page>
}

interface Crit { category: string; maxBuy: number; minSell: number; minMargin: number; maxDelay: number; eu: boolean; maxComp: number; minSales: number; risk: '' | 'faible' | 'moyen'; unknown: boolean }
const noCrit: Crit = { category: '', maxBuy: 0, minSell: 0, minMargin: 0, maxDelay: 0, eu: false, maxComp: 0, minSales: 0, risk: '', unknown: true }
const EU = /allemagne|autriche|belgique|bulgarie|chypre|croatie|danemark|espagne|estonie|finlande|france|gr[eè]ce|hongrie|irlande|italie|lettonie|lituanie|luxembourg|malte|pays-bas|pologne|portugal|r[eé]publique tch|roumanie|slovaqui|slov[eé]nie|su[eè]de|union europ|germany|spain|italy|poland|netherlands|czech|\b(ue|eu|de|fr|be|es|it|nl|pl|cz)\b/i
/** Moteur d'opportunités : filtre les données réellement enregistrées ; une valeur inconnue ne vaut jamais un succès. */
function matches(e: Enriched, c: Crit): { ok: boolean; unknown: string[] } {
  const u: string[] = []
  const t = (on: boolean, label: string, v: number | null | undefined, f: (x: number) => boolean) => { if (!on) return true; if (v == null) { u.push(label); return true } return f(v) }
  let ok = (!c.category || e.product.category === c.category) && t(c.maxBuy > 0, 'coût', e.cost, (x) => x <= c.maxBuy) && t(c.minSell > 0, 'prix de vente', e.product.sellPrice ?? e.amazonPrice, (x) => x >= c.minSell) && t(c.minMargin > 0, 'marge', e.margin, (x) => x >= c.minMargin)
    && t(c.maxDelay > 0, 'délai', e.offer?.deliveryMax, (x) => x <= c.maxDelay) && t(c.maxComp > 0, 'concurrents', e.product.competitorsCount, (x) => x <= c.maxComp) && t(c.minSales > 0, 'ventes', demand(e), (x) => x >= c.minSales)
  if (c.eu) { if (!e.offer?.shipsFrom) u.push('pays d’expédition'); else ok = ok && EU.test(e.offer.shipsFrom) }
  if (c.risk) { const r = e.product.regulatoryRisk, q = e.product.returnRisk; const lim = c.risk === 'faible' ? ['faible'] : ['faible', 'moyen']; if (!r || !q) u.push('risques'); ok = ok && (!r || lim.includes(r)) && (!q || lim.includes(q)) }
  return { ok: ok && (c.unknown || !u.length), unknown: u }
}
export function Winners() {
  const [sp, setSp] = useSearchParams(), all = useEnriched(), ready = useReady('products'), sources = useList('productSources'), nav = useNavigate()
  const [tab, setTab] = useState<'candidats' | 'gagnants' | 'rejetes'>('candidats'), [c, setC] = useState<Crit>(noCrit), [q, setQ] = useState(''), [view, setView] = useState<'cartes' | 'liste'>('cartes')
  const act_ = all.filter((e) => !e.product.archived), win = act_.filter((e) => isValid(e, sources)), rej = act_.filter((e) => e.product.status === 'rejete' || e.score.blocked), left = act_.filter((e) => toSort(e.product)).length
  const base = tab === 'gagnants' ? win : tab === 'rejetes' ? rej : act_.filter((e) => !win.includes(e) && !rej.includes(e))
  const w = norm(q.trim()), res = base.filter((e) => !w || norm(`${e.product.name} ${e.product.category} ${e.product.keywords ?? ''} ${e.product.ref}`).includes(w)).map((e) => ({ e, m: matches(e, c) })).filter((x) => x.m.ok), rows = res.map((x) => x.e).sort((a, b) => b.score.total - a.score.total), partial = res.filter((x) => x.m.unknown.length).length
  const set = (p: Partial<Crit>) => setC({ ...c, ...p }), on = JSON.stringify(c) !== JSON.stringify(noCrit), cats = [...new Set(base.map((e) => e.product.category))].sort()
  if (!ready) return null
  if (sp.get('tri')) return <SortDeck all={all} onClose={() => setSp({})} />
  return <Page title="Idées de produits" desc="Des pistes à creuser. Une idée devient un produit gagnant quand sa fiche est entièrement validée." actions={<Segmented label="Affichage" value={tab} onChange={setTab} options={[['candidats', `À creuser (${act_.length - win.length - rej.length})`], ['gagnants', `Gagnants (${win.length})`], ['rejetes', `Écartées (${rej.length})`]]} />}>
    {tab === 'candidats' && left > 0 && <section className="flex flex-wrap items-center gap-x-6 gap-y-4 overflow-hidden rounded-3xl border bg-card p-6"><span aria-hidden className="relative h-20 w-28 shrink-0">{act_.filter((e) => toSort(e.product)).slice(0, 3).reverse().map((e) => <ProductArt key={e.product.id} p={e.product} className="absolute top-1 left-6 size-18 rounded-2xl border-3 border-card" />).map((x, i, l) => <span key={i} className="absolute inset-0" style={{ transform: `translateX(${(i - (l.length - 1)) * 12 + 12}px) rotate(${(i - (l.length - 1)) * 9 + 4}deg)` }}>{x}</span>)}</span><div className="min-w-64 flex-1"><h2 className="text-2xl font-bold">{left} idée{left > 1 ? 's' : ''} à trier</h2><p className="mt-0.5 text-base text-mut">Une carte à la fois : on garde ou on écarte.</p></div><Button size="lg" className="fill border-0 hover:brightness-110" icon={Shuffle} onClick={() => setSp({ tri: '1' })}>Commencer le tri</Button></section>}
    <div className="flex flex-wrap items-center gap-2"><div className="relative w-64"><Search className="absolute top-2.5 left-3 size-4 text-mut" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une idée" aria-label="Rechercher une idée" className="pl-9" /></div>
      {cats.map((x) => { const k = c.category === x; return <button key={x} type="button" aria-pressed={k} style={tint(catColor(x))} onClick={() => set({ category: k ? '' : x })} className={cn('h-9 rounded-full px-3.5 font-medium', k ? 'fill' : 'tint')}>{x}</button> })}
      <div className="ml-auto"><Segmented label="Présentation" value={view} onChange={setView} options={[['cartes', 'Cartes'], ['liste', 'Liste']]} /></div></div>
    <Fold title={<span className="flex items-center gap-2"><SlidersHorizontal className="size-4 text-mut" />Critères précis{on && <Badge tone="acc">Actifs</Badge>}</span>}><p className="mb-3 text-mut">Filtre vos fiches enregistrées. 0 désactive un critère.</p>
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
        <NumField label="Budget d’achat maximal" suffix="€" value={c.maxBuy} onChange={(v) => set({ maxBuy: v })} /><NumField label="Prix de vente minimal" suffix="€" value={c.minSell} onChange={(v) => set({ minSell: v })} /><NumField label="Marge minimale" suffix="€" value={c.minMargin} onChange={(v) => set({ minMargin: v })} /><NumField label="Délai maximal" suffix="j" value={c.maxDelay} onChange={(v) => set({ maxDelay: v })} /><NumField label="Concurrents maximum" value={c.maxComp} onChange={(v) => set({ maxComp: v })} /><NumField label="Ventes observées minimum" value={c.minSales} onChange={(v) => set({ minSales: v })} />
        <Field label="Risque acceptable" htmlFor="cr-r"><Select id="cr-r" empty="Tous" value={c.risk} onChange={(e) => set({ risk: e.target.value as Crit['risk'] })} options={{ faible: 'Faible uniquement', moyen: 'Faible ou moyen' }} /></Field>
        <label className="flex items-center gap-2 self-end pb-2"><Switch label="Entrepôt européen" checked={c.eu} onChange={(v) => set({ eu: v })} />Entrepôt européen</label><label className="flex items-center gap-2 self-end pb-2"><Switch label="Inclure les données manquantes" checked={c.unknown} onChange={(v) => set({ unknown: v })} />Garder les inconnus</label>{on && <Button size="sm" variant="ghost" className="self-end" onClick={() => setC(noCrit)}>Réinitialiser</Button>}
      </div></Fold>
    {on && partial > 0 && <p className="text-warn-ink">{partial} résultat(s) gardé(s) alors qu’au moins un critère n’est pas renseigné sur la fiche.</p>}
    {(() => { const empty = tab === 'gagnants' ? <Empty icon={Trophy} title="Pas encore de produit gagnant">Complétez une idée étape par étape : sa fiche vous dit toujours quoi faire ensuite.</Empty> : q.trim() ? <Empty icon={Search} title="Aucune idée ne correspond" action={<Button onClick={() => nav(`/recherche/ebay?q=${encodeURIComponent(q.trim())}`)}>Chercher « {q.trim()} » en ligne</Button>} /> : undefined; return view === 'cartes' ? <ProductCards key={tab} rows={rows} empty={empty} /> : <ProductTable rows={rows} name="Produits" empty={empty} /> })()}
  </Page>
}
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export { confirm }
