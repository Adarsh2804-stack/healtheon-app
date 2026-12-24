/**
 * Grounded-chat (Ask Cody / Ask Ari) message store.
 *
 * Lives at module scope and is persisted to localStorage, so the conversation
 * survives navigating between sidebar pages (and page reloads) — unlike a
 * component-local useState, which resets on unmount. Keyed per teammate so the
 * Cody and Ari conversations are independent.
 */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AskAnswer } from '../types/chatSchemas'

/** The chat channels the demo data accepts (app/api/routers/chat.py `_VALID`). */
export const TEAMMATES = ['cody', 'ari', 'victor', 'eva', 'clara', 'remy', 'healtheon'] as const
export type Teammate = (typeof TEAMMATES)[number]

export interface AskTurn {
  role: 'user' | 'ai'
  text: string
  answer?: AskAnswer
  /** Ask Eva: buttons under a reply (open a page, or answer Eva's question). */
  actions?: { label: string; to?: string; say?: string; primary?: boolean }[]
  /** Ask Healtheon: the teammate that answered (eva, cody, …). */
  by?: string
  /** a refusal from the guardrails */
  error?: boolean
}

interface AskState {
  turns: Record<Teammate, AskTurn[]>
  add: (teammate: Teammate, turn: AskTurn) => void
  clear: (teammate: Teammate) => void
  /** Replace a channel's conversation (Ask Eva: reopen a chat from History). */
  load: (teammate: Teammate, turns: AskTurn[]) => void
  /** Wipe every channel — called on logout and on a user switch, so one account's
   *  conversation can never render for the next person on this browser. */
  clearAll: () => void
}

export const useAskStore = create<AskState>()(
  persist(
    (set) => ({
      turns: Object.fromEntries(TEAMMATES.map((t) => [t, [] as AskTurn[]])) as unknown as Record<
        Teammate,
        AskTurn[]
      >,
      // `?? []` matters: a store persisted before a channel existed rehydrates without that
      // key, and spreading undefined would throw on the first message in the new channel.
      add: (teammate, turn) =>
        set((s) => ({ turns: { ...s.turns, [teammate]: [...(s.turns[teammate] ?? []), turn] } })),
      clear: (teammate) => set((s) => ({ turns: { ...s.turns, [teammate]: [] } })),
      load: (teammate, turns) => set((s) => ({ turns: { ...s.turns, [teammate]: turns } })),
      clearAll: () =>
        set({
          turns: Object.fromEntries(TEAMMATES.map((t) => [t, [] as AskTurn[]])) as unknown as Record<
            Teammate,
            AskTurn[]
          >,
        }),
    }),
    { name: 'healtheon-ask-chat' }
  )
)
