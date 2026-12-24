/* Remy · payment preview (same layout as the other teammates):
   - header: patient, status, ERA / claim facts, linked teammates, payment amount;
   - left: the posting plan (payment, contractual adjustment, patient share) and how Remy matched the ERA to the claim;
   - right: Remy's insights and the human review (comment + Approve posting / Reject posting), and the audit timeline.
   Reject posting ends the flow. */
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
import { approvePosting, get, insightsOf, matchOf, rejectPosting, totals } from './posting'
import { PostPill, remyTeammates } from './RemyHome'

const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="mt-4 first:mt-0">
      <h2 className="text-[14px] font-semibold text-slate-900">{title}</h2>
      {sub && <p className="text-[12px] text-slate-500">{sub}</p>}
      <div className="mt-2">{children}</div>
    </div>
  )
}

export default function RemyRecord() {
  const { postId = '' } = useParams()
  const { me } = useMe()
  const [, setTick] = useState(0)
  const [comment, setComment] = useState('')
  const [side, setSide] = useState<'review' | 'timeline'>('review')
  const [needReason, setNeedReason] = useState(false)
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])

  const r = get(postId)
  if (!r) return <Page><ErrorBox>This payment isn't here any more.</ErrorBox></Page>

  const who = me?.name ?? 'Payment poster'
  const refresh = () => setTick((x) => x + 1)
  const e = r.era
  const t = e ? totals(e) : null
  const match = matchOf(r)
  const matched = match.filter((m) => m.ok).length
  const insights = insightsOf(r)
  const facts = [r.id, r.payer, e?.eraId ?? 'ERA pending', `Claim ${r.claimId}`, day(r.serviceDate)]
  const toneCls = { good: 'bg-emerald-50 text-emerald-800', warn: 'bg-amber-50 text-amber-900', bad: 'bg-red-50 text-red-800', info: 'bg-[#eef0fd] text-[#26339c]' }
  const toneIcon = { good: 'check_circle', warn: 'person', bad: 'trending_down', info: 'account_balance' }

  return (
    <Page flow>
      <RecordLog ids={[r.id]} />
      <RecordHeader name={r.patientName} pill={<PostPill status={r.status} />} facts={[...facts, `Payer paid ${t ? money(t.paid) : '—'}`]} teammates={<TeammateTags links={remyTeammates(r)} labels />} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        {/* posting plan + matching */}
        <section className="min-h-0 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          {!e || !t ? (
            <div className="grid h-full place-items-center text-center text-[13px] text-slate-500">
              <div><Icon name="hourglass_top" className="text-[28px] text-slate-300" /><p className="mt-2">Waiting for {r.payer}'s ERA (835). This page updates by itself.</p></div>
            </div>
          ) : <>
            <Section title="Posting plan" sub={`What gets posted to claim ${r.claimId} · billed ${money(t.billed)}`}>
              <dl className="m-0 divide-y divide-slate-100 rounded-xl border border-slate-200">
                {[
                  ['Payer payment', t.paid, `Paid by ${r.payer}`],
                  ['Contractual adjustment', t.contractual, 'CO-45 · written off per the contract'],
                  ['Patient responsibility', t.patient, 'PR · copay / coinsurance, billed to the patient'],
                ].map(([k, v, n]) => (
                  <div key={k as string} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div><dt className="text-[13px] font-medium text-slate-800">{k}</dt><dd className="m-0 text-[11.5px] text-slate-500">{n}</dd></div>
                    <span className="text-[14px] font-semibold tabular-nums text-slate-900">{money(v as number)}</span>
                  </div>
                ))}
              </dl>
              <table className="mt-3 w-full text-[12.5px]">
                <thead><tr className="text-left text-[11px] text-slate-400">
                  <th className="py-1 font-medium">CPT</th><th className="py-1 text-right font-medium">Billed</th><th className="py-1 text-right font-medium">Allowed</th><th className="py-1 text-right font-medium">Paid</th><th className="py-1 pl-4 font-medium">Adjustments (CARC)</th>
                </tr></thead>
                <tbody>{e.lines.map((l) => (
                  <tr key={l.cpt} className="border-t border-slate-100">
                    <td className="py-1.5 font-mono font-semibold text-slate-900" title={l.desc}>{l.cpt}</td>
                    <td className="py-1.5 text-right tabular-nums">{money(l.billed)}</td>
                    <td className="py-1.5 text-right tabular-nums">{money(l.allowed)}</td>
                    <td className="py-1.5 text-right tabular-nums font-medium">{money(l.paid)}</td>
                    <td className="py-1.5 pl-4 text-slate-600">{l.adj.map((a) => `${a.group}-${a.code} ${money(a.amount)}`).join(' · ')}</td>
                  </tr>
                ))}</tbody>
              </table>
            </Section>

            <Section title="Claim matching" sub={`Remy matched ERA ${e.eraId} to claim ${r.claimId} · ${matched}/${match.length} fields agree`}>
              <ul className="m-0 grid list-none grid-cols-2 gap-1.5 p-0">
                {match.map((m) => (
                  <li key={m.item} title={`Claim: ${m.claim} · ERA: ${m.era}`} className={cn('flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12px]', m.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700')}>
                    <Icon name={m.ok ? 'check' : 'close'} className="text-[15px]" /><span className="font-medium">{m.item}</span><span className="ml-auto truncate text-[11.5px] opacity-80">{m.era}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11.5px] text-slate-500">EFT trace {e.trace} · deposit {money(e.checkAmount)} on {when(e.eftAt)}</p>
            </Section>
          </>}
        </section>

        {/* insights + human review | timeline */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div role="tablist" className="flex shrink-0 gap-6 border-b border-slate-200 px-6 pt-4">
            {([['review', r.status === 'review' ? 'Human review' : 'Review'], ['timeline', `Audit timeline (${r.history.length})`]] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)}
                className={cn('-mb-px border-b-2 pb-2.5 text-[13.5px] font-medium', side === k ? 'border-[#3346d3] text-[#3346d3]' : 'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {side === 'review' ? <>
              <p className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400"><Icon name="auto_awesome" className="text-[15px] text-[#3346d3]" />Remy's insights</p>
              {insights.length === 0
                ? <p className="mt-2 text-[12.5px] text-slate-500">Insights show once the ERA arrives.</p>
                : <ul className="m-0 mt-2 list-none space-y-1.5 p-0">{insights.map((i) => (
                    <li key={i.text} className={cn('flex items-start gap-2 rounded-lg px-3 py-2 text-[12.5px] leading-relaxed', toneCls[i.tone])}>
                      <Icon name={toneIcon[i.tone]} className="mt-px text-[16px]" />{i.text}
                    </li>
                  ))}</ul>}

              <div className="sticky -bottom-4 z-10 -mx-6 mt-4 border-t border-slate-200 bg-white px-6 pb-4 pt-3 shadow-[0_-6px_12px_-8px_rgba(16,24,40,0.12)]">
                {r.status === 'review' ? <>
                  <p className="text-[13px] font-semibold text-slate-900">Your decision</p>
                  <p className="text-[12px] text-slate-500">Reviewing as {who}. Nothing is posted without your OK.</p>
                  <textarea value={comment} onChange={(ev) => { setComment(ev.target.value); setNeedReason(false) }} rows={2} aria-label="Comment"
                    placeholder="Comment (optional to approve, required to reject)"
                    className={cn('mt-2 w-full resize-y rounded-lg border bg-white px-3 py-2 text-[13px] focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10', needReason ? 'border-red-400' : 'border-slate-200 focus:border-[#3346d3]')} />
                  {needReason && <p className="text-[12px] text-red-600">Add a comment saying why you're rejecting the posting.</p>}
                  <div className="mt-2 flex items-center gap-2">
                    <Btn onClick={() => { approvePosting(r.id, comment, who); setComment(''); refresh() }}>Approve posting</Btn>
                    <button type="button" onClick={() => { if (!comment.trim()) { setNeedReason(true); return } rejectPosting(r.id, comment, who); setComment(''); refresh() }}
                      className="h-9 rounded-lg border border-red-200 bg-white px-4 text-[13px] font-medium text-red-700 hover:bg-red-50">Reject posting</button>
                  </div>
                  <p className="mt-2 text-[11.5px] text-slate-400">Rejecting ends the flow: nothing is posted.</p>
                </> : r.status === 'era_pending' ? (
                  <p className="text-[12.5px] text-slate-500">The review opens once the ERA arrives and Remy builds the posting plan.</p>
                ) : (
                  <div className={cn('rounded-xl px-4 py-3', r.status === 'posted' ? 'bg-emerald-50' : 'bg-red-50')}>
                    <p className={cn('text-[13px] font-semibold', r.status === 'posted' ? 'text-emerald-800' : 'text-red-700')}>
                      {r.status === 'posted' ? 'Posting approved and posted' : 'Posting rejected · flow ended'}
                    </p>
                    <p className="text-[12px] text-slate-600">By {r.decidedBy}{r.decidedAt ? ` on ${when(r.decidedAt)}` : ''}</p>
                    {r.comment && <p className="mt-1 text-[12.5px] text-slate-700">"{r.comment}"</p>}
                  </div>
                )}
              </div>
            </> : (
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
            )}
            <p className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-500">
              <Icon name="verified_user" className="mt-px text-[15px] text-slate-400" />
              Follows HIPAA X12 835 remittance with CARC / RARC codes and EFT reassociation (CCD+ TRN). Every action is recorded in the record log below and the Audit Log.
            </p>
          </div>
        </section>
      </div>
    </Page>
  )
}
