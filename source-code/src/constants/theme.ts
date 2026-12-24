// JS-side token references (Recharts needs literal-ish color strings). Never redefine values —
// read the CSS variables so tokens.css stays the single source of truth.

export const CHART_COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
] as const

export const CONFIDENCE_STOPS = {
  low: "hsl(var(--conf-low))",
  mid: "hsl(var(--conf-mid))",
  high: "hsl(var(--conf-high))",
} as const

/**
 * For Recharts props that need a resolved color value (not a CSS variable string),
 * use this helper at render time:
 *
 *   getComputedStyle(document.documentElement).getPropertyValue('--chart-1').trim()
 *
 * Prefer passing `hsl(var(--x))` directly when Recharts accepts it (SVG fill).
 */
