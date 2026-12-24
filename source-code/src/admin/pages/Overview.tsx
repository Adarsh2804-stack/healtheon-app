/* Dashboard — the single landing page. What the signed-in person sees follows
   their role. The per-role layout comes from the demo data; for now it's the
   seed in data.ts (DASHBOARDS). Read-only: tasks are acted on in the Tasks module. */
import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { Bars, ColumnChart, SplitBar } from './dashCharts'
import { DashCard, DashPage, DashRow, DashTop, IconDot, TasksCard, viewLink, type Stat } from './dashKit'
import { TEAMMATE_LABEL, TEAMMATE_MODULE, relTime, type ModuleId, type TeammateId } from '../data'
import { useTodos, type Todo } from '../../tasks/todo'
import { STATE_WORD as INTEGRATION_WORD, useIntegrations } from '../integrations'
import { useAudit } from '../audit'
import { journeys, FLOW, STAGE_NAME } from '../../pipeline/journey'
import { listAll as listAllAppointments, statusOf } from '../../eva/frontdesk'
import { listAll as listAllNotes, statusOf as noteStatus } from '../../cody/coding'
import { listAll as listAllAuths } from '../../ari/priorAuth'
import { list as listClaims, listAll as listAllClaims } from '../../clara/claims'
import { listAll as listAllPostings } from '../../remy/posting'
import { list as listCases, listAll as listAllCases } from '../../victor/denials'
import { TeammateAvatar } from '../../components/common/TeammateAvatar'
import { TeammateDashboard } from './TeammateDashboard'
import { useAdmin } from '../store'
import { useMe } from '../access'
import { Empty, Page, Panel, Pill } from '../ui'

const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

