/* Cody · clinical coding (Medical Coder). Doctor notes arrive from the EHR (FHIR, JSON or XML) or are
   uploaded by hand. Each one starts as "Pending". The coder clicks Check, Cody reads the notes
   and assigns ICD-10-CM codes (status "Verifying" while it works), then the record becomes "Coded", or
   "Partially coded" when a procedure in the note needs prior authorization from Ari first.
   Everything runs in the browser on demo data; nothing is sent anywhere. */
import { inScope } from '../admin/scope'
import { logAudit } from '../admin/audit'
import { PATIENTS, PROVIDER_GROUPS, listAll as listAppointments, statusOf as apptStatus } from '../eva/frontdesk'
import { VISITS, type VisitRow } from '../demo/visits'

export type CodeStatus = 'procedure_pending' | 'in_progress' | 'verifying' | 'partially_coded' | 'coded' | 'failed'
/** Cody is working on the record (In progress or Verifying). */
export const isWorking = (s: CodeStatus) => s === 'in_progress' || s === 'verifying'
export type Setting = 'Outpatient' | 'Inpatient'
export type Source = 'EHR' | 'Manual upload'
export type NoteFormat = 'FHIR JSON' | 'FHIR XML' | 'Text'

export interface Dx { code: string; desc: string; kind: 'Primary' | 'Secondary'; evidence: string }
export interface Procedure { name: string; pcs?: string; authReason: string }
/** failed: why Cody could not code the notes (then codes is empty). */
export interface CodingResult { codes: Dx[]; procedures: Procedure[]; priorAuth: boolean; failed?: string }

export interface NoteRecord {
  id: string; mrn: string; patientName: string; dob: string; gender: 'M' | 'F' | 'U'
  serviceDate: string
  /** Inpatient or outpatient: unknown (null) until the coding check reads the notes. */
  setting: Setting | null; provider: string; department: string
  source: Source; system: string; format: NoteFormat; fileName?: string
  note: string; createdAt: number; addedBy: string
  startedAt: number | null; result: CodingResult | null
  /** codes the coder changed by hand, per code set; replaces Cody's suggestion for that set */
  edits?: Partial<Record<CodeSet, CodeRow[]>>
  /** Doctor review & e-signature, once applied */
  signed?: { by: string; at: number }
  /** Prior auth approved in Ari and sent back for final CPT coding */
  auth?: { ref: string; requestId: string; validTo?: string; at: number; by: string }
  /** When the final coding check started (after the prior auth came back) */
  finalAt?: number
  /** The Clara claim built from this note, once sent */
  claimId?: string
  /** The EVA visit this note belongs to */
  visitId?: string
}

export interface Stage { key: string; label: string; detail: string; state: 'done' | 'running' | 'waiting' }

export const STATUS_WORD: Record<CodeStatus, string> = {
  procedure_pending: 'Pending', in_progress: 'In progress', verifying: 'Verifying', partially_coded: 'Partially coded', coded: 'Coded', failed: 'Failed',
}

export const EHR_SYSTEMS = ['Epic', 'Cerner (Oracle Health)', 'athenahealth', 'eClinicalWorks']

// ── Cody's knowledge: phrases in a note → ICD-10-CM ─────────────

const DX: { words: string[]; code: string; desc: string }[] = [
  { words: ['hypertension', 'high blood pressure'], code: 'I10', desc: 'Essential (primary) hypertension' },
  { words: ['dizziness', 'dizzy'], code: 'R42', desc: 'Dizziness and giddiness' },
  { words: ['low back pain', 'lower back pain', 'lumbago'], code: 'M54.50', desc: 'Low back pain, unspecified' },
  { words: ['radiculopathy', 'sciatica'], code: 'M54.16', desc: 'Radiculopathy, lumbar region' },
  { words: ['cough'], code: 'R05.9', desc: 'Cough, unspecified' },
  { words: ['pneumonia'], code: 'J18.9', desc: 'Pneumonia, unspecified organism' },
  { words: ['angina', 'chest pain on exertion'], code: 'I20.9', desc: 'Angina pectoris, unspecified' },
  { words: ['chest pain'], code: 'R07.9', desc: 'Chest pain, unspecified' },
  { words: ['fever'], code: 'R50.9', desc: 'Fever, unspecified' },
  { words: ['pharyngitis', 'sore throat'], code: 'J02.9', desc: 'Acute pharyngitis, unspecified' },
  { words: ['osteoarthritis of the right knee', 'right knee osteoarthritis'], code: 'M17.11', desc: 'Unilateral primary osteoarthritis, right knee' },
  { words: ['knee pain'], code: 'M25.561', desc: 'Pain in right knee' },
  { words: ['migraine'], code: 'G43.909', desc: 'Migraine, unspecified, not intractable, without status migrainosus' },
  { words: ['blurred vision'], code: 'H53.8', desc: 'Other visual disturbances' },
  { words: ['rash', 'dermatitis'], code: 'R21', desc: 'Rash and other nonspecific skin eruption' },
  { words: ['hypothyroidism'], code: 'E03.9', desc: 'Hypothyroidism, unspecified' },
  { words: ['anxiety'], code: 'F41.9', desc: 'Anxiety disorder, unspecified' },
  { words: ['insomnia', 'trouble sleeping'], code: 'G47.00', desc: 'Insomnia, unspecified' },
  { words: ['obstructive sleep apnea', 'sleep apnea'], code: 'G47.33', desc: 'Obstructive sleep apnea (adult) (pediatric)' },
  { words: ['urinary tract infection', 'uti'], code: 'N39.0', desc: 'Urinary tract infection, site not specified' },
  { words: ['dysuria', 'burning on urination'], code: 'R30.0', desc: 'Dysuria' },
  { words: ['type 2 diabetes'], code: 'E11.9', desc: 'Type 2 diabetes mellitus without complications' },
  { words: ['prenatal', 'normal pregnancy'], code: 'Z34.82', desc: 'Encounter for supervision of other normal pregnancy, second trimester' },
  { words: ['annual physical', 'wellness exam'], code: 'Z00.00', desc: 'Encounter for general adult medical examination without abnormal findings' },
  { words: ['appendicitis'], code: 'K35.80', desc: 'Unspecified acute appendicitis' },
  { words: ['asthma'], code: 'J45.909', desc: 'Unspecified asthma, uncomplicated' },
  { words: ['coronary artery disease'], code: 'I25.10', desc: 'Atherosclerotic heart disease of native coronary artery without angina pectoris' },
]

