/**
 * HighlightedNoteText — renders clinical-note text with the active code's
 * evidence spans highlighted, and scrolls the first match into view.
 *
 * Shared by the NoteDetails panel and the chat AI bubble. When `evidence` is
 * empty/undefined the note renders as plain text (no marks), so it's a safe
 * drop-in for any note display. Highlighted spans use the teal accent tint.
 */
import { useEffect, useMemo, useRef } from 'react'
import type { EvidenceItem } from '../../types'
import { resolveRanges, buildSegments } from '../../utils/highlight'
import { cn } from '../../utils/cn'

interface HighlightedNoteTextProps {
  text: string
  /** Evidence for the currently-selected code; null/empty → no highlight. */
  evidence?: EvidenceItem[] | null
  className?: string
}

export function HighlightedNoteText({
  text,
  evidence,
  className,
}: HighlightedNoteTextProps) {
  const ranges = useMemo(() => resolveRanges(text, evidence), [text, evidence])
  const segments = useMemo(() => buildSegments(text, ranges), [text, ranges])
  const firstMarkRef = useRef<HTMLElement>(null)

  // Bring the first highlighted span into view whenever the selection changes.
  useEffect(() => {
    if (!ranges.length) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    firstMarkRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'center',
    })
  }, [ranges])

  let firstMarkAssigned = false

  return (
    <p
      className={cn(
        'font-sans text-sm leading-relaxed whitespace-pre-wrap text-foreground',
        className
      )}
    >
      {segments.map((seg, i) => {
        if (!seg.mark) return <span key={i}>{seg.text}</span>
        const isFirst = !firstMarkAssigned
        firstMarkAssigned = true
        return (
          <mark
            key={i}
            ref={isFirst ? firstMarkRef : undefined}
            className={cn(
              'rounded px-0.5 py-px transition-colors',
              'bg-accent text-accent-foreground ring-1 ring-primary/30'
            )}
          >
            {seg.text}
          </mark>
        )
      })}
    </p>
  )
}
