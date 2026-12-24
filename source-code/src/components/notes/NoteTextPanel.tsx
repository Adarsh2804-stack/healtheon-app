/**
 * NoteTextPanel — left-hand panel on the NoteDetails page.
 *
 * Shows: patient label + status badge + relative date in the card header.
 * Body: scrollable original note text (whitespace-pre-wrap) plus a "Copy note"
 * ghost button. Falls back to a muted message if the note text is empty.
 */
import { ClipboardCopy } from 'lucide-react'
import { toast } from 'sonner'
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
} from '../common/Card'
import { StatusBadge } from '../common/Badge'
import { noteStatusVariant } from '../../utils/status'
import { Button } from '../common/Button'
import { HighlightedNoteText } from './HighlightedNoteText'
import { copyText } from '../../utils/clipboard'
import { formatRelative } from '../../utils/format'
import type { NoteDetail, EvidenceItem } from '../../types'

interface NoteTextPanelProps {
  note: NoteDetail['note']
  status: string
  /** Evidence for the currently-selected code, highlighted in the note. */
  activeEvidence?: EvidenceItem[] | null
}

export function NoteTextPanel({
  note,
  status,
  activeEvidence,
}: NoteTextPanelProps) {
  const hasHighlight = !!activeEvidence?.length

  async function handleCopyNote() {
    await copyText(note.text)
    toast.success('Note copied')
  }

  return (
    <Card className="flex flex-col lg:h-full">
      <CardHeader className="shrink-0">
        {/* Title row: patient label + status badge */}
        <div className="flex items-start justify-between gap-3">
          <CardTitle>{note.patient_label}</CardTitle>
          <StatusBadge status={noteStatusVariant(status)} />
        </div>

        {/* Date + copy button row */}
        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-muted">{formatRelative(note.date)}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => { void handleCopyNote() }}
          >
            <ClipboardCopy className="h-3.5 w-3.5" />
            Copy note
          </Button>
        </div>
      </CardHeader>

      <CardContent className="flex-1 min-h-0 overflow-y-auto max-h-[70vh] lg:max-h-none">
        {note.text ? (
          <>
            {hasHighlight && (
              <p className="mb-2 text-xs text-primary font-sans">
                Highlighting the evidence for the selected code.
              </p>
            )}
            <HighlightedNoteText
              text={note.text}
              evidence={activeEvidence}
            />
          </>
        ) : (
          <p className="text-sm text-muted italic">No note text available.</p>
        )}
      </CardContent>
    </Card>
  )
}
