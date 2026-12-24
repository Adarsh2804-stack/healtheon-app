/**
 * CodeGroup — renders ICD-10 and CPT code sections with a responsive grid
 * of CodeCards, plus a documentation gaps callout when gaps exist.
 */
import { useState } from 'react'
import { AlertTriangle, ChevronDown } from 'lucide-react'
import type { CodeGroups, Gap, CodeItem } from '../../types'
import { CodeCard } from '../common/CodeCard'
import { cn } from '../../utils/cn'

/** Stable identity for a code within a response (handles duplicate codes). */
export function codeKey(category: string, item: CodeItem, index: number): string {
  return `${category}:${item.code ?? item.concept ?? ''}:${index}`
}

// ─── Single category section ──────────────────────────────────────────────────

interface SingleGroupProps {
  category: string
  codes: CodeItem[]
  activeKey?: string | null
  onSelectCode?: (key: string, item: CodeItem) => void
}

function SingleGroup({ category, codes, activeKey, onSelectCode }: SingleGroupProps) {
  const [open, setOpen] = useState(true)
  if (codes.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      {/* Eyebrow: collapse toggle + category label + count */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-2 w-fit rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronDown
          className={cn(
            'h-3.5 w-3.5 text-muted transition-transform',
            !open && '-rotate-90'
          )}
        />
        <span className="text-xs font-sans font-semibold uppercase tracking-wider text-muted">
          {category}
        </span>
        <span className="text-xs text-muted">
          {codes.length} {codes.length === 1 ? 'code' : 'codes'}
        </span>
      </button>
      {/* Responsive grid of CodeCards */}
      {open && (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {codes.map((item, i) => {
          const key = codeKey(category, item, i)
          return (
            <CodeCard
              key={key}
              code={item.code}
              concept={item.concept}
              description={item.description}
              confidence={item.confidence}
              primary={item.primary}
              origin={item.origin}
              modifiers={item.modifiers}
              category={category}
              evidence={item.evidence}
              selected={onSelectCode ? activeKey === key : false}
              onSelect={
                onSelectCode ? () => onSelectCode(key, item) : undefined
              }
            />
          )
        })}
      </div>
      )}
    </div>
  )
}

// ─── Documentation gaps callout ───────────────────────────────────────────────

interface GapsCalloutProps {
  gaps: Gap[]
}

function GapsCallout({ gaps }: GapsCalloutProps) {
  if (gaps.length === 0) return null
  return (
    <div className="rounded-lg bg-warning-surface p-4 flex flex-col gap-2">
      <div className="flex items-center gap-2 text-warning">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span className="text-sm font-sans font-medium">Documentation gaps</span>
      </div>
      <ul className="flex flex-col gap-1.5">
        {gaps.map((gap, i) => (
          <li key={i} className="text-sm text-foreground flex items-start gap-2">
            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-warning shrink-0" />
            {gap.description}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ─── Main export ──────────────────────────────────────────────────────────────

interface CodeGroupProps {
  groups: CodeGroups
  gaps: Gap[]
  /** Active code key (for evidence highlighting). When omitted, cards aren't selectable. */
  activeKey?: string | null
  onSelectCode?: (key: string, item: CodeItem) => void
}

export function CodeGroup({ groups, gaps, activeKey, onSelectCode }: CodeGroupProps) {
  const icd10 = groups['ICD-10'] ?? []
  const pcs = groups['ICD-10-PCS'] ?? []
  const cpt = groups['CPT'] ?? []
  const hasAny = icd10.length > 0 || pcs.length > 0 || cpt.length > 0

  return (
    <div className="flex flex-col gap-6">
      {!hasAny && (
        <p className="text-sm text-muted italic">
          No codes met the confidence threshold for this note.
        </p>
      )}
      <SingleGroup category="ICD-10" codes={icd10} activeKey={activeKey} onSelectCode={onSelectCode} />
      <SingleGroup category="ICD-10-PCS" codes={pcs} activeKey={activeKey} onSelectCode={onSelectCode} />
      <SingleGroup category="CPT" codes={cpt} activeKey={activeKey} onSelectCode={onSelectCode} />
      <GapsCallout gaps={gaps} />
    </div>
  )
}
