import { useQuery } from '@tanstack/react-query'
import { getNote } from '../api/endpoints'
import { queryKeys } from '../constants/queryKeys'
import type { NoteDetail } from '../types'
import type { ApiError } from '../api/client'

/**
 * Fetches a single note by ID (GET /api/notes/:id).
 *
 * Typed with ApiError so callers can check error.status === 404 to distinguish
 * a missing note from a generic demo data failure.
 */
export function useNote(id: string | undefined) {
  return useQuery<NoteDetail, ApiError>({
    queryKey: queryKeys.note(id ?? ''),
    queryFn: () => getNote(id!),
    enabled: !!id,
  })
}
