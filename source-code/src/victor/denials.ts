/* Victor · denials and reappeals. Two sources, one list:
     Clara → a claim the clearinghouse rejected (277CA), with its CARC / RARC codes and comments
     Ari   → a prior auth the payer denied (278 response), with its CARC code and comments
   Flow:
     Review required → Victor ran intake, classification, root cause and evidence, and drafted the appeal;
                       the denial specialist edits the letter if needed, then Sends the reappeal or Drops it
     Appeal sent     → the payer answers a few seconds later (demo)
     Overturned      → the claim / auth goes back into the flow (Clara claim accepted → Remy; Ari request approved)
     Upheld          → the payer kept the denial
     Dropped         → the specialist dropped the appeal (or it was fixed at the source); the flow ends
   Every step is logged (the record's own log and the Audit Log). Kept in this browser. */
import { inScope } from '../admin/scope'
import { logAudit } from '../admin/audit'
import { appealOverturned, get as getClaim, listAll as listClaims, type ClaimRecord, type DenialCode } from '../clara/claims'
import { appealApproved, cptInfo, DEFAULT_AUTH_DENIAL, get as getAuth, listAll as listAuths, type AuthRecord } from '../ari/priorAuth'
import { get as getNote, medicalCodes } from '../cody/coding'
import { PATIENTS } from '../eva/frontdesk'

export type CaseStatus = 'review' | 'appealed' | 'overturned' | 'upheld' | 'dropped'
export const CASE_WORD: Record<CaseStatus, string> = { review: 'Review required', appealed: 'Appeal sent', overturned: 'Overturned', upheld: 'Upheld', dropped: 'Dropped' }

export interface Evidence { label: string; quote: string; section: string }
export interface CaseEvent { at: number; by: string; text: string }
export interface DenialCase {
  id: string
  source: 'Clara' | 'Ari'; sourceId: string
  mrn: string; patientName: string; payer: string; memberId: string; serviceDate: string
  what: string           // the claim lines or the procedure
  amount: number
  codes: DenialCode[]; comments: string[]; deniedAt: number
  category: string; rootCause: string; confidence: number; fix: string; winChance: number
  /** the word the payer needs to see in the letter for the appeal to work (demo rule) */
  key: string
  evidence: Evidence[]
  draft: string; letter: string; edited: boolean
  dueAt: number
  status: CaseStatus
  sentAt?: number; answerAt?: number; ref?: string; payerNote?: string
  decidedBy?: string; comment?: string
  history: CaseEvent[]
  createdAt: number
  /** The doctor's e-signature on the appeal letter; required before the reappeal goes out. */
  doctorSign?: { by: string; at: number }
}

const STORE = 'healtheon-victor-cases-v7'
let seeding = false
const recs = new Map<string, DenialCase>()
let seq = 8000
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ seq, recs: [...recs.values()] })) } catch { /* keep in memory */ }
}
const DAY = 86_400_000
const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
const dateWord = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
/** Appeal window by payer (days from the denial). */
const windowDays = (payer: string) => (payer.startsWith('Medicare') ? 120 : payer.includes('Medicaid') ? 60 : 90)

function letterFor(c: Omit<DenialCase, 'draft' | 'letter' | 'edited' | 'status' | 'history' | 'createdAt' | 'id'>, argument: string): string {
  const codes = c.codes.map((x) => `${x.group}-${x.carc}${x.rarc ? ` (${x.rarc})` : ''}`).join(', ')
  return [
    `To: ${c.payer} · Appeals department`,
    `Re: ${c.source === 'Clara' ? `Claim ${c.sourceId}` : `Prior authorization ${c.sourceId}`} · ${c.patientName} · member ${c.memberId} · date of service ${dateWord(c.serviceDate)}`,
    `Denial: ${codes}`,
    '',
    `We ask you to reconsider the denial above. ${argument}`,
    '',
    ...(c.evidence.length ? ['Supporting documentation from the medical record:', ...c.evidence.map((e) => `• ${e.label}: "${e.quote}" (${e.section})`), ''] : []),
    `Please reprocess this ${c.source === 'Clara' ? 'claim' : 'request'}. The full medical record is attached.`,
    '',
    'Sincerely,',
    'Revenue Cycle Team · Brightwater Health · NPI 1467582301',
  ].join('\n')
}

