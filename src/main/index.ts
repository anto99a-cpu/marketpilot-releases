import { app, BrowserWindow, Menu, Notification, protocol, safeStorage, session } from 'electron'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { join, normalize, extname, basename, sep } from 'node:path'
import { openDb } from './db.ts'
import { Repo } from './repo.ts'
import { Secrets } from './secrets.ts'
import { seed, syncContent } from './seed.ts'
import { Workspace, openExternalSafe } from './browser.ts'
import { registerIpc, log, type Ctx } from './ipc.ts'
import { createBackup, listBackups, swapIn, type Paths } from './backup.ts'
import { Updates } from './update.ts'
import { runChecks } from './watch.ts'

if (process.env.MP_DATA_DIR) app.setPath('userData', process.env.MP_DATA_DIR)
const DIST = join(__dirname, '..')
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src mp: data: blob: https:; connect-src 'self' mp:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
protocol.registerSchemesAsPrivileged([{ scheme: 'mp', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }])
app.commandLine.appendSwitch('lang', 'fr-BE')
app.setAppUserModelId('be.marketpilot.app')

if (!app.requestSingleInstanceLock()) app.quit()
else void app.whenReady().then(start).catch((e) => { console.error(e); app.exit(1) })

async function start() {
  if (process.platform === 'linux' && process.env.MP_TEST === '1' && !app.isPackaged) safeStorage.setUsePlainTextEncryption(true)
  const root = app.getPath('userData')
  const paths: Paths = { root, db: join(root, 'marketpilot.db'), images: join(root, 'images'), backups: join(root, 'sauvegardes') }
  mkdirSync(paths.images, { recursive: true })
  process.on('uncaughtException', (e) => log(root, 'main', e))
  process.on('unhandledRejection', (e) => log(root, 'main', e))
  const secrets = new Secrets(join(root, 'coffre.json'))
  const migrations = join(DIST, 'drizzle')
  const repo = new Repo(await openDb(paths.db, migrations), secrets.cipher)
  await seed(repo)
  await syncContent(repo)

  protocol.handle('mp', (req) => {
    const u = new URL(req.url)
    const isImg = u.host === 'media'
    const dir = isImg ? paths.images : join(DIST, 'renderer')
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html'
    const file = isImg ? join(dir, basename(rel)) : normalize(join(dir, rel))
    if (!file.startsWith(dir + sep) || !existsSync(file)) return new Response('Introuvable', { status: 404 })
    return new Response(new Uint8Array(readFileSync(file)), { headers: { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', ...(isImg ? { 'access-control-allow-origin': 'mp://app' } : {}) } })
  })
  session.defaultSession.setSpellCheckerLanguages([]); session.defaultSession.setSpellCheckerEnabled(false)
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(p === 'clipboard-sanitized-write'))
  Menu.setApplicationMenu(null)

  const dark = (await repo.settings()).theme === 'dark'
  const win = new BrowserWindow({
    width: 1600, height: 960, minWidth: 1100, minHeight: 700, show: false, title: 'MarketPilot', backgroundColor: dark ? '#0B0F17' : '#F6F7F9', icon: join(DIST, 'renderer', 'icon.png'),
    webPreferences: { preload: join(DIST, 'preload', 'index.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false }
  })
  win.webContents.setWindowOpenHandler(({ url }) => { openExternalSafe(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('mp://app/')) { e.preventDefault(); openExternalSafe(url) } })
  win.webContents.on('will-attach-webview', (e) => e.preventDefault())
  const workspace = new Workspace(win, (t) => { if (!win.isDestroyed()) win.webContents.send('browser:tabs', t) })
  workspace.onVisit = (url, title) => { void ctx.repo.put('bookmarks', { kind: 'historique', url, title: title.slice(0, 300) }).catch(() => undefined) }

  const updates = new Updates((s) => { if (!win.isDestroyed()) win.webContents.send('update:state', s) }, (e) => log(root, 'mise-a-jour', e))
  const ctx: Ctx = { updates, repo, secrets, paths, win, workspace, async restore(staged) {
    ctx.repo.db.close()
    try { swapIn(staged, paths) } finally { ctx.repo.db = await openDb(paths.db, migrations) }
  } }
  let native = (await repo.settings()).nativeNotifications
  repo.onNotify = (n) => { if (native && Notification.isSupported() && !quiet) new Notification({ title: n.title, body: n.body ?? '' }).show(); win.webContents.send('data:changed', null) }
  let quiet = true
  registerIpc(ctx)
  win.once('ready-to-show', () => win.show())
  await win.loadURL('mp://app/index.html')

  const check = async () => { try { native = (await ctx.repo.settings()).nativeNotifications; await runChecks(ctx.repo) } catch (e) { log(root, 'controles', e) } }
  await check(); quiet = false // pas de rafale de notifications Windows au démarrage
  const timer = setInterval(() => void check(), 30 * 60000)
  const lookUp = async () => { if (updates.enabled && (await ctx.repo.settings()).checkUpdates) await updates.check() }
  void lookUp().catch((e) => log(root, 'mise-a-jour', e))
  const updTimer = setInterval(() => void lookUp().catch(() => undefined), 6 * 3600000)
  try {
    const last = listBackups(paths).find((b) => b.auto)
    if ((await ctx.repo.settings()).autoBackup && (!last || Date.now() - Date.parse(last.date) > 864e5)) await createBackup(ctx.repo.db, paths, true)
  } catch (e) { log(root, 'sauvegarde', e) }
  app.on('second-instance', () => { if (win.isMinimized()) win.restore(); win.focus() })
  win.on('closed', () => { clearInterval(timer); clearInterval(updTimer); app.quit() })
  app.on('will-quit', () => { try { ctx.repo.db.close() } catch { /* déjà fermée */ } })
}
