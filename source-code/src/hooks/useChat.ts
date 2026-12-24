/**
 * Chat hook — wraps TanStack Query's useMutation over postChat.
 *
 * On submit:
 *  1. Push a user message into the store
 *  2. Push a pending AI message into the store
 *  3. Call the mutation
 *  4. On success: resolve the pending AI message with the response
 *  5. On error: mark the pending AI message as failed
 *
 * On mount, recovers any in-flight coding job that survived a browser refresh:
 * the job_id is checkpointed to localStorage by runCoding() before polling starts
 * so a refresh can reconnect to the server-side job rather than losing all progress.
 */
import { useEffect, useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  runCoding,
  loadPendingCodingJob,
  clearPendingCodingJob,
} from '../api/coding'
import { getJob, pollJob } from '../api/jobs'
import { zChatResponse } from '../types'
import { useChatStore } from '../store/chatStore'

export function useChat() {
  const { messages, addUserMessage, addPendingAi, resolvePendingAi, failPendingAi, clear } =
    useChatStore()

  // Recover an in-flight job that survived a browser refresh.
  // Runs once on mount; the ref prevents double-firing under React StrictMode.
  const recovered = useRef(false)
  useEffect(() => {
    if (recovered.current) return
    recovered.current = true

    const pending = loadPendingCodingJob()
    if (!pending) return

    getJob(pending.jobId)
      .then((job) => {
        if (job.status === 'SUCCESS') {
          clearPendingCodingJob()
          addUserMessage(pending.noteText)
          const aiId = addPendingAi(pending.noteText)
          try {
            resolvePendingAi(aiId, zChatResponse.parse(job.result))
          } catch {
            failPendingAi(aiId, 'Failed to parse coding result')
          }
        } else if (job.status === 'FAILED') {
          clearPendingCodingJob()
          addUserMessage(pending.noteText)
          const aiId = addPendingAi(pending.noteText)
          failPendingAi(aiId, job.error?.split('\n')[0] || 'Coding job failed')
        } else {
          // Still running — reconnect to the WebSocket and wait for completion.
          addUserMessage(pending.noteText)
          const aiId = addPendingAi(pending.noteText)
          pollJob(pending.jobId)
            .then((finished) => {
              clearPendingCodingJob()
              if (finished.status === 'SUCCESS') {
                resolvePendingAi(aiId, zChatResponse.parse(finished.result))
              } else {
                failPendingAi(aiId, finished.error?.split('\n')[0] || 'Coding job failed')
              }
            })
            .catch((err: unknown) => {
              clearPendingCodingJob()
              failPendingAi(
                aiId,
                err instanceof Error ? err.message : 'Lost connection to coding job',
              )
            })
        }
      })
      .catch(() => {
        // Job no longer exists (server restarted) — clear the stale key.
        clearPendingCodingJob()
      })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // POST /api/chat now returns 202 {job_id}; runCoding submits then polls the job
  // to completion and resolves with the same ChatResponse shape, so the UI is
  // unchanged but never blocks on the 30-90s pipeline.
  const mutation = useMutation({
    mutationFn: (noteText: string) => runCoding(noteText),
  })

  function send(noteText: string): void {
    const trimmed = noteText.trim()
    if (!trimmed) return

    addUserMessage(trimmed)
    const aiId = addPendingAi(trimmed)

    // Use mutateAsync's returned promise (backed by the mutation's own
    // execute() chain) instead of mutate()'s onSuccess/onError options.
    // Those options live on the MutationObserver and are only invoked
    // while the observer has listeners — if the user navigates away from
    // /chat before the job finishes, Chat unmounts, the observer loses
    // its listener, and onSuccess/onError silently never fire even though
    // the job completes. The mutateAsync promise resolves unconditionally,
    // so the store update lands even if this hook instance is long gone.
    mutation
      .mutateAsync(trimmed)
      .then((payload) => {
        resolvePendingAi(aiId, payload)
      })
      .catch((err) => {
        const error = err instanceof Error ? err.message : 'Something went wrong'
        failPendingAi(aiId, error)
      })
  }

  return {
    messages,
    send,
    isPending: mutation.isPending,
    clear,
  }
}
