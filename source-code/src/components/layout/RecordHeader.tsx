import { useLayoutEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/* The record's summary (patient, status, key facts, linked teammates and record actions), drawn in the
   page title row beside the back button and title. Keeping it out of the page body leaves more room for
   the cards below, such as the doctor notes. */
export function RecordHeader({ name, pill, facts, teammates, actions }: {
  name: string; pill?: ReactNode; facts: (string | undefined | null | false)[]; teammates?: ReactNode; actions?: ReactNode
}) {
  const [el, setEl] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => { setEl(document.getElementById('page-title-slot')) }, [])
  const list = facts.filter(Boolean) as string[]
  /* left: who and what (name, status, facts, linked teammates); right: the record's actions, always top right */
  const body = (
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2 sm:flex-nowrap">
      <div className="min-w-0 flex-1 max-sm:basis-full">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="truncate text-[22px] font-semibold leading-tight text-slate-900">{name}</h1>
          {pill}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[12.5px] text-slate-500">
          {list.map((f, i) => <span key={f + i} className="inline-flex items-center gap-2.5">{i > 0 && <span className="h-1 w-1 rounded-full bg-slate-300" />}{f}</span>)}
        </p>
        {teammates && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Linked</span>
            {teammates}
          </div>
        )}
      </div>
      {/* the record log button sits here too (RecordLog renders into #record-log-slot) */}
      <div className="flex flex-wrap items-center gap-2 sm:shrink-0 sm:justify-end"><div id="record-log-slot" className="contents" />{actions}</div>
    </div>
  )
  return el ? createPortal(body, el) : null
}
