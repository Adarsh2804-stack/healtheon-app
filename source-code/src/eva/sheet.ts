/* Read the first sheet of an .xlsx (or a .csv) into rows of strings, in the browser, with no library.
   An .xlsx is a zip: we find xl/sharedStrings.xml and the first worksheet, inflate them with the
   browser's DecompressionStream and read the cell values. Enough for simple lists of names. */

async function inflate(data: Uint8Array, method: number): Promise<string> {
  if (method === 0) return new TextDecoder().decode(data)
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).text()
}

async function unzip(buf: ArrayBuffer): Promise<Map<string, string>> {
  const v = new DataView(buf)
  const bytes = new Uint8Array(buf)
  // end of central directory
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('This file is not a valid .xlsx.')
  const count = v.getUint16(eocd + 10, true)
  let p = v.getUint32(eocd + 16, true)
  const out = new Map<string, string>()
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break
    const method = v.getUint16(p + 10, true)
    const size = v.getUint32(p + 20, true)
    const nameLen = v.getUint16(p + 28, true)
    const extraLen = v.getUint16(p + 30, true)
    const commentLen = v.getUint16(p + 32, true)
    const local = v.getUint32(p + 42, true)
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen))
    if (name === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(name)) {
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
      out.set(name, await inflate(bytes.subarray(start, start + size), method))
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

const colIndex = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

async function readXlsx(buf: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buf)
  const sheetName = [...files.keys()].filter((k) => k.startsWith('xl/worksheets/')).sort()[0]
  if (!sheetName) throw new Error('No worksheet found in this file.')
  const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml')
  const shared = files.has('xl/sharedStrings.xml')
    ? [...parse(files.get('xl/sharedStrings.xml')!).getElementsByTagName('si')].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent ?? '').join(''))
    : []
  const rows: string[][] = []
  for (const row of [...parse(files.get(sheetName)!).getElementsByTagName('row')]) {
    const cells: string[] = []
    for (const c of [...row.getElementsByTagName('c')]) {
      const t = c.getAttribute('t')
      const val = c.getElementsByTagName('v')[0]?.textContent ?? [...c.getElementsByTagName('t')].map((x) => x.textContent).join('')
      cells[colIndex(c.getAttribute('r') ?? 'A')] = t === 's' ? shared[Number(val)] ?? '' : val ?? ''
    }
    rows.push(Array.from(cells, (x) => (x ?? '').trim()))
  }
  return rows
}

function readCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (ch === '"') q = false; else cell += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { row.push(cell.trim()); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell.trim()); rows.push(row); row = []; cell = '' }
    else cell += ch
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row) }
  return rows.filter((r) => r.some(Boolean))
}

/** Rows of the first sheet. Throws a readable Error when the file can't be read. */
export async function readSheet(file: File): Promise<string[][]> {
  if (/\.csv$/i.test(file.name)) return readCsv(await file.text())
  if (/\.xlsx$/i.test(file.name)) return readXlsx(await file.arrayBuffer())
  throw new Error('Choose an .xlsx (or .csv) file.')
}
