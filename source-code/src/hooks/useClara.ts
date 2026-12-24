/**
 * Clara (claim review/decision) React-Query hooks. Follows the useAri.ts
 * conventions — mutation per action, invalidate the claim's query key on success.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { decideClaraClaim, getClaraClaims, getClaraReadyPatients, runClaraClaim } from '../api/clara'

export const claraKeys = {
  claim: (claimId: string) => ['clara', 'claim', claimId] as const,
  claims: ['clara', 'claims'] as const,
  ready: ['clara', 'ready'] as const,
}

/** History list — every claim Clara has processed at least once (GET /api/clara/claims). */
export function useClaraClaims() {
  return useQuery({
    queryKey: claraKeys.claims,
    queryFn: getClaraClaims,
  })
}

/** Ready-to-build queue — Cody-coded patients Clara hasn't run yet. */
export function useClaraReadyPatients() {
  return useQuery({
    queryKey: claraKeys.ready,
    queryFn: getClaraReadyPatients,
  })
}

/** Kick off CO-1 intake through CO-3 build to the human gate. */
export function useRunClaraClaim(claimId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (patientId: string) => runClaraClaim(claimId, patientId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: claraKeys.claim(claimId) })
      qc.invalidateQueries({ queryKey: claraKeys.claims })
      qc.invalidateQueries({ queryKey: claraKeys.ready })
    },
  })
}

/** Record the human APPROVE/REJECT decision and run CO-5 submit on approval. */
export function useDecideClaraClaim(claimId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (decision: 'APPROVE' | 'REJECT') => decideClaraClaim(claimId, decision),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: claraKeys.claim(claimId) })
      qc.invalidateQueries({ queryKey: claraKeys.claims })
    },
  })
}

// Backward-compat aliases
export const cosmoKeys = claraKeys
export { useClaraClaims as useCosmoClaims }
export { useClaraReadyPatients as useCosmoReadyPatients }
export { useRunClaraClaim as useRunCosmoClaim }
export { useDecideClaraClaim as useDecideCosmoClaim }
