/**
 * Typed Victor (denials reviewer) API. One function per demo data endpoint, Zod-validated.
 * Mirrors Victor/api/app.py.
 */
import { request } from './victorClient'
import {
  zVictorQueue,
  zVictorCaseDetail,
  zVictorAudit,
  zVictorAlerts,
  zVictorAnalytics,
  zVictorOps,
  type VictorQueue,
  type VictorCaseDetail,
  type VictorAlerts,
  type VictorAnalytics,
  type VictorOps,
  type DecisionRequest,
} from '../types/victorSchemas'

/** GET /api/denials/queue — deadline-sorted denial review queue. */
export async function getVictorQueue(filters?: {
  mode?: string
  category?: string
  payer?: string
  min_cents?: number
  max_cents?: number
}): Promise<VictorQueue> {
  return zVictorQueue.parse(
    await request<unknown>('get', '/api/denials/queue', { params: filters as Record<string, unknown> })
  )
}

/** GET /api/denials/alerts — deadline-at-risk cases for the alert banner. */
export async function getVictorAlerts(): Promise<VictorAlerts> {
  return zVictorAlerts.parse(await request<unknown>('get', '/api/denials/alerts'))
}

/** GET /api/denials/analytics — prevention insights + override rates (leadership/operator). */
export async function getVictorAnalytics(): Promise<VictorAnalytics> {
  return zVictorAnalytics.parse(await request<unknown>('get', '/api/denials/analytics'))
}

/** GET /api/denials/ops — ops dashboard: state breakdown, queue depth, deadline counts. */
export async function getVictorOps(): Promise<VictorOps> {
  return zVictorOps.parse(await request<unknown>('get', '/api/denials/ops'))
}

/** GET /api/denials/:id — full case detail with evidence, draft, and audit trail. */
export async function getVictorCase(caseId: string): Promise<VictorCaseDetail> {
  return zVictorCaseDetail.parse(await request<unknown>('get', `/api/denials/${caseId}`))
}

/** GET /api/denials/:id/audit — detailed audit trail entries for a case. */
export async function getVictorAudit(caseId: string) {
  return zVictorAudit.parse(await request<unknown>('get', `/api/denials/${caseId}/audit`))
}

/** POST /api/denials/:id/decision — record approve / edit_approve / reject. */
export async function decideVictorCase(
  caseId: string,
  body: DecisionRequest
): Promise<VictorCaseDetail> {
  return zVictorCaseDetail.parse(
    await request<unknown>('post', `/api/denials/${caseId}/decision`, { data: body })
  )
}

/** POST /api/denials/bulk-approve — approve multiple cases at once. */
export async function bulkApproveVictorCases(caseIds: string[]): Promise<{ approved: number; failed: string[] }> {
  return request<{ approved: number; failed: string[] }>('post', '/api/denials/bulk-approve', {
    data: { case_ids: caseIds },
  })
}

/** POST /api/denials/:id/recheck — re-poll payer and advance to resolution. */
export async function recheckVictorCase(caseId: string): Promise<VictorCaseDetail> {
  return zVictorCaseDetail.parse(
    await request<unknown>('post', `/api/denials/${caseId}/recheck`, { data: {} })
  )
}

/** POST /api/denials/:id/writeoff — write off a case (revenue_cycle_leadership only). */
export async function writeoffVictorCase(
  caseId: string,
  reason: string
): Promise<VictorCaseDetail> {
  return zVictorCaseDetail.parse(
    await request<unknown>('post', `/api/denials/${caseId}/writeoff`, { data: { reason } })
  )
}

/** POST /api/denials/:id/submit-to-ch — submit approved appeal packet to the CH portal. */
export async function submitVictorCaseToCh(caseId: string): Promise<{ submission_ref: string }> {
  return request<{ submission_ref: string }>('post', `/api/denials/${caseId}/submit-to-ch`, { data: {} })
}

export interface VictorHandoff {
  id: string
  case_id: string
  to_agent: 'ari' | 'cody' | 'eva'
  reason: string
  status: 'pending' | 'acknowledged' | 'resolved'
  created_at: string
}

/** POST /api/denials/:id/route — route denial to a peer agent's human-review queue. */
export async function routeVictorCase(
  caseId: string,
  toAgent: 'ari' | 'cody' | 'eva',
  reason?: string
): Promise<VictorHandoff> {
  return request<VictorHandoff>('post', `/api/denials/${caseId}/route`, {
    data: { to_agent: toAgent, reason: reason ?? '' },
  })
}

/** GET /api/denials/:id/handoffs — list cross-agent handoffs for a case. */
export async function getVictorHandoffs(caseId: string): Promise<VictorHandoff[]> {
  return request<VictorHandoff[]>('get', `/api/denials/${caseId}/handoffs`)
}
