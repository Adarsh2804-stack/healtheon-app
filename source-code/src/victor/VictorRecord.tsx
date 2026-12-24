/* Victor · denial preview (same layout as the other teammates):
   - header: patient, status, denial facts, linked teammate, amount at stake;
   - left: the denial (CARC / RARC codes and the clearinghouse or payer comments) and Victor's analysis:
     classification, root-cause hypothesis, recommended fix, chance of winning, deadline, and evidence from the record;
   - right: the AI-drafted appeal letter (editable) with Send reappeal / Drop appeal always in view, and the activity.
   Drop ends the flow. */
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
import { doctorSignAppeal, dropAppeal, editLetter, get, sendAppeal } from './denials'
import { CasePill, victorTeammates } from './VictorHome'

const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function Head({ icon, children }: { icon: string; children: ReactNode }) {
  return <p className="mb-2 mt-4 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-400 first:mt-0"><Icon name={icon} className="text-[15px] text-[#3346d3]" />{children}</p>
}

export default function VictorRecord() {
  const { caseId = '' } = useParams()
  const { me } = useMe()
  const [, setTick] = useState(0)
  const [side, setSide] = useState<'letter' | 'activity'>('letter')
  const [draft, setDraft] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [needReason, setNeedReason] = useState(false)
  const [docOk, setDocOk] = useState(false)
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])

  const c = get(caseId)
  if (!c) return <Page><ErrorBox>This denial isn't here any more.</ErrorBox></Page>

  const who = me?.name ?? 'Denials specialist'
  const refresh = () => setTick((x) => x + 1)
  const editing = draft !== null
  const daysLeft = Math.max(0, Math.ceil((c.dueAt - Date.now()) / 86_400_000))
  const facts = [c.id, c.payer, `${c.source === 'Clara' ? 'Claim' : 'Prior auth'} ${c.sourceId}`, day(c.serviceDate), `Appeal due ${day(new Date(c.dueAt).toISOString().slice(0, 10))}`]
  const banner = {
    review: { cls: 'bg-amber-50 text-amber-900', icon: 'gavel', text: `Victor drafted the appeal. Check the analysis and the letter, edit it if needed, then send the reappeal or drop it. ${daysLeft} days left to appeal.` },
    appealed: { cls: 'bg-[#eef0fd] text-[#26339c]', icon: 'hourglass_top', text: `Reappeal ${c.ref} sent to ${c.payer}${c.sentAt ? ` on ${when(c.sentAt)}` : ''}. Waiting for the payer's answer…` },
    overturned: { cls: 'bg-emerald-50 text-emerald-900', icon: 'verified', text: `Overturned · ${c.ref}. ${c.payerNote ?? ''} ${c.source === 'Clara' ? 'The claim is accepted and moves on to Remy for payment.' : 'The prior auth is approved in Ari.'}` },
    upheld: { cls: 'bg-red-50 text-red-900', icon: 'block', text: `Upheld by ${c.payer} · ${c.ref}. ${c.payerNote ?? ''}` },
    dropped: { cls: 'bg-slate-100 text-slate-700', icon: 'do_not_disturb_on', text: `Dropped by ${c.decidedBy}: ${c.comment ?? ''}. The flow ended; nothing was sent.` },
  }[c.status]

  return (
    <Page flow>
      <RecordLog ids={[c.id]} />
      <RecordHeader name={c.patientName} pill={<CasePill status={c.status} />} facts={[...facts, `At stake ${usd(c.amount)}`]} teammates={<TeammateTags links={victorTeammates(c)} labels />} />

      <div className={cn('flex shrink-0 items-center gap-3 rounded-2xl px-5 py-2.5', banner.cls)}>
        <Icon name={banner.icon} className="text-[20px]" />
        <p className="min-w-0 flex-1 text-[13px] font-medium">{banner.text}</p>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* denial + analysis */}
        <section className="min-h-0 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <Head icon="report">Denial · {c.source === 'Clara' ? 'clearinghouse 277CA' : 'payer 278 response'}</Head>
          <ul className="m-0 list-none space-y-1.5 p-0">
            {c.codes.map((x, i) => (
              <li key={i} className="flex items-start gap-3 rounded-lg bg-red-50 px-3 py-2">
                <span className="shrink-0 font-mono text-[13px] font-semibold text-red-700">{x.group}-{x.carc}{x.rarc && <span className="ml-1 text-[11.5px] font-medium text-red-500">/ {x.rarc}</span>}</span>
                <span className="min-w-0 text-[12.5px] text-slate-700">{x.text}{c.comments[i] && <span className="block text-[12px] text-slate-500">"{c.comments[i]}"</span>}</span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-[11.5px] text-slate-500">{c.what} · denied {when(c.deniedAt)}</p>

          <Head icon="auto_awesome">Victor's analysis</Head>
          <dl className="m-0 divide-y divide-slate-100 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between gap-3 px-4 py-2"><dt className="text-[12.5px] text-slate-500">Classification</dt><dd className="m-0 text-[13px] font-medium text-slate-800">{c.category}</dd></div>
            <div className="px-4 py-2.5">
              <dt className="flex items-center justify-between text-[12.5px] text-slate-500">Root-cause hypothesis<span className="text-[11.5px] font-medium text-slate-600">{c.confidence}% confident</span></dt>
              <dd className="m-0 mt-1 text-[12.5px] leading-relaxed text-slate-700">{c.rootCause}</dd>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#3346d3]" style={{ width: `${c.confidence}%` }} /></div>
            </div>
            <div className="px-4 py-2.5"><dt className="text-[12.5px] text-slate-500">Recommended fix</dt><dd className="m-0 mt-0.5 text-[12.5px] font-medium text-slate-800">{c.fix}</dd></div>
            <div className="grid grid-cols-2 divide-x divide-slate-100">
              <div className="px-4 py-2"><dt className="text-[12px] text-slate-500">Chance of winning</dt><dd className={cn('m-0 text-[15px] font-semibold', c.winChance >= 75 ? 'text-emerald-700' : 'text-amber-700')}>{c.winChance}%</dd></div>
              <div className="px-4 py-2"><dt className="text-[12px] text-slate-500">Appeal deadline</dt><dd className={cn('m-0 text-[15px] font-semibold', daysLeft <= 14 ? 'text-red-700' : 'text-slate-800')}>{daysLeft} days left</dd></div>
            </div>
          </dl>

          <Head icon="format_quote">Evidence from the medical record</Head>
          {c.evidence.length === 0 ? <p className="text-[12.5px] text-slate-500">No quotes found in the notes.</p> : (
            <ul className="m-0 list-none space-y-1.5 p-0">
              {c.evidence.map((e) => (
                <li key={e.label} className="rounded-lg bg-slate-50 px-3 py-2 text-[12.5px] leading-relaxed text-slate-600">
                  <span className="font-medium text-slate-800">{e.label}</span><br />"{e.quote}" <span className="text-[11px] text-slate-400">{e.section}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* letter + decision | activity */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <div className="flex shrink-0 items-end justify-between gap-3 border-b border-slate-200 px-6 pt-4">
            <div role="tablist" className="flex gap-6">
              {([['letter', 'Appeal letter'], ['activity', `Activity (${c.history.length})`]] as const).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={side === k} onClick={() => setSide(k)}
                  className={cn('-mb-px border-b-2 pb-2.5 text-[13.5px] font-medium', side === k ? 'border-[#3346d3] text-[#3346d3]' : 'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>
              ))}
            </div>
            {side === 'letter' && (
              <div className="flex items-center gap-2 pb-2">
                <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', c.edited ? 'bg-[#eef0fd] text-[#26339c]' : 'bg-slate-100 text-slate-600')}>{c.edited ? 'Edited by you' : 'AI draft'}</span>
                {editing ? <>
                  <button type="button" onClick={() => setDraft(null)} className="h-8 rounded-lg px-2.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
                  <Btn size="sm" onClick={() => { editLetter(c.id, draft, who); setDraft(null); refresh() }}>Save</Btn>
                </> : c.status === 'review' ? <>
                  {c.edited && <button type="button" onClick={() => { editLetter(c.id, c.draft, who); refresh() }} className="h-8 rounded-lg px-2 text-[12px] font-medium text-slate-500 hover:bg-slate-100">Back to AI draft</button>}
                  <button type="button" aria-label="Edit letter" title="Edit letter" onClick={() => setDraft(c.letter)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Icon name="edit" className="text-[18px]" /></button>
                </> : null}
              </div>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
            {side === 'letter' ? (
              editing
                ? <textarea value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Appeal letter" className="h-full min-h-[220px] w-full resize-none rounded-lg border border-[#3346d3] px-3 py-2 font-[inherit] text-[12.5px] leading-relaxed focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10" />
                : <pre className="m-0 whitespace-pre-wrap font-[inherit] text-[12.5px] leading-relaxed text-slate-700">{c.letter}</pre>
            ) : (
              <ol className="m-0 list-none space-y-3 p-0">
                {[...c.history].reverse().map((h, k) => (
                  <li key={k} className="flex gap-3">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', k === 0 ? 'bg-[#3346d3]' : 'bg-slate-300')} />
                    <div className="min-w-0"><p className="text-[13px] text-slate-700">{h.text}</p><p className="text-[11.5px] text-slate-400">{h.by} · {when(h.at)}</p></div>
                  </li>
                ))}
              </ol>
            )}
          </div>
          {/* decision, always in view */}
          <div className="shrink-0 border-t border-slate-200 px-6 py-3">
            {c.status === 'review' ? <>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2">
                {c.doctorSign
                  ? <span className="inline-flex items-center gap-2 text-[12.5px] text-emerald-800"><Icon name="verified" className="text-[17px] text-emerald-600" />Doctor e-signed the letter: {c.doctorSign.by}</span>
                  : <>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-slate-700"><input type="checkbox" checked={docOk} disabled={editing} onChange={(e) => setDocOk(e.target.checked)} className="h-4 w-4 accent-[#3346d3]" />Doctor: I reviewed the appeal letter and the medical record</label>
                    <Btn size="sm" variant="ghost" disabled={!docOk || editing} onClick={() => { doctorSignAppeal(c.id, who); setDocOk(false); refresh() }}>Apply doctor e-signature</Btn>
                  </>}
              </div>
              <div className="flex items-start gap-2">
                <input value={comment} onChange={(e) => { setComment(e.target.value); setNeedReason(false) }} aria-label="Comment"
                  placeholder="Comment (optional to send, required to drop)"
                  className={cn('h-9 min-w-0 flex-1 rounded-lg border px-3 text-[13px] focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10', needReason ? 'border-red-400' : 'border-slate-200 focus:border-[#3346d3]')} />
                <button type="button" disabled={editing} onClick={() => { if (!comment.trim()) { setNeedReason(true); return } dropAppeal(c.id, comment, who); setComment(''); refresh() }}
                  className="h-9 shrink-0 rounded-lg border border-red-200 bg-white px-4 text-[13px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-40">Drop appeal</button>
                <Btn disabled={editing || !c.doctorSign} onClick={() => { sendAppeal(c.id, comment, who); setComment(''); refresh() }}>Send reappeal</Btn>
              </div>
              <p className={cn('mt-1 text-[11.5px]', needReason ? 'text-red-600' : 'text-slate-400')}>
                {needReason ? "Add a comment saying why you're dropping this appeal." : editing ? 'Save the letter first.' : !c.doctorSign ? 'The doctor e-signs the letter before the reappeal can be sent.' : `Reviewing as ${who}. Sends the letter above through the clearinghouse (X12 275 with the medical record). Dropping ends the flow.`}
              </p>
            </> : (
              <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-slate-500">
                <Icon name="verified_user" className="mt-px text-[15px] text-slate-400" />
                {c.decidedBy ? `Decided by ${c.decidedBy}${c.comment ? `: "${c.comment}"` : ''}. ` : ''}Denial codes follow HIPAA X12 CARC / RARC. Every action is recorded in the record log below and the Audit Log.
              </p>
            )}
          </div>
        </section>
      </div>
    </Page>
  )
}
