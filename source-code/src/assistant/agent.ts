/* Ask Healtheon: one ChatGPT-style assistant for the whole platform. It reads the request, picks the
   teammate whose work it is (by record ID, by the teammate's name, by what the request is about, or by
   who answered last), and lets that teammate do it: the same actions as the teammate's own pages, each
   confirmed first. It can also open pages, find a patient's records across teammates, and say what is
   waiting on you. Everything runs in the browser on the demo data. */
import type { AgentReply } from '../eva/agent'
import { runAgent as evaAgent, resetAgent as resetEva } from '../eva/agent'
import { runCodyAgent, resetCodyAgent } from '../cody/agent'
import { ariAgent, claraAgent, remyAgent, victorAgent } from '../components/chat/teammateAgents'
import { TEAMMATE_INFO, type TeammateKey } from '../components/common/TeammateAvatar'
import { WORKSPACE_META } from '../workspace/meta'
import { list as evaList, statusOf as evaStatus } from '../eva/frontdesk'
import { list as codyList, statusOf as codyStatus } from '../cody/coding'
import { list as ariList } from '../ari/priorAuth'
import { list as claraList } from '../clara/claims'
import { list as remyList } from '../remy/posting'
import { list as victorList } from '../victor/denials'
import { NOUN, recordById, searchRecords, type Allowed } from './records'
import { isAction, noAccess, viewOnly } from './guard'

export type AssistantReply = AgentReply & { by?: TeammateKey; go?: string }
type Run = (q: string, me: string) => Promise<AgentReply | null>

const AGENTS: Record<TeammateKey, Run> = {
  eva: evaAgent, cody: (q, me) => runCodyAgent(q, me), ari: ariAgent, clara: claraAgent, remy: remyAgent, victor: victorAgent,
}
const ORDER: TeammateKey[] = ['eva', 'cody', 'ari', 'clara', 'remy', 'victor']
const PREFIX: Record<string, TeammateKey> = { EVA: 'eva', CDY: 'cody', PA: 'ari', CLM: 'clara', RA: 'remy', VIC: 'victor' }

/** What each teammate's work sounds like. More matches = stronger. */
const TOPICS: Record<TeammateKey, RegExp[]> = {
  eva: [/\bschedul|\breschedul|\bbook\b|\bappointments?\b/, /\beligib|\bcoverage\b|\binsurance\b|\b27[01]\b/, /\bssn\b|\bwalk-?in\b|\bnew patient\b|\bexisting patient\b/, /\bdrafts?\b|\bexpired\b|\bexhausted\b|\bnot eligible\b/],
  cody: [/\bcod(e|ing)\b(?!.*\b(co|pr|oa)[-\s]?\d)|\bcoded\b|\buncoded\b/, /\bdoctor notes?\b|\bnotes?\b/, /\bicd\b|\bpcs\b|\bcpt\b|\bdiagnos/, /\behr\b|\be-?sign|\bfinal check\b/],
  ari: [/\bprior[-\s]?auth|\bauthori[sz]ation|\bpre-?cert/, /\b278\b|\breauthori[sz]|\bre-?auth/, /\bpa requests?\b|\brequests?\b.*\bpayer\b/],
  clara: [/\bclaims?\b/, /\b837p?\b|\bcms-?1500\b/, /\bclearinghouse\b|\bscrub/],
  remy: [/\bpayments?\b|\bposting\b|\bpost\b|\bpost it\b/, /\bera\b|\b835\b|\bremit/, /\bunderpa|\bledger\b|\beft\b|\bpatient owes\b/],
  victor: [/\bdenials?\b|\bdenied\b/, /\b(re)?appeals?\b|\boverturn|\bupheld\b/, /\bcarc\b|\brarc\b|\b(co|pr|oa)[-\s]?\d{1,3}\b/],
}

function topicScore(q: string, t: TeammateKey) {
  return TOPICS[t].reduce((n, re) => n + (re.test(q) ? 1 : 0), 0)
}

/** The teammate named as the one to ask ("Clara, …", "ask Remy …"), not a destination ("… to Clara"). */
function named(q: string): TeammateKey | null {
  const cleaned = q.replace(/\b(to|for|from|back to|with)\s+(eva|cody|ari|clara|remy|victor)\b/g, ' ')
  const m = cleaned.match(/\b(eva|cody|ari|clara|remy|victor)\b/)
  return (m?.[1] as TeammateKey) ?? null
}


