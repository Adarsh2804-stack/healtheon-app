/* Lookups (Super Admin and System Administrator only).
   Every dropdown on the platform comes from a lookup, and every lookup is mapped to the field(s)
   it fills (module › screen › field). Each lookup has a unique key (its shortcut). Admins add
   values and switch them Active / Inactive. Most lookups are kept in the platform; a few are also
   fed by a source system (clearinghouse or EHR), and only those show source codes and a sync. */
import { useEffect, useState, type FormEvent } from 'react'
import { Pager, usePaged } from '../../components/common/Pager'
import { Btn } from '../../eva/kit'
import { Dropdown, fieldCls } from '../../eva/ui'
import { cn } from '../../utils/cn'
import { KEY_RE, MODULES, keyOf, shortKey, useLookups, type LookupList } from '../lookups'
import { Icon, Page } from '../ui'

/** Reads a CSV file (quoted fields allowed) into rows of cells. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (ch === '"') q = false; else cell += ch; continue }
    if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean))
}
const TEMPLATE = 'Key,Label,Source code\nIN,India,\nUS,United States,\n'

const ago = (t: number | null) => {
  if (!t) return 'never'
  const m = Math.round((Date.now() - t) / 60000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`
}
const th = 'sticky top-0 z-[1] bg-slate-50 px-3 py-2 text-left text-[12px] font-medium text-slate-500 whitespace-nowrap border-b border-slate-200'
const sysName = (l: LookupList) => (l.source === 'EHR' ? 'EHR' : 'clearinghouse')

export default function Lookups() {
  const [newReq, setNewReq] = useState(0)
  return (
    <Page>
      <div className="flex shrink-0 justify-end"><Btn size="sm" onClick={() => setNewReq((n) => n + 1)}>New lookup</Btn></div>
      <LookupsTab newReq={newReq} />
    </Page>
  )
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className="inline-flex items-center gap-2">
      <span className={cn('relative h-[18px] w-8 rounded-full transition-colors', on ? 'bg-[#3346d3]' : 'bg-slate-300')}>
        <span className={cn('absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-all', on ? 'left-[16px]' : 'left-[2px]')} />
      </span>
      <span className={cn('w-14 text-left text-[12px]', on ? 'text-slate-700' : 'text-slate-400')}>{on ? 'Active' : 'Inactive'}</span>
    </button>
  )
}
const Err = ({ children }: { children?: string | null }) => (children ? <p role="alert" className="text-[12px] text-red-600">{children}</p> : null)

// ── Lookups ─────────────────────────────────────────────
function LookupsTab({ newReq }: { newReq: number }) {
  const { lists, sync, addValue, editValue, toggleValue, setExt, removeValue, addList } = useLookups()
  const [sel, setSel] = useState(lists[0]?.id ?? '')
  const [find, setFind] = useState('')
  const [mod, setMod] = useState('')
  const [q, setQ] = useState('')
  const [showInactive, setShowInactive] = useState(true)
  const [note, setNote] = useState('')
  const [importErr, setImportErr] = useState<string[]>([])
  const [syncing, setSyncing] = useState(false)
  // add value
  const [code, setCode] = useState('')
  const [label, setLabel] = useState('')
  const [addErr, setAddErr] = useState<string | null>(null)
  const [keyTouched, setKeyTouched] = useState(false)
  // edit value
  const [editing, setEditing] = useState<string | null>(null)
  const [eCode, setECode] = useState('')
  const [eLabel, setELabel] = useState('')
  const [editErr, setEditErr] = useState<string | null>(null)
  // new lookup
  const [creating, setCreating] = useState(false)
  const [nName, setNName] = useState('')
  const [nMod, setNMod] = useState(MODULES[0])
  const [nScreen, setNScreen] = useState('')
  const [nField, setNField] = useState('')
  const [nKey, setNKey] = useState('')
  const [nKeyTouched, setNKeyTouched] = useState(false)
  const [newErr, setNewErr] = useState<string | null>(null)

  const needle = find.trim().toLowerCase()
  const shown = lists.filter((l) => (!mod || l.module === mod) &&
    (!needle || `${l.key} ${l.name} ${l.uses.map((u) => `${u.module} ${u.screen} ${u.field}`).join(' ')}`.toLowerCase().includes(needle)))
  const groups = MODULES.map((m) => ({ m, items: shown.filter((l) => l.module === m) })).filter((g) => g.items.length)
  const list: LookupList | undefined = lists.find((l) => l.id === sel) ?? shown[0]
  // "New lookup" in the tab row opens the form, starting in the module of the lookup on screen
  useEffect(() => {
    if (!newReq) return
    setCreating(true); setNewErr(null); setNKey(''); setNKeyTouched(false)
    if (list) setNMod(list.module)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newReq])
  const fed = !!list && list.source !== 'Platform'
  const values = (list?.values ?? []).filter((x) => (showInactive || x.active) && (!q.trim() || `${x.code} ${x.label} ${x.ext}`.toLowerCase().includes(q.trim().toLowerCase())))
  const { pageItems, pagerProps } = usePaged(values, 7)
  const inactive = list ? list.values.filter((x) => !x.active).length : 0

  function pick(id: string) {
    setSel(id); setQ(''); setNote(''); setEditing(null); setAddErr(null); setCreating(false)
  }
  /** Upload CSV: adds each row (Key, Label, optional Source code) to the lookup on screen. */
  function importCsv(file: File) {
    if (!list) return
    file.text().then((text) => {
      let rows = parseCsv(text)
      if (rows[0] && rows[0].some((c) => /^(label|name|key)$/i.test(c))) rows = rows.slice(1) // header row
      const problems: string[] = []
      let added = 0
      rows.forEach((r, n) => {
        const [k, l, ext] = r.length === 1 ? ['', r[0], ''] : r
        if (!l) { problems.push(`Row ${n + 1}: no label`); return }
        const current = useLookups.getState().lists.find((x) => x.id === list.id)?.values.map((x) => x.code) ?? []
        const key = (k || shortKey(l, current)).toUpperCase().replace(/[^A-Z0-9_-]/g, '')
        const err = addValue(list.id, key, l)
        if (err) { problems.push(`Row ${n + 1} (${key} · ${l}): ${err}`); return }
        if (ext) setExt(list.id, key, ext)
        added++
      })
      setImportErr(problems)
      setNote(`CSV ${file.name}: added ${added} value${added === 1 ? '' : 's'}${problems.length ? `, skipped ${problems.length}` : ''}.`)
    }).catch(() => setNote('Could not read that file. Save it as CSV (comma separated) and try again.'))
  }

  function add(e: FormEvent) {
    e.preventDefault()
    if (!list) return
    const err = addValue(list.id, code, label)
    setAddErr(err)
    if (!err) { setNote(`Added “${label.trim()}” (${code.trim()}). It now shows in every field mapped to ${list.key}.`); setCode(''); setLabel(''); setKeyTouched(false) }
  }
  function saveEdit(old: string) {
    if (!list) return
    const err = editValue(list.id, old, eCode, eLabel)
    setEditErr(err)
    if (!err) setEditing(null)
  }
  function create(e: FormEvent) {
    e.preventDefault()
    const key = (nKey || keyOf(nMod, nField || nName)).toUpperCase()
    const err = addList({ name: nName, key, module: nMod, screen: nScreen, field: nField })
    setNewErr(err)
    if (!err) {
      const id = useLookups.getState().lists.find((l) => l.key === key)?.id ?? ''
      setCreating(false); setNName(''); setNScreen(''); setNField(''); setNKey(''); setNKeyTouched(false)
      pick(id)
    }
  }
  function runSync() {
    if (!list) return
    setSyncing(true); setNote('')
    setTimeout(() => {
      const n = sync(list.id)
      setSyncing(false)
      setNote(n ? `${n} new value${n === 1 ? '' : 's'} came in from the ${sysName(list)}.` : `Up to date. Nothing new from the ${sysName(list)}.`)
    }, 900)
  }

  return (
    <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
      {/* all lookups, by module */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex shrink-0 flex-col gap-2 border-b border-slate-200 p-3">
          <div className="relative">
            <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
            <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Key, name or field" aria-label="Find a lookup" className={cn(fieldCls, 'pl-8')} />
          </div>
          <Dropdown value={mod} onChange={setMod} options={[{ value: '', label: 'All modules' }, ...MODULES.map((m) => ({ value: m, label: m }))]} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {groups.map((g) => (
            <div key={g.m}>
              <p className="sticky top-0 bg-slate-50 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">{g.m}</p>
              {g.items.map((l) => (
                <button key={l.id} type="button" onClick={() => pick(l.id)}
                  className={cn('flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left', list?.id === l.id ? 'bg-[#eef0fd]' : 'hover:bg-slate-50')}>
                  <span className="min-w-0">
                    <span className={cn('block truncate text-[13px] font-medium', list?.id === l.id ? 'text-[#1f2a8a]' : 'text-slate-800')}>{l.name}</span>
                    <span className="block truncate font-mono text-[11px] text-slate-500">{l.key}</span>
                  </span>
                  <span className="shrink-0 text-[11.5px] text-slate-500">{l.values.filter((x) => x.active).length}</span>
                </button>
              ))}
            </div>
          ))}
          {groups.length === 0 && <p className="px-3 py-6 text-center text-[12.5px] text-slate-500">No lookup matches.</p>}
        </div>
      </section>

      {/* new lookup */}
      {creating ? (
        <form onSubmit={create} className="flex min-h-0 flex-col gap-3 overflow-auto rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-[15px] font-semibold text-slate-900">New lookup</h2>
          <p className="-mt-2 text-[12.5px] text-slate-500">A lookup is the list behind one dropdown. Map it to the field where the dropdown appears.</p>
          <div className="grid max-w-[640px] gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-slate-700">Module<span className="font-normal"><Dropdown value={nMod} onChange={(v) => { setNMod(v); if (!nKeyTouched) setNKey(keyOf(v, nField || nName)) }} options={MODULES.map((m) => ({ value: m, label: m }))} /></span></label>
            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-slate-700">Screen<input value={nScreen} onChange={(e) => setNScreen(e.target.value)} placeholder="e.g. Complaint registration" className={cn(fieldCls, 'font-normal')} /></label>
            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-slate-700">Field <span className="sr-only">required</span><input value={nField} onChange={(e) => { setNField(e.target.value); if (!nKeyTouched) setNKey(keyOf(nMod, e.target.value || nName)) }} placeholder="e.g. Department" className={cn(fieldCls, 'font-normal')} /></label>
            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-slate-700">Lookup name<input value={nName} onChange={(e) => { setNName(e.target.value); if (!nKeyTouched && !nField) setNKey(keyOf(nMod, e.target.value)) }} placeholder="e.g. Department" className={cn(fieldCls, 'font-normal')} /></label>
            <label className="flex flex-col gap-1 text-[12.5px] font-medium text-slate-700 sm:col-span-2">Key (shortcut, must be unique)
              <input value={nKey} onChange={(e) => { setNKey(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '_')); setNKeyTouched(true) }} placeholder="EVA_DEPARTMENT" className={cn(fieldCls, 'max-w-[320px] font-mono font-normal', nKey && !KEY_RE.test(nKey) && 'border-red-400')} />
            </label>
          </div>
          <Err>{newErr}</Err>
          <div className="flex gap-2"><Btn type="submit">Create lookup</Btn><Btn variant="ghost" onClick={() => setCreating(false)}>Cancel</Btn></div>
        </form>
      ) : list ? (
        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
          {/* header: name and key (fixed), source feed if any, New lookup */}
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-200 px-4 py-3">
            <h2 className="text-[15px] font-semibold text-slate-900">{list.name}</h2>
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12px] text-slate-700">{list.key}</code>
            <div className="ml-auto flex items-center gap-2">
              {fed && (
                <>
                  <span className="text-[12px] text-slate-500">From {list.feed} · synced {ago(list.lastSync)}</span>
                  <Btn variant="ghost" size="sm" onClick={runSync} disabled={syncing}>{syncing ? 'Syncing…' : `Sync from ${sysName(list)}`}</Btn>
                </>
              )}
              <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download={`${list.key}-template.csv`} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">CSV template</a>
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-[12.5px] font-medium text-slate-700 hover:border-[#3346d3]" title="Columns: Key, Label, Source code (optional). A header row is skipped. Rows with a key that already exists are skipped.">
                <Icon name="upload_file" className="text-[17px]" />Upload CSV
                <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importCsv(f) }} />
              </label>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3 px-4 py-2.5">
            <div className="relative">
              <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a value" aria-label="Find a value" className={cn(fieldCls, 'w-52 pl-8')} />
            </div>
            <label className="flex items-center gap-1.5 text-[12.5px] text-slate-600">
              <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-3.5 w-3.5 accent-[#3346d3]" />
              Show inactive{inactive ? ` (${inactive})` : ''}
            </label>
            {note && <span className="text-[12.5px] text-emerald-700">{note}</span>}
            {importErr.length > 0 && (
              <div className="w-full rounded-md bg-amber-50 px-3 py-1.5 text-[12px] text-amber-800">
                <p className="font-medium">Skipped rows ({importErr.length}):</p>
                <ul className="m-0 list-disc pl-5">{importErr.slice(0, 8).map((e) => <li key={e}>{e}</li>)}</ul>
                {importErr.length > 8 && <p>and {importErr.length - 8} more</p>}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-auto border-y border-slate-200">
            <table className={cn('w-full border-collapse text-[12.5px]', fed && 'rt-sm-3')}>
              <thead><tr>
                <th className={th}>Key</th><th className={th}>Label</th>
                {fed && <th className={th} title={`The code the ${sysName(list)} sends for this value`}>Source code</th>}
                <th className={th}>Status</th><th className={cn(th, 'text-right')}> </th>
              </tr></thead>
              <tbody>
                {pageItems.length === 0 && <tr><td colSpan={fed ? 5 : 4} className="px-3 py-8 text-center text-slate-500">{q ? 'No value matches.' : 'No values yet. Add one below.'}</td></tr>}
                {pageItems.map((x) => editing === x.code ? (
                  <tr key={x.code} className="border-b border-slate-100 bg-[#f7f8fe]">
                    <td className="px-3 py-1.5"><input autoFocus value={eCode} onChange={(e) => setECode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))} aria-label="Value key" className={cn(fieldCls, 'h-8 w-28 font-mono')} /></td>
                    <td className="px-3 py-1.5" colSpan={fed ? 2 : 1}>
                      <input value={eLabel} onChange={(e) => setELabel(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(x.code); if (e.key === 'Escape') setEditing(null) }} aria-label="Label" className={cn(fieldCls, 'h-8')} />
                      <Err>{editErr}</Err>
                    </td>
                    <td className="px-3 py-1.5" />
                    <td className="whitespace-nowrap px-3 py-1.5 text-right">
                      <button type="button" onClick={() => saveEdit(x.code)} className="mr-3 font-medium text-[#3346d3] hover:underline">Save</button>
                      <button type="button" onClick={() => setEditing(null)} className="text-slate-500 hover:underline">Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr key={x.code} className={cn('border-b border-slate-100 last:border-0', !x.active && 'text-slate-400')}>
                    <td className="px-3 py-1.5 font-mono text-[12px]">{x.code}</td>
                    <td className="px-3 py-1.5">{x.label}</td>
                    {fed && (
                      <td className="px-3 py-1">
                        {x.source === 'Platform' ? <span className="text-[11.5px] text-slate-400">added in platform</span> : (
                          <input key={`${list.id}:${x.code}:${x.ext}`} defaultValue={x.ext} aria-label={`Source code for ${x.label}`} placeholder="not mapped"
                            onBlur={(e) => setExt(list.id, x.code, e.target.value.trim())} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                            className="h-7 w-28 rounded border border-transparent bg-transparent px-1.5 font-mono text-[12px] hover:border-slate-300 focus:border-[#3346d3] focus:bg-white focus:outline-none" />
                        )}
                      </td>
                    )}
                    <td className="px-3 py-1.5"><Switch on={x.active} onChange={() => toggleValue(list.id, x.code)} label={`${x.label} active`} /></td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right">
                      <button type="button" onClick={() => { setEditing(x.code); setECode(x.code); setELabel(x.label); setEditErr(null) }} className="text-[#3346d3] hover:underline">Edit</button>
                      {x.source === 'Platform' && <button type="button" onClick={() => removeValue(list.id, x.code)} className="ml-3 text-slate-500 hover:text-red-600 hover:underline">Remove</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="shrink-0 px-4 py-1.5"><Pager {...pagerProps} noun="values" /></div>
          <form onSubmit={add} className="flex shrink-0 flex-col gap-1 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] font-medium text-slate-700">Add value</span>
              <input value={label} onChange={(e) => { const v = e.target.value; setLabel(v); setAddErr(null); if (!keyTouched) setCode(shortKey(v, list.values.map((x) => x.code))) }} placeholder="Label, e.g. Sleep medicine" aria-label="Label" className={cn(fieldCls, 'min-w-[200px] flex-1')} />
              <input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')); setKeyTouched(true); setAddErr(null) }} placeholder="Key, e.g. SM" aria-label="Value key"
                title="Short key (shortcut) for this value, like IN for India. Must be unique in this lookup." className={cn(fieldCls, 'w-28 font-mono')} />
              <Btn type="submit" disabled={!code.trim() || !label.trim()}>Add</Btn>
            </div>
            <Err>{addErr}</Err>
          </form>
        </section>
      ) : <section className="rounded-lg border border-slate-200 bg-white p-8 text-center text-slate-500">Pick a lookup.</section>}
    </div>
  )
}
