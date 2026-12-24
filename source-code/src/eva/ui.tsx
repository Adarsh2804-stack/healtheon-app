/* EVA building blocks, drawn in the app's look (glass panels, Manrope labels, mint/teal palette).
   The content and behaviour are Eva's: status words, the answer banner, plan cards and the step list. */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../utils/cn'
import { Icon, Pill, type Tone } from '../admin/ui'
import type { Outcome, Plan, Result, Step, VisitRow, VisitStatus } from './types'
import { LEVEL, NETWORK, OUTCOME, RELATIONSHIP, SOURCE, VISIT_STATUS, copayLine, day, nextStep, sayToPatient } from './words'

type EvaTone = 'ok' | 'hold' | 'off' | 'rej' | 'run' | 'none'
const PILL_TONE: Record<EvaTone, Tone> = { ok: 'good', hold: 'warn', off: 'bad', rej: 'bad', run: 'info', none: 'neutral' }

// ── form controls ────────────────────────────────────────────

export const fieldCls =
  'h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-[13px] text-slate-800 placeholder:text-slate-400 focus:border-[#3346d3] focus:outline-none focus:ring-2 focus:ring-[#3346d3]/15 disabled:bg-slate-50 disabled:text-slate-400 aria-[invalid=true]:border-red-400 aria-[invalid=true]:ring-red-200'

export interface Opt { value: string; label: string; group?: string }

/** Dropdown in the platform's style (same look as the admin Combobox), with optional group headings.
    Keyboard: Enter/Space/↓ opens, ↑/↓ move, Enter picks, Esc closes. */
