import { useMutation, useQueryClient } from '@tanstack/react-query'
import { resetWorkspace } from '../api/admin'

/** Wipe all workspace data, then invalidate every cached query so the UI reflects
 *  the now-empty workspace immediately. Re-invalidates after 10 s to catch async
 *  pipeline completions (e.g. Victor BackgroundTask stores cases ~2-5 s after intake). */
export function useResetWorkspace() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: resetWorkspace,
    onSuccess: () => {
      void qc.invalidateQueries()
      setTimeout(() => void qc.invalidateQueries(), 10_000)
    },
  })
}
