import { useQuery } from '@tanstack/react-query'
import { getModifiers } from '../api/endpoints'

/**
 * CPT modifier picker options (GET /api/modifiers). Static per session — the
 * modifier catalog doesn't change while the app is open, so cache forever.
 */
export function useModifiers() {
  return useQuery({
    queryKey: ['modifiers'],
    queryFn: getModifiers,
    staleTime: Infinity, // static per session
  })
}
