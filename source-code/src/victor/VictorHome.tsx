/* Victor · Denials: clearinghouse rejections from Clara and prior-auth denials from Ari, in one table like the other teammates.
   Review required (Review button) → Appeal sent → Overturned / Upheld, or Dropped. */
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
import { CASE_WORD, list, type CaseStatus, type DenialCase } from './denials'
import { linksFor } from '../pipeline/links'
import { GROUP_LABEL, groupParam, victorGroup } from '../pipeline/groups'
import { ViewChip } from '../components/common/ViewChip'

export const CASE_TONE: Record<CaseStatus, Tone> = { review: 'warn', appealed: 'info', overturned: 'good', upheld: 'bad', dropped: 'neutral' }
export function CasePill({ status }: { status: CaseStatus }) {
  return <Pill tone={CASE_TONE[status]} dot>{CASE_WORD[status]}</Pill>
}
export const codeWord = (c: DenialCase) => c.codes.map((x) => `${x.group}-${x.carc}`).join(', ')

/** Where the denial came from: Clara's claim or Ari's prior auth. */
export function victorTeammates(c: DenialCase): TeammateLink[] {
  return linksFor('victor', c.id)
}

type Filter = '' | CaseStatus
const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'All statuses' }, { value: 'review', label: 'Review required' }, { value: 'appealed', label: 'Appeal sent' },
  { value: 'overturned', label: 'Overturned' }, { value: 'upheld', label: 'Upheld' }, { value: 'dropped', label: 'Dropped' },
]

export default function VictorHome() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<Filter>(() => (FILTERS.some((f) => f.value === params.get('status')) ? (params.get('status') as Filter) : ''))
  const [src, setSrc] = useState(() => (['Clara', 'Ari'].includes(params.get('source') ?? '') ? params.get('source')! : ''))
  const [q, setQ] = useState('')

  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])

  const rows = useMemo(() => list(), [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const view = groupParam(params.get('view'))
  const shown = rows.filter((r) => (!view || victorGroup(r) === view) && (!filter || r.status === filter) && (!src || r.source === src) &&
    (!q.trim() || `${r.id} ${r.sourceId} ${r.patientName} ${r.mrn} ${r.payer} ${codeWord(r)}`.toLowerCase().includes(q.trim().toLowerCase())))
  const { pageItems, pagerProps, setPage } = usePaged(shown)
  useEffect(() => setPage(1), [filter, src, q, view, setPage])
  // the address decides the filter, so Back or a link from another list never leaves an old one on
  const urlStatus = params.get('status') ?? ''
  useEffect(() => setFilter(FILTERS.some((f) => f.value === urlStatus) ? (urlStatus as Filter) : ''), [urlStatus])
  const urlSource = params.get('source') ?? ''
  useEffect(() => setSrc(['Clara', 'Ari'].includes(urlSource) ? urlSource : ''), [urlSource])
  const pick = (status: Filter, source: string) => {
    setFilter(status); setSrc(source)
    const p: Record<string, string> = {}
    if (status) p.status = status
    if (source) p.source = source
    setParams(p)
  }
  const open = (id: string) => navigate(`/victor/cases/${id}`)
  const th = 'whitespace-nowrap px-3 py-2.5 text-left text-[12px] font-medium text-slate-500'

  return (
    <Page>
      <div className="shrink-0"><TeammateTabs id="victor" /></div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, patient, payer or code" aria-label="Search denials"
            className="h-9 w-64 rounded-md border border-slate-300 bg-white pl-8 pr-3 text-[13px] focus:border-[#3346d3] focus:outline-none" />
        </div>
        <div className="w-[210px]">
          <Dropdown value={filter} onChange={(v) => pick(v as Filter, src)} searchPlaceholder="Search status"
            options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${rows.filter((r) => !f.value || r.status === f.value).length})` }))} />
        </div>
        <div className="w-[190px]">
          <Dropdown value={src} onChange={(v) => pick(filter, v)} searchPlaceholder="Search source"
            options={[{ value: '', label: 'All sources' }, { value: 'Clara', label: `Claims · Clara (${rows.filter((r) => r.source === 'Clara').length})` }, { value: 'Ari', label: `Prior auth · Ari (${rows.filter((r) => r.source === 'Ari').length})` }]} />
        </div>
        {view && <ViewChip label={GROUP_LABEL[view]} onClear={() => setParams({})} />}
      </div>
      <Panel className="min-h-0 flex-1" bodyClass="flex min-h-0 flex-1 flex-col p-0">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px] rt-md-3 rt-md-4 rt-md-7 rt-sm-1 rt-sm-5 rt-sm-6 rt-sm-9">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className={th}>ID</th><th className={th}>Patient</th><th className={th}>Denied</th><th className={th}>Payer</th>
                <th className={th}>Denial code</th><th className={th + ' text-right'}>At stake</th><th className={th}>Teammates</th><th className={th}>Status</th><th className={th + ' text-right'}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && <tr><td colSpan={9} className="px-4 py-10 text-center text-[13px] text-secondary">No denials here. Claims the clearinghouse rejects and prior auths a payer denies show up here.</td></tr>}
              {pageItems.map((r) => (
                <tr key={r.id} tabIndex={0} onClick={() => open(r.id)} onKeyDown={(e) => { if (e.key === 'Enter') open(r.id) }}
                  className="cursor-pointer border-b border-[#f1f2f6] last:border-0 hover:bg-[#f6f7fe] focus:bg-[#f6f7fe] focus:outline-none">
                  <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">{r.id}</td>
                  <td className="whitespace-nowrap px-3 py-1.5 leading-tight"><div className="text-slate-800">{r.patientName}</div><div className="text-[11px] text-slate-500">MRN {r.mrn}</div></td>
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">{day(new Date(r.deniedAt).toISOString().slice(0, 10))}</td>
                  <td className="max-w-[150px] truncate px-3 py-2 text-slate-600" title={r.payer}>{r.payer}</td>
                  <td className="max-w-[190px] px-3 py-1.5 leading-tight" title={r.codes.map((x) => `${x.group}-${x.carc}${x.rarc ? ` / ${x.rarc}` : ''}: ${x.text}`).join('\n')}>
                    <div className="font-mono text-[12.5px] font-semibold text-slate-900">{codeWord(r)}</div>
                    <div className="truncate text-[11px] text-slate-500">{r.category}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-800">{usd(r.amount)}</td>
                  <td className="whitespace-nowrap px-3 py-2"><TeammateTags links={victorTeammates(r)} /></td>
                  <td className="whitespace-nowrap px-3 py-2"><CasePill status={r.status} /></td>
                  <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                    {r.status === 'review' && <Btn size="sm" onClick={() => open(r.id)}>Review</Btn>}
                    {r.status === 'appealed' && <span className="text-[12.5px] text-secondary">Waiting for payer…</span>}
                    {r.status !== 'review' && r.status !== 'appealed' && <button type="button" onClick={() => open(r.id)} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">View</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 px-4 pb-3"><Pager {...pagerProps} noun="denials" /></div>
      </Panel>
    </Page>
  )
}
