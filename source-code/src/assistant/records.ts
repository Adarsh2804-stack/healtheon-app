/* One search over every teammate's records: EVA appointments, Cody notes, Ari requests, Clara claims,
   Remy postings and Victor denials. Matches the record ID (with or without the dash), the patient's
   name and the MRN. Used by the header search and by Ask Healtheon. All in the browser. */
import { list as evaList, statusOf as evaStatus, OUTCOME_WORD } from '../eva/frontdesk'
import { list as codyList, statusOf as codyStatus, STATUS_WORD } from '../cody/coding'
import { list as ariList, AUTH_WORD } from '../ari/priorAuth'
import { list as claraList, CLAIM_WORD } from '../clara/claims'
import { list as remyList, POST_WORD } from '../remy/posting'
import { list as victorList, CASE_WORD } from '../victor/denials'
import type { TeammateKey } from '../components/common/TeammateAvatar'
import type { ModuleId } from '../admin/data'

export const MODULE_OF: Record<TeammateKey, ModuleId> = {
  eva: 'eligibility', cody: 'coding', ari: 'priorauth', clara: 'claims', remy: 'payments', victor: 'denials',
}
export const NOUN: Record<TeammateKey, string> = {
  eva: 'Appointment', cody: 'Doctor note', ari: 'Prior auth', clara: 'Claim', remy: 'Payment', victor: 'Denial',
}

export interface RecordHit {
  teammate: TeammateKey
  id: string
  name: string
  mrn: string
  status: string
  date: string
  to: string
}

export type Allowed = (t: TeammateKey) => boolean

export function allRecords(allowed: Allowed): RecordHit[] {
  const out: RecordHit[] = []
  if (allowed('eva')) evaList().forEach((a) => out.push({ teammate: 'eva', id: a.id, name: a.patientName, mrn: a.mrn, status: OUTCOME_WORD[evaStatus(a)], date: a.serviceDate, to: `/eva/visits/${a.id}` }))
  if (allowed('cody')) codyList().forEach((r) => {
    const s = codyStatus(r)
    out.push({ teammate: 'cody', id: r.id, name: r.patientName, mrn: r.mrn, status: STATUS_WORD[s], date: r.serviceDate,
      to: s === 'procedure_pending' || s === 'in_progress' || s === 'verifying' ? `/cody?status=${s}` : `/cody/records/${r.id}` })
  })
  if (allowed('ari')) ariList().forEach((r) => out.push({ teammate: 'ari', id: r.id, name: r.patientName, mrn: r.mrn, status: AUTH_WORD[r.status], date: r.serviceDate, to: `/ari/requests/${r.id}` }))
  if (allowed('clara')) claraList().forEach((r) => out.push({ teammate: 'clara', id: r.id, name: r.patientName, mrn: r.mrn, status: CLAIM_WORD[r.status], date: r.serviceDate, to: `/clara/claims/${r.id}` }))
  if (allowed('remy')) remyList().forEach((r) => out.push({ teammate: 'remy', id: r.id, name: r.patientName, mrn: r.mrn, status: POST_WORD[r.status], date: r.serviceDate, to: `/remy/posting/${r.id}` }))
  if (allowed('victor')) victorList().forEach((r) => out.push({ teammate: 'victor', id: r.id, name: r.patientName, mrn: r.mrn, status: CASE_WORD[r.status], date: r.serviceDate, to: `/victor/cases/${r.id}` }))
  return out
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

/** Best matches first: exact ID, then ID part, then name or MRN. */
export function searchRecords(query: string, allowed: Allowed, limit = 8): RecordHit[] {
  const q = query.trim().toLowerCase()
  const sq = squash(q)
  if (sq.length < 2) return []
  const scored: [number, RecordHit][] = []
  for (const r of allRecords(allowed)) {
    const id = squash(r.id), name = r.name.toLowerCase()
    let score = -1
    if (id === sq) score = 0
    else if (id.startsWith(sq) || (/^\d+$/.test(sq) && id.endsWith(sq))) score = 1
    else if (r.mrn && squash(r.mrn) === sq) score = 1
    else if (name.startsWith(q)) score = 2
    else if (name.split(/\s+/).some((w) => w.startsWith(q))) score = 3
    else if (id.includes(sq) || (r.mrn && squash(r.mrn).includes(sq))) score = 4
    else if (q.length > 2 && name.includes(q)) score = 5
    if (score >= 0) scored.push([score, r])
  }
  const sorted = scored.sort((a, b) => a[0] - b[0] || b[1].date.localeCompare(a[1].date)).map(([, r]) => r)
  // keep every teammate in view: at most two per teammate first, then fill up
  const picked: RecordHit[] = [], per = new Map<string, number>()
  for (const r of sorted) { if (picked.length >= limit) break; const n = per.get(r.teammate) ?? 0; if (n < 2) { picked.push(r); per.set(r.teammate, n + 1) } }
  for (const r of sorted) { if (picked.length >= limit) break; if (!picked.includes(r)) picked.push(r) }
  return picked
}

/** The record a message names by ID, if any (EVA-1144, CDY-2106, PA-3011, CLM-5047, RA-7026, VIC-8013). */
export function recordById(text: string, allowed: Allowed): RecordHit | null {
  const m = text.match(/\b(EVA|CDY|PA|CLM|RA|VIC)[-\s]?(\d{3,6})\b/i)
  if (!m) return null
  const id = `${m[1].toUpperCase()}-${m[2]}`
  return allRecords(allowed).find((r) => r.id === id) ?? null
}
