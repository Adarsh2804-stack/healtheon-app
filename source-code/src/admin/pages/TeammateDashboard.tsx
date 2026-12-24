/* The dashboard for everyone who works with AI teammates, shaped by the teammates their role can open: one
   teammate gets that teammate's numbers and queues; two to six get the same page plus "Work by teammate", with a
   row for each. More teammates add rows, never blocks. The switch at the top narrows the page to one teammate. */
import { useEffect, useState, type ReactNode } from 'react'
import type { Todo } from '../../tasks/todo'
import { ColumnChart } from './dashCharts'
import { DashCard, DashPage, DashRow, DashTop, viewLink, type Stat, type Tint } from './dashKit'
import { Link, useNavigate } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { isEmergency, list as listAppointments, statusOf as apptStatus, todayIso } from '../../eva/frontdesk'
import { ApptPill } from '../../eva/EvaHome'
import { CodePill, hasPreview } from '../../cody/CodyHome'
import { ariGroup, claraGroup, victorGroup, type Group } from '../../pipeline/groups'
import { list as listNotes, needsPerson, statusOf as noteStatus } from '../../cody/coding'
import { list as listAuths } from '../../ari/priorAuth'
import { AuthPill, usd } from '../../ari/AriHome'
import { list as listClaims } from '../../clara/claims'
import { ClaimPill } from '../../clara/ClaraHome'
import { list as listPostings, totals as eraTotals } from '../../remy/posting'
import { PostPill } from '../../remy/RemyHome'
import { list as listCases } from '../../victor/denials'
import { CasePill } from '../../victor/VictorHome'
import { TeammateAvatar } from '../../components/common/TeammateAvatar'
import { TEAMMATE_LABEL, TEAMMATE_MODULE, type TeammateId } from '../data'
import { useMe } from '../access'
import { Btn } from '../ui'

/** Every teammate's own statuses fall into the same four groups, so their work can be counted together. */
const GROUPS: { id: Group; label: string; short: string; across: string; icon: string; color: string; tint: Tint }[] = [
  { id: 'todo', label: 'To do', short: 'To do', across: 'Waiting for you', icon: 'pending_actions', color: '#e0a030', tint: 'amber' },
  { id: 'moving', label: 'In progress', short: 'In progress', across: 'Being checked or with the payer', icon: 'hourglass_top', color: '#7c8af0', tint: 'blue' },
  { id: 'done', label: 'Done', short: 'Done', across: 'Finished with no problem', icon: 'task_alt', color: '#5ac8a0', tint: 'green' },
  { id: 'problem', label: 'Rejected or failed', short: 'Rejected', across: 'Came back with a problem', icon: 'error', color: '#d9505c', tint: 'red' },
]

interface Rec { id: string; team: TeammateId; patient: string; date: string; at: number; group: Group; pill: ReactNode; to: string }
interface Queue { label: string; note: string; count: number; to: string }
interface Team {
  id: TeammateId
  recs: Rec[]
  /** what each group means for this teammate, and the list it opens (the whole list when a group holds several statuses) */
  groups: Record<Group, { note: string; to: string }>
  queues: Queue[]
  actions: { label: string; icon: string; to: string; primary?: boolean }[]
}

const nameOf = (id: TeammateId) => TEAMMATE_LABEL[id].split(' ·')[0]
const sumOf = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((n, r) => n + f(r), 0)

