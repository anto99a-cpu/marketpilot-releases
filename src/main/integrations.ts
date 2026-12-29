import { json } from './http.ts'
import { UserError } from './repo.ts'
import type { Secrets } from './secrets.ts'

const U = {
  ebay: process.env.MP_EBAY_URL ?? 'https://api.ebay.com', cj: process.env.MP_CJ_URL ?? 'https://developers.cjdropshipping.com/api2.0/v1',
  keepa: 'https://api.keepa.com', bigbuy: 'https://api.bigbuy.eu', lwa: 'https://api.amazon.com/auth/o2/token', sp: 'https://sellingpartnerapi-eu.amazon.com'
}
export interface SearchResult { source: string; title: string; url: string; price: number | null; currency: string | null; shipping: number | null; seller: string | null; image: string | null; country: string | null; externalId: string }
export interface SearchPage { total: number | null; items: SearchResult[] }
const tokens = new Map<string, { v: string; exp: number }>()
async function cached(k: string, get: () => Promise<{ v: string; ttl: number }>) {
  const h = tokens.get(k)
  if (h && h.exp > Date.now() + 60000) return h.v
  const r = await get()
  tokens.set(k, { v: r.v, exp: Date.now() + r.ttl * 1000 })
  return r.v
}
export const forgetTokens = () => tokens.clear()
const num = (x: unknown) => { const n = Number(x); return x == null || x === '' || !Number.isFinite(n) ? null : n }

async function ebayToken(s: Secrets, user = false) {
  const basic = Buffer.from(`${s.require('ebay_client_id', 'eBay App ID')}:${s.require('ebay_client_secret', 'eBay Cert ID')}`).toString('base64')
  return cached(user ? 'ebayu' : 'ebay', async () => {
    const body = new URLSearchParams(user
      ? { grant_type: 'refresh_token', refresh_token: s.require('ebay_refresh', 'Jeton d’actualisation eBay') }
      : { grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' })
    const r = await json<{ access_token: string; expires_in: number }>('eBay', `${U.ebay}/identity/v1/oauth2/token`, { method: 'POST', body, headers: { authorization: `Basic ${basic}`, 'content-type': 'application/x-www-form-urlencoded' } })
    return { v: r.access_token, ttl: r.expires_in }
  })
}
interface EbayItem { itemId: string; title: string; itemWebUrl: string; price?: { value: string; currency: string }; shippingOptions?: { shippingCost?: { value: string } }[]; seller?: { username?: string }; image?: { imageUrl?: string }; itemLocation?: { country?: string } }
export async function ebaySearch(s: Secrets, q: string, market = 'EBAY_FR'): Promise<SearchPage> {
  const r = await json<{ total?: number; itemSummaries?: EbayItem[] }>('eBay Browse', `${U.ebay}/buy/browse/v1/item_summary/search?${new URLSearchParams({ q, limit: '50', filter: 'buyingOptions:{FIXED_PRICE}' })}`,
    { headers: { authorization: `Bearer ${await ebayToken(s)}`, 'X-EBAY-C-MARKETPLACE-ID': market } })
  return { total: r.total ?? null, items: (r.itemSummaries ?? []).map((i) => ({ source: 'ebay', title: i.title, url: i.itemWebUrl, price: num(i.price?.value), currency: i.price?.currency ?? null, shipping: num(i.shippingOptions?.[0]?.shippingCost?.value), seller: i.seller?.username ?? null, image: i.image?.imageUrl ?? null, country: i.itemLocation?.country ?? null, externalId: i.itemId })) }
}

async function cjToken(s: Secrets) {
  return cached('cj', async () => {
    const r = await json<{ result?: boolean; message?: string; data?: { accessToken: string; accessTokenExpiryDate?: string } }>('CJdropshipping', `${U.cj}/authentication/getAccessToken`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ apiKey: s.require('cj_key', 'CJdropshipping') }) })
    if (!r.data?.accessToken) throw new UserError(`CJdropshipping : ${r.message ?? 'authentification refusée'}`)
    return { v: r.data.accessToken, ttl: 86400 }
  })
}
export async function cjSearch(s: Secrets, q: string): Promise<SearchPage> {
  const r = await json<{ message?: string; data?: { total?: number; list?: { pid: string; productNameEn: string; sellPrice: string | number; productImage?: string }[] } | null }>('CJdropshipping', `${U.cj}/product/list?${new URLSearchParams({ productNameEn: q, pageNum: '1', pageSize: '50' })}`, { headers: { 'CJ-Access-Token': await cjToken(s) } })
  if (!r.data) throw new UserError(`CJdropshipping : ${r.message ?? 'aucune donnée'}`)
  return { total: r.data.total ?? null, items: (r.data.list ?? []).map((p) => ({ source: 'cj', title: p.productNameEn, url: `https://cjdropshipping.com/product/-p-${encodeURIComponent(p.pid)}.html`, price: num(String(p.sellPrice).split('--')[0]?.trim()), currency: 'USD', shipping: null, seller: 'CJdropshipping', image: p.productImage ?? null, country: null, externalId: p.pid })) }
}

