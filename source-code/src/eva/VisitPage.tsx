/* EVA · appointment preview: who, when, the 270 → clearinghouse → 271 progress, and the answer
   (Eligible, or the AI's reading of a rejected 271: Expired / Exhausted / Not eligible). */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Icon, Modal, Page, Panel } from '../admin/ui'
import { useMe } from '../admin/access'
import { RecordHeader } from '../components/layout/RecordHeader'
import { RecordLog } from '../components/common/RecordLog'
import { CheckReview } from './CheckReview'
import { Btn, IconBtn, Tabs } from './kit'
import { cn } from '../utils/cn'
import { ApptPill } from './EvaHome'
import { PROVIDER_GROUPS, TIME_SLOTS, check, doctorsFor, get, maskSsn, readingOf, relationLabel, remove, reschedule, stagesOf, statusOf, timeLabel, x12, type Outcome, type Stage } from './frontdesk'
import { Dropdown, ErrorBox, fieldCls } from './ui'
import { loadIpa } from './ipa'
import { day } from './words'
import { evaTeammates } from './teammates'
import { AfterVisit } from './AfterVisit'
import { TeammateTags } from '../cody/CodyHome'

const TONE: Record<Outcome, { box: string; title: string; icon: string }> = {
  eligible: { box: 'border-emerald-200 bg-emerald-50/90', title: 'text-emerald-800', icon: 'verified' },
  expired: { box: 'border-amber-200 bg-amber-50/90', title: 'text-amber-800', icon: 'event_busy' },
  exhausted: { box: 'border-orange-200 bg-orange-50/90', title: 'text-orange-800', icon: 'hourglass_empty' },
  not_eligible: { box: 'border-red-200 bg-red-50/90', title: 'text-red-800', icon: 'person_off' },
}

function KV({ k, v, mono }: { k: string; v: ReactNode; mono?: boolean }) {
  const empty = v === null || v === undefined || v === '' || v === '—'
  return (
    <div className="min-w-0">
      <div className="text-[11px] text-secondary">{k}</div>
      <div className={cn('truncate text-[13px] font-semibold', empty ? 'font-medium text-slate-400' : 'text-slate-800', mono && 'font-mono text-[12.5px]')}>{empty ? '—' : v}</div>
    </div>
  )
}

function Stages({ stages }: { stages: Stage[] }) {
  return (
    <ol className="m-0 grid list-none gap-2 p-0 sm:grid-cols-5">
      {stages.map((s, i) => (
        <li key={s.key} className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <span className={cn('grid h-6 w-6 flex-none place-items-center rounded-full border-2 text-[11px] font-bold',
              s.state === 'done' ? 'border-emerald-500 bg-emerald-50 text-emerald-600' : s.state === 'running' ? 'border-primary bg-primary text-white' : 'border-slate-300 bg-white text-slate-400')}>
              {s.state === 'done' ? <Icon name="check" className="text-[15px]" /> : s.state === 'running' ? <Icon name="more_horiz" className="text-[15px]" /> : null}
            </span>
            {i < stages.length - 1 && <span className={cn('h-0.5 flex-1 rounded', s.state === 'done' ? 'bg-emerald-400' : 'bg-slate-200')} />}
          </div>
          <span className={cn('text-[12.5px] font-semibold', s.state === 'running' ? 'text-primary' : s.state === 'done' ? 'text-slate-800' : 'text-slate-400')}>{s.label}</span>
          <span className="text-[11.5px] leading-snug text-secondary">{s.detail}</span>
        </li>
      ))}
    </ol>
  )
}

type Tab = 'summary' | 'details' | 'x12'

