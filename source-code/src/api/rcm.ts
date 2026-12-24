/**
 * RCM pipeline timeline API — /api/rcm/patients endpoints.
 * Aggregates Eva + Cody + Ari + Clara job status plus Victor denial cases
 * into a per-patient journey view.
 */
import { request } from './client'
import { z } from 'zod'

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

export const zPipelineJob = z.object({
  id: z.string(),
  kind: z.string(),
  status: z.string(),
  created_at: z.string().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
})

export const zVictorCaseSummary = z.object({
  case_id: z.string(),
  category: z.string().nullable().optional(),
  amount_cents: z.number().nullable().optional(),
  confidence_band: z.string().nullable().optional(),
  filing_deadline: z.string().nullable().optional(),
  mode: z.string().nullable().optional(),
})

export const zPipelineStep = z.union([
  z.object({
    agent: z.enum(['eva', 'cody', 'ari', 'clara']),
    label: z.string(),
    status: z.string(),
    started_at: z.string().nullable().optional(),
    updated_at: z.string().nullable().optional(),
    jobs: z.array(zPipelineJob).default([]),
  }),
  z.object({
    agent: z.literal('victor'),
    label: z.string(),
    status: z.string(),
    cases: z.array(zVictorCaseSummary).default([]),
  }),
])

export const zPatientTimeline = z.object({
  patient_id: z.string(),
  overall_status: z.string(),
  steps: z.array(zPipelineStep),
})

export const zPatientSummary = z.object({
  patient_id: z.string(),
  agents: z.record(z.string(), z.string()),
  last_updated: z.string().nullable().optional(),
})

export const zPatientList = z.array(zPatientSummary)

export type PipelineJob = z.infer<typeof zPipelineJob>
export type PipelineStep = z.infer<typeof zPipelineStep>
export type PatientTimeline = z.infer<typeof zPatientTimeline>
export type PatientSummary = z.infer<typeof zPatientSummary>

// ---------------------------------------------------------------------------
// API functions
// ---------------------------------------------------------------------------

/** GET /api/rcm/patients — list all patients with per-agent status summary. */
export async function getRcmPatients(): Promise<PatientSummary[]> {
  return zPatientList.parse(await request<unknown>('get', '/api/rcm/patients'))
}

/** GET /api/rcm/patients/{patient_id}/timeline — full pipeline journey. */
export async function getPatientTimeline(patientId: string): Promise<PatientTimeline> {
  return zPatientTimeline.parse(
    await request<unknown>('get', `/api/rcm/patients/${encodeURIComponent(patientId)}/timeline`)
  )
}
