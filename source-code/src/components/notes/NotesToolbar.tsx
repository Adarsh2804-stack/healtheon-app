import { Download } from 'lucide-react'
import { Button } from '../common/Button'
import { SearchInput } from '../common/Input'
import { cn } from '../../utils/cn'

export type StatusFilter = 'all' | 'completed' | 'approved' | 'pending' | 'failed'

// `completed` is the demo data value for a coded-but-unapproved note; we surface it
// as "Reviewed" to match the status badges.
const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'completed', label: 'Reviewed' },
  { value: 'approved', label: 'Approved' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
]

interface NotesToolbarProps {
  search: string
  onSearchChange: (value: string) => void
  status: StatusFilter
  onStatusChange: (value: StatusFilter) => void
  onExportCsv: () => void
}

export function NotesToolbar({
  search,
  onSearchChange,
  status,
  onStatusChange,
  onExportCsv,
}: NotesToolbarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      {/* Left: search */}
      <div className="w-full sm:max-w-xs">
        <SearchInput
          placeholder="Search patients…"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          aria-label="Search notes"
        />
      </div>

      {/* Right: status filter + export */}
      <div className="flex items-center gap-3">
        {/* Segmented status filter */}
        <div
          role="group"
          aria-label="Filter by status"
          className="flex items-center rounded-md border border-border bg-muted-surface p-0.5 gap-0.5"
        >
          {STATUS_OPTIONS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => onStatusChange(value)}
              aria-pressed={status === value}
              className={cn(
                'rounded px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                status === value
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted hover:text-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={onExportCsv}
          aria-label="Export current page as CSV"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </Button>
      </div>
    </div>
  )
}
