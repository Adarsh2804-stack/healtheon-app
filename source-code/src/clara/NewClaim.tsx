/* Clara · New claim, entered by hand: patient (insurance fills in) → visit → diagnoses → services.
   Creating it opens the claim's preview, where it is reviewed and approved like any other claim. */
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Page } from '../admin/ui'
import { useMe } from '../admin/access'
import { inScope } from '../admin/scope'
import { codeCatalog } from '../cody/coding'
import { cptInfo } from '../ari/priorAuth'
import { usd } from '../ari/AriHome'
import { PATIENTS, PROVIDER_GROUPS, doctorsFor } from '../eva/frontdesk'
import { Btn, Heading } from '../eva/kit'
import { Dropdown, ErrorBox, fieldCls } from '../eva/ui'
import { day, todayIso } from '../eva/words'
import { cn } from '../utils/cn'
import { createClaim, fee, sameVisit, type NewClaim as Form } from './claims'
import { POS } from './ClaraRecord'

const LETTERS = 'ABCDEFGHIJKL'
const DOCTORS = PROVIDER_GROUPS.flatMap((g) => doctorsFor(g.npi).map((d) => ({ value: d, label: `${d} · ${g.specialty}`, specialty: g.specialty })))
const CM = codeCatalog('cm'), CPT = codeCatalog('cpt')
const opts = (list: { code: string; desc: string }[], used: string[]) => list.filter((c) => !used.includes(c.code)).map((c) => ({ value: c.code, label: `${c.code} · ${c.desc}` }))

function F({ id, label, children, className }: { id: string; label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <label htmlFor={id} className="text-[12.5px] font-medium text-slate-700">{label}</label>
      {children}
    </div>
  )
}
const Remove = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" aria-label={label} onClick={onClick} className="text-[12.5px] font-medium text-slate-500 hover:text-red-600 hover:underline">Remove</button>
)

