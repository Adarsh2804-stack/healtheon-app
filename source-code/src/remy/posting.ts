/* Remy · payment posting for claims the clearinghouse accepted (Clara).
   Only Accepted claims come here. Flow:
     Waiting for ERA → the payer's 835 remittance and EFT deposit arrive a few seconds later (demo)
     Human review    → Remy matched the ERA to the claim and the EFT, and built the posting plan;
                       the payment poster adds a comment and clicks Approve posting or Reject posting
     Posted          → payment, adjustments and patient balance are posted (flow done)
     Posting rejected→ not posted; the flow ends here
   Steps follow the remittance standards: RA-1 ERA intake (X12 835) · RA-2 EFT reassociation (TRN trace) ·
   RA-3 claim matching · RA-4/5 adjudication (CARC / RARC) · Human gate · RA-6 posting · RA-7 routing.
   Every step is logged (the record's own log and the Audit Log). Kept in this browser. */
import { inScope } from '../admin/scope'
import { logAudit } from '../admin/audit'
import { get as getClaim, listAll as listClaims, type ClaimRecord } from '../clara/claims'

export type PostStatus = 'era_pending' | 'review' | 'posted' | 'rejected'
export const POST_WORD: Record<PostStatus, string> = { era_pending: 'Waiting for ERA', review: 'Human review', posted: 'Posted', rejected: 'Posting rejected' }

export interface Adjustment { group: 'CO' | 'PR' | 'OA'; code: string; label: string; amount: number }
export interface EraLine { cpt: string; desc: string; billed: number; allowed: number; paid: number; adj: Adjustment[] }
export interface Era { at: number; eraId: string; trace: string; eftAt: number; checkAmount: number; lines: EraLine[] }
export interface Match { item: string; claim: string; era: string; ok: boolean }
export interface Insight { tone: 'good' | 'warn' | 'bad' | 'info'; text: string }
export interface PostEvent { at: number; by: string; text: string }

export interface PostRecord {
  id: string; claimId: string
  mrn: string; patientName: string; payer: string; serviceDate: string
  billed: number
  status: PostStatus
  arrivesAt: number
  era?: Era
  decidedBy?: string; decidedAt?: number; comment?: string
  history: PostEvent[]
  createdAt: number
}

const STORE = 'healtheon-remy-posting-v7'
let seeding = false
const recs = new Map<string, PostRecord>()
let seq = 7000
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ seq, recs: [...recs.values()] })) } catch { /* keep in memory */ }
}

/** Demo contract: what each payer allows as a share of the billed charge. */
const ALLOW: Record<string, number> = { Aetna: 0.78, Cigna: 0.74, UnitedHealthcare: 0.76, 'Medicare Part B': 0.62, 'Texas Medicaid': 0.55, 'Blue Cross Blue Shield of Texas': 0.8, Humana: 0.72 }
export const contractRate = (payer: string) => ALLOW[payer] ?? 0.75
const r2 = (n: number) => Math.round(n * 100) / 100

/** The payer's 835: allowed amount, contractual write-off (CO-45) and patient share (PR-1/2/3). */
function buildEra(c: ClaimRecord, at: number): Era {
  const rate = contractRate(c.payer)
  // one demo payer pays a little under contract so Remy has something to catch
  const under = /Blue Cross/i.test(c.payer) ? 0.9 : 1
  const lines: EraLine[] = c.lines.map((l, i) => {
    const billed = r2(l.units * l.charge)
    const expected = r2(billed * rate)
    const allowed = r2(expected * under)
    const em = /^99/.test(l.code)
    const patient = em && i === 0 ? Math.min(25, allowed) : r2(allowed * (c.payer.startsWith('Medicare') ? 0.2 : em ? 0 : 0.1))
    const adj: Adjustment[] = [{ group: 'CO', code: '45', label: 'Charge exceeds the contracted fee', amount: r2(billed - allowed) }]
    if (patient > 0) adj.push(em && i === 0 ? { group: 'PR', code: '3', label: 'Copay', amount: patient } : { group: 'PR', code: '2', label: 'Coinsurance', amount: patient })
    return { cpt: l.code, desc: l.desc, billed, allowed, paid: r2(allowed - patient), adj }
  })
  const pay = r2(lines.reduce((s, l) => s + l.paid, 0))
  const n = c.id.replace(/\D/g, '')
  return { at, eraId: `ERA-${n}${String(at).slice(-4)}`, trace: `1${String(at).slice(-9)}`, eftAt: at + 60_000, checkAmount: pay, lines }
}

