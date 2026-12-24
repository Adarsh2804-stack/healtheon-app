/**
 * Demo routes for Victor (denials management): /api/denials/*.
 * About 20 denial cases across 14 patients — prior-auth denials handed over by
 * Ari and claim denials from the clearinghouse — with CARC/RARC codes, appeal
 * drafts, hypotheses and deadlines. Decisions, bulk approval, payer re-checks,
 * write-offs and hand-offs update the in-memory cases.
 */
import { defineRoutes, reply, seeded, type DemoRequest } from '../registry'

type Rec = Record<string, unknown>

const HOUR = 3_600_000
const LOADED_AT = Date.now()

const PATIENTS = [
  ['grace-harlow', 'Grace Harlow'], ['marcus-bell', 'Marcus Bell'], ['sofia-rivera', 'Sofia Rivera'],
  ['daniel-okafor', 'Daniel Okafor'], ['priya-nair', 'Priya Nair'], ['henry-walsh', 'Henry Walsh'],
  ['amara-johnson', 'Amara Johnson'], ['lucas-moreau', 'Lucas Moreau'], ['evelyn-chen', 'Evelyn Chen'],
  ['tomas-alvarez', 'Tomás Alvarez'], ['ruth-feldman', 'Ruth Feldman'], ['kwame-mensah', 'Kwame Mensah'],
  ['olivia-brandt', 'Olivia Brandt'], ['samuel-ortiz', 'Samuel Ortiz'],
] as const

const PAYERS = ['Aetna', 'UnitedHealthcare', 'Cigna', 'BCBS of Illinois', 'Humana', 'Medicare Part B', 'Anthem']

interface Scenario {
  source: 'prior_auth' | 'clearinghouse'
  category: string
  carc: string
  rarc: string
  reason: string
  cpt: string
  cptDesc: string
  dx: string[]
  claimType: 'professional' | 'institutional'
  baseCents: number
  hypothesis: string
  hypothesisText: string
  fixPath: 'APPEAL' | 'CORRECT_AND_RESUBMIT' | 'REAUTHORIZE' | 'WRITE_OFF'
  alt: [string, string, string]
  evidence: [string, string][]
  coding?: { code_system: string; code: string; issue: string; suggested_fix: string }
  policy: string
}

