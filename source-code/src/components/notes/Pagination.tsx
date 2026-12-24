/**
 * Server-side pagination for the notes tables. A thin wrapper over the shared
 * <Pager> so every table in the app shows the same "Showing 1–10 of 42" line and
 * Prev · 1 2 3 · Next control. Ten rows per page.
 */
import { Pager, PAGE_SIZE } from '../common/Pager'

export const DEFAULT_PAGE_SIZE = PAGE_SIZE

interface PaginationProps {
  page: number
  pageSize?: number
  total: number
  onPageChange: (page: number) => void
  noun?: string
  className?: string
}

export function Pagination({
  page,
  pageSize = DEFAULT_PAGE_SIZE,
  total,
  onPageChange,
  noun = 'notes',
  className,
}: PaginationProps) {
  return (
    <Pager
      page={page}
      pageSize={pageSize}
      total={total}
      onPageChange={onPageChange}
      noun={noun}
      className={className}
    />
  )
}
