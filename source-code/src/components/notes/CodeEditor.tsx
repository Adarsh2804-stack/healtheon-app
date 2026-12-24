/**
 * CodeEditor — the inline (in-panel) code review editor.
 *
 * Renders the three code categories as drag-to-reorder lists. Position is the
 * primary/secondary assignment: the first code of each category is its primary.
 * Reviewers can add, swap (replace in place), remove, and reorder codes, then
 * Approve — which first shows a confirmation summarizing exactly what changed
 * (added / removed / swapped) — to persist via PUT /api/notes/:id/codes.
 */
import { useState } from 'react'
import * as RadixDialog from '@radix-ui/react-dialog'
import { X, Plus, Trash2, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '../common/Button'
import { ReorderableCategory, type DraftCode } from './ReorderableCategory'
import { useApproveNoteCodes } from '../../hooks/useApproveNoteCodes'
import type { CodeGroups, CodeCategory } from '../../types'

const CATEGORIES: CodeCategory[] = ['ICD-10', 'CPT', 'ICD-10-PCS']

type Draft = Record<CodeCategory, DraftCode[]>

let _uidSeq = 0
function nextUid(): string {
  _uidSeq += 1
  return `code-${_uidSeq}`
}

function displayCode(c: DraftCode): string {
  return c.code ?? c.concept ?? '—'
}

/** Copy the incoming groups into editable draft rows, each tagged with a stable uid. */
function seedDraft(codes: CodeGroups): Draft {
  const build = (cat: CodeCategory): DraftCode[] =>
    (codes[cat] ?? []).map((c) => ({ ...c, _uid: nextUid() }))
  return { 'ICD-10': build('ICD-10'), CPT: build('CPT'), 'ICD-10-PCS': build('ICD-10-PCS') }
}

/** Shallow-clone each row (preserving `_uid`) so the draft can mutate without touching the original. */
function cloneDraft(d: Draft): Draft {
  const copy = (rows: DraftCode[]) => rows.map((c) => ({ ...c }))
  return { 'ICD-10': copy(d['ICD-10']), CPT: copy(d['CPT']), 'ICD-10-PCS': copy(d['ICD-10-PCS']) }
}

interface ChangeSet {
  added: { category: CodeCategory; code: string; description: string }[]
  removed: { category: CodeCategory; code: string; description: string }[]
  changed: { category: CodeCategory; from: string; to: string }[]
}

/** Diff the current draft against THIS session's original snapshot (rows matched by
 * `_uid`). Detection is by actual code value, NOT the persisted `origin` field — a
 * re-edited already-approved note carries `origin` from a prior approval, which must
 * not be reported as a change made in this session. */
function computeChanges(original: Draft, draft: Draft): ChangeSet {
  const added: ChangeSet['added'] = []
  const removed: ChangeSet['removed'] = []
  const changed: ChangeSet['changed'] = []
  for (const cat of CATEGORIES) {
    const origByUid = new Map(original[cat].map((c) => [c._uid, c]))
    const curUids = new Set(draft[cat].map((c) => c._uid))
    for (const o of original[cat]) {
      if (!curUids.has(o._uid)) removed.push({ category: cat, code: displayCode(o), description: o.description })
    }
    for (const c of draft[cat]) {
      const o = origByUid.get(c._uid)
      if (!o) {
        // A row with no matching original uid was added in this session.
        added.push({ category: cat, code: displayCode(c), description: c.description })
      } else if (displayCode(o) !== displayCode(c)) {
        // Same row, different code value → swapped this session.
        changed.push({ category: cat, from: displayCode(o), to: displayCode(c) })
      }
    }
  }
  return { added, removed, changed }
}

interface CodeEditorProps {
  noteId: string
  codes: CodeGroups
  onDone: () => void
}

export function CodeEditor({ noteId, codes, onDone }: CodeEditorProps) {
  const [original] = useState<Draft>(() => seedDraft(codes))
  const [draft, setDraft] = useState<Draft>(() => cloneDraft(original))
  const [confirmOpen, setConfirmOpen] = useState(false)
  const approve = useApproveNoteCodes(noteId)

  function reorder(category: CodeCategory, next: DraftCode[]) {
    setDraft((prev) => ({ ...prev, [category]: next }))
  }

  function remove(category: CodeCategory, uid: string) {
    setDraft((prev) => ({ ...prev, [category]: prev[category].filter((c) => c._uid !== uid) }))
  }

  function swap(category: CodeCategory, uid: string, result: { code: string; description: string }) {
    setDraft((prev) => ({
      ...prev,
      [category]: prev[category].map((c) =>
        c._uid === uid
          ? {
              ...c,
              code: result.code,
              description: result.description,
              concept: undefined,
              // A code the reviewer added and then swapped stays "added"; an original
              // Cody code that's swapped becomes "changed".
              origin: c.origin === 'reviewer_added' ? ('reviewer_added' as const) : ('reviewer_changed' as const),
            }
          : c
      ),
    }))
  }

  function setModifiers(category: CodeCategory, uid: string, next: string[]) {
    setDraft((prev) => ({
      ...prev,
      [category]: prev[category].map((c) => (c._uid === uid ? { ...c, modifiers: next } : c)),
    }))
  }

  function add(category: CodeCategory, result: { code: string; description: string }) {
    setDraft((prev) => {
      if (prev[category].some((c) => c.code && c.code === result.code)) {
        toast('Code already present')
        return prev
      }
      const row: DraftCode = {
        code: result.code,
        description: result.description,
        confidence: 0,
        primary: false,
        origin: 'reviewer_added',
        modifiers: [],
        _uid: nextUid(),
      }
      return { ...prev, [category]: [...prev[category], row] }
    })
  }

  function handleApprove() {
    // Position → primary: the first code of each category is that category's primary.
    const toPayload = (rows: DraftCode[]) =>
      rows.map(({ _uid, ...code }, i) => ({ ...code, primary: i === 0 }))
    const payload: CodeGroups = {
      'ICD-10': toPayload(draft['ICD-10']),
      CPT: toPayload(draft['CPT']),
      'ICD-10-PCS': toPayload(draft['ICD-10-PCS']),
    }
    approve.mutate(
      { codes: payload },
      {
        onSuccess: () => {
          toast.success('Codes approved')
          setConfirmOpen(false)
          onDone()
        },
        onError: (err) => {
          toast.error(err?.message ?? 'Approve failed')
        },
      }
    )
  }

  const changes = computeChanges(original, draft)
  const hasChanges =
    changes.added.length > 0 || changes.removed.length > 0 || changes.changed.length > 0

  return (
    <div className="flex flex-col gap-5">
      <p className="text-xs text-muted">
        Drag <span className="font-medium text-foreground">⠿</span> to reorder — the top code in each
        category is its primary. Use the pencil to swap a code, the trash to remove it.
      </p>
      {CATEGORIES.map((cat) => (
        <ReorderableCategory
          key={cat}
          category={cat}
          items={draft[cat]}
          onReorder={(next) => reorder(cat, next)}
          onRemove={(uid) => remove(cat, uid)}
          onSwap={(uid, r) => swap(cat, uid, r)}
          onAdd={(r) => add(cat, r)}
          onModifiersChange={(uid, next) => setModifiers(cat, uid, next)}
        />
      ))}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button variant="primary" size="sm" onClick={() => setConfirmOpen(true)}>
          Approve
        </Button>
      </div>

      <RadixDialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
        <RadixDialog.Portal>
          <RadixDialog.Overlay className="fixed inset-0 z-40 bg-foreground/30 backdrop-blur-sm" />
          <RadixDialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[85vh] w-full max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border border-border bg-card shadow-lg focus:outline-none">
            <div className="flex items-start justify-between border-b border-border p-5">
              <RadixDialog.Title className="font-display text-base font-semibold text-foreground">
                Approve code changes?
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

            <div className="flex flex-col gap-4 overflow-y-auto p-5">
              <RadixDialog.Description className="text-sm text-muted">
                Review your changes below. Approving saves the current set as the reviewed codes for
                this note.
              </RadixDialog.Description>

              {!hasChanges && (
                <p className="text-sm text-muted italic">
                  No codes were added, removed, or swapped (you may have only reordered).
                </p>
              )}

              {changes.added.length > 0 && (
                <ChangeGroup
                  title="Added"
                  icon={<Plus className="h-3.5 w-3.5 text-success" />}
                  rows={changes.added.map((c) => (
                    <>
                      <span className="rounded-sm bg-muted-surface px-1 py-0.5 text-[10px] text-muted">{c.category}</span>
                      <span className="font-mono text-foreground">{c.code}</span>
                      <span className="truncate text-muted">{c.description}</span>
                    </>
                  ))}
                />
              )}

              {changes.changed.length > 0 && (
                <ChangeGroup
                  title="Changed"
                  icon={<ArrowRight className="h-3.5 w-3.5 text-primary" />}
                  rows={changes.changed.map((c) => (
                    <>
                      <span className="rounded-sm bg-muted-surface px-1 py-0.5 text-[10px] text-muted">{c.category}</span>
                      <span className="font-mono text-muted line-through">{c.from}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-muted" />
                      <span className="font-mono text-foreground">{c.to}</span>
                    </>
                  ))}
                />
              )}

              {changes.removed.length > 0 && (
                <ChangeGroup
                  title="Removed"
                  icon={<Trash2 className="h-3.5 w-3.5 text-danger" />}
                  rows={changes.removed.map((c) => (
                    <>
                      <span className="rounded-sm bg-muted-surface px-1 py-0.5 text-[10px] text-muted">{c.category}</span>
                      <span className="font-mono text-muted line-through">{c.code}</span>
                      <span className="truncate text-muted">{c.description}</span>
                    </>
                  ))}
                />
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-border p-5">
              <RadixDialog.Close asChild>
                <Button variant="secondary" size="sm">
                  Cancel
                </Button>
              </RadixDialog.Close>
              <Button variant="primary" size="sm" onClick={handleApprove} loading={approve.isPending}>
                Approve
              </Button>
            </div>
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    </div>
  )
}

// ─── Change group ─────────────────────────────────────────────────────────────

function ChangeGroup({
  title,
  icon,
  rows,
}: {
  title: string
  icon: React.ReactNode
  rows: React.ReactNode[]
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
        {icon}
        {title} ({rows.length})
      </div>
      <ul className="flex flex-col gap-1">
        {rows.map((row, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            {row}
          </li>
        ))}
      </ul>
    </section>
  )
}
