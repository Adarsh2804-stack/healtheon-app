/**
 * ConnectEhr — "Connect to EHR" button + import-start dialog.
 *
 * Two ways to scope a run, side by side:
 *  - Batch limit (default): process the first N pending notes (default from Settings).
 *  - Patient selection (optional): pick specific patients to code just those. When
 *    any patients are selected, the whole selection is processed and the batch limit
 *    acts only as the ceiling for the "all pending" mode.
 *
 * After the user confirms, useStartEhr fires → ehrStore.activeJobId is set. The live
 * BatchProgress is rendered separately in the Dashboard's main flow.
 *
 * Error handling:
 *  - Mutation error (demo data down etc.) → compact inline error panel with retry
 *  - Job-level errors → handled inside BatchProgress in Dashboard
 */
import { useState } from 'react'
import * as RadixDialog from '@radix-ui/react-dialog'
import { AlertTriangle, Loader2, PlugZap, Users, X } from 'lucide-react'
import { Button } from '../common/Button'
import { Input, SearchInput } from '../common/Input'
import { StatusBadge } from '../common/Badge'
import { noteStatusVariant } from '../../utils/status'
import { cn } from '../../utils/cn'
import { useEhrStore } from '../../store/ehrStore'
import { useSettingsStore } from '../../store/settingsStore'
import { useStartEhr, useEhrPatients } from '../../hooks/useEhrJob'

// A patient is already coded if the pipeline reviewed it ("completed") or a human
// approved it ("approved") — either way it shouldn't be re-imported.
const isCodedStatus = (s: string) => s === 'completed' || s === 'approved'

