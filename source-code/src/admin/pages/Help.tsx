import { useState } from 'react'
import { toast } from 'sonner'
import { FAQS, fmtDateTime } from '../data'
import { useAdmin } from '../store'
import { useLookupLabels } from '../lookups'
import { Btn, Combobox, Field, Icon, Page, Panel, Pill, SearchField, inputCls } from '../ui'
import { cn } from '../../utils/cn'
import { SubTabs } from '../../components/common/SubTabs'
import { Pager, usePaged } from '../../components/common/Pager'

const CATEGORIES = Array.from(new Set(FAQS.map((f) => f.cat)))
const SUPPORT_EMAIL = 'support@healtheon.ai'

export default function Help() {
  const { tickets, addTicket } = useAdmin()
  const topicOpts = useLookupLabels('HELP_TOPIC'), prioOpts = useLookupLabels('HELP_PRIORITY')
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const [subject, setSubject] = useState('')
  const [topic, setTopic] = useState('')
  const [priority, setPriority] = useState('Normal')
  const [body, setBody] = useState('')
  const [err, setErr] = useState('')

  const [side, setSide] = useState<'contact' | 'requests'>('contact')
  const faqs = FAQS.filter((f) => (!cat || f.cat === cat) && (!q || (f.q + ' ' + f.a).toLowerCase().includes(q.toLowerCase())))
  const faqPage = usePaged(faqs, 8)
  const ticketPage = usePaged(tickets)

  function submit() {
    if (!subject.trim()) return setErr('Add a short subject so the support team can sort your request.')
    if (!body.trim()) return setErr('Describe what happened and what you expected.')
    const id = 'HS-' + (1043 + tickets.length)
    addTicket({ id, subject: subject.trim(), status: 'Open', updated: new Date().toISOString().slice(0, 16), priority })
    toast.success(`Request ${id} created`, { description: 'You’ll see replies here and by email.' })
    setSubject(''); setTopic(''); setBody(''); setPriority('Normal'); setErr('')
  }

  function copyEmail() {
    navigator.clipboard.writeText(SUPPORT_EMAIL).then(() => toast.success('Email address copied'), () => toast.info(SUPPORT_EMAIL))
  }

  return (
    <Page intro="Answers to common questions, and a direct line to the Healtheon support team.">
      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Frequently asked questions" icon="quiz" right={<Pill tone="teal">{faqs.length}</Pill>} bodyClass="pt-1">
          <SearchField value={q} onChange={(v) => { setQ(v); setOpen(null); faqPage.setPage(1) }} placeholder="Search help articles, e.g. “reset password”" className="w-full" />
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {['', ...CATEGORIES].map((c) => (
              <button key={c || 'all'} type="button" onClick={() => { setCat(c); setOpen(null); faqPage.setPage(1) }} className={cn('rounded-full border px-3 py-0.5 text-[12px] font-medium', cat === c ? 'bg-[#eef0fd] border-[#c9d0fb] text-[#3346d3]' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50')}>
                {c || 'All topics'}
              </button>
            ))}
          </div>
          {faqs.length === 0 ? (
            <p className="px-2 py-6 text-center text-[13px] text-secondary">No answers match. Send us a request and we’ll help.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[#eef0f4] rounded-xl border border-[#eceef4]">
              {faqPage.pageItems.map((f) => {
                const i = FAQS.indexOf(f)
                return (
                  <li key={f.q}>
                    <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex w-full items-center gap-3 px-3 py-2 text-left">
                      <span className="flex-1 text-[13px] font-medium text-slate-800">{f.q}</span>
                      <Pill tone="neutral" className="hidden sm:inline-flex">{f.cat}</Pill>
                      <Icon name={open === i ? 'remove' : 'add'} className="text-[18px] text-primary" />
                    </button>
                    {open === i && <p className="px-3 pb-2.5 text-[12.5px] leading-relaxed text-slate-600">{f.a}</p>}
                  </li>
                )
              })}
            </ul>
          )}
          <Pager {...faqPage.pagerProps} noun="articles" />
        </Panel>

        <Panel bodyClass="pt-3">
          <SubTabs
            tabs={[{ id: 'contact' as const, label: 'Contact support' }, { id: 'requests' as const, label: 'Your requests', count: tickets.length }]}
            value={side}
            onChange={setSide}
            className="mb-3"
          />
          {side === 'contact' ? (
            <>
              <div className="mb-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-xl border border-[#eceef4] bg-[#f7f8fb] px-3 py-2">
                  <p className="text-[11px] font-medium uppercase text-secondary">Email</p>
                  <p className="select-all text-[12.5px] font-medium text-slate-800">{SUPPORT_EMAIL}</p>
                  <button type="button" onClick={copyEmail} className="text-[12px] font-medium text-primary hover:underline">Copy address</button>
                </div>
                <div className="rounded-xl border border-[#eceef4] bg-[#f7f8fb] px-3 py-2">
                  <p className="text-[11px] font-medium uppercase text-secondary">Hours</p>
                  <p className="text-[12.5px] font-medium text-slate-800">24/7 for urgent issues</p>
                  <p className="text-[11.5px] text-secondary">Otherwise within 4 business hours</p>
                </div>
              </div>
              <form className="grid gap-2.5" onSubmit={(e) => { e.preventDefault(); submit() }}>
                <Field label="Subject" htmlFor="hs-subject"><input id="hs-subject" className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Remittance from Cigna didn’t post" /></Field>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Field label="Topic" htmlFor="hs-topic"><Combobox id="hs-topic" value={topic} onChange={setTopic} options={topicOpts} placeholder="Search topics" /></Field>
                  <Field label="How urgent?" htmlFor="hs-prio"><Combobox id="hs-prio" value={priority} onChange={setPriority} options={prioOpts} /></Field>
                </div>
                <Field label="What happened?" htmlFor="hs-body"><textarea id="hs-body" rows={3} className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Steps you took, what you expected and what you saw instead" /></Field>
                {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{err}</p>}
                <div className="flex justify-end"><Btn type="submit" icon="send">Send request</Btn></div>
              </form>
            </>
          ) : (
            <>
              <ul className="divide-y divide-[#eef0f4]">
                {ticketPage.pageItems.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2">
                    <span className="font-mono text-[11.5px] text-secondary">{t.id}</span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-slate-800">{t.subject}</span>
                    <span className="hidden text-[11px] text-secondary sm:inline">{fmtDateTime(t.updated, false)}</span>
                    <Pill tone={t.status === 'Resolved' ? 'good' : t.status === 'Open' ? 'info' : 'warn'} dot>{t.status}</Pill>
                  </li>
                ))}
              </ul>
              <Pager {...ticketPage.pagerProps} noun="requests" />
            </>
          )}
        </Panel>
      </div>
    </Page>
  )
}
