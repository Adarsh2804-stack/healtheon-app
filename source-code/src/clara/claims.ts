/* Clara · claims built from Cody's coded notes.
   Cody sends a coded note → Clara builds the professional claim (CMS-1500 / X12 837P), matching every
   ICD-10-CM, CPT and ICD-10-PCS code to the sentence in the doctor / operative notes that supports it.
     Ready for review → the biller checks codes, evidence and the claim, then Approves or Rejects
     Approved         → Submit to clearinghouse sends the 837P
     Submitted        → the clearinghouse checks the claim (999 / 277CA) a few seconds later and answers
     Accepted         → the clearinghouse took it and forwards it to the payer
     Rejected by clearinghouse → with the reasons; the biller edits the claim and it goes back for review
     Rejected         → the biller held it, with the reason (can be edited and reviewed again)
   Clara's status is the clearinghouse's answer, word for word.
   Every step is logged (the record's own log and the Audit Log). Kept in this browser. */
import { inScope } from '../admin/scope'
import { logAudit } from '../admin/audit'
import { get as getNote, linkClaim, listAll as listNotes, medicalCodes, statusOf as noteStatus, type NoteRecord } from '../cody/coding'
import { PATIENTS, PAYERS } from '../eva/frontdesk'
import { cptInfo, listAll as listAuths } from '../ari/priorAuth'

export type ClaimStatus = 'ready' | 'approved' | 'rejected' | 'submitted' | 'accepted' | 'ch_rejected'
export const CLAIM_WORD: Record<ClaimStatus, string> = {
  ready: 'Ready for review', approved: 'Approved', rejected: 'Rejected', submitted: 'Submitted', accepted: 'Accepted', ch_rejected: 'Rejected by clearinghouse',
}
/** The clearinghouse's answer to a submitted claim. */
/** A denial code the clearinghouse sends: group (CO / PR / OA) + CARC, and a RARC remark when there is one. */
export interface DenialCode { group: 'CO' | 'PR' | 'OA'; carc: string; rarc?: string; text: string }
export interface ChResponse { decision: 'accepted' | 'rejected'; at: number; reasons: string[]; codes?: DenialCode[] }

/** A code with the words in the notes that support it. */
export interface Evidence { code: string; desc: string; quote: string; section: string; match: number }
export interface ClaimLine extends Evidence { units: number; charge: number; pointers: string[] }
export interface ClaimEvent { at: number; by: string; text: string }

export interface ClaimRecord {
  id: string
  /** Cody's coded note; empty when the biller entered the claim by hand. */
  noteId: string
  mrn: string; patientName: string; dob: string; gender: 'M' | 'F' | 'U'
  payer: string; payerId: string; memberId: string; group: string
  serviceDate: string; setting: 'Inpatient' | 'Outpatient'; pos: string; provider: string; department: string
  dx: Evidence[]; lines: ClaimLine[]; pcs: Evidence[]
  priorAuth?: string; signed: boolean
  total: number
  status: ClaimStatus
  reviewedBy?: string; reviewedAt?: number; rejectReason?: string
  submittedAt?: number; chRef?: string; ackAt?: number
  chResponse?: ChResponse; past: ChResponse[]; attempt: number
  history: ClaimEvent[]
  createdAt: number
}

export const BILLING = { name: 'Brightwater Health', npi: '1467582301', taxId: '36-4820917', address: '1200 Lakeview Dr, Austin, TX 78701' }

/** Demo fee schedule (USD per unit). */
const FEES: Record<string, number> = {
  '99213': 145, '99214': 215, '99215': 295, '99223': 410, '99285': 540,
  '36415': 18, '81003': 22, '84443': 48, '87880': 32, '71046': 96, '76805': 260,
  '70450': 1200, '72148': 1850, '95810': 2900, '93458': 9800, '27447': 32000, '44970': 14500,
}
export const fee = (cpt: string) => FEES[cpt] ?? 150
const LETTERS = 'ABCDEFGHIJKL'

const STORE = 'healtheon-clara-claims-v8'
const recs = new Map<string, ClaimRecord>()
let seq = 5000
const nextId = () => `CLM-${++seq}`
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ seq, recs: [...recs.values()] })) } catch { /* keep in memory */ }
}

const ev = (c: { code: string; desc: string; phrase: string; section: string; match: number; evidence: string; manual?: boolean }): Evidence =>
  ({ code: c.code, desc: c.desc, quote: c.manual ? '' : c.evidence || c.phrase, section: c.manual ? 'Added by the coder' : c.section, match: c.manual ? 0 : c.match })