const SCENARIOS: Scenario[] = [
  {
    source: 'prior_auth', category: 'medical_necessity', carc: '50', rarc: 'N115',
    reason: 'Non-covered service: not deemed a medical necessity by the payer',
    cpt: '72148', cptDesc: 'MRI lumbar spine without contrast', dx: ['M54.16', 'M51.26'], claimType: 'professional', baseCents: 184_000,
    hypothesis: 'conservative_therapy_not_documented', hypothesisText: 'Payer policy requires 6 weeks of conservative therapy; PT notes were not attached to the PA request.',
    fixPath: 'APPEAL', alt: ['missing_red_flag_documentation', 'Radicular deficits were documented but not cited in the request.', 'APPEAL'],
    evidence: [['Physical therapy notes', 'Eight PT sessions between Sep 2 and Oct 14 with no improvement in radicular pain (VAS 7/10).'], ['Neurology consult', 'Diminished L5 dermatomal sensation and positive straight-leg raise on the left.'], ['Medication history', 'NSAIDs and a medrol dose-pack trialled without relief.']],
    policy: 'Clinical Policy Bulletin 0236 — Magnetic Resonance Imaging of the Spine',
  },
  {
    source: 'prior_auth', category: 'missing_documentation', carc: '197', rarc: 'N54',
    reason: 'Precertification/authorization absent; claim information does not agree with the authorization on file',
    cpt: '29881', cptDesc: 'Knee arthroscopy with meniscectomy', dx: ['S83.241A', 'M23.211'], claimType: 'institutional', baseCents: 612_500,
    hypothesis: 'auth_on_file_wrong_cpt', hypothesisText: 'Authorization was approved for 29880 but the procedure performed and billed was 29881.',
    fixPath: 'REAUTHORIZE', alt: ['retro_auth_eligible', 'Payer allows retro-authorization within 14 days for urgent surgical changes.', 'APPEAL'],
    evidence: [['Operative report', 'Medial meniscectomy only; lateral meniscus intact — consistent with 29881.'], ['Authorization record', 'Auth #A-55120873 approved for CPT 29880 on Oct 28.'], ['Surgeon attestation', 'Intra-operative findings changed the planned procedure.']],
    policy: 'Precertification Policy §4.2 — Intra-operative procedure changes',
  },
  {
    source: 'prior_auth', category: 'step_therapy', carc: '50', rarc: 'M62',
    reason: 'Step therapy requirement not met for specialty biologic',
    cpt: 'J0135', cptDesc: 'Adalimumab injection, 20 mg', dx: ['L40.50', 'M07.30'], claimType: 'professional', baseCents: 698_000,
    hypothesis: 'step_therapy_history_missing', hypothesisText: 'Methotrexate trial (12 weeks) is in the chart but was not included in the PA submission.',
    fixPath: 'APPEAL', alt: ['formulary_exception', 'Patient has hepatic contraindication to methotrexate continuation.', 'APPEAL'],
    evidence: [['Rheumatology notes', 'Methotrexate 15 mg weekly from May to August; discontinued for elevated ALT.'], ['Lab results', 'ALT 142 U/L on Aug 9 (3.5× upper limit).'], ['Disease activity score', 'DAS28-CRP 5.4 despite conventional DMARD therapy.']],
    policy: 'Specialty Pharmacy Policy — TNF inhibitors, step therapy criteria',
  },
  {
    source: 'prior_auth', category: 'out_of_network', carc: '242', rarc: 'N130',
    reason: 'Services not provided by network/primary care providers',
    cpt: '93306', cptDesc: 'Transthoracic echocardiogram, complete', dx: ['I50.32', 'I34.0'], claimType: 'professional', baseCents: 142_000,
    hypothesis: 'network_adequacy_exception', hypothesisText: 'No in-network cardiology imaging within 50 miles had availability within 30 days.',
    fixPath: 'APPEAL', alt: ['wrong_rendering_npi', 'Rendering NPI on the request belonged to the out-of-network group.', 'CORRECT_AND_RESUBMIT'],
    evidence: [['Scheduling log', 'Three in-network facilities contacted; earliest slot 46 days out.'], ['Cardiology referral', 'Worsening dyspnoea, NYHA class III; echo requested within 2 weeks.'], ['Eva eligibility check', 'Plan includes a network adequacy exception rider.']],
    policy: 'Network Adequacy Exception Guideline NA-12',
  },
  {
    source: 'prior_auth', category: 'experimental', carc: '55', rarc: 'N386',
    reason: 'Procedure considered experimental/investigational by the payer',
    cpt: '0398T', cptDesc: 'MR-guided focused ultrasound thalamotomy', dx: ['G25.0'], claimType: 'institutional', baseCents: 2_150_000,
    hypothesis: 'outdated_policy_reference', hypothesisText: 'Payer cited a 2021 policy version; the 2025 revision covers MRgFUS for medication-refractory essential tremor.',
    fixPath: 'APPEAL', alt: ['criteria_not_met', 'Two medication trials are required; only one is documented.', 'APPEAL'],
    evidence: [['Movement disorder clinic notes', 'Propranolol and primidone trials both failed or were not tolerated.'], ['Tremor rating scale', 'CRST part A score of 21 with functional disability.'], ['Payer policy 2025', 'Coverage criteria for unilateral MRgFUS updated March 2025.']],
    policy: 'Medical Policy 7.01.155 — Focused Ultrasound Ablation (rev. 2025)',
  },
  {
    source: 'clearinghouse', category: 'coding_error', carc: '16', rarc: 'M51',
    reason: 'Claim lacks information: missing/incomplete/invalid procedure code',
    cpt: '99214', cptDesc: 'Office visit, established patient, moderate complexity', dx: ['E11.65', 'I10'], claimType: 'professional', baseCents: 21_500,
    hypothesis: 'modifier_25_missing', hypothesisText: 'E/M billed on the same day as a minor procedure without modifier 25.',
    fixPath: 'CORRECT_AND_RESUBMIT', alt: ['em_level_unsupported', 'Documentation supports 99213 rather than 99214.', 'CORRECT_AND_RESUBMIT'],
    evidence: [['Visit note', 'Separate, significant evaluation of uncontrolled diabetes documented.'], ['Procedure note', 'Skin tag removal (11200) performed during the same visit.'], ['Cody coding output', 'Cody suggested 99214-25 with 11200.']],
    coding: { code_system: 'CPT', code: '99214', issue: 'Missing modifier 25 with same-day procedure 11200', suggested_fix: 'Append modifier 25 to 99214 and resubmit' },
    policy: 'NCCI Policy Manual, Chapter 1 §D — Evaluation & Management with procedures',
  },
  {
    source: 'clearinghouse', category: 'bundling', carc: '97', rarc: 'M15',
    reason: 'Benefit for this service is included in the payment for another service already adjudicated',
    cpt: '20610', cptDesc: 'Arthrocentesis, major joint', dx: ['M17.11'], claimType: 'professional', baseCents: 38_000,
    hypothesis: 'ncci_edit_bypass_allowed', hypothesisText: 'NCCI edit allows bypass with modifier 59 for a distinct anatomical site.',
    fixPath: 'CORRECT_AND_RESUBMIT', alt: ['truly_bundled', 'Both services were on the same knee; bundling is correct.', 'WRITE_OFF'],
    evidence: [['Procedure note', 'Right knee aspiration and left shoulder injection — separate sites.'], ['NCCI table', 'Column 1/2 edit with modifier indicator 1 (bypass allowed).']],
    coding: { code_system: 'CPT', code: '20610', issue: 'Bundled into 20611 without distinct-site modifier', suggested_fix: 'Append modifier XS (or 59) with site documentation' },
    policy: 'NCCI Procedure-to-Procedure edits, modifier indicator 1',
  },
  {
    source: 'clearinghouse', category: 'eligibility', carc: '27', rarc: 'N30',
    reason: 'Expenses incurred after coverage terminated',
    cpt: '97110', cptDesc: 'Therapeutic exercise, each 15 minutes', dx: ['M25.511'], claimType: 'professional', baseCents: 46_000,
    hypothesis: 'retro_termination_error', hypothesisText: 'Employer group reinstated coverage retroactively; payer eligibility file not yet updated.',
    fixPath: 'APPEAL', alt: ['secondary_coverage', 'Patient has active secondary coverage with Medicaid.', 'CORRECT_AND_RESUBMIT'],
    evidence: [['Eva eligibility (271)', 'Coverage active on date of service per real-time check at check-in.'], ['Employer letter', 'COBRA election received Oct 30, effective Oct 1.']],
    policy: 'Member Eligibility & Reinstatement Policy',
  },
  {
    source: 'clearinghouse', category: 'timely_filing', carc: '29', rarc: 'N211',
    reason: 'The time limit for filing has expired',
    cpt: '45380', cptDesc: 'Colonoscopy with biopsy', dx: ['K63.5', 'Z12.11'], claimType: 'institutional', baseCents: 286_000,
    hypothesis: 'proof_of_timely_submission', hypothesisText: 'Original claim was accepted by the clearinghouse (999/277CA) within the filing window.',
    fixPath: 'APPEAL', alt: ['late_submission', 'Claim was first submitted after the 90-day limit.', 'WRITE_OFF'],
    evidence: [['277CA acknowledgement', 'Claim accepted by payer front end on day 61 after service.'], ['Clearinghouse report', 'Batch 88213 transmitted and acknowledged.']],
    policy: 'Provider Manual §7.3 — Timely filing and proof of submission',
  },
  {
    source: 'clearinghouse', category: 'diagnosis_mismatch', carc: '11', rarc: 'M76',
    reason: 'The diagnosis is inconsistent with the procedure',
    cpt: '82306', cptDesc: 'Vitamin D, 25-hydroxy', dx: ['Z00.00'], claimType: 'professional', baseCents: 9_800,
    hypothesis: 'wrong_primary_dx', hypothesisText: 'Screening dx Z00.00 was sequenced first; documented deficiency E55.9 supports the test.',
    fixPath: 'CORRECT_AND_RESUBMIT', alt: ['ncd_not_met', 'Test does not meet NCD 190.25 frequency limits.', 'WRITE_OFF'],
    evidence: [['Lab order', 'Ordered for follow-up of vitamin D deficiency (E55.9).'], ['Prior result', '25-OH vitamin D 14 ng/mL in June.']],
    coding: { code_system: 'ICD-10-CM', code: 'Z00.00', issue: 'Primary diagnosis does not support medical necessity for 82306', suggested_fix: 'Sequence E55.9 as primary diagnosis' },
    policy: 'NCD 190.25 — Vitamin D testing',
  },
  {
    source: 'clearinghouse', category: 'duplicate', carc: '18', rarc: 'N522',
    reason: 'Exact duplicate claim/service',
    cpt: '71046', cptDesc: 'Chest X-ray, 2 views', dx: ['J18.9'], claimType: 'professional', baseCents: 12_400,
    hypothesis: 'repeat_service_same_day', hypothesisText: 'Second X-ray was a medically necessary repeat after line placement; modifier 76 omitted.',
    fixPath: 'CORRECT_AND_RESUBMIT', alt: ['true_duplicate', 'Claim was resubmitted without the frequency code 7.', 'WRITE_OFF'],
    evidence: [['Radiology report', 'Post-procedure film at 16:40 to confirm central line position.'], ['ED timeline', 'Initial film at 09:12 for pneumonia work-up.']],
    coding: { code_system: 'CPT', code: '71046', issue: 'Repeat procedure billed without modifier 76', suggested_fix: 'Append modifier 76 to the second line' },
    policy: 'CMS Claims Processing Manual, Ch. 12 §30 — Repeat procedures',
  },
]

