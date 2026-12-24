/**
 * MessageBubble — renders a single chat message.
 *
 * User bubble: right-aligned, primary brand color.
 * AI bubble: left-aligned card with codes, loading skeleton, or error state.
 * Enters with a fade/slide animation (respects prefers-reduced-motion).
 */
import { motion, useReducedMotion } from 'framer-motion'
import { toast } from 'sonner'
import { Stethoscope } from 'lucide-react'
import type { ChatMessage, AiMessage } from '../../store/chatStore'
import type { CodeItem, CodeGroups } from '../../types'
import { Button } from '../common/Button'
import { Skeleton } from '../common/Skeleton'
import { ErrorState } from '../common/ErrorState'
import { CodeGroup } from './CodeGroup'
import { DrgCard } from '../common/DrgCard'
import { NoteAttachment } from './NoteAttachment'
import { useEvidencePanelStore } from '../../store/evidencePanelStore'
import { copyText, formatCodesForCopy } from '../../utils/clipboard'
import { formatRelative, isLongNote } from '../../utils/format'
import { cn } from '../../utils/cn'

/** Does any code in the response carry evidence we can highlight? */
function hasAnyEvidence(groups: CodeGroups): boolean {
  return (['ICD-10', 'CPT', 'ICD-10-PCS'] as const).some((k) =>
    (groups[k] ?? []).some((c) => (c.evidence?.length ?? 0) > 0)
  )
}

// ─── Skeleton placeholder for loading state ───────────────────────────────────

function SkeletonCodeCard() {
  return (
    <div className="bg-card border border-border rounded-lg p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <Skeleton className="h-7 w-28" />
        <Skeleton className="h-6 w-6 rounded-sm" />
      </div>
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="h-2 w-full rounded-full" />
      <Skeleton className="h-5 w-20 rounded-full" />
    </div>
  )
}

// ─── User bubble ──────────────────────────────────────────────────────────────

interface UserBubbleProps {
  text: string
  at: string
}

function UserBubble({ text, at }: UserBubbleProps) {
  // Long, multi-line pastes (clinical notes) render as a compact, scrollable
  // attachment card instead of a bubble that balloons off-screen.
  if (isLongNote(text)) {
    return (
      <div className="flex flex-col items-end gap-1 w-full">
        <NoteAttachment text={text} at={at} />
      </div>
    )
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="max-w-2xl bg-primary text-primary-foreground rounded-lg px-4 py-3">
        <p className="text-sm font-sans whitespace-pre-wrap leading-relaxed">{text}</p>
      </div>
      <span className="text-xs text-muted font-sans">{formatRelative(at)}</span>
    </div>
  )
}

// ─── AI bubble ────────────────────────────────────────────────────────────────

interface AiBubbleProps {
  message: AiMessage
  onRetry?: (noteText: string) => void
}

function AiBubble({ message, onRetry }: AiBubbleProps) {
  // Clicking a code opens the page-level evidence side panel (store-driven, so a
  // single panel serves every AI bubble). The active code's key drives the ring.
  const select = useEvidencePanelStore((s) => s.select)
  const activeKey = useEvidencePanelStore((s) =>
    s.open ? s.selection?.codeKey ?? null : null
  )

  async function handleCopyAll() {
    if (!message.payload) return
    const text = formatCodesForCopy(message.payload.codes)
    await copyText(text)
    toast('All codes copied')
  }

  const noteText = message.payload?.note_text ?? message.noteText
  const showSourceNote =
    !!message.payload && hasAnyEvidence(message.payload.codes) && !!noteText

  function handleSelectCode(key: string, item: CodeItem) {
    select({
      codeKey: key,
      label: item.code ?? item.concept ?? '—',
      category: key.split(':')[0] || 'Code',
      noteText: noteText ?? '',
      evidence: item.evidence ?? [],
    })
  }

  return (
    <div className="flex flex-col items-start gap-1 max-w-4xl w-full">
      {/* Cody avatar + label */}
      <div className="flex items-center gap-2 mb-1">
        <div className="flex items-center justify-center h-7 w-7 rounded-full bg-accent text-accent-foreground border border-border shrink-0">
          <Stethoscope className="h-3.5 w-3.5" />
        </div>
        <span className="text-xs font-sans font-medium text-muted">Cody</span>
      </div>

      <div className="w-full bg-card border border-border rounded-lg p-5 flex flex-col gap-4">
        {/* Loading state */}
        {message.status === 'loading' && (
          <>
            <p className="text-sm text-muted font-sans italic">Reading the note…</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <SkeletonCodeCard />
              <SkeletonCodeCard />
              <SkeletonCodeCard />
            </div>
          </>
        )}

        {/* Error state */}
        {message.status === 'error' && (
          <ErrorState
            message={message.error ?? 'Failed to process the note. Please retry.'}
            onRetry={
              message.noteText
                ? () => onRetry?.(message.noteText)
                : undefined
            }
          />
        )}

        {/* Done state */}
        {message.status === 'done' && message.payload && (
          <>
            {/* Header row */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-display font-semibold text-foreground text-sm">
                Generated codes
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => { void handleCopyAll() }}
              >
                Copy all
              </Button>
            </div>

            {/* MS-DRG summary banner — shown above code groups when present */}
            <DrgCard drg={message.payload.drg} />

            {/* Code groups — click a code to open its evidence in the side panel */}
            <CodeGroup
              groups={message.payload.codes}
              gaps={message.payload.documentation_gaps}
              activeKey={activeKey}
              onSelectCode={showSourceNote ? handleSelectCode : undefined}
            />

            {showSourceNote && (
              <p className="text-xs text-muted font-sans">
                Tip: click a code to see where it came from in the note.
              </p>
            )}
          </>
        )}
      </div>

      <span className="text-xs text-muted font-sans">{formatRelative(message.at)}</span>
    </div>
  )
}

// ─── Main export ──────────────────────────────────────────────────────────────

interface MessageBubbleProps {
  message: ChatMessage
  onRetry?: (noteText: string) => void
}

export function MessageBubble({ message, onRetry }: MessageBubbleProps) {
  const prefersReduced = useReducedMotion()

  return (
    <motion.div
      layout
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'flex w-full',
        message.role === 'user' ? 'justify-end' : 'justify-start'
      )}
    >
      {message.role === 'user' ? (
        <UserBubble text={message.text} at={message.at} />
      ) : (
        <AiBubble message={message} onRetry={onRetry} />
      )}
    </motion.div>
  )
}
