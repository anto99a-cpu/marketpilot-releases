import { UserError } from './repo.ts'
/** Requête JSON avec délai, messages d'erreur clairs et sans fuite de secret. */
export async function json<T>(label: string, url: string, init: RequestInit & { timeout?: number } = {}): Promise<T> {
  let r: Response
  try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(init.timeout ?? 30000) }) }
  catch (e) { throw new UserError((e as Error).name === 'TimeoutError' ? `${label} : délai dépassé.` : `${label} : connexion impossible. Vérifiez votre accès Internet.`) }
  const text = await r.text()
  if (!r.ok) {
    let d = ''
    try { const j = JSON.parse(text) as { error?: { message?: string } | string; message?: string; error_description?: string; errors?: { message?: string }[] }
      d = j.error_description ?? (typeof j.error === 'object' ? j.error?.message : j.error) ?? j.errors?.[0]?.message ?? j.message ?? '' } catch { /* corps non JSON */ }
    const why = r.status === 401 || r.status === 403 ? 'accès refusé, clé invalide ou autorisation manquante' : r.status === 429 ? 'quota atteint, réessayez plus tard' : `erreur ${r.status}`
    throw new UserError(`${label} : ${why}.${d ? ` ${d.slice(0, 300)}` : ''}`)
  }
  try { return JSON.parse(text) as T } catch { throw new UserError(`${label} : réponse illisible.`) }
}