function evaTeam(): Team {
  const rows = listAppointments().map((a) => ({ a, s: apptStatus(a) }))
  const today = todayIso()
  const n = (...s: string[]) => rows.filter((r) => s.includes(r.s)).length
  return {
    id: 'eva',
    recs: rows.map(({ a, s }) => ({ id: a.id, team: 'eva', patient: a.patientName, date: a.serviceDate, at: a.createdAt, to: `/eva/visits/${a.id}`, pill: <ApptPill status={s} />,
      group: s === 'draft' ? 'todo' : s === 'verifying' ? 'moving' : s === 'eligible' ? 'done' : 'problem' })),
    groups: {
      todo: { note: 'Eligibility not checked', to: '/eva?status=draft' }, moving: { note: 'Checking eligibility', to: '/eva?status=verifying' },
      done: { note: 'Eligible', to: '/eva?status=eligible' }, problem: { note: 'Expired, exhausted or not eligible', to: '/eva?status=rejected' },
    },
    queues: [
      { label: 'Check eligibility', note: 'Scheduled, not checked yet', count: n('draft'), to: '/eva?status=draft' },
      { label: 'Fix coverage', note: 'Expired, exhausted or not eligible', count: n('expired', 'exhausted', 'not_eligible'), to: '/eva?status=rejected' },
      { label: 'Emergency visits', note: `${rows.filter(({ a }) => isEmergency(a) && a.serviceDate >= today).length} still to come`, count: rows.filter(({ a }) => isEmergency(a)).length, to: '/eva?view=emergency' },
      { label: 'Upcoming visits', note: `${rows.filter(({ a }) => a.serviceDate === today).length} today`, count: rows.filter(({ a }) => a.serviceDate >= today).length, to: '/eva?view=upcoming' },
    ],
    actions: [{ label: 'Ask EVA', icon: 'forum', to: '/eva/ask' }, { label: 'Check eligibility', icon: 'fact_check', to: '/eva/new', primary: true }],
  }
}

function codyTeam(): Team {
  const rows = listNotes().map((r) => ({ r, s: noteStatus(r) }))
  const n = (s: string) => rows.filter((x) => x.s === s).length
  return {
    id: 'cody',
    recs: rows.map(({ r, s }) => ({ id: r.id, team: 'cody', patient: r.patientName, date: r.serviceDate, at: r.createdAt, pill: <CodePill status={s} />,
      to: hasPreview(s) ? `/cody/records/${r.id}` : `/cody?status=${s}`,
      group: needsPerson(r) ? 'todo' : s === 'coded' ? 'done' : s === 'failed' ? 'problem' : 'moving' })),
    groups: {
      todo: { note: 'To code, final check, e-sign or send', to: '/cody?view=todo' }, moving: { note: 'Being coded or waiting on Ari', to: '/cody?view=moving' },
      done: { note: 'Coded and sent to Clara', to: '/cody?view=done' }, problem: { note: 'Coding failed', to: '/cody?status=failed' },
    },
    queues: [
      { label: 'Code notes', note: 'Waiting for coding', count: n('procedure_pending'), to: '/cody?status=procedure_pending' },
      { label: 'Audit and e-sign', note: 'Coded, not signed yet', count: rows.filter((x) => (x.s === 'coded' || x.s === 'partially_coded') && !x.r.signed).length, to: '/cody?view=esign' },
      { label: 'Partially coded', note: 'Procedure needs prior auth', count: n('partially_coded'), to: '/cody?status=partially_coded' },
      { label: 'Fix failed notes', note: 'Correct the notes and check again', count: n('failed'), to: '/cody?status=failed' },
    ],
    actions: [{ label: 'Ask Cody', icon: 'forum', to: '/cody/ask' }, { label: 'Upload doctor notes', icon: 'upload_file', to: '/cody?upload=1', primary: true }],
  }
}

function ariTeam(): Team {
  const rows = listAuths()
  const n = (s: string) => rows.filter((r) => r.status === s).length
  // an approved request from Cody still has to be handed back to Cody for final coding
  const handBack = rows.filter((r) => r.status === 'approved' && r.source === 'Cody').length
  return {
    id: 'ari',
    recs: rows.map((r) => ({ id: r.id, team: 'ari', patient: r.patientName, date: r.serviceDate, at: r.createdAt, to: `/ari/requests/${r.id}`, pill: <AuthPill status={r.status} />,
      group: ariGroup(r) })),
    groups: {
      todo: { note: 'To send to the payer or Cody', to: '/ari?view=todo' }, moving: { note: 'Waiting for the payer', to: '/ari?status=review_requested' },
      done: { note: 'Approved', to: '/ari?view=done' }, problem: { note: 'Denied by the payer', to: '/ari?status=denied' },
    },
    queues: [
      { label: 'Send to payer', note: 'Review required', count: n('review_required'), to: '/ari?status=review_required' },
      { label: 'Send to Cody', note: 'Approved, ready for final coding', count: handBack, to: '/ari?status=approved' },
      { label: 'Reauthorize', note: 'Denied, fix and send again', count: n('denied'), to: '/ari?status=denied' },
      { label: 'Waiting for payer', note: 'Review requested', count: n('review_requested'), to: '/ari?status=review_requested' },
    ],
    actions: [{ label: 'Ask Ari', icon: 'forum', to: '/ari/ask' }, { label: 'Send next request', icon: 'outgoing_mail', to: '/ari?status=review_required', primary: true }],
  }
}

