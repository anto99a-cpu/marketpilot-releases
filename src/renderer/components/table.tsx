import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type RowSelectionState, type SortingState, type VisibilityState } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, Download, Search, SlidersHorizontal } from 'lucide-react'
import type { Cell, Sheet } from '@shared/api.ts'
import { act, call } from '@/lib/mp.ts'
import { int } from '@/lib/format.ts'
import { Button, Checkbox, cn, IconButton, Input, Menu, MenuTrigger, Select } from './ui.tsx'

/** Colonne : `v` sert au tri, à la recherche et à l'export ; `cell` à l'affichage. */
export interface Col<T> { id: string; label: string; v: (r: T) => Cell | undefined; cell?: (r: T) => ReactNode; align?: 'right' | 'center'; width?: number; sortable?: boolean; noExport?: boolean; hidden?: boolean }
export interface Facet<T> { id: string; label: string; options: Record<string, string>; get: (r: T) => string | string[] | null | undefined }
interface Props<T> {
  rows: T[]; cols: Col<T>[]; getId: (r: T) => string; facets?: Facet<T>[]; name: string; onRow?: (r: T) => void; bulk?: (rows: T[], clear: () => void) => ReactNode
  sort?: SortingState; empty?: ReactNode; toolbar?: ReactNode; pageSize?: number; extraSearch?: (r: T) => string; noExport?: boolean; note?: string
}
/** Référence stable : une liste vide recréée à chaque rendu relancerait le calcul du tableau sans fin. */
const NO_FACETS: never[] = []
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
export function sheetOf<T>(name: string, cols: Col<T>[], rows: T[]): Sheet {
  const c = cols.filter((x) => !x.noExport)
  return { name: name.slice(0, 31), columns: c.map((x) => ({ key: x.id, label: x.label })), rows: rows.map((r) => Object.fromEntries(c.map((x) => [x.id, x.v(r) ?? null]))) }
}
export const exportSheets = (f: 'csv' | 'xlsx' | 'json' | 'pdf', name: string, sheets: Sheet[], note?: string) => act(() => call('export:sheets', f, name, sheets, note), (p) => (p ? `Fichier enregistré : ${p}` : null))
export const ExportMenu = ({ get, name, note, label = 'Exporter' }: { get: () => Sheet[]; name: string; note?: string | undefined; label?: string }) => <Menu trigger={<Button icon={Download}>{label}</Button>} items={(['csv', 'xlsx', 'pdf', 'json'] as const).map((f) => ({ label: { csv: 'CSV', xlsx: 'Excel (XLSX)', pdf: 'PDF', json: 'JSON' }[f], onSelect: () => void exportSheets(f, name, get(), note) }))} />