/** Prix (USD) et stock total d'une variante CJ, identifiée par son VID. Lecture seule. */
export async function cjVariant(s: Secrets, vid: string): Promise<{ price: number | null; stock: number | null }> {
  const headers = { 'CJ-Access-Token': await cjToken(s) }, q = new URLSearchParams({ vid })
  const v = await json<{ message?: string; data?: { variantSellPrice?: number | string } | null }>('CJdropshipping', `${U.cj}/product/variant/queryByVid?${q}`, { headers })
  if (!v.data) throw new UserError(`CJdropshipping : ${v.message ?? 'variante introuvable'}`)
  const k = await json<{ data?: { storageNum?: number }[] | null }>('CJdropshipping', `${U.cj}/product/stock/queryByVid?${q}`, { headers })
  return { price: num(v.data.variantSellPrice), stock: k.data ? k.data.reduce((a, x) => a + (Number(x.storageNum) || 0), 0) : null }
}

async function amazonToken(s: Secrets) {
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.require('amazon_refresh', 'Jeton SP-API Amazon'), client_id: s.require('amazon_client_id', 'Client ID Amazon'), client_secret: s.require('amazon_client_secret', 'Client secret Amazon') })
  return cached('amz', async () => { const r = await json<{ access_token: string; expires_in: number }>('Amazon', U.lwa, { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' } }); return { v: r.access_token, ttl: r.expires_in } })
}
const AMZ_BE = 'AMEN7PMS3EDWL'
export async function amazonSearch(s: Secrets, q: string): Promise<SearchPage> {
  const r = await json<{ numberOfResults?: number; items?: { asin: string; summaries?: { itemName?: string; brand?: string }[]; images?: { images?: { link: string }[] }[] }[] }>('Amazon SP-API', `${U.sp}/catalog/2022-04-01/items?${new URLSearchParams({ keywords: q, marketplaceIds: AMZ_BE, includedData: 'summaries,images', pageSize: '20' })}`, { headers: { 'x-amz-access-token': await amazonToken(s) } })
  return { total: r.numberOfResults ?? null, items: (r.items ?? []).map((i) => ({ source: 'amazon', title: i.summaries?.[0]?.itemName ?? i.asin, url: `https://www.amazon.com.be/dp/${i.asin}`, price: null, currency: null, shipping: null, seller: i.summaries?.[0]?.brand ?? null, image: i.images?.[0]?.images?.[0]?.link ?? null, country: null, externalId: i.asin })) }
}

/** Import en lecture seule des commandes eBay (API Fulfillment, jeton utilisateur requis). */
export interface RemoteOrder { number: string; marketplace: 'ebay'; orderedAt: string; revenue: number; marketplaceFees: number; shipTo: string | null; items: { title: string; sku: string | null; quantity: number; unitPrice: number }[] }
export async function ebayOrders(s: Secrets): Promise<RemoteOrder[]> {
  interface O { orderId: string; creationDate: string; pricingSummary?: { total?: { value: string } }; totalMarketplaceFee?: { value: string }; lineItems?: { title: string; sku?: string; quantity: number; lineItemCost?: { value: string } }[]
    fulfillmentStartInstructions?: { shippingStep?: { shipTo?: { fullName?: string; contactAddress?: { addressLine1?: string; addressLine2?: string; city?: string; postalCode?: string; countryCode?: string } } } }[] }
  const r = await json<{ orders?: O[] }>('eBay Fulfillment', `${U.ebay}/sell/fulfillment/v1/order?limit=200`, { headers: { authorization: `Bearer ${await ebayToken(s, true)}` } })
  return (r.orders ?? []).map((o) => {
    const t = o.fulfillmentStartInstructions?.[0]?.shippingStep?.shipTo, a = t?.contactAddress
    return { number: o.orderId, marketplace: 'ebay', orderedAt: o.creationDate.slice(0, 10), revenue: num(o.pricingSummary?.total?.value) ?? 0, marketplaceFees: num(o.totalMarketplaceFee?.value) ?? 0,
      shipTo: t ? [t.fullName, a?.addressLine1, a?.addressLine2, `${a?.postalCode ?? ''} ${a?.city ?? ''}`.trim(), a?.countryCode].filter(Boolean).join('\n') : null,
      items: (o.lineItems ?? []).map((l) => ({ title: l.title, sku: l.sku ?? null, quantity: l.quantity, unitPrice: (num(l.lineItemCost?.value) ?? 0) / Math.max(1, l.quantity) })) }
  })
}

/** Test réel : une requête authentifiée est envoyée au service, sans rien modifier. */
export async function testIntegration(s: Secrets, id: string): Promise<string> {
  forgetTokens()
  switch (id) {
    case 'ebay': await ebayToken(s); return 'Jeton applicatif eBay obtenu : la recherche Browse est utilisable.'
    case 'ebay_user': await ebayToken(s, true); return 'Jeton utilisateur eBay actualisé : import des commandes possible.'
    case 'cj': await cjToken(s); return 'Authentification CJdropshipping réussie.'
    case 'keepa': { const r = await json<{ tokensLeft?: number }>('Keepa', `${U.keepa}/token?key=${encodeURIComponent(s.require('keepa', 'Keepa'))}`); return `Keepa accessible, ${r.tokensLeft ?? '?'} jetons restants.` }
    case 'bigbuy': await json('BigBuy', `${U.bigbuy}/rest/user/purse.json`, { headers: { authorization: `Bearer ${s.require('bigbuy', 'BigBuy')}` } }); return 'Authentification BigBuy réussie.'
    case 'amazon': await amazonToken(s); return 'Jeton SP-API obtenu. Les rôles accordés à votre application déterminent les données accessibles.'
    default: throw new UserError('Intégration inconnue')
  }
}

/** Statut d'un lien : jamais « vérifié » si le site refuse les robots ou répond autre chose qu'un succès. */
export async function checkLink(url: string): Promise<{ status: 'ok' | 'casse' | 'non_verifiable'; detail: string }> {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (compatible; MarketPilot link check)' } })
    await r.body?.cancel()
    if (r.status === 404 || r.status === 410) return { status: 'casse', detail: `Page introuvable (${r.status})` }
    if (r.ok) return { status: 'non_verifiable', detail: 'La page répond. Ouvrez-la pour confirmer qu’il s’agit bien du bon produit, puis marquez-la « Vérifié ».' }
    return { status: 'non_verifiable', detail: `Le site refuse la vérification automatique (${r.status})` }
  } catch (e) { return { status: 'non_verifiable', detail: (e as Error).name === 'TimeoutError' ? 'Délai dépassé' : 'Site injoignable depuis cet ordinateur' } }
}