function fromClaim(cl: ClaimRecord): DenialCase {
  const codes = cl.chResponse?.codes?.length ? cl.chResponse.codes : [{ group: 'CO' as const, carc: '16', text: 'Claim lacks information needed for adjudication' }]
  const main = codes[0]
  const card = PATIENTS.find((x) => x.mrn === cl.mrn)?.card
  const evidence: Evidence[] = [...cl.dx, ...cl.lines].filter((e) => e.quote).slice(0, 3).map((e) => ({ label: `${e.code} ${e.desc}`, quote: e.quote, section: e.section }))
  let category = 'Missing information', rootCause = 'The claim is missing details the payer needs.', fix = 'Add the missing details and resubmit.', confidence = 80, winChance = 85, key = 'reprocess', argument = ''
  if (main.carc === '31') {
    category = 'Eligibility / registration'
    rootCause = `The member ID on the claim (${cl.memberId}) does not match the insurance card on file in EVA (${card?.memberId ?? 'unknown'}). Most likely a typing mistake at registration; EVA's eligibility check passed with the card's ID.`
    fix = `Correct the member ID to ${card?.memberId ?? 'the card on file'} and send a corrected claim.`
    confidence = 94; winChance = 92; key = card?.memberId ?? cl.memberId
    argument = `The member ID was entered incorrectly. The patient's correct member ID is ${card?.memberId}, which matches the insurance card and the eligibility response (271) on file for this date of service.`
  } else if (main.carc === '197') {
    category = 'Authorization'
    rootCause = 'The procedure needs prior authorization and the claim went out without an authorization number in box 23.'
    fix = 'Add the authorization number from Ari and resubmit.'
    confidence = 88; winChance = 80; key = 'authorization'
    argument = 'Prior authorization was obtained for this service before it was performed. The authorization number is included in this request.'
  } else {
    argument = `The claim has been completed with the missing information (${cl.chResponse?.reasons.join('; ') ?? 'see codes'}).`
  }
  const base = {
    source: 'Clara' as const, sourceId: cl.id, mrn: cl.mrn, patientName: cl.patientName, payer: cl.payer, memberId: cl.memberId, serviceDate: cl.serviceDate,
    what: cl.lines.map((l) => `${l.code} ${l.desc}`).join(' · '), amount: cl.total,
    codes, comments: cl.chResponse?.reasons ?? [], deniedAt: cl.ackAt ?? Date.now(),
    category, rootCause, confidence, fix, winChance, key, evidence, dueAt: (cl.ackAt ?? Date.now()) + windowDays(cl.payer) * DAY,
  }
  const draft = letterFor(base, argument)
  return { ...base, id: `VIC-${++seq}`, draft, letter: draft, edited: false, status: 'review', history: [], createdAt: base.deniedAt }
}

function fromAuth(a: AuthRecord): DenialCase {
  const code = a.response?.code ?? DEFAULT_AUTH_DENIAL
  const note = a.source === 'Cody' ? getNote(a.sourceId) : null
  const evidence: Evidence[] = note ? [...medicalCodes(note).cm, ...medicalCodes(note).cpt].filter((e) => !e.manual && (e.evidence || e.phrase)).slice(0, 3)
    .map((e) => ({ label: `${e.code} ${e.desc}`, quote: e.evidence || e.phrase, section: e.section })) : []
  const criteria = cptInfo(a.cpt)?.criteria ?? 'clinical notes that support the procedure.'
  const base = {
    source: 'Ari' as const, sourceId: a.id, mrn: a.mrn, patientName: a.patientName, payer: a.payer, memberId: a.memberId, serviceDate: a.serviceDate,
    what: `${a.cpt} ${a.cptDesc}`, amount: a.cost,
    codes: [code], comments: a.response?.comments ? [a.response.comments] : [], deniedAt: a.response?.at ?? Date.now(),
    category: 'Medical necessity',
    rootCause: `The payer's rule: ${criteria} The request's clinical reason was only ${a.reason.trim().length} characters and attached no supporting records, so the payer could not see that the rule was met.`,
    confidence: 86, fix: 'Appeal with the doctor\'s notes quoted and the history of treatments tried.', winChance: evidence.length ? 74 : 55,
    key: 'medical record', evidence, dueAt: (a.response?.at ?? Date.now()) + windowDays(a.payer) * DAY,
  }
  const argument = `${a.cptDesc} (CPT ${a.cpt}) is medically necessary for this patient. ${a.reason.trim()} The payer's criteria (${criteria.replace(/\.$/, '')}) are met, as the medical record below shows.`
  const draft = letterFor(base, argument)
  return { ...base, id: `VIC-${++seq}`, draft, letter: draft, edited: false, status: 'review', history: [], createdAt: base.deniedAt }
}

