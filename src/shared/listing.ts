import type { Product, SupplierOffer } from './types.ts'

export const LANGS = { fr: 'Français', en: 'Anglais', nl: 'Néerlandais', de: 'Allemand', es: 'Espagnol', it: 'Italien' } as const
export type Lang = keyof typeof LANGS
export const LIMITS = {
  ebay: { title: 80, description: 4000, bullets: 0, keywords: 0 },
  // Limites générales ; certaines catégories Amazon sont plus strictes (à vérifier dans Seller Central).
  amazon: { title: 200, description: 2000, bullets: 5, keywords: 249 }
} as const

const T: Record<Lang, Record<string, string>> = {
  fr: { features: 'Caractéristiques', dims: 'Dimensions', mat: 'Matière', weight: 'Poids', variants: 'Variantes', ship: 'Livraison', shipTxt: 'Délai de livraison estimé : {a} à {b} jours ouvrables. Numéro de suivi fourni.', ret: 'Retours', retTxt: 'Vous disposez de 14 jours après réception pour exercer votre droit de rétractation, et de la garantie légale de conformité de 2 ans.', conf: 'Conformité', from: 'Expédié depuis', ask: 'Une question ? Contactez-nous, nous répondons rapidement.', neutre: 'Découvrez', premium: 'Une solution soignée pour votre quotidien :', direct: 'Simple et efficace :' },
  en: { features: 'Features', dims: 'Dimensions', mat: 'Material', weight: 'Weight', variants: 'Variants', ship: 'Shipping', shipTxt: 'Estimated delivery: {a} to {b} business days. Tracking number provided.', ret: 'Returns', retTxt: 'You have 14 days after delivery to withdraw from the purchase, plus the 2-year legal guarantee of conformity.', conf: 'Compliance', from: 'Ships from', ask: 'Any question? Contact us, we reply quickly.', neutre: 'Discover', premium: 'A carefully designed solution for everyday use:', direct: 'Simple and effective:' },
  nl: { features: 'Kenmerken', dims: 'Afmetingen', mat: 'Materiaal', weight: 'Gewicht', variants: 'Varianten', ship: 'Levering', shipTxt: 'Geschatte levertijd: {a} tot {b} werkdagen. Inclusief trackingnummer.', ret: 'Retourneren', retTxt: 'U heeft 14 dagen na ontvangst om de aankoop te herroepen, en 2 jaar wettelijke garantie.', conf: 'Conformiteit', from: 'Verzonden vanuit', ask: 'Een vraag? Neem contact op, wij antwoorden snel.', neutre: 'Ontdek', premium: 'Een verzorgde oplossing voor elke dag:', direct: 'Eenvoudig en doeltreffend:' },
  de: { features: 'Eigenschaften', dims: 'Abmessungen', mat: 'Material', weight: 'Gewicht', variants: 'Varianten', ship: 'Versand', shipTxt: 'Voraussichtliche Lieferzeit: {a} bis {b} Werktage. Mit Sendungsnummer.', ret: 'Rückgabe', retTxt: 'Sie haben nach Erhalt 14 Tage Widerrufsrecht sowie 2 Jahre gesetzliche Gewährleistung.', conf: 'Konformität', from: 'Versand aus', ask: 'Fragen? Kontaktieren Sie uns, wir antworten schnell.', neutre: 'Entdecken Sie', premium: 'Eine durchdachte Lösung für den Alltag:', direct: 'Einfach und wirksam:' },
  es: { features: 'Características', dims: 'Dimensiones', mat: 'Material', weight: 'Peso', variants: 'Variantes', ship: 'Envío', shipTxt: 'Plazo de entrega estimado: de {a} a {b} días laborables. Número de seguimiento incluido.', ret: 'Devoluciones', retTxt: 'Dispone de 14 días tras la recepción para ejercer su derecho de desistimiento, además de la garantía legal de conformidad.', conf: 'Conformidad', from: 'Enviado desde', ask: '¿Alguna pregunta? Contáctenos, respondemos rápidamente.', neutre: 'Descubra', premium: 'Una solución cuidada para el día a día:', direct: 'Sencillo y eficaz:' },
  it: { features: 'Caratteristiche', dims: 'Dimensioni', mat: 'Materiale', weight: 'Peso', variants: 'Varianti', ship: 'Spedizione', shipTxt: 'Consegna stimata: da {a} a {b} giorni lavorativi. Numero di tracciamento incluso.', ret: 'Resi', retTxt: 'Ha 14 giorni dal ricevimento per esercitare il diritto di recesso, oltre alla garanzia legale di conformità di 2 anni.', conf: 'Conformità', from: 'Spedito da', ask: 'Domande? Ci contatti, rispondiamo rapidamente.', neutre: 'Scopra', premium: 'Una soluzione curata per ogni giorno:', direct: 'Semplice ed efficace:' }
}

