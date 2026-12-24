/**
 * Demo demo data — Ari (prior authorization).
 * Covers src/api/ari.ts: analytics, queue, cases, case detail, run, GO/NO-GO decision,
 * payer re-check, demo reset and Victor re-auth escalations. State lives in memory,
 * so decisions show up across the dashboard, queue, history and case detail.
 */
import { createJob, daysAgo, defineRoutes, reply, seeded } from '../registry'

type Status = 'awaiting' | 'submitted' | 'approved' | 'denied' | 'escalated' | 'aborted' | 'not_required'
type Routing = 'AUTOPILOT' | 'COPILOT' | 'ESCALATE'

interface Procedure {
  cpt: string
  desc: string
  icd: string[]
  policy: string
  criteria: { id: string; label: string; criticality: 'Blocking' | 'Required' | 'Supporting'; evidence: string }[]
  docs: { section: string; doc: string }[]
}

interface AriEvent { event: string; agent: string; created_at: string; payload?: unknown }

interface AriCase {
  patient_id: string
  patient_label: string
  status: Status
  score: number
  payer: string
  plan: string
  proc: Procedure
  thread_id: string
  outcome: 'approved' | 'denied'
  denial_reason: string
  missingDocs: number
  stages: Record<string, Record<string, unknown>>
  events: AriEvent[]
  polls: number
  baseMin: number
  created_at: string
  queued_at: string
}

