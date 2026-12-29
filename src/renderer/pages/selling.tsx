import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ClipboardCheck, Copy, ExternalLink, Pause, Play, Sparkles, Wand2 } from 'lucide-react'
import { buildListing, LANGS, LIMITS, type Lang, type ListingDraft } from '@shared/listing.ts'
import type { Listing } from '@shared/types.ts'
import * as L from '@shared/labels.ts'
import { act, call, open, save, useEnriched, useList, useMode } from '@/lib/mp.ts'
import { Badge, Bar, Button, Card, Checkbox, cn, Dialog, Empty, Field, IconButton, Input, Notice, NumField, Page, Segmented, Select, Textarea } from '@/components/ui.tsx'
import { DataTable, ExportMenu } from '@/components/table.tsx'
import { EntityTable } from '@/components/entity.tsx'
import { listingFields } from '@/lib/fields.ts'
import { DASH, date, eur, today } from '@/lib/format.ts'
import { Status } from '@/lib/view.tsx'
import { Thumb, useThumbs } from './products.tsx'

export const copy = (t: string, what = 'Texte') => act(async () => { await navigator.clipboard.writeText(t) }, `${what} copié`)
const COUNTRIES = { BE: 'Belgique', FR: 'France', DE: 'Allemagne', NL: 'Pays-Bas', ES: 'Espagne', IT: 'Italie', LU: 'Luxembourg', AT: 'Autriche', IE: 'Irlande' }

