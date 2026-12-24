import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { getNotes } from '../api/endpoints'
import { queryKeys } from '../constants/queryKeys'
import type { NotesParams } from '../types'

/**
 * Fetches a paginated, filterable list of processed notes.
 *
 * Uses `keepPreviousData` so the last page remains visible while a new page
 * loads — prevents the table from flashing to a skeleton on every navigation.
 */
export function useNotes(params: NotesParams) {
  return useQuery({
    queryKey: queryKeys.notes(params),
    queryFn: () => getNotes(params),
    placeholderData: keepPreviousData,
  })
}
