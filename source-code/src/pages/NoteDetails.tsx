/**
 * NoteDetails — dedicated page for a single processed note (/history/:id).
 *
 * Two-panel layout (lg: 5/12 left | 7/12 right; stacked on mobile):
 *   Left  — NoteTextPanel (original clinical note text)
 *   Right — CodeGroups (ICD-10 + CPT codes, documentation gaps, copy button)
 *
 * States:
 *   Loading  → skeleton panels
 *   404      → EmptyState "Note not found" + back-to-Cody link
 *   Error    → ErrorState with retry
 *   Success  → two-panel layout
 */
import { useState } from 'react'
import { ArrowLeft, FileSearch } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { CodeItem } from '../types'
import { useNote } from '../hooks/useNote'
import { NoteTextPanel } from '../components/notes/NoteTextPanel'
import { CodeGroups } from '../components/notes/CodeGroups'
import { EmptyState } from '../components/common/EmptyState'
import { ErrorState } from '../components/common/ErrorState'
import { Skeleton } from '../components/common/Skeleton'
import { useSettingsStore } from '../store/settingsStore'

// ─── Back link ────────────────────────────────────────────────────────────────

function BackLink() {
  return (
    <Link
      to="/cody"
      className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-foreground transition-colors w-fit"
    >
      <ArrowLeft className="h-4 w-4" />
      Back to Cody
    </Link>
  )
}

// ─── Loading skeleton ─────────────────────────────────────────────────────────

function LoadingState() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-5 w-36" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left panel skeleton — mimics a card with text lines */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-[280px] w-full rounded-lg" />
        </div>
        {/* Right panel skeleton — mimics three CodeCards */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <Skeleton className="h-8 w-32 self-end" />
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
        </div>
      </div>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NoteDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { data, isLoading, isError, error, refetch } = useNote(id)

  // Active code → its evidence highlights in the note panel. Click again to clear.
  const [active, setActive] = useState<{ key: string; item: CodeItem } | null>(null)

  // Copilot: gate the in-panel edit/approve controls behind the setting.
  const copilotEnabled = useSettingsStore((s) => s.copilotEnabled)

  function handleSelectCode(key: string, item: CodeItem) {
    setActive((prev) => (prev?.key === key ? null : { key, item }))
  }

  if (isLoading) {
    return <LoadingState />
  }

  if (isError) {
    // 404: the demo data returns status 404 with detail "note_not_found".
    // client.ts normalises this to { status: 404, message: "note_not_found" }.
    const is404 = error?.status === 404
    if (is404) {
      return (
        <div className="flex flex-col gap-6">
          <BackLink />
          <EmptyState
            icon={<FileSearch className="h-6 w-6" />}
            title="Note not found"
            description="This note doesn't exist or may have been removed."
            action={{
              label: 'Back to Cody',
              onClick: () => navigate('/cody'),
            }}
          />
        </div>
      )
    }

    return (
      <div className="flex flex-col gap-6">
        <BackLink />
        <ErrorState
          message="Failed to load this note. Reload the page to try again."
          onRetry={() => { void refetch() }}
        />
      </div>
    )
  }

  if (!data) return null

  return (
    <div className="flex flex-col gap-6 lg:h-full lg:min-h-0">
      <BackLink />
      {/* Two equal-height columns on lg; each panel scrolls internally */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:flex-1 lg:min-h-0">
        {/* Left: original note text (highlights the active code's evidence) */}
        <div className="lg:col-span-5 lg:min-h-0 lg:h-full">
          <NoteTextPanel
            note={data.note}
            status={data.status}
            activeEvidence={active?.item.evidence ?? null}
          />
        </div>
        {/* Right: grouped codes + documentation gaps */}
        <div className="lg:col-span-7 lg:min-h-0 lg:h-full">
          <CodeGroups
            codes={data.codes}
            documentation_gaps={data.documentation_gaps}
            drg={data.drg}
            activeKey={active?.key ?? null}
            onSelectCode={handleSelectCode}
            approval={data.approval}
            canEdit={copilotEnabled}
            noteId={id}
          />
        </div>
      </div>
    </div>
  )
}
