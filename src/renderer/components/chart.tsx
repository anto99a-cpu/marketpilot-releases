import { useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Table2, ChartNoAxesColumn } from 'lucide-react'
import { Badge, Card, IconButton } from './ui.tsx'
import { MiniTable } from './table.tsx'

export interface Series { key: string; label: string; color?: 1 | 2 | 3 | 4 | 5; dashed?: boolean }
type Datum = Record<string, number | string | null>
const col = (s: Series, i: number) => `var(--c${s.color ?? i + 1})`
function Tt({ active, payload, label, series, fmt }: { active?: boolean; payload?: { payload: Datum }[]; label?: string | number; series: Series[]; fmt: (v: number) => string }) {
  const d = payload?.[0]?.payload
  if (!active || !d) return null
  return <div className="rounded-md border border-line2 bg-raise px-2.5 py-1.5 text-xs shadow-lg"><div className="mb-0.5 font-medium">{String(d.full ?? label)}</div>{series.map((s, i) => d[s.key] != null && <div key={s.key} className="flex items-center gap-2"><span className="h-0.5 w-3" style={{ background: col(s, i) }} /><span className="text-mut">{s.label}</span><span className="num ml-auto pl-3">{fmt(Number(d[s.key]))}</span></div>)}</div>
}
/** Graphique avec légende, infobulle, bascule en tableau et distinction réel / projection. */
export function Chart({ title, data, series, kind = 'line', fmt, nature, empty, height = 220, horizontal, zero, actions, stacked, xLabel = 'Période', sub }: {
  title: string; sub?: ReactNode; data: Datum[]; series: Series[]; kind?: 'line' | 'bar'; fmt: (v: number) => string; nature?: 'reel' | 'releve' | 'projection'; empty?: ReactNode; height?: number; horizontal?: boolean; zero?: boolean; actions?: ReactNode; stacked?: boolean; xLabel?: string
}) {
  const [table, setTable] = useState(false)
  const axis = { tick: { fill: 'var(--mut)', fontSize: 11 }, tickLine: false, axisLine: false } as const
  const short = (v: number) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)} M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(1)} k` : new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 }).format(v))
  const tip = <Tooltip cursor={kind === 'bar' ? { fill: 'var(--raise)', opacity: 0.5 } : { stroke: 'var(--line2)' }} isAnimationActive={false} content={<Tt series={series} fmt={fmt} />} />
  const ref = zero ? <ReferenceLine {...(horizontal ? { x: 0 } : { y: 0 })} stroke="var(--line2)" /> : null
  return (
    <Card title={title} sub={sub} actions={<>{actions}{nature && <Badge tone={{ reel: 'pos', releve: 'neutral', projection: 'acc' }[nature] as 'pos'}>{{ reel: 'Données réelles', releve: 'Prix relevés', projection: 'Projection' }[nature]}</Badge>}{data.length > 0 && !empty && <IconButton label={table ? 'Voir le graphique' : 'Voir le tableau'} icon={table ? ChartNoAxesColumn : Table2} onClick={() => setTable(!table)} />}</>}>
      {empty && data.length === 0 ? <div className="flex items-center justify-center px-6 text-center text-mut" style={{ height }}>{empty}</div> : table ? <div className="overflow-y-auto" style={{ maxHeight: height + 28 }}><MiniTable head={[xLabel, ...series.map((s) => s.label)]} rows={data.map((d) => [String(d.full ?? d.x), ...series.map((s) => (d[s.key] == null ? '—' : fmt(Number(d[s.key]))))])} /></div> : <>
        {series.length > 1 && <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mut">{series.map((s, i) => <span key={s.key} className="flex items-center gap-1.5"><span className={kind === 'bar' ? 'size-2.5 rounded-sm' : 'h-0.5 w-4'} style={s.dashed ? { borderTop: `2px dashed ${col(s, i)}`, height: 0 } : { background: col(s, i) }} />{s.label}</span>)}</div>}
        <div style={{ height }}><ResponsiveContainer width="100%" height="100%">
          {kind === 'line' ? <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="x" {...axis} minTickGap={28} /><YAxis {...axis} width={52} tickFormatter={short} />{ref}{tip}{series.map((s, i) => <Line key={s.key} dataKey={s.key} stroke={col(s, i)} strokeWidth={2} dot={data.length === 1 ? { r: 4 } : false} activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }} isAnimationActive={false} type="linear" {...(s.dashed ? { strokeDasharray: '5 4' } : {})} />)}</LineChart>
            : horizontal ? <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }} barCategoryGap="28%"><CartesianGrid horizontal={false} stroke="var(--line)" /><XAxis type="number" {...axis} tickFormatter={short} /><YAxis type="category" dataKey="x" {...axis} width={150} interval={0} />{ref}{tip}{series.map((s, i) => <Bar key={s.key} dataKey={s.key} fill={col(s, i)} maxBarSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false} />)}</BarChart>
              : <BarChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%" barGap={2}><CartesianGrid vertical={false} stroke="var(--line)" /><XAxis dataKey="x" {...axis} minTickGap={8} /><YAxis {...axis} width={52} tickFormatter={short} allowDecimals={fmt(1.5) !== fmt(2)} />{ref}{tip}{series.map((s, i) => <Bar key={s.key} dataKey={s.key} fill={col(s, i)} maxBarSize={28} {...(stacked ? { stackId: 'a', stroke: 'var(--card)', strokeWidth: 1 } : {})} radius={stacked && i < series.length - 1 ? 0 : [4, 4, 0, 0]} isAnimationActive={false}>{series.length === 1 && data.map((d, k) => <Cell key={k} fillOpacity={d.dim ? 0.45 : 1} />)}</Bar>)}</BarChart>}
        </ResponsiveContainer></div></>}
    </Card>
  )
}
