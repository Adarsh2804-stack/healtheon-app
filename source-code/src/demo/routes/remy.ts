/**
 * Demo routes for Remy (835 remittance intake, posting and reconciliation):
 * /api/remy/*. 14 patients have a latest remittance batch, eight have older
 * batches in history, and one ERA is unmatched. Claim lines carry CARC group
 * adjustments (CO-45 contractual, PR-1/2/3 patient responsibility, CO denials).
 * Running a batch, approving/rejecting a posting plan, ERA scenarios and the
 * demo reset all update the in-memory batches.
 */
import { createJob, defineRoutes, reply, seeded } from '../registry'

type Rec = Record<string, unknown>

const PAYERS: [string, string][] = [
  ['60054', 'Aetna'], ['87726', 'UnitedHealthcare'], ['62308', 'Cigna'], ['00621', 'BCBS of Illinois'],
  ['61101', 'Humana'], ['00952', 'Medicare Part B'], ['47198', 'Anthem'],
]

const PATIENTS: [string, string, string][] = [
  ['Grace Harlow', 'MRN-100231', 'Type 2 diabetes with hyperglycemia'],
  ['Marcus Bell', 'MRN-100244', 'Lumbar radiculopathy'],
  ['Sofia Rivera', 'MRN-100258', 'Moderate persistent asthma'],
  ['Daniel Okafor', 'MRN-100263', 'Medial meniscus tear, right knee'],
  ['Priya Nair', 'MRN-100279', 'Hyperlipidemia'],
  ['Henry Walsh', 'MRN-100285', 'Chronic diastolic heart failure'],
  ['Amara Johnson', 'MRN-100292', 'Colon polyp'],
  ['Lucas Moreau', 'MRN-100307', 'Generalized anxiety disorder'],
  ['Evelyn Chen', 'MRN-100311', 'Primary osteoarthritis, right knee'],
  ['Tomás Alvarez', 'MRN-100326', 'Psoriatic arthritis'],
  ['Ruth Feldman', 'MRN-100334', 'Urinary tract infection'],
  ['Kwame Mensah', 'MRN-100348', 'Rotator cuff strain, right shoulder'],
  ['Olivia Brandt', 'MRN-100352', 'Essential hypertension'],
  ['Samuel Ortiz', 'MRN-100367', 'Acute bronchitis'],
]

const LINESETS: [string, number][][] = [
  [['99214', 215], ['83036', 42]],
  [['99204', 325], ['72148', 1840]],
  [['99213', 145], ['94060', 96]],
  [['29881', 4350], ['01400', 860]],
  [['99396', 285], ['80061', 58], ['85025', 24]],
  [['99215', 295], ['93306', 1420]],
  [['45380', 1650], ['88305', 270]],
  [['90837', 210]],
  [['99213', 145], ['20610', 380]],
  [['99214', 215], ['J0135', 6980]],
  [['99283', 540], ['81001', 18]],
  [['97110', 184], ['97140', 96]],
  [['99213', 145], ['93000', 62]],
  [['99212', 98], ['71046', 124]],
]

type Kind = 'clean' | 'review' | 'partial_denial' | 'eft_mismatch' | 'denied' | 'ready' | 'rejected'

interface Adj { group: string; carc: string; amount: string; reason: string }
interface ClaimLine { service_line_id: string; procedure_code: string; billed_amount: string; allowed_amount: string; paid_amount: string; adjustments: Adj[] }

interface Batch {
  batch_id: string
  remittance_id: string
  payer_id: string
  payer: string
  status: string
  eft_status: string
  patient?: [string, string, string]
  claim_id?: string
  payer_icn: string
  created_at: string
  updated_at: string
  source_kind: string
  pre_era?: boolean
  routing_outcome?: string | null
  claims: { claim_case_id: string; lines: ClaimLine[]; billed: number; allowed: number; paid: number; patient_resp: number; match: string }[]
  blocking_issues: { code: string; message: string; severity: string; resolved?: boolean; claim_case_id?: string }[]
  approval: { decision: string; approved_by: string; comment?: string | null } | null
  posting_result: { posting_batch_id: string; status: string; committed_entry_ids: string[] } | null
  events: { type: string; name: string; payload: Rec }[]
}

const m = (n: number) => n.toFixed(2)
const iso = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000).toISOString()

let batches: Batch[] = []
let seq = 0

