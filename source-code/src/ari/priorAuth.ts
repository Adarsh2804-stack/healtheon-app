/* Ari · prior authorization requests.
   Records come from Cody (a partially coded note whose procedure needs payer approval) and from Victor
   (a denial that needs an authorization on file). Flow:
     Review required  → the specialist checks the request, edits it if needed, and clicks Send
     Review requested → sent to the payer through the clearinghouse (278); waiting for the answer
     Approved         → authorization number and dates come back
     Denied           → the payer's comments come back; Reauthorize opens it again to fix and resend
   Every change is logged (the record's own log and the Audit Log). Kept in this browser. */
import { inScope } from '../admin/scope'
import { logAudit } from '../admin/audit'
import { listAll as listNotes, medicalCodes, receiveAuth, seedFinal, statusOf as noteStatus } from '../cody/coding'
import { PATIENTS, PAYERS } from '../eva/frontdesk'

export type AuthStatus = 'review_required' | 'review_requested' | 'approved' | 'denied' | 'final_coding'
export const AUTH_WORD: Record<AuthStatus, string> = {
  review_required: 'Review required', review_requested: 'Review requested', approved: 'Approved', denied: 'Denied', final_coding: 'Final coding',
}

export interface AuthResponse { decision: 'approved' | 'denied'; comments: string; ref: string; at: number; validFrom?: string; validTo?: string; units?: number
  /** the denial code that comes back in the 278 response (group + CARC, RARC remark) */
  code?: { group: 'CO' | 'PR' | 'OA'; carc: string; rarc?: string; text: string } }
/** The code used when an older stored denial has none. */
export const DEFAULT_AUTH_DENIAL = { group: 'CO' as const, carc: '50', rarc: 'M127', text: 'Not deemed a medical necessity: medical records missing' }
export interface AuthEvent { at: number; by: string; text: string }

export interface AuthRecord {
  id: string
  source: 'Cody' | 'Victor'; sourceId: string
  mrn: string; patientName: string; dob: string
  serviceDate: string; setting: 'Inpatient' | 'Outpatient'; provider: string; department: string
  payer: string; memberId: string
  cpt: string; cptDesc: string; pcs?: string
  icd: { code: string; desc: string }[]
  units: number; cost: number; urgency: 'Routine' | 'Urgent'
  /** why the procedure is needed, sent with the request */
  reason: string
  status: AuthStatus; attempt: number
  sentAt: number | null; replyAt: number | null
  response: AuthResponse | null
  /** answers to earlier attempts (a denial before a reauthorization) */
  past: AuthResponse[]
  history: AuthEvent[]
  createdAt: number
  /** The ordering doctor's e-signature; required before the request goes to the payer. */
  doctorSign?: { by: string; at: number }
}

/** Procedures that need prior authorization: CPT, typical cost and the payer's usual criteria. */
export const AUTH_CPT: { code: string; desc: string; cost: number; pcs?: string; criteria: string }[] = [
  { code: '72148', desc: 'MRI, lumbar spine, without contrast', cost: 1850, criteria: '6 weeks of conservative therapy (PT, medication) documented, or red-flag symptoms.' },
  { code: '70450', desc: 'CT, head or brain, without contrast', cost: 1200, criteria: 'New neurological symptoms or head trauma documented.' },
  { code: '27447', desc: 'Total knee arthroplasty', cost: 32000, pcs: '0SRC0J9', criteria: 'Imaging showing advanced arthritis and 3 months of failed conservative care.' },
  { code: '44970', desc: 'Laparoscopic appendectomy', cost: 14500, pcs: '0DTJ4ZZ', criteria: 'Urgent: payer notification within 24 hours of admission.' },
  { code: '95810', desc: 'Polysomnography (sleep study), attended', cost: 2900, criteria: 'Sleep apnea symptoms documented and a home test not suitable.' },
  { code: '93458', desc: 'Left heart catheterization with coronary angiography', cost: 9800, pcs: '4A023N7', criteria: 'Positive or high-risk stress test, or ongoing chest pain.' },
]
export const cptInfo = (code: string) => AUTH_CPT.find((c) => c.code === code)