export default function VisitPage() {
  const { appointmentId = '' } = useParams()
  const navigate = useNavigate()
  const [, setTick] = useState(0)
  const refresh = useCallback(() => setTick((x) => x + 1), [])
  const [tab, setTab] = useState<Tab>('summary')
  const [confirmDel, setConfirmDel] = useState(false)
  const [review, setReview] = useState(false)
  const [resched, setResched] = useState<{ visitDate: string; visitTime: string; doctor: string } | null>(null)
  const { me } = useMe()
  const a = get(appointmentId)
  const status = a ? statusOf(a) : null

  useEffect(() => {
    if (status !== 'verifying') return
    const t = setInterval(() => setTick((x) => x + 1), 600)
    return () => clearInterval(t)
  }, [status])

  if (!a || !status) return <Page><ErrorBox>This appointment isn't here any more. It may have been deleted.</ErrorBox></Page>

  const d = a.draft
  const r = readingOf(a)
  const group = PROVIDER_GROUPS.find((g) => g.npi === d.npi)
  const raw = x12(a)
  const ipaState = loadIpa()
  const ipaName = ipaState.groupIpa[d.npi] ?? ''
  const payerWord = (r?.plan.payer ?? '').split(' ')[0].toUpperCase()
  const ipaYes = !!payerWord && !!ipaState.ipas.find((i) => i.name === ipaName)?.plans.some((p) => p.healthplan.toUpperCase().includes(payerWord))
  const dept = d.departments.map((x) => `${x.label} (${x.tag})`).join(', ')
  const care = d.care.map((x) => `${x.label} (${x.tag})`).join(', ')

  return (
    <Page flow>
      <RecordLog ids={[a.id]} />
      <RecordHeader name={a.patientName} pill={<ApptPill status={status} />}
        facts={[a.id, `MRN ${a.mrn}`, `Born ${day(d.dob)}`, `Visit ${day(a.serviceDate)}${d.visitTime ? ` · ${timeLabel(d.visitTime)}` : ''}`, d.doctor, group?.name ?? d.npi]}
        teammates={evaTeammates(a).length > 0 ? <TeammateTags links={evaTeammates(a)} labels /> : undefined}
        actions={confirmDel ? (
          <span className="inline-flex items-center gap-2 text-[12.5px]">Delete this appointment?
            <Btn variant="danger" size="sm" onClick={() => { remove(a.id); navigate('/eva') }}>Delete</Btn>
            <Btn variant="ghost" size="sm" onClick={() => setConfirmDel(false)}>Cancel</Btn>
          </span>
        ) : (
          <span className="flex items-center gap-2">
            {status === 'draft' && <IconBtn icon="edit" label="Edit appointment" onClick={() => navigate(`/eva/new?draft=${a.id}`)} />}
            <IconBtn icon="delete" label="Delete appointment" tone="danger" onClick={() => setConfirmDel(true)} />
            {status !== 'verifying' && <Btn variant="ghost" onClick={() => setResched({ visitDate: d.visitDate, visitTime: d.visitTime ?? '', doctor: d.doctor ?? '' })}>Reschedule</Btn>}
            {status === 'draft' && <Btn onClick={() => setReview(true)}>Check</Btn>}
          </span>
        )} />

      <Tabs value={tab} onChange={setTab}
        items={[{ id: 'summary' as const, label: 'Summary' }, { id: 'details' as const, label: 'Appointment details' }, { id: 'x12' as const, label: '270 / 271' }]} />

      <div className="flex flex-col gap-3">
        {tab === 'summary' && (
          <>
            <Panel title={status === 'draft' ? 'Draft: not checked yet' : status === 'verifying' ? 'Checking eligibility' : 'Eligibility check'} icon="route">
              <Stages stages={stagesOf(a)} />
              {status === 'draft' && <p className="mt-3 text-[12.5px] text-secondary">Click <b>Check</b> to send the 270 to the clearinghouse. You can still edit the draft first.</p>}
            </Panel>

            {r && (
              <section className={cn('flex flex-wrap gap-x-8 gap-y-3 rounded-2xl border px-5 py-4', TONE[r.outcome].box)}>
                <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-1.5">
                  <h3 className={cn('flex items-center gap-2 text-[22px] font-bold', TONE[r.outcome].title)}><Icon name={TONE[r.outcome].icon} fill className="text-[24px]" />{r.title}</h3>
                  <p className="text-[13.5px] text-slate-800">{r.meaning}</p>
                  <p className="text-[13.5px] text-slate-800"><b>Why:</b> {r.why}</p>
                  <p className="text-[13.5px] text-slate-800"><b>Next step:</b> {r.next}</p>
                </div>
                <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-1.5 rounded-xl bg-white/80 px-4 py-3">
                  <span className="flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-secondary"><Icon name="auto_awesome" fill className="text-[13px] text-primary" />AI reading of the 271</span>
                  <span className="font-mono text-[13px] font-semibold text-slate-900">{r.code}</span>
                  <span className="text-[13px] text-slate-700">{r.codeText}</span>
                  <span className="text-[11.5px] text-secondary">{r.outcome === 'eligible' ? 'Accepted: status set to Eligible.' : 'Rejected: the AI translated the reason code into this status.'}</span>
                </div>
              </section>
            )}

            {status === 'eligible' && <AfterVisit a={a} onChange={refresh} />}

            {r && (
              <Panel title="Coverage" icon="health_and_safety">
                <div className="grid gap-x-6 gap-y-3 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
                  <KV k="Payer" v={`${r.plan.payer} · ${r.plan.payerId}`} />
                  <KV k="Plan" v={r.plan.planName} />
                  <KV k="Member ID" v={r.plan.memberId} mono />
                  <KV k="Group" v={r.plan.group} mono />
                  <KV k="Plan dates" v={`${day(r.plan.begin)} → ${r.plan.end ? day(r.plan.end) : 'open'}`} />
                  <KV k="Copay this visit" v={r.plan.copay} />
                  <KV k="Deductible left" v={r.plan.deductibleLeft} />
                  {ipaName && (
                    <div className="min-w-0">
                      <div className="text-[11px] text-secondary">IPA contracted plan · {ipaName}</div>
                      <span className={cn('mt-0.5 inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-bold', ipaYes ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>{ipaYes ? 'Yes' : 'No'}</span>
                    </div>
                  )}
                </div>
              </Panel>
            )}
          </>
        )}

        {tab === 'details' && (
          <Panel bodyClass="p-0">
            <table className="w-full border-collapse text-[13px]">
              <tbody>
                {([
                  ['Patient', `${[d.first, d.middle, d.last].filter(Boolean).join(' ')} · ${d.patientType === 'existing' ? 'existing patient' : 'new patient'}`],
                  ['Date of birth · gender', `${day(d.dob)} · ${d.gender === 'F' ? 'Female' : d.gender === 'M' ? 'Male' : 'Not stated'}`],
                  ['Insurance card', d.hasCard ? `${d.card.payerName} · member ${d.card.memberId}${d.card.group ? ` · group ${d.card.group}` : ''}` : `No card · found by SSN ${d.ssn ? maskSsn(d.ssn) : '—'}`],
                  ['Whose plan', d.selfPlan ? 'Self' : `${d.holder.first} ${d.holder.last}, born ${day(d.holder.dob)} · patient is the holder's ${relationLabel(d.holder.relation).toLowerCase()}`],
                  ['Provider group', group ? `${group.name} · NPI ${group.npi}` : d.npi],
                  ['Doctor', d.doctor || 'Any doctor'],
                  ['Visit date and time', `${day(d.visitDate)}${d.visitTime ? ` · ${timeLabel(d.visitTime)}` : ''}`],
                  ['Reason for visit', d.complaint],
                  ['Departments', dept],
                  ['Type of care', care],
                  ['Entered by', a.enteredBy],
                ] as [string, string][]).map(([k, v]) => (
                  <tr key={k} className="border-t border-[#f1f2f6] first:border-t-0">
                    <td className="w-[28%] px-4 py-2 text-secondary">{k}</td>
                    <td className={cn('px-4 py-2', v ? 'text-slate-800' : 'text-slate-400')}>{v || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        )}

        {tab === 'x12' && (
          <div className="grid min-h-0 gap-3 lg:grid-cols-2">
            <Panel title="270 · request sent to the clearinghouse" icon="upload">
              {status === 'draft' ? <p className="text-[12.5px] text-secondary">Not sent yet. Shown after you click Check.</p>
                : <pre className="max-h-[340px] overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-[#f8f9fd] p-3 font-mono text-[11.5px] leading-relaxed text-slate-700">{raw.req}</pre>}
            </Panel>
            <Panel title="271 · response from the payer" icon="download">
              {!raw.res ? <p className="text-[12.5px] text-secondary">{status === 'verifying' ? 'Waiting for the payer…' : 'No response yet.'}</p>
                : <pre className="max-h-[340px] overflow-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-[#f8f9fd] p-3 font-mono text-[11.5px] leading-relaxed text-slate-700">{raw.res}</pre>}
            </Panel>
          </div>
        )}
      </div>
      <CheckReview draft={review ? d : null} onClose={() => setReview(false)} onSend={() => { setReview(false); check(a.id); setTick((x) => x + 1) }} />
      {resched && (
        <Modal open onClose={() => setResched(null)} title={`Reschedule ${a.patientName}`}
          footer={<><Btn variant="ghost" onClick={() => setResched(null)}>Cancel</Btn>
            <Btn disabled={!resched.visitDate || !resched.visitTime} onClick={() => { reschedule(a.id, resched, me?.name ?? 'Receptionist'); setResched(null); setTick((x) => x + 1) }}>Save new time</Btn></>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[12px] font-medium text-slate-600">Visit date
              <input type="date" className={cn(fieldCls, 'mt-1')} value={resched.visitDate} onChange={(e) => setResched({ ...resched, visitDate: e.target.value })} />
            </label>
            <div className="text-[12px] font-medium text-slate-600">Visit time
              <div className="mt-1"><Dropdown id="rs-time" value={resched.visitTime} onChange={(v) => setResched({ ...resched, visitTime: v })} placeholder="Select the time" searchPlaceholder="e.g. 9:30" options={TIME_SLOTS.map((x) => ({ value: x, label: timeLabel(x) }))} /></div>
            </div>
            <div className="text-[12px] font-medium text-slate-600 sm:col-span-2">Doctor, optional ({group?.name ?? 'provider group'})
              <div className="mt-1"><Dropdown id="rs-doc" value={resched.doctor} onChange={(v) => setResched({ ...resched, doctor: v })} placeholder="Any doctor" searchPlaceholder="Doctor name" options={[{ value: '', label: 'Any doctor' }, ...doctorsFor(d.npi).map((x) => ({ value: x, label: x }))]} /></div>
            </div>
          </div>
          <p className="mt-3 text-[12px] text-slate-500">{a.startedAt !== null ? 'Coverage was checked for the old date. If the date changes, EVA checks eligibility again for the new date.' : 'The appointment stays a draft until you click Check.'} The change is logged on this appointment.</p>
        </Modal>
      )}
    </Page>
  )
}
