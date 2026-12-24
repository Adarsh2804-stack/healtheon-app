import { ChevronLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '../components/common/ErrorState'
import { useRemyClaim } from '../hooks/useRemy'
import { Pager, usePaged } from '../components/common/Pager'

function DataRow({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === null || value === undefined) return null
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border last:border-0">
      <span className="text-xs text-muted shrink-0">{label}</span>
      <span className="text-sm text-foreground text-right">{value}</span>
    </div>
  )
}

function MoneyCell({ label, value }: { label: string; value?: string | number | null }) {
  if (value === null || value === undefined) return null
  return (
    <div className="text-center">
      <div className="text-[11px] text-muted uppercase tracking-wide">{label}</div>
      <div className="font-display text-lg font-bold">{String(value)}</div>
    </div>
  )
}

const SKIP_ADJUDICATION_KEYS = new Set([
  'billed_amount', 'charged_amount', 'allowed_amount', 'paid_amount',
  'payer_paid_amount', 'patient_responsibility', 'patient_resp',
  'service_lines', 'adjustments',
])

function ServiceLinesTable({ lines }: { lines: Array<Record<string, unknown>> }) {
  const { pageItems, pagerProps } = usePaged(lines)
  if (!lines.length) return null
  return (
    <div className="mt-3">
      <div className="text-xs text-muted uppercase tracking-wide mb-1">Service lines</div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border text-muted">
              <th className="text-left py-1 pr-3 font-medium">Procedure</th>
              <th className="text-right py-1 pr-3 font-medium">Billed</th>
              <th className="text-right py-1 pr-3 font-medium">Allowed</th>
              <th className="text-right py-1 font-medium">Paid</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((line, i) => (
              <tr key={i} className="border-b border-border/50">
                <td className="py-1 pr-3 font-mono">{String(line.procedure_code ?? line.service_line_id ?? i + 1)}</td>
                <td className="py-1 pr-3 text-right tabular-nums">{line.billed_amount != null ? `$${line.billed_amount}` : '—'}</td>
                <td className="py-1 pr-3 text-right tabular-nums">{line.allowed_amount != null ? `$${line.allowed_amount}` : '—'}</td>
                <td className="py-1 text-right tabular-nums">{line.paid_amount != null ? `$${line.paid_amount}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager {...pagerProps} noun="lines" />
    </div>
  )
}

function AdjudicationTable({ data, title }: { data: Record<string, unknown> | null | undefined; title: string }) {
  if (!data || Object.keys(data).length === 0) return null

  const money = (v: unknown) => typeof v === 'string' || typeof v === 'number' ? `$${v}` : null
  const billed = money(data.billed_amount ?? data.charged_amount)
  const allowed = money(data.allowed_amount)
  const paid = money(data.paid_amount ?? data.payer_paid_amount)
  const patientResp = money(data.patient_responsibility ?? data.patient_resp)
  const hasFinancials = billed || allowed || paid || patientResp
  const serviceLines = Array.isArray(data.service_lines) ? data.service_lines as Array<Record<string, unknown>> : []

  return (
    <div className="space-y-3">
      <div className="font-display font-semibold text-sm">{title}</div>
      {hasFinancials && (
        <div className="flex gap-6 flex-wrap">
          {billed && <MoneyCell label="Billed" value={String(billed)} />}
          {allowed && <MoneyCell label="Allowed" value={String(allowed)} />}
          {paid && <MoneyCell label="Paid" value={String(paid)} />}
          {patientResp && <MoneyCell label="Patient resp" value={String(patientResp)} />}
        </div>
      )}
      {Object.entries(data)
        .filter(([k, v]) => !SKIP_ADJUDICATION_KEYS.has(k) && !Array.isArray(v) && typeof v !== 'object')
        .map(([k, v]) => (
          <DataRow key={k} label={k.replaceAll('_', ' ')} value={String(v ?? '')} />
        ))
      }
      {serviceLines.length > 0 && <ServiceLinesTable lines={serviceLines} />}
    </div>
  )
}

export default function RemyClaimDetail() {
  const { claimCaseId } = useParams<{ claimCaseId: string }>()
  const { data: claim, isLoading, isError, error, refetch } = useRemyClaim(claimCaseId)

  if (isLoading) return <div className="p-8 text-muted">Loading claim detail...</div>
  if (isError || !claim) return <ErrorState message={error instanceof Error ? error.message : 'Claim detail not found.'} onRetry={() => void refetch()} />

  const payerIcn = (claim.payer_adjudication as Record<string, unknown> | undefined)?.payer_control_number as string | undefined
  const displayName = claim.display_label || (
    claim.patient_display_name
      ? `${claim.patient_display_name}${claim.patient_mrn || claim.source_patient_id ? ` · MRN ${claim.patient_mrn || claim.source_patient_id}` : ''}`
      : claim.match_status === 'UNMATCHED' && payerIcn
        ? `Unmatched ERA · ${payerIcn}`
        : claim.claim_case_id
  )
  const hasPatient = !!claim.patient_display_name
  const matchColor = claim.match_status === 'MATCHED' ? 'text-emerald-600' : claim.match_status === 'UNMATCHED' ? 'text-red-600' : 'text-foreground'
  const payerAdj = claim.payer_adjudication as Record<string, unknown> | undefined
  const payerDenied = !!payerAdj && (
    payerAdj.claim_status_code === '4'
    || payerAdj.claim_status_code === 4
    || (
      Number(payerAdj.claim_payment_amount ?? 0) === 0
      && Array.isArray(payerAdj.service_lines)
      && (payerAdj.service_lines as Array<Record<string, unknown>>).some(
        (line) => (line.adjustments as Array<Record<string, unknown>> | undefined)?.some((adj) => adj.carc === '16'),
      )
    )
  )
  const ctx = claim.claim_context
  const elig = claim.eligibility_context

  return (
    <div className="space-y-5">
      <Link to={`/remy/remittances/${claim.batch_id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Back to batch
      </Link>

      {/* Header */}
      <div className="glass rounded-2xl p-5">
        <h1 className="text-[22px] font-semibold">{displayName}</h1>
        <div className="mt-2 flex flex-wrap gap-4 text-sm text-muted">
          <span className={matchColor}>Match: {claim.match_status}</span>
          {payerDenied && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Payer Denied</span>
          )}
          {claim.payer_display_name && <span>{claim.payer_display_name}</span>}
          {ctx?.claim_type && (
            <span className="rounded-md border border-border px-2 py-0.5 text-xs uppercase tracking-wide">
              {ctx.claim_type}
            </span>
          )}
          {claim.claim_id && <span>Claim {claim.claim_id}</span>}
        </div>
        {hasPatient && (
          <div className="mt-1 text-xs text-muted/60 font-mono">{claim.claim_case_id}</div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-card p-4 space-y-1">
          <div className="font-display font-semibold text-sm mb-2">Claim context</div>
          <DataRow label="Clara claim" value={ctx?.cosmo_claim_id} />
          <DataRow label="Clearing House claim" value={ctx?.clearinghouse_claim_id} />
          <DataRow label="Submission" value={ctx?.submission_state} />
          <DataRow label="Billed" value={ctx?.billed_amount ? `$${ctx.billed_amount}` : null} />
          <DataRow label="Service lines" value={ctx?.service_line_count || (payerAdj?.service_lines as unknown[] | undefined)?.length || null} />
          <DataRow label="Payer ICN" value={ctx?.payer_icn} />
          <DataRow label="X12 control" value={ctx?.x12_control_number} />
          {ctx?.cosmo_deep_link && (
            <Link to={ctx.cosmo_deep_link} className="inline-block mt-2 text-sm text-primary hover:underline">
              Open in Clara
            </Link>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4 space-y-1">
          <div className="font-display font-semibold text-sm mb-2">Eligibility context</div>
          <DataRow label="Coverage" value={elig?.coverage_status} />
          <DataRow label="Plan" value={elig?.plan_name} />
          <DataRow label="Network" value={elig?.network_status} />
          <DataRow label="Copay" value={elig?.copay != null ? `$${elig.copay}` : null} />
          <DataRow label="Deductible remaining" value={elig?.deductible_remaining != null ? `$${elig.deductible_remaining}` : null} />
          <DataRow label="Coinsurance" value={elig?.coinsurance != null ? `${elig.coinsurance}%` : null} />
          <DataRow label="OOP remaining" value={elig?.oop_remaining != null ? `$${elig.oop_remaining}` : null} />
          <DataRow label="PA required" value={elig?.pa_required == null ? null : elig.pa_required ? 'Yes' : 'No'} />
          <DataRow label="Verified" value={elig?.updated_at} />
          <DataRow label="Eva comparison" value={elig?.eva_comparison_status} />
          {(elig?.stale_warning?.length ?? 0) > 0 && (
            <div className="mt-2 text-xs text-amber-700">{elig?.stale_warning?.join(', ')}</div>
          )}
          {elig?.eva_deep_link && (
            <Link to={elig.eva_deep_link} className="inline-block mt-2 text-sm text-primary hover:underline">
              Open in Eva
            </Link>
          )}
          {!elig?.eva_appointment_id && (
            <div className="text-sm text-muted mt-2">No Eva snapshot persisted on this claim case.</div>
          )}
        </section>

        {(claim.match_evidence?.length || claim.line_match_evidence?.length) ? (
          <section className="rounded-xl border border-border bg-card p-4 lg:col-span-2">
            <div className="font-display font-semibold text-sm mb-2">RA-3 match evidence</div>
            {(claim.match_evidence || []).map((m, i) => (
              <DataRow key={`m-${i}`} label={String(m.method ?? 'method')} value={JSON.stringify(m.details ?? m)} />
            ))}
            {(claim.line_match_evidence || []).map((m, i) => (
              <DataRow key={`l-${i}`} label={`Line ${String(m.era_line_id ?? i)}`} value={`${m.confidence ?? ''} · ${m.method ?? m.clara_service_line_id ?? ''}`} />
            ))}
          </section>
        ) : null}
      </div>

      {/* Data grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <AdjudicationTable data={claim.submitted_claim} title="Submitted claim" />
          {!claim.submitted_claim && <div className="text-sm text-muted">No submitted claim data.</div>}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <AdjudicationTable data={claim.payer_adjudication} title="Payer adjudication" />
        </section>

        {claim.expected_reimbursement && (
          <section className="rounded-xl border border-border bg-card p-4">
            <AdjudicationTable data={claim.expected_reimbursement} title="Expected reimbursement" />
            {claim.variance && (
              <div className="mt-4">
                <AdjudicationTable data={claim.variance} title="Variance" />
              </div>
            )}
          </section>
        )}

        {claim.interpreted_adjudication && (
          <section className="rounded-xl border border-border bg-card p-4">
            <AdjudicationTable data={claim.interpreted_adjudication} title="Interpreted adjudication" />
          </section>
        )}

        {claim.proposed_entries.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-4">
            <div className="font-display font-semibold text-sm mb-2">Proposed ledger entries</div>
            <div className="space-y-2">
              {claim.proposed_entries.map((entry, i) => (
                <div key={i} className="flex items-center justify-between text-sm border-t border-border pt-2">
                  <span>{String(entry.entry_type ?? entry.type ?? `Entry ${i + 1}`)}</span>
                  <span className="font-medium">{entry.amount ? `$${entry.amount}` : ''}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {(claim.route_recommendations.length > 0 || claim.issues.length > 0) && (
          <section className="rounded-xl border border-border bg-card p-4">
            {claim.issues.length > 0 && (
              <div className="mb-3">
                <div className="font-display font-semibold text-sm mb-2">Issues</div>
                {claim.issues.map((issue, i) => (
                  <div key={i} className="text-sm border-t border-border pt-2">
                    <div className="flex items-center gap-2">
                      <span className={`inline-block h-2 w-2 rounded-full ${issue.severity === 'BLOCKING' ? 'bg-red-400' : 'bg-yellow-400'}`} />
                      <span className="font-medium">{issue.code}</span>
                    </div>
                    <div className="text-muted ml-4">{issue.message}</div>
                  </div>
                ))}
              </div>
            )}
            {claim.route_recommendations.length > 0 && (
              <div>
                <div className="font-display font-semibold text-sm mb-2">Route recommendations</div>
                {claim.route_recommendations.map((rec, i) => (
                  <div key={i} className="flex items-center justify-between text-sm border-t border-border pt-2">
                    <span>{String(rec.target ?? rec.route ?? `Route ${i + 1}`)}</span>
                    <span className="text-muted">{String(rec.reason ?? '')}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
