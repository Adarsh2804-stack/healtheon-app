/**
 * Note status → badge variant mapping (shared by the History table, note-detail
 * panel, and the EHR import picker).
 *
 * The pipeline emits "completed" for a coded-but-unapproved note, which we surface
 * as "Reviewed" (blue); a human approve flips it to "approved" → "Approved" (green).
 * Kept out of Badge.tsx so that file stays a pure component (React fast-refresh).
 */
export type StatusVariant =
  | 'completed'
  | 'reviewed'
  | 'approved'
  | 'pending'
  | 'failed'
  | 'neutral'

/** Unknown values fall back to a neutral badge (never crashes on a new demo data value). */
export function noteStatusVariant(status: string): StatusVariant {
  switch (status) {
    case 'approved': return 'approved'
    case 'completed': return 'reviewed'
    case 'pending': return 'pending'
    case 'failed': return 'failed'
    default: return 'neutral'
  }
}