function fmtUsd(cents: number) {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
}

function letterFor(p: string, payer: string, s: Scenario, cents: number, caseId: string) {
  if (s.fixPath === 'CORRECT_AND_RESUBMIT') {
    return [
      `Corrected claim summary — ${caseId}`,
      '',
      `Original denial: CARC ${s.carc} / RARC ${s.rarc} — ${s.reason}.`,
      `Root cause: ${s.hypothesisText}`,
      '',
      'Corrections applied:',
      `• ${s.coding?.suggested_fix ?? 'Updated claim data per documentation'}`,
      '• Frequency code 7 (replacement of prior claim) with the original payer claim number referenced',
      '',
      `Corrected billed amount: ${fmtUsd(cents)}. Supporting documentation is attached for ${payer}.`,
    ].join('\n')
  }
  return [
    `RE: Request for reconsideration — ${p}`,
    `Claim/Reference: ${caseId} · Billed ${fmtUsd(cents)}`,
    `Service: ${s.cptDesc} (CPT ${s.cpt}) · Diagnoses ${s.dx.join(', ')}`,
    '',
    `To the ${payer} Appeals Department,`,
    '',
    `We are writing to appeal the denial of the above service under CARC ${s.carc} / RARC ${s.rarc} ("${s.reason}").`,
    '',
    `${s.hypothesisText} The enclosed records demonstrate that the service met the criteria in ${s.policy}:`,
    ...s.evidence.map(([t, d]) => `• ${t}: ${d}`),
    '',
    'Based on this documentation, we respectfully request that the denial be overturned and the claim reprocessed for payment.',
    '',
    'Sincerely,',
    'Brightwater Health — Revenue Cycle, Denials Management',
  ].join('\n')
}