export function ListingCreator() {
  const [sp, setSp] = useSearchParams(), nav = useNavigate(), all = useEnriched(), variants = useList('productVariants'), { ai } = useMode(), conf = useList('aiConfigurations').find((c) => c.purpose === 'texte'), thumb = useThumbs()
  const pid = sp.get('p') ?? '', e = all.find((x) => x.product.id === pid)
  const [m, setM] = useState<'ebay' | 'amazon'>('ebay'), [lang, setLang] = useState<Lang>('fr'), [country, setCountry] = useState('BE'), [tone, setTone] = useState<'neutre' | 'premium' | 'direct'>('neutre'), [price, setPrice] = useState(0), [hl, setHl] = useState(''), [name, setName] = useState(''), [comp, setComp] = useState('')
  const [d, setD] = useState<ListingDraft | null>(null), [review, setReview] = useState(false), [checks, setChecks] = useState<Record<string, boolean>>({}), [aiOut, setAiOut] = useState(false)
  useEffect(() => { setPrice(e?.product.sellPrice ?? 0); setD(null); setName('') }, [pid, !e])
  const req = () => ({ product: { ...e!.product, sellPrice: price || null }, marketplace: m, lang, tone, highlights: hl.split('\n').map((x) => x.trim()).filter(Boolean), variants: variants.filter((v) => v.productId === pid).map((v) => v.name), offer: e!.offer, localName: name || undefined, compliance: comp || undefined })
  const gen = () => { setD(buildListing(req())); setAiOut(false) }
  const genAi = () => act(async () => {
    const base = buildListing(req()), p = e!.product
    const facts = { nom: name || p.name, description: p.description, caracteristiques: [hl, p.features].filter(Boolean).join('\n'), dimensions: p.dimensions, matieres: p.materials, poids_g: p.weightG, variantes: req().variants, livraison: e!.offer?.deliveryMax ? `${e!.offer.deliveryMin ?? ''}-${e!.offer.deliveryMax} jours` : null, conformite: comp || null }
    const t = await call('ai:chat', [{ role: 'user', text: `Rédige une annonce ${L.market[m]} en ${LANGS[lang]}, ton ${tone}. Utilise exclusivement les faits fournis ; n'ajoute aucune propriété, certification, compatibilité ou performance. Titre de ${LIMITS[m].title} caractères maximum, sans marque tierce ni superlatif. Réponds uniquement par un objet JSON : {"title": string, "bullets": string[] (5 au plus), "description": string, "keywords": string}.` }], JSON.stringify(facts), 'Tâche : rédaction d’annonce au format JSON strict.')
    const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) as Partial<ListingDraft>
    if (typeof j.title !== 'string' || typeof j.description !== 'string') throw new Error('Réponse de l’IA inexploitable. Réessayez ou utilisez le modèle local.')
    setD({ ...base, title: j.title.slice(0, LIMITS[m].title), description: j.description.slice(0, LIMITS[m].description), bullets: Array.isArray(j.bullets) ? j.bullets.map(String).slice(0, 5) : base.bullets, keywords: String(j.keywords ?? base.keywords), warnings: base.warnings.filter((w) => !/traduit|traduisez/.test(w)) }); setAiOut(true)
  }, 'Proposition reçue : relisez-la avant de l’enregistrer')
  const store = (status: 'brouillon' | 'prete') => act(() => save('marketplaceListings', { productId: pid, marketplace: m, language: lang, country, title: d!.title, description: d!.description, bullets: d!.bullets.join('\n'), keywords: d!.keywords, category: d!.category, price: price || null, status }), status === 'prete' ? 'Annonce prête, à publier sur la marketplace' : 'Brouillon enregistré')
  const over = d && d.title.length > LIMITS[m].title
  const items = ['Le titre et la description décrivent exactement ce que le client reçoit', 'Les images montrent le produit réel, accessoires inclus seulement', 'Le délai annoncé a été confirmé par le fournisseur', 'Fabricant et personne responsable dans l’UE sont indiqués', 'Aucune marque tierce ni certification non prouvée']
  return <Page title="Créateur d’annonces" desc="Prépare une annonce à partir de la fiche. Rien n’est publié depuis MarketPilot : vous gardez la main sur la marketplace.">
    <div className="grid items-start gap-4 xl:grid-cols-[380px_minmax(0,1fr)_minmax(0,1fr)]">
      <Card title="Paramètres"><div className="flex flex-col gap-3">
        <Field label="Produit" htmlFor="lp"><Select id="lp" value={pid} empty="Choisir un produit" onChange={(x) => setSp({ p: x.target.value })} options={all.filter((x) => !x.product.archived).map((x) => [x.product.id, `${x.product.ref} · ${x.product.name}`])} /></Field>
        <Field label="Marketplace"><Segmented label="Marketplace" value={m} onChange={(v) => { setM(v); setD(null) }} options={[['ebay', 'eBay'], ['amazon', 'Amazon']]} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Langue" htmlFor="ll"><Select id="ll" value={lang} onChange={(x) => setLang(x.target.value as Lang)} options={{ ...LANGS }} /></Field><Field label="Pays" htmlFor="lc"><Select id="lc" value={country} onChange={(x) => setCountry(x.target.value)} options={COUNTRIES} /></Field><NumField label="Prix" suffix="€" value={price} onChange={setPrice} /><Field label="Ton" htmlFor="lt"><Select id="lt" value={tone} onChange={(x) => setTone(x.target.value as typeof tone)} options={{ neutre: 'Neutre', premium: 'Soigné', direct: 'Direct' }} /></Field></div>
        {lang !== 'fr' && <Field label={`Nom du produit en ${LANGS[lang].toLowerCase()}`} htmlFor="ln"><Input id="ln" value={name} onChange={(x) => setName(x.target.value)} /></Field>}
        <Field label="Caractéristiques à mettre en avant (une par ligne)" htmlFor="lh" help="Uniquement des faits vérifiés"><Textarea id="lh" value={hl} onChange={(x) => setHl(x.target.value)} /></Field>
        <Field label="Conformité : fabricant et responsable UE" htmlFor="lg"><Textarea id="lg" className="min-h-14" value={comp} onChange={(x) => setComp(x.target.value)} /></Field>
        <div className="flex flex-wrap gap-2"><Button variant="primary" icon={Wand2} disabled={!e} onClick={gen}>Générer</Button><Button icon={Sparkles} disabled={!e || !ai || !conf?.model} title={!ai ? 'Disponible en mode assisté ou connecté' : !conf?.model ? 'Aucune IA de texte configurée' : undefined} onClick={genAi}>Générer avec l’IA</Button></div>
        {e?.score.blocked && <Notice tone="neg">Produit bloqué : {e.score.blockReasons.join(', ')}.</Notice>}
      </div></Card>
      {!d ? <Card className="xl:col-span-2"><Empty icon={Wand2} title="Votre annonce apparaîtra ici">{e ? 'Lancez la génération, puis corrigez librement chaque champ.' : 'Choisissez d’abord un produit.'}</Empty></Card> : <>
        <Card title="Contenu" sub={aiOut ? 'Proposition de l’IA, à relire' : 'Modèle local'} actions={<><Button size="sm" icon={Copy} onClick={() => copy([d.title, d.bullets.join('\n'), d.description].filter(Boolean).join('\n\n'), 'Annonce')}>Tout copier</Button><ExportMenu name={`Annonce ${e?.product.ref ?? ''}`} get={() => [{ name: 'Annonce', columns: [{ key: 'c', label: 'Champ' }, { key: 'v', label: 'Valeur' }], rows: [['Titre', d.title], ['Points forts', d.bullets.join('\n')], ['Description', d.description], ['Mots-clés', d.keywords], ['Catégorie', d.category], ['Prix', price], ['À compléter', d.missing.join(', ')]].map(([c, v]) => ({ c: c as string, v: v as string | number })) }]} /></>}>
          <div className="flex flex-col gap-3">
            <Field label={<span className="flex justify-between"><span>Titre</span><span className={cn('num', over && 'text-neg-ink')}>{d.title.length} / {LIMITS[m].title}</span></span>} htmlFor="dt"><div className="flex gap-1"><Input id="dt" value={d.title} aria-invalid={!!over} onChange={(x) => setD({ ...d, title: x.target.value })} /><IconButton label="Copier le titre" icon={Copy} onClick={() => copy(d.title, 'Titre')} /></div></Field>
            <Field label="Points forts" htmlFor="db"><Textarea id="db" value={d.bullets.join('\n')} onChange={(x) => setD({ ...d, bullets: x.target.value.split('\n') })} /></Field>
            <Field label={<span className="flex justify-between"><span>Description</span><span className="num">{d.description.length} / {LIMITS[m].description}</span></span>} htmlFor="dd"><Textarea id="dd" className="min-h-64" value={d.description} onChange={(x) => setD({ ...d, description: x.target.value })} /></Field>
            <Field label="Mots-clés" htmlFor="dk"><Input id="dk" value={d.keywords} onChange={(x) => setD({ ...d, keywords: x.target.value })} /></Field>
            <Field label="Catégorie proposée" htmlFor="dc" help="À confirmer dans l’arborescence de la marketplace"><Input id="dc" value={d.category} onChange={(x) => setD({ ...d, category: x.target.value })} /></Field>
            {d.missing.length > 0 && <Notice tone="warn" title="Informations manquantes">{d.missing.join(', ')}.</Notice>}{d.warnings.map((w) => <Notice key={w} tone="warn">{w}</Notice>)}
            <div className="flex flex-wrap gap-2"><Button onClick={() => store('brouillon')}>Enregistrer le brouillon</Button><Button variant="primary" icon={ClipboardCheck} disabled={!!over || !!e?.score.blocked} onClick={() => { setChecks({}); setReview(true) }}>Vérifier avant publication</Button></div>
          </div></Card>
        <Preview m={m} d={d} price={price} img={e ? thumb(e) : null} />
      </>}
    </div>
    <Dialog open={review} onClose={() => setReview(false)} title="Validation avant publication" desc="Cochez chaque point après contrôle." footer={<><Button onClick={() => setReview(false)}>Fermer</Button><Button icon={ExternalLink} disabled={!items.every((i) => checks[i])} onClick={async () => { const r = await store('prete'); if (r) { await copy(`${d!.title}\n\n${d!.description}`, 'Annonce'); await open(m === 'ebay' ? 'https://www.ebay.com/sh/lst/active' : 'https://sellercentral.amazon.com.be/'); setReview(false); nav('/annonces') } }}>Copier et ouvrir {L.market[m]}</Button><Button variant="primary" disabled={!items.every((i) => checks[i])} onClick={async () => { if (await store('prete')) { setReview(false); nav('/annonces') } }}>Marquer comme prête</Button></>}>
      {d && <div className="flex flex-col gap-3">{d.missing.length > 0 && <Notice tone="warn" title="Toujours manquant">{d.missing.join(', ')}.</Notice>}{items.map((i) => <label key={i} className="flex items-start gap-2.5"><Checkbox label={i} checked={!!checks[i]} onChange={(v) => setChecks({ ...checks, [i]: v })} />{i}</label>)}<p className="text-xs text-mut">La publication automatique par API demande une application approuvée par eBay ou Amazon et un jeton vendeur d’écriture. MarketPilot ne la propose pas : le contenu est copié, vous publiez.</p></div>}
    </Dialog>
  </Page>
}
function Preview({ m, d, price, img }: { m: 'ebay' | 'amazon'; d: ListingDraft; price: number; img: string | null | undefined }) {
  return <Card title={`Aperçu ${L.market[m]}`} sub="Mise en page indicative"><div className="select rounded-md border bg-white p-5 text-[13px] text-neutral-900"><div className={cn('flex gap-5', m === 'amazon' && 'flex-col 2xl:flex-row')}><Thumb url={img} className="size-44 rounded border-neutral-200 bg-neutral-100" />
    <div className="min-w-0 flex-1"><div className={cn('text-base leading-snug', m === 'ebay' ? 'font-semibold' : 'font-normal')}>{d.title}</div><div className="mt-2 border-t border-neutral-200 pt-2 text-xl">{price ? eur(price) : 'Prix à définir'}</div>
      {m === 'amazon' ? <ul className="mt-3 list-disc pl-4">{d.bullets.filter(Boolean).map((b) => <li key={b}>{b}</li>)}</ul> : <p className="mt-2 text-neutral-600">État : Neuf</p>}</div></div>
    <div className="mt-4 border-t border-neutral-200 pt-3 text-xs font-semibold text-neutral-600">{m === 'ebay' ? 'Description du vendeur' : 'Description du produit'}</div><p className="mt-1 whitespace-pre-line">{d.description}</p></div></Card>
}