function buildClaim(batchId: string, idx: number, lines: [string, number][], kind: Kind, rnd: () => number, payerIdx: number) {
  const allowRatio = [0.62, 0.71, 0.58, 0.66, 0.8, 0.55, 0.69][payerIdx]
  const out: ClaimLine[] = lines.map(([cpt, billed], li) => {
    const deniedLine = (kind === 'partial_denial' && li === lines.length - 1) || kind === 'denied'
    if (deniedLine) {
      const carc = kind === 'denied' ? '197' : cpt.startsWith('J') ? '16' : '97'
      return {
        service_line_id: `${idx + 1}.${li + 1}`, procedure_code: cpt, billed_amount: m(billed), allowed_amount: m(0), paid_amount: m(0),
        adjustments: [{ group: 'CO', carc, amount: m(billed), reason: carc === '197' ? 'Precertification/authorization absent' : carc === '16' ? 'Claim lacks information (NDC missing)' : 'Payment included in another service' }],
      }
    }
    const allowed = Math.round(billed * allowRatio * 100) / 100
    const resp = li === 0 ? Math.min(allowed, [30, 40, 0, 25, 50, 0, 35][payerIdx] + Math.round(rnd() * 3) * 10) : Math.round(allowed * (payerIdx === 5 ? 0.2 : 0) * 100) / 100
    const adjs: Adj[] = [{ group: 'CO', carc: '45', amount: m(billed - allowed), reason: 'Charge exceeds fee schedule/maximum allowable' }]
    if (resp > 0) adjs.push({ group: 'PR', carc: payerIdx === 5 ? '2' : li === 0 ? '3' : '1', amount: m(resp), reason: payerIdx === 5 ? 'Coinsurance amount' : li === 0 ? 'Co-payment amount' : 'Deductible amount' })
    return { service_line_id: `${idx + 1}.${li + 1}`, procedure_code: cpt, billed_amount: m(billed), allowed_amount: m(allowed), paid_amount: m(allowed - resp), adjustments: adjs }
  })
  const sum = (k: 'billed_amount' | 'allowed_amount' | 'paid_amount') => out.reduce((s, l) => s + Number(l[k]), 0)
  const billed = sum('billed_amount'), allowed = sum('allowed_amount'), paid = sum('paid_amount')
  return { claim_case_id: `CC-${batchId.slice(6)}-${idx + 1}`, lines: out, billed, allowed, paid, patient_resp: Math.round((allowed - paid) * 100) / 100, match: 'MATCHED' }
}