/** Procedures in a note that the payer must authorize first (Ari's work). PCS only for inpatient procedures. */
const PROC: { words: string[]; name: string; pcs?: string; reason: string }[] = [
  { words: ['mri'], name: 'MRI, lumbar spine without contrast', reason: 'Advanced imaging needs payer approval before it is done.' },
  { words: ['ct scan', 'ct of'], name: 'CT scan', reason: 'Advanced imaging needs payer approval before it is done.' },
  { words: ['knee replacement', 'arthroplasty'], name: 'Total knee replacement, right', pcs: '0SRC0J9', reason: 'Elective inpatient surgery needs prior authorization.' },
  { words: ['appendectomy'], name: 'Laparoscopic appendectomy', pcs: '0DTJ4ZZ', reason: 'Inpatient admission needs payer notification and authorization.' },
  { words: ['sleep study', 'polysomnography'], name: 'Sleep study (polysomnography)', reason: 'Sleep studies need prior authorization.' },
  { words: ['cardiac catheterization', 'cardiac cath'], name: 'Left heart catheterization', pcs: '4A023N7', reason: 'Cardiac catheterization needs prior authorization.' },
]

function snippet(note: string, word: string) {
  const i = note.toLowerCase().indexOf(word)
  if (i < 0) return ''
  const start = Math.max(note.lastIndexOf('.', i), note.lastIndexOf('\n', i)) + 1
  const endDot = note.indexOf('.', i)
  return note.slice(start, endDot < 0 ? undefined : endDot + 1).trim()
}

/** Inpatient or outpatient is found by the check, from the notes (an admission means inpatient). */
export const settingOf = (note: string): Setting => (/\b(admitted|admission|inpatient|hospital day)\b/i.test(note) ? 'Inpatient' : 'Outpatient')

/** Cody's reading of the doctor notes: ICD-10-CM codes with the sentence that supports each one. */
export function codeNote(note: string, setting: Setting): CodingResult {
  const low = ` ${note.toLowerCase().replace(/[^a-z0-9 ]/g, ' ')} `
  const has = (w: string) => low.includes(` ${w} `) || low.includes(` ${w}`)
  const codes: Dx[] = []
  for (const d of DX) {
    const w = d.words.find(has)
    if (!w || codes.some((c) => c.code === d.code)) continue
    // a specific code wins over its vague cousin (angina over chest pain, osteoarthritis over knee pain)
    if (d.code === 'R07.9' && codes.some((c) => c.code === 'I20.9')) continue
    if (d.code === 'M25.561' && codes.some((c) => c.code === 'M17.11')) continue
    codes.push({ code: d.code, desc: d.desc, kind: codes.length === 0 ? 'Primary' : 'Secondary', evidence: snippet(note, w) || `Mentions “${w}”.` })
  }
  if (note.trim().length < 40) return { codes: [], procedures: [], priorAuth: false, failed: 'The doctor notes are too short to code.' }
  if (codes.length === 0) return { codes: [], procedures: [], priorAuth: false, failed: 'No diagnosis was found in the doctor notes, so no ICD-10-CM code could be assigned.' }
  const procedures = PROC.filter((p) => p.words.some(has)).map((p) => ({ name: p.name, pcs: setting === 'Inpatient' ? p.pcs : undefined, authReason: p.reason }))
  return { codes, procedures, priorAuth: procedures.length > 0 }
}

// ── stages while Cody works ─────────────────────────────────────

const STAGES = [
  { key: 'received', label: 'Notes received', detail: 'FHIR document read from the EHR or upload' },
  { key: 'read', label: 'Reading doctor notes', detail: 'Finding diagnoses, findings and procedures' },
  { key: 'code', label: 'Assigning ICD-10-CM', detail: 'Primary and secondary diagnosis codes' },
  { key: 'auth', label: 'Prior authorization', detail: 'Checks whether any procedure needs Ari' },
]
const STAGE_MS = 2500