/** Builds the claim from a coded note: codes, the supporting words, pointers and charges. */
function build(n: NoteRecord, by: string): ClaimRecord {
  const codes = medicalCodes(n)
  const p = PATIENTS.find((x) => x.mrn === n.mrn)
  const payerId = p?.card?.payerId ?? '60054'
  const dx = codes.cm.map(ev)
  const setting = n.setting ?? 'Outpatient'
  const lines: ClaimLine[] = codes.cpt.map((c) => {
    const em = /^99/.test(c.code)
    // a visit points to every diagnosis (up to 4); a procedure points to the main one
    const pointers = em ? dx.slice(0, 4).map((_, i) => LETTERS[i]) : ['A']
    return { ...ev(c), units: 1, charge: fee(c.code), pointers }
  })
  const now = Date.now()
  return {
    id: nextId(), noteId: n.id,
    mrn: n.mrn, patientName: n.patientName, dob: n.dob, gender: n.gender,
    payer: PAYERS.find((y) => y.id === payerId)?.name ?? 'Aetna', payerId, memberId: p?.card?.memberId ?? 'W000000000', group: p?.card?.group ?? '',
    serviceDate: n.serviceDate, setting, pos: setting === 'Inpatient' ? '21' : /emergency/i.test(n.department) ? '23' : '11',
    provider: n.provider, department: n.department,
    dx, lines, pcs: codes.pcs.map(ev),
    priorAuth: n.auth?.ref, signed: !!n.signed,
    total: lines.reduce((s, l) => s + l.units * l.charge, 0),
    status: 'ready', past: [], attempt: 1,
    history: [
      { at: now, by, text: `Sent from Cody (doctor notes ${n.id})` },
      { at: now + 1000, by: 'Clara', text: `Matched ${dx.length + lines.length + codes.pcs.length} codes to the notes and built the CMS-1500 / 837P` },
    ],
    createdAt: now,
  }
}

/** A procedure on this claim needs the payer's approval first. */
export const needsAuth = (c: Pick<ClaimRecord, 'noteId' | 'lines'>) => (c.noteId ? !!getNote(c.noteId)?.result?.priorAuth : c.lines.some((l) => !!cptInfo(l.code)))

/** The checks Clara runs before a person reviews the claim (CO-2 scrub). */
export function scrubOf(c: ClaimRecord): { item: string; ok: boolean; note: string }[] {
  const weak = [...c.dx, ...c.lines].filter((x) => x.quote && x.match < 60)
  return [
    c.noteId ? { item: 'Codes backed by the notes', ok: weak.length === 0, note: weak.length ? `Weak support: ${weak.map((w) => w.code).join(', ')}` : 'Every code has supporting words in the notes' } : { item: 'Codes entered by hand', ok: true, note: 'No doctor notes are attached to this claim' },
    { item: 'Diagnosis pointers', ok: c.lines.every((l) => l.pointers.length > 0), note: 'Each CPT line points to a diagnosis' },
    (() => {
      const card = PATIENTS.find((x) => x.mrn === c.mrn)?.card
      const ok = !!c.memberId && (!card || card.memberId === c.memberId)
      return { item: 'Member ID', ok, note: ok ? `${c.payer} · ${c.memberId}` : `${c.memberId || 'blank'} doesn't match the insurance card in EVA (${card?.memberId})` }
    })(),
    ...(needsAuth(c) ? [{ item: 'Prior auth number', ok: !!c.priorAuth, note: c.priorAuth ? `${c.priorAuth} (box 23)` : 'Needed for this procedure' }] : []),
    ...(c.noteId ? [{ item: 'Doctor e-signature', ok: c.signed, note: c.signed ? 'Codes signed by the doctor' : 'Not signed yet in Cody' }] : []),
  ]
}

