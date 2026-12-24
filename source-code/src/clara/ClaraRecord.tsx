/* Clara · claim preview. Kept simple:
   - header: patient, status, visit facts, linked teammates;
   - one line that says where the claim stands, with the next action (Approve · Reject · Submit · Fix);
   - left: every code with the few words in the doctor / operative notes that support it (not the whole note);
   - right: the claim as the clearinghouse gets it (CMS-1500 boxes, or the 837P text) and the activity.
   The biller can edit the claim by hand before it is approved, or after a rejection. */
import { RecordHeader } from '../components/layout/RecordHeader'
import { RecordLog } from '../components/common/RecordLog'
import { useEffect, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { Icon, Page } from '../admin/ui'
import { useMe } from '../admin/access'
import { Btn } from '../eva/kit'
import { ErrorBox } from '../eva/ui'
import { day } from '../eva/words'
import { cn } from '../utils/cn'
import { TeammateTags } from '../cody/CodyHome'
import { usd } from '../ari/AriHome'
import { approve, BILLING, canEdit, edit, get, reject, scrubOf, submit, x12_837p, type ClaimEdit, type ClaimRecord, type Evidence } from './claims'
import { ClaimPill, claraTeammates } from './ClaraHome'

const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const LETTERS = 'ABCDEFGHIJKL'
export const POS: Record<string, string> = { '11': '11 · Office', '21': '21 · Inpatient hospital', '22': '22 · Outpatient hospital', '23': '23 · Emergency room' }

/** One code with the words in the notes that support it. */
function CodeRow({ tag, ev, right, children }: { tag: string; ev: Evidence; right?: ReactNode; children?: ReactNode }) {
  const strong = ev.match >= 80
  return (
    <li className="border-b border-slate-100 py-3 last:border-0">
      <div className="flex items-start gap-3">
        <span className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11.5px] font-semibold text-slate-600">{tag}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 text-[13px] text-slate-800"><span className="mr-2 font-mono font-semibold text-slate-900">{ev.code}</span>{ev.desc}</p>
            {right}
          </div>
          {ev.quote ? (
            <p className="mt-1.5 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-[12.5px] leading-relaxed text-slate-600">
              <Icon name="format_quote" className="mt-px text-[15px] text-slate-400" />
              <span className="min-w-0 flex-1">"{ev.quote}"<span className="ml-2 whitespace-nowrap text-[11px] text-slate-400">{ev.section}</span></span>
              <span title="How well the notes support this code" className={cn('shrink-0 rounded-full px-2 py-px text-[11px] font-medium', strong ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}>{ev.match}% match</span>
            </p>
          ) : ev.section !== 'Entered by hand' && <p className="mt-1 text-[12px] text-slate-400">{ev.section}: no quote from the notes</p>}
          {children}
        </div>
      </div>
    </li>
  )
}

function Box({ n, label, children, wide }: { n: string; label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('rounded-lg border border-slate-200 px-3 py-2', wide && 'col-span-2')}>
      <p className="text-[10.5px] font-medium uppercase tracking-wide text-slate-400">{n} · {label}</p>
      <div className="mt-0.5 text-[12.5px] text-slate-800">{children}</div>
    </div>
  )
}

