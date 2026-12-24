/**
 * Zod v4 schemas — mirror the Phase-A demo data contracts exactly.
 *
 * Design choices:
 *  - .passthrough() on every object: extra demo data fields pass through silently.
 *  - .catch(fallback) on nullable numerics: a missing / wrong-type field returns
 *    the fallback instead of crashing the UI parse step.
 *  - z.enum() for discriminated string fields so TypeScript narrows correctly.
 */
import { z } from 'zod'

// ─── Shared leaf types ───────────────────────────────────────────────────────

/**
 * A single piece of evidence for a code: the source text in the clinical note
 * and (when available) its character span, so the UI can highlight where the
 * code was derived from.
 */
export const zEvidenceItem = z
  .object({
    text: z.string().default(''),
    span_start: z.number().nullable().catch(null),
    span_end: z.number().nullable().catch(null),
    section: z.string().nullable().catch(null),
  })
  .passthrough()

export const zCodeItem = z
  .object({
    code: z.string().nullable(),
    concept: z.string().optional(),
    description: z.string(),
    confidence: z.number(),
    evidence: z.array(zEvidenceItem).optional(),
    /** Copilot: exactly one primary per category; others are secondary. */
    primary: z.boolean().optional().default(false),
    /** Copilot provenance: set when a reviewer added or swapped this code (else it's Cody's). */
    origin: z.enum(['reviewer_added', 'reviewer_changed']).optional(),
    modifiers: z.array(z.string()).optional().default([]),
    modifier_details: z
      .array(z.object({ modifier: z.string(), rule_id: z.string().optional(), rationale: z.string().optional() }).passthrough())
      .optional(),
  })
  .passthrough()

export const zGap = z
  .object({
    concept: z.string().nullable(),
    missing: z.string().nullable(),
    description: z.string(),
  })
  .passthrough()

/**
 * Note: keys are literally "ICD-10", "CPT", and "ICD-10-PCS" (as the demo data sends them).
 */
export const zCodeGroups = z
  .object({
    'ICD-10': z.array(zCodeItem),
    CPT: z.array(zCodeItem),
    'ICD-10-PCS': z.array(zCodeItem).default([]),
  })
  .passthrough()

/**
 * MS-DRG object — null when no DRG was assigned by the demo data.
 */
export const zDrg = z
  .object({
    code: z.string(),
    description: z.string().default(''),
    mdc: z.string().nullable().default(null),
    severity: z.string().nullable().default(null),
    principal_dx: z
      .object({
        code: z.string().nullable(),
        description: z.string().default(''),
      })
      .nullable()
      .default(null),
    procedures: z.array(z.string()).default([]),
  })
  .passthrough()

// ─── /api/chat ───────────────────────────────────────────────────────────────

const zTimings = z.object({ total: z.number() }).passthrough()

export const zChatResponse = z
  .object({
    id: z.string(),
    note_text: z.string(),
    codes: zCodeGroups,
    documentation_gaps: z.array(zGap),
    timings_ms: zTimings,
    created_at: z.string(),
    drg: zDrg.nullable().default(null),
  })
  .passthrough()

// ─── /api/notes ──────────────────────────────────────────────────────────────

export const zNoteSummary = z
  .object({
    id: z.string(),
    patient_label: z.string(),
    date: z.string(),
    status: z.enum(['completed', 'approved', 'pending', 'failed']),
    code_count: z.number(),
    processing_ms: z.number().nullable().catch(null),
  })
  .passthrough()

export const zNotesPage = z
  .object({
    items: z.array(zNoteSummary),
    total: z.number(),
    page: z.number(),
    page_size: z.number(),
  })
  .passthrough()

// ─── /api/notes/:id ──────────────────────────────────────────────────────────

export const zApproval = z
  .object({
    approved: z.boolean().default(false),
    approved_by: z.string().nullable().default(null),
    approved_at: z.string().nullable().default(null),
  })
  .passthrough()

export const zNoteDetail = z
  .object({
    note: z
      .object({
        id: z.string(),
        patient_label: z.string(),
        date: z.string(),
        text: z.string(),
      })
      .passthrough(),
    codes: zCodeGroups,
    documentation_gaps: z.array(zGap),
    status: z.string(),
    drg: zDrg.nullable().default(null),
    approval: zApproval.default({ approved: false, approved_by: null, approved_at: null }),
  })
  .passthrough()