function seed() {
  // coded notes already in Cody become claims: one waiting for review, one already submitted
  listAuths() // prior auths settle first, so final-coded notes count as coded
  const coded = listNotes().filter((n) => noteStatus(n) === 'coded') // links from an older demo store are rebuilt
  // pattern across the demo: ready, accepted, rejected by the clearinghouse, accepted, approved, rejected by the biller, accepted, ready
  const PLAN = ['ready', 'accepted', 'ch_rejected', 'accepted', 'ch_rejected', 'approved', 'rejected', 'ch_rejected', 'accepted', 'ready'] as const
  let bad = 0
  // one claim per coded visit; visits older than two weeks are mostly settled already
  const OLD = ['accepted', 'accepted', 'ch_rejected', 'accepted', 'accepted', 'accepted', 'ch_rejected'] as const
  coded.forEach((n, i) => {
    const age = (Date.now() - Date.parse(`${n.serviceDate}T12:00:00`)) / 86_400_000
    const plan: string = age > 14 ? OLD[i % OLD.length] : PLAN[i % PLAN.length]
    const c = build(n, 'Cody')
    // built the day after coding (never in the future)
    const t0 = Math.min(Date.now() - (coded.length - i) * 60_000, Date.parse(`${n.serviceDate}T18:00:00`) + 2 * 86_400_000)
    c.createdAt = t0
    c.history = c.history.map((h, k) => ({ ...h, at: t0 + k * 60_000 }))
    if (plan === 'approved' || plan === 'rejected') {
      c.status = plan; c.reviewedBy = 'Marcus Lee'; c.reviewedAt = t0 + 3_600_000
      if (plan === 'rejected') c.rejectReason = 'Units on the visit line look wrong; check with the coder'
      c.history.push({ at: c.reviewedAt, by: 'Marcus Lee', text: plan === 'approved' ? 'Approved the claim' : `Rejected: ${c.rejectReason}` })
    }
    if (plan === 'accepted' || plan === 'ch_rejected') {
      if (plan === 'ch_rejected') {
        // three kinds of mistakes the clearinghouse catches: member ID typo (CO-31), zero units (CO-16/M53), missing pointer (CO-16/M81)
        const kind = bad++ % 3
        if (kind === 0) c.memberId = c.memberId.slice(0, -2) + '00'
        else if (kind === 1 && c.lines[0]) c.lines[0] = { ...c.lines[0], units: 0 }
        else if (c.lines[0]) c.lines[0] = { ...c.lines[0], pointers: [] }
      }
      c.status = 'submitted'; c.reviewedBy = 'Marcus Lee'; c.reviewedAt = t0 + 3_600_000
      c.submittedAt = t0 + 3_700_000; c.chRef = `CH${String(t0).slice(-7)}`
      c.history.push({ at: c.reviewedAt, by: 'Marcus Lee', text: 'Approved the claim' }, { at: c.submittedAt, by: 'Marcus Lee', text: `Submitted the 837P to the clearinghouse · ${c.chRef}` })
      settle(c)
    }
    recs.set(c.id, c)
    linkClaim(n.id, c.id)
  })
}

;(function load() {
  try {
    const raw = localStorage.getItem(STORE)
    if (raw) {
      const s = JSON.parse(raw) as { seq: number; recs: ClaimRecord[] }
      seq = s.seq
      s.recs.forEach((r) => recs.set(r.id, r))
      return
    }
  } catch { /* fall back to the demo rows */ }
  seed()
  persist()
})()

/** The clearinghouse's edits on what the CMS-1500 / 837P says (demo rules). */
function chCheck(c: ClaimRecord): { reason: string; code: DenialCode }[] {
  const out: { reason: string; code: DenialCode }[] = []
  const card = PATIENTS.find((x) => x.mrn === c.mrn)?.card
  if (!c.memberId.trim() || (card && card.memberId !== c.memberId.trim()))
    out.push({ reason: `Box 1a: member ID ${c.memberId || '(blank)'} not found at ${c.payer}`, code: { group: 'CO', carc: '31', rarc: 'MA61', text: 'Patient cannot be identified as our insured' } })
  if (needsAuth(c) && !c.priorAuth)
    out.push({ reason: 'Box 23: prior authorization number missing for a procedure that needs one', code: { group: 'CO', carc: '197', text: 'Precertification / authorization absent' } })
  if (c.dx.length === 0) out.push({ reason: 'Box 21: no diagnosis code', code: { group: 'CO', carc: '16', rarc: 'M76', text: 'Claim lacks information needed for adjudication' } })
  c.lines.forEach((l, i) => {
    if (!l.pointers.length) out.push({ reason: `Line ${i + 1} (${l.code}): no diagnosis pointer in box 24E`, code: { group: 'CO', carc: '16', rarc: 'M81', text: 'Claim lacks information needed for adjudication' } })
    if (l.units < 1 || l.charge <= 0) out.push({ reason: `Line ${i + 1} (${l.code}): units and charge must be above zero`, code: { group: 'CO', carc: '16', rarc: 'M53', text: 'Claim lacks information needed for adjudication' } })
  })
  return out
}