interface Case {
  case_id: string
  patient_id: string
  patient_display_name: string
  payer: string
  s: Scenario
  billed_cents: number
  paid_cents: number | null
  confidence: number
  poverturn: number
  deadline_at: number
  mode: string
  state: string
  /** Cases still in the pipeline reach the review gate this many ms after load. */
  ready_after?: number
  created_at: number
  review: Rec | null
  submission_ref: string | null
  letter: string
  audit: Rec[]
}

const rnd = seeded(8092)
const cases: Case[] = []
const handoffs = new Map<string, Rec[]>()

// 20 open cases: each patient has one, six have a second.
const DEADLINE_HOURS = [2.5, 3.5, 9, 18, 22, 30, 52, 70, 96, 120, 150, 180, 210, 260, 300, 340, 400, 460, 520, 600]
for (let i = 0; i < 20; i++) {
  const [pid, name] = PATIENTS[i % PATIENTS.length]
  const s = SCENARIOS[(i * 7 + 3) % SCENARIOS.length]
  const payer = s.carc === '242' && i % 2 ? 'Cigna' : PAYERS[(i * 3 + 1) % PAYERS.length]
  const billed = Math.round((s.baseCents * (0.85 + rnd() * 0.35)) / 100) * 100
  const created = LOADED_AT - (2 + rnd() * 20) * 24 * HOUR
  const id = `DEN-2026-${String(4180 + i * 7).padStart(5, '0')}`
  const c: Case = {
    case_id: id, patient_id: pid, patient_display_name: name, payer, s,
    billed_cents: billed, paid_cents: null,
    confidence: Math.round((0.48 + rnd() * 0.47) * 100) / 100,
    poverturn: Math.round((0.42 + rnd() * 0.5) * 100) / 100,
    deadline_at: LOADED_AT + DEADLINE_HOURS[i] * HOUR,
    mode: i % 5 === 4 ? 'autopilot' : 'copilot',
    state: 'pending_human_review',
    ready_after: i === 6 ? 14_000 : i === 13 ? 22_000 : undefined,
    created_at: created, review: null, submission_ref: null,
    letter: letterFor(name, payer, s, billed, id),
    audit: [],
  }
  cases.push(c)
}

// Ari's re-authorization tab links to these three prior-auth denials by ID.
const ARI_LINKED = ['VC-3108', 'VC-3121', 'VC-3140']
cases
  .filter((c) => c.s.source === 'prior_auth' && !c.ready_after)
  .slice(0, ARI_LINKED.length)
  .forEach((c, i) => {
    c.case_id = ARI_LINKED[i]
    c.letter = letterFor(c.patient_display_name, c.payer, c.s, c.billed_cents, c.case_id)
  })

