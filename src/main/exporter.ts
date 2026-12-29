import ExcelJS from 'exceljs'
import Papa from 'papaparse'
import { safeCell } from '../shared/csv.ts'
import type { Sheet } from '../shared/api.ts'

export const toCsv = (s: Sheet) => '\ufeff' + Papa.unparse({ fields: s.columns.map((c) => c.label), data: s.rows.map((r) => s.columns.map((c) => { const v = safeCell(r[c.key]); return typeof v === 'number' ? String(v).replace('.', ',') : v })) }, { delimiter: ';' })
export async function toXlsx(sheets: Sheet[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'MarketPilot'
  const used = new Set<string>()
  for (const s of sheets) {
    let n = s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || 'Feuille'
    while (used.has(n)) n += '_'
    used.add(n)
    const ws = wb.addWorksheet(n, { views: [{ state: 'frozen', ySplit: 1 }] })
    ws.columns = s.columns.map((c) => ({ header: c.label, key: c.key, width: Math.min(50, Math.max(c.label.length + 2, ...s.rows.slice(0, 200).map((r) => String(r[c.key] ?? '').length + 1))) }))
    for (const r of s.rows) ws.addRow(Object.fromEntries(s.columns.map((c) => { const v = r[c.key]; return [c.key, typeof v === 'number' ? Math.round(v * 10000) / 10000 : typeof v === 'boolean' ? (v ? 'Oui' : 'Non') : v] })))
    ws.getRow(1).font = { bold: true }
    if (s.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: s.columns.length } }
  }
  return Buffer.from(await wb.xlsx.writeBuffer())
}
const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const toHtml = (title: string, sheets: Sheet[], note = '') => `<!doctype html><html lang="fr"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>
body{font:9pt "Segoe UI",Arial,sans-serif;color:#111827}h1{font-size:16pt;margin:0}h2{font-size:11pt;margin:18px 0 6px}p{color:#4b5563;margin:4px 0 12px}
table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #d1d5db;padding:4px 6px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f3f4f6}td.n{text-align:right;white-space:nowrap}thead{display:table-header-group}tr{break-inside:avoid}</style>
<h1>${esc(title)}</h1><p>MarketPilot, ${new Date().toLocaleString('fr-BE')}${note ? `<br>${esc(note)}` : ''}</p>${sheets.map((s) => `<h2>${esc(s.name)}</h2><table><thead><tr>${s.columns.map((c) => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${s.rows.map((r) => `<tr>${s.columns.map((c) => { const v = r[c.key]; return typeof v === 'number' ? `<td class="n">${v.toLocaleString('fr-BE', { maximumFractionDigits: 2 })}</td>` : `<td>${esc(typeof v === 'boolean' ? (v ? 'Oui' : 'Non') : v)}</td>` }).join('')}</tr>`).join('')}</tbody></table>`).join('')}</html>`