/** The clearinghouse answers a few seconds after submitting: Accepted, or Rejected with the reasons. */
function settle(c: ClaimRecord) {
  if (c.status !== 'submitted' || !c.submittedAt || Date.now() < c.submittedAt + 4000) return
  const at = c.submittedAt + 4000
  const found = chCheck(c)
  const reasons = found.map((f) => f.reason)
  c.chResponse = { decision: reasons.length ? 'rejected' : 'accepted', at, reasons, codes: found.map((f) => f.code) }
  c.ackAt = at
  c.status = reasons.length ? 'ch_rejected' : 'accepted'
  c.history.push({ at, by: 'Clearinghouse', text: reasons.length ? `Rejected (277CA): ${found.map((f) => `${f.code.group}-${f.code.carc}${f.code.rarc ? ` / ${f.code.rarc}` : ''} ${f.reason}`).join('; ')}` : 'Accepted (999 / 277CA), forwarded to the payer' })
  persist()
  logAudit({ system: 'Clearinghouse', area: 'Clara', action: reasons.length ? 'Clearinghouse rejected claim' : 'Clearinghouse accepted claim', target: `${c.id} · ${c.patientName}`,
    detail: reasons.length ? found.map((f) => `${f.code.group}-${f.code.carc} ${f.reason}`).join('; ') : `999 / 277CA accepted · ${c.chRef}` })
}

/** Victor won the appeal: the claim counts as accepted and moves on to Remy. */
export function appealOverturned(id: string, ref: string, by: string, fix?: { memberId?: string }) {
  const c = recs.get(id)
  if (!c || c.status !== 'ch_rejected') return
  const at = Date.now()
  if (fix?.memberId && fix.memberId !== c.memberId) { c.history.push({ at, by, text: `Member ID corrected on appeal: ${c.memberId} → ${fix.memberId}` }); c.memberId = fix.memberId }
  if (c.chResponse) c.past = [...c.past, c.chResponse]
  c.chResponse = { decision: 'accepted', at, reasons: [] }
  c.status = 'accepted'; c.ackAt = at
  c.history.push({ at, by, text: `Overturned on appeal (${ref}): accepted, forwarded to the payer` })
  persist()
  logAudit({ system: 'Clearinghouse', area: 'Clara', action: 'Claim accepted on appeal', target: `${c.id} · ${c.patientName}`, detail: `Appeal ${ref}` })
}

export type ClaimEdit = Pick<ClaimRecord, 'memberId' | 'group' | 'pos' | 'priorAuth'> & { lines: Pick<ClaimLine, 'units' | 'charge' | 'pointers'>[] }
export const canEdit = (c: ClaimRecord) => c.status === 'ready' || c.status === 'rejected' || c.status === 'ch_rejected'

/** Manual edit by the biller. After a rejection the claim goes back to Ready for review. Logged with what changed. */
export function edit(id: string, e: ClaimEdit, by: string) {
  const c = recs.get(id)
  if (!c || !canEdit(c)) return
  const changes: string[] = []
  if (e.memberId.trim() !== c.memberId) { changes.push(`member ID ${c.memberId} → ${e.memberId.trim()}`); c.memberId = e.memberId.trim() }
  if (e.group.trim() !== c.group) { changes.push(`group ${c.group || '—'} → ${e.group.trim() || '—'}`); c.group = e.group.trim() }
  if (e.pos !== c.pos) { changes.push(`place of service ${c.pos} → ${e.pos}`); c.pos = e.pos }
  if ((e.priorAuth ?? '').trim() !== (c.priorAuth ?? '')) { changes.push(`prior auth ${c.priorAuth || '—'} → ${(e.priorAuth ?? '').trim() || '—'}`); c.priorAuth = (e.priorAuth ?? '').trim() || undefined }
  e.lines.forEach((l, i) => {
    const o = c.lines[i]
    if (!o) return
    if (l.units !== o.units) { changes.push(`line ${i + 1} units ${o.units} → ${l.units}`); o.units = l.units }
    if (l.charge !== o.charge) { changes.push(`line ${i + 1} charge $${o.charge} → $${l.charge}`); o.charge = l.charge }
    if (l.pointers.join('') !== o.pointers.join('')) { changes.push(`line ${i + 1} pointers ${o.pointers.join('') || '—'} → ${l.pointers.join('') || '—'}`); o.pointers = l.pointers }
  })
  if (!changes.length) return
  c.total = c.lines.reduce((s, l) => s + l.units * l.charge, 0)
  const reopened = c.status !== 'ready'
  if (reopened) {
    if (c.chResponse) c.past = [...c.past, c.chResponse]
    c.chResponse = undefined; c.status = 'ready'; c.attempt += 1
    c.submittedAt = undefined; c.ackAt = undefined; c.rejectReason = undefined
  }
  c.history.push({ at: Date.now(), by, text: `Edited: ${changes.join('; ')}${reopened ? ' · back to Ready for review' : ''}` })
  persist()
  logAudit({ area: 'Clara', action: 'Edited claim by hand', target: `${c.id} · ${c.patientName}`, detail: changes.join('; ') })
}

