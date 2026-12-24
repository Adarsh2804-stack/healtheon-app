/**
 * Admin API — destructive workspace maintenance. Mirrors app/api/routers/admin.py.
 */
import { z } from 'zod'
import { request } from './client'

export const zResetResult = z
  .object({
    status: z.string(),
    scope: z.string().optional(),
    notes_kept: z.number().catch(0),
    patients_cleared: z.number().catch(0),
    tables_cleared: z.number().catch(0),
    rcm_tables_cleared: z.number().catch(0),
    checkpoint_tables_cleared: z.number().catch(0),
    message: z.string().optional(),
  })
  .passthrough()

export type ResetResult = z.infer<typeof zResetResult>

/** POST /api/admin/reset — keep the doctor notes, clear all generated data (codes, Ari
 *  cases, pipeline state) so the pipeline can be re-run on the same notes. */
export async function resetWorkspace(): Promise<ResetResult> {
  return zResetResult.parse(await request<unknown>('post', '/api/admin/reset'))
}