export function Listings() {
  const products = useList('products'), nav = useNavigate(), all = useEnriched()
  const name = (i: string) => products.find((p) => p.id === i), set = (r: Listing, status: string) => act(() => save('marketplaceListings', { id: r.id, status, ...(status === 'active' && !r.publishedAt ? { publishedAt: today() } : {}) }), 'Statut local modifié : pensez à faire de même sur la marketplace')
  const risky = (r: Listing) => { const e = all.find((x) => x.product.id === r.productId); return e && r.status === 'active' ? (e.offer?.stock === 0 ? 'Rupture fournisseur' : (e.margin ?? 1) <= 0 ? 'Marge négative' : e.score.blocked ? 'Produit bloqué' : null) : null }
  return <Page title="Gestion des annonces" desc="Suivi de vos annonces eBay et Amazon. Les statuts sont locaux : la modification en ligne se fait sur la marketplace." actions={<Button variant="primary" onClick={() => nav('/annonces/creer')}>Créer une annonce</Button>}>
    <EntityTable entity="marketplaceListings" name="Annonces" formTitle="annonce" fields={listingFields} add={false} empty={<Empty title="Aucune annonce" action={<Button onClick={() => nav('/annonces/creer')}>Préparer une annonce</Button>}>Le créateur d’annonces part de la fiche produit.</Empty>}
      facets={[{ id: 'm', label: 'Marketplace', options: L.market, get: (r) => r.marketplace }, { id: 's', label: 'Statut', options: L.listingStatus, get: (r) => r.status }]}
      actions={(r) => <>{r.url && <IconButton label="Ouvrir l’annonce" icon={ExternalLink} onClick={() => open(r.url!)} />}<IconButton label="Copier le contenu" icon={Copy} onClick={() => copy(`${r.title}\n\n${r.description ?? ''}`, 'Annonce')} />{r.status === 'active' ? <IconButton label="Marquer suspendue" icon={Pause} onClick={() => set(r, 'suspendue')} /> : <IconButton label="Marquer active" icon={Play} onClick={() => set(r, 'active')} />}</>}
      cols={[{ id: 't', label: 'Titre', v: (r) => r.title, cell: (r) => <div className="max-w-xl"><div className="truncate font-medium">{r.title}</div><div className="text-xs text-mut">{name(r.productId)?.ref} {name(r.productId)?.name}</div></div> }, { id: 'm', label: 'Marketplace', v: (r) => L.market[r.marketplace] }, { id: 'l', label: 'Langue', v: (r) => LANGS[r.language as Lang] ?? r.language }, { id: 'p', label: 'Prix', align: 'right', v: (r) => r.price, cell: (r) => eur(r.price) }, { id: 'a', label: 'Pub', align: 'right', v: (r) => r.adRate, cell: (r) => (r.adRate != null ? `${r.adRate} %` : DASH) }, { id: 'd', label: 'Publiée le', v: (r) => r.publishedAt, cell: (r) => date(r.publishedAt) }, { id: 'w', label: 'Alerte', v: risky, cell: (r) => { const w = risky(r); return w ? <Badge tone="neg">{w}</Badge> : DASH } }, { id: 's', label: 'Statut', v: (r) => L.listingStatus[r.status], cell: (r) => <Status v={r.status} labels={L.listingStatus} /> }]} />
  </Page>
}

