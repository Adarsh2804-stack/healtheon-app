/**
 * CodeSearchField — the shared add/swap code-entry affordance for the inline
 * code editor.
 *
 * All three systems (ICD-10, ICD-10-PCS, CPT) are autocomplete backed by
 * `useCodeSearch` (each has a bundled code→description TSV). Calls
 * `onPick({ code, description })` when the reviewer chooses a code. An optional
 * `onCancel` renders a Cancel affordance (used by the swap-in-place flow).
 */
import { useState } from 'react'
import { X } from 'lucide-react'
import { Input } from '../common/Input'
import { useCodeSearch } from '../../hooks/useCodeSearch'
import type { CodeCategory } from '../../types'

interface CodeSearchFieldProps {
  category: CodeCategory
  onPick: (result: { code: string; description: string }) => void
  /** When provided, renders a Cancel button (used by the swap-in-place flow). */
  onCancel?: () => void
  autoFocus?: boolean
  /** Pre-fill (swap flow): the code being replaced. Seeds the search box. */
  initialCode?: string
}

export function CodeSearchField({ category, onPick, onCancel, autoFocus, initialCode = '' }: CodeSearchFieldProps) {
  const [q, setQ] = useState(initialCode)
  const { data, isFetching } = useCodeSearch(category, q)

  return (
    <div className="relative flex-1">
      <div className="flex items-center gap-2">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={`Search ${category} codes…`}
          className="flex-1"
          aria-label={`Search ${category} codes`}
          autoFocus={autoFocus}
        />
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="rounded-sm p-1 text-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      {q.trim().length >= 2 && (
        <div className="absolute z-10 mt-1 w-full max-h-48 overflow-y-auto rounded-md border border-border bg-card shadow-md">
          {isFetching && <p className="px-3 py-2 text-xs text-muted">Searching…</p>}
          {!isFetching && data && !data.available && (
            <p className="px-3 py-2 text-xs text-muted">Lookup unavailable for {category}.</p>
          )}
          {!isFetching && data?.available && data.results.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted">No matches.</p>
          )}
          {!isFetching &&
            data?.available &&
            data.results.map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => {
                  onPick({ code: r.code, description: r.description })
                  setQ('')
                }}
                className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-muted-surface focus-visible:outline-none focus-visible:bg-muted-surface"
              >
                <span className="font-mono text-sm text-foreground">{r.code}</span>
                <span className="text-xs text-muted">{r.description}</span>
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
