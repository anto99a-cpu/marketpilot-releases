import { app, session } from 'electron'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { NsisUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/api.ts'
import { UserError } from './repo.ts'

/** Notes de version en texte simple : GitHub les renvoie en HTML, qui n'est jamais interprété. */
export const plainNotes = (n: unknown): string => {
  const t = Array.isArray(n) ? n.map((x) => (x as { note?: string }).note ?? '').join('\n') : typeof n === 'string' ? n : ''
  return t.replace(/<li[^>]*>/gi, '• ').replace(/<\/(li|p|h\d|ul|ol|div)>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '’').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/^\s*[-*] /gm, '• ').replace(/\n\s*\n+/g, '\n').trim().slice(0, 4000)
}

/**
 * Mises à jour en un clic. Rien n'est téléchargé ni installé sans action de l'utilisateur.
 * L'adresse du dépôt est inscrite dans le paquet à la construction (app-update.yml).
 */
export class Updates {
  state: UpdateState = { status: 'indisponible', version: null, notes: '', progress: 0, error: null, checkedAt: null }
  private u: NsisUpdater | null = null
  private busy = false
  constructor(private emit: (s: UpdateState) => void, private log: (e: unknown) => void) {
    const test = app.isPackaged ? undefined : process.env.MP_UPDATE_URL
    if (!test && !(app.isPackaged && process.platform === 'win32' && existsSync(join(process.resourcesPath, 'app-update.yml')))) return
    const u = new NsisUpdater(test ? { provider: 'generic', url: test } : undefined)
    if (test) { const f = join(app.getPath('userData'), 'dev-app-update.yml'); writeFileSync(f, `provider: generic\nurl: ${test}\nupdaterCacheDirName: marketpilot-test\n`); u.forceDevUpdateConfig = true; u.updateConfigPath = f }
    const ses = session.fromPartition('electron-updater', { cache: false }); ses.setSpellCheckerLanguages([]); ses.setSpellCheckerEnabled(false) // aucun dictionnaire téléchargé
    u.autoDownload = false; u.autoInstallOnAppQuit = false; u.allowDowngrade = false; u.allowPrerelease = false; u.disableWebInstaller = true; u.logger = null
    u.on('error', (e) => { this.log(e) })
    u.on('download-progress', (p) => this.set({ progress: Math.round(p.percent) }))
    this.u = u; this.state = { ...this.state, status: 'inconnu' }
  }
  private set(p: Partial<UpdateState>) { this.state = { ...this.state, ...p }; this.emit(this.state) }
  get enabled() { return this.u !== null }

  async check(): Promise<UpdateState> {
    if (!this.u || this.busy || this.state.status === 'pret') return this.state
    this.busy = true
    try {
      const r = await this.u.checkForUpdates()
      const checkedAt = new Date().toISOString()
      if (r?.isUpdateAvailable) this.set({ status: 'disponible', version: r.updateInfo.version, notes: plainNotes(r.updateInfo.releaseNotes), error: null, checkedAt })
      else this.set({ status: 'a_jour', version: null, notes: '', error: null, checkedAt })
    } catch (e) { this.log(e); this.set({ error: 'Vérification impossible. Contrôlez votre connexion Internet, puis réessayez.' }) } finally { this.busy = false }
    return this.state
  }
  async download(): Promise<UpdateState> {
    if (!this.u) throw new UserError('Les mises à jour ne sont pas actives dans cette version.')
    if (this.busy || this.state.status !== 'disponible') return this.state
    this.busy = true; this.set({ status: 'telechargement', progress: 0, error: null })
    // Le fichier est refusé si son empreinte SHA-512 ne correspond pas à celle publiée.
    try { await this.u.downloadUpdate(); this.set({ status: 'pret', progress: 100 }) }
    catch (e) { this.log(e); this.set({ status: 'disponible', progress: 0, error: 'Téléchargement interrompu ou fichier non conforme. Rien n’a été modifié, vous pouvez réessayer.' }) } finally { this.busy = false }
    return this.state
  }
  /** La sauvegarde est faite par l'appelant avant cet appel. */
  install() { if (!this.u || this.state.status !== 'pret') throw new UserError('Aucune mise à jour prête à installer.'); const u = this.u; setImmediate(() => u.quitAndInstall(true, true)) }
}