/** What is waiting on this person across the teammates they can use, with a button to start each. */
function waitingOnYou(allowed: Allowed, first: string): AssistantReply {
  const rows: { t: TeammateKey; what: string; n: number; say: string }[] = []
  if (allowed('eva')) {
    const a = evaList()
    rows.push({ t: 'eva', what: 'Draft appointments to check', n: a.filter((x) => evaStatus(x) === 'draft').length, say: 'show draft appointments' })
    rows.push({ t: 'eva', what: 'Rejected eligibility checks', n: a.filter((x) => ['expired', 'exhausted', 'not_eligible'].includes(evaStatus(x))).length, say: 'show rejected checks' })
  }
  if (allowed('cody')) {
    const c = codyList()
    rows.push({ t: 'cody', what: 'Doctor notes to code', n: c.filter((x) => codyStatus(x) === 'procedure_pending').length, say: 'code the next note' })
    rows.push({ t: 'cody', what: 'Final checks (prior auth back)', n: c.filter((x) => codyStatus(x) === 'partially_coded' && x.auth).length, say: 'run the final check' })
    rows.push({ t: 'cody', what: 'Coded notes to send to Clara', n: c.filter((x) => codyStatus(x) === 'coded' && !x.claimId).length, say: 'send the next coded note to clara' })
  }
  if (allowed('ari')) {
    const r = ariList()
    rows.push({ t: 'ari', what: 'Prior auths to send', n: r.filter((x) => x.status === 'review_required').length, say: 'send the next request to the payer' })
    rows.push({ t: 'ari', what: 'Approved, to send back to Cody', n: r.filter((x) => x.status === 'approved').length, say: 'send the next approved request to cody' })
  }
  if (allowed('clara')) {
    const c = claraList()
    rows.push({ t: 'clara', what: 'Claims to review', n: c.filter((x) => x.status === 'ready').length, say: 'approve the next claim' })
    rows.push({ t: 'clara', what: 'Approved claims to submit', n: c.filter((x) => x.status === 'approved').length, say: 'submit the next approved claim' })
  }
  if (allowed('remy')) rows.push({ t: 'remy', what: 'Payments to post', n: remyList().filter((x) => x.status === 'review').length, say: 'post the next payment' })
  if (allowed('victor')) rows.push({ t: 'victor', what: 'Denials to reappeal', n: victorList().filter((x) => x.status === 'review').length, say: 'send the next reappeal' })
  const open = rows.filter((r) => r.n > 0)
  if (!rows.length) return { text: `Nothing is waiting on you${first ? `, ${first}` : ''}. Your role is read-only, so it has no teammate work to do. You can still look at the RCM Pipeline and Revenue Intelligence.`, actions: [{ label: 'Open the RCM pipeline', say: 'open the rcm pipeline', primary: true }] }
  if (!open.length) return { text: `Nothing is waiting on you${first ? `, ${first}` : ''}. Every teammate is up to date.` }
  return {
    text: `Here's what's waiting on you${first ? `, ${first}` : ''}:\n\n| Teammate | What | Count |\n|---|---|---|\n${open.map((r) => `| ${TEAMMATE_INFO[r.t].name} | ${r.what} | **${r.n}** |`).join('\n')}\n\nTap one to start, or tell me what to do.`,
    actions: open.slice(0, 4).map((r, i) => ({ label: r.say[0].toUpperCase() + r.say.slice(1), say: r.say, primary: i === 0 })),
  }
}

function help(allowed: Allowed): AssistantReply {
  const ex: Record<TeammateKey, string> = {
    eva: '"Check eligibility for Grace Harlow tomorrow for chest pain" · "Check eligibility for EVA-1144"',
    cody: '"Code the next note" · "Run the final check" · "Send CDY-2106 to Clara"',
    ari: '"Send the next request to the payer" · "Reauthorize PA-3011"',
    clara: '"Approve the next claim" · "Submit CLM-5047"',
    remy: '"Post the next payment" · "Any underpayments?"',
    victor: '"Send the next reappeal" · "Drop VIC-8013 because the balance is too small"',
  }
  const mine = ORDER.filter(allowed)
  return {
    text: `I'm your Healtheon assistant. Tell me what to do in plain words and I'll have the right teammate do it, asking you before anything changes.\n\n${mine.map((t) => `- **${TEAMMATE_INFO[t].name}** (${TEAMMATE_INFO[t].role}): ${ex[t]}`).join('\n')}\n- **Anywhere:** "What's waiting on me?" · "Find Benjamin Clarke" · "Open the RCM pipeline"`,
    actions: [{ label: 'What\'s waiting on me?', say: 'what is waiting on me?', primary: true }],
  }
}