const PROCEDURES: Procedure[] = [
  {
    cpt: '72148', desc: 'MRI lumbar spine w/o contrast', icd: ['M54.16', 'M51.26'], policy: 'RAD-112',
    criteria: [
      { id: 'C1', label: '6+ weeks of conservative therapy', criticality: 'Blocking', evidence: 'PT notes 8 weeks, NSAIDs since March' },
      { id: 'C2', label: 'Radicular symptoms documented', criticality: 'Required', evidence: 'Positive straight-leg raise, L5 dermatomal pain' },
      { id: 'C3', label: 'No imaging in last 12 months', criticality: 'Required', evidence: 'No prior lumbar imaging on file' },
      { id: 'C4', label: 'Red-flag screen completed', criticality: 'Supporting', evidence: 'No bowel/bladder change, no fever' },
    ],
    docs: [{ section: '2.1', doc: 'Physical therapy progress notes' }, { section: '2.3', doc: 'Neurologic exam' }, { section: '3.1', doc: 'Medication history' }],
  },
  {
    cpt: '27447', desc: 'Total knee arthroplasty', icd: ['M17.11'], policy: 'ORT-204',
    criteria: [
      { id: 'C1', label: 'Radiographic Kellgren-Lawrence grade ≥3', criticality: 'Blocking', evidence: 'X-ray 04/2026: KL grade 4, bone-on-bone medial' },
      { id: 'C2', label: 'Failed 3+ months non-operative care', criticality: 'Blocking', evidence: 'Injections ×2, PT 12 weeks' },
      { id: 'C3', label: 'Functional limitation documented', criticality: 'Required', evidence: 'KOOS score 38, walks < 1 block' },
      { id: 'C4', label: 'BMI < 40', criticality: 'Supporting', evidence: 'BMI 31.2' },
    ],
    docs: [{ section: '1.2', doc: 'Weight-bearing knee radiographs' }, { section: '2.1', doc: 'Injection records' }, { section: '2.4', doc: 'Functional score (KOOS)' }],
  },
  {
    cpt: '70553', desc: 'MRI brain w/ and w/o contrast', icd: ['G43.909', 'R51.9'], policy: 'RAD-087',
    criteria: [
      { id: 'C1', label: 'New or changed neurologic deficit', criticality: 'Blocking', evidence: 'New visual aura with left hand paresthesia' },
      { id: 'C2', label: 'Headache pattern change documented', criticality: 'Required', evidence: 'Frequency up from 2 to 9 per month' },
      { id: 'C3', label: 'Renal function for contrast', criticality: 'Supporting', evidence: 'eGFR 88 (05/2026)' },
    ],
    docs: [{ section: '1.1', doc: 'Neurology consult note' }, { section: '3.2', doc: 'Recent BMP / eGFR' }],
  },
  {
    cpt: '93306', desc: 'Echocardiogram, complete w/ Doppler', icd: ['I50.22', 'R06.02'], policy: 'CAR-031',
    criteria: [
      { id: 'C1', label: 'Symptoms suggestive of heart failure', criticality: 'Blocking', evidence: 'Dyspnea on exertion, bilateral edema' },
      { id: 'C2', label: 'No echo in prior 12 months', criticality: 'Required', evidence: 'Last echo 2024-09' },
      { id: 'C3', label: 'BNP / NT-proBNP elevated', criticality: 'Supporting', evidence: 'NT-proBNP 1,240 pg/mL' },
    ],
    docs: [{ section: '1.1', doc: 'Cardiology office note' }, { section: '2.2', doc: 'NT-proBNP result' }],
  },
  {
    cpt: '29881', desc: 'Knee arthroscopy w/ meniscectomy', icd: ['S83.241A'], policy: 'ORT-118',
    criteria: [
      { id: 'C1', label: 'MRI-confirmed meniscal tear', criticality: 'Blocking', evidence: 'MRI: complex tear posterior horn medial meniscus' },
      { id: 'C2', label: 'Mechanical symptoms present', criticality: 'Required', evidence: 'Locking and catching reported' },
      { id: 'C3', label: 'Failed 6 weeks of PT', criticality: 'Required', evidence: 'PT 4 weeks only' },
    ],
    docs: [{ section: '1.3', doc: 'Knee MRI report' }, { section: '2.1', doc: 'PT discharge summary' }],
  },
  {
    cpt: '43239', desc: 'Upper GI endoscopy w/ biopsy', icd: ['K21.9', 'R13.10'], policy: 'GI-052',
    criteria: [
      { id: 'C1', label: 'Alarm symptom present (dysphagia, weight loss)', criticality: 'Blocking', evidence: 'Progressive dysphagia to solids, 6 lb loss' },
      { id: 'C2', label: 'Failed 8 weeks PPI therapy', criticality: 'Required', evidence: 'Omeprazole 40 mg BID × 10 weeks' },
      { id: 'C3', label: 'H. pylori status known', criticality: 'Supporting', evidence: 'Stool antigen negative' },
    ],
    docs: [{ section: '1.1', doc: 'GI consult note' }, { section: '2.2', doc: 'Medication reconciliation' }],
  },
  {
    cpt: 'J0897', desc: 'Denosumab injection, 1 mg', icd: ['M81.0'], policy: 'PHA-310',
    criteria: [
      { id: 'C1', label: 'T-score ≤ −2.5 or fragility fracture', criticality: 'Blocking', evidence: 'DXA T-score −2.9 femoral neck' },
      { id: 'C2', label: 'Bisphosphonate failure or intolerance', criticality: 'Required', evidence: 'Alendronate stopped for GI intolerance' },
      { id: 'C3', label: 'Calcium and vitamin D adequate', criticality: 'Supporting', evidence: '25-OH vitamin D 34 ng/mL' },
    ],
    docs: [{ section: '1.2', doc: 'DXA scan report' }, { section: '2.1', doc: 'Prior therapy history' }],
  },
  {
    cpt: '64483', desc: 'Transforaminal epidural steroid injection, lumbar', icd: ['M54.17'], policy: 'PAIN-021',
    criteria: [
      { id: 'C1', label: 'Radicular pain ≥ 4 weeks', criticality: 'Blocking', evidence: 'Left leg pain since 7 weeks' },
      { id: 'C2', label: 'Imaging concordant with symptoms', criticality: 'Required', evidence: 'MRI L4-5 foraminal stenosis, left' },
      { id: 'C3', label: 'No more than 4 injections in 12 months', criticality: 'Required', evidence: '1 prior injection (02/2026)' },
    ],
    docs: [{ section: '1.1', doc: 'Pain management note' }, { section: '1.3', doc: 'Lumbar MRI report' }],
  },
]

