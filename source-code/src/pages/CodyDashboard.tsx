/**
 * CodyDashboard (/cody) — Cody's clinical-coding overview: KPI cards, trend,
 * success gauge, recent activity, EHR import (Connect-to-EHR + live BatchProgress).
 *
 * Split out of the former combined Dashboard; the Ari bands now live on AriDashboard
 * (/ari). No data logic changed — same useAnalytics query and components.
 * The grounded "Ask Cody" chat is the floating ChatDock, not part of this page.
 */
import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  FileText,
  Code2,
  Hash,
  CheckCircle2,
  Timer,
  Clock,
  XCircle,
  PlugZap,
  AlertTriangle,
  ArrowUpRight,
  Loader2,
  UserCheck,
} from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAnalytics } from '../hooks/useAnalytics'
import { request } from '../api/client'
import { formatDuration } from '../utils/format'
import { ROUTES } from '../constants/routes'
import { useEhrStore } from '../store/ehrStore'
import { getActiveEhrJob } from '../api/endpoints'
import { StatCard } from '../components/dashboard/StatCard'
import { InteractionReview } from '../components/dashboard/InteractionReview'
import { HistoryView } from '../components/history/HistoryView'
import { BatchProgress } from '../components/dashboard/BatchProgress'
import { ErrorState } from '../components/common/ErrorState'
import { EmptyState } from '../components/common/EmptyState'
import { Skeleton } from '../components/common/Skeleton'
import { ConnectEhr } from '../components/dashboard/ConnectEhr'
import { SubTabs, type SubTab } from '../components/common/SubTabs'
import { Pager, usePaged } from '../components/common/Pager'

// ── Animation variants ────────────────────────────────────────────────────────

const containerVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.06 } },
}

const itemVariants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] } },
}

const itemVariantsReduced = {
  hidden: {},
  visible: {},
}

// ── Page ────────────────────────────────────────────────────────────────────

interface PatientQueueItem {
  patient_id: string
  patient_name: string
  mrn: string
  service_date: string | null
  workflow_id: string
  status: 'queued' | 'coding' | 'coded'
}

interface DenialReview {
  victor_case_id: string
  patient_id?: string | null
  note_id?: string | null
  denial_codes?: string[]
  coding_issues?: string[]
  detail?: string | null
  created_at?: string | null
}

type CodyTab = 'overview' | 'queue' | 'reviews' | 'history'