// ─── /api/ehr/* ──────────────────────────────────────────────────────────────

export const zEhrConnectResponse = z
  .object({
    job_id: z.string(),
    total: z.number(),
  })
  .passthrough()

const zEhrJobCurrent = z
  .object({
    index: z.number(),
    patient_label: z.string(),
    icd_count: z.number(),
    cpt_count: z.number(),
  })
  .passthrough()

const zEhrJobResult = z
  .object({
    note_id: z.string(),
    icd_count: z.number(),
    cpt_count: z.number(),
    status: z.enum(['ok', 'failed']),
  })
  .passthrough()

export const zEhrJob = z
  .object({
    job_id: z.string(),
    status: z.enum(['running', 'done', 'error']),
    total: z.number(),
    processed: z.number(),
    failed: z.number(),
    current: zEhrJobCurrent.nullable(),
    results: z.array(zEhrJobResult),
    started_at: z.string(),
    duration_ms: z.number().nullable().catch(null),
  })
  .passthrough()

// ─── /api/ehr/patients ───────────────────────────────────────────────────────

export const zEhrPatient = z
  .object({
    id: z.string(),
    name: z.string().default(''),
    status: z.string().default('pending'),
    note_count: z.number().catch(0),
  })
  .passthrough()

export const zEhrPatients = z
  .object({
    patients: z.array(zEhrPatient).catch([]),
  })
  .passthrough()

// ─── /api/analytics ──────────────────────────────────────────────────────────

const zTrendItem = z
  .object({
    date: z.string(),
    notes: z.number(),
    codes: z.number(),
  })
  .passthrough()

const zRecentActivity = z
  .object({
    id: z.string(),
    patient_label: z.string(),
    status: z.string(),
    date: z.string(),
  })
  .passthrough()

// Per-code confidence bands for one code system. Counts of coded codes whose
// (uncalibrated) confidence lands in high (≥0.80) / medium (0.50–0.80) / low
// (<0.50). Every field .catch(0) so a partial/old demo data never breaks the parse.
const zConfBand = z
  .object({
    high: z.number().catch(0),
    medium: z.number().catch(0),
    low: z.number().catch(0),
    total: z.number().catch(0),
  })
  .passthrough()

const EMPTY_BAND = { high: 0, medium: 0, low: 0, total: 0 }

export const zConfidenceBuckets = z
  .object({
    'ICD-10': zConfBand.catch(EMPTY_BAND),
    CPT: zConfBand.catch(EMPTY_BAND),
    'ICD-10-PCS': zConfBand.catch(EMPTY_BAND),
  })
  .passthrough()

const EMPTY_BUCKETS = { 'ICD-10': EMPTY_BAND, CPT: EMPTY_BAND, 'ICD-10-PCS': EMPTY_BAND }

export const zAnalytics = z
  .object({
    total_notes: z.number(),
    total_codes: z.number(),
    avg_codes_per_note: z.number(),
    success_rate: z.number(),
    avg_processing_ms: z.number().nullable().catch(null),
    pending: z.number(),
    // Un-coded notes still sitting in pgstore/EHR (backlog the pipeline hasn't run
    // on). Distinct from `pending` (medium-confidence review). Tolerate absence so
    // an older demo data response never breaks the dashboard.
    pending_in_ehr: z.number().catch(0),
    failed: z.number(),
    // Per-code confidence distribution keyed by code system (drives the dashboard
    // confidence band's system toggle). Falls back to empty bands if absent.
    confidence_buckets: zConfidenceBuckets.catch(EMPTY_BUCKETS),
    trend: z.array(zTrendItem),
    recent_activity: z.array(zRecentActivity),
  })
  .passthrough()

// ─── /api/health (no formal contract — permissive) ───────────────────────────

export const zHealthResponse = z
  .object({ status: z.string() })
  .passthrough()

// ─── /api/codes/search ───────────────────────────────────────────────────────

export const zCodeSearchResult = z
  .object({ code: z.string(), description: z.string().default('') })
  .passthrough()

export const zCodeSearchResponse = z
  .object({
    available: z.boolean(),
    results: z.array(zCodeSearchResult),
  })
  .passthrough()

// ─── /api/modifiers ──────────────────────────────────────────────────────────

export const zModifierOption = z
  .object({ code: z.string(), label: z.string().default(''), auto: z.boolean().default(false) })
  .passthrough()
export const zModifierOptions = z.array(zModifierOption)
