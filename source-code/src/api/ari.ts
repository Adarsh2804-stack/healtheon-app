/**
 * Typed Ari (prior-auth) API. One function per demo data endpoint, Zod-validated.
 * Mirrors app/api/routers/ari.py.
 */
// Ari uses its own client and job poller (answered from the in-browser demo data).
import { request, pollJob } from './ariClient'
import {
  zAriAnalytics,
  zAriCaseDetail,
  zAriCaseList,
  zAriQueue,
  type AriAnalytics,
  type AriCaseDetail,
  type AriCaseList,
  type AriQueue,
} from '../types/ariSchemas'
import { zJobRef, type JobStatus } from '../types/jobSchemas'

/** GET /api/ari/analytics — prior-auth dashboard aggregates, at an optional nurse threshold. */
export async function getAriAnalytics(threshold?: number | null): Promise<AriAnalytics> {
  const q = threshold != null ? `?threshold=${threshold}` : ''
  return zAriAnalytics.parse(await request<unknown>('get', `/api/ari/analytics${q}`))
}

/** GET /api/ari/queue — cases parked at the human GO/NO-GO gate, routed at the nurse threshold. */
export async function getAriQueue(threshold?: number | null): Promise<AriQueue> {
  const q = threshold != null ? `?threshold=${threshold}` : ''
  return zAriQueue.parse(await request<unknown>('get', `/api/ari/queue${q}`))
}

/** GET /api/ari/cases — all Ari cases (history). */
export async function getAriCases(): Promise<AriCaseList> {
  return zAriCaseList.parse(await request<unknown>('get', '/api/ari/cases'))
}

/** GET /api/ari/cases/:id — full SA-1..SA-6 trace, at an optional nurse threshold + engine. */
export async function getAriCase(
  patientId: string, threshold?: number | null, useLlm?: boolean,
): Promise<AriCaseDetail> {
  const p = new URLSearchParams()
  if (threshold != null) p.set('threshold', String(threshold))
  if (useLlm) p.set('engine', 'llm')
  const q = p.toString() ? `?${p.toString()}` : ''
  return zAriCaseDetail.parse(await request<unknown>('get', `/api/ari/cases/${patientId}${q}`))
}

/** POST /api/ari/cases/:id/run — start SA-1..SA-3 to the human gate; polls to completion. */
export async function runAriCase(patientId: string): Promise<JobStatus> {
  const ref = zJobRef.parse(
    await request<unknown>('post', `/api/ari/cases/${patientId}/run`, { data: {} })
  )
  return pollJob(ref.job_id)
}

/** POST /api/ari/cases/:id/decision — record GO/NO_GO and run SA-4..SA-6; polls to completion. */
export async function decideAriCase(
  patientId: string,
  decision: 'GO' | 'NO_GO',
  decidedBy?: string
): Promise<JobStatus> {
  const ref = zJobRef.parse(
    await request<unknown>('post', `/api/ari/cases/${patientId}/decision`, {
      data: { decision, decided_by: decidedBy },
    })
  )
  return pollJob(ref.job_id)
}

/** POST /api/ari/cases/:id/recheck — re-poll Clearing_House and resolve (SA-5 → SA-6). */
export async function recheckAriCase(patientId: string): Promise<unknown> {
  return request<unknown>('post', `/api/ari/cases/${patientId}/recheck`, { data: {} })
}

/** POST /api/ari/demo/reset — rewind the six demo cases to the human gate (Reset demo). */
export async function resetAriDemo(): Promise<{ cases: number; cleared: number }> {
  return request<{ cases: number; cleared: number }>('post', '/api/ari/demo/reset', { data: {} })
}

export interface ReAuthEscalation {
  patient_id: string
  victor_case_id?: string | null
  denial_case_id?: string | null
  pa_case_id?: string | null
  reason?: string | null
  detail?: string | null
  denial_reason?: string | null
  amount_cents?: number | null
  created_at?: string | null
  escalated_at?: string | null
}

/** GET /api/ari/re-auth-escalations — PA cases that Victor flagged for re-authorization. */
export async function getAriReAuthEscalations(): Promise<ReAuthEscalation[]> {
  return request<ReAuthEscalation[]>('get', '/api/ari/re-auth-escalations')
}