export function ConnectEhr() {
  const defaultLimit = useSettingsStore((s) => s.ehrBatchLimit)
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(defaultLimit)
  const [selected, setSelected] = useState<string[]>([])
  const [search, setSearch] = useState('')

  const startEhr = useStartEhr()
  const activeJobId = useEhrStore((s) => s.activeJobId)
  // Fetch the importable patients only while the dialog is open.
  const patientsQuery = useEhrPatients(open)

  const patients = patientsQuery.data ?? []
  const q = search.trim().toLowerCase()
  const filtered = q
    ? patients.filter((p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q))
    : patients
  // Only patients that still need coding are selectable.
  const selectable = patients.filter((p) => !isCodedStatus(p.status))

  function handleConfirm() {
    setOpen(false)
    startEhr.mutate({ limit, patientIds: selected.length ? selected : undefined })
  }

  // Reset local state to defaults each time the dialog opens.
  function handleOpenChange(next: boolean) {
    if (next) {
      setLimit(defaultLimit)
      setSelected([])
      setSearch('')
    }
    setOpen(next)
  }

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  return (
    <div className="flex flex-col items-end gap-3 shrink-0">
      {/* ── Trigger button + dialog ── */}
      <RadixDialog.Root open={open} onOpenChange={handleOpenChange}>
        <RadixDialog.Trigger asChild>
          <Button
            variant="primary"
            size="md"
            loading={startEhr.isPending}
            disabled={!!activeJobId}
          >
            <PlugZap className="h-4 w-4" />
            Connect to EHR
          </Button>
        </RadixDialog.Trigger>

        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-40 bg-foreground/30 backdrop-blur-sm" />
          <RadixDialog.Content className="fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 max-h-[85vh] overflow-y-auto bg-card border border-border rounded-lg shadow-lg p-6 focus:outline-none">
            {/* Header */}
            <div className="flex items-start justify-between mb-4">
              <RadixDialog.Title className="font-display text-base font-semibold text-foreground">
                Connect to EHR
              </RadixDialog.Title>
              <RadixDialog.Close asChild>
                <button
                  className="ml-4 rounded-sm text-muted hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </RadixDialog.Close>
            </div>

            {/* Description */}
            <RadixDialog.Description className="text-sm text-muted mb-5">
              Cody will pull pending notes from your EHR and generate codes for each. This can take
              a few minutes for large batches.
            </RadixDialog.Description>

            {/* Batch limit input */}
            <div className="mb-6">
              <label
                htmlFor="ehr-limit"
                className="block text-sm font-medium text-foreground mb-1.5"
              >
                Batch limit
              </label>
              <Input
                id="ehr-limit"
                type="number"
                min={1}
                max={500}
                value={limit}
                onChange={(e) => setLimit(Math.max(1, Number(e.target.value)))}
                className="w-32"
                disabled={selected.length > 0}
              />
              <p className="text-xs text-muted mt-1">
                {selected.length > 0
                  ? 'Not applied — selected patients are processed in full.'
                  : 'Max notes to process in this run (default set in Settings)'}
              </p>
            </div>

            {/* Patient selection (optional) */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="ehr-patient-search"
                  className="flex items-center gap-1.5 text-sm font-medium text-foreground"
                >
                  <Users className="h-3.5 w-3.5 text-muted" />
                  Patients
                </label>
                {selected.length > 0 && (
                  <span className="text-xs font-medium text-primary">{selected.length} selected</span>
                )}
              </div>
              <p className="text-xs text-muted mb-2">
                Leave empty to process all pending notes (up to the batch limit), or pick specific
                patients to code just those.
              </p>

              <SearchInput
                id="ehr-patient-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patients…"
                className="mb-2"
              />

              <div className="rounded-md border border-border divide-y divide-border max-h-48 overflow-y-auto">
                {patientsQuery.isLoading ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-xs text-muted">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading patients…
                  </div>
                ) : patientsQuery.isError ? (
                  <div className="py-6 text-center text-xs text-danger">
                    Couldn't load patients. You can still run a batch by limit.
                  </div>
                ) : filtered.length === 0 ? (
                  <div className="py-6 text-center text-xs text-muted">
                    {patients.length === 0
                      ? 'No patients found in the data store.'
                      : 'No patients match your search.'}
                  </div>
                ) : (
                  filtered.map((p) => {
                    const isCoded = isCodedStatus(p.status)
                    return (
                      <label
                        key={p.id}
                        className={cn(
                          'flex items-center gap-2.5 px-3 py-2 text-sm',
                          isCoded
                            ? 'opacity-55 cursor-not-allowed'
                            : 'cursor-pointer hover:bg-muted-surface'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={selected.includes(p.id)}
                          disabled={isCoded}
                          onChange={() => toggle(p.id)}
                          className="h-4 w-4 rounded border-border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
                        />
                        <span className="flex-1 truncate text-foreground">{p.name}</span>
                        <span className="text-xs text-muted tabular-nums">
                          {p.note_count} note{p.note_count === 1 ? '' : 's'}
                        </span>
                        <StatusBadge
                          status={noteStatusVariant(p.status)}
                          label={isCoded ? 'Coded' : p.status === 'failed' ? 'Failed' : 'Pending'}
                        />
                      </label>
                    )
                  })
                )}
              </div>

              {selectable.length > 0 && (
                <div className="flex items-center gap-3 mt-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelected(selectable.map((p) => p.id))}
                    className="text-primary hover:underline underline-offset-2"
                  >
                    Select all pending ({selectable.length})
                  </button>
                  {selected.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelected([])}
                      className="text-muted hover:text-foreground"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2">
              <RadixDialog.Close asChild>
                <Button variant="secondary" size="sm">
                  Cancel
                </Button>
              </RadixDialog.Close>
              <Button variant="primary" size="sm" onClick={handleConfirm}>
                {selected.length
                  ? `Process ${selected.length} patient${selected.length === 1 ? '' : 's'}`
                  : 'Start processing'}
              </Button>
            </div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>

      {/* ── Mutation error (e.g. demo data down) ── */}
      {startEhr.isError && !activeJobId && (
        <div className="rounded-md border border-danger/30 bg-danger-surface p-3 flex items-start gap-2 max-w-xs">
          <AlertTriangle className="h-4 w-4 text-danger shrink-0 mt-0.5" />
          <div className="text-xs">
            <p className="font-medium text-danger">EHR connection failed</p>
            <p className="text-danger/80 mt-0.5 break-words">
              {startEhr.error instanceof Error
                ? startEhr.error.message
                : 'Reload the page to try again.'}
            </p>
            <button
              onClick={() =>
                startEhr.mutate({ limit, patientIds: selected.length ? selected : undefined })
              }
              className="mt-1.5 underline underline-offset-2 text-danger hover:opacity-80 transition-opacity"
            >
              Retry
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
