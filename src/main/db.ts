import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite'
import { drizzle, type SqliteRemoteDatabase } from 'drizzle-orm/sqlite-proxy'
import { migrate } from 'drizzle-orm/sqlite-proxy/migrator'
import { tables, type Tables } from '../shared/schema.ts'

export interface Db {
  raw: DatabaseSync
  orm: SqliteRemoteDatabase<Tables>
  /** Exécute une suite d'écritures de façon atomique et sans entrelacement avec d'autres appels. */
  tx<T>(fn: () => Promise<T>): Promise<T>
  backupTo(file: string): Promise<void>
  close(): void
}

export async function openDb(file: string, migrationsFolder: string): Promise<Db> {
  const raw = new DatabaseSync(file)
  raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  const orm = drizzle(async (sql, params, method) => {
    const st = raw.prepare(sql)
    if (method === 'run') { st.run(...(params as never[])); return { rows: [] } }
    st.setReturnArrays(true)
    if (method === 'get') return { rows: st.get(...(params as never[])) as unknown as unknown[] }
    return { rows: st.all(...(params as never[])) as unknown as unknown[] }
  }, { schema: tables })
  await migrate(orm, async (queries) => {
    raw.exec('BEGIN')
    try { for (const q of queries) raw.exec(q); raw.exec('COMMIT') } catch (e) { raw.exec('ROLLBACK'); throw e }
  }, { migrationsFolder })

  let chain: Promise<unknown> = Promise.resolve()
  return {
    raw, orm,
    tx(fn) {
      const run = chain.then(async () => {
        raw.exec('BEGIN IMMEDIATE')
        try { const r = await fn(); raw.exec('COMMIT'); return r } catch (e) { raw.exec('ROLLBACK'); throw e }
      })
      chain = run.catch(() => undefined)
      return run
    },
    async backupTo(target) { await chain; await sqliteBackup(raw, target) },
    close() { raw.close() }
  }
}

/** Vérifie qu'un fichier est bien une base MarketPilot saine avant toute restauration. */
export function inspectDb(file: string): { ok: boolean; reason?: string; products?: number } {
  let d: DatabaseSync | null = null
  try {
    d = new DatabaseSync(file, { readOnly: true })
    const c = d.prepare('PRAGMA integrity_check').get() as { integrity_check: string }
    if (c.integrity_check !== 'ok') return { ok: false, reason: 'Contrôle d’intégrité SQLite en échec' }
    const names = new Set((d.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((x) => x.name))
    for (const t of ['products', 'orders', 'suppliers', 'user_settings', '__drizzle_migrations']) if (!names.has(t)) return { ok: false, reason: `Table absente : ${t}` }
    return { ok: true, products: (d.prepare('SELECT count(*) n FROM products').get() as { n: number }).n }
  } catch (e) { return { ok: false, reason: (e as Error).message } } finally { d?.close() }
}