export function listAll(): ClaimRecord[] {
  recs.forEach(settle)
  return [...recs.values()].sort((a, b) => b.createdAt - a.createdAt)
}
/** Records the signed-in person may see (their HQ or branches). */
export const list = (): ClaimRecord[] => listAll().filter((x) => inScope(x.mrn))
export function get(id: string): ClaimRecord | null {
  const c = recs.get(id) ?? null
  if (c) settle(c)
  return c
}

/** Cody → Clara: a coded note becomes a claim. Returns the claim id. */
export function sendToClara(noteId: string, by: string): string | null {
  const n = getNote(noteId)
  if (!n || noteStatus(n) !== 'coded' || n.claimId) return n?.claimId ?? null
  const c = build(n, by)
  recs.set(c.id, c)
  linkClaim(n.id, c.id)
  persist()
  logAudit({ area: 'Cody', action: 'Sent to Clara', target: `${n.id} · ${n.patientName}`, detail: `Claim ${c.id} · ${c.dx.length} ICD-10-CM, ${c.lines.length} CPT` })
  logAudit({ area: 'Clara', action: 'Claim received from Cody', target: `${c.id} · ${c.patientName}`, detail: `From ${n.id} · ${c.lines.map((l) => l.code).join(', ')} · $${c.total.toLocaleString()}` })
  return c.id
}

export interface NewClaim {
  patientId: string; memberId: string; serviceDate: string; pos: string; provider: string; department: string; priorAuth: string
  dx: { code: string; desc: string }[]
  lines: { code: string; desc: string; units: number; charge: number; pointers: string[] }[]
}

/** A visit already on its way through Cody or Clara is not billed a second time. */
export function sameVisit(mrn: string, serviceDate: string): string | null {
  const claim = [...recs.values()].find((c) => c.mrn === mrn && c.serviceDate === serviceDate)
  if (claim) return `${claim.id} already bills this patient's visit on that date.`
  const note = listNotes().find((n) => n.mrn === mrn && n.serviceDate === serviceDate)
  return note ? `Cody already has the doctor notes for this visit (${note.id}). The claim comes from there.` : null
}

/** The biller enters a claim by hand. It starts as Ready for review, like every other claim. */
export function createClaim(f: NewClaim, by: string): ClaimRecord | null {
  const p = PATIENTS.find((x) => x.id === f.patientId)
  if (!p || !p.card || sameVisit(p.mrn, f.serviceDate) || !f.dx.length || !f.lines.length) return null
  const byHand = (x: { code: string; desc: string }): Evidence => ({ code: x.code, desc: x.desc, quote: '', section: 'Entered by hand', match: 0 })
  const now = Date.now()
  const c: ClaimRecord = {
    id: nextId(), noteId: '', mrn: p.mrn, patientName: `${p.first} ${p.last}`, dob: p.dob, gender: p.gender,
    payer: p.card.payerName, payerId: p.card.payerId, memberId: f.memberId.trim(), group: p.card.group,
    serviceDate: f.serviceDate, setting: f.pos === '21' ? 'Inpatient' : 'Outpatient', pos: f.pos, provider: f.provider, department: f.department,
    dx: f.dx.map(byHand), lines: f.lines.map((l) => ({ ...byHand(l), units: l.units, charge: l.charge, pointers: l.pointers })), pcs: [],
    priorAuth: f.priorAuth.trim() || undefined, signed: false,
    total: f.lines.reduce((s, l) => s + l.units * l.charge, 0),
    status: 'ready', past: [], attempt: 1, createdAt: now,
    history: [{ at: now, by, text: `Entered the claim by hand: ${f.dx.length} ICD-10-CM, ${f.lines.length} CPT` }],
  }
  recs.set(c.id, c)
  persist()
  logAudit({ area: 'Clara', action: 'Created claim by hand', target: `${c.id} · ${c.patientName}`, detail: `${c.lines.map((l) => l.code).join(', ')} · $${c.total.toLocaleString()} · ${c.payer}` })
  return c
}