export interface ListingRequest {
  product: Product; marketplace: 'ebay' | 'amazon'; lang: Lang; tone: 'neutre' | 'premium' | 'direct'
  highlights: string[]; variants?: string[] | undefined; offer?: SupplierOffer | undefined; localName?: string | undefined; compliance?: string | undefined
}
export interface ListingDraft { title: string; description: string; bullets: string[]; keywords: string; category: string; missing: string[]; warnings: string[] }

/** Coupe au dernier mot entier. */
export function fit(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max + 1)
  const sp = cut.lastIndexOf(' ')
  return (sp > max * 0.5 ? cut.slice(0, sp) : t.slice(0, max)).replace(/[\s,\-–]+$/, '')
}
export function fitBytes(s: string, max: number): string {
  const enc = new TextEncoder()
  const out: string[] = []
  for (const w of s.split(/\s+/)) { if (enc.encode([...out, w].join(' ')).length > max) break; out.push(w) }
  return out.join(' ')
}
const RISKY = /\b(n°\s?1|meilleur|garanti à vie|miracle|100\s?% (sûr|efficace)|certifi\w+|velcro|playstation|xbox|nintendo|iphone|ipad|airpods|apple|best ?seller|livraison gratuite)\b/gi

export function buildListing(r: ListingRequest): ListingDraft {
  const { product: p, offer, lang } = r
  const t = T[lang]
  const L = LIMITS[r.marketplace]
  const name = r.localName?.trim() || p.name
  const feats = [...r.highlights, ...(p.features ?? '').split(/\n|;/)].map((s) => s.trim()).filter(Boolean)
  const uniq = [...new Set(feats)]
  const title = fit([name, p.materials, p.dimensions, ...uniq.slice(0, 2)].filter(Boolean).join(' '), L.title)
  const specs = [
    p.dimensions && `${t.dims} : ${p.dimensions}`, p.materials && `${t.mat} : ${p.materials}`,
    p.weightG && `${t.weight} : ${p.weightG} g`, r.variants?.length && `${t.variants} : ${r.variants.join(', ')}`
  ].filter((x): x is string => !!x)
  const ship = offer?.deliveryMax != null ? t.shipTxt!.replace('{a}', String(offer.deliveryMin ?? offer.deliveryMax)).replace('{b}', String(offer.deliveryMax)) : null
  const parts = [`${name}.`]
  if (r.tone !== 'neutre') parts[0] = `${t[r.tone]} ${name.charAt(0).toLowerCase() === name.charAt(0) || lang === 'de' ? name : name.charAt(0).toLowerCase() + name.slice(1)}.`
  // La description de la fiche est rédigée en français : on ne l'insère que dans cette langue.
  if (lang === 'fr' && p.description) parts.push(p.description)
  if (uniq.length) parts.push(`${t.features}\n${uniq.map((f) => `• ${f}`).join('\n')}`)
  if (specs.length) parts.push(specs.join('\n'))
  if (ship) parts.push(`${t.ship}\n${ship}${offer?.shipsFrom ? ` ${t.from} : ${offer.shipsFrom}.` : ''}`)
  parts.push(`${t.ret}\n${t.retTxt}`)
  if (r.compliance) parts.push(`${t.conf}\n${r.compliance}`)
  parts.push(t.ask!)
  const missing: string[] = []
  const need: [unknown, string][] = [
    [p.dimensions, 'Dimensions'], [p.materials, 'Matières'], [p.sellPrice, 'Prix de vente'], [uniq.length, 'Au moins une caractéristique vérifiée'],
    [offer?.deliveryMax, 'Délai de livraison du fournisseur'], [offer?.returnAddress, 'Adresse de retour'],
    [r.compliance, 'Fabricant et personne responsable dans l’UE (règlement GPSR 2023/988)']
  ]
  for (const [v, l] of need) if (!v) missing.push(l)
  if (r.marketplace === 'amazon') missing.push('Code EAN/GTIN ou exemption Amazon')
  const warnings: string[] = []
  const all = `${title} ${parts.join(' ')}`
  const bad = [...new Set(all.match(RISKY)?.map((x) => x.toLowerCase()) ?? [])]
  if (bad.length) warnings.push(`Termes à justifier ou à retirer : ${bad.join(', ')}`)
  if (lang !== 'fr' && !r.localName) warnings.push('Nom du produit non traduit : saisissez le nom dans la langue choisie.')
  if (lang !== 'fr' && uniq.length) warnings.push('Les caractéristiques sont reprises telles que saisies : traduisez-les ou utilisez l’IA.')
  return {
    title, description: parts.join('\n\n').slice(0, L.description),
    bullets: r.marketplace === 'amazon' ? [...uniq, ...specs, ...(ship ? [ship] : [])].slice(0, L.bullets) : uniq.slice(0, 5),
    keywords: r.marketplace === 'amazon' ? fitBytes([...new Set(`${name} ${p.keywords ?? ''}`.toLowerCase().replace(/[,;]/g, ' ').split(/\s+/))].join(' '), L.keywords) : (p.keywords ?? ''),
    category: p.category, missing, warnings
  }
}