/** How long the final coding check takes once the prior auth is back. */
const FINAL_MS = 5000

export function statusOf(r: NoteRecord): CodeStatus {
  if (r.startedAt === null) return 'procedure_pending'
  if (r.result && Date.now() - r.startedAt >= STAGES.length * STAGE_MS) {
    if (r.result.failed) return 'failed'
    if (!r.result.priorAuth) return 'coded'
    // prior auth came back approved and the final check ran: verifying, then coded
    if (r.auth && r.finalAt) return Date.now() - r.finalAt >= FINAL_MS ? 'coded' : 'verifying'
    return 'partially_coded'
  }
  // first half of the check: reading the notes (In progress); second half: codes and prior auth (Verifying)
  return Date.now() - r.startedAt < 2 * STAGE_MS ? 'in_progress' : 'verifying'
}

export function stagesOf(r: NoteRecord): Stage[] {
  const st = statusOf(r)
  const step = st === 'procedure_pending' ? 1 : isWorking(st) ? Math.min(STAGES.length - 1, Math.max(1, Math.floor((Date.now() - (r.startedAt ?? 0)) / STAGE_MS))) : STAGES.length
  return STAGES.map((s, i) => ({ ...s, state: i < step ? 'done' : i === step && isWorking(st) ? 'running' : 'waiting' }))
}

// ── full doctor notes ───────────────────────────────────────────

/** Section headings a doctor's note is split into. The note reader on the preview shows each as its own block. */
export const NOTE_SECTIONS = ['CHIEF COMPLAINT', 'HISTORY OF PRESENT ILLNESS', 'PAST MEDICAL HISTORY', 'MEDICATIONS AND ALLERGIES', 'REVIEW OF SYSTEMS', 'PHYSICAL EXAM', 'ASSESSMENT AND PLAN'] as const

const AP = /\b(diagnosis|assessment|plan|start|continue|add|order|ordered|recheck|refer|admitted for|schedule|follow up|labs|will)\b/i

function ageOn(dob: string, day: string) {
  const b = new Date(dob), d = new Date(day)
  let a = d.getFullYear() - b.getFullYear()
  if (d.getMonth() < b.getMonth() || (d.getMonth() === b.getMonth() && d.getDate() < b.getDate())) a--
  return a
}

/** Turns the visit's key findings into a full, sectioned doctor note (as the EHR sends it). The clinical
    sentences stay word for word, so codes and their evidence come from them; the rest is standard
    documentation that names no diagnosis. */
export function fullNote(core: string, p: { name: string; dob: string; gender: string; dept: string; provider: string; day: string }) {
  if (/^CHIEF COMPLAINT/m.test(core)) return core
  const sentences = core.split(/(?<=\.)\s+/).map((s) => s.trim()).filter(Boolean)
  const cc = sentences[0] ?? 'Scheduled visit.'
  const ap = sentences.slice(1).filter((s) => AP.test(s))
  const hpi = sentences.slice(1).filter((s) => !AP.test(s))
  const first = p.name.split(' ')[0]
  const age = p.dob ? `${ageOn(p.dob, p.day)}-year-old` : 'adult'
  const who = /^f/i.test(p.gender) ? 'female' : /^m/i.test(p.gender) ? 'male' : 'patient'
  return [
    'CHIEF COMPLAINT', cc, '',
    'HISTORY OF PRESENT ILLNESS',
    `${first} is a ${age} ${who} seen in ${p.dept} by ${p.provider}. ${[cc, ...hpi].join(' ')} Onset, duration and course were reviewed with the patient. The patient was able to give a clear history.`, '',
    'PAST MEDICAL HISTORY', 'Reviewed with the patient and unchanged since the last visit. No surgeries reported in the past year. Family and social history reviewed.', '',
    'MEDICATIONS AND ALLERGIES', 'Medication list reconciled in the chart today. No known drug allergies.', '',
    'REVIEW OF SYSTEMS', 'Constitutional: no weight change. Cardiovascular: no palpitations. Respiratory: no shortness of breath. Gastrointestinal: no nausea or vomiting. All other systems reviewed and otherwise negative.', '',
    'PHYSICAL EXAM', 'Vitals: BP 126/80, HR 78, RR 16, Temp 98.4 F, SpO2 98% on room air. General: alert and oriented, in no acute distress. Focused exam as described in the history above.', '',
    'ASSESSMENT AND PLAN', [...(ap.length ? ap : ['Assessment as documented in the history above.']), 'Plan reviewed with the patient, who agreed with it. Return sooner if things change.'].join(' '),
  ].join('\n')
}

/** The note's first clinical sentence (under the first heading), used as the visit's evidence. */
export function firstSentence(note: string) {
  const body = note.split('\n').find((l) => l.trim() && !(NOTE_SECTIONS as readonly string[]).includes(l.trim())) ?? note
  return (body.split(/(?<=\.)\s+/)[0] ?? body).trim()
}

// ── the records ─────────────────────────────────────────────────

const recs = new Map<string, NoteRecord>()
let seq = 2040

