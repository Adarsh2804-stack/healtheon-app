/**
 * Ari (prior-auth) history table — the Ari side of the unified History page.
 * Rows link to the SA-1..SA-6 drill-down (/history/auth/:patientId). Fully dynamic
 * from /api/ari/cases. Separate from Cody's NotesTable (Cody is untouched).
 */
import { useNavigate } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { useAriCases } from '../../hooks/useAri'
import { routingDisplay } from '../../utils/ariRouting'
import { Pager, usePaged } from '../common/Pager'

const STATUS_CLASS: Record<string, string> = {
  approved: 'bg-success-surface text-success',
  denied: 'bg-danger-surface text-danger',
  awaiting: 'bg-warning-surface text-warning',
  submitted: 'bg-info-surface text-info',
  aborted: 'bg-danger-surface text-danger',
  not_required: 'bg-muted-surface text-muted',
  pending: 'bg-muted-surface text-muted',
}
const STATUS_LABEL: Record<string, string> = {
  approved: 'Approved', denied: 'Denied', awaiting: 'Awaiting decision',
  submitted: 'Submitted', aborted: 'Aborted', not_required: 'PA not required', pending: 'Pending',
}
const pct = (x?: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`)

export function AriHistoryTable() {
  const navigate = useNavigate()
  const { data, isLoading } = useAriCases()
  const { pageItems, pagerProps } = usePaged(data?.items ?? [])

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted border-b border-border">
            <th className="px-4 py-2.5 w-[16%]">Teammate</th>
            <th className="px-4 py-2.5 w-[26%]">Patient</th>
            <th className="px-4 py-2.5 w-[26%]">Service</th>
            <th className="px-4 py-2.5 w-[16%]">Score</th>
            <th className="px-4 py-2.5 w-[16%]">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {isLoading && (
            <tr><td colSpan={5} className="px-4 py-6 text-muted">Loading…</td></tr>
          )}
          {!isLoading && (data?.items?.length ?? 0) === 0 && (
            <tr><td colSpan={5} className="px-4 py-6 text-muted">No prior-auth cases yet.</td></tr>
          )}
          {pageItems.map((c) => (
            <tr key={c.patient_id}
              onClick={() => navigate(`/history/auth/${c.patient_id}`)}
              className="cursor-pointer hover:bg-muted-surface transition-colors">
              <td className="px-4 py-2.5">
                <span className="inline-flex items-center gap-2 font-medium">
                  <span className="grid place-items-center h-5 w-5 rounded-full text-white" style={{ background: 'var(--ari,#7c50c9)' }}>
                    <ShieldCheck className="h-3 w-3" />
                  </span>Ari
                </span>
              </td>
              <td className="px-4 py-2.5 font-medium">{c.patient_label}</td>
              <td className="px-4 py-2.5 text-muted">
                {c.cpt ? <span className="font-mono">{c.cpt}</span> : <span className="italic">no PA</span>}
                {c.payer ? ` · ${c.payer}` : ''}
              </td>
              <td className="px-4 py-2.5 font-mono text-muted">{c.status === 'not_required' ? '—' : pct(c.score)}</td>
              <td className="px-4 py-2.5">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_CLASS[c.status] ?? 'bg-muted-surface text-muted'}`}>
                  {STATUS_LABEL[c.status] ?? c.status}
                </span>
                {c.routing && c.status !== 'not_required' ? <span className="text-[11px] text-muted ml-1.5">· {routingDisplay(c.routing).label}</span> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager {...pagerProps} noun="cases" className="px-4 pb-3 border-t border-border" />
    </div>
  )
}
