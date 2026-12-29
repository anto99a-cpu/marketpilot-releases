import { useState, type ReactNode } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { Entity, Row } from '@shared/schema.ts'
import { act, call, useList } from '@/lib/mp.ts'
import { Button, confirm, IconButton } from './ui.tsx'
import { DataTable, type Col, type Facet } from './table.tsx'
import { EntityDialog, type F } from './form.tsx'

export async function removeRows(e: Entity, ids: string[], what: string) {
  if (!(await confirm({ title: ids.length > 1 ? `Supprimer ${ids.length} éléments ?` : `Supprimer ${what} ?`, body: 'Cette suppression est définitive. Une sauvegarde permet de revenir en arrière.', ok: 'Supprimer', danger: true }))) return false
  await act(() => call('db:remove', e, ids), 'Supprimé'); return true
}
/** Tableau complet d'une entité : création, modification, suppression, recherche, filtres, export. */
export function EntityTable<E extends Entity>({ entity, name, cols, fields, facets, filter, add, fixed, empty, defaults, actions, toolbar, onSaved, sort, addLabel, formTitle }: {
  entity: E; name: string; cols: Col<Row<E>>[]; fields: F[]; facets?: Facet<Row<E>>[]; filter?: (r: Row<E>) => boolean; add?: boolean; fixed?: Record<string, unknown>; empty?: ReactNode; defaults?: Record<string, unknown>
  actions?: (r: Row<E>) => ReactNode; toolbar?: ReactNode; onSaved?: (r: Record<string, unknown>) => void; sort?: { id: string; desc: boolean }[]; addLabel?: string; formTitle: string
}) {
  const all = useList(entity), rows = filter ? all.filter(filter) : all
  const [edit, setEdit] = useState<Record<string, unknown> | null>(null)
  const c: Col<Row<E>>[] = [...cols, { id: '_a', label: '', v: () => null, noExport: true, sortable: false, align: 'right', cell: (r) => <div className="flex justify-end gap-0.5" onClick={(e) => e.stopPropagation()}>{actions?.(r)}<IconButton label="Modifier" icon={Pencil} onClick={() => setEdit(r)} /><IconButton label="Supprimer" icon={Trash2} onClick={() => removeRows(entity, [r.id], 'cet élément')} /></div> }]
  return <>
    <DataTable name={name} rows={rows} cols={c} getId={(r) => r.id} facets={facets ?? []} empty={empty} onRow={(r) => setEdit(r)} {...(sort ? { sort } : {})}
      toolbar={<>{toolbar}{add !== false && <Button variant="primary" icon={Plus} onClick={() => setEdit({ ...defaults })}>{addLabel ?? 'Ajouter'}</Button>}</>} bulk={(l, clear) => <Button size="sm" variant="danger" icon={Trash2} onClick={async () => { if (await removeRows(entity, l.map((x) => x.id), '')) clear() }}>Supprimer</Button>} />
    <EntityDialog entity={entity} fields={fields} row={edit} onClose={() => setEdit(null)} title={edit?.id ? `Modifier : ${formTitle}` : `Nouveau : ${formTitle}`} {...(fixed ? { fixed } : {})} {...(onSaved ? { onSaved } : {})} />
  </>
}
