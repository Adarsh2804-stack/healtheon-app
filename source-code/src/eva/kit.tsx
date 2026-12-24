/* EVA's plain controls: flat buttons, underline tabs, simple radios and a section heading.
   One font (the app's), one blue, no gradients or glows. */
import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { cn } from '../utils/cn'

type Variant = 'primary' | 'ghost' | 'soft' | 'danger'

/** Same props as the admin Btn so pages can switch over; `icon` is accepted but not drawn. */
export function Btn({
  children, onClick, variant = 'primary', type = 'button', className, disabled, title, size = 'md',
}: {
  children?: ReactNode; onClick?: () => void; variant?: Variant; icon?: string
  type?: 'button' | 'submit'; className?: string; disabled?: boolean; title?: string; size?: 'sm' | 'md'
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3346d3]/30 disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'h-8 px-3 text-[12.5px]' : 'h-9 px-4 text-[13px]',
        variant === 'primary' && 'bg-[#3346d3] text-white hover:bg-[#2a3bb8]',
        (variant === 'ghost' || variant === 'soft') && 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        variant === 'danger' && 'border border-red-200 bg-white text-red-600 hover:bg-red-50',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** Square icon-only button with a tooltip and an accessible label. */
export function IconBtn({ icon, label, onClick, tone = 'neutral' }: { icon: string; label: string; onClick?: () => void; tone?: 'neutral' | 'danger' }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={cn('inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-300 bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3346d3]/30',
        tone === 'danger' ? 'text-slate-500 hover:border-red-300 hover:bg-red-50 hover:text-red-600' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900')}>
      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">{icon}</span>
    </button>
  )
}

/** Underline tabs; links when `to` is given, otherwise buttons. */
export function Tabs<T extends string>({
  items, value, onChange,
}: { items: { id: T; label: string; to?: string; end?: boolean; count?: number }[]; value?: T; onChange?: (id: T) => void }) {
  const cls = (on: boolean) => cn('-mb-px border-b-2 px-1 pb-2.5 pt-1 text-[13.5px] transition-colors',
    on ? 'border-[#3346d3] font-semibold text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800')
  return (
    <div className="flex gap-6 border-b border-slate-200" role="tablist">
      {items.map((it) => it.to ? (
        <NavLink key={it.id} to={it.to} end={it.end} className={({ isActive }) => cls(isActive)}>{it.label}</NavLink>
      ) : (
        <button key={it.id} type="button" role="tab" aria-selected={value === it.id} onClick={() => onChange?.(it.id)} className={cls(value === it.id)}>
          {it.label}{it.count !== undefined && <span className="ml-1.5 text-slate-400">{it.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** A row of plain radio buttons. */
export function Radios<T extends string>({
  name, value, options, onChange,
}: { name: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2" role="radiogroup">
      {options.map((o) => (
        <label key={o.value} className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-slate-700">
          <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} className="h-4 w-4 accent-[#3346d3]" />
          {o.label}
        </label>
      ))}
    </div>
  )
}

/** Plain section heading inside a form card. */
export function Heading({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-[14px] font-semibold text-slate-900">{children}</h3>
      {right}
    </div>
  )
}