function claraTeam(): Team {
  const rows = listClaims()
  const of = (s: string) => rows.filter((r) => r.status === s)
  return {
    id: 'clara',
    recs: rows.map((r) => ({ id: r.id, team: 'clara', patient: r.patientName, date: r.serviceDate, at: r.createdAt, to: `/clara/claims/${r.id}`, pill: <ClaimPill status={r.status} />,
      group: claraGroup(r) })),
    groups: {
      todo: { note: 'To review or submit', to: '/clara?view=todo' }, moving: { note: 'With the clearinghouse', to: '/clara?status=submitted' },
      done: { note: `Accepted · ${usd(sumOf(of('accepted'), (r) => r.total))}`, to: '/clara?status=accepted' }, problem: { note: 'Rejected', to: '/clara?view=problem' },
    },
    queues: [
      { label: 'Review claims', note: 'Ready for review', count: of('ready').length, to: '/clara?status=ready' },
      { label: 'Submit claims', note: 'Approved, not sent yet', count: of('approved').length, to: '/clara?status=approved' },
      { label: 'Fix rejections', note: 'Edit and resubmit', count: of('ch_rejected').length, to: '/clara?status=ch_rejected' },
      { label: 'With clearinghouse', note: 'Waiting for its answer', count: of('submitted').length, to: '/clara?status=submitted' },
    ],
    actions: [{ label: 'Ask Clara', icon: 'forum', to: '/clara/ask' }, { label: 'Review next claim', icon: 'rate_review', to: '/clara?status=ready', primary: true }],
  }
}

function remyTeam(): Team {
  const rows = listPostings()
  const of = (s: string) => rows.filter((r) => r.status === s)
  return {
    id: 'remy',
    recs: rows.map((r) => ({ id: r.id, team: 'remy', patient: r.patientName, date: r.serviceDate, at: r.createdAt, to: `/remy/posting/${r.id}`, pill: <PostPill status={r.status} />,
      group: r.status === 'review' ? 'todo' : r.status === 'era_pending' ? 'moving' : r.status === 'posted' ? 'done' : 'problem' })),
    groups: {
      todo: { note: 'Payments to review', to: '/remy?status=review' }, moving: { note: 'Waiting for the ERA', to: '/remy?status=era_pending' },
      done: { note: `Posted · ${usd(sumOf(of('posted'), (r) => (r.era ? eraTotals(r.era).paid : 0)))}`, to: '/remy?status=posted' }, problem: { note: 'Posting rejected', to: '/remy?status=rejected' },
    },
    queues: [
      { label: 'Review payments', note: 'ERA matched, waiting for your OK', count: of('review').length, to: '/remy?status=review' },
      { label: 'Waiting for ERA', note: 'Accepted claims, 835 not in yet', count: of('era_pending').length, to: '/remy?status=era_pending' },
      { label: 'Rejected postings', note: 'Flow ended', count: of('rejected').length, to: '/remy?status=rejected' },
    ],
    actions: [{ label: 'Ask Remy', icon: 'forum', to: '/remy/ask' }, { label: 'Review next payment', icon: 'rate_review', to: '/remy?status=review', primary: true }],
  }
}

