/**
 * Cody coding via the async job flow: POST /api/chat -> 202 {job_id}, then poll
 * GET /api/jobs/:id until SUCCESS and return the ChatResponse. This keeps the UI
 * from hanging on the 30-90s L2->L7 pipeline while preserving the ChatResponse shape.
 *
 * The job_id is checkpointed to localStorage immediately after the server confirms it
 * so a browser refresh can reconnect to the in-flight server-side job rather than losing
 * all progress visibility.
 */
import { request } from './client'
import { pollJob } from './jobs'
import { zJobRef } from '../types/jobSchemas'
import { zChatResponse } from '../types'
import type { ChatResponse } from '../types'

export interface RunCodingOpts {
  sessionId?: string
  /** If set, the finished pipeline is persisted to this patient (fires NOTIFY cody_done → wakes Ari). */
  patientId?: string
  /** Allow overwriting a human-approved code set (default false → 409 if approved codes exist). */
  forceOverwrite?: boolean
}

/** localStorage key for the in-flight coding job. */
export const CODING_JOB_KEY = 'cody-coding-job'

export interface PendingCodingJob {
  jobId: string
  noteText: string
}

export function savePendingCodingJob(job: PendingCodingJob): void {
  localStorage.setItem(CODING_JOB_KEY, JSON.stringify(job))
}

export function clearPendingCodingJob(): void {
  localStorage.removeItem(CODING_JOB_KEY)
}

export function loadPendingCodingJob(): PendingCodingJob | null {
  const raw = localStorage.getItem(CODING_JOB_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as PendingCodingJob
  } catch {
    localStorage.removeItem(CODING_JOB_KEY)
    return null
  }
}

export async function runCoding(noteText: string, opts: RunCodingOpts = {}): Promise<ChatResponse> {
  const body: Record<string, unknown> = { note_text: noteText }
  if (opts.sessionId) body['session_id'] = opts.sessionId
  if (opts.patientId) body['patient_id'] = opts.patientId
  if (opts.forceOverwrite) body['force_overwrite'] = true

  const ref = zJobRef.parse(await request<unknown>('post', '/api/chat', { data: body }))
  // Checkpoint so a browser refresh can reconnect to this job.
  savePendingCodingJob({ jobId: ref.job_id, noteText })
  try {
    const job = await pollJob(ref.job_id)
    if (job.status === 'FAILED') {
      throw new Error(job.error?.split('\n')[0] || 'Coding job failed')
    }
    return zChatResponse.parse(job.result)
  } finally {
    clearPendingCodingJob()
  }
}