export function Dropdown({
  id, value, options, onChange, placeholder = 'Select or search…', invalid, searchPlaceholder = 'Search…',
}: { id?: string; value: string; options: Opt[]; onChange: (v: string) => void; placeholder?: string; invalid?: boolean; searchPlaceholder?: string }) {
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()
  const current = options.find((o) => o.value === value)
  const shown = q.trim()
    ? options.filter((o) => `${o.label} ${o.value} ${o.group ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()))
    : options

  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])
  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, hi])

  function openList() { setQ(''); setHi(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true) }
  function pick(i: number) { const o = shown[i]; if (o) onChange(o.value); setOpen(false) }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, shown.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); pick(hi) }
    else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={ref} className="relative">
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-invalid={invalid || undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openList() }
        }}
        className={cn(fieldCls, 'flex items-center justify-between gap-2 pr-2.5 text-left', open && 'ring-2 ring-ring/40')}
      >
        <span className={cn('truncate', !current && 'text-slate-400')}>{current?.label ?? placeholder}</span>
        <Icon name="expand_more" className={cn('flex-none text-[20px] text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="absolute z-40 mt-1.5 w-full min-w-[240px] rounded-md border border-slate-200 bg-white p-1 shadow-md">
          <div className="relative p-1">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
            <input
              autoFocus
              value={q}
              onChange={(e) => { setQ(e.target.value); setHi(0) }}
              onKeyDown={onKey}
              placeholder={searchPlaceholder}
              aria-label="Search options"
              className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-2 text-[12.5px] focus:outline-none focus:ring-2 focus:ring-ring/40"
            />
          </div>
        <ul ref={listRef} id={listId} role="listbox" className="max-h-64 overflow-y-auto">
          {shown.length === 0 && <li className="px-2.5 py-2 text-[12.5px] text-secondary">No matches</li>}
          {shown.map((o, i) => (
            <li key={o.value || '__empty'} role="presentation">
              {o.group && o.group !== shown[i - 1]?.group && (
                <p className="px-2.5 pb-1 pt-2.5 text-[11px] font-medium text-slate-400">{o.group}</p>
              )}
              <div
                role="option"
                data-i={i}
                aria-selected={o.value === value}
                onMouseDown={(e) => { e.preventDefault(); pick(i) }}
                onMouseEnter={() => setHi(i)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[13px]',
                  i === hi ? 'bg-[#dfe3fb]/40 text-[#1f2a8a]' : 'text-slate-700',
                  o.value === value && 'font-semibold',
                )}
              >
                <span className="truncate">{o.label}</span>
                {o.value === value && <Icon name="check" className="flex-none text-[16px] text-primary" />}
              </div>
            </li>
          ))}
        </ul>
        </div>
      )}
    </div>
  )
}

/** Multi-select with search; each pick carries a Primary / Secondary tag (click the tag to switch).
    `ai` marks picks the AI suggested. Typing a value that isn't listed offers to add it. */
export function TagSelect({
  id, value, options, onChange, placeholder = 'Select or search…', invalid,
}: { id?: string; value: { label: string; tag: 'primary' | 'secondary'; ai?: boolean }[]; options: string[]; onChange: (v: { label: string; tag: 'primary' | 'secondary'; ai?: boolean }[]) => void; placeholder?: string; invalid?: boolean }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const taken = new Set(value.map((v) => v.label))
  const ql = q.trim().toLowerCase()
  const shown = options.filter((o) => !taken.has(o) && (!ql || o.toLowerCase().includes(ql)))
  const canAdd = !!ql && !options.some((o) => o.toLowerCase() === ql) && !taken.has(q.trim())
  const items = canAdd ? [...shown, `__add__${q.trim()}`] : shown

  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  function add(label: string) {
    onChange([...value, { label, tag: value.some((v) => v.tag === 'primary') ? 'secondary' : 'primary' }])
    setQ('')
    setHi(0)
  }
  function toggleTag(label: string) {
    const target = value.find((v) => v.label === label)
    if (!target) return
    if (target.tag === 'secondary') onChange(value.map((v) => ({ ...v, tag: v.label === label ? 'primary' : 'secondary' })))
    else onChange(value.map((v) => (v.label === label ? { ...v, tag: 'secondary' } : v)))
  }
  function drop(label: string) {
    const rest = value.filter((v) => v.label !== label)
    if (rest.length && !rest.some((v) => v.tag === 'primary')) rest[0] = { ...rest[0], tag: 'primary' }
    onChange(rest)
  }

  return (
    <div ref={ref} className="relative">
      <div
        className={cn(fieldCls, 'flex h-auto min-h-9 flex-wrap items-center gap-1.5 py-1 pr-1.5', open && 'ring-2 ring-ring/40')}
        aria-invalid={invalid || undefined}
        onClick={() => setOpen(true)}
      >
        {value.map((v) => (
          <span key={v.label} className="inline-flex items-center gap-1.5 rounded border border-slate-300 bg-slate-50 py-0.5 pl-2 pr-1 text-[12px] text-slate-800">
            
            {v.label}
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); toggleTag(v.label) }}
              title="Switch between primary and secondary"
              className={cn('rounded px-1 text-[10.5px] font-medium',
                v.tag === 'primary' ? 'bg-[#3346d3] text-white' : 'bg-slate-200 text-slate-600')}
            >{v.tag === 'primary' ? 'Primary' : 'Secondary'}</button>
            <button type="button" aria-label={`Remove ${v.label}`} onClick={(e) => { e.stopPropagation(); drop(v.label) }} className="grid h-4 w-4 place-items-center rounded-full text-slate-400 hover:bg-white hover:text-red-600">
              <Icon name="close" className="text-[13px]" />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={q}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, items.length - 1)) }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
            else if (e.key === 'Enter') { e.preventDefault(); const it = items[hi]; if (it) add(it.startsWith('__add__') ? it.slice(7) : it) }
            else if (e.key === 'Backspace' && !q && value.length) drop(value[value.length - 1].label)
            else if (e.key === 'Escape' || e.key === 'Tab') setOpen(false)
          }}
          placeholder={value.length ? 'Add more…' : placeholder}
          className="h-6 min-w-[90px] flex-1 border-0 bg-transparent p-0 text-[13px] placeholder:text-slate-400 focus:outline-none focus:ring-0"
        />
      </div>
      {open && items.length > 0 && (
        <ul role="listbox" className="absolute z-40 mt-1.5 max-h-56 w-full overflow-y-auto rounded-md border border-slate-200 bg-white p-1 shadow-md">
          {items.map((it, i) => (
            <li
              key={it}
              role="option"
              aria-selected={false}
              onMouseDown={(e) => { e.preventDefault(); add(it.startsWith('__add__') ? it.slice(7) : it) }}
              onMouseEnter={() => setHi(i)}
              className={cn('flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px]', i === hi ? 'bg-[#dfe3fb]/40 text-[#1f2a8a]' : 'text-slate-700')}
            >
              {it.startsWith('__add__') ? <><Icon name="add" className="text-[16px]" />Add “{it.slice(7)}”</> : it}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function Label({ htmlFor, children, required, hint }: { htmlFor?: string; children: ReactNode; required?: boolean; hint?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-[12.5px] font-medium text-slate-700">
      {children}{required && <span className="text-red-600" aria-hidden="true"> *</span>}
      {hint && <span className="ml-1 font-normal text-secondary">{hint}</span>}
    </label>
  )
}

export function FormField({ id, label, required, hint, className, children }: { id?: string; label: string; required?: boolean; hint?: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <Label htmlFor={id} required={required} hint={hint}>{label}</Label>
      {children}
    </div>
  )
}

/** Glass panels each form their own layer; lift the one holding an open dropdown above its neighbours. */
export const raiseOpen = 'has-[[aria-expanded=true]]:z-30'

export const gridCls ='grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(190px,1fr))]'

/** A numbered form section: glass panel with a step badge. */
export function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className={cn('glass relative m-0 flex min-w-0 flex-col gap-2.5 rounded-xl px-4 py-3', raiseOpen)}>
      <legend className="float-left mb-1 flex w-full items-center gap-2.5 p-0">
        <span className="grid h-5 w-5 place-items-center rounded-md bg-primary text-[11px] font-semibold text-white">{n}</span>
        <span className="text-[14px] font-semibold text-slate-900">{title}</span>
        {hint && <span className="text-[12px] font-normal text-secondary">{hint}</span>}
      </legend>
      {children}
    </fieldset>
  )
}

/** Radio shown as a selectable tile. */
export function Choice({ name, checked, onChange, disabled, children }: { name: string; checked: boolean; onChange: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className={cn(
      'flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-[12.5px] transition-colors',
      checked ? 'border-[#b9c2f5] bg-[#dfe3fb]/40 font-semibold text-[#1f2a8a]' : 'border-slate-200 bg-white/70 text-slate-700 hover:bg-white',
      disabled && 'cursor-not-allowed opacity-60',
    )}>
      <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} className="h-4 w-4 accent-[#3346d3]" />
      {children}
    </label>
  )
}

export function Chip({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        pressed ? 'border-[#b9c2f5] bg-[#dfe3fb]/50 font-semibold text-[#1f2a8a]' : 'border-slate-200 bg-white/70 text-slate-600 hover:bg-white',
      )}
    >
      {pressed && <Icon name="check" className="text-[15px]" />}
      {children}
    </button>
  )
}

export function Disclosure({ summary, open, children, className }: { summary: string; open?: boolean; children: ReactNode; className?: string }) {
  return (
    <details open={open} className={cn('group', className)}>
      <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1 text-[13px] font-semibold text-primary hover:underline [&::-webkit-details-marker]:hidden">
        <Icon name="chevron_right" className="text-[18px] transition-transform group-open:rotate-90" />{summary}
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  )
}

export function ErrorBox({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[13px] text-red-800">
      <Icon name="error" fill className="mt-px text-[17px] text-red-600" />
      <span>{children}</span>
    </div>
  )
}

// ── Eva's pieces ─────────────────────────────────────────────

export function StatusPill({ status }: { status: VisitStatus }) {
  const s = VISIT_STATUS[status]
  return <Pill tone={PILL_TONE[s.tone]} dot>{s.word}</Pill>
}

export function OutcomePill({ status }: { status: Outcome }) {
  const s = OUTCOME[status]
  return <Pill tone={PILL_TONE[s.tone]} dot>{s.word}</Pill>
}

export function PatientStrip({ visit, right }: { visit: VisitRow; right?: ReactNode }) {
  return (
    <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4">
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h2 className="font-manrope text-[20px] font-extrabold text-slate-900">{visit.patient_name}</h2>
        <span className="text-[13px] text-secondary">Born {day(visit.dob)}</span>
        <span className="text-[13px] text-secondary">Visit {day(visit.service_date)}</span>
        <span className="text-[13px] text-secondary">{visit.provider_name ?? visit.provider_npi}</span>
      </div>
      {right}
    </div>
  )
}

const BANNER: Record<'ok' | 'hold' | 'off' | 'rej', { box: string; title: string; icon: string }> = {
  ok: { box: 'bg-emerald-50/90 border-emerald-200', title: 'text-emerald-800', icon: 'verified' },
  hold: { box: 'bg-amber-50/90 border-amber-200', title: 'text-amber-800', icon: 'pause_circle' },
  off: { box: 'bg-orange-50/90 border-orange-200', title: 'text-orange-900', icon: 'block' },
  rej: { box: 'bg-red-50/90 border-red-200', title: 'text-red-800', icon: 'cancel' },
}

export function Banner({ tone, icon, title, children }: { tone: keyof typeof BANNER; icon?: string; title: ReactNode; children?: ReactNode }) {
  const b = BANNER[tone]
  return (
    <section className={cn('flex flex-col gap-1.5 rounded-2xl border px-5 py-4', b.box)}>
      <h2 className={cn('flex items-center gap-2 font-manrope text-[18px] font-extrabold', b.title)}>
        <Icon name={icon ?? b.icon} fill className="text-[22px]" />{title}
      </h2>
      {children && <div className="space-y-1 text-[13.5px] text-slate-700">{children}</div>}
    </section>
  )
}

export function OutcomeBanner({ result }: { result: Result }) {
  const o = OUTCOME[result.status]
  const b = BANNER[o.tone]
  return (
    <section aria-label="Eligibility answer" className={cn('flex flex-wrap gap-x-8 gap-y-4 rounded-2xl border px-6 py-5', b.box)}>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2">
        <h2 className={cn('flex items-center gap-2 font-manrope text-[26px] font-extrabold', b.title)}><Icon name={b.icon} fill className="text-[28px]" />{o.word}</h2>
        <p className="text-[14px] text-slate-800">{o.meaning}</p>
        {result.reason && <p className="text-[14px] text-slate-800"><b>Why:</b> {result.reason}</p>}
        <p className="text-[14px] text-slate-800"><b>Next step:</b> {nextStep(result)}</p>
      </div>
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1 rounded-xl bg-white/80 px-4 py-3.5">
        <span className="font-manrope text-[10px] font-bold uppercase tracking-[0.14em] text-secondary">Say to the patient</span>
        <p className="text-[14px] italic text-slate-800">“{sayToPatient(result)}”</p>
      </div>
    </section>
  )
}

function KV({ k, v, mono, red }: { k: string; v: string | null | undefined; mono?: boolean; red?: boolean }) {
  const none = v === null || v === undefined || v === '' || v === 'Not stated' || v === '—'
  return (
    <div className="min-w-0">
      <div className="text-[11.5px] text-secondary">{k}</div>
      <div className={cn('text-[14px] font-semibold tabular-nums [overflow-wrap:anywhere]', none ? 'font-medium text-slate-400' : red ? 'text-red-700' : 'text-slate-800', mono && 'font-mono text-[13px]')}>
        {none ? (v || '—') : v}
      </div>
    </div>
  )
}

const ORDER_CLS: Record<string, string> = {
  primary: 'border-primary text-primary',
  ended: 'border-dashed border-slate-300 text-slate-400',
}

export function PlanCard({ plan }: { plan: Plan }) {
  const ended = plan.order === 'ended'
  const auth = plan.auth_required === true ? 'Yes, needs approval first' : plan.auth_required === false ? 'No' : 'Not stated'
  const dates = plan.plan_begin || plan.plan_end ? `${day(plan.plan_begin)} → ${plan.plan_end ? day(plan.plan_end) : 'open'}` : null
  const showMoney = plan.status === 'VERIFIED' || plan.status === 'HOLD'
  return (
    <article className={cn('glass flex flex-col gap-3.5 rounded-2xl px-5 py-4', ended && 'opacity-75')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {plan.order && plan.order !== 'unknown' && (
          <span className={cn('rounded-md border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider', ORDER_CLS[plan.order] ?? 'border-slate-300 text-slate-600')}>{plan.order}</span>
        )}
        <h3 className="font-manrope text-[17px] font-extrabold text-slate-900">{plan.insurer}</h3>
        <span className="text-[13px] text-slate-600">{plan.plan_name ?? 'Plan name not given'}</span>
        <OutcomePill status={plan.status} />
        {plan.source && <span className="text-[12px] text-secondary">{SOURCE[plan.source]}</span>}
        {plan.answered_by && <span className="text-[12px] text-secondary">· answered by {plan.answered_by}</span>}
      </div>
      <div className="grid gap-x-6 gap-y-3 [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]">
        <KV k="Member ID" v={plan.member_id} mono />
        <KV k="Plan dates" v={dates} />
        {showMoney && <KV k="Copay for this visit" v={copayLine(plan.visit_copay)} />}
        <KV k="Network" v={plan.network ? NETWORK[plan.network] ?? plan.network : 'Not stated'} />
        {plan.status !== 'REJECTED' && <KV k="Prior auth" v={auth} red={plan.auth_required === true} />}
        {!ended && <KV k="Insurance product" v={plan.insurance_product} />}
        {!ended && <KV k="Coverage level" v={plan.coverage_level ? LEVEL[plan.coverage_level] ?? plan.coverage_level : null} />}
        {!ended && <KV k="Group number" v={plan.group_number} mono />}
        {!ended && plan.holder && <KV k="Policy holder" v={`${plan.holder} · ${RELATIONSHIP[plan.relationship_code ?? '18'] ?? 'Self'}`} />}
      </div>
      {plan.copays.length > 1 && showMoney && (
        <p className="text-[12.5px] text-secondary">The insurer listed {plan.copays.length} copays; this is the one for this visit's type of care and doctor.</p>
      )}
      {plan.reason && plan.status !== 'VERIFIED' && <p className="text-[12.5px] text-secondary"><b className="text-slate-700">Why:</b> {plan.reason}</p>}
    </article>
  )
}

const STEP_NAME: Record<Step['name'], string> = {
  details: 'Details checked', card: 'Card check', search: 'Searching for insurance', pick: 'You pick the plans',
  checks: 'Confirming with each insurer', answer: 'Answer',
}
const DOT: Record<Step['state'], { cls: string; icon?: string }> = {
  done: { cls: 'border-emerald-500 bg-emerald-50 text-emerald-600', icon: 'check' },
  skipped: { cls: 'border-dashed border-slate-300 bg-white text-slate-400', icon: 'remove' },
  failed: { cls: 'border-red-500 bg-red-50 text-red-600', icon: 'close' },
  running: { cls: 'border-primary bg-primary text-white', icon: 'more_horiz' },
  waiting: { cls: 'border-slate-300 bg-white text-slate-400' },
  waiting_for_you: { cls: 'border-amber-500 bg-amber-50 text-amber-600', icon: 'priority_high' },
}

export function StepList({ steps }: { steps: Step[] }) {
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {steps.map((s, i) => (
        <li key={s.name} className="flex gap-4">
          <div className="flex flex-col items-center">
            <span className={cn('grid h-7 w-7 flex-none place-items-center rounded-full border-2', DOT[s.state].cls)} aria-hidden="true">
              {DOT[s.state].icon && <Icon name={DOT[s.state].icon!} className="text-[16px] font-bold" />}
            </span>
            {i < steps.length - 1 && <span className={cn('min-h-5 w-0.5 flex-1', s.state === 'done' || s.state === 'skipped' ? 'bg-emerald-400' : 'bg-slate-200')} />}
          </div>
          <div className="flex flex-col gap-0.5 pb-5">
            <span className={cn('text-[14.5px] font-semibold', s.state === 'running' ? 'font-bold text-primary' : 'text-slate-800')}>
              {STEP_NAME[s.name]} <span className="sr-only">({s.state.replace(/_/g, ' ')})</span>
            </span>
            <span className="text-[12.5px] text-secondary">{s.detail}</span>
            {s.state === 'running' && (
              <div className="mt-1.5 h-1.5 w-72 max-w-full overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
                <span className="block h-full w-1/3 animate-[eva-slide_1.4s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none motion-reduce:opacity-40" />
              </div>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
