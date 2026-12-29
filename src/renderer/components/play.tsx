import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { toast } from 'sonner'
import { Archive, Armchair, Backpack, Bone, BookOpen, Brush, Cable, Car, Check, CookingPot, FileText, Flag, Flower2, Footprints, Gamepad2, Hand, Headphones, Keyboard, Laptop, Layers, Leaf, Luggage, Magnet, Megaphone, Mouse, PackageOpen, PackageSearch, Palette, PawPrint, Shapes, Shirt, ShoppingBag, ShoppingCart, Smartphone, Sparkles, Store, Sun, Tablet, Tag, Trash2, Trophy, Volleyball, Warehouse, Wind, Wrench, type LucideIcon } from 'lucide-react'
import { LEVELS, progress, type TrophyId } from '@shared/progress.ts'
import { phases } from '@shared/guide.ts'
import { useEnriched, useList, useReady, useSettings } from '@/lib/mp.ts'
import { cn, Tip } from './ui.tsx'

export const tint = (c: string) => ({ '--h': c }) as CSSProperties

/* ---------- Illustrations de produits ---------- */
const CAT: [RegExp, string, LucideIcon][] = [[/anima/i, 'var(--h-orange)', PawPrint], [/auto/i, 'var(--h-blue)', Car], [/maison|rangement/i, 'var(--h-teal)', Archive], [/bureau|gaming/i, 'var(--h-violet)', Laptop], [/voyage/i, 'var(--h-pink)', Luggage], [/loisir|brico|jardin/i, 'var(--h-green)', Wrench]]
/** Le premier mot reconnu choisit le dessin ; sinon, celui de la catégorie. */
const ICONS: [RegExp, LucideIcon][] = [[/litière|patte/i, Footprints], [/gant/i, Hand], [/gamelle|léchage/i, Bone], [/déjection/i, Trash2], [/aération/i, Wind], [/pare-soleil/i, Sun], [/siège/i, Armchair], [/coffre/i, Car], [/chiffon/i, Sparkles], [/clavier/i, Keyboard], [/brosse|detailing/i, Brush], [/document/i, FileText], [/chaussure/i, Footprints], [/vêtement/i, Shirt], [/câble/i, Cable], [/casque/i, Headphones], [/manette/i, Gamepad2], [/téléphone/i, Smartphone], [/souris/i, Mouse], [/tablette/i, Tablet], [/ordinateur/i, Laptop], [/étiquette/i, Tag], [/toilette suspendue/i, ShoppingBag], [/sac à dos/i, Backpack], [/bagage|valise/i, Luggage], [/magnétique/i, Magnet], [/plante/i, Leaf], [/jardin/i, Flower2], [/sport/i, Volleyball], [/créatif/i, Palette], [/cuisine/i, CookingPot], [/tiroir|sous vide/i, Layers], [/pour sacs/i, ShoppingBag], [/livre/i, BookOpen], [/boîte|pièces/i, PackageOpen], [/électronique/i, Cable], [/rotatif/i, Shapes]]
export const catColor = (c: string) => CAT.find(([r]) => r.test(c))?.[1] ?? 'var(--acc)'
export function ProductArt({ p, url, className }: { p: { name: string; category: string }; url?: string | null | undefined; className?: string }) {
  const [bad, setBad] = useState(false), I = ICONS.find(([r]) => r.test(p.name))?.[1] ?? CAT.find(([r]) => r.test(p.category))?.[2] ?? PackageOpen
  return <span style={tint(catColor(p.category))} className={cn('tint relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl', className)}>{url && !bad ? <img src={url} alt="" className="size-full object-cover" onError={() => setBad(true)} /> : <I aria-hidden className="size-[46%]" strokeWidth={1.75} />}</span>
}

/* ---------- Progression ---------- */
export function useProgress() {
  const steps = useList('guideSteps'), all = useEnriched(), sources = useList('productSources'), listings = useList('marketplaceListings'), orders = useList('orders')
  const a = useReady('guideSteps'), b = useReady('products'), c = useReady('productSources'), d = useReady('marketplaceListings'), e = useReady('orders'), f = useReady('supplierOffers')
  const done = useMemo(() => new Set(steps.filter((s) => s.done).map((s) => s.id)), [steps])
  return { ready: a && b && c && d && e && f, done, ...useMemo(() => progress({ done, all, sources, listings, orders }), [done, all, sources, listings, orders]) }
}
export const TROPHY_ICON: Record<TrophyId, LucideIcon> = { pas: Footprints, regle: FileText, nez: PackageSearch, tri: Layers, enquete: Warehouse, choix: Trophy, vitrine: Store, vente: ShoppingCart, servi: PackageOpen, vert: Leaf }