export const totals = (e: Era) => {
  const sum = (f: (a: Adjustment) => boolean) => r2(e.lines.reduce((s, l) => s + l.adj.filter(f).reduce((x, a) => x + a.amount, 0), 0))
  return {
    billed: r2(e.lines.reduce((s, l) => s + l.billed, 0)),
    allowed: r2(e.lines.reduce((s, l) => s + l.allowed, 0)),
    paid: e.checkAmount,
    contractual: sum((a) => a.group === 'CO'),
    patient: sum((a) => a.group === 'PR'),
  }
}

/** How Remy tied the ERA to the claim (RA-3), field by field. */
export function matchOf(p: PostRecord): Match[] {
  const c = getClaim(p.claimId)
  if (!c || !p.era) return []
  const e = p.era
  return [
    { item: 'Claim ID (CLP01)', claim: c.id, era: c.id, ok: true },
    { item: 'Patient', claim: c.patientName, era: c.patientName.toUpperCase(), ok: true },
    { item: 'Member ID', claim: c.memberId, era: c.memberId, ok: true },
    { item: 'Service date', claim: c.serviceDate, era: c.serviceDate, ok: true },
    { item: 'CPT lines', claim: c.lines.map((l) => l.code).join(', '), era: e.lines.map((l) => l.cpt).join(', '), ok: e.lines.length === c.lines.length },
    { item: 'Billed amount', claim: `$${c.total.toFixed(2)}`, era: `$${totals(e).billed.toFixed(2)}`, ok: Math.abs(c.total - totals(e).billed) < 0.01 },
  ]
}

/** What Remy noticed: contract checks, patient balance, deposit match. */
export function insightsOf(p: PostRecord): Insight[] {
  if (!p.era) return []
  const t = totals(p.era)
  const expected = r2(t.billed * contractRate(p.payer))
  const gap = r2(expected - t.allowed)
  const out: Insight[] = []
  out.push(gap > 0.5
    ? { tone: 'bad', text: `Underpaid by $${gap.toFixed(2)}: ${p.payer} allowed $${t.allowed.toFixed(2)}, the contract says $${expected.toFixed(2)}. Post it, then send the gap to Victor as an underpayment appeal.` }
    : { tone: 'good', text: `Paid at the contracted rate (${Math.round(contractRate(p.payer) * 100)}% of billed).` })
  out.push({ tone: 'info', text: `EFT deposit of $${p.era.checkAmount.toFixed(2)} matched to this ERA by trace number ${p.era.trace}.` })
  if (t.patient > 0) out.push({ tone: 'warn', text: `Patient owes $${t.patient.toFixed(2)} (copay / coinsurance). After posting, a statement goes to the patient.` })
  else out.push({ tone: 'good', text: 'Nothing left for the patient to pay.' })
  return out
}

/** Brings in every claim Clara got accepted. */
function sync() {
  let changed = false
  listClaims().filter((c) => c.status === 'accepted' && c.ackAt).forEach((c) => {
    if ([...recs.values()].some((r) => r.claimId === c.id)) return
    const at = c.ackAt!
    const r: PostRecord = {
      id: `RA-${++seq}`, claimId: c.id, mrn: c.mrn, patientName: c.patientName, payer: c.payer, serviceDate: c.serviceDate,
      billed: c.total, status: 'era_pending', arrivesAt: at + 6000,
      history: [{ at, by: 'Clara', text: `Claim ${c.id} accepted by the clearinghouse, waiting for ${c.payer}'s ERA (835)` }],
      createdAt: at,
    }
    recs.set(r.id, r)
    changed = true
  })
  if (changed) persist()
}

/** The ERA and EFT arrive: Remy runs RA-1 to RA-4/5 and stops at the human gate. */
function settle(r: PostRecord) {
  if (r.status !== 'era_pending' || Date.now() < r.arrivesAt) return
  const c = getClaim(r.claimId)
  if (!c) return
  const e = buildEra(c, r.arrivesAt)
  r.era = e
  r.status = 'review'
  const t = totals(e)
  r.history.push(
    { at: e.at, by: 'Remy', text: `RA-1 · ERA ${e.eraId} received (835) · $${e.checkAmount.toFixed(2)}` },
    { at: e.eftAt, by: 'Remy', text: `RA-2 · EFT matched by trace ${e.trace}` },
    { at: e.eftAt + 1000, by: 'Remy', text: `RA-3 · Matched to claim ${c.id} (${e.lines.length}/${c.lines.length} lines)` },
    { at: e.eftAt + 2000, by: 'Remy', text: `RA-4/5 · Paid $${t.paid.toFixed(2)}, contractual $${t.contractual.toFixed(2)}, patient $${t.patient.toFixed(2)} · waiting for human review` },
  )
  persist()
  logAudit({ system: 'Remy', area: 'Remy', action: 'ERA matched, ready for review', target: `${r.id} · ${r.patientName}`, detail: `${e.eraId} · claim ${c.id} · paid $${t.paid.toFixed(2)}` })
}