export default function CodyDashboard() {
  const [tab, setTab] = useState<CodyTab>('overview')
  const queryClient = useQueryClient()
  const { data, isLoading, isError, error, refetch } = useAnalytics()
  const { data: denialReviews } = useQuery<DenialReview[]>({
    queryKey: ['cody', 'denial-reviews'],
    queryFn: () => request<DenialReview[]>('get', '/api/cody/denial-reviews'),
    refetchInterval: 30_000,
  })

  const { data: queueData } = useQuery<{ patients: PatientQueueItem[] }>({
    queryKey: ['cody', 'patient-queue'],
    queryFn: () => request<{ patients: PatientQueueItem[] }>('get', '/api/cody/patient-queue'),
    refetchInterval: (query) => {
      const pts = query.state.data?.patients ?? []
      return pts.some((p) => p.status === 'queued' || p.status === 'coding') ? 6_000 : 15_000
    },
  })

  // Track per-patient status across renders to detect transitions → coded
  const prevStatusRef = useRef<Record<string, string>>({})

  // Invalidate analytics + history list only when a patient newly transitions to coded
  useEffect(() => {
    const pts = queueData?.patients ?? []
    const newlyCoded = pts.filter(
      (p) => p.status === 'coded' && prevStatusRef.current[p.patient_id] !== 'coded',
    )
    if (newlyCoded.length > 0) {
      void queryClient.invalidateQueries({ queryKey: ['analytics'] })
      void queryClient.invalidateQueries({ queryKey: ['notes'] })
    }
    prevStatusRef.current = Object.fromEntries(pts.map((p) => [p.patient_id, p.status]))
  }, [queueData, queryClient])

  const navigate = useNavigate()
  const prefersReduced = useReducedMotion()

  const activeJobId = useEhrStore((s) => s.activeJobId)
  const setJob = useEhrStore((s) => s.setJob)
  const clearJob = useEhrStore((s) => s.clear)

  // Track the most-recent job id — sticky so DoneView stays visible after
  // clearJob() is called (which re-enables Connect to EHR).
  const [lastJobId, setLastJobId] = useState<string | null>(null)

  // Sync lastJobId whenever activeJobId changes (new job started in this session).
  useEffect(() => {
    if (activeJobId) setLastJobId(activeJobId)
  }, [activeJobId])

  // On mount, ask the server for any running EHR job — the authoritative source
  // of truth. This recovers an in-flight job after a browser refresh regardless
  // of whether localStorage / Zustand hydration succeeded.
  useEffect(() => {
    getActiveEhrJob().then((job) => {
      if (job?.job_id && job.job_id !== activeJobId) {
        setJob(job.job_id)   // keep ehrStore in sync
        setLastJobId(job.job_id)
      }
    }).catch(() => { /* server unreachable — stay with current state */ })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Called by BatchProgress when the job reaches 'done': clear the store so
  // Connect to EHR re-enables, but leave lastJobId set so DoneView persists.
  function handleJobDone() {
    clearJob()
  }

  function handleRunAgain() {
    clearJob()
    setLastJobId(null)
  }

  const iv = prefersReduced ? itemVariantsReduced : itemVariants

  if (isLoading) {
    return (
      <div className="h-full min-h-0 flex flex-col gap-4">
        <PageHeader loading />
        {lastJobId && (
          <BatchProgress jobId={lastJobId} onRunAgain={handleRunAgain} onDone={handleJobDone} />
        )}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <StatCard key={i} compact loading label="" value="" icon={null} />
          ))}
        </div>
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="h-full min-h-0 flex flex-col gap-4">
        <PageHeader />
        {lastJobId && (
          <BatchProgress jobId={lastJobId} onRunAgain={handleRunAgain} onDone={handleJobDone} />
        )}
        <div className="glass rounded-2xl">
        <ErrorState
          message={
            error instanceof Error
              ? `Could not load analytics: ${error.message}`
              : 'Could not load analytics. Reload the page to try again.'
          }
          onRetry={() => void refetch()}
        />
        </div>
      </div>
    )
  }

  const analytics = data!

  const stats = [
    { label: 'Total notes', value: analytics.total_notes.toLocaleString(), icon: <FileText className="h-4 w-4" />, accent: 'primary' as const },
    { label: 'Codes generated', value: analytics.total_codes.toLocaleString(), icon: <Code2 className="h-4 w-4" />, accent: 'primary' as const },
    { label: 'Avg codes / note', value: analytics.avg_codes_per_note.toFixed(1), icon: <Hash className="h-4 w-4" />, accent: 'primary' as const },
    { label: 'Success rate', value: `${Math.round(analytics.success_rate * 100)}%`, icon: <CheckCircle2 className="h-4 w-4" />, accent: 'success' as const },
    {
      label: 'Avg processing time',
      value: analytics.avg_processing_ms != null ? formatDuration(analytics.avg_processing_ms) : '—',
      hint: analytics.avg_processing_ms != null ? 'per note' : undefined,
      icon: <Timer className="h-4 w-4" />,
      accent: 'primary' as const,
    },
    { label: 'Notes pending in EHR', value: analytics.pending_in_ehr.toLocaleString(), icon: <Clock className="h-4 w-4" />, accent: 'warning' as const },
    { label: 'Failed notes', value: analytics.failed.toLocaleString(), icon: <XCircle className="h-4 w-4" />, accent: 'danger' as const },
  ]

  const isEmpty = analytics.total_notes === 0
  // When nothing is coded yet but notes are sitting in the EHR (e.g. right after a
  // reset that keeps notes), say so instead of the contradictory "No notes yet".
  const pendingInEhr = analytics.pending_in_ehr

  const queuePatients = queueData?.patients ?? []
  const reviews = denialReviews ?? []

  const tabs: SubTab<CodyTab>[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'queue', label: 'Coding queue', count: queuePatients.length },
    { id: 'reviews', label: 'Denial reviews', count: reviews.length },
    { id: 'history', label: 'History' },
  ]

  return (
    <div className="h-full min-h-0 flex flex-col gap-4">
      <PageHeader />

      {/* BatchProgress — full-width in main flow when an import is running or just done */}
      {lastJobId && (
        <div className="shrink-0">
          <BatchProgress
            jobId={lastJobId}
            onRunAgain={handleRunAgain}
            onDone={handleJobDone}
          />
        </div>
      )}

      <SubTabs tabs={tabs} value={tab} onChange={setTab} className="shrink-0" />

      <div className="flex-1 min-h-0 overflow-y-auto">
        {tab === 'overview' && (
          <div className="flex flex-col gap-4">
            <motion.div
              className="grid grid-cols-2 lg:grid-cols-4 gap-3"
              variants={containerVariants}
              initial="hidden"
              animate="visible"
            >
              {stats.map((s) => (
                <motion.div key={s.label} variants={iv}>
                  <StatCard compact label={s.label} value={s.value} hint={s.hint} icon={s.icon} accent={s.accent} />
                </motion.div>
              ))}
            </motion.div>

            {/* Empty state — shown under the zeroed stat cards */}
            {isEmpty ? (
              <div className="glass rounded-2xl">
                <EmptyState
                  icon={<PlugZap className="h-5 w-5" />}
                  title={
                    pendingInEhr > 0
                      ? `${pendingInEhr.toLocaleString()} note${pendingInEhr === 1 ? '' : 's'} waiting in EHR`
                      : 'No notes yet'
                  }
                  description={
                    pendingInEhr > 0
                      ? "These notes are in the system but haven't been coded yet. Connect to the EHR to import and code them, or paste one directly in Code a Note."
                      : 'Connect your EHR to import notes, or paste one directly in Code a Note to start generating codes.'
                  }
                  action={{ label: 'Go to Code a Note', onClick: () => navigate(ROUTES.chat) }}
                />
              </div>
            ) : (
              <InteractionReview buckets={analytics.confidence_buckets} />
            )}
          </div>
        )}

        {tab === 'queue' && <CodingQueue patients={queuePatients} />}
        {tab === 'reviews' && <DenialReviewList reviews={reviews} />}
        {tab === 'history' && (
          isEmpty ? (
            <div className="glass rounded-2xl">
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title="No coded notes yet"
                description="Notes Cody codes will be listed here, ten per page."
              />
            </div>
          ) : (
            <HistoryView showHeader={false} initialScope="cody" showScopeToggle={false} />
          )
        )}
      </div>
    </div>
  )
}