function open(c: DenialCase) {
  const code = c.codes.map((x) => `${x.group}-${x.carc}${x.rarc ? `/${x.rarc}` : ''}`).join(', ')
  c.history = [
    { at: c.deniedAt, by: c.source === 'Clara' ? 'Clearinghouse' : c.payer, text: `${c.source === 'Clara' ? 'Claim rejected (277CA)' : 'Prior auth denied (278)'} · ${code}` },
    { at: c.deniedAt + 1000, by: 'Victor', text: `VA-1 Intake from ${c.source} ${c.sourceId}` },
    { at: c.deniedAt + 2000, by: 'Victor', text: `VA-2 Classified as ${c.category}` },
    { at: c.deniedAt + 3000, by: 'Victor', text: `VA-3 Root cause found (${c.confidence}% confident)` },
    { at: c.deniedAt + 4000, by: 'Victor', text: `VA-4 ${c.evidence.length} pieces of evidence pulled from the medical record` },
    { at: c.deniedAt + 5000, by: 'Victor', text: 'VA-5 Appeal letter drafted, waiting for review' },
  ]
  recs.set(c.id, c)
  logAudit({ system: 'Victor', area: 'Victor', action: 'Denial received, appeal drafted', target: `${c.id} · ${c.patientName}`, detail: `From ${c.source} ${c.sourceId} · ${code} · ${c.category}` })
}

/** Brings in new denials and drops cases already fixed at the source. */
function sync() {
  let changed = false
  const have = (sid: string) => [...recs.values()].some((r) => r.sourceId === sid && r.status !== 'dropped')
  listClaims().filter((c) => c.status === 'ch_rejected').forEach((c) => { if (!have(c.id)) { open(fromClaim(c)); changed = true } })
  listAuths().filter((a) => a.status === 'denied').forEach((a) => { if (!have(a.id)) { open(fromAuth(a)); changed = true } })
  recs.forEach((r) => {
    if (r.status !== 'review') return
    const still = r.source === 'Clara' ? getClaim(r.sourceId)?.status === 'ch_rejected' : getAuth(r.sourceId)?.status === 'denied'
    if (still) return
    r.status = 'dropped'; r.decidedBy = r.source; r.comment = `Fixed and resent in ${r.source}`
    r.history.push({ at: Date.now(), by: r.source, text: `Dropped: fixed and resent in ${r.source}` })
    changed = true
  })
  if (changed) persist()
}

/** The payer answers the appeal a few seconds after it is sent. */
function settle(r: DenialCase) {
  if (r.status !== 'appealed' || !r.answerAt || Date.now() < r.answerAt) return
  const won = r.letter.toLowerCase().includes(r.key.toLowerCase()) && r.letter.trim().length >= 200
  r.status = won ? 'overturned' : 'upheld'
  r.payerNote = won ? `Denial overturned on appeal. ${r.source === 'Clara' ? 'The claim will be reprocessed.' : 'Authorization approved.'}` : 'Denial upheld: the appeal did not show the information the payer asked for.'
  r.history.push({ at: r.answerAt, by: r.payer, text: `VA-7 ${won ? 'Overturned' : 'Upheld'} · ${r.ref}` })
  persist()
  if (won) {
    if (r.source === 'Clara') appealOverturned(r.sourceId, r.ref!, 'Victor', r.category.startsWith('Eligibility') ? { memberId: r.key } : undefined)
    else appealApproved(r.sourceId, `AUTH-${r.ref!.slice(4)}`, 'Victor')
  }
  logAudit({ system: r.payer.length ? 'Clearinghouse' : 'Victor', area: 'Victor', action: won ? 'Appeal overturned the denial' : 'Appeal upheld by payer', target: `${r.id} · ${r.patientName}`, detail: `${r.ref} · ${r.payer}` })
}

;(function load() {
  try {
    const raw = localStorage.getItem(STORE)
    if (raw) {
      const s = JSON.parse(raw) as { seq: number; recs: DenialCase[] }
      seq = s.seq
      s.recs.forEach((r) => recs.set(r.id, r))
      return
    }
  } catch { /* start empty */ }
  seeding = true
})()

