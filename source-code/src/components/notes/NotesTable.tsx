import { useNavigate } from 'react-router-dom'
import type { KeyboardEvent } from 'react'
import type { NoteSummary } from '../../types'
import { ROUTES } from '../../constants/routes'
import { formatRelative } from '../../utils/format'
import { Table, THead, TBody, TR, TH, TD } from '../common/Table'
import { StatusBadge } from '../common/Badge'
import { noteStatusVariant } from '../../utils/status'
import { Skeleton } from '../common/Skeleton'
import { EmptyState } from '../common/EmptyState'
import { Tooltip } from '../common/Tooltip'

// ─── Skeleton rows shown while loading ───────────────────────────────────────

function SkeletonRows() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <TR key={i}>
          <TD><Skeleton className="h-4 w-32" /></TD>
          <TD><Skeleton className="h-4 w-24" /></TD>
          <TD><Skeleton className="h-5 w-20" /></TD>
          <TD><Skeleton className="h-4 w-8 ml-auto" /></TD>
        </TR>
      ))}
    </>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

interface NotesTableProps {
  items: NoteSummary[]
  isLoading: boolean
  isFiltered: boolean
}

export function NotesTable({ items, isLoading, isFiltered }: NotesTableProps) {
  const navigate = useNavigate()

  function goToNote(id: string) {
    navigate(ROUTES.noteDetail(id))
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTableRowElement>, id: string) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      goToNote(id)
    }
  }

  return (
    <Table>
      <THead>
        <tr>
          <TH className="w-[34%]">Patient</TH>
          <TH className="w-[22%]">Date</TH>
          <TH className="w-[22%]">Status</TH>
          <TH className="w-[22%] text-right">Codes</TH>
        </tr>
      </THead>
      <TBody>
        {isLoading ? (
          <SkeletonRows />
        ) : items.length === 0 ? (
          <tr>
            <td colSpan={4}>
              {isFiltered ? (
                <EmptyState
                  title="No notes match"
                  description="Try a different search term or clear the status filter."
                />
              ) : (
                <EmptyState
                  title="No notes yet"
                  description="Connect to your EHR or paste a note in Chat to get started."
                />
              )}
            </td>
          </tr>
        ) : (
          items.map((note) => (
            <TR
              key={note.id}
              role="button"
              tabIndex={0}
              aria-label={`View note for ${note.patient_label}`}
              className="cursor-pointer"
              onClick={() => goToNote(note.id)}
              onKeyDown={(e) => handleKeyDown(e, note.id)}
            >
              <TD className="font-medium">{note.patient_label}</TD>
              <TD>
                <Tooltip content={new Date(note.date).toLocaleString()}>
                  <span>{formatRelative(note.date)}</span>
                </Tooltip>
              </TD>
              <TD>
                <StatusBadge status={noteStatusVariant(note.status)} />
              </TD>
              <TD className="text-right font-mono tabular-nums">{note.code_count}</TD>
            </TR>
          ))
        )}
      </TBody>
    </Table>
  )
}
