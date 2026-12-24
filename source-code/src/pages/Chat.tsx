/**
 * Chat page — paste a clinical note, get grouped ICD-10 + CPT codes.
 *
 * Layout:
 *   [scrollable message list]
 *   [sticky bottom composer]
 *
 * Empty state shows example-note chips that prefill the composer.
 * Auto-scrolls to the newest message on each new message and on
 * loading → done/error transitions. Respects prefers-reduced-motion.
 */
import { useRef } from 'react'
import { AnimatePresence } from 'framer-motion'
import { ClipboardList } from 'lucide-react'
import { EmptyState } from '../components/common/EmptyState'
import { MessageBubble } from '../components/chat/MessageBubble'
import { Composer, type ComposerHandle } from '../components/chat/Composer'
import { EvidencePanel } from '../components/chat/EvidencePanel'
import { useChat } from '../hooks/useChat'
import { useScrollToBottom } from '../hooks/useScrollToBottom'
import { useEvidencePanelStore } from '../store/evidencePanelStore'

// ─── Example clinical notes for the empty state chips ────────────────────────

const EXAMPLE_NOTES = [
  `Chief Complaint: Shortness of breath and chest tightness.

HPI: 68-year-old male with history of COPD and type 2 diabetes presents with 3-day history of worsening dyspnea on exertion. Inhaler use increased to q4h. O2 sat 91% on room air.

Assessment:
1. COPD exacerbation
2. Type 2 diabetes, stable
3. Hypoxemia

Plan: Nebulizer treatment, prednisone 40 mg PO x 5 days, chest X-ray ordered.`,

  `Chief Complaint: Follow-up colonoscopy with polyp removal.

HPI: 55-year-old female presenting for screening colonoscopy. Family history of colon cancer in father.

Procedure: Colonoscopy performed. One 8mm tubular adenoma found in sigmoid colon and removed via snare polypectomy. Pathology sent.

Assessment: Tubular adenoma, sigmoid colon — benign.`,
]

// ─── Page component ───────────────────────────────────────────────────────────

export default function Chat() {
  const { messages, send, isPending, clear } = useChat()
  const closeEvidence = useEvidencePanelStore((s) => s.close)
  const composerRef = useRef<ComposerHandle>(null)

  function handleClear() {
    closeEvidence()
    clear()
  }

  // Auto-scroll to the newest message (or on loading → done/error). Shared hook —
  // identical behaviour to Ask Cody / Ask Ari.
  const lastMessage = messages.at(-1)
  const lastAiStatus = lastMessage?.role === 'ai' ? lastMessage.status : null
  const sentinelRef = useScrollToBottom(`${messages.length}:${lastAiStatus}`, messages.length > 0)

  function handleChipClick(note: string) {
    composerRef.current?.setText(note)
  }

  return (
    <div className="flex h-full gap-4">
      {/* ── Evidence side panel (left) — opens when a code is clicked ── */}
      <EvidencePanel />

      {/* ── Chat column ── */}
      <div className="flex flex-col h-full flex-1 min-w-0">
      {/* ── Scrollable message list (only this scrolls) ── */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="flex flex-col gap-4 py-4 min-h-full">
        {messages.length === 0 ? (
          /* Empty state */
          <div className="flex flex-col items-center justify-center h-full py-12 gap-6">
            <EmptyState
              icon={<ClipboardList className="h-6 w-6" />}
              title="Code a clinical note"
              description="Paste a note below and Cody returns ICD-10 and CPT codes with confidence and evidence."
            />
            {/* Example note chips */}
            <div className="flex flex-col sm:flex-row gap-2 flex-wrap justify-center max-w-xl">
              <button
                type="button"
                onClick={() => handleChipClick(EXAMPLE_NOTES[0])}
                className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-sans text-muted hover:border-primary hover:text-primary hover:bg-accent transition-colors text-left"
              >
                Try: COPD exacerbation note
              </button>
              <button
                type="button"
                onClick={() => handleChipClick(EXAMPLE_NOTES[1])}
                className="rounded-full border border-border bg-card px-4 py-1.5 text-xs font-sans text-muted hover:border-primary hover:text-primary hover:bg-accent transition-colors text-left"
              >
                Try: Colonoscopy with polypectomy
              </button>
            </div>
          </div>
        ) : (
          /* Message bubbles */
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <MessageBubble key={msg.id} message={msg} onRetry={send} />
            ))}
          </AnimatePresence>
        )}

          {/* Scroll sentinel — always at the bottom of the list */}
          <div ref={sentinelRef} aria-hidden="true" />
        </div>
      </div>

      {/* ── Fixed composer — pinned at the bottom; only the list above scrolls ── */}
      <div className="shrink-0 pt-3">
        <Composer
          ref={composerRef}
          onSend={send}
          isPending={isPending}
          onClear={handleClear}
        />
      </div>
      </div>
    </div>
  )
}
