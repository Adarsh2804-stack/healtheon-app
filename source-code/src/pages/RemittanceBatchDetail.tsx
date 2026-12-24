import { Check, ChevronDown, ChevronLeft, ChevronUp, Loader2, X, AlertTriangle, Circle, ShieldCheck, ShieldX } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { ConfirmDialog } from '../components/common/Dialog'
import { ErrorState } from '../components/common/ErrorState'
import type { RAStage, RemyBatchDetail } from '../api/remy'
import { useDecideRemittance, useRemittance, useRunRemittance } from '../hooks/useRemy'

/* ── RA stage definitions ─────────────────────────────────────────── */

const STAGE_DEFS = [
  { key: 'ra1', label: 'RA-1 ERA Intake' },
  { key: 'ra2', label: 'RA-2 EFT Reassociation' },
  { key: 'ra3', label: 'RA-3 Claim Matching' },
  { key: 'ra45', label: 'RA-4/5 Adjudication' },
  { key: 'human_gate', label: 'Human Gate' },
  { key: 'ra6', label: 'RA-6 Posting' },
  { key: 'ra7', label: 'RA-7 Routing' },
] as const

type StageState = RAStage['state']

function deriveStagesFromStatus(status: string): RAStage[] {
  const keys = STAGE_DEFS.map((d) => d.key)
  const statusMap: Record<string, number> = {
    RECEIVED: 1, READY: 1, VALIDATED: 2, EFT_VERIFIED: 2,
    MATCHED: 3, ANALYZED: 4, HUMAN_REVIEW: 4, APPROVED: 5,
    POSTED: 6, ROUTED: 7, COMPLETED: 7, REJECTED: 5, BLOCKED: 0, FAILED: 0,
  }
  const completedCount = statusMap[status] ?? 0

  return STAGE_DEFS.map((def, i) => {
    let state: StageState = 'pending'
    if (status === 'HUMAN_REVIEW' && def.key === 'human_gate') {
      state = 'running'
    } else if (status === 'REJECTED' && def.key === 'human_gate') {
      state = 'failed'
    } else if (status === 'FAILED') {
      state = i < completedCount ? 'completed' : i === completedCount ? 'failed' : 'pending'
    } else if (status === 'BLOCKED') {
      state = 'blocked'
    } else if (i < completedCount) {
      state = 'completed'
    } else if (i === completedCount && !['HUMAN_REVIEW', 'REJECTED', 'BLOCKED', 'FAILED'].includes(status) && status !== 'COMPLETED' && status !== 'ROUTED' && status !== 'POSTED') {
      state = 'running'
    }
    if (['COMPLETED', 'ROUTED'].includes(status)) state = 'completed'
    return { key: keys[i], label: def.label, state }
  })
}

/* ── Step bar ─────────────────────────────────────────────────────── */

const STATE_ICON: Record<StageState, React.ReactNode> = {
  completed: <Check className="h-4 w-4" />,
  running: <Loader2 className="h-4 w-4 animate-spin" />,
  pending: <Circle className="h-3 w-3" />,
  failed: <X className="h-4 w-4" />,
  blocked: <AlertTriangle className="h-4 w-4" />,
}

const STATE_RING: Record<StageState, string> = {
  completed: 'border-emerald-500 bg-emerald-500 text-white',
  running: 'border-blue-500 bg-blue-50 text-blue-600',
  pending: 'border-slate-300 bg-white text-slate-400',
  failed: 'border-red-500 bg-red-50 text-red-600',
  blocked: 'border-yellow-500 bg-yellow-50 text-yellow-600',
}

const STATE_CONNECTOR: Record<StageState, string> = {
  completed: 'bg-emerald-400',
  running: 'bg-blue-300',
  pending: 'bg-slate-200',
  failed: 'bg-red-300',
  blocked: 'bg-yellow-300',
}

