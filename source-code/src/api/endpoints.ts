/**
 * Typed API functions — one per demo data endpoint.
 *
 * Each function:
 *  1. Calls `request<unknown>` (raw axios call, type unknown)
 *  2. Parses the response through the matching Zod schema via `parseWith`
 *  3. Returns the inferred TypeScript type
 *
 * On Zod parse failure, `parseWith` throws a descriptive Error so callers
 * (React-Query hooks) surface it cleanly in the UI.
 */
import { request } from './client'
import {
  zChatResponse,
  zNotesPage,
  zNoteDetail,
  zEhrJob,
  zEhrConnectResponse,
  zEhrPatients,
  zAnalytics,
  zHealthResponse,
  zCodeSearchResponse,
  zModifierOptions,
} from '../types'
import type {
  ChatResponse,
  NotesPage,
  NoteDetail,
  EhrJob,
  EhrConnectResponse,
  EhrPatient,
  Analytics,
  HealthResponse,
  NotesParams,
  CodeGroups,
  CodeSearchResponse,
  CodeCategory,
  ModifierOption,
} from '../types'

// ─── Schema parse helper ──────────────────────────────────────────────────────

/**
 * Calls `schema.parse(data)` and re-throws any ZodError with a clear message
 * that includes the failing endpoint path.
 */
function parseWith<T>(
  schema: { parse: (data: unknown) => T },
  data: unknown,
  endpoint: string
): T {
  try {
    return schema.parse(data)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    throw new Error(`Schema validation failed for ${endpoint}: ${msg}`)
  }
}

// ─── Endpoints ────────────────────────────────────────────────────────────────

/** POST /api/chat — submit a clinical note for coding */
export async function postChat(
  noteText: string,
  sessionId?: string
): Promise<ChatResponse> {
  const body: Record<string, unknown> = { note_text: noteText }
  if (sessionId !== undefined) body['session_id'] = sessionId
  const raw = await request<unknown>('post', '/api/chat', { data: body })
  return parseWith(zChatResponse, raw, '/api/chat')
}

/** GET /api/notes — list notes (paginated, filterable) */
export async function getNotes(params: NotesParams): Promise<NotesPage> {
  const raw = await request<unknown>('get', '/api/notes', {
    params: params as Record<string, unknown>,
  })
  return parseWith(zNotesPage, raw, '/api/notes')
}

/** GET /api/notes/:id — full note detail + codes */
export async function getNote(id: string): Promise<NoteDetail> {
  const raw = await request<unknown>('get', `/api/notes/${id}`)
  return parseWith(zNoteDetail, raw, `/api/notes/${id}`)
}

/** POST /api/ehr/connect — kick off an EHR import job. Pass `patientIds` to import
 *  only specific patients; omit it to process all pending notes up to `limit`. */
export async function postEhrConnect(
  limit?: number,
  patientIds?: string[]
): Promise<EhrConnectResponse> {
  const body: Record<string, unknown> = {}
  if (limit !== undefined) body['limit'] = limit
  if (patientIds && patientIds.length > 0) body['patient_ids'] = patientIds
  const raw = await request<unknown>('post', '/api/ehr/connect', { data: body })
  return parseWith(zEhrConnectResponse, raw, '/api/ehr/connect')
}

/** GET /api/ehr/patients — importable patients for the Connect-to-EHR picker */
export async function getEhrPatients(): Promise<EhrPatient[]> {
  const raw = await request<unknown>('get', '/api/ehr/patients')
  return parseWith(zEhrPatients, raw, '/api/ehr/patients').patients
}

/** GET /api/ehr/jobs/:id — poll an EHR import job */
export async function getEhrJob(jobId: string): Promise<EhrJob> {
  const raw = await request<unknown>('get', `/api/ehr/jobs/${jobId}`)
  return parseWith(zEhrJob, raw, `/api/ehr/jobs/${jobId}`)
}

/** GET /api/ehr/jobs/active — running job if one exists, null otherwise.
 *  Used on dashboard mount to recover an in-flight job after browser refresh. */
export async function getActiveEhrJob(): Promise<EhrJob | null> {
  const raw = await request<unknown>('get', '/api/ehr/jobs/active') as { job: unknown }
  if (!raw?.job) return null
  const parsed = zEhrJob.safeParse(raw.job)
  return parsed.success ? parsed.data : null
}

/** GET /api/analytics — dashboard metrics */
export async function getAnalytics(): Promise<Analytics> {
  const raw = await request<unknown>('get', '/api/analytics')
  return parseWith(zAnalytics, raw, '/api/analytics')
}

/** GET /api/health — liveness check (permissive schema) */
export async function getHealth(): Promise<HealthResponse> {
  const raw = await request<unknown>('get', '/api/health')
  return parseWith(zHealthResponse, raw, '/api/health')
}

/** PUT /api/notes/:id/codes — approve & persist a curated code set */
export async function putNoteCodes(
  id: string,
  payload: { codes: CodeGroups; approved_by?: string }
): Promise<NoteDetail> {
  const raw = await request<unknown>('put', `/api/notes/${id}/codes`, { data: payload })
  return parseWith(zNoteDetail, raw, `/api/notes/${id}/codes`)
}

/** GET /api/codes/search — code autocomplete for add-code (ICD-10 / ICD-10-PCS / CPT) */
export async function searchCodes(params: {
  system: CodeCategory
  q: string
  limit?: number
}): Promise<CodeSearchResponse> {
  const raw = await request<unknown>('get', '/api/codes/search', {
    params: params as Record<string, unknown>,
  })
  return parseWith(zCodeSearchResponse, raw, '/api/codes/search')
}

/** GET /api/modifiers — CPT modifier picker options */
export async function getModifiers(): Promise<ModifierOption[]> {
  const raw = await request<unknown>('get', '/api/modifiers')
  return parseWith(zModifierOptions, raw, '/api/modifiers')
}
