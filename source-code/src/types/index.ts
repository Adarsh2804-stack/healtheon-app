/**
 * Single type source for the app.
 *
 * Import schemas AND TypeScript types from here, not from ./schemas directly.
 *
 * `verbatimModuleSyntax` notes:
 *  - Schemas are imported as VALUES (they're re-exported, so "used as values").
 *  - `z` is imported as a TYPE (only ever appears in type positions here).
 */
import type { z } from 'zod'
import {
  zEvidenceItem,
  zCodeItem,
  zGap,
  zCodeGroups,
  zDrg,
  zChatResponse,
  zNoteSummary,
  zNotesPage,
  zNoteDetail,
  zApproval,
  zEhrJob,
  zEhrConnectResponse,
  zEhrPatient,
  zEhrPatients,
  zAnalytics,
  zConfidenceBuckets,
  zHealthResponse,
  zCodeSearchResponse,
  zModifierOption,
  zModifierOptions,
} from './schemas'

// ─── Re-export schemas ────────────────────────────────────────────────────────
// (so callers `import { zChatResponse } from '../types'` rather than from the
//  internal schemas path — keeps ./schemas an implementation detail)

export {
  zEvidenceItem,
  zCodeItem,
  zGap,
  zCodeGroups,
  zDrg,
  zChatResponse,
  zNoteSummary,
  zNotesPage,
  zNoteDetail,
  zApproval,
  zEhrJob,
  zEhrConnectResponse,
  zEhrPatient,
  zEhrPatients,
  zAnalytics,
  zConfidenceBuckets,
  zHealthResponse,
  zCodeSearchResponse,
  zModifierOption,
  zModifierOptions,
}

// ─── Inferred TypeScript types ────────────────────────────────────────────────

export type EvidenceItem = z.infer<typeof zEvidenceItem>
export type CodeItem = z.infer<typeof zCodeItem>
export type Gap = z.infer<typeof zGap>
export type CodeGroups = z.infer<typeof zCodeGroups>
export type Drg = z.infer<typeof zDrg>
export type ChatResponse = z.infer<typeof zChatResponse>
export type NoteSummary = z.infer<typeof zNoteSummary>
export type NotesPage = z.infer<typeof zNotesPage>
export type NoteDetail = z.infer<typeof zNoteDetail>
export type Approval = z.infer<typeof zApproval>
export type EhrJob = z.infer<typeof zEhrJob>
export type EhrConnectResponse = z.infer<typeof zEhrConnectResponse>
export type EhrPatient = z.infer<typeof zEhrPatient>
export type Analytics = z.infer<typeof zAnalytics>
export type ConfidenceBuckets = z.infer<typeof zConfidenceBuckets>
export type HealthResponse = z.infer<typeof zHealthResponse>
export type CodeSearchResponse = z.infer<typeof zCodeSearchResponse>
export type ModifierOption = z.infer<typeof zModifierOption>

// ─── Utility types ────────────────────────────────────────────────────────────

/** The three code-category keys that the demo data sends. */
export type CodeCategory = 'ICD-10' | 'CPT' | 'ICD-10-PCS'

/** Query-string parameters accepted by GET /api/notes */
export interface NotesParams {
  search?: string
  status?: string
  page?: number
  page_size?: number
}
