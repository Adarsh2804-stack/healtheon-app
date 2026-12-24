/**
 * Ari (prior-auth) dashboard band — real aggregates from /api/ari/analytics.
 * A KPI row + an automation (routing) mix bar. Self-hides until at least one
 * case has gone through Ari. The actionable "Awaiting your decision" queue is the
 * separate AriQueueCard.
 */
import { ShieldCheck, CheckCircle2, Clock, Zap } from 'lucide-react'
import { StatCard } from './StatCard'
import { useAriAnalytics } from '../../hooks/useAri'
import { routingDisplay } from '../../utils/ariRouting'

const pct = (x: number) => `${Math.round((x || 0) * 100)}%`

export function AriDashboard({ threshold }: { threshold?: number | null }) {
  const { data: a } = useAriAnalytics(threshold)
  if (!a || a.total_cases === 0) return null

  // `routing_mix` is a {routing: count} map; the Zod schema mistypes its key as
  // number (single-arg z.record), so narrow it here to index by the routing string.
  const mix = (a.routing_mix || {}) as Record<string, number>
  const totalRouted = (mix.AUTOPILOT || 0) + (mix.COPILOT || 0) + (mix.ESCALATE || 0)
  const seg = (n: number) => (totalRouted ? `${(n / totalRouted) * 100}%` : '0%')

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.16em] uppercase text-muted">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: 'var(--ari,#7c50c9)' }} />
        Ari · Prior authorization
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="PA cases" value={a.total_cases.toLocaleString()}
          hint={`${a.pa_required} need PA · ${a.no_pa} no PA`}
          icon={<ShieldCheck className="h-4 w-4" />} accent="primary" />
        <StatCard label="Approval rate" value={a.approved + a.denied > 0 ? pct(a.approval_rate) : '—'}
          hint={`${a.approved} approved · ${a.denied} denied`}
          icon={<CheckCircle2 className="h-4 w-4" />} accent="success" />
        <StatCard label="Awaiting decision" value={a.awaiting.toLocaleString()}
          hint={a.submitted ? `${a.submitted} submitted` : 'at the human gate'}
          icon={<Clock className="h-4 w-4" />} accent="warning" />
        <StatCard label="Auto-pilot rate" value={a.pa_required > 0 ? pct(a.touchless_rate) : '—'}
          hint="touchless (AUTOPILOT)"
          icon={<Zap className="h-4 w-4" />} accent="primary" />
      </div>

      {totalRouted > 0 && (
        <div className="glass rounded-2xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display font-semibold text-sm">Automation mix</h3>
            <span className="text-xs text-muted">routing of PA-required cases</span>
          </div>
          <div className="flex h-4 rounded-full overflow-hidden gap-0.5 bg-card">
            {mix.AUTOPILOT ? <div title={`Autopilot ${mix.AUTOPILOT}`} style={{ width: seg(mix.AUTOPILOT), background: routingDisplay('AUTOPILOT').color }} /> : null}
            {mix.COPILOT ? <div title={`Review required ${mix.COPILOT}`} style={{ width: seg(mix.COPILOT), background: routingDisplay('COPILOT').color }} /> : null}
            {mix.ESCALATE ? <div title={`Review required · escalated ${mix.ESCALATE}`} style={{ width: seg(mix.ESCALATE), background: routingDisplay('ESCALATE').color }} /> : null}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: routingDisplay('AUTOPILOT').color }} />Autopilot {mix.AUTOPILOT || 0}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: routingDisplay('COPILOT').color }} />Review required {mix.COPILOT || 0}</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: routingDisplay('ESCALATE').color }} />Review required · escalated {mix.ESCALATE || 0}</span>
          </div>
        </div>
      )}
    </div>
  )
}
