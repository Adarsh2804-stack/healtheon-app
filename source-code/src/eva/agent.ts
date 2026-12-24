/* Ask Eva · the receptionist's assistant that does things, not just answers.
   Reads a typed or spoken request and runs the same front-desk actions as the screens:
   schedule (existing patient, or a new one found by SSN), check eligibility, look up status,
   find a patient, change the visit date, delete, open, list. It asks for whatever is missing
   and confirms before saving or deleting. Anything it doesn't recognise goes to the Q&A. */
import {
  OUTCOME_WORD, PATIENTS, PROVIDER_GROUPS, check, draftFromPatient, get, list, lookupSsn, maskSsn, newDraft,
  onlyDigits, readingOf, remove, save, statusOf, triage, update, type Appointment, type Draft, type PatientRecord,
} from './frontdesk'

export interface AgentAction { label: string; to?: string; say?: string; primary?: boolean }
export interface AgentReply { text: string; actions?: AgentAction[]; later?: Promise<AgentReply>
  /** Ask Healtheon: which teammate answered, and a page to open right away */
  by?: string; go?: string
  /** a refusal (no access / view only): shown as an error */
  error?: boolean }

// ── what the agent is waiting on between messages ─────────────────────────────
type Slot = 'patient' | 'visitDate' | 'npi' | 'complaint'
type Pending =
  | { kind: 'schedule'; draft: Draft; missing: Slot[]; confirm: boolean }
  | { kind: 'delete'; id: string }
let pending: Pending | null = null
export const resetAgent = () => { pending = null }

// ── small readers ─────────────────────────────────────────────────────────────
const low = (s: string) => s.toLowerCase()
const pad = (n: number) => String(n).padStart(2, '0')
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const nice = (iso: string) => iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'
const name = (p: PatientRecord) => `${p.first} ${p.last}`
const groupName = (npi: string) => PROVIDER_GROUPS.find((g) => g.npi === npi)?.name ?? npi

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']

