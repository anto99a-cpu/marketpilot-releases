import { forwardRef, useEffect, useId, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react'
import { Dialog as D, DropdownMenu as M, Tabs as T, Tooltip as TT, Switch as S, Slider as SL } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { AlertTriangle, Check, ChevronDown, CircleAlert, ExternalLink, Info, Loader2, X, type LucideIcon } from 'lucide-react'
import { parseNumber } from '@shared/csv.ts'
import { open as openUrl } from '@/lib/mp.ts'

export const cn = (...c: ClassValue[]) => twMerge(clsx(c))

const btn = cva('inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition duration-100 active:scale-[0.97] disabled:opacity-45 disabled:cursor-not-allowed [&_svg]:size-4 [&_svg]:shrink-0', {
  variants: {
    variant: {
      primary: 'bg-acc-strong text-white hover:bg-acc', outline: 'border border-line2 bg-card text-ink hover:bg-raise', ghost: 'text-mut hover:bg-raise hover:text-ink',
      danger: 'border border-neg/40 text-neg-ink hover:bg-neg/10', soft: 'bg-acc-soft text-acc-ink hover:bg-acc/25'
    },
    size: { lg: 'h-11 px-5 text-base', md: 'h-9 px-3.5 text-sm', sm: 'h-8 px-2.5 text-xs', icon: 'size-8' }
  }, defaultVariants: { variant: 'outline', size: 'md' }
})
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof btn> & { icon?: LucideIcon; busy?: boolean }
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant, size, icon: I, busy, className, children, disabled, onClick, ...p }, ref) {
  const [run, setRun] = useState(false)
  const b = busy || run
  return (
    <button ref={ref} type="button" className={cn(btn({ variant, size }), className)} disabled={disabled || b} {...p}
      onClick={onClick && ((e) => { const r = onClick(e) as unknown; if (r instanceof Promise) { setRun(true); void r.finally(() => setRun(false)) } })}>
      {b ? <Loader2 className="animate-spin" /> : I ? <I /> : null}{children}
    </button>
  )
})
export const IconButton = forwardRef<HTMLButtonElement, BtnProps & { label: string }>(function IconButton({ label, ...p }, ref) {
  return <Tip text={label}><Button ref={ref} variant="ghost" size="icon" aria-label={label} {...p} /></Tip>
})
export const Tip = ({ text, children }: { text: ReactNode; children: ReactNode }) => (
  <TT.Root><TT.Trigger asChild>{children}</TT.Trigger><TT.Portal><TT.Content sideOffset={5} collisionPadding={8} className="z-60 max-w-72 rounded-md border border-line2 bg-raise px-2 py-1 text-xs text-ink shadow-lg">{text}</TT.Content></TT.Portal></TT.Root>
)