const NAMES = [
  'Maria Gonzalez', 'James Whitfield', 'Aisha Rahman', 'Robert Chen', 'Linda Okafor', 'Daniel Novak',
  'Priya Shah', 'Thomas Reilly', 'Grace Kim', 'Marcus Bell', 'Elena Petrova', 'Samuel Ortiz',
  'Hannah Weiss', 'Victor Alvarez', 'Nora Lindqvist', 'Kevin Brooks', 'Fatima Haddad', 'Owen Murphy',
  'Sofia Rossi', 'Andre Thompson',
]
const PAYERS: [string, string][] = [
  ['Aetna', 'Choice POS II'], ['UnitedHealthcare', 'Choice Plus PPO'], ['Cigna', 'Open Access Plus'],
  ['Humana', 'Medicare Advantage HMO'], ['Blue Cross Blue Shield', 'Blue Options PPO'], ['Kaiser Permanente', 'Gold 80 HMO'],
]
const DENIALS = [
  'Conservative therapy duration not met per policy',
  'Medical necessity not established — imaging not concordant',
  'Missing functional assessment in submitted records',
  'Service not covered under current plan tier',
]
// Status mix for the 20 seeded cases (awaiting decision, approved, denied, submitted, needs info).
const STATUS_PLAN: Status[] = [
  'awaiting', 'approved', 'awaiting', 'denied', 'submitted', 'approved', 'awaiting', 'escalated',
  'approved', 'awaiting', 'denied', 'submitted', 'approved', 'awaiting', 'escalated', 'approved',
  'not_required', 'awaiting', 'denied', 'approved',
]

const DECIDER = 'Dr. Sarah Mitchell'

function routingFor(c: Pick<AriCase, 'score' | 'missingDocs'>, threshold?: number | null): Routing {
  if (c.missingDocs > 0 || c.score < 0.5) return 'ESCALATE'
  if (threshold != null && c.score * 100 >= threshold) return 'AUTOPILOT'
  return 'COPILOT'
}

function routingDecision(r: Routing, c: AriCase, threshold?: number | null) {
  if (r === 'AUTOPILOT') {
    return { routing: r, label: 'Autopilot', auto_submit: true, reason: `Score ${Math.round(c.score * 100)}% meets the ${threshold}% auto-submit threshold.` }
  }
  if (r === 'ESCALATE') {
    return {
      routing: r, label: 'Review required', auto_submit: false,
      reason: c.missingDocs > 0
        ? `${c.missingDocs} required document${c.missingDocs > 1 ? 's' : ''} missing from the packet.`
        : 'Evidence score is below 50%; a clinician should look closely.',
    }
  }
  return {
    routing: r, label: 'Review required', auto_submit: false,
    reason: threshold == null ? 'Auto-submit is off — every case waits for a clinician.' : `Score is below the ${threshold}% auto-submit threshold.`,
  }
}

function at(days: number, minutes = 0) {
  return new Date(new Date(daysAgo(days)).getTime() + minutes * 60_000).toISOString()
}

function buildCases(): AriCase[] {
  const rnd = seeded(4417)
  return STATUS_PLAN.map((status, i) => {
    const proc = PROCEDURES[i % PROCEDURES.length]
    const [payer, plan] = PAYERS[Math.floor(rnd() * PAYERS.length)]
    const missingDocs = status === 'escalated' ? 1 + (i % 2) : 0
    const base = status === 'denied' ? 0.42 + rnd() * 0.2 : status === 'escalated' ? 0.38 + rnd() * 0.18 : 0.62 + rnd() * 0.34
    const score = Math.round(base * 100) / 100
    const ageDays = status === 'awaiting' || status === 'escalated' ? Math.floor(rnd() * 3) : 2 + Math.floor(rnd() * 26)
    const c: AriCase = {
      patient_id: `PA-${String(2041 + i * 7)}`,
      patient_label: NAMES[i],
      status,
      score,
      payer,
      plan,
      proc,
      thread_id: `ari-thread-${(9000 + i * 13).toString(16)}`,
      outcome: score >= 0.6 ? 'approved' : 'denied',
      denial_reason: DENIALS[i % DENIALS.length],
      missingDocs,
      stages: {},
      events: [],
      polls: 0,
      baseMin: -(240 + i * 11),
      created_at: at(ageDays, -(240 + i * 11)),
      queued_at: at(ageDays, -(200 + i * 11)),
    }
    runToGate(c, ageDays)
    if (status === 'submitted') {
      recordDecision(c, 'GO', DECIDER, at(ageDays, c.baseMin + 90))
    } else if (status === 'approved' || status === 'denied') {
      recordDecision(c, 'GO', DECIDER, at(ageDays, c.baseMin + 90))
      c.outcome = status
      resolve(c, at(ageDays - 1 < 0 ? 0 : ageDays - 1, -30))
    }
    return c
  })
}

