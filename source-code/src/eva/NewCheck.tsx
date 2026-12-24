/* EVA · Check eligibility (Receptionist). Chosen first: new or existing patient. Then one plain form:
   insurance card (or SSN look-up) → patient → whose plan → visit → complaint (AI suggests departments
   and type of care) → Check, which sends the 270 to the clearinghouse. */
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Page } from '../admin/ui'
import { useMe } from '../admin/access'
import { useLookupValues } from '../admin/lookups'
import { cn } from '../utils/cn'
import {
  PATIENTS, check, draftFromPatient, fmtSsn,
  get, lookupSsn, newDraft, onlyDigits, save, triage, update, type Draft, type Tagged,
  TIME_SLOTS, doctorsFor, timeLabel,
} from './frontdesk'
import { Btn, Heading, Radios } from './kit'
import { CheckReview } from './CheckReview'
import { Dropdown, TagSelect, fieldCls } from './ui'
import { day, todayIso } from './words'

function Field({ id, label, required, ai, hint, children, className }: { id?: string; label: string; required?: boolean; ai?: boolean; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <label htmlFor={id} className="text-[12.5px] font-medium text-slate-700">
        {label}{required && <span className="text-red-600"> *</span>}
        {hint && <span className="font-normal text-slate-400"> · {hint}</span>}
        {ai && <span className="ml-1.5 text-[11px] font-medium text-[#3346d3]">filled by AI</span>}
      </label>
      {children}
    </div>
  )
}

const Divider = () => <hr className="border-slate-200" />

