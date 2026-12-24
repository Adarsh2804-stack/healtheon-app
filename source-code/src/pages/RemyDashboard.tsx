import { Coins } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { SubTabs } from '../components/common/SubTabs'
import { Pager, usePaged } from '../components/common/Pager'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import type { RemyQueueItem } from '../api/remy'
import { useRemittances } from '../hooks/useRemy'

const STATUS_COLORS: Record<string, string> = {
  HUMAN_REVIEW: 'bg-amber-100 text-amber-700',
  COMPLETED: 'bg-emerald-100 text-emerald-700',
  POSTED: 'bg-emerald-100 text-emerald-700',
  ROUTED: 'bg-emerald-100 text-emerald-700',
  REJECTED: 'bg-red-100 text-red-700',
  rejected: 'bg-red-100 text-red-700',
  FAILED: 'bg-red-100 text-red-700',
  BLOCKED: 'bg-yellow-100 text-yellow-700',
  RUNNING: 'bg-blue-100 text-blue-700',
  submitted: 'bg-violet-100 text-violet-700',
  waiting_835: 'bg-sky-100 text-sky-700',
}

function statusBadge(status: string) {
  const color = STATUS_COLORS[status] ?? 'bg-slate-100 text-slate-600'
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${color}`}>{status.replaceAll('_', ' ')}</span>
}

function normalizeName(name: string | undefined): string {
  return (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

function patientGroupKey(item: RemyQueueItem): string | null {
  if (item.patient_mrn) return `mrn:${item.patient_mrn}`
  if (item.patient_slug) return `slug:${item.patient_slug.toLowerCase()}`
  const normalizedDisplay = normalizeName(item.patient_display_name)
  if (normalizedDisplay) return `name:${normalizedDisplay}`
  if (item.patient_identity_key) return `identity:${item.patient_identity_key.toLowerCase()}`
  return null
}

function timestampValue(item: RemyQueueItem): number | null {
  if (item.updated_at) {
    const t = Date.parse(item.updated_at)
    if (!Number.isNaN(t)) return t
  }
  if (item.created_at) {
    const t = Date.parse(item.created_at)
    if (!Number.isNaN(t)) return t
  }
  return null
}

function batchSequence(item: RemyQueueItem): string {
  return item.batch_id || item.remittance_id || ''
}

function pickLatest(a: RemyQueueItem, b: RemyQueueItem): RemyQueueItem {
  const at = timestampValue(a)
  const bt = timestampValue(b)
  if (at !== null || bt !== null) {
    if (at === null) return b
    if (bt === null) return a
    if (at !== bt) return at > bt ? a : b
  }
  return batchSequence(a).localeCompare(batchSequence(b)) >= 0 ? a : b
}

export default function RemyDashboard() {
  const { data, isLoading, isError, error, refetch } = useRemittances()

  const [showHistory, setShowHistory] = useState(false)

  const queue = useMemo(() => {
    if (!data) return []
    if (showHistory) return data

    // Default ops view: one card per unique patient, using the latest batch.
    // Batches with no patient identity that are still mid-pipeline (VALIDATED,
    // RUNNING, etc.) are excluded — RA-3 claim matching hasn't linked them to a
    // patient yet; they'll appear correctly once it does. Unidentified batches
    // at actionable states (BLOCKED, HUMAN_REVIEW, FAILED) are still shown.
    const MID_PIPELINE = new Set(['RUNNING', 'VALIDATED', 'EFT_VERIFIED', 'RECEIVED', 'READY'])
    const visible = data.filter((item) => item.source_kind !== 'demo_archived')
    const byPatient = new Map<string, RemyQueueItem>()
    const withoutIdentity: RemyQueueItem[] = []
    for (const item of visible) {
      const key = patientGroupKey(item)
      if (!key) {
        if (!MID_PIPELINE.has(item.status)) {
          withoutIdentity.push(item)
        }
        continue
      }
      const existing = byPatient.get(key)
      byPatient.set(key, existing ? pickLatest(existing, item) : item)
    }
    const grouped = [...byPatient.values()]
    grouped.sort((a, b) => {
      const at = timestampValue(a) ?? -1
      const bt = timestampValue(b) ?? -1
      if (at !== bt) return bt - at
      return batchSequence(b).localeCompare(batchSequence(a))
    })
    return [...grouped, ...withoutIdentity]
  }, [data, showHistory])

  const patientCount = useMemo(() => {
    const keys = new Set<string>()
    for (const item of data ?? []) {
      const key = patientGroupKey(item)
      if (key) keys.add(key)
    }
    return keys.size
  }, [data])

  const processingCount = useMemo(() => {
    const MID_PIPELINE = new Set(['RUNNING', 'VALIDATED', 'EFT_VERIFIED', 'RECEIVED', 'READY'])
    return (data ?? []).filter(
      (item) => !patientGroupKey(item) && MID_PIPELINE.has(item.status) && item.source_kind !== 'demo_archived'
    ).length
  }, [data])

  const { pageItems, pagerProps } = usePaged(queue)

  return (
    <div className="h-full min-h-0 flex flex-col gap-4">
      <SubTabs
        className="shrink-0"
        tabs={[
          { id: 'latest', label: 'Latest per patient', count: data ? patientCount : undefined },
          { id: 'history', label: 'Full history', count: data?.length },
        ]}
        value={showHistory ? 'history' : 'latest'}
        onChange={(v) => setShowHistory(v === 'history')}
        right={processingCount > 0 ? (
          <span className="text-xs text-muted">{processingCount} batch{processingCount !== 1 ? 'es' : ''} still processing</span>
        ) : undefined}
      />

      <div className="flex-1 min-h-0 overflow-y-auto">

      {isLoading ? <div className="p-8 text-muted">Loading remittance queue...</div> : isError ? (
        <div className="glass rounded-2xl"><ErrorState message={error instanceof Error ? error.message : 'Could not load Remy queue.'} onRetry={() => void refetch()} /></div>
      ) : !queue || queue.length === 0 ? (
        <div className="glass rounded-2xl"><EmptyState icon={<Coins className="h-5 w-5" />} title="No remittance batches yet" description="Remy will populate when new remittances are ingested." /></div>
      ) : (
        <>
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-2.5">
          {pageItems.map((item) => {
            const name = item.patient_display_name || item.remittance_id
            const hasPatient = !!item.patient_display_name
            const isUnmatched = item.match_status === 'UNMATCHED'
            const isPreEra = item.pre_era === true
            const isSubmitted = item.status === 'submitted'
            const isRejected = item.routing_outcome === 'rejected' || item.status === 'rejected'
            const displayAmount = item.amount && item.amount !== '0.00' ? item.amount : (item.billed_amount ?? '0.00')
            const amountLabel = (!item.patient_display_name && item.billed_amount && item.amount === '0.00') ? 'billed' : null
            const cardClass = "glass rounded-2xl px-4 py-2.5 hover:bg-white/80 transition-colors group"
            const cardContent = (
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="font-display text-[15px] font-semibold text-foreground truncate">{name}</div>
                    {isUnmatched && (
                      <span className="inline-block shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-orange-100 text-orange-700">UNMATCHED</span>
                    )}
                    {isPreEra && isSubmitted && (
                      <span className="inline-block shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-violet-100 text-violet-700">Awaiting CH response</span>
                    )}
                    {isPreEra && !isSubmitted && !isRejected && (
                      <span className="inline-block shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-sky-100 text-sky-700">Waiting for 835</span>
                    )}
                  </div>
                  {hasPatient && (
                    <div className="mt-0.5 text-[13px] text-foreground/80">
                      {item.primary_diagnosis && <span>{item.primary_diagnosis} · </span>}
                      {item.claim_id && <span>Claim {item.claim_id}</span>}
                    </div>
                  )}
                  {!hasPatient && item.payer_icn && (
                    <div className="mt-0.5 text-[13px] text-foreground/80 font-mono">ICN {item.payer_icn}</div>
                  )}
                  {isRejected && (
                    <div className="mt-0.5 text-[13px] font-medium text-red-600">Claim rejected by payer · Handed to Victor</div>
                  )}
                  {isPreEra && isSubmitted && (
                    <div className="mt-0.5 text-[13px] text-muted">Submitted to clearinghouse · Awaiting 277 acknowledgement</div>
                  )}
                  {isPreEra && !isSubmitted && !isRejected && (
                    <div className="mt-0.5 text-[13px] text-muted">277 ACK received · Awaiting 835 remittance</div>
                  )}
                  <div className="mt-0.5 text-[12px] text-muted truncate">
                    {!isPreEra && <>{item.payer_display_name || item.payer_id} · {item.claim_count} claim{item.claim_count !== 1 ? 's' : ''} · </>}
                    <span className="font-mono text-[11px] text-muted/70">{item.remittance_id}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  {!isPreEra && <div className="text-lg font-display font-bold text-foreground">${displayAmount}</div>}
                  {isPreEra && item.payer_icn && <div className="text-xs text-muted font-mono">ICN {item.payer_icn}</div>}
                  {amountLabel && <div className="text-[10px] text-muted">billed</div>}
                  <div className="mt-1 flex items-center justify-end gap-1.5">
                    {item.blocking_issue_count > 0 && (
                      <span className="text-[11px] text-warning">{item.blocking_issue_count} issue{item.blocking_issue_count !== 1 ? 's' : ''}</span>
                    )}
                    {statusBadge(isRejected ? 'rejected' : item.status)}
                  </div>
                </div>
              </div>
            )
            return isPreEra ? (
              <div key={item.batch_id} className={cardClass}>{cardContent}</div>
            ) : (
              <Link key={item.batch_id} to={`/remy/remittances/${item.batch_id}`} className={cardClass}>{cardContent}</Link>
            )
          })}
        </div>
        <Pager {...pagerProps} noun={showHistory ? 'batches' : 'patients'} />
        </>
      )}
      </div>
    </div>
  )
}
