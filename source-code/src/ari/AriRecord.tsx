/* Ari · request preview. Kept simple:
   - header: patient, status, visit facts, linked teammates;
   - one line that says where the request stands, with the next action (Send · a denial is reappealed in Victor);
   - left: the request (procedure, diagnoses, payer…), editable before it is sent;
   - right: the payer's answer and the request's activity. */
import { RecordHeader } from '../components/layout/RecordHeader'
import { RecordLog } from '../components/common/RecordLog'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon, Page } from '../admin/ui'
import { useMe } from '../admin/access'
import { Btn } from '../eva/kit'
import { Dropdown, ErrorBox } from '../eva/ui'
import { day } from '../eva/words'
import { cn } from '../utils/cn'
import { TeammateTags } from '../cody/CodyHome'
import { codeCatalog } from '../cody/coding'
import { AUTH_CPT, doctorSign, edit, get, send, sendToCody, type AuthEdit, type AuthRecord } from './priorAuth'
import { bySource as caseFor } from '../victor/denials'
import { AuthPill, ariTeammates, usd } from './AriHome'

const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The request's progress: 7 steps, each with the time it finished. */
type StepState = 'done' | 'current' | 'bad' | 'todo'
/** Stage codes (SA-1…SA-6) and the standard each stage follows: Da Vinci FHIR (CRD, DTR, PAS) and the HIPAA X12 278. */
function stepsOf(r: AuthRecord): { code: string; label: string; std: string; state: StepState; at?: number }[] {
  const t0 = r.createdAt
  const sent = r.status !== 'review_required'
  const answered = !!r.response
  const denied = r.response?.decision === 'denied'
  return [
    { code: 'SA-1', label: 'Discovery', std: 'FHIR CRD', state: 'done', at: t0 },
    { code: 'SA-2', label: 'Documentation', std: 'FHIR DTR', state: 'done', at: t0 + 60_000 },
    { code: 'SA-3', label: 'Reasoning', std: 'Payer policy', state: 'done', at: t0 + 120_000 },
    { code: '', label: 'Human gate', std: 'HIPAA · human review', state: sent ? 'done' : 'current', at: sent ? r.sentAt ?? undefined : undefined },
    { code: 'SA-4', label: 'Submission', std: 'X12 278 · FHIR PAS', state: sent ? 'done' : 'todo', at: sent ? r.sentAt ?? undefined : undefined },
    { code: 'SA-5', label: 'Tracking', std: 'X12 278 status', state: answered ? 'done' : sent ? 'current' : 'todo', at: r.response?.at },
    { code: 'SA-6', label: 'Resolution', std: 'X12 278 response', state: answered ? (denied ? 'bad' : 'done') : 'todo', at: r.response?.at },
  ]
}

function StepDot({ state, n, small }: { state: StepState; n: number; small?: boolean }) {
  return (
    <span className={cn('relative grid shrink-0 place-items-center rounded-full border font-medium', small ? 'h-6 w-6 text-[11px]' : 'h-7 w-7 text-[12px]',
      state === 'done' ? 'border-emerald-600 bg-emerald-600 text-white'
        : state === 'bad' ? 'border-red-500 bg-red-500 text-white'
        : state === 'current' ? 'border-[#3346d3] bg-white text-[#3346d3] ring-4 ring-[#3346d3]/10'
        : 'border-slate-300 bg-white text-slate-400')}>
      {state === 'done' ? <Icon name="check" className={small ? 'text-[14px]' : 'text-[16px]'} /> : state === 'bad' ? <Icon name="close" className={small ? 'text-[14px]' : 'text-[16px]'} /> : n}
    </span>
  )
}

