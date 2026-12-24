/**
 * "Awaiting your decision" — the Ari prior-auth human-gate queue on the Dashboard.
 * Cases that Ari has run to the GO/NO-GO gate (auto-triggered after Cody coding).
 * Self-hides when the queue is empty. Clicking a row opens the case detail, where
 * the GO/NO-GO gate lives (AriCaseDetail renders it and drives SA-4/5/6 on GO).
 */
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, ChevronRight } from 'lucide-react'
import { useAriQueue } from '../../hooks/useAri'
import { routingDisplay, ROUTING_LEGEND } from '../../utils/ariRouting'
import { Pager, usePaged } from '../common/Pager'

const pct = (x?: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`)

export function AriQueueCard({ threshold, showEmpty }: { threshold?: number | null; showEmpty?: boolean }) {
  const navigate = useNavigate()
  const { data } = useAriQueue(threshold)
  const { pageItems, pagerProps } = usePaged(data?.items ?? [])
  if (!data || data.items.length === 0) {
    if (!showEmpty) return null
    return (
      <div className="glass rounded-2xl px-5 py-10 text-center text-sm text-muted" data-tm="ari">
        Nothing is waiting at the human gate right now.
      </div>
    )
  }

  return (
    <div className="glass rounded-2xl px-5 pt-4 pb-3" data-tm="ari">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
        <h3 className="font-display font-semibold flex items-center gap-2">
          <span className="grid place-items-center h-6 w-6 rounded-full text-white" style={{ background: 'var(--ari,#7c50c9)' }}>
            <ShieldCheck className="h-3.5 w-3.5" />
          </span>
          Awaiting your decision
          <span className="ml-1" style={{ color: 'var(--ari,#7c50c9)' }}>· {data.total}</span>
        </h3>
        {/* Color key for the routing badges below */}
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
        {ROUTING_LEGEND.map((l) => (
          <span key={l.label} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-sm shrink-0" style={{ background: l.color }} />
            {l.label}
          </span>
        ))}
        </div>
      </div>
      <div className="divide-y divide-border">
        {pageItems.map((it) => (
          <button
            key={it.patient_id}
            onClick={() => navigate(`/ari/case/${it.patient_id}`)}
            className="w-full flex items-center gap-3 py-1.5 text-left hover:bg-muted-surface/60 rounded-md px-1 transition-colors"
          >
            <div className="min-w-[150px] flex items-baseline gap-2">
              <div className="font-medium text-[13px]">{it.patient_label}</div>
              <div className="text-xs text-muted">
                {it.cpt ? <span className="font-mono">{it.cpt}</span> : null}
                {it.payer ? ` · ${it.payer}` : ''}
              </div>
            </div>
            {it.routing && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${routingDisplay(it.routing).badgeClass}`}>
                {routingDisplay(it.routing).label}
              </span>
            )}
            <span className="text-xs text-muted font-mono">score {pct(it.score)}</span>
            <span className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-primary">
              Review <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </button>
        ))}
      </div>
      <Pager {...pagerProps} noun="cases" className="border-t border-border" />
    </div>
  )
}
