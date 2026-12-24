/**
 * Ari prior-auth case detail — the full SA-1..SA-6 drill-down (mirrors
 * rcm_platform_mockup.html): header band + pipeline stepper + one collapsible
 * panel per subagent + an audit-trail rail. Fully dynamic from /api/ari/cases/:id.
 * While a case is "submitted", it auto-polls Clearing_House so an approve/deny
 * recorded in the CH review queue propagates here without a manual click.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronLeft, Check, X, ShieldCheck, AlertTriangle, RefreshCw, Users } from 'lucide-react'
import { useAriCase, useDecideAriCase, useRecheckAriCase } from '../hooks/useAri'
import type { AriCriterion } from '../types/ariSchemas'
import { useThreshold } from '../store/thresholdStore'
import { routingDisplay } from '../utils/ariRouting'

const VERDICT_CLASS: Record<string, string> = {
  met: 'bg-success-surface text-success',
  not_met: 'bg-danger-surface text-danger',
  unknown: 'bg-warning-surface text-warning',
}
const CRIT_CLASS: Record<string, string> = {
  Blocking: 'bg-danger-surface text-danger',
  Required: 'bg-warning-surface text-warning',
  Supporting: 'bg-muted-surface text-muted',
}
const pct = (x?: number | null) => (x == null ? '—' : `${Math.round(x * 100)}%`)
const scoreColor = (x?: number | null) =>
  x == null ? 'text-muted' : x >= 0.66 ? 'text-success' : x >= 0.33 ? 'text-warning' : 'text-danger'

const STEPS: [string, string][] = [
  ['sa1', 'Discovery'], ['sa2', 'Documentation'], ['sa3', 'Reasoning'],
  ['human_gate', 'Human gate'], ['sa4', 'Submission'], ['sa5', 'Tracking'], ['sa6', 'Resolution'],
]

function Stage({ n, title, badge, open, children }:
  { n: ReactNode; title: string; badge?: ReactNode; open?: boolean; children: ReactNode }) {
  const [isOpen, setOpen] = useState(!!open)
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <button className="w-full flex items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen((v) => !v)}>
        <span className="grid place-items-center h-6 w-6 rounded-md bg-muted-surface text-muted font-mono text-xs">{n}</span>
        <span className="font-display font-semibold text-sm">{title}</span>
        {badge}
        <span className="ml-auto text-muted text-xs">{isOpen ? '▲' : '▼'}</span>
      </button>
      {isOpen && <div className="px-4 pb-4 border-t border-border pt-3 text-sm">{children}</div>}
    </div>
  )
}

export default function AriCaseDetail() {
  const { patientId } = useParams<{ patientId: string }>()
  const threshold = useThreshold()          // reflects the GLOBAL setting (set on the dashboard)
  const [useLlm, setUseLlm] = useState(false)   // single-case hybrid: read the note with the LLM
  const { data: c, isLoading, isError } = useAriCase(patientId, threshold, useLlm)
  const decide = useDecideAriCase(patientId ?? '')
  const recheck = useRecheckAriCase(patientId ?? '')

  // Auto-poll Clearing_House while the case is submitted, so an approve/deny in the
  // CH review queue shows up here automatically (stops once terminal).
  const status = c?.status
  useEffect(() => {
    if (status !== 'submitted') return
    const id = setInterval(() => { if (!recheck.isPending) recheck.mutate() }, 6000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  if (isLoading) return <div className="p-8 text-muted">Loading case…</div>
  if (isError || !c) return <div className="p-8 text-muted">Case not found. <Link className="text-primary" to="/ari">Back to Ari</Link></div>

  const sa2 = (c.stages?.sa2 ?? {}) as { evidence?: Array<{ value: string; source?: string; kind?: string }> }
  const sa3 = (c.stages?.sa3 ?? {}) as { criteria?: AriCriterion[]; score_trace?: unknown; gaps?: string[] }
  const gate = (c.stages?.human_gate ?? {}) as { human_decision?: string; decision?: string; decided_by?: string; decided_at?: string }
  const sa4 = (c.stages?.sa4 ?? {}) as { tracking_handle?: string; channel?: string; payer_status?: string; submitted_at?: string }
  const sa5 = (c.stages?.sa5 ?? {}) as { payer_status?: string; polls_executed?: number; decision_source?: string }
  const sa6 = (c.stages?.sa6 ?? {}) as { auth_number?: string; denial_reason?: string; victor_handoff_ref?: string }
  const decision = gate.human_decision || gate.decision
  const awaiting = c.status === 'awaiting' && !decision
  const submitted = c.status === 'submitted'
  const stepDone = (key: string) => (key === 'human_gate' ? !!decision : !!c.stages?.[key])
  const stepBad = (key: string) =>
    (key === 'human_gate' && decision === 'NO_GO') || (key === 'sa6' && c.status === 'denied')

  return (
    <div className="space-y-5">
      <Link to="/ari" className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Back to Ari
      </Link>

      {/* header band */}
      <div className="glass rounded-2xl p-5 flex flex-wrap justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-6 w-6" style={{ color: 'var(--ari,#7c50c9)' }} />
            <h1 className="text-[22px] font-semibold">{c.patient_label}</h1>
            <span className="rounded-full bg-muted-surface text-muted px-2.5 py-0.5 text-xs capitalize">{c.status.replace('_', ' ')}</span>
          </div>
          <div className="mt-2 text-sm text-muted flex flex-wrap gap-4">
            {c.cpt && <span><span className="kbd font-mono">{c.cpt}</span> {c.cpt_desc}</span>}
            {c.payer && <span>{c.payer}{c.plan ? ` · ${c.plan}` : ''}</span>}
            {c.policy && <span>Policy <span className="font-mono">{c.policy}</span></span>}
          </div>
        </div>
        <div className="text-right min-w-56">
          <div className="text-[11px] uppercase tracking-wide text-muted">Evidence score · uncalibrated</div>
          <div className="flex items-center gap-3 justify-end mt-1">
            <span className={`font-display text-3xl font-extrabold ${scoreColor(c.score)}`}>{pct(c.score)}</span>
            {c.routing && <span className={`rounded-full px-3 py-1 text-xs font-bold ${routingDisplay(c.routing).badgeClass}`}>{routingDisplay(c.routing).label}</span>}
          </div>
          <div className="mt-2 text-xs text-muted">
            necessity {c.engine === 'manual-review' || c.necessity_met == null
              ? 'manual review' : c.necessity_met ? 'met' : 'not met'} · engine {c.engine ?? '—'}
          </div>
          {c.routing_decision?.reason && (
            <div className={`mt-2 text-xs font-semibold ${c.routing_decision.auto_submit ? 'text-success' : 'text-warning'}`}>
              {c.routing_decision.label}: {c.routing_decision.reason}
            </div>
          )}
          {awaiting && <div className="mt-2 text-xs text-warning">Awaiting your decision below ↓</div>}
        </div>
      </div>

      {/* Reflects the GLOBAL auto-submit setting (change it on the Ari dashboard) +
          the single-case hybrid toggle: read the prose note with the LLM instead of the codes. */}
      <div className="glass rounded-2xl p-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <span className="text-xs text-muted">
          Auto-submit:{' '}
          <span className="font-mono">{threshold == null ? 'off' : `≥ ${threshold}%`}</span>
          <span className="ml-1">· set on the Ari dashboard</span>
        </span>
        {c.llm_capable && (
          <label className="ml-auto flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" checked={useLlm} onChange={(e) => setUseLlm(e.target.checked)} />
            Read note with AI (LLM)
            <span className="chip text-xs">{useLlm ? 'engine: llm' : 'engine: deterministic'}</span>
          </label>
        )}
      </div>
      {useLlm && c.llm_status === 'unavailable' && (
        <div className="rounded-lg bg-warning-surface text-warning px-3 py-2 text-sm">
          AI reasoning isn't available for this case. Showing the rule-based result.
        </div>
      )}

      {/* stepper */}
      <div className="glass rounded-2xl p-4 flex gap-2 overflow-x-auto">
        {STEPS.map(([key, label], i) => {
          const done = stepDone(key)
          const bad = stepBad(key)
          const current = key === 'human_gate' && awaiting
          return (
            <div key={key} className="flex-1 min-w-24 flex flex-col items-center gap-1">
              <div className={`h-8 w-8 rounded-full grid place-items-center border-2 ${
                bad ? 'bg-danger text-white border-danger'
                  : done ? 'bg-success text-white border-success'
                  : current ? 'bg-card text-primary border-primary'
                  : 'bg-card text-muted border-border'}`}>
                {bad ? <X className="h-4 w-4" /> : done ? <Check className="h-4 w-4" /> : i + 1}
              </div>
              <span className="text-[11px] text-center text-muted">{label}</span>
            </div>
          )
        })}
      </div>

      {/* two-column: stages + audit rail */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-5 items-start">
        <div className="space-y-3">
          <Stage n="1" title="SA-1 · Discovery"
            badge={
              c.stages?.sa1?.pa_required === false
                ? <span className="rounded-full bg-muted-surface text-muted px-2 py-0.5 text-xs">No PA</span>
                : <span className="rounded-full bg-success-surface text-success px-2 py-0.5 text-xs">PA required</span>
            }>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
              <dt className="text-muted">Payer</dt><dd>{c.payer ?? '—'}</dd>
              <dt className="text-muted">Policy</dt><dd className="font-mono">{c.policy ?? '—'}</dd>
              <dt className="text-muted">CPT</dt><dd className="font-mono">{c.cpt ?? '—'} {c.cpt_desc}</dd>
            </dl>
          </Stage>

          <Stage n="2" title="SA-2 · Documentation">
            <div className="flex gap-2 flex-wrap mb-3">
              {c.cpt && <span className="kbd font-mono text-xs">CPT {c.cpt}</span>}
              {c.icd.map((code) => <span key={code} className="kbd font-mono text-xs">ICD {code}</span>)}
            </div>
            <div className="text-[11px] uppercase tracking-wider text-muted mb-1">Evidence</div>
            {(sa2.evidence ?? []).map((e, i) => (
              <div key={i} className="flex gap-2 py-2 border-t border-border first:border-0">
                <div><div>{e.value}</div><div className="text-xs text-muted">{e.kind} · {e.source}</div></div>
              </div>
            ))}
          </Stage>

          <Stage n="3" title="SA-3 · Reasoning"
            badge={c.routing ? <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${routingDisplay(c.routing).badgeClass}`}>{routingDisplay(c.routing).label}</span> : undefined}
            open>
            <div className="mb-3 flex items-center gap-3 flex-wrap">
              <span className={`font-display text-2xl font-extrabold ${scoreColor(c.score)}`}>{pct(c.score)}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${
                c.engine === 'manual-review' || c.necessity_met == null ? 'bg-warning-surface text-warning'
                  : c.necessity_met ? 'bg-success-surface text-success' : 'bg-danger-surface text-danger'}`}>
                necessity {c.engine === 'manual-review' || c.necessity_met == null
                  ? 'manual review' : c.necessity_met ? 'met' : 'not met'}
              </span>
              <span className="chip text-xs">engine: {c.engine ?? '—'}</span>
            </div>
            {c.engine === 'manual-review' && (
              <div className="rounded-lg bg-warning-surface text-warning px-3 py-2 text-xs mb-3 flex gap-2">
                <AlertTriangle className="h-4 w-4 flex-none" />
                No automated policy checklist exists for this procedure yet — routed here for <b className="mx-1">manual review</b>. Approve or deny based on the documentation and your judgment.
              </div>
            )}
            {c.engine === 'deterministic' && (
              <div className="rounded-lg bg-info-surface text-info px-3 py-2 text-xs mb-3 flex gap-2">
                <Users className="h-4 w-4 flex-none" />
                Deterministic scoring reads structured FHIR evidence; a low score with "unknown"
                criteria means documentation gaps (the note lacks those structured facts), not a denial.
              </div>
            )}
            <div className="text-[11px] uppercase tracking-wider text-muted mb-1">Policy criteria · three-valued verdicts</div>
            {(sa3.criteria ?? []).map((cr, i) => {
              const v = cr.verdict ?? 'unknown'
              return (
                <div key={i} className="grid grid-cols-[48px_1fr] gap-3 py-2 border-t border-border first:border-0">
                  <span className="kbd font-mono text-xs h-fit">{cr.id ?? cr.criterion_id ?? '—'}</span>
                  <div>
                    <div className="font-medium flex items-center gap-1.5 flex-wrap">
                      {cr.label}
                      <span className={`rounded-full px-2 py-0.5 text-xs ${VERDICT_CLASS[v] ?? 'bg-muted-surface text-muted'}`}>{v.replace('_', ' ')}</span>
                      {cr.criticality && <span className={`rounded-full px-2 py-0.5 text-xs ${CRIT_CLASS[cr.criticality] ?? ''}`}>{cr.criticality}</span>}
                    </div>
                    {cr.evidence && <div className="text-xs text-muted mt-0.5">{cr.evidence}</div>}
                  </div>
                </div>
              )
            })}
            {sa3.score_trace != null && (
              <details className="mt-3 rounded-md border border-dashed border-border">
                <summary className="px-3 py-2 text-xs text-muted cursor-pointer">Explainability — raw score derivation</summary>
                <pre className="text-[11px] p-3 overflow-auto bg-foreground/5 rounded-b-md">{JSON.stringify(sa3.score_trace, null, 2)}</pre>
              </details>
            )}
          </Stage>

          {c.packet_review && (c.packet_review.missing.length > 0 || c.packet_review.attached.length > 0) && (
            <Stage n={<ShieldCheck className="h-3.5 w-3.5" />} title="Documentation packet · attached vs. missing" open>
              {c.packet_review.missing.length > 0 && (
                <div className="mb-4">
                  <div className="text-[11px] uppercase tracking-wider text-danger mb-1">Missing — needed before submit</div>
                  {c.packet_review.missing.map((m, i) => (
                    <div key={i} className="flex items-start gap-2 py-2 border-t border-border first:border-0">
                      <span className={`rounded-full px-2 py-0.5 text-xs h-fit ${CRIT_CLASS[m.criticality ?? ''] ?? 'bg-muted-surface text-muted'}`}>{m.criticality}</span>
                      <div>
                        <div className="font-medium">{m.kind === 'judgment_gate' ? m.detail : `Needs: ${m.doc}`}</div>
                        <div className="text-xs text-muted">
                          §{m.section} · {m.kind === 'judgment_gate'
                            ? 'clinical review required (not a retrievable document)'
                            : 'on hold pending this document — not a denial'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {c.packet_review.attached.length > 0 && (
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-success mb-1">Attached</div>
                  {c.packet_review.attached.map((a, i) => (
                    <div key={i} className="flex items-start gap-2 py-2 border-t border-border first:border-0">
                      <Check className="h-4 w-4 text-success mt-0.5 flex-none" />
                      <div>
                        <div className="font-medium">{a.doc}</div>
                        <div className="text-xs text-muted">§{a.section}{a.criticality ? ` · ${a.criticality}` : ''}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Stage>
          )}

          <Stage n={<Users className="h-3.5 w-3.5" />} title="Human gate · GO / NO-GO"
            badge={awaiting ? <span className="rounded-full bg-warning-surface text-warning px-2 py-0.5 text-xs">awaiting you</span> : undefined}
            open={awaiting}>
            {awaiting ? (
              <div>
                <div className="rounded-lg bg-info-surface text-info px-3 py-2 text-sm mb-3">
                  SA-3 recommendation: readiness {pct(c.score)}, routing {c.routing ? routingDisplay(c.routing).label : '—'}.
                  {c.routing_decision?.reason && <div className="mt-1 text-xs opacity-90">{c.routing_decision.reason}</div>}
                </div>
                <div className="flex gap-2">
                  <button disabled={decide.isPending} onClick={() => decide.mutate({ decision: 'GO' })}
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-success text-white disabled:opacity-50">
                    <Check className="h-4 w-4" /> GO — submit to payer
                  </button>
                  <button disabled={decide.isPending} onClick={() => decide.mutate({ decision: 'NO_GO' })}
                    className="inline-flex items-center gap-2 h-9 px-4 rounded-md border border-danger text-danger disabled:opacity-50">
                    <X className="h-4 w-4" /> NO GO — abort
                  </button>
                </div>
                {decide.isPending && <div className="text-xs text-muted mt-2">Submitting decision…</div>}
              </div>
            ) : (
              <div className={`rounded-lg px-3 py-2 ${decision === 'GO' ? 'bg-success-surface text-success' : 'bg-danger-surface text-danger'}`}>
                {decision === 'GO' ? 'Clinician chose GO — submitted to payer.' : decision === 'NO_GO' ? 'Clinician chose NO GO — pipeline terminated.' : 'Not yet decided.'}
                {gate.decided_by && <div className="text-xs mt-1 opacity-80">{gate.decided_by} · {gate.decided_at}</div>}
                {decision === 'GO' && !sa4.tracking_handle && (
                  <div className="mt-3 border-t border-success/30 pt-3">
                    <div className="text-xs opacity-80 mb-2">SA-4 did not complete (payer service may have been unavailable). Retry:</div>
                    <button disabled={decide.isPending} onClick={() => decide.mutate({ decision: 'GO' })}
                      className="inline-flex items-center gap-2 h-8 px-3 text-sm rounded-md bg-success text-white disabled:opacity-50">
                      <RefreshCw className={`h-3.5 w-3.5 ${decide.isPending ? 'animate-spin' : ''}`} /> Retry submission
                    </button>
                    {decide.isPending && <div className="text-xs mt-1 opacity-70">Submitting to payer…</div>}
                  </div>
                )}
              </div>
            )}
          </Stage>

          <Stage n="5" title="SA-4 · Submission" open={submitted}>
            {sa4.tracking_handle ? (
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                <dt className="text-muted">Channel</dt><dd>{sa4.channel ?? 'clearinghouse'}</dd>
                <dt className="text-muted">Auth id</dt><dd className="font-mono text-xs">{sa4.tracking_handle}</dd>
                <dt className="text-muted">Submitted</dt><dd>{sa4.submitted_at ?? 'yes'}</dd>
              </dl>
            ) : <div className="text-muted">Not yet submitted — record a GO decision first.</div>}
          </Stage>

          <Stage n="6" title="SA-5 · Tracking" open={submitted}
            badge={submitted ? <span className="rounded-full bg-info-surface text-info px-2 py-0.5 text-xs">polling…</span> : undefined}>
            {sa4.tracking_handle ? (
              <div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
                  <dt className="text-muted">Payer status</dt>
                  <dd><span className={`rounded-full px-2 py-0.5 text-xs ${
                    (sa5.payer_status === 'approved') ? 'bg-success-surface text-success'
                      : (sa5.payer_status === 'denied') ? 'bg-danger-surface text-danger'
                      : 'bg-muted-surface text-muted'}`}>{sa5.payer_status ?? 'pending'}</span></dd>
                  {sa5.decision_source ? <><dt className="text-muted">Decided by</dt><dd>{sa5.decision_source}</dd></> : null}
                </dl>
                {submitted && (
                  <button disabled={recheck.isPending} onClick={() => recheck.mutate()}
                    className="mt-3 inline-flex items-center gap-2 h-8 px-3 text-sm rounded-md bg-primary text-primary-foreground disabled:opacity-50">
                    <RefreshCw className={`h-3.5 w-3.5 ${recheck.isPending ? 'animate-spin' : ''}`} /> Re-check payer status
                  </button>
                )}
              </div>
            ) : <div className="text-muted">No submission to track yet.</div>}
          </Stage>

          <Stage n="7" title="SA-6 · Resolution" open={c.status === 'approved' || c.status === 'denied'}>
            {sa6.auth_number ? (
              <div className="rounded-lg bg-success-surface text-success px-3 py-2">
                <b>Authorization approved</b>
                <div className="font-mono text-xs mt-1">{sa6.auth_number}</div>
              </div>
            ) : sa6.denial_reason || sa6.victor_handoff_ref ? (
              <div className="rounded-lg bg-danger-surface text-danger px-3 py-2 flex gap-2">
                <AlertTriangle className="h-4 w-4 mt-0.5 flex-none" />
                <div>
                  <b>Denied — handed to Victor</b>
                  {sa6.denial_reason && <div className="text-sm mt-1 font-normal">{sa6.denial_reason}</div>}
                  {sa6.victor_handoff_ref && <div className="font-mono text-xs mt-1">{sa6.victor_handoff_ref}</div>}
                </div>
              </div>
            ) : submitted ? (
              <div className="text-muted">Awaiting the payer decision (auto-refreshing) — approve/deny it in the Clearing_House review queue.</div>
            ) : (
              <div className="text-muted">Pending upstream stages.</div>
            )}
          </Stage>
        </div>

        {/* audit trail rail */}
        <div className="glass rounded-2xl p-5">
          <h3 className="font-display font-semibold text-sm mb-3">Audit trail</h3>
          <div className="space-y-0">
            {(c.events ?? []).length === 0 && <div className="text-muted text-sm">No events yet.</div>}
            {(c.events ?? []).slice().reverse().map((e, i) => {
              const ev = e as { created_at?: string; time?: string; agent?: string; event?: string; payload?: unknown }
              return (
                <div key={i} className="flex gap-2.5 py-2.5 border-t border-border first:border-0">
                  <span className="h-2 w-2 rounded-full bg-primary mt-1.5 flex-none" />
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-muted">{String(ev.created_at ?? ev.time ?? '')}</div>
                    <div className="text-xs"><b>{ev.event}</b> · {ev.agent}</div>
                    {ev.payload != null && <div className="font-mono text-[11px] text-muted truncate">{typeof ev.payload === 'string' ? ev.payload : JSON.stringify(ev.payload)}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
