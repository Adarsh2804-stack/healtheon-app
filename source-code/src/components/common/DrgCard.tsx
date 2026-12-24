/**
 * DrgCard — a summary banner for the MS-DRG assigned to a processed note.
 *
 * Renders nothing when `drg` is null (back-compat with notes that have no DRG).
 *
 * Layout:
 *   Header:  eyebrow "MS-DRG" + large mono DRG code + copy button
 *   Body:    description text
 *   Chips:   mdc and severity (omitted when null)
 *   Footer:  principal_dx code + description, procedure codes (mono, comma-sep)
 */
import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '../../utils/cn'
import { copyText } from '../../utils/clipboard'
import type { Drg } from '../../types'

interface DrgCardProps {
  drg: Drg | null | undefined
  className?: string
}

export function DrgCard({ drg, className }: DrgCardProps) {
  if (!drg) return null

  async function handleCopy() {
    await copyText(drg!.code)
    toast('DRG code copied')
  }

  const hasChips = drg.mdc !== null || drg.severity !== null
  const hasPrincipalDx =
    drg.principal_dx !== null &&
    (drg.principal_dx.code !== null || drg.principal_dx.description !== '')
  const hasProcedures = drg.procedures.length > 0
  const hasFooter = hasPrincipalDx || hasProcedures

  return (
    <div
      className={cn(
        'bg-card border border-border rounded-lg shadow-sm p-4 flex flex-col gap-3',
        className
      )}
      aria-label={`MS-DRG ${drg.code}`}
    >
      {/* Header: eyebrow + code + copy */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-sans font-semibold uppercase tracking-wider text-muted">
            MS-DRG
          </span>
          <span className="font-mono text-2xl font-medium text-foreground tracking-widest leading-tight">
            {drg.code}
          </span>
        </div>
        <button
          type="button"
          onClick={() => { void handleCopy() }}
          aria-label="Copy DRG code"
          className="rounded-sm p-1 text-muted hover:text-foreground hover:bg-muted-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0 mt-1"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Description */}
      {drg.description && (
        <p className="text-sm text-foreground leading-relaxed">{drg.description}</p>
      )}

      {/* Chips: MDC + Severity */}
      {hasChips && (
        <div className="flex flex-wrap gap-2">
          {drg.mdc !== null && (
            <Chip label="MDC" value={drg.mdc} />
          )}
          {drg.severity !== null && (
            <Chip label="Severity" value={drg.severity} />
          )}
        </div>
      )}

      {/* Footer: principal_dx + procedures */}
      {hasFooter && (
        <div className="border-t border-border pt-2.5 flex flex-col gap-1.5 text-xs text-muted">
          {hasPrincipalDx && drg.principal_dx && (
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-sans font-medium text-muted">Principal Dx:</span>
              {drg.principal_dx.code && (
                <span className="font-mono text-foreground">{drg.principal_dx.code}</span>
              )}
              {drg.principal_dx.description && (
                <span className="font-sans text-muted">{drg.principal_dx.description}</span>
              )}
            </div>
          )}
          {hasProcedures && (
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="font-sans font-medium text-muted">Procedures:</span>
              <span className="font-mono text-foreground">
                {drg.procedures.join(', ')}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Internal chip ────────────────────────────────────────────────────────────

interface ChipProps {
  label: string
  value: string
}

function Chip({ label, value }: ChipProps) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted-surface px-2.5 py-0.5 text-xs font-sans text-muted">
      <span className="font-medium">{label}:</span>
      <span>{value}</span>
    </span>
  )
}
