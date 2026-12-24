/**
 * Grounded chat hooks (Ask Cody / Ask Ari) over POST /api/ask.
 * Distinct from useChat (which is Cody's note-coding flow).
 */
import { useMutation } from '@tanstack/react-query'
import { ask } from '../api/chatEngine'
import type { AskAnswer } from '../types/chatSchemas'
import type { Teammate } from '../store/askStore'

export function useAskTeammate(teammate: Teammate, sessionId?: string) {
  return useMutation<AskAnswer, Error, string>({
    mutationFn: (question: string) => ask(teammate, question, sessionId),
  })
}

export const useAskAri = (sessionId?: string) => useAskTeammate('ari', sessionId)
export const useAskCody = (sessionId?: string) => useAskTeammate('cody', sessionId)
