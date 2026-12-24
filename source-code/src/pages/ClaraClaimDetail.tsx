/**
 * Clara claim review — mirrors AriCaseDetail's GO/NO-GO gate pattern but for an
 * 837P professional claim: run CO-1..CO-3 to the human gate, render the built
 * CH claim request fields, then let the reviewer APPROVE (submit to clearinghouse
 * via CO-5) or REJECT (hold, no submission).
 */
import { useParams, useSearchParams } from 'react-router-dom'
import { Check, X, Copy, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useRunClaraClaim, useDecideClaraClaim } from '../hooks/useClara'
import { ClaimFieldCard } from '../components/clara/ClaimFieldCard'
import { ServiceLinesTable } from '../components/clara/ServiceLinesTable'
import { Table, THead, TBody, TR, TH, TD } from '../components/common/Table'
import { Pager, usePaged } from '../components/common/Pager'
import { ErrorState } from '../components/common/ErrorState'
import { Skeleton } from '../components/common/Skeleton'
import { Card, CardHeader, CardContent } from '../components/common/Card'
import { copyText } from '../utils/clipboard'

/** clearinghouse_ref is a loosely-typed record ({claim_id, trace_id} today) — read defensively. */
function refField(ref: unknown, key: string): string | undefined {
  if (ref && typeof ref === 'object' && key in ref) {
    const v = (ref as Record<string, unknown>)[key]
    return typeof v === 'string' ? v : undefined
  }
  return undefined
}

function CopyableId({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void copyText(value)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      className="inline-flex items-start gap-1.5 font-mono text-sm hover:text-primary transition-colors text-left min-w-0"
      title="Copy to clipboard"
    >
      <span className="break-all">{value}</span>
      <Copy className="h-3.5 w-3.5 shrink-0 mt-0.5" />
      {copied && <span className="text-xs text-success shrink-0">Copied</span>}
    </button>
  )
}

/** Institutional (837I) service lines are keyed by revenue code, not a meaningful
 * CPT/HCPCS — ServiceLinesTable's column set (CPT/HCPCS, Dx Ptrs) doesn't fit, so
 * render a lightweight table of its own instead of stretching that component. */
function FacilityLinesTable({ lines }: { lines: { lineNumber: number; procedureCode: string; revenueCode?: string; quantity: number; billedAmount: string }[] }) {
  const { pageItems, pagerProps } = usePaged(lines)
  return (
    <>
    <Table>
      <THead>
        <TR>
          <TH>Line</TH>
          <TH>Revenue Code</TH>
          <TH>HCPCS/CPT</TH>
          <TH>Qty</TH>
          <TH>Billed</TH>
        </TR>
      </THead>
      <TBody>
        {pageItems.map((l) => (
          <TR key={l.lineNumber}>
            <TD>{l.lineNumber}</TD>
            <TD className="font-mono">{l.revenueCode ?? '—'}</TD>
            <TD className="font-mono">{l.procedureCode}</TD>
            <TD>{l.quantity}</TD>
            <TD>${l.billedAmount}</TD>
          </TR>
        ))}
      </TBody>
    </Table>
    <Pager {...pagerProps} noun="lines" />
    </>
  )
}

/** Collapsible raw-X12 text viewer. Wrapped defensively (overflow-x-auto +
 * whitespace-pre-wrap + break-all + max-w-full) — a long unbroken X12 segment
 * string caused a horizontal page-overflow bug elsewhere in this codebase this
 * session; do not repeat it here. */
function RawX12Details({ label, text }: { label: string; text: string }) {
  return (
    <details className="max-w-full">
      <summary className="cursor-pointer text-sm font-medium text-muted hover:text-foreground select-none">
        {label}
      </summary>
      <pre className="mt-2 text-xs font-mono overflow-x-auto max-w-full whitespace-pre-wrap break-all bg-muted-surface rounded-md p-3">
        {text}
      </pre>
    </details>
  )
}

