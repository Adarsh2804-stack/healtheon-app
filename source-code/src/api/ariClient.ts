/* API client: every call is answered in the browser from the demo data in src/demo. Nothing goes over the network. */
import axios from 'axios'
import type { AxiosError } from 'axios'
import { demoAdapter } from '../demo/localApi'

import { zJobStatus, type JobStatus } from '../types/jobSchemas'

export interface ApiError {
  message: string
  status: number
}

const ARI_BASE = ''

export const ariApiClient = axios.create({
  baseURL: ARI_BASE,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  adapter: demoAdapter,
})

ariApiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<Record<string, unknown>>) => {
    if (!error.response) {
      const networkErr: ApiError = {
        message: "Something went wrong loading Ari's data. Reload the page to try again.",
        status: 0,
      }
      return Promise.reject(networkErr)
    }
    const status = error.response.status
    const data = error.response.data ?? {}
    const detail = typeof data['detail'] === 'string' ? data['detail'] : undefined
    const msgField = typeof data['message'] === 'string' ? data['message'] : undefined
    const message = detail ?? msgField ?? error.message ?? `Request failed with status ${status}`
    const apiErr: ApiError = { message, status }
    return Promise.reject(apiErr)
  }
)

/** Typed request against the Ari demo data (parse with Zod before returning). */
export async function request<T>(
  method: 'get' | 'post' | 'put' | 'delete' | 'patch',
  url: string,
  options?: { data?: unknown; params?: Record<string, unknown> }
): Promise<T> {
  const response = await ariApiClient.request<T>({
    method,
    url,
    data: options?.data,
    params: options?.params,
  })
  return response.data
}

/** GET /api/ari/jobs/:id: an Ari job's status, from the in-browser demo data. */
export async function getJob(jobId: string): Promise<JobStatus> {
  return zJobStatus.parse(await request<unknown>('get', `/api/ari/jobs/${jobId}`))
}

/**
 * Poll an ARI job until terminal (SUCCESS/FAILED) or timeout. Ari's run/decision
 * jobs live in the Ari demo data's Postgres and are served by ITS /api/ari/jobs — they
 * are NOT reachable via the Cody client, so Ari job polling must use this.
 */
export async function pollJob(
  jobId: string,
  { intervalMs = 1200, timeoutMs = 180_000 }: { intervalMs?: number; timeoutMs?: number } = {}
): Promise<JobStatus> {
  const start = Date.now()
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const job = await getJob(jobId)
    if (job.status === 'SUCCESS' || job.status === 'FAILED') return job
    if (Date.now() - start > timeoutMs) {
      throw new Error(`Ari job ${jobId} timed out after ${Math.round(timeoutMs / 1000)}s`)
    }
    await new Promise((r) => setTimeout(r, intervalMs))
  }
}
