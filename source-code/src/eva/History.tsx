/* EVA · History: every eligibility check, newest first. Filter by patient / visit / ID, result and
   date checked; open one to see its preview and audit trail. */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon, Page, Panel } from '../admin/ui'
import { Btn } from './kit'
import { Pager, usePaged } from '../components/common/Pager'
import { cn } from '../utils/cn'
import { ApptPill } from './EvaHome'
import { EvaNav } from './EvaNav'
import { coverageCard, list, readingOf, statusOf, type ApptStatus } from './frontdesk'
import { Dropdown, fieldCls } from './ui'
import { day } from './words'

const RESULTS: { value: '' | ApptStatus; label: string }[] = [
  { value: '', label: 'Any' }, { value: 'eligible', label: 'Eligible' }, { value: 'expired', label: 'Expired' },
  { value: 'exhausted', label: 'Exhausted' }, { value: 'not_eligible', label: 'Not eligible' }, { value: 'verifying', label: 'Verifying' },
]
const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const isoDay = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

interface Filters { q: string; result: string; from: string; to: string }
const NONE: Filters = { q: '', result: '', from: '', to: '' }

export default function EvaHistory() {
  const navigate = useNavigate()
  const [tick, setTick] = useState(0)
  const [draft, setDraft] = useState<Filters>(NONE)
  const [applied, setApplied] = useState<Filters>(NONE)
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 2000); return () => clearInterval(t) }, [])

  const rows = useMemo(() => list()
    .filter((a) => a.startedAt !== null)
    .map((a) => {
      const status = statusOf(a)
      const r = readingOf(a)
      return { a, status, checked: a.startedAt!, insurance: status === 'verifying' ? '—' : coverageCard(a).payerName, reason: r && r.outcome !== 'eligible' ? r.codeText.toLowerCase() : null }
    })
    .sort((x, y) => y.checked - x.checked), [tick]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = rows.filter(({ a, status, checked }) => {
    const q = applied.q.trim().toLowerCase()
    if (q && !`${a.patientName} ${a.id} ${a.mrn} ${a.serviceDate}`.toLowerCase().includes(q)) return false
    if (applied.result && status !== applied.result) return false
    if (applied.from && isoDay(checked) < applied.from) return false
    if (applied.to && isoDay(checked) > applied.to) return false
    return true
  })
  const { pageItems, pagerProps, setPage } = usePaged(shown)
  useEffect(() => setPage(1), [applied, setPage])

  const th = 'px-4 py-2.5 text-left font-manrope text-[10.5px] font-bold uppercase tracking-[0.1em] text-secondary'
  return (
    <Page>
      <EvaNav />

      <form
        className="flex shrink-0 flex-wrap items-end gap-3"
        onSubmit={(e) => { e.preventDefault(); setApplied(draft) }}
      >
        <label className="flex min-w-[220px] flex-[2_1_220px] flex-col gap-1">
          <span className="font-manrope text-[11.5px] font-bold text-slate-600">Patient, visit, or ID</span>
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
            <input className={cn(fieldCls, 'pl-8')} value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} placeholder="Name, MRN, EVA-ID or visit date" />
          </div>
        </label>
        <div className="flex w-[170px] flex-col gap-1">
          <span className="font-manrope text-[11.5px] font-bold text-slate-600">Result</span>
          <Dropdown value={draft.result} onChange={(v) => setDraft({ ...draft, result: v })} options={RESULTS} />
        </div>
        <label className="flex w-[150px] flex-col gap-1">
          <span className="font-manrope text-[11.5px] font-bold text-slate-600">Checked from</span>
          <input type="date" className={fieldCls} value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
        </label>
        <label className="flex w-[150px] flex-col gap-1">
          <span className="font-manrope text-[11.5px] font-bold text-slate-600">Checked to</span>
          <input type="date" className={fieldCls} value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
        </label>
        <div className="flex gap-2">
          <Btn type="submit" icon="search">Search</Btn>
          <Btn variant="ghost" onClick={() => { setDraft(NONE); setApplied(NONE) }}>Clear</Btn>
        </div>
      </form>

      <Panel className="min-h-0 flex-1" bodyClass="flex min-h-0 flex-1 flex-col p-0"
        title={`${shown.length} check${shown.length === 1 ? '' : 's'}`} icon="history">
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 border-b border-[#eef0f4] bg-[#f8f9fd]">
              <tr>
                <th className={th}>Checked</th><th className={th}>Patient</th><th className={th}>Visit</th><th className={th}>Insurance</th>
                <th className={th}>Result</th><th className={th}>Run by</th><th className={th}>Outside calls</th><th className={th}><span className="sr-only">Open</span></th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-secondary">No checks match these filters.</td></tr>}
              {pageItems.map(({ a, status, checked, insurance, reason }) => (
                <tr key={a.id} className="border-b border-[#f1f2f6] align-top last:border-0 hover:bg-[#f6f7fe]">
                  <td className="whitespace-nowrap px-4 py-2 text-slate-700">{when(checked)}</td>
                  <td className="px-4 py-2">
                    <div className="font-semibold text-slate-800">{a.patientName}</div>
                    <div className="text-[11.5px] text-secondary">born {day(a.draft.dob)}</div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2">
                    <div className="text-slate-700">{day(a.serviceDate)}</div>
                    <div className="font-mono text-[11px] text-secondary">{a.id}</div>
                  </td>
                  <td className="px-4 py-2 text-slate-700">{insurance}</td>
                  <td className="max-w-[220px] px-4 py-2">
                    <ApptPill status={status} />
                    {reason && <div className="mt-0.5 text-[11.5px] leading-snug text-secondary">{reason}</div>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2 text-slate-700">{a.enteredBy}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-slate-700">{status === 'verifying' ? '270 sent' : '270 / 271'}</td>
                  <td className="px-4 py-2 text-right">
                    <button type="button" onClick={() => navigate(`/eva/visits/${a.id}`)} className="font-semibold text-primary hover:underline">Open</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 px-4 pb-3"><Pager {...pagerProps} noun="checks" /></div>
      </Panel>
    </Page>
  )
}
