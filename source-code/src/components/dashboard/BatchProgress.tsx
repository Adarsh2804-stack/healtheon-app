/**
 * BatchProgress — renders live progress, completion summary, or error state
 * for an active EHR import job.
 *
 * Driven by useEhrJobStatus which polls every 1.5 s while status='running'.
 *
 * States:
 *  running  → animated progress bar + current note info + rolling results list
 *  done     → summary card (processed / codes / failed / duration) + actions
 *  error    → ErrorState with retry
 *  polling error → ErrorState with retry
 */
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion, type Variants } from 'framer-motion'
import { CheckCircle2, XCircle, RefreshCw } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../common/Card'
import { StatusBadge } from '../common/Badge'
import { Button } from '../common/Button'
import { ErrorState } from '../common/ErrorState'
import { useEhrJobStatus } from '../../hooks/useEhrJob'
import { formatDuration } from '../../utils/format'
import { queryKeys } from '../../constants/queryKeys'
import { ROUTES } from '../../constants/routes'
import { cn } from '../../utils/cn'
import type { EhrJob } from '../../types'

// ── Public component ──────────────────────────────────────────────────────────

export interface BatchProgressProps {
  jobId: string
  /** Called when the user clicks "Run again" or retries after an error — clears
   *  the active job and re-opens the start dialog in the parent. */
  onRunAgain: () => void
  /** Called once when the job reaches status "done" — lets the parent clear
   *  activeJobId (re-enabling Connect to EHR) while keeping DoneView visible. */
  onDone?: () => void
}

export function BatchProgress({ jobId, onRunAgain, onDone }: BatchProgressProps) {
  const queryClient = useQueryClient()
  const { data, isError, error, refetch } = useEhrJobStatus(jobId)

  // Refresh dashboard tiles after each note completes (batch) and on job done.
  useEffect(() => {
    if ((data?.processed ?? 0) > 0 || data?.status === 'done') {
      void queryClient.invalidateQueries({ queryKey: queryKeys.analytics })
      void queryClient.invalidateQueries({ queryKey: ['notes'] })
    }
  }, [data?.processed, data?.status, queryClient])

  // Notify parent when done so it can re-enable Connect to EHR.
  useEffect(() => {
    if (data?.status === 'done') onDone?.()
  }, [data?.status, onDone])

  // Server restarted: job no longer exists in memory. Auto-clear so the
  // dashboard returns to the "Connect to EHR" ready state without user action.
  const isJobGone = isError && error instanceof Error && error.message === 'job_not_found'
  useEffect(() => {
    if (isJobGone) onRunAgain()
  }, [isJobGone, onRunAgain])

  if (isError && !isJobGone) {
    return (
      <Card>
        <ErrorState
          message={
            error instanceof Error
              ? `Could not reach job: ${error.message}`
              : 'Lost track of the EHR pull. Reload the page to try again.'
          }
          onRetry={() => void refetch()}
        />
      </Card>
    )
  }

  // Seeded optimistic data shows immediately; real data fills in on first poll
  if (!data) return null

  if (data.status === 'running') return <RunningView job={data} />

  if (data.status === 'done') return <DoneView job={data} onRunAgain={onRunAgain} />

  // status === 'error'
  return (
    <Card>
      <ErrorState
        message="The EHR import didn't finish. Reload the page to try again."
        onRetry={onRunAgain}
      />
    </Card>
  )
}

// ── Running state ─────────────────────────────────────────────────────────────

