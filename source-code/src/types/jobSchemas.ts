/**
 * Zod schemas for the async job protocol (POST /api/chat -> 202 {job_id};
 * GET /api/jobs/:id -> status). Mirrors app/api/schemas/common.py.
 */
import { z } from 'zod'

export const zJobRef = z
  .object({ job_id: z.string(), status: z.string(), kind: z.string() })
  .passthrough()

export const zJobStatus = z
  .object({
    id: z.string(),
    kind: z.string(),
    status: z.enum(['PENDING', 'RUNNING', 'SUCCESS', 'FAILED']),
    patient_id: z.string().nullable().optional(),
    thread_id: z.string().nullable().optional(),
    result: z.unknown().nullable().optional(),
    error: z.string().nullable().optional(),
    progress: z.record(z.string(), z.unknown()).optional(),
    created_at: z.string().nullable().optional(),
    updated_at: z.string().nullable().optional(),
  })
  .passthrough()

export type JobRef = z.infer<typeof zJobRef>
export type JobStatus = z.infer<typeof zJobStatus>
