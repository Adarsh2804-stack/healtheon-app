/* RCM Pipeline data: one journey per visit, following the records each teammate hands to the next.
   EVA visit → Cody note (visitId) → Ari request (sourceId = note) → Clara claim (noteId) → Remy posting (claimId)
   → Victor case (sourceId = claim or prior auth). A visit stops where the cycle stops: an EVA visit that is
   Exhausted, Expired or Not eligible never reaches Cody. */
import type { TeammateKey } from '../components/common/TeammateAvatar'
import { list as evaList, statusOf as evaStatus, OUTCOME_WORD } from '../eva/frontdesk'
import { list as codyList, statusOf as codyStatus, STATUS_WORD, type NoteRecord } from '../cody/coding'
import { list as ariList, AUTH_WORD } from '../ari/priorAuth'
import { list as claraList, CLAIM_WORD } from '../clara/claims'
import { list as remyList, POST_WORD, totals } from '../remy/posting'
import { list as victorList, CASE_WORD } from '../victor/denials'

/** done = finished · working = a teammate, the doctor or the payer is on it · waiting = a person must act ·
 *  problem = rejected, denied or failed · skipped = not needed for this visit · none = not reached */
export type StepState = 'none' | 'skipped' | 'done' | 'working' | 'waiting' | 'problem'
export const FLOW: TeammateKey[] = ['eva', 'cody', 'ari', 'clara', 'remy', 'victor']
export const STAGE_NAME: Record<TeammateKey, string> = {
  eva: 'Eligibility', cody: 'Coding', ari: 'Prior auth', clara: 'Claims', remy: 'Payment posting', victor: 'Denials',
}
export const STATE_WORD: Record<StepState, string> = { none: 'Not started', skipped: 'Not needed', done: 'Done', working: 'In progress', waiting: 'Needs you', problem: 'Problem' }

