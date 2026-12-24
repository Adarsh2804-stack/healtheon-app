/* The building blocks every dashboard shares, so administrators, revenue cycle people and teammate users all get
   the same look: a greeting, My tasks (always first) beside four key numbers, then the cards below. */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { TeammateAvatar } from '../../components/common/TeammateAvatar'
import { OWNER_LABEL, type Todo } from '../../tasks/todo'
import { Icon } from '../ui'

export const viewLink = 'shrink-0 text-[12.5px] font-medium text-[#3346d3] hover:underline'

export type Tint = 'blue' | 'amber' | 'green' | 'red' | 'slate'
const TINT: Record<Tint, string> = {
  blue: 'bg-[#eef0fd] text-[#3346d3]', amber: 'bg-amber-50 text-amber-600', green: 'bg-emerald-50 text-emerald-600',
  red: 'bg-red-50 text-red-500', slate: 'bg-slate-100 text-slate-500',
}

/** Page frame: the greeting line, anything on its right, then the blocks. */
export function DashPage({ hello, summary, right, children }: { hello: string; summary: ReactNode; right?: ReactNode; children: ReactNode }) {
  return (
    <div className="screen-enter flex flex-col gap-4 pb-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="text-[18px] font-semibold leading-snug text-slate-900">{hello}</h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-slate-500">{summary}</p>
        </div>
        {right}
      </div>
      {children}
    </div>
  )
}

export function DashCard({ title, sub, count, right, children, className, flush }: {
  title: string; sub?: ReactNode; count?: number; right?: ReactNode; children: ReactNode; className?: string
  /** rows run edge to edge (lists and tables) */
  flush?: boolean
}) {
  return (
    <section className={cn('flex min-w-0 flex-col rounded-2xl border border-[#e9ebf3] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]', className)}>
      <header className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-[14.5px] font-semibold leading-snug text-slate-900">{title}
            {count !== undefined && <span className="rounded-full bg-[#eef0fd] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#26339c]">{count}</span>}</h3>
          {sub && <p className="mt-0.5 text-[12px] leading-snug text-slate-500">{sub}</p>}
        </div>
        {right}
      </header>
      <div className={cn('flex min-w-0 flex-1 flex-col', flush ? 'pb-2' : 'px-5 pb-5')}>{children}</div>
    </section>
  )
}

/** One clickable line in a list card. */
export function DashRow({ to, lead, title, note, end }: { to: string; lead: ReactNode; title: ReactNode; note?: ReactNode; end?: ReactNode }) {
  return (
    <li className="border-t border-[#f0f1f6] first:border-0">
      <Link to={to} className="group flex items-center gap-3 px-5 py-2 transition-colors hover:bg-[#f7f8fe]">
        {lead}
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block text-[13px] font-medium text-slate-800 group-hover:text-[#26339c]">{title}</span>
          {note && <span className="block break-words text-[12px] text-slate-500">{note}</span>}
        </span>
        {end}
        <Icon name="chevron_right" className="shrink-0 text-[18px] text-slate-300 group-hover:text-[#3346d3]" />
      </Link>
    </li>
  )
}

export function IconDot({ name, tint, className }: { name: string; tint: Tint; className?: string }) {
  return <span className={cn('grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full', TINT[tint], className)}><Icon name={name} className="text-[17px]" /></span>
}

/** Next tasks to show: one from each teammate in turn, so nobody's work hides the rest. */
function nextTasks(tasks: Todo[], max: number): Todo[] {
  const lanes = [...new Set(tasks.map((t) => t.owner))].map((o) => tasks.filter((t) => t.owner === o))
  const out: Todo[] = []
  for (let i = 0; out.length < Math.min(max, tasks.length); i++) lanes.forEach((l) => { if (l[i] && out.length < max) out.push(l[i]) })
  return out
}

/** My tasks: always the first card on every dashboard, whoever is signed in. */
export function TasksCard({ tasks, max = 5 }: { tasks: Todo[]; max?: number }) {
  const shown = nextTasks(tasks, max)
  return (
    <DashCard flush title="My tasks" count={tasks.length} right={<Link to="/tasks" className={viewLink}>View all</Link>}>
      {tasks.length === 0 ? (
        <div className="flex flex-1 items-center gap-3 px-5 pb-4">
          <IconDot name="task_alt" tint="green" /><p className="text-[13px] text-slate-600">You’re all caught up. New work shows up here when it needs you.</p>
        </div>
      ) : (
        <ul className="m-0 flex-1 list-none p-0">
          {shown.map((t) => (
            <DashRow key={t.key} to={t.to} title={t.action} note={t.owner === 'admin' ? t.who : `${t.who} · ${t.recordId}`}
              lead={t.owner === 'admin' ? <IconDot name="checklist" tint="blue" /> : <TeammateAvatar id={t.owner} size={32} />}
              end={t.owner !== 'admin' && <span className="hidden shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11.5px] font-medium text-slate-600 sm:inline">{OWNER_LABEL[t.owner].split(' · ')[1]}</span>} />
          ))}
        </ul>
      )}
    </DashCard>
  )
}

export interface Stat { label: string; value: string | number; icon: string; tint: Tint; note: ReactNode; to?: string; open?: string }

/** One key number. The whole tile opens its page, unless the note holds its own links. */
function StatTile({ s }: { s: Stat }) {
  const cls = 'flex min-w-0 flex-col justify-between gap-3 rounded-2xl border border-[#e9ebf3] bg-white p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]'
  const body = <>
    <span className="flex items-start justify-between gap-2"><span className="text-[13px] font-medium leading-snug text-slate-600">{s.label}</span><IconDot name={s.icon} tint={s.tint} className="hidden sm:grid" /></span>
    <span className="block min-w-0">
      <span className="block text-[28px] font-semibold leading-none text-slate-900">{s.value}</span>
      <span className="mt-2 block text-[12px] leading-relaxed text-slate-500">{s.note}</span>
    </span>
  </>
  return s.to ? <Link to={s.to} title={s.open} className={cn(cls, 'transition-colors hover:border-[#b9c2f5]')}>{body}</Link> : <div className={cls}>{body}</div>
}

/** The top of every dashboard: My tasks first, the four key numbers beside it (below it on small screens). */
export function DashTop({ tasks, stats }: { tasks: Todo[]; stats: Stat[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <TasksCard tasks={tasks} />
      <div className="grid grid-cols-2 gap-4">{stats.map((s) => <StatTile key={s.label} s={s} />)}</div>
    </div>
  )
}
