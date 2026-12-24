import type { ReactNode } from 'react'
import { cn } from '../../utils/cn'
import { Skeleton } from '../common/Skeleton'

export type StatCardAccent = 'primary' | 'success' | 'warning' | 'danger'

interface StatCardProps {
  label: string
  value: ReactNode
  hint?: string
  icon: ReactNode
  accent?: StatCardAccent
  loading?: boolean
  /** Tighter padding + smaller value, for pages that must fit on one screen. */
  compact?: boolean
}

const accentClasses: Record<StatCardAccent, { surface: string; icon: string }> = {
  primary: { surface: 'bg-accent', icon: 'text-primary' },
  success: { surface: 'bg-success-surface', icon: 'text-success' },
  warning: { surface: 'bg-warning-surface', icon: 'text-warning' },
  danger:  { surface: 'bg-danger-surface',  icon: 'text-danger'  },
}

export function StatCard({ label, value, hint, icon, accent = 'primary', loading, compact }: StatCardProps) {
  const { surface, icon: iconColor } = accentClasses[accent]

  if (loading) {
    return (
      <div className={cn('glass rounded-2xl flex flex-col', compact ? 'p-4 gap-2' : 'p-5 gap-3')}>
        <div className="flex items-start justify-between">
          <Skeleton className="h-4 w-24 rounded" />
          <Skeleton className="h-9 w-9 rounded-md" />
        </div>
        <Skeleton className="h-8 w-16 rounded" />
        <Skeleton className="h-3 w-32 rounded" />
      </div>
    )
  }

  return (
    <div className={cn('glass rounded-2xl flex items-start', compact ? 'p-4 gap-3' : 'p-5 gap-4')}>
      <span
        className={cn(
          'flex items-center justify-center rounded-xl shrink-0',
          compact ? 'h-9 w-9' : 'h-11 w-11',
          surface,
          iconColor
        )}
      >
        {icon}
      </span>
      <div className={cn('min-w-0 flex flex-col', compact ? 'gap-1' : 'gap-1.5')}>
        <span className={cn('font-medium text-muted', compact ? 'text-[12px]' : 'text-[13px]')}>{label}</span>
        <p className={cn(compact ? 'text-[22px]' : 'text-[28px]', 'font-display font-bold text-foreground leading-none tabular-nums tracking-tight')}>
          {value}
        </p>
        {hint && (
          <p className={cn('text-muted', compact ? 'text-[11px]' : 'text-xs')}>{hint}</p>
        )}
      </div>
    </div>
  )
}
