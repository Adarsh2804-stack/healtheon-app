/* Who is signed in, which role they have, and what that role allows.
   Every page and button in the platform modules checks `can()`. */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuthStore } from '../store/authStore'
import { useAdmin } from './store'
import { ALWAYS_ON, FULL_ACCESS_ROLES, MODULES, type ModuleId, type PermAction } from './data'
import { Empty, Page, Panel } from './ui'

export function useMe() {
  const email = useAuthStore((s) => s.user?.email ?? '')
  const users = useAdmin((s) => s.users)
  const roles = useAdmin((s) => s.roles)
  const permissions = useAdmin((s) => s.permissions)
  const me = users.find((u) => u.email.toLowerCase() === email.toLowerCase() && u.status !== 'Suspended')
  const role = me ? roles.find((r) => r.id === me.roleId) : undefined
  const can = (mod: ModuleId, action: PermAction = 'view'): boolean => {
    if (!role) return false
    const def = MODULES.find((m) => m.id === mod)
    if (!def || !def.actions.includes(action)) return false
    if (ALWAYS_ON.includes(mod)) return true // every role has the Dashboard and Tasks
    return (permissions[role.id]?.[mod] ?? []).includes(action)
  }
  const isAdmin = !!role && FULL_ACCESS_ROLES.includes(role.id)
  /** a revenue cycle person: sees the whole cycle, not only their teammates */
  const seesCycle = can('pipeline', 'view') || can('intelligence', 'view')
  return { email, me, role, can, isAdmin, seesCycle }
}

/** Pages only Super Admins and System Administrators can open (e.g. Settings). */
export function AdminOnly({ label, children }: { label: string; children: ReactNode }) {
  const { isAdmin } = useMe()
  if (isAdmin) return <>{children}</>
  return (
    <Page>
      <Panel>
        <Empty icon="lock" title={`Only administrators can open ${label}`} text="Ask a System Administrator if you need something changed here." />
        <div className="flex justify-center"><Link to="/dashboard" className="text-[12.5px] font-semibold text-primary hover:underline">Go to Dashboard</Link></div>
      </Panel>
    </Page>
  )
}

/** Shows the page only when the signed-in role can view the module. */
export function Guard({ module, children }: { module: ModuleId; children: ReactNode }) {
  const { can, me, email } = useMe()
  if (can(module, 'view')) return <>{children}</>
  const label = MODULES.find((m) => m.id === module)?.label ?? 'this page'
  return (
    <Page>
      <Panel>
        <Empty
          icon="lock"
          title={`Your role can’t open ${label}`}
          text={me ? 'Ask a System Administrator to add it to your role in Roles & Permissions.' : `${email || 'This account'} isn’t set up as a platform user yet. Ask a System Administrator to add you in Users.`}
        />
        <div className="flex justify-center"><Link to="/dashboard" className="text-[12.5px] font-semibold text-primary hover:underline">Go to Dashboard</Link></div>
      </Panel>
    </Page>
  )
}

/** Shows the page when the role can view at least one of the given areas (whole-cycle views). */
export function GuardAny({ modules, label, children }: { modules: ModuleId[]; label: string; children: ReactNode }) {
  const { can } = useMe()
  if (modules.some((m) => can(m, 'view'))) return <>{children}</>
  return (
    <Page>
      <Panel>
        <Empty icon="lock" title={`Your role can’t open ${label}`} text="It shows the whole revenue cycle, for revenue cycle roles and administrators. Ask a System Administrator if you need it." />
        <div className="flex justify-center"><Link to="/dashboard" className="text-[12.5px] font-semibold text-primary hover:underline">Go to Dashboard</Link></div>
      </Panel>
    </Page>
  )
}