function Cms1500({ c }: { c: ClaimRecord }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Box n="1a" label="Insured's ID">{c.memberId || <span className="text-red-600">Missing</span>}</Box>
      <Box n="1" label="Payer">{c.payer} · {c.payerId}</Box>
      <Box n="2 · 3" label="Patient">{c.patientName} · {day(c.dob)} · {c.gender}</Box>
      <Box n="11" label="Group number">{c.group || '—'}</Box>
      <Box n="21" label="Diagnoses (ICD-10-CM)" wide>
        <span className="flex flex-wrap gap-x-4 gap-y-0.5">{c.dx.map((d, i) => <span key={d.code}><b className="font-semibold text-slate-500">{LETTERS[i]}.</b> <span className="font-mono">{d.code}</span></span>)}</span>
      </Box>
      <Box n="23" label="Prior authorization">{c.priorAuth || '—'}</Box>
      <Box n="24B" label="Place of service">{POS[c.pos] ?? c.pos}</Box>
      <div className="col-span-2 overflow-hidden rounded-lg border border-slate-200">
        <p className="bg-slate-50 px-3 py-1.5 text-[10.5px] font-medium uppercase tracking-wide text-slate-400">24 · Service lines</p>
        <table className="w-full text-[12.5px]">
          <thead><tr className="text-left text-[11px] text-slate-400">
            <th className="px-3 py-1 font-medium">A · Date</th><th className="px-3 py-1 font-medium">D · CPT</th><th className="px-3 py-1 font-medium">E · Pointer</th>
            <th className="px-3 py-1 text-right font-medium">F · Charge</th><th className="px-3 py-1 text-right font-medium">G · Units</th>
          </tr></thead>
          <tbody>{c.lines.map((l) => (
            <tr key={l.code} className="border-t border-slate-100">
              <td className="px-3 py-1.5">{day(c.serviceDate)}</td><td className="px-3 py-1.5 font-mono font-semibold">{l.code}</td>
              <td className="px-3 py-1.5">{l.pointers.join('') || <span className="text-red-600">—</span>}</td>
              <td className="px-3 py-1.5 text-right tabular-nums">{usd(l.units * l.charge)}</td><td className="px-3 py-1.5 text-right">{l.units}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <Box n="25" label="Federal tax ID">{BILLING.taxId}</Box>
      <Box n="28" label="Total charge"><b className="font-semibold">{usd(c.total)}</b></Box>
      <Box n="31" label="Rendering provider">{c.provider}</Box>
      <Box n="33" label="Billing provider">{BILLING.name} · NPI {BILLING.npi}</Box>
    </div>
  )
}

export default function ClaraRecord() {
  const { claimId = '' } = useParams()
  const { me } = useMe()
  const [, setTick] = useState(0)
  const [work, setWork] = useState<ClaimEdit | null>(null)
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [side, setSide] = useState<'cms' | 'x12' | 'activity'>('cms')
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])

  const c = get(claimId)
  if (!c) return <Page><ErrorBox>This claim isn't here any more.</ErrorBox></Page>

  const who = me?.name ?? 'Medical biller'
  const refresh = () => setTick((x) => x + 1)
  const editing = work !== null
  const scrub = scrubOf(c)
  const issues = scrub.filter((s) => !s.ok)
  const facts = [c.id, `MRN ${c.mrn}`, day(c.serviceDate), c.setting, c.payer]
  const field = 'rounded-lg border border-slate-200 bg-white px-2 py-1 text-[12.5px] focus:border-[#3346d3] focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10'
  const startEdit = () => setWork({ memberId: c.memberId, group: c.group, pos: c.pos, priorAuth: c.priorAuth ?? '', lines: c.lines.map((l) => ({ units: l.units, charge: l.charge, pointers: [...l.pointers] })) })
  const save = () => { if (work) edit(c.id, work, who); setWork(null); refresh() }

  const banner = {
    ready: { cls: 'bg-amber-50 text-amber-900', icon: 'rate_review', text: c.attempt > 1 ? `Fixed after a rejection (attempt ${c.attempt}). Check it again, then approve.` : issues.length ? `Check the claim. Clara found ${issues.length} thing${issues.length > 1 ? 's' : ''} to look at: ${issues.map((i) => i.item.toLowerCase()).join(', ')}.` : 'Clara matched every code to the notes. Check the claim, then approve or reject it.' },
    approved: { cls: 'bg-[#eef0fd] text-[#26339c]', icon: 'task_alt', text: `Approved by ${c.reviewedBy}${c.reviewedAt ? ` on ${when(c.reviewedAt)}` : ''}. Submit the 837P to the clearinghouse.` },
    submitted: { cls: 'bg-[#eef0fd] text-[#26339c]', icon: 'hourglass_top', text: `Submitted to the clearinghouse${c.submittedAt ? ` on ${when(c.submittedAt)}` : ''} · ${c.chRef}. Waiting for its answer…` },
    accepted: { cls: 'bg-emerald-50 text-emerald-900', icon: 'verified', text: `Accepted by the clearinghouse (999 / 277CA) · ${c.chRef}. Forwarded to ${c.payer}.` },
    ch_rejected: { cls: 'bg-red-50 text-red-900', icon: 'block', text: `Rejected by the clearinghouse: ${c.chResponse?.reasons.join('; ') ?? ''}. Edit the claim to fix it.` },
    rejected: { cls: 'bg-red-50 text-red-900', icon: 'block', text: `Rejected by ${c.reviewedBy}: ${c.rejectReason ?? ''}. Edit the claim to send it back for review.` },
  }[c.status]

  return (
    <Page flow>
      <RecordLog ids={[c.id]} />
      <RecordHeader name={c.patientName} pill={<ClaimPill status={c.status} />} facts={[...facts, usd(c.total)]} teammates={<TeammateTags links={claraTeammates(c)} labels />} />

      {/* where it stands + next action */}
      <div className={cn('flex shrink-0 flex-wrap items-center gap-3 rounded-2xl px-5 py-3', banner.cls)}>
        <Icon name={banner.icon} className="text-[20px]" />
        <p className="min-w-0 flex-1 text-[13px] font-medium">{banner.text}</p>
        {c.status === 'ready' && !editing && rejecting === null && <>
          <button type="button" onClick={() => setRejecting('')} className="h-9 rounded-lg border border-red-200 bg-white px-4 text-[13px] font-medium text-red-700 hover:bg-red-50">Reject</button>
          <Btn onClick={() => { approve(c.id, who); refresh() }}>Approve</Btn>
        </>}
        {c.status === 'approved' && <Btn onClick={() => { submit(c.id, who); refresh() }}>Submit to clearinghouse</Btn>}
        {(c.status === 'ch_rejected' || c.status === 'rejected') && !editing && <Btn onClick={startEdit}>Edit claim</Btn>}
      </div>
      {rejecting !== null && (
        <div className="flex shrink-0 items-center gap-2 rounded-2xl border border-red-200 bg-white px-4 py-2.5">
          <input autoFocus value={rejecting} onChange={(e) => setRejecting(e.target.value)} placeholder="Why are you rejecting this claim? (required)" aria-label="Reason for rejecting"
            className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-[13px] focus:border-red-400 focus:outline-none" />
          <button type="button" onClick={() => setRejecting(null)} className="h-9 rounded-lg px-3 text-[13px] font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
          <button type="button" disabled={!rejecting.trim()} onClick={() => { reject(c.id, rejecting, who); setRejecting(null); refresh() }}
            className="h-9 rounded-lg bg-red-600 px-4 text-[13px] font-medium text-white hover:bg-red-700 disabled:opacity-40">Reject claim</button>
        </div>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        {/* codes + evidence */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <header className="flex shrink-0 items-center justify-between gap-3 px-6 pb-1 pt-5">
            <div>
              <h2 className="text-[15px] font-semibold text-slate-900">Codes and evidence</h2>
              <p className="text-[12px] text-slate-500">{c.noteId ? "Each code with the words in the doctor's notes that support it" : 'Entered by hand, so there are no doctor notes to quote'}</p>
            </div>
            {editing ? (
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setWork(null)} className="h-8 rounded-lg px-2.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
                <Btn size="sm" onClick={save}>Save</Btn>
              </div>
            ) : canEdit(c) ? (
              <button type="button" aria-label="Edit claim" title="Edit claim" onClick={startEdit} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Icon name="edit" className="text-[18px]" /></button>
            ) : <span className="text-[11.5px] text-slate-400">Locked after approval</span>}
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5">
            {editing && (
              <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-[#f3f5fe] p-3">
                <label className="text-[11.5px] text-slate-500">Member ID (1a)<input value={work.memberId} onChange={(e) => setWork({ ...work, memberId: e.target.value })} className={cn(field, 'mt-0.5 block w-full')} /></label>
                <label className="text-[11.5px] text-slate-500">Group (11)<input value={work.group} onChange={(e) => setWork({ ...work, group: e.target.value })} className={cn(field, 'mt-0.5 block w-full')} /></label>
                <label className="text-[11.5px] text-slate-500">Place of service (24B)
                  <select value={work.pos} onChange={(e) => setWork({ ...work, pos: e.target.value })} className={cn(field, 'mt-0.5 block w-full')}>{Object.entries(POS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                </label>
                <label className="text-[11.5px] text-slate-500">Prior auth (23)<input value={work.priorAuth ?? ''} onChange={(e) => setWork({ ...work, priorAuth: e.target.value })} className={cn(field, 'mt-0.5 block w-full')} /></label>
              </div>
            )}
            <p className="mt-3 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">Diagnoses · ICD-10-CM</p>
            <ul className="m-0 list-none p-0">{c.dx.map((d, i) => <CodeRow key={d.code} tag={LETTERS[i]} ev={d} />)}</ul>

            <p className="mt-3 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">Procedures · CPT</p>
            <ul className="m-0 list-none p-0">{c.lines.map((l, i) => {
              const w = work?.lines[i]
              return (
                <CodeRow key={l.code} tag={String(i + 1)} ev={l} right={!w && <span className="shrink-0 text-[12.5px] tabular-nums text-slate-600">{l.units} × {usd(l.charge)} · for {l.pointers.join(', ')}</span>}>
                  {w && work && (
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[12px] text-slate-500">
                      <label className="flex items-center gap-1.5">Units<input type="number" min={1} value={w.units} onChange={(e) => setWork({ ...work, lines: work.lines.map((x, k) => k === i ? { ...x, units: Math.max(1, Number(e.target.value) || 1) } : x) })} className={cn(field, 'w-16')} /></label>
                      <label className="flex items-center gap-1.5">Charge $<input type="number" min={1} value={w.charge} onChange={(e) => setWork({ ...work, lines: work.lines.map((x, k) => k === i ? { ...x, charge: Math.max(0, Number(e.target.value) || 0) } : x) })} className={cn(field, 'w-24')} /></label>
                      <span className="flex items-center gap-1">For diagnosis
                        {c.dx.map((_, k) => { const L = LETTERS[k]; const on = w.pointers.includes(L); return (
                          <button key={L} type="button" aria-pressed={on} onClick={() => setWork({ ...work, lines: work.lines.map((x, j) => j === i ? { ...x, pointers: on ? x.pointers.filter((p) => p !== L) : [...x.pointers, L].sort() } : x) })}
                            className={cn('h-6 w-6 rounded-md border text-[11.5px] font-semibold', on ? 'border-[#3346d3] bg-[#3346d3] text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300')}>{L}</button>
                        ) })}
                      </span>
                    </div>
                  )}
                </CodeRow>
              )
            })}</ul>

            {c.pcs.length > 0 && <>
              <p className="mt-3 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400">Inpatient procedures · ICD-10-PCS <span className="font-normal normal-case tracking-normal">(for the hospital claim, not the CMS-1500)</span></p>
              <ul className="m-0 list-none p-0">{c.pcs.map((p) => <CodeRow key={p.code} tag="P" ev={p} />)}</ul>
            </>}
          </div>
        </section>

        {/* the claim as sent */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div role="tablist" className="flex shrink-0 gap-6 border-b border-slate-200 px-6 pt-4">
            {([['cms', 'CMS-1500'], ['x12', '837P'], ['activity', `Activity (${c.history.length})`]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)}
                className={cn('-mb-px border-b-2 pb-2.5 text-[13.5px] font-medium', side === k ? 'border-[#3346d3] text-[#3346d3]' : 'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {side === 'cms' && <>
              <div className="mb-3 flex flex-wrap gap-1.5">
                {scrub.map((s) => (
                  <span key={s.item} title={s.note} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-medium', s.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}>
                    <Icon name={s.ok ? 'check' : 'error'} className="text-[13px]" />{s.item}{s.ok ? '' : `: ${s.note}`}
                  </span>
                ))}
              </div>
              <Cms1500 c={c} />
            </>}
            {side === 'x12' && <>
              <p className="mb-2 text-[12px] text-slate-500">The X12 837P (005010X222A1) file Clara sends to the clearinghouse for this claim.</p>
              <pre className="m-0 overflow-x-auto whitespace-pre rounded-lg bg-slate-50 p-3 font-mono text-[11.5px] leading-relaxed text-slate-700">{x12_837p(c)}</pre>
            </>}
            {side === 'activity' && (
              <ol className="m-0 list-none space-y-3 p-0">
                {[...c.history].reverse().map((h, k) => (
                  <li key={k} className="flex gap-3">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', k === 0 ? 'bg-[#3346d3]' : 'bg-slate-300')} />
                    <div className="min-w-0">
                      <p className="text-[13px] text-slate-700">{h.text}</p>
                      <p className="text-[11.5px] text-slate-400">{h.by} · {when(h.at)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-500">
              <Icon name="verified_user" className="mt-px text-[15px] text-slate-400" />
              Follows HIPAA X12 837P (005010X222A1), the CMS-1500 (02/12) layout and 999 / 277CA acknowledgments. Every action is recorded in the record log below and the Audit Log.
            </p>
          </div>
        </section>
      </div>
    </Page>
  )
}