const STORE = 'healtheon-ari-requests-v5'
const recs = new Map<string, AuthRecord>()
let seq = 3000
const nextId = () => `PA-${++seq}`
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ seq, recs: [...recs.values()] })) } catch { /* keep in memory */ }
}

function patientBits(mrn: string) {
  const p = PATIENTS.find((x) => x.mrn === mrn)
  const payer = PAYERS.find((y) => y.id === p?.card?.payerId)?.name ?? 'Aetna'
  return { dob: p?.dob ?? '1980-01-01', payer, memberId: p?.card?.memberId ?? 'W000000000' }
}
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** The payer's answer to a request (demo rules): thin reasons for costly procedures are denied the first time. */
function decide(r: AuthRecord, at: number): AuthResponse {
  const thin = r.reason.trim().length < 90
  if (r.cost >= 9000 && thin && r.attempt === 1) {
    return { decision: 'denied', at, ref: `DN-${r.id.slice(3)}${r.attempt}`, code: DEFAULT_AUTH_DENIAL, comments: `Not enough clinical information. ${cptInfo(r.cpt)?.criteria ?? 'Send the supporting clinical notes.'} Resubmit with the notes attached.` }
  }
  const from = r.serviceDate, to = iso(Date.parse(r.serviceDate) + 90 * 86_400_000)
  return { decision: 'approved', at, ref: `AUTH-${(r.id.slice(3) + '7731').slice(0, 8)}`, validFrom: from, validTo: to, units: r.units, comments: 'Approved as requested. Use this authorization number on the claim.' }
}

/** Looks for Cody notes that need prior auth and adds a request for each one not yet here. */
function syncFromCody() {
  let added = false
  for (const n of listNotes()) {
    if (noteStatus(n) !== 'partially_coded' || !n.result) continue
    if ([...recs.values()].some((r) => r.sourceId === n.id)) continue
    const codes = medicalCodes(n)
    const proc = codes.cpt.map((c) => cptInfo(c.code)).find(Boolean) ?? AUTH_CPT[0]
    const p = patientBits(n.mrn)
    recs.set(nextIdFor(), {
      id: `PA-${seq}`, source: 'Cody', sourceId: n.id, mrn: n.mrn, patientName: n.patientName, dob: p.dob,
      serviceDate: n.serviceDate, setting: n.setting ?? 'Outpatient', provider: n.provider, department: n.department,
      payer: p.payer, memberId: p.memberId, cpt: proc.code, cptDesc: proc.desc, pcs: proc.pcs,
      icd: codes.cm.map((c) => ({ code: c.code, desc: c.desc })), units: 1, cost: proc.cost, urgency: n.setting === 'Inpatient' && proc.code === '44970' ? 'Urgent' : 'Routine',
      reason: n.note.split('.').slice(0, 2).join('.').trim() + '.',
      status: 'review_required', attempt: 1, sentAt: null, replyAt: null, response: null, past: [],
      history: [{ at: n.startedAt ?? Date.now(), by: 'Cody', text: `Created from ${n.id}: ${n.result.procedures.map((x) => x.name).join(', ')} needs prior authorization` }],
      createdAt: (n.startedAt ?? Date.now()) + 1000,
    })
    added = true
  }
  if (added) persist()
}
function nextIdFor() { return nextId() }