/** "open claims", "go to Victor", "take me to the pipeline", "open CLM-5047" */
function openPage(q: string, raw: string, allowed: Allowed): AssistantReply | null {
  const m = q.match(/^(?:please\s+)?(?:open|go to|take me to|navigate to|show me the|bring up)\s+(?:the\s+)?(.+?)(?:\s+page|\s+screen|\s+tab)?[.!?]*$/)
  if (!m) return null
  const what = m[1].trim()
  const rec = recordById(raw, allowed)
  if (rec) return { by: rec.teammate, go: rec.to, text: `Opening **${rec.id}** · ${rec.name} (${NOUN[rec.teammate].toLowerCase()}, ${rec.status}).`, actions: [{ label: `Open ${rec.id}`, to: rec.to, primary: true }] }
  const t = (Object.keys(TEAMMATE_INFO) as TeammateKey[]).find((k) => what.startsWith(k) || what.includes(TEAMMATE_INFO[k].role.toLowerCase().split(' ')[0]))
  if (t) {
    if (!allowed(t)) return { text: noAccess(t, ''), error: true }
    return { by: t, go: `/${t}`, text: `Opening **${TEAMMATE_INFO[t].name}** · ${TEAMMATE_INFO[t].role}.` }
  }
  const words: Record<string, string> = { claims: '/clara', payments: '/remy', denials: '/victor', appeals: '/victor', 'prior auth': '/ari', notes: '/cody', coding: '/cody', appointments: '/eva', eligibility: '/eva', pipeline: '/pipeline', 'audit log': '/admin/audit-log', lookups: '/admin/lookups', users: '/admin/users', roles: '/admin/roles' }
  const byWord = Object.entries(words).find(([w]) => what.includes(w))
  const page = byWord?.[1] ?? Object.entries(WORKSPACE_META).find(([, v]) => v.title.toLowerCase().includes(what) || what.includes(v.title.toLowerCase()))?.[0]
  if (!page) return null
  const title = WORKSPACE_META[page]?.title ?? what
  return { go: page, text: `Opening **${title}**.` }
}

