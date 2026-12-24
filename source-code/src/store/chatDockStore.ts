/**
 * Chat-dock store — whether the floating Ask-teammate chat panel is open.
 *
 * Just open/closed state; which teammate the dock hosts is derived from the
 * current route (/cody → Cody, /ari → Ari) inside ChatDock, so there's no
 * teammate to track here.
 */
import { create } from 'zustand'

interface ChatDockState {
  open: boolean
  openDock: () => void
  closeDock: () => void
}

export const useChatDockStore = create<ChatDockState>((set) => ({
  open: false,
  openDock: () => set({ open: true }),
  closeDock: () => set({ open: false }),
}))
