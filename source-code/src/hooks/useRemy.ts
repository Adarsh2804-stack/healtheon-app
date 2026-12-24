import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { decideRemittance, getRemittance, getRemittances, getRemyClaim, resetRemyDemo, runRemittance, startRemyScenario } from '../api/remy'

export const remyKeys = {
  queue: ['remy', 'queue'] as const,
  batch: (id: string) => ['remy', 'batch', id] as const,
  claim: (id: string) => ['remy', 'claim', id] as const,
}

export function useRemittances() {
  return useQuery({ queryKey: remyKeys.queue, queryFn: getRemittances, refetchInterval: 15_000 })
}

export function useRemittance(batchId: string | undefined) {
  return useQuery({ queryKey: remyKeys.batch(batchId ?? ''), queryFn: () => getRemittance(batchId as string), enabled: !!batchId, refetchInterval: 10_000 })
}

export function useRemyClaim(claimCaseId: string | undefined) {
  return useQuery({ queryKey: remyKeys.claim(claimCaseId ?? ''), queryFn: () => getRemyClaim(claimCaseId as string), enabled: !!claimCaseId })
}

export function useStartRemyScenario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (scenario: string) => startRemyScenario(scenario),
    onSuccess: () => { qc.invalidateQueries({ queryKey: remyKeys.queue }) },
  })
}

export function useRunRemittance(batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => runRemittance(batchId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: remyKeys.queue })
      qc.invalidateQueries({ queryKey: remyKeys.batch(batchId) })
    },
  })
}

export function useDecideRemittance(batchId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (vars: { decision: 'APPROVE' | 'REJECT'; approvedBy: string; comment?: string }) => decideRemittance(batchId, vars.decision, vars.approvedBy, vars.comment),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: remyKeys.queue })
      qc.invalidateQueries({ queryKey: remyKeys.batch(batchId) })
    },
  })
}

export function useResetRemyDemo() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => resetRemyDemo(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: remyKeys.queue })
    },
  })
}
