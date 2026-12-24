/**
 * VictorDashboard (/victor) — Denials reviewer queue.
 *
 * Two separate worklist sections:
 *   • Prior Auth Denials  — sourced from Ari SA-6 (denial_source = "prior_auth")
 *   • Claim Denials       — sourced from Remy RA-7 routing underpaid/denied claims
 *                           (denial_source = "clearinghouse" | "remittance")
 *
 * Each section shows: confidence pill, deadline badge, root-cause hypothesis, deny action.
 * Claim denials flow in automatically from Remy's RA-7 payment-routing subagent.
 */
import { Fragment, useMemo, useState, useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Gavel, AlertTriangle, CheckCircle, DollarSign, BarChart3, RefreshCw, ShieldX, FileX, Loader2, CheckCircle2 } from 'lucide-react'
// ShieldX is still used by WorklistSection icon for PA Denials
import { useVictorQueue, useVictorAlerts, useVictorAnalytics, useBulkApproveVictor } from '../hooks/useVictor'
import { ROUTES } from '../constants/routes'
import { ErrorState } from '../components/common/ErrorState'
import { Skeleton } from '../components/common/Skeleton'
import { SubTabs, type SubTab } from '../components/common/SubTabs'
import { Pager, usePaged } from '../components/common/Pager'
import type { VictorQueueItem } from '../types/victorSchemas'

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmtDollars(cents?: number | null) {
  if (cents == null) return '—'
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function fmtPct(x?: number | null) {
  if (x == null) return '—'
  return `${Math.round(x * 100)}%`
}

function deadlineBadge(tier?: string | null) {
  if (!tier) return null
  const cfg: Record<string, { cls: string; label: string }> = {
    critical: { cls: 'bg-danger-surface text-danger', label: '< 4h' },
    warning: { cls: 'bg-warning-surface text-warning', label: '< 24h' },
    ok: { cls: 'bg-success-surface text-success', label: 'On time' },
  }
  const c = cfg[tier] ?? cfg.ok
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.cls}`}>
      {c.label}
    </span>
  )
}

function confidencePill(conf?: number | null) {
  if (conf == null) return null
  const pct = Math.round(conf * 100)
  const cls =
    pct >= 70
      ? 'bg-success-surface text-success'
      : pct >= 40
      ? 'bg-warning-surface text-warning'
      : 'bg-danger-surface text-danger'
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-mono font-semibold ${cls}`}>
      {pct}%
    </span>
  )
}

function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string
  value: ReactNode
  sub?: string
  icon: ReactNode
}) {
  return (
    <div className="glass rounded-2xl px-4 py-3 flex items-start gap-3">
      <div className="grid place-items-center h-9 w-9 rounded-xl bg-muted-surface text-muted flex-none">
        {icon}
      </div>
      <div>
        <div className="text-[11px] uppercase tracking-wide text-muted">{label}</div>
        <div className="font-display text-xl font-extrabold mt-0.5">{value}</div>
        {sub && <div className="text-xs text-muted mt-0.5">{sub}</div>}
      </div>
    </div>
  )
}

// ── Pipeline progress banner ──────────────────────────────────────────────────

const STAGE_LABELS: Record<string, string> = {
  received:             'Received',
  classifying:          'Classifying denial',
  root_cause_analysis:  'Root-cause analysis',
  routing_decision:     'Routing decision',
  drafting_appeal:      'Drafting appeal',
  drafting_correction:  'Drafting correction',
  pending_human_review: 'Ready for review',
}

function stageLabel(state?: string | null): string {
  if (!state) return 'Processing'
  return STAGE_LABELS[state.toLowerCase()] ?? state.replace(/_/g, ' ')
}

