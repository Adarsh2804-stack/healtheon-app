/**
 * ChatDock — the floating "Ask <teammate>" chat, shown on each teammate's dashboard.
 *
 * - A launcher bubble sits bottom-right; clicking it opens the panel.
 * - Desktop (lg+): the panel docks in-flow at ~38% width, so the main content
 *   resizes to ~62% (AppShell renders <main> and <ChatDock> as flex siblings).
 * - Mobile: the panel is a full-height right overlay with a tap-to-close backdrop.
 *
 * The teammate is derived from the route, so no logic changes — it just reuses the
 * existing AskTeammate chat (POST /api/ask) inside a dockable container.
 */
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { MessageCircle } from 'lucide-react'
import AskTeammate from '../../pages/AskTeammate'
import { useChatDockStore } from '../../store/chatDockStore'
import { TEAMMATES, type Teammate } from '../../store/askStore'
import { CHANNEL_LABEL, CHANNEL_ACCENT } from '../../pages/AskTeammate'

/** Route prefix → channel. The dock is only shown on a teammate's own dashboard. */
function teammateForPath(pathname: string): Teammate | null {
  return (
    // EVA has its own full-page Ask Eva tab (/eva/ask), so no floating chat there.
    TEAMMATES.filter((t) => t !== 'eva').find((t) => pathname === `/${t}` || pathname.startsWith(`/${t}/`)) ?? null
  )
}

export function ChatDock() {
  const { pathname } = useLocation()
  const teammate = teammateForPath(pathname)
  const open = useChatDockStore((s) => s.open)
  const openDock = useChatDockStore((s) => s.openDock)
  const closeDock = useChatDockStore((s) => s.closeDock)
  const reduce = useReducedMotion()

  // Close the dock when navigating off a teammate dashboard.
  useEffect(() => {
    if (!teammate && open) closeDock()
  }, [teammate, open, closeDock])

  // Only a teammate's own dashboard hosts its chat.
  if (!teammate) return null

  const label = CHANNEL_LABEL[teammate]
  const accent = CHANNEL_ACCENT[teammate]

  return (
    <>
      {open && (
        <>
          {/* Mobile backdrop — desktop docks in-flow, so no backdrop there */}
          <div
            className="fixed inset-0 z-40 bg-foreground/30 backdrop-blur-sm lg:hidden"
            onClick={closeDock}
            aria-hidden="true"
          />
          <motion.aside
            key={teammate}
            initial={reduce ? false : { x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 right-0 z-50 w-full max-w-md border-l border-border bg-card
                       flex flex-col min-h-0
                       lg:static lg:z-auto lg:w-[38%] lg:min-w-[360px] lg:max-w-[560px] lg:shrink-0"
          >
            <AskTeammate teammate={teammate} onClose={closeDock} />
          </motion.aside>
        </>
      )}

      {!open && (
        <button
          type="button"
          onClick={openDock}
          aria-label={`Open ${label}`}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2 rounded-full pl-4 pr-5 py-3 text-white shadow-lg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ background: accent }}
        >
          <MessageCircle className="h-5 w-5" />
          <span className="text-sm font-semibold">{label}</span>
        </button>
      )}
    </>
  )
}
