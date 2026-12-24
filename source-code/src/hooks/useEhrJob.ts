/**
 * EHR job hooks.
 *
 * useStartEhr  — mutation that kicks off an import job; seeds the query cache
 *                and stores the job ID in ehrStore on success.
 *
 * useEhrJobStatus — polls GET /api/ehr/jobs/{id} every second while the job is
 *                   running. In this frontend-only build the built-in demo
 *                   demo data (src/demo) serves it. Public shape ({data, isError,
 *                   error, refetch}) and query cache key are unchanged, so
 *                   BatchProgress and other consumers are unaffected.
 */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { postEhrConnect, getEhrPatients, getEhrJob } from '../api/endpoints'
import { queryKeys } from '../constants/queryKeys'
import { useEhrStore } from '../store/ehrStore'
import { zEhrJob } from '../types/schemas'
import type { EhrJob } from '../types'

// ─── Start job ────────────────────────────────────────────────────────────────

export function useStartEhr() {
  const setJob = useEhrStore((s) => s.setJob)
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (vars: { limit?: number; patientIds?: string[] } = {}) =>
      postEhrConnect(vars.limit, vars.patientIds),
    onSuccess(data) {
      // Persist job ID so BatchProgress can mount immediately
      setJob(data.job_id)
      // Seed the cache so the first poll renders instantly
      queryClient.setQueryData(queryKeys.ehrJob(data.job_id), {
        job_id: data.job_id,
        status: 'running' as const,
        total: data.total,
        processed: 0,
        failed: 0,
        current: null,
        results: [],
        started_at: new Date().toISOString(),
        duration_ms: null,
      })
    },
  })
}

// ─── Job status (demo: polled from the built-in demo demo data) ──────────────────

export function useEhrJobStatus(jobId: string | null) {
  const query = useQuery({
    queryKey: queryKeys.ehrJob(jobId ?? ''),
    queryFn: async (): Promise<EhrJob> => zEhrJob.parse(await getEhrJob(jobId!)),
    enabled: !!jobId,
    retry: false,
    // Seeded by useStartEhr; staleTime 0 lets the first real poll run on mount.
    staleTime: 0,
    refetchInterval: (q) => (q.state.data?.status === 'running' ? 1000 : false),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  return {
    data: query.data,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}
// ─── List importable patients ───────────────────────────────────────────────

/**
 * Patients available to import from the data store, for the Connect-to-EHR
 * picker. Fetched lazily — pass `enabled` = whether the dialog is open — so the
 * dashboard doesn't hit the endpoint until the user actually opens the dialog.
 */
export function useEhrPatients(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.ehrPatients,
    queryFn: getEhrPatients,
    enabled,
    staleTime: 30_000,
  })
}
