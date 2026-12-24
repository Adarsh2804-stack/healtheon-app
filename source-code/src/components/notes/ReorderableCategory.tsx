/**
 * ReorderableCategory — one code category's editable, drag-to-reorder list for the
 * inline code editor.
 *
 * Position is the primary/secondary assignment: the FIRST row shows a "Primary" badge.
 * Each row can be dragged (by its handle), swapped (replace the code in place via
 * search), or removed. An "Add code" search sits at the bottom.
 */
import { useState } from 'react'
import { Reorder, useDragControls } from 'framer-motion'
import { GripVertical, Pencil, Trash2 } from 'lucide-react'
import { CodeSearchField } from './CodeSearchField'
import { ModifierPicker } from './ModifierPicker'
import type { CodeCategory, CodeItem } from '../../types'

/** A draft code row carries a stable uid so React keys / Reorder values survive edits. */
export type DraftCode = CodeItem & { _uid: string }

interface ReorderableCategoryProps {
  category: CodeCategory
  items: DraftCode[]
  onReorder: (next: DraftCode[]) => void
  onRemove: (uid: string) => void
  onSwap: (uid: string, result: { code: string; description: string }) => void
  onAdd: (result: { code: string; description: string }) => void
  onModifiersChange?: (uid: string, next: string[]) => void
}

// ─── Single editable row ──────────────────────────────────────────────────────

function EditableRow({
  category,
  item,
  isPrimary,
  onRemove,
  onSwap,
  onModifiersChange,
}: {
  category: CodeCategory
  item: DraftCode
  isPrimary: boolean
  onRemove: () => void
  onSwap: (result: { code: string; description: string }) => void
  onModifiersChange?: (uid: string, next: string[]) => void
}) {
  const controls = useDragControls()
  const [swapping, setSwapping] = useState(false)

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controls}
      className="flex items-center gap-2 rounded-md border border-border bg-card px-2.5 py-1.5"
    >
      <button
        type="button"
        aria-label="Drag to reorder"
        onPointerDown={(e) => controls.start(e)}
        className="cursor-grab touch-none rounded-sm p-1 text-muted hover:text-foreground active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <GripVertical className="h-4 w-4" />
      </button>

      {swapping ? (
        <CodeSearchField
          category={category}
          autoFocus
          initialCode={item.code ?? ''}
          onPick={(r) => {
            onSwap(r)
            setSwapping(false)
          }}
          onCancel={() => setSwapping(false)}
        />
      ) : (
        <>
          <span className="font-mono text-sm text-foreground">{item.code ?? item.concept ?? '—'}</span>
          {isPrimary && (
            <span className="inline-flex items-center rounded-sm bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">
              Primary
            </span>
          )}
          <span className="flex-1 truncate text-xs text-muted">{item.description}</span>
          {category === 'CPT' && (
            <div className="flex flex-wrap items-center gap-1">
              {(item.modifiers ?? []).map((m) => (
                <span key={m} className="inline-flex items-center gap-0.5 rounded-sm bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] text-primary">
                  {m}
                  <button
                    type="button"
                    aria-label={`Remove modifier ${m}`}
                    onClick={() => onModifiersChange?.(item._uid, (item.modifiers ?? []).filter((x) => x !== m))}
                    className="text-primary/70 hover:text-danger"
                  >
                    ×
                  </button>
                </span>
              ))}
              <ModifierPicker
                applied={item.modifiers ?? []}
                onPick={(code) => onModifiersChange?.(item._uid, [...(item.modifiers ?? []), code])}
              />
            </div>
          )}
          <button
            type="button"
            onClick={() => setSwapping(true)}
            aria-label="Swap code"
            className="rounded-sm p-1 text-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            aria-label="Remove code"
            className="rounded-sm p-1 text-muted hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </>
      )}
    </Reorder.Item>
  )
}

// ─── Category list ────────────────────────────────────────────────────────────

export function ReorderableCategory({
  category,
  items,
  onReorder,
  onRemove,
  onSwap,
  onAdd,
  onModifiersChange,
}: ReorderableCategoryProps) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{category}</h3>
      {items.length === 0 && <p className="text-xs text-muted italic">No codes.</p>}
      <Reorder.Group axis="y" values={items} onReorder={onReorder} className="flex flex-col gap-1.5">
        {items.map((item, i) => (
          <EditableRow
            key={item._uid}
            category={category}
            item={item}
            isPrimary={i === 0}
            onRemove={() => onRemove(item._uid)}
            onSwap={(r) => onSwap(item._uid, r)}
            onModifiersChange={onModifiersChange}
          />
        ))}
      </Reorder.Group>
      <CodeSearchField category={category} onPick={onAdd} />
    </section>
  )
}
