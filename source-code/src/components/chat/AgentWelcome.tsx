/* The first screen of every Ask: the teammate greets you like a colleague would. Who they are, that
   they're online, what they do, what is waiting on you with them right now, and a few ways to start. */
import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { TEAMMATE_INFO, TeammateAvatar, isTeammate, type TeammateKey } from '../common/TeammateAvatar'
import { useTodos } from '../../tasks/todo'
import { useMe } from '../../admin/access'
import { MODULE_OF } from '../../assistant/records'

const WHAT_I_DO: Record<TeammateKey, string> = {
  eva: 'I check the patient’s insurance (270/271) before the visit.',
  cody: 'I read the doctor’s notes and assign ICD-10-CM, ICD-10-PCS and CPT codes for you to review and e-sign.',
  ari: 'I build prior authorization requests (278), send them to the payer when you say so, and follow up on the answer.',
  clara: 'I build claims (837P / CMS-1500), check them against the notes, and submit them to the clearinghouse when you approve.',
  remy: 'I match payer remittances (835) to claims and post the payments once you approve.',
  victor: 'I work denials: find the root cause, draft the reappeal, and send it when you’re happy with it.',
}
const TEAM: TeammateKey[] = ['eva', 'cody', 'ari', 'clara', 'remy', 'victor']

export function AgentWelcome({ teammate, name, first, intro, suggestions, panel, onSay }: {
  teammate: string; name: string; first?: string; intro?: string
  suggestions: { title: string; hint: string }[]; panel: boolean; onSay: (q: string) => void
}) {
  const { can } = useMe()
  const todos = useTodos()
  const agent = isTeammate(teammate) ? teammate : null
  const mine = agent ? todos.filter((t) => t.owner === agent) : todos
  const team = TEAM.filter((t) => can(MODULE_OF[t], 'view'))
  const size = panel ? 56 : 72
  const hello = agent
    ? `Hi${first ? ` ${first}` : ''}, I’m ${TEAMMATE_INFO[agent].name}. ${WHAT_I_DO[agent]}`
    : `Hi${first ? ` ${first}` : ''}, I’m your Healtheon assistant. Tell me what you need and I’ll get the right teammate on it.`
  const status = mine.length
    ? `${mine.length} ${mine.length === 1 ? 'thing is' : 'things are'} waiting on you${agent ? ' with me' : ''}. Want to start with one?`
    : 'Nothing is waiting on you right now. Ask me anything, or tell me what to do.'

  return (
    <div className={cn('mx-auto flex min-h-full w-full max-w-[720px] flex-col justify-center py-6', panel ? 'px-4' : 'px-4 sm:px-6')}>
      {/* who they are */}
      <div className="flex items-center gap-4">
        <span className="relative shrink-0">
          {agent
            ? <TeammateAvatar id={agent} size={size} className="ring-4 ring-[#eef0fd]" />
            : <span className="grid place-items-center rounded-full bg-gradient-to-br from-[#5b6ef0] to-[#26339c] ring-4 ring-[#eef0fd]" style={{ width: size, height: size }}>
                <span className="material-symbols-outlined ms-fill text-white" style={{ fontSize: size * 0.48 }} aria-hidden="true">spa</span>
              </span>}
          <span className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-[3px] ring-white" title="Online" />
        </span>
        <div className="min-w-0">
          <h2 className={cn('font-semibold text-slate-900', panel ? 'text-[18px]' : 'text-[22px]')}>{agent ? TEAMMATE_INFO[agent].name : name}</h2>
          <p className="text-[13px] text-slate-500">{agent ? TEAMMATE_INFO[agent].role : 'Your AI revenue-cycle assistant'}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[12px] text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Online · changes nothing without your OK</p>
        </div>
      </div>

      {/* what they say first */}
      <div className="mt-5 max-w-[600px] rounded-2xl rounded-tl-md border border-[#e3e7fb] bg-[#f6f7fe] px-4 py-3 text-[13.5px] leading-relaxed text-slate-800">
        <p>{hello}</p>
        <p className="mt-1.5 text-slate-600">{intro && !agent ? intro : status}</p>
      </div>

      {/* the people on the team, for Ask Healtheon */}
      {!agent && team.length > 0 && (
        <div className="mt-4">
          <p className="text-[11.5px] font-medium text-slate-500">I work with your AI team</p>
          <ul className="m-0 mt-2 flex list-none flex-wrap gap-2 p-0">
            {team.map((t) => (
              <li key={t} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-3">
                <TeammateAvatar id={t} size={22} />
                <span className="text-[12px] text-slate-700"><b className="font-medium text-slate-900">{TEAMMATE_INFO[t].name}</b> · {TEAMMATE_INFO[t].role}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* what's waiting, right now */}
      {mine.length > 0 && (
        <div className="mt-5">
          <div className="flex items-baseline justify-between">
            <p className="text-[11.5px] font-medium text-slate-500">Waiting on you</p>
            <Link to="/tasks" className="text-[12px] font-medium text-[#3346d3] hover:underline">All tasks</Link>
          </div>
          <ul className="m-0 mt-2 list-none divide-y divide-[#eef0f4] overflow-hidden rounded-xl border border-slate-200 bg-white p-0">
            {mine.slice(0, panel ? 2 : 3).map((t) => (
              <li key={t.key}>
                <Link to={t.to} className="group flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#f6f7fe]">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border-[1.5px] border-slate-300 group-hover:border-[#3346d3]" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-slate-800 group-hover:text-[#3346d3]">{t.action}</span>
                    <span className="block truncate text-[11.5px] text-slate-500"><span className="font-mono">{t.recordId}</span> · {t.who}</span>
                  </span>
                  {!agent && t.owner !== 'admin' && <TeammateAvatar id={t.owner} size={20} />}
                  <span className="material-symbols-outlined text-[18px] text-slate-300 group-hover:text-[#3346d3]" aria-hidden="true">arrow_forward</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ways to start */}
      <div className="mt-5">
        <p className="text-[11.5px] font-medium text-slate-500">Try saying</p>
        <div className={cn('mt-2 grid gap-2', !panel && 'sm:grid-cols-2')}>
          {suggestions.map((s) => (
            <button key={s.title} type="button" onClick={() => onSay(s.title)}
              className="group flex min-w-0 items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left transition-colors hover:border-[#c7cdf7] hover:bg-[#f6f7fe]">
              <span className="material-symbols-outlined mt-px text-[17px] text-[#5b6ef0]" aria-hidden="true">chat_bubble</span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-slate-800">“{s.title}”</span>
                <span className="block text-[11.5px] text-slate-500">{s.hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
