import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, RefreshCw } from 'lucide-react'
import type { UpdateState } from '@shared/api.ts'
import { act, call, qc, setSettings, useSettings } from '@/lib/mp.ts'
import { Badge, Bar, Button, Card, Dialog, KV, Notice, Switch } from './ui.tsx'
import { dateTime } from '@/lib/format.ts'

const KEY = ['update']
function useUpdate(): UpdateState | undefined {
  useEffect(() => window.mp.on('update:state', (s) => qc.setQueryData(KEY, s)), [])
  return useQuery({ queryKey: KEY, queryFn: () => call('update:state') }).data
}
const install = () => act(() => call('update:install'))

/** Bouton de la barre du haut, visible seulement quand une nouvelle version existe. */
export function UpdateButton() {
  const u = useUpdate(), info = useQuery({ queryKey: ['info'], queryFn: () => call('app:info') }).data, [open, setOpen] = useState(false), asked = useRef(false)
  const shown = !!u && ['disponible', 'telechargement', 'pret'].includes(u.status)
  // Redémarrage direct seulement si la fenêtre de mise à jour est restée ouverte.
  useEffect(() => { if (u?.status === 'pret' && asked.current && open) { asked.current = false; void install() } }, [u?.status, open])
  if (!shown) return null
  const start = async () => { asked.current = true; await act(() => call('update:download')) }
  return <>
    <Button size="sm" variant="primary" icon={Download} onClick={() => setOpen(true)}>{u.status === 'pret' ? 'Redémarrer pour mettre à jour' : u.status === 'telechargement' ? `Téléchargement ${u.progress} %` : 'Mise à jour disponible'}</Button>
    <Dialog open={open} onClose={() => { asked.current = false; setOpen(false) }} title={`MarketPilot ${u.version}`} desc={`Vous utilisez la version ${info?.version ?? ''}.`} footer={u.status === 'telechargement' ? <Button onClick={() => { asked.current = false; setOpen(false) }}>Continuer à travailler</Button> : <><Button onClick={() => setOpen(false)}>Plus tard</Button>{u.status === 'pret' ? <Button variant="primary" onClick={install}>Redémarrer maintenant</Button> : <Button variant="primary" icon={Download} onClick={start}>Mettre à jour et redémarrer</Button>}</>}>
      <div className="flex flex-col gap-4">
        {u.notes && <div><h3 className="mb-1 font-medium">Nouveautés</h3><p className="select leading-relaxed whitespace-pre-line text-mut">{u.notes}</p></div>}
        {u.status === 'telechargement' && <div><Bar label="Téléchargement de la mise à jour" value={u.progress} /><p className="mt-2 text-mut">{u.progress} %. MarketPilot redémarre à la fin si cette fenêtre reste ouverte.</p></div>}
        {u.error && <Notice tone="neg">{u.error}</Notice>}
        <p className="text-mut">Enregistrez votre saisie en cours. Une sauvegarde est créée juste avant l’installation ; vos données, vos réglages et vos clés sont conservés.</p>
      </div>
    </Dialog>
  </>
}

/** Bloc de la page Paramètres. */
export function UpdateCard({ version }: { version: string | undefined }) {
  const u = useUpdate(), s = useSettings()
  if (!u) return null
  const off = u.status === 'indisponible'
  const label = { indisponible: 'Non active', inconnu: 'Pas encore vérifié', a_jour: 'À jour', disponible: `Version ${u.version} disponible`, telechargement: 'Téléchargement en cours', pret: 'Prête à installer' }[u.status]
  return <Card title="Mises à jour" sub="Internet requis" actions={<Button size="sm" icon={RefreshCw} disabled={off} onClick={() => act(() => call('update:check'), (r) => (r.error ? null : r.status === 'a_jour' ? 'Vous avez la dernière version' : null))}>Vérifier maintenant</Button>}>
    <KV rows={[['Version installée', version ?? ''], ['État', <Badge tone={u.status === 'a_jour' ? 'pos' : off || u.status === 'inconnu' ? 'neutral' : 'acc'}>{label}</Badge>], ...(u.checkedAt ? [['Dernière vérification', dateTime(u.checkedAt)] as [string, string]] : [])]} />
    <label className="mt-3 flex items-center gap-2"><Switch label="Vérifier au démarrage" checked={s.checkUpdates} disabled={off} onChange={(v) => act(() => setSettings({ checkUpdates: v }))} />Vérifier au démarrage</label>
    {u.error && <Notice tone="warn" className="mt-3">{u.error}</Notice>}
    {off && <p className="mt-3 text-mut">Cette version n’est reliée à aucun dépôt de mise à jour.</p>}
  </Card>
}
