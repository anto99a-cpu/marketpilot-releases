import { useMemo, type ReactNode } from 'react'
import { useForm, type FieldValues } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import type { Entity } from '@shared/schema.ts'
import { parseNumber } from '@shared/csv.ts'
import { act, save, useList } from '@/lib/mp.ts'
import { Button, cn, Dialog, Field, Input, Select, Textarea } from './ui.tsx'

export interface F {
  name: string; label: string; type?: 'text' | 'textarea' | 'number' | 'int' | 'date' | 'url' | 'select' | 'bool' | 'tri' | 'product' | 'supplier' | 'order' | 'campaign'
  options?: Record<string, string>; required?: boolean; help?: string; full?: boolean; section?: string; def?: unknown; min?: number; max?: number; suffix?: string
}
const nullable = new Set(['tri', 'product', 'supplier', 'order', 'campaign'])
function schemaOf(fields: F[]) {
  const s: Record<string, z.ZodType> = {}
  for (const f of fields) {
    const req = 'Champ obligatoire'
    if (f.type === 'number' || f.type === 'int') {
      s[f.name] = z.string().transform((v, c) => {
        if (!v.trim()) { if (f.required) c.addIssue({ code: 'custom', message: req }); return null }
        const n = parseNumber(v)
        if (n === null) c.addIssue({ code: 'custom', message: 'Nombre invalide' })
        else if (f.type === 'int' && !Number.isInteger(n)) c.addIssue({ code: 'custom', message: 'Nombre entier attendu' })
        else if (n < (f.min ?? 0)) c.addIssue({ code: 'custom', message: `Minimum ${f.min ?? 0}` })
        else if (f.max !== undefined && n > f.max) c.addIssue({ code: 'custom', message: `Maximum ${f.max}` })
        return n
      })
    } else if (f.type === 'bool') s[f.name] = z.boolean()
    else s[f.name] = z.string().transform((v, c) => {
      const t = v.trim()
      if (!t) { if (f.required) c.addIssue({ code: 'custom', message: req }); return null }
      if (f.type === 'url' && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(t)) c.addIssue({ code: 'custom', message: 'Adresse invalide : commencez par https://' })
      return f.type === 'tri' ? t === 'oui' : t
    })
  }
  return z.object(s)
}
const toForm = (f: F, v: unknown) => f.type === 'bool' ? !!v : v == null ? '' : f.type === 'tri' ? (v ? 'oui' : 'non') : f.type === 'number' || f.type === 'int' ? String(v).replace('.', ',') : f.type === 'date' ? String(v).slice(0, 10) : String(v)

export function EntityForm({ fields, initial, onSubmit, onCancel, children, submit = 'Enregistrer' }: { fields: F[]; initial?: Record<string, unknown>; onSubmit: (v: Record<string, unknown>) => Promise<unknown>; onCancel?: () => void; children?: ReactNode; submit?: string }) {
  const products = useList('products'), suppliers = useList('suppliers'), orders = useList('orders'), campaigns = useList('advertisingCampaigns')
  const schema = useMemo(() => schemaOf(fields), [fields])
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FieldValues>({ resolver: zodResolver(schema as never) as never, defaultValues: Object.fromEntries(fields.map((f) => [f.name, toForm(f, initial?.[f.name] ?? (initial?.id ? null : f.def))])) })
  const refs: Record<string, [string, string][]> = {
    product: products.map((p): [string, string] => [p.id, `${p.ref} · ${p.name}`]).sort((a, b) => a[1].localeCompare(b[1])), supplier: suppliers.map((s): [string, string] => [s.id, s.name]).sort((a, b) => a[1].localeCompare(b[1])),
    order: orders.map((o) => [o.id, `${o.number} (${o.marketplace})`]), campaign: campaigns.map((c) => [c.id, c.name])
  }
  const sections = [...new Set(fields.map((f) => f.section ?? ''))]
  return (
    <form className="flex flex-col gap-5" noValidate onSubmit={(e) => { e.stopPropagation(); void handleSubmit(async (v) => { await onSubmit(v) })(e) }}>
      {sections.map((sec) => <fieldset key={sec} className="grid grid-cols-2 gap-3 lg:grid-cols-3">{sec && <legend className="mb-2 text-sm font-semibold">{sec}</legend>}
        {fields.filter((f) => (f.section ?? '') === sec).map((f) => {
          const err = errors[f.name]?.message as string | undefined, id = `f-${f.name}`, a = { id, 'aria-invalid': !!err, ...register(f.name) }
          if (f.type === 'bool') return <label key={f.name} className={cn('flex items-center gap-2 self-end pb-1.5 text-sm', f.full && 'col-span-full')}><input type="checkbox" {...a} className="size-4 accent-acc-strong" />{f.label}</label>
          return <Field key={f.name} htmlFor={id} label={<>{f.label}{f.suffix && ` (${f.suffix})`}{f.required && <span className="text-neg-ink"> *</span>}</>} help={f.help} error={err} className={cn((f.full || f.type === 'textarea') && 'col-span-full')}>
            {f.type === 'textarea' ? <Textarea {...a} /> : f.type === 'select' ? <Select {...a} options={f.options ?? {}} {...(f.required ? {} : { empty: 'Non renseigné' })} />
              : f.type === 'tri' ? <Select {...a} empty="Inconnu" options={{ oui: 'Oui', non: 'Non' }} /> : nullable.has(f.type ?? '') ? <Select {...a} empty="Aucun" options={refs[f.type!] ?? []} />
                : <Input {...a} type={f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'number' || f.type === 'int' ? 'decimal' : undefined} />}
          </Field>
        })}
      </fieldset>)}
      {children}
      <div className="flex justify-end gap-2">{onCancel && <Button onClick={onCancel}>Annuler</Button>}<Button type="submit" variant="primary" busy={isSubmitting}>{submit}</Button></div>
    </form>
  )
}
/** Création ou modification d'un enregistrement dans une boîte de dialogue. */
export function EntityDialog({ entity, fields, row, onClose, title, fixed, onSaved, size = 'lg' }: { entity: Entity; fields: F[]; row: Record<string, unknown> | null; onClose: () => void; title: string; fixed?: Record<string, unknown>; onSaved?: (r: Record<string, unknown>) => void; size?: 'md' | 'lg' | 'xl' }) {
  return <Dialog open={!!row} onClose={onClose} title={title} size={size}>{row && <EntityForm key={String(row.id ?? 'new')} fields={fields} initial={row} onCancel={onClose} onSubmit={async (v) => { const r = await act(() => save(entity, { ...clean(v, fields), ...fixed, ...(row.id ? { id: row.id } : {}) }), 'Enregistré'); if (r) { onSaved?.(r); onClose() } }} />}</Dialog>
}
/** Les colonnes non nullables avec valeur par défaut ne reçoivent pas de null. */
export const clean = (v: Record<string, unknown>, fields: F[]) => Object.fromEntries(Object.entries(v).filter(([k, x]) => !(x === null && fields.find((f) => f.name === k)?.def !== undefined)))
