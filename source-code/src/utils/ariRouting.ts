/**
 * Ari routing → display mapping (presentation only).
 *
 * The demo data routing VALUES — AUTOPILOT / COPILOT / ESCALATE, decided by Ari SA-3
 * (`Ari/shared/routing.py`) and persisted in the per-patient `stage` / `events`
 * tables — are intentionally LEFT UNCHANGED. This module maps them to the
 * reviewer-facing label + colors only, so nothing in the pipeline / Postgres / API
 * contract is affected:
 *   AUTOPILOT → "Autopilot"        (blue)   — auto-submitted; no human needed
 *   COPILOT   → "Review Required"  (yellow) — ready; a human confirms & submits
 *   ESCALATE  → "Review Required"  (red)    — escalated; needs a closer look
 *
 * An unknown value degrades gracefully to a neutral pill showing the raw string.
 */
export interface RoutingDisplay {
  label: string
  /** Tailwind pill classes (surface + text). */
  badgeClass: string
  /** CSS color for inline swatches / segment bars (canonical `hsl(var(--x))`). */
  color: string
}

const MAP: Record<string, RoutingDisplay> = {
  AUTOPILOT: { label: 'Autopilot',       badgeClass: 'bg-info-surface text-info',       color: 'hsl(var(--info))' },
  COPILOT:   { label: 'Review Required', badgeClass: 'bg-warning-surface text-warning', color: 'hsl(var(--warning))' },
  ESCALATE:  { label: 'Review Required', badgeClass: 'bg-danger-surface text-danger',   color: 'hsl(var(--danger))' },
}

const FALLBACK: RoutingDisplay = {
  label: '—',
  badgeClass: 'bg-muted-surface text-muted',
  color: 'hsl(var(--muted))',
}

export function routingDisplay(routing?: string | null): RoutingDisplay {
  if (!routing) return FALLBACK
  return MAP[routing] ?? { ...FALLBACK, label: routing }
}

/**
 * Color legend for the routing bar. Both COPILOT and ESCALATE read "Review required";
 * the red entry adds "· escalated" so the two colours are distinguishable at a glance.
 */
export const ROUTING_LEGEND: { color: string; label: string }[] = [
  { color: 'hsl(var(--info))',    label: 'Autopilot' },
  { color: 'hsl(var(--warning))', label: 'Review required' },
  { color: 'hsl(var(--danger))',  label: 'Review required · escalated' },
]
