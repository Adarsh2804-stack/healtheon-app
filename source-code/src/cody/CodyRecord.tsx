/* Cody · record preview (after the check). Everything on it can be edited by the coder:
   - the summary (patient, visit facts, status, teammates) sits in the page title row, beside the back button;
   - left: the doctor notes (edit the text, provider and department in place) and this record's log;
   - right: Medical codes in three tabs (ICD-10-CM · CPT · ICD-10-PCS). Codes are always editable: drag to
     reorder (the primary diagnosis always stays on top), set primary or secondary, remove, or add a code.
     Each code can be collapsed to one line or expanded to show where it comes from in the notes.
   - Auditor review & e-sign is pinned at the bottom (the doctor signs in Ari and Victor instead).
   A failed check explains why and lets the coder correct the notes and check again.
   Every change is saved at once and logged on the record and in the Audit Log. */
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Icon, Page } from '../admin/ui'
import { useMe } from '../admin/access'
import { sendToClara } from '../clara/claims'
import { RecordHeader } from '../components/layout/RecordHeader'
import { RecordLog } from '../components/common/RecordLog'
import { Btn } from '../eva/kit'
import { ErrorBox } from '../eva/ui'
import { day } from '../eva/words'
import { cn } from '../utils/cn'
import { CodePill, TeammateTags, hasPreview } from './CodyHome'
import { NOTE_SECTIONS, codeCatalog, editNote, editVisit, finalCheck, get, medicalCodes, recheck, saveCodes, signNote, statusOf, SET_NAME, type CodeRow } from './coding'
import { teammatesOf } from './teammates'

type Tab = 'cm' | 'cpt' | 'pcs'
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: 'cm', label: 'ICD-10-CM', hint: 'Diagnoses' },
  { id: 'cpt', label: 'CPT', hint: 'Services and procedures' },
  { id: 'pcs', label: 'ICD-10-PCS', hint: 'Inpatient procedures' },
]
const EMPTY: Record<Tab, string> = {
  cm: 'No diagnosis codes.',
  cpt: 'No billable services or procedures were found in the notes.',
  pcs: 'ICD-10-PCS is used only for procedures done during an inpatient stay. There are none in this note.',
}

function useCopied() {
  const [copied, setCopied] = useState('')
  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {})
    setCopied(key)
    setTimeout(() => setCopied((c) => (c === key ? '' : c)), 1500)
  }
  return { copied, copy }
}

function Card({ title, sub, right, children, footer }: { title: string; sub?: ReactNode; right?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <header className="flex shrink-0 items-start justify-between gap-3 px-6 pb-3 pt-5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-slate-900">{title}</h2>
          {sub && <p className="mt-0.5 text-[12.5px] text-slate-500">{sub}</p>}
        </div>
        {right}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      {footer}
    </section>
  )
}

