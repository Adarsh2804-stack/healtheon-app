/* Tasks are the work itself: every record in a teammate that is waiting for a person to act, for the
   roles that can act on it. No due dates, no priorities, no alerts: a task leaves the list the moment
   the work is done. Administrators get integration problems, invites to follow up and people with no branch. */
import { useIntegrations } from '../admin/integrations'
import { list as evaList, statusOf as evaStatus } from '../eva/frontdesk'
import { list as codyList, statusOf as codyStatus } from '../cody/coding'
import { list as ariList } from '../ari/priorAuth'
import { list as claraList } from '../clara/claims'
import { list as remyList } from '../remy/posting'
import { list as victorList } from '../victor/denials'
import { useAdmin } from '../admin/store'
import { useMe } from '../admin/access'
import { MODULE_OF } from '../assistant/records'
import type { TeammateKey } from '../components/common/TeammateAvatar'

export type TaskOwner = TeammateKey | 'admin'

export interface Todo {
  key: string
  owner: TaskOwner
  /** what to do, e.g. "Send to the payer" */
  action: string
  recordId: string
  /** patient, or the person asking for access */
  who: string
  to: string
}

export const OWNER_LABEL: Record<TaskOwner, string> = {
  eva: 'EVA · Eligibility', cody: 'Cody · Coding', ari: 'Ari · Prior auth', clara: 'Clara · Claims',
  remy: 'Remy · Remittance', victor: 'Victor · Appeals', admin: 'Administration',
}

/** Every open task the given checks allow, in revenue-cycle order. */
export function buildTodos(acts: (t: TeammateKey) => boolean, admin: boolean): Todo[] {
  const out: Todo[] = []
  const add = (owner: TaskOwner, action: string, recordId: string, who: string, to: string) =>
    out.push({ key: `${recordId}:${action}`, owner, action, recordId, who, to })

  if (admin) {
    // administrators: broken connections, invites not accepted, people with no branch
    useIntegrations.getState().items.filter((i) => i.state === 'delayed' || i.state === 'paused')
      .forEach((i) => add('admin', i.state === 'paused' ? 'Resume the paused integration' : 'Check the delayed integration', i.id, i.name, '/admin/configuration'))
    useAdmin.getState().users.forEach((u) => {
      if (u.status === 'Invited') add('admin', 'Follow up on the invite', u.id, `${u.name} · ${u.email}`, '/admin/users')
      if (!(u.branchIds ?? []).length) add('admin', 'Map to a branch', u.id, u.name, '/admin/organization')
    })
    return out
  }
  if (acts('eva')) evaList().forEach((a) => {
    const s = evaStatus(a)
    if (s === 'draft') add('eva', 'Run the eligibility check', a.id, a.patientName, `/eva/visits/${a.id}`)
    else if (s === 'expired' || s === 'exhausted' || s === 'not_eligible') add('eva', 'Fix coverage and check again', a.id, a.patientName, `/eva/visits/${a.id}`)
  })
  if (acts('cody')) codyList().forEach((r) => {
    const s = codyStatus(r)
    if (s === 'procedure_pending') add('cody', 'Code the doctor notes', r.id, r.patientName, '/cody?status=procedure_pending')
    else if (s === 'failed') add('cody', 'Code by hand (Cody couldn’t)', r.id, r.patientName, `/cody/records/${r.id}`)
    else if (s === 'partially_coded' && r.auth) add('cody', 'Run the final coding check', r.id, r.patientName, `/cody/records/${r.id}`)
    else if (s === 'coded' && !r.claimId) add('cody', 'Send to Clara for the claim', r.id, r.patientName, `/cody/records/${r.id}`)
  })
  if (acts('ari')) ariList().forEach((r) => {
    if (r.status === 'review_required') add('ari', 'Review and send to the payer', r.id, r.patientName, `/ari/requests/${r.id}`)
    else if (r.status === 'denied') add('ari', 'Reauthorize the denied request', r.id, r.patientName, `/ari/requests/${r.id}`)
    else if (r.status === 'approved' && r.source === 'Cody') add('ari', 'Send back to Cody for final coding', r.id, r.patientName, `/ari/requests/${r.id}`)
  })
  if (acts('clara')) claraList().forEach((r) => {
    if (r.status === 'ready') add('clara', 'Review and approve the claim', r.id, r.patientName, `/clara/claims/${r.id}`)
    else if (r.status === 'approved') add('clara', 'Submit to the clearinghouse', r.id, r.patientName, `/clara/claims/${r.id}`)
  })
  if (acts('remy')) remyList().forEach((r) => {
    if (r.status === 'review') add('remy', 'Review and post the payment', r.id, r.patientName, `/remy/posting/${r.id}`)
  })
  if (acts('victor')) victorList().forEach((r) => {
    if (r.status === 'review') add('victor', 'Review and send the reappeal', r.id, r.patientName, `/victor/cases/${r.id}`)
  })
  return out
}

/** The signed-in person's tasks: teammates they can edit or approve in, or admin follow-ups for administrators. */
export function useTodos(): Todo[] {
  const { can, isAdmin, role } = useMe()
  useAdmin((s) => s.users) // re-render when people or invites change
  useIntegrations((s) => s.items)
  if (!role) return []
  return buildTodos((t) => !isAdmin && can(MODULE_OF[t], 'edit'), isAdmin)
}
