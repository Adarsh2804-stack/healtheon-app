/**
 * ModifierPicker — small popover for adding a CPT modifier to a code row.
 *
 * Lists the modifier catalog (GET /api/modifiers, via `useModifiers`), filtered
 * to exclude codes already applied to the row, and calls `onPick(code)` when
 * the reviewer chooses one. Search-and-select: type to filter by code or name,
 * Enter picks the highlighted one. Mirrors `CodeSearchField`'s absolutely-positioned
 * dropdown styling.
 */
import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useModifiers } from '../../hooks/useModifiers'

interface ModifierPickerProps {
  /** Modifier codes already applied to this row — excluded from the list. */
  applied: string[]
  onPick: (code: string) => void
}

export function ModifierPicker({ applied, onPick }: ModifierPickerProps) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const { data = [] } = useModifiers()
  const query = q.trim().toLowerCase()
  const options = data
    .filter((o) => !applied.includes(o.code))
    .filter((o) => !query || o.code.toLowerCase().includes(query) || o.label.toLowerCase().includes(query))

  // Close on outside click.
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [open])

  function pick(code: string) {
    onPick(code)
    setOpen(false)
    setQ('')
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => { setOpen((v) => !v); setQ(''); setHi(0) }}
        aria-label="Add modifier"
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-sm border border-border px-1.5 py-0.5 text-[11px] text-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="h-3 w-3" /> modifier
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-60 rounded-md border border-border bg-card p-1 shadow-lg">
          <input
            autoFocus
            value={q}
            onChange={(e) => { setQ(e.target.value); setHi(0) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, options.length - 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
              else if (e.key === 'Enter') { e.preventDefault(); if (options[hi]) pick(options[hi].code) }
              else if (e.key === 'Escape') setOpen(false)
            }}
            placeholder="Search modifiers (e.g. 25, RT)"
            aria-label="Search modifiers"
            className="mb-1 w-full rounded-sm border border-border bg-background px-2 py-1 text-xs text-foreground placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div role="listbox" className="max-h-56 overflow-y-auto">
            {options.length === 0 && <p className="px-2 py-1 text-xs text-muted">{query ? 'No modifiers match' : 'No modifiers'}</p>}
            {options.map((o, i) => (
              <button
                key={o.code}
                type="button"
                role="option"
                aria-selected={i === hi}
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(o.code)}
                className={`flex w-full items-center gap-2 rounded-sm px-2 py-1 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${i === hi ? 'bg-muted-surface' : ''}`}
              >
                <span className="font-mono text-foreground">{o.code}</span>
                <span className="flex-1 truncate text-muted">{o.label}</span>
                {o.auto && <span className="rounded-sm bg-primary/10 px-1 text-[10px] text-primary">Cody</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
