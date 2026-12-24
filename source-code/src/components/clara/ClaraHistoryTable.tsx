/**
 * Clara claim history table — every patient Clara has processed at least once,
 * dynamic from GET /api/clara/claims (Postgres, via useClaraClaims). One row per
 * patient; if both Professional and Institutional claims exist they appear stacked
 * in the Type cell under the same patient name.
 */
import { useNavigate } from 'react-router-dom'
import { Receipt } from 'lucide-react'
import { useClaraClaims } from '../../hooks/useClara'
import { ROUTES } from '../../constants/routes'
import { Pager, usePaged } from '../common/Pager'

const SUBMISSION_CLASS: Record<string, string> = {
  submitted: 'bg-success-surface text-success',
  failed: 'bg-danger-surface text-danger',
  rejected: 'bg-danger-surface text-danger',
  queued: 'bg-info-surface text-info',
}
const DECISION_CLASS: Record<string, string> = {
  APPROVE: 'bg-success-surface text-success',
  REJECT: 'bg-danger-surface text-danger',
}

type ClaimRow = {
  claim_id?: string | null
  patient_id: string
  patient_label: string
  claim_type?: string | null
  has_institutional?: boolean | null
  total_charge?: string | null
  professional_total_charge?: string | null
  institutional_total_charge?: string | null
  human_decision: string | null
  submission_state: string | null
  institutional_submission_state?: string | null
  claim_acknowledged_at?: string | null
  routing_outcome?: string | null
}

export function ClaraHistoryTable() {
  const navigate = useNavigate()
  const { data, isLoading } = useClaraClaims()
  const { pageItems, pagerProps } = usePaged<ClaimRow>(data?.items ?? [])

  function statusFor(state: string | null | undefined, decision: string | null | undefined) {
    if (state) return { label: state, cls: SUBMISSION_CLASS[state] ?? 'bg-muted-surface text-muted' }
    if (decision) return { label: decision === 'APPROVE' ? 'Approved' : 'Rejected', cls: DECISION_CLASS[decision] ?? 'bg-muted-surface text-muted' }
    return { label: 'Awaiting review', cls: 'bg-warning-surface text-warning' }
  }

  function fmt(v: string | null | undefined) {
    return v ? `$${Number(v).toLocaleString('en-US', { minimumFractionDigits: 2 })}` : '—'
  }

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted border-b border-border">
            <th className="px-4 py-2.5 w-[26%]">Patient</th>
            <th className="px-4 py-2.5 w-[22%]">Claim ID</th>
            <th className="px-4 py-2.5 w-[22%]">Type &amp; Billed</th>
            <th className="px-4 py-2.5 w-[22%]">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {isLoading && (
            <tr><td colSpan={4} className="px-4 py-6 text-muted">Loading…</td></tr>
          )}
          {!isLoading && (data?.items?.length ?? 0) === 0 && (
            <tr><td colSpan={4} className="px-4 py-6 text-muted">No claims yet — code a patient in Cody, then start their claim review from the "Ready for claim review" tab.</td></tr>
          )}
          {pageItems.map((c: ClaimRow) => {
            const s = statusFor(c.submission_state, c.human_decision)
            const profCharge = fmt(c.professional_total_charge ?? c.total_charge)
            const instCharge = c.has_institutional ? fmt(c.institutional_total_charge) : null
            const instState = c.has_institutional ? statusFor(c.institutional_submission_state, null) : null

            return (
              <tr key={c.claim_id ?? c.patient_id}
                onClick={() => c.claim_id && navigate(`${ROUTES.claraClaim(c.claim_id)}?patientId=${encodeURIComponent(c.patient_id)}`)}
                className="cursor-pointer hover:bg-muted-surface transition-colors align-top">
                <td className="px-4 py-2.5">
                  <span className="inline-flex items-center gap-2 font-medium">
                    <span className="grid place-items-center h-5 w-5 rounded-full text-white bg-primary flex-shrink-0">
                      <Receipt className="h-3 w-3" />
                    </span>{c.patient_label}
                  </span>
                </td>
                <td className="px-4 py-2.5 font-mono text-muted">{c.claim_id ?? '—'}</td>
                <td className="px-4 py-2.5">
                  {/* Professional row */}
                  <div className="flex items-center gap-2">
                    <span className="rounded px-1.5 py-0.5 text-[11px] font-semibold bg-sky-100 text-sky-700">
                      Professional
                    </span>
                    <span className="font-mono text-xs text-muted">{profCharge}</span>
                  </div>
                  {/* Institutional row — only when has_institutional */}
                  {c.has_institutional && (
                    <div className="flex items-center gap-2 mt-1">
                      <span className="rounded px-1.5 py-0.5 text-[11px] font-semibold bg-violet-100 text-violet-700">
                        Institutional
                      </span>
                      <span className="font-mono text-xs text-muted">{instCharge}</span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  {/* Professional status */}
                  <div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${s.cls}`}>{s.label}</span>
                  </div>
                  {/* Institutional status */}
                  {instState && (
                    <div className="mt-1">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${instState.cls}`}>{instState.label}</span>
                    </div>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <Pager {...pagerProps} noun="claims" className="px-4 pb-3 border-t border-border" />
    </div>
  )
}