export default function ClaraClaimDetail() {
  const { claimId } = useParams<{ claimId: string }>()
  const [params] = useSearchParams()
  const patientId = params.get('patientId') ?? ''
  const run = useRunClaraClaim(claimId ?? '')
  const decide = useDecideClaraClaim(claimId ?? '')

  useEffect(() => {
    if (claimId && patientId && !run.data && !run.isPending) run.mutate(patientId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claimId, patientId])

  if (run.isPending || run.isIdle) return <Skeleton className="h-40 w-full" />
  if (run.isError) return <ErrorState message={(run.error as Error).message} />

  const review = run.data?.review
  // On a fresh run, the review payload (parked at the gate) carries ch_claim_request.
  // On a refreshed page for an ALREADY-decided claim, /run doesn't re-park — it
  // returns the resolved claim's fields directly on run.data instead (see
  // app/api/routers/clara.py's run_claim: idempotent, never re-invokes the graph).
  const req = review?.ch_claim_request ?? run.data?.ch_claim_request
  // Dual-claim (837I + 837P) fields — present only for patients with a
  // cosmo.charge_sheet_import row (the consolidated flow); undefined otherwise,
  // in which case none of the institutional/X12 UI below renders.
  const institutionalReq = review?.institutional_ch_claim_request ?? run.data?.institutional_ch_claim_request
  const x12i = review?.x12_837i ?? run.data?.x12_837i
  const x12p = review?.x12_837p ?? run.data?.x12_837p
  const decided = decide.data?.decision ?? (run.data?.resolved ? run.data.human_decision : undefined)
  const submissionState = decide.data?.submission_state ?? run.data?.submission_state
  const clearinghouseRef = decide.data?.clearinghouse_ref ?? run.data?.clearinghouse_ref
  const institutionalClearinghouseRef = decide.data?.institutional_clearinghouse_ref ?? run.data?.institutional_clearinghouse_ref
  const institutionalClaimId = refField(institutionalClearinghouseRef, 'claim_id')

  return (
    <div className="p-6 space-y-4">
      <h1 className="text-[22px] font-semibold">Claim {claimId} — 837P Professional</h1>

      {req && (
        <>
          <ClaimFieldCard
            title="Patient / Payer"
            fields={[
              ['Member ID', req.memberId],
              ['Payer ID', req.payerId],
              ['Claim Type', req.claimType],
              ['Place of Service', req.placeOfService],
            ]}
          />
          <ClaimFieldCard title="Provider" fields={[['Billing NPI', req.npi], ['Tax ID', req.taxId]]} />
          <ClaimFieldCard
            title="Claim Totals"
            fields={[
              ['Billed Amount', `$${req.billedAmount}`],
              ['Date of Service', req.dateOfService],
              ['Prior Auth #', req.priorAuthNumber],
            ]}
          />
          <ClaimFieldCard
            title="Diagnoses"
            fields={req.diagnoses.map((d, i): [string, string] => [`Dx ${i + 1}`, `${d.code} (${d.qualifier})`])}
          />
          <ServiceLinesTable lines={req.serviceLines} />
        </>
      )}

      {institutionalReq && (
        <>
          <h2 className="text-sm font-semibold text-muted pt-2">Institutional (837I) — Facility Charges</h2>
          <ClaimFieldCard
            title="Patient / Payer"
            fields={[
              ['Member ID', institutionalReq.memberId],
              ['Payer ID', institutionalReq.payerId],
              ['Claim Type', institutionalReq.claimType],
              ['Place of Service', institutionalReq.placeOfService],
            ]}
          />
          <ClaimFieldCard title="Provider" fields={[['Billing NPI', institutionalReq.npi], ['Tax ID', institutionalReq.taxId]]} />
          <ClaimFieldCard
            title="Claim Totals"
            fields={[
              ['Billed Amount', `$${institutionalReq.billedAmount}`],
              ['Date of Service', institutionalReq.dateOfService],
              ['Prior Auth #', institutionalReq.priorAuthNumber],
            ]}
          />
          <ClaimFieldCard
            title="Diagnoses"
            fields={institutionalReq.diagnoses.map((d, i): [string, string] => [`Dx ${i + 1}`, `${d.code} (${d.qualifier})`])}
          />
          <FacilityLinesTable lines={institutionalReq.serviceLines} />
        </>
      )}

      {(x12i || x12p) && (
        <div className="space-y-2 max-w-full">
          {x12i && <RawX12Details label="View raw 837I X12" text={x12i} />}
          {x12p && <RawX12Details label="View raw 837P X12" text={x12p} />}
        </div>
      )}

      {!decided ? (
        <div className="flex gap-2">
          <button
            disabled={decide.isPending}
            onClick={() => decide.mutate('APPROVE')}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-md bg-success text-white disabled:opacity-50"
          >
            <Check className="h-4 w-4" /> APPROVE — submit to clearinghouse
          </button>
          <button
            disabled={decide.isPending}
            onClick={() => decide.mutate('REJECT')}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-md border border-danger text-danger disabled:opacity-50"
          >
            <X className="h-4 w-4" /> REJECT — hold claim
          </button>
        </div>
      ) : decided === 'REJECT' ? (
        <Card className="max-w-md border-danger">
          <CardContent className="flex items-center gap-3 pt-6">
            <XCircle className="h-5 w-5 text-danger shrink-0" />
            <div>
              <p className="text-sm font-medium text-danger">Rejected</p>
              <p className="text-xs text-muted">Claim held — not submitted to the clearinghouse.</p>
            </div>
          </CardContent>
        </Card>
      ) : submissionState === 'submitted' ? (
        <Card className="max-w-lg border-success">
          <CardHeader className="flex flex-row items-center gap-2 pb-2">
            <CheckCircle2 className="h-5 w-5 text-success shrink-0" />
            <h3 className="text-sm font-semibold text-success">Submitted to clearinghouse</h3>
          </CardHeader>
          <CardContent className="pt-0 space-y-3 text-sm">
            <div>
              <div className="text-xs text-muted mb-0.5">Clearinghouse claim ID</div>
              {refField(clearinghouseRef, 'claim_id')
                ? <CopyableId value={refField(clearinghouseRef, 'claim_id')!} />
                : '—'}
            </div>
            {institutionalClaimId && (
              <div>
                <div className="text-xs text-muted mb-0.5">Institutional clearinghouse claim ID</div>
                <CopyableId value={institutionalClaimId} />
                <p className="text-xs text-muted mt-1">
                  Both claims share the same member ID and date of service — search the Clearing
                  House's claim queue by member to see them together.
                </p>
              </div>
            )}
            <div>
              <div className="text-xs text-muted mb-0.5">Status</div>
              <div className="capitalize">{submissionState}</div>
            </div>
            {refField(clearinghouseRef, 'trace_id') && (
              <div>
                <div className="text-xs text-muted mb-0.5">Trace ID</div>
                <div className="font-mono text-xs break-all">{refField(clearinghouseRef, 'trace_id')}</div>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="max-w-md border-warning">
          <CardContent className="flex items-center gap-3 pt-6">
            <AlertTriangle className="h-5 w-5 text-warning shrink-0" />
            <div>
              <p className="text-sm font-medium text-warning">Approved, but submission failed</p>
              <p className="text-xs text-muted">
                The clearinghouse couldn't be reached — the claim was not submitted. Try again once it's back up.
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