/** What goes to the payer, checked item by item (attached vs. missing). */
function packetOf(r: AuthRecord): { item: string; ok: boolean; note: string }[] {
  const big = r.cost >= 9000
  const reasonOk = r.reason.trim().length >= 90
  const support = /attach|x-ray|mri|ct |imaging|therapy|injection|stress test|failed/i.test(r.reason)
  return [
    { item: 'Doctor notes', ok: true, note: r.source === 'Cody' ? `From Cody · ${r.sourceId}` : `From the denial · ${r.sourceId}` },
    { item: 'Procedure (CPT)', ok: true, note: `${r.cpt} · ${r.cptDesc}` },
    { item: 'Diagnosis codes', ok: r.icd.length > 0, note: r.icd.length ? r.icd.map((d) => d.code).join(', ') : 'Add at least one ICD-10-CM code' },
    { item: 'Clinical reason', ok: reasonOk, note: reasonOk ? 'Explains why the procedure is needed' : 'Too short: add the history and treatments tried' },
    ...(big ? [{ item: 'Supporting records', ok: support, note: support ? 'Imaging / therapy notes mentioned' : 'Costly procedure: attach imaging or therapy notes' }] : []),
  ]
}

function Card({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <header className="flex shrink-0 items-center justify-between gap-3 px-6 pb-2 pt-5">
        <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
        {right}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">{children}</div>
    </section>
  )
}
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <dt className="text-[12.5px] text-slate-500">{label}</dt>
      <dd className="min-w-0 text-[13px] text-slate-800">{children}</dd>
    </div>
  )
}

