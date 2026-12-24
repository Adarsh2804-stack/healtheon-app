/* Ask <teammate> · saved conversations (History), one list per teammate. The open chat is saved here as it changes, so
   every conversation can be reopened later, like ChatGPT. Kept in this browser. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { AskTurn, Teammate } from '../store/askStore'

export interface SavedChat { id: string; title: string; updatedAt: number; turns: AskTurn[] }

interface ChatHistory {
  chats: SavedChat[]
  activeId: string | null
  /** Save the open conversation (creates an entry the first time it has a message). */
  sync: (turns: AskTurn[]) => void
  setActive: (id: string | null) => void
  removeChat: (id: string) => void
  clearAll: () => void
}

const titleOf = (turns: AskTurn[]) => {
  const q = turns.find((t) => t.role === 'user')?.text.trim() ?? 'New chat'
  return q.length > 48 ? `${q.slice(0, 47)}…` : q
}

const makeStore = (name: string) => create<ChatHistory>()(
  persist(
    (set, get) => ({
      chats: [],
      activeId: null,
      sync: (turns) => {
        if (!turns.length) return
        const { activeId, chats } = get()
        const existing = activeId ? chats.find((c) => c.id === activeId) : null
        if (existing) {
          if (existing.turns.length === turns.length) return
          set({ chats: chats.map((c) => (c.id === activeId ? { ...c, turns, title: titleOf(turns), updatedAt: Date.now() } : c)) })
          return
        }
        const id = `chat-${Date.now().toString(36)}`
        set({ activeId: id, chats: [{ id, title: titleOf(turns), updatedAt: Date.now(), turns }, ...chats].slice(0, 100) })
      },
      setActive: (id) => set({ activeId: id }),
      removeChat: (id) => set((s) => ({ chats: s.chats.filter((c) => c.id !== id), activeId: s.activeId === id ? null : s.activeId })),
      clearAll: () => set({ chats: [], activeId: null }),
    }),
    { name, version: 1 },
  ),
)

const stores = new Map<Teammate, ReturnType<typeof makeStore>>()
/** The saved-chats store for one teammate (Eva keeps her original storage key). */
export function chatHistoryFor(teammate: Teammate) {
  let s = stores.get(teammate)
  if (!s) { s = makeStore(`healtheon-${teammate}-chats`); stores.set(teammate, s) }
  return s
}
export const useChatHistory = chatHistoryFor('eva')

/** "Today", "Yesterday", "Previous 7 days", "Older" — the ChatGPT grouping. */
export function groupChats(chats: SavedChat[]) {
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const day = 86_400_000
  const groups: { label: string; items: SavedChat[] }[] = [
    { label: 'Today', items: [] }, { label: 'Yesterday', items: [] }, { label: 'Previous 7 days', items: [] }, { label: 'Older', items: [] },
  ]
  for (const c of [...chats].sort((a, b) => b.updatedAt - a.updatedAt)) {
    const t = c.updatedAt
    groups[t >= start.getTime() ? 0 : t >= start.getTime() - day ? 1 : t >= start.getTime() - 7 * day ? 2 : 3].items.push(c)
  }
  return groups.filter((g) => g.items.length)
}
