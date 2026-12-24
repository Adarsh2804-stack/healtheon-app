/**
 * Pagination for every table/list in the app: "Showing 1–10 of 42" on the left,
 * Prev · 1 2 3 … 9 · Next on the right. Ten rows per page by default.
 *
 *   const { pageItems, pagerProps } = usePaged(rows)
 *   …render pageItems…
 *   <Pager {...pagerProps} />
 */
import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../utils/cn'

export const PAGE_SIZE = 10

export interface PagerProps {
  page: number
  total: number
  pageSize?: number
  onPageChange: (page: number) => void
  /** Noun for the "Showing x–y of z" line, e.g. "users". */
  noun?: string
  className?: string
}

/** Page numbers with ellipses: 1 … 4 5 6 … 12 */
function pageList(page: number, pages: number): (number | '…')[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const out: (number | '…')[] = [1]
  const start = Math.max(2, page - 1)
  const end = Math.min(pages - 1, page + 1)
  if (start > 2) out.push('…')
  for (let i = start; i <= end; i++) out.push(i)
  if (end < pages - 1) out.push('…')
  out.push(pages)
  return out
}

export function Pager({ page, total, pageSize = PAGE_SIZE, onPageChange, noun = 'items', className }: PagerProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  // Always shown (even for a single page) so every table looks the same; hidden only when empty.
  if (total === 0) return null
  const from = (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)
  const btn = 'inline-flex h-8 min-w-7 items-center justify-center rounded-lg px-1.5 sm:min-w-8 sm:px-2 text-[12.5px] transition-colors disabled:pointer-events-none disabled:opacity-40'
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 pt-2.5', className)}>
      <p className="text-[12px] text-slate-500">
        Showing <span className="font-medium text-slate-700">{from}–{to}</span> of <span className="font-medium text-slate-700">{total}</span> {noun}
      </p>
      {(
        <nav className="flex flex-wrap items-center gap-0.5 sm:gap-1" aria-label="Pagination">
          <button type="button" className={cn(btn, 'gap-1 text-slate-600 hover:bg-[#f5f6fa]')} disabled={page <= 1} onClick={() => onPageChange(page - 1)} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" /> <span className="hidden sm:inline">Prev</span>
          </button>
          {pageList(page, pages).map((p, i) =>
            p === '…' ? (
              <span key={`e${i}`} className="px-1 text-[12.5px] text-slate-400">…</span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === page ? 'page' : undefined}
                className={cn(btn, p === page ? 'bg-[#3346d3] font-medium text-white shadow-sm' : 'text-slate-600 hover:bg-[#f5f6fa]')}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" className={cn(btn, 'gap-1 text-slate-600 hover:bg-[#f5f6fa]')} disabled={page >= pages} onClick={() => onPageChange(page + 1)} aria-label="Next page">
            <span className="hidden sm:inline">Next</span> <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      )}
    </div>
  )
}

/** Client-side paging over an array. Resets to page 1 when the list shrinks past the current page. */
export function usePaged<T>(items: readonly T[], pageSize = PAGE_SIZE) {
  const [page, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(items.length / pageSize))
  useEffect(() => {
    if (page > pages) setPage(1)
  }, [page, pages])
  const pageItems = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize])
  return {
    page,
    setPage,
    pageItems,
    pagerProps: { page: Math.min(page, pages), total: items.length, pageSize, onPageChange: setPage },
  }
}