export interface Item { id: string; status: string; word: string; state: StepState; date: string; at: number; to: string; detail: string; amount?: number }
export interface Step { id: TeammateKey; state: StepState; word: string; items: Item[]; action?: string }
export type Outcome = 'paid' | 'stopped' | 'open'
export interface Journey {
  key: string; visitId: string | null; serviceDate: string
  mrn: string; patientName: string; payer: string; complaint: string
  steps: Record<TeammateKey, Step>
  billed: number; paid: number; atRisk: number
  updatedAt: number
  /** the first step, in flow order, where a person has to act */
  needs: Step | null
  /** the furthest step the visit has reached */
  current: TeammateKey
  /** paid = posted to the ledger · stopped = the cycle ended without payment · open = still moving */
  outcome: Outcome
  /** why the visit stopped, when it did */
  stopNote?: string
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

export function journeys(): Journey[] {
  const notes = codyList(), auths = ariList(), claims = claraList(), posts = remyList(), cases = victorList()
  const out: Journey[] = []
  const used = new Set<string>()

  const build = (base: Pick<Journey, 'key' | 'visitId' | 'serviceDate' | 'mrn' | 'patientName' | 'payer' | 'complaint'>, visit: ReturnType<typeof evaList>[number] | null, note: NoteRecord | null, byHand?: (typeof claims)[number]) => {
    const steps = Object.fromEntries(FLOW.map((id) => [id, { id, state: 'none', word: STATE_WORD.none, items: [] }])) as unknown as Record<TeammateKey, Step>
    const j: Journey = { ...base, steps, billed: 0, paid: 0, atRisk: 0, updatedAt: 0, needs: null, current: 'eva', outcome: 'open' }
    const set = (t: TeammateKey, state: StepState, word: string, action?: string) => { steps[t].state = state; steps[t].word = word; steps[t].action = action }
    const add = (t: TeammateKey, i: Item) => { steps[t].items.push(i); j.updatedAt = Math.max(j.updatedAt, i.at) }

    // 1. EVA
    if (visit) {
      const s = evaStatus(visit)
      const st: StepState = s === 'eligible' ? 'done' : s === 'verifying' ? 'working' : s === 'draft' ? 'waiting' : 'problem'
      add('eva', { id: visit.id, status: s, word: OUTCOME_WORD[s], state: st, date: visit.serviceDate, at: visit.createdAt, to: `/eva/visits/${visit.id}`, detail: visit.draft.complaint || 'Visit' })
      const why: Record<string, string> = { expired: 'Plan has expired: get the new card and check again', exhausted: 'Benefits used up: discuss self-pay or other coverage', not_eligible: 'No active coverage: confirm the plan with the patient' }
      set('eva', st, OUTCOME_WORD[s], s === 'draft' ? 'Run the eligibility check' : why[s])
      if (st === 'problem') { j.outcome = 'stopped'; j.stopNote = `Stopped at EVA · ${OUTCOME_WORD[s]}`; return finish(j) }
      if (st !== 'done') return finish(j)
    } else {
      set('eva', 'skipped', 'Not checked in EVA')
    }

    function victorItems(cs2: typeof cases) { cs2.forEach((v) => {
      if (v.status === 'review' || v.status === 'appealed') j.atRisk += v.amount
      add('victor', { id: v.id, status: v.status, word: CASE_WORD[v.status], date: v.serviceDate, at: v.createdAt, to: `/victor/cases/${v.id}`, detail: `${v.codes.map((d) => `${d.group}-${d.carc}`).join(', ')} · from ${v.source}`, amount: v.amount,
        state: v.status === 'overturned' ? 'done' : v.status === 'appealed' ? 'working' : v.status === 'review' ? 'waiting' : 'problem' })
    }) }

    // a claim the biller entered by hand starts at Clara
    if (byHand) { set('cody', 'skipped', 'Entered by hand in Clara'); set('ari', 'skipped', 'Not needed'); return bill([byHand]) }

    // 2. Cody
    if (!note) {
      if (visit && visit.serviceDate > today()) set('cody', 'none', 'Visit not yet held')
      else set('cody', 'working', 'Waiting for doctor notes')
      return finish(j)
    }
    const cs = codyStatus(note)
    add('cody', { id: note.id, status: cs, word: STATUS_WORD[cs], date: note.serviceDate, at: note.createdAt, to: cs === 'procedure_pending' || cs === 'in_progress' || cs === 'verifying' ? `/cody?status=${cs}` : `/cody/records/${note.id}`, detail: `${note.department} · ${note.provider}`,
      state: cs === 'coded' ? 'done' : cs === 'failed' ? 'problem' : cs === 'procedure_pending' ? 'waiting' : 'working' })
    if (cs === 'procedure_pending') { set('cody', 'waiting', STATUS_WORD[cs], 'Run the coding check'); return finish(j) }
    if (cs === 'verifying' || cs === 'in_progress') { set('cody', 'working', STATUS_WORD[cs]); return finish(j) }
    if (cs === 'failed') { set('cody', 'problem', STATUS_WORD[cs], 'Coding failed: fix the notes and check again'); return finish(j) }
    if (cs === 'partially_coded') set('cody', note.auth ? 'waiting' : 'working', note.auth ? 'Prior auth approved' : 'Partially coded · waiting on Ari', note.auth ? 'Run the final coding check' : undefined)
    else set('cody', 'done', STATUS_WORD[cs])

    // 3. Ari (only when a procedure needs prior auth)
    const myAuths = auths.filter((r) => r.sourceId === note.id)
    if (!note.result?.priorAuth) set('ari', 'skipped', 'Not needed')
    for (const r of myAuths) {
      add('ari', { id: r.id, status: r.status, word: AUTH_WORD[r.status], date: r.serviceDate, at: r.createdAt, to: `/ari/requests/${r.id}`, detail: `CPT ${r.cpt} · ${r.cptDesc}`, amount: r.cost,
        state: r.status === 'final_coding' ? 'done' : r.status === 'review_requested' ? 'working' : r.status === 'denied' ? 'problem' : 'waiting' })
    }
    const auth = myAuths[0]
    const authCases = auth ? cases.filter((c) => c.sourceId === auth.id) : []
    if (auth) {
      const st: StepState = auth.status === 'final_coding' ? 'done' : auth.status === 'review_requested' ? 'working' : auth.status === 'denied' ? 'problem' : 'waiting'
      set('ari', st, AUTH_WORD[auth.status], auth.status === 'review_required' ? 'Review and send the prior auth (278)' : auth.status === 'approved' ? 'Send to Cody for final coding' : auth.status === 'denied' ? (authCases.length ? 'Denied: Victor is working the appeal' : 'Denied: reauthorize or appeal') : undefined)
    } else if (note.result?.priorAuth) set('ari', 'working', 'Request being created')

    // 6. Victor, for a denied prior auth
    victorItems(authCases)
    if (cs === 'partially_coded') {
      // claims wait until coding is finished
      if (authCases.length) setVictor(j, authCases[0].status)
      if (authCases.some((c) => c.status === 'upheld' || c.status === 'dropped')) { j.outcome = 'stopped'; j.stopNote = 'Stopped · prior auth denied and not overturned' }
      return finish(j)
    }

    // 4. Clara
    const myClaims = claims.filter((c) => c.noteId === note.id)
    return bill(myClaims)

    // Clara, Remy and Victor, from the claim on
    function bill(myClaims: typeof claims) {
    if (!myClaims.length) { set('clara', 'waiting', 'Coded · not billed yet', 'Send the coded note to Clara'); return finish(j) }
    for (const c of myClaims) {
      j.payer = c.payer
      j.billed += c.total
      add('clara', { id: c.id, status: c.status, word: CLAIM_WORD[c.status], date: c.serviceDate, at: c.createdAt, to: `/clara/claims/${c.id}`, detail: `${c.lines.length} line${c.lines.length === 1 ? '' : 's'} · 837P`, amount: c.total,
        state: c.status === 'accepted' ? 'done' : c.status === 'submitted' ? 'working' : c.status === 'rejected' || c.status === 'ch_rejected' ? 'problem' : 'waiting' })
    }
    const claim = myClaims[0]
    const claimCases = cases.filter((v) => v.sourceId === claim.id)
    const cAct: Record<string, string> = { ready: 'Review and approve the claim', approved: 'Submit to the clearinghouse (837P)', rejected: 'Fix the claim and approve again', ch_rejected: claimCases.length ? 'Rejected by clearinghouse: Victor is working the appeal' : 'Rejected by clearinghouse' }
    const cState: StepState = claim.status === 'accepted' ? 'done' : claim.status === 'submitted' ? 'working' : claim.status === 'rejected' || claim.status === 'ch_rejected' ? 'problem' : 'waiting'
    set('clara', cState, CLAIM_WORD[claim.status], cAct[claim.status])
    victorItems(claimCases)
    if (claimCases.length) setVictor(j, claimCases[0].status)

    // 5. Remy (only claims the clearinghouse accepted)
    if (claim.status === 'accepted') {
      const myPosts = posts.filter((p) => p.claimId === claim.id)
      for (const p of myPosts) {
        const paid = p.era ? totals(p.era).paid : 0
        if (p.status === 'posted') j.paid += paid
        add('remy', { id: p.id, status: p.status, word: POST_WORD[p.status], date: p.serviceDate, at: p.createdAt, to: `/remy/posting/${p.id}`, detail: `Claim ${p.claimId}`, amount: p.era ? paid : p.billed,
          state: p.status === 'posted' ? 'done' : p.status === 'era_pending' ? 'working' : p.status === 'review' ? 'waiting' : 'problem' })
      }
      const post = myPosts[0]
      if (!post) set('remy', 'working', 'Waiting for ERA')
      else {
        const pState: StepState = post.status === 'posted' ? 'done' : post.status === 'era_pending' ? 'working' : post.status === 'review' ? 'waiting' : 'problem'
        set('remy', pState, POST_WORD[post.status], post.status === 'review' ? 'Review the payment and approve posting' : undefined)
        if (post.status === 'posted') j.outcome = 'paid'
        if (post.status === 'rejected') { j.outcome = 'stopped'; j.stopNote = 'Stopped at Remy · posting rejected' }
      }
    }
    if (claimCases.some((c) => c.status === 'upheld' || c.status === 'dropped') && claim.status !== 'accepted') { j.outcome = 'stopped'; j.stopNote = 'Stopped · claim denied and not overturned' }
    return finish(j)
    }
  }

  function setVictor(j: Journey, status: string) {
    const st: StepState = status === 'overturned' ? 'done' : status === 'appealed' ? 'working' : status === 'review' ? 'waiting' : status === 'dropped' ? 'skipped' : 'problem'
    j.steps.victor.state = st
    j.steps.victor.word = CASE_WORD[status as keyof typeof CASE_WORD]
    j.steps.victor.action = status === 'review' ? 'Review the AI appeal and send it' : status === 'upheld' ? 'Appeal upheld: write off or bill the patient' : undefined
  }
  function finish(j: Journey) {
    for (const t of FLOW) { j.steps[t].items.sort((a, b) => b.at - a.at); if (j.steps[t].items.length) j.current = t }
    j.needs = FLOW.map((t) => j.steps[t]).find((s) => (s.state === 'waiting' || s.state === 'problem') && !!s.action) ?? null
    out.push(j)
  }

  for (const v of evaList()) {
    const note = notes.find((n) => n.visitId === v.id) ?? notes.find((n) => !n.visitId && n.mrn === v.mrn && n.serviceDate === v.serviceDate && !used.has(n.id)) ?? null
    if (note) used.add(note.id)
    build({ key: v.id, visitId: v.id, serviceDate: v.serviceDate, mrn: v.mrn, patientName: v.patientName, payer: v.draft.card?.payerName ?? '', complaint: v.draft.complaint }, v, note)
  }
  // notes that came in from the EHR or an upload without an EVA visit
  for (const n of notes) {
    if (used.has(n.id) || (n.visitId && out.some((j) => j.visitId === n.visitId))) continue
    build({ key: n.id, visitId: null, serviceDate: n.serviceDate, mrn: n.mrn, patientName: n.patientName, payer: '', complaint: n.department }, null, n)
  }
  for (const c of claims) if (!c.noteId) build({ key: c.id, visitId: null, serviceDate: c.serviceDate, mrn: c.mrn, patientName: c.patientName, payer: c.payer, complaint: c.department }, null, null, c)
  return out.sort((a, b) => b.updatedAt - a.updatedAt)
}
