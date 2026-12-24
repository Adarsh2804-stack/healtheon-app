/**
 * In-browser demo data: route registry and shared helpers (see localApi.ts).
 *
 * This frontend runs on its own: every request the app's HTTP clients make
 * (Cody, Ari, Victor, Remy, auth) is answered here, in the browser, from demo
 * data. Nothing goes over the network and no server is needed.
 *
 * Each area registers its routes in src/demo/routes/*.ts with `defineRoutes`.
 * A route is a method, a path pattern ("/api/ari/cases/:id") and a handler that
 * returns the response body (or `reply(status, body)` for a non-200 answer).
 * The handlers' data must satisfy the same Zod schemas the app parses with.
 */
export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

export interface DemoRequest {
  method: Method
  path: string
  params: Record<string, string>
  query: Record<string, string>
  body: any // eslint-disable-line @typescript-eslint/no-explicit-any
}

export interface DemoRoute {
  method: Method
  path: string
  handle: (req: DemoRequest) => unknown
}

export class Reply {
  status: number
  data: unknown
  constructor(status: number, data: unknown) {
    this.status = status
    this.data = data
  }
}
/** Answer with a specific HTTP status (e.g. 404) instead of 200. */
export const reply = (status: number, data: unknown) => new Reply(status, data)

export const routes: { method: Method; re: RegExp; keys: string[]; handle: DemoRoute['handle'] }[] = []

export function defineRoutes(list: DemoRoute[]) {
  for (const r of list) {
    const keys: string[] = []
    const re = new RegExp(
      '^' +
        r.path
          .replace(/\/+$/, '')
          .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
          .replace(/:(\w+)/g, (_, k: string) => {
            keys.push(k)
            return '([^/]+)'
          }) +
        '/?$',
    )
    routes.push({ method: r.method, re, keys, handle: r.handle })
  }
}

// ─── Simulated async jobs ────────────────────────────────────────────────────
// Some endpoints answer 202 {job_id} and the app then waits for the job. Demo
// jobs run for `ms` and then succeed with `result`.

interface DemoJob { id: string; kind: string; start: number; ms: number; result: unknown; patient_id?: string | null; thread_id?: string | null }
const jobs = new Map<string, DemoJob>()
let jobSeq = 1

export function createJob(kind: string, result: unknown | (() => unknown), ms = 2500, extra: { patient_id?: string | null; thread_id?: string | null } = {}) {
  const id = `demo-job-${Date.now().toString(36)}-${jobSeq++}`
  jobs.set(id, { id, kind, start: Date.now(), ms, result, ...extra })
  return { job_id: id, status: 'PENDING', kind }
}

export function jobStatus(id: string) {
  const j = jobs.get(id)
  if (!j) return null
  const elapsed = Date.now() - j.start
  const done = elapsed >= j.ms
  if (done && typeof j.result === 'function') j.result = (j.result as () => unknown)()
  const now = new Date().toISOString()
  return {
    id: j.id,
    kind: j.kind,
    status: done ? 'SUCCESS' : elapsed < 300 ? 'PENDING' : 'RUNNING',
    patient_id: j.patient_id ?? null,
    thread_id: j.thread_id ?? null,
    result: done ? j.result : null,
    error: null,
    progress: { percent: Math.min(100, Math.round((elapsed / j.ms) * 100)) },
    created_at: new Date(j.start).toISOString(),
    updated_at: now,
  }
}

// ─── Small helpers shared by the route files ────────────────────────────────

/** Deterministic pseudo-random numbers, so demo data is the same on every load. */
export function seeded(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

/** ISO timestamp `days` days (may be fractional) before now. */
export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

/** Page a list the way the real APIs do: ?page=1&page_size=20 or ?offset=&limit=. */
export function pageOf<T>(items: T[], query: Record<string, string>, defaultSize = 20) {
  const size = Number(query.page_size ?? query.limit ?? query.size ?? defaultSize) || defaultSize
  const offset = query.offset !== undefined ? Number(query.offset) : ((Number(query.page ?? 1) || 1) - 1) * size
  return { items: items.slice(offset, offset + size), total: items.length, page: Math.floor(offset / size) + 1, page_size: size }
}
