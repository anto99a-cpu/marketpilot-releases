import { WebContentsView, shell, session, type BrowserWindow, type Session } from 'electron'
import { randomUUID } from 'node:crypto'

export interface TabState { id: string; url: string; title: string; loading: boolean; canGoBack: boolean; canGoForward: boolean; error: string | null }
const PARTITION = 'persist:workspace'
const isWeb = (u: string) => /^https?:\/\//i.test(u)
export function openExternalSafe(url: string) { if (isWeb(url)) void shell.openExternal(url) }

/** Navigateur de travail : pages distantes isolées, sans preload, sans Node, session dédiée, permissions refusées. */
export class Workspace {
  private tabs = new Map<string, { view: WebContentsView; error: string | null; attached: boolean }>()
  private ses: Session
  onVisit: (url: string, title: string) => void = () => {}
  constructor(private win: BrowserWindow, private emit: (tabs: TabState[]) => void) {
    this.ses = session.fromPartition(PARTITION)
    this.ses.setSpellCheckerLanguages([]); this.ses.setSpellCheckerEnabled(false) // évite le téléchargement de dictionnaires
    this.ses.setPermissionRequestHandler((_w, _p, cb) => cb(false))
    this.ses.setPermissionCheckHandler(() => false)
    this.ses.on('will-download', (_e, item) => item.setSaveDialogOptions({ title: 'Enregistrer le téléchargement' }))
  }
  open(url: string): string {
    if (!isWeb(url)) throw new Error('Seules les adresses http(s) sont autorisées')
    const id = randomUUID()
    const view = new WebContentsView({ webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true, allowRunningInsecureContent: false } })
    const t = { view, error: null as string | null, attached: false }
    this.tabs.set(id, t)
    const wc = view.webContents
    wc.setWindowOpenHandler(({ url: u }) => { if (isWeb(u)) this.open(u); return { action: 'deny' } })
    wc.on('will-navigate', (e, u) => { if (!isWeb(u)) e.preventDefault() })
    const push = () => this.push()
    wc.on('did-start-loading', () => { t.error = null; push() })
    wc.on('did-stop-loading', () => { push(); if (!t.error && isWeb(wc.getURL())) this.onVisit(wc.getURL(), wc.getTitle()) })
    wc.on('page-title-updated', push); wc.on('did-navigate-in-page', push)
    wc.on('did-fail-load', (_e, code, desc, u, main) => {
      if (!main || code === -3) return
      t.error = `${desc || code}`
      // ERR_BLOCKED_BY_RESPONSE / CSP / client : le site refuse l'intégration → navigateur système, lien conservé.
      if ([-27, -20, -30].includes(code)) { openExternalSafe(u); t.error = 'Ce site refuse l’intégration. La page a été ouverte dans votre navigateur ; le lien reste enregistré ici.' }
      push()
    })
    void wc.loadURL(url).catch(() => undefined)
    push()
    return id
  }
  private push() { this.emit(this.state()) }
  state(): TabState[] {
    return [...this.tabs].map(([id, t]) => { const w = t.view.webContents, h = w.navigationHistory; return { id, url: w.getURL(), title: w.getTitle(), loading: w.isLoading(), canGoBack: h.canGoBack(), canGoForward: h.canGoForward(), error: t.error } })
  }
  layout(rects: { id: string; x: number; y: number; width: number; height: number }[]) {
    for (const [id, t] of this.tabs) {
      const r = rects.find((x) => x.id === id)
      if (r && r.width > 0 && r.height > 0 && !t.error) {
        if (!t.attached) { this.win.contentView.addChildView(t.view); t.attached = true }
        t.view.setBounds({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) })
      } else if (t.attached) { this.win.contentView.removeChildView(t.view); t.attached = false }
    }
  }
  act(id: string, a: 'back' | 'forward' | 'reload' | 'stop' | 'close' | 'external', url?: string) {
    const t = this.tabs.get(id)
    if (!t) return
    const w = t.view.webContents
    if (url && isWeb(url)) { t.error = null; void w.loadURL(url).catch(() => undefined); return }
    if (a === 'back') w.navigationHistory.goBack()
    else if (a === 'forward') w.navigationHistory.goForward()
    else if (a === 'reload') { t.error = null; w.reload() }
    else if (a === 'stop') w.stop()
    else if (a === 'external') openExternalSafe(w.getURL())
    else { if (t.attached) this.win.contentView.removeChildView(t.view); this.tabs.delete(id); w.close() }
    this.push()
  }
  async clearData() { for (const id of [...this.tabs.keys()]) this.act(id, 'close'); await this.ses.clearStorageData(); await this.ses.clearCache() }
}
