/**
 * NoteAttachment — a compact, scrollable card for a pasted clinical note.
 *
 * A long note pasted into the composer would otherwise render as a giant chat
 * bubble that pushes the whole conversation off-screen. Instead we treat it as
 * an attachment: a fixed-height "note window" with
 *   [icon + title + word count]              [copy]
 *   ── scrollable preview (peek height) ──
 *   [Show full note ↓ / Show less ↑]         [timestamp]
 *
 * Collapsed it peeks the first few lines (with a soft fade); expanded it grows
 * to a taller, still-scrollable window so it never dominates the viewport.
 */
import { useState } from 'react'
import { toast } from 'sonner'
import { FileText, Copy, ChevronDown } from 'lucide-react'
import { copyText } from '../../utils/clipboard'
import { wordCount, formatRelative } from '../../utils/format'
import { cn } from '../../utils/cn'

interface NoteAttachmentProps {
  text: string
  at: string
}

export function NoteAttachment({ text, at }: NoteAttachmentProps) {
  const [expanded, setExpanded] = useState(false)
  const words = wordCount(text)

  async function handleCopy() {
    await copyText(text)
    toast('Note copied')
  }

  return (
    <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-primary text-primary-foreground shadow-md">
      {/* ── Header: icon + title + word count, copy button ── */}
      <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary-foreground/25 bg-primary-foreground/10">
            <FileText className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="font-display font-semibold text-base leading-tight">Clinical note</p>
            <p className="font-mono text-xs text-primary-foreground/70 leading-tight mt-0.5">
              {words} words · pasted note
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => { void handleCopy() }}
          aria-label="Copy note"
          title="Copy note"
          className="shrink-0 -mr-1 grid place-items-center rounded-lg p-2 text-primary-foreground/80 transition-colors hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/40"
        >
          <Copy className="h-5 w-5" />
        </button>
      </div>

      {/* Divider */}
      <div className="h-px bg-primary-foreground/15" />

      {/* ── Scrollable note window ── */}
      <div className="relative">
        <div
          className={cn(
            'scrollbar-note overflow-y-auto px-4 py-4 transition-[max-height] duration-300 ease-out',
            'whitespace-pre-wrap break-words text-[15px] leading-relaxed',
            expanded ? 'max-h-[24rem]' : 'max-h-32'
          )}
        >
          {text}
        </div>
        {/* Soft fade hinting more content when collapsed */}
        {!expanded && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-primary to-transparent" />
        )}
      </div>

      {/* ── Footer: expand toggle + timestamp ── */}
      <div className="flex items-center justify-between gap-2 px-4 pb-4 pt-1">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="group inline-flex items-center gap-1.5 rounded-md font-display font-semibold text-[15px] text-primary-foreground transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-foreground/40"
          aria-expanded={expanded}
        >
          {expanded ? 'Show less' : 'Show full note'}
          <ChevronDown
            className={cn(
              'h-4 w-4 transition-transform duration-200',
              expanded && 'rotate-180'
            )}
          />
        </button>
        <span className="font-sans text-sm text-primary-foreground/60">
          {formatRelative(at)}
        </span>
      </div>
    </div>
  )
}
