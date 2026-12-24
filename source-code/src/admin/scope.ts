/* Branch scoping. Every record belongs to the HQ or a branch (by the patient's MRN). People mapped to the HQ,
   and the Super Admin and System Administrator, see every branch; people mapped to branches see only those. */
import { FULL_ACCESS_ROLES } from './data'
import { useAdmin } from './store'
import { useAuthStore } from '../store/authStore'

/** The sites that have patients in the demo data. Branches an admin adds start with no records. */
const SITES = ['hq', 'cedar', 'lakeside']

export function branchOf(mrn: string): string {
  const n = [...mrn].reduce((s, c) => s + c.charCodeAt(0), 0)
  return SITES[n % SITES.length]
}

/** The branches the signed-in person may see, or null for all of them. */
export function myBranches(): string[] | null {
  const email = useAuthStore.getState().user?.email?.toLowerCase() ?? ''
  const { users, branches } = useAdmin.getState()
  const me = users.find((u) => u.email.toLowerCase() === email)
  if (!me || FULL_ACCESS_ROLES.includes(me.roleId)) return null
  const ids = (me.branchIds ?? ['hq']).filter((id) => branches.find((b) => b.id === id)?.active !== false)
  return ids.includes('hq') ? null : ids
}

export function inScope(mrn: string): boolean {
  const mine = myBranches()
  return !mine || mine.includes(branchOf(mrn))
}