export default function CodyRecord() {
  const { recordId = '' } = useParams()
  const navigate = useNavigate()
  const { me, can } = useMe()
  const canCode = can('coding', 'edit')
  const [, setTick] = useState(0)
  const refresh = () => setTick((x) => x + 1)
  const r = get(recordId)
  const status = r ? statusOf(r) : null
  const [tab, setTab] = useState<Tab>('cm')
  const [sel, setSel] = useState<string | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [noteEdit, setNoteEdit] = useState<{ note: string; provider: string; department: string } | null>(null)
  const [reviewed, setReviewed] = useState(false)
  const [find, setFind] = useState('')
  const [opened, setOpened] = useState<Set<string> | null>(null) // expanded codes; at first only the top code of each tab
  const [dragging, setDragging] = useState<string | null>(null)
  const [changing, setChanging] = useState<string | null>(null) // code being changed to another code
  const [changeFind, setChangeFind] = useState('')
  const docRef = useRef<HTMLDivElement>(null)
  // selecting a code brings its sentence into view inside the note
  useEffect(() => {
    if (!sel) return
    const box = docRef.current, el = box?.querySelector<HTMLElement>('[data-on]')
    // scroll only the note, never the page
    if (box && el) box.scrollTo({ top: Math.max(0, el.offsetTop - box.clientHeight / 3), behavior: 'smooth' })
  }, [sel])
  const [over, setOver] = useState<string | null>(null)
  const { copied, copy } = useCopied()
  const by = me?.name ?? 'Medical coder'

  if (!r || !status) return <Page><ErrorBox>This record isn't here any more.</ErrorBox></Page>
  if (!hasPreview(status) || !r.result) {
    return <Page><ErrorBox>{r.id} is {status === 'verifying' || status === 'in_progress' ? 'still being coded' : 'waiting for coding'}. The preview opens once the check is done.</ErrorBox></Page>
  }

  const failed = status === 'failed'
  const codes = medicalCodes(r)
  // the primary diagnosis always stays on top
  const ordered = (list: CodeRow[]) => [...list.filter((c) => c.kind === 'Primary'), ...list.filter((c) => c.kind !== 'Primary')]
  const rows: CodeRow[] = tab === 'cm' ? ordered(codes.cm) : codes[tab]
  const commit = (next: CodeRow[]) => { saveCodes(r.id, tab, tab === 'cm' ? ordered(next) : next, codes[tab]); setReviewed(false); refresh() }
  const options = canCode && find.trim()
    ? codeCatalog(tab).filter((o) => !rows.some((w) => w.code === o.code) && `${o.code} ${o.desc}`.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 6)
    : []
  const add = (o: { code: string; desc: string }) => {
    commit([...rows, { code: o.code, desc: o.desc, phrase: 'Added by coder', section: 'Manual', match: 0, evidence: '', manual: true, kind: tab === 'cm' ? (rows.length ? 'Secondary' : 'Primary') : undefined }])
    setFind(''); setSel(o.code)
  }
  const setKind = (code: string, kind: 'Primary' | 'Secondary') => {
    if (kind === 'Primary') commit(rows.map((x) => ({ ...x, kind: x.code === code ? 'Primary' : 'Secondary' })))
    else {
      // demoting the primary makes the next code primary, so there is always one
      const rest = rows.filter((x) => x.code !== code)
      if (!rest.length) return
      commit([{ ...rest[0], kind: 'Primary' }, ...rest.slice(1).map((x) => ({ ...x, kind: 'Secondary' as const })), { ...rows.find((x) => x.code === code)!, kind: 'Secondary' }])
    }
    setSel(code)
  }
  /** Change a code to another one in the same place, keeping its tag and the sentence it came from. */
  const changeOptions = changing && changeFind.trim()
    ? codeCatalog(tab).filter((o) => o.code !== changing && !rows.some((w) => w.code === o.code) && `${o.code} ${o.desc}`.toLowerCase().includes(changeFind.trim().toLowerCase())).slice(0, 6)
    : []
  const change = (code: string, o: { code: string; desc: string }) => {
    commit(rows.map((x) => (x.code === code ? { ...x, code: o.code, desc: o.desc, manual: true, phrase: x.phrase, match: 0 } : x)))
    setChanging(null); setChangeFind(''); setSel(o.code)
    setOpened(new Set([...openSet, o.code]))
  }
  const remove = (code: string) => {
    const rest = rows.filter((x) => x.code !== code)
    if (tab === 'cm' && rest.length && !rest.some((x) => x.kind === 'Primary')) rest[0] = { ...rest[0], kind: 'Primary' }
    commit(rest)
  }
  const movable = (c: CodeRow) => canCode && !(tab === 'cm' && c.kind === 'Primary')
  const move = (code: string, to: string | number) => {
    const from = rows.findIndex((x) => x.code === code)
    let idx = typeof to === 'number' ? to : rows.findIndex((x) => x.code === to)
    if (from < 0 || idx < 0) return
    if (tab === 'cm' && rows[0]?.kind === 'Primary') idx = Math.max(1, idx) // never above the primary
    idx = Math.min(rows.length - 1, idx)
    if (idx === from) return
    const next = [...rows]; const [m] = next.splice(from, 1); next.splice(idx, 0, m)
    commit(next)
  }
  const drop = (e: DragEvent, target: string) => { e.preventDefault(); if (dragging) move(dragging, target); setDragging(null); setOver(null) }
  const openSet = opened ?? new Set([codes.cm[0]?.code, codes.cpt[0]?.code, codes.pcs[0]?.code].filter(Boolean) as string[])
  const allOpen = rows.every((c) => openSet.has(c.code))
  const toggle = (code: string) => { const n = new Set(openSet); if (n.has(code)) n.delete(code); else n.add(code); setOpened(n) }
  const select = (code: string) => { setSel(code); if (!openSet.has(code)) setOpened(new Set([...openSet, code])) }

  const all = [...codes.cm, ...codes.cpt, ...codes.pcs]
  const picked = all.find((c) => c.code === sel) ?? ordered(codes.cm)[0]
  /* the note split into its sections (CHIEF COMPLAINT, HISTORY…); a note without headings is one block */
  const sections = (() => {
    const out: { title: string; sentences: string[] }[] = []
    let cur = { title: 'NOTE', lines: [] as string[] }
    const flush = () => { const text = cur.lines.join(' ').trim(); if (text) out.push({ title: cur.title, sentences: text.match(/[^.]+\.?\s*/g) ?? [text] }) }
    for (const line of r.note.split('\n')) {
      const l = line.trim()
      if ((NOTE_SECTIONS as readonly string[]).includes(l)) { flush(); cur = { title: l, lines: [] } } else cur.lines.push(l)
    }
    flush()
    return out
  })()
  const isEvidence = (c: CodeRow | undefined, sen: string) => !!c && !!c.evidence && c.evidence.trim().length > 3 && sen.trim() === c.evidence.trim()
  const links = teammatesOf(r)
  const signedAt = r.signed ? new Date(r.signed.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
  const ghost = 'inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  const field = 'h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-800 focus:border-[#3346d3] focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10'

  return (
    <Page flow>
      <RecordLog ids={[r.id]} />
      <RecordHeader name={r.patientName} pill={<CodePill status={status} />}
        facts={[r.id, `MRN ${r.mrn}`, day(r.serviceDate), r.setting, r.department, r.provider]}
        teammates={links.length > 0 ? <TeammateTags links={links} labels /> : undefined} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="contents xl:flex xl:min-h-0 xl:flex-col xl:gap-4">
          {/* Doctor notes: editable in place */}
          <Card title="Doctor notes" sub={r.source === 'EHR' ? `From ${r.system}` : 'Uploaded by a coder'}
            right={noteEdit ? (
              <div className="flex items-center gap-2">
                <button type="button" className={ghost} onClick={() => setNoteEdit(null)}>Cancel</button>
                <Btn onClick={() => { editVisit(r.id, { provider: noteEdit.provider.trim(), department: noteEdit.department.trim() }, by); editNote(r.id, noteEdit.note, by); setNoteEdit(null); setReviewed(false); refresh() }}>Save</Btn>
              </div>
            ) : (
              <div className="flex items-center gap-1">
                {canCode && !failed && <button type="button" className={ghost} onClick={() => setNoteEdit({ note: r.note, provider: r.provider, department: r.department })}><Icon name="edit" className="text-[16px]" />Edit</button>}
                <button type="button" className={ghost} onClick={() => copy('note', r.note)}><Icon name={copied === 'note' ? 'check' : 'content_copy'} className="text-[16px]" />{copied === 'note' ? 'Copied' : 'Copy'}</button>
              </div>
            )}>
            {noteEdit ? (
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6 pb-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-[12px] font-medium text-slate-600">Provider<input className={cn(field, 'mt-1')} value={noteEdit.provider} onChange={(e) => setNoteEdit({ ...noteEdit, provider: e.target.value })} /></label>
                  <label className="text-[12px] font-medium text-slate-600">Department<input className={cn(field, 'mt-1')} value={noteEdit.department} onChange={(e) => setNoteEdit({ ...noteEdit, department: e.target.value })} /></label>
                </div>
                <label className="flex min-h-0 flex-1 flex-col text-[12px] font-medium text-slate-600">Notes
                  <textarea value={noteEdit.note} onChange={(e) => setNoteEdit({ ...noteEdit, note: e.target.value })} rows={7} aria-label="Doctor notes"
                    className="mt-1 min-h-[140px] w-full flex-1 resize-y rounded-xl border border-slate-200 bg-white px-4 py-3 text-[14px] font-normal leading-relaxed text-slate-800 focus:border-[#3346d3] focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10" />
                </label>
                <p className="text-[11.5px] text-slate-400">Saving keeps the codes as they are and is logged. Removes any e-signature, so the auditor signs again.</p>
              </div>
            ) : (<>
              {/* the note as a document: scrolls on its own so the codes stay in view next to it */}
              <div ref={docRef} className="relative max-h-[560px] min-h-0 flex-1 overflow-y-auto border-t border-slate-100 px-6 py-4">
                {/* the note as plain text, line breaks kept; only the selected code's sentence is softly highlighted */}
                {sections.map((s, i) => (
                  <p key={i} className="whitespace-pre-wrap pb-4 text-[13.5px] leading-[1.8] text-slate-700 last:pb-0">
                    {s.title !== 'NOTE' && <>{s.title}{'\n'}</>}
                    {s.sentences.map((sen, k) => {
                      const on = !failed && isEvidence(picked, sen)
                      return <span key={k} data-on={on || undefined} className={cn(on && 'rounded-[3px] bg-[#e8ebfd] text-slate-900')}>{sen}</span>
                    })}
                  </p>
                ))}
              </div>
              {!failed && picked && (
                <div className="shrink-0 border-t border-slate-100 px-6 py-2.5 text-[12px] text-slate-500">
                  Highlighted: the sentence behind <span className="font-mono font-semibold text-slate-700">{picked.code}</span>
                </div>
              )}
            </>)}
          </Card>
        </div>

        {/* Medical codes */}
        {failed ? (
          <Card title="Medical codes" sub="Cody couldn't code these notes.">
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
              <div className="flex gap-3 rounded-xl bg-red-50 px-4 py-3.5">
                <Icon name="error" className="mt-0.5 text-[20px] text-red-500" />
                <div>
                  <p className="text-[13.5px] font-semibold text-red-700">Coding failed</p>
                  <p className="mt-0.5 text-[13px] text-red-700/90">{r.result.failed}</p>
                </div>
              </div>
              <p className="text-[13px] text-slate-600">Ask the doctor for a complete note, or correct the notes below and check again.</p>
              <textarea value={draft ?? r.note} onChange={(e) => setDraft(e.target.value)} rows={8} aria-label="Doctor notes to check again"
                className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3 text-[13.5px] leading-relaxed text-slate-800 focus:border-[#3346d3] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#3346d3]/10" />
              <div className="flex justify-end"><Btn onClick={() => { recheck(r.id, draft ?? r.note); navigate('/cody') }}>Check again</Btn></div>
            </div>
          </Card>
        ) : (
          <Card title="Medical codes"
            sub={canCode ? 'Drag to reorder · the primary stays on top · changes save and are logged' : 'Suggested by Cody. Select a code to see where it comes from.'}
            right={rows.length > 0 && (
              <button type="button" className={ghost} onClick={() => setOpened(allOpen ? new Set([...openSet].filter((c) => !rows.some((r) => r.code === c))) : new Set([...openSet, ...rows.map((c) => c.code)]))}>
                <Icon name={allOpen ? 'unfold_less' : 'unfold_more'} className="text-[17px]" />{allOpen ? 'Collapse all' : 'Expand all'}
              </button>
            )}
            footer={
              <div className="shrink-0 border-t border-slate-100 bg-slate-50/60 px-6 py-3.5">
                {r.signed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2.5 text-[13px] text-slate-700">
                      <span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-500 text-white"><Icon name="check" className="text-[15px]" /></span>
                      <span><b className="font-semibold text-slate-900">Audited and e-signed</b> by {r.signed.by} · {signedAt}</span>
                    </p>
                    {status === 'coded' && !r.claimId && canCode && <Btn icon="send" onClick={() => { const id = sendToClara(r.id, by); refresh(); if (id) navigate(`/clara/claims/${id}`) }}>Send to Clara</Btn>}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[13px] font-semibold text-slate-900">Auditor review & e-sign</p>
                      <label className="mt-1 inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-slate-600">
                        <input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} className="h-4 w-4 rounded accent-[#3346d3]" />
                        I audited these codes against the notes and approve them
                      </label>
                    </div>
                    <Btn disabled={!reviewed} onClick={() => { signNote(r.id, by); refresh() }}>Apply e-signature</Btn>
                  </div>
                )}
              </div>
            }>
            {r.result.priorAuth && r.auth && status !== 'coded' && (
              <div className="mx-6 mb-3 flex items-center gap-3 rounded-xl bg-emerald-50 px-4 py-2.5">
                <Icon name="verified" className="text-[19px] text-emerald-600" />
                <p className="min-w-0 flex-1 text-[12.5px] text-emerald-900"><b className="font-semibold">Prior auth approved:</b> {r.auth.ref}{status === 'partially_coded' ? '. Run the final check to finish CPT coding.' : ''}</p>
                {status === 'partially_coded'
                  ? <Btn size="sm" onClick={() => { finalCheck(r.id); navigate('/cody') }}>Check</Btn>
                  : <button type="button" onClick={() => navigate(`/ari/requests/${r.auth!.requestId}`)} className="shrink-0 whitespace-nowrap text-[12.5px] font-semibold text-[#3346d3] hover:underline">Open in Ari →</button>}
              </div>
            )}
            {r.result.priorAuth && !r.auth && (
              <div className="mx-6 mb-3 flex items-center gap-3 rounded-xl bg-amber-50 px-4 py-2.5">
                <Icon name="pending_actions" className="text-[19px] text-amber-600" />
                <p className="min-w-0 flex-1 text-[12.5px] text-amber-900"><b className="font-semibold">Needs prior authorization:</b> {r.result.procedures.map((p) => p.name).join(', ')}</p>
                <button type="button" onClick={() => navigate(`/ari?source=${r.id}`)} className="shrink-0 whitespace-nowrap text-[12.5px] font-semibold text-[#3346d3] hover:underline">Open in Ari →</button>
              </div>
            )}

            {/* tabs */}
            <div role="tablist" aria-label="Code sets" className="mx-6 flex shrink-0 gap-6 border-b border-slate-200">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} title={t.hint} onClick={() => { setTab(t.id); setFind('') }}
                  className={cn('-mb-px inline-flex items-center gap-1.5 border-b-2 pb-2.5 pt-1 text-[13px] transition-colors',
                    tab === t.id ? 'border-[#3346d3] font-semibold text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800')}>
                  {t.label}
                  <span className={cn('rounded-full px-1.5 text-[11px] font-medium', tab === t.id ? 'bg-[#e8ebfd] text-[#3346d3]' : 'bg-slate-100 text-slate-500')}>{codes[t.id].length}</span>
                </button>
              ))}
            </div>

            <ul role="tabpanel" className="m-0 min-h-0 flex-1 list-none space-y-2 overflow-y-auto px-4 py-3">
              {rows.length === 0 && <li className="px-3 py-10 text-center text-[13px] text-slate-500">{EMPTY[tab]}</li>}
              {rows.map((c, i) => {
                const on = picked?.code === c.code
                const open = openSet.has(c.code)
                const canMove = movable(c)
                const primary = tab === 'cm' && c.kind === 'Primary'
                return (
                  <li key={c.code}
                    onDragOver={(e) => { if (dragging && dragging !== c.code && canMove) { e.preventDefault(); setOver(c.code) } }}
                    onDragLeave={() => setOver((o) => (o === c.code ? null : o))}
                    onDrop={(e) => drop(e, c.code)}
                    className={cn('rounded-xl border transition-all', dragging === c.code && 'opacity-40',
                      over === c.code ? 'border-[#3346d3] border-dashed' : on ? 'border-[#c9cff5] bg-[#f6f7fe]' : 'border-slate-200/80 bg-white hover:border-slate-300')}>
                    <div className="flex items-start gap-2 px-2 py-2.5">
                      {/* drag handle, or a lock on the primary code */}
                      {canCode ? (
                        canMove ? (
                          <span draggable role="button" tabIndex={0} aria-label={`Move ${c.code}: drag, or press the up and down arrow keys`} title="Drag to reorder (or use the arrow keys)"
                            onDragStart={(e) => { setDragging(c.code); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.code) }}
                            onDragEnd={() => { setDragging(null); setOver(null) }}
                            onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); move(c.code, i - 1) } if (e.key === 'ArrowDown') { e.preventDefault(); move(c.code, i + 1) } }}
                            className="mt-0.5 grid h-7 w-6 shrink-0 cursor-grab place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3346d3]/30 active:cursor-grabbing">
                            <Icon name="drag_indicator" className="text-[18px]" />
                          </span>
                        ) : <span className="mt-0.5 grid h-7 w-6 shrink-0 place-items-center text-slate-300" title="The primary diagnosis always stays on top"><Icon name="push_pin" className="text-[16px]" /></span>
                      ) : null}
                      <div role="button" tabIndex={0} aria-pressed={on} onClick={() => select(c.code)}
                        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(c.code) } }}
                        className="min-w-0 flex-1 cursor-pointer rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3346d3]/30">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[15px] font-semibold tracking-tight text-slate-900">{c.code}</span>
                          {tab === 'cm' && (primary
                            ? <span className="rounded-full bg-[#3346d3] px-2 py-px text-[10.5px] font-medium text-white">Primary</span>
                            : <span className="rounded-full border border-[#c9cff5] bg-white px-2 py-px text-[10.5px] font-medium text-[#3346d3]">Secondary</span>)}
                          {c.manual && <span className="rounded-full bg-amber-50 px-2 py-px text-[10.5px] font-medium text-amber-700">{c.phrase === 'Added by coder' ? 'Added by coder' : 'Changed by coder'}</span>}
                          {!open && <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-600">{c.desc}</span>}
                        </div>
                        {open && <p className="mt-0.5 text-[13.5px] leading-snug text-slate-700">{c.desc}</p>}
                        {open && c.phrase !== 'Added by coder' && <p className="mt-1 text-[12px] text-slate-400">Found in notes: “{c.phrase}”</p>}
                      </div>
                      <div className="flex shrink-0 items-start gap-2">
                        {c.manual ? <span className="pt-1 text-[11px] text-slate-400">manual</span> : (
                          <div className="w-[60px] pt-0.5 text-right" title="How closely the notes' wording fits the code. Not a probability; a coder reviews every code.">
                            <p className="text-[13.5px] font-semibold tabular-nums text-slate-900">{c.match}%</p>
                            {open && <><div className="ml-auto mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-100" title="Text match"><div className="h-full rounded-full bg-[#3346d3]" style={{ width: `${c.match}%` }} /></div>
                              <p className="mt-0.5 text-[10.5px] text-slate-400">match</p></>}
                          </div>
                        )}
                        <button type="button" onClick={() => toggle(c.code)} aria-expanded={open} aria-label={open ? `Collapse ${c.code}` : `Expand ${c.code}`} title={open ? 'Collapse' : 'Expand'}
                          className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                          <Icon name={open ? 'expand_less' : 'expand_more'} className="text-[20px]" />
                        </button>
                      </div>
                    </div>
                    {open && canCode && (
                      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-3 py-2 pl-10">
                        {tab === 'cm' && (
                          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5" role="group" aria-label={`${c.code} tag`}>
                            {(['Primary', 'Secondary'] as const).map((k) => (
                              <button key={k} type="button" aria-pressed={(c.kind ?? 'Secondary') === k} onClick={() => (c.kind ?? 'Secondary') !== k && setKind(c.code, k)}
                                className={cn('rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors', (c.kind ?? 'Secondary') === k ? 'bg-[#3346d3] text-white' : 'text-slate-600 hover:bg-slate-100')}>{k}</button>
                            ))}
                          </div>
                        )}
                        {canMove && <>
                          <button type="button" className={ghost} disabled={i <= (tab === 'cm' ? 1 : 0)} onClick={() => move(c.code, i - 1)} title="Move up"><Icon name="arrow_upward" className="text-[15px]" />Up</button>
                          <button type="button" className={ghost} disabled={i >= rows.length - 1} onClick={() => move(c.code, i + 1)} title="Move down"><Icon name="arrow_downward" className="text-[15px]" />Down</button>
                        </>}
                        <button type="button" className={ghost} onClick={() => { setChanging(changing === c.code ? null : c.code); setChangeFind('') }} aria-expanded={changing === c.code}>
                          <Icon name="edit" className="text-[15px]" />Change code
                        </button>
                        <button type="button" onClick={() => remove(c.code)} className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-[12.5px] font-medium text-red-600 hover:bg-red-50"><Icon name="delete" className="text-[16px]" />Remove</button>
                      </div>
                    )}
                    {changing === c.code && canCode && (
                      <div className="border-t border-slate-100 px-3 py-2.5 pl-10">
                        <p className="mb-1.5 text-[12px] text-slate-500">Change <b className="font-mono font-semibold text-slate-800">{c.code}</b> to another {SET_NAME[tab]} code. It keeps its place{tab === 'cm' ? ', its Primary/Secondary tag' : ''} and the sentence it came from; the change is logged.</p>
                        <div className="flex h-9 items-center gap-2 rounded-lg border border-[#3346d3] bg-white px-3 ring-4 ring-[#3346d3]/10">
                          <Icon name="search" className="text-[17px] text-slate-400" />
                          <input autoFocus value={changeFind} onChange={(e) => setChangeFind(e.target.value)} placeholder="Search the new code by code or name"
                            onKeyDown={(e) => { if (e.key === 'Enter' && changeOptions[0]) change(c.code, changeOptions[0]); if (e.key === 'Escape') setChanging(null) }}
                            aria-label={`New code for ${c.code}`} className="min-w-0 flex-1 bg-transparent text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none" />
                          <button type="button" onClick={() => setChanging(null)} className="text-[12px] font-medium text-slate-500 hover:text-slate-800">Cancel</button>
                        </div>
                        {changeFind.trim() && (
                          <ul className="m-0 mt-1 list-none rounded-lg border border-slate-200 bg-white p-1">
                            {changeOptions.length === 0 && <li className="px-3 py-2 text-[12.5px] text-slate-500">No matching {SET_NAME[tab]} code.</li>}
                            {changeOptions.map((o) => (
                              <li key={o.code}>
                                <button type="button" onClick={() => change(c.code, o)} className="flex w-full items-center gap-3 rounded-md px-3 py-1.5 text-left hover:bg-[#f6f7fe]">
                                  <span className="w-16 shrink-0 font-mono text-[13px] font-semibold text-slate-900">{o.code}</span>
                                  <span className="truncate text-[12.5px] text-slate-600">{o.desc}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {canCode && (
              <div className="relative shrink-0 px-4 pb-2">
                <div className="flex h-10 items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 focus-within:border-solid focus-within:border-[#3346d3] focus-within:ring-4 focus-within:ring-[#3346d3]/10">
                  <Icon name="add" className="text-[18px] text-slate-400" />
                  <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={`Add a ${SET_NAME[tab]} code: search by code or name`} aria-label={`Add a ${SET_NAME[tab]} code`}
                    onKeyDown={(e) => { if (e.key === 'Enter' && options[0]) add(options[0]) }}
                    className="min-w-0 flex-1 bg-transparent text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none" />
                </div>
                {find.trim() && (
                  <ul className="absolute inset-x-4 bottom-full z-10 m-0 mb-1 list-none overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                    {options.length === 0 && <li className="px-3 py-2 text-[12.5px] text-slate-500">No matching {SET_NAME[tab]} code.</li>}
                    {options.map((o) => (
                      <li key={o.code}>
                        <button type="button" onClick={() => add(o)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-[#f6f7fe]">
                          <span className="w-16 shrink-0 font-mono text-[13px] font-semibold text-slate-900">{o.code}</span>
                          <span className="truncate text-[12.5px] text-slate-600">{o.desc}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Card>
        )}
      </div>
    </Page>
  )
}
