/**
 * Clara (claims creation/scrubbing/submission) API layer. Clara's router is
 * mounted directly into the main app (app/main.py) — NOT a separate deployable
 * like Ari — so its jobs live in the SAME job table as Cody's
 * and are served at the same GET /api/jobs/:id (+ /ws) endpoint. That means the
 * correct poller to reuse is `frontend/src/api/jobs.ts`'s `pollJob` (WebSocket-
 * push against the main app), NOT `ariClient.ts`'s interval poller — that one
 * targets `/api/ari/jobs/:id` on the Ari-scoped client, which is namespaced for
 * Ari's separate deployment and would be the wrong endpoint for Clara jobs.
 */
import { request } from './client'
import { pollJob } from './jobs'
import { zJobRef } from '../types/jobSchemas'
import {
  zClaraJobResult, type ClaraJobResult,
  zClaraClaimsList, type ClaraClaimsList,
  zClaraReadyPatientsList, type ClaraReadyPatientsList,
} from '../types/claraSchemas'

/** GET /api/clara/claims — every patient Clara has processed at least once. */
export async function getClaraClaims(): Promise<ClaraClaimsList> {
  return zClaraClaimsList.parse(await request<unknown>('get', '/api/clara/claims'))
}

/** GET /api/clara/patients/ready — Cody-coded patients Clara hasn't run yet. */
export async function getClaraReadyPatients(): Promise<ClaraReadyPatientsList> {
  return zClaraReadyPatientsList.parse(await request<unknown>('get', '/api/clara/patients/ready'))
}

export async function runClaraClaim(claimId: string, patientId: string): Promise<ClaraJobResult> {
  const ref = zJobRef.parse(
    await request<unknown>('post', `/api/clara/claims/${claimId}/run`, { data: { patient_id: patientId } })
  )
  const job = await pollJob(ref.job_id)
  if (job.status === 'FAILED') throw new Error(job.error?.split('\n')[0] || 'Clara run failed')
  return zClaraJobResult.parse(job.result)
}

export async function decideClaraClaim(
  claimId: string,
  decision: 'APPROVE' | 'REJECT'
): Promise<ClaraJobResult> {
  const ref = zJobRef.parse(
    await request<unknown>('post', `/api/clara/claims/${claimId}/decision`, { data: { decision } })
  )
  const job = await pollJob(ref.job_id)
  if (job.status === 'FAILED') throw new Error(job.error?.split('\n')[0] || 'Clara decision failed')
  return zClaraJobResult.parse(job.result)
}
