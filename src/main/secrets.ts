import { safeStorage } from 'electron'
import { readFileSync, writeFileSync, existsSync, rmSync, renameSync } from 'node:fs'
import { UserError } from './repo.ts'

export const SECRET_KEYS = ['gemini', 'anthropic', 'openai', 'ebay_client_id', 'ebay_client_secret', 'ebay_refresh', 'cj_key', 'bigbuy', 'keepa', 'amazon_client_id', 'amazon_client_secret', 'amazon_refresh'] as const
export type SecretKey = (typeof SECRET_KEYS)[number]

/** Coffre chiffré par le système (DPAPI sous Windows). Jamais en clair, jamais renvoyé à l'interface. */
export class Secrets {
  private data: Record<string, string> = {}
  constructor(private file: string) {
    if (existsSync(file)) try { this.data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string> } catch { this.data = {} }
  }
  private need() { if (!safeStorage.isEncryptionAvailable()) throw new UserError('Le stockage sécurisé du système est indisponible : la clé n’a pas été enregistrée.') }
  private save() { writeFileSync(this.file + '.tmp', JSON.stringify(this.data), { mode: 0o600 }); renameSync(this.file + '.tmp', this.file) }
  set(k: SecretKey, v: string) { this.need(); this.data[k] = safeStorage.encryptString(v.trim()).toString('base64'); this.save() }
  get(k: SecretKey): string | null {
    const v = this.data[k]
    if (!v) return null
    try { return safeStorage.decryptString(Buffer.from(v, 'base64')) } catch { return null }
  }
  require(k: SecretKey, label: string): string { const v = this.get(k); if (!v) throw new UserError(`${label} : clé non configurée (Connexions API).`); return v }
  delete(k: SecretKey) { delete this.data[k]; this.save() }
  status(): Record<string, boolean> { return Object.fromEntries(SECRET_KEYS.map((k) => [k, !!this.data[k]])) }
  clear() { this.data = {}; rmSync(this.file, { force: true }) }
  cipher = {
    enc: (s: string) => { this.need(); return `enc:${safeStorage.encryptString(s).toString('base64')}` },
    dec: (s: string) => { if (!s.startsWith('enc:')) return s; try { return safeStorage.decryptString(Buffer.from(s.slice(4), 'base64')) } catch { return '[Illisible sur ce compte Windows]' } }
  }
}
