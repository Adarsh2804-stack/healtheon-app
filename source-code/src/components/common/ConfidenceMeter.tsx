import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '../../utils/cn'

interface ConfidenceMeterProps {
  value: number   // 0..1
  showLabel?: boolean
  className?: string
}

function confidenceColor(v: number): string {
  if (v < 0.5) return 'bg-conf-low'
  if (v < 0.8) return 'bg-conf-mid'
  return 'bg-conf-high'
}

export function ConfidenceMeter({ value, showLabel, className }: ConfidenceMeterProps) {
  const reduced = useReducedMotion()
  const pct = Math.min(1, Math.max(0, value)) * 100
  const color = confidenceColor(value)

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div
        className="relative flex-1 h-1.5 rounded-full bg-muted-surface overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Confidence: ${Math.round(pct)}%`}
      >
        <motion.div
          className={cn('h-full rounded-full', color)}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: reduced ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
      {showLabel && (
        <span className="font-mono text-xs text-muted tabular-nums w-8 text-right">
          {Math.round(pct)}%
        </span>
      )}
    </div>
  )
}
