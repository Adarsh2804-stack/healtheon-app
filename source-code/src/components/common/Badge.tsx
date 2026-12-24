import { cn } from '../../utils/cn'
import type { StatusVariant } from '../../utils/status'

interface StatusBadgeProps {
  status: StatusVariant
  label?: string
  className?: string
}

const variantStyles: Record<StatusVariant, { dot: string; container: string }> = {
  // `completed` kept (green) for batch/import contexts that label it "ok"/"Coded".
  completed: { container: 'bg-success-surface text-success', dot: 'bg-success' },
  // A note the pipeline has coded but a human hasn't approved yet → "Reviewed" (blue).
  reviewed:  { container: 'bg-info-surface text-info',       dot: 'bg-info' },
  // A human signed off on the codes → "Approved" (green).
  approved:  { container: 'bg-success-surface text-success', dot: 'bg-success' },
  pending:   { container: 'bg-warning-surface text-warning', dot: 'bg-warning' },
  failed:    { container: 'bg-danger-surface text-danger',   dot: 'bg-danger' },
  neutral:   { container: 'bg-muted-surface text-muted',     dot: 'bg-muted' },
}

const defaultLabels: Record<StatusVariant, string> = {
  completed: 'Completed',
  reviewed:  'Reviewed',
  approved:  'Approved',
  pending:   'Pending',
  failed:    'Failed',
  neutral:   'Unknown',
}

export function StatusBadge({ status, label, className }: StatusBadgeProps) {
  const styles = variantStyles[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
        styles.container,
        className
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full shrink-0', styles.dot)} />
      {label ?? defaultLabels[status]}
    </span>
  )
}