export function LevelChip({ small, onClick }: { small: boolean; onClick: () => void }) {
  const p = useProgress(), R = 19, C = 2 * Math.PI * R
  const ring = <span className="relative flex size-12 shrink-0 items-center justify-center"><svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="24" cy="24" r={R} fill="none" stroke="var(--line)" strokeWidth="5" /><circle cx="24" cy="24" r={R} fill="none" stroke="var(--moon)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${Math.max(p.ratio * C, 0.01)} ${C}`} /></svg><span className="font-title text-lg font-bold">{p.level + 1}</span></span>
  const tip = p.next ? `Encore ${p.toNext} points avant « ${p.next} »` : 'Dernier niveau atteint'
  return <Tip text={tip}><button type="button" aria-label={`Niveau ${p.level + 1}, ${p.name}, ${p.points} points`} onClick={onClick} className={cn('flex w-full items-center gap-2.5 rounded-2xl p-1.5 text-left hover:bg-raise', small && 'justify-center')}>{ring}{!small && <span className="min-w-0"><span className="block truncate font-title text-base leading-tight font-semibold">{p.name}</span><span className="num text-xs text-mut">{p.points} points</span></span>}</button></Tip>
}
export function Trophies() {
  const { trophies } = useProgress(), n = trophies.filter((t) => t.got).length
  return <section aria-label="Trophées"><div className="mb-3 flex items-baseline gap-3"><h2 className="text-xl font-semibold">Trophées</h2><span className="num text-mut">{n} sur {trophies.length}</span></div>
    <ul className="grid grid-cols-3 gap-3 lg:grid-cols-5 2xl:grid-cols-10">{trophies.map((t) => { const I = TROPHY_ICON[t.id]; return <li key={t.id} className={cn('flex flex-col items-center gap-1 rounded-2xl border px-3 pt-4 pb-3.5 text-center', t.got ? 'bg-card' : 'border-dashed')}>
      <span style={tint('var(--moon)')} className={cn('mb-1 flex size-13 items-center justify-center rounded-full', t.got ? 'bg-[var(--moon)] text-[#4a3208]' : 'bg-raise text-mut')}><I className="size-6" /></span><span className="font-title text-base leading-tight font-semibold">{t.name}</span><span className="text-xs text-mut">{t.how}</span>{!t.got && t.goal > 1 && <span className="num mt-auto pt-1 text-xs font-medium">{t.now} / {t.goal}</span>}{t.got && <span className="mt-auto flex items-center gap-1 pt-1 text-xs font-medium text-pos-ink"><Check className="size-3.5" />Obtenu</span>}</li> })}</ul></section>
}

/* ---------- Fêter une réussite ---------- */
let fire: (() => void) | null = null
export const celebrate = () => fire?.()
const COLORS = ['var(--h-orange)', 'var(--h-pink)', 'var(--h-teal)', 'var(--h-blue)', 'var(--moon)', 'var(--acc)']
/** Confettis d'une seconde et annonces de niveau ou de trophée. Désactivable dans les paramètres. */
export function Party() {
  const { playful } = useSettings(), p = useProgress(), [k, setK] = useState(0), was = useRef<{ level: number; got: Set<string> } | null>(null)
  useEffect(() => { fire = () => { if (playful && !matchMedia('(prefers-reduced-motion: reduce)').matches) setK((x) => x + 1) }; return () => { fire = null } }, [playful])
  useEffect(() => { if (!k) return; const t = setTimeout(() => setK(0), 1000); return () => clearTimeout(t) }, [k])
  useEffect(() => {
    if (!p.ready) return
    const got = new Set<string>(p.trophies.filter((t) => t.got).map((t) => t.id)), old = was.current
    was.current = { level: p.level, got }
    if (!old || !playful) return
    const fresh = p.trophies.filter((t) => t.got && !old.got.has(t.id))
    for (const t of fresh) toast(`Trophée obtenu : ${t.name}`, { icon: <Trophy className="size-4 text-warn-ink" /> })
    if (p.level > old.level) toast(`Niveau ${p.level + 1} : ${LEVELS[p.level]![1]}`, { icon: <Sparkles className="size-4 text-warn-ink" /> })
    if (fresh.length || p.level > old.level) celebrate()
  }, [p, playful])
  if (!k) return null
  return <div key={k} aria-hidden className="pointer-events-none fixed inset-0 z-70 overflow-hidden"><div className="absolute top-[42%] left-1/2">{Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * Math.PI * 2, d = 170 + ((i * 53) % 190); return <span key={i} className="bit" style={{ background: COLORS[i % COLORS.length], '--x': `${Math.cos(a) * d * 1.5}px`, '--y': `${Math.sin(a) * d * 0.8 + 90}px`, '--r': `${(i * 97) % 540}deg` } as CSSProperties} />})}</div></div>
}

