import { create } from 'zustand'

/** Whether Ask Healtheon is open, and a question waiting to be sent to it (from the header search). */
interface AssistantState {
  open: boolean
  queued: string | null
  setOpen: (open: boolean) => void
  toggle: () => void
  ask: (q: string) => void
  takeQueued: () => void
}

export const useAssistant = create<AssistantState>((set) => ({
  open: false,
  queued: null,
  setOpen: (open) => set({ open }),
  toggle: () => set((s) => ({ open: !s.open })),
  ask: (q) => set({ open: true, queued: q }),
  takeQueued: () => set({ queued: null }),
}))