function StepBar({ stages }: { stages: RAStage[] }) {
  const [expanded, setExpanded] = useState<string | null>(null)

  return (
    <div className="glass rounded-2xl p-5">
      <div className="flex items-start">
        {stages.map((stage, i) => (
          <div key={stage.key} className="flex-1 flex flex-col items-center relative">
            {i > 0 && (
              <div className={`absolute top-4 right-1/2 w-full h-0.5 -translate-y-1/2 ${STATE_CONNECTOR[stages[i - 1].state]}`} style={{ left: '-50%' }} />
            )}
            <button
              onClick={() => setExpanded(expanded === stage.key ? null : stage.key)}
              className={`relative z-10 h-8 w-8 rounded-full grid place-items-center border-2 transition-colors ${STATE_RING[stage.state]}`}
            >
              {STATE_ICON[stage.state]}
            </button>
            <span className="mt-1.5 text-[10px] text-center text-muted leading-tight max-w-[80px]">{stage.label}</span>
            {stage.summary && <span className="mt-0.5 text-[9px] text-center text-muted/70 leading-tight max-w-[90px] truncate">{stage.summary}</span>}
            {expanded === stage.key && (stage.summary || stage.outputs || stage.issues) && (
              <div className="absolute top-full mt-2 z-20 w-56 rounded-xl border border-border bg-card shadow-lg p-3 text-xs">
                {stage.summary && <p className="text-foreground font-medium mb-1">{stage.summary}</p>}
                {stage.issues && stage.issues.length > 0 && (
                  <div className="space-y-1 mt-1">
                    {stage.issues.map((issue, j) => (
                      <div key={j} className="text-red-600"><span className="font-semibold">{issue.code}:</span> {issue.message}</div>
                    ))}
                  </div>
                )}
                {stage.outputs && (
                  <pre className="mt-1 text-[10px] text-muted overflow-auto max-h-32">{JSON.stringify(stage.outputs, null, 2)}</pre>
                )}
                {stage.completed_at && <div className="mt-1 text-muted">Completed {new Date(stage.completed_at).toLocaleString()}</div>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Status helpers ───────────────────────────────────────────────── */

function formatEftStatus(status: string): string {
  if (status === 'NOT_SUPPORTED') return 'NOT_APPLICABLE'
  return status.replaceAll('_', ' ')
}

function issueKey(issue: { code: string; claim_case_id?: string | null; service_line_id?: string | null }): string {
  return `${issue.code}:${issue.claim_case_id ?? ''}:${issue.service_line_id ?? ''}`
}

function dedupeIssues<T extends { code: string; claim_case_id?: string | null; service_line_id?: string | null }>(issues: T[]): T[] {
  const seen = new Set<string>()
  return issues.filter((issue) => {
    const key = issueKey(issue)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function isPayerDenied(batch: RemyBatchDetail): boolean {
  const paid = Number(batch.amount)
  return paid === 0 && batch.status === 'BLOCKED'
}

const TERMINAL_STATUSES = new Set(['COMPLETED', 'POSTED', 'ROUTED', 'REJECTED'])
const RUNNABLE_STATUSES = new Set(['RECEIVED', 'READY', 'VALIDATED'])

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    COMPLETED: 'bg-emerald-100 text-emerald-700', POSTED: 'bg-emerald-100 text-emerald-700', ROUTED: 'bg-emerald-100 text-emerald-700',
    REJECTED: 'bg-red-100 text-red-700', FAILED: 'bg-red-100 text-red-700',
    BLOCKED: 'bg-yellow-100 text-yellow-700', HUMAN_REVIEW: 'bg-amber-100 text-amber-700',
    RUNNING: 'bg-blue-100 text-blue-700',
  }
  const color = colors[status] ?? 'bg-slate-100 text-slate-600'
  const icons: Record<string, React.ReactNode> = {
    COMPLETED: <ShieldCheck className="h-3.5 w-3.5" />, POSTED: <ShieldCheck className="h-3.5 w-3.5" />, ROUTED: <ShieldCheck className="h-3.5 w-3.5" />,
    REJECTED: <ShieldX className="h-3.5 w-3.5" />,
  }
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${color}`}>
      {icons[status]}{status.replaceAll('_', ' ')}
    </span>
  )
}

/* ── Actions panel ────────────────────────────────────────────────── */

function ActionsPanel({ batch, run, decide }: {
  batch: RemyBatchDetail
  run: ReturnType<typeof useRunRemittance>
  decide: ReturnType<typeof useDecideRemittance>
}) {
  const [approvedBy, setApprovedBy] = useState('Demo Payment Posting Specialist')
  const [comment, setComment] = useState('')
  const status = batch.status
  const blockingIssues = dedupeIssues(batch.blocking_issues)
  const hasBlocking = blockingIssues.some((issue) => !issue.resolved && issue.severity === 'BLOCKING')

  if (TERMINAL_STATUSES.has(status)) {
    return (
      <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-center">
        <StatusBadge status={status} />
      </div>
    )
  }

  if (status === 'BLOCKED') {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 mb-2">
          <AlertTriangle className="h-4 w-4 text-yellow-600" />
          <span className="font-display font-semibold text-sm">Blocked</span>
        </div>
        <div className="space-y-1">
          {blockingIssues.filter(i => !i.resolved).map((issue) => (
            <div key={issueKey(issue)} className="text-sm text-muted"><span className="font-medium text-yellow-700">{issue.code}</span> {issue.message}</div>
          ))}
        </div>
      </div>
    )
  }

  if (status === 'FAILED') {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="font-display font-semibold text-sm mb-3">Failed</div>
        <Button variant="secondary" onClick={() => run.mutate()} loading={run.isPending}>Retry</Button>
      </div>
    )
  }

  if (status === 'HUMAN_REVIEW') {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="font-display font-semibold text-sm mb-3">Human review required</div>
        <div className="flex flex-col gap-2">
          <input
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            value={approvedBy}
            onChange={(e) => setApprovedBy(e.target.value)}
            placeholder="Approved by"
          />
          <textarea
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Optional comment"
          />
          <ConfirmDialog
            trigger={<Button disabled={hasBlocking || !approvedBy.trim() || decide.isPending}>Approve Posting</Button>}
            title="Approve posting batch"
            description="This will commit the posting plan to the ledger."
            confirmLabel="Approve"
            onConfirm={() => decide.mutate({ decision: 'APPROVE', approvedBy: approvedBy.trim(), comment: comment || undefined })}
          />
          <ConfirmDialog
            trigger={<Button variant="danger" disabled={!approvedBy.trim() || decide.isPending}>Reject Posting</Button>}
            title="Reject posting batch"
            description="Rejecting ends the workflow without ledger writes."
            confirmLabel="Reject"
            variant="danger"
            onConfirm={() => decide.mutate({ decision: 'REJECT', approvedBy: approvedBy.trim(), comment: comment || undefined })}
          />
        </div>
        {hasBlocking && <div className="mt-2 text-xs text-warning">Approval is disabled until blocking issues are resolved.</div>}
      </div>
    )
  }

  if (RUNNABLE_STATUSES.has(status) || status === 'RUNNING') {
    const isRunning = status === 'RUNNING' || run.isPending
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="font-display font-semibold text-sm mb-3">Actions</div>
        <Button
          variant="secondary"
          onClick={() => run.mutate()}
          loading={isRunning}
          disabled={isRunning}
        >
          {isRunning ? 'Running pipeline…' : 'Run to Human Gate'}
        </Button>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <StatusBadge status={status} />
    </div>
  )
}

/* ── Claim data formatter ─────────────────────────────────────────── */

function DataRow({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined) return null
  return (
    <div className="flex items-start justify-between gap-4 py-1.5 border-b border-border last:border-0">
      <span className="text-xs text-muted shrink-0">{label}</span>
      {/* min-w-0 lets this flex item shrink below its content width, and break-all
          wraps unbroken identifiers (e.g. post-batch-ERA_7c0862...) instead of
          overflowing the card. */}
      <span className="text-sm text-foreground text-right min-w-0 break-all">{value}</span>
    </div>
  )
}

/* ── Main component ───────────────────────────────────────────────── */

{/* Production blockers (not visible):
  - JWT-bound approver identity not implemented
  - Webhook signature verification not implemented
  - Secondary billing not implemented
  - Patient refunds and overcollection not implemented
*/}

export default function RemittanceBatchDetail() {
  const { batchId } = useParams<{ batchId: string }>()
  const { data: batch, isLoading, isError, error, refetch } = useRemittance(batchId)
  const run = useRunRemittance(batchId ?? '')
  const decide = useDecideRemittance(batchId ?? '')
  const [timelineExpanded, setTimelineExpanded] = useState(false)

  if (isLoading) return <div className="p-8 text-muted">Loading remittance batch...</div>
  if (isError || !batch) return <ErrorState message={error instanceof Error ? error.message : 'Remittance batch not found.'} onRetry={() => void refetch()} />

  const stages = batch.stages ?? deriveStagesFromStatus(batch.status)
  const displayName = batch.patient_display_name || batch.display_label || batch.remittance_id
  const hasPatient = !!batch.patient_display_name
  const blockingIssues = dedupeIssues(batch.blocking_issues)

  return (
    <div className="space-y-5">
      <Link to="/remy" className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Back to Remy
      </Link>

      {/* Header */}
      <div className="glass rounded-2xl p-5 flex flex-wrap justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold">{displayName}</h1>
          <div className="mt-2 text-sm text-muted flex flex-wrap gap-4">
            {batch.payer_display_name && <span>{batch.payer_display_name}</span>}
            {!batch.payer_display_name && <span>{batch.payer_id}</span>}
            <span>EFT {formatEftStatus(batch.eft_status)}</span>
            {isPayerDenied(batch) && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Payer Denied</span>
            )}
            <span>{batch.claim_count} claim{batch.claim_count !== 1 ? 's' : ''}</span>
          </div>
          {hasPatient && (
            <div className="mt-1 text-xs text-muted/60 font-mono">{batch.remittance_id}</div>
          )}
          {batch.primary_diagnosis && (
            <div className="mt-1 text-sm text-foreground/70">{batch.primary_diagnosis}{batch.claim_id ? ` · Claim ${batch.claim_id}` : ''}</div>
          )}
        </div>
        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wide text-muted">Batch amount</div>
          <div className="font-display text-3xl font-extrabold">${batch.amount}</div>
          <div className="mt-2"><StatusBadge status={batch.status} /></div>
        </div>
      </div>

      {/* Step bar */}
      <StepBar stages={stages} />

      {/* Content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <div className="space-y-4">
          {/* Posting plan */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="font-display font-semibold text-sm mb-2">Posting plan preview</div>
            {!batch.posting_plan ? <div className="text-sm text-muted">No posting plan yet.</div> : (
              <div className="space-y-2">
                <div className="text-sm text-muted">Plan {batch.posting_plan.posting_plan_id} · total ${batch.posting_plan.total_entries_amount}</div>
                {batch.posting_plan.entries.map((entry) => (
                  <div key={entry.entry_id} className="flex items-center justify-between text-sm border-t border-border pt-2">
                    <span>{entry.entry_type}</span>
                    <span className="font-medium">${entry.amount}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Blocking issues */}
          {blockingIssues.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="font-display font-semibold text-sm mb-2">Blocking issues</div>
              {blockingIssues.map((issue) => (
                <div key={issueKey(issue)} className="border-t border-border pt-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block h-2 w-2 rounded-full ${issue.resolved ? 'bg-emerald-400' : 'bg-red-400'}`} />
                    <span className="font-medium">{issue.code}</span>
                  </div>
                  <div className="text-muted ml-4">{issue.message}</div>
                </div>
              ))}
            </div>
          )}

          {/* Claims */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="font-display font-semibold text-sm mb-2">Claims</div>
            <div className="space-y-2">
              {batch.claim_case_ids.map((claimId) => (
                <Link key={claimId} to={`/remy/claims/${claimId}`} className="block rounded-lg bg-muted-surface px-3 py-2 text-sm hover:bg-accent transition-colors">{claimId}</Link>
              ))}
            </div>
          </div>

          {/* Routes */}
          {batch.routes.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="font-display font-semibold text-sm mb-2">Routes</div>
              {batch.routes.map((route) => (
                <div key={route.route_id} className="flex items-center justify-between text-sm border-t border-border pt-2">
                  <span>{route.target}</span>
                  <span className="font-medium">${route.amount}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right sidebar */}
        <div className="space-y-4">
          <ActionsPanel batch={batch} run={run} decide={decide} />

          {/* Approval info */}
          {batch.approval && (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="font-display font-semibold text-sm mb-2">Approval</div>
              <DataRow label="Decision" value={batch.approval.decision} />
              <DataRow label="Approved by" value={batch.approval.approved_by} />
              {batch.approval.comment && <DataRow label="Comment" value={batch.approval.comment} />}
            </div>
          )}

          {/* Posting result */}
          {batch.posting_result && (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="font-display font-semibold text-sm mb-2">Posting result</div>
              <DataRow label="Batch ID" value={batch.posting_result.posting_batch_id} />
              <DataRow label="Status" value={batch.posting_result.status} />
              <DataRow label="Entries" value={`${batch.posting_result.committed_entry_ids.length} committed`} />
            </div>
          )}

          {/* Audit timeline */}
          <div className="rounded-xl border border-border bg-card p-4">
            <button
              onClick={() => setTimelineExpanded(!timelineExpanded)}
              className="w-full flex items-center justify-between"
            >
              <span className="font-display font-semibold text-sm">Audit timeline</span>
              {timelineExpanded ? <ChevronUp className="h-4 w-4 text-muted" /> : <ChevronDown className="h-4 w-4 text-muted" />}
            </button>
            {timelineExpanded && (
              <div className="mt-3 space-y-2 text-sm">
                {batch.events.length === 0 ? <div className="text-muted">No audit events yet.</div> : batch.events.map((event, idx) => (
                  <div key={`${event.name}-${idx}`} className="border-t border-border pt-2">
                    <div className="font-medium">{event.name}</div>
                    <pre className="mt-1 overflow-auto text-[10px] text-muted max-h-24">{JSON.stringify(event.payload, null, 2)}</pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
