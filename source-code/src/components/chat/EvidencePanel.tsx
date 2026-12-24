/**
 * EvidencePanel — a left-side panel for the chat page that shows the source note
 * with the selected code's evidence highlighted.
 *
 * Pinned beside the message list (side-by-side on lg, an overlay drawer on
 * smaller screens) so the reader can check a code's evidence without scrolling
 * up and down. Driven by the page-level evidence-panel store, so a single panel
 * serves every AI bubble. Slides in from the left.
 */
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { X, ScrollText } from 'lucide-react'
import { useEvidencePanelStore } from '../../store/evidencePanelStore'
import { HighlightedNoteText } from '../notes/HighlightedNoteText'

export function EvidencePanel() {
  const { open, selection, close } = useEvidencePanelStore()
  const prefersReduced = useReducedMotion()

  return (
    <AnimatePresence>
      {open && selection && (
        <>
          {/* Backdrop — only below lg, where the panel overlays the messages */}
          <motion.div
            key="evidence-backdrop"
            className="fixed inset-0 z-30 bg-foreground/20 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            aria-hidden="true"
          />

          <motion.aside
            key="evidence-panel"
            initial={prefersReduced ? false : { x: -24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { x: -24, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={[
              // Side-by-side on lg; overlay drawer below lg
              'z-40 flex flex-col rounded-xl border border-border bg-card shadow-lg',
              'fixed inset-y-4 left-4 w-[min(22rem,90vw)]',
              'lg:static lg:inset-auto lg:w-[22rem] lg:shrink-0 lg:h-full lg:shadow-md',
            ].join(' ')}
            aria-label="Code evidence"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <ScrollText className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-semibold text-sm text-foreground leading-tight">
                    Evidence
                  </p>
                  <p className="text-xs text-muted font-sans leading-tight mt-0.5 truncate">
                    <span className="font-mono text-foreground">{selection.label}</span>
                    <span className="mx-1">·</span>
                    {selection.category}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Close evidence panel"
                className="shrink-0 -mr-1 rounded-md p-1.5 text-muted hover:bg-muted-surface hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Note with highlighted evidence */}
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <HighlightedNoteText
                text={selection.noteText}
                evidence={selection.evidence}
              />
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  )
}
