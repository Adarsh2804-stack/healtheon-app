import { useQuery } from '@tanstack/react-query'
import { searchCodes } from '../api/endpoints'
import { queryKeys } from '../constants/queryKeys'
import type { CodeCategory, CodeSearchResponse } from '../types'
import type { ApiError } from '../api/client'

/**
 * Autocomplete query for adding a code (ICD-10 / ICD-10-PCS / CPT — each backed by a
 * bundled code→description TSV). Disabled for short/empty queries.
 */
export function useCodeSearch(system: CodeCategory, q: string) {
  const enabled = q.trim().length >= 2
  return useQuery<CodeSearchResponse, ApiError>({
    queryKey: queryKeys.codeSearch(system, q.trim()),
    queryFn: () => searchCodes({ system, q: q.trim(), limit: 20 }),
    enabled,
  })
}