function iso(daysFromToday: number) {
  const d = new Date(Date.now() + daysFromToday * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type SeedRow = VisitRow
const SEED: SeedRow[] = VISITS

function fromPatient(pid: string) {
  const p = PATIENTS.find((x) => x.id === pid)!
  return { mrn: p.mrn, patientName: `${p.first} ${p.last}`, dob: p.dob, gender: p.gender }
}

function seed() {
  const appts = listAppointments()
  SEED.forEach(([pid, day, status, , provider, department, source, note], i) => {
    // a doctor's note exists only for a visit EVA found eligible
    const pt = fromPatient(pid)
    const visit = appts.find((a) => a.mrn === pt.mrn && a.serviceDate === iso(day) && apptStatus(a) === 'eligible')
    if (!visit) return
    const id = `CDY-${seq++}`
    note = fullNote(note, { name: pt.patientName, dob: pt.dob, gender: pt.gender, dept: department, provider, day: iso(day) })
    // arrived the evening of the visit; coded the next morning (never in the future)
    const createdAt = Math.min(Date.now() - (SEED.length - i) * 60_000, new Date(`${iso(day)}T18:00:00`).getTime() + i * 60_000)
    const codedAt = Math.min(Date.now() - 30 * 60_000, createdAt + 15 * 3_600_000)
    recs.set(id, {
      id, visitId: visit.id, ...fromPatient(pid), serviceDate: iso(day), setting: status === 'done' ? settingOf(note) : null, provider, department, source,
      system: source === 'EHR' ? EHR_SYSTEMS[i % 2] : 'Uploaded by coder', format: source === 'EHR' ? (i % 3 === 0 ? 'FHIR XML' : 'FHIR JSON') : 'FHIR JSON',
      fileName: source === 'Manual upload' ? `${fromPatient(pid).patientName.split(' ')[1].toLowerCase()}-note.json` : undefined,
      note, createdAt, addedBy: source === 'EHR' ? 'EHR integration' : 'Tomás Rivera',
      startedAt: status === 'pending' ? null : status === 'verifying' ? Date.now() - 60 * 60_000 : codedAt,
      result: status === 'pending' || status === 'verifying' ? null : codeNote(note, settingOf(note)),
    })
  })
}

const STORE = 'healtheon-cody-records-v9'
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ seq, recs: [...recs.values()], queue: queuePos })) } catch { /* keep in memory */ }
}
let queuePos = 0
;(function load() {
  try {
    const raw = localStorage.getItem(STORE)
    if (raw) {
      const s = JSON.parse(raw) as { seq: number; recs: NoteRecord[]; queue?: number }
      seq = s.seq; queuePos = s.queue ?? 0
      s.recs.forEach((r) => recs.set(r.id, r))
      return
    }
  } catch { /* fall back to the demo rows */ }
  seed()
  persist()
})()

export const listAll = () => [...recs.values()].sort((a, b) => b.createdAt - a.createdAt)
/** Records the signed-in person may see (their HQ or branches). */
export const list = (): NoteRecord[] => listAll().filter((x) => inScope(x.mrn))
export const get = (id: string) => recs.get(id) ?? null

/** Coder clicks Check: Cody reads the notes and codes them. The status shows Verifying until it is done. */
export function check(id: string) {
  const r = recs.get(id)
  if (!r || r.startedAt !== null) return
  r.startedAt = Date.now()
  r.setting = settingOf(r.note)
  r.result = codeNote(r.note, r.setting)
  persist()
  logAudit({ area: 'Cody', action: 'Ran coding check', target: `${r.id} · ${r.patientName}`,
    detail: `${r.result.codes.map((c) => c.code).join(', ')} · ${r.result.priorAuth ? 'Partially coded (prior auth needed)' : 'Coded'}` })
}

/** Clara built a claim from this note. */
export function linkClaim(id: string, claimId: string) {
  const r = recs.get(id)
  if (!r) return
  r.claimId = claimId
  persist()
}

/** Ari sends an approved prior auth back: the note is ready for final CPT coding. */
export function receiveAuth(id: string, auth: NonNullable<NoteRecord['auth']>) {
  const r = recs.get(id)
  if (!r || statusOf(r) !== 'partially_coded') return
  r.auth = auth
  persist()
}

/** Demo only: an older request that came back approved and was already final-coded. */
export function seedFinal(id: string, auth: NonNullable<NoteRecord['auth']>) {
  const r = recs.get(id)
  if (!r) return
  r.auth = auth
  r.finalAt = Date.now() - FINAL_MS - 60_000
  persist()
}

/** Waiting on a person: not checked yet, prior auth approved so the final check can run, or coded but not sent to Clara
 *  (it still needs the auditor's e-sign or the send). The dashboard's To do number and the To do list both use this. */
export function needsPerson(r: NoteRecord): boolean {
  const s = statusOf(r)
  return s === 'procedure_pending' || (s === 'partially_coded' && !!r.auth) || (s === 'coded' && !r.claimId)
}

/** Final coding check: with the prior auth on file, Cody finishes the CPT coding (Partially coded → Verifying → Coded). */
export function finalCheck(id: string) {
  const r = recs.get(id)
  if (!r || !r.auth || statusOf(r) !== 'partially_coded') return
  r.finalAt = Date.now()
  persist()
  logAudit({ area: 'Cody', action: 'Ran final coding check', target: `${r.id} · ${r.patientName}`,
    detail: `Prior auth ${r.auth.ref} on file · CPT coding finished, Partially coded → Coded` })
}

