/* Ari · Requests: prior-auth requests from Cody and Victor, in one table like Cody and EVA.
   Review required → Send (to the payer through the clearinghouse) · Review requested → waiting ·
   Approved / Denied → the payer's answer; a denial is reappealed from Victor. */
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
import { AUTH_WORD, bySource, list, send, sendToCody, type AuthRecord, type AuthStatus } from './priorAuth'
import { bySource as caseFor } from '../victor/denials'
import { linksFor } from '../pipeline/links'
import { GROUP_LABEL, ariGroup, groupParam } from '../pipeline/groups'
import { ViewChip } from '../components/common/ViewChip'

export const AUTH_TONE: Record<AuthStatus, Tone> = { review_required: 'warn', review_requested: 'info', approved: 'good', denied: 'bad', final_coding: 'info' }
export function AuthPill({ status }: { status: AuthStatus }) {
  return <Pill tone={AUTH_TONE[status]} dot>{AUTH_WORD[status]}</Pill>
}
export const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** Where the request came from (Cody or Victor) and the patient's eligibility in EVA. */
export function ariTeammates(r: AuthRecord): TeammateLink[] {
  return linksFor('ari', r.id)
}

type Filter = '' | AuthStatus
const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'All statuses' }, { value: 'review_required', label: 'Review required' }, { value: 'review_requested', label: 'Review requested' },
  { value: 'approved', label: 'Approved' }, { value: 'denied', label: 'Denied' }, { value: 'final_coding', label: 'Final coding' },
]

export default function AriHome() {
  const navigate = useNavigate()
  const { me } = useMe()
  const [params, setParams] = useSearchParams()
  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<Filter>(() => (FILTERS.some((f) => f.value === params.get('status')) ? (params.get('status') as Filter) : ''))
  const [q, setQ] = useState('')
  const [toast, setToast] = useState('')

  // a link from a Cody note opens its request
  const source = params.get('source')
  useEffect(() => {
    if (!source) return
    const r = bySource(source)
    if (r) navigate(`/ari/requests/${r.id}`, { replace: true })
  }, [source, navigate])

  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t) }, [toast])

  const rows = useMemo(() => list(), [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const view = groupParam(params.get('view'))
  const shown = rows.filter((r) => (!view || ariGroup(r) === view) && (!filter || r.status === filter) &&
    (!q.trim() || `${r.id} ${r.patientName} ${r.mrn} ${r.cpt} ${r.cptDesc}`.toLowerCase().includes(q.trim().toLowerCase())))
  const { pageItems, pagerProps, setPage } = usePaged(shown)
  useEffect(() => setPage(1), [filter, q, view, setPage])
  // the address decides the filter, so Back or a link from another list never leaves an old one on
  const urlStatus = params.get('status') ?? ''
  useEffect(() => setFilter(FILTERS.some((f) => f.value === urlStatus) ? (urlStatus as Filter) : ''), [urlStatus])
  const pickFilter = (v: Filter) => { setFilter(v); setParams(v ? { status: v } : {}) }
  const open = (id: string) => navigate(`/ari/requests/${id}`)
  const th = 'whitespace-nowrap px-3 py-2.5 text-left text-[12px] font-medium text-slate-500'

  return (
    <Page>
      <div className="shrink-0"><TeammateTabs id="ari" /></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, patient, MRN or CPT" aria-label="Search requests"
            className="h-9 w-64 rounded-md border border-slate-300 bg-white pl-8 pr-3 text-[13px] focus:border-[#3346d3] focus:outline-none" />
        </div>
        <div className="w-[210px]">
          <Dropdown value={filter} onChange={(v) => pickFilter(v as Filter)} searchPlaceholder="Search status"
            options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${rows.filter((r) => !f.value || r.status === f.value).length})` }))} />
        </div>
        {view && <ViewChip label={GROUP_LABEL[view]} onClear={() => setParams({})} />}
        {toast && <span role="status" className="ml-auto rounded-md bg-emerald-50 px-3 py-1.5 text-[12.5px] font-medium text-emerald-700">{toast}</span>}
      </div>
      <Panel className="min-h-0 flex-1" bodyClass="flex min-h-0 flex-1 flex-col p-0">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px] rt-md-3 rt-md-5 rt-md-6 rt-sm-1 rt-sm-4 rt-sm-8">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className={th}>ID</th><th className={th}>Patient</th><th className={th}>Service date</th><th className={th}>CPT procedure</th>
                <th className={th}>Teammates</th><th className={th}>Status</th><th className={th + ' text-right'}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-[13px] text-secondary">No prior-auth requests here.</td></tr>}
              {pageItems.map((r) => (
                <tr key={r.id} tabIndex={0} onClick={() => open(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') open(r.id) }}
                  className="cursor-pointer border-b border-[#f1f2f6] last:border-0 hover:bg-[#f6f7fe] focus:bg-[#f6f7fe] focus:outline-none">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">{r.id}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 leading-tight"><div className="text-slate-800">{r.patientName}</div><div className="text-[11px] text-slate-500">MRN {r.mrn}</div></td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">{day(r.serviceDate)}</td>
                  <td className="max-w-[240px] px-3 py-1.5 leading-tight" title={r.cptDesc}>
                    <div className="font-mono text-[12.5px] font-semibold text-slate-900">{r.cpt}</div>
                    <div className="truncate text-[11px] text-slate-500">{r.cptDesc}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2"><TeammateTags links={ariTeammates(r)} /></td>
                  <td className="whitespace-nowrap px-3 py-2"><AuthPill status={r.status} /></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    {r.status === 'review_required' && !r.doctorSign && <Btn size="sm" variant="soft" onClick={() => navigate(`/ari/requests/${r.id}`)}>Doctor to sign</Btn>}
                    {r.status === 'review_required' && r.doctorSign && <Btn size="sm" onClick={() => { send(r.id, me?.name ?? 'Prior auth specialist'); setTick((x) => x + 1); setToast(`${r.id} sent to ${r.payer}`) }}>Send</Btn>}
                    {r.status === 'review_requested' && <span className="text-[12.5px] text-secondary">Waiting for payer…</span>}
                    {r.status === 'approved' && r.source === 'Cody' && <Btn size="sm" variant="soft" className="mr-3" onClick={() => { sendToCody(r.id, me?.name ?? 'Prior auth specialist'); setTick((x) => x + 1); setToast(`${r.id} sent to Cody for final coding`) }}>Send to Cody</Btn>}
                    {r.status === 'denied' && <button type="button" onClick={() => { const v = caseFor(r.id); navigate(v ? `/victor/cases/${v.id}` : '/victor') }} className="mr-3 text-[12.5px] font-medium text-[#3346d3] hover:underline">Reappeal in Victor</button>}
                    {r.status !== 'review_required' && r.status !== 'review_requested' && <button type="button" onClick={() => open(r.id)} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">View</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 px-4 pb-3"><Pager {...pagerProps} noun="requests" /></div>
      </Panel>
    </Page>
  )
}
