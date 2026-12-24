/* Audit log (Super Admin and System Administrator only): every action taken anywhere on the
   platform, newest first. Read-only; filter, search and export to CSV. */
import { useMemo, useState } from 'react'
import { Pager, usePaged } from '../../components/common/Pager'
import { Btn } from '../../eva/kit'
import { Dropdown, fieldCls } from '../../eva/ui'
import { cn } from '../../utils/cn'
import { AUDIT_AREAS, useAudit, type AuditEntry } from '../audit'
import { Icon, Page, Pill } from '../ui'

const when = (t: number) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const dayStart = (iso: string) => (iso ? new Date(`${iso}T00:00:00`).getTime() : -Infinity)
const dayEnd = (iso: string) => (iso ? new Date(`${iso}T23:59:59.999`).getTime() : Infinity)

function toCsv(rows: AuditEntry[]) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const head = ['Time', 'User', 'Email', 'Role', 'Area', 'Action', 'Target', 'Details', 'Outcome', 'ID']
  return [head.join(','), ...rows.map((r) => [new Date(r.at).toISOString(), r.user, r.email, r.role, r.area, r.action, r.target, r.detail, r.outcome, r.id].map(esc).join(','))].join('\n')
}

export default function AuditLog() {
  const entries = useAudit((s) => s.entries)
  const [q, setQ] = useState('')
  const [area, setArea] = useState('')
  const [user, setUser] = useState('')
  const [outcome, setOutcome] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const users = useMemo(() => [...new Set(entries.map((e) => e.user))].sort(), [entries])
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase()
    const a = dayStart(from), b = dayEnd(to)
    return entries.filter((e) =>
      (!area || e.area === area) && (!user || e.user === user) && (!outcome || e.outcome === outcome) && e.at >= a && e.at <= b &&
      (!n || `${e.user} ${e.email} ${e.action} ${e.target} ${e.detail} ${e.id}`.toLowerCase().includes(n)))
  }, [entries, q, area, user, outcome, from, to])
  const { pageItems, pagerProps } = usePaged(rows, 10)
  const failed = rows.filter((r) => r.outcome === 'Failed').length
  const filtered = !!(q || area || user || outcome || from || to)

  function exportCsv() {
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url; link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`; link.click()
    URL.revokeObjectURL(url)
  }

  const th = 'sticky top-0 z-[1] bg-slate-50 px-3 py-2 text-left text-[12px] font-medium text-slate-500 whitespace-nowrap border-b border-slate-200'
  return (
    <Page>
      <div className="flex shrink-0 flex-wrap items-end gap-2.5">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search user, action, record…" aria-label="Search the audit log" className={cn(fieldCls, 'w-52 pl-8')} />
        </div>
        <div className="w-36"><Dropdown value={area} onChange={setArea} options={[{ value: '', label: 'All areas' }, ...AUDIT_AREAS.map((x) => ({ value: x, label: x }))]} /></div>
        <div className="w-36"><Dropdown value={user} onChange={setUser} options={[{ value: '', label: 'All users' }, ...users.map((x) => ({ value: x, label: x }))]} /></div>
        <div className="w-32"><Dropdown value={outcome} onChange={setOutcome} options={[{ value: '', label: 'All outcomes' }, { value: 'Success', label: 'Success' }, { value: 'Failed', label: 'Failed' }]} /></div>
        <label className="flex items-center gap-1.5 text-[12.5px] text-slate-600">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={cn(fieldCls, 'w-[132px] px-2')} /></label>
        <label className="flex items-center gap-1.5 text-[12.5px] text-slate-600">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={cn(fieldCls, 'w-[132px] px-2')} /></label>
        {filtered && <button type="button" onClick={() => { setQ(''); setArea(''); setUser(''); setOutcome(''); setFrom(''); setTo('') }} className="h-9 text-[12.5px] text-[#3346d3] hover:underline">Clear</button>}
        <div className="ml-auto"><Btn variant="ghost" onClick={exportCsv} disabled={!rows.length}>Export CSV</Btn></div>
      </div>

      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-2.5">
          <h2 className="text-[14px] font-semibold text-slate-900">{rows.length.toLocaleString()} {rows.length === 1 ? 'event' : 'events'}</h2>
          <span className="text-[12px] text-slate-500">{failed ? `${failed} failed · ` : ''}Read-only. Entries can't be edited or deleted.</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full table-fixed border-collapse text-[12.5px]">
            <colgroup><col className="w-[150px]" /><col className="w-[160px]" /><col className="w-[130px]" /><col className="w-[180px]" /><col /><col /><col className="w-[96px]" /></colgroup>
            <thead><tr><th className={th}>Time</th><th className={th}>User</th><th className={th}>Area</th><th className={th}>Action</th><th className={th}>Record</th><th className={th}>Details</th><th className={th}>Outcome</th></tr></thead>
            <tbody>
              {pageItems.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-slate-500">No events match these filters.</td></tr>}
              {pageItems.map((e) => (
                <tr key={e.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50/60">
                  <td className="truncate whitespace-nowrap px-3 py-2 text-slate-600">{when(e.at)}</td>
                  <td className="px-3 py-2"><div className="truncate font-medium text-slate-800">{e.user}</div><div className="truncate text-[11px] text-slate-500">{e.role || e.email}</div></td>
                  <td className="truncate px-3 py-2 text-slate-700">{e.area}</td>
                  <td className="truncate px-3 py-2 font-medium text-slate-800" title={e.action}>{e.action}</td>
                  <td className="truncate px-3 py-2 text-slate-700" title={e.target}>{e.target || '—'}</td>
                  <td className="truncate px-3 py-2 text-slate-500" title={e.detail}>{e.detail || '—'}</td>
                  <td className="px-3 py-2"><Pill tone={e.outcome === 'Failed' ? 'bad' : 'good'} dot>{e.outcome}</Pill></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 border-t border-slate-200 px-4 py-2"><Pager {...pagerProps} noun="events" /></div>
      </section>
    </Page>
  )
}