// Closed history (feeds the analytics and the overturn rate).
const CLOSED: [string, number][] = [
  ['resolved_paid', 9], ['resolved_denied_again', 3], ['written_off', 2], ['submitted', 4], ['rejected_reassigned', 1],
]
let k = 0
for (const [state, n] of CLOSED) {
  for (let j = 0; j < n; j++, k++) {
    const [pid, name] = PATIENTS[(k * 5 + 2) % PATIENTS.length]
    const s = SCENARIOS[(k * 3) % SCENARIOS.length]
    const payer = PAYERS[(k * 2) % PAYERS.length]
    const billed = Math.round((s.baseCents * (0.8 + rnd() * 0.4)) / 100) * 100
    const id = `DEN-2026-${String(3720 + k * 11).padStart(5, '0')}`
    cases.push({
      case_id: id, patient_id: pid, patient_display_name: name, payer, s,
      billed_cents: billed,
      paid_cents: state === 'resolved_paid' ? Math.round(billed * (0.72 + rnd() * 0.2)) : state === 'resolved_denied_again' || state === 'written_off' ? 0 : null,
      confidence: Math.round((0.5 + rnd() * 0.4) * 100) / 100,
      poverturn: Math.round((0.4 + rnd() * 0.5) * 100) / 100,
      deadline_at: LOADED_AT - (5 + k) * 24 * HOUR,
      mode: 'copilot', state, created_at: LOADED_AT - (25 + k * 2) * 24 * HOUR,
      review: { decision: state === 'rejected_reassigned' ? 'reject' : 'approve', reviewer: 'j.alvarez', reason: state === 'written_off' ? 'Below small-balance threshold' : state === 'rejected_reassigned' ? 'Needs coding review first' : undefined },
      submission_ref: state === 'rejected_reassigned' || state === 'written_off' ? null : `CH-APL-${700100 + k * 37}`,
      letter: letterFor(name, payer, s, billed, id),
      audit: [],
    })
  }
}

for (const c of cases) {
  const t = (h: number) => new Date(c.created_at + h * HOUR).toISOString()
  c.audit.push(
    { timestamp: t(0), agent: c.s.source === 'prior_auth' ? 'ari' : 'clearinghouse', event: 'denial_received', payload: { carc: c.s.carc, rarc: c.s.rarc, payer: c.payer } },
    { timestamp: t(0.02), agent: 'victor', event: 'classified', payload: { category: c.s.category } },
    { timestamp: t(0.05), agent: 'victor', event: 'root_cause_analysis', payload: { top_hypothesis: c.s.hypothesis, score: c.poverturn } },
    { timestamp: t(0.08), agent: 'victor', event: c.s.fixPath === 'CORRECT_AND_RESUBMIT' ? 'correction_drafted' : 'appeal_drafted', payload: { citations: 3 } },
  )
  if (c.state !== 'pending_human_review') {
    c.audit.push({ timestamp: t(30), agent: 'j.alvarez', event: c.state === 'rejected_reassigned' ? 'rejected' : c.state === 'written_off' ? 'written_off' : 'approved', payload: c.review?.reason ?? null })
    if (c.submission_ref) c.audit.push({ timestamp: t(31), agent: 'victor', event: 'submitted', payload: { submission_ref: c.submission_ref } })
    if (c.state.startsWith('resolved')) c.audit.push({ timestamp: t(24 * 9), agent: 'victor', event: 'payer_status', payload: { status: c.state === 'resolved_paid' ? 'PAID' : 'DENIED' } })
  }
}

const PIPELINE = ['classifying', 'root_cause_analysis', 'drafting_appeal']

function liveState(c: Case): { state: string; processing: boolean } {
  if (c.ready_after && c.state === 'pending_human_review') {
    const elapsed = Date.now() - LOADED_AT
    if (elapsed < c.ready_after) {
      const step = Math.min(PIPELINE.length - 1, Math.floor((elapsed / c.ready_after) * PIPELINE.length))
      const st = PIPELINE[step] === 'drafting_appeal' && c.s.fixPath === 'CORRECT_AND_RESUBMIT' ? 'drafting_correction' : PIPELINE[step]
      return { state: st, processing: true }
    }
  }
  return { state: c.state, processing: false }
}

const ariRef = (c: Case) => `ARI-PA-${c.case_id.replace(/\D/g, '').slice(-5)}`

function tier(deadline: number) {
  const h = (deadline - Date.now()) / HOUR
  return h < 4 ? 'critical' : h < 24 ? 'warning' : 'ok'
}

function queueItem(c: Case) {
  const { state, processing } = liveState(c)
  return {
    case_id: c.case_id, state, category: c.s.category, payer: c.payer,
    billed_cents: c.billed_cents, confidence: processing ? null : c.confidence,
    deadline_at: new Date(c.deadline_at).toISOString(), deadline_tier: tier(c.deadline_at),
    mode: c.mode, ari_case_ref: c.s.source === 'prior_auth' ? ariRef(c) : null,
    assigned_to: 'denial_specialist',
    poverturn_score: processing ? null : Math.round(c.billed_cents * c.poverturn),
    top_hypothesis: processing ? null : c.s.hypothesis,
    top_hypothesis_fix_path: processing ? null : c.s.fixPath,
    top_hypothesis_score: processing ? null : c.poverturn,
    denial_source: c.s.source, patient_id: c.patient_id, patient_display_name: c.patient_display_name,
    claim_type: c.s.claimType, processing,
  }
}

