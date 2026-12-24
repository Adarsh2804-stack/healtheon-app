/* Shared, mutable state for the platform: users and their roles, what each
   role can do and see, tasks from the agent workstreams and
   system configuration. Persisted to localStorage. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  ACTION_LABEL, ALWAYS_ON, BRANCHES, DASHBOARDS, FULL_ACCESS_ROLES, PERMISSIONS, REVENUE_CYCLE_ROLES, ROLES, SUPPORT_TICKETS, SIGNUPS, USERS,
  type AppUser, type Branch, type DashboardConfig, type ModuleId, type PermAction, type PermMatrix, type Role, type SignupRequest,
} from './data'
import { COMBO_DASHBOARDS, COMBO_PERMISSIONS, COMBO_ROLES, COMBO_USERS } from './combos'
import { logAudit } from './audit'

export interface Ticket { id: string; subject: string; status: string; updated: string; priority: string }

export interface SystemSettings {
  orgName: string; timezone: string; dateFormat: string; currency: string; passwordRotation: string
  /** The client's logo (a data URL), shown first in the menu and on the sign-in page. */
  logo?: string
}

const DEFAULT_SETTINGS: SystemSettings = {
  orgName: 'Brightwater Regional Health', timezone: 'UTC', dateFormat: 'DD Mon YYYY', currency: 'USD ($)',
  passwordRotation: 'Every 90 days',
}

interface AdminState {
  users: AppUser[]; roles: Role[]; permissions: PermMatrix; dashboards: Record<string, DashboardConfig>
  signups: SignupRequest[]; tickets: Ticket[]; settings: SystemSettings
  branches: Branch[]

  // users
  saveUser: (u: AppUser, isNew: boolean) => void
  setUserStatus: (id: string, status: AppUser['status']) => void
  // roles
  addRole: (r: Role, copyFrom?: string) => void
  togglePerm: (roleId: string, mod: ModuleId, action: PermAction) => void
  /** Puts the built-in roles back to their defaults. Roles people created are not touched. */
  resetDefaultRoles: () => void
  // sign-up requests
  requestAccess: (name: string, email: string, note?: string) => string | null
  approveSignup: (id: string, roleId: string, by: string) => void
  declineSignup: (id: string, reason: string, by: string) => void
  // organization: HQ and branches
  saveBranch: (b: Branch, isNew: boolean) => void
  setBranchPeople: (branchId: string, userIds: string[]) => void
  // help & configuration
  addTicket: (t: Ticket) => void
  saveSettings: (s: SystemSettings) => void
}

/** v15: only revenue cycle roles and administrators keep the Revenue Cycle menu. An administrator can still
    switch it on for a role in Roles & Permissions. */
function revenueCycleOnly(s: AdminState): AdminState {
  const permissions = Object.fromEntries(Object.entries(s.permissions).map(([id, p]) => {
    if (FULL_ACCESS_ROLES.includes(id) || REVENUE_CYCLE_ROLES.includes(id)) return [id, p]
    const { pipeline: _p, intelligence: _i, ...rest } = p ?? {}
    void _p; void _i
    return [id, rest]
  })) as PermMatrix
  const rcs = ROLES.find((r) => r.id === 'rcs')!
  return { ...s, permissions, roles: s.roles.map((r) => (r.id === 'rcs' ? { ...r, description: rcs.description } : r)) }
}

/** v16: permissions are View and Create & manage. Approve becomes part of Create & manage; Export is gone. */
function twoLevels(s: AdminState): AdminState {
  const permissions = Object.fromEntries(Object.entries(s.permissions).map(([id, p]) => [id, Object.fromEntries(Object.entries(p ?? {}).map(([m, a]) => {
    const had = (a ?? []) as string[]
    return [m, had.includes('edit') || had.includes('approve') ? ['view', 'edit'] : had.includes('view') || had.includes('export') ? ['view'] : []]
  }))])) as PermMatrix
  return { ...s, permissions }
}

/** v17: a created role and a demo user for every combination of teammates. Anything already there stays as it is. */
function teamCombos(s: AdminState): AdminState {
  const emails = new Set(s.users.map((u) => u.email.toLowerCase()))
  return {
    ...s,
    roles: [...s.roles, ...COMBO_ROLES.filter((c) => !s.roles.some((r) => r.id === c.id))],
    users: [...s.users, ...COMBO_USERS.filter((u) => !emails.has(u.email))],
    permissions: { ...COMBO_PERMISSIONS, ...s.permissions },
    dashboards: { ...COMBO_DASHBOARDS, ...s.dashboards },
  }
}

/** The built-in roles whose permissions differ from their defaults. */
export function changedDefaultRoles(permissions: PermMatrix): Role[] {
  const key = (p?: PermMatrix[string]) => Object.entries(p ?? {}).filter(([m, a]) => a?.length && !ALWAYS_ON.includes(m as ModuleId)).map(([m, a]) => `${m}:${[...a!].sort().join('+')}`).sort().join('|')
  return ROLES.filter((r) => !FULL_ACCESS_ROLES.includes(r.id) && key(permissions[r.id]) !== key(PERMISSIONS[r.id]))
}

/** v18: the demo clinician gets an NPI and a speciality. */
function clinicianNpi(s: AdminState): AdminState {
  const seed = USERS.find((u) => u.roleId === 'clinician')
  return s.users && seed ? { ...s, users: s.users.map((u) => (u.id === seed.id && u.roleId === 'clinician' && !u.npi ? { ...u, npi: seed.npi, speciality: seed.speciality } : u)) } : s
}

export const useAdmin = create<AdminState>()(
  persist(
    (set, get) => ({
      users: [...USERS, ...COMBO_USERS], roles: [...ROLES, ...COMBO_ROLES],
      permissions: { ...PERMISSIONS, ...COMBO_PERMISSIONS }, dashboards: { ...DASHBOARDS, ...COMBO_DASHBOARDS },
      signups: SIGNUPS, tickets: SUPPORT_TICKETS, settings: DEFAULT_SETTINGS, branches: BRANCHES,

      saveUser: (u, isNew) => {
        // Every user must have a role: never save one without a real role.
        if (!get().roles.some((r) => r.id === u.roleId)) return
        const before = get().users.find((x) => x.id === u.id)
        set((s) => ({ users: isNew ? [u, ...s.users] : s.users.map((x) => (x.id === u.id ? u : x)) }))
        const role = get().roles.find((r) => r.id === u.roleId)?.name ?? u.roleId
        logAudit({ area: 'Users', action: isNew ? 'Invited user' : 'Updated user', target: `${u.name} · ${u.email}`,
          detail: isNew ? `Role: ${role}${u.npi ? ` · NPI ${u.npi} · ${u.speciality}` : ''}` : before && before.roleId !== u.roleId ? `Role changed to ${role}` : before && (before.npi !== u.npi || before.speciality !== u.speciality) ? `NPI ${u.npi ?? 'none'} · ${u.speciality ?? 'no speciality'}` : 'Profile details changed' })
      },
      setUserStatus: (id, status) => {
        const u = get().users.find((x) => x.id === id)
        set((s) => ({ users: s.users.map((x) => (x.id === id ? { ...x, status } : x)) }))
        logAudit({ area: 'Users', action: status === 'Suspended' ? 'Suspended user' : status === 'Active' ? 'Reactivated user' : `Set status: ${status}`,
          target: u ? `${u.name} · ${u.email}` : id, detail: u ? `Status ${u.status} → ${status}` : '' })
      },

      requestAccess: (name, email, note) => {
        const e = email.trim().toLowerCase()
        if (get().users.some((u) => u.email.toLowerCase() === e)) return 'This email already has an account. Sign in instead.'
        if (get().signups.some((r) => r.email.toLowerCase() === e && r.status === 'Pending')) return 'A request for this email is already waiting for approval.'
        const n = Math.max(100, ...get().signups.map((r) => Number(r.id.slice(3)) || 0)) + 1
        const req: SignupRequest = { id: `SU-${n}`, name: name.trim() || e.split('@')[0], email: e, at: new Date().toISOString().slice(0, 16), note: note?.trim() || undefined, status: 'Pending' }
        set((s) => ({ signups: [req, ...s.signups] }))
        logAudit({ area: 'Users', action: 'Requested access', target: `${req.name} · ${req.email}`, detail: 'Signed up on the sign-in page', email: req.email })
        return null
      },
      approveSignup: (id, roleId, by) => {
        const r = get().signups.find((x) => x.id === id)
        if (!r || r.status !== 'Pending' || !get().roles.some((x) => x.id === roleId)) return
        const user: AppUser = { id: `u-${id}`, name: r.name, email: r.email, roleId, status: 'Active', lastActive: '', mfa: false }
        set((s) => ({ signups: s.signups.map((x) => (x.id === id ? { ...x, status: 'Approved', roleId, decidedBy: by } : x)), users: [user, ...s.users] }))
        logAudit({ area: 'Users', action: 'Approved sign-up', target: `${r.name} · ${r.email}`, detail: `Role: ${get().roles.find((x) => x.id === roleId)?.name ?? roleId}` })
      },
      declineSignup: (id, reason, by) => {
        const r = get().signups.find((x) => x.id === id)
        if (!r || r.status !== 'Pending') return
        set((s) => ({ signups: s.signups.map((x) => (x.id === id ? { ...x, status: 'Declined', reason, decidedBy: by } : x)) }))
        logAudit({ area: 'Users', action: 'Declined sign-up', target: `${r.name} · ${r.email}`, detail: reason || 'No reason given' })
      },

      addRole: (r, copyFrom) => { set((s) => ({
        roles: [...s.roles, r],
        // a new role is never locked, and always has the Dashboard
        permissions: { ...s.permissions, [r.id]: { ...(copyFrom ? structuredClone(s.permissions[copyFrom] ?? {}) : { tasks: ['view', 'edit'] as PermAction[] }), dashboard: ['view'] } },
        dashboards: { ...s.dashboards, [r.id]: copyFrom ? structuredClone(s.dashboards[copyFrom]) : { cards: [], charts: [], widgets: ['tasks'] } },
      }))
      logAudit({ area: 'Roles & permissions', action: 'Created role', target: r.name, detail: copyFrom ? `Copied from ${get().roles.find((x) => x.id === copyFrom)?.name ?? copyFrom}` : 'Started from basic access' })
      },
      togglePerm: (roleId, mod, action) => {
        // The Dashboard is always on, and locked roles can't be changed.
        if (ALWAYS_ON.includes(mod)) return
        if (FULL_ACCESS_ROLES.includes(roleId) || get().roles.find((r) => r.id === roleId)?.locked) return
        const cur = get().permissions[roleId]?.[mod] ?? []
        const has = cur.includes(action)
        // Create & manage needs View; removing View removes everything.
        const next: PermAction[] = has ? (action === 'view' ? [] : cur.filter((a) => a !== action)) : Array.from(new Set<PermAction>([...cur, action, 'view']))
        set((s) => ({ permissions: { ...s.permissions, [roleId]: { ...s.permissions[roleId], [mod]: next } } }))
        const roleName = get().roles.find((r) => r.id === roleId)?.name ?? roleId
        logAudit({ area: 'Roles & permissions', action: has ? 'Removed permission' : 'Granted permission', target: `${roleName} · ${mod}`,
          detail: has ? (action === 'view' ? 'Removed all access' : `Removed: ${ACTION_LABEL[action]}`) : `Added: ${ACTION_LABEL[action]}` })
      },

      resetDefaultRoles: () => {
        const changed = changedDefaultRoles(get().permissions)
        set((s) => ({
          // built-in roles from their definitions, then every role people created, exactly as it is
          roles: [...ROLES, ...s.roles.filter((r) => !ROLES.some((d) => d.id === r.id))],
          permissions: { ...s.permissions, ...structuredClone(PERMISSIONS) },
        }))
        logAudit({ area: 'Roles & permissions', action: 'Reset default roles', target: 'Built-in roles',
          detail: changed.length ? `Back to default: ${changed.map((r) => r.name).join(', ')}. Created roles not changed` : 'Already at default' })
      },

      saveBranch: (b, isNew) => {
        const before = get().branches.find((x) => x.id === b.id)
        set((s) => ({ branches: isNew ? [...s.branches, b] : s.branches.map((x) => (x.id === b.id ? b : x)) }))
        logAudit({ area: 'Configuration', action: isNew ? `Created ${b.kind === 'HQ' ? 'HQ' : 'branch'}` : before && before.active !== b.active ? (b.active ? 'Reactivated branch' : 'Deactivated branch') : 'Updated branch',
          target: `${b.name} · ${b.code}`, detail: `${b.city}${b.address ? ` · ${b.address}` : ''}` })
      },
      setBranchPeople: (branchId, userIds) => {
        const b = get().branches.find((x) => x.id === branchId)
        const want = new Set(userIds)
        const changed: string[] = []
        set((s) => ({ users: s.users.map((u) => {
          const has = (u.branchIds ?? []).includes(branchId)
          if (has === want.has(u.id)) return u
          changed.push(`${has ? 'removed' : 'added'} ${u.name}`)
          return { ...u, branchIds: has ? (u.branchIds ?? []).filter((x) => x !== branchId) : [...(u.branchIds ?? []), branchId] }
        }) }))
        if (changed.length) logAudit({ area: 'Users', action: 'Changed branch people', target: b ? `${b.name} · ${b.code}` : branchId, detail: changed.join('; ') })
      },

      addTicket: (t) => {
        set((s) => ({ tickets: [t, ...s.tickets] }))
        logAudit({ area: 'Help & support', action: 'Opened support request', target: t.id, detail: t.subject })
      },
      saveSettings: (settings) => {
        const old = get().settings
        const changed = (Object.keys(settings) as (keyof SystemSettings)[]).filter((k) => old[k] !== settings[k])
        set({ settings })
        logAudit({ area: 'Configuration', action: 'Changed system settings', target: 'System settings',
          detail: changed.length ? changed.map((k) => `${k}: ${old[k]} → ${settings[k]}`).join('; ') : 'Saved with no changes' })
      },
    }),
    // v8: adds the Receptionist role (EVA only) without resetting anything else.
    // v7: workflow roles and healtheon.ai accounts. Older versions start fresh.
    {
      name: 'healtheon-admin', version: 18,
      migrate: (persisted, version) => clinicianNpi((() => {
        if (version < 7 || version > 17) return {} as AdminState
        if (version === 17) return persisted as AdminState
        let s = persisted as AdminState
        if (version === 16) return teamCombos(s)
        if (version === 15) return teamCombos(twoLevels(s))
        if (version === 14) return teamCombos(twoLevels(revenueCycleOnly(s)))
        if (version === 7) {
          const id = 'receptionist'
          s = {
            ...s,
            roles: s.roles.some((r) => r.id === id) ? s.roles : [...s.roles, ROLES.find((r) => r.id === id)!],
            permissions: s.permissions[id] ? s.permissions : { ...s.permissions, [id]: PERMISSIONS[id] },
            dashboards: s.dashboards[id] ? s.dashboards : { ...s.dashboards, [id]: DASHBOARDS[id] },
            users: s.users.some((u) => u.email === 'receptionist@healtheon.ai') ? s.users : [...s.users, USERS.find((u) => u.email === 'receptionist@healtheon.ai')!],
          }
        }
        // v9: Clinicians review codes in Cody (view + edit, e.g. set the primary diagnosis)
        const clin = ROLES.find((r) => r.id === 'clinician')!
        s = {
          ...s,
          roles: s.roles.map((r) => (r.id === 'clinician' ? { ...r, teammates: clin.teammates, description: clin.description } : r)),
          permissions: { ...s.permissions, clinician: { ...(s.permissions.clinician ?? {}), coding: ['view', 'edit'] } },
        }
        // v10: one demo account per teammate (Coding Specialist → Cody, Claims Specialist → Clara)
        for (const id of ['codingspec', 'claimsspec']) {
          const role = ROLES.find((r) => r.id === id)!
          const user = USERS.find((u) => u.roleId === id)!
          s = {
            ...s,
            roles: s.roles.some((r) => r.id === id) ? s.roles : [...s.roles, role],
            permissions: s.permissions[id] ? s.permissions : { ...s.permissions, [id]: PERMISSIONS[id] },
            dashboards: s.dashboards[id] ? s.dashboards : { ...s.dashboards, [id]: DASHBOARDS[id] },
            users: s.users.some((u) => u.email === user.email) ? s.users : [...s.users, user],
          }
        }
        // v12: RCM Pipeline and Revenue Intelligence are permissions of their own. Roles that worked past EVA keep
        // seeing them; the Revenue Intelligence Analyst (read-only, no teammates) and their demo account arrive.
        const past: ModuleId[] = ['coding', 'priorauth', 'claims', 'payments', 'denials']
        const perms = { ...s.permissions }
        for (const [rid, p] of Object.entries(perms)) {
          if (past.some((m) => (p?.[m] ?? []).length)) perms[rid] = { pipeline: ['view'], intelligence: ['view'], ...p }
        }
        const ri = ROLES.find((r) => r.id === 'revintel')!
        const riUser = USERS.find((u) => u.email === 'intelligence@healtheon.ai')!
        s = {
          ...s,
          permissions: { ...perms, revintel: perms.revintel ?? PERMISSIONS.revintel },
          roles: s.roles.some((r) => r.id === 'revintel') ? s.roles : [...s.roles, ri],
          dashboards: s.dashboards.revintel ? s.dashboards : { ...s.dashboards, revintel: DASHBOARDS.revintel },
          users: s.users.some((u) => u.email === riUser.email) ? s.users : [...s.users, riUser],
        }
        // v13: alerts are gone; tasks come from the work itself; sign-up requests wait for an administrator
        { const { alertRules: _a, alertsRead: _b, tasks: _c, ...rest } = s as AdminState & { alertRules?: unknown; alertsRead?: unknown; tasks?: unknown }
          void _a; void _b; void _c
          s = { ...rest, signups: rest.signups ?? SIGNUPS,
            permissions: Object.fromEntries(Object.entries(rest.permissions).map(([k, p]) => { const { alerts: _x, ...q } = (p ?? {}) as Record<string, PermAction[]>; void _x; return [k, q] })) as PermMatrix,
            dashboards: Object.fromEntries(Object.entries(rest.dashboards).map(([k, d]) => [k, { ...d, widgets: ['tasks'] as DashboardConfig['widgets'] }])) } }
        // the Payment Posting Specialist approves postings in Remy; the Denials Specialist works in Victor only
        const { claims: _claims, ...denialsPerms } = s.permissions.denials ?? {}
        void _claims
        // v14: HQ and branches; every user is mapped to at least one
        const seedBranches = (email: string) => USERS.find((u) => u.email === email)?.branchIds ?? ['hq']
        return teamCombos(twoLevels(revenueCycleOnly({ ...s, settings: { ...s.settings, timezone: 'UTC' }, branches: s.branches ?? BRANCHES, users: s.users.map((u) => (u.branchIds?.length ? u : { ...u, branchIds: seedBranches(u.email) })),
          permissions: { ...s.permissions, poster: { ...(s.permissions.poster ?? {}), payments: ['view', 'edit'] }, denials: denialsPerms } })))
      })()),
    }
  )
)