function criteriaFor(c: AriCase) {
  return c.proc.criteria.map((cr, idx) => {
    const unknown = c.missingDocs > idx && idx > 0
    const notMet = c.status === 'denied' && idx === 0
    return {
      id: cr.id,
      label: cr.label,
      criticality: cr.criticality,
      verdict: unknown ? 'unknown' : notMet ? 'not_met' : 'met',
      confidence: unknown ? 0.3 : notMet ? 0.72 : Math.min(0.98, c.score + 0.05),
      evidence: unknown ? 'Not found in the structured record.' : cr.evidence,
      documented: !unknown,
      weight: cr.criticality === 'Blocking' ? 0.4 : cr.criticality === 'Required' ? 0.35 : 0.25,
    }
  })
}

/** SA-1..SA-3: discovery, documentation, reasoning; parks the case at the human gate. */
function runToGate(c: AriCase, ageDays: number) {
  if (c.status === 'not_required') {
    c.stages = { sa1: { pa_required: false, payer: c.payer, policy: c.proc.policy, reason: 'Payer gold-card exemption for this ordering provider' } }
    c.events = [
      { event: 'case_created', agent: 'Ari', created_at: c.created_at },
      { event: 'sa1_discovery', agent: 'SA-1', created_at: at(ageDays, c.baseMin + 10), payload: 'PA not required — gold-card exemption' },
    ]
    return
  }
  const criteria = criteriaFor(c)
  c.stages = {
    sa1: { pa_required: true, payer: c.payer, policy: c.proc.policy, completed_at: at(ageDays, c.baseMin + 10) },
    sa2: {
      evidence: [
        { value: c.proc.desc, kind: 'Order', source: 'EHR order' },
        ...c.proc.criteria.slice(0, 3).map((cr, idx) => ({
          value: cr.evidence, kind: idx === 0 ? 'Clinical note' : idx === 1 ? 'Observation' : 'Document', source: idx === 0 ? 'Progress note' : 'FHIR record',
        })),
      ],
      completed_at: at(ageDays, c.baseMin + 20),
    },
    sa3: {
      criteria,
      gaps: criteria.filter((x) => x.verdict === 'unknown').map((x) => x.label),
      score_trace: {
        weights: Object.fromEntries(criteria.map((x) => [x.id, x.weight])),
        verdicts: Object.fromEntries(criteria.map((x) => [x.id, x.verdict])),
        score: c.score,
      },
      completed_at: at(ageDays, c.baseMin + 30),
    },
  }
  c.events = [
    { event: 'case_created', agent: 'Ari', created_at: c.created_at },
    { event: 'sa1_discovery', agent: 'SA-1', created_at: at(ageDays, c.baseMin + 10), payload: { pa_required: true, policy: c.proc.policy } },
    { event: 'sa2_documentation', agent: 'SA-2', created_at: at(ageDays, c.baseMin + 20), payload: `${c.proc.criteria.length + 1} evidence items` },
    { event: 'sa3_reasoning', agent: 'SA-3', created_at: at(ageDays, c.baseMin + 30), payload: { score: c.score } },
    { event: 'human_gate_opened', agent: 'Ari', created_at: c.queued_at },
  ]
}

function recordDecision(c: AriCase, decision: 'GO' | 'NO_GO', by: string, when: string) {
  c.stages.human_gate = { human_decision: decision, decided_by: by, decided_at: when }
  c.events.push({ event: 'human_decision', agent: by, created_at: when, payload: decision })
  if (decision === 'NO_GO') {
    c.status = 'aborted'
    c.events.push({ event: 'pipeline_terminated', agent: 'Ari', created_at: when })
    return
  }
  const handle = `CH-${c.patient_id.slice(3)}-${c.proc.cpt}`
  c.stages.sa4 = { tracking_handle: handle, channel: 'Availity clearinghouse', payer_status: 'pended', submitted_at: when }
  c.stages.sa5 = { payer_status: 'pending', polls_executed: 0 }
  c.status = 'submitted'
  c.polls = 0
  c.events.push({ event: 'sa4_submitted', agent: 'SA-4', created_at: when, payload: { tracking_handle: handle } })
}

function resolve(c: AriCase, when: string) {
  const approved = c.outcome === 'approved'
  c.status = c.outcome
  c.stages.sa5 = { payer_status: c.outcome, polls_executed: Math.max(2, c.polls), decision_source: `${c.payer} utilization review` }
  c.stages.sa6 = approved
    ? { auth_number: `AUTH-${c.proc.cpt}-${c.patient_id.slice(3)}7`, resolved_at: when }
    : { denial_reason: c.denial_reason, victor_handoff_ref: `VIC-${c.patient_id.slice(3)}`, resolved_at: when }
  c.events.push({ event: 'sa5_payer_decision', agent: 'SA-5', created_at: when, payload: c.outcome })
  c.events.push({ event: approved ? 'sa6_authorized' : 'sa6_handoff_victor', agent: 'SA-6', created_at: when })
}