function detail(c: Case) {
  const { state, processing } = liveState(c)
  const s = c.s
  const isCorrection = s.fixPath === 'CORRECT_AND_RESUBMIT'
  const policyRef = s.policy.split(' — ')[0]
  const citations = [
    { ref: policyRef, source: s.policy, verified: true, criterion: 'Coverage criteria', quote: `Services meeting the documented criteria in ${policyRef} are eligible for coverage.` },
    { ref: `CARC ${s.carc} / RARC ${s.rarc}`, source: 'X12 External Code Lists', verified: true, criterion: 'Denial code definition', quote: s.reason },
    { ref: s.evidence[0][0], source: 'Patient chart (EHR)', verified: !(c.confidence < 0.6), criterion: 'Clinical support', quote: s.evidence[0][1] },
  ]
  const draft = processing ? null : { type: isCorrection ? 'correction' : 'appeal', content: c.letter, citations, has_unverified_citation: citations.some((x) => !x.verified), corrected_claim_ref: isCorrection ? `${c.case_id}-R1` : null }
  const top = Math.max(0.5, c.poverturn)
  const hypotheses = processing ? [] : [
    { type: s.hypothesis, description: s.hypothesisText, llm_confidence: Math.min(0.95, top + 0.05), rule_score: top, prior_score: Math.max(0.3, top - 0.12), combined_score: top, fix_path: s.fixPath, evidence_for: s.evidence.map(([t]) => t), evidence_against: [], data_source: 'llm', rule_evidence: [`CARC ${s.carc} maps to ${s.category.replace(/_/g, ' ')}`, `${s.evidence.length} supporting documents found`], prior_note: `${c.payer} overturns ${Math.round(top * 100)}% of similar ${s.category.replace(/_/g, ' ')} denials` },
    { type: s.alt[0], description: s.alt[1], llm_confidence: 0.32, rule_score: 0.28, prior_score: 0.3, combined_score: Math.round((top - 0.3) * 100) / 100, fix_path: s.alt[2], evidence_for: [s.evidence[s.evidence.length - 1][0]], evidence_against: [s.evidence[0][0]], data_source: 'rule', rule_evidence: ['Secondary pattern match'], prior_note: '' },
  ]
  const lineCents = Math.round(c.billed_cents * 0.82)
  return {
    case_id: c.case_id, state, category: s.category, payer: c.payer,
    billed_cents: c.billed_cents, amount_cents: c.billed_cents, paid_cents: c.paid_cents,
    denial_reason: `CARC ${s.carc} / RARC ${s.rarc} — ${s.reason}`,
    root_cause: processing ? null : { finding: s.hypothesisText, fix_path: s.fixPath },
    appeal_letter: draft?.content ?? null,
    citations: draft ? citations : [],
    has_unverified_citation: draft?.has_unverified_citation ?? false,
    draft,
    evidence: s.evidence.map(([title, text], i) => ({ title, text, type: i === 0 ? 'clinical_note' : i === 1 ? 'document' : 'record', source: i === 0 ? 'Epic — encounter notes' : 'Document management' })),
    service_lines: [
      { line: 1, procedure_code: s.cpt, description: s.cptDesc, units: 1, billed_cents: lineCents, denied_cents: lineCents, carc: s.carc, rarc: s.rarc },
      { line: 2, procedure_code: s.claimType === 'institutional' ? '0360' : '99000', description: s.claimType === 'institutional' ? 'Operating room services' : 'Specimen handling', units: 1, billed_cents: c.billed_cents - lineCents, denied_cents: c.billed_cents - lineCents, carc: s.carc, rarc: s.rarc },
    ],
    diagnosis_codes: s.dx,
    coding_issues: s.coding ? [s.coding] : [],
    confidence: processing ? null : c.confidence,
    deadline_at: new Date(c.deadline_at).toISOString(),
    filing_deadline: new Date(c.deadline_at).toISOString(),
    deadline_tier: tier(c.deadline_at),
    mode: c.mode,
    escalated: c.billed_cents > 1_000_000,
    needs_more_info: false,
    requires_clinical_signoff: s.category === 'medical_necessity' || s.category === 'experimental',
    ari_case_ref: s.source === 'prior_auth' ? ariRef(c) : null,
    review: c.review,
    submission_ref: c.submission_ref,
    payer_status: c.state === 'resolved_paid' ? 'PAID' : c.state === 'resolved_denied_again' ? 'DENIED' : c.state === 'submitted' ? 'IN_REVIEW' : null,
    stages: { classify: { done: true }, root_cause: { done: !processing }, draft: { done: !processing } },
    audit_trail: c.audit,
    hypotheses,
    selected_hypothesis_type: processing ? null : s.hypothesis,
    poverturn_score: processing ? null : Math.round(c.billed_cents * c.poverturn),
    eva_context: { coverage_status: s.category === 'eligibility' ? 'active at check-in' : 'active', network_status: s.category === 'out_of_network' ? 'out of network' : 'in network', plan: `${c.payer} PPO`, verified_at: new Date(c.created_at - 6 * 24 * HOUR).toISOString() },
    clara_context: { auth_present: s.source === 'prior_auth' && s.category !== 'missing_documentation', prior_rejections: s.category === 'duplicate' ? [{ code: 'A7:18' }] : [], claim_id: `CLM-${c.case_id.slice(-5)}`, claim_type: s.claimType, submitted_at: new Date(c.created_at - 3 * 24 * HOUR).toISOString() },
    ari_context: s.source === 'prior_auth' ? { pa_case: ariRef(c), pa_status: 'denied', authorization_number: s.category === 'missing_documentation' ? 'A-55120873' : undefined, payer_reference: `PA${String(c.billed_cents).slice(0, 7)}` } : null,
    patient_id: c.patient_id, patient_display_name: c.patient_display_name, denial_source: s.source, claim_type: s.claimType,
  }
}