export function DataTable<T>({ rows, cols, getId, facets = NO_FACETS, name, onRow, bulk, sort = [], empty, toolbar, pageSize = 50, extraSearch, noExport, note }: Props<T>) {
  const [q, setQ] = useState(''), [sorting, setSorting] = useState<SortingState>(sort), [sel, setSel] = useState<RowSelectionState>({}), [f, setF] = useState<Record<string, string>>({})
  const [showF, setShowF] = useState(false), nf = Object.values(f).filter(Boolean).length, blank = rows.length === 0 && !!empty
  const [pick, setVis] = useState<VisibilityState>(() => Object.fromEntries(cols.filter((c) => c.hidden).map((c) => [c.id, false])))
  // Une colonne sans aucune valeur est masquée tant que l'utilisateur ne la demande pas.
  const vis = useMemo<VisibilityState>(() => ({ ...Object.fromEntries(cols.filter((c) => c.label && !c.noExport && rows.length && rows.every((r) => { const v = c.v(r); return v == null || v === '' })).map((c) => [c.id, false])), ...pick }), [cols, rows, pick])
  const data = useMemo(() => {
    const w = norm(q).split(/\s+/).filter(Boolean)
    return rows.filter((r) => facets.every((x) => { const want = f[x.id]; if (!want) return true; const g = x.get(r); return Array.isArray(g) ? g.includes(want) : g === want })
      && (!w.length || (() => { const t = norm(cols.map((c) => c.v(r) ?? '').join(' ') + ' ' + (extraSearch?.(r) ?? '')); return w.every((x) => t.includes(x)) })()))
  }, [rows, q, f, cols, facets, extraSearch])
  const columns = useMemo<ColumnDef<T>[]>(() => cols.map((c) => ({ id: c.id, header: c.label, accessorFn: (r) => c.v(r) ?? undefined, sortUndefined: 'last', enableSorting: c.sortable !== false, sortingFn: (a, b, id) => { const x = a.getValue<Cell>(id), y = b.getValue<Cell>(id); return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true }) } })), [cols])
  const t = useReactTable({
    data, columns, state: { sorting, rowSelection: sel, columnVisibility: vis }, onSortingChange: setSorting, onRowSelectionChange: setSel, onColumnVisibilityChange: setVis, getRowId: getId, enableRowSelection: !!bulk,
    getCoreRowModel: getCoreRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize } }, autoResetPageIndex: false
  })
  const pages = t.getPageCount(), at = t.getState().pagination.pageIndex
  useEffect(() => { t.setPageIndex(0) }, [q, f])
  useEffect(() => { if (at > 0 && at >= pages) t.setPageIndex(Math.max(0, pages - 1)) }, [at, pages])
  const by = new Map(cols.map((c) => [c.id, c]))
  const picked = rows.filter((r) => sel[getId(r)])
  const sorted = () => t.getSortedRowModel().rows.map((r) => r.original)
  const { pageIndex, pageSize: ps } = t.getState().pagination
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border bg-card">
      <div className={cn('flex flex-wrap items-center gap-2 p-3', !blank && 'border-b')}>
        {!blank && <><div className="relative w-60"><Search className="absolute top-2.5 left-2.5 size-4 text-mut" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher" aria-label={`Rechercher dans ${name}`} className="pl-8.5" /></div>
        {facets.length > 0 && <Button icon={SlidersHorizontal} aria-expanded={showF} onClick={() => setShowF(!showF)}>Filtres{nf > 0 && ` (${nf})`}</Button>}
        {(showF || nf > 0) && facets.map((x) => <Select key={x.id} aria-label={x.label} className={cn('w-auto max-w-52', f[x.id] && 'border-acc')} empty={x.label} options={x.options} value={f[x.id] ?? ''} onChange={(e) => setF({ ...f, [x.id]: e.target.value })} />)}
        {(q || Object.values(f).some(Boolean)) && <Button variant="ghost" onClick={() => { setQ(''); setF({}) }}>Effacer les filtres</Button>}</>}
        <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}
          {!blank && <><Menu trigger={<MenuTrigger label="Colonnes affichées" icon={Columns3} variant="outline" className="size-9" />} items={t.getAllLeafColumns().map((c) => ({ label: `${c.getIsVisible() ? '✓ ' : '   '}${by.get(c.id)!.label}`, onSelect: () => c.toggleVisibility() }))} />
          {!noExport && <ExportMenu name={name} note={note} get={() => [sheetOf(name, cols, sorted())]} />}</>}
        </div>
      </div>
      {bulk && picked.length > 0 && <div className="flex flex-wrap items-center gap-2 border-b bg-acc-soft px-3 py-2"><span className="num font-medium">{picked.length} sélectionné{picked.length > 1 ? 's' : ''}</span>{bulk(picked, () => setSel({}))}<Button variant="ghost" size="sm" onClick={() => setSel({})}>Désélectionner</Button></div>}
      {data.length === 0 ? (rows.length === 0 && empty ? empty : <div className="px-6 py-10 text-center text-mut">{rows.length === 0 ? 'Aucune donnée enregistrée.' : 'Aucun résultat pour ces filtres.'}</div>) : (
        <div className="overflow-x-auto"><table className="w-full border-collapse text-sm">
          <thead>{t.getHeaderGroups().map((h) => <tr key={h.id} className="border-b bg-bg2 text-xs text-mut">
            {bulk && <th className="w-9 pl-3"><Checkbox label="Tout sélectionner" checked={t.getIsAllRowsSelected()} indeterminate={t.getIsSomeRowsSelected()} onChange={(v) => t.toggleAllRowsSelected(v)} /></th>}
            {h.headers.map((x) => { const c = by.get(x.column.id)!, d = x.column.getIsSorted(); return <th key={x.id} aria-sort={d === 'asc' ? 'ascending' : d === 'desc' ? 'descending' : undefined} style={{ width: c.width }} className={cn('px-3 py-2 text-left font-medium whitespace-nowrap', c.align === 'right' && 'text-right', c.align === 'center' && 'text-center')}>{x.column.getCanSort() ? <button type="button" title="Trier (Maj + clic pour ajouter un critère)" onClick={x.column.getToggleSortingHandler()} className={cn('inline-flex items-center gap-1 hover:text-ink', c.align === 'right' && 'flex-row-reverse')}>{flexRender(x.column.columnDef.header, x.getContext())}{d === 'asc' ? <ArrowUp className="size-3" /> : d === 'desc' ? <ArrowDown className="size-3" /> : null}{d && sorting.length > 1 && <sup>{x.column.getSortIndex() + 1}</sup>}</button> : c.label}</th> })}
          </tr>)}</thead>
          <tbody>{t.getRowModel().rows.map((r) => <tr key={r.id} data-row={r.id} onClick={onRow && (() => { if (!window.getSelection()?.toString()) onRow(r.original) })} className={cn('border-b last:border-0 hover:bg-raise/50', onRow && 'cursor-pointer', r.getIsSelected() && 'bg-acc-soft')}>
            {bulk && <td className="pl-3"><Checkbox label="Sélectionner la ligne" checked={r.getIsSelected()} onChange={(v) => r.toggleSelected(v)} /></td>}
            {r.getVisibleCells().map((x) => { const c = by.get(x.column.id)!; return <td key={x.id} className={cn('px-3 py-2', c.align === 'right' && 'num text-right whitespace-nowrap', c.align === 'center' && 'text-center')}>{c.cell ? c.cell(r.original) : (c.v(r.original) ?? <span className="text-mut">—</span>)}</td> })}
          </tr>)}</tbody>
        </table></div>
      )}
      {!blank && <div className="flex items-center justify-between gap-3 border-t px-4 py-2 text-xs text-mut"><span className="num">{int(data.length)} ligne{data.length > 1 ? 's' : ''}{data.length !== rows.length && ` sur ${int(rows.length)}`}</span>
        {data.length > 25 && <div className="flex items-center gap-1"><Select aria-label="Lignes par page" className="h-7 w-auto text-xs" value={ps} onChange={(e) => t.setPageSize(+e.target.value)} options={[['25', '25 / page'], ['50', '50 / page'], ['100', '100 / page'], ['500', '500 / page']]} /><IconButton label="Page précédente" icon={ChevronLeft} disabled={!t.getCanPreviousPage()} onClick={() => t.previousPage()} /><span className="num">{pageIndex + 1} / {t.getPageCount()}</span><IconButton label="Page suivante" icon={ChevronRight} disabled={!t.getCanNextPage()} onClick={() => t.nextPage()} /></div>}
      </div>}
    </div>
  )
}
/** Petit tableau statique pour les résultats de calcul. */
export function MiniTable({ head, rows, highlight }: { head: ReactNode[]; rows: ReactNode[][]; highlight?: number }) {
  return <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-xs text-mut">{head.map((h, i) => <th key={i} className={cn('px-2 py-1.5 font-medium whitespace-nowrap', i ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i} className={cn('border-b last:border-0', highlight === i && 'bg-acc-soft')}>{r.map((c, j) => <td key={j} className={cn('px-2 py-1.5', j ? 'num text-right whitespace-nowrap' : '')}>{c}</td>)}</tr>)}</tbody></table></div>
}
