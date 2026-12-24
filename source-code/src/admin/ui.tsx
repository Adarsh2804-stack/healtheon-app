/* Small UI kit for the admin modules — built on the same Workspace look
   (glass surfaces, Manrope labels, Material Symbols icons, mint/teal palette). */
import { createPortal } from 'react-dom'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { cn } from '../utils/cn'
import { TEAMMATE_COLORS } from './data'

export function Icon({ name, fill, className, style }: { name: string; fill?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <span className={cn('material-symbols-outlined', fill && 'ms-fill', className)} style={style} aria-hidden="true">
      {name}
    </span>
  )
}

/** Page wrapper: ambient background + intro line + right-aligned actions. */
export function Page({ intro, actions, children, flow }: { intro?: ReactNode; actions?: ReactNode; children: ReactNode; flow?: boolean }) {
  return (
    <div className={flow ? 'relative' : 'relative min-h-full lg:h-full'}>
      {/* flow: record previews, where cards keep their natural height and the page scrolls (no scroll inside scroll).
          Otherwise, under 1024px nothing is squeezed to fit the screen: panels keep their size and the page scrolls */}
      <div className={flow ? 'screen-enter flex flex-col gap-4 pb-4' : 'screen-enter flex min-h-full flex-col gap-3 lg:h-full lg:min-h-0'}>
        {(intro || actions) && (
          <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
            {intro && <p className="text-[13px] text-slate-500 max-w-2xl">{intro}</p>}
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        )}
        {children}
      </div>
    </div>
  )
}

export function Panel({
  title, icon, right, children, className, bodyClass, iconColor,
}: { title?: ReactNode; icon?: string; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; iconColor?: string }) {
  return (
    <section className={cn('glass rounded-xl flex flex-col min-w-0', className)}>
      {(title || right) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
          <div className="flex items-center gap-2 min-w-0">
            {icon && <Icon name={icon} className="text-[18px]" style={{ color: iconColor ?? 'hsl(var(--primary))' }} />}
            <h3 className="text-[14px] font-semibold text-slate-900 truncate">{title}</h3>
          </div>
          {right}
        </header>
      )}
      <div className={cn('px-5 pb-5 pt-2 min-w-0', !title && !right && 'pt-5', bodyClass)}>{children}</div>
    </section>
  )
}

export function SecLabel({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('font-manrope text-[10px] font-bold uppercase tracking-[0.14em] text-secondary', className)}>{children}</p>
}

export type Tone = 'good' | 'warn' | 'bad' | 'info' | 'neutral' | 'teal' | 'violet'

const TONES: Record<Tone, string> = {
  good: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  warn: 'bg-amber-50 text-amber-700 border-amber-200/80',
  bad: 'bg-red-50 text-red-700 border-red-200/80',
  info: 'bg-[#eef0fd] text-[#2a37b0] border-[#dfe3fb]',
  neutral: 'bg-slate-100/80 text-slate-600 border-slate-200/80',
  teal: 'bg-[#eef0fd] text-[#2a37b0] border-[#dfe3fb]',
  violet: 'bg-violet-50 text-violet-700 border-violet-200/80',
}
const DOTS: Record<Tone, string> = {
  good: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-red-500', info: 'bg-blue-500', neutral: 'bg-slate-400', teal: 'bg-primary', violet: 'bg-violet-500',
}

export function Pill({ tone = 'neutral', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold', TONES[tone], className)}>
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', DOTS[tone])} />}
      {children}
    </span>
  )
}

const GRADS = ['from-[#dfe3fb] to-[#c7ceea]', 'from-[#dae8c3] to-[#dfe3fb]', 'from-[#dbe2fe] to-[#e9d5ff]', 'from-[#ffd9e6] to-[#f6d8a8]', 'from-[#c7ceea] to-[#dbe2fe]']

export function initialsOf(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase()
}

export function Avatar({ name, size = 'w-8 h-8', className }: { name: string; size?: string; className?: string }) {
  const tm = TEAMMATE_COLORS[name]
  if (tm) {
    return (
      <span className={cn('shrink-0 rounded-xl grid place-items-center text-white font-manrope text-[9px] font-extrabold tracking-tight', size, className)} style={{ background: tm }}>
        {name.slice(0, 2)}
      </span>
    )
  }
  const g = GRADS[name.length % GRADS.length]
  return (
    <span className={cn('shrink-0 rounded-full bg-gradient-to-br grid place-items-center text-[#1f2a8a] font-manrope text-[11px] font-extrabold ring-2 ring-white', g, size, className)}>
      {initialsOf(name)}
    </span>
  )
}