function victorTeam(): Team {
  const rows = listCases()
  const of = (s: string) => rows.filter((r) => r.status === s)
  return {
    id: 'victor',
    recs: rows.map((r) => ({ id: r.id, team: 'victor', patient: r.patientName, date: r.serviceDate, at: r.createdAt, to: `/victor/cases/${r.id}`, pill: <CasePill status={r.status} />,
      group: victorGroup(r) })),
    groups: {
      todo: { note: 'Denials to review', to: '/victor?status=review' }, moving: { note: 'Appeals with the payer', to: '/victor?status=appealed' },
      done: { note: `Overturned · ${usd(sumOf(of('overturned'), (r) => r.amount))}`, to: '/victor?status=overturned' }, problem: { note: 'Upheld or dropped', to: '/victor?view=problem' },
    },
    queues: [
      { label: 'Review appeals', note: 'AI draft ready, waiting for your OK', count: of('review').length, to: '/victor?status=review' },
      { label: 'Appeals sent', note: 'Waiting for the payer', count: of('appealed').length, to: '/victor?status=appealed' },
      { label: 'Upheld', note: 'Payer kept the denial', count: of('upheld').length, to: '/victor?status=upheld' },
    ],
    actions: [{ label: 'Ask Victor', icon: 'forum', to: '/victor/ask' }, { label: 'Review next denial', icon: 'gavel', to: '/victor?status=review', primary: true }],
  }
}

const BUILD: Record<TeammateId, () => Team> = { eva: evaTeam, cody: codyTeam, ari: ariTeam, clara: claraTeam, remy: remyTeam, victor: victorTeam }

const DAYS = 30
const MAX_QUEUES = 5
const MIN_RECENT = 5
const th = 'px-5 py-2 text-left text-[12px] font-medium text-slate-500'
const dayStart = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime() }
const shortDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** New records per day over the last 30 days, each column split by where those records stand now. */
function perDay(recs: Rec[]) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const days = Array.from({ length: DAYS }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - (DAYS - 1 - i)); return d })
  const index = new Map(days.map((d, i) => [d.getTime(), i]))
  const columns = days.map((d) => ({ key: String(d.getTime()), label: new Date(d.getTime() + 43_200_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), values: { todo: 0, moving: 0, done: 0, problem: 0 } as Record<Group, number> }))
  recs.forEach((r) => { const i = index.get(dayStart(r.at)); if (i !== undefined) columns[i].values[r.group]++ })
  return { columns, total: sumOf(columns, (c) => GROUPS.reduce((n, g) => n + c.values[g.id], 0)) }
}