/** Demo: requests come only from Cody notes that need prior auth, spread across every status. */
function seed() {
  syncFromCody()
  const all = [...recs.values()].sort((a, b) => a.createdAt - b.createdAt)
  const PLAN: AuthStatus[] = ['final_coding', 'denied', 'final_coding', 'approved', 'review_requested', 'final_coding', 'review_required']
  all.forEach((r, i) => {
    const plan = PLAN[i % PLAN.length]
    if (plan === 'review_required') return
    const sent = r.createdAt + 2 * 3_600_000
    r.sentAt = sent
    r.history.push({ at: sent, by: 'Grace Whitfield', text: 'Sent to the payer through the clearinghouse (278)' })
    if (plan === 'review_requested') { r.status = 'review_requested'; r.replyAt = Date.now() + 365 * 86_400_000; return }
    const at = sent + 20 * 3_600_000
    r.response = plan === 'denied' ? decide({ ...r, reason: '', cost: 99999, attempt: 1 }, at) : decide({ ...r, reason: 'x'.repeat(120) }, at)
    r.replyAt = at
    r.status = plan === 'denied' ? 'denied' : 'approved'
    r.history.push({ at, by: r.payer, text: plan === 'denied' ? `Denied: ${r.response.comments}` : `Approved · ${r.response.ref}` })
    if (plan === 'final_coding' && r.response) {
      r.status = 'final_coding'
      r.history.push({ at: at + 3_600_000, by: 'Grace Whitfield', text: `Sent to Cody for final CPT coding with authorization ${r.response.ref}` })
      seedFinal(r.sourceId, { ref: r.response.ref, requestId: r.id, validTo: r.response.validTo, at: at + 3_600_000, by: 'Grace Whitfield' })
    }
  })
}

;(function load() {
  try {
    const raw = localStorage.getItem(STORE)
    if (raw) {
      const s = JSON.parse(raw) as { seq: number; recs: AuthRecord[] }
      seq = s.seq
      s.recs.forEach((r) => recs.set(r.id, r))
      return
    }
  } catch { /* fall back to the demo rows */ }
  seed()
  persist()
})()

/** Applies the payer's answer once it is due (the demo clearinghouse answers a few seconds after Send). */
function settle(r: AuthRecord) {
  if (r.status !== 'review_requested' || !r.replyAt || Date.now() < r.replyAt || !r.sentAt) return
  const res = decide(r, r.replyAt)
  r.response = res
  r.status = res.decision === 'approved' ? 'approved' : 'denied'
  r.history.push({ at: res.at, by: r.payer, text: res.decision === 'approved' ? `Approved · ${res.ref}` : `Denied: ${res.comments}` })
  persist()
  logAudit({ area: 'Ari', action: res.decision === 'approved' ? 'Payer approved prior auth' : 'Payer denied prior auth', target: `${r.id} · ${r.patientName}`,
    detail: `${r.cpt} ${r.cptDesc} · ${r.payer}${res.decision === 'approved' ? ` · ${res.ref}` : ` · ${res.comments}`}` })
}

export function listAll(): AuthRecord[] {
  syncFromCody()
  recs.forEach(settle)
  return [...recs.values()].sort((a, b) => b.createdAt - a.createdAt)
}
/** Records the signed-in person may see (their HQ or branches). */
export const list = (): AuthRecord[] => listAll().filter((x) => inScope(x.mrn))
export function get(id: string): AuthRecord | null {
  syncFromCody()
  const r = recs.get(id) ?? null
  if (r) settle(r)
  return r
}
/** The request made from a given Cody note or Victor denial. */
export const bySource = (sourceId: string) => listAll().find((r) => r.sourceId === sourceId) ?? null
export const forPatient = (mrn: string) => listAll().filter((r) => r.mrn === mrn)

/** Send to the payer through the clearinghouse. */
export function send(id: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review_required' || !r.doctorSign) return
  r.status = 'review_requested'
  r.sentAt = Date.now()
  r.replyAt = Date.now() + 8000
  r.response = null
  r.history.push({ at: r.sentAt, by, text: `Sent to ${r.payer} through the clearinghouse (278)${r.attempt > 1 ? ` · attempt ${r.attempt}` : ''}` })
  persist()
  logAudit({ area: 'Ari', action: 'Sent prior auth request', target: `${r.id} · ${r.patientName}`, detail: `${r.cpt} ${r.cptDesc} · ${r.payer} · 278 to clearinghouse` })
}

