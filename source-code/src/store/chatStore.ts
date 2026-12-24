/**
 * Chat session store — in-memory only (no localStorage).
 * Each browser session starts fresh; the demo data is the source of truth.
 */
import { create } from 'zustand'
import type { ChatResponse } from '../types'

// ─── Message types ──────────────────────────────────────────────────────────

export interface UserMessage {
  id: string
  role: 'user'
  at: string
  /** The raw clinical note text the user submitted */
  text: string
}

export interface AiMessage {
  id: string
  role: 'ai'
  at: string
  status: 'loading' | 'done' | 'error'
  /** The original note text — kept so we can retry on error */
  noteText: string
  payload?: ChatResponse
  error?: string
}

export type ChatMessage = UserMessage | AiMessage

// ─── Store ───────────────────────────────────────────────────────────────────

interface ChatState {
  messages: ChatMessage[]
  /** Add a user bubble; returns the new message id */
  addUserMessage: (text: string) => string
  /** Add a loading AI bubble; returns the new message id */
  addPendingAi: (noteText: string) => string
  /** Resolve a loading AI bubble with the server response */
  resolvePendingAi: (id: string, payload: ChatResponse) => void
  /** Mark a loading AI bubble as failed */
  failPendingAi: (id: string, error: string) => void
  /** Clear all messages (new session) */
  clear: () => void
}

let _idCounter = 0
function nextId(): string {
  return `msg-${Date.now()}-${++_idCounter}`
}

export const useChatStore = create<ChatState>((set) => ({
  messages: [],

  addUserMessage(text: string): string {
    const id = nextId()
    const msg: UserMessage = { id, role: 'user', at: new Date().toISOString(), text }
    set((s) => ({ messages: [...s.messages, msg] }))
    return id
  },

  addPendingAi(noteText: string): string {
    const id = nextId()
    const msg: AiMessage = {
      id,
      role: 'ai',
      at: new Date().toISOString(),
      status: 'loading',
      noteText,
    }
    set((s) => ({ messages: [...s.messages, msg] }))
    return id
  },

  resolvePendingAi(id: string, payload: ChatResponse): void {
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id === id && m.role === 'ai') {
          const updated: AiMessage = { ...(m as AiMessage), status: 'done', payload }
          return updated
        }
        return m
      }),
    }))
  },

  failPendingAi(id: string, error: string): void {
    set((s) => ({
      messages: s.messages.map((m) => {
        if (m.id === id && m.role === 'ai') {
          const updated: AiMessage = { ...(m as AiMessage), status: 'error', error }
          return updated
        }
        return m
      }),
    }))
  },

  clear(): void {
    set({ messages: [] })
  },
}))