export function supplierMessage(product: string, seller = '', extra = ''): string {
  return `Hello,

I am a professional online seller based in Belgium${seller ? ` (${seller})` : ''}. I am interested in establishing a long-term dropshipping agreement for this product: ${product}.

Can you confirm whether you offer:
- neutral packaging without third-party marketplace advertising;
- seller-compliant shipping documentation (I must be identified as the seller of record);
- direct shipping to customers, including single-unit orders;
- reliable tracking;
- European warehouse availability;
- product compliance documentation (declaration of conformity, test reports, manufacturer and EU responsible person details);
- a suitable return solution.

Please provide your complete pricing, including shipping to Belgium, France, Germany and the Netherlands, and any packaging customization fees.
${extra ? `\n${extra}\n` : ''}
Best regards,`
}

export const IMAGE_SCENES = {
  blanc: ['Fond blanc professionnel', 'a clean pure white background (RGB 255,255,255), product filling about 85% of the frame, no text, no props'],
  studio: ['Fond studio premium', 'a premium neutral studio backdrop with soft gradient-free lighting'],
  maison: ['Mise en situation maison', 'a realistic, tidy European home interior'],
  auto: ['Mise en situation automobile', 'a realistic car interior or trunk, with no visible car brand'],
  gaming: ['Mise en situation bureau gaming', 'a realistic gaming desk, with no visible brand logos'],
  voyage: ['Mise en situation voyage', 'a realistic travel scene with a suitcase, with no visible brand logos'],
  explicative: ['Image explicative', 'a clear step-by-step explanatory composition showing only the real use of the product'],
  comparaison: ['Comparaison factuelle', 'a factual before/after use comparison that does not exaggerate the result'],
  detail: ['Image de détail', 'a sharp macro close-up of the material and finish'],
  fond: ['Suppression du fond', 'the same photograph with the background fully removed and replaced by plain white'],
  lumiere: ["Amélioration de l'éclairage", 'the same photograph and framing, with balanced exposure and natural white balance only'],
  infographie: ['Infographie', 'a secondary infographic with thin callout lines']
} as const
export type Scene = keyof typeof IMAGE_SCENES
export function buildImagePrompt(p: Product, scene: Scene, mode: 'amazon' | 'ebay' | 'lifestyle' | 'infographie', extra = ''): string {
  const facts = [p.dimensions && `dimensions: ${p.dimensions}`, p.materials && `materials: ${p.materials}`].filter(Boolean).join('; ')
  const modeTxt = {
    amazon: 'Follow marketplace main-image conventions: product only, no text, no logo, no watermark, no accessory that is not included.',
    ebay: 'Commercial marketplace photograph, no added text, border or watermark.',
    lifestyle: 'Realistic lifestyle photograph; keep the product at its true relative scale.',
    infographie: facts ? `Only these verified facts may appear as text: ${facts}.` : 'Do not add any text: no verified dimension or material is available.'
  }[mode]
  return `Create a professional e-commerce product photograph of "${p.name}" using the uploaded reference image as the authoritative source. Scene: ${IMAGE_SCENES[scene][1]}. ${modeTxt} Preserve the exact product geometry, materials, color, included accessories and proportions. Use realistic lighting, accurate shadows and sharp product details. Do not introduce any additional features, accessories, branding, certification marks or misleading visual modifications, and do not hide visible defects.${extra ? ` ${extra.trim()}` : ''}`
}