let cases = buildCases()

const find = (id: string) => cases.find((c) => c.patient_id === id)
const num = (v: unknown) => {
  if (v == null || v === '' || v === 'null') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function listItem(c: AriCase, threshold?: number | null) {
  return {
    patient_id: c.patient_id,
    patient_label: c.patient_label,
    status: c.status,
    routing: c.status === 'not_required' ? null : routingFor(c, threshold),
    score: c.status === 'not_required' ? null : c.score,
    payer: c.payer,
    cpt: c.proc.cpt,
    service: c.proc.desc,
    created_at: c.created_at,
  }
}

function detail(c: AriCase, threshold: number | null, engine: string | null) {
  const r = c.status === 'not_required' ? null : routingFor(c, threshold)
  const required = c.proc.docs
  const missing = required.slice(0, c.missingDocs).map((d, idx) => ({
    ...d, short_doc: d.doc, criticality: idx === 0 ? 'Blocking' : 'Required', kind: 'documentation_gap',
  }))
  const attached = required.slice(c.missingDocs).map((d) => ({ ...d, short_doc: d.doc, criticality: 'Required', kind: 'attached' }))
  return {
    patient_id: c.patient_id,
    patient_label: c.patient_label,
    status: c.status,
    routing: r,
    score: c.status === 'not_required' ? null : c.score,
    necessity_met: c.status === 'not_required' ? null : c.score >= 0.6 && c.missingDocs === 0,
    engine: engine === 'llm' ? 'llm' : 'deterministic',
    payer: c.payer,
    plan: c.plan,
    policy: c.proc.policy,
    cpt: c.proc.cpt,
    cpt_desc: c.proc.desc,
    icd: c.proc.icd,
    thread_id: c.thread_id,
    stages: c.stages,
    events: c.events,
    packet_review: c.status === 'not_required' ? null : {
      completeness: Math.round((attached.length / required.length) * 100) / 100,
      attached,
      missing,
    },
    routing_decision: r ? routingDecision(r, c, threshold) : null,
    threshold,
    llm_capable: c.status !== 'not_required',
    llm_status: 'unavailable',
  }
}

function analytics(threshold: number | null) {
  const pa = cases.filter((c) => c.status !== 'not_required')
  const count = (s: Status) => cases.filter((c) => c.status === s).length
  const approved = count('approved')
  const denied = count('denied')
  const routing_mix: Record<string, number> = {}
  const payer_mix: Record<string, number> = {}
  for (const c of pa) {
    const r = routingFor(c, threshold)
    routing_mix[r] = (routing_mix[r] ?? 0) + 1
    payer_mix[c.payer] = (payer_mix[c.payer] ?? 0) + 1
  }
  const reasons: Record<string, number> = {}
  for (const c of cases.filter((x) => x.status === 'denied')) reasons[c.denial_reason] = (reasons[c.denial_reason] ?? 0) + 1
  const recent = [...cases]
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .slice(0, 8)
    .map((c) => listItem(c, threshold))
  return {
    total_cases: cases.length,
    pa_required: pa.length,
    no_pa: cases.length - pa.length,
    awaiting: count('awaiting') + count('escalated'),
    submitted: count('submitted'),
    approved,
    denied,
    approval_rate: approved + denied ? approved / (approved + denied) : 0,
    touchless_rate: pa.length ? (routing_mix.AUTOPILOT ?? 0) / pa.length : 0,
    routing_mix,
    payer_mix,
    denial_reasons: Object.entries(reasons).map(([reason, n]) => ({ reason, count: n })),
    recent,
  }
}

const RE_AUTH = [
  { patient_id: 'PA-2062', victor_case_id: 'VC-3108', pa_case_id: 'PA-2062', reason: 'Authorization expired before date of service', detail: 'Service rendered 9 days after auth end date', denial_reason: 'CO-197 Precertification absent', amount_cents: 482500, days: 1 },
  { patient_id: 'PA-2111', victor_case_id: 'VC-3121', pa_case_id: 'PA-2111', reason: 'Units exceeded authorized quantity', detail: '3 sessions billed, 2 authorized', denial_reason: 'CO-198 Precertification exceeded', amount_cents: 96000, days: 3 },
  { patient_id: 'PA-2153', victor_case_id: 'VC-3140', pa_case_id: 'PA-2153', reason: 'CPT changed after authorization', detail: 'Authorized 29881, billed 29880', denial_reason: 'CO-15 Authorization number invalid', amount_cents: 214000, days: 5 },
]

defineRoutes([
  {
    method: 'get', path: '/api/ari/analytics',
    handle: (req) => analytics(num(req.query.threshold)),
  },
  {
    method: 'get', path: '/api/ari/queue',
    handle: (req) => {
      const threshold = num(req.query.threshold)
      const now = Date.now()
      const items = cases
        .filter((c) => c.status === 'awaiting' && routingFor(c, threshold) !== 'AUTOPILOT')
        .sort((a, b) => (a.queued_at < b.queued_at ? -1 : 1))
        .map((c) => ({
          ...listItem(c, threshold),
          queue_age_seconds: Math.max(0, Math.round((now - new Date(c.queued_at).getTime()) / 1000)),
          thread_id: c.thread_id,
        }))
      return { items, total: items.length }
    },
  },
  {
    method: 'get', path: '/api/ari/cases',
    handle: () => {
      const items = [...cases].sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map((c) => listItem(c))
      return { items, total: items.length }
    },
  },
  {
    method: 'get', path: '/api/ari/cases/:id',
    handle: (req) => {
      const c = find(req.params.id)
      if (!c) return reply(404, { detail: 'Case not found' })
      return detail(c, num(req.query.threshold), (req.query.engine as string) ?? null)
    },
  },
  {
    method: 'post', path: '/api/ari/cases/:id/run',
    handle: (req) => {
      const c = find(req.params.id)
      if (!c) return reply(404, { detail: 'Case not found' })
      if (c.status !== 'not_required' && !c.stages.sa3) { c.baseMin = -40; c.created_at = at(0, -40); c.queued_at = at(0); runToGate(c, 0) }
      return createJob('ari_run', () => ({ patient_id: c.patient_id, status: c.status, score: c.score }), 1800,
        { patient_id: c.patient_id, thread_id: c.thread_id })
    },
  },
  {
    method: 'post', path: '/api/ari/cases/:id/decision',
    handle: (req) => {
      const c = find(req.params.id)
      if (!c) return reply(404, { detail: 'Case not found' })
      const body = (req.body ?? {}) as { decision?: string; decided_by?: string }
      const decision = body.decision === 'NO_GO' ? 'NO_GO' : body.decision === 'GO' ? 'GO' : null
      if (!decision) return reply(422, { detail: 'decision must be GO or NO_GO' })
      const retry = decision === 'GO' && c.stages.human_gate?.human_decision === 'GO' && !c.stages.sa4
      if (c.status !== 'awaiting' && !retry) return reply(409, { detail: `Case is ${c.status}; no decision is pending.` })
      recordDecision(c, decision, body.decided_by || DECIDER, new Date().toISOString())
      return createJob('ari_decision', () => ({ patient_id: c.patient_id, decision, status: c.status }), 1500,
        { patient_id: c.patient_id, thread_id: c.thread_id })
    },
  },
  {
    method: 'post', path: '/api/ari/cases/:id/recheck',
    handle: (req) => {
      const c = find(req.params.id)
      if (!c) return reply(404, { detail: 'Case not found' })
      if (c.status === 'submitted') {
        c.polls += 1
        c.stages.sa5 = { ...c.stages.sa5, polls_executed: c.polls }
        c.events.push({ event: 'sa5_poll', agent: 'SA-5', created_at: new Date().toISOString(), payload: `poll ${c.polls}` })
        // The payer answers on the second poll (≈12 s after GO with the page's auto-poll).
        if (c.polls >= 2) resolve(c, new Date().toISOString())
      }
      return { patient_id: c.patient_id, status: c.status, payer_status: c.stages.sa5?.payer_status ?? null }
    },
  },
  {
    method: 'post', path: '/api/ari/demo/reset',
    handle: () => {
      const before = cases.filter((c) => c.stages.human_gate).length
      cases = buildCases()
      const after = cases.filter((c) => c.stages.human_gate).length
      return { cases: cases.length, cleared: Math.max(0, before - after) }
    },
  },
  {
    method: 'get', path: '/api/ari/re-auth-escalations',
    handle: () => RE_AUTH.map(({ days, ...e }) => ({
      ...e, created_at: at(days + 2), escalated_at: at(days),
    })),
  },
])
