import { useMutation, useQueryClient } from '@tanstack/react-query'
import { putNoteCodes } from '../api/endpoints'
import { queryKeys } from '../constants/queryKeys'
import type { CodeGroups, NoteDetail } from '../types'
import type { ApiError } from '../api/client'

/**
 * Approves a curated code set for a note (PUT /api/notes/:id/codes).
 *
 * On success, invalidates:
 *  - the note query, so NoteDetails refetches with the approved set + badge;
 *  - the notes LIST ('notes'), so the Cody History status column flips
 *    "Reviewed" → "Approved" without a manual reload;
 *  - analytics, so the dashboard success/confidence tiles stay consistent.
 */
export function useApproveNoteCodes(id: string | undefined) {
  const qc = useQueryClient()
  return useMutation<NoteDetail, ApiError, { codes: CodeGroups; approved_by?: string }>({
    mutationFn: (payload) => putNoteCodes(id!, payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.note(id ?? '') })
      // Match every ['notes', params] cache regardless of the active filter/page.
      void qc.invalidateQueries({ queryKey: ['notes'] })
      void qc.invalidateQueries({ queryKey: queryKeys.analytics })
    },
  })
}
