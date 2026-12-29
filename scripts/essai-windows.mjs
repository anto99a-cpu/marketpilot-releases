// Essai réel sous Windows : installation, lancement, mise à jour en un clic depuis un serveur local, désinstallation.
import { _electron } from 'playwright'
import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = join(process.env.LOCALAPPDATA, 'Programs', 'MarketPilot'), exe = join(dir, 'MarketPilot.exe'), shots = 'captures'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const check = (ok, what) => { console.log(`${ok ? 'OK    ' : 'ÉCHEC '} ${what}`); if (!ok) process.exit(1) }
const version = () => execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Item '${exe}').VersionInfo.ProductVersion`]).toString().trim()
const running = () => execFileSync('tasklist', ['/FI', 'IMAGENAME eq MarketPilot.exe', '/NH']).toString().includes('MarketPilot.exe')
mkdirSync(shots, { recursive: true })
const env = { ...process.env, MP_DATA_DIR: mkdtempSync(join(tmpdir(), 'mp-win-')) }

execFileSync(join(process.cwd(), 'release', 'MarketPilot-Setup.exe'), ['/S'], { timeout: 180000 })
for (let i = 0; i < 60 && !existsSync(exe); i++) await sleep(1000)
check(existsSync(exe), 'installation silencieuse'); await sleep(3000)
check(version().startsWith(JSON.parse(readFileSync('package.json', 'utf8')).version), `version installée ${version()}`)

// Le programme installé cherche ses mises à jour sur un serveur local, seulement pour cet essai.
const srv = createServer((q, r) => {
  const f = join('release-essai', decodeURIComponent(q.url.split('?')[0]).replace(/[\\/]/g, ''))
  if (!existsSync(f) || !statSync(f).isFile()) { r.statusCode = 404; return r.end() }
  const size = statSync(f).size
  r.writeHead(200, { 'content-length': size }); createReadStream(f).pipe(r)
})
await new Promise((r) => srv.listen(0, '127.0.0.1', r))
writeFileSync(join(dir, 'resources', 'app-update.yml'), `provider: generic\nurl: http://127.0.0.1:${srv.address().port}\nupdaterCacheDirName: marketpilot-updater\n`)

let app = await _electron.launch({ executablePath: exe, env }), page = await app.firstWindow()
const invoke = (...a) => page.evaluate(async (a) => { const r = await window.mp.invoke(...a); if (!r.ok) throw new Error(r.error); return r.value }, a)
await page.waitForSelector('h1', { timeout: 30000 }); await sleep(1500)
check(await app.evaluate(({ BrowserWindow, app }) => BrowserWindow.getAllWindows()[0].isVisible() && app.isPackaged), 'fenêtre affichée')
await page.screenshot({ path: join(shots, 'windows-accueil.png') })
check((await invoke('db:list', 'products')).length === 50, '50 produits')
await invoke('secrets:set', 'gemini', 'cle-essai')
check((await invoke('secrets:status')).gemini === true, 'clé chiffrée par Windows')
await invoke('db:save', 'products', { ref: 'ESSAI', name: 'Conservé après mise à jour', category: 'Essai' })
await page.getByRole('button', { name: 'Mise à jour disponible' }).click({ timeout: 30000 })
await page.screenshot({ path: join(shots, 'windows-mise-a-jour.png') })
await page.getByRole('button', { name: 'Mettre à jour et redémarrer' }).click()
for (let i = 0; i < 150; i++) { await sleep(1000); try { if (version().startsWith('99.')) break } catch { /* fichier en cours de remplacement */ } }
check(version().startsWith('99.'), `mise à jour en un clic vers ${version()}`)
let up = false; for (let i = 0; i < 40 && !(up = running()); i++) await sleep(1000)
check(up, 'redémarrage automatique'); await sleep(4000)
execFileSync('taskkill', ['/F', '/T', '/IM', 'MarketPilot.exe']); await sleep(2000)
app = await _electron.launch({ executablePath: exe, env }); page = await app.firstWindow(); await page.waitForSelector('h1', { timeout: 30000 })
check((await invoke('db:list', 'products')).some((p) => p.ref === 'ESSAI') && (await invoke('secrets:status')).gemini === true, 'données et clés conservées')
check((await invoke('backup:list')).length > 0, 'sauvegarde créée avant la mise à jour')
await app.close(); srv.close()

execFileSync(join(dir, 'Uninstall MarketPilot.exe'), ['/S']); for (let i = 0; i < 60 && existsSync(exe); i++) await sleep(1000)
check(!existsSync(exe) && existsSync(join(env.MP_DATA_DIR, 'marketpilot.db')), 'désinstallation, données conservées')
process.exit(0)
