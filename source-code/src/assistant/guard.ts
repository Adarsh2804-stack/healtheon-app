/* Guardrails for Ask Healtheon and every teammate's Ask: a role sees and changes only what its permissions
   allow. No access to a teammate → nothing from it is shown. View-only → questions are answered, changes are refused. */
import { TEAMMATE_INFO, type TeammateKey } from '../components/common/TeammateAvatar'
import type { ModuleId } from '../admin/data'

/** Messages that change something (button answers like "confirm send PA-3011" too). Questions don't match. */
export const ACTION_RE = /^(please\s+|can you\s+|could you\s+)?(confirm|yes\b|approve|send|submit|post|reject|decline|drop|schedule|book|code|e-?sign|sign|reauthori[sz]e|re-?appeal|appeal|check eligibility|run|pull|upload|delete|resubmit|fix|edit|change|set|mark)\b/i

export const isAction = (q: string) => ACTION_RE.test(q.trim())

export function noAccess(t: TeammateKey, role: string) {
  const n = TEAMMATE_INFO[t].name
  return `**No access to ${n}.** Your role${role ? ` (${role})` : ''} doesn't include ${n} · ${TEAMMATE_INFO[t].role}, so I can't show or change its records. Ask a System Administrator if you need it.`
}

export function viewOnly(t: TeammateKey, role: string) {
  const n = TEAMMATE_INFO[t].name
  return `**View only in ${n}.** Your role${role ? ` (${role})` : ''} can look at ${n}'s records but can't make changes. I can answer questions about them; ask a System Administrator if you need to act here.`
}

/** Which permission each page needs (admin-only pages are checked separately). */
const PAGE_MODULE: [string, ModuleId][] = [
  ['/eva', 'eligibility'], ['/cody', 'coding'], ['/ari', 'priorauth'], ['/clara', 'claims'], ['/remy', 'payments'], ['/victor', 'denials'],
  ['/appeals', 'denials'], ['/pipeline', 'pipeline'], ['/revenue-intelligence', 'intelligence'],
  ['/admin/users', 'users'], ['/admin/roles', 'roles'], ['/admin/configuration', 'config'],
]
/** Whole-cycle pages: revenue cycle roles and administrators. */
const CYCLE_ONLY = ['/appeals']
const ADMIN_ONLY = ['/admin/lookups', '/admin/audit-log', '/settings']

export function pageAllowed(path: string, can: (m: ModuleId) => boolean, isAdmin: boolean): boolean {
  if (ADMIN_ONLY.some((p) => path.startsWith(p))) return isAdmin
  if (CYCLE_ONLY.some((p) => path.startsWith(p)) && !can('pipeline') && !can('intelligence')) return false
  const hit = PAGE_MODULE.find(([p]) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`))
  return hit ? can(hit[1]) : true
}
