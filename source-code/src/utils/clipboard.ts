/**
 * Clipboard utilities — general-purpose, reused across the app.
 */
import type { CodeGroups } from '../types'

/**
 * Copy a string to the clipboard.
 * Uses the Clipboard API when available, falls back to execCommand('copy')
 * for non-secure contexts or older browsers.
 */
export async function copyText(s: string): Promise<void> {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(s)
    return
  }
  // Fallback
  const el = document.createElement('textarea')
  el.value = s
  el.setAttribute('readonly', '')
  el.style.cssText = 'position:absolute;left:-9999px;top:-9999px'
  document.body.appendChild(el)
  el.select()
  document.execCommand('copy')
  document.body.removeChild(el)
}

/**
 * Formats a CodeGroups object into a plain-text block suitable for pasting
 * into EHR systems or sharing.
 *
 * Example output:
 *   ICD-10
 *     E11.9  Type 2 diabetes mellitus without complications
 *   CPT
 *     44389  Colonoscopy with biopsy
 */
export function formatCodesForCopy(groups: CodeGroups): string {
  const lines: string[] = []
  const categories: ReadonlyArray<'ICD-10' | 'ICD-10-PCS' | 'CPT'> = ['ICD-10', 'ICD-10-PCS', 'CPT']
  for (const category of categories) {
    const codes = groups[category]
    if (!codes || codes.length === 0) continue
    lines.push(category)
    for (const item of codes) {
      const displayValue = item.code ?? item.concept ?? '—'
      lines.push(`  ${displayValue}  ${item.description}`)
    }
  }
  return lines.join('\n')
}
