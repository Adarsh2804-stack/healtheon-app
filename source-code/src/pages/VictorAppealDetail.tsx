/**
 * VictorAppealDetail (/victor/appeal/:caseId) — full denial case drill-down:
 * pipeline stepper + evidence panel + appeal draft + citations + human gate
 * (approve / reject with reason) + audit trail sidebar.
 *
 * Mirrors the AriCaseDetail pattern: two-column layout, Stage accordion, audit rail.
 */
import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  Check,
  X,
  Gavel,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  FileText,
  ExternalLink,
  Pencil,
  Copy,
} from 'lucide-react'
import {
  useVictorCase,
  useVictorAudit,
  useDecideVictorCase,
  useRecheckVictorCase,
  useWriteoffVictorCase,
  useSubmitVictorCaseToCh,
  useVictorHandoffs,
  useRouteVictorCase,
} from '../hooks/useVictor'
import type { VictorHandoff } from '../api/victor'
import type { Hypothesis } from '../types/victorSchemas'

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDollars(cents?: number | null) {
  if (cents == null) return '—'
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`
}

function fmtHypothesisType(t: string) {
  return t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())
}

function fmtPOverturn(score?: number | null) {
  if (score == null) return null
  if (score >= 1_000_000) return `$${(score / 100_000).toFixed(1)}M priority`
  if (score >= 1_000) return `$${(score / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })} priority`
  return `${score.toFixed(0)} pts`
}

const FIX_PATH_STYLES: Record<string, string> = {
  APPEAL: 'bg-blue-100 text-blue-700',
  CORRECT_CLAIM: 'bg-orange-100 text-orange-700',
  ROUTE_COB: 'bg-purple-100 text-purple-700',
  PATIENT_RESPONSIBILITY: 'bg-yellow-100 text-yellow-700',
  LIMITED_OPTIONS: 'bg-gray-100 text-gray-500',
  NEEDS_MORE_INFO: 'bg-gray-100 text-gray-500',
}

const SOURCE_STYLES: Record<string, string> = {
  llm: 'bg-violet-100 text-violet-700',
  rule: 'bg-sky-100 text-sky-700',
  eva: 'bg-emerald-100 text-emerald-700',
  clara: 'bg-amber-100 text-amber-700',
}

function HypothesisCard({ h, rank }: { h: Hypothesis; rank: number }) {
  const [open, setOpen] = useState(false)
  const pct = Math.round(h.combined_score * 100)
  const barColor =
    h.combined_score >= 0.75
      ? 'bg-danger'
      : h.combined_score >= 0.55
      ? 'bg-warning'
      : 'bg-primary'
  const fixStyle = FIX_PATH_STYLES[h.fix_path] ?? 'bg-muted-surface text-muted'
  const srcStyle = SOURCE_STYLES[h.data_source] ?? 'bg-muted-surface text-muted'

  return (
    <div
      className={`rounded-lg border ${rank === 0 ? 'border-primary/50 bg-primary/5' : 'border-border bg-white/30'} overflow-hidden`}
    >
      <button
        className="w-full text-left px-3 py-2.5 flex items-start gap-3"
        onClick={() => setOpen((v) => !v)}
      >
        <div className="flex-none w-5 h-5 rounded-full grid place-items-center text-[10px] font-bold bg-muted-surface text-muted mt-0.5">
          {rank + 1}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-xs">{fmtHypothesisType(h.type)}</span>
            {rank === 0 && (
              <span className="rounded-full bg-primary text-primary-foreground px-1.5 py-0 text-[10px] font-semibold">
                Best candidate
              </span>
            )}
            <span className={`rounded-full px-1.5 py-0 text-[10px] font-medium ${fixStyle}`}>
              {h.fix_path.replace(/_/g, ' ')}
            </span>
            <span className={`rounded-full px-1.5 py-0 text-[10px] ${srcStyle}`}>
              {h.data_source}
            </span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full bg-muted-surface overflow-hidden">
              <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-[11px] font-mono text-muted flex-none">{pct}%</span>
          </div>
        </div>
        <span className="text-muted text-xs flex-none mt-1">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="px-3 pb-3 border-t border-border pt-2 space-y-2.5">
          <p className="text-xs text-muted">{h.description}</p>

          {/* Score breakdown with inline proof — mirrors Ari SA-3 per-criterion evidence */}
          <div className="space-y-1.5">
            {/* LLM score */}
            <div className="rounded-md border border-border bg-muted-surface/50 px-2.5 py-1.5">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">LLM confidence</span>
                <span className="font-mono text-xs font-semibold">
                  {h.data_source === 'rule' ? (
                    <span className="text-muted font-normal">N/A</span>
                  ) : (
                    `${Math.round(h.llm_confidence * 100)}%`
                  )}
                </span>
              </div>
              <p className="text-[11px] text-muted leading-snug">
                {h.data_source === 'rule'
                  ? 'No LLM API key configured (ANTHROPIC_API_KEY unset) — rule predicate engine used instead.'
                  : 'LLM analyzed denial context (CARC/RARC, service lines, payer) and stated this confidence.'}
              </p>
            </div>

            {/* Rule score with predicate chain */}
            <div className="rounded-md border border-border bg-muted-surface/50 px-2.5 py-1.5">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Rule predicates</span>
                <span className="font-mono text-xs font-semibold">{Math.round(h.rule_score * 100)}%</span>
              </div>
              {h.rule_evidence && h.rule_evidence.length > 0 ? (
                <ul className="space-y-0.5 mt-0.5">
                  {h.rule_evidence.map((ev, i) => (
                    <li key={i} className="flex gap-1.5 text-[11px] text-foreground/70 leading-snug">
                      <Check className="h-3 w-3 flex-none mt-0.5 text-primary" />
                      <span>{ev}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-muted">No predicate trace available.</p>
              )}
            </div>

            {/* Prior score with phase note */}
            <div className="rounded-md border border-border bg-muted-surface/50 px-2.5 py-1.5">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">Historical prior</span>
                <span className="font-mono text-xs font-semibold">{Math.round(h.prior_score * 100)}%</span>
              </div>
              <p className="text-[11px] text-muted leading-snug">
                {h.prior_note
                  ? h.prior_note
                  : 'Historical overturn rate for this denial type and payer.'}
              </p>
            </div>
          </div>

          {/* Combined score formula */}
          <div className="rounded-md bg-primary/5 border border-primary/20 px-2.5 py-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-primary/70">Combined score</span>
              <span className="font-mono text-xs font-semibold text-primary">{Math.round(h.combined_score * 100)}%</span>
            </div>
            <p className="text-[11px] text-muted mt-0.5 leading-snug">
              {h.data_source === 'rule'
                ? 'Formula (Phase 1): 0.5 × LLM(0.50 neutral) + 0.5 × Rule'
                : 'Formula (Phase 1): 0.5 × LLM + 0.5 × Rule'}
              {h.prior_score !== 0.5 ? ' + 0.2 × Prior (Phase 2 blend active)' : ''}
            </p>
          </div>

          {h.evidence_for.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wide text-muted mb-0.5">Evidence for</div>
              <ul className="space-y-0.5">
                {h.evidence_for.map((e, i) => (
                  <li key={i} className="flex gap-1.5 text-xs text-success">
                    <Check className="h-3 w-3 flex-none mt-0.5" />
                    <span>{e}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {h.evidence_against.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wide text-muted mb-0.5">Evidence against</div>
              <ul className="space-y-0.5">
                {h.evidence_against.map((e, i) => (
                  <li key={i} className="flex gap-1.5 text-xs text-danger">
                    <X className="h-3 w-3 flex-none mt-0.5" />
                    <span>{e}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const STATE_LABEL: Record<string, string> = {
  received: 'Received',
  classifying: 'Classifying',
  root_cause_analysis: 'Root cause',
  routing_decision: 'Routing',
  drafting_appeal: 'Drafting appeal',
  drafting_correction: 'Drafting correction',
  needs_more_info: 'Needs info',
  pending_human_review: 'Pending review',
  approved: 'Approved',
  edited_and_approved: 'Approved (edited)',
  rejected_reassigned: 'Rejected',
  submitted: 'Submitted',
  resolved_paid: 'Resolved · Paid',
  resolved_denied_again: 'Denied again',
  written_off: 'Written off',
}

const PIPELINE_STEPS: [string, string][] = [
  ['received', 'Intake'],
  ['classifying', 'Classify'],
  ['root_cause_analysis', 'Root cause'],
  ['routing_decision', 'Route'],
  ['drafting_appeal', 'Draft'],
  ['pending_human_review', 'Review gate'],
  ['submitted', 'Submit'],
]

const TERMINAL_STATES = new Set([
  'approved', 'edited_and_approved', 'rejected_reassigned',
  'submitted', 'resolved_paid', 'resolved_denied_again', 'written_off',
])

const BAD_STATES = new Set(['rejected_reassigned', 'resolved_denied_again', 'written_off'])

const STATE_ORDER = [
  'received', 'classifying', 'root_cause_analysis', 'routing_decision',
  'drafting_appeal', 'drafting_correction', 'needs_more_info',
  'pending_human_review', 'approved', 'edited_and_approved',
  'rejected_reassigned', 'submitted', 'resolved_paid', 'resolved_denied_again', 'written_off',
]

function stateRank(s: string) {
  const i = STATE_ORDER.indexOf(s)
  return i === -1 ? 99 : i
}

// ── Stage accordion ───────────────────────────────────────────────────────────

function Stage({
  n, title, badge, open, children,
}: {
  n: ReactNode; title: string; badge?: ReactNode; open?: boolean; children: ReactNode
}) {
  const [isOpen, setOpen] = useState(!!open)
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <button
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="grid place-items-center h-6 w-6 rounded-md bg-muted-surface text-muted font-mono text-xs">
          {n}
        </span>
        <span className="font-display font-semibold text-sm">{title}</span>
        {badge}
        <span className="ml-auto text-muted text-xs">{isOpen ? '▲' : '▼'}</span>
      </button>
      {isOpen && (
        <div className="px-4 pb-4 border-t border-border pt-3 text-sm">{children}</div>
      )}
    </div>
  )
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function VictorAppealDetail() {
  const { caseId } = useParams<{ caseId: string }>()
  const { data: c, isLoading, isError } = useVictorCase(caseId)
  const { data: auditEntries } = useVictorAudit(caseId)
  const decide = useDecideVictorCase(caseId ?? '')
  const recheck = useRecheckVictorCase(caseId ?? '')
  const writeoff = useWriteoffVictorCase(caseId ?? '')
  const submitToCh = useSubmitVictorCaseToCh(caseId ?? '')
  const { data: handoffs = [] } = useVictorHandoffs(caseId)
  const routeCase = useRouteVictorCase(caseId ?? '')

  const [rejectReason, setRejectReason] = useState('')
  const [showReject, setShowReject] = useState(false)
  const [writeoffReason, setWriteoffReason] = useState('')
  const [showWriteoff, setShowWriteoff] = useState(false)
  const [editMode, setEditMode] = useState(false)
  const [editedLetter, setEditedLetter] = useState('')
  const [copied, setCopied] = useState(false)

  const role = localStorage.getItem('victor_dev_role') || 'denial_specialist'

  if (isLoading) return <div className="p-8 text-muted">Loading case…</div>
  if (isError || !c) {
    return (
      <div className="p-8 text-muted">
        Case not found.{' '}
        <Link className="text-primary" to="/victor">
          Back to Victor
        </Link>
      </div>
    )
  }

  const currentRank = stateRank(c.state)
  const isAtReviewGate = c.state === 'pending_human_review'
  const isSubmitted = c.state === 'submitted'
  const isTerminal = TERMINAL_STATES.has(c.state)
  const isBad = BAD_STATES.has(c.state)

  const hasUnverifiedCitation = c.citations.some((ci) => ci.verified === false)

  function stepStatus(key: string): 'done' | 'bad' | 'current' | 'pending' {
    const rank = stateRank(key)
    if (key === 'pending_human_review' && isAtReviewGate) return 'current'
    if (rank < currentRank) return isBad && rank === currentRank - 1 ? 'bad' : 'done'
    if (rank === currentRank) return isBad ? 'bad' : 'done'
    return 'pending'
  }

  return (
    <div className="space-y-5">
      <Link
        to="/victor"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
      >
        <ChevronLeft className="h-4 w-4" /> Back to Victor
      </Link>

      {/* Header band */}
      <div className="glass rounded-2xl p-5 flex flex-wrap justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <Gavel className="h-6 w-6" style={{ color: 'var(--victor,#c0392b)' }} />
            <h1 className="text-[22px] font-semibold font-mono">{c.case_id}</h1>
            <span className="rounded-full bg-muted-surface text-muted px-2.5 py-0.5 text-xs capitalize">
              {STATE_LABEL[c.state] ?? c.state.replace(/_/g, ' ')}
            </span>
          </div>
          <div className="mt-2 text-sm text-muted flex flex-wrap gap-4">
            {c.category && (
              <span className="capitalize">{c.category.replace(/_/g, ' ')}</span>
            )}
            {c.payer && <span>{c.payer}</span>}
            {c.ari_case_ref && (
              <span>
                Ari ref:{' '}
                <span className="font-mono text-xs">{c.ari_case_ref}</span>
              </span>
            )}
          </div>
        </div>
        <div className="text-right min-w-40">
          <div className="text-[11px] uppercase tracking-wide text-muted">Billed / Paid</div>
          <div className="font-display text-xl font-extrabold mt-1">
            {fmtDollars((c as { amount_cents?: number | null }).amount_cents ?? c.billed_cents)}
          </div>
          {c.paid_cents != null && (
            <div className="text-xs text-muted">{fmtDollars(c.paid_cents)} paid</div>
          )}
          {c.confidence != null && (
            <div className="mt-1 text-xs text-muted">
              Appeal confidence:{' '}
              <span
                className={
                  c.confidence >= 0.7
                    ? 'text-success font-semibold'
                    : c.confidence >= 0.4
                    ? 'text-warning font-semibold'
                    : 'text-danger font-semibold'
                }
              >
                {Math.round(c.confidence * 100)}%
              </span>
            </div>
          )}
          {fmtPOverturn(c.poverturn_score) && (
            <div className="mt-1 text-xs rounded-full bg-primary/10 text-primary px-2 py-0.5 inline-block font-semibold">
              {fmtPOverturn(c.poverturn_score)}
            </div>
          )}
        </div>
      </div>

      {/* Pipeline stepper */}
      <div className="glass rounded-2xl p-4 flex gap-2 overflow-x-auto">
        {PIPELINE_STEPS.map(([key, label], i) => {
          const status = stepStatus(key)
          return (
            <div key={key} className="flex-1 min-w-20 flex flex-col items-center gap-1">
              <div
                className={`h-8 w-8 rounded-full grid place-items-center border-2 ${
                  status === 'bad'
                    ? 'bg-danger text-white border-danger'
                    : status === 'done'
                    ? 'bg-success text-white border-success'
                    : status === 'current'
                    ? 'bg-card text-primary border-primary'
                    : 'bg-card text-muted border-border'
                }`}
              >
                {status === 'bad' ? (
                  <X className="h-4 w-4" />
                ) : status === 'done' ? (
                  <Check className="h-4 w-4" />
                ) : (
                  i + 1
                )}
              </div>
              <span className="text-[11px] text-center text-muted">{label}</span>
            </div>
          )
        })}
      </div>

      {/* Two-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-5 items-start">
        <div className="space-y-3">

          {/* Intake / classification */}
          <Stage n="1" title="Intake & Classification">
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
              <dt className="text-muted">Category</dt>
              <dd className="capitalize">{c.category?.replace(/_/g, ' ') ?? '—'}</dd>
              <dt className="text-muted">Denial reason</dt>
              <dd>{c.denial_reason ?? '—'}</dd>
              <dt className="text-muted">Root cause</dt>
              <dd>
                {typeof c.root_cause === 'object' && c.root_cause !== null
                  ? (c.root_cause as { finding?: string }).finding ?? '—'
                  : (c.root_cause as string | null | undefined) ?? '—'}
              </dd>
              <dt className="text-muted">Mode</dt>
              <dd className="capitalize">{c.mode ?? 'copilot'}</dd>
            </dl>
          </Stage>

          {/* Root cause hypotheses */}
          {c.hypotheses && c.hypotheses.length > 0 && (
            <Stage
              n="2"
              title="Root cause hypotheses"
              badge={
                <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-semibold">
                  {c.hypotheses.length} candidate{c.hypotheses.length !== 1 ? 's' : ''}
                </span>
              }
              open
            >
              <div className="space-y-2">
                {/* Context sources banner */}
                {(c.eva_context || c.clara_context || c.ari_context) && (
                  <div className="flex flex-wrap gap-2 mb-3">
                    {c.eva_context && (
                      <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs text-emerald-700">
                        <span className="font-semibold">Eva</span>
                        <span>
                          {(c.eva_context as { coverage_status?: string }).coverage_status ?? 'coverage checked'}
                          {(c.eva_context as { network_status?: string }).network_status
                            ? ` · ${(c.eva_context as { network_status?: string }).network_status}`
                            : ''}
                        </span>
                      </div>
                    )}
                    {c.clara_context && (
                      <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs text-amber-700">
                        <span className="font-semibold">Clara</span>
                        <span>
                          {(c.clara_context as { auth_present?: boolean }).auth_present
                            ? 'auth on claim'
                            : 'no auth on claim'}
                          {(c.clara_context as { prior_rejections?: unknown[] }).prior_rejections?.length
                            ? ` · ${(c.clara_context as { prior_rejections: unknown[] }).prior_rejections.length} prior rejection(s)`
                            : ''}
                        </span>
                      </div>
                    )}
                    {c.ari_context && (
                      <div className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs text-indigo-700">
                        <span className="font-semibold">Ari</span>
                        <span>
                          PA {(c.ari_context as { pa_status?: string }).pa_status ?? 'unknown'}
                          {(c.ari_context as { authorization_number?: string }).authorization_number
                            ? ` · auth# ${(c.ari_context as { authorization_number: string }).authorization_number}`
                            : ''}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {(c.hypotheses as Hypothesis[]).map((h, i) => (
                  <HypothesisCard key={h.type} h={h} rank={i} />
                ))}
              </div>
            </Stage>
          )}

          {/* Evidence panel */}
          {c.evidence.length > 0 && (
            <Stage n="3" title="Clinical evidence" open>
              <div className="space-y-2">
                {(c.evidence as Array<{ title?: string; type?: string; text?: string; source?: string }>)
                  .map((ev, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-border bg-white/40 p-3 text-sm"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <FileText className="h-3.5 w-3.5 text-muted flex-none" />
                        <span className="font-medium">{ev.title ?? `Evidence ${i + 1}`}</span>
                        {ev.type && (
                          <span className="rounded-full bg-muted-surface text-muted px-1.5 py-0 text-[11px]">
                            {ev.type}
                          </span>
                        )}
                      </div>
                      {ev.text && (
                        <p className="text-xs text-muted line-clamp-3">{ev.text}</p>
                      )}
                      {ev.source && (
                        <div className="text-[11px] text-muted mt-1">{ev.source}</div>
                      )}
                    </div>
                  ))}
              </div>
            </Stage>
          )}

          {/* Appeal draft — always visible at review gate */}
          {(isAtReviewGate || c.draft || c.appeal_letter) && (
            <Stage n="4" title="Appeal draft" open>
              {hasUnverifiedCitation && (
                <div className="rounded-lg bg-warning-surface text-warning px-3 py-2 text-xs mb-3 flex gap-2">
                  <AlertTriangle className="h-4 w-4 flex-none" />
                  One or more citations are unverified — approve-as-is is blocked until all
                  citations are resolved.
                </div>
              )}

              {/* No draft generated — needs_more_info or documentation gap */}
              {!c.draft && !c.appeal_letter && !editMode && (
                <div className="rounded-lg border border-dashed border-warning/50 bg-warning-surface/30 p-4 space-y-2 mb-3">
                  <div className="flex items-center gap-2 text-warning text-sm font-medium">
                    <AlertTriangle className="h-4 w-4 flex-none" />
                    No appeal draft generated
                  </div>
                  <p className="text-xs text-muted">
                    {c.needs_more_info_reason ?? 'Clinical documentation was not found in the EHR — the appeal could not be drafted automatically.'}
                  </p>
                  <p className="text-xs text-muted">
                    Request documentation from Cody (see Peer verification below), or write the appeal letter manually.
                  </p>
                  <button
                    onClick={() => { setEditedLetter(''); setEditMode(true) }}
                    className="inline-flex items-center gap-1.5 h-7 px-3 text-xs rounded-md bg-primary text-primary-foreground"
                  >
                    <Pencil className="h-3 w-3" /> Write appeal manually
                  </button>
                </div>
              )}

              {/* Letter body — view or edit */}
              <div className="relative">
                {!editMode ? (
                  (c.draft || c.appeal_letter) ? (
                  <>
                    <div className="rounded-lg border border-border bg-white/40 p-3 text-sm font-mono text-xs leading-relaxed whitespace-pre-wrap max-h-72 overflow-y-auto">
                      {c.draft?.content ?? c.appeal_letter}
                    </div>
                    {isAtReviewGate && (
                      <div className="mt-2 flex gap-2">
                        <button
                          onClick={() => {
                            setEditedLetter(c.draft?.content ?? c.appeal_letter ?? '')
                            setEditMode(true)
                          }}
                          className="inline-flex items-center gap-1.5 h-7 px-3 text-xs rounded-md border border-border text-muted hover:text-foreground"
                        >
                          <Pencil className="h-3 w-3" /> Edit letter
                        </button>
                        <button
                          onClick={async () => {
                            await navigator.clipboard.writeText(
                              c.draft?.content ?? c.appeal_letter ?? ''
                            )
                            setCopied(true)
                            setTimeout(() => setCopied(false), 2000)
                          }}
                          className="inline-flex items-center gap-1.5 h-7 px-3 text-xs rounded-md border border-border text-muted hover:text-foreground"
                        >
                          <Copy className="h-3 w-3" />
                          {copied ? 'Copied!' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </>
                  ) : null
                ) : (
                  <div className="space-y-2">
                    <textarea
                      value={editedLetter}
                      onChange={(e) => setEditedLetter(e.target.value)}
                      rows={14}
                      placeholder="Write the appeal letter here. Reference the root cause, clinical evidence, and payer policy criteria."
                      className="w-full rounded-lg border border-primary/50 px-3 py-2 text-xs font-mono leading-relaxed resize-y focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <div className="flex items-center gap-2 text-xs text-muted">
                      <Pencil className="h-3 w-3" />
                      Editing — changes will be saved when you click "Edit &amp; Approve".
                      <button
                        onClick={() => setEditMode(false)}
                        className="ml-auto text-muted underline-offset-2 hover:underline"
                      >
                        Discard edits
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Coding issues (when present — usually a correction path) */}
              {c.coding_issues && c.coding_issues.length > 0 && (
                <div className="mt-3">
                  <div className="text-[11px] uppercase tracking-wide text-muted mb-2">Coding issues identified</div>
                  <div className="space-y-1.5">
                    {c.coding_issues.map((issue, i) => (
                      <div key={i} className="rounded-lg border border-warning/40 bg-warning-surface px-3 py-2 text-xs">
                        <span className="font-mono font-semibold">{issue.code_system} {issue.code}</span>
                        {issue.issue && <span className="text-muted ml-2">— {issue.issue}</span>}
                        {issue.suggested_fix && (
                          <div className="mt-0.5 text-muted">Fix: {issue.suggested_fix}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Citations */}
              {c.citations.length > 0 && (
                <div className="mt-3">
                  <div className="text-[11px] uppercase tracking-wide text-muted mb-2">
                    Citations ({c.citations.filter(ci => ci.verified === false).length} unverified)
                  </div>
                  <div className="space-y-1.5">
                    {c.citations.map((ci, i) => (
                      <div
                        key={i}
                        className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                          ci.verified === false
                            ? 'border-warning/40 bg-warning-surface'
                            : 'border-border bg-white/30'
                        }`}
                      >
                        {ci.verified === false ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-warning flex-none mt-0.5" />
                        ) : ci.verified ? (
                          <Check className="h-3.5 w-3.5 text-success flex-none mt-0.5" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5 text-muted flex-none mt-0.5" />
                        )}
                        <div>
                          <div className="font-mono font-semibold">{ci.ref}</div>
                          {ci.criterion && <div className="text-muted mt-0.5">{ci.criterion}</div>}
                          {ci.quote && (
                            <div className="mt-1 italic text-muted border-l-2 border-border pl-2">
                              "{ci.quote}"
                            </div>
                          )}
                          {ci.source && (
                            <div className="text-muted opacity-70 mt-0.5">§ {ci.source}</div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Stage>
          )}

          {/* Peer verification — cross-agent routing panel */}
          {isAtReviewGate && (
            <Stage
              n="5"
              title="Peer verification"
              badge={
                handoffs.length > 0 ? (
                  <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium">
                    {handoffs.length} routed
                  </span>
                ) : (
                  <span className="rounded-full bg-muted-surface text-muted px-2 py-0.5 text-[11px]">
                    no handoffs yet
                  </span>
                )
              }
              open
            >
              <div className="space-y-2 text-xs">
                <p className="text-muted">
                  Route this case to a peer agent for human review. Each agent's reviewer will see it in their dashboard queue.
                </p>

                <div className="grid grid-cols-1 gap-2 mt-2">
                  {/* Ari — Prior Auth */}
                  {(() => {
                    const h: VictorHandoff | undefined = handoffs.find((x) => x.to_agent === 'ari')
                    return (
                      <div className="flex items-center justify-between rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-indigo-700 whitespace-nowrap">Ari · Prior Auth</span>
                          {c.ari_context ? (
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium flex-none ${
                              (c.ari_context as { pa_status?: string }).pa_status === 'approved'
                                ? 'bg-success-surface text-success'
                                : (c.ari_context as { pa_status?: string }).pa_status === 'denied'
                                ? 'bg-danger-surface text-danger'
                                : 'bg-warning-surface text-warning'
                            }`}>
                              PA {(c.ari_context as { pa_status?: string }).pa_status ?? 'unknown'}
                              {(c.ari_context as { authorization_number?: string }).authorization_number
                                ? ` · auth# ${(c.ari_context as { authorization_number: string }).authorization_number}`
                                : ''}
                            </span>
                          ) : (
                            <span className="text-muted truncate">PA status unknown</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-none">
                          {h ? (
                            <>
                              <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium">
                                Routed · {h.status}
                              </span>
                              <Link to="/ari" className="inline-flex items-center gap-1 h-6 px-2 text-[11px] rounded border border-indigo-300 text-indigo-700 hover:bg-indigo-100">
                                <ExternalLink className="h-3 w-3" /> Open
                              </Link>
                            </>
                          ) : (
                            <button
                              disabled={routeCase.isPending}
                              onClick={() => routeCase.mutate({ toAgent: 'ari', reason: 'PA denial — route back to Ari for re-authorization' })}
                              className="inline-flex items-center gap-1 h-6 px-2 text-[11px] rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                            >
                              Route for re-auth
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })()}

                  {/* Cody — Coding review */}
                  {(() => {
                    const h: VictorHandoff | undefined = handoffs.find((x) => x.to_agent === 'cody')
                    return (
                      <div className="flex items-center justify-between rounded-lg border border-violet-200 bg-violet-50/60 px-3 py-2 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-violet-700 whitespace-nowrap">Cody · Coding</span>
                          {c.coding_issues && c.coding_issues.length > 0 ? (
                            <span className="rounded-full bg-danger-surface text-danger px-2 py-0.5 text-[11px] font-medium flex-none">
                              {c.coding_issues.length} issue{c.coding_issues.length !== 1 ? 's' : ''} flagged
                            </span>
                          ) : (
                            <span className="text-muted">No coding issues on record</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-none">
                          {h ? (
                            <>
                              <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium">
                                Routed · {h.status}
                              </span>
                              <Link to="/cody" className="inline-flex items-center gap-1 h-6 px-2 text-[11px] rounded border border-violet-300 text-violet-700 hover:bg-violet-100">
                                <ExternalLink className="h-3 w-3" /> Open
                              </Link>
                            </>
                          ) : (
                            <button
                              disabled={routeCase.isPending}
                              onClick={() => routeCase.mutate({ toAgent: 'cody', reason: 'Coding denial — route to Cody for coding review' })}
                              className="inline-flex items-center gap-1 h-6 px-2 text-[11px] rounded bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-50"
                            >
                              Route for coding review
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })()}

                  {/* Eva — Eligibility */}
                  {(() => {
                    const h: VictorHandoff | undefined = handoffs.find((x) => x.to_agent === 'eva')
                    return (
                      <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-emerald-700 whitespace-nowrap">Eva · Eligibility</span>
                          {c.eva_context ? (
                            <span className="rounded-full bg-success-surface text-success px-2 py-0.5 text-[11px] font-medium flex-none">
                              {(c.eva_context as { coverage_status?: string }).coverage_status ?? 'coverage checked'}
                            </span>
                          ) : (
                            <span className="text-muted">Not yet verified</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 flex-none">
                          {h ? (
                            <>
                              <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-medium">
                                Routed · {h.status}
                              </span>
                              <Link to="/eva" className="inline-flex items-center gap-1 h-6 px-2 text-[11px] rounded border border-emerald-300 text-emerald-700 hover:bg-emerald-100">
                                <ExternalLink className="h-3 w-3" /> Open
                              </Link>
                            </>
                          ) : (
                            <button
                              disabled={routeCase.isPending}
                              onClick={() => routeCase.mutate({ toAgent: 'eva', reason: 'Verify patient eligibility and insurance coverage' })}
                              className="inline-flex items-center gap-1 h-6 px-2 text-[11px] rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              Verify eligibility
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })()}
                </div>

                {c.ari_case_ref && (
                  <div className="mt-1 text-[11px] text-muted font-mono">
                    Ari case ref: {c.ari_case_ref}
                  </div>
                )}
              </div>
            </Stage>
          )}

          {/* Human review gate */}
          <Stage
            n={<ShieldCheck className="h-3.5 w-3.5" />}
            title="Human review gate"
            badge={
              isAtReviewGate ? (
                <span className="rounded-full bg-warning-surface text-warning px-2 py-0.5 text-xs">
                  awaiting you
                </span>
              ) : undefined
            }
            open={isAtReviewGate}
          >
            {isAtReviewGate ? (
              <div className="space-y-3">
                <div className="rounded-lg bg-info-surface text-info px-3 py-2 text-sm">
                  {c.draft || c.appeal_letter
                    ? 'Review the appeal draft and citations above, then approve or reject.'
                    : 'No draft was generated — write the appeal letter in the Appeal draft section above, then approve.'}
                  {hasUnverifiedCitation && (
                    <div className="mt-1 text-xs font-semibold">
                      Approve-as-is is disabled — unverified citations must be resolved first.
                    </div>
                  )}
                </div>

                {!showReject ? (
                  <div className="flex flex-wrap gap-2">
                    {/* Approve as-is — only meaningful when there's a draft */}
                    {(c.draft || c.appeal_letter) && (
                      <button
                        disabled={decide.isPending || hasUnverifiedCitation}
                        onClick={() => decide.mutate({ decision: 'approve' })}
                        className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-success text-white disabled:opacity-40"
                      >
                        <Check className="h-4 w-4" /> Approve as-is
                      </button>
                    )}
                    {editMode ? (
                      <button
                        disabled={decide.isPending || !editedLetter.trim()}
                        onClick={() =>
                          decide.mutate({
                            decision: 'edit_approve',
                            edits: { content: editedLetter },
                          })
                        }
                        className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-primary text-primary-foreground disabled:opacity-40"
                      >
                        <Pencil className="h-4 w-4" />
                        {c.draft || c.appeal_letter ? 'Edit & Approve' : 'Submit appeal letter'}
                      </button>
                    ) : (
                      <button
                        disabled={decide.isPending}
                        onClick={() => {
                          setEditedLetter(c.draft?.content ?? c.appeal_letter ?? '')
                          setEditMode(true)
                        }}
                        className="inline-flex items-center gap-2 h-9 px-4 rounded-md border border-primary text-primary disabled:opacity-40"
                      >
                        <Pencil className="h-4 w-4" />
                        {c.draft || c.appeal_letter ? 'Edit & Approve' : 'Write & Approve'}
                      </button>
                    )}
                    <button
                      disabled={decide.isPending}
                      onClick={() => setShowReject(true)}
                      className="inline-flex items-center gap-2 h-9 px-4 rounded-md border border-danger text-danger disabled:opacity-40"
                    >
                      <X className="h-4 w-4" /> Reject
                    </button>
                    {role === 'clinical_reviewer' && (
                      <button
                        disabled={decide.isPending || hasUnverifiedCitation}
                        onClick={() =>
                          decide.mutate({
                            decision: editMode ? 'edit_approve' : 'approve',
                            ...(editMode && editedLetter.trim()
                              ? { edits: { content: editedLetter } }
                              : {}),
                            clinical_signoff_by: localStorage.getItem('victor_dev_user') ?? 'reviewer',
                          })
                        }
                        className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-info text-white disabled:opacity-40"
                      >
                        <ShieldCheck className="h-4 w-4" /> Approve with clinical sign-off
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <textarea
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Reason for rejection (required)"
                      rows={3}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <div className="flex gap-2">
                      <button
                        disabled={decide.isPending || !rejectReason.trim()}
                        onClick={() => {
                          decide.mutate({ decision: 'reject', reason: rejectReason })
                          setShowReject(false)
                          setRejectReason('')
                        }}
                        className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-danger text-white disabled:opacity-40"
                      >
                        Confirm reject
                      </button>
                      <button
                        onClick={() => {
                          setShowReject(false)
                          setRejectReason('')
                        }}
                        className="h-9 px-4 rounded-md border border-border text-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {decide.isPending && (
                  <div className="text-xs text-muted">Submitting decision…</div>
                )}
                {decide.isError && (
                  <div className="rounded-lg bg-danger-surface text-danger px-3 py-2 text-xs">
                    {(decide.error as { message?: string })?.message ?? 'Decision failed'}
                  </div>
                )}
              </div>
            ) : isTerminal ? (
              <div
                className={`rounded-lg px-3 py-2 text-sm ${
                  isBad
                    ? 'bg-danger-surface text-danger'
                    : 'bg-success-surface text-success'
                }`}
              >
                {STATE_LABEL[c.state] ?? c.state.replace(/_/g, ' ')}
                {c.review && typeof c.review === 'object' && 'reason' in c.review && (
                  <div className="text-xs mt-1 opacity-80">{String(c.review.reason)}</div>
                )}
              </div>
            ) : (
              <div className="text-muted">Pending upstream stages.</div>
            )}
          </Stage>

          {/* Payer follow-up (post-submit) */}
          {(isSubmitted || c.state === 'resolved_paid' || c.state === 'resolved_denied_again') && (
            <Stage n="5" title="Payer follow-up" open>
              <div className="flex items-center gap-3 flex-wrap">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    c.state === 'resolved_paid'
                      ? 'bg-success-surface text-success'
                      : c.state === 'resolved_denied_again'
                      ? 'bg-danger-surface text-danger'
                      : 'bg-muted-surface text-muted'
                  }`}
                >
                  {STATE_LABEL[c.state] ?? c.state.replace(/_/g, ' ')}
                </span>
                {isSubmitted && (
                  <>
                    <button
                      disabled={recheck.isPending}
                      onClick={() => recheck.mutate()}
                      className="inline-flex items-center gap-2 h-8 px-3 text-sm rounded-md bg-primary text-primary-foreground disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${recheck.isPending ? 'animate-spin' : ''}`}
                      />
                      Check payer status
                    </button>
                    <button
                      disabled={submitToCh.isPending || submitToCh.isSuccess}
                      onClick={() => submitToCh.mutate()}
                      className="inline-flex items-center gap-2 h-8 px-3 text-sm rounded-md border border-primary text-primary disabled:opacity-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {submitToCh.isPending
                        ? 'Submitting…'
                        : submitToCh.isSuccess
                        ? 'Submitted to CH'
                        : 'Submit to CH'}
                    </button>
                    {submitToCh.isSuccess && (submitToCh.data as { submission_ref?: string })?.submission_ref && (
                      <span className="text-xs text-muted font-mono">
                        ref: {(submitToCh.data as { submission_ref: string }).submission_ref}
                      </span>
                    )}
                    {submitToCh.isError && (
                      <span className="text-xs text-danger">
                        {(submitToCh.error as { message?: string })?.message ?? 'Submit failed'}
                      </span>
                    )}
                  </>
                )}
              </div>
            </Stage>
          )}

          {/* Write-off (leadership only) */}
          {role === 'revenue_cycle_leadership' && !isTerminal && (
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="text-sm font-semibold mb-2">Write off case</div>
              {!showWriteoff ? (
                <button
                  onClick={() => setShowWriteoff(true)}
                  className="h-8 px-3 rounded-md border border-border text-muted text-xs"
                >
                  Write off…
                </button>
              ) : (
                <div className="space-y-2">
                  <input
                    value={writeoffReason}
                    onChange={(e) => setWriteoffReason(e.target.value)}
                    placeholder="Write-off reason (required)"
                    className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <div className="flex gap-2">
                    <button
                      disabled={writeoff.isPending || !writeoffReason.trim()}
                      onClick={() => {
                        writeoff.mutate(writeoffReason)
                        setShowWriteoff(false)
                        setWriteoffReason('')
                      }}
                      className="inline-flex items-center gap-2 h-8 px-3 text-sm rounded-md bg-warning text-white disabled:opacity-40"
                    >
                      Confirm write-off
                    </button>
                    <button
                      onClick={() => { setShowWriteoff(false); setWriteoffReason('') }}
                      className="h-8 px-3 rounded-md border border-border text-muted text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Audit trail rail */}
        <div className="glass rounded-2xl p-5">
          <h3 className="font-display font-semibold text-sm mb-3">Audit trail</h3>
          <div className="space-y-0">
            {(auditEntries ?? c.audit_trail ?? []).length === 0 && (
              <div className="text-muted text-sm">No events yet.</div>
            )}
            {((auditEntries ?? c.audit_trail ?? []) as Array<{
              timestamp?: string
              agent?: string
              event?: string
              payload?: unknown
            }>)
              .slice()
              .reverse()
              .map((e, i) => (
                <div
                  key={i}
                  className="flex gap-2.5 py-2.5 border-t border-border first:border-0"
                >
                  <span className="h-2 w-2 rounded-full bg-primary mt-1.5 flex-none" />
                  <div className="min-w-0">
                    <div className="font-mono text-[11px] text-muted">{e.timestamp ?? ''}</div>
                    <div className="text-xs">
                      <b>{e.event}</b>
                      {e.agent && <> · {e.agent}</>}
                    </div>
                    {e.payload != null && (
                      <div className="font-mono text-[11px] text-muted truncate">
                        {typeof e.payload === 'string'
                          ? e.payload
                          : JSON.stringify(e.payload)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      </div>
    </div>
  )
}