export default function NewClaim() {
  const navigate = useNavigate()
  const { me, can } = useMe()
  const [f, setF] = useState<Form>({ patientId: '', memberId: '', serviceDate: '', pos: '11', provider: '', department: '', priorAuth: '', dx: [], lines: [] })
  const [err, setErr] = useState('')
  const set = (patch: Partial<Form>) => { setF((x) => ({ ...x, ...patch })); setErr('') }
  const setLine = (i: number, patch: Partial<Form['lines'][number]>) => set({ lines: f.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) })

  const p = PATIENTS.find((x) => x.id === f.patientId)
  const total = f.lines.reduce((s, l) => s + l.units * l.charge, 0)
  const authFor = f.lines.filter((l) => cptInfo(l.code)).map((l) => l.code)

  if (!can('claims', 'edit')) return <Page><ErrorBox>Your role can look at claims but can&apos;t create them.</ErrorBox></Page>

  function removeDx(i: number) {
    // later diagnoses move up a letter, so each line keeps pointing at the same diagnosis
    const move = (L: string) => { const k = LETTERS.indexOf(L); return k === i ? '' : k > i ? LETTERS[k - 1] : L }
    set({ dx: f.dx.filter((_, k) => k !== i), lines: f.lines.map((l) => ({ ...l, pointers: l.pointers.map(move).filter(Boolean) })) })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const m: string[] = []
    if (!p) m.push('Patient')
    if (p && !f.memberId.trim()) m.push('Member ID')
    if (!f.serviceDate) m.push('Visit date')
    if (!f.provider) m.push('Doctor')
    if (!f.dx.length) m.push('at least one diagnosis')
    if (!f.lines.length) m.push('at least one service')
    if (m.length) return setErr(`Please fill in: ${m.join(', ')}.`)
    if (f.serviceDate > todayIso()) return setErr('The visit date can’t be in the future.')
    const bad = f.lines.find((l) => !l.pointers.length || l.units < 1 || l.charge <= 0)
    if (bad) return setErr(`${bad.code} needs units, a charge and at least one diagnosis.`)
    const taken = sameVisit(p!.mrn, f.serviceDate)
    if (taken) return setErr(taken)
    const c = createClaim(f, me?.name ?? 'Medical biller')
    if (c) navigate(`/clara/claims/${c.id}`)
    else setErr('This patient has no insurance on file. Check eligibility in EVA first.')
  }

  return (
    <Page flow intro={<Link to="/clara" className="text-[13px] font-medium text-[#3346d3] hover:underline">← Back to claims</Link>}>
      <form onSubmit={submit} noValidate className="flex flex-col rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-5 px-5 py-4">
          <section className="flex flex-col gap-3">
            <Heading>Patient and insurance</Heading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <F id="nc-patient" label="Patient *" className="sm:col-span-2">
                <Dropdown id="nc-patient" value={f.patientId} onChange={(v) => set({ patientId: v, memberId: PATIENTS.find((x) => x.id === v)?.card?.memberId ?? '' })}
                  placeholder="Select or search patient" searchPlaceholder="Name, MRN or date of birth"
                  options={PATIENTS.filter((x) => x.card && inScope(x.mrn)).map((x) => ({ value: x.id, label: `${x.first} ${x.last} · MRN ${x.mrn} · born ${day(x.dob)}` }))} />
              </F>
              <F id="nc-payer" label="Payer"><input id="nc-payer" readOnly value={p?.card?.payerName ?? ''} placeholder="Fills in from the patient" className={cn(fieldCls, 'bg-slate-50')} /></F>
              <F id="nc-member" label="Member ID *"><input id="nc-member" value={f.memberId} onChange={(e) => set({ memberId: e.target.value })} className={fieldCls} /></F>
            </div>
          </section>
          <hr className="border-slate-200" />
          <section className="flex flex-col gap-3">
            <Heading>Visit</Heading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <F id="nc-date" label="Visit date *"><input id="nc-date" type="date" max={todayIso()} value={f.serviceDate} onChange={(e) => set({ serviceDate: e.target.value })} className={fieldCls} /></F>
              <F id="nc-doctor" label="Doctor *"><Dropdown id="nc-doctor" value={f.provider} onChange={(v) => set({ provider: v, department: DOCTORS.find((d) => d.value === v)?.specialty ?? '' })} placeholder="Select the doctor" searchPlaceholder="Doctor or speciality" options={DOCTORS} /></F>
              <F id="nc-pos" label="Place of service *"><Dropdown id="nc-pos" value={f.pos} onChange={(v) => set({ pos: v })} options={Object.entries(POS).map(([value, label]) => ({ value, label }))} /></F>
              <F id="nc-auth" label={authFor.length ? `Prior auth number (${authFor.join(', ')} needs one)` : 'Prior auth number'}><input id="nc-auth" value={f.priorAuth} onChange={(e) => set({ priorAuth: e.target.value })} className={fieldCls} /></F>
            </div>
          </section>
          <hr className="border-slate-200" />
          <section className="flex flex-col gap-3">
            <Heading>Diagnoses · ICD-10-CM</Heading>
            {f.dx.map((d, i) => (
              <div key={d.code} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-[13px]">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-[11.5px] font-semibold text-slate-600">{LETTERS[i]}</span>
                <p className="min-w-0 flex-1 text-slate-800"><b className="mr-2 font-mono font-semibold">{d.code}</b>{d.desc}{i === 0 && <span className="ml-2 text-[11.5px] text-slate-500">Primary</span>}</p>
                <Remove label={`Remove ${d.code}`} onClick={() => removeDx(i)} />
              </div>
            ))}
            {f.dx.length < 12 && <div className="w-full max-w-[520px]"><Dropdown id="nc-dx" value="" placeholder={f.dx.length ? 'Add another diagnosis' : 'Add the primary diagnosis'} searchPlaceholder="Code or description" options={opts(CM, f.dx.map((d) => d.code))}
              onChange={(v) => { const c = CM.find((x) => x.code === v); if (c) set({ dx: [...f.dx, c], lines: f.lines.map((l) => (l.pointers.length ? l : { ...l, pointers: ['A'] })) }) }} /></div>}
          </section>
          <hr className="border-slate-200" />
          <section className="flex flex-col gap-3">
            <Heading right={<span className="text-[13px] font-semibold text-slate-900">Total {usd(total)}</span>}>Services · CPT</Heading>
            {f.lines.map((l, i) => (
              <div key={l.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-200 px-3 py-2 text-[13px]">
                <p className="min-w-[200px] flex-1 text-slate-800"><b className="mr-2 font-mono font-semibold">{l.code}</b>{l.desc}</p>
                <label className="flex items-center gap-1.5 text-[12px] text-slate-500">Units<input type="number" min={1} value={l.units} onChange={(e) => setLine(i, { units: Math.max(0, Math.floor(Number(e.target.value) || 0)) })} className={cn(fieldCls, 'w-16')} /></label>
                <label className="flex items-center gap-1.5 text-[12px] text-slate-500">Charge $<input type="number" min={1} value={l.charge} onChange={(e) => setLine(i, { charge: Math.max(0, Number(e.target.value) || 0) })} className={cn(fieldCls, 'w-24')} /></label>
                <span className="flex flex-wrap items-center gap-1 text-[12px] text-slate-500">For diagnosis
                  {f.dx.map((d, k) => { const L = LETTERS[k], on = l.pointers.includes(L); return (
                    <button key={L} type="button" aria-pressed={on} title={`${d.code} ${d.desc}`} onClick={() => setLine(i, { pointers: on ? l.pointers.filter((x) => x !== L) : [...l.pointers, L].sort() })}
                      className={cn('h-6 w-6 rounded-md border text-[11.5px] font-semibold', on ? 'border-[#3346d3] bg-[#3346d3] text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300')}>{L}</button>
                  ) })}
                  {!f.dx.length && <span className="text-slate-400">add one above</span>}
                </span>
                <Remove label={`Remove ${l.code}`} onClick={() => set({ lines: f.lines.filter((_, k) => k !== i) })} />
              </div>
            ))}
            <div className="w-full max-w-[520px]"><Dropdown id="nc-cpt" value="" placeholder={f.lines.length ? 'Add another service' : 'Add the first service'} searchPlaceholder="CPT code or description" options={opts(CPT, f.lines.map((l) => l.code))}
              onChange={(v) => { const c = CPT.find((x) => x.code === v); if (c) set({ lines: [...f.lines, { ...c, units: 1, charge: fee(c.code), pointers: f.dx.length ? ['A'] : [] }] }) }} /></div>
          </section>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-b-lg border-t border-slate-200 bg-slate-50 px-5 py-3">
          <Btn type="submit">Create claim</Btn>
          <Btn variant="ghost" onClick={() => navigate('/clara')}>Cancel</Btn>
          {err && <p role="alert" className="ml-2 text-[12.5px] text-red-600">{err}</p>}
        </div>
      </form>
    </Page>
  )
}
