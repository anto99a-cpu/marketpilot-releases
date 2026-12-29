import type { Enriched } from '@shared/derive.ts'
import * as L from '@shared/labels.ts'
import { Badge, Tip, type Tone } from '@/components/ui.tsx'

const T: Record<string, Tone> = {
  valide: 'pos', pret: 'pos', publie: 'pos', active: 'pos', livree: 'pos', recu: 'pos', accord_signe: 'pos', ok: 'pos', faible: 'pos', rembourse: 'pos',
  rejete: 'neg', litige: 'neg', casse: 'neg', probleme: 'neg', eleve: 'neg', retour: 'warn', remboursee: 'warn', refuse: 'neg',
  incomplet: 'warn', contacter: 'warn', echantillon: 'warn', fournisseur_a_payer: 'warn', moyen: 'warn', retenu: 'warn', suspendue: 'warn', demande: 'warn', a_expedier: 'warn', non_verifiable: 'warn',
  analyse: 'acc', contacte: 'acc', payee: 'acc', fournisseur_passee: 'acc', preparation: 'acc', expediee: 'acc', transit: 'acc', prete: 'acc', envoye: 'acc', repondu: 'acc', attendu: 'acc', accepte: 'acc'
}
export const Status = ({ v, labels }: { v: string | null | undefined; labels: Record<string, string> }) => (v ? <Badge dot tone={T[v] ?? 'neutral'}>{labels[v] ?? v}</Badge> : <span className="text-mut">—</span>)
export const ProductStatus = ({ v }: { v: string }) => <Status v={v} labels={L.productStatus} />
export function Score({ e, wide }: { e: Enriched; wide?: boolean }) {
  const s = e.score
  const tone: Tone = s.blocked ? 'neg' : s.insufficient ? 'neutral' : s.total >= 70 ? 'pos' : s.total >= 55 ? 'acc' : s.total >= 40 ? 'warn' : 'neg'
  return <Tip text={s.blocked ? `Bloqué : ${s.blockReasons.join(' ; ')}` : `${s.level}. Confiance des données : ${s.confidence} %`}><span className="inline-flex items-center gap-1.5"><Badge tone={tone} className="num w-9 justify-center">{s.total}</Badge>{wide && <span className="text-xs text-mut">{s.level}</span>}</span></Tip>
}
export const marginTone = (m: number | null | undefined, min = 0) => (m == null ? 'text-mut' : m < 0 ? 'text-neg-ink' : m < min ? 'text-warn-ink' : 'text-pos-ink')
