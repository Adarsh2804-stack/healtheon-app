/* Ask <teammate> pages for Ari, Clara, Remy and Victor, plus the two tabs (their workstream and
   "Ask <name>") shown above both pages. Same full-page chat as Ask Eva and Ask Cody. */
import type { ReactNode } from 'react'
import { Tabs } from '../../eva/kit'
import { AskPage } from './AskPage'
import { ariAgent, claraAgent, remyAgent, victorAgent } from './teammateAgents'

const AGENTS = { ari: ariAgent, clara: claraAgent, remy: remyAgent, victor: victorAgent }

type Id = 'ari' | 'clara' | 'remy' | 'victor'
const META: Record<Id, { name: string; work: string; intro: string; suggestions: { title: string; hint: string }[] }> = {
  ari: { name: 'Ari', work: 'Workstream', intro: 'Tell me what to do with prior authorizations (send to the payer, reauthorize, send back to Cody) or ask a question. I ask before changing anything.', suggestions: [
    { title: 'Send the next request to the payer', hint: 'Sends the 278 and waits for the answer' },
    { title: 'Send the next approved request to Cody', hint: 'Hands it back for final CPT coding' },
    { title: 'Reauthorize the next denial', hint: 'Reopens it so you can fix and resend' },
    { title: 'Summarize prior auth', hint: 'Every status at a glance' },
  ] },
  clara: { name: 'Clara', work: 'Claims', intro: 'Tell me to approve, reject or submit a claim, or ask about one. I ask before changing anything.', suggestions: [
    { title: 'Approve the next claim', hint: 'Checks it, then approves on your OK' },
    { title: 'Submit the next approved claim', hint: 'Sends the 837P to the clearinghouse' },
    { title: 'Show claims rejected by the clearinghouse', hint: 'With their CARC codes' },
    { title: 'What does CARC 16 mean?', hint: 'Plain-language explanation' },
  ] },
  remy: { name: 'Remy', work: 'Payments', intro: 'Tell me to post or reject a payment, or ask about one. I ask before posting anything.', suggestions: [
    { title: 'Post the next payment', hint: 'Matches the ERA, posts on your OK' },
    { title: 'Which postings are waiting for review?', hint: 'ERA arrived, needs your OK' },
    { title: 'Any underpayments?', hint: 'Paid less than the contract' },
    { title: 'What is a CO-45 adjustment?', hint: 'Plain-language explanation' },
  ] },
  victor: { name: 'Victor', work: 'Denials', intro: 'Tell me to send or drop a reappeal, read its letter, or ask about a denial. I ask before sending anything.', suggestions: [
    { title: 'Send the next reappeal', hint: 'Most urgent first, sent on your OK' },
    { title: 'Which denials need review?', hint: 'AI reappeal already drafted' },
    { title: 'Which reappeals are due soon?', hint: 'Deadline in the next 14 days' },
    { title: 'What does CO-31 mean?', hint: 'Plain-language explanation' },
  ] },
}

export function TeammateTabs({ id }: { id: Id }) {
  const m = META[id]
  if (id === 'ari') return <Tabs items={[{ id: 'work', label: 'Requests', to: '/ari', end: true }, { id: 'ask', label: 'Ask Ari', to: '/ari/ask' }]} />
  if (id === 'victor') return <Tabs items={[{ id: 'work', label: 'Denials', to: '/victor', end: true }, { id: 'ask', label: 'Ask Victor', to: '/victor/ask' }]} />
  if (id === 'remy') return <Tabs items={[{ id: 'work', label: 'Payments', to: '/remy', end: true }, { id: 'ask', label: 'Ask Remy', to: '/remy/ask' }]} />
  if (id === 'clara') return <Tabs items={[{ id: 'work', label: 'Claims', to: '/clara', end: true }, { id: 'ask', label: 'Ask Clara', to: '/clara/ask' }]} />
  return <Tabs items={[{ id: 'work', label: m.work, to: `/${id}`, end: true }, { id: 'ask', label: `Ask ${m.name}`, to: `/${id}/ask` }]} />
}

/** Puts the teammate's tabs above an existing dashboard page. */
export function TeammateFrame({ id, children }: { id: Id; children: ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="shrink-0"><TeammateTabs id={id} /></div>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  )
}

export function AskTeammatePage({ id }: { id: Id }) {
  const m = META[id]
  return <AskPage key={id} teammate={id} name={m.name} nav={<TeammateTabs id={id} />} suggestions={m.suggestions} intro={m.intro}
    agent={{ run: AGENTS[id], reset: () => {} }} />
}
