import type { HTMLAttributes } from 'react'
import { cn } from '../../utils/cn'

export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('bg-muted-surface animate-pulse rounded-md', className)}
      {...props}
    />
  )
}
