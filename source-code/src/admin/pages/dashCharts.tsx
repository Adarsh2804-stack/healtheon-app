/* Dashboard charts. Thin marks, a 2px gap between touching fills, hover for the exact numbers. */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'

export interface Series { id: string; label: string; color: string }
export interface Column { key: string; label: string; values: Record<string, number> }

/** A clean top for the axis: 2, 4, 10, 20, 50, 100… so the middle line is a round number too. */
function niceTop(n: number) {
  if (n <= 2) return 2
  const p = 10 ** Math.floor(Math.log10(n))
  return [1, 2, 4, 6, 8, 10].map((m) => m * p).find((x) => x >= n && x % 2 === 0) ?? 10 * p
}

/** Columns over time: stacked (parts of a whole) or side by side (two measures). */
export function ColumnChart({ columns, series, stacked, format = String, lastLabel }: {
  columns: Column[]; series: Series[]; stacked?: boolean; format?: (n: number) => string; lastLabel?: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const sum = (c: Column) => series.reduce((n, s) => n + c.values[s.id], 0)
  const top = niceTop(Math.max(...columns.map((c) => (stacked ? sum(c) : Math.max(...series.map((s) => c.values[s.id])))), 0))
  const n = columns.length
  const every = n > 12 ? Math.ceil(n / 6) : 1
  const h = hover === null ? null : columns[hover]
  return (
    <div className="flex flex-1 flex-col">
      <ul className="m-0 mb-3 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-slate-600">
        {series.map((s) => <li key={s.id} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.color }} />{s.label}</li>)}
      </ul>
      <div className="flex min-h-[190px] flex-1 gap-3">
        <div className="flex flex-col justify-between pb-6 text-right text-[11px] leading-none text-slate-400"><span>{format(top)}</span><span>{format(top / 2)}</span><span>{format(0)}</span></div>
        <div className="relative flex min-w-0 flex-1 flex-col">
          <div className="pointer-events-none absolute inset-x-0 bottom-6 top-0 flex flex-col justify-between" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} className="border-t border-[#eceef4]" />)}</div>
          <div className="relative flex min-h-0 flex-1" onMouseLeave={() => setHover(null)}>
            {columns.map((c, i) => (
              <div key={c.key} role="img" aria-label={`${c.label}: ${series.map((s) => `${format(c.values[s.id])} ${s.label.toLowerCase()}`).join(', ')}`} onMouseEnter={() => setHover(i)}
                className={cn('flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] rounded-md px-[1.5px] transition-colors', hover === i && 'bg-[#f1f3fe]')}>
                {stacked ? (
                  <div className="flex w-full max-w-[22px] flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]" style={{ height: `${(sum(c) / top) * 100}%` }}>
                    {series.filter((s) => c.values[s.id] > 0).map((s) => <span key={s.id} style={{ flexGrow: c.values[s.id], flexBasis: 0, background: s.color }} />)}
                  </div>
                ) : series.map((s) => <span key={s.id} className="w-full max-w-[18px] rounded-t-[4px]" style={{ height: `${(c.values[s.id] / top) * 100}%`, background: s.color }} />)}
              </div>
            ))}
            {h && hover !== null && (
              <div className="pointer-events-none absolute top-0 z-10 w-max rounded-xl border border-[#e3e6f5] bg-white px-3 py-2 text-[12px] shadow-[0_8px_24px_-10px_rgba(31,42,138,0.35)]"
                style={hover < n / 2 ? { left: `calc(${((hover + 1) / n) * 100}% + 6px)` } : { right: `calc(${((n - hover) / n) * 100}% + 6px)` }}>
                <p className="font-semibold text-slate-900">{h.label}</p>
                {series.map((s) => <p key={s.id} className="mt-1 flex items-center gap-2 text-slate-600"><span className="h-2 w-2 rounded-[2px]" style={{ background: s.color }} />{s.label}<b className="ml-auto pl-3 font-semibold text-slate-900">{format(h.values[s.id])}</b></p>)}
              </div>
            )}
          </div>
          <div className="mt-2 flex h-4 text-[11px] leading-4 text-slate-400" aria-hidden="true">
            {columns.map((c, i) => {
              const last = i === n - 1
              const show = last || (i % every === 0 && i < n - every / 2)
              return <span key={c.key} className="relative min-w-0 flex-1">{show && <span className={cn('absolute whitespace-nowrap', i === 0 && n > 12 ? 'left-0' : last && n > 12 ? 'right-0' : 'left-1/2 -translate-x-1/2', last && lastLabel && 'font-medium text-[#3346d3]', !last && n > 12 && (i / every) % 2 === 1 && 'max-sm:hidden')}>{last && lastLabel ? lastLabel : c.label}</span>}</span>
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

export interface BarRow { label: string; value: number; to: string; color?: string }

/** Horizontal bars with the number at the end, each row opening its list. */
export function Bars({ rows }: { rows: BarRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className={cn('m-0 flex flex-1 list-none flex-col p-0', rows.length > 4 ? 'justify-between gap-1' : 'gap-3')}>
      {rows.map((r) => (
        <li key={r.label}>
          <Link to={r.to} title={`${r.label}: ${r.value}`} className="-mx-2 grid grid-cols-[minmax(0,118px)_minmax(0,1fr)_26px] items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-[#f7f8fe]">
            <span className="text-[12.5px] leading-snug text-slate-600">{r.label}</span>
            <span className="h-3 rounded-r-[4px] bg-[#f3f4f9]"><span className="block h-full rounded-r-[4px]" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? '#5b6ef0' }} /></span>
            <span className="text-right text-[13px] font-semibold tabular-nums text-slate-900">{r.value}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export interface StackPart { label: string; value: number; amount: number; color: string; to: string }

/** One bar split into its parts, with every part named underneath. */
export function SplitBar({ parts, money, unit }: { parts: StackPart[]; money: (n: number) => string; unit: string }) {
  const total = parts.reduce((s, p) => s + p.amount, 0)
  return (
    <div className="flex flex-1 flex-col">
      <p className="text-[28px] font-semibold leading-none text-slate-900">{money(total)}</p>
      <div className="mt-4 flex h-3.5 gap-[2px] overflow-hidden rounded-[4px]">
        {parts.filter((p) => p.amount > 0).map((p) => <Link key={p.label} to={p.to} title={`${p.label}: ${money(p.amount)}`} className="h-full hover:opacity-80" style={{ flexGrow: p.amount, flexBasis: 0, background: p.color }} />)}
      </div>
      <ul className="m-0 mt-3 flex flex-1 list-none flex-col justify-around p-0">
        {parts.map((p) => (
          <li key={p.label} className="border-t border-[#f0f1f6] first:border-0">
            <Link to={p.to} className="-mx-2 flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-[#f7f8fe]">
              <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
              <span className="min-w-0 flex-1 text-[13px] leading-snug text-slate-700">{p.label}<span className="block text-[12px] text-slate-500">{p.value} {unit}</span></span>
              <span className="text-[13.5px] font-semibold text-slate-900">{money(p.amount)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
