/**
 * Zod schemas for the Victor (denials reviewer) API. Mirrors Victor/api/service.py.
 * Defensive (.passthrough(), nullable/optional) so demo data shape drift degrades
 * rather than throws — matching the existing Ari/Cody schema conventions.
 */
import { z } from 'zod'

// ── Queue item (GET /api/denials/queue) ─────────────────────────────────────

export const zVictorQueueItem = z
  .object({
    case_id: z.string(),
    state: z.string(),
    category: z.string().nullable().optional(),
    payer: z.string().nullable().optional(),
    billed_cents: z.number().nullable().optional(),
    confidence: z.number().nullable().optional(),   // 0–1
    deadline_at: z.string().nullable().optional(),  // ISO-8601
    deadline_tier: z.string().nullable().optional(), // critical | warning | ok
    mode: z.string().nullable().optional(),          // copilot | autopilot
    ari_case_ref: z.string().nullable().optional(),
    assigned_to: z.string().nullable().optional(),
    // Priority triage fields
    poverturn_score: z.number().nullable().optional(),
    top_hypothesis: z.string().nullable().optional(),
    top_hypothesis_fix_path: z.string().nullable().optional(),
    top_hypothesis_score: z.number().nullable().optional(),
    // Denial origin — "prior_auth" (Ari SA-6) | "clearinghouse" (CH claim deny)
    denial_source: z.string().nullable().optional(),
    // Patient identity
    patient_id: z.string().nullable().optional(),
    patient_display_name: z.string().nullable().optional(),
    // Claim form type — professional | institutional | dental
    claim_type: z.string().nullable().optional(),
    // True while the Victor pipeline is still running (not yet at the human gate)
    processing: z.boolean().nullable().optional(),
  })
  .passthrough()

export const zVictorQueue = z.array(zVictorQueueItem)

// ── Hypothesis (abductive root-cause candidate) ───────────────────────────────

export const zHypothesis = z
  .object({
    type: z.string(),
    description: z.string(),
    llm_confidence: z.number().default(0.5),
    rule_score: z.number().default(0.5),
    prior_score: z.number().default(0.5),
    combined_score: z.number().default(0.5),
    fix_path: z.string().default('APPEAL'),
    evidence_for: z.array(z.string()).default([]),
    evidence_against: z.array(z.string()).default([]),
    data_source: z.string().default('rule'), // "llm" | "rule" | "eva" | "clara"
    // Score provenance — surfaces which predicates fired (mirrors Ari SA-3 per-criterion)
    rule_evidence: z.array(z.string()).default([]),
    prior_note: z.string().default(''),
  })
  .passthrough()

// ── Citation ─────────────────────────────────────────────────────────────────

export const zVictorCitation = z
  .object({
    ref: z.string(),
    text: z.string().nullable().optional(),
    source: z.string().nullable().optional(),
    verified: z.boolean().nullable().optional(),
    criterion: z.string().nullable().optional(),
    quote: z.string().nullable().optional(),
  })
  .passthrough()

// ── Case detail (GET /api/denials/{id}) ──────────────────────────────────────

export const zVictorDraft = z
  .object({
    type: z.string(),           // appeal | correction
    content: z.string(),        // the full letter / correction summary
    citations: z.array(zVictorCitation).default([]),
    has_unverified_citation: z.boolean().default(false),
    corrected_claim_ref: z.string().nullable().optional(),
  })
  .passthrough()

