import { useEffect, useRef } from 'react'

/**
 * Auto-scroll helper for chat-style message lists. Returns a ref to place on a
 * bottom sentinel <div>; whenever `signal` changes, the sentinel is scrolled
 * into view, respecting prefers-reduced-motion. Pass a value that changes
 * exactly when a scroll is wanted — e.g. `` `${count}:${status}` ``.
 *
 * Shared by the note-coding chat (Chat.tsx / "Code a Note") and the grounded
 * Ask Cody / Ask Ari page so their scroll behaviour stays identical instead of
 * being reimplemented per page.
 *
 * @param signal  a change triggers a scroll to the bottom
 * @param enabled skip scrolling while false (e.g. the empty state, before any
 *                message exists)
 */
export function useScrollToBottom(signal: unknown, enabled = true) {
  const sentinelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!enabled) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    sentinelRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'end',
    })
  }, [signal, enabled])
  return sentinelRef
}
