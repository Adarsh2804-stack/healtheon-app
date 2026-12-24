/**
 * Highlight utilities — resolve a code's evidence to concrete text ranges and
 * split a clinical note into plain / highlighted segments.
 *
 * Pure and framework-free so it can be unit-tested and reused anywhere a note is
 * shown next to codes (NoteDetails panel, chat AI bubble).
 *
 * Evidence may carry character offsets (`span_start`/`span_end`) and/or a quoted
 * `text`. Offsets are trusted only when they're in range AND actually line up with
 * the quote — otherwise we fall back to locating the quote in the note. This keeps
 * highlighting correct even if the stored offsets drift from the displayed text.
 */
import type { EvidenceItem } from '../types'

export type Range = [start: number, end: number]

export interface Segment {
  text: string
  /** true when this segment is part of an evidence span (render as <mark>) */
  mark: boolean
}

function offsetsMatchQuote(slice: string, quote: string): boolean {
  const a = slice.trim()
  const b = quote.trim()
  if (!b) return true // no quote to validate against — trust the offsets
  return a === b || a.includes(b) || b.includes(a)
}

/**
 * Resolve evidence items into sorted, merged, non-overlapping ranges within `text`.
 * Items that can't be located (bad offsets and quote not found) are dropped.
 */
export function resolveRanges(
  text: string,
  evidence: EvidenceItem[] | null | undefined
): Range[] {
  if (!text || !evidence?.length) return []

  const ranges: Range[] = []
  for (const ev of evidence) {
    const s = ev.span_start
    const e = ev.span_end
    const quote = (ev.text ?? '').trim()

    // 1) Trust offsets when they're in range and consistent with the quote.
    if (
      typeof s === 'number' &&
      typeof e === 'number' &&
      Number.isInteger(s) &&
      Number.isInteger(e) &&
      s >= 0 &&
      e <= text.length &&
      s < e &&
      offsetsMatchQuote(text.slice(s, e), quote)
    ) {
      ranges.push([s, e])
      continue
    }

    // 2) Fall back to locating the quote text in the note.
    if (quote) {
      const idx = text.indexOf(quote)
      if (idx >= 0) ranges.push([idx, idx + quote.length])
    }
  }

  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1])

  // Merge overlapping / touching ranges.
  const merged: Range[] = []
  for (const [s, e] of ranges) {
    const last = merged[merged.length - 1]
    if (last && s <= last[1]) {
      last[1] = Math.max(last[1], e)
    } else {
      merged.push([s, e])
    }
  }
  return merged
}

/**
 * Split `text` into ordered plain/marked segments given resolved ranges.
 * Always returns at least one segment so the note renders even with no evidence.
 */
export function buildSegments(text: string, ranges: Range[]): Segment[] {
  if (!ranges.length) return [{ text, mark: false }]

  const segments: Segment[] = []
  let cursor = 0
  for (const [s, e] of ranges) {
    if (s > cursor) segments.push({ text: text.slice(cursor, s), mark: false })
    segments.push({ text: text.slice(s, e), mark: true })
    cursor = e
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), mark: false })
  return segments
}

/** Convenience: evidence → segments in one call. */
export function segmentNote(
  text: string,
  evidence: EvidenceItem[] | null | undefined
): Segment[] {
  return buildSegments(text, resolveRanges(text, evidence))
}