/** Check again (after a failed check, or once corrected notes are in). */
export function recheck(id: string, note?: string) {
  const r = recs.get(id)
  if (!r) return
  if (note !== undefined) r.note = note.trim()
  r.startedAt = null; r.result = null; r.setting = null; r.signed = undefined
  check(id)
}

/** Notes waiting in the EHR feed; "Pull from EHR" brings the next ones in. */
const EHR_QUEUE: SeedRow[] = [
  ['P-1004', 0, 'pending', 'Outpatient', 'Dr. Nina Brooks', 'Pediatrics', 'EHR', 'Fever and sore throat for two days. Rapid strep negative. Diagnosis: acute pharyngitis. Supportive care.'],
  ['P-1020', 0, 'pending', 'Inpatient', 'Dr. Karl Weiss', 'General surgery', 'EHR', 'Admitted with right lower quadrant pain, CT confirms acute appendicitis. Plan laparoscopic appendectomy today.'],
  ['P-1002', 0, 'pending', 'Outpatient', 'Dr. Priya Raman', 'Pulmonology', 'EHR', 'Asthma follow-up. Loud snoring and daytime sleepiness, suspect obstructive sleep apnea. Order sleep study.'],
]

export function pullFromEhr(): number {
  const batch = EHR_QUEUE.slice(queuePos % EHR_QUEUE.length, (queuePos % EHR_QUEUE.length) + 2)
  batch.forEach(([pid, , , , provider, department, , note], i) => {
    const id = `CDY-${seq++}`
    recs.set(id, {
      id, ...fromPatient(pid), serviceDate: iso(0), setting: null, provider, department, source: 'EHR',
      system: EHR_SYSTEMS[(queuePos + i) % EHR_SYSTEMS.length], format: 'FHIR JSON', note,
      createdAt: Date.now() + i, addedBy: 'EHR integration', startedAt: null, result: null,
    })
  })
  queuePos += batch.length
  persist()
  logAudit({ area: 'Cody', action: 'Pulled doctor notes from EHR', detail: `${batch.length} new note${batch.length === 1 ? '' : 's'} · status Pending` })
  return batch.length
}

/** Demo: what the doctor diagnosed when the complaint alone names nothing Cody can code. */
const DEPT_DIAGNOSIS: Record<string, string> = {
  Emergency: 'acute chest pain', Cardiology: 'essential hypertension', Orthopedics: 'low back pain', Neurology: 'migraine', Pulmonology: 'asthma',
  'OB/GYN': 'normal pregnancy', Pediatrics: 'fever', Dermatology: 'dermatitis', ENT: 'acute pharyngitis', Ophthalmology: 'blurred vision',
  Urology: 'urinary tract infection', Endocrinology: 'type 2 diabetes', Psychiatry: 'anxiety', 'Physical therapy': 'low back pain', 'Infectious disease': 'pneumonia',
}
const visitText = (dept: string, complaint: string) => {
  const text = `Patient seen in ${dept} for ${complaint || 'the scheduled visit'}. History and examination documented. Assessment and plan recorded by the treating physician.`
  return DX.some((d) => d.words.some((w) => complaint.toLowerCase().includes(w))) ? text
    : text.replace('Assessment and plan recorded', `Assessment: ${DEPT_DIAGNOSIS[dept] ?? 'essential hypertension'}. Plan recorded`)
}

/** After the visit: Cody pulls this visit's doctor notes from the EHR. Only for an eligible visit whose
    service date has come, and only once. The record starts as Pending. */
export function pullForVisit(visitId: string, by: string): NoteRecord | string {
  const v = listAppointments().find((a) => a.id === visitId)
  if (!v) return 'This visit is not in EVA any more.'
  if (apptStatus(v) !== 'eligible') return 'Only an eligible visit goes on to Cody.'
  if (v.serviceDate > new Date().toISOString().slice(0, 10)) return 'The visit has not happened yet. Cody pulls the notes after the service date.'
  const have = [...recs.values()].find((n) => n.visitId === v.id)
  if (have) return have
  const d = v.draft
  const dept = d.departments.find((x) => x.tag === 'primary')?.label ?? d.departments[0]?.label ?? 'General medicine'
  const group = PROVIDER_GROUPS.find((g) => g.npi === d.npi)?.name ?? 'Attending physician'
  const id = `CDY-${seq++}`
  const r: NoteRecord = {
    id, visitId: v.id, mrn: v.mrn, patientName: v.patientName, dob: d.dob, gender: d.gender,
    serviceDate: v.serviceDate, setting: null, provider: group, department: dept, source: 'EHR',
    system: EHR_SYSTEMS[seq % EHR_SYSTEMS.length], format: 'FHIR JSON',
    note: fullNote(visitText(dept, d.complaint),
      { name: v.patientName, dob: d.dob, gender: d.gender, dept, provider: group, day: v.serviceDate }),
    createdAt: Date.now(), addedBy: by, startedAt: null, result: null,
  }
  recs.set(id, r)
  persist()
  logAudit({ area: 'Cody', action: 'Pulled doctor notes for a visit', detail: `${id} · ${v.patientName} · from ${v.id} · status Pending` })
  return r
}

