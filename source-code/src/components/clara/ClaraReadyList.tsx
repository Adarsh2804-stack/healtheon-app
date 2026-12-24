/**
 * "Ready for claim review" queue — Cody-coded patients Clara hasn't processed yet,
 * dynamic from GET /api/clara/patients/ready. Without this list there is no way to
 * discover or start a claim for a newly-coded patient (the old manual "Open a claim"
 * form was removed; this replaces it with a discoverable queue instead of a form).
 */
import { useNavigate } from 'react-router-dom'
import { ClipboardList } from 'lucide-react'
import { useClaraReadyPatients } from '../../hooks/useClara'
import { ROUTES } from '../../constants/routes'
import { Pager, usePaged } from '../common/Pager'

export function ClaraReadyList() {
  const navigate = useNavigate()
  const { data, isLoading } = useClaraReadyPatients()
  const items = data?.items ?? []
  const { pageItems, pagerProps } = usePaged(items)

  if (!isLoading && items.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card px-4 py-10 text-center text-sm text-muted">
        No coded patients are waiting for a claim review.
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted border-b border-border">
            <th className="px-4 py-2.5 w-[60%]">Patient</th>
            <th className="px-4 py-2.5 w-[40%]"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {isLoading && (
            <tr><td colSpan={2} className="px-4 py-6 text-muted">Loading…</td></tr>
          )}
          {pageItems.map((p) => (
            <tr key={p.patient_id} className="hover:bg-muted-surface transition-colors">
              <td className="px-4 py-2.5">
                <span className="inline-flex items-center gap-2 font-medium">
                  <span className="grid place-items-center h-5 w-5 rounded-full text-white bg-primary">
                    <ClipboardList className="h-3 w-3" />
                  </span>{p.patient_label}
                  {!p.pipeline_coded && (
                    <span
                      className="text-[10px] font-normal px-1.5 py-0.5 rounded bg-warning/15 text-warning border border-warning/30"
                      title="Coding data was pre-loaded from the demo seed — this patient has not gone through the real Cody pipeline"
                    >
                      seed data
                    </span>
                  )}
                </span>
              </td>
              <td className="px-4 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => navigate(`${ROUTES.claraClaim(p.claim_id)}?patientId=${encodeURIComponent(p.patient_id)}`)}
                  className="inline-flex items-center h-8 px-3 rounded-md bg-primary text-white text-xs font-medium hover:opacity-90"
                >
                  Start claim review
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager {...pagerProps} noun="patients" className="px-4 pb-3 border-t border-border" />
    </div>
  )
}
