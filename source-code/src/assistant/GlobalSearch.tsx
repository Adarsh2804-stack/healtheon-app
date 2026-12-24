/* The header search: finds any record by its ID (EVA-1144, CDY-2106, PA-3011, CLM-5047, RA-7026,
   VIC-8013, with or without the dash), a patient's name or MRN, across every teammate the person
   can use, plus the platform's screens. The last row hands the words to Ask Healtheon. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { useMe } from '../admin/access'
import { TEAMMATE_INFO, TeammateAvatar } from '../components/common/TeammateAvatar'
import { WORKSPACE_META } from '../workspace/meta'
import { cn } from '../utils/cn'
import { MODULE_OF, NOUN, searchRecords } from './records'
import { useAssistant } from './store'

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

type Row =
  | { kind: 'record'; key: string; to: string; id: string; name: string; teammate: keyof typeof TEAMMATE_INFO; status: string; date: string; mrn: string }
  | { kind: 'page'; key: string; to: string; title: string; sub: string }
  | { kind: 'ask'; key: string; q: string }

export function GlobalSearch() {
  const navigate = useNavigate()
  const { can } = useMe()
  const ask = useAssistant((s) => s.ask)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  // ⌘K / Ctrl+K focuses the search
  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); setOpen(true) }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const rows = useMemo<Row[]>(() => {
    const q = query.trim()
    if (!q) return []
    const recs = searchRecords(q, (t) => can(MODULE_OF[t], 'view'), 7).map<Row>((r) => ({ kind: 'record', key: `${r.teammate}:${r.id}`, ...r }))
    const low = q.toLowerCase()
    const pages = Object.entries(WORKSPACE_META)
      .filter(([, m]) => m.title.toLowerCase().includes(low) || m.sub.toLowerCase().includes(low))
      .slice(0, 3).map<Row>(([to, m]) => ({ kind: 'page', key: `page:${to}`, to, title: m.title, sub: m.sub }))
    return [...recs, ...pages, { kind: 'ask', key: 'ask', q }]
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  useEffect(() => setActive(0), [query])

  function choose(r: Row) {
    if (r.kind === 'ask') ask(r.q)
    else navigate(r.to)
    setQuery(''); setOpen(false); input.current?.blur()
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') { setOpen(false); input.current?.blur(); return }
    if (!rows.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => (i + 1) % rows.length) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (i - 1 + rows.length) % rows.length) }
    if (e.key === 'Enter') { e.preventDefault(); choose(rows[active]) }
  }

  const records = rows.filter((r) => r.kind === 'record').length
  return (
    <div className="relative flex-1 max-w-[560px] min-w-0" role="search">
      <label className="group relative flex items-center h-10 rounded-lg border border-transparent bg-[#f5f6fa] transition focus-within:border-[#3346d3]/30 focus-within:bg-white">
        <Search className="absolute left-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
        <input ref={input} value={query} onChange={(e) => { setQuery(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey}
          placeholder="Search by ID, patient name or MRN" aria-label="Search records and pages" role="combobox" aria-expanded={open && rows.length > 0} aria-controls="global-search-results"
          className="h-full w-full bg-transparent pl-10 pr-16 text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none" />
        <kbd className="absolute right-2.5 hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10.5px] font-medium text-slate-500">
          {isMac ? '⌘' : 'Ctrl'} K
        </kbd>
      </label>

      {open && rows.length > 0 && (
        <div id="global-search-results" role="listbox" className="absolute left-0 right-0 top-[46px] z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
          {records === 0 && <p className="px-3.5 pb-1.5 pt-1 text-[12px] text-slate-400">No records match “{query.trim()}”.</p>}
          {rows.map((r, i) => (
            <button key={r.key} type="button" role="option" aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => choose(r)}
              className={cn('flex w-full items-center gap-3 px-3.5 py-2 text-left', i === active ? 'bg-[#eef0fd]' : 'hover:bg-slate-50', r.kind === 'ask' && 'mt-1 border-t border-slate-100 pt-2.5')}>
              {r.kind === 'record' && <>
                <TeammateAvatar id={r.teammate} size={26} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] text-slate-900"><b className="font-semibold">{r.id}</b> · {r.name}</span>
                  <span className="block truncate text-[11.5px] text-slate-500">{NOUN[r.teammate]} · {TEAMMATE_INFO[r.teammate].name} · {r.date} · MRN {r.mrn}</span>
                </span>
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{r.status}</span>
              </>}
              {r.kind === 'page' && <>
                <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-md bg-slate-100 text-slate-500"><span className="material-symbols-outlined text-[16px]" aria-hidden="true">web</span></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-slate-900">{r.title}</span>
                  <span className="block truncate text-[11.5px] text-slate-500">Page · {r.sub}</span>
                </span>
              </>}
              {r.kind === 'ask' && <>
                <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#e4e8fd] to-[#c7ceea]"><span className="material-symbols-outlined ms-fill text-[15px] text-[#3346d3]" aria-hidden="true">spa</span></span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-slate-800">Ask Healtheon: <span className="font-medium">“{r.q}”</span></span>
                <span className="shrink-0 text-[11px] text-slate-400">does it for you</span>
              </>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
