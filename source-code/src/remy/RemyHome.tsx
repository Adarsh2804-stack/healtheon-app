/* Remy · Payments: only claims the clearinghouse accepted (from Clara), in one table like EVA, Cody, Ari and Clara.
   Waiting for ERA → Human review (Review button) → Posted, or Posting rejected (the flow ends). */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Icon, Page, Panel, Pill, type Tone } from '../admin/ui'
import { Btn } from '../eva/kit'
import { Dropdown } from '../eva/ui'
import { day } from '../eva/words'
import { Pager, usePaged } from '../components/common/Pager'
import { TeammateTabs } from '../components/chat/TeammateAsk'
import { TeammateTags } from '../cody/CodyHome'
import type { TeammateLink } from '../cody/coding'
import { usd } from '../ari/AriHome'
import { list, POST_WORD, totals, type PostRecord, type PostStatus } from './posting'
import { linksFor } from '../pipeline/links'

export const POST_TONE: Record<PostStatus, Tone> = { era_pending: 'info', review: 'warn', posted: 'good', rejected: 'bad' }
export function PostPill({ status }: { status: PostStatus }) {
  return <Pill tone={POST_TONE[status]} dot>{POST_WORD[status]}</Pill>
}

/** The claim this payment belongs to (Clara). */
export function remyTeammates(r: PostRecord): TeammateLink[] {
  return linksFor('remy', r.id)
}

type Filter = '' | PostStatus
const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'All statuses' }, { value: 'era_pending', label: 'Waiting for ERA' }, { value: 'review', label: 'Human review' },
  { value: 'posted', label: 'Posted' }, { value: 'rejected', label: 'Posting rejected' },
]

export default function RemyHome() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<Filter>(() => (FILTERS.some((f) => f.value === params.get('status')) ? (params.get('status') as Filter) : ''))
  const [q, setQ] = useState('')

  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])

  const rows = useMemo(() => list(), [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = rows.filter((r) => (!filter || r.status === filter) &&
    (!q.trim() || `${r.id} ${r.claimId} ${r.patientName} ${r.mrn} ${r.payer}`.toLowerCase().includes(q.trim().toLowerCase())))
  const { pageItems, pagerProps, setPage } = usePaged(shown)
  useEffect(() => setPage(1), [filter, q, setPage])
  // the address decides the filter, so Back or a link from another list never leaves an old one on
  const urlStatus = params.get('status') ?? ''
  useEffect(() => setFilter(FILTERS.some((f) => f.value === urlStatus) ? (urlStatus as Filter) : ''), [urlStatus])
  const pickFilter = (v: Filter) => { setFilter(v); setParams(v ? { status: v } : {}) }
  const open = (id: string) => navigate(`/remy/posting/${id}`)
  const th = 'whitespace-nowrap px-3 py-2.5 text-left text-[12px] font-medium text-slate-500'

  return (
    <Page>
      <div className="shrink-0"><TeammateTabs id="remy" /></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, claim, patient or payer" aria-label="Search payments"
            className="h-9 w-64 rounded-md border border-slate-300 bg-white pl-8 pr-3 text-[13px] focus:border-[#3346d3] focus:outline-none" />
        </div>
        <div className="w-[220px]">
          <Dropdown value={filter} onChange={(v) => pickFilter(v as Filter)} searchPlaceholder="Search status"
            options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${rows.filter((r) => !f.value || r.status === f.value).length})` }))} />
        </div>
      </div>
      <Panel className="min-h-0 flex-1" bodyClass="flex min-h-0 flex-1 flex-col p-0">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px] rt-md-3 rt-md-4 rt-md-7 rt-sm-1 rt-sm-5 rt-sm-6 rt-sm-9">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className={th}>ID</th><th className={th}>Patient</th><th className={th}>Claim</th><th className={th}>Payer</th>
                <th className={th + ' text-right'}>Billed</th><th className={th + ' text-right'}>Paid</th><th className={th}>Teammates</th><th className={th}>Status</th><th className={th + ' text-right'}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-[13px] text-secondary">No payments yet. Claims show here once the clearinghouse accepts them.</td></tr>}
              {pageItems.map((r) => (
                <tr key={r.id} tabIndex={0} onClick={() => open(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') open(r.id) }}
                  className="cursor-pointer border-b border-[#f1f2f6] last:border-0 hover:bg-[#f6f7fe] focus:bg-[#f6f7fe] focus:outline-none">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">{r.id}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 leading-tight"><div className="text-slate-800">{r.patientName}</div><div className="text-[11px] text-slate-500">MRN {r.mrn} · {day(r.serviceDate)}</div></td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">{r.claimId}</td>
                  <td className="max-w-[160px] truncate px-3 py-2 text-slate-600" title={r.payer}>{r.payer}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-800">{usd(r.billed)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-800">{r.era ? usd(totals(r.era).paid) : <span className="text-slate-400">—</span>}</td>
                  <td className="whitespace-nowrap px-3 py-2"><TeammateTags links={remyTeammates(r)} /></td>
                  <td className="whitespace-nowrap px-3 py-2"><PostPill status={r.status} /></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    {r.status === 'review' && <Btn size="sm" onClick={() => open(r.id)}>Review</Btn>}
                    {r.status === 'era_pending' && <span className="text-[12.5px] text-secondary">Waiting for ERA…</span>}
                    {(r.status === 'posted' || r.status === 'rejected') && <button type="button" onClick={() => open(r.id)} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">View</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 px-4 pb-3"><Pager {...pagerProps} noun="payments" /></div>
      </Panel>
    </Page>
  )
}