function makeBatch(p: number, kind: Kind, hoursAgo: number, rnd: () => number, opts: { patient?: boolean; pre?: 'submitted' | 'waiting_835' } = {}): Batch {
  seq++
  const payerIdx = (p * 3 + seq) % PAYERS.length
  const [payerId, payer] = PAYERS[payerIdx]
  const remit = `ERA-${payerId}-${String(250_400 + seq * 17)}`
  const batch_id = `batch-${remit}`
  const patient = opts.patient === false ? undefined : PATIENTS[p % PATIENTS.length]
  const nClaims = kind === 'clean' && p % 4 === 0 ? 2 : 1
  const claims = Array.from({ length: nClaims }, (_, i) => buildClaim(batch_id, i, LINESETS[(p + i * 5) % LINESETS.length], kind, rnd, payerIdx))
  if (opts.patient === false) claims[0].match = 'UNMATCHED'
  const b: Batch = {
    batch_id, remittance_id: remit, payer_id: payerId, payer,
    status: 'COMPLETED', eft_status: kind === 'eft_mismatch' ? 'MISMATCH' : payerIdx === 5 ? 'NOT_SUPPORTED' : 'VERIFIED',
    patient, claim_id: patient ? `CLM-${261040 + p * 13}` : undefined,
    payer_icn: `${payerIdx === 5 ? '22' : '1'}${String(Math.floor(rnd() * 1e12)).padStart(12, '0')}`,
    created_at: iso(hoursAgo + 2), updated_at: iso(hoursAgo), source_kind: 'era_835',
    claims, blocking_issues: [], approval: null, posting_result: null, events: [],
  }
  const total = claims.reduce((s, c) => s + c.paid, 0)
  b.events.push(
    { type: 'agent', name: 'RA-1 ERA received', payload: { remittance_id: remit, payer: payer, amount: m(total), trn: `TRN*1*${remit.slice(-6)}` } },
    { type: 'agent', name: 'RA-2 EFT reassociation', payload: { eft_status: b.eft_status } },
  )
  if (opts.pre) {
    b.pre_era = true
    b.status = opts.pre
    b.source_kind = 'pre_era'
    b.events = [{ type: 'agent', name: 'Clara submitted claim', payload: { claim_id: b.claim_id } }]
    return b
  }
  switch (kind) {
    case 'eft_mismatch':
      b.status = 'BLOCKED'
      b.blocking_issues.push({ code: 'EFT_AMOUNT_MISMATCH', message: `835 BPR total $${m(total)} does not match EFT deposit $${m(total - 42.5)} (difference $42.50).`, severity: 'BLOCKING' })
      break
    case 'denied':
      b.status = 'BLOCKED'
      b.routing_outcome = 'rejected'
      b.blocking_issues.push({ code: 'PAYER_DENIED', message: 'All service lines denied (CARC 197 — precertification absent). Routed to Victor for appeal.', severity: 'BLOCKING', claim_case_id: claims[0].claim_case_id })
      b.events.push({ type: 'route', name: 'RA-7 routed denial to Victor', payload: { target: 'victor', carc: '197' } })
      break
    case 'ready':
      b.status = 'READY'
      break
    case 'review':
    case 'partial_denial':
      b.status = 'HUMAN_REVIEW'
      if (kind === 'partial_denial') b.blocking_issues.push({ code: 'LINE_DENIAL', message: 'One service line denied — will be routed to Victor after posting.', severity: 'WARNING', claim_case_id: claims[0].claim_case_id })
      b.events.push({ type: 'agent', name: 'RA-3 claim matching', payload: { matched: claims.length } }, { type: 'agent', name: 'RA-4/5 adjudication analysis', payload: { variance: kind === 'partial_denial' ? 'line_denial' : 'none' } })
      break
    case 'rejected':
      b.status = 'REJECTED'
      b.approval = { decision: 'REJECT', approved_by: 'Demo Payment Posting Specialist', comment: 'Allowed amounts disagree with contract — escalated to payer relations.' }
      break
    default:
      b.status = 'COMPLETED'
      b.approval = { decision: 'APPROVE', approved_by: 'Demo Payment Posting Specialist', comment: null }
      b.posting_result = { posting_batch_id: `post-${batch_id}`, status: 'COMMITTED', committed_entry_ids: entries(b).map((e) => e.entry_id) }
      b.events.push({ type: 'agent', name: 'RA-6 posted to ledger', payload: { entries: b.posting_result.committed_entry_ids.length } })
  }
  if (b.claims.some((c) => c.match === 'UNMATCHED')) {
    b.status = 'BLOCKED'
    b.blocking_issues.push({ code: 'CLAIM_UNMATCHED', message: 'No submitted claim matches payer ICN / patient control number on this ERA.', severity: 'BLOCKING' })
  }
  return b
}

function entries(b: Batch) {
  const out: { entry_id: string; entry_type: string; amount: string; reason?: string | null }[] = []
  b.claims.forEach((c, i) => {
    const denied = c.lines.reduce((s, l) => s + (Number(l.allowed_amount) === 0 ? Number(l.billed_amount) : 0), 0)
    out.push({ entry_id: `${b.batch_id}-E${i}1`, entry_type: 'PAYMENT', amount: m(c.paid), reason: `Payer payment ${c.claim_case_id}` })
    out.push({ entry_id: `${b.batch_id}-E${i}2`, entry_type: 'CONTRACTUAL_ADJUSTMENT', amount: m(c.billed - c.allowed - denied), reason: 'CO-45' })
    if (c.patient_resp > 0) out.push({ entry_id: `${b.batch_id}-E${i}3`, entry_type: 'PATIENT_RESPONSIBILITY_TRANSFER', amount: m(c.patient_resp), reason: 'PR-1/2/3' })
    if (denied > 0) out.push({ entry_id: `${b.batch_id}-E${i}4`, entry_type: 'DENIAL_HOLD', amount: m(denied), reason: 'Denied line held for Victor' })
  })
  return out
}

