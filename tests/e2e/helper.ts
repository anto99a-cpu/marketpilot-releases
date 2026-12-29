import { _electron, expect, type ElectronApplication, type Page } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export interface Ctx { app: ElectronApplication; page: Page; dir: string; errors: string[] }
/** Démarre l'application réelle sur un dossier de données temporaire. */
export async function start(dir = mkdtempSync(join(tmpdir(), 'mp-')), env: Record<string, string> = {}): Promise<Ctx> {
  const app = await _electron.launch({ args: ['.', '--no-sandbox'], env: { ...process.env, MP_DATA_DIR: dir, MP_TEST: '1', ...env } as Record<string, string> })
  const page = await app.firstWindow(), errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible()
  await page.waitForFunction(() => document.fonts.ready.then(() => true))
  return { app, page, dir, errors }
}
export const go = async (p: Page, path: string) => { await p.evaluate((h) => { location.hash = h }, path); await p.waitForTimeout(120) }
export const invoke = <T = unknown>(p: Page, c: string, ...a: unknown[]) => p.evaluate(async ([c, a]) => { const r = await (window as unknown as { mp: { invoke(c: string, ...a: unknown[]): Promise<{ ok: boolean; value: unknown; error: string }> } }).mp.invoke(c as string, ...(a as unknown[])); if (!r.ok) throw new Error(r.error); return r.value }, [c, a] as const) as Promise<T>
/** Remplace les boîtes de dialogue Windows par une réponse fixe. */
export const dialogs = (app: ElectronApplication, o: { save?: string; open?: string[] }) => app.evaluate(({ dialog }, o) => {
  if (o.save) dialog.showSaveDialog = (async () => ({ canceled: false, filePath: o.save! })) as never
  if (o.open) dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: o.open! })) as never
}, o)
export const ROUTES = ['/', '/chiffres', '/gagnants?tri=1', '/lancement', '/objectifs', '/navigateur', '/assistant', '/gagnants', '/recherche/amazon', '/recherche/ebay', '/recherche/aliexpress', '/comparateur', '/concurrence', '/favoris', '/produits', '/annonces/creer', '/annonces', '/commandes', '/fournisseurs', '/logistique', '/retours', '/ebay-ads', '/amazon-ads', '/seo', '/studio', '/calculateur', '/simulateur', '/tresorerie', '/revenus', '/fiscalite', '/rapports', '/guide', '/notifications', '/connexions', '/parametres', '/sauvegardes']
