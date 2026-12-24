/**
 * Ari (prior-auth) React-Query hooks. Follows the existing hook conventions
 * (useNotes / useNote / useApproveNoteCodes).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  decideAriCase, getAriAnalytics, getAriCase, getAriCases, getAriQueue, recheckAriCase,
  resetAriDemo, runAriCase, getAriReAuthEscalations,
} from '../api/ari'

export const ariKeys = {
  analytics: ['ari', 'analytics'] as const,
  queue: ['ari', 'queue'] as const,
  cases: ['ari', 'cases'] as const,
  case: (id: string) => ['ari', 'case', id] as const,
  reAuthEscalations: ['ari', 'reauth-escalations'] as const,
}

/** Ari prior-auth dashboard aggregates, recomputed at the nurse autopilot threshold. */
export function useAriAnalytics(threshold?: number | null) {
  return useQuery({
    queryKey: [...ariKeys.analytics, threshold ?? 'off'],
    queryFn: () => getAriAnalytics(threshold), refetchInterval: 30_000,
  })
}

/** The Dashboard "Awaiting your decision" action queue, routed at the nurse threshold. */
export function useAriQueue(threshold?: number | null) {
  return useQuery({
    queryKey: [...ariKeys.queue, threshold ?? 'off'],
    queryFn: () => getAriQueue(threshold), refetchInterval: 20_000,
  })
}

export function useAriCases() {
  return useQuery({ queryKey: ariKeys.cases, queryFn: getAriCases })
}

export function useAriCase(patientId: string | undefined, threshold?: number | null, useLlm?: boolean) {
  return useQuery({
    queryKey: [...ariKeys.case(patientId ?? ''), threshold ?? 'off', useLlm ? 'llm' : 'det'],
    queryFn: () => getAriCase(patientId as string, threshold, useLlm),
    enabled: !!patientId,
  })
}

/** Kick off SA-1..SA-3 to the human gate. Invalidates the case + queue on completion. */
export function useRunAriCase(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => runAriCase(patientId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ariKeys.case(patientId) })
      qc.invalidateQueries({ queryKey: ariKeys.queue })
    },
  })
}

/** Record the human GO/NO-GO decision and run SA-4..SA-6. */
export function useDecideAriCase(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: { decision: 'GO' | 'NO_GO'; decidedBy?: string }) =>
      decideAriCase(patientId, vars.decision, vars.decidedBy),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ariKeys.case(patientId) })
      qc.invalidateQueries({ queryKey: ariKeys.queue })
      qc.invalidateQueries({ queryKey: ariKeys.cases })
    },
  })
}

/** Reset the demo: rewind the six cases to the human gate, then refresh the dashboard. */
export function useResetAriDemo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: resetAriDemo,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ariKeys.queue })
      qc.invalidateQueries({ queryKey: ariKeys.analytics })
      qc.invalidateQueries({ queryKey: ariKeys.cases })
    },
  })
}

/** Re-poll Clearing_House for a submitted case (completes SA-5 → SA-6 once the payer decides). */
export function useRecheckAriCase(patientId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => recheckAriCase(patientId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ariKeys.case(patientId) })
      qc.invalidateQueries({ queryKey: ariKeys.cases })
    },
  })
}

/** PA cases Victor flagged for re-authorization. Polls every 30 s. */
export function useAriReAuthEscalations() {
  return useQuery({
    queryKey: ariKeys.reAuthEscalations,
    queryFn: getAriReAuthEscalations,
    refetchInterval: 30_000,
  })
}