// ── Coding queue (Eva-verified patients) ──────────────────────────────────────

function CodingQueue({ patients }: { patients: PatientQueueItem[] }) {
  const { pageItems, pagerProps } = usePaged(patients)
  return (
    <div className="rounded-2xl border border-border bg-white shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent">
          <UserCheck className="h-3.5 w-3.5 text-primary" />
        </div>
        <span className="flex-1 font-semibold text-sm text-foreground">Coding queue</span>
        <span className="text-[11px] text-muted font-medium tracking-wide uppercase">From Eva</span>
      </div>
      {patients.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">No Eva-verified patients are waiting to be coded.</p>
      ) : (
        <ul className="divide-y divide-border">
          {pageItems.map((p) => (
            <li key={p.patient_id} className="flex items-center gap-3 px-4 py-2 hover:bg-muted-surface/60 transition-colors">
              <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-sm text-foreground">{p.patient_name}</span>
                <span className="rounded-full bg-muted-surface text-muted px-1.5 py-0 text-[11px] font-mono">
                  MRN {p.mrn}
                </span>
                {p.service_date && <span className="text-[11px] text-muted">{p.service_date}</span>}
              </div>
              <div className="flex-none">
                {p.status === 'coded' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold">
                    <CheckCircle2 className="h-3 w-3" /> Coded
                  </span>
                )}
                {p.status === 'coding' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold">
                    <Loader2 className="h-3 w-3 animate-spin" /> Coding…
                  </span>
                )}
                {p.status === 'queued' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold">
                    <Clock className="h-3 w-3" /> Ready to code
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pager {...pagerProps} noun="patients" className="px-4 pb-3 border-t border-border" />
    </div>
  )
}

// ── Coding denial reviews (cases Victor routed for coding error) ───────────────

function DenialReviewList({ reviews }: { reviews: DenialReview[] }) {
  const { pageItems, pagerProps } = usePaged(reviews)
  return (
    <div className="rounded-2xl border border-border bg-white shadow-sm overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-100">
          <AlertTriangle className="h-3.5 w-3.5 text-violet-600" />
        </div>
        <span className="flex-1 font-semibold text-sm text-foreground">Coding denial review</span>
        <span className="text-[11px] text-muted font-medium tracking-wide uppercase">From Victor</span>
      </div>
      {reviews.length === 0 ? (
        <p className="px-4 py-10 text-center text-sm text-muted">No denials have been routed back to Cody for a coding fix.</p>
      ) : (
        <ul className="divide-y divide-border">
          {pageItems.map((r) => (
            <li key={r.victor_case_id} className="flex items-center gap-3 px-4 py-2 hover:bg-muted-surface/60 transition-colors whitespace-nowrap">
              <div className="h-2 w-2 rounded-full bg-violet-400 flex-none" />
              <span className="font-mono text-xs font-semibold text-foreground flex-none">{r.victor_case_id}</span>
              {r.patient_id && (
                <span className="rounded-full bg-muted-surface text-muted px-1.5 py-0 text-[11px] flex-none">pt: {r.patient_id}</span>
              )}
              {(r.denial_codes ?? []).map((code) => (
                <span key={code} className="rounded-full bg-violet-50 text-violet-700 border border-violet-200 px-1.5 py-0 text-[11px] font-mono flex-none">
                  {code}
                </span>
              ))}
              {/* Coding issues (or the free-text detail), one line; full text on hover */}
              <span
                className="flex-1 min-w-0 truncate text-xs text-muted"
                title={r.coding_issues?.length ? r.coding_issues.join(' · ') : r.detail ?? ''}
              >
                {r.coding_issues?.length ? r.coding_issues.join(' · ') : r.detail ?? ''}
              </span>
              {r.created_at && (
                <span className="flex items-center gap-1 text-[11px] text-muted flex-none">
                  <Clock className="h-3 w-3" />
                  {new Date(r.created_at).toLocaleDateString()}
                </span>
              )}
              {/* Always stay within Cody — open note detail if we have the ID, else history list */}
              <Link
                to={r.note_id ? `/history/${r.note_id}` : '/history'}
                className="inline-flex items-center gap-1 text-[11px] text-violet-600 hover:text-violet-800 font-semibold flex-none"
              >
                Update coding <ArrowUpRight className="h-3 w-3" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager {...pagerProps} noun="cases" className="px-4 pb-3 border-t border-border" />
    </div>
  )
}

// ── Page header ───────────────────────────────────────────────────────────────

interface PageHeaderProps {
  loading?: boolean
}

function PageHeader({ loading }: PageHeaderProps) {
  return (
    <div className="shrink-0 flex items-start justify-between gap-4">
      <div>
        <h1 className="text-[22px] font-semibold text-foreground">Cody</h1>
        <p className="text-sm text-muted mt-0.5">
          Clinical coding — at-a-glance analytics for the notes Cody has processed.
        </p>
      </div>

      {/* ConnectEhr — button + dialog only; live progress is below in main flow */}
      {!loading && <ConnectEhr />}
    </div>
  )
}