/** Each teammate's records, split by where they stand. Every number opens that list. */
function WorkByTeammate({ teams }: { teams: Team[] }) {
  const rows = teams.map((t) => ({ t, n: Object.fromEntries(GROUPS.map((g) => [g.id, t.recs.filter((r) => r.group === g.id).length])) as Record<Group, number> }))
  return (
    <DashCard flush title="Work by teammate" sub="Every number opens its list">
      <table className="h-full w-full table-fixed border-collapse text-[13px]">
        <thead><tr className="bg-[#f8f9fc] text-[12px] text-slate-500">
          <th className="py-2 pl-5 pr-2 text-left font-medium">Teammate</th>
          {GROUPS.map((g) => <th key={g.id} title={g.label} className="w-[17%] py-2 pr-1 text-center font-medium last:pr-4 max-sm:text-[11px]">{g.short}</th>)}
        </tr></thead>
        <tbody>
          {rows.map(({ t, n }) => (
            <tr key={t.id} className="border-t border-[#f0f1f6]">
              <td className="py-1.5 pl-5 pr-2">
                <Link to={`/${t.id}`} className="group flex items-center gap-2.5">
                  <TeammateAvatar id={t.id} size={28} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium leading-snug text-slate-800 group-hover:text-[#3346d3]">{nameOf(t.id)}</span>
                    <span className="mt-1 flex h-1.5 gap-[2px] overflow-hidden rounded-[3px] bg-[#f3f4f9]" aria-hidden="true">
                      {GROUPS.filter((g) => n[g.id] > 0).map((g) => <span key={g.id} style={{ flexGrow: n[g.id], flexBasis: 0, background: g.color }} />)}
                    </span>
                  </span>
                </Link>
              </td>
              {GROUPS.map((g) => (
                <td key={g.id} className="py-1.5 pr-1 text-center last:pr-4">
                  <Link to={t.groups[g.id].to} title={`${nameOf(t.id)}: ${t.groups[g.id].note}`} className={cn('inline-block min-w-8 rounded-md px-1 py-1 tabular-nums hover:bg-[#eef0fd] hover:text-[#3346d3]', n[g.id] ? 'font-semibold text-slate-800' : 'text-slate-400')}>{n[g.id]}</Link>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </DashCard>
  )
}

export function TeammateDashboard({ hello, teammates, tasks }: { hello: string; teammates: TeammateId[]; tasks: Todo[] }) {
  const navigate = useNavigate()
  const { can } = useMe()
  const [pick, setPick] = useState<TeammateId | null>(null)
  const [, setTick] = useState(0)
  // checks, payer answers and ERAs arrive a few seconds after sending, so keep the numbers fresh
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 3000); return () => clearInterval(t) }, [])

  const teams = teammates.map((t) => BUILD[t]())
  const scope = teams.length === 1 ? teams : pick && teammates.includes(pick) ? teams.filter((t) => t.id === pick) : teams
  const one = scope.length === 1 ? scope[0] : null
  const recs = scope.flatMap((t) => t.recs)
  const count = (rows: Rec[], g: Group) => rows.filter((r) => r.group === g).length
  const todo = count(teams.flatMap((t) => t.recs), 'todo') // the greeting always covers all your teammates

  // one teammate at a time in turn, so every teammate is represented before the list is full
  const open = scope.map((t) => t.queues.filter((q) => q.count > 0).map((q) => ({ ...q, team: t.id })))
  const queues = Array.from({ length: Math.max(0, ...open.map((q) => q.length)) }, (_, i) => open.flatMap((q) => q[i] ?? [])).flat()
  const shownQueues = queues.slice(0, Math.max(MAX_QUEUES, scope.length))
  // the newest of each teammate in turn, so one busy teammate doesn't fill the list
  const lanes = scope.map((t) => [...t.recs].sort((a, b) => b.at - a.at))
  const maxRecent = one ? MIN_RECENT : Math.max(MIN_RECENT, shownQueues.length)
  const recent = Array.from({ length: maxRecent }, (_, i) => lanes.flatMap((l) => l[i] ?? [])).flat().slice(0, maxRecent).sort((a, b) => b.at - a.at)
  const activity = perDay(recs)
  const seg = (on: boolean) => cn('inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12.5px] font-medium transition-colors',
    on ? 'bg-[#eef0fd] text-[#26339c]' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900')

  // the same four numbers for everyone; with several teammates, "Work by teammate" shows each one's share
  const stats: Stat[] = GROUPS.map((g) => ({
    label: g.label, value: count(recs, g.id), icon: g.icon, tint: g.tint,
    ...(one ? { note: one.groups[g.id].note, to: one.groups[g.id].to }
      : { note: g.across }),
  }))

  const chart = (
        <DashCard title="New records per day" sub={`${activity.total} in the last ${DAYS} days, coloured by where they stand now`}>
          <ColumnChart stacked columns={activity.columns} series={GROUPS} lastLabel="Today" />
        </DashCard>
  )
  const queueCard = (
        <DashCard flush title="Work queues" sub={queues.length > shownQueues.length ? 'Top queues. Choose a teammate above to see all of theirs.' : 'Everything open, by type'}>
          {shownQueues.length === 0 ? <p className="px-5 pb-3 text-[13px] text-slate-500">Nothing is waiting right now.</p> : (
            <ul className="m-0 list-none p-0">
              {shownQueues.map((q) => <DashRow key={q.team + q.label} to={q.to} lead={<TeammateAvatar id={q.team} size={32} />} title={q.label} note={q.note} end={<b className="text-[15px] font-semibold tabular-nums text-slate-900">{q.count}</b>} />)}
            </ul>
          )}
        </DashCard>
  )
  const recentCard = (
      <DashCard flush title="Recent records" right={one ? <Link to={`/${one.id}`} className={viewLink}>View all</Link> : undefined}>
        <table className="w-full border-collapse text-[13px]">
          <thead className="bg-[#f8f9fc]"><tr><th className={th}>Patient</th><th className={cn(th, one ? 'hidden' : 'max-md:hidden')}>Teammate</th><th className={cn(th, one ? 'max-sm:hidden' : 'max-lg:hidden xl:max-2xl:hidden')}>Service date</th><th className={th}>Status</th></tr></thead>
          <tbody>
            {recent.length === 0 && <tr><td colSpan={4} className="px-5 py-8 text-center text-slate-500">No records yet.</td></tr>}
            {recent.map((r) => (
              <tr key={r.id} tabIndex={0} onClick={() => navigate(r.to)} onKeyDown={(e) => { if (e.key === 'Enter') navigate(r.to) }}
                className="cursor-pointer border-t border-[#f0f1f6] hover:bg-[#f7f8fe] focus:bg-[#f7f8fe] focus:outline-none">
                <td className="px-5 py-2 leading-snug"><span className="flex flex-wrap items-baseline gap-x-2"><span className="font-medium text-slate-800">{r.patient}</span><span className="text-[12px] text-slate-500">{r.id}</span></span></td>
                <td className={cn('px-5 py-2', one ? 'hidden' : 'max-md:hidden')}><span className="flex items-center gap-2.5 text-slate-700"><TeammateAvatar id={r.team} size={24} />{nameOf(r.team)}</span></td>
                <td className={cn('whitespace-nowrap px-5 py-2 text-slate-600', one ? 'max-sm:hidden' : 'max-lg:hidden xl:max-2xl:hidden')}>{shortDay(r.date)}</td>
                <td className="px-5 py-2">{r.pill}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DashCard>
  )

  return (
    <DashPage hello={hello} summary={<>You have <b className="font-medium text-slate-800">{todo} record{todo === 1 ? '' : 's'}</b> to work on and <b className="font-medium text-slate-800">{tasks.length} open task{tasks.length === 1 ? '' : 's'}</b>.</>}
      right={(
        <div className="flex flex-wrap items-center gap-2">
          {/* which teammate the page shows */}
          {teams.length > 1 && (
            <div role="group" aria-label="Show work from" className="flex flex-wrap items-center gap-1 rounded-xl border border-[#e9ebf3] bg-white p-1 max-sm:grid max-sm:w-full max-sm:grid-cols-4">
              <button type="button" aria-pressed={!one} onClick={() => setPick(null)} className={seg(!one)}>All<span className="max-sm:hidden"> teammates</span></button>
              {teams.map((t) => <button key={t.id} type="button" title={TEAMMATE_LABEL[t.id]} aria-pressed={one?.id === t.id} onClick={() => setPick(t.id)} className={seg(one?.id === t.id)}><span className="max-sm:hidden"><TeammateAvatar id={t.id} size={20} /></span>{nameOf(t.id)}</button>)}
            </div>
          )}
          {one?.actions.filter((a) => !a.primary || can(TEAMMATE_MODULE[one.id], 'edit')).map((a) => <Btn key={a.to} variant={a.primary ? 'primary' : 'ghost'} icon={a.icon} onClick={() => navigate(a.to)}>{a.label}</Btn>)}
        </div>
      )}>
      <DashTop tasks={one ? tasks.filter((t) => t.owner === one.id) : tasks} stats={stats} />

      {one ? (
        <>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">{chart}{queueCard}</div>
          {recentCard}
        </>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2"><WorkByTeammate teams={scope} />{chart}</div>
          <div className="grid gap-4 xl:grid-cols-2">{queueCard}{recentCard}</div>
        </>
      )}
    </DashPage>
  )
}
