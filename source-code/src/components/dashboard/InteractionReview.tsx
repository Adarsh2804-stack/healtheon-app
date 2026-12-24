/**
 * InteractionReview — the Cody "code confidence" band.
 *
 * Shows, for a toggle-selected code system (ICD-10 / CPT / ICD-10-PCS), how many of
 * the coded codes fall into high / medium / low confidence bands. The counts come
 * from /api/analytics `confidence_buckets` (real per-code confidence persisted in
 * pgstore), bucketed at the same 0.80 / 0.50 thresholds the per-code ConfidenceMeter
 * uses, so this band and the note-detail meters agree.
 *
 * Honesty note: the stored confidence is an UNCALIBRATED ranking score
 * (ICD = L6 adjusted_score; CPT/PCS = L5 neural_score), NOT a probability of
 * correctness — the band says so and never claims auto-finalization.
 */
import { useState } from 'react'
import { cn } from '../../utils/cn'
import type { CodeCategory, ConfidenceBuckets } from '../../types'

interface InteractionReviewProps {
  buckets: ConfidenceBuckets
}

// Toggle order + labels. Keys mirror the demo data code-group keys exactly.
const SYSTEMS: { key: CodeCategory; label: string }[] = [
  { key: 'ICD-10', label: 'ICD-10' },
  { key: 'CPT', label: 'CPT' },
  { key: 'ICD-10-PCS', label: 'PCS' },
]

const EMPTY_BAND = { high: 0, medium: 0, low: 0, total: 0 }

function pct(n: number, total: number): number {
  return total > 0 ? Math.round((n / total) * 100) : 0
}

interface ConfCardProps {
  color: string
  icon: string
  num: number
  label: string
  sub: string
  percent: number
}

function ConfCard({ color, icon, num, label, sub, percent }: ConfCardProps) {
  return (
    <div className="rounded-xl border p-3" style={{ borderColor: color + '30', background: color + '0c' }}>
      <div className="flex items-center justify-between mb-1">
        <span className="material-symbols-outlined text-[16px]" style={{ color }}>{icon}</span>
        <span className="font-mono text-[10px] font-bold" style={{ color }}>{percent}%</span>
      </div>
      <p className="font-manrope text-[22px] font-extrabold leading-none" style={{ color }}>
        {num.toLocaleString()}
      </p>
      <p className="text-[11px] font-bold text-slate-700 mt-1 leading-tight">{label}</p>
      <p className="text-[9.5px] text-secondary leading-tight mt-0.5">{sub}</p>
    </div>
  )
}

export function InteractionReview({ buckets }: InteractionReviewProps) {
  const [system, setSystem] = useState<CodeCategory>('ICD-10')

  const band = buckets?.[system] ?? EMPTY_BAND
  const total = band.total || 0
  const highPct = pct(band.high, total)
  const medPct = pct(band.medium, total)
  const lowPct = pct(band.low, total)
  const label = SYSTEMS.find((s) => s.key === system)?.label ?? system

  return (
    <div className="glass rounded-2xl overflow-hidden flex flex-col">
      {/* header: title + system toggle */}
      <div className="px-5 pt-4 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="text-[13px] font-bold text-slate-800 leading-tight">Code confidence</p>
          <p className="text-[10px] text-secondary leading-tight mt-0.5">
            Distribution of {label} codes by model confidence · uncalibrated ranking score, not a probability
          </p>
        </div>

        {/* Segmented code-system toggle */}
        <div
          role="tablist"
          aria-label="Code system"
          className="flex items-center rounded-md border border-border bg-muted-surface p-0.5 gap-0.5 shrink-0"
        >
          {SYSTEMS.map(({ key, label: btnLabel }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={system === key}
              onClick={() => setSystem(key)}
              className={cn(
                'rounded px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                system === key
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted hover:text-foreground',
              )}
            >
              {btnLabel}
            </button>
          ))}
        </div>
      </div>

      {/* confidence summary cards */}
      <div className="px-5 pt-3 grid grid-cols-3 gap-2.5">
        <ConfCard color="#3346d3" icon="verified" num={band.high} label="High confidence" sub="conf ≥ 0.80" percent={highPct} />
        <ConfCard color="#d97706" icon="fact_check" num={band.medium} label="Medium" sub="0.50 – 0.80" percent={medPct} />
        <ConfCard color="#a23f6b" icon="help" num={band.low} label="Low confidence" sub="conf < 0.50" percent={lowPct} />
      </div>

      {/* segmented progress bar + summary line */}
      <div className="px-5 pt-2.5 pb-4">
        {total > 0 ? (
          <>
            <div className="flex h-2 rounded-full overflow-hidden bg-surface-container">
              <div style={{ width: highPct + '%', background: '#3346d3' }} />
              <div style={{ width: medPct + '%', background: '#d97706' }} />
              <div style={{ width: lowPct + '%', background: '#a23f6b' }} />
            </div>
            <p className="text-[10px] text-secondary mt-1.5">
              {total.toLocaleString()} {label} code{total === 1 ? '' : 's'} scored ·{' '}
              <b style={{ color: '#a23f6b' }}>{band.low.toLocaleString()}</b> low-confidence
            </p>
          </>
        ) : (
          <p className="text-[10px] text-secondary mt-1">No {label} codes have been generated yet.</p>
        )}
      </div>
    </div>
  )
}