export interface Upload {
  patientId: string; serviceDate: string; provider: string; department: string
  note: string; fileName?: string; format: NoteFormat
}

/** Coder uploads doctor notes by hand. The record starts as Pending. */
export function upload(u: Upload, addedBy: string): NoteRecord {
  const id = `CDY-${seq++}`
  const r: NoteRecord = {
    id, ...fromPatient(u.patientId), serviceDate: u.serviceDate, setting: null, provider: u.provider.trim(), department: u.department,
    source: 'Manual upload', system: 'Uploaded by coder', format: u.format, fileName: u.fileName, note: u.note.trim(),
    createdAt: Date.now(), addedBy, startedAt: null, result: null,
  }
  recs.set(id, r)
  persist()
  logAudit({ area: 'Cody', action: 'Uploaded doctor notes', target: `${id} · ${r.patientName}`, detail: u.fileName ? `File ${u.fileName}` : 'Pasted notes' })
  return r
}

/** Pull readable text out of an uploaded FHIR file (JSON or XML), or use the file as plain text. */
export function readNoteFile(text: string, name: string): { note: string; format: NoteFormat } {
  const t = text.trim()
  if (name.toLowerCase().endsWith('.json') || t.startsWith('{')) {
    try {
      const j = JSON.parse(t)
      const out: string[] = []
      const walk = (v: unknown) => {
        if (!v || typeof v !== 'object') return
        for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
          if (typeof x === 'string' && (k === 'div' || k === 'text' || k === 'valueString')) out.push(x.replace(/<[^>]+>/g, ' '))
          else if (k === 'data' && typeof x === 'string') { try { out.push(atob(x)) } catch { /* not base64 */ } }
          else walk(x)
        }
      }
      walk(j)
      return { note: out.join(' ').replace(/\s+/g, ' ').trim(), format: 'FHIR JSON' }
    } catch { /* not JSON after all */ }
  }
  if (name.toLowerCase().endsWith('.xml') || t.startsWith('<')) {
    const vals = [...t.matchAll(/value="([^"]+)"/g)].map((m) => m[1])
    const body = t.replace(/<[^>]+>/g, ' ')
    return { note: [...vals.filter((v) => v.length > 20), body].join(' ').replace(/\s+/g, ' ').trim(), format: 'FHIR XML' }
  }
  return { note: t, format: 'Text' }
}

/** The document as it came in: a FHIR DocumentReference in JSON or XML. */
export function fhirSource(r: NoteRecord): string {
  const b64 = typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(r.note))) : ''
  if (r.format === 'FHIR XML') {
    return `<DocumentReference xmlns="http://hl7.org/fhir">
  <id value="${r.id.toLowerCase()}"/>
  <status value="current"/>
  <type><coding><system value="http://loinc.org"/><code value="11506-3"/><display value="Progress note"/></coding></type>
  <subject><reference value="Patient/${r.mrn}"/><display value="${r.patientName}"/></subject>
  <date value="${r.serviceDate}"/>
  <author><display value="${r.provider}"/></author>
  <context><encounter><display value="${r.department}"/></encounter></context>
  <content><attachment><contentType value="text/plain"/><data value="${b64}"/></attachment></content>
</DocumentReference>`
  }
  return JSON.stringify({
    resourceType: 'DocumentReference', id: r.id.toLowerCase(), status: 'current',
    type: { coding: [{ system: 'http://loinc.org', code: '11506-3', display: 'Progress note' }] },
    subject: { reference: `Patient/${r.mrn}`, display: r.patientName },
    date: r.serviceDate, author: [{ display: r.provider }],
    context: { encounter: [{ display: r.department }] },
    content: [{ attachment: { contentType: 'text/plain', data: b64 } }],
  }, null, 2)
}

// ── the other AI teammates this record touches ─────────────────

export interface TeammateLink { id: 'eva' | 'cody' | 'ari' | 'clara' | 'remy' | 'victor'; short: string; label: string; detail: string; to: string; tone: 'good' | 'warn' | 'bad' | 'info' }

// ── what the preview shows: ICD-10-CM, CPT and ICD-10-PCS, each with its text match ──

export interface CodeRow { code: string; desc: string; phrase: string; section: string; match: number; kind?: 'Primary' | 'Secondary'; evidence: string; manual?: boolean }
export type CodeSet = 'cm' | 'cpt' | 'pcs'
export const SET_NAME: Record<CodeSet, string> = { cm: 'ICD-10-CM', cpt: 'CPT', pcs: 'ICD-10-PCS' }
export interface MedicalCodes { cm: CodeRow[]; cpt: CodeRow[]; pcs: CodeRow[] }

