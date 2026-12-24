/* EVA landing: the receptionist's appointments. ID | Patient name | MRN | Service date | Status | Actions.
   Click a row to open its preview; "Check eligibility" opens the form. */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Icon, Page, Panel, Pill, type Tone } from '../admin/ui'
import { Btn } from './kit'
import { Pager, usePaged } from '../components/common/Pager'
import { cn } from '../utils/cn'
import { EvaNav } from './EvaNav'
import { Dropdown } from './ui'
import { OUTCOME_WORD, isEmergency, list, remove, statusOf, todayIso, type ApptStatus } from './frontdesk'
import { day } from './words'
import { evaTeammates } from './teammates'
import { TeammateTags } from '../cody/CodyHome'

export const STATUS_TONE: Record<ApptStatus, Tone> = {
  draft: 'neutral', verifying: 'info', eligible: 'good', expired: 'warn', exhausted: 'warn', not_eligible: 'bad',
}
export function ApptPill({ status }: { status: ApptStatus }) {
  return <Pill tone={STATUS_TONE[status]} dot>{OUTCOME_WORD[status]}</Pill>
}

type Filter = '' | ApptStatus | 'rejected'
const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'All statuses' }, { value: 'draft', label: 'Draft' }, { value: 'verifying', label: 'Verifying' },
  { value: 'eligible', label: 'Eligible' }, { value: 'rejected', label: 'Rejected (any)' }, { value: 'expired', label: 'Expired' },
  { value: 'exhausted', label: 'Exhausted' }, { value: 'not_eligible', label: 'Not eligible' },
]
const REJECTED = ['expired', 'exhausted', 'not_eligible']
/** Views the dashboard cards open: ?view=upcoming or ?view=emergency. */
const VIEWS = { upcoming: 'Upcoming visits', emergency: 'Emergency visits' } as const
type View = keyof typeof VIEWS
const matches = (f: Filter, s: ApptStatus) => !f || (f === 'rejected' ? REJECTED.includes(s) : s === f)

