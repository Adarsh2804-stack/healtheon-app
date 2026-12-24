/**
 * React-Query query key factory.
 *
 * Centralising keys here prevents accidental cache mismatches when the same
 * query is mounted in multiple components.
 */
import type { NotesParams } from '../types'

export const queryKeys = {
  /** GET /api/analytics */
  analytics: ['analytics'] as const,

  /** GET /api/notes — includes params so different filter combos get separate caches */
  notes: (params: NotesParams) => ['notes', params] as const,

  /** GET /api/notes/:id */
  note: (id: string) => ['note', id] as const,

  /** GET /api/ehr/jobs/:id */
  ehrJob: (id: string) => ['ehrJob', id] as const,

  /** GET /api/ehr/patients */
  ehrPatients: ['ehrPatients'] as const,

  /** GET /api/codes/search */
  codeSearch: (system: string, q: string) => ['codeSearch', system, q] as const,
}