function find(req: DemoRequest) {
  return cases.find((c) => c.case_id === req.params.id)
}

const notFound = () => reply(404, { detail: 'Denial case not found' })
const reviewer = () => localStorage.getItem('victor_dev_user') || 'denials@healtheon.ai'

function log(c: Case, event: string, payload: unknown, agent = reviewer()) {
  c.audit.push({ timestamp: new Date().toISOString(), agent, event, payload })
}

let submissionSeq = 702400
function approve(c: Case, edited: boolean, extra: Rec = {}) {
  c.state = 'submitted'
  c.review = { decision: edited ? 'edit_approve' : 'approve', reviewer: reviewer(), decided_at: new Date().toISOString(), ...extra }
  c.submission_ref = `CH-APL-${submissionSeq++}`
  log(c, edited ? 'edited_and_approved' : 'approved', extra.clinical_signoff_by ? { clinical_signoff_by: extra.clinical_signoff_by } : null)
  log(c, 'submitted', { submission_ref: c.submission_ref }, 'victor')
}

const isOpen = (c: Case) => c.state === 'pending_human_review'

defineRoutes([
  {
    method: 'get', path: '/api/denials/queue',
    handle: ({ query }) => cases
      .filter(isOpen)
      .filter((c) => !query.mode || c.mode === query.mode)
      .filter((c) => !query.category || c.s.category === query.category)
      .filter((c) => !query.payer || c.payer === query.payer)
      .filter((c) => !query.min_cents || c.billed_cents >= Number(query.min_cents))
      .filter((c) => !query.max_cents || c.billed_cents <= Number(query.max_cents))
      .sort((a, b) => a.deadline_at - b.deadline_at)
      .map(queueItem),
  },
  {
    method: 'get', path: '/api/denials/alerts',
    handle: () => cases
      .filter((c) => isOpen(c) && tier(c.deadline_at) !== 'ok')
      .sort((a, b) => a.deadline_at - b.deadline_at)
      .map((c) => ({ case_id: c.case_id, tier: tier(c.deadline_at), deadline_at: new Date(c.deadline_at).toISOString(), hours_remaining: Math.round(((c.deadline_at - Date.now()) / HOUR) * 10) / 10, payer: c.payer, billed_cents: c.billed_cents, patient_display_name: c.patient_display_name })),
  },
  {
    method: 'get', path: '/api/denials/analytics',
    handle: () => {
      const count = (st: string) => cases.filter((c) => c.state === st).length
      const paid = count('resolved_paid')
      const again = count('resolved_denied_again')
      const byCategory: Record<string, number> = {}
      const byPayer: Record<string, number> = {}
      for (const c of cases) {
        byCategory[c.s.category] = (byCategory[c.s.category] ?? 0) + 1
        byPayer[c.payer] = (byPayer[c.payer] ?? 0) + 1
      }
      const preventable = cases.filter((c) => c.s.fixPath === 'CORRECT_AND_RESUBMIT' || c.s.category === 'missing_documentation').length
      return {
        total_cases: cases.length, resolved_paid: paid, resolved_denied_again: again, written_off: count('written_off'),
        overturn_rate: paid + again ? Math.round((paid / (paid + again)) * 100) / 100 : 0,
        preventable_rate: Math.round((preventable / cases.length) * 100) / 100,
        recovery_cents: cases.reduce((sum, c) => sum + (c.state === 'resolved_paid' ? c.paid_cents ?? 0 : 0), 0),
        queue_depth: cases.filter(isOpen).length,
        by_category: byCategory, by_payer: byPayer,
        override_rates: { medical_necessity: 0.18, coding_error: 0.06, bundling: 0.11, missing_documentation: 0.09, experimental: 0.31, eligibility: 0.04 },
        suspended_categories: ['experimental'],
        recurring_findings: [
          { finding: 'E/M visits billed with same-day procedures are missing modifier 25', recommendation: 'Add a Cody pre-submit rule for 99212–99215 with minor procedures', count: 7 },
          { finding: 'Lumbar MRI PA requests sent without conservative-therapy notes', recommendation: 'Have Ari attach PT notes automatically for CPT 72148/72158', count: 5 },
          { finding: 'Retro-terminated coverage not caught before claim submission', recommendation: 'Re-run Eva eligibility 48h before claim drop for therapy series', count: 3 },
        ],
      }
    },
  },
  {
    method: 'get', path: '/api/denials/ops',
    handle: () => {
      const byState: Record<string, number> = {}
      for (const c of cases) {
        const st = liveState(c).state
        byState[st] = (byState[st] ?? 0) + 1
      }
      return {
        cases_by_state: byState,
        queue_depth: cases.filter(isOpen).length,
        deadline_alerts: cases.filter((c) => isOpen(c) && tier(c.deadline_at) !== 'ok').length,
        override_rates: { medical_necessity: 0.18, coding_error: 0.06, bundling: 0.11 },
      }
    },
  },
  {
    method: 'post', path: '/api/denials/bulk-approve',
    handle: ({ body }) => {
      const ids: string[] = Array.isArray(body?.case_ids) ? body.case_ids : []
      const failed: string[] = []
      let approved = 0
      for (const id of ids) {
        const c = cases.find((x) => x.case_id === id)
        if (!c || !isOpen(c) || liveState(c).processing) { failed.push(id); continue }
        approve(c, false, { bulk: true })
        approved++
      }
      return { approved, failed }
    },
  },
  { method: 'get', path: '/api/denials/:id', handle: (req) => { const c = find(req); return c ? detail(c) : notFound() } },
  { method: 'get', path: '/api/denials/:id/audit', handle: (req) => { const c = find(req); return c ? c.audit : notFound() } },
  {
    method: 'post', path: '/api/denials/:id/decision',
    handle: (req) => {
      const c = find(req)
      if (!c) return notFound()
      if (!isOpen(c) || liveState(c).processing) return reply(409, { detail: 'This case is not at the review gate.' })
      const { decision, reason, edits, clinical_signoff_by } = req.body ?? {}
      if (decision === 'reject') {
        c.state = 'rejected_reassigned'
        c.review = { decision: 'reject', reviewer: reviewer(), reason: reason || 'Rejected by reviewer', decided_at: new Date().toISOString() }
        log(c, 'rejected', { reason: c.review.reason })
      } else {
        const edited = decision === 'edit_approve' && typeof edits?.content === 'string'
        if (edited) c.letter = edits.content
        approve(c, edited, clinical_signoff_by ? { clinical_signoff_by } : {})
      }
      return detail(c)
    },
  },
  {
    method: 'post', path: '/api/denials/:id/recheck',
    handle: (req) => {
      const c = find(req)
      if (!c) return notFound()
      if (c.state === 'submitted') {
        const denied = c.confidence < 0.55
        c.state = denied ? 'resolved_denied_again' : 'resolved_paid'
        c.paid_cents = denied ? 0 : Math.round(c.billed_cents * 0.86)
        log(c, 'payer_status', { status: denied ? 'DENIED' : 'PAID', paid_cents: c.paid_cents }, 'victor')
      }
      return detail(c)
    },
  },
  {
    method: 'post', path: '/api/denials/:id/writeoff',
    handle: (req) => {
      const c = find(req)
      if (!c) return notFound()
      c.state = 'written_off'
      c.paid_cents = 0
      c.review = { ...(c.review ?? {}), decision: 'write_off', reason: req.body?.reason || 'Written off', reviewer: reviewer() }
      log(c, 'written_off', { reason: req.body?.reason ?? '' })
      return detail(c)
    },
  },
  {
    method: 'post', path: '/api/denials/:id/submit-to-ch',
    handle: (req) => {
      const c = find(req)
      if (!c) return notFound()
      const ref = `CHP-${Date.now().toString(36).toUpperCase()}`
      log(c, 'submitted_to_ch_portal', { submission_ref: ref }, 'victor')
      return { submission_ref: ref }
    },
  },
  {
    method: 'post', path: '/api/denials/:id/route',
    handle: (req) => {
      const c = find(req)
      if (!c) return notFound()
      const h = { id: `HO-${Date.now().toString(36)}`, case_id: c.case_id, to_agent: req.body?.to_agent ?? 'ari', reason: req.body?.reason ?? '', status: 'pending', created_at: new Date().toISOString() }
      handoffs.set(c.case_id, [h, ...(handoffs.get(c.case_id) ?? [])])
      log(c, 'routed', { to_agent: h.to_agent, reason: h.reason })
      return h
    },
  },
  { method: 'get', path: '/api/denials/:id/handoffs', handle: (req) => (find(req) ? handoffs.get(req.params.id) ?? [] : notFound()) },
])
