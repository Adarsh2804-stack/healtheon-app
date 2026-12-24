/**
 * CSV export utilities.
 *
 * Export scope: we export the CURRENT PAGE's items (whatever is already loaded
 * in the query result). This avoids an extra network round-trip and is
 * consistent with "what the user sees is what they get." For a full-dataset
 * export a future enhancement could re-fetch with a large page_size.
 */

/**
 * Converts an array of rows to a CSV string.
 *
 * @param rows    - Array of data objects.
 * @param columns - Column definitions: key (property path) + header label.
 */
export function toCsv<T extends Record<string, unknown>>(
  rows: T[],
  columns: { key: keyof T; header: string }[]
): string {
  const escape = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val)
    // Wrap in quotes if the value contains a comma, quote, or newline
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const header = columns.map((c) => escape(c.header)).join(',')
  const body = rows
    .map((row) => columns.map((c) => escape(row[c.key])).join(','))
    .join('\n')

  return `${header}\n${body}`
}

/**
 * Triggers a browser download of `csv` content as `filename`.
 */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}