/** CPT for services and procedures named in the note. The visit itself is added from the setting. */
const CPT: { words: string[]; code: string; desc: string }[] = [
  { words: ['mri'], code: '72148', desc: 'MRI, lumbar spine, without contrast' },
  { words: ['ct scan of the head', 'ct of the head'], code: '70450', desc: 'CT, head or brain, without contrast' },
  { words: ['knee replacement', 'arthroplasty'], code: '27447', desc: 'Total knee arthroplasty' },
  { words: ['appendectomy'], code: '44970', desc: 'Laparoscopic appendectomy' },
  { words: ['sleep study', 'polysomnography'], code: '95810', desc: 'Polysomnography, attended, 4 or more parameters' },
  { words: ['cardiac catheterization', 'cardiac cath'], code: '93458', desc: 'Left heart catheterization with coronary angiography' },
  { words: ['chest x-ray', 'chest x ray'], code: '71046', desc: 'Chest X-ray, 2 views' },
  { words: ['urinalysis'], code: '81003', desc: 'Urinalysis, automated, without microscopy' },
  { words: ['rapid strep'], code: '87880', desc: 'Rapid strep test (Streptococcus, group A)' },
  { words: ['tsh'], code: '84443', desc: 'Thyroid stimulating hormone (TSH)' },
  { words: ['anatomy scan'], code: '76805', desc: 'Obstetric ultrasound, after first trimester' },
  { words: ['labs ordered'], code: '36415', desc: 'Routine venipuncture (blood draw)' },
]

function sectionOf(sentence: string) {
  if (/\b(plan|order|start|continue|increase|referral|admitted for)\b/i.test(sentence)) return 'Plan'
  if (/\b(diagnosis|consistent with|likely|confirms|shows)\b/i.test(sentence)) return 'Assessment'
  if (/\b(bp|vitals|exam|positive|negative|normal)\b/i.test(sentence)) return 'Findings'
  return 'History'
}
/** How strongly the note's wording matches the code text: higher for longer, more exact phrases. */
function matchOf(phrase: string, code: string) {
  const seed = [...code].reduce((s, c) => s + c.charCodeAt(0), 0) % 7
  return Math.min(98, 72 + Math.min(phrase.length, 24) + seed - 4)
}

export function medicalCodes(r: NoteRecord): MedicalCodes {
  const low = ` ${r.note.toLowerCase().replace(/[^a-z0-9 ]/g, ' ')} `
  const has = (w: string) => low.includes(` ${w.replace(/[^a-z0-9 ]/g, ' ')} `) || low.includes(` ${w.replace(/[^a-z0-9 ]/g, ' ')}`)
  const row = (code: string, desc: string, phrase: string, kind?: CodeRow['kind']): CodeRow => {
    const ev = snippet(r.note, phrase) || phrase
    return { code, desc, phrase, section: sectionOf(ev), match: matchOf(phrase, code), kind, evidence: ev }
  }
  const cm = (r.result?.codes ?? []).map((c) => {
    const w = DX.find((d) => d.code === c.code)?.words.find(has) ?? c.desc
    return row(c.code, c.desc, w, c.kind)
  })
  const cpt: CodeRow[] = []
  const visit = r.setting === 'Inpatient'
    ? { code: '99223', desc: 'Initial hospital inpatient care, high complexity' }
    : cm.length > 1 ? { code: '99214', desc: 'Office visit, established patient, moderate complexity' } : { code: '99213', desc: 'Office visit, established patient, low complexity' }
  if (cm.length) cpt.push({ code: visit.code, desc: visit.desc, phrase: r.setting === 'Inpatient' ? 'Admitted' : 'Visit documented', section: 'Encounter', match: 90, evidence: firstSentence(r.note) })
  for (const c of CPT) { const w = c.words.find(has); if (w && !cpt.some((x) => x.code === c.code)) cpt.push(row(c.code, c.desc, w)) }
  const pcs = (r.result?.procedures ?? []).filter((p) => p.pcs).map((p) => {
    const w = PROC.find((x) => x.name === p.name)?.words.find(has) ?? p.name
    return row(p.pcs!, p.name, w)
  })
  return { cm: r.edits?.cm ?? cm, cpt: r.edits?.cpt ?? cpt, pcs: r.edits?.pcs ?? pcs }
}

/** Codes a coder can pick when editing by hand, per code set. */
/** More specific ICD-10-CM codes a coder may change to (demo list; the real catalog comes from the code set service). */
const MORE_CM: { code: string; desc: string }[] = [
  { code: 'R05.1', desc: 'Acute cough' }, { code: 'R05.2', desc: 'Subacute cough' }, { code: 'R05.3', desc: 'Chronic cough' },
  { code: 'J18.1', desc: 'Lobar pneumonia, unspecified organism' }, { code: 'J15.9', desc: 'Unspecified bacterial pneumonia' },
  { code: 'R50.81', desc: 'Fever presenting with conditions classified elsewhere' }, { code: 'H66.90', desc: 'Otitis media, unspecified, unspecified ear' },
  { code: 'H92.09', desc: 'Otalgia, unspecified ear' }, { code: 'I10', desc: 'Essential (primary) hypertension' },
  { code: 'I16.9', desc: 'Hypertensive crisis, unspecified' }, { code: 'R42', desc: 'Dizziness and giddiness' },
  { code: 'L23.9', desc: 'Allergic contact dermatitis, unspecified cause' }, { code: 'L25.9', desc: 'Unspecified contact dermatitis, unspecified cause' },
  { code: 'E11.65', desc: 'Type 2 diabetes mellitus with hyperglycemia' }, { code: 'M54.50', desc: 'Low back pain, unspecified' },
  { code: 'M17.0', desc: 'Bilateral primary osteoarthritis of knee' }, { code: 'N30.00', desc: 'Acute cystitis without hematuria' },
  { code: 'J02.0', desc: 'Streptococcal pharyngitis' }, { code: 'G43.009', desc: 'Migraine without aura, not intractable, without status migrainosus' },
  { code: 'F41.1', desc: 'Generalized anxiety disorder' }, { code: 'J45.20', desc: 'Mild intermittent asthma, uncomplicated' },
]