function seed() {
  const rnd = seeded(8093)
  seq = 0
  const kinds: Kind[] = ['review', 'clean', 'partial_denial', 'eft_mismatch', 'clean', 'review', 'denied', 'ready', 'clean', 'review', 'rejected', 'clean', 'partial_denial', 'clean']
  const list: Batch[] = []
  // Older history first (8 patients have an earlier, completed remittance).
  for (let p = 0; p < 8; p++) list.push(makeBatch(p * 2 % 14, 'clean', 24 * (12 + p * 3), rnd))
  kinds.forEach((k, p) => {
    if (p === 4) list.push(makeBatch(p, 'clean', 1, rnd, { pre: 'submitted' }))
    else if (p === 11) list.push(makeBatch(p, 'clean', 3, rnd, { pre: 'waiting_835' }))
    else list.push(makeBatch(p, k, 2 + p * 5.5, rnd))
  })
  list.push(makeBatch(3, 'clean', 30, rnd, { patient: false }))
  batches = list
}
seed()

function queueItem(b: Batch) {
  const paid = b.claims.reduce((s, c) => s + c.paid, 0)
  const billed = b.claims.reduce((s, c) => s + c.billed, 0)
  return {
    batch_id: b.batch_id, remittance_id: b.remittance_id, payer_id: b.payer_id, status: b.status,
    amount: m(b.pre_era ? 0 : paid), claim_count: b.claims.length, eft_status: b.eft_status,
    blocking_issue_count: b.blocking_issues.filter((i) => !i.resolved && i.severity === 'BLOCKING').length,
    approval_status: b.approval?.decision ?? null,
    patient_display_name: b.patient?.[0], source_patient_id: b.patient?.[1], patient_mrn: b.patient?.[1],
    patient_slug: b.patient?.[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-'),
    claim_id: b.claim_id, payer_display_name: b.payer, primary_diagnosis: b.patient?.[2],
    created_at: b.created_at, updated_at: b.updated_at, source_kind: b.source_kind,
    match_status: b.claims[0].match, payer_icn: b.payer_icn, billed_amount: m(billed),
    routing_outcome: b.routing_outcome ?? null, pre_era: b.pre_era ?? false,
  }
}

function batchDetail(b: Batch) {
  const showPlan = !['READY', 'RECEIVED', 'RUNNING'].includes(b.status) && !b.pre_era
  const plan = entries(b)
  const denied = b.claims.flatMap((c) => c.lines.filter((l) => Number(l.allowed_amount) === 0).map((l) => ({ c, l })))
  return {
    ...queueItem(b),
    blocking_issues: b.blocking_issues,
    posting_plan: showPlan ? {
      posting_plan_id: `plan-${b.batch_id.slice(6)}`,
      ready_for_approval: b.status === 'HUMAN_REVIEW',
      blocking_issue_codes: b.blocking_issues.filter((i) => i.severity === 'BLOCKING').map((i) => i.code),
      total_entries_amount: m(plan.reduce((s, e) => s + Number(e.amount), 0)),
      entries: plan,
    } : null,
    approval: b.approval,
    posting_result: b.posting_result,
    routes: ['COMPLETED', 'ROUTED'].includes(b.status) || b.routing_outcome
      ? [
          ...b.claims.filter((c) => c.patient_resp > 0).map((c, i) => ({ route_id: `${b.batch_id}-R${i}`, target: 'Patient statement', status: 'QUEUED', amount: m(c.patient_resp), message: 'PR balance billed to patient' })),
          ...denied.map(({ l }, i) => ({ route_id: `${b.batch_id}-D${i}`, target: 'Victor (denials)', status: 'SENT', amount: l.billed_amount, message: `CARC ${l.adjustments[0].carc}` })),
        ]
      : [],
    claim_case_ids: b.claims.map((c) => c.claim_case_id),
    events: b.events,
    display_label: b.patient ? undefined : `Unmatched ERA · ICN ${b.payer_icn}`,
  }
}

function claimDetail(b: Batch, c: Batch['claims'][number]) {
  const deniedLines = c.lines.filter((l) => Number(l.allowed_amount) === 0)
  const expected = c.lines.reduce((s, l) => s + Number(l.billed_amount) * 0.66, 0)
  return {
    claim_case_id: c.claim_case_id, batch_id: b.batch_id, match_status: c.match,
    issues: [
      ...deniedLines.map((l) => ({ code: `CARC_${l.adjustments[0].carc}`, message: `Line ${l.service_line_id} (${l.procedure_code}) denied — ${l.adjustments[0].reason}`, severity: 'WARNING' })),
      ...(c.match === 'UNMATCHED' ? [{ code: 'CLAIM_UNMATCHED', message: 'No Clara claim matches this payer ICN.', severity: 'BLOCKING' }] : []),
    ],
    submitted_claim: c.match === 'UNMATCHED' ? null : {
      claim_id: b.claim_id, billed_amount: m(c.billed), claim_frequency: '1', place_of_service: '11',
      service_lines: c.lines.map((l) => ({ service_line_id: l.service_line_id, procedure_code: l.procedure_code, billed_amount: l.billed_amount })),
    },
    payer_adjudication: {
      payer_control_number: b.payer_icn, claim_status_code: deniedLines.length === c.lines.length ? '4' : '1',
      billed_amount: m(c.billed), allowed_amount: m(c.allowed), paid_amount: m(c.paid), patient_responsibility: m(c.patient_resp),
      service_lines: c.lines,
    },
    interpreted_adjudication: {
      outcome: deniedLines.length === c.lines.length ? 'DENIED' : deniedLines.length ? 'PARTIALLY_PAID' : 'PAID_AS_EXPECTED',
      contractual_adjustment: m(c.billed - c.allowed - deniedLines.reduce((s, l) => s + Number(l.billed_amount), 0)),
      denied_amount: m(deniedLines.reduce((s, l) => s + Number(l.billed_amount), 0)),
    },
    expected_reimbursement: c.match === 'UNMATCHED' ? null : { allowed_amount: m(expected), fee_schedule: b.payer_id === '00952' ? 'Medicare PFS 2026 (locality 16)' : `${b.payer} 2026 commercial`, method: 'contract_rate' },
    variance: c.match === 'UNMATCHED' ? null : { allowed_variance: m(c.allowed - expected), within_tolerance: String(Math.abs(c.allowed - expected) < expected * 0.08 || deniedLines.length > 0 ? deniedLines.length === 0 : false) },
    proposed_entries: entries({ ...b, claims: [c] }).map(({ entry_type, amount, reason }) => ({ entry_type, amount, reason })),
    route_recommendations: [
      ...(c.patient_resp > 0 ? [{ target: 'patient_statement', reason: `Bill patient $${m(c.patient_resp)} (copay/deductible)` }] : []),
      ...(deniedLines.length ? [{ target: 'victor', reason: `${deniedLines.length} denied line${deniedLines.length > 1 ? 's' : ''} — appeal or correct` }] : []),
    ],
    patient_display_name: b.patient?.[0], source_patient_id: b.patient?.[1], patient_mrn: b.patient?.[1],
    patient_slug: b.patient?.[0].toLowerCase().replace(/\s+/g, '-'),
    encounter_id: b.patient ? `ENC-${b.claim_id?.slice(-6)}` : undefined,
    claim_id: b.claim_id, payer_display_name: b.payer,
    claim_context: c.match === 'UNMATCHED' ? undefined : {
      cosmo_claim_id: b.claim_id, clearinghouse_claim_id: `CH${b.claim_id?.slice(-6)}`, claim_type: 'professional',
      submission_state: 'submitted', x12_control_number: b.claim_id?.replace(/\D/g, '').padStart(9, '0'), payer_icn: b.payer_icn,
      billed_amount: m(c.billed), service_line_count: c.lines.length,
    },
    eligibility_context: c.match === 'UNMATCHED' ? undefined : {
      eva_appointment_id: `APT-${b.claim_id?.slice(-6)}`, coverage_status: 'Active', plan_name: `${b.payer} ${b.payer_id === '00952' ? 'Original Medicare' : 'Choice PPO'}`,
      network_status: 'In network', copay: b.payer_id === '00952' ? null : '30.00', deductible_remaining: '450.00',
      coinsurance: b.payer_id === '00952' ? '20' : '10', oop_remaining: '2,150.00', pa_required: deniedLines.some((l) => l.adjustments[0].carc === '197'),
      verification_status: 'VERIFIED', updated_at: b.created_at.slice(0, 10), eva_comparison_status: deniedLines.length ? 'MISMATCH' : 'MATCH',
    },
    match_evidence: c.match === 'UNMATCHED' ? [] : [{ method: 'payer_icn + patient_control_number', details: { patient_control_number: b.claim_id, payer_icn: b.payer_icn, score: 1 } }],
    line_match_evidence: c.match === 'UNMATCHED' ? [] : c.lines.map((l) => ({ era_line_id: l.service_line_id, clara_service_line_id: l.service_line_id, method: 'procedure_code + billed_amount', confidence: 0.99 })),
  }
}

const findBatch = (id: string) => batches.find((b) => b.batch_id === id)
const touch = (b: Batch) => { b.updated_at = new Date().toISOString() }

defineRoutes([
  { method: 'get', path: '/api/remy/remittances', handle: () => batches.map(queueItem) },
  { method: 'get', path: '/api/remy/remittances/:id', handle: ({ params }) => { const b = findBatch(params.id); return b ? batchDetail(b) : reply(404, { detail: 'Remittance batch not found' }) } },
  {
    method: 'get', path: '/api/remy/claims/:id',
    handle: ({ params }) => {
      for (const b of batches) {
        const c = b.claims.find((x) => x.claim_case_id === params.id)
        if (c) return claimDetail(b, c)
      }
      return reply(404, { detail: 'Claim case not found' })
    },
  },
  {
    method: 'post', path: '/api/remy/remittances/:id/run',
    handle: ({ params }) => {
      const b = findBatch(params.id)
      if (!b) return reply(404, { detail: 'Remittance batch not found' })
      if (['READY', 'RECEIVED', 'VALIDATED', 'FAILED'].includes(b.status)) {
        b.status = 'RUNNING'
        touch(b)
      }
      return createJob('remy_run', () => {
        if (b.status === 'RUNNING') {
          b.status = 'HUMAN_REVIEW'
          b.events.push({ type: 'agent', name: 'RA-3 claim matching', payload: { matched: b.claims.length } }, { type: 'agent', name: 'RA-4/5 adjudication analysis', payload: { variance: 'none' } })
          touch(b)
        }
        return { batch_id: b.batch_id }
      }, 2200)
    },
  },
  {
    method: 'post', path: '/api/remy/remittances/:id/decision',
    handle: ({ params, body }) => {
      const b = findBatch(params.id)
      if (!b) return reply(404, { detail: 'Remittance batch not found' })
      if (b.status !== 'HUMAN_REVIEW') return reply(409, { detail: `Batch is ${b.status}, not awaiting review.` })
      const approve = body?.decision === 'APPROVE'
      b.approval = { decision: approve ? 'APPROVE' : 'REJECT', approved_by: String(body?.approved_by ?? 'Demo Payment Posting Specialist'), comment: body?.comment ?? null }
      return createJob('remy_decision', () => {
        if (approve) {
          b.status = 'COMPLETED'
          b.posting_result = { posting_batch_id: `post-${b.batch_id}`, status: 'COMMITTED', committed_entry_ids: entries(b).map((e) => e.entry_id) }
          b.blocking_issues = b.blocking_issues.map((i) => ({ ...i, resolved: true }))
          b.events.push({ type: 'human', name: 'Human gate approved', payload: { approved_by: b.approval?.approved_by } }, { type: 'agent', name: 'RA-6 posted to ledger', payload: { entries: b.posting_result.committed_entry_ids.length } }, { type: 'agent', name: 'RA-7 routing complete', payload: {} })
        } else {
          b.status = 'REJECTED'
          b.events.push({ type: 'human', name: 'Human gate rejected', payload: { approved_by: b.approval?.approved_by, comment: b.approval?.comment } })
        }
        touch(b)
        return { batch_id: b.batch_id }
      }, 1600)
    },
  },
  {
    method: 'post', path: '/api/remy/webhooks/era',
    handle: ({ body }) => {
      const scenario = String(body?.scenario ?? 'clean_full_payment')
      const kind: Kind = scenario === 'blocked_eft_mismatch' ? 'eft_mismatch' : 'review'
      const b = makeBatch(Math.floor(Math.random() * 14), kind, 0, seeded(Date.now() % 100000))
      batches.push(b)
      return createJob('remy_era', { batch_id: b.batch_id }, 1500)
    },
  },
  {
    method: 'post', path: '/api/remy/demo/reset',
    handle: () => {
      seed()
      const first = batches.find((b) => b.status === 'HUMAN_REVIEW')!
      return createJob('remy_reset', { batch_id: first.batch_id }, 1200)
    },
  },
])
