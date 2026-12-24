/* Cody landing: doctor notes waiting for coding. ID | Patient (name, MRN) | Service date | Setting | Source | Teammates | Status | Actions.
   Pending rows have no preview: just a Check button. Coded and Partially coded rows open the preview. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Icon, Page, Panel, Pill, type Tone } from '../admin/ui'
import { useMe } from '../admin/access'
import { sendToClara } from '../clara/claims'
import { Btn, Tabs } from '../eva/kit'
import { Dropdown, FormField, fieldCls } from '../eva/ui'
import { Pager, usePaged } from '../components/common/Pager'
import { PATIENTS, todayIso } from '../eva/frontdesk'
import { day } from '../eva/words'
import { cn } from '../utils/cn'
import { TEAMMATE_INFO, TeammateAvatar } from '../components/common/TeammateAvatar'
import { STATUS_WORD, finalCheck, needsPerson, recheck, type TeammateLink, check, list, pullFromEhr, readNoteFile, statusOf, upload, type CodeStatus, type NoteFormat } from './coding'
import { teammatesOf } from './teammates'

export const CODE_TONE: Record<CodeStatus, Tone> = { procedure_pending: 'neutral', in_progress: 'info', verifying: 'info', partially_coded: 'warn', coded: 'good', failed: 'bad' }
export function CodePill({ status }: { status: CodeStatus }) {
  return <Pill tone={CODE_TONE[status]} dot>{STATUS_WORD[status]}</Pill>
}
/** Lists the dashboard opens that a single status can't describe. */
const VIEWS: Record<string, string> = {
  esign: 'Waiting for auditor e-sign', todo: 'To do: waiting for you', moving: 'In progress', done: 'Done: sent to Clara',
}
export const hasPreview = (s: CodeStatus) => s === 'coded' || s === 'partially_coded' || s === 'failed'

/** Linked teammates, shown with their portraits. Hover for how that teammate's part stands; click to open it.
    With `labels`, each portrait is followed by its name and status (used in the preview header). */
export function TeammateTags({ links, labels }: { links: TeammateLink[]; labels?: boolean }) {
  const navigate = useNavigate()
  if (links.length === 0) return <span className="text-slate-400">—</span>
  const name = (l: TeammateLink) => TEAMMATE_INFO[l.id].name
  if (labels) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2">
        {links.map((l) => (
          <button key={l.id} type="button" title={`${name(l)} · ${l.label}: ${l.detail}`} onClick={(e) => { e.stopPropagation(); navigate(l.to) }}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white py-0.5 pl-0.5 pr-3 text-[12px] text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50">
            <TeammateAvatar id={l.id} size={24} /><span><b className="font-semibold text-slate-800">{name(l)}</b> · {l.label}</span>
          </button>
        ))}
      </span>
    )
  }
  const last = links[links.length - 1]
  const toneText = { good: 'text-emerald-700', warn: 'text-amber-700', bad: 'text-rose-700', info: 'text-slate-600' }[last.tone]
  return (
    <span className="inline-flex items-center gap-2">
    <span className="inline-flex shrink-0 items-center -space-x-1.5">
      {links.map((l) => (
        <button key={l.id} type="button" title={`${name(l)} · ${l.label}: ${l.detail}`} aria-label={`${name(l)}: ${l.label}, ${l.detail}`}
          onClick={(e) => { e.stopPropagation(); navigate(l.to) }}
          className="relative rounded-full ring-2 ring-white transition-transform hover:z-10 hover:-translate-y-0.5 focus:z-10 focus:outline-none focus-visible:ring-[#3346d3]/50">
          <TeammateAvatar id={l.id} size={24} />
        </button>
      ))}
    </span>
    <span className="text-[11.5px] leading-tight"><span className="text-slate-500">{name(last)} · </span><span className={cn('font-medium', toneText)}>{last.label}</span></span>
    </span>
  )
}

