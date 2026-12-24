/**
 * CodeGroups — right-hand panel on the NoteDetails page.
 *
 * Read mode delegates to C2's `chat/CodeGroup` (ICD-10 / CPT / PCS sections, gaps).
 * In copilot mode (`canEdit`), an "Edit codes" button flips the panel body in place
 * into the inline `CodeEditor` (drag-to-reorder, add/swap/remove, Approve) — no modal.
 */
import { useState } from 'react'
import { Copy, Pencil, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'
import { CodeGroup } from '../chat/CodeGroup'
import { CodeEditor } from './CodeEditor'
import { DrgCard } from '../common/DrgCard'
import { Button } from '../common/Button'
import { Card, CardHeader, CardTitle, CardContent } from '../common/Card'
import { formatCodesForCopy, copyText } from '../../utils/clipboard'
import type { CodeGroups as CodeGroupsType, Gap, Drg, CodeItem, Approval } from '../../types'

interface CodeGroupsProps {
  codes: CodeGroupsType
  documentation_gaps: Gap[]
  drg?: Drg | null
  /** Active code key + selection handler for evidence highlighting. */
  activeKey?: string | null
  onSelectCode?: (key: string, item: CodeItem) => void
  /** Copilot: enables the in-panel "Edit codes" flow. Requires `noteId`. */
  canEdit?: boolean
  /** Note id used to persist an approved edit. */
  noteId?: string
  /** Approval metadata — shows an "Approved" badge when approved. */
  approval?: Approval
}

export function CodeGroups({
  codes,
  documentation_gaps,
  drg,
  activeKey,
  onSelectCode,
  canEdit,
  noteId,
  approval,
}: CodeGroupsProps) {
  const [editing, setEditing] = useState(false)
  const canReallyEdit = !!canEdit && !!noteId

  async function handleCopyAll() {
    const text = formatCodesForCopy(codes)
    await copyText(text)
    toast.success('Codes copied')
  }

  return (
    // Mirrors NoteTextPanel — same Card shell, header, and internal scroll — so the
    // two columns line up as balanced, equal-height panels.
    <Card className="flex flex-col lg:h-full">
      <CardHeader className="shrink-0 flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CardTitle>Codes</CardTitle>
          {approval?.approved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-success-surface px-2 py-0.5 text-xs font-medium text-success">
              <CheckCircle2 className="h-3 w-3" />
              Approved{approval.approved_by ? ` · ${approval.approved_by}` : ''}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {canReallyEdit && !editing && (
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit codes
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => { void handleCopyAll() }}
          >
            <Copy className="h-3.5 w-3.5" />
            Copy all codes
          </Button>
        </div>
      </CardHeader>

      {/* Scrollable codes body — matches the note panel's height and scrolls on its own */}
      <CardContent className="flex flex-col gap-4 flex-1 min-h-0 overflow-y-auto max-h-[70vh] lg:max-h-none">
        {/* MS-DRG summary banner — shown when present (read + edit modes) */}
        <DrgCard drg={drg} />

        {editing && canReallyEdit ? (
          <CodeEditor noteId={noteId!} codes={codes} onDone={() => setEditing(false)} />
        ) : (
          /* ICD-10 + ICD-10-PCS + CPT groups + documentation gaps — delegated to C2's CodeGroup */
          <CodeGroup
            groups={codes}
            gaps={documentation_gaps}
            activeKey={activeKey}
            onSelectCode={onSelectCode}
          />
        )}
      </CardContent>
    </Card>
  )
}
