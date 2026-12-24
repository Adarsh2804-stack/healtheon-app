/**
 * AriDashboard (/ari) — Ari's prior-authorization overview: the human-gate queue
 * and the automation/KPI band. Split out of the former combined Dashboard; both
 * child components fetch their own data (shared React-Query cache), so no data
 * logic changed. The grounded "Ask Ari" chat is the floating ChatDock.
 */
import { ShieldCheck, AlertTriangle, ArrowUpRight, Clock, CheckCircle, XCircle, Hourglass, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { useAriAnalytics, useAriReAuthEscalations, useAriCases, useAriQueue } from '../hooks/useAri'
import { SubTabs, type SubTab } from '../components/common/SubTabs'
import { Pager, usePaged } from '../components/common/Pager'
import { useThreshold } from '../store/thresholdStore'
import { AriQueueCard } from '../components/dashboard/AriQueueCard'
import { AriDashboard as AriKpiBand } from '../components/dashboard/AriDashboard'
import { ErrorState } from '../components/common/ErrorState'
import { EmptyState } from '../components/common/EmptyState'
import { Skeleton } from '../components/common/Skeleton'
import type { AriCaseListItem } from '../types/ariSchemas'

// ── Case history table ────────────────────────────────────────────────────────

const STATUS_CFG: Record<string, { label: string; cls: string; icon: React.ReactNode }> = {
  approved:  { label: 'Approved',  cls: 'bg-success-surface text-success',  icon: <CheckCircle className="h-3 w-3" /> },
  submitted: { label: 'Submitted', cls: 'bg-info-surface text-info',        icon: <Zap className="h-3 w-3" /> },
  awaiting:  { label: 'Awaiting',  cls: 'bg-warning-surface text-warning',  icon: <Hourglass className="h-3 w-3" /> },
  denied:    { label: 'Denied',    cls: 'bg-danger-surface text-danger',     icon: <XCircle className="h-3 w-3" /> },
  escalated: { label: 'Escalated', cls: 'bg-danger-surface text-danger',     icon: <AlertTriangle className="h-3 w-3" /> },
  running:   { label: 'Running',   cls: 'bg-muted-surface text-muted',       icon: <Clock className="h-3 w-3" /> },
}

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status.toLowerCase()] ?? { label: status, cls: 'bg-muted-surface text-muted', icon: null }
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cfg.cls}`}>
      {cfg.icon}{cfg.label}
    </span>
  )
}

function CaseRow({ item }: { item: AriCaseListItem }) {
  return (
    <tr className="border-t border-border hover:bg-white/40 transition-colors">
      <td className="px-4 py-1.5 text-sm font-medium">
        <Link to={`/ari/case/${item.patient_id}`} className="hover:text-primary transition-colors">
          {item.patient_label}
        </Link>
      </td>
      <td className="px-4 py-1.5"><StatusBadge status={item.status} /></td>
      <td className="px-4 py-1.5 text-xs text-muted font-mono">{item.payer ?? '—'}</td>
      <td className="px-4 py-1.5 text-xs text-muted font-mono">{item.cpt ?? '—'}</td>
      <td className="px-4 py-1.5">
        {item.score != null && (
          <span className={`text-xs font-mono font-semibold tabular-nums ${item.score >= 0.7 ? 'text-success' : item.score >= 0.4 ? 'text-warning' : 'text-danger'}`}>
            {Math.round(item.score * 100)}%
          </span>
        )}
      </td>
      <td className="px-4 py-1.5">
        {item.routing && (
          <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${item.routing === 'AUTOPILOT' ? 'bg-success-surface text-success' : 'bg-warning-surface text-warning'}`}>
            {item.routing}
          </span>
        )}
      </td>
      <td className="px-4 py-1.5 text-right">
        <Link
          to={`/ari/case/${item.patient_id}`}
          className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
        >
          Open <ArrowUpRight className="h-3 w-3" />
        </Link>
      </td>
    </tr>
  )
}