export default function AriRecord() {
  const { requestId = '' } = useParams()
  const { me } = useMe()
  const [, setTick] = useState(0)
  const [work, setWork] = useState<AuthEdit | null>(null)
  const [addDx, setAddDx] = useState('')
  const [docOk, setDocOk] = useState(false)
  const [side, setSide] = useState<'progress' | 'activity'>('progress')
  const focusRef = useRef<HTMLLIElement>(null)
  const focusKey = get(requestId)?.status
  useEffect(() => { focusRef.current?.scrollIntoView({ block: 'nearest' }) }, [focusKey, side])
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])

  const r = get(requestId)
  if (!r) return <Page><ErrorBox>This request isn't here any more.</ErrorBox></Page>

  const who = me?.name ?? 'Prior auth specialist'
  const steps = stepsOf(r)
  const cur = steps.findIndex((s) => s.state === 'current')
  const focusStep = cur >= 0 ? cur : steps.length - 1
  const packet = packetOf(r)
  const missing = packet.filter((p) => !p.ok)
  const criteria = AUTH_CPT.find((c) => c.code === r.cpt)?.criteria
  const sender = [...r.history].reverse().find((h) => h.text.startsWith('Sent to') && h.text.includes('clearinghouse'))?.by
  const detail: ReactNode[] = [
    <>{r.source === 'Cody' ? `Cody found it in doctor notes ${r.sourceId}.` : `Victor found it in denial ${r.sourceId}.`} {r.payer} needs approval before CPT {r.cpt} · {usd(r.cost)}.</>,
    <div className="mt-1 flex flex-wrap gap-1.5">
      {packet.map((p) => (
        <span key={p.item} title={p.note} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium', p.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}>
          <Icon name={p.ok ? 'check' : 'error'} className="text-[13px]" />{p.item}{p.ok ? '' : ': missing'}
        </span>
      ))}
    </div>,
    <>Payer's rule: {criteria ?? 'clinical notes that support the procedure.'} {missing.length
      ? <b className="font-semibold text-amber-700">Risk of denial: add {missing.map((m) => m.item.toLowerCase()).join(' and ')}.</b>
      : <b className="font-semibold text-emerald-700">Meets the rule, likely approved.</b>}</>,
    r.status === 'review_required' ? <>Check the request on the left, edit it if needed, then click <b className="font-semibold">Send to payer</b>. Nothing goes out without your OK.</> : <>Checked and sent by {sender ?? 'the team'}.</>,
    r.sentAt ? <>Sent to {r.payer} through the clearinghouse{r.attempt > 1 ? ` (attempt ${r.attempt}, after a denial)` : ''}.</> : <>Happens when you click Send to payer.</>,
    r.response ? <>{r.payer} answered.</> : r.sentAt ? <>Waiting for {r.payer}'s answer. This page updates by itself.</> : <>Starts after the request is sent.</>,
    r.response ? (
      <div className={cn('mt-1 rounded-lg px-3 py-2', r.response.decision === 'approved' ? 'bg-emerald-50' : 'bg-red-50')}>
        <p className={cn('font-semibold', r.response.decision === 'approved' ? 'text-emerald-800' : 'text-red-700')}>{r.response.decision === 'approved' ? 'Approved' : 'Denied'} · {r.response.ref}{r.response.validTo ? ` · valid ${day(r.response.validFrom!)} – ${day(r.response.validTo)}` : ''}</p>
        <p className="text-slate-700">{r.response.comments}</p>
        {r.status === 'final_coding' && <p className="mt-1 text-slate-700">Sent to Cody for final CPT coding.</p>}
        {r.past.map((p) => <p key={p.ref + p.at} className="mt-1 text-[11.5px] text-slate-500">Earlier: {p.decision === 'approved' ? 'Approved' : 'Denied'} · {p.ref}: {p.comments}</p>)}
      </div>
    ) : <>The payer's decision and comments will show here.</>,
  ]
  const editing = work !== null
  const canEdit = r.status === 'review_required'
  const v = work ?? r
  const facts = [r.id, `MRN ${r.mrn}`, day(r.serviceDate), r.setting, r.payer]
  const iconBtn = 'grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900'
  const field = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[13px] focus:border-[#3346d3] focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10'

  const banner = {
    review_required: { cls: 'bg-amber-50 text-amber-900', icon: 'rate_review', text: r.attempt > 1 ? `Reauthorization (attempt ${r.attempt}). Fix the request using the payer's comments, then send it again.` : 'Check the request below, then send it to the payer.' },
    review_requested: { cls: 'bg-[#eef0fd] text-[#26339c]', icon: 'hourglass_top', text: `Sent to ${r.payer} through the clearinghouse${r.sentAt ? ` on ${when(r.sentAt)}` : ''}. Waiting for the payer's answer…` },
    approved: { cls: 'bg-emerald-50 text-emerald-900', icon: 'verified', text: `Approved by ${r.payer}${r.response ? ` · authorization ${r.response.ref}` : ''}${r.response?.validTo ? ` · valid ${day(r.response.validFrom!)} – ${day(r.response.validTo)}` : ''}` },
    denied: { cls: 'bg-red-50 text-red-900', icon: 'block', text: `Denied by ${r.payer}${r.response?.code ? ` (${r.response.code.group}-${r.response.code.carc})` : ''}. Payer's comment: ${r.response?.comments ?? ''} Victor has drafted the reappeal.` },
    final_coding: { cls: 'bg-[#eef0fd] text-[#26339c]', icon: 'code', text: `Approved${r.response ? ` · ${r.response.ref}` : ''}. Sent to Cody for final CPT coding (doctor notes ${r.sourceId}).` },
  }[r.status]

  const saveEdit = () => { if (work) edit(r.id, work, who); setWork(null); setAddDx(''); setTick((x) => x + 1) }
  const dxOptions = codeCatalog('cm').filter((o) => !v.icd.some((d) => d.code === o.code)).map((o) => ({ value: o.code, label: `${o.code} · ${o.desc}` }))

  return (
    <Page flow>
      <RecordLog ids={[r.id]} />
      <RecordHeader name={r.patientName} pill={<AuthPill status={r.status} />} facts={facts} teammates={<TeammateTags links={ariTeammates(r)} labels />} />


      {/* where it stands + next action */}
      <div className={cn('flex shrink-0 flex-wrap items-center gap-3 rounded-2xl px-5 py-3', banner.cls)}>
        <Icon name={banner.icon} className="text-[20px]" />
        <p className="min-w-0 flex-1 text-[13px] font-medium">{banner.text}</p>
        {r.status === 'review_required' && !editing && (r.doctorSign
          ? <span className="inline-flex items-center gap-2 text-[12.5px] text-emerald-800"><Icon name="verified" className="text-[17px] text-emerald-600" />Doctor e-signed: {r.doctorSign.by}</span>
          : <span className="inline-flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px]"><input type="checkbox" checked={docOk} onChange={(e) => setDocOk(e.target.checked)} className="h-4 w-4 accent-[#3346d3]" />Doctor: I reviewed this request</label>
              <Btn variant="ghost" disabled={!docOk} onClick={() => { doctorSign(r.id, r.provider || who); setDocOk(false); setTick((x) => x + 1) }}>Apply doctor e-signature</Btn>
            </span>)}
        {r.status === 'review_required' && !editing && <Btn disabled={!r.doctorSign} onClick={() => { send(r.id, who); setTick((x) => x + 1) }}>{r.doctorSign ? 'Send to payer' : 'Send to payer (after doctor signs)'}</Btn>}
        {r.status === 'denied' && <Link to={(() => { const v = caseFor(r.id); return v ? `/victor/cases/${v.id}` : '/victor' })()} className="shrink-0 text-[13px] font-semibold text-[#3346d3] hover:underline">Reappeal in Victor →</Link>}
        {r.status === 'approved' && r.source === 'Cody' && <Btn onClick={() => { sendToCody(r.id, who); setTick((x) => x + 1) }}>Send to Cody</Btn>}
        {r.status === 'final_coding' && <Link to={`/cody/records/${r.sourceId}`} className="shrink-0 text-[13px] font-semibold text-[#3346d3] hover:underline">Open in Cody →</Link>}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* the request */}
        <Card title="Request"
          right={editing ? (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => { setWork(null); setAddDx('') }} className="h-8 rounded-lg px-2.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
              <Btn size="sm" onClick={saveEdit}>Save</Btn>
            </div>
          ) : canEdit ? (
            <button type="button" aria-label="Edit request" title="Edit request" className={iconBtn}
              onClick={() => setWork({ cpt: r.cpt, units: r.units, urgency: r.urgency, reason: r.reason, icd: r.icd.map((d) => ({ ...d })) })}><Icon name="edit" className="text-[18px]" /></button>
          ) : <span className="text-[11.5px] text-slate-400">{r.status === 'denied' ? 'Reappeal in Victor' : 'Locked after sending'}</span>}>
          <dl className="m-0">
            <Row label="Procedure (CPT)">
              {editing ? (
                <Dropdown value={work.cpt} onChange={(c) => setWork({ ...work, cpt: c })} searchPlaceholder="Search CPT"
                  options={AUTH_CPT.map((c) => ({ value: c.code, label: `${c.code} · ${c.desc}` }))} />
              ) : <><span className="font-mono font-semibold">{r.cpt}</span> · {r.cptDesc}</>}
            </Row>
            {r.setting === 'Inpatient' && r.pcs && <Row label="ICD-10-PCS"><span className="font-mono font-semibold">{r.pcs}</span> · inpatient procedure</Row>}
            <Row label="Diagnoses (ICD-10-CM)">
              <ul className="m-0 list-none space-y-1 p-0">
                {v.icd.map((d) => (
                  <li key={d.code} className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{d.code}</span><span className="min-w-0 flex-1 truncate text-slate-600">{d.desc}</span>
                    {editing && <button type="button" aria-label={`Remove ${d.code}`} onClick={() => setWork({ ...work, icd: work.icd.filter((x) => x.code !== d.code) })} className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"><Icon name="close" className="text-[16px]" /></button>}
                  </li>
                ))}
                {v.icd.length === 0 && <li className="text-slate-400">None</li>}
              </ul>
              {editing && (
                <div className="mt-2">
                  <Dropdown value={addDx} placeholder="Add a diagnosis…" searchPlaceholder="Search ICD-10-CM" options={dxOptions}
                    onChange={(c) => { const o = codeCatalog('cm').find((x) => x.code === c); if (o) setWork({ ...work, icd: [...work.icd, { code: o.code, desc: o.desc }] }); setAddDx('') }} />
                </div>
              )}
            </Row>
            <Row label="Units">{editing ? <input type="number" min={1} max={99} value={work.units} onChange={(e) => setWork({ ...work, units: Math.max(1, Number(e.target.value) || 1) })} className={cn(field, 'w-24')} /> : r.units}</Row>
            <Row label="Urgency">
              {editing ? (
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5">
                  {(['Routine', 'Urgent'] as const).map((u) => (
                    <button key={u} type="button" onClick={() => setWork({ ...work, urgency: u })} className={cn('rounded-md px-3 py-1 text-[12.5px]', work.urgency === u ? 'bg-[#3346d3] text-white' : 'text-slate-600 hover:bg-slate-50')}>{u}</button>
                  ))}
                </div>
              ) : r.urgency}
            </Row>
            <Row label="Estimated cost">{usd(r.cost)}</Row>
            <Row label="Payer">{r.payer} · member {r.memberId}</Row>
            <Row label="Ordered by">{r.provider} · {r.department}</Row>
            <Row label="From">{r.source === 'Cody' ? `Cody · doctor notes ${r.sourceId}` : `Victor · denial ${r.sourceId}`}</Row>
            <Row label="Clinical reason">
              {editing
                ? <textarea value={work.reason} onChange={(e) => setWork({ ...work, reason: e.target.value })} rows={4} className={cn(field, 'resize-y leading-relaxed')} aria-label="Clinical reason" />
                : <span className="leading-relaxed text-slate-700">{r.reason}</span>}
            </Row>
          </dl>
        </Card>

        {/* progress (every step, details always shown) and activity */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div role="tablist" className="flex shrink-0 gap-6 border-b border-slate-200 px-6 pt-4">
            {(['progress', 'activity'] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)}
                className={cn('-mb-px border-b-2 pb-2.5 text-[13.5px] font-medium', side === k ? 'border-[#3346d3] text-[#3346d3]' : 'border-transparent text-slate-500 hover:text-slate-800')}>
                {k === 'progress' ? 'Progress' : `Activity (${r.history.length})`}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {side === 'activity' ? (
              <ol className="m-0 list-none space-y-3 p-0">
                {[...r.history].reverse().map((h, k) => (
                  <li key={k} className="flex gap-3">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', k === 0 ? 'bg-[#3346d3]' : 'bg-slate-300')} />
                    <div className="min-w-0">
                      <p className="text-[13px] text-slate-700">{h.text}</p>
                      <p className="text-[11.5px] text-slate-400">{h.by} · {when(h.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <ol className="m-0 list-none p-0">
                {steps.map((s, k) => (
                  <li key={s.label} ref={k === focusStep ? focusRef : undefined} className="relative flex gap-3 pb-4 last:pb-0">
                    {k < steps.length - 1 && <span aria-hidden="true" className={cn('absolute left-[11.5px] top-7 bottom-0 w-px', steps[k + 1].state === 'todo' ? 'bg-slate-200' : 'bg-emerald-300')} />}
                    <StepDot state={s.state} n={k + 1} small />
                    <div className={cn('min-w-0 flex-1', s.state === 'current' && '-mt-1.5 rounded-xl bg-[#f3f5fe] px-3 py-2')}>
                      <div className="flex items-baseline justify-between gap-3">
                        <p className={cn('text-[13px] font-semibold', s.state === 'todo' ? 'text-slate-400' : s.state === 'bad' ? 'text-red-700' : s.state === 'current' ? 'text-[#26339c]' : 'text-slate-800')}>
                          {s.code ? `${s.code} · ${s.label}` : s.label}
                          <span title="Standard this stage follows" className="ml-2 rounded border border-slate-200 bg-white px-1.5 py-px align-middle text-[10.5px] font-medium text-slate-500">{s.std}</span>
                          {s.state === 'current' && <span className="ml-2 rounded-full bg-[#3346d3] px-2 py-px text-[10.5px] font-medium text-white">{k === 3 ? 'Needs you' : 'In progress'}</span>}
                        </p>
                        <span className="shrink-0 text-[11px] tabular-nums text-slate-400">{s.at ? when(s.at) : ''}</span>
                      </div>
                      <div className={cn('mt-0.5 text-[12.5px] leading-relaxed', s.state === 'todo' ? 'text-slate-400' : 'text-slate-600')}>{detail[k]}</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {side === 'progress' && (
              <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-500">
                <Icon name="verified_user" className="mt-px text-[15px] text-slate-400" />
                Follows HIPAA (X12 278) and HL7 FHIR Da Vinci prior-auth standards (CRD, DTR, PAS). Every action is recorded in the Audit Log.
              </p>
            )}
          </div>
        </section>
      </div>
    </Page>
  )
}