/* ---------- Carte du parcours ---------- */
const STOPS: [string, LucideIcon][] = [['Être en règle', FileText], ['Compte eBay', Store], ['Compte Amazon', ShoppingCart], ['Fournisseurs', Warehouse], ['Choisir un produit', PackageSearch], ['Mettre en vente', Tag], ['Publicité', Megaphone], ['Première commande', Flag]]
export const stopName = (i: number) => STOPS[i]![0]
const X = (i: number) => 6.5 + i * (87 / 7), Y = [150, 96, 138, 80, 132, 84, 124, 72]
export function JourneyMap({ done, selected, onPick }: { done: Set<string>; selected?: number; onPick: (i: number) => void }) {
  const n = phases.map((p) => p.steps.filter((s) => done.has(s.id)).length), here = phases.findIndex((p, i) => n[i]! < p.steps.length)
  const seg = (i: number) => { const a = X(i) * 10, b = X(i + 1) * 10, m = (a + b) / 2; return `M${a} ${Y[i]} C${m} ${Y[i]} ${m} ${Y[i + 1]} ${b} ${Y[i + 1]}` }
  return <div className="relative h-60 overflow-hidden rounded-3xl bg-gradient-to-b from-[var(--sky)] to-[var(--sky2)]">
    <span aria-hidden className="absolute top-6 right-[17%] size-12 rounded-full bg-[var(--moon)]" />
    <svg aria-hidden viewBox="0 0 1000 240" preserveAspectRatio="none" className="absolute inset-0 size-full">
      <path d="M0 130 C120 70 200 80 320 128 S520 60 640 112 S860 40 1000 104 V240 H0Z" fill="var(--hill1)" />
      <path d="M0 176 C160 118 260 170 400 158 S640 112 760 158 S920 130 1000 150 V240 H0Z" fill="var(--hill2)" />
      <path d="M0 216 C200 178 340 214 520 204 S820 178 1000 206 V240 H0Z" fill="var(--hill3)" />
      {phases.slice(1).map((_, i) => { const ok = n[i] === phases[i]!.steps.length; return <path key={i} d={seg(i)} fill="none" vectorEffect="non-scaling-stroke" strokeLinecap="round" stroke={ok ? 'var(--moon)' : 'var(--road)'} strokeWidth={ok ? 7 : 6} {...(ok ? {} : { strokeDasharray: '1 14' })} /> })}
    </svg>
    <ol className="contents">{STOPS.map(([label, I], i) => { const t = phases[i]!.steps.length, ok = n[i] === t, cur = i === here, sel = selected === i
      return <li key={label} className="absolute w-[12%] min-w-26 -translate-x-1/2" style={{ left: `${X(i)}%`, top: Y[i]! - 26 }}><button type="button" aria-current={sel ? 'step' : undefined} aria-label={`${label}, ${n[i]} étapes sur ${t}`} onClick={() => onPick(i)} className="group flex w-full flex-col items-center gap-1.5">
        <span className={cn('relative flex size-13 items-center justify-center rounded-full border-4 transition-transform duration-100 group-hover:scale-110', ok ? 'border-[var(--moon)] bg-[var(--moon)] text-[#4a3208]' : cur ? 'here border-white bg-acc-strong text-white' : 'border-[var(--road)] bg-card text-mut')}>{ok ? <Check className="size-6" strokeWidth={3} /> : <I className="size-5.5" />}</span>
        <span className={cn('rounded-xl px-2 py-1 text-center font-title text-sm leading-tight font-semibold', sel ? 'bg-acc-strong text-white' : 'bg-card text-ink')}>{label}<span className={cn('num block font-sans text-xs font-normal', sel ? 'text-white' : 'text-mut')}>{n[i]} / {t}</span></span></button></li> })}</ol>
  </div>
}
