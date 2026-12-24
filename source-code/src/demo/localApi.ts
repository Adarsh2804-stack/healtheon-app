/**
 * Built-in demo demo data.
 *
 * This frontend runs on its own: every request the app's HTTP clients make
 * (Cody, Ari, Victor, Remy, auth) is answered here, in the browser, from demo
 * data. Nothing goes over the network and no server is needed.
 *
 * Routes live in src/demo/routes/*.ts and register with `defineRoutes` from
 * ./registry. Install on an axios instance with `instance.defaults.adapter = demoAdapter`.
 */
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios'
import { AxiosError, AxiosHeaders } from 'axios'
import { Reply, defineRoutes, jobStatus, reply, routes, type Method } from './registry'
import { logAudit, type AuditArea } from '../admin/audit'

// Load every route file (Vite bundles them all).
import.meta.glob('./routes/*.ts', { eager: true })

defineRoutes([
  { method: 'get', path: '/api/jobs/:id', handle: ({ params }) => jobStatus(params.id) ?? reply(404, { detail: 'job_not_found' }) },
  { method: 'get', path: '/api/ari/jobs/:id', handle: ({ params }) => jobStatus(params.id) ?? reply(404, { detail: 'job_not_found' }) },
])

function parseBody(data: unknown): unknown {
  if (typeof data !== 'string') return data ?? null
  try {
    return JSON.parse(data)
  } catch {
    return data
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function handleDemoRequest(method: Method, rawUrl: string, params?: Record<string, unknown>, data?: unknown) {
  const url = new URL(rawUrl, 'http://demo.local')
  const query: Record<string, string> = {}
  url.searchParams.forEach((v, k) => (query[k] = v))
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null) query[k] = Array.isArray(v) ? v.join(',') : String(v)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  for (const r of routes) {
    if (r.method !== method) continue
    const m = r.re.exec(path)
    if (!m) continue
    const p: Record<string, string> = {}
    r.keys.forEach((k, i) => (p[k] = decodeURIComponent(m[i + 1])))
    const out = await r.handle({ method, path, params: p, query, body: parseBody(data) })
    return out instanceof Reply ? out : new Reply(200, out ?? null)
  }
  if (import.meta.env.DEV) console.warn(`[demo] no route for ${method.toUpperCase()} ${path}`)
  return new Reply(404, { detail: `${method.toUpperCase()} ${path} isn't part of the demo.` })
}

// ── audit: every change made through a workstream API lands in the platform audit log ──
type AuditRule = [RegExp, AuditArea, string | ((b: Record<string, unknown>) => string)]
const decisionWord = (b: Record<string, unknown>) => {
  const d = String(b.decision ?? b.action ?? b.status ?? '').toLowerCase()
  return d ? `Decision: ${d.replace(/_/g, ' ')}` : 'Recorded decision'
}
const AUDIT_RULES: AuditRule[] = [
  [/^\/api\/notes\/([^/]+)\/codes$/, 'Cody', 'Saved codes'],
  [/^\/api\/notes$/, 'Cody', 'Added clinical note'],
  [/^\/api\/chat$/, 'Cody', 'Coded a note (Code a Note)'],
  [/^\/api\/ehr\/connect$/, 'Cody', 'Imported notes from EHR'],
  [/^\/api\/admin\/reset$/, 'Cody', 'Reset Cody demo data'],
  [/^\/api\/ask$/, 'Ask teammate', 'Asked a teammate'],
  [/^\/api\/ari\/cases\/([^/]+)\/run$/, 'Ari', 'Ran prior-auth case'],
  [/^\/api\/ari\/cases\/([^/]+)\/decision$/, 'Ari', decisionWord],
  [/^\/api\/ari\/cases\/([^/]+)\/recheck$/, 'Ari', 'Re-checked payer status'],
  [/^\/api\/ari\/demo\/reset$/, 'Ari', 'Reset Ari demo data'],
  [/^\/api\/clara\/claims\/([^/]+)\/run$/, 'Clara', 'Ran claim scrub'],
  [/^\/api\/clara\/claims\/([^/]+)\/decision$/, 'Clara', decisionWord],
  [/^\/api\/remy\/remittances\/([^/]+)\/run$/, 'Remy', 'Ran payment posting'],
  [/^\/api\/remy\/remittances\/([^/]+)\/decision$/, 'Remy', decisionWord],
  [/^\/api\/remy\/webhooks\/era$/, 'Remy', 'Received ERA'],
  [/^\/api\/remy\/demo\/reset$/, 'Remy', 'Reset Remy demo data'],
  [/^\/api\/denials\/bulk-approve$/, 'Victor', 'Bulk-approved denials'],
  [/^\/api\/denials\/([^/]+)\/decision$/, 'Victor', decisionWord],
  [/^\/api\/denials\/([^/]+)\/recheck$/, 'Victor', 'Re-checked denial'],
  [/^\/api\/denials\/([^/]+)\/writeoff$/, 'Victor', 'Wrote off balance'],
  [/^\/api\/denials\/([^/]+)\/submit-to-ch$/, 'Victor', 'Submitted appeal to clearinghouse'],
  [/^\/api\/denials\/([^/]+)\/route$/, 'Victor', 'Routed denial'],
]
function auditRequest(method: Method, rawUrl: string, data: unknown, status: number) {
  if (method === 'get' || rawUrl.includes('/api/auth/')) return
  const path = new URL(rawUrl, 'http://demo.local').pathname.replace(/\/+$/, '')
  const rule = AUDIT_RULES.find(([re]) => re.test(path))
  if (!rule) return
  const [re, area, act] = rule
  const body = (parseBody(data) ?? {}) as Record<string, unknown>
  const id = re.exec(path)?.[1]
  const ids = Array.isArray(body.ids) ? (body.ids as unknown[]).join(', ') : ''
  const note = typeof body.reason === 'string' ? body.reason : typeof body.note === 'string' ? body.note
    : typeof body.question === 'string' ? `“${body.question.slice(0, 80)}”` : typeof body.message === 'string' ? `“${body.message.slice(0, 80)}”` : ''
  logAudit({
    area, action: typeof act === 'function' ? act(body) : act,
    target: id ? decodeURIComponent(id) : ids, detail: status >= 400 ? `Failed (${status})` : note,
    outcome: status >= 400 ? 'Failed' : 'Success',
  })
}

/** Axios adapter that answers from the demo demo data after a short, realistic delay. */
export const demoAdapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
  const method = (config.method ?? 'get').toLowerCase() as Method
  await sleep(120 + Math.random() * 220)
  const res = await handleDemoRequest(method, config.url ?? '/', config.params as Record<string, unknown>, config.data)
  auditRequest(method, config.url ?? '/', config.data, res.status)
  const response: AxiosResponse = {
    data: res.data,
    status: res.status,
    statusText: String(res.status),
    headers: new AxiosHeaders({ 'content-type': 'application/json' }),
    config,
  }
  if (res.status >= 200 && res.status < 300) return response
  throw new AxiosError(`Request failed with status code ${res.status}`, String(res.status), config, null, response)
}

/** Wait for a demo job to finish (stands in for the job WebSocket). */
export async function waitForDemoJob(id: string, timeoutMs = 120_000) {
  const start = Date.now()
  for (;;) {
    const s = jobStatus(id)
    if (!s) throw new Error(`Job ${id} not found.`)
    if (s.status === 'SUCCESS' || s.status === 'FAILED') return s
    if (Date.now() - start > timeoutMs) throw new Error(`Job ${id} timed out.`)
    await sleep(400)
  }
}
