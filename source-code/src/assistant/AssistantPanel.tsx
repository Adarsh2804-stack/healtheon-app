/* Ask Healtheon, the ChatGPT-style assistant beside every page. Opens from the header (or Ctrl+J),
   stays open while you move between pages, and does the work through the right teammate. */
import { useEffect, useMemo, useRef } from 'react'
import { AskPage } from '../components/chat/AskPage'
import { useMe } from '../admin/access'
import { MODULE_OF, type Allowed } from './records'
import { makeAssistant } from './agent'
import { pageAllowed } from './guard'
import type { TeammateKey } from '../components/common/TeammateAvatar'
import { useAssistant } from './store'

/** Suggestions follow the role: only teammates it can act in, so nobody is shown work they can't do. */
const ACT_SUGGESTION: Record<TeammateKey, { title: string; hint: string }> = {
  eva: { title: 'Check eligibility for Grace Harlow tomorrow for chest pain', hint: 'Eva adds the visit and checks the coverage' },
  cody: { title: 'Code the next note', hint: 'Cody reads the doctor notes and assigns codes' },
  ari: { title: 'Send the next prior auth to the payer', hint: 'Ari sends it on your OK' },
  clara: { title: 'Approve the next claim', hint: 'Clara checks it, then approves on your OK' },
  remy: { title: 'Post the next payment', hint: 'Remy posts it to the ledger on your OK' },
  victor: { title: 'Send the next reappeal', hint: 'Victor sends it on your OK' },
}
const ORDER: TeammateKey[] = ['eva', 'cody', 'ari', 'clara', 'remy', 'victor']

export function AssistantPanel() {
  const { open, queued, setOpen, takeQueued } = useAssistant()
  const { can, me, role, isAdmin } = useMe()
  const canRef = useRef(can); canRef.current = can
  const nameRef = useRef(''); nameRef.current = me?.name?.split(' ')[0] ?? ''
  const accessRef = useRef({ role: '', isAdmin: false }); accessRef.current = { role: role?.name ?? '', isAdmin }
  const agent = useMemo(() => makeAssistant(
    () => ((t) => canRef.current(MODULE_OF[t], 'view')) as Allowed,
    () => nameRef.current,
    () => ({
      role: accessRef.current.role,
      canAct: (t) => canRef.current(MODULE_OF[t], 'edit'),
      canOpen: (path) => pageAllowed(path, (m) => canRef.current(m, 'view'), accessRef.current.isAdmin),
    }),
  ), [])
  const acts = ORDER.filter((t) => can(MODULE_OF[t], 'edit'))
  const sees = ORDER.filter((t) => can(MODULE_OF[t], 'view'))
  const suggestions = [
    { title: 'What\'s waiting on me?', hint: acts.length ? 'Your work across your teammates' : 'Everything you can see' },
    ...acts.slice(0, 2).map((t) => ACT_SUGGESTION[t]),
    ...(sees.length ? [{ title: 'Find Benjamin Clarke', hint: 'Every record for a patient you can see' }] : [{ title: 'Open the RCM pipeline', hint: 'Every patient journey, read-only' }]),
  ]

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  if (!open) return null
  return (
    <>
      {/* phones and tablets: a dimmed backdrop; on wide screens the panel sits beside the page */}
      <button type="button" aria-label="Close assistant" onClick={() => setOpen(false)} className="fixed inset-0 z-30 bg-slate-900/20 xl:hidden" />
      <aside aria-label="Ask Healtheon" className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l border-slate-200 bg-white shadow-xl xl:static xl:z-auto xl:w-[420px] xl:max-w-none xl:shrink-0 xl:shadow-none">
        <AskPage teammate="healtheon" name="Healtheon" variant="panel" onClose={() => setOpen(false)}
          nav={<div className="flex items-center gap-2"><span className="material-symbols-outlined ms-fill text-[19px] text-[#3346d3]" aria-hidden="true">spa</span><span className="text-[14px] font-semibold text-slate-900">Ask Healtheon</span></div>}
          suggestions={suggestions} intro="Tell me what to do in plain words, or tap the mic and say it. I'll have the right teammate do it and ask before anything changes."
          agent={agent} queued={queued} onQueuedSent={takeQueued} />
      </aside>
    </>
  )
}