export function approve(id: string, by: string) {
  const c = recs.get(id)
  if (!c || c.status !== 'ready') return
  c.status = 'approved'; c.reviewedBy = by; c.reviewedAt = Date.now()
  c.history.push({ at: c.reviewedAt, by, text: 'Approved the claim' })
  persist()
  logAudit({ area: 'Clara', action: 'Approved claim', target: `${c.id} · ${c.patientName}`, detail: `$${c.total.toLocaleString()} · ${c.payer}` })
}

export function reject(id: string, reason: string, by: string) {
  const c = recs.get(id)
  if (!c || c.status !== 'ready' || !reason.trim()) return
  c.status = 'rejected'; c.reviewedBy = by; c.reviewedAt = Date.now(); c.rejectReason = reason.trim()
  c.history.push({ at: c.reviewedAt, by, text: `Rejected: ${c.rejectReason}` })
  persist()
  logAudit({ area: 'Clara', action: 'Rejected claim', target: `${c.id} · ${c.patientName}`, detail: c.rejectReason })
}

export function submit(id: string, by: string) {
  const c = recs.get(id)
  if (!c || c.status !== 'approved') return
  c.status = 'submitted'; c.submittedAt = Date.now(); c.chRef = `CH${Date.now().toString(36).toUpperCase()}`
  c.history.push({ at: c.submittedAt, by, text: `Submitted the 837P to the clearinghouse · ${c.chRef}` })
  persist()
  logAudit({ area: 'Clara', action: 'Submitted claim to clearinghouse', target: `${c.id} · ${c.patientName}`, detail: `837P · ${c.payer} · ${c.chRef} · $${c.total.toLocaleString()}` })
}

// ── the X12 837P text ──
const d8 = (iso: string) => iso.replace(/-/g, '')
export function x12_837p(c: ClaimRecord): string {
  const ctl = c.id.replace(/\D/g, '').padStart(9, '0')
  const [first, ...rest] = c.patientName.split(' ')
  const last = rest.join(' ') || first
  const segs = [
    `ISA*00*          *00*          *ZZ*BRIGHTWATER    *ZZ*CLEARINGHOUSE  *${d8(c.serviceDate).slice(2)}*1200*^*00501*${ctl}*0*P*:`,
    `GS*HC*BRIGHTWATER*CLEARINGHOUSE*${d8(c.serviceDate)}*1200*${Number(ctl)}*X*005010X222A1`,
    'ST*837*0001*005010X222A1',
    `BHT*0019*00*${c.id}*${d8(c.serviceDate)}*1200*CH`,
    `NM1*85*2*${BILLING.name.toUpperCase()}*****XX*${BILLING.npi}`,
    `REF*EI*${BILLING.taxId.replace('-', '')}`,
    `SBR*P*18*${c.group}******CI`,
    `NM1*IL*1*${last.toUpperCase()}*${first.toUpperCase()}****MI*${c.memberId}`,
    `DMG*D8*${d8(c.dob)}*${c.gender}`,
    `NM1*PR*2*${c.payer.toUpperCase()}*****PI*${c.payerId}`,
    `CLM*${c.id}*${c.total.toFixed(2)}***${c.pos}:B:1*Y*A*Y*Y`,
    ...(c.priorAuth ? [`REF*G1*${c.priorAuth}`] : []),
    `HI*${c.dx.map((x, i) => `${i === 0 ? 'ABK' : 'ABF'}:${x.code.replace('.', '')}`).join('*')}`,
    `NM1*82*1*${c.provider.replace(/^Dr\.?\s*/, '').split(' ').reverse().join('*').toUpperCase()}****XX*1952318470`,
    ...c.lines.flatMap((l, i) => [
      `LX*${i + 1}`,
      `SV1*HC:${l.code}*${(l.units * l.charge).toFixed(2)}*UN*${l.units}***${l.pointers.map((p) => LETTERS.indexOf(p) + 1).join(':')}`,
      `DTP*472*D8*${d8(c.serviceDate)}`,
    ]),
  ]
  segs.push(`SE*${segs.length - 1}*0001`, `GE*1*${Number(ctl)}`, `IEA*1*${ctl}`)
  return segs.join('~\n') + '~'
}