const field = 'w-full rounded-xl border border-line2 bg-bg px-2.5 text-sm text-ink outline-none focus:border-acc focus:ring-2 focus:ring-acc/25 disabled:opacity-50 aria-invalid:border-neg'
export const Input = forwardRef<HTMLInputElement, ComponentProps<'input'>>(function Input({ className, ...p }, ref) { return <input ref={ref} className={cn(field, 'h-9', className)} {...p} /> })
export const Textarea = forwardRef<HTMLTextAreaElement, ComponentProps<'textarea'>>(function Textarea({ className, ...p }, ref) { return <textarea ref={ref} className={cn(field, 'min-h-20 py-1.5 leading-relaxed', className)} {...p} /> })
export const Select = forwardRef<HTMLSelectElement, ComponentProps<'select'> & { options: Record<string, string> | [string, string][]; empty?: string }>(function Select({ options, empty, className, ...p }, ref) {
  return <select ref={ref} className={cn(field, 'h-9 pr-7', className)} {...p}>{empty !== undefined && <option value="">{empty}</option>}{(Array.isArray(options) ? options : Object.entries(options)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
})
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <S.Root checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} className="relative h-5 w-9 shrink-0 rounded-full bg-line2 transition-colors data-[state=checked]:bg-acc-strong disabled:opacity-50"><S.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-4.5" /></S.Root>
}
export function Checkbox({ checked, onChange, label, indeterminate }: { checked: boolean; onChange: (v: boolean) => void; label: string; indeterminate?: boolean }) {
  return <input type="checkbox" aria-label={label} checked={checked} ref={(e) => { if (e) e.indeterminate = !!indeterminate }} onChange={(e) => onChange(e.target.checked)} onClick={(e) => e.stopPropagation()} className="size-4 shrink-0 cursor-pointer accent-acc-strong" />
}
/** Saisie numérique acceptant virgule et point. */
export function Num({ value, onChange, suffix, id, min = 0, max, className, label }: { value: number | null; onChange: (v: number) => void; suffix?: string; id?: string; min?: number; max?: number; className?: string; label?: string }) {
  const f = (v: number | null) => (v == null ? '' : String(Math.round(v * 10000) / 10000).replace('.', ','))
  const [t, setT] = useState(f(value))
  useEffect(() => { if (parseNumber(t) !== value && !(t === '' && value === 0)) setT(f(value)) }, [value])
  const n = parseNumber(t)
  const bad = t !== '' && (n === null || n < min || (max !== undefined && n > max))
  return (
    <div className={cn('relative', className)}>
      <Input id={id} aria-label={label} inputMode="decimal" value={t} aria-invalid={bad} className={cn('num text-right', suffix && 'pr-9')} onChange={(e) => { setT(e.target.value); const x = e.target.value.trim() === '' ? Math.max(0, min) : parseNumber(e.target.value); if (x !== null && x >= min && (max === undefined || x <= max)) onChange(x) }} onBlur={() => { if (bad || t === '') setT(f(value)) }} />
      {suffix && <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-mut">{suffix}</span>}
    </div>
  )
}
export function Field({ label, help, error, children, className, htmlFor }: { label: ReactNode; help?: ReactNode; error?: string | undefined; children: ReactNode; className?: string; htmlFor?: string }) {
  return <div className={cn('flex min-w-0 flex-col gap-1', className)}><label htmlFor={htmlFor} className="text-xs font-medium text-mut">{label}</label>{children}{error ? <span className="text-xs text-neg-ink">{error}</span> : help ? <span className="text-xs text-mut">{help}</span> : null}</div>
}
export function NumField({ label, help, ...p }: { label: string; help?: string } & Omit<ComponentProps<typeof Num>, 'label'>) { const id = useId(); return <Field label={label} help={help} htmlFor={id}><Num id={id} {...p} /></Field> }
export function Slider({ value, onChange, min = 0, max, step = 1, label }: { value: number; onChange: (v: number) => void; min?: number; max: number; step?: number; label: string }) {
  return <SL.Root value={[value]} onValueChange={(v) => onChange(v[0]!)} min={min} max={max} step={step} className="relative flex h-5 w-full touch-none items-center"><SL.Track className="relative h-1.5 grow rounded-full bg-line2"><SL.Range className="absolute h-full rounded-full bg-acc" /></SL.Track><SL.Thumb aria-label={label} className="block size-4 rounded-full border-2 border-acc bg-white" /></SL.Root>
}

export function Card({ title, actions, children, className, pad = true, sub }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cn('min-w-0 rounded-2xl border bg-card', className)}>
      {(title || actions) && <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 px-5 pt-4"><div className="min-w-0"><h2 className="text-lg leading-tight font-semibold">{title}</h2>{sub && <p className="text-xs text-mut">{sub}</p>}</div><div className="flex flex-wrap items-center gap-1.5">{actions}</div></header>}
      <div className={pad ? (title || actions ? 'p-5 pt-3' : 'p-5') : title || actions ? 'mt-3 border-t' : ''}>{children}</div>
    </section>
  )
}
const tones = { neutral: 'bg-raise text-mut', acc: 'bg-acc-soft text-acc-ink', pos: 'bg-pos/12 text-pos-ink', warn: 'bg-warn/12 text-warn-ink', neg: 'bg-neg/12 text-neg-ink' }
export type Tone = keyof typeof tones
export const Badge = ({ tone = 'neutral', children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) => <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>{dot && <span className="size-1.5 rounded-full bg-current" />}{children}</span>
const noticeIcon = { neutral: Info, acc: Info, pos: Check, warn: AlertTriangle, neg: CircleAlert }
export function Notice({ tone = 'neutral', children, title, className, action }: { tone?: Tone; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode }) {
  const I = noticeIcon[tone]
  return <div role={tone === 'neg' ? 'alert' : undefined} className={cn('flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm', { neutral: 'bg-bg2', acc: 'border-acc/30 bg-acc-soft', pos: 'border-pos/30 bg-pos/8', warn: 'border-warn/30 bg-warn/8', neg: 'border-neg/35 bg-neg/8' }[tone], className)}><I className={cn('mt-0.5 size-4 shrink-0', { neutral: 'text-mut', acc: 'text-acc-ink', pos: 'text-pos-ink', warn: 'text-warn-ink', neg: 'text-neg-ink' }[tone])} /><div className="min-w-0 flex-1 select">{title && <div className="font-medium">{title}</div>}{children && <div className={title ? 'text-mut' : ''}>{children}</div>}</div>{action}</div>
}
export function Stat({ label, value, sub, tone, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'pos' | 'neg' | 'warn' | undefined; className?: string }) {
  return <div className={cn('min-w-0 rounded-2xl border bg-card px-4 py-3.5', className)}><div className="truncate text-xs text-mut">{label}</div><div className={cn('num mt-0.5 truncate font-title text-2xl font-semibold select', tone === 'pos' && 'text-pos-ink', tone === 'neg' && 'text-neg-ink', tone === 'warn' && 'text-warn-ink')}>{value}</div>{sub && <div className="mt-0.5 text-xs text-mut">{sub}</div>}</div>
}
export const Stats = ({ children, min = 160 }: { children: ReactNode; min?: number }) => <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))` }}>{children}</div>
/** `known` retire les lignes sans valeur et dit combien il en manque. */
export function KV({ rows: every, className, known }: { rows: [ReactNode, ReactNode, ('strong' | 'sub')?][]; className?: string; known?: boolean }) {
  const rows = known ? every.filter(([, v]) => v !== '—' && v !== 'Inconnu') : every, miss = every.length - rows.length
  return <><dl className={cn('flex flex-col', className)}>{rows.map(([k, v, t], i) => <div key={i} className={cn('flex items-baseline justify-between gap-4 border-b py-1.5 last:border-0', t === 'strong' && 'font-semibold')}><dt className={cn(t !== 'strong' && 'text-mut', t === 'sub' && 'pl-3')}>{k}</dt><dd className="num text-right">{v}</dd></div>)}</dl>{miss > 0 && <p className={cn('text-xs text-mut', rows.length > 0 && 'mt-3')}>{miss} information{miss > 1 ? 's' : ''} à compléter</p>}</>
}
export function Empty({ icon: I, title, children, action }: { icon?: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">{I && <span className="tint mb-2 flex size-16 items-center justify-center rounded-3xl"><I className="size-8" strokeWidth={1.75} /></span>}<div className="font-title text-lg font-semibold">{title}</div>{children && <p className="max-w-md text-mut">{children}</p>}{action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}</div>
}
export function Page({ title, desc, actions, children }: { title: ReactNode; desc?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[2600px] flex-col gap-5 p-6"><header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3"><div className="min-w-0"><h1 className="text-3xl font-bold">{title}</h1>{desc && <p className="mt-1 max-w-[80ch] text-mut">{desc}</p>}</div><div className="flex flex-wrap items-center gap-2">{actions}</div></header>{children}</div>
}
export const Grid = ({ min = 420, children, className }: { min?: number; children: ReactNode; className?: string }) => <div className={cn('grid items-start gap-4', className)} style={{ gridTemplateColumns: `repeat(auto-fit, minmax(min(${min}px, 100%), 1fr))` }}>{children}</div>
export const Link = ({ url, children, className }: { url: string; children?: ReactNode; className?: string }) => <button type="button" title={url} onClick={() => openUrl(url)} className={cn('inline-flex max-w-full items-center gap-1 text-left text-acc-ink hover:underline', className)}><span className="truncate">{children ?? url}</span><ExternalLink className="size-3 shrink-0" /></button>
export const Bar = ({ value, max = 100, tone = 'acc', label }: { value: number; max?: number; tone?: 'acc' | 'pos' | 'warn' | 'neg'; label: string }) => <div role="progressbar" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemax={max} className="h-2 w-full overflow-hidden rounded-full bg-line"><div className={{ acc: 'bg-acc', pos: 'bg-pos', warn: 'bg-warn', neg: 'bg-neg' }[tone] + ' h-full rounded-full'} style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} /></div>

/** Bloc replié : garde les réglages rares à portée sans encombrer. */
export const Fold = ({ title, children, open, className }: { title: ReactNode; children: ReactNode; open?: boolean; className?: string }) => <details open={open || undefined} className={cn('group/f rounded-2xl border bg-card', className)}><summary className="flex list-none items-center justify-between gap-3 rounded-2xl px-5 py-3.5 font-semibold hover:bg-raise/60"><span>{title}</span><ChevronDown className="size-4 text-mut transition-transform group-open/f:rotate-180" /></summary><div className="px-5 pt-1 pb-5">{children}</div></details>

export function Tabs({ tabs, value, onChange, children }: { tabs: [string, ReactNode][]; value: string; onChange: (v: string) => void; children?: ReactNode }) {
  return <T.Root value={value} onValueChange={onChange} className="flex min-w-0 flex-col gap-4"><T.List className="flex gap-1 overflow-x-auto overflow-y-hidden">{tabs.map(([k, l]) => <T.Trigger key={k} value={k} className="rounded-full px-3.5 py-1.5 font-medium whitespace-nowrap text-mut hover:bg-raise hover:text-ink data-[state=active]:bg-raise data-[state=active]:text-ink">{l}</T.Trigger>)}</T.List>{children}</T.Root>
}
export function Segmented<V extends string>({ options, value, onChange, label }: { options: [V, string][]; value: V; onChange: (v: V) => void; label: string }) {
  return <div role="radiogroup" aria-label={label} className="inline-flex w-fit rounded-xl border border-line2 bg-bg p-1">{options.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={k === value} onClick={() => onChange(k)} className={cn('rounded-lg px-3 py-1 text-xs font-medium whitespace-nowrap text-mut hover:text-ink', k === value && 'bg-raise text-ink')}>{l}</button>)}</div>
}
export function Dialog({ open, onClose, title, desc, children, footer, size = 'md' }: { open: boolean; onClose: () => void; title: string; desc?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onClose() }}><D.Portal><D.Overlay className="fixed inset-0 z-40 bg-black/55" />
      <D.Content {...(desc ? {} : { 'aria-describedby': undefined })} onInteractOutside={(e) => e.preventDefault()} className={cn('fixed top-1/2 left-1/2 z-50 flex max-h-[88vh] w-[calc(100vw-3rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-3xl border border-line2 bg-card shadow-2xl', { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' }[size])}>
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-2"><div><D.Title className="font-title text-xl font-semibold">{title}</D.Title>{desc && <D.Description className="mt-0.5 text-mut">{desc}</D.Description>}</div><D.Close asChild><IconButton label="Fermer" icon={X} /></D.Close></div>
        {children && <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-6">{children}</div>}
        {footer && <div className="flex flex-wrap justify-end gap-2 px-6 pb-5">{footer}</div>}
      </D.Content></D.Portal></D.Root>
  )
}
export function Menu({ trigger, items }: { trigger: ReactNode; items: ({ label: string; icon?: LucideIcon; onSelect: () => void; danger?: boolean; disabled?: boolean } | 'sep')[] }) {
  return <M.Root><M.Trigger asChild>{trigger}</M.Trigger><M.Portal><M.Content align="end" sideOffset={4} collisionPadding={8} onClick={(e) => e.stopPropagation()} className="z-50 max-h-96 min-w-44 overflow-y-auto rounded-2xl border border-line2 bg-card p-1.5 shadow-xl">{items.map((it, i) => it === 'sep' ? <M.Separator key={i} className="my-1 h-px bg-line" /> : <M.Item key={i} disabled={!!it.disabled} onSelect={it.onSelect} className={cn('flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-sm outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-raise [&_svg]:size-3.5', it.danger && 'text-neg-ink')}>{it.icon && <it.icon />}{it.label}</M.Item>)}</M.Content></M.Portal></M.Root>
}

/** Confirmation explicite, en promesse. */
let ask: ((o: ConfirmOpts | null) => void) | null = null
export interface ConfirmOpts { title: string; body?: ReactNode; ok?: string; danger?: boolean; resolve?: (v: boolean) => void }
export const confirm = (o: ConfirmOpts) => new Promise<boolean>((resolve) => { if (ask) ask({ ...o, resolve }); else resolve(false) })
export function ConfirmHost() {
  const [o, setO] = useState<ConfirmOpts | null>(null)
  useEffect(() => { ask = setO; return () => { ask = null } }, [])
  const end = (v: boolean) => { o?.resolve?.(v); setO(null) }
  return <Dialog open={!!o} onClose={() => end(false)} title={o?.title ?? ''} size="sm" footer={<><Button onClick={() => end(false)}>Annuler</Button><Button variant={o?.danger ? 'danger' : 'primary'} onClick={() => end(true)}>{o?.ok ?? 'Confirmer'}</Button></>}>{o?.body && <div className="text-mut select">{o.body}</div>}</Dialog>
}
export const TooltipProvider = TT.Provider
/** Déclencheur de menu : bouton simple, sans infobulle imbriquée. */
export const MenuTrigger = forwardRef<HTMLButtonElement, BtnProps & { label: string }>(function MenuTrigger({ label, ...p }, ref) { return <Button ref={ref} variant="ghost" size="icon" aria-label={label} title={label} {...p} /> })
