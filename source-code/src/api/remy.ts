import { request } from './client'
import { pollJob } from './jobs'

export interface RAStage {
  key: string
  label: string
  state: 'pending' | 'running' | 'completed' | 'blocked' | 'failed'
  summary?: string
  outputs?: Record<string, unknown>
  issues?: Array<{ code: string; message: string }>
  completed_at?: string
}

export interface RemyQueueItem {
  batch_id: string
  remittance_id: string
  payer_id: string
  status: string
  amount: string
  claim_count: number
  eft_status: string
  blocking_issue_count: number
  approval_status?: string | null
  patient_display_name?: string
  source_patient_id?: string
  claim_id?: string
  payer_display_name?: string
  primary_diagnosis?: string
  patient_mrn?: string
  patient_slug?: string
  patient_identity_key?: string
  created_at?: string
  updated_at?: string
  source_kind?: string
  match_status?: string
  payer_icn?: string
  billed_amount?: string
  routing_outcome?: string | null
  pre_era?: boolean
}

export interface RemyBatchDetail {
  batch_id: string
  remittance_id: string
  payer_id: string
  status: string
  eft_status: string
  amount: string
  claim_count: number
  blocking_issues: Array<{ code: string; message: string; severity: string; resolved?: boolean }>
  posting_plan?: { posting_plan_id: string; ready_for_approval: boolean; blocking_issue_codes: string[]; total_entries_amount: string; entries: Array<{ entry_id: string; entry_type: string; amount: string; reason?: string | null }> } | null
  approval?: { decision: string; approved_by: string; comment?: string | null } | null
  posting_result?: { posting_batch_id: string; status: string; committed_entry_ids: string[] } | null
  routes: Array<{ route_id: string; target: string; status: string; amount: string; message?: string | null }>
  claim_case_ids: string[]
  events: Array<{ type: string; name: string; payload: Record<string, unknown> }>
  patient_display_name?: string
  source_patient_id?: string
  claim_id?: string
  payer_display_name?: string
  primary_diagnosis?: string
  display_label?: string
  stages?: RAStage[]
}

export interface RemyClaimDetail {
  claim_case_id: string
  batch_id: string
  match_status: string
  issues: Array<{ code: string; message: string; severity: string }>
  submitted_claim?: Record<string, unknown> | null
  payer_adjudication: Record<string, unknown>
  interpreted_adjudication?: Record<string, unknown> | null
  expected_reimbursement?: Record<string, unknown> | null
  variance?: Record<string, unknown> | null
  proposed_entries: Array<Record<string, unknown>>
  route_recommendations: Array<Record<string, unknown>>
  patient_display_name?: string
  source_patient_id?: string
  encounter_id?: string
  claim_id?: string
  payer_display_name?: string
  patient_slug?: string
  patient_mrn?: string
  display_label?: string
  claim_context?: {
    cosmo_claim_id?: string | null
    clearinghouse_claim_id?: string | null
    claim_type?: string | null
    submission_state?: string | null
    x12_control_number?: string | null
    payer_icn?: string | null
    billed_amount?: string | null
    service_line_count?: number
    cosmo_deep_link?: string | null
  }
  eligibility_context?: {
    eva_appointment_id?: string | null
    coverage_status?: string | null
    plan_name?: string | null
    network_status?: string | null
    copay?: string | null
    deductible_remaining?: string | null
    coinsurance?: string | null
    oop_remaining?: string | null
    pa_required?: boolean | null
    verification_status?: string | null
    updated_at?: string | null
    stale_warning?: string[]
    eva_deep_link?: string | null
    eva_comparison_status?: string | null
    eva_comparison_summary?: string | null
    authorization_source?: string | null
    authorization_verified?: boolean | null
  }
  match_evidence?: Array<Record<string, unknown>>
  line_match_evidence?: Array<Record<string, unknown>>
}

export async function getRemittances(): Promise<RemyQueueItem[]> {
  return request('get', '/api/remy/remittances')
}

export async function getRemittance(batchId: string): Promise<RemyBatchDetail> {
  return request('get', `/api/remy/remittances/${batchId}`)
}

export async function getRemyClaim(claimCaseId: string): Promise<RemyClaimDetail> {
  return request('get', `/api/remy/claims/${claimCaseId}`)
}

export async function startRemyScenario(scenario: string): Promise<RemyBatchDetail> {
  const payloadByScenario: Record<string, { event_id: string; remittance_id: string }> = {
    clean_full_payment: { event_id: 'evt-clean-1', remittance_id: 'remit-clean-1' },
    blocked_eft_mismatch: { event_id: 'evt-block-1', remittance_id: 'remit-block-1' },
    human_reject: { event_id: 'evt-reject-1', remittance_id: 'remit-reject-1' },
  }
  const ref = await request<{ job_id: string }>('post', '/api/remy/webhooks/era', { data: { scenario, ...payloadByScenario[scenario] } })
  const job = await pollJob(ref.job_id)
  return getRemittance(String((job.result as { batch_id?: string } | null)?.batch_id ?? `batch-${payloadByScenario[scenario].remittance_id}`))
}

export async function runRemittance(batchId: string): Promise<RemyBatchDetail> {
  const ref = await request<{ job_id: string }>('post', `/api/remy/remittances/${batchId}/run`)
  const job = await pollJob(ref.job_id)
  return getRemittance(String((job.result as { batch_id?: string } | null)?.batch_id ?? batchId))
}

export async function decideRemittance(batchId: string, decision: 'APPROVE' | 'REJECT', approvedBy: string, comment?: string): Promise<RemyBatchDetail> {
  const ref = await request<{ job_id: string }>('post', `/api/remy/remittances/${batchId}/decision`, { data: { decision, approved_by: approvedBy, comment } })
  const job = await pollJob(ref.job_id)
  return getRemittance(String((job.result as { batch_id?: string } | null)?.batch_id ?? batchId))
}

export async function resetRemyDemo(): Promise<RemyBatchDetail> {
  const ref = await request<{ job_id: string }>('post', '/api/remy/demo/reset')
  const job = await pollJob(ref.job_id)
  const batchId = String((job.result as { batch_id?: string } | null)?.batch_id ?? '')
  if (!batchId) throw new Error('Reset demo completed without a batch id')
  return getRemittance(batchId)
}