export function CodyNav() {
  return <Tabs items={[{ id: 'notes', label: 'Doctor notes', to: '/cody', end: true }, { id: 'ask', label: 'Ask Cody', to: '/cody/ask' }]} />
}

type Filter = '' | CodeStatus
const FILTERS: { value: Filter; label: string }[] = [
  { value: '', label: 'All statuses' }, { value: 'procedure_pending', label: 'Pending' }, { value: 'in_progress', label: 'In progress' }, { value: 'verifying', label: 'Verifying' },
  { value: 'partially_coded', label: 'Partially coded' }, { value: 'coded', label: 'Coded' }, { value: 'failed', label: 'Failed' },
]

export default function CodyHome() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [tick, setTick] = useState(0)
  const [filter, setFilter] = useState<Filter>(() => (FILTERS.some((f) => f.value === params.get('status')) ? (params.get('status') as Filter) : ''))
  const [q, setQ] = useState('')
  const [uploadOpen, setUploadOpen] = useState(params.get('upload') === '1')
  const [toast, setToast] = useState('')
  const { me } = useMe()

  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 1500); return () => clearInterval(t) }, [])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t) }, [toast])

  const rows = useMemo(() => list().map((r) => ({ ...r, status: statusOf(r) })), [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const view = params.get('view') ?? ''
  const viewLabel = VIEWS[view]
  const inView = (r: (typeof rows)[number]) =>
    view === 'esign' ? (r.status === 'coded' || r.status === 'partially_coded') && !r.signed
    : view === 'todo' ? needsPerson(r)
    : view === 'moving' ? !needsPerson(r) && r.status !== 'coded' && r.status !== 'failed'
    : view === 'done' ? !needsPerson(r) && r.status === 'coded'
    : true
  const shown = rows.filter((r) => inView(r) && (!filter || r.status === filter) &&
    (!q.trim() || `${r.id} ${r.patientName} ${r.mrn}`.toLowerCase().includes(q.trim().toLowerCase())))
  const { pageItems, pagerProps, setPage } = usePaged(shown)
  useEffect(() => setPage(1), [filter, q, view, setPage])

  const open = (id: string, s: CodeStatus) => { if (hasPreview(s)) navigate(`/cody/records/${id}`) }
  // the address decides the filter, so Back or a link from another list never leaves an old one on
  const urlStatus = params.get('status') ?? ''
  useEffect(() => setFilter(FILTERS.some((f) => f.value === urlStatus) ? (urlStatus as Filter) : ''), [urlStatus])
  const pickFilter = (v: Filter) => { setFilter(v); setParams(v ? { status: v } : {}) }

  const th = 'whitespace-nowrap px-3 py-2.5 text-left text-[12px] font-medium text-slate-500'
  return (
    <Page>
      <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-3">
        <div className="max-w-full flex-1"><CodyNav /></div>
        <div className="mb-2 ml-auto flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={() => { const n = pullFromEhr(); setTick((x) => x + 1); setToast(`${n} new doctor note${n === 1 ? '' : 's'} pulled from the EHR`) }}>Pull from EHR</Btn>
          <Btn onClick={() => setUploadOpen(true)}>Upload doctor notes</Btn>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative">
          <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[17px] text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search ID, patient or MRN" aria-label="Search doctor notes"
            className="h-9 w-64 rounded-md border border-slate-300 bg-white pl-8 pr-3 text-[13px] focus:border-[#3346d3] focus:outline-none" />
        </div>
        <div className="w-[200px]">
          <Dropdown value={filter} onChange={(v) => pickFilter(v as Filter)} searchPlaceholder="Search status"
            options={FILTERS.map((f) => ({ value: f.value, label: `${f.label} (${rows.filter((r) => !f.value || r.status === f.value).length})` }))} />
        </div>
        {viewLabel && (
          <span className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#c9cff5] bg-[#eef0fd] pl-3 pr-1.5 text-[12.5px] font-medium text-[#3346d3]">
            {viewLabel}
            <button type="button" aria-label={`Clear filter: ${viewLabel}`} onClick={() => setParams({})} className="grid h-6 w-6 place-items-center rounded hover:bg-white">
              <Icon name="close" className="text-[16px]" />
            </button>
          </span>
        )}
        {toast && <span role="status" className="ml-auto rounded-md bg-emerald-50 px-3 py-1.5 text-[12.5px] font-medium text-emerald-700">{toast}</span>}
      </div>
      <Panel className="min-h-0 flex-1" bodyClass="flex min-h-0 flex-1 flex-col p-0">
        <div className="min-h-0 flex-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px] rt-md-4 rt-md-5 rt-md-6 rt-sm-1 rt-sm-3">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr>
                <th className={th}>ID</th><th className={th}>Patient</th><th className={th}>Service date</th>
                <th className={th}>Setting</th><th className={th}>Source</th><th className={th}>Teammates</th><th className={th}>Status</th><th className={cn(th, 'text-right')}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-[13px] text-secondary">No doctor notes here. Use “Pull from EHR” or “Upload doctor notes”.</td></tr>
              )}
              {pageItems.map((r) => {
                const clickable = hasPreview(r.status)
                return (
                  <tr key={r.id} tabIndex={clickable ? 0 : -1}
                    onClick={() => open(r.id, r.status)} onKeyDown={(e) => { if (e.key === 'Enter') open(r.id, r.status) }}
                    className={cn('border-b border-[#f1f2f6] last:border-0', clickable && 'cursor-pointer hover:bg-[#f6f7fe] focus:bg-[#f6f7fe] focus:outline-none')}>
                    <td className="whitespace-nowrap px-3 py-2 font-medium text-slate-900">{r.id}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 leading-tight"><div className="text-slate-800">{r.patientName}</div><div className="text-[11px] text-slate-500">MRN {r.mrn}</div></td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{day(r.serviceDate)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600" title={clickable ? undefined : 'Known after the check'}>{clickable && r.setting ? r.setting : <span className="text-slate-400">—</span>}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600" title={r.source === 'EHR' ? `From ${r.system}` : 'Uploaded by a coder'}>{r.source === 'EHR' ? 'EHR' : 'Upload'}</td>
                    <td className="whitespace-nowrap px-3 py-2"><TeammateTags links={teammatesOf(r)} /></td>
                    <td className="whitespace-nowrap px-3 py-2"><CodePill status={r.status} /></td>
                    <td className="whitespace-nowrap px-3 py-2 text-right" onClick={(e) => e.stopPropagation()}>
                      {r.status === 'procedure_pending' && <Btn size="sm" onClick={() => { check(r.id); setTick((x) => x + 1) }}>Check</Btn>}
                      {(r.status === 'verifying' || r.status === 'in_progress') && <span className="text-[12.5px] text-secondary">Cody is coding…</span>}
                      {r.status === 'failed' && <button type="button" className="mr-3 text-[12.5px] font-medium text-[#3346d3] hover:underline" onClick={() => { recheck(r.id); setTick((x) => x + 1) }}>Check again</button>}
                      {r.status === 'partially_coded' && r.auth && <Btn size="sm" className="mr-3" onClick={() => { finalCheck(r.id); setTick((x) => x + 1); setToast(`${r.id}: final coding started`) }}>Check</Btn>}
                      {r.status === 'coded' && !r.claimId && <Btn size="sm" variant="soft" className="mr-3" onClick={() => { const id = sendToClara(r.id, me?.name ?? 'Medical coder'); setTick((x) => x + 1); if (id) setToast(`${r.id} sent to Clara as claim ${id}`) }}>Send to Clara</Btn>}
                      {clickable && <button type="button" onClick={() => open(r.id, r.status)} className="text-[12.5px] font-medium text-[#3346d3] hover:underline">View</button>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 px-4 pb-3"><Pager {...pagerProps} noun="notes" /></div>
      </Panel>
      {uploadOpen && <UploadDialog onClose={() => { setUploadOpen(false); if (params.get('upload')) setParams({}) }}
        onDone={(id) => { setUploadOpen(false); setParams({}); setTick((x) => x + 1); setToast(`${id} added as Pending`) }} />}
    </Page>
  )
}

/** Manual upload: pick the patient, the visit, and the doctor's notes (a FHIR JSON/XML file or pasted text). */
function UploadDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const { me } = useMe()
  const [patientId, setPatientId] = useState('')
  const [serviceDate, setServiceDate] = useState(todayIso())
  const [provider, setProvider] = useState('')
  const [department, setDepartment] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<{ name: string; format: NoteFormat } | null>(null)
  const [tried, setTried] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])

  const pickFile = async (f: File | undefined) => {
    if (!f) return
    const text = await f.text()
    const r = readNoteFile(text, f.name)
    setNote(r.note); setFile({ name: f.name, format: r.format })
  }
  const missing = { patientId: !patientId, serviceDate: !serviceDate, note: note.trim().length < 10 }
  const save = () => {
    setTried(true)
    if (Object.values(missing).some(Boolean)) return
    const r = upload({ patientId, serviceDate, provider: provider || 'Not stated', department: department || 'General medicine', note, fileName: file?.name, format: file?.format ?? 'Text' }, me?.name ?? 'Medical Coder')
    onDone(r.id)
  }
  const err = (k: keyof typeof missing) => tried && missing[k]

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/30 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="up-title" className="flex max-h-[90vh] w-full max-w-[560px] flex-col rounded-lg bg-white shadow-xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 id="up-title" className="text-[16px] font-semibold text-slate-900">Upload doctor notes</h2>
          <p className="mt-0.5 text-[13px] text-slate-500">The record is added as Pending. Click Check on it when you're ready.</p>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 py-4">
          <FormField id="up-patient" label="Patient" required>
            <Dropdown id="up-patient" value={patientId} onChange={setPatientId} invalid={err('patientId')} searchPlaceholder="Search name or MRN"
              options={PATIENTS.map((p) => ({ value: p.id, label: `${p.first} ${p.last} · MRN ${p.mrn}` }))} />
          </FormField>
          <FormField id="up-date" label="Service date" required>
              <input id="up-date" type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} aria-invalid={err('serviceDate')} className={cn(fieldCls, 'w-[200px]')} />
            </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField id="up-provider" label="Doctor">
              <input id="up-provider" value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="e.g. Dr. Mei Chen" className={fieldCls} />
            </FormField>
            <FormField id="up-dept" label="Department">
              <input id="up-dept" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Orthopedics" className={fieldCls} />
            </FormField>
          </div>
          <FormField id="up-note" label="Doctor notes" required hint="Upload a FHIR file (.json or .xml) or paste the notes">
            <div className="flex items-center gap-2">
              <input ref={fileRef} type="file" accept=".json,.xml,.txt" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
              <Btn variant="ghost" size="sm" onClick={() => fileRef.current?.click()}>Choose file</Btn>
              <span className="truncate text-[12.5px] text-slate-500">{file ? `${file.name} · ${file.format}` : 'No file chosen'}</span>
            </div>
            <textarea id="up-note" value={note} onChange={(e) => setNote(e.target.value)} rows={6} aria-invalid={err('note')}
              placeholder="Notes appear here after you choose a file, or paste them"
              className={cn(fieldCls, 'mt-2 h-auto resize-y py-2 leading-relaxed')} />
          </FormField>
          {tried && Object.values(missing).some(Boolean) && <p className="text-[12.5px] text-red-600">Fill in the patient, service date and the doctor notes.</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn onClick={save}>Add record</Btn>
        </div>
      </div>
    </div>
  )
}