// ── Administrators: people, access, integrations and how the AI teammates are doing (no money) ──
const AGO = (at: number) => { const m = Math.round((Date.now() - at) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago` }

function AdminDashboard({ name, tasks }: { name: string; tasks: Todo[] }) {
  const users = useAdmin((s) => s.users)
  const branches = useAdmin((s) => s.branches)
  const entries = useAudit((s) => s.entries)
  const integrations = useIntegrations((s) => s.items)
  const active = users.filter((u) => u.status === 'Active').length
  const invited = users.filter((u) => u.status === 'Invited').length
  const healthy = integrations.filter((i) => i.state === 'connected' || i.state === 'running').length
  const ch = integrations.find((i) => i.id === 'ch')
  const chDown = !!ch && (ch.state === 'paused' || ch.state === 'delayed')
  const feed = (id: string) => integrations.find((i) => i.id === id)

  // how each AI teammate is doing: work finished, problems, and whether its connections are up
  const appts = listAllAppointments(), notes = listAllNotes(), auths = listAllAuths(), claims = listAllClaims(), posts = listAllPostings(), cases = listAllCases()
  const agents: { id: TeammateId; job: string; done: number; problems: number; problemWord: string; waiting: number; feed?: string; to: string }[] = [
    { id: 'eva', job: 'Eligibility checks', done: appts.filter((a) => a.startedAt !== null).length, problems: appts.filter((a) => a.outcome && a.outcome !== 'eligible').length, problemWord: 'not eligible', waiting: appts.filter((a) => statusOf(a) === 'draft').length, feed: chDown ? 'ch' : feed('hets')?.state === 'paused' ? 'hets' : undefined, to: '/eva' },
    { id: 'cody', job: 'Notes coded', done: notes.filter((n) => ['coded', 'partially_coded', 'failed'].includes(noteStatus(n))).length, problems: notes.filter((n) => noteStatus(n) === 'failed').length, problemWord: 'failed', waiting: notes.filter((n) => noteStatus(n) === 'procedure_pending').length, feed: ['paused', 'delayed'].includes(feed('ehr')?.state ?? '') ? 'ehr' : undefined, to: '/cody' },
    { id: 'ari', job: 'Prior auths sent', done: auths.filter((r) => r.status !== 'review_required').length, problems: auths.filter((r) => r.status === 'denied').length, problemWord: 'denied', waiting: auths.filter((r) => r.status === 'review_required').length, feed: chDown ? 'ch' : undefined, to: '/ari' },
    { id: 'clara', job: 'Claims submitted', done: claims.filter((c) => ['submitted', 'accepted', 'ch_rejected'].includes(c.status)).length, problems: claims.filter((c) => c.status === 'ch_rejected').length, problemWord: 'rejected', waiting: claims.filter((c) => c.status === 'ready' || c.status === 'approved').length, feed: chDown ? 'ch' : undefined, to: '/clara' },
    { id: 'remy', job: 'Payments posted', done: posts.filter((p) => p.status === 'posted' || p.status === 'rejected').length, problems: posts.filter((p) => p.status === 'rejected').length, problemWord: 'rejected', waiting: posts.filter((p) => p.status === 'review' || p.status === 'era_pending').length, feed: ['paused', 'delayed'].includes(feed('era')?.state ?? '') ? 'era' : undefined, to: '/remy' },
    { id: 'victor', job: 'Appeals sent', done: cases.filter((c) => ['appealed', 'overturned', 'upheld'].includes(c.status)).length, problems: cases.filter((c) => c.status === 'upheld').length, problemWord: 'upheld', waiting: cases.filter((c) => c.status === 'review').length, feed: chDown ? 'ch' : undefined, to: '/victor' },
  ]
  const degraded = agents.filter((a) => a.feed).length

  // escalations: things a person must look at now
  const soon = Date.now() + 7 * 86_400_000
  const escalations = [
    ...integrations.filter((i) => i.state === 'delayed' || i.state === 'paused').map((i) => ({ key: i.id, who: 'admin' as const, text: `${i.name} is ${i.state === 'paused' ? 'paused' : 'delayed'}${i.note ? `: ${i.note}` : ''}`, to: '/admin/configuration' })),
    ...cases.filter((c) => c.status === 'review' && c.dueAt < soon).slice(0, 3).map((c) => ({ key: c.id, who: 'victor' as const, text: `Appeal ${c.id} for ${c.patientName} is due in ${Math.max(0, Math.ceil((c.dueAt - Date.now()) / 86_400_000))} days`, to: `/victor/cases/${c.id}` })),
    ...claims.filter((c) => c.status === 'ch_rejected').slice(0, 3).map((c) => ({ key: c.id, who: 'clara' as const, text: `Claim ${c.id} for ${c.patientName} was rejected by the clearinghouse`, to: `/clara/claims/${c.id}` })),
    ...notes.filter((n) => noteStatus(n) === 'failed').slice(0, 3).map((n) => ({ key: n.id, who: 'cody' as const, text: `Coding failed on ${n.id} for ${n.patientName}`, to: `/cody/records/${n.id}` })),
    ...auths.filter((r) => r.status === 'denied').slice(0, 2).map((r) => ({ key: r.id, who: 'ari' as const, text: `Prior auth ${r.id} for ${r.patientName} was denied`, to: `/ari/requests/${r.id}` })),
  ]

  const stats: Stat[] = [
    { label: 'Active users', value: active, note: invited ? `${invited} invite${invited === 1 ? '' : 's'} not accepted yet` : 'Everyone invited has joined', tint: 'blue', icon: 'group', to: '/admin/users', open: 'Open Users' },
    { label: 'Branches', value: branches.filter((b) => b.active).length, note: `HQ and ${branches.filter((b) => b.kind === 'Branch' && b.active).length} branches`, tint: 'slate', icon: 'apartment', to: '/admin/organization', open: 'Open Organization' },
    { label: 'Integrations healthy', value: `${healthy}/${integrations.length}`, note: healthy === integrations.length ? 'All connected' : `${integrations.length - healthy} need${integrations.length - healthy === 1 ? 's' : ''} attention`, tint: healthy === integrations.length ? 'green' : 'amber', icon: 'hub', to: '/admin/configuration', open: 'Open Integrations' },
    { label: 'Escalations', value: escalations.length, note: escalations.length ? 'Need a person now' : 'Nothing escalated', tint: escalations.length ? 'red' : 'green', icon: 'priority_high' },
  ]
  const recent = [...entries].sort((a, b) => b.at - a.at).slice(0, 6)
  const th = 'px-3 py-2 text-left text-[12px] font-medium text-slate-500'

  return (
    <DashPage hello={`${greeting()}, ${name}`} summary={<>{degraded ? <><b className="font-medium text-slate-800">{degraded} AI teammate{degraded === 1 ? ' is' : 's are'} slowed</b> by an integration.</> : 'All AI teammates are running normally.'}{escalations.length ? ` ${escalations.length} escalation${escalations.length === 1 ? '' : 's'} to look at.` : ''}</>}>
      <DashTop tasks={tasks} stats={stats} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <DashCard flush title="AI teammate health" sub="Success is work finished without a problem">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead className="bg-[#f8f9fc]"><tr><th className={cn(th, 'pl-5')}>Teammate</th><th className={th}>Health</th><th className={th}>Success</th><th className={cn(th, 'text-right max-sm:hidden')}>Finished</th><th className={cn(th, 'pr-5 text-right max-sm:hidden')}>Waiting</th></tr></thead>
              <tbody>
                {agents.map((a) => {
                  const rate = a.done ? Math.round(((a.done - a.problems) / a.done) * 100) : 100
                  const f = a.feed ? feed(a.feed) : undefined
                  return (
                    <tr key={a.id} className="border-t border-[#f0f1f6]">
                      <td className="py-2.5 pl-5 pr-3"><Link to={a.to} className="flex items-center gap-3 font-medium text-slate-800 hover:text-[#3346d3]"><TeammateAvatar id={a.id} size={32} /><span className="leading-snug">{TEAMMATE_LABEL[a.id].split(' · ')[0]}<span className="block text-[12px] font-normal text-slate-500">{a.job}</span></span></Link></td>
                      <td className="px-3 py-2.5">{f ? <><Pill tone="warn" dot>Slowed</Pill><span className="mt-0.5 block text-[11.5px] text-slate-500">{f.name.split(':')[0]} {f.state}</span></> : <Pill tone="good" dot>Healthy</Pill>}</td>
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-2.5"><span className="hidden h-2.5 w-28 rounded-r-[4px] bg-[#f3f4f9] sm:block"><span className="block h-full rounded-r-[4px]" style={{ width: `${rate}%`, background: '#5b6ef0' }} /></span><b className="font-semibold tabular-nums text-slate-900">{rate}%</b></span>
                        {a.problems > 0 && <span className="block text-[11.5px] text-slate-500">{a.problems} {a.problemWord}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700 max-sm:hidden">{a.done}</td>
                      <td className="py-2.5 pl-3 pr-5 text-right tabular-nums text-slate-700 max-sm:hidden">{a.waiting}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </DashCard>
        <DashCard flush title="Escalations" count={escalations.length} sub="Problems that need a person">
          {escalations.length === 0 ? <p className="px-5 pb-3 text-[13px] text-slate-500">Nothing needs a person right now.</p> : (
            <ul className="m-0 list-none p-0">{escalations.slice(0, 7).map((e) => <DashRow key={e.key} to={e.to} title={e.text} lead={e.who === 'admin' ? <IconDot name="hub" tint="amber" /> : <TeammateAvatar id={e.who} size={32} />} />)}</ul>
          )}
          {escalations.length > 7 && <p className="mt-auto border-t border-[#f0f1f6] px-5 pb-1 pt-2.5 text-[12px] text-slate-500">{escalations.length - 7} more in the teammates’ own lists.</p>}
        </DashCard>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DashCard flush title="Integrations" right={<Link to="/admin/configuration" className={viewLink}>Manage</Link>}>
          <ul className="m-0 list-none p-0">
            {integrations.map((i) => (
              <li key={i.id} className="flex items-center gap-3 border-t border-[#f0f1f6] px-5 py-2.5 first:border-0">
                <span className="min-w-0 flex-1 leading-snug"><span className="block text-[13px] font-medium text-slate-800">{i.name}</span><span className="block text-[12px] text-slate-500">Last sync {AGO(i.lastSync)} · {i.standard}</span></span>
                <Pill tone={i.state === 'connected' ? 'good' : i.state === 'delayed' ? 'warn' : i.state === 'running' ? 'info' : 'neutral'} dot>{INTEGRATION_WORD[i.state]}</Pill>
              </li>
            ))}
          </ul>
        </DashCard>
        <DashCard flush title="Recent activity" right={<Link to="/admin/audit-log" className={viewLink}>Audit log</Link>}>
          <ul className="m-0 list-none p-0">
            {recent.map((e) => (
              <li key={e.id} className="flex items-center gap-3 border-t border-[#f0f1f6] px-5 py-2.5 first:border-0">
                <Avatar name={e.user} />
                <span className="min-w-0 flex-1 leading-snug"><span className="block text-[13px] font-medium text-slate-800">{e.action}</span><span className="block break-words text-[12px] text-slate-500">{e.user}{e.target ? ` · ${e.target}` : ''}</span></span>
                <span className="shrink-0 text-[12px] text-slate-500">{relTime(new Date(e.at).toISOString())}</span>
              </li>
            ))}
          </ul>
        </DashCard>
      </div>
    </DashPage>
  )
}

function Avatar({ name }: { name: string }) {
  const ini = name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()
  return <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#eef0fd] text-[11.5px] font-semibold text-[#26339c]">{ini}</span>
}

// ── Revenue cycle people: the whole cycle in numbers ─────────────
const money = (n: number) => (n >= 1000 ? `$${(n / 1000).toFixed(n >= 100000 || n % 1000 === 0 ? 0 : 1)}k` : `$${Math.round(n)}`)

const WEEKS = 8
const MONEY_SERIES = [{ id: 'billed', label: 'Billed', color: '#a5aff5' }, { id: 'paid', label: 'Collected', color: '#3346d3' }]

function InsightsDashboard({ name, tasks }: { name: string; tasks: Todo[] }) {
  const { can } = useMe()
  // a link opens the teammate when the role works there, otherwise the RCM Pipeline
  const go = (to: string, m: ModuleId) => (can(m, 'view') ? { to, open: `Open ${m === 'payments' ? 'Remy' : m === 'claims' ? 'Clara' : 'Victor'}` } : { to: '/pipeline', open: 'Open the RCM Pipeline' })
  const all = journeys()
  const billed = all.reduce((s, j) => s + j.billed, 0)
  const paid = all.reduce((s, j) => s + j.paid, 0)
  const risk = all.reduce((s, j) => s + j.atRisk, 0)
  const claims = listClaims()
  const decided = claims.filter((c) => c.status === 'accepted' || c.status === 'ch_rejected')
  const clean = decided.length ? Math.round((claims.filter((c) => c.status === 'accepted').length / decided.length) * 100) : null
  const stats: Stat[] = [
    { label: 'Billed', value: money(billed), note: `${all.length} patient journeys`, tint: 'blue', icon: 'request_quote', to: '/pipeline', open: 'Open the RCM Pipeline' },
    { label: 'Collected', value: money(paid), note: billed ? `${Math.round((paid / billed) * 100)}% of billed` : 'Nothing billed yet', tint: 'green', icon: 'savings', ...go('/remy', 'payments') },
    { label: 'At risk', value: money(risk), note: 'Denied claims and prior auths', tint: risk ? 'red' : 'green', icon: 'report', ...go('/victor', 'denials') },
    { label: 'Clean claim rate', value: clean === null ? '—' : `${clean}%`, note: `${decided.length} claims answered`, tint: clean !== null && clean < 90 ? 'amber' : 'green', icon: 'verified', ...go('/clara', 'claims') },
  ]
  // billed and collected by the week of service, oldest first
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 7 * (WEEKS - 1))
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const from = new Date(start); from.setDate(from.getDate() + 7 * i)
    const to = new Date(from); to.setDate(to.getDate() + 7)
    const js = all.filter((j) => { const d = new Date(`${j.serviceDate}T12:00:00`); return d >= from && d < to })
    return { key: String(i), label: new Date(from.getTime() + 43_200_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), values: { billed: js.reduce((s, j) => s + j.billed, 0), paid: js.reduce((s, j) => s + j.paid, 0) } }
  })
  const open = all.filter((j) => j.outcome === 'open')
  const stages = FLOW.map((s) => ({ label: STAGE_NAME[s], value: open.filter((j) => j.current === s).length, to: '/pipeline' }))
  const outcome = [
    { label: 'Paid', value: all.filter((j) => j.outcome === 'paid').length, amount: all.filter((j) => j.outcome === 'paid').reduce((s, j) => s + j.paid, 0), color: '#3346d3', to: '/pipeline' },
    { label: 'Still moving', value: open.length, amount: open.reduce((s, j) => s + j.billed - j.paid, 0), color: '#8f9bf0', to: '/pipeline' },
    { label: 'Stopped', value: all.filter((j) => j.outcome === 'stopped').length, amount: all.filter((j) => j.outcome === 'stopped').reduce((s, j) => s + j.billed - j.paid, 0), color: '#c2410c', to: '/pipeline' },
  ]
  const reasons = new Map<string, number>()
  listCases().forEach((c) => { const k = c.category || 'Other'; reasons.set(k, (reasons.get(k) ?? 0) + 1) })
  const segs = [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([label, value]) => ({ label, value, to: go('/victor', 'denials').to }))
  const top = [...all].filter((j) => j.atRisk > 0).sort((a, b) => b.atRisk - a.atRisk).slice(0, 5)
  return (
    <DashPage hello={`${greeting()}, ${name}`} summary={<><b className="font-medium text-slate-800">{money(paid)}</b> collected of {money(billed)} billed, with <b className="font-medium text-slate-800">{money(risk)}</b> at risk.</>}>
      <DashTop tasks={tasks} stats={stats} />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <DashCard title="Billed and collected" sub={`By week of service, last ${WEEKS} weeks`}>
          <ColumnChart columns={weeks} series={MONEY_SERIES} format={money} lastLabel="This week" />
        </DashCard>
        <DashCard title="Revenue by outcome" sub="Collected, still open and stopped"><SplitBar parts={outcome} money={money} unit="visits" /></DashCard>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <DashCard title="Where open visits are" sub="Visits at each stage"><Bars rows={stages} /></DashCard>
        <DashCard title="Denials by reason" sub={`${segs.reduce((n, s) => n + s.value, 0)} denials`}><Bars rows={segs} /></DashCard>
        <DashCard flush className="md:col-span-2 xl:col-span-1" title="Biggest dollars at risk" right={<Link to="/pipeline" className={viewLink}>View all</Link>}>
          {top.length === 0 ? <p className="px-5 pb-3 text-[13px] text-slate-500">Nothing is at risk right now.</p> : (
            <ul className="m-0 list-none p-0">{top.map((j) => <DashRow key={j.key} to="/pipeline" lead={<TeammateAvatar id={j.current} size={32} />} title={j.patientName} note={`${j.payer} · ${STAGE_NAME[j.current]}`} end={<b className="text-[13.5px] font-semibold text-slate-900">{money(j.atRisk)}</b>} />)}</ul>
          )}
        </DashCard>
      </div>
    </DashPage>
  )
}

export default function Overview() {
  const { me, role, can, isAdmin, seesCycle } = useMe()
  const todos = useTodos()
  // straight from the role's permissions, so any role an administrator makes or changes gets its own dashboard
  const teammates = (Object.keys(TEAMMATE_MODULE) as TeammateId[]).filter((t) => can(TEAMMATE_MODULE[t], 'view'))

  if (!me || !role) {
    return <Page><Panel><Empty icon="person_off" title="Your account isn’t set up as a platform user yet" text="Ask a System Administrator to add you in Users and give you a role. Your dashboard follows your role." /></Panel></Page>
  }
  const first = me.name === role.name ? me.name : me.name.split(' ')[0]
  if (isAdmin) return <AdminDashboard name={first} tasks={todos} />
  // each kind of person has their own: administrators, revenue cycle people, everyone with teammates
  if (seesCycle) return <InsightsDashboard name={first} tasks={todos} />
  if (teammates.length > 0) return <TeammateDashboard hello={`${greeting()}, ${first}`} teammates={teammates} tasks={todos} />
  return <DashPage hello={`${greeting()}, ${first}`} summary="Your work shows up here."><TasksCard tasks={todos} max={8} /></DashPage>
}
