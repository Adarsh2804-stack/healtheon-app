/**
 * PipelineStatus (/pipeline) — unified patient RCM journey.
 *
 * Left: every patient, with a dot per teammate (Eva → Cody → Ari → Clara → Remy → Victor).
 * Right: the selected patient's journey as a flow, step by step, with every record
 * each teammate holds and a link to it. Data is read live from each teammate's store.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '../utils/cn'
import { Pager, usePaged } from '../components/common/Pager'
import { SubTabs } from '../components/common/SubTabs'
import { TeammateAvatar, TEAMMATE_INFO } from '../components/common/TeammateAvatar'
import { day } from '../eva/words'
import { usd } from '../ari/AriHome'
import { FLOW, journeys, STAGE_NAME, STATE_WORD, type Journey, type StepState } from '../pipeline/journey'

const DOT: Record<StepState, string> = { none: 'bg-slate-200', skipped: 'border border-slate-300 bg-white', done: 'bg-emerald-400', working: 'bg-blue-400 animate-pulse', waiting: 'bg-amber-400', problem: 'bg-red-400' }
const PILL: Record<StepState, string> = {
  none: 'bg-slate-100 text-slate-400', skipped: 'bg-slate-50 text-slate-400', done: 'bg-emerald-100 text-emerald-700', working: 'bg-blue-100 text-blue-700', waiting: 'bg-amber-100 text-amber-700', problem: 'bg-red-100 text-red-700',
}

type Stage = 'all' | 'needs' | 'progress' | 'paid' | 'stopped'
function stageOf(j: Journey): Exclude<Stage, 'all'> {
  if (j.outcome === 'paid') return 'paid'
  if (j.outcome === 'stopped') return 'stopped'
  return j.needs ? 'needs' : 'progress'
}
const STAGE_PILL: Record<Exclude<Stage, 'all'>, [string, string]> = {
  needs: ['Needs you', 'bg-amber-100 text-amber-700'],
  progress: ['In progress', 'bg-[#eef0fd] text-[#3346d3]'],
  paid: ['Paid', 'bg-emerald-100 text-emerald-700'],
  stopped: ['Stopped', 'bg-red-100 text-red-700'],
}

function PipelineDots({ j }: { j: Journey }) {
  return (
    <div className="flex items-center gap-1.5">
      {FLOW.map((t) => (
        <span key={t} title={`${TEAMMATE_INFO[t].name}: ${j.steps[t].word}`} className={cn('h-2.5 w-2.5 rounded-full', DOT[j.steps[t].state])} />
      ))}
    </div>
  )
}

/** The patient journey as a flow: one step per teammate, joined by a line, every record shown. */
function PatientJourney({ j }: { j: Journey }) {
  return (
    <div className="px-5 pb-5 pt-1">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-slate-500">
        <span>{j.visitId ? `Visit ${j.visitId}` : 'From EHR'} · {day(j.serviceDate)} · MRN {j.mrn}{j.payer ? ` · ${j.payer}` : ''}</span>
        <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', STAGE_PILL[stageOf(j)][1])}>{STAGE_PILL[stageOf(j)][0]}</span>
        {j.billed > 0 && <span>Billed <b className="font-semibold text-slate-800">{usd(j.billed)}</b></span>}
        {j.paid > 0 && <span>Paid <b className="font-semibold text-emerald-700">{usd(j.paid)}</b></span>}
      </div>
      {j.stopNote && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
          <span className="material-symbols-outlined text-[18px]">block</span><b className="font-semibold">{j.stopNote}.</b> Later steps do not start for this visit.
        </div>
      )}
      {j.needs && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800">
          <span className="material-symbols-outlined text-[18px]">flag</span>
          <span><b className="font-semibold">Next step · {TEAMMATE_INFO[j.needs.id].name}:</b> {j.needs.action ?? j.needs.word}</span>
        </div>
      )}
      <ol>
        {FLOW.map((t, i) => {
          const s = j.steps[t]
          const last = i === FLOW.length - 1
          return (
            <li key={t} className="relative flex gap-3 pb-4">
              {!last && <span className={cn('absolute left-[15px] top-9 bottom-0 w-0.5', j.steps[FLOW[i + 1]].items.length ? 'bg-[#c7cdf7]' : 'bg-slate-200')} />}
              <span className={cn('relative z-[1] h-8 w-8 shrink-0 rounded-full', (s.state === 'none' || s.state === 'skipped') && 'opacity-40 grayscale')}><TeammateAvatar id={t} size={32} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-slate-800">{i + 1}. {TEAMMATE_INFO[t].name} · {STAGE_NAME[t]}</span>
                  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold', PILL[s.state])}>
                    <span className={cn('h-1.5 w-1.5 rounded-full', DOT[s.state])} />{s.word}
                  </span>
                </div>
                {s.items.length === 0 ? (
                  <p className="mt-0.5 text-[11.5px] text-slate-400">{s.state === 'skipped' ? (j.key.startsWith('CLM-') ? 'The claim was entered by hand in Clara.' : t === 'ari' ? 'No procedure on this visit needs prior auth.' : t === 'eva' ? 'Notes came in from the EHR without an EVA visit.' : 'Not needed.') : s.state === 'working' ? s.word : t === 'victor' && j.steps.clara.state === 'done' ? 'No denial. Nothing to appeal.' : 'Not started.'}</p>
                ) : (
                  <ul className="mt-1 space-y-0.5">
                    {s.items.map((it) => (
                      <li key={it.id}>
                        <Link to={it.to} className="flex items-center gap-2 rounded px-1 py-0.5 text-[12px] hover:bg-[#f6f7fe]">
                          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[it.state])} />
                          <span className="shrink-0 whitespace-nowrap font-mono text-[#3346d3]">{it.id}</span>
                          <span className="truncate text-slate-600">{it.word} · {day(it.date)}</span>
                          {it.amount !== undefined && <span className="ml-auto shrink-0 tabular-nums text-slate-500">{usd(it.amount)}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export default function PipelineStatus() {
  const [tick, setTick] = useState(0)
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 2000); return () => clearInterval(t) }, [])
  const all = useMemo(() => journeys(), [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const [stage, setStage] = useState<Stage>('all')
  const [selected, setSelected] = useState<string | null>(null)

  const rows = useMemo(() => (stage === 'all' ? all : all.filter((p) => stageOf(p) === stage)), [all, stage])
  const { pageItems, pagerProps, setPage } = usePaged(rows)
  const count = (s: Exclude<Stage, 'all'>) => all.filter((p) => stageOf(p) === s).length
  const pick = selected ?? rows[0]?.key ?? null
  const sel = all.find((j) => j.key === pick) ?? null

  return (
    <div className="h-full min-h-0 flex flex-col gap-4">
      {all.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-8 text-center">
          <span className="material-symbols-outlined text-[36px] text-slate-300">inbox</span>
          <p className="mt-2 text-sm text-slate-500">No patients in the pipeline yet.</p>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-4">
          {/* Patient table */}
          <div className="glass rounded-2xl flex flex-col min-h-0 px-5 pt-3 pb-4">
            <SubTabs
              className="shrink-0"
              value={stage}
              onChange={(v) => { setStage(v); setPage(1); setSelected(null) }}
              tabs={[
                { id: 'all', label: 'All visits', count: all.length },
                { id: 'needs', label: 'Needs you', count: count('needs') },
                { id: 'progress', label: 'In progress', count: count('progress') },
                { id: 'paid', label: 'Paid', count: count('paid') },
                { id: 'stopped', label: 'Stopped', count: count('stopped') },
              ]}
            />
            <div className="flex-1 min-h-0 overflow-y-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 border-b border-[#eef0f4]">
                    <th className="py-2.5 font-semibold">Patient · visit</th>
                    <th className="py-2.5 font-semibold" title="Eva · Cody · Ari · Clara · Remy · Victor">Pipeline</th>
                    <th className="py-2.5 font-semibold">Stage</th>
                    <th className="py-2.5 font-semibold text-right">Last updated</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((p) => {
                    const st = STAGE_PILL[stageOf(p)]
                    const on = pick === p.key
                    return (
                      <tr key={p.key} onClick={() => setSelected(p.key)}
                        className={cn('border-b border-[#f1f2f6] cursor-pointer transition-colors', on ? 'bg-[#eef0fd]' : 'hover:bg-[#f7f8fc]')}>
                        <td className="py-2">
                          <div className="flex items-center gap-2.5">
                            <span className="material-symbols-outlined text-[18px] text-[#3346d3]">person</span>
                            <span className="min-w-0 leading-tight">
                              <span className="block truncate text-[13px] font-semibold text-slate-700">{p.patientName}</span>
                              <span className="block text-[11px] text-slate-400">{p.visitId ?? (p.key.startsWith('CLM-') ? 'Claim entered by hand' : 'EHR note')} · {day(p.serviceDate)} · MRN {p.mrn}</span>
                            </span>
                          </div>
                        </td>
                        <td className="py-2"><PipelineDots j={p} /></td>
                        <td className="py-2"><span className={cn('px-2 py-0.5 rounded-full text-[11px] font-semibold', st[1])}>{st[0]}</span></td>
                        <td className="whitespace-nowrap py-2 pl-3 text-right text-[11.5px] text-slate-400">{p.updatedAt ? new Date(p.updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'}</td>
                      </tr>
                    )
                  })}
                  {pageItems.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-[13px] text-slate-400">No visits here.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pt-2">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                <span className="text-slate-400">Dots: Eva · Cody · Ari · Clara · Remy · Victor</span>
                {(['done', 'working', 'waiting', 'problem', 'skipped'] as StepState[]).map((s) => (
                  <span key={s} className="flex items-center gap-1"><span className={cn('h-2 w-2 rounded-full', DOT[s].replace(' animate-pulse', ''))} />{STATE_WORD[s]}</span>
                ))}
              </span>
            </div>
            <Pager {...pagerProps} noun="visits" className="shrink-0" />
          </div>

          {/* Patient journey */}
          <div className="glass rounded-2xl flex flex-col min-h-0">
            <div className="flex items-center gap-2 px-5 pt-4 pb-2 shrink-0">
              <span className="material-symbols-outlined text-[18px] text-[#3346d3]">timeline</span>
              <h3 className="text-[14px] font-semibold text-slate-900 truncate">{sel ? `${sel.patientName} · visit journey` : 'Visit journey'}</h3>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              {sel ? <PatientJourney j={sel} /> : <p className="px-5 pb-5 text-[13px] text-slate-400">Pick a visit on the left to see each step of its journey.</p>}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
