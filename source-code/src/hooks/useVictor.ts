/**
 * Victor (denials reviewer) React-Query hooks. Follows the existing hook conventions
 * (useAri / useNotes). All calls go to the Victor demo data on :8092.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  bulkApproveVictorCases,
  decideVictorCase,
  getVictorAlerts,
  getVictorAnalytics,
  getVictorAudit,
  getVictorCase,
  getVictorOps,
  getVictorQueue,
  recheckVictorCase,
  writeoffVictorCase,
  submitVictorCaseToCh,
  routeVictorCase,
  getVictorHandoffs,
} from '../api/victor'
import type { DecisionRequest } from '../types/victorSchemas'

export const victorKeys = {
  queue: ['victor', 'queue'] as const,
  alerts: ['victor', 'alerts'] as const,
  analytics: ['victor', 'analytics'] as const,
  ops: ['victor', 'ops'] as const,
  cases: ['victor', 'cases'] as const,
  case: (id: string) => ['victor', 'case', id] as const,
  audit: (id: string) => ['victor', 'audit', id] as const,
  handoffs: (id: string) => ['victor', 'handoffs', id] as const,
}

/** Deadline-sorted denial review queue. Auto-refreshes every 5 s. */
export function useVictorQueue(filters?: {
  mode?: string
  category?: string
  payer?: string
}) {
  return useQuery({
    queryKey: [...victorKeys.queue, filters ?? {}],
    queryFn: () => getVictorQueue(filters),
    refetchInterval: 5_000,
    placeholderData: keepPreviousData,
  })
}

/** Deadline-at-risk cases — drives the alert banner on the queue. Polls every 30 s. */
export function useVictorAlerts() {
  return useQuery({
    queryKey: victorKeys.alerts,
    queryFn: getVictorAlerts,
    refetchInterval: 30_000,
  })
}

/** Prevention insights + override rates (leadership / operator roles). */
export function useVictorAnalytics() {
  return useQuery({
    queryKey: victorKeys.analytics,
    queryFn: getVictorAnalytics,
    refetchInterval: 60_000,
  })
}

/** Ops dashboard: cases-by-state, queue depth, override rates. */
export function useVictorOps() {
  return useQuery({
    queryKey: victorKeys.ops,
    queryFn: getVictorOps,
    refetchInterval: 30_000,
  })
}

/** Full case detail for a single denial case. */
export function useVictorCase(caseId: string | undefined) {
  return useQuery({
    queryKey: victorKeys.case(caseId ?? ''),
    queryFn: () => getVictorCase(caseId as string),
    enabled: !!caseId,
  })
}

/** Detailed audit trail for a case. */
export function useVictorAudit(caseId: string | undefined) {
  return useQuery({
    queryKey: victorKeys.audit(caseId ?? ''),
    queryFn: () => getVictorAudit(caseId as string),
    enabled: !!caseId,
  })
}

/** Record approve / edit_approve / reject. Invalidates the case + queue on success. */
export function useDecideVictorCase(caseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: DecisionRequest) => decideVictorCase(caseId, vars),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: victorKeys.case(caseId) })
      qc.invalidateQueries({ queryKey: victorKeys.audit(caseId) })
      qc.invalidateQueries({ queryKey: victorKeys.queue })
    },
  })
}

/** Bulk-approve selected cases. Invalidates queue + ops on success. */
export function useBulkApproveVictor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (caseIds: string[]) => bulkApproveVictorCases(caseIds),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: victorKeys.queue })
      qc.invalidateQueries({ queryKey: victorKeys.ops })
    },
  })
}

/** Re-poll payer status for a submitted case. */
export function useRecheckVictorCase(caseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => recheckVictorCase(caseId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: victorKeys.case(caseId) })
    },
  })
}

/** Write off a case — revenue_cycle_leadership role only. */
export function useWriteoffVictorCase(caseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (reason: string) => writeoffVictorCase(caseId, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: victorKeys.case(caseId) })
      qc.invalidateQueries({ queryKey: victorKeys.queue })
    },
  })
}

/** Submit approved appeal packet to CH portal. */
export function useSubmitVictorCaseToCh(caseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => submitVictorCaseToCh(caseId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: victorKeys.case(caseId) })
    },
  })
}

/** Cross-agent handoffs for a case — auto-refreshes every 10 s while at review gate. */
export function useVictorHandoffs(caseId: string | undefined) {
  return useQuery({
    queryKey: victorKeys.handoffs(caseId ?? ''),
    queryFn: () => getVictorHandoffs(caseId as string),
    enabled: !!caseId,
    refetchInterval: 10_000,
  })
}

/** Route a denial case to a peer agent's human-review queue. */
export function useRouteVictorCase(caseId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ toAgent, reason }: { toAgent: 'ari' | 'cody' | 'eva'; reason?: string }) =>
      routeVictorCase(caseId, toAgent, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: victorKeys.handoffs(caseId) })
    },
  })
}