export const zVictorCaseDetail = z
  .object({
    case_id: z.string(),
    state: z.string(),
    category: z.string().nullable().optional(),
    payer: z.string().nullable().optional(),
    billed_cents: z.number().nullable().optional(),
    paid_cents: z.number().nullable().optional(),
    denial_reason: z.string().nullable().optional(),
    root_cause: z.union([z.string(), z.record(z.string(), z.any()), z.null()]).optional(),
    // Top-level aliases (convenience)
    appeal_letter: z.string().nullable().optional(),
    citations: z.array(zVictorCitation).default([]),
    has_unverified_citation: z.boolean().default(false),
    // Full nested draft object
    draft: zVictorDraft.nullable().optional(),
    // Clinical context
    evidence: z.array(z.record(z.string(), z.any())).default([]),
    service_lines: z.array(z.record(z.string(), z.any())).default([]),
    diagnosis_codes: z.array(z.string()).default([]),
    coding_issues: z.array(z.record(z.string(), z.any())).default([]),
    confidence: z.number().nullable().optional(),
    deadline_at: z.string().nullable().optional(),
    filing_deadline: z.string().nullable().optional(),
    deadline_tier: z.string().nullable().optional(),
    amount_cents: z.number().nullable().optional(),
    mode: z.string().nullable().optional(),
    escalated: z.boolean().default(false),
    needs_more_info: z.boolean().default(false),
    needs_more_info_reason: z.string().nullable().optional(),
    requires_clinical_signoff: z.boolean().default(false),
    ari_case_ref: z.string().nullable().optional(),
    review: z.record(z.string(), z.any()).nullable().optional(),
    submission_ref: z.string().nullable().optional(),
    payer_status: z.string().nullable().optional(),
    stages: z.record(z.string(), z.any()).default({}),
    audit_trail: z.array(z.record(z.string(), z.any())).default([]),
    // Abductive root-cause fields
    hypotheses: z.array(zHypothesis).default([]),
    selected_hypothesis_type: z.string().nullable().optional(),
    poverturn_score: z.number().nullable().optional(),
    eva_context: z.record(z.string(), z.any()).nullable().optional(),
    clara_context: z.record(z.string(), z.any()).nullable().optional(),
    ari_context: z.record(z.string(), z.any()).nullable().optional(),
  })
  .passthrough()

// ── Audit entry (GET /api/denials/{id}/audit) ─────────────────────────────────

export const zVictorAuditEntry = z
  .object({
    timestamp: z.string().nullable().optional(),
    agent: z.string().nullable().optional(),
    event: z.string().nullable().optional(),
    payload: z.any().optional(),
  })
  .passthrough()

export const zVictorAudit = z.array(zVictorAuditEntry)

// ── Alerts (GET /api/denials/alerts) ─────────────────────────────────────────

export const zVictorAlert = z
  .object({
    case_id: z.string(),
    tier: z.string().nullable().optional(),   // critical | warning
    deadline_at: z.string().nullable().optional(),
    hours_remaining: z.number().nullable().optional(),
    payer: z.string().nullable().optional(),
    billed_cents: z.number().nullable().optional(),
  })
  .passthrough()

export const zVictorAlerts = z.array(zVictorAlert)

// ── Analytics (GET /api/denials/analytics) ───────────────────────────────────

export const zVictorAnalytics = z
  .object({
    total_cases: z.number().catch(0),
    resolved_paid: z.number().catch(0),
    resolved_denied_again: z.number().catch(0),
    written_off: z.number().catch(0),
    overturn_rate: z.number().catch(0),
    preventable_rate: z.number().catch(0),
    recovery_cents: z.number().catch(0),
    queue_depth: z.number().catch(0),
    by_category: z.record(z.string(), z.number()).catch({}),
    by_payer: z.record(z.string(), z.number()).catch({}),
    override_rates: z.record(z.string(), z.number()).catch({}),
    suspended_categories: z.array(z.string()).catch([]),
    recurring_findings: z.array(z.record(z.string(), z.any())).catch([]),
  })
  .passthrough()

// ── Ops (GET /api/denials/ops) ───────────────────────────────────────────────

export const zVictorOps = z
  .object({
    cases_by_state: z.record(z.string(), z.number()).catch({}),
    queue_depth: z.number().catch(0),
    deadline_alerts: z.number().catch(0),
    override_rates: z.record(z.string(), z.number()).catch({}),
  })
  .passthrough()

// ── Decision request ─────────────────────────────────────────────────────────

export const zDecisionRequest = z.object({
  decision: z.enum(['approve', 'edit_approve', 'reject']),
  reason: z.string().optional(),
  edits: z.record(z.string(), z.any()).optional(),
  clinical_signoff_by: z.string().optional(),
})

// ── Exported types ────────────────────────────────────────────────────────────

export type VictorQueueItem = z.infer<typeof zVictorQueueItem>
export type VictorQueue = z.infer<typeof zVictorQueue>
export type Hypothesis = z.infer<typeof zHypothesis>
export type VictorDraft = z.infer<typeof zVictorDraft>
export type VictorCaseDetail = z.infer<typeof zVictorCaseDetail>
export type VictorAuditEntry = z.infer<typeof zVictorAuditEntry>
export type VictorAlerts = z.infer<typeof zVictorAlerts>
export type VictorAnalytics = z.infer<typeof zVictorAnalytics>
export type VictorOps = z.infer<typeof zVictorOps>
export type DecisionRequest = z.infer<typeof zDecisionRequest>
