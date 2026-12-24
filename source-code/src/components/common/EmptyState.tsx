import type { ReactNode } from 'react'
import { Button } from './Button'

interface EmptyStateProps {
  icon?: ReactNode
  title?: string
  description?: string
  action?: {
    label: string
    onClick: () => void
  }
}

export function EmptyState({
  icon,
  title = 'No notes yet',
  description = 'Connect to your EHR or paste a note in Chat to generate codes.',
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 px-6 text-center">
      {icon && (
        <div className="flex items-center justify-center h-12 w-12 rounded-full bg-muted-surface text-muted">
          {icon}
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <p className="font-display font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted max-w-xs">{description}</p>
      </div>
      {action && (
        <Button variant="secondary" size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </div>
  )
}
