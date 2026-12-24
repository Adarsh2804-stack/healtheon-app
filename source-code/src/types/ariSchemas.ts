/**
 * Zod schemas for the Ari (prior-auth) API. Mirrors app/api/schemas/ari.py.
 * Defensive (.passthrough(), nullable/optional) so demo data shape drift degrades
 * rather than throws — matching the existing Cody schema conventions.
 */
import { z } from 'zod'

export const zAriQueueItem = z
  .object({
    patient_id: z.string(),
    patient_label: z.string(),
    service: z.string().nullable().optional(),
    cpt: z.string().nullable().optional(),
    payer: z.string().nullable().optional(),
    routing: z.string().nullable().optional(),
    score: z.number().nullable().optional(),
    queue_age_seconds: z.number().nullable().optional(),
    thread_id: z.string().nullable().optional(),
  })
  .passthrough()

export const zAriQueue = z
  .object({ items: z.array(zAriQueueItem), total: z.number() })
  .passthrough()

export const zAriCaseListItem = z
  .object({
    patient_id: z.string(),
    patient_label: z.string(),
    status: z.string(),
    routing: z.string().nullable().optional(),
    score: z.number().nullable().optional(),
    payer: z.string().nullable().optional(),
    cpt: z.string().nullable().optional(),
  })
  .passthrough()

export const zAriCaseList = z
  .object({ items: z.array(zAriCaseListItem), total: z.number() })
  .passthrough()

export const zCriterion = z
  .object({
    id: z.string().optional(),
    criterion_id: z.string().optional(),
    label: z.string().optional(),
    verdict: z.string().optional(),
    confidence: z.number().nullable().optional(),
    evidence: z.string().nullable().optional(),
    documented: z.boolean().nullable().optional(),
    weight: z.number().nullable().optional(),
    criticality: z.string().nullable().optional(),            // Blocking | Required | Supporting
    evidence_required: z.array(z.string()).nullable().optional(),
  })
  .passthrough()

const zDocItem = z
  .object({
    section: z.string(),
    doc: z.string(),
    short_doc: z.string().nullable().optional(),
    criticality: z.string().nullable().optional(),
    kind: z.string().nullable().optional(),                   // attached | documentation_gap | judgment_gate
    detail: z.string().nullable().optional(),
  })
  .passthrough()

export const zPacketReview = z
  .object({
    completeness: z.number().nullable().optional(),
    attached: z.array(zDocItem).default([]),
    missing: z.array(zDocItem).default([]),
  })
  .passthrough()

export const zRoutingDecision = z
  .object({
    routing: z.string(),
    label: z.string().nullable().optional(),
    reason: z.string().nullable().optional(),
    auto_submit: z.boolean().nullable().optional(),
  })
  .passthrough()

export const zAriCaseDetail = z
  .object({
    patient_id: z.string(),
    patient_label: z.string(),
    status: z.string(),
    routing: z.string().nullable().optional(),
    score: z.number().nullable().optional(),
    necessity_met: z.boolean().nullable().optional(),
    engine: z.string().nullable().optional(),
    payer: z.string().nullable().optional(),
    plan: z.string().nullable().optional(),
    policy: z.string().nullable().optional(),
    cpt: z.string().nullable().optional(),
    cpt_desc: z.string().nullable().optional(),
    icd: z.array(z.string()).default([]),
    thread_id: z.string().nullable().optional(),
    stages: z.record(z.string(), z.any()).default({}),
    events: z.array(z.record(z.string(), z.any())).default([]),
    packet_review: zPacketReview.nullable().optional(),
    routing_decision: zRoutingDecision.nullable().optional(),
    threshold: z.number().nullable().optional(),
    llm_capable: z.boolean().nullable().optional(),   // can this case re-run under the LLM engine?
    llm_status: z.string().nullable().optional(),     // "unavailable" when OPENROUTER_API_KEY is unset
  })
  .passthrough()

export const zAriAnalytics = z
  .object({
    total_cases: z.number().catch(0),
    pa_required: z.number().catch(0),
    no_pa: z.number().catch(0),
    awaiting: z.number().catch(0),
    submitted: z.number().catch(0),
    approved: z.number().catch(0),
    denied: z.number().catch(0),
    approval_rate: z.number().catch(0),
    touchless_rate: z.number().catch(0),
    routing_mix: z.record(z.string(), z.number()).catch({}),
    payer_mix: z.record(z.string(), z.number()).catch({}),
    denial_reasons: z.array(z.object({ reason: z.string(), count: z.number() })).catch([]),
    recent: z.array(z.record(z.string(), z.any())).catch([]),
  })
  .passthrough()

export type AriAnalytics = z.infer<typeof zAriAnalytics>
export type AriQueueItem = z.infer<typeof zAriQueueItem>
export type AriQueue = z.infer<typeof zAriQueue>
export type AriCaseListItem = z.infer<typeof zAriCaseListItem>
export type AriCaseList = z.infer<typeof zAriCaseList>
export type AriCaseDetail = z.infer<typeof zAriCaseDetail>
export type AriCriterion = z.infer<typeof zCriterion>