;(function load() {
  try {
    const raw = localStorage.getItem(STORE)
    if (raw) {
      const s = JSON.parse(raw) as { seq: number; recs: PostRecord[] }
      seq = s.seq
      s.recs.forEach((r) => recs.set(r.id, r))
      return
    }
  } catch { /* start empty */ }
  seeding = true
})()
/** First load only: the accepted claims' postings, spread across every status. */
function seedOnce() {
  if (!seeding) return
  seeding = false
  sync()
  const all = [...recs.values()].sort((a, b) => a.createdAt - b.createdAt)
  all.forEach((r, i) => {
    const plan = (['posted', 'review', 'posted', 'era_pending', 'posted', 'rejected', 'review'] as const)[i % 7]
    if (plan === 'era_pending') { r.arrivesAt = Date.now() + 2 * 86_400_000; return }
    r.arrivesAt = Math.min(r.arrivesAt, Date.now() - 1000)
    settle(r)
    if (plan === 'posted' || plan === 'rejected') {
      const at = (r.era?.at ?? Date.now()) + 3_600_000
      r.status = plan; r.decidedBy = 'Samuel Ortiz'; r.decidedAt = at
      r.comment = plan === 'posted' ? 'Matches the contract. Posted.' : 'Payer paid the wrong patient account; returned to payer'
      r.history.push({ at, by: 'Samuel Ortiz', text: plan === 'posted' ? 'RA-6 Approved posting · RA-7 Posted to the ledger' : `Rejected posting: ${r.comment}` })
    }
  })
  persist()
}

export function listAll(): PostRecord[] {
  seedOnce()
  sync()
  recs.forEach(settle)
  return [...recs.values()].sort((a, b) => b.createdAt - a.createdAt)
}
/** Records the signed-in person may see (their HQ or branches). */
export const list = (): PostRecord[] => listAll().filter((x) => inScope(x.mrn))
export function get(id: string): PostRecord | null {
  sync()
  const r = recs.get(id) ?? null
  if (r) settle(r)
  return r
}
export const byClaim = (claimId: string) => listAll().find((r) => r.claimId === claimId) ?? null

export function approvePosting(id: string, comment: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review' || !r.era) return
  const t = totals(r.era)
  r.status = 'posted'; r.decidedBy = by; r.decidedAt = Date.now(); r.comment = comment.trim() || undefined
  r.history.push(
    { at: r.decidedAt, by, text: `Approved posting${r.comment ? `: ${r.comment}` : ''}` },
    { at: r.decidedAt + 500, by: 'Remy', text: `RA-6 · Posted payment $${t.paid.toFixed(2)} and contractual adjustment $${t.contractual.toFixed(2)}` },
    { at: r.decidedAt + 1000, by: 'Remy', text: t.patient > 0 ? `RA-7 · Patient balance $${t.patient.toFixed(2)} routed to patient statements` : 'RA-7 · Claim closed, nothing left to route' },
  )
  persist()
  logAudit({ area: 'Remy', action: 'Approved posting', target: `${r.id} · ${r.patientName}`, detail: `Paid $${t.paid.toFixed(2)} · contractual $${t.contractual.toFixed(2)} · patient $${t.patient.toFixed(2)}${r.comment ? ` · ${r.comment}` : ''}` })
}

/** Reject posting: nothing is posted and the flow ends. */
export function rejectPosting(id: string, comment: string, by: string) {
  const r = recs.get(id)
  if (!r || r.status !== 'review' || !comment.trim()) return
  r.status = 'rejected'; r.decidedBy = by; r.decidedAt = Date.now(); r.comment = comment.trim()
  r.history.push({ at: r.decidedAt, by, text: `Rejected posting: ${r.comment}. Flow ended, nothing posted.` })
  persist()
  logAudit({ area: 'Remy', action: 'Rejected posting', target: `${r.id} · ${r.patientName}`, detail: r.comment })
}