export function codeCatalog(set: CodeSet): { code: string; desc: string }[] {
  if (set === 'cm') {
    const seen = new Set(DX.map((d) => d.code))
    return [...DX.map(({ code, desc }) => ({ code, desc })), ...MORE_CM.filter((c) => !seen.has(c.code))]
  }
  if (set === 'cpt') return [
    { code: '99213', desc: 'Office visit, established patient, low complexity' },
    { code: '99214', desc: 'Office visit, established patient, moderate complexity' },
    { code: '99215', desc: 'Office visit, established patient, high complexity' },
    { code: '99223', desc: 'Initial hospital inpatient care, high complexity' },
    { code: '99285', desc: 'Emergency department visit, high complexity' },
    ...CPT.map(({ code, desc }) => ({ code, desc })),
  ]
  return PROC.filter((p) => p.pcs).map((p) => ({ code: p.pcs!, desc: p.name }))
}

/** The coder changes a code set by hand. The change is logged (Cody logs and the Audit Log); a signature no longer applies. */
export function saveCodes(id: string, set: CodeSet, rows: CodeRow[], before: CodeRow[]) {
  const r = recs.get(id)
  if (!r) return
  const was = new Set(before.map((c) => c.code)), now = new Set(rows.map((c) => c.code))
  const added = rows.filter((c) => !was.has(c.code)).map((c) => c.code)
  const removed = before.filter((c) => !now.has(c.code)).map((c) => c.code)
  const prim = rows.find((c) => c.kind === 'Primary')?.code, primBefore = before.find((c) => c.kind === 'Primary')?.code
  const moved = !added.length && !removed.length && rows.map((c) => c.code).join() !== before.map((c) => c.code).join()
  // one code swapped for another in the same place: say "changed A to B"
  const swapped = added.length === 1 && removed.length === 1 && before.findIndex((c) => c.code === removed[0]) === rows.findIndex((c) => c.code === added[0])
  const parts = swapped ? [`changed ${removed[0]} to ${added[0]}`, set === 'cm' && prim !== primBefore && prim && `primary is now ${prim}`].filter(Boolean) : [moved && `order is now ${rows.map((c) => c.code).join(', ')}`, added.length && `added ${added.join(', ')}`, removed.length && `removed ${removed.join(', ')}`, set === 'cm' && prim !== primBefore && prim && `primary is now ${prim}`].filter(Boolean)
  if (!parts.length) return
  r.edits = { ...r.edits, [set]: rows }
  const wasSigned = !!r.signed
  r.signed = undefined
  persist()
  logAudit({ area: 'Cody', action: 'Edited codes by hand', target: `${r.id} · ${r.patientName}`,
    detail: `${SET_NAME[set]}: ${parts.join('; ')}${wasSigned ? ' · e-signature removed, sign again' : ''}` })
}

/** Auditor review & e-signature on the coded note (the doctor signs in Ari and Victor instead). */
export function signNote(id: string, by: string) {
  const r = recs.get(id)
  if (!r || r.signed) return
  r.signed = { by, at: Date.now() }
  persist()
  logAudit({ area: 'Cody', action: 'Auditor reviewed and e-signed codes', target: `${r.id} · ${r.patientName}` })
}

/** The coder corrects the doctor notes text on the preview. Codes stay as they are; any e-signature is removed. */
export function editNote(id: string, text: string, by: string) {
  const r = recs.get(id)
  const next = text.trim()
  if (!r || !next || next === r.note) return
  r.note = next
  const wasSigned = !!r.signed
  r.signed = undefined
  persist()
  logAudit({ area: 'Cody', action: 'Edited doctor notes', target: `${r.id} · ${r.patientName}`, detail: `By ${by}${wasSigned ? ' · e-signature removed, sign again' : ''}` })
}

/** The coder corrects the visit details shown in the header. */
export function editVisit(id: string, patch: Partial<Pick<NoteRecord, 'provider' | 'department'>>, by: string) {
  const r = recs.get(id)
  if (!r) return
  const parts = (Object.keys(patch) as ('provider' | 'department')[]).filter((k) => patch[k] && patch[k] !== r[k]).map((k) => `${k} ${r[k] ?? '—'} → ${patch[k]}`)
  if (!parts.length) return
  Object.assign(r, patch)
  persist()
  logAudit({ area: 'Cody', action: 'Edited visit details', target: `${r.id} · ${r.patientName}`, detail: `${parts.join('; ')} · by ${by}` })
}
