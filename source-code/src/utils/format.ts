/**
 * Format a duration in milliseconds as a human-readable string.
 * Examples: "42ms", "1.4s", "2m 3s"
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  const s = ms / 1000
  if (s < 60) return `${s.toFixed(1)}s`
  const m = Math.floor(s / 60)
  const rem = Math.round(s % 60)
  return rem > 0 ? `${m}m ${rem}s` : `${m}m`
}

/**
 * Count words in a block of text (whitespace-delimited, empty-safe).
 * Used to label and threshold pasted clinical notes.
 */
export function wordCount(text: string): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  return trimmed.split(/\s+/).length
}

/**
 * Whether a user message should be shown as a compact "note attachment"
 * card rather than a raw chat bubble. Long, multi-line pastes (clinical
 * notes) balloon the bubble and push the conversation off-screen.
 */
export function isLongNote(text: string): boolean {
  return wordCount(text) >= 40 || text.split('\n').length >= 6
}

/**
 * Format a date string as a human-readable relative time.
 * Designed to be general-purpose and reusable across the app.
 *
 * Examples: "just now", "2 min ago", "3h ago", "1d ago"
 */
export function formatRelative(dateIso: string): string {
  const diffMs = Date.now() - new Date(dateIso).getTime()
  const diffSec = Math.floor(diffMs / 1000)

  if (diffSec < 60) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} min ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}