/** Teammate name rendered in its accent, people in slate. */
export function Actor({ name }: { name: string }) {
  const tm = TEAMMATE_COLORS[name]
  return tm ? (
    <span className="font-manrope text-[11px] font-extrabold tracking-tight" style={{ color: tm }}>{name}</span>
  ) : (
    <span className="text-[12px] font-semibold text-slate-700">{name}</span>
  )
}

export function Btn({
  children, onClick, variant = 'primary', icon, type = 'button', className, disabled, title, size = 'md',
}: {
  children?: ReactNode; onClick?: () => void; variant?: 'primary' | 'ghost' | 'soft' | 'danger'; icon?: string
  type?: 'button' | 'submit'; className?: string; disabled?: boolean; title?: string
  /** `sm` for buttons inside table rows. */
  size?: 'sm' | 'md'
}) {
  const v = {
    primary: 'bg-gradient-to-br from-primary to-primary-dark text-white hover:brightness-110 shadow-[0_8px_20px_-10px_hsl(var(--primary)/0.7)]',
    soft: 'bg-accent text-primary-dark hover:bg-[#dfe3fb]',
    ghost: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 shadow-sm',
    danger: 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100',
  }[variant]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        size === 'sm' ? 'rounded-lg px-2.5 py-1 text-[12px]' : 'rounded-lg px-3 py-1.5 text-[12.5px]',
        v, className,
      )}
    >
      {icon && <Icon name={icon} className={size === 'sm' ? 'text-[15px]' : 'text-[17px]'} />}
      {children}
    </button>
  )
}