export default function NewCheck() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const editId = params.get('draft')
  const typeParam = params.get('type') as 'new' | 'existing' | null
  const { me } = useMe()
  // dropdown lists come from Lookups (clearinghouse, EHR or manual)
  const payers = useLookupValues('EVA_PAYER'), groups = useLookupValues('EVA_PROVIDER_GROUP'), relations = useLookupValues('EVA_RELATIONSHIP')
  const genders = useLookupValues('EVA_GENDER'), departments = useLookupValues('EVA_DEPARTMENT'), careTypes = useLookupValues('EVA_TYPE_OF_CARE')
  const [d, setD] = useState<Draft>(() => {
    const a = editId ? get(editId) : null
    return a ? structuredClone(a.draft) : { ...newDraft(), patientType: typeParam ?? 'new' }
  })
  const [tried, setTried] = useState(false)
  const [review, setReview] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aiFilled, setAiFilled] = useState<Set<string>>(new Set())
  const [ssnState, setSsnState] = useState<'idle' | 'looking' | 'found' | 'none'>('idle')
  const [ssnNote, setSsnNote] = useState('')
  const [triaging, setTriaging] = useState(false)
  const lastComplaint = useRef(d.complaint)
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const human = (k: string) => setAiFilled((s) => { if (!s.has(k)) return s; const n = new Set(s); n.delete(k); return n })

  // follow ?type= when the receptionist picks from the chooser on this page
  useEffect(() => { if (typeParam && !editId) setD((x) => (x.patientType === typeParam ? x : { ...newDraft(), patientType: typeParam })) }, [typeParam, editId])

  function pickExisting(id: string) {
    const p = PATIENTS.find((x) => x.id === id)
    if (!p) return
    setAiFilled(new Set()); setSsnState('idle')
    setD((x) => ({ ...draftFromPatient(p), npi: x.npi, visitDate: x.visitDate, complaint: x.complaint, departments: x.departments, care: x.care }))
  }

  // no card: EVA finds the patient and coverage by SSN
  useEffect(() => {
    if (d.hasCard) return
    const digits = onlyDigits(d.ssn)
    if (digits.length !== 9) { setSsnState('idle'); return }
    let alive = true
    setSsnState('looking')
    lookupSsn(digits).then((hit) => {
      if (!alive) return
      if (!hit) { setSsnState('none'); setSsnNote('No match for this SSN. Enter the patient\'s details below.'); return }
      setSsnState('found')
      setSsnNote(`${hit.first} ${hit.last} · ${hit.card?.payerName ?? 'no plan'}${hit.card ? ` · member ${hit.card.memberId}` : ''}`)
      setD((x) => ({
        ...x, first: hit.first, middle: hit.middle, last: hit.last, dob: hit.dob, gender: hit.gender, ssnFilled: true,
        card: hit.card ?? x.card, patientId: hit.existing?.id ?? x.patientId,
        selfPlan: !hit.holder, holder: hit.holder ?? x.holder,
      }))
      setAiFilled(new Set(['first', 'middle', 'last', 'dob', 'gender']))
    })
    return () => { alive = false }
  }, [d.ssn, d.hasCard])

  // complaint: AI suggests departments and type of care
  useEffect(() => {
    const text = d.complaint.trim()
    if (text.length < 6 || text === lastComplaint.current.trim()) return
    const t = setTimeout(() => {
      setTriaging(true)
      triage(text).then((s) => {
        lastComplaint.current = text
        setTriaging(false)
        const merge = (mine: Tagged[], ai: Tagged[]) => {
          const manual = mine.filter((m) => !m.ai)
          const added = ai.filter((a) => !manual.some((m) => m.label === a.label))
          const hasPrimary = manual.some((m) => m.tag === 'primary')
          return [...manual, ...added].map((o) => (hasPrimary && o.ai ? { ...o, tag: 'secondary' as const } : o))
        }
        // AI only suggests values that are active in Lookups
        const okDept = new Set(departments.map((v) => v.label)), okCare = new Set(careTypes.map((v) => v.label))
        setD((x) => ({ ...x, departments: merge(x.departments, s.departments.filter((v) => okDept.has(v.label))), care: merge(x.care, s.care.filter((v) => okCare.has(v.label))) }))
      })
    }, 900)
    return () => clearTimeout(t)
  }, [d.complaint])

  const missing = useMemo(() => {
    const m: string[] = []
    if (d.patientType === 'existing' && !d.patientId) m.push('Patient')
    if (d.hasCard ? !(d.card.payerId && d.card.memberId.trim()) : onlyDigits(d.ssn).length !== 9) m.push(d.hasCard ? 'Insurance payer and member ID' : 'SSN')
    if (!d.first.trim() || !d.last.trim()) m.push('First and last name')
    if (!d.dob) m.push('Date of birth')
    if (!d.selfPlan && !(d.holder.relation && d.holder.first.trim() && d.holder.last.trim() && d.holder.dob)) m.push('Plan holder')
    if (!d.npi) m.push('Provider group')
    if (!d.visitDate) m.push('Visit date')
    if (!d.visitTime) m.push('Visit time')
    if (!d.complaint.trim()) m.push('Reason for visit')
    if (!d.departments.length) m.push('Department')
    if (!d.care.length) m.push('Type of care')
    return m
  }, [d])
  const bad = (empty: boolean) => (tried && empty ? { 'aria-invalid': true as const } : {})

  function persist(run: boolean) {
    if (editId && get(editId)) { update(editId, d); if (run) check(editId); return editId }
    return save(d, me?.name ?? 'Receptionist', run).id
  }
  function submit(e?: FormEvent) {
    e?.preventDefault()
    setTried(true)
    if (missing.length) { setError(`Please fill in: ${missing.join(', ')}.`); return }
    setReview(true) // show every detail before the 270 goes out
  }
  function saveDraft() {
    if (!d.first.trim() || !d.last.trim()) { setTried(true); setError('Add at least the patient\'s first and last name to save a draft.'); return }
    navigate(`/eva/visits/${persist(false)}`)
  }

  const back = <Link to="/eva" className="text-[13px] font-medium text-[#3346d3] hover:underline">← Back to appointments</Link>

  // Opened without a choice (e.g. typed URL): ask first.
  if (!editId && !typeParam) {
    return (
      <Page intro={back}>
        <div className="mx-auto mt-6 w-full max-w-[420px] rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-[16px] font-semibold text-slate-900">Who is the check for?</h2>
          <div className="mt-4 flex flex-col gap-2.5">
            {(['new', 'existing'] as const).map((t) => (
              <button key={t} type="button" onClick={() => setParams({ type: t })}
                className="rounded-md border border-slate-300 px-4 py-3 text-left hover:border-[#3346d3] hover:bg-[#f5f6fe]">
                <span className="block text-[14px] font-semibold text-slate-900">{t === 'new' ? 'New patient' : 'Existing patient'}</span>
                <span className="text-[12.5px] text-slate-500">{t === 'new' ? 'Register someone who isn\'t in the system yet.' : 'Pick a patient who already has a record.'}</span>
              </button>
            ))}
          </div>
        </div>
      </Page>
    )
  }

  const patientOpts = PATIENTS.map((p) => ({ value: p.id, label: `${p.first} ${p.last} · MRN ${p.mrn} · born ${day(p.dob)}` }))

  return (
    <Page intro={back}>
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
          <h2 className="text-[15px] font-semibold text-slate-900">{d.patientType === 'existing' ? 'Existing patient' : 'New patient'}</h2>
          {editId && <span className="text-[12.5px] text-slate-500">Draft {editId}</span>}
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4">
          {d.patientType === 'existing' && (
            <>
              <Field id="existing" label="Patient" required className="max-w-[460px]">
                <Dropdown id="existing" value={d.patientId ?? ''} onChange={pickExisting} options={patientOpts}
                  placeholder="Select or search patient" searchPlaceholder="Name, MRN or date of birth" invalid={tried && !d.patientId} />
              </Field>
              <Divider />
            </>
          )}

          <section className="flex flex-col gap-3">
            <Heading>Insurance card</Heading>
            <Radios name="card" value={d.hasCard ? 'yes' : 'no'} onChange={(v) => { set('hasCard', v === 'yes'); setSsnState('idle') }}
              options={[{ value: 'yes', label: 'Patient has a card' }, { value: 'no', label: 'No card (EVA finds it by SSN)' }]} />
            {d.hasCard ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="payer" label="Insurance payer" required>
                  <Dropdown id="payer" value={d.card.payerId} invalid={tried && !d.card.payerId}
                    onChange={(v) => set('card', { ...d.card, payerId: v, payerName: payers.find((p) => p.code === v)?.label ?? v })}
                    options={payers.map((p) => ({ value: p.code, label: `${p.label} · ${p.code}` }))} searchPlaceholder="Payer name or ID" />
                </Field>
                <Field id="mid" label="Member ID" required>
                  <input id="mid" className={fieldCls} value={d.card.memberId} onChange={(e) => set('card', { ...d.card, memberId: e.target.value })} {...bad(!d.card.memberId.trim())} />
                </Field>
                <Field id="grp" label="Group number">
                  <input id="grp" className={fieldCls} value={d.card.group} onChange={(e) => set('card', { ...d.card, group: e.target.value })} />
                </Field>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field id="ssn" label="Social Security number" required>
                  <input id="ssn" inputMode="numeric" autoComplete="off" placeholder="123-45-6789" className={fieldCls}
                    value={fmtSsn(d.ssn)} onChange={(e) => set('ssn', onlyDigits(e.target.value).slice(0, 9))} {...bad(onlyDigits(d.ssn).length !== 9)} />
                </Field>
                <p className={cn('self-end pb-2 text-[12.5px] sm:col-span-2', ssnState === 'found' ? 'text-emerald-700' : ssnState === 'none' ? 'text-amber-700' : 'text-slate-500')}>
                  {ssnState === 'looking' ? 'Looking up the patient…'
                    : ssnState === 'found' ? `Found ${ssnNote}. Patient details filled in below.`
                      : ssnState === 'none' ? ssnNote : 'EVA fills in the patient\'s details and insurance from the SSN.'}
                </p>
              </div>
            )}
          </section>

          <Divider />

          <section className="flex flex-col gap-3">
            <Heading>Patient</Heading>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field id="first" label="First name" required ai={aiFilled.has('first')}>
                <input id="first" autoComplete="off" className={fieldCls} value={d.first} onChange={(e) => { set('first', e.target.value); human('first') }} {...bad(!d.first.trim())} />
              </Field>
              <Field id="middle" label="Middle name" ai={aiFilled.has('middle')}>
                <input id="middle" autoComplete="off" className={fieldCls} value={d.middle} onChange={(e) => { set('middle', e.target.value); human('middle') }} />
              </Field>
              <Field id="last" label="Last name" required ai={aiFilled.has('last')}>
                <input id="last" autoComplete="off" className={fieldCls} value={d.last} onChange={(e) => { set('last', e.target.value); human('last') }} {...bad(!d.last.trim())} />
              </Field>
              <Field id="dob" label="Date of birth" required ai={aiFilled.has('dob')}>
                <input id="dob" type="date" max={todayIso()} className={fieldCls} value={d.dob} onChange={(e) => { set('dob', e.target.value); human('dob') }} {...bad(!d.dob)} />
              </Field>
              <Field id="gender" label="Gender" ai={aiFilled.has('gender')}>
                <Dropdown id="gender" value={d.gender} onChange={(v) => { set('gender', v as Draft['gender']); human('gender') }} options={genders.map((g) => ({ value: g.code, label: g.label }))} />
              </Field>
            </div>
          </section>

          <Divider />

          <section className="flex flex-col gap-3">
            <Heading>Whose plan is it?</Heading>
            <Radios name="plan" value={d.selfPlan ? 'self' : 'other'} onChange={(v) => set('selfPlan', v === 'self')}
              options={[{ value: 'self', label: 'Self' }, { value: 'other', label: 'Other' }]} />
            {!d.selfPlan && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field id="rel" label="Patient is the holder's" required>
                  <Dropdown id="rel" value={d.holder.relation} invalid={tried && !d.holder.relation}
                    onChange={(v) => set('holder', { ...d.holder, relation: v })} options={relations.map((r) => ({ value: r.code, label: r.label }))} placeholder="Select relation" />
                </Field>
                <Field id="hfirst" label="Holder's first name" required>
                  <input id="hfirst" className={fieldCls} value={d.holder.first} onChange={(e) => set('holder', { ...d.holder, first: e.target.value })} {...bad(!d.holder.first.trim())} />
                </Field>
                <Field id="hlast" label="Holder's last name" required>
                  <input id="hlast" className={fieldCls} value={d.holder.last} onChange={(e) => set('holder', { ...d.holder, last: e.target.value })} {...bad(!d.holder.last.trim())} />
                </Field>
                <Field id="hdob" label="Holder's date of birth" required>
                  <input id="hdob" type="date" max={todayIso()} className={fieldCls} value={d.holder.dob} onChange={(e) => set('holder', { ...d.holder, dob: e.target.value })} {...bad(!d.holder.dob)} />
                </Field>
              </div>
            )}
          </section>

          <Divider />

          <section className="flex flex-col gap-3">
            <Heading>Visit</Heading>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id="npi" label="Provider group" required hint="search by name or NPI">
                <Dropdown id="npi" value={d.npi} onChange={(v) => setD((x) => ({ ...x, npi: v, doctor: doctorsFor(v).includes(x.doctor ?? '') ? x.doctor : '' }))} invalid={tried && !d.npi} placeholder="Select or search provider group"
                  searchPlaceholder="Group name or NPI" options={groups.map((g) => ({ value: g.code, label: `${g.label} · NPI ${g.code}` }))} />
              </Field>
              <Field id="doctor" label="Doctor (optional)" hint={d.npi ? 'doctors in this group' : 'pick the provider group first'}>
                <Dropdown id="doctor" value={d.doctor ?? ''} onChange={(v) => set('doctor', v)} placeholder={d.npi ? 'Any doctor' : 'Pick the provider group first'}
                  searchPlaceholder="Doctor name" options={[...(d.npi ? [{ value: '', label: 'Any doctor' }] : []), ...doctorsFor(d.npi).map((x) => ({ value: x, label: x }))]} />
              </Field>
              <Field id="vdate" label="Visit date" required>
                <input id="vdate" type="date" className={fieldCls} value={d.visitDate} onChange={(e) => set('visitDate', e.target.value)} {...bad(!d.visitDate)} />
              </Field>
              <Field id="vtime" label="Visit time" required>
                <Dropdown id="vtime" value={d.visitTime ?? ''} onChange={(v) => set('visitTime', v)} invalid={tried && !d.visitTime} placeholder="Select the time"
                  searchPlaceholder="e.g. 9:30" options={TIME_SLOTS.map((x) => ({ value: x, label: timeLabel(x) }))} />
              </Field>
            </div>
          </section>

          <Divider />

          <section className="flex flex-col gap-3">
            <Heading right={<span className="text-[12px] text-slate-500">{triaging ? 'AI is reading the complaint…' : 'AI suggests department and type of care'}</span>}>Complaint registration</Heading>
            <Field id="complaint" label="Reason for hospital visit" required>
              <textarea id="complaint" rows={2} placeholder="e.g. Chest pain when climbing stairs for the past week"
                className={cn(fieldCls, 'h-auto resize-none py-2 leading-snug')} value={d.complaint} onChange={(e) => set('complaint', e.target.value)} {...bad(!d.complaint.trim())} />
            </Field>
            <div className="grid gap-3 lg:grid-cols-2">
              <Field id="dept" label="Department" required hint="click a tag to set primary / secondary">
                <TagSelect id="dept" value={d.departments} onChange={(v) => set('departments', v)} options={departments.map((x) => x.label)} invalid={tried && !d.departments.length} />
              </Field>
              <Field id="care" label="Type of care" required>
                <TagSelect id="care" value={d.care} onChange={(v) => set('care', v)} options={careTypes.map((c) => c.label)} invalid={tried && !d.care.length} />
              </Field>
            </div>
          </section>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <Btn type="submit">Check eligibility</Btn>
          <Btn variant="ghost" onClick={saveDraft}>Save draft</Btn>
          <Btn variant="ghost" onClick={() => navigate('/eva')}>Cancel</Btn>
          {error && <p role="alert" className="ml-2 text-[12.5px] text-red-600">{error}</p>}
        </div>
      </form>
      <CheckReview draft={review ? d : null} onClose={() => setReview(false)} onSend={() => { setReview(false); navigate(`/eva/visits/${persist(true)}`) }} />
    </Page>
  )
}