function RunningView({ job }: { job: EhrJob }) {
  const prefersReduced = useReducedMotion() ?? false
  const progressPct = job.total > 0 ? (job.processed / job.total) * 100 : 0

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm leading-tight">
          Processing note {job.processed + 1} of {job.total}
        </CardTitle>
        {job.current && (
          <p className="text-xs text-muted truncate">{job.current.patient_label}</p>
        )}
      </CardHeader>
      <CardContent className="pt-0">
        {/* Animated progress bar */}
        <div
          className="h-2 w-full rounded-full bg-muted-surface overflow-hidden mb-2"
          role="progressbar"
          aria-valuenow={Math.round(progressPct)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={
              prefersReduced ? { duration: 0 } : { ease: [0.22, 1, 0.36, 1], duration: 0.7 }
            }
          />
        </div>

        <div className="flex items-center justify-between mb-3">
          <span className="text-xs text-muted">{Math.round(progressPct)}% complete</span>
          {job.current && (
            <span className="text-xs text-success">
              ✓ ICD-10: {job.current.icd_count} · CPT: {job.current.cpt_count}
            </span>
          )}
        </div>

        {/* Rolling results list — last 4, newest first */}
        {job.results.length > 0 && (
          <div className="space-y-1 max-h-24 overflow-y-auto">
            {[...job.results]
              .reverse()
              .slice(0, 4)
              .map((r) => (
                <div
                  key={r.note_id}
                  className="flex items-center justify-between text-xs gap-2"
                >
                  <span className="text-muted truncate font-mono">{r.note_id.slice(0, 10)}…</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-muted">
                      ICD:{r.icd_count} CPT:{r.cpt_count}
                    </span>
                    <StatusBadge
                      status={r.status === 'ok' ? 'completed' : 'failed'}
                      label={r.status === 'ok' ? 'ok' : 'fail'}
                    />
                  </div>
                </div>
              ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ── Done state ────────────────────────────────────────────────────────────────

interface DoneViewProps {
  job: EhrJob
  onRunAgain: () => void
}

function DoneView({ job, onRunAgain }: DoneViewProps) {
  const navigate = useNavigate()
  const prefersReduced = useReducedMotion() ?? false

  const totalCodes = job.results.reduce((sum, r) => sum + r.icd_count + r.cpt_count, 0)

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 6 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.25,
        ease: [0.22, 1, 0.36, 1] as [number, number, number, number],
      },
    },
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
          <CardTitle className="text-sm">Import complete</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        {/* Summary stats — stagger in */}
        <motion.div
          className="grid grid-cols-2 gap-2 mb-4"
          initial="hidden"
          animate="visible"
          variants={{
            visible: {
              transition: { staggerChildren: prefersReduced ? 0 : 0.06 },
            },
          }}
        >
          <StatBox label="Processed" value={job.processed} variants={itemVariants} reduced={prefersReduced} />
          <StatBox label="Codes" value={totalCodes} variants={itemVariants} reduced={prefersReduced} />
          <StatBox
            label="Failed"
            value={job.failed}
            accent={job.failed > 0 ? 'danger' : undefined}
            variants={itemVariants}
            reduced={prefersReduced}
          />
          <StatBox
            label="Duration"
            value={job.duration_ms != null ? formatDuration(job.duration_ms) : '—'}
            variants={itemVariants}
            reduced={prefersReduced}
          />
        </motion.div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => navigate(ROUTES.history)}
            className="text-xs text-primary underline underline-offset-2 hover:opacity-80 transition-opacity"
          >
            View in History →
          </button>
          <Button variant="secondary" size="sm" onClick={onRunAgain}>
            <RefreshCw className="h-3 w-3" />
            Run again
          </Button>
          {job.failed > 0 && (
            <Button variant="secondary" size="sm" onClick={onRunAgain}>
              <XCircle className="h-3 w-3 text-danger" />
              Retry failed
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

// ── Stat box ──────────────────────────────────────────────────────────────────

interface StatBoxProps {
  label: string
  value: string | number
  accent?: 'danger'
  variants: Variants
  reduced: boolean
}

function StatBox({ label, value, accent, variants, reduced }: StatBoxProps) {
  return (
    <motion.div
      className="rounded-md bg-muted-surface p-2.5"
      variants={reduced ? {} : variants}
    >
      <p className="text-xs text-muted mb-0.5">{label}</p>
      <p
        className={cn(
          'text-base font-display font-semibold leading-tight',
          accent === 'danger' ? 'text-danger' : 'text-foreground',
        )}
      >
        {value}
      </p>
    </motion.div>
  )
}
