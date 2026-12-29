import { createServer, type IncomingMessage, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** PNG 1×1 rouge. */
export const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='
const body = (r: IncomingMessage) => new Promise<string>((ok) => { let s = ''; r.on('data', (d) => (s += d)); r.on('end', () => ok(s)) })
export interface Mock { url: string; calls: { path: string; method: string; headers: IncomingMessage['headers']; body: string }[]; close: () => void; server: Server }
/** Faux serveur : mêmes chemins et mêmes formats que les API officielles. Sert uniquement aux tests. */
export async function mock(): Promise<Mock> {
  const calls: Mock['calls'] = []
  const server = createServer(async (q, s) => {
    const b = await body(q), u = new URL(q.url!, 'http://x'), p = u.pathname
    calls.push({ path: q.url!, method: q.method!, headers: q.headers, body: b })
    const j = (v: unknown, c = 200, h: Record<string, string> = {}) => { s.writeHead(c, { 'content-type': 'application/json', ...h }); s.end(JSON.stringify(v)) }
    const html = (v: string, h: Record<string, string> = {}) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...h }); s.end(v) }
    if (p.startsWith('/gemini')) {
      if (q.headers['x-goog-api-key'] !== 'cle-valide') return j({ error: { message: 'API key not valid.' } }, 400)
      if (p.endsWith('/models')) return j({ models: [{ name: 'models/modele-image-test', displayName: 'Modèle image de test', supportedGenerationMethods: ['generateContent'] }, { name: 'models/modele-texte-test', displayName: 'Modèle texte', supportedGenerationMethods: ['generateContent'] }] })
      if (/image/.test(p)) return j({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: PNG } }] } }] })
      return j({ candidates: [{ content: { parts: [{ text: 'Réponse du modèle de test.' }] } }] })
    }
    if (p.endsWith('/oauth2/token')) return /^Basic /.test(q.headers.authorization ?? '') && Buffer.from(q.headers.authorization!.slice(6), 'base64').toString() === 'app-id:cert-id' ? j({ access_token: 'jeton', expires_in: 7200 }) : j({ error: 'invalid_client', error_description: 'client authentication failed' }, 401)
    if (p.includes('/item_summary/search')) return j({ total: 1, itemSummaries: [{ itemId: 'v1|1|0', title: 'Organisateur test', itemWebUrl: 'https://www.ebay.fr/itm/1', price: { value: '12.50', currency: 'EUR' }, shippingOptions: [{ shippingCost: { value: '2.00' } }], seller: { username: 'vendeur' }, itemLocation: { country: 'FR' } }] })
    if (p.endsWith('/getAccessToken')) return j({ result: true, data: { accessToken: 'cj', accessTokenExpiryDate: new Date(Date.now() + 864e5).toISOString() } })
    if (p.endsWith('/product/variant/queryByVid')) return j({ data: { vid: 'V1', variantSellPrice: 6.4 } })
    if (p.endsWith('/product/stock/queryByVid')) return j({ data: [{ storageNum: 40 }, { storageNum: 2 }] })
    if (p === '/refuse') return html('<h1>non</h1>', { 'x-frame-options': 'DENY' })
    if (p === '/piege') return html(`<title>Page piège</title><h1>Piège</h1><script>
      const r={mp:typeof window.mp,require:typeof require,process:typeof process};
      Promise.allSettled([fetch('mp://app/index.html'),fetch('file:///etc/passwd')]).then(x=>{r.fetch=x.map(y=>y.status).join();
      const i=new Image();i.onload=()=>{r.media='lue';document.body.dataset.r=JSON.stringify(r)};i.onerror=()=>{r.media='refusée';document.body.dataset.r=JSON.stringify(r)};i.src='mp://media/x.png'})</script>`)
    if (p === '/popup') return html(`<title>Avec lien</title><a target="_blank" href="/b">Ouvrir</a>`)
    return html(`<title>Page ${p.slice(1)}</title><h1>${p}</h1>`)
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls, close: () => { server.closeAllConnections(); server.close() }, server }
}
