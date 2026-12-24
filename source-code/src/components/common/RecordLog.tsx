/* A record's own audit log. A "Record log" button with the entry count sits in the record header, top right,
   next to the record's actions; it opens the full history in a side panel, newest first.
   Read from the platform Audit Log, so the two always agree. */
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useAudit } from '../../admin/audit'
import { cn } from '../../utils/cn'

const when = (at: number) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** ids: this record's id plus any linked ids (claim, request, case) whose entries belong here too. */
export function RecordLog({ ids }: { ids: (string | undefined | null)[]; className?: string }) {
  const entries = useAudit((s) => s.entries)
  const keys = ids.filter(Boolean) as string[]
  const rows = useMemo(() => entries.filter((e) => keys.some((k) => e.target.startsWith(k) || e.target.includes(` ${k}`) || e.detail.includes(k))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [entries, keys.join()])
  const [open, setOpen] = useState(false)
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  // the header renders its slot a moment after this page mounts
  useEffect(() => {
    let id = 0
    const find = () => { const s = document.getElementById('record-log-slot'); if (s) setSlot(s); else id = requestAnimationFrame(find) }
    find()
    return () => cancelAnimationFrame(id)
  }, [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  const isManual = (a: string) => /by hand|edited/i.test(a)
  const dot = (e: { outcome?: string; action: string }) => e.outcome === 'Failed' ? 'bg-red-500' : isManual(e.action) ? 'bg-amber-500' : 'bg-[#3346d3]'

  const button = (
    <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
      className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-[12.5px] font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50">
      <span className="material-symbols-outlined text-[18px] text-slate-500" aria-hidden="true">history</span>
      Record log
      <span className="rounded-full bg-slate-100 px-1.5 text-[11px] font-semibold text-slate-600">{rows.length}</span>
    </button>
  )

  const panel = open && (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Record log">
      <div className="absolute inset-0 bg-slate-900/20" onClick={() => setOpen(false)} />
      <aside className="relative flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-slate-900">Record log <span className="ml-1 text-[13px] font-normal text-slate-400">{rows.length}</span></h2>
            <p className="mt-0.5 text-[12px] text-slate-500">Every action on this record, newest first. Also in the Audit Log.</p>
          </div>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </header>
        <ol className="m-0 min-h-0 flex-1 list-none overflow-y-auto px-7 py-5">
          {rows.length === 0 && <li className="text-[13px] text-slate-500">No actions logged yet.</li>}
          {rows.map((e) => (
            <li key={e.id} className="relative flex gap-3 border-l border-slate-200 pb-4 pl-4 last:pb-0">
              <span className={cn('absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full ring-2 ring-white', dot(e))} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-slate-800">
                  <b className="font-semibold">{e.action}</b>
                  {isManual(e.action) && <span className="ml-2 rounded-full bg-amber-50 px-1.5 py-px text-[10.5px] font-medium text-amber-700">Manual</span>}
                  {e.outcome === 'Failed' && <span className="ml-2 rounded-full bg-red-50 px-1.5 py-px text-[10.5px] font-medium text-red-600">Failed</span>}
                </p>
                {e.detail && <p className="mt-0.5 text-[12.5px] text-slate-600">{e.detail}</p>}
                <p className="mt-0.5 text-[11.5px] text-slate-400">{when(e.at)} · {e.user}{e.role ? ` (${e.role})` : ''}</p>
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </div>
  )

  return <>{slot && createPortal(button, slot)}{panel && createPortal(panel, document.body)}</>
}
