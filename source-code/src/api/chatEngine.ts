/**
 * Grounded War Room chat — POST /api/ask (chat_platform.ask_teammate).
 * Named chatEngine to avoid confusion with Cody's coding /api/chat.
 */
import { request } from './client'
import { zAskAnswer, type AskAnswer } from '../types/chatSchemas'
import type { Teammate } from '../store/askStore'

export async function ask(
  teammate: Teammate,
  question: string,
  sessionId?: string
): Promise<AskAnswer> {
  const raw = await request<unknown>('post', '/api/ask', {
    data: { teammate, question, session_id: sessionId },
  })
  return zAskAnswer.parse(raw)
}