/** A date said the way people say it: today, tomorrow, next Monday, in 3 days, Dec 22, 12/22, 2026-12-22. */
export function readDate(text: string): { iso: string; said: string } | null {
  const t = low(text)
  const today = new Date(); today.setHours(12, 0, 0, 0)
  const plus = (n: number) => { const d = new Date(today); d.setDate(d.getDate() + n); return isoOf(d) }
  let m: RegExpMatchArray | null
  if ((m = t.match(/\b(day after tomorrow)\b/))) return { iso: plus(2), said: m[0] }
  if ((m = t.match(/\btoday\b/))) return { iso: plus(0), said: m[0] }
  if ((m = t.match(/\btomorrow\b/))) return { iso: plus(1), said: m[0] }
  if ((m = t.match(/\bin (\d{1,2}) days?\b/))) return { iso: plus(Number(m[1])), said: m[0] }
  if ((m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) return { iso: `${m[1]}-${m[2]}-${m[3]}`, said: m[0] }
  if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : today.getFullYear()
    return { iso: `${y}-${pad(Number(m[1]))}-${pad(Number(m[2]))}`, said: m[0] }
  }
  const mon = `(${MONTHS.join('|')})[a-z]*\\.?`
  if ((m = t.match(new RegExp(`\\b${mon}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`)))) {
    const y = m[3] ? Number(m[3]) : today.getFullYear()
    return { iso: `${y}-${pad(MONTHS.indexOf(m[1]) + 1)}-${pad(Number(m[2]))}`, said: m[0] }
  }
  if ((m = t.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${mon}(?:,?\\s+(\\d{4}))?\\b`)))) {
    const y = m[3] ? Number(m[3]) : today.getFullYear()
    return { iso: `${y}-${pad(MONTHS.indexOf(m[2]) + 1)}-${pad(Number(m[1]))}`, said: m[0] }
  }
  if ((m = t.match(new RegExp(`\\b(next\\s+|this\\s+|on\\s+)?(${DAYS.join('|')})\\b`)))) {
    const want = DAYS.indexOf(m[2])
    let diff = (want - today.getDay() + 7) % 7
    if (diff === 0 || m[1]?.trim() === 'next') diff = diff === 0 ? 7 : diff
    return { iso: plus(diff), said: m[0] }
  }
  return null
}

function findPatient(text: string): PatientRecord | null {
  const t = low(text)
  const mrn = t.match(/\b(100\d{4})\b/)
  if (mrn) { const p = PATIENTS.find((x) => x.mrn === mrn[1]); if (p) return p }
  const full = PATIENTS.find((p) => t.includes(low(name(p))))
  if (full) return full
  const byLast = PATIENTS.filter((p) => new RegExp(`\\b${low(p.last)}\\b`).test(t))
  if (byLast.length === 1) return byLast[0]
  const byFirst = PATIENTS.filter((p) => new RegExp(`\\b${low(p.first)}\\b`).test(t))
  return byFirst.length === 1 ? byFirst[0] : null
}

const GROUP_WORDS: [RegExp, string][] = [
  [/family medicine|primary care|family doctor/, '1487650213'], [/heart|vascular|cardiolog/, '1932204871'],
  [/orthop/, '1568420397'], [/women'?s health|ob\/?gyn|obgyn/, '1295738460'], [/pediatric|northside/, '1740392815'],
  [/neurolog/, '1609824473'], [/behavioral|riverbend|mental health clinic/, '1386015529'], [/imaging|radiolog/, '1124576308'],
  [/gastro|gulf coast/, '1851196042'], [/urgent care/, '1013487760'], [/physical therapy|summit/, '1679235081'], [/dermatolog/, '1548873920'],
]
function findGroup(text: string): { npi: string; said: string } | null {
  const t = low(text)
  const npi = t.match(/\b(1\d{9})\b/)
  if (npi && PROVIDER_GROUPS.some((g) => g.npi === npi[1])) return { npi: npi[1], said: npi[0] }
  const exact = PROVIDER_GROUPS.find((g) => t.includes(low(g.name)))
  if (exact) return { npi: exact.npi, said: low(exact.name) }
  for (const [re, n] of GROUP_WORDS) { const m = t.match(re); if (m) return { npi: n, said: m[0] } }
  return null
}

/** Provider groups that fit the departments the AI picked (shown as one-tap choices). */
function groupsFor(depts: string[]) {
  const SPEC: Record<string, string> = {
    Cardiology: 'Cardiology', Orthopedics: 'Orthopedics', 'OB/GYN': 'OB/GYN', Pediatrics: 'Pediatrics', Neurology: 'Neurology',
    Psychiatry: 'Mental health', Radiology: 'Radiology', Gastroenterology: 'Gastroenterology', Emergency: 'Urgent care',
    'Physical therapy': 'Rehabilitation', Dermatology: 'Dermatology', 'General medicine': 'Primary care',
  }
  const want = depts.map((d) => SPEC[d]).filter(Boolean)
  const hits = PROVIDER_GROUPS.filter((g) => want.includes(g.specialty))
  return [...hits, ...PROVIDER_GROUPS.filter((g) => g.specialty === 'Primary care' && !hits.includes(g))].slice(0, 3)
}

function findAppt(text: string): Appointment | null {
  const id = text.match(/\beva[-\s]?(\d{4})\b/i)
  if (id) return get(`EVA-${id[1]}`)
  const p = findPatient(text)
  return p ? list().find((a) => a.draft.patientId === p.id) ?? null : null
}

/** The reason for the visit: what's left after the patient, date, provider and command words are taken out. */
function readComplaint(text: string, strip: string[]): string {
  let t = ` ${text} `
  for (const s of strip.filter(Boolean)) t = t.replace(new RegExp(s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'), 'ig'), ' ')
  const m = t.match(/\b(?:for|because of|complaining of|complains of|complaint(?: is)?|reason(?: is)?|with|has|having)\s+(.+)$/i)
  let c = (m ? m[1] : '').replace(/\b(?:at|on|and|then|please|also)\s*$/i, '').replace(/\b(?:and )?(?:check|run|verify)\b.*$/i, '')
  c = c.replace(/\b(an?|the|appointment|visit|patient|existing|new)\b/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
  return c.split(' ').length >= 1 && c.length >= 3 ? c[0].toUpperCase() + c.slice(1) : ''
}

const wantsCheckToo = (t: string) => /\b(check|verify|run)\b.*\b(eligib|coverage|insurance)|\band check\b/i.test(t)

// ── replies ───────────────────────────────────────────────────────────────────
function statusLine(a: Appointment) {
  const st = statusOf(a)
  const r = readingOf(a)
  return `**${a.id} · ${a.patientName}** (MRN ${a.mrn}), visit ${nice(a.serviceDate)}: **${OUTCOME_WORD[st]}**${r ? `. ${r.why}` : ''}`
}

function whenDone(a: Appointment): Promise<AgentReply> {
  return new Promise((resolve) => setTimeout(() => {
    const fresh = get(a.id) ?? a
    const r = readingOf(fresh)
    resolve({
      text: r
        ? `The 271 is back for **${fresh.patientName}** (${fresh.id}): **${r.title}**.\n\n${r.why}\n\n**Next:** ${r.next}`
        : `${fresh.id} is still being checked. Open it to follow along.`,
      actions: [{ label: 'Open appointment', to: `/eva/visits/${fresh.id}` }],
    })
  }, 6900))
}

function askNext(p: Extract<Pending, { kind: 'schedule' }>): AgentReply {
  const d = p.draft
  const who = d.first ? `${d.first} ${d.last}` : 'the patient'
  const slot = p.missing[0]
  if (slot === 'patient') return { text: 'Who is the appointment for? Give me the patient\'s name or MRN, or say "new patient" with their SSN.' }
  if (slot === 'visitDate') return { text: `What date is ${who}'s visit?`, actions: [{ label: 'Today', say: 'today' }, { label: 'Tomorrow', say: 'tomorrow' }] }
  if (slot === 'complaint') return { text: `What's the reason for ${who}'s visit?` }
  if (slot === 'npi') {
    const opts = groupsFor(d.departments.map((x) => x.label))
    return { text: 'Which provider group is the visit with?', actions: opts.map((g) => ({ label: g.name, say: g.name })) }
  }
  // everything is filled: show the summary and ask before saving
  p.confirm = true
  const dept = d.departments.map((x) => `${x.label}${x.tag === 'primary' ? ' (primary)' : ''}`).join(', ') || '—'
  const care = d.care.map((x) => `${x.label}${x.tag === 'primary' ? ' (primary)' : ''}`).join(', ') || '—'
  const plan = d.hasCard ? `${d.card.payerName} · member ${d.card.memberId}` : `Found by SSN ${maskSsn(d.ssn)}`
  return {
    text: [
      `Here's the visit. Shall I save it?`, '',
      `- **Patient:** ${who}${d.patientType === 'new' ? ' (new patient)' : ''}`,
      `- **Insurance:** ${plan}${d.selfPlan ? '' : ` · holder ${d.holder.first} ${d.holder.last}`}`,
      `- **Visit:** ${nice(d.visitDate)} at ${groupName(d.npi)}`,
      `- **Complaint:** ${d.complaint}`,
      `- **Departments (AI):** ${dept}`,
      `- **Type of care (AI):** ${care}`,
    ].join('\n'),
    actions: [
      { label: 'Check eligibility', say: 'yes, schedule and check', primary: true },
      { label: 'Save as draft', say: 'save as draft' },
      { label: 'Cancel', say: 'cancel' },
    ],
  }
}

async function fill(p: Extract<Pending, { kind: 'schedule' }>, text: string, answeringSlot: Slot | null) {
  const d = p.draft
  const date = readDate(text)
  const group = findGroup(text)
  if (date && p.missing.includes('visitDate')) d.visitDate = date.iso
  if (group && p.missing.includes('npi')) d.npi = group.npi
  if (p.missing.includes('complaint')) {
    const c = answeringSlot === 'complaint' ? text.trim().replace(/^[a-z]/, (x) => x.toUpperCase()) : readComplaint(text, [date?.said ?? '', group?.said ?? '', d.first && `${d.first} ${d.last}`, d.last, d.first, 'schedule', 'book', 'make', 'set up'])
    if (c) {
      d.complaint = c
      const t = await triage(c)
      d.departments = t.departments; d.care = t.care
    }
  }
  p.missing = p.missing.filter((s) =>
    s === 'patient' ? !d.first : s === 'visitDate' ? !d.visitDate : s === 'npi' ? !d.npi : !d.complaint)
}

async function startSchedule(text: string): Promise<AgentReply> {
  const ssn = onlyDigits(text.match(/\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/)?.[0] ?? '')
  let draft: Draft
  let found = ''
  if (ssn.length === 9) {
    const hit = await lookupSsn(ssn)
    if (!hit) return { text: `I couldn't find anyone with SSN ${maskSsn(ssn)} at the payers I searched. Check the number, or schedule from the form with their insurance card.`, actions: [{ label: 'Open the form', to: '/eva/new?type=new' }] }
    if (hit.existing) { draft = draftFromPatient(hit.existing); found = `${name(hit.existing)} is already a patient (MRN ${hit.existing.mrn}), so I used their record.` }
    else {
      draft = { ...newDraft(), hasCard: false, ssn, ssnFilled: true, first: hit.first, middle: hit.middle, last: hit.last, dob: hit.dob, gender: hit.gender, card: hit.card ?? newDraft().card }
      found = `Found by SSN: **${hit.first} ${hit.last}**, born ${nice(hit.dob)}, covered by ${hit.card?.payerName ?? 'no plan'}.`
    }
  } else {
    const p = findPatient(text)
    draft = p ? draftFromPatient(p) : newDraft()
  }
  pending = { kind: 'schedule', draft, missing: ['patient', 'visitDate', 'complaint', 'npi'], confirm: false }
  await fill(pending, text, null)
  if (!draft.first && /\bnew patient\b/i.test(text)) {
    pending = null
    return { text: 'For a new patient I need their **SSN** to find them and their coverage (say "new patient, SSN 623-11-8490"). If they have an insurance card, the form is quicker.', actions: [{ label: 'Open the new-patient form', to: '/eva/new?type=new' }] }
  }
  const next = askNext(pending)
  if (found) next.text = `${found}\n\n${next.text}`
  if (pending.confirm && wantsCheckToo(text)) next.text = next.text.replace('Shall I save it?', 'Shall I save it and run the eligibility check?')
  return next
}

function finishSchedule(run: boolean, me: string): AgentReply {
  const p = pending as Extract<Pending, { kind: 'schedule' }>
  pending = null
  const a = save(p.draft, me, run)
  if (!run) return { text: `Saved **${a.id}** for ${a.patientName} as a draft (visit ${nice(a.serviceDate)}). Say "check ${a.id}" when you're ready.`, actions: [{ label: 'Open appointment', to: `/eva/visits/${a.id}` }] }
  return {
    text: `Scheduled **${a.id}** for ${a.patientName} on ${nice(a.serviceDate)} at ${groupName(a.draft.npi)}. The 270 is on its way to the clearinghouse; I'll tell you what the payer says.`,
    actions: [{ label: 'Open appointment', to: `/eva/visits/${a.id}` }],
    later: whenDone(a),
  }
}

// ── the entry point ───────────────────────────────────────────────────────────
/** Returns a reply when this is something Eva should do, or null to hand it to the Q&A. */
export async function runAgent(raw: string, me: string): Promise<AgentReply | null> {
  const text = raw.trim()
  const t = low(text)

  if (/^(cancel|stop|never ?mind|forget it)\b/.test(t)) {
    const had = !!pending; pending = null
    return { text: had ? 'Okay, cancelled. Nothing was saved.' : 'Nothing to cancel.' }
  }

  // answers to a question Eva just asked
  if (pending?.kind === 'delete') {
    const id = pending.id; pending = null
    if (/^(yes|yep|yeah|confirm|delete|sure|ok)/.test(t)) {
      const a = get(id)
      remove(id)
      return { text: a ? `Deleted **${id}** (${a.patientName}).` : `${id} was already gone.` }
    }
    return { text: `Okay, I kept ${id}.` }
  }
  if (pending?.kind === 'schedule') {
    if (pending.confirm) {
      if (/\bdraft\b/.test(t)) return finishSchedule(false, me)
      if (/^(yes|yep|yeah|sure|ok|okay|confirm|go ahead|do it|schedule|save)/.test(t)) return finishSchedule(!/\bdon'?t check|without check/.test(t), me)
      pending.confirm = false
      // treat it as a change: "make it Friday", "at Lakeside Orthopedic"
      const date = readDate(text); const group = findGroup(text)
      if (date) pending.draft.visitDate = date.iso
      if (group) pending.draft.npi = group.npi
      if (date || group) return askNext(pending)
      pending = null
    } else {
      const slot = pending.missing[0] ?? null
      if (slot === 'patient') {
        const p = findPatient(text)
        if (p) { const keep = pending.draft; pending.draft = { ...draftFromPatient(p), visitDate: keep.visitDate, npi: keep.npi, complaint: keep.complaint, departments: keep.departments, care: keep.care } }
        else if (/\d{3}[-\s]?\d{2}[-\s]?\d{4}/.test(text)) { pending = null; return startSchedule(`new patient ${text}`) }
      }
      await fill(pending, text, slot)
      return askNext(pending)
    }
  }

  // new requests. "Check eligibility for Grace tomorrow for chest pain" is a new visit; naming only the patient checks the one they have
  if (/\b(check|verify)\b.*\beligib/.test(t) && !/\beva[-\s]?\d{4}\b/.test(t) && findPatient(text) && (readDate(text) || !findAppt(text)))
    return startSchedule(text.replace(/\b(check|verify)\b.*?\beligib\w*\s*(for|of)?/i, 'schedule'))
  if (/\b(schedule|book|make|set up|create|add)\b.*\b(appointment|visit|patient)\b|\b(schedule|book)\b|\b(new patient|walk-?in)\b/.test(t)) return startSchedule(text)

  if (/\b(delete|remove|cancel)\b.*\b(eva[-\s]?\d{4}|appointment)\b/.test(t)) {
    const a = findAppt(text)
    if (!a) return { text: 'Which appointment? Give me its ID (like EVA-1053) or the patient\'s name.' }
    pending = { kind: 'delete', id: a.id }
    return { text: `Delete **${a.id}** for ${a.patientName} (visit ${nice(a.serviceDate)}, ${OUTCOME_WORD[statusOf(a)]})? This can't be undone.`, actions: [{ label: 'Yes, delete', say: 'yes, delete it', primary: true }, { label: 'Keep it', say: 'no' }] }
  }

  if (/\b(move|reschedule|change)\b/.test(t) && /\b(date|to|visit|appointment|eva)\b/.test(t)) {
    const a = findAppt(text); const date = readDate(text)
    if (!a) return { text: 'Which appointment should I move? Give me its ID or the patient\'s name.' }
    if (!date) return { text: `What's the new date for ${a.id}?` }
    update(a.id, { ...a.draft, visitDate: date.iso })
    const fresh = get(a.id)!
    const note = statusOf(fresh) === 'draft' ? '' : ' The last eligibility answer was for the old date, so you may want to check again.'
    return { text: `Moved **${a.id}** (${a.patientName}) to ${nice(date.iso)}.${note}`, actions: [{ label: 'Check eligibility again', say: `check ${a.id}` }, { label: 'Open appointment', to: `/eva/visits/${a.id}` }] }
  }

  if (/\b(check|verify|run|re-?check)\b/.test(t) && /\b(eligib|coverage|insurance|eva[-\s]?\d{4})\b/.test(t) || /^check\b/.test(t)) {
    const a = findAppt(text)
    if (!a) {
      const p = findPatient(text)
      if (p) return { text: `${name(p)} has no appointment yet. Want me to schedule one?`, actions: [{ label: `Check ${p.first}'s eligibility`, say: `schedule ${name(p)}` }] }
      return { text: 'Whose eligibility should I check? Give me the appointment ID or the patient\'s name.' }
    }
    if (statusOf(a) === 'verifying') return { text: `${a.id} is being checked right now.`, actions: [{ label: 'Open appointment', to: `/eva/visits/${a.id}` }] }
    check(a.id)
    return { text: `Sent the 270 for **${a.patientName}** (${a.id}, visit ${nice(a.serviceDate)}) to the clearinghouse. I'll tell you when the 271 is back.`, actions: [{ label: 'Open appointment', to: `/eva/visits/${a.id}` }], later: whenDone(a) }
  }

  if (/\b(open|show|go to|view)\b.*\beva[-\s]?\d{4}\b/.test(t)) {
    const a = findAppt(text)
    return a ? { text: `Opening ${a.id} for ${a.patientName}.`, actions: [{ label: 'Open appointment', to: `/eva/visits/${a.id}`, primary: true }] } : { text: 'I couldn\'t find that appointment.' }
  }

  if (/\b(status|eligible|covered|coverage)\b/.test(t) && (findAppt(text) || findPatient(text))) {
    const a = findAppt(text)
    if (!a) { const p = findPatient(text)!; return { text: `${name(p)} has no appointment yet.`, actions: [{ label: `Check ${p.first}'s eligibility`, say: `schedule ${name(p)}` }] } }
    return { text: statusLine(a), actions: [{ label: 'Open appointment', to: `/eva/visits/${a.id}` }] }
  }

  if (/\b(find|look ?up|search|who is)\b/.test(t)) {
    const ssn = onlyDigits(text.match(/\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/)?.[0] ?? '')
    if (ssn.length === 9) {
      const hit = await lookupSsn(ssn)
      if (!hit) return { text: `No one found for SSN ${maskSsn(ssn)}.` }
      return { text: `**${hit.first} ${hit.last}**, born ${nice(hit.dob)}, ${hit.card ? `${hit.card.payerName} · member ${hit.card.memberId}` : 'no coverage on file'}${hit.existing ? ` · existing patient, MRN ${hit.existing.mrn}` : ' · not a patient yet'}.`, actions: [{ label: 'Check eligibility', say: `schedule new patient SSN ${ssn}` }] }
    }
    const p = findPatient(text)
    if (p) {
      const appts = list().filter((a) => a.draft.patientId === p.id)
      return {
        text: [`**${name(p)}** · MRN ${p.mrn} · born ${nice(p.dob)} · ${p.phone}`, p.card ? `Insurance: ${p.card.payerName}, member ${p.card.memberId}` : 'No insurance card on file',
          appts.length ? `\nAppointments:\n${appts.map((a) => `- ${a.id}: ${nice(a.serviceDate)}, ${OUTCOME_WORD[statusOf(a)]}`).join('\n')}` : '\nNo appointments yet.'].join('\n'),
        actions: [{ label: `Check ${p.first}'s eligibility`, say: `schedule ${name(p)}` }],
      }
    }
  }

  if (/\b(show|list|what are|which)\b.*\b(appointments?|drafts?|rejected|eligible|today|tomorrow)\b/.test(t)) {
    const date = readDate(text)
    let rows = list()
    let what = 'Latest appointments'
    if (date) { rows = rows.filter((a) => a.serviceDate === date.iso); what = `Appointments on ${nice(date.iso)}` }
    if (/draft/.test(t)) { rows = rows.filter((a) => statusOf(a) === 'draft'); what = 'Drafts' }
    else if (/reject|not eligible|denied|problem/.test(t)) { rows = rows.filter((a) => ['expired', 'exhausted', 'not_eligible'].includes(statusOf(a))); what = 'Rejected checks' }
    else if (/\beligible\b/.test(t)) { rows = rows.filter((a) => statusOf(a) === 'eligible'); what = 'Eligible' }
    if (!rows.length) return { text: `${what}: none.` }
    return { text: `${what} (${rows.length}):\n\n${rows.slice(0, 8).map((a) => `- **${a.id}** · ${a.patientName} · ${nice(a.serviceDate)} · ${OUTCOME_WORD[statusOf(a)]}`).join('\n')}${rows.length > 8 ? `\n\n…and ${rows.length - 8} more on the Appointments tab.` : ''}`, actions: [{ label: 'Go to Appointments', to: '/eva' }] }
  }

  return null
}