/** The doctor reviews the request and e-signs it; only then can it be sent to the payer. */
export function doctorSign(id: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review_required' || r.doctorSign) return
  r.doctorSign = { by, at: Date.now() }
  r.history.push({ at: r.doctorSign.at, by, text: 'Doctor reviewed and e-signed the request' })
  persist()
  logAudit({ area: 'Ari', action: 'Doctor e-signed prior auth request', target: `${r.id} · ${r.patientName}`, detail: `${r.cpt} ${r.cptDesc} · signed by ${by}` })
}

/** Victor won the appeal: the denial is overturned and the request counts as approved. */
export function appealApproved(id: string, ref: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'denied') return
  const at = Date.now()
  if (r.response) r.past = [...r.past, r.response]
  r.response = { decision: 'approved', at, ref, validFrom: r.serviceDate, validTo: iso(Date.parse(r.serviceDate) + 90 * 86_400_000), units: r.units, comments: 'Approved on appeal. Use this authorization number on the claim.' }
  r.status = 'approved'
  r.history.push({ at, by, text: `Approved on appeal by ${r.payer} · ${ref}` })
  persist()
  logAudit({ system: 'Clearinghouse', area: 'Ari', action: 'Prior auth approved on appeal', target: `${r.id} · ${r.patientName}`, detail: ref })
}

/** Approved: hand the request back to Cody for final CPT coding. Status becomes Final coding. */
export function sendToCody(id: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'approved' || r.source !== 'Cody' || !r.response) return
  r.status = 'final_coding'
  r.history.push({ at: Date.now(), by, text: `Sent to Cody for final CPT coding with authorization ${r.response.ref}` })
  receiveAuth(r.sourceId, { ref: r.response.ref, requestId: r.id, validTo: r.response.validTo, at: Date.now(), by })
  persist()
  logAudit({ area: 'Ari', action: 'Sent to Cody for final coding', target: `${r.id} · ${r.patientName}`, detail: `${r.cpt} ${r.cptDesc} · ${r.response.ref} → Cody ${r.sourceId}` })
}

/** After a denial: open the request again so it can be fixed and sent once more. */
export function reauthorize(id: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'denied' || !r.response) return
  r.past = [...r.past, r.response]
  r.response = null
  r.status = 'review_required'
  r.attempt += 1
  r.sentAt = null; r.replyAt = null; r.doctorSign = undefined
  r.history.push({ at: Date.now(), by, text: `Reauthorization started (attempt ${r.attempt})` })
  persist()
  logAudit({ area: 'Ari', action: 'Started reauthorization', target: `${r.id} · ${r.patientName}`, detail: `Attempt ${r.attempt} after denial` })
}

export type AuthEdit = Pick<AuthRecord, 'cpt' | 'units' | 'urgency' | 'reason' | 'icd'>
/** Manual edit of the request before it is sent. Logged with what changed. */
export function edit(id: string, e: AuthEdit, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review_required') return
  const changes: string[] = []
  if (e.cpt !== r.cpt) { const c = cptInfo(e.cpt); changes.push(`CPT ${r.cpt} → ${e.cpt}`); r.cpt = e.cpt; if (c) { r.cptDesc = c.desc; r.cost = c.cost; r.pcs = c.pcs } }
  if (e.units !== r.units) { changes.push(`units ${r.units} → ${e.units}`); r.units = e.units }
  if (e.urgency !== r.urgency) { changes.push(`urgency ${r.urgency} → ${e.urgency}`); r.urgency = e.urgency }
  if (e.reason.trim() !== r.reason) { changes.push('clinical reason updated'); r.reason = e.reason.trim() }
  const was = r.icd.map((c) => c.code).join(','), now = e.icd.map((c) => c.code).join(',')
  if (was !== now) { changes.push(`diagnoses ${was || '—'} → ${now || '—'}`); r.icd = e.icd }
  if (!changes.length) return
  r.history.push({ at: Date.now(), by, text: `Edited: ${changes.join('; ')}` })
  persist()
  logAudit({ area: 'Ari', action: 'Edited request by hand', target: `${r.id} · ${r.patientName}`, detail: changes.join('; ') })
}