/** Note SEO : contrôles objectifs, sans promesse de classement. */
export function seoChecks(l: Pick<Listing, 'title' | 'description' | 'bullets' | 'keywords' | 'marketplace' | 'category' | 'price'>, kw: string) {
  const lim = LIMITS[l.marketplace], n = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), t = n(l.title), words = n(kw).split(/[\s,;]+/).filter((w) => w.length > 2), miss = words.filter((w) => !t.includes(w)), w = t.split(/\s+/), dup = [...new Set(w.filter((x, i) => x.length > 3 && w.indexOf(x) !== i))]
  return [
    [l.title.length >= lim.title * 0.6 && l.title.length <= lim.title, 'Longueur du titre', `${l.title.length} caractères sur ${lim.title}. Visez au moins ${Math.round(lim.title * 0.6)}.`, 20],
    [words.length > 0 && !miss.length, 'Mots-clés dans le titre', !words.length ? 'Aucun mot-clé cible renseigné.' : miss.length ? `Absents : ${miss.join(', ')}.` : 'Tous présents.', 25],
    [words.length > 0 && words.some((x) => t.slice(0, 40).includes(x)), 'Mot-clé dans les 40 premiers caractères', 'Les affichages mobiles coupent la fin du titre.', 10],
    [!dup.length, 'Pas de répétition', dup.length ? `Répétés : ${dup.join(', ')}.` : 'Aucun mot répété.', 10],
    [!/[!*★]{1,}|\b[A-ZÀ-Þ]{6,}\b/.test(l.title), 'Titre sobre', 'Sans symboles ni mots entièrement en capitales.', 5],
    [(l.description?.length ?? 0) >= 300, 'Description suffisante', `${l.description?.length ?? 0} caractères, au moins 300 conseillés.`, 15],
    [l.marketplace === 'ebay' || (l.bullets ?? '').split('\n').filter(Boolean).length >= 4, 'Points forts', l.marketplace === 'ebay' ? 'Sans objet sur eBay : remplissez les caractéristiques de l’objet.' : 'Au moins quatre.', 10],
    [!!l.category, 'Catégorie renseignée', l.category ?? 'À choisir.', 5]
  ] as [boolean, string, string, number][]
}
export function Seo() {
  const listings = useList('marketplaceListings'), products = useList('products'), nav = useNavigate(), [sp, setSp] = useSearchParams(), id = sp.get('l') ?? listings[0]?.id ?? '', l = listings.find((x) => x.id === id)
  const [title, setTitle] = useState(''), [kw, setKw] = useState('')
  useEffect(() => { setTitle(l?.title ?? ''); setKw(products.find((p) => p.id === l?.productId)?.keywords ?? '') }, [l?.id, l?.title, products.length])
  const checks = useMemo(() => (l ? seoChecks({ ...l, title }, kw) : []), [l, title, kw]), score = checks.reduce((a, c) => a + (c[0] ? c[3] : 0), 0)
  return <Page title="Optimisation SEO" desc="Contrôle la qualité rédactionnelle d’une annonce. Un bon résultat ne garantit pas une position dans les recherches." actions={listings.length > 0 && <Select aria-label="Annonce" className="w-96" value={id} onChange={(e) => setSp({ l: e.target.value })} options={listings.map((x) => [x.id, `${L.market[x.marketplace]} · ${x.title}`])} />}>
    {!l ? <Card><Empty title="Aucune annonce à analyser" action={<Button variant="primary" onClick={() => nav('/annonces/creer')}>Créer une annonce</Button>}>Enregistrez d’abord un brouillon d’annonce.</Empty></Card> : <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card title="Titre et mots-clés"><div className="flex flex-col gap-3"><Field label={`Titre (${title.length} / ${LIMITS[l.marketplace].title})`} htmlFor="st"><Textarea id="st" className="min-h-16" value={title} onChange={(e) => setTitle(e.target.value)} /></Field><Field label="Mots-clés visés" htmlFor="sk" help="Relevés dans Product Research ou les rapports de termes de recherche"><Input id="sk" value={kw} onChange={(e) => setKw(e.target.value)} /></Field><div className="flex gap-2"><Button variant="primary" disabled={title === l.title || !title.trim() || title.length > LIMITS[l.marketplace].title} onClick={() => act(() => save('marketplaceListings', { id: l.id, title }), 'Titre enregistré')}>Enregistrer le titre</Button><Button icon={Copy} onClick={() => copy(title, 'Titre')}>Copier</Button></div></div></Card>
      <Card title={`Qualité de l’annonce : ${score} / 100`}><Bar label="Qualité" value={score} tone={score >= 80 ? 'pos' : score >= 50 ? 'warn' : 'neg'} /><ul className="mt-3 divide-y">{checks.map(([ok, t, h, p]) => <li key={t} className="flex items-start gap-3 py-2"><Badge tone={ok ? 'pos' : 'warn'} className="num w-14 justify-center">{ok ? p : 0} / {p}</Badge><div><div className="font-medium">{t}</div><div className="text-mut">{h}</div></div></li>)}</ul></Card>
      <div className="lg:col-span-2"><DataTable name="Qualité des annonces" rows={listings} getId={(r) => r.id} onRow={(r) => setSp({ l: r.id })} cols={[{ id: 't', label: 'Annonce', v: (r) => r.title }, { id: 'm', label: 'Marketplace', v: (r) => L.market[r.marketplace] }, { id: 's', label: 'Qualité', align: 'right', v: (r) => seoChecks(r, products.find((p) => p.id === r.productId)?.keywords ?? '').reduce((a, c) => a + (c[0] ? c[3] : 0), 0) }]} /></div>
    </div>}
  </Page>
}
