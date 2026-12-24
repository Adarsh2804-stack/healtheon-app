/* Clara · Claims: claims built from Cody's coded notes, in one table like EVA, Cody and Ari.
   Ready for review → Approve / Reject (in the preview) · Approved → Submit to clearinghouse ·
   Submitted → the clearinghouse answers: Accepted, or Rejected by clearinghouse (edit and review again). */
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Icon, Page, Panel, Pill, type Tone } from '../admin/ui'
import { useMe } from '../admin/access'
import { Btn } from '../eva/kit'
import { Dropdown } from '../eva/ui'
import { day } from '../eva/words'
import { Pager, usePaged } from '../components/common/Pager'
import { TeammateTabs } from '../components/chat/TeammateAsk'
import { TeammateTags } from '../cody/CodyHome'
import type { TeammateLink } from '../cody/coding'
import { usd } from '../ari/AriHome'
import { CLAIM_WORD, list, submit, type ClaimRecord, type ClaimStatus } from './claims'
import { linksFor } from '../pipeline/links'
import { GROUP_LABEL, claraGroup, groupParam } from '../pipeline/groups'
import { ViewChip } from '../components/common/ViewChip'

export const CLAIM_TONE: Record<ClaimStatus, Tone> = { ready: 'warn', approved: 'info', submitted: 'info', accepted: 'good', rejected: 'bad', ch_rejected: 'bad' }
export function ClaimPill({ status }: { status: ClaimStatus }) {
  return <Pill tone={CLAIM_TONE[status]} dot>{CLAIM_WORD[status]}</Pill>
}

/** Where the claim came from: Cody's note, Ari's prior auth and EVA's eligibility. */
export function claraTeammates(c: ClaimRecord): TeammateLink[] {
  return linksFor('clara', c.id)
}

type Filter = '' | ClaimStatus
const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'All statuses' }, { value: 'ready', label: 'Ready for review' }, { value: 'approved', label: 'Approved' },
  { value: 'submitted', label: 'Submitted' }, { value: 'accepted', label: 'Accepted' }, { value: 'ch_rejected', label: 'Rejected by clearinghouse' }, { value: 'rejected', label: 'Rejected' },
]

export default function ClaraHome() {
  const navigate = useNavigate()
  const { me, can } = useMe()
  const [params, setParams] = useSearchParams()
  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<Filter>(() => (FILTERS.some((f) => f.value === params.get('status')) ? (params.get('status') as Filter) : ''))
  const [q, setQ] = useState('')
  const [toast, setToast] = useState('')

  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t) }, [toast])

  const rows = useMemo(() => list(), [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const view = groupParam(params.get('view'))
  const shown = rows.filter((r) => (!view || claraGroup(r) === view) && (!filter || r.status === filter) &&
    (!q.trim() || `${r.id} ${r.patientName} ${r.mrn} ${r.payer} ${r.lines.map((l) => l.code).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())))
  const { pageItems, pagerProps, setPage } = usePaged(shown)
  useEffect(() => setPage(1), [filter, q, view, setPage])
  // the address decides the filter, so Back or a link from another list never leaves an old one on
  const urlStatus = params.get('status') ?? ''
  useEffect(() => setFilter(FILTERS.some((f) => f.value === urlStatus) ? (urlStatus as Filter) : ''), [urlStatus])
  const pickFilter = (v: Filter) => { setFilter(v); setParams(v ? { status: v } : {}) }
  const open = (id: string) => navigate(`/clara/claims/${id}`)
  const th = 'whitespace-nowrap px-3 py-2.5 text-left text-[12px] font-medium text-slate-500'

  return (
    <Page>
      <div className="shrink-0"><TeammateTabs id="clara" /></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, patient, MRN, payer or CPT" aria-label="Search claims"
            className="h-9 w-64 rounded-md border border-slate-300 bg-white pl-8 pr-3 text-[13px] focus:border-[#3346d3] focus:outline-none" />
        </div>
        <div className="w-[240px]">
          <Dropdown value={filter} onChange={(v) => pickFilter(v as Filter)} searchPlaceholder="Search status"
            options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${rows.filter((r) => !f.value || r.status === f.value).length})` }))} />
        </div>
        {view && <ViewChip label={GROUP_LABEL[view]} onClear={() => setParams({})} />}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {toast && <span role="status" className="rounded-md bg-emerald-50 px-3 py-1.5 text-[12.5px] font-medium text-emerald-700">{toast}</span>}
          {can('claims', 'edit') && <Btn onClick={() => navigate('/clara/new')}>New claim</Btn>}
        </div>
      </div>
      <Panel className="min-h-0 flex-1" bodyClass="flex min-h-0 flex-1 flex-col p-0">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px] rt-md-3 rt-md-5 rt-md-7 rt-sm-1 rt-sm-4 rt-sm-6 rt-sm-9">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className={th}>ID</th><th className={th}>Patient</th><th className={th}>Service date</th><th className={th}>Payer</th>
                <th className={th}>CPT</th><th className={th + ' text-right'}>Charges</th><th className={th}>Teammates</th><th className={th}>Status</th><th className={th + ' text-right'}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-[13px] text-secondary">No claims here. Coded notes appear when Cody sends them to Clara, or use “New claim”.</td></tr>}
              {pageItems.map((r) => (
                <tr key={r.id} tabIndex={0} onClick={() => open(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') open(r.id) }}
                  className="cursor-pointer border-b border-[#f1f2f6] last:border-0 hover:bg-[#f6f7fe] focus:bg-[#f6f7fe] focus:outline-none">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">{r.id}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 leading-tight"><div className="text-slate-800">{r.patientName}</div><div className="text-[11px] text-slate-500">MRN {r.mrn}</div></td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">{day(r.serviceDate)}</td>
                  <td className="max-w-[150px] truncate px-3 py-2 text-slate-600" title={r.payer}>{r.payer}</td>
                  <td className="max-w-[130px] truncate px-3 py-2 font-mono text-[12.5px] font-semibold text-slate-900" title={r.lines.map((l) => `${l.code} ${l.desc}`).join('\n')}>{r.lines.map((l) => l.code).join(', ')}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-800">{usd(r.total)}</td>
                  <td className="whitespace-nowrap px-3 py-2"><TeammateTags links={claraTeammates(r)} /></td>
                  <td className="whitespace-nowrap px-3 py-2"><ClaimPill status={r.status} /></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    {r.status === 'ready' && <Btn size="sm" onClick={() => open(r.id)}>Review</Btn>}
                    {r.status === 'approved' && <Btn size="sm" onClick={() => { submit(r.id, me?.name ?? 'Medical biller'); setTick((x) => x + 1); setToast(`${r.id} submitted to the clearinghouse`) }}>Submit</Btn>}
                    {r.status === 'submitted' && <span className="text-[12.5px] text-secondary">Waiting for clearinghouse…</span>}
                    {r.status === 'ch_rejected' && <button type="button" onClick={() => open(r.id)} className="mr-3 text-[12.5px] font-medium text-[#3346d3] hover:underline">Fix</button>}
                    {r.status !== 'ready' && r.status !== 'submitted' && <button type="button" onClick={() => open(r.id)} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">View</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 px-4 pb-3"><Pager {...pagerProps} noun="claims" /></div>
      </Panel>
    </Page>
  )
}
