/* "After the visit": what happens to an eligible visit once the patient has been seen, as a checklist.
   Eligible → visit on the service date → Cody pulls the doctor notes → initial coding → prior auth (Ari,
   only if a procedure needs it) → final coding → claim (Clara) → payment (Remy) / denial (Victor).
   Every line is read from the visit's real records, so nothing shows as done before it happened. */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon, Panel } from '../admin/ui'
import { useMe } from '../admin/access'
import { useAuthStore } from '../store/authStore'
import { cn } from '../utils/cn'
import { Btn } from './kit'
import { day } from './words'
import { journeys } from '../pipeline/journey'
import { pullForVisit } from '../cody/coding'
import { clearLinks } from '../pipeline/links'
import { TeammateAvatar, type TeammateKey } from '../components/common/TeammateAvatar'
import type { Appointment } from './frontdesk'

type State = 'done' | 'now' | 'next' | 'problem' | 'skip'
interface Line { key: string; who: TeammateKey | null; title: string; detail: string; state: State; to?: string; action?: React.ReactNode }

const DOT: Record<State, { icon: string; cls: string; word: string }> = {
  done: { icon: 'check_circle', cls: 'text-emerald-600', word: 'Done' },
  now: { icon: 'pending', cls: 'text-[#3346d3]', word: 'In progress' },
  next: { icon: 'radio_button_unchecked', cls: 'text-slate-300', word: 'Not yet' },
  problem: { icon: 'error', cls: 'text-rose-600', word: 'Problem' },
  skip: { icon: 'remove_circle_outline', cls: 'text-slate-300', word: 'Not needed' },
}

