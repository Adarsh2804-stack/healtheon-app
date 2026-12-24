/**
 * HistoryView — the History page body, extracted as a reusable component so it
 * can be embedded elsewhere (e.g. on the Cody dashboard in place of the old
 * "Recent activity" card) as well as backing the /history route.
 *
 * Props let a host hide the page-level title/description (`showHeader={false}`)
 * and preset the teammate scope (`initialScope`).
 */
import { useState } from 'react'
import { ErrorState } from '../common/ErrorState'
import { NotesToolbar, type StatusFilter } from '../notes/NotesToolbar'
import { NotesTable } from '../notes/NotesTable'
import { AriHistoryTable } from '../notes/AriHistoryTable'
import { Pagination, DEFAULT_PAGE_SIZE } from '../notes/Pagination'
import { useNotes } from '../../hooks/useNotes'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { toCsv, downloadCsv } from '../../utils/csv'
import type { NoteSummary } from '../../types'

const PAGE_SIZE = DEFAULT_PAGE_SIZE

type Scope = 'all' | 'cody' | 'ari'

const CSV_COLUMNS: { key: keyof NoteSummary; header: string }[] = [
  { key: 'id', header: 'ID' },
  { key: 'patient_label', header: 'Patient' },
  { key: 'date', header: 'Date' },
  { key: 'status', header: 'Status' },
  { key: 'code_count', header: 'Code Count' },
]

interface HistoryViewProps {
  /** Show the page-level "History" title + description. Default true. */
  showHeader?: boolean
  /** Initial teammate scope. Default 'all'. */
  initialScope?: Scope
  /**
   * Show the All/Cody/Ari teammate toggle. Default true. When false, the scope
   * is locked to `initialScope` — e.g. the Cody dashboard shows Cody history only.
   */
  showScopeToggle?: boolean
}

export function HistoryView({
  showHeader = true,
  initialScope = 'all',
  showScopeToggle = true,
}: HistoryViewProps) {
  const [scope, setScope] = useState<Scope>(initialScope)
  const [searchInput, setSearchInput] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [page, setPage] = useState(1)

  // Debounce search so the query key only updates after the user stops typing
  const debouncedSearch = useDebouncedValue(searchInput, 300)

  const params = {
    search: debouncedSearch || undefined,
    status: status === 'all' ? undefined : status,
    page,
    page_size: PAGE_SIZE,
  }

  const { data, isLoading, isError, refetch } = useNotes(params)

  const isFiltered = !!(debouncedSearch || status !== 'all')

  function handleSearchChange(value: string) {
    setSearchInput(value)
    setPage(1)
  }

  function handleStatusChange(value: StatusFilter) {
    setStatus(value)
    setPage(1)
  }

  function handleExportCsv() {
    const items = data?.items ?? []
    const csv = toCsv(items as unknown as Record<string, unknown>[], CSV_COLUMNS as { key: string; header: string }[])
    downloadCsv('notes-export.csv', csv)
  }

  const seg = (v: Scope, label: string) => (
    <button
      onClick={() => setScope(v)}
      className={`px-3 py-1.5 text-xs font-medium rounded-sm ${scope === v ? 'bg-card text-foreground shadow-sm' : 'text-muted hover:text-foreground'}`}
    >
      {label}
    </button>
  )

  return (
    <div className="flex flex-col gap-4">
      {/* Page header + teammate scope (hidden entirely when embedded with a locked scope) */}
      {(showHeader || showScopeToggle) && (
      <div className="flex items-start justify-between gap-4 flex-wrap">
        {showHeader ? (
          <div>
            <h1 className="font-display text-2xl font-semibold text-foreground">History</h1>
            <p className="mt-1 text-sm text-muted">
              Everything your AI workforce has processed — search, filter, and export.
            </p>
          </div>
        ) : (
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">Everything your AI workforce has processed.</h2>

          </div>
        )}
        {showScopeToggle && (
          <div className="inline-flex items-center border border-border bg-muted-surface rounded-md p-0.5 gap-0.5">
            {seg('all', 'All')}
            {seg('cody', 'Cody')}
            {seg('ari', 'Ari')}
          </div>
        )}
      </div>
      )}

      {/* Ari · Prior authorization (dynamic; drill-down on click) */}
      {scope !== 'cody' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.16em] uppercase text-muted">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--ari,#7c50c9)' }} />
            Ari · Prior authorization
          </div>
          <AriHistoryTable />
        </div>
      )}

      {/* Cody · Clinical coding */}
      {scope !== 'ari' && (
        <div className="flex flex-col gap-3">
          {showScopeToggle && (
          <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.16em] uppercase text-muted">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--cody,#3d50dc)' }} />
            Cody · Clinical coding
          </div>
          )}
          <NotesToolbar
            search={searchInput}
            onSearchChange={handleSearchChange}
            status={status}
            onStatusChange={handleStatusChange}
            onExportCsv={handleExportCsv}
          />
          {isError ? (
            <div className="glass rounded-2xl"><ErrorState onRetry={() => refetch()} /></div>
          ) : (
            <div className="glass rounded-2xl overflow-hidden">
              <NotesTable
                items={data?.items ?? []}
                isLoading={isLoading}
                isFiltered={isFiltered}
              />
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={data?.total ?? 0}
                onPageChange={setPage}
                className="px-4 pb-3 border-t border-border"
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
