/**
 * EHR job store — tracks the active import job ID across navigation AND browser refresh.
 *
 * Persisted to localStorage so an in-flight job survives a page reload. Only
 * activeJobId is persisted (actions are recreated on mount, not serialisable).
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface EhrState {
  activeJobId: string | null
  setJob: (id: string) => void
  clear: () => void
}

export const useEhrStore = create<EhrState>()(
  persist(
    (set) => ({
      activeJobId: null,
      setJob: (id) => set({ activeJobId: id }),
      clear: () => set({ activeJobId: null }),
    }),
    {
      name: 'ehr-store',
      partialize: (state) => ({ activeJobId: state.activeJobId }),
    },
  ),
)
