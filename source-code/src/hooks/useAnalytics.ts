import { useQuery } from '@tanstack/react-query'
import { getAnalytics } from '../api/endpoints'
import { queryKeys } from '../constants/queryKeys'

export function useAnalytics() {
  return useQuery({
    queryKey: queryKeys.analytics,
    queryFn: getAnalytics,
  })
}
