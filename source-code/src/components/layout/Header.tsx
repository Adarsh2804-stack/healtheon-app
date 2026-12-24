import { useEffect, useRef, useState } from 'react'

import { useNavigate } from 'react-router-dom'
import { Menu, LogOut, ChevronDown, UserRound } from 'lucide-react'

import { useUIStore } from '../../store/uiStore'
import { useAuthStore } from '../../store/authStore'
import { GlobalSearch } from '../../assistant/GlobalSearch'
import { useAssistant } from '../../assistant/store'
import { useMe } from '../../admin/access'
import { logAudit } from '../../admin/audit'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function Header() {
  const { toggleSidebar } = useUIStore()
  const user = useAuthStore((s) => s.user)
  const logout = useAuthStore((s) => s.logout)
  const { me, role } = useMe()
  const navigate = useNavigate()
  const assistantOpen = useAssistant((s) => s.open)
  const toggleAssistant = useAssistant((s) => s.toggle)

  const [showProfile, setShowProfile] = useState(false)

  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // Ctrl+J opens Ask Healtheon
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); toggleAssistant() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [toggleAssistant])

  // Close the account menu on outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return
    function onPointerDown(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  function handleLogout() {
    setMenuOpen(false)
    logAudit({ area: 'Sign-in', action: 'Signed out', target: user?.email ?? '' })
    logout()
    void navigate('/login')
  }

  const initials = user?.email ? user.email.slice(0, 2).toUpperCase() : 'CD'
  const displayName = me?.name ?? user?.full_name ?? user?.email ?? ''
  const displayInitials = displayName.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || initials

  const itemCls = 'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-foreground hover:bg-accent transition-colors'

  return (
    <header className="sticky top-0 z-20 flex items-center gap-4 h-16 px-6 lg:px-8 bg-white border-b border-[#eceef3] flex-shrink-0">
      <button
        type="button"
        onClick={toggleSidebar}
        className="md:hidden flex-shrink-0 h-10 w-10 flex items-center justify-center rounded-xl text-secondary hover:bg-white transition-colors"
        aria-label="Toggle sidebar"
      >
        <Menu className="h-5 w-5" />
      </button>

      {/* Global search: records by ID, name or MRN across every teammate, plus pages */}
      <GlobalSearch />

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
        {/* Ask Healtheon: the assistant that does the work */}
        <button type="button" onClick={toggleAssistant} aria-pressed={assistantOpen} title={`Ask Healtheon (${isMac ? '⌘' : 'Ctrl'}+J)`}
          className={'inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition ' + (assistantOpen ? 'border-[#3346d3] bg-[#3346d3] text-white' : 'border-[#c7cdf7] bg-[#eef0fd] text-[#26339c] hover:bg-[#e2e6fc]')}>
          <span className="material-symbols-outlined ms-fill text-[17px]" aria-hidden="true">spa</span>
          <span className="hidden sm:inline">Ask Healtheon</span>
        </button>

        {/* Account */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="Account menu"
            className="flex items-center gap-2.5 rounded-full p-0.5 pr-1 transition hover:bg-[#f5f6fa] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-[#5b6ef0] to-[#3346d3] text-white text-[12.5px] font-semibold">
              {displayInitials}
            </span>
            <span className="hidden lg:block text-left leading-tight">
              <span className="block text-[12.5px] font-medium text-slate-800">{displayName}</span>
              <span className="block text-[11px] text-slate-400">{role?.name ?? 'No role assigned'}</span>
            </span>
            <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-lg z-30"
            >
              <div className="flex items-center gap-3 px-3 py-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#5b6ef0] to-[#3346d3] text-[13px] font-semibold text-white">{displayInitials}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
                  <p className="truncate text-xs text-muted">{role?.name ?? 'No role assigned'}</p>
                </div>
              </div>
              <button role="menuitem" type="button" onClick={() => setShowProfile((v) => !v)} aria-expanded={showProfile} className={itemCls}>
                <UserRound className="h-4 w-4 text-muted" aria-hidden="true" />
                My profile
                <ChevronDown className={`ml-auto h-4 w-4 text-slate-400 transition-transform ${showProfile ? 'rotate-180' : ''}`} aria-hidden="true" />
              </button>
              {showProfile && (
                <dl className="mx-3 mb-1 mt-0.5 space-y-1.5 rounded-xl bg-slate-50 px-3 py-2.5 text-[12px]">
                  <div><dt className="text-slate-400">Email</dt><dd className="truncate text-slate-700">{me?.email ?? user?.email ?? '—'}</dd></div>
                  <div><dt className="text-slate-400">Role</dt><dd className="text-slate-700">{role?.name ?? 'No role assigned'}</dd></div>
                  {me?.status && <div><dt className="text-slate-400">Status</dt><dd className="text-slate-700">{me.status}</dd></div>}
                </dl>
              )}
              <div className="my-1 border-t border-slate-100" />
              <button
                role="menuitem"
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-danger hover:bg-danger-surface transition-colors"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