export function SearchField({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return (
    <label className={cn('relative flex items-center', className)}>
      <Icon name="search" className="absolute left-2.5 text-[18px] text-slate-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-[13px] text-slate-800 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
      />
    </label>
  )
}

/** Searchable select: type to filter, click or Enter to pick. */
export function Combobox({
  value, options, onChange, placeholder = 'Select…', className, allLabel, id,
}: { value: string; options: string[]; onChange: (v: string) => void; placeholder?: string; className?: string; allLabel?: string; id?: string }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const listId = useId()
  const all = useMemo(() => (allLabel ? [allLabel, ...options] : options), [options, allLabel])
  const filtered = useMemo(() => all.filter((o) => o.toLowerCase().includes(q.toLowerCase())), [all, q])

  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  function pick(v: string) {
    onChange(allLabel && v === allLabel ? '' : v)
    setOpen(false)
    setQ('')
  }

  const shown = value || allLabel || ''
  return (
    <div ref={ref} className={cn('relative', className)}>
      <div className="relative">
        <input
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          value={open ? q : shown}
          placeholder={open ? (shown || placeholder) : placeholder}
          onFocus={() => { setOpen(true); setQ(''); setHi(0) }}
          onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, filtered.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
            else if (e.key === 'Enter') { e.preventDefault(); if (filtered[hi]) pick(filtered[hi]) }
            else if (e.key === 'Escape') setOpen(false)
          }}
          className="w-full rounded-xl border border-slate-200 bg-white pl-3 pr-8 py-1.5 text-[13px] text-slate-800 placeholder:text-slate-500 shadow-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
        />
        <Icon name="unfold_more" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[18px] text-slate-400" />
      </div>
      {open && (
        <ul id={listId} role="listbox" className="absolute z-40 mt-1 max-h-60 w-full min-w-[180px] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
          {filtered.length === 0 && <li className="px-3 py-2 text-[12.5px] text-slate-400">No matches</li>}
          {filtered.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={o === shown}
              onMouseDown={(e) => { e.preventDefault(); pick(o) }}
              onMouseEnter={() => setHi(i)}
              className={cn('flex cursor-pointer items-center justify-between px-3 py-1.5 text-[13px]', i === hi ? 'bg-[#dfe3fb]/40 text-[#1f2a8a]' : 'text-slate-700')}
            >
              {o}
              {o === shown && <Icon name="check" className="text-[16px] text-primary" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Field({ label, children, hint, htmlFor }: { label: string; children: ReactNode; hint?: string; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="font-manrope text-[11px] font-bold text-slate-600">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-secondary">{hint}</p>}
    </div>
  )
}

export const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-ring/40'

/** On/off switch. Knob is pinned to the left edge and slides right when on. */
export function Toggle({ checked, onChange, label, id, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string; disabled?: boolean }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-primary shadow-[inset_0_1px_2px_rgba(0,0,0,0.15)]' : 'bg-slate-200 shadow-[inset_0_1px_2px_rgba(15,23,42,0.12)] hover:bg-slate-300',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid h-5 w-5 place-items-center rounded-full bg-white shadow-[0_1px_3px_rgba(15,23,42,0.25)] transition-transform duration-200 ease-out',
          checked ? 'translate-x-5' : 'translate-x-0',
        )}
      >
        <svg viewBox="0 0 12 12" className={cn('h-2.5 w-2.5 transition-opacity duration-150', checked ? 'opacity-100 text-primary' : 'opacity-0')} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.2 4.9 8.5 9.5 3.5" />
        </svg>
      </span>
    </button>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-sm">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            'rounded-lg px-3 py-1 text-[12.5px] font-semibold transition-colors',
            value === t.id ? 'bg-[#dfe3fb]/60 text-[#1f2a8a] shadow-sm' : 'text-slate-500 hover:text-slate-700',
          )}
        >
          {t.label}
          {t.count !== undefined && <span className="ml-1.5 rounded-full bg-white/80 px-1.5 text-[10.5px]">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  // drawn on the page body, so the dimmed background covers the whole screen
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/25 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-label={title} className={cn('relative w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-3.5">
          <h2 className="font-manrope text-[15px] font-extrabold text-slate-800">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100">
            <Icon name="close" className="text-[20px]" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/** KPI tile matching the Command Center blocks. */
export function Kpi({ label, value, note, tone = 'neutral', icon, highlight, compact }: { label: string; value: string; note?: string; tone?: Tone; icon?: string; highlight?: boolean; compact?: boolean }) {
  const noteColor = { good: 'text-emerald-600', warn: 'text-amber-600', bad: 'text-red-600', info: 'text-[#3346d3]', neutral: 'text-slate-500', teal: 'text-[#3346d3]', violet: 'text-violet-600' }[tone]
  if (compact) {
    // Single-row tile for pages that need the vertical room for a table.
    return (
      <div className={cn('flex items-center gap-3 rounded-xl px-4 py-2.5 min-w-0', highlight ? 'bg-gradient-to-br from-[#3346d3] to-[#1f2a8a] text-white' : 'bg-[#f3f4fd] border border-[#e8eafa]')}>
        {icon && <Icon name={icon} className={cn('text-[20px]', highlight ? 'text-white/60' : 'text-[#3346d3]/60')} />}
        <div className="min-w-0 flex-1">
          <p className={cn('text-[11.5px] truncate', highlight ? 'text-white/80' : 'text-slate-500')}>{label}</p>
          {note && <p className={cn('text-[11px] truncate', highlight ? 'text-white/70' : noteColor)}>{note}</p>}
        </div>
        <p className={cn('text-[20px] font-semibold tabular-nums', highlight ? 'text-white' : 'text-slate-900')}>{value}</p>
      </div>
    )
  }
  if (highlight) {
    return (
      <div className="relative overflow-hidden rounded-xl px-5 py-4 min-w-0 bg-gradient-to-br from-[#3346d3] to-[#1f2a8a] text-white shadow-[0_14px_30px_-16px_rgba(31,42,138,0.8)]">
        {icon && <Icon name={icon} className="absolute right-4 top-4 text-[22px] text-white/40" />}
        <p className="text-[12px] text-white/80 truncate pr-8">{label}</p>
        <p className="mt-2 text-[24px] font-semibold leading-tight text-white tabular-nums">{value}</p>
        {note && <p className="mt-1 text-[11.5px] text-white/75">{note}</p>}
      </div>
    )
  }
  return (
    <div className="relative rounded-xl px-5 py-4 min-w-0 bg-[#f3f4fd] border border-[#e8eafa]">
      {icon && <Icon name={icon} className="absolute right-4 top-4 text-[22px] text-[#3346d3]/45" />}
      <p className="text-[12px] text-slate-500 truncate pr-8">{label}</p>
      <p className="mt-2 text-[24px] font-semibold leading-tight text-slate-900 tabular-nums">{value}</p>
      {note && <p className={cn('mt-1 text-[11.5px]', noteColor)}>{note}</p>}
    </div>
  )
}

/** Table shell: scrolls inside its own card, sticky header. */
/** Table shell. Tables are paginated (10 rows), so no height cap by default. */
export function TableWrap({ children, maxH = '' }: { children: ReactNode; maxH?: string }) {
  return <div className={cn('overflow-x-auto rounded-xl', maxH)}>{children}</div>
}
export const thCls = 'sticky top-0 z-[1] bg-[#f7f8fb] px-3 py-2.5 text-left text-[11px] font-medium text-slate-500 whitespace-nowrap border-b border-[#eef0f4]'
export const tdCls = 'px-3 py-1 text-[12.5px] text-slate-700 align-middle'

export function Empty({ icon, title, text }: { icon: string; title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-10 text-center">
      <Icon name={icon} className="text-[30px] text-slate-300" />
      <p className="font-manrope text-[13px] font-bold text-slate-600">{title}</p>
      {text && <p className="text-[12px] text-secondary max-w-xs">{text}</p>}
    </div>
  )
}
