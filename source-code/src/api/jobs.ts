/**
 * Async job status — GET /api/jobs/:id, plus a waitForJob helper (exported as
 * pollJob for backward compat) used by the coding flow.
 *
 * Jobs are simulated by the built-in demo demo data (src/demo).
 */
import { request } from './client'
import { waitForDemoJob } from '../demo/localApi'
import { zJobStatus, type JobStatus } from '../types/jobSchemas'

export async function getJob(jobId: string): Promise<JobStatus> {
  const raw = await request<unknown>('get', `/api/jobs/${jobId}`)
  return zJobStatus.parse(raw)
}

/** Wait for a job to reach a terminal state (SUCCESS/FAILED). In this
 * frontend-only build jobs run in the built-in demo demo data, so this waits on
 * it directly instead of opening the server's job WebSocket. */
export async function pollJob(
  jobId: string,
  { timeoutMs = 1200_000 }: { intervalMs?: number; timeoutMs?: number } = {}
): Promise<JobStatus> {
  return zJobStatus.parse(await waitForDemoJob(jobId, timeoutMs))
}