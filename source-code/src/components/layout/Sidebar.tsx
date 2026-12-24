import { NavLink } from 'react-router-dom'
import { cn } from '../../utils/cn'
import { ROUTES } from '../../constants/routes'
import { useUIStore } from '../../store/uiStore'
import { useMe } from '../../admin/access'
import type { ModuleId } from '../../admin/data'
import { ClientBrand, PoweredBy } from './BrandLogo'
import { useAdmin } from '../../admin/store'
import { TeammateAvatar, type TeammateKey } from '../common/TeammateAvatar'

/** A Material Symbols Outlined glyph (parity with the Healtheon AI Workspace design). */
function MSIcon({ name, className, fill }: { name: string; className?: string; fill?: boolean }) {
  return (
    <span className={cn('material-symbols-outlined', fill && 'ms-fill', className)} aria-hidden="true">
      {name}
    </span>
  )
}

/** Whole-cycle views (pipeline, revenue intelligence) are for roles that work beyond EVA. */

interface NavItem {
  label: string
  /** Material Symbols glyph name. */
  icon: string
  to: string
  end?: boolean
  /** Platform-module item: shown only when the signed-in role can view this module. */
  perm?: ModuleId
  /** Only Super Admins and System Administrators see it. */
  adminOnly?: boolean
  /** Shown only if the role can view at least one of these areas. */
  anyOf?: ModuleId[]
  /** A teammate: shown with their portrait instead of an icon. */
  avatar?: TeammateKey
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const NAV_GROUPS: NavGroup[] = [
  {
    // Standalone first entry — no group heading.
    label: '',
    items: [
      { label: 'Dashboard', icon: 'dashboard', to: ROUTES.dashboardHome, end: true, perm: 'dashboard' },
      { label: 'Tasks', icon: 'checklist', to: ROUTES.tasks, end: true, perm: 'tasks' },
    ],
  },
  {
    label: 'Revenue Cycle',
    items: [
      { label: 'RCM Pipeline', icon: 'account_tree', to: ROUTES.pipeline, perm: 'pipeline' },
      { label: 'Appeals & Denials', icon: 'gavel', to: ROUTES.appeals, perm: 'denials', anyOf: ['pipeline', 'intelligence'] },
      { label: 'Revenue Intelligence', icon: 'insights', to: ROUTES.revenueIntelligence, perm: 'intelligence' },
    ],
  },
  {
    label: 'Teammates',
    items: [
      { label: 'Eva · Eligibility', icon: '', avatar: 'eva', to: ROUTES.eva, end: true, perm: 'eligibility' },
      { label: 'Cody · Coding', icon: '', avatar: 'cody', to: ROUTES.cody, end: true, perm: 'coding' },
      { label: 'Ari · Prior auth', icon: '', avatar: 'ari', to: ROUTES.ari, end: true, perm: 'priorauth' },
      { label: 'Clara · Claims', icon: '', avatar: 'clara', to: ROUTES.clara, end: true, perm: 'claims' },
      { label: 'Remy · Remittance', icon: '', avatar: 'remy', to: ROUTES.remy, end: true, perm: 'payments' },
      { label: 'Victor · Appeals', icon: '', avatar: 'victor', to: ROUTES.victor, end: true, perm: 'denials' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Users', icon: 'manage_accounts', to: ROUTES.adminUsers, end: true, perm: 'users' },
      { label: 'Roles & Permissions', icon: 'shield_person', to: ROUTES.adminRoles, end: true, perm: 'roles' },
      { label: 'Organization', icon: 'apartment', to: ROUTES.adminOrganization, end: true, adminOnly: true },
      { label: 'Configuration', icon: 'tune', to: ROUTES.adminConfiguration, end: true, perm: 'config' },
      { label: 'Lookups', icon: 'list_alt', to: ROUTES.adminLookups, end: true, adminOnly: true },
      { label: 'Audit Log', icon: 'history', to: ROUTES.adminAuditLog, end: true, adminOnly: true },
    ],
  },
]

function NavContent({ onNavClick }: { onNavClick?: () => void }) {
  const { can, isAdmin } = useMe()
  const groups = NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => (!i.adminOnly || isAdmin) && (!i.perm || can(i.perm, 'view')) && (!i.anyOf || i.anyOf.some((m) => can(m, 'view')))) }))
    .filter((g) => g.items.length > 0)
  const orgName = useAdmin((s) => s.settings.orgName)
  const orgLogo = useAdmin((s) => s.settings.logo)
  return (
    <div className="relative flex flex-col h-full">
      {/* The client's name and logo first; Powered by HealtheonAI sits in the footer */}
      <ClientBrand name={orgName} logo={orgLogo} className="px-2 mb-7" />

      {/* Navigation */}
      <nav className="relative flex-1 overflow-y-auto no-scrollbar space-y-5 -mx-1 px-1">
        {groups.map((group) => (
          <div key={group.label || 'top'}>
            {group.label && (
              <p className="px-3 mb-1.5 text-[10.5px] font-medium uppercase tracking-[0.12em] text-slate-400">
                {group.label}
              </p>
            )}
            <div className="space-y-0.5">
              {group.items.map(({ label, icon, to, end, avatar }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={onNavClick}
                  className={({ isActive }) =>
                    cn(
                      'nav-link group relative flex items-center gap-3 px-3 py-2 rounded-lg text-[13px]',
                      isActive
                        ? 'bg-[#eef0fd] text-[#3346d3] font-medium'
                        : 'text-slate-600 hover:bg-[#f5f6fa] hover:text-slate-900'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute -left-1 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#3346d3]" />}
                      {avatar ? <TeammateAvatar id={avatar} size={22} className={cn('-mx-px', isActive ? 'ring-2 ring-[#3346d3]/60' : '')} /> : <MSIcon
                        name={icon}
                        className={cn(
                          'nav-icon text-[20px] transition-colors',
                          isActive ? 'text-[#3346d3]' : 'text-slate-400 group-hover:text-slate-600',
                        )}
                      />}
                      <span className="truncate">{label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <footer className="-mx-4 -mb-6 mt-3 border-t border-[#eceef3] px-6 py-3">
        <PoweredBy />
      </footer>
    </div>
  )
}

export function Sidebar() {
  const { sidebarOpen, closeSidebar } = useUIStore()

  return (
    <>
      {/* Desktop: sticky sidebar — always visible on md+ */}
      <aside className="hidden md:flex md:w-[240px] flex-shrink-0 sticky top-0 h-screen flex-col px-4 py-6 border-r border-[#eceef3] bg-white">
        <NavContent />
      </aside>

      {/* Mobile: off-canvas overlay drawer */}
      {sidebarOpen && (
        <>
          {/* Backdrop */}
          <div
            className="fixed inset-0 z-30 bg-foreground/20 md:hidden"
            onClick={closeSidebar}
            aria-hidden="true"
          />
          {/* Drawer */}
          <aside className="fixed left-0 top-0 z-40 h-full w-[240px] flex flex-col px-4 py-6 border-r border-[#eceef3] bg-white shadow-xl md:hidden">
            <NavContent onNavClick={closeSidebar} />
          </aside>
        </>
      )}
    </>
  )
}
