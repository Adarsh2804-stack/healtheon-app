import { Copy, Quote } from 'lucide-react'
import { toast } from 'sonner'
import type { EvidenceItem } from '../../types'
import { cn } from '../../utils/cn'
import { ConfidenceMeter } from './ConfidenceMeter'

interface CodeCardProps {
  code: string | null
  concept?: string
  description: string
  confidence: number  // 0..1
  category: string
  /** Copilot: whether this code is the primary for its category. */
  primary?: boolean
  /** Copilot provenance: reviewer-added/changed codes show a badge instead of confidence. */
  origin?: 'reviewer_added' | 'reviewer_changed'
  modifiers?: string[]
  evidence?: EvidenceItem[]
  /** Whether this card is the active (highlighted) one. */
  selected?: boolean
  /** Toggle selection — wired up only when the code has evidence to show. */
  onSelect?: () => void
  onCopy?: () => void
  className?: string
}

export function CodeCard({
  code,
  concept,
  description,
  confidence,
  category,
  primary = false,
  origin,
  modifiers,
  evidence,
  selected = false,
  onSelect,
  onCopy,
  className,
}: CodeCardProps) {
  const displayValue = code ?? concept ?? '—'
  const evidenceCount = evidence?.length ?? 0
  const hasEvidence = evidenceCount > 0 && !!onSelect
  // Reviewer-authored codes have no Cody confidence/assertion — show provenance instead.
  const byReviewer = origin === 'reviewer_added' || origin === 'reviewer_changed'

  function handleCopy(e: React.MouseEvent) {
    e.stopPropagation()
    navigator.clipboard.writeText(displayValue).catch(() => {})
    toast('Code copied')
    onCopy?.()
  }

  return (
    <div
      role={hasEvidence ? 'button' : undefined}
      tabIndex={hasEvidence ? 0 : undefined}
      aria-pressed={hasEvidence ? selected : undefined}
      onClick={hasEvidence ? onSelect : undefined}
      onKeyDown={
        hasEvidence
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onSelect?.()
              }
            }
          : undefined
      }
      className={cn(
        'bg-card border rounded-lg shadow-sm transition-shadow p-4 flex flex-col gap-3',
        hasEvidence && 'cursor-pointer hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        !hasEvidence && 'hover:shadow-md',
        selected ? 'border-primary ring-1 ring-primary' : 'border-border',
        className
      )}
    >
      {/* Header: code / concept + copy */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xl font-medium text-foreground tracking-widest">
              {displayValue}
            </span>
            {primary && (
              <span className="inline-flex items-center rounded-sm bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
                Primary
              </span>
            )}
            {code === null && concept && (
              <span className="inline-flex items-center rounded-sm bg-muted-surface px-1.5 py-0.5 text-xs font-medium text-muted">
                concept
              </span>
            )}
          </div>
          <span className="text-xs text-muted font-sans">{category}</span>
          {modifiers && modifiers.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 mt-0.5">
              {modifiers.map((m) => (
                <span
                  key={m}
                  className="inline-flex items-center rounded-sm bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-primary"
                >
                  {m}
                </span>
              ))}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy code"
          className="rounded-sm p-1 text-muted hover:text-foreground hover:bg-muted-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Description */}
      <p className="text-sm text-foreground leading-relaxed">{description}</p>

      {/* Confidence meter — Cody codes only; reviewer codes carry no confidence */}
      {!byReviewer && <ConfidenceMeter value={confidence} showLabel />}

      {/* Footer: provenance pill (reviewer codes) + evidence affordance */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {byReviewer && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted-surface px-2.5 py-0.5 text-xs font-medium text-muted">
            <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-primary" />
            {origin === 'reviewer_added' ? 'Added by reviewer' : 'Changed by reviewer'}
          </span>
        )}

        {hasEvidence && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-xs font-medium transition-colors',
              selected ? 'text-primary' : 'text-muted'
            )}
          >
            <Quote className="h-3 w-3" />
            {selected
              ? 'Showing in note'
              : `${evidenceCount} ${evidenceCount === 1 ? 'source' : 'sources'}`}
          </span>
        )}
      </div>
    </div>
  )
}