/** "Find Benjamin Clarke", "where is CLM-5047", or just a name / MRN */
function findRecords(raw: string, allowed: Allowed, force: boolean): AssistantReply | null {
  const term = raw.replace(/^\s*(please\s+)?(find|search( for)?|look ?up|where is|where's|show( me)?|patient|records? for)\s+/i, '').replace(/[?.!]+$/, '').trim()
  const hits = searchRecords(term, allowed, 12)
  if (!hits.length) return force ? { text: `I couldn't find any records for "${term}". Try a record ID (like CLM-5047), a patient's name or an MRN.` } : null
  if (!force && hits[0].name.toLowerCase().indexOf(term.toLowerCase()) < 0 && !/\d/.test(term)) return null
  const name = hits[0].name
  return {
    text: hits.every((h) => h.name === name)
      ? `**${hits.length} record${hits.length === 1 ? '' : 's'}** for **${name}** (MRN ${hits[0].mrn}):\n\n| Record | Teammate | Status | Date |\n|---|---|---|---|\n${hits.map((h) => `| ${h.id} | ${TEAMMATE_INFO[h.teammate].name} | ${h.status} | ${h.date.slice(5)} |`).join('\n')}`
      : `**${hits.length} record${hits.length === 1 ? '' : 's'}** for "${term}":\n\n| Record | Patient | Status |\n|---|---|---|\n${hits.map((h) => `| ${h.id} | ${h.name} | ${h.status} |`).join('\n')}`,
    actions: [...hits.slice(0, 3).map((h, i) => ({ label: `Open ${h.id}`, to: h.to, primary: i === 0 })), ...(hits.every((h) => h.name === name) ? [{ label: 'Patient journey', to: '/pipeline' }] : [])],
  }
}

export interface Access { canAct: Allowed; canOpen: (path: string) => boolean; role: string }

export function makeAssistant(allowed: () => Allowed, firstName: () => string, access: () => Access) {
  let last: TeammateKey | null = null

  async function ask(t: TeammateKey, q: string, me: string): Promise<AssistantReply | null> {
    if (!allowed()(t)) return { text: noAccess(t, access().role), error: true }
    if (isAction(q) && !access().canAct(t)) return { text: viewOnly(t, access().role), error: true, by: t }
    if (last === 'eva' && t !== 'eva') resetEva()
    const r = await AGENTS[t](q, me)
    if (!r) return null
    last = t
    return { ...r, by: t, later: r.later?.then((l) => ({ ...l, by: t }) as AssistantReply) }
  }

  /** Never offer a button to a page this role can't open. */
  async function run(raw: string, me: string): Promise<AssistantReply | null> {
    const r = await answer(raw, me)
    if (!r?.actions) return r
    return { ...r, actions: r.actions.filter((a) => !('to' in a && a.to) || access().canOpen(a.to as string)) }
  }

  async function answer(raw: string, me: string): Promise<AssistantReply | null> {
    const q = raw.trim().toLowerCase()
    const ok = allowed()

    if (/^(help|\?|what can you do|how (do|does) (this|it) work|what do you do)\b/.test(q)) return help(ok)
    if (/^(cancel|stop|never ?mind|no thanks?)\b/.test(q) && last) return ask(last, raw, me)

    const page = openPage(q, raw, ok)
    if (page) {
      if (page.go && !access().canOpen(page.go)) return { text: `**No access.** Your role${access().role ? ` (${access().role})` : ''} can't open that page. Ask a System Administrator if you need it.`, error: true }
      if (page.by) last = page.by
      return page
    }

    // 1. a record ID decides it (button answers like "confirm send PA-3011" too)
    const m = raw.match(/\b(EVA|CDY|PA|CLM|RA|VIC)[-\s]?\d{3,6}\b/i)
    if (m) { const r = await ask(PREFIX[m[1].toUpperCase()], raw, me); if (r) return r }

    // 2. "find …", "where is …": every teammate's records for that patient, ID or MRN
    if (/^(please\s+)?(find|search|look ?up|where is|where's|records? for)\b/.test(q) && !ORDER.some((t) => topicScore(q, t) > 0)) {
      const f = findRecords(raw, ok, true); if (f) return f
    }

    // 3. what's waiting, across every teammate
    if (/\b(waiting on me|waiting for me|on my plate|my work|to ?do list|what (should|do) i (do|work on)|what('s| is) (pending|waiting|next)|needs? (me|my attention)|across (all|every)|overview|everything)\b/.test(q) && !ORDER.some((t) => topicScore(q, t) > 0)) {
      return { ...waitingOnYou(access().canAct, firstName()) }
    }

    // 4. the teammate it's addressed to, or whose work it is
    const scores = ORDER.map((t) => [t, topicScore(q, t) + (named(q) === t ? 3 : 0) + (t === last ? 0.5 : 0)] as const).filter(([, s]) => s >= 1).sort((a, b) => b[1] - a[1])
    for (const [t] of scores) { const r = await ask(t, raw, me); if (r) return r }

    // 5. a follow-up answer to the last teammate's question ("yes", a choice, a date…)
    if (last && !scores.some(([t]) => t === last)) { const r = await ask(last, raw, me); if (r) return r }

    // 6. a patient name, MRN or ID to look up
    const found = findRecords(raw, ok, /^(find|search|look ?up|where is|where's|records? for|patient)\b/.test(q))
    if (found) return found

    // 7. a short greeting or nothing recognised
    if (/^(hi|hello|hey|good (morning|afternoon|evening))\b/.test(q)) return waitingOnYou(access().canAct, firstName())
    return { text: 'I\'m not sure which teammate that is for. Try naming the record (like CLM-5047) or the task, for example "approve the next claim", or ask "what can you do?".', actions: [{ label: 'What can you do?', say: 'what can you do?', primary: true }, { label: 'What\'s waiting on me?', say: 'what is waiting on me?' }] }
  }

  function reset() { last = null; resetEva(); resetCodyAgent() }
  return { run, reset }
}