/** onChange: tell the page something moved, so its header (teammates) updates too */
export function AfterVisit({ a, onChange }: { a: Appointment; onChange?: () => void }) {
  const [, setTick] = useState(0)
  const [err, setErr] = useState('')
  const me = useMe()
  const who = useAuthStore((s) => s.user?.full_name ?? 'User')
  const j = journeys().find((x) => x.visitId === a.id)
  // while a teammate is still working on this visit (Cody checking, payer answering), keep the page current
  const busy = !!j && Object.values(j.steps).some((s) => s.items.some((i) => i.status === 'verifying' || i.status === 'in_progress' || i.status === 'review_requested' || i.status === 'submitted' || i.status === 'era_pending'))
  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => { clearLinks(); setTick((x) => x + 1); onChange?.() }, 1500)
    return () => clearInterval(t)
  }, [busy, onChange])
  if (!j) return null

  const today = new Date().toISOString().slice(0, 10)
  const held = a.serviceDate <= today
  const cody = j.steps.cody.items[0]
  const ari = j.steps.ari
  const clara = j.steps.clara.items[0]
  const remy = j.steps.remy.items[0]
  const victor = j.steps.victor.items[0]
  const canPull = me.isAdmin || me.can('coding', 'edit')
  const needsAuth = ari.items.length > 0 || cody?.status === 'partially_coded' && ari.state !== 'skipped'

  const pull = () => {
    const r = pullForVisit(a.id, who)
    if (typeof r === 'string') setErr(r); else { setErr(''); clearLinks(); setTick((x) => x + 1); onChange?.() }
  }

  const lines: Line[] = [
    { key: 'eva', who: 'eva', title: 'Eligibility verified', detail: 'EVA confirmed active coverage (271).', state: 'done' },
    { key: 'visit', who: null, title: `Patient visit · ${day(a.serviceDate)}`, detail: held ? 'The patient has been seen by the doctor.' : 'Scheduled. The rest starts after the patient is seen.', state: held ? 'done' : 'next' },
    cody
      ? { key: 'notes', who: 'cody', title: 'Doctor notes sent to Cody', detail: `${cody.id} · pulled from the EHR.`, state: 'done', to: cody.to }
      : {
          key: 'notes', who: 'cody', title: 'Doctor notes sent to Cody',
          detail: !held ? 'Cody pulls the doctor notes from the EHR after the visit.' : canPull ? 'The visit is done. Pull the doctor notes into Cody to start coding.' : 'The visit is done. Waiting for Cody to pull the doctor notes from the EHR.',
          state: held ? 'now' : 'next',
          action: held && canPull ? <Btn size="sm" onClick={pull}>Pull doctor notes into Cody</Btn> : undefined,
        },
    {
      key: 'code1', who: 'cody', title: 'Initial coding (ICD-10-CM)',
      detail: !cody ? 'Starts once the notes are in Cody.'
        : cody.status === 'procedure_pending' ? 'Notes are in. Waiting for the coding check.'
        : cody.status === 'verifying' || cody.status === 'in_progress' ? 'Cody is checking the notes.'
        : cody.status === 'failed' ? 'Coding failed. The coder needs to fix the notes and check again.'
        : cody.status === 'partially_coded' ? 'Partially coded: a procedure needs prior auth first.'
        : 'Coded.',
      state: !cody ? 'next' : cody.status === 'failed' ? 'problem' : cody.status === 'procedure_pending' || cody.status === 'in_progress' || cody.status === 'verifying' ? 'now' : 'done',
      to: cody?.to,
    },
    {
      key: 'auth', who: 'ari', title: 'Prior auth for the procedure (Ari)',
      detail: ari.items[0] ? `${ari.items[0].id} · ${ari.items[0].word}` : ari.state === 'skipped' ? 'No procedure that needs prior auth.' : needsAuth ? ari.word : 'Only if the doctor plans a procedure that needs it.',
      state: ari.items[0] ? (ari.state === 'done' ? 'done' : ari.state === 'problem' ? 'problem' : 'now') : ari.state === 'skipped' ? 'skip' : needsAuth ? 'now' : 'next',
      to: ari.items[0]?.to,
    },
    ...(needsAuth ? [{
      key: 'code2', who: 'cody' as const, title: 'Treatment done · final coding (CPT)',
      detail: cody?.status === 'coded' ? 'Final codes done after the procedure.' : ari.state === 'done' ? 'Prior auth approved. Waiting for the final coding check.' : 'After the prior auth is approved and the procedure is done.',
      state: (cody?.status === 'coded' ? 'done' : ari.state === 'done' ? 'now' : 'next') as State, to: cody?.to,
    }] : []),
    {
      key: 'claim', who: 'clara', title: 'Claim (Clara · 837P)',
      detail: clara ? `${clara.id} · ${clara.word}` : cody?.status === 'coded' ? 'Coded. Ready to send to Clara.' : 'After coding is finished.',
      state: clara ? (clara.state === 'done' ? 'done' : clara.state === 'problem' ? 'problem' : 'now') : cody?.status === 'coded' ? 'now' : 'next',
      to: clara?.to,
    },
    {
      key: 'pay', who: 'remy', title: 'Payment (Remy · 835)',
      detail: remy ? `${remy.id} · ${remy.word}` : 'After the clearinghouse accepts the claim.',
      state: remy ? (remy.state === 'done' ? 'done' : remy.state === 'problem' ? 'problem' : 'now') : 'next',
      to: remy?.to,
    },
    ...(victor ? [{ key: 'denial', who: 'victor' as const, title: 'Denial being appealed (Victor)', detail: `${victor.id} · ${victor.word}`, state: (victor.state === 'done' ? 'done' : victor.state === 'problem' ? 'problem' : 'now') as State, to: victor.to }] : []),
  ]

  return (
    <Panel title="After the visit" icon="checklist">
      <ol className="m-0 flex list-none flex-col p-0">
        {lines.map((l, i) => {
          const d = DOT[l.state]
          return (
            <li key={l.key} className="flex gap-3">
              <span className="flex flex-col items-center">
                <Icon name={d.icon} fill={l.state !== 'next'} className={cn('text-[20px]', d.cls)} />
                {i < lines.length - 1 && <span className={cn('w-px flex-1', l.state === 'done' ? 'bg-emerald-300' : 'bg-slate-200')} />}
              </span>
              <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4 gap-y-1.5 pb-3.5">
                <div className="flex min-w-0 items-start gap-2">
                  {l.who && <TeammateAvatar id={l.who} size={22} />}
                  <div className="min-w-0">
                    <p className={cn('text-[13px] font-semibold', l.state === 'next' || l.state === 'skip' ? 'text-slate-500' : 'text-slate-900')}>{l.title}</p>
                    <p className="text-[12.5px] text-slate-600">{l.detail}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {l.action}
                  {l.to && <Link to={l.to} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">Open</Link>}
                  <span className={cn('text-[11.5px] font-medium', d.cls === 'text-slate-300' ? 'text-slate-400' : d.cls)}>{d.word}</span>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {err && <p className="mt-1 text-[12.5px] text-rose-700">{err}</p>}
    </Panel>
  )
}