const BUCKETS = [
  { label: 'Awaiting Decision', dotCls: 'bg-warning', match: (s: string) => s === 'awaiting' },
  { label: 'Approved / Submitted', dotCls: 'bg-success', match: (s: string) => s === 'approved' || s === 'submitted' },
  { label: 'Denied / Escalated', dotCls: 'bg-danger', match: (s: string) => s === 'denied' || s === 'escalated' },
  { label: 'Other', dotCls: 'bg-muted', match: (s: string) => !['awaiting', 'approved', 'submitted', 'denied', 'escalated'].includes(s) },
]

function bucketOf(status: string) {
  return BUCKETS.findIndex((b) => b.match(status))
}

function CaseHistorySection() {
  const { data, isLoading } = useAriCases()
  // Sort by bucket so the status sub-headers stay contiguous across pages.
  const items = useMemo(
    () => [...(data?.items ?? [])].sort((a, b) => bucketOf(a.status) - bucketOf(b.status)),
    [data],
  )
  const { pageItems, pagerProps } = usePaged(items)

  if (isLoading) return <Skeleton className="h-32 w-full rounded-2xl" />

  const sections = BUCKETS.map((b) => ({ ...b, items: pageItems.filter((i) => b.match(i.status)) })).filter(
    (s) => s.items.length > 0,
  )

  return (
    <div className="glass rounded-2xl overflow-hidden">
      <div className="px-5 py-2.5 border-b border-border flex items-center justify-between">
        <h2 className="font-display font-semibold text-sm">Case History</h2>
        <span className="text-[11px] font-mono text-muted">{items.length} total</span>
      </div>
      {items.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted">No prior-auth cases yet.</p>}
      {sections.map(({ label, items: sItems, dotCls }) => (
        <div key={label}>
          <div className="px-4 py-1 bg-muted-surface/50 flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${dotCls}`} />
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{label}</span>
            <span className="text-[11px] font-mono text-muted ml-1">{items.filter((i) => BUCKETS[bucketOf(i.status)]?.label === label).length}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <tbody>
                {sItems.map((item) => <CaseRow key={item.patient_id} item={item} />)}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <Pager {...pagerProps} noun="cases" className="px-4 pb-3 border-t border-border" />
    </div>
  )
}

type ReAuth = NonNullable<ReturnType<typeof useAriReAuthEscalations>['data']>[number]

function ReAuthList({ items }: { items: ReAuth[] }) {
  const { pageItems, pagerProps } = usePaged(items)
  return (
    <div className="rounded-2xl border border-border bg-white shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-100">
          <AlertTriangle className="h-3.5 w-3.5 text-orange-600" />
        </div>
        <span className="flex-1 font-semibold text-sm text-foreground">Re-authorization needed</span>
        <span className="text-[11px] text-muted font-medium tracking-wide uppercase">From Victor</span>
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">No PA denials have been routed back for re-authorization.</p>
      ) : (
        <ul className="divide-y divide-border">
          {pageItems.map((e, i) => (
            <li key={e.patient_id + i} className="flex items-center gap-3 px-4 py-2 hover:bg-muted-surface/60 transition-colors whitespace-nowrap">
              <div className="h-2 w-2 rounded-full bg-orange-400 flex-none" />
              <span className="font-mono text-xs font-semibold text-foreground flex-none">
                {e.victor_case_id ?? e.denial_case_id ?? '—'}
              </span>
              {e.patient_id && (
                <span className="rounded-full bg-muted-surface text-muted px-1.5 py-0 text-[11px] flex-none">pt: {e.patient_id}</span>
              )}
              <span className="flex-1 min-w-0 truncate text-xs text-muted" title={e.detail ?? e.denial_reason ?? e.reason ?? ''}>
                {e.detail ?? e.denial_reason ?? e.reason ?? ''}
              </span>
              {(e.created_at ?? e.escalated_at) && (
                <span className="flex items-center gap-1 text-[11px] text-muted flex-none">
                  <Clock className="h-3 w-3" />
                  {new Date((e.created_at ?? e.escalated_at) as string).toLocaleDateString()}
                </span>
              )}
              {/* Secondary: deep-link to the Victor denial for context */}
              {(e.victor_case_id ?? e.denial_case_id) && (
                <Link
                  to={`/victor/appeal/${e.victor_case_id ?? e.denial_case_id}`}
                  className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-foreground font-medium flex-none"
                >
                  Victor denial <ArrowUpRight className="h-3 w-3" />
                </Link>
              )}
              {/* Open the Ari PA case to re-submit authorization */}
              <Link
                to={`/ari/case/${e.patient_id}`}
                className="inline-flex items-center gap-1 text-[11px] text-orange-600 hover:text-orange-800 font-medium flex-none"
              >
                Open in Ari <ArrowUpRight className="h-3 w-3" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager {...pagerProps} noun="cases" className="px-4 pb-3 border-t border-border" />
    </div>
  )
}

type AriTab = 'overview' | 'queue' | 'history' | 'reauth'

export default function AriDashboard() {
  // Copilot (human gate) vs Autopilot (auto-submit) is set in Settings → Copilot.
  // Here we only READ the effective threshold (null = Copilot, every case waits).
  const threshold = useThreshold()
  const { data, isLoading, isError, error, refetch } = useAriAnalytics(threshold)
  const { data: reAuthEscalations } = useAriReAuthEscalations()
  const { data: queue } = useAriQueue(threshold)
  const { data: cases } = useAriCases()
  const [tab, setTab] = useState<AriTab>('overview')

  const tabs: SubTab<AriTab>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'queue', label: 'Awaiting decision', count: queue?.items.length ?? 0 },
    { id: 'history', label: 'Case history', count: cases?.items?.length ?? 0 },
    { id: 'reauth', label: 'Re-authorization', count: reAuthEscalations?.length ?? 0 },
  ]

  return (
    <div className="h-full min-h-0 flex flex-col gap-4">
      {/* Header */}
      <div className="shrink-0 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground">Ari</h1>
          <p className="text-sm text-muted mt-0.5">
            Prior authorization — case pipeline, automation routing, and decisions.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-lg" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-lg" />
            ))}
          </div>
        </div>
      ) : isError ? (
        <div className="glass rounded-2xl">
          <ErrorState
            message={
              error instanceof Error
                ? `Could not load Ari analytics: ${error.message}`
                : 'Could not load Ari analytics. Reload the page to try again.'
            }
            onRetry={() => void refetch()}
          />
        </div>
      ) : !data || data.total_cases === 0 ? (
        <div className="glass rounded-2xl">
          <EmptyState
            icon={<ShieldCheck className="h-5 w-5" />}
            title="No prior-auth cases yet"
            description="Once Cody codes a note, Ari picks up prior-authorization here — routing, the human-gate queue, and decision outcomes appear on this dashboard."
          />
        </div>
      ) : (
        <>
          <SubTabs tabs={tabs} value={tab} onChange={setTab} className="shrink-0" />
          <div className="flex-1 min-h-0 overflow-y-auto">
            {/* KPI + automation-mix band. The Copilot/Autopilot toggle that drives
                `threshold` lives in Settings → Copilot. */}
            {tab === 'overview' && <AriKpiBand threshold={threshold} />}
            {/* Awaiting-decision queue (human gate) */}
            {tab === 'queue' && <AriQueueCard threshold={threshold} showEmpty />}
            {/* Full case history — all PA cases bucketed by status */}
            {tab === 'history' && <CaseHistorySection />}
            {/* Re-auth escalations from Victor — PA denials routed for re-authorization */}
            {tab === 'reauth' && <ReAuthList items={reAuthEscalations ?? []} />}
          </div>
        </>
      )}
    </div>
  )
}
