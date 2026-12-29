import type { Entity, Row } from './schema.ts'
import type { AppSettings } from './derive.ts'

export type Cell = string | number | boolean | null
export interface Sheet { name: string; columns: { key: string; label: string }[]; rows: Record<string, Cell>[] }
export interface TabState { id: string; url: string; title: string; loading: boolean; canGoBack: boolean; canGoForward: boolean; error: string | null }
export interface SearchResult { source: string; title: string; url: string; price: number | null; currency: string | null; shipping: number | null; seller: string | null; image: string | null; country: string | null; externalId: string }
export interface BackupInfo { file: string; path: string; size: number; date: string; auto: boolean }
/** `indisponible` : version sans dépôt de mise à jour ; `inconnu` : pas encore vérifié. */
export interface UpdateState { status: 'indisponible' | 'inconnu' | 'a_jour' | 'disponible' | 'telechargement' | 'pret'; version: string | null; notes: string; progress: number; error: string | null; checkedAt: string | null }
type P = Record<string, unknown>
export interface OrderInput { order: P; items: P[] }

/** Contrat complet entre l'interface et le processus principal. */
export interface Api {
  'db:list': (e: Entity) => Row<Entity>[]
  'db:save': (e: Entity, row: P) => Row<Entity>
  'db:bulk': (e: Entity, rows: P[]) => number
  'db:remove': (e: Entity, ids: string[]) => void
  'orders:save': (o: OrderInput) => string
  'orders:import': (rows: OrderInput[]) => { created: number; skipped: number; errors: string[] }
  'settings:get': () => AppSettings
  'settings:set': (p: Partial<AppSettings>) => AppSettings
  'secrets:status': () => Record<string, boolean>
  'secrets:set': (k: string, v: string) => void
  'secrets:delete': (k: string) => void
  'file:openCsv': () => { name: string; text: string } | null
  'export:sheets': (format: 'csv' | 'xlsx' | 'json' | 'pdf', name: string, sheets: Sheet[], note?: string) => string | null
  'backup:create': () => BackupInfo
  'backup:list': () => BackupInfo[]
  'backup:export': () => string | null
  'backup:restore': (path?: string) => { restored: boolean; products?: number }
  'backup:openFolder': () => void
  'privacy:purge': (what: 'clients' | 'navigation' | 'connexions' | 'tout') => string
  'app:info': () => { version: string; electron: string; dataDir: string; encryption: boolean; platform: string }
  'app:external': (url: string) => void
  'browser:open': (url: string) => string
  'browser:act': (id: string, a: 'back' | 'forward' | 'reload' | 'stop' | 'close' | 'external', url?: string) => void
  'browser:layout': (r: { id: string; x: number; y: number; width: number; height: number }[]) => void
  'browser:state': () => TabState[]
  'links:check': (ids: string[]) => { id: string; status: string; detail: string }[]
  'ai:models': (purpose: 'texte' | 'image', provider: string, baseUrl?: string) => { id: string; label: string }[]
  'ai:chat': (messages: { role: 'user' | 'assistant'; text: string }[], context: string, task?: string) => string
  'images:import': (productId: string | null) => number
  'images:generate': (p: { productId: string; refs: string[]; prompt: string; mode: string }) => Row<'generatedImages'>
  'images:saveLocal': (p: { productId: string | null; parentId: string; dataUrl: string; width: number; height: number; mode: string }) => Row<'generatedImages'>
  'images:status': (id: string, s: 'validee' | 'rejetee' | 'a_valider') => void
  'images:remove': (id: string) => void
  'images:export': (id: string, dataUrl: string, name: string) => string | null
  'images:spent': () => { month: number; limit: number | null }
  'integrations:test': (id: string) => string
  'integrations:search': (source: 'ebay' | 'cj' | 'amazon', q: string) => { total: number | null; items: SearchResult[] }
  'integrations:ebayOrders': () => { created: number; skipped: number; errors: string[] }
  'integrations:cjSync': () => { updated: number; errors: string[] }
  'notifications:run': () => number
  'update:state': () => UpdateState
  'update:check': () => UpdateState
  'update:download': () => UpdateState
  'update:install': () => void
}
export type Channel = keyof Api
export const CHANNELS = ['db:list', 'db:save', 'db:bulk', 'db:remove', 'orders:save', 'orders:import', 'settings:get', 'settings:set', 'secrets:status', 'secrets:set', 'secrets:delete', 'file:openCsv', 'export:sheets', 'backup:create', 'backup:list', 'backup:export', 'backup:restore', 'backup:openFolder', 'privacy:purge', 'app:info', 'app:external', 'browser:open', 'browser:act', 'browser:layout', 'browser:state', 'links:check', 'ai:models', 'ai:chat', 'images:import', 'images:generate', 'images:saveLocal', 'images:status', 'images:remove', 'images:export', 'images:spent', 'integrations:test', 'integrations:search', 'integrations:ebayOrders', 'integrations:cjSync', 'notifications:run', 'update:state', 'update:check', 'update:download', 'update:install'] as const satisfies readonly Channel[]
export type Result<T> = { ok: true; value: T } | { ok: false; error: string }