export default function EvaHome() {
  const navigate = useNavigate()
  const [tick, setTick] = useState(0)
  const [params, setParams] = useSearchParams()
  const view = (params.get('view') ?? '') in VIEWS ? (params.get('view') as View) : null
  const [filter, setFilter] = useState<Filter>(() => (FILTERS.some((f) => f.value === params.get('status')) ? (params.get('status') as Filter) : ''))
  const [q, setQ] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const [choose, setChoose] = useState(false)

  // refresh while a check is running so "Verifying…" turns into the answer
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])

  const rows = useMemo(() => list().map((a) => ({ ...a, status: statusOf(a) })), [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const today = todayIso()
  const inView = (r: (typeof rows)[number]) => !view || (view === 'upcoming' ? r.serviceDate >= today : isEmergency(r))
  const shown = rows.filter((r) => inView(r) && matches(filter, r.status) &&
    (!q.trim() || `${r.id} ${r.patientName} ${r.mrn}`.toLowerCase().includes(q.trim().toLowerCase())))
  const { pageItems, pagerProps, setPage } = usePaged(shown)
  useEffect(() => setPage(1), [filter, q, view, setPage])

  // the address decides the filter, so Back or a link from another list never leaves an old one on
  const urlStatus = params.get('status') ?? ''
  useEffect(() => setFilter(FILTERS.some((f) => f.value === urlStatus) ? (urlStatus as Filter) : ''), [urlStatus])
  const pickFilter = (v: Filter) => { setFilter(v); setParams({ ...(view ? { view } : {}), ...(v ? { status: v } : {}) }) }

  const th = 'px-4 py-2.5 text-left text-[12px] font-medium text-slate-500'
  return (
    <Page>
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-3">
        <div className="max-w-full flex-1"><EvaNav /></div>
        <div className="mb-2 ml-auto"><Btn onClick={() => setChoose(true)}>Check eligibility</Btn></div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, patient or MRN" aria-label="Search appointments"
            className="h-9 w-64 rounded-md border border-slate-300 bg-white pl-8 pr-3 text-[13px] focus:border-[#3346d3] focus:outline-none" />
        </div>
        <div className="w-[180px]">
          <Dropdown value={filter} onChange={(v) => pickFilter(v as Filter)} searchPlaceholder="Search status"
            options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${rows.filter((r) => inView(r) && matches(f.value, r.status)).length})` }))} />
        </div>
        {view && (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#c9cff5] bg-[#eef0fd] pl-3 pr-1.5 text-[12.5px] font-medium text-[#3346d3]">
            {VIEWS[view]}
            <button type="button" aria-label={`Clear ${VIEWS[view]}`} onClick={() => setParams({})} className="grid h-6 w-6 place-items-center rounded hover:bg-white">
              <Icon name="close" className="text-[16px]" />
            </button>
          </span>
        )}
      </div>
      {choose && <ChoosePatient onClose={() => setChoose(false)} onPick={(t) => navigate(`/eva/new?type=${t}`)} />}      <Panel className="min-h-0 flex-1" bodyClass="flex min-h-0 flex-1 flex-col p-0">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px] rt-md-3 rt-md-5 rt-sm-1 rt-sm-4">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr><th className={th}>ID</th><th className={th}>Patient name</th><th className={th}>MRN</th><th className={th}>Service date</th><th className={th}>Teammates</th><th className={th}>Status</th><th className={cn(th, 'text-right')}>Actions</th></tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-[13px] text-secondary">{view ? `No ${VIEWS[view].toLowerCase()} right now.` : <>No appointments here yet. Use “Check eligibility” to add one.</>}</td></tr>
              )}
              {pageItems.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => navigate(`/eva/visits/${r.id}`)}
                  onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/eva/visits/${r.id}`) }}
                  tabIndex={0}
                  className="cursor-pointer border-b border-[#f1f2f6] last:border-0 hover:bg-[#f6f7fe] focus:bg-[#f6f7fe] focus:outline-none"
                >
                  <td className="px-4 py-2 text-[13px] font-medium text-slate-900">{r.id}</td>
                  <td className="px-4 py-2 text-slate-800">{r.patientName}</td>
                  <td className="px-4 py-2 text-slate-600">{r.mrn}</td>
                  <td className="px-4 py-2 text-slate-600">{day(r.serviceDate)}</td>
                  <td className="px-4 py-2"><TeammateTags links={evaTeammates(r)} /></td>
                  <td className="px-4 py-2"><ApptPill status={r.status} /></td>
                  <td className="px-4 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    {confirm === r.id ? (
                      <span className="inline-flex items-center gap-1.5 text-[12px]">
                        Delete?
                        <button type="button" className="font-semibold text-red-600 hover:underline" onClick={() => { remove(r.id); setConfirm(null); setTick((x) => x + 1) }}>Yes</button>
                        <button type="button" className="text-secondary hover:underline" onClick={() => setConfirm(null)}>No</button>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-3">
                        <button type="button" onClick={() => navigate(`/eva/visits/${r.id}`)} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">
                          View
                        </button>
                        <button type="button" onClick={() => setConfirm(r.id)} className="text-[12.5px] font-medium text-slate-500 hover:text-red-600 hover:underline">
                          Delete
                        </button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 px-4 pb-3"><Pager {...pagerProps} noun="appointments" /></div>
      </Panel>
    </Page>
  )
}

/** Check eligibility → first choose who it's for. */
function ChoosePatient({ onClose, onPick }: { onClose: () => void; onPick: (t: 'new' | 'existing') => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  const opt = (t: 'new' | 'existing', title: string, sub: string) => (
    <button type="button" onClick={() => onPick(t)}
      className="flex w-full flex-col items-start gap-0.5 rounded-md border border-slate-300 px-4 py-3 text-left transition-colors hover:border-[#3346d3] hover:bg-[#f5f6fe] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3346d3]/30">
      <span className="text-[14px] font-semibold text-slate-900">{title}</span>
      <span className="text-[12.5px] text-slate-500">{sub}</span>
    </button>
  )
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/30 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="choose-title" className="w-full max-w-[400px] rounded-lg bg-white p-5 shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <h2 id="choose-title" className="text-[16px] font-semibold text-slate-900">Check eligibility</h2>
        <p className="mt-0.5 text-[13px] text-slate-500">Who is the check for?</p>
        <div className="mt-4 flex flex-col gap-2.5">
          {opt('new', 'New patient', 'Register someone who isn\'t in the system yet.')}
          {opt('existing', 'Existing patient', 'Pick a patient who already has a record.')}
        </div>
        <div className="mt-4 flex justify-end"><Btn variant="ghost" onClick={onClose}>Cancel</Btn></div>
      </div>
    </div>
  )
}