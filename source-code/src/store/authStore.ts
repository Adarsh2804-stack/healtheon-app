import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { User } from '../types/authSchemas'
import { useAskStore } from './askStore'
import { useChatHistory } from '../eva/chatHistory'

interface AuthState {
  token: string | null
  user: User | null
  isAuthenticated: boolean
  setAuth: (token: string, user: User) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      isAuthenticated: false,
      // Chat history is persisted to localStorage, so it outlives the auth state and
      // would render for whoever logs in next on this browser. Clear it on logout, and
      // again when a DIFFERENT account signs in — a token expiry or a closed tab can
      // skip logout entirely, so login must not trust that it ran.
      setAuth: (token, user) =>
        set((s) => {
          if (s.user && s.user.id !== user.id) { useAskStore.getState().clearAll(); useChatHistory.getState().clearAll() }
          return { token, user, isAuthenticated: true }
        }),
      logout: () => {
        { useAskStore.getState().clearAll(); useChatHistory.getState().clearAll() }
        set({ token: null, user: null, isAuthenticated: false })
      },
    }),
    { name: 'cody-auth' }
  )
)
