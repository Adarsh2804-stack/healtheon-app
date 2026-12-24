/**
 * The nurse autopilot threshold — a SINGLE global setting shared by the Ari
 * dashboard (the one control) and the case-detail page (which only REFLECTS it).
 * Persisted so it survives navigation/refresh. `off` = null threshold (no autopilot;
 * every case waits for a human — the safe default).
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ThresholdState {
  autopilot: boolean
  thr: number
  setAutopilot: (v: boolean) => void
  setThr: (v: number) => void
}

export const useThresholdStore = create<ThresholdState>()(
  persist(
    (set) => ({
      autopilot: false,
      thr: 90,
      setAutopilot: (autopilot) => set({ autopilot }),
      setThr: (thr) => set({ thr }),
    }),
    { name: 'ari-autopilot-threshold' },
  ),
)

/** The effective threshold (null = off) — what the API calls take. */
export function useThreshold(): number | null {
  const autopilot = useThresholdStore((s) => s.autopilot)
  const thr = useThresholdStore((s) => s.thr)
  return autopilot ? thr : null
}
