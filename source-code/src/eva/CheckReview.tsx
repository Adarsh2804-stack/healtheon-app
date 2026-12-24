/* Review before sending: a popup with every detail that goes into the 270 eligibility request, shown when the
   receptionist clicks Check (on the form, the preview or the appointments list). Nothing is sent until they confirm. */
import { Modal } from '../admin/ui'
import { Btn } from './kit'
import { PROVIDER_GROUPS, maskSsn, relationLabel, timeLabel, type Draft } from './frontdesk'
import { day } from './words'

export function CheckReview({ draft: d, onClose, onSend }: { draft: Draft | null; onClose: () => void; onSend: () => void }) {
  if (!d) return null
  const group = PROVIDER_GROUPS.find((g) => g.npi === d.npi)
  const sections: [string, [string, string][]][] = [
    ['Patient', [
      ['Name', [d.first, d.middle, d.last].filter(Boolean).join(' ')],
      ['Patient type', d.patientType === 'existing' ? 'Existing patient' : 'New patient'],
      ['Date of birth', d.dob ? day(d.dob) : ''],
      ['Gender', d.gender === 'F' ? 'Female' : d.gender === 'M' ? 'Male' : 'Not stated'],
    ]],
    ['Insurance', d.hasCard ? [
      ['Payer', d.card.payerName ? `${d.card.payerName} · ${d.card.payerId}` : ''],
      ['Member ID', d.card.memberId],
      ['Group', d.card.group],
      ['Whose plan', d.selfPlan ? 'Self' : `${d.holder.first} ${d.holder.last} · born ${d.holder.dob ? day(d.holder.dob) : '—'} · ${relationLabel(d.holder.relation).toLowerCase()}`],
    ] : [
      ['Insurance card', 'No card: EVA finds the plan by SSN'],
      ['SSN', d.ssn ? maskSsn(d.ssn) : ''],
      ['Whose plan', d.selfPlan ? 'Self' : `${d.holder.first} ${d.holder.last} · ${relationLabel(d.holder.relation).toLowerCase()}`],
    ]],
    ['Visit', [
      ['Provider group', group ? `${group.name} · NPI ${group.npi}` : d.npi],
      ['Doctor', d.doctor || 'Any doctor'],
      ['Date and time', `${d.visitDate ? day(d.visitDate) : ''}${d.visitTime ? ` · ${timeLabel(d.visitTime)}` : ''}`],
      ['Reason for visit', d.complaint],
      ['Department', d.departments.map((x) => `${x.label} (${x.tag})`).join(', ')],
      ['Type of care', d.care.map((x) => `${x.label} (${x.tag})`).join(', ')],
    ]],
  ]
  return (
    <Modal open wide onClose={onClose} title="Review before checking eligibility"
      footer={<><Btn variant="ghost" onClick={onClose}>Go back and edit</Btn><Btn icon="send" onClick={onSend}>Send to eligibility check</Btn></>}>
      <p className="mb-3 text-[12.5px] text-slate-500">EVA sends these details to the clearinghouse as a 270 request. Check they are right; the payer answers with a 271.</p>
      <div className="grid gap-3 md:grid-cols-3">
        {sections.map(([title, rows]) => (
          <section key={title} className="rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3">
            <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
            <dl className="m-0 space-y-1.5">
              {rows.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[11px] text-slate-400">{k}</dt>
                  <dd className={v ? 'm-0 text-[13px] text-slate-800' : 'm-0 text-[13px] text-amber-700'}>{v || 'Missing'}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </Modal>
  )
}
