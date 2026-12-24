/**
 * Settings store — persisted preferences.
 *
 * Stored in localStorage under the key "cody-settings" so they survive page
 * reloads and browser restarts.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface SettingsState {
  /** Default max notes per EHR import run. Read by ConnectEhr dialog. */
  ehrBatchLimit: number
  setEhrBatchLimit: (n: number) => void
  /** Copilot mode — when on (the default), the note view exposes edit/approve
   *  controls. On ⇒ human-in-the-loop (Copilot); off ⇒ auto-finalize. */
  copilotEnabled: boolean
  setCopilotEnabled: (v: boolean) => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      ehrBatchLimit: 25,
      setEhrBatchLimit: (n) => set({ ehrBatchLimit: Math.max(1, n) }),
      copilotEnabled: true,
      setCopilotEnabled: (v) => set({ copilotEnabled: v }),
    }),
    { name: 'cody-settings' }
  )
)