function PipelineProgress({ processingItems }: { processingItems: VictorQueueItem[] }) {
  const [justDone, setJustDone] = useState(false)
  const prevCount = useRef(0)

  // When processing drops to 0, show a brief "done" flash
  useEffect(() => {
    if (prevCount.current > 0 && processingItems.length === 0) {
      setJustDone(true)
      const t = setTimeout(() => setJustDone(false), 4000)
      return () => clearTimeout(t)
    }
    prevCount.current = processingItems.length
  }, [processingItems.length])

  if (processingItems.length === 0 && !justDone) return null

  if (justDone) {
    return (
      <div className="rounded-xl border border-success/20 bg-success-surface px-4 py-3 flex items-center gap-3">
        <CheckCircle2 className="h-5 w-5 text-success flex-none" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-success">Analysis complete — cases are ready for review</p>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-info/20 bg-info-surface px-4 py-3 flex items-start gap-3">
      <Loader2 className="h-5 w-5 text-info flex-none mt-0.5 animate-spin" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-info">
          Victor is analyzing {processingItems.length} case{processingItems.length > 1 ? 's' : ''}…
        </p>
        <div className="mt-1.5 space-y-1">
          {processingItems.map((item) => (
            <div key={item.case_id} className="flex items-center gap-2 text-xs text-info/80">
              <span className="font-medium truncate">
                {patientLabel(item)}
              </span>
              <span className="text-info/50">·</span>
              <span className="capitalize">{stageLabel((item as any).state)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Queue row ─────────────────────────────────────────────────────────────────

const CLAIM_TYPE_STYLES: Record<string, { label: string; cls: string }> = {
  institutional: { label: 'UB-04', cls: 'bg-violet-100 text-violet-700' },
  professional:  { label: 'CMS-1500', cls: 'bg-sky-100 text-sky-700' },
  dental:        { label: 'Dental', cls: 'bg-emerald-100 text-emerald-700' },
}

function ClaimTypeBadge({ type }: { type: string }) {
  const style = CLAIM_TYPE_STYLES[type.toLowerCase()] ?? { label: type, cls: 'bg-muted-surface text-muted' }
  return (
    <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${style.cls}`}>
      {style.label}
    </span>
  )
}

function patientLabel(item: VictorQueueItem): string {
  if ((item as any).patient_display_name) return (item as any).patient_display_name as string
  const pid = (item as any).patient_id as string | undefined
  if (!pid) return '—'
  // Derive display name from slug: "grace-harlow" or "sofia_rivera" → "Grace Harlow"
  return pid.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function patientKey(item: VictorQueueItem): string {
  return (item as any).patient_id || (item as any).patient_display_name || item.case_id
}

function groupByPatient(items: VictorQueueItem[]): Array<{
  key: string; patient: string; claims: VictorQueueItem[]; totalBilled: number
}> {
  const groups = new Map<string, { patient: string; claims: VictorQueueItem[]; totalBilled: number }>()
  for (const item of items) {
    const key = patientKey(item)
    if (!groups.has(key)) groups.set(key, { patient: patientLabel(item), claims: [], totalBilled: 0 })
    const g = groups.get(key)!
    g.claims.push(item)
    g.totalBilled += (item.billed_cents ?? 0)
  }
  return Array.from(groups.entries()).map(([key, v]) => ({ key, ...v }))
}

function processingBadge(state?: string | null) {
  if (!state) return null
  const label = state.replace(/_/g, ' ')
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-info-surface text-info px-2 py-0.5 text-[11px] font-medium">
      <Loader2 className="h-3 w-3 animate-spin" />
      {label}
    </span>
  )
}

function QueueRow({
  item,
  selected,
  onToggle,
  patientCell,
}: {
  item: VictorQueueItem
  selected: boolean
  onToggle: () => void
  /** Rendered (with rowSpan) on the first row of each patient's group only. */
  patientCell?: ReactNode
}) {
  const isProcessing = (item as any).processing === true
  return (
    <tr className={`border-t border-border transition-colors whitespace-nowrap ${isProcessing ? 'opacity-70' : 'hover:bg-muted-surface/40'}`}>
      <td className="px-3 py-1.5">
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggle}
          disabled={isProcessing}
          className="rounded border-border accent-primary disabled:opacity-40"
          aria-label={`Select case ${item.case_id}`}
        />
      </td>
      {patientCell}
      <td className="px-3 py-1.5">
        <div className="flex items-center gap-1.5">
          {(item as any).claim_type && <ClaimTypeBadge type={(item as any).claim_type as string} />}
          <Link
            to={ROUTES.victorAppealDetail(item.case_id)}
            className="font-mono text-[11px] text-muted hover:text-primary hover:underline"
          >
            {item.case_id}
          </Link>
        </div>
      </td>
      <td className="px-3 py-1.5 text-[13px] capitalize max-w-[120px] truncate" title={item.category ?? ''}>
        {item.category ? item.category.replace(/_/g, ' ') : '—'}
      </td>
      <td className="px-3 py-1.5 text-[13px] max-w-[120px] truncate">{item.payer ?? '—'}</td>
      <td className="px-3 py-1.5 text-right font-mono text-[13px] tabular-nums">
        {fmtDollars(item.billed_cents)}
      </td>
      <td className="px-3 py-1.5">{confidencePill(item.confidence)}</td>
      <td className="px-3 py-1.5">{deadlineBadge(item.deadline_tier)}</td>
      <td className="px-3 py-1.5 text-xs text-muted max-w-[120px] truncate" title={item.top_hypothesis ?? ''}>
        {item.top_hypothesis ? item.top_hypothesis.replace(/_/g, ' ') : '—'}
      </td>
      <td className="px-3 py-1.5">
        {isProcessing
          ? processingBadge(item.state)
          : (
            <span className="rounded-full bg-muted-surface text-muted px-2 py-0.5 text-[11px] capitalize">
              {item.mode ?? 'copilot'}
            </span>
          )}
      </td>
      <td className="px-3 py-1.5 text-right">
        {isProcessing ? (
          <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md bg-muted-surface text-muted text-xs font-medium cursor-not-allowed">
            <Loader2 className="h-3 w-3 animate-spin" />
            Analyzing
          </span>
        ) : (
          <Link
            to={ROUTES.victorAppealDetail(item.case_id)}
            className="inline-flex items-center gap-1 h-6 px-2.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition-opacity"
          >
            Review
          </Link>
        )}
      </td>
    </tr>
  )
}

// ── Worklist section ──────────────────────────────────────────────────────────

function WorklistSection({
  items,
  selected,
  onToggle,
  onToggleAll,
  isLoading,
  isError,
  onRetry,
  emptyText,
  emptySubText,
}: {
  items: VictorQueueItem[]
  selected: Set<string>
  onToggle: (id: string) => void
  onToggleAll: () => void
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  emptyText: string
  emptySubText: string
}) {
  // Keep each patient's claims together so a patient's rows stay contiguous across pages.
  const ordered = useMemo(() => {
    const order = new Map<string, number>()
    items.forEach((i) => { const k = patientKey(i); if (!order.has(k)) order.set(k, order.size) })
    return [...items].sort((a, b) => order.get(patientKey(a))! - order.get(patientKey(b))!)
  }, [items])
  // Per-patient totals over the whole worklist (not just the visible page).
  const totals = useMemo(() => {
    const m = new Map<string, { count: number; billed: number }>()
    for (const g of groupByPatient(items)) m.set(g.key, { count: g.claims.length, billed: g.totalBilled })
    return m
  }, [items])
  const { pageItems, pagerProps } = usePaged(ordered)

  return (
    <div className="glass rounded-2xl overflow-hidden">
      {isLoading ? (
        <div className="p-5 space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-lg" />
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message="Could not load Victor queue. Reload the page to try again."
          onRetry={onRetry}
        />
      ) : items.length === 0 ? (
        <div className="p-8 text-center text-muted text-sm">
          <Gavel className="h-8 w-8 mx-auto mb-2 opacity-30" />
          <p>{emptyText}</p>
          <p className="text-xs mt-1">{emptySubText}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[11px] uppercase tracking-wide text-muted whitespace-nowrap">
                <th className="px-3 py-1.5 text-left w-8">
                  <input
                    type="checkbox"
                    onChange={onToggleAll}
                    checked={items.length > 0 && items.every((i) => selected.has(i.case_id))}
                    className="rounded border-border accent-primary"
                    aria-label="Select all"
                  />
                </th>
                <th className="px-3 py-1.5 text-left">Patient</th>
                <th className="px-3 py-1.5 text-left">Type / Case ID</th>
                <th className="px-3 py-1.5 text-left">Category</th>
                <th className="px-3 py-1.5 text-left">Payer</th>
                <th className="px-3 py-1.5 text-right">Billed</th>
                <th className="px-3 py-1.5 text-left">Confidence</th>
                <th className="px-3 py-1.5 text-left">Deadline</th>
                <th className="px-3 py-1.5 text-left">Root Cause</th>
                <th className="px-3 py-1.5 text-left">Mode</th>
                <th className="px-3 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {groupByPatient(pageItems).map(({ key, patient, claims }) => {
                const t = totals.get(key) ?? { count: claims.length, billed: 0 }
                return (
                  <Fragment key={key}>
                    {claims.map((item, idx) => (
                      <QueueRow
                        key={item.case_id}
                        item={item}
                        selected={selected.has(item.case_id)}
                        onToggle={() => onToggle(item.case_id)}
                        patientCell={idx === 0 ? (
                          <td rowSpan={claims.length} className="px-3 py-1.5 align-top border-r border-border bg-muted-surface/30">
                            <div className="font-semibold text-[13px] leading-tight text-foreground truncate max-w-[140px]">{patient}</div>
                            <div className="text-[10.5px] leading-tight text-muted truncate max-w-[140px]">
                              {t.count} denial{t.count !== 1 ? 's' : ''}
                              {t.billed > 0 && <span className="font-mono tabular-nums"> · {fmtDollars(t.billed)} at risk</span>}
                            </div>
                          </td>
                        ) : undefined}
                      />
                    ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          <Pager {...pagerProps} noun="denials" className="px-4 pb-3 border-t border-border" />
        </div>
      )}
    </div>
  )
}

// ── Main component ────────────────────────────────────────────────────────────

type VictorTab = 'pa' | 'claims' | 'insights'

export default function VictorDashboard() {
  const [tab, setTab] = useState<VictorTab>('pa')
  const [selected, setSelected] = useState<Set<string>>(new Set())

  const queue = useVictorQueue()
  const alerts = useVictorAlerts()
  const analytics = useVictorAnalytics()
  const bulkApprove = useBulkApproveVictor()

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function toggleAllIn(items: VictorQueueItem[]) {
    const ids = items.map((i) => i.case_id)
    if (ids.every((id) => selected.has(id))) {
      setSelected((prev) => {
        const next = new Set(prev)
        ids.forEach((id) => next.delete(id))
        return next
      })
    } else {
      setSelected((prev) => new Set([...prev, ...ids]))
    }
  }

  function bulkApproveSection(items: VictorQueueItem[]) {
    const ids = items.filter((i) => selected.has(i.case_id)).map((i) => i.case_id)
    void bulkApprove.mutate(ids, {
      onSuccess: () =>
        setSelected((prev) => {
          const next = new Set(prev)
          ids.forEach((id) => next.delete(id))
          return next
        }),
    })
  }

  const allItems = queue.data ?? []
  const paItems = allItems.filter((i) => (i as any).denial_source === 'prior_auth' || !(i as any).denial_source)
  const chItems = allItems.filter((i) => (i as any).denial_source === 'clearinghouse')
  const processingItems = allItems.filter((i) => (i as any).processing === true)

  const a = analytics.data

  const activeItems = tab === 'pa' ? paItems : tab === 'claims' ? chItems : []
  const selectedActive = activeItems.filter((i) => selected.has(i.case_id))

  const tabs: SubTab<VictorTab>[] = [
    { id: 'pa', label: <span className="inline-flex items-center gap-1.5"><ShieldX className="h-3.5 w-3.5 text-warning" />Prior auth denials</span>, count: paItems.length },
    { id: 'claims', label: <span className="inline-flex items-center gap-1.5"><FileX className="h-3.5 w-3.5 text-danger" />Claim denials</span>, count: chItems.length },
    { id: 'insights', label: 'Overview & insights' },
  ]

  return (
    <div className="h-full min-h-0 flex flex-col gap-4">
      {/* Deadline alert banner */}
      {(alerts.data ?? []).filter((a) => a.tier === 'critical').length > 0 && (
        <div className="shrink-0 rounded-xl bg-danger-surface border border-danger/20 px-4 py-2.5 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-danger flex-none mt-0.5" />
          <div>
            <div className="font-semibold text-danger text-sm">
              {alerts.data!.filter((a) => a.tier === 'critical').length} case
              {alerts.data!.filter((a) => a.tier === 'critical').length > 1 ? 's' : ''}{' '}
              with filing deadline &lt; 4 hours
            </div>
            <div className="text-xs text-danger/80 mt-0.5">
              {alerts.data!
                .filter((a) => a.tier === 'critical')
                .map((a) => a.case_id)
                .join(', ')}
            </div>
          </div>
        </div>
      )}

      {/* Pipeline progress */}
      <div className="shrink-0 empty:hidden"><PipelineProgress processingItems={processingItems} /></div>

      <SubTabs
        tabs={tabs}
        value={tab}
        onChange={setTab}
        className="shrink-0"
        right={tab === 'insights' ? undefined : (
          <div className="flex items-center gap-2">
            {selectedActive.length > 0 && (
              <button
                disabled={bulkApprove.isPending}
                onClick={() => bulkApproveSection(activeItems)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-success text-white text-xs font-semibold disabled:opacity-50"
              >
                <CheckCircle className="h-3.5 w-3.5" />
                Bulk approve ({selectedActive.length})
              </button>
            )}
            <button
              onClick={() => void queue.refetch()}
              className="h-8 w-8 grid place-items-center rounded-lg border border-border bg-white hover:bg-muted-surface"
              aria-label="Refresh"
            >
              <RefreshCw className="h-3.5 w-3.5 text-muted" />
            </button>
          </div>
        )}
      />

      <div className="flex-1 min-h-0 overflow-y-auto">
      {/* ── PA Denial worklist ──────────────────────────────────────────────────── */}
      {tab === 'pa' && (<WorklistSection
        items={paItems}
        selected={selected}
        onToggle={toggleSelect}
        onToggleAll={() => toggleAllIn(paItems)}
        isLoading={queue.isLoading}
        isError={queue.isError}
        onRetry={() => void queue.refetch()}
        emptyText="No PA denial cases in the queue."
        emptySubText="Ari SA-6 hands off denied prior-auths here. Run a PA through Ari → deny at the CH portal to populate."
      />)}

      {/* ── Claim Denial worklist ───────────────────────────────────────────────── */}
      {tab === 'claims' && (<WorklistSection
        items={chItems}
        selected={selected}
        onToggle={toggleSelect}
        onToggleAll={() => toggleAllIn(chItems)}
        isLoading={queue.isLoading}
        isError={queue.isError}
        onRetry={() => void queue.refetch()}
        emptyText="No claim denial cases in the queue."
        emptySubText="Claim denials flow in automatically from Remy RA-7 when a posted ERA batch has underpaid or denied lines."
      />)}

      {/* Prevention insights summary */}
      {tab === 'insights' && (
        <div className="flex flex-col gap-4">
        {/* Stat cards */}
{analytics.isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : a ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard
            label="Queue depth"
            value={a.queue_depth}
            sub="cases awaiting review"
            icon={<BarChart3 className="h-4 w-4" />}
          />
          <StatCard
            label="Overturn rate"
            value={fmtPct(a.overturn_rate)}
            sub="appeals reversed"
            icon={<CheckCircle className="h-4 w-4" />}
          />
          <StatCard
            label="Recovery"
            value={fmtDollars(a.recovery_cents)}
            sub="paid after appeal"
            icon={<DollarSign className="h-4 w-4" />}
          />
          <StatCard
            label="Preventable"
            value={fmtPct(a.preventable_rate)}
            sub="of denials avoidable"
            icon={<AlertTriangle className="h-4 w-4" />}
          />
        </div>
      ) : null}
      {!a && (
        <div className="glass rounded-2xl p-8 text-center text-sm text-muted">
          {analytics.isLoading ? 'Loading insights…' : analytics.isError ? 'Could not load Victor analytics. Reload the page to try again.' : 'No insights yet.'}
        </div>
      )}
      {a && (
        <div className="glass rounded-2xl p-5">
          <h2 className="font-display font-semibold text-sm mb-4">Prevention insights</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted mb-2">Denials by category</div>
              <div className="space-y-1.5">
                {Object.entries(a.by_category)
                  .sort(([, a], [, b]) => b - a)
                  .slice(0, 6)
                  .map(([cat, count]) => (
                    <div key={cat} className="flex justify-between text-sm">
                      <span className="capitalize text-muted">{cat.replace(/_/g, ' ')}</span>
                      <span className="font-mono tabular-nums">{count}</span>
                    </div>
                  ))}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted mb-2">Override rates (by category)</div>
              <div className="space-y-1.5">
                {Object.entries(a.override_rates)
                  .sort(([, a], [, b]) => b - a)
                  .slice(0, 6)
                  .map(([cat, rate]) => {
                    const suspended = a.suspended_categories.includes(cat)
                    return (
                      <div key={cat} className="flex justify-between items-center text-sm">
                        <span className="capitalize text-muted flex items-center gap-1.5">
                          {cat.replace(/_/g, ' ')}
                          {suspended && (
                            <span className="rounded-full bg-warning-surface text-warning px-1.5 py-0 text-[10px] font-bold">
                              suspended
                            </span>
                          )}
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            rate >= 0.5 ? 'text-warning font-semibold' : ''
                          }`}
                        >
                          {Math.round(rate * 100)}%
                        </span>
                      </div>
                    )
                  })}
              </div>
            </div>
          </div>
          {a.recurring_findings.length > 0 && (
            <div className="mt-4 pt-4 border-t border-border">
              <div className="text-[11px] uppercase tracking-wide text-muted mb-2">Recurring findings</div>
              <div className="space-y-2">
                {(a.recurring_findings as Array<{ finding?: string; recommendation?: string; count?: number }>)
                  .slice(0, 3)
                  .map((f, i) => (
                    <div key={i} className="rounded-lg bg-info-surface text-info px-3 py-2 text-xs">
                      <div className="font-semibold">{f.finding ?? `Finding ${i + 1}`}</div>
                      {f.recommendation && <div className="mt-0.5 opacity-80">{f.recommendation}</div>}
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}
        </div>
      )}
      </div>
    </div>
  )
}
