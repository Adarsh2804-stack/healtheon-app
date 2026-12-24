/**
 * Zod schemas for Clara's claim-review job result (POST /api/clara/claims/:id/run
 * and /decision -> JobRef -> pollJob -> JobStatus.result). Mirrors the CH claim
 * request payload built by Clara's ch_claim_mapper (Task 6) and the review/decision
 * envelope produced by the co3_build / human_gate / co5_submit graph nodes (Tasks 7-8).
 */
import { z } from 'zod'

export const zDiagnosisEntry = z.object({
  code: z.string(),
  qualifier: z.string(),
})

export const zServiceLine = z.object({
  lineNumber: z.number(),
  procedureCode: z.string(),
  quantity: z.number(),
  billedAmount: z.string(),
  modifiers: z.array(z.string()).optional(),
  diagnosisPointers: z.array(z.number()).optional(),
  revenueCode: z.string().optional(),
})

export const zChClaimRequest = z.object({
  claimType: z.enum(['professional', 'institutional', 'dental']),
  payerId: z.string(),
  npi: z.string(),
  taxId: z.string(),
  memberId: z.string(),
  billedAmount: z.string(),
  dateOfService: z.string(),
  placeOfService: z.string().optional(),
  diagnoses: z.array(zDiagnosisEntry),
  serviceLines: z.array(zServiceLine),
  priorAuthNumber: z.string().optional(),
})

export const zClaraClaimReview = z.object({
  type: z.literal('claim_review'),
  claim_id: z.string(),
  patient_id: z.string(),
  claim_type: z.string(),
  built_claim: z.record(z.string(), z.unknown()).nullable(),
  ch_claim_request: zChClaimRequest.nullable(),
  prompt: z.string(),
  // Dual-claim (837I + 837P) fields — populated only when this patient has a
  // cosmo.charge_sheet_import row (consolidated flow); None for the legacy
  // professional-only single-claim flow.
  institutional_ch_claim_request: zChClaimRequest.nullable().optional(),
  professional_ch_claim_request: zChClaimRequest.nullable().optional(),
  x12_837i: z.string().nullable().optional(),
  x12_837p: z.string().nullable().optional(),
})
export type ClaraClaimReview = z.infer<typeof zClaraClaimReview>

export const zClaraJobResult = z.object({
  parked: z.boolean().optional(),
  // Set on POST /run when the claim already resolved on a prior call (e.g. this
  // page load is a refresh after APPROVE/REJECT) — the graph was NOT re-invoked,
  // so `review` is null here; the fields below carry what's needed to keep
  // rendering the 837P view instead of the review buttons.
  resolved: z.boolean().optional(),
  review: zClaraClaimReview.nullable().optional(),
  claim_type: z.string().nullable().optional(),
  built_claim: z.record(z.string(), z.unknown()).nullable().optional(),
  ch_claim_request: zChClaimRequest.nullable().optional(),
  decision: z.string().nullable().optional(),
  human_decision: z.string().nullable().optional(),
  submission_state: z.string().nullable().optional(),
  clearinghouse_ref: z.record(z.string(), z.unknown()).nullable().optional(),
  institutional_ch_claim_request: zChClaimRequest.nullable().optional(),
  professional_ch_claim_request: zChClaimRequest.nullable().optional(),
  x12_837i: z.string().nullable().optional(),
  x12_837p: z.string().nullable().optional(),
  institutional_clearinghouse_ref: z.record(z.string(), z.unknown()).nullable().optional(),
  professional_clearinghouse_ref: z.record(z.string(), z.unknown()).nullable().optional(),
  institutional_submission_state: z.string().nullable().optional(),
  professional_submission_state: z.string().nullable().optional(),
  emit: z.array(z.string()).optional(),
  already_resolved: z.boolean().optional(),
})
export type ClaraJobResult = z.infer<typeof zClaraJobResult>

/** One row of GET /api/clara/claims — a patient Clara has processed at least once. */
export const zClaraClaimListItem = z.object({
  claim_id: z.string().nullable(),
  patient_id: z.string(),
  patient_label: z.string(),
  claim_type: z.string().nullable(),
  total_charge: z.string().nullable(),
  human_decision: z.string().nullable(),
  submission_state: z.string().nullable(),
})
export type ClaraClaimListItem = z.infer<typeof zClaraClaimListItem>

export const zClaraClaimsList = z.object({
  items: z.array(zClaraClaimListItem),
  total: z.number(),
})
export type ClaraClaimsList = z.infer<typeof zClaraClaimsList>

/** One row of GET /api/clara/patients/ready — a Cody-coded patient Clara hasn't run yet. */
export const zClaraReadyPatient = z.object({
  patient_id: z.string(),
  patient_label: z.string(),
  claim_id: z.string(),
  /** True = real Cody pipeline completed; False = demo seed data only */
  pipeline_coded: z.boolean().optional(),
})
export type ClaraReadyPatient = z.infer<typeof zClaraReadyPatient>

export const zClaraReadyPatientsList = z.object({
  items: z.array(zClaraReadyPatient),
  total: z.number(),
})
export type ClaraReadyPatientsList = z.infer<typeof zClaraReadyPatientsList>

// Backward-compat aliases for any code still referencing Cosmo types
export const zCosmoClaimReview = zClaraClaimReview
export type CosmoClaimReview = ClaraClaimReview
export const zCosmoJobResult = zClaraJobResult
export type CosmoJobResult = ClaraJobResult
export const zCosmoClaimListItem = zClaraClaimListItem
export type CosmoClaimListItem = ClaraClaimListItem
export const zCosmoClaimsList = zClaraClaimsList
export type CosmoClaimsList = ClaraClaimsList
export const zCosmoReadyPatient = zClaraReadyPatient
export type CosmoReadyPatient = ClaraReadyPatient
export const zCosmoReadyPatientsList = zClaraReadyPatientsList
export type CosmoReadyPatientsList = ClaraReadyPatientsList
