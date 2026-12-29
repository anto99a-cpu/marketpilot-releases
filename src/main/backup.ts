import { zipSync, unzipSync } from 'fflate'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, basename } from 'node:path'
import type { BackupInfo } from '../shared/api.ts'
import { inspectDb, type Db } from './db.ts'
import { UserError } from './repo.ts'

export interface Paths { root: string; db: string; images: string; backups: string }
/** Archive unique : base SQLite cohérente + images. Les clés API n'y figurent jamais. */
export async function createBackup(db: Db, p: Paths, auto = false): Promise<BackupInfo> {
  mkdirSync(p.backups, { recursive: true })
  const tmp = join(p.root, `backup-${Date.now()}.tmp.db`)
  try {
    await db.backupTo(tmp)
    const files: Record<string, Uint8Array> = { 'marketpilot.db': readFileSync(tmp), 'manifest.json': Buffer.from(JSON.stringify({ app: 'MarketPilot', format: 1, date: new Date().toISOString() })) }
    if (existsSync(p.images)) for (const f of readdirSync(p.images, { recursive: true }) as string[]) if (statSync(join(p.images, f)).isFile()) files[`images/${f.replace(/\\/g, '/')}`] = readFileSync(join(p.images, f))
    const name = `marketpilot-${new Date().toISOString().replace(/[:.]/g, '-')}${auto ? '-auto' : ''}.mpbackup`
    const target = join(p.backups, name)
    writeFileSync(target + '.tmp', zipSync(files, { level: 1 }))
    renameSync(target + '.tmp', target)
    if (auto) for (const old of listBackups(p).filter((b) => b.auto).slice(10)) rmSync(old.path, { force: true })
    return info(p, name)
  } finally { rmSync(tmp, { force: true }) }
}
const info = (p: Paths, f: string): BackupInfo => { const path = join(p.backups, f), s = statSync(path); return { file: f, path, size: s.size, date: s.mtime.toISOString(), auto: f.includes('-auto') } }
export const listBackups = (p: Paths): BackupInfo[] => (existsSync(p.backups) ? readdirSync(p.backups).filter((f) => f.endsWith('.mpbackup')).map((f) => info(p, f)).sort((a, b) => b.date.localeCompare(a.date)) : [])

/** Contrôle complet de l'archive avant de toucher aux données en place. */
export function prepareRestore(file: string, p: Paths): { staged: string; products: number } {
  let z: Record<string, Uint8Array>
  try { z = unzipSync(readFileSync(file)) } catch { throw new UserError('Ce fichier n’est pas une sauvegarde MarketPilot lisible.') }
  if (!z['marketpilot.db']) throw new UserError('Archive incomplète : base de données absente.')
  const staged = join(p.root, 'restore-staged')
  rmSync(staged, { recursive: true, force: true })
  mkdirSync(join(staged, 'images'), { recursive: true })
  writeFileSync(join(staged, 'marketpilot.db'), z['marketpilot.db'])
  for (const [n, d] of Object.entries(z)) {
    if (!n.startsWith('images/')) continue
    const f = n.slice(7)
    if (basename(f) !== f || !/^[\w-]+\.(png|jpe?g|webp)$/.test(f)) continue // noms simples uniquement : pas d'écriture hors du dossier
    writeFileSync(join(staged, 'images', f), d)
  }
  const c = inspectDb(join(staged, 'marketpilot.db'))
  if (!c.ok) { rmSync(staged, { recursive: true, force: true }); throw new UserError(`Sauvegarde refusée : ${c.reason}`) }
  return { staged, products: c.products ?? 0 }
}
/** À appeler base fermée. Les fichiers remplacés sont remis en place si l'échange échoue. */
export function swapIn(staged: string, p: Paths) {
  const old = join(p.root, 'restore-previous')
  rmSync(old, { recursive: true, force: true }); mkdirSync(old)
  const move = (a: string, b: string) => { if (existsSync(a)) renameSync(a, b) }
  try {
    for (const s of ['', '-wal', '-shm']) move(p.db + s, join(old, 'marketpilot.db' + s))
    move(p.images, join(old, 'images'))
    renameSync(join(staged, 'marketpilot.db'), p.db)
    renameSync(join(staged, 'images'), p.images)
  } catch (e) {
    rmSync(p.db, { force: true }); for (const s of ['', '-wal', '-shm']) move(join(old, 'marketpilot.db' + s), p.db + s)
    if (existsSync(join(old, 'images'))) { rmSync(p.images, { recursive: true, force: true }); move(join(old, 'images'), p.images) }
    throw e
  } finally { rmSync(staged, { recursive: true, force: true }) }
  rmSync(old, { recursive: true, force: true })
}
