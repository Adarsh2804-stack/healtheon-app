import { Link } from 'react-router-dom'
import { Activity } from 'lucide-react'
import type { Analytics } from '../../types'
import { formatRelative } from '../../utils/format'
import { ROUTES } from '../../constants/routes'
import { Card, CardContent, CardHeader, CardTitle } from '../common/Card'
import { StatusBadge } from '../common/Badge'
import { EmptyState } from '../common/EmptyState'

type ActivityItem = Analytics['recent_activity'][number]
type StatusVariant = 'completed' | 'pending' | 'failed' | 'neutral'

function toStatusVariant(status: string): StatusVariant {
  if (status === 'completed' || status === 'pending' || status === 'failed') return status
  return 'neutral'
}

interface RecentActivityProps {
  items: ActivityItem[]
}

export function RecentActivity({ items }: RecentActivityProps) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>Recent activity</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {items.length === 0 ? (
          <EmptyState
            icon={<Activity className="h-5 w-5" />}
            title="No recent activity"
            description="Notes processed by Cody will appear here."
          />
        ) : (
          <ul className="divide-y divide-border">
            {items.map((item) => (
              <li key={item.id}>
                <Link
                  to={ROUTES.noteDetail(item.id)}
                  className="flex items-center justify-between px-6 py-3.5 hover:bg-muted-surface/60 transition-colors"
                >
                  <span className="text-sm font-medium text-foreground truncate max-w-[180px]">
                    {item.patient_label}
                  </span>
                  <div className="flex items-center gap-4 shrink-0">
                    <StatusBadge status={toStatusVariant(item.status)} />
                    <span className="text-xs text-muted w-16 text-right">
                      {formatRelative(item.date)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