/** First load only: spread the demo cases across every status. */
function seedOnce() {
  if (!seeding) return
  seeding = false
  sync()
  const all = [...recs.values()].sort((a, b) => a.createdAt - b.createdAt)
  all.forEach((r, i) => {
    const plan = (['review', 'overturned', 'appealed', 'upheld', 'review', 'overturned', 'dropped'] as const)[i % 7]
    if (plan === 'review') return
    const sent = r.deniedAt + 6 * 3_600_000
    if (plan === 'dropped') {
      r.status = 'dropped'; r.decidedBy = 'Hannah Okafor'; r.comment = 'Below the appeal threshold; written off'
      r.history.push({ at: sent, by: 'Hannah Okafor', text: `Dropped the appeal: ${r.comment}` })
      return
    }
    r.status = 'appealed'; r.decidedBy = 'Hannah Okafor'; r.sentAt = sent; r.ref = `APL-${String(sent).slice(-7)}`
    r.history.push({ at: sent, by: 'Hannah Okafor', text: `VA-6 Sent the reappeal · ${r.ref}` })
    if (plan === 'appealed') { r.answerAt = Date.now() + 3 * 86_400_000; return }
    if (plan === 'upheld') r.letter = 'Please reconsider.' // too thin to win: the payer upholds it
    r.answerAt = Date.now() - 1000
    settle(r)
  })
  persist()
}

export function listAll(): DenialCase[] {
  seedOnce()
  sync()
  recs.forEach(settle)
  return [...recs.values()].sort((a, b) => b.createdAt - a.createdAt)
}
/** Records the signed-in person may see (their HQ or branches). */
export const list = (): DenialCase[] => listAll().filter((x) => inScope(x.mrn))
export function get(id: string): DenialCase | null {
  sync()
  const r = recs.get(id) ?? null
  if (r) settle(r)
  return r
}
export const bySource = (sourceId: string) => listAll().find((r) => r.sourceId === sourceId && r.status !== 'dropped') ?? listAll().find((r) => r.sourceId === sourceId) ?? null

/** The specialist edits the AI's draft. */
export function editLetter(id: string, letter: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review' || letter === r.letter) return
  r.letter = letter; r.edited = letter !== r.draft
  r.doctorSign = undefined // a changed letter must be signed again
  r.history.push({ at: Date.now(), by, text: 'Edited the appeal letter' })
  persist()
  logAudit({ area: 'Victor', action: 'Edited appeal letter', target: `${r.id} · ${r.patientName}`, detail: `${letter.length} characters` })
}

export function sendAppeal(id: string, comment: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review' || !r.doctorSign) return
  r.status = 'appealed'; r.sentAt = Date.now(); r.answerAt = r.sentAt + 7000; r.decidedBy = by; r.comment = comment.trim() || undefined
  r.ref = `APL-${r.id.slice(4)}${String(r.sentAt).slice(-3)}`
  r.history.push({ at: r.sentAt, by, text: `VA-6 Reappeal sent to ${r.payer} through the clearinghouse · ${r.ref}${r.comment ? ` · ${r.comment}` : ''}` })
  persist()
  logAudit({ area: 'Victor', action: 'Sent reappeal', target: `${r.id} · ${r.patientName}`, detail: `${r.ref} · ${r.payer}${r.edited ? ' · letter edited' : ' · AI draft'}${r.comment ? ` · ${r.comment}` : ''}` })
}

/** The doctor reviews the appeal letter and e-signs it; only then can the reappeal be sent. */
export function doctorSignAppeal(id: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review' || r.doctorSign) return
  r.doctorSign = { by, at: Date.now() }
  r.history.push({ at: r.doctorSign.at, by, text: 'Doctor reviewed and e-signed the appeal letter' })
  persist()
  logAudit({ area: 'Victor', action: 'Doctor e-signed appeal letter', target: `${r.id} · ${r.patientName}`, detail: `Signed by ${by}` })
}

/** Drop the appeal: nothing is sent and the flow ends. */
export function dropAppeal(id: string, comment: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review' || !comment.trim()) return
  r.status = 'dropped'; r.decidedBy = by; r.comment = comment.trim()
  r.history.push({ at: Date.now(), by, text: `Dropped the appeal: ${r.comment}` })
  persist()
  logAudit({ area: 'Victor', action: 'Dropped appeal', target: `${r.id} · ${r.patientName}`, detail: r.comment })
}

export const usdWord = usd
