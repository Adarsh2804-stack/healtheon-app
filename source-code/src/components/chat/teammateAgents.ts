/* Ask Ari / Clara / Remy / Victor: answers from the same data their pages show, and actions
   taken from chat. Anything that changes a record (approve, submit, post, deny) is confirmed
   first: the reply carries a "Yes, …" button that sends "confirm …". Unrecognised questions
   return null and go to the grounded Q&A. */
import type { AgentAction, AgentReply } from '../../eva/agent'
import { get as getClaim, list as listClaims, approve as approveClaim, reject as rejectClaim, submit as submitClaim, scrubOf, CLAIM_WORD, type ClaimRecord } from '../../clara/claims'
import { list as listPostings, approvePosting, rejectPosting, insightsOf, totals as eraTotals, POST_WORD, type PostRecord } from '../../remy/posting'
import { get as getCase, list as listCases, sendAppeal, dropAppeal, CASE_WORD, type DenialCase } from '../../victor/denials'
import { list as listAuths, get as getAuth, send as sendAuth, sendToCody as sendAuthToCody, reauthorize, AUTH_WORD, type AuthRecord, type AuthStatus } from '../../ari/priorAuth'

type Agent = (q: string, me: string) => Promise<AgentReply | null>
const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : /(s|ch|sh|x)$/.test(w) ? 'es' : 's'}`
const table = (head: string[], rows: string[][]) =>
  `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}`

const confirmBtn = (label: string, say: string): AgentAction => ({ label, say, primary: true })
const cancelBtn: AgentAction = { label: 'Cancel', say: 'cancel' }
const isConfirm = (q: string) => /^confirm\b/.test(q)

// ── shared glossary: denial (CARC) codes, remittance terms ────────────────────
const CARC: Record<string, string> = {
  '1': 'Deductible amount: the patient owes it under their deductible.',
  '2': 'Coinsurance amount: the patient\'s share after the plan pays.',
  '3': 'Copay amount: the fixed amount the patient owes.',
  '11': 'The diagnosis doesn\'t support the procedure billed. Check the ICD-10 to CPT link.',
  '15': 'The authorization number is missing or invalid for this service.',
  '16': 'The claim is missing information or has a billing error. Fix the missing field and resubmit (not an appeal).',
  '18': 'Exact duplicate of a claim already sent.',
  '27': 'The patient\'s coverage had ended before the date of service.',
  '29': 'Timely filing limit passed: the claim was sent too late.',
  '45': 'Charge is above the contracted fee. The difference is written off (contractual adjustment), not billed to the patient.',
  '50': 'Not medically necessary in the payer\'s view. Appeal with clinical notes that meet the policy criteria.',
  '55': 'Experimental or investigational procedure, not covered.',
  '97': 'Bundled: this service is included in another service paid on the same claim.',
  '197': 'Prior authorization (precertification) was required but not on file.',
  '31': 'The patient can\'t be identified as the payer\'s member: usually a wrong member ID. Correct it from the insurance card and resubmit or reappeal.',
  '198': 'More units were billed than the authorization allowed.',
  '242': 'Service was from an out-of-network provider.',
}
function glossary(q: string): AgentReply | null {
  const m = q.match(/\b(?:co|pr|oa|pi|carc)[-\s]?(\d{1,3})\b/i) ?? (/\b(mean|code)\b/.test(q) ? q.match(/\b(\d{1,3})\b/) : null)
  if (m && CARC[m[1]]) {
    const grp = /\bpr\b/i.test(q) ? 'PR' : 'CO'
    return { text: `**${grp}-${m[1]}**: ${CARC[m[1]]}\n\n${grp === 'CO' ? 'CO means contractual obligation: the provider absorbs it, not the patient.' : 'PR means patient responsibility: it can be billed to the patient.'}` }
  }
  if (/\b835\b|\bera\b|remittance advice/.test(q)) return { text: 'An **835 (ERA)** is the payer\'s electronic explanation of payment. For each claim it lists what was billed, allowed and paid, plus adjustment codes (CARC/RARC) explaining every difference. Remy reads it, matches each line to a claim and posts the payment.' }
  if (/\b837\b/.test(q)) return { text: 'An **837** is the electronic claim sent to the clearinghouse: **837P** for professional (doctor) services and **837I** for facility (hospital) services. Clara builds both from Cody\'s codes.' }
  if (/pended|pend\b/.test(q)) return { text: 'A **pended** authorization is on hold at the payer: they need more information (often clinical notes) or a reviewer hasn\'t decided yet. Send what they ask for, then re-check the status.' }
  if (/scrubber|scrub/.test(q)) return { text: 'Common scrubber errors:\n- Missing or invalid modifier (for example 25 on a same-day E/M visit)\n- Diagnosis that doesn\'t support the procedure\n- Missing prior-auth number for a service that needs one\n- Invalid member ID or date of birth\n- Units or dates that don\'t add up' }
  return null
}

// ── Ari · prior authorization (278 through the clearinghouse) ─────────────────
const NEEDS_PA: [RegExp, string, boolean][] = [
  [/mri|ct\b|ct scan|pet/, 'Advanced imaging (MRI, CT, PET) almost always needs prior authorization.', true],
  [/knee replacement|hip replacement|arthroplasty|spine surgery|bariatric/, 'Elective inpatient surgery needs prior authorization.', true],
  [/sleep study|polysomnography/, 'Sleep studies usually need prior authorization.', true],
  [/cardiac cath|catheterization/, 'Cardiac catheterization usually needs prior authorization.', true],
  [/specialty drug|biologic|infusion|humira|j0135/, 'Specialty drugs and infusions need prior authorization.', true],
  [/x-?ray|office visit|blood test|labs?\b|ekg|vaccine/, 'Routine visits, X-rays and labs usually don\'t need prior authorization.', false],
]
const PA = /\bPA-\d{3,5}\b/i
const ARI_WAIT = 9_000 // the payer's 278 answer arrives about 8 s after sending
export const ariAgent: Agent = async (raw, me) => {
  const q = raw.trim().toLowerCase()
  if (q === 'cancel') return { text: 'Okay, nothing was changed.' }
  const g = glossary(q); if (g && !/need/.test(q) && !PA.test(raw)) return g
  if (/\bneed|require/.test(q) && /(prior )?auth|\bpa\b/.test(q) && !PA.test(raw)) {
    const hit = NEEDS_PA.find(([re]) => re.test(q))
    if (hit) return { text: `${hit[2] ? '**Yes, usually.**' : '**Usually not.**'} ${hit[1]} Rules vary by payer and plan, so Ari checks the payer's policy on each request.` }
  }
  const reqs = listAuths()
  const of = (...s: AuthStatus[]) => reqs.filter((x) => s.includes(x.status))
  const wantsSend = /\b(send|submit)\b/.test(q) && !/\bcody\b|final cod/.test(q)
  const wantsCody = /\bcody\b|final cod/.test(q)
  const wantsReauth = /reauth|re-auth|again|resend|retry/.test(q)
  // "send the next request", "reauthorize the next denial", "send the next approved to Cody"
  let a = findRec(reqs, raw, PA)
  if (!a && /\b(next|oldest|first)\b/.test(q)) {
    const pool = wantsReauth ? of('denied') : wantsCody ? of('approved') : of('review_required')
    a = [...pool].sort((x, y) => x.createdAt - y.createdAt)[0] ?? null
    if (!a) return { text: wantsReauth ? 'No denied requests to reauthorize.' : wantsCody ? 'No approved requests are waiting to go back to Cody.' : 'No requests are waiting to be sent. Everything is with the payer or decided.' }
  }
  const open = (x: AuthRecord, primary = true): AgentAction => ({ label: `Open ${x.id}`, to: `/ari/requests/${x.id}`, primary })
  const row = (x: AuthRecord) => [x.id, x.patientName, `${x.cpt} ${x.cptDesc}`, x.payer, AUTH_WORD[x.status]]
  const head = ['Request', 'Patient', 'Procedure (CPT)', 'Payer', 'Status']
  const outcome = (x: AuthRecord): AgentReply => {
    const r = getAuth(x.id) ?? x
    if (r.status === 'approved') return { text: `**${r.payer} approved ${r.id}** · authorization **${r.response?.ref}**${r.response?.validTo ? ` (valid to ${day(r.response.validTo)})` : ''}. Send it back to Cody to finish CPT coding?`, actions: [confirmBtn('Yes, send to Cody', `confirm cody ${r.id}`), open(r, false)] }
    if (r.status === 'denied') { const c = r.response?.code; return { text: `**${r.payer} denied ${r.id}**${c ? ` · **${c.group}-${c.carc}${c.rarc ? ` / ${c.rarc}` : ''}**` : ''}: ${r.response?.comments ?? ''}\n\nVictor has a reappeal case for it, or you can fix the request and reauthorize.`, actions: [{ label: 'Reauthorize', say: `reauthorize ${r.id}`, primary: true }, { label: 'Open Victor', to: '/victor' }, open(r, false)] } }
    return { text: `**${r.id}** is still with the payer. I'll show its answer on its page as soon as it arrives.`, actions: [open(r)] }
  }

  if (isConfirm(q)) {
    if (!a) return { text: 'I couldn\'t find that request any more.' }
    if (/\bcody\b/.test(q)) {
      if (a.status !== 'approved') return { text: `**${a.id}** is ${AUTH_WORD[a.status].toLowerCase()}, so it can't go to Cody now.`, actions: [open(a)] }
      sendAuthToCody(a.id, me)
      return { text: `Sent **${a.id}** back to Cody with authorization **${a.response?.ref}**. Status: **Final coding**. Cody's note ${a.sourceId} is now ready for its final check.`, actions: [{ label: `Open ${a.sourceId} in Cody`, to: `/cody/records/${a.sourceId}`, primary: true }, open(a, false)] }
    }
    if (/\breauth/.test(q)) {
      if (a.status !== 'denied') return { text: `**${a.id}** is ${AUTH_WORD[a.status].toLowerCase()}, so there's nothing to reauthorize.`, actions: [open(a)] }
      reauthorize(a.id, me)
      return { text: `Reopened **${a.id}** for reauthorization (attempt ${a.attempt}). It's **Review required** again: fix anything on its page, then send it.`, actions: [confirmBtn('Send it now', `send ${a.id}`), open(a, false)] }
    }
    if (/\bsend\b/.test(q)) {
      if (a.status !== 'review_required') return { text: `**${a.id}** is ${AUTH_WORD[a.status].toLowerCase()}, so it can't be sent now.`, actions: [open(a)] }
      if (!a.doctorSign) return { text: `**${a.id}** needs the doctor's e-signature before it can go to the payer. Open the request to sign it.`, actions: [open(a)] }
      sendAuth(a.id, me)
      return { text: `Sent **${a.id}** (${a.cpt} ${a.cptDesc}) to ${a.payer} through the clearinghouse as a 278. Status: **Review requested**. Waiting for the payer's answer…`,
        later: new Promise((res) => setTimeout(() => res(outcome(a!)), ARI_WAIT)) }
    }
  }

  if (a && wantsCody) {
    if (a.status !== 'approved') return { text: `**${a.id}** is ${AUTH_WORD[a.status].toLowerCase()}. Only approved requests go back to Cody.`, actions: [open(a)] }
    return { text: `Send **${a.id}** back to Cody for final CPT coding with authorization **${a.response?.ref}**?`, actions: [confirmBtn('Yes, send to Cody', `confirm cody ${a.id}`), cancelBtn] }
  }
  if (a && wantsReauth) {
    if (a.status !== 'denied') return { text: `**${a.id}** is ${AUTH_WORD[a.status].toLowerCase()}. Only denied requests can be reauthorized.`, actions: [open(a)] }
    return { text: `Reauthorize **${a.id}**? It reopens as attempt ${a.attempt + 1} so you can fix it and send it again.`, actions: [confirmBtn('Yes, reauthorize', `confirm reauth ${a.id}`), cancelBtn] }
  }
  if (a && (wantsSend || /approve|\bgo\b/.test(q))) {
    if (a.status === 'denied') return { text: `**${a.id}** was denied. Reauthorize it first, then send it again.`, actions: [{ label: 'Reauthorize', say: `reauthorize ${a.id}`, primary: true }, open(a, false)] }
    if (a.status === 'approved') return { text: `**${a.id}** is already approved. Send it back to Cody?`, actions: [{ label: 'Send to Cody', say: `send ${a.id} to cody`, primary: true }] }
    if (a.status !== 'review_required') return { text: `**${a.id}** is ${AUTH_WORD[a.status].toLowerCase()}, so there's nothing to send.`, actions: [open(a)] }
    return { text: `Send **${a.id}** for ${a.patientName} to ${a.payer}?\n\n- Procedure: **${a.cpt}** ${a.cptDesc} × ${a.units} · ${a.urgency}\n- Diagnoses: ${a.icd.map((d) => d.code).join(', ')}\n- Reason: ${a.reason}`,
      actions: [confirmBtn('Yes, send it', `confirm send ${a.id}`), { label: 'Review it first', to: `/ari/requests/${a.id}` }, cancelBtn] }
  }
  if (a) {
    const r = a.response
    const next = a.status === 'review_required' ? [{ label: 'Send to payer', say: `send ${a.id}` }] : a.status === 'approved' ? [{ label: 'Send to Cody', say: `send ${a.id} to cody` }] : a.status === 'denied' ? [{ label: 'Reauthorize', say: `reauthorize ${a.id}` }] : []
    return { text: `**${a.id}** · ${a.patientName} · from ${a.source} ${a.sourceId}\n\n- Status: **${AUTH_WORD[a.status]}**${a.attempt > 1 ? ` (attempt ${a.attempt})` : ''}\n- Procedure: **${a.cpt}** ${a.cptDesc} × ${a.units} · ${a.setting} · ${a.urgency}\n- Diagnoses: ${a.icd.map((d) => `${d.code} ${d.desc}`).join('; ')}\n- ${a.payer} · member ${a.memberId} · service ${day(a.serviceDate)}${r ? `\n- Payer answer: **${r.decision}**${r.ref ? ` · ${r.ref}` : ''}${r.code ? ` · ${r.code.group}-${r.code.carc}` : ''} · ${r.comments}` : ''}`,
      actions: [open(a), ...next] }
  }

  if (/denied|denials?|rejected/.test(q)) {
    const r = of('denied')
    return { text: r.length ? `**${plural(r.length, 'request')}** denied by the payer:\n\n${table(['Request', 'Patient', 'Procedure', 'Code'], r.map((x) => [x.id, x.patientName, `${x.cpt} ${x.cptDesc}`, x.response?.code ? `${x.response.code.group}-${x.response.code.carc}` : '—']))}\n\nReauthorize one here, or Victor can reappeal.` : 'No requests have been denied.',
      actions: r[0] ? [{ label: `Reauthorize ${r[0].id}`, say: `reauthorize ${r[0].id}`, primary: true }, { label: 'Open Victor', to: '/victor' }] : [] }
  }
  if (/approved|to cody|final/.test(q)) {
    const r = of('approved')
    return { text: r.length ? `**${plural(r.length, 'request')}** approved and waiting to go back to Cody:\n\n${table(['Request', 'Patient', 'Procedure', 'Auth no.'], r.map((x) => [x.id, x.patientName, `${x.cpt} ${x.cptDesc}`, x.response?.ref ?? '—']))}` : 'No approved requests are waiting for Cody.',
      actions: r[0] ? [{ label: `Send ${r[0].id} to Cody`, say: `send ${r[0].id} to cody`, primary: true }] : [] }
  }
  if (/payer|requested|with the|sent/.test(q)) {
    const r = of('review_requested')
    return { text: r.length ? `**${plural(r.length, 'request')}** with the payer, waiting for their answer:\n\n${table(head, r.map(row))}` : 'No requests are waiting on the payer.' }
  }
  if (/waiting|review|queue|pending|to do|to send|need/.test(q)) {
    const r = of('review_required')
    return { text: r.length ? `**${plural(r.length, 'request')}** ${r.length === 1 ? 'needs' : 'need'} your review before sending:\n\n${table(head, r.map(row))}` : 'Nothing is waiting for review.',
      actions: r[0] ? [{ label: `Send ${r[0].id}`, say: `send ${r[0].id}`, primary: true }, open(r[0], false)] : [] }
  }
  if (/summar|today|overview|how many|status|stats|requests/.test(q) || q.length < 3) {
    return { text: `**Prior authorization**\n\n- Review required: **${of('review_required').length}**\n- Review requested (with the payer): **${of('review_requested').length}**\n- Approved, to send to Cody: **${of('approved').length}**\n- Final coding (back with Cody): **${of('final_coding').length}**\n- Denied: **${of('denied').length}**`,
      actions: [{ label: 'Send the next request', say: 'send the next request', primary: true }, { label: 'Show denied', say: 'show denied requests' }] }
  }
  return null
}

// ── shared lookups for the claims → posting → denials flow ───────────────────
const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago` }
const day = (t: number | string) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
/** "reject CLM-5001 because the units are wrong" → "the units are wrong" */
const reasonOf = (raw: string) => raw.match(/\b(?:because|reason[:\s]|comment[:\s]|note[:\s])\s*(.+)$/i)?.[1]?.trim() ?? ''
function findRec<T extends { id: string; patientName: string }>(items: T[], raw: string, idRe: RegExp): T | null {
  const id = raw.match(idRe)?.[0].toUpperCase()
  if (id) return items.find((r) => r.id === id) ?? null
  const low = raw.toLowerCase()
  return items.find((r) => low.includes(r.patientName.toLowerCase()))
    ?? items.find((r) => { const last = r.patientName.split(' ').slice(-1)[0].toLowerCase(); return last.length > 2 && new RegExp(`\\b${last}\\b`).test(low) })
    ?? null
}

// ── Clara · claims (837P / CMS-1500) ─────────────────────────────────────────
const CLM = /\bCLM-\d{4,6}\b/i
export const claraAgent: Agent = async (raw, me) => {
  const q = raw.trim().toLowerCase()
  if (q === 'cancel') return { text: 'Okay, nothing was changed.' }
  const claims = listClaims()
  let c = findRec(claims, raw, CLM)
  if (!c && /\b(next|oldest|first)\b/.test(q)) {
    const want = /submit|send/.test(q) ? 'approved' : 'ready'
    c = claims.filter((x) => x.status === want).sort((a, b) => a.createdAt - b.createdAt)[0] ?? null
    if (!c) return { text: want === 'approved' ? 'No approved claims are waiting to be submitted.' : 'No claims are waiting for review.' }
  }
  const open = (x: ClaimRecord, primary = true): AgentAction => ({ label: `Open ${x.id}`, to: `/clara/claims/${x.id}`, primary })
  const row = (x: ClaimRecord) => [x.id, x.patientName, x.payer, usd(x.total), CLAIM_WORD[x.status]]
  const head = ['Claim', 'Patient', 'Payer', 'Charges', 'Status']

  if (isConfirm(q)) {
    if (!c) return { text: 'I couldn\'t find that claim any more.' }
    if (/\bapprove\b/.test(q)) {
      if (c.status !== 'ready') return { text: `**${c.id}** is ${CLAIM_WORD[c.status].toLowerCase()}, so it can't be approved now.`, actions: [open(c)] }
      approveClaim(c.id, me)
      return { text: `Approved **${c.id}** for ${c.patientName}. It's ready to submit to the clearinghouse.`, actions: [confirmBtn('Submit it now', `submit ${c.id}`), open(c, false)] }
    }
    if (/\bsubmit\b/.test(q)) {
      if (c.status !== 'approved') return { text: `**${c.id}** has to be approved before it can be submitted. It is ${CLAIM_WORD[c.status].toLowerCase()}.`, actions: [open(c)] }
      submitClaim(c.id, me)
      const id = c.id
      return { text: `Submitted **${id}** (837P) to the clearinghouse. Waiting for their answer (999 / 277CA)…`,
        later: new Promise((res) => setTimeout(() => {
          const d = getClaim(id)
          if (!d || d.status === 'submitted') return res({ text: `**${id}** is still with the clearinghouse. Its page will show the answer.`, actions: [open(c!)] })
          if (d.status === 'accepted') return res({ text: `**The clearinghouse accepted ${id}** and forwarded it to ${d.payer}. It's now with Remy, waiting for the payer's ERA (835).`, actions: [open(d), { label: 'Open Remy', to: '/remy' }] })
          const codes = (d.chResponse?.codes ?? []).map((x) => `${x.group}-${x.carc}${x.rarc ? ` / ${x.rarc}` : ''}`).join(', ')
          res({ text: `**The clearinghouse rejected ${id}**${codes ? ` · **${codes}**` : ''}: ${d.chResponse?.reasons.join('; ')}\n\nVictor has a reappeal drafted for it, or you can edit the claim and resubmit.`, actions: [{ label: 'Open Victor', to: '/victor', primary: true }, open(d, false)] })
        }, 4_600)) }
    }
    if (/\breject\b/.test(q)) {
      const why = reasonOf(raw)
      if (!why) return { text: 'I need a reason to reject a claim. Say "reject ' + c.id + ' because …".' }
      rejectClaim(c.id, why, me)
      return { text: `Rejected **${c.id}**: ${why}. You can edit the claim and send it for review again.`, actions: [open(c)] }
    }
  }

  if (c && /\bapprove\b/.test(q)) {
    if (c.status !== 'ready') return { text: `**${c.id}** is ${CLAIM_WORD[c.status].toLowerCase()}, so there's nothing to approve.`, actions: [open(c)] }
    const fails = scrubOf(c).filter((s) => !s.ok)
    return { text: `Approve **${c.id}** for ${c.patientName} (${usd(c.total)}, ${c.payer})?${fails.length ? `\n\n**Heads up:** ${fails.map((f) => `${f.item}: ${f.note}`).join('; ')}.` : '\n\nAll checks pass: codes backed by the notes, pointers set, member ID matches the card.'}`,
      actions: [confirmBtn('Yes, approve', `confirm approve ${c.id}`), { label: 'Review it first', to: `/clara/claims/${c.id}` }, cancelBtn] }
  }
  if (c && /\bsubmit|send\b/.test(q)) {
    if (c.status === 'ready') return { text: `**${c.id}** needs your approval first.`, actions: [{ label: 'Approve it', say: `approve ${c.id}`, primary: true }, open(c, false)] }
    if (c.status !== 'approved') return { text: `**${c.id}** is ${CLAIM_WORD[c.status].toLowerCase()}, so it can't be submitted now.`, actions: [open(c)] }
    return { text: `Submit **${c.id}** (${usd(c.total)}) to the clearinghouse as an 837P?`, actions: [confirmBtn('Yes, submit', `confirm submit ${c.id}`), cancelBtn] }
  }
  if (c && /\breject\b/.test(q)) {
    if (c.status !== 'ready') return { text: `**${c.id}** is ${CLAIM_WORD[c.status].toLowerCase()}, so it can't be rejected now.`, actions: [open(c)] }
    const why = reasonOf(raw)
    if (!why) return { text: `What's the reason? Say "reject ${c.id} because …". It's saved with the claim and in the logs.` }
    return { text: `Reject **${c.id}** because "${why}"?`, actions: [confirmBtn('Yes, reject', `confirm reject ${c.id} because ${why}`), cancelBtn] }
  }
  if (c) {
    const r = c.chResponse
    return { text: `**${c.id}** · ${c.patientName}\n\n- Status: **${CLAIM_WORD[c.status]}**\n- ${c.payer} · member ${c.memberId} · ${c.setting}\n- Service ${day(c.serviceDate)} · charges **${usd(c.total)}**\n- Diagnoses: ${c.dx.map((d) => d.code).join(', ')}\n- Procedures: ${c.lines.map((l) => `${l.code} ×${l.units}`).join(', ')}${c.priorAuth ? `\n- Prior auth: ${c.priorAuth}` : ''}${r ? `\n- Clearinghouse: **${r.decision}** ${ago(r.at)}${r.reasons.length ? ` · ${r.reasons.join('; ')}` : ''}` : ''}${r?.codes?.length ? `\n- Codes: ${r.codes.map((d) => `${d.group}-${d.carc}${d.rarc ? ` / ${d.rarc}` : ''}`).join(', ')}` : ''}`,
      actions: [open(c), ...(c.status === 'ready' ? [{ label: 'Approve', say: `approve ${c.id}` }] : c.status === 'approved' ? [{ label: 'Submit', say: `submit ${c.id}` }] : [])] }
  }

  const of = (...s: string[]) => claims.filter((x) => s.includes(x.status))
  if (/clearinghouse|ch reject|rejected by|denied|denial|failed/.test(q)) {
    const r = of('ch_rejected')
    return { text: r.length ? `**${plural(r.length, 'claim')}** rejected by the clearinghouse. Victor has a reappeal ready for each:\n\n${table(['Claim', 'Patient', 'Code', 'Reason'], r.map((x) => [x.id, x.patientName, (x.chResponse?.codes ?? []).map((d) => `${d.group}-${d.carc}`).join(', ') || '—', x.chResponse?.reasons[0] ?? '—']))}` : 'No claims were rejected by the clearinghouse.',
      actions: r[0] ? [open(r[0]), { label: 'Open Victor', to: '/victor' }] : [] }
  }
  if (/to submit|approved|ready to send/.test(q)) {
    const r = of('approved')
    return { text: r.length ? `**${plural(r.length, 'claim')}** approved and ready to submit:\n\n${table(head, r.map(row))}` : 'No approved claims are waiting to be submitted.', actions: r[0] ? [{ label: `Submit ${r[0].id}`, say: `submit ${r[0].id}`, primary: true }] : [] }
  }
  if (/review|ready|waiting|queue|to approve|pending/.test(q)) {
    const r = of('ready')
    return { text: r.length ? `**${plural(r.length, 'claim')}** waiting for your review:\n\n${table(head, r.map(row))}` : 'No claims are waiting for review.', actions: r[0] ? [open(r[0]), { label: `Approve ${r[0].id}`, say: `approve ${r[0].id}` }] : [] }
  }
  if (/reject/.test(q)) {
    const r = of('rejected')
    return { text: r.length ? `**${plural(r.length, 'claim')}** you rejected:\n\n${table(['Claim', 'Patient', 'Reason'], r.map((x) => [x.id, x.patientName, x.rejectReason ?? '—']))}` : 'You haven\'t rejected any claims.', actions: r[0] ? [open(r[0])] : [] }
  }
  if (/summar|today|overview|how many|status|claims|total/.test(q) || q.length < 3) {
    const acc = of('accepted')
    return { text: `**Claims**\n\n- Waiting for review: **${of('ready').length}**\n- Approved, to submit: **${of('approved').length}**\n- With the clearinghouse: **${of('submitted').length}**\n- Accepted: **${acc.length}** (${usd(acc.reduce((n, x) => n + x.total, 0))})\n- Rejected by clearinghouse: **${of('ch_rejected').length}**\n- Rejected by you: **${of('rejected').length}**`,
      actions: [{ label: 'Show claims to review', say: 'which claims are waiting for review?', primary: true }, { label: 'Rejected by clearinghouse', say: 'show claims rejected by the clearinghouse' }] }
  }
  return glossary(q)
}

// ── Remy · payment posting (835 ERA) ─────────────────────────────────────────
const RA = /\bRA-\d{4,6}\b/i
export const remyAgent: Agent = async (raw, me) => {
  const q = raw.trim().toLowerCase()
  if (q === 'cancel') return { text: 'Okay, nothing was posted.' }
  const posts = listPostings()
  let p = findRec(posts, raw, RA)
  if (!p && /\b(next|oldest|first)\b/.test(q)) {
    p = posts.filter((x) => x.status === 'review').sort((a, b) => a.createdAt - b.createdAt)[0] ?? null
    if (!p) return { text: 'No postings are waiting for review.' }
  }
  const open = (x: PostRecord, primary = true): AgentAction => ({ label: `Open ${x.id}`, to: `/remy/posting/${x.id}`, primary })
  const paidOf = (x: PostRecord) => (x.era ? eraTotals(x.era).paid : 0)
  const row = (x: PostRecord) => [x.id, x.patientName, x.payer, usd(x.billed), x.era ? usd(paidOf(x)) : '—', POST_WORD[x.status]]
  const head = ['Posting', 'Patient', 'Payer', 'Billed', 'Paid', 'Status']

  if (isConfirm(q) && p) {
    if (p.status !== 'review') return { text: `**${p.id}** is ${POST_WORD[p.status].toLowerCase()}, so there's nothing to decide.`, actions: [open(p)] }
    const note = reasonOf(raw)
    if (/\breject\b/.test(q)) {
      if (!note) return { text: `I need a comment to reject a posting. Say "reject ${p.id} because …".` }
      rejectPosting(p.id, note, me)
      return { text: `Rejected the posting for **${p.id}**: ${note}. Nothing went to the ledger and this payment's flow ends here.`, actions: [open(p)] }
    }
    approvePosting(p.id, note, me)
    return { text: `Posted **${p.id}** to the ledger: ${usd(paidOf(p))} from ${p.payer}.${note ? ` Comment saved: "${note}".` : ''}`, actions: [open(p)] }
  }
  if (p && /\bpost|approve\b/.test(q) && !/\breject\b/.test(q)) {
    if (p.status !== 'review') return { text: `**${p.id}** is ${POST_WORD[p.status].toLowerCase()}, so there's nothing to post right now.`, actions: [open(p)] }
    const warn = insightsOf(p).filter((i) => i.tone === 'warn' || i.tone === 'bad')
    const note = reasonOf(raw)
    return { text: `Post **${p.id}** (${usd(paidOf(p))} from ${p.payer}) to the ledger?${warn.length ? `\n\n**Remy noticed:** ${warn.map((w) => w.text).join(' ')}` : ''}`,
      actions: [confirmBtn('Yes, post it', `confirm post ${p.id}${note ? ` because ${note}` : ''}`), { label: 'Review it first', to: `/remy/posting/${p.id}` }, cancelBtn] }
  }
  if (p && /\breject\b/.test(q)) {
    if (p.status !== 'review') return { text: `**${p.id}** is ${POST_WORD[p.status].toLowerCase()}, so it can't be rejected now.`, actions: [open(p)] }
    const note = reasonOf(raw)
    if (!note) return { text: `What's the reason? Say "reject ${p.id} because …". Rejecting ends this payment's flow.` }
    return { text: `Reject the posting for **${p.id}** because "${note}"? Nothing will be posted and the flow ends.`, actions: [confirmBtn('Yes, reject', `confirm reject ${p.id} because ${note}`), cancelBtn] }
  }
  if (p) {
    const t = p.era ? eraTotals(p.era) : null
    return { text: `**${p.id}** · ${p.patientName} · claim ${p.claimId}\n\n- Status: **${POST_WORD[p.status]}**\n- ${p.payer} · billed **${usd(p.billed)}**${t && p.era ? `\n- Paid **${usd(t.paid)}** · contractual ${usd(t.contractual)} · patient owes ${usd(t.patient)}\n- ERA ${p.era.eraId} · EFT trace ${p.era.trace}` : '\n- The ERA (835) hasn\'t arrived yet.'}${p.comment ? `\n- Comment: ${p.comment}` : ''}${p.era ? `\n\n**Remy's insights**\n${insightsOf(p).map((i) => `- ${i.text}`).join('\n')}` : ''}`,
      actions: [open(p), ...(p.status === 'review' ? [{ label: 'Post it', say: `post ${p.id}` }] : [])] }
  }

  const of = (s: string) => posts.filter((x) => x.status === s)
  if (/underpa|short|less than|contract|insight|mismatch|didn.?t match/.test(q)) {
    const flagged = posts.filter((x) => x.era && insightsOf(x).some((i) => i.tone === 'warn' || i.tone === 'bad'))
    return { text: flagged.length ? `**${plural(flagged.length, 'payment')}** Remy flagged:\n\n${flagged.map((x) => `- **${x.id}** · ${x.patientName}: ${insightsOf(x).filter((i) => i.tone === 'warn' || i.tone === 'bad').map((i) => i.text).join(' ')}`).join('\n')}` : 'Every payment matches the contract and the claim.', actions: flagged[0] ? [open(flagged[0])] : [] }
  }
  if (/era|waiting for|not arrived|pending/.test(q)) {
    const r = of('era_pending')
    return { text: r.length ? `**${plural(r.length, 'claim')}** accepted by the clearinghouse, waiting for the payer's ERA:\n\n${table(['Posting', 'Patient', 'Payer', 'Billed'], r.map((x) => [x.id, x.patientName, x.payer, usd(x.billed)]))}` : 'No payments are waiting for an ERA.' }
  }
  if (/review|to post|waiting|queue|need/.test(q)) {
    const r = of('review')
    return { text: r.length ? `**${plural(r.length, 'posting')}** waiting for your review:\n\n${table(head, r.map(row))}` : 'Nothing is waiting for review.', actions: r[0] ? [open(r[0]), { label: `Post ${r[0].id}`, say: `post ${r[0].id}` }] : [] }
  }
  if (/summar|today|overview|how many|status|total|posted|payments/.test(q) || q.length < 3) {
    const done = of('posted')
    return { text: `**Payment posting**\n\n- Waiting for ERA: **${of('era_pending').length}**\n- Waiting for your review: **${of('review').length}**\n- Posted: **${done.length}** (${usd(done.reduce((n, x) => n + paidOf(x), 0))})\n- Posting rejected: **${of('rejected').length}**\n\nOnly claims the clearinghouse accepted come to Remy.`,
      actions: [{ label: 'Show postings to review', say: 'which postings are waiting for review?', primary: true }, { label: 'Any underpayments?', say: 'any underpayments?' }] }
  }
  return glossary(q)
}

// ── Victor · denials and reappeals (CARC / RARC) ─────────────────────────────
const VIC = /\bVIC-\d{4,6}\b/i
export const victorAgent: Agent = async (raw, me) => {
  const q = raw.trim().toLowerCase()
  if (q === 'cancel') return { text: 'Okay, nothing was sent.' }
  const cases = listCases()
  let c = findRec(cases, raw, VIC)
  if (!c && /\b(next|oldest|first|most urgent)\b/.test(q)) {
    c = cases.filter((x) => x.status === 'review').sort((a, b) => a.dueAt - b.dueAt)[0] ?? null
    if (!c) return { text: 'No denials are waiting for review.' }
  }
  const open = (x: DenialCase, primary = true): AgentAction => ({ label: `Open ${x.id}`, to: `/victor/cases/${x.id}`, primary })
  const code = (x: DenialCase) => x.codes.map((d) => `${d.group}-${d.carc}${d.rarc ? ` / ${d.rarc}` : ''}`).join(', ')
  const row = (x: DenialCase) => [x.id, x.patientName, code(x), usd(x.amount), x.source, CASE_WORD[x.status]]
  const head = ['Case', 'Patient', 'Code', 'At stake', 'From', 'Status']

  if (isConfirm(q) && c) {
    if (c.status !== 'review') return { text: `**${c.id}** is ${CASE_WORD[c.status].toLowerCase()}, so there's nothing to decide.`, actions: [open(c)] }
    const note = reasonOf(raw)
    if (/\bdrop\b/.test(q)) {
      if (!note) return { text: `I need a comment to drop a reappeal. Say "drop ${c.id} because …".` }
      dropAppeal(c.id, note, me)
      return { text: `Dropped the reappeal for **${c.id}**: ${note}.`, actions: [open(c)] }
    }
    if (!c.doctorSign) return { text: `**${c.id}** needs the doctor's e-signature on the appeal letter before it can be sent. Open the case to sign it.`, actions: [open(c)] }
    sendAppeal(c.id, note, me)
    const id = c.id
    return { text: `Sent the reappeal for **${id}** to ${c.payer} through the clearinghouse. Waiting for the payer's decision…`,
      later: new Promise((res) => setTimeout(() => {
        const d = getCase(id)
        if (!d || d.status === 'appealed') return res({ text: `**${id}** is still with the payer. Its page will show the decision.`, actions: [open(c!)] })
        res(d.status === 'overturned'
          ? { text: `**${d.payer} overturned ${id}** · ${d.ref}. ${d.source === 'Clara' ? 'The claim is accepted and goes on to Remy for posting.' : 'The prior auth is approved and goes back to Cody for final coding.'} ${usd(d.amount)} recovered.`, actions: [open(d)] }
          : { text: `**${d.payer} upheld the denial on ${id}.** ${d.payerNote ?? ''}`, actions: [open(d)] })
      }, 7_600)) }
  }
  if (c && /\bsend|submit|appeal it|reappeal\b/.test(q) && !/\bdrop\b/.test(q) && !/letter|draft/.test(q)) {
    if (c.status !== 'review') return { text: `**${c.id}** is ${CASE_WORD[c.status].toLowerCase()}, so there's nothing to send.`, actions: [open(c)] }
    return { text: `Send the reappeal for **${c.id}** (${c.patientName}, ${usd(c.amount)}) to ${c.payer}? The letter is the ${c.edited ? 'edited' : 'AI'} draft. Victor's win chance: **${c.winChance}%**.`,
      actions: [confirmBtn('Yes, send it', `confirm send ${c.id}`), { label: 'Read the letter', say: `show the letter for ${c.id}` }, cancelBtn] }
  }
  if (c && /\bdrop|abandon|don.?t appeal\b/.test(q)) {
    if (c.status !== 'review') return { text: `**${c.id}** is ${CASE_WORD[c.status].toLowerCase()}, so it can't be dropped now.`, actions: [open(c)] }
    const note = reasonOf(raw)
    if (!note) return { text: `Why drop it? Say "drop ${c.id} because …". The comment goes into the logs.` }
    return { text: `Drop the reappeal for **${c.id}** because "${note}"?`, actions: [confirmBtn('Yes, drop it', `confirm drop ${c.id} because ${note}`), cancelBtn] }
  }
  if (c && /letter|draft/.test(q)) return { text: `**Appeal letter for ${c.id}** (${c.edited ? 'edited' : 'AI draft'})\n\n${c.letter}`, actions: [open(c), ...(c.status === 'review' ? [{ label: 'Send it', say: `send ${c.id}` }] : [])] }
  if (c) return { text: `**${c.id}** · ${c.patientName} · from ${c.source} (${c.sourceId})\n\n- Status: **${CASE_WORD[c.status]}**\n- ${c.payer} · ${usd(c.amount)} at stake · appeal due ${day(c.dueAt)}\n- Denial codes: **${code(c)}**${c.comments.length ? `\n- Payer comments: ${c.comments.join('; ')}` : ''}\n- Category: ${c.category}\n- Root cause (${c.confidence}% sure): ${c.rootCause}\n- Fix: ${c.fix}\n- Win chance: **${c.winChance}%**${c.payerNote ? `\n- Payer answer: ${c.payerNote}` : ''}`,
    actions: [open(c), ...(c.status === 'review' ? [{ label: 'Read the letter', say: `show the letter for ${c.id}` }, { label: 'Send reappeal', say: `send ${c.id}` }] : [])] }

  const of = (s: string) => cases.filter((x) => x.status === s)
  if (/deadline|due|urgent|soon/.test(q)) {
    const r = of('review').filter((x) => x.dueAt - Date.now() < 14 * 86_400_000).sort((a, b) => a.dueAt - b.dueAt)
    return { text: r.length ? `**${plural(r.length, 'reappeal')}** due in the next 14 days:\n\n${table(['Case', 'Patient', 'Due', 'At stake'], r.map((x) => [x.id, x.patientName, day(x.dueAt), usd(x.amount)]))}` : 'No reappeals are due in the next 14 days.', actions: r[0] ? [open(r[0])] : [] }
  }
  if (/prior auth|ari|authori/.test(q)) {
    const r = cases.filter((x) => x.source === 'Ari')
    return { text: r.length ? `**${plural(r.length, 'denial')}** from prior authorization:\n\n${table(head, r.map(row))}` : 'No prior-auth denials.', actions: r[0] ? [open(r[0])] : [] }
  }
  if (/top|reason|why|categor|root/.test(q)) {
    const by = new Map<string, number>(); cases.forEach((x) => by.set(x.category, (by.get(x.category) ?? 0) + 1))
    return { text: cases.length ? `**Denials by reason**\n\n${[...by].sort((a, b) => b[1] - a[1]).map(([k, n], i) => `${i + 1}. ${k}: **${n}**`).join('\n')}` : 'No denials yet.' }
  }
  if (/review|waiting|queue|open|need/.test(q)) {
    const r = of('review')
    return { text: r.length ? `**${plural(r.length, 'denial')}** waiting for your review. Each has an AI reappeal drafted:\n\n${table(head, r.map(row))}` : 'No denials are waiting for review.', actions: r[0] ? [open(r[0]), { label: `Send ${r[0].id}`, say: `send ${r[0].id}` }] : [] }
  }
  if (/summar|today|overview|how many|status|win|recover|denials/.test(q) || q.length < 3) {
    const over = of('overturned'), decided = over.length + of('upheld').length
    return { text: `**Denials**\n\n- Waiting for review: **${of('review').length}**\n- Reappeals sent: **${of('appealed').length}**\n- Overturned: **${over.length}** (${usd(over.reduce((n, x) => n + x.amount, 0))} recovered)\n- Upheld: **${of('upheld').length}** · dropped: **${of('dropped').length}**\n- Win rate: **${decided ? Math.round((over.length / decided) * 100) + '%' : '—'}**\n\nDenials come from the clearinghouse (Clara's claims) and from prior authorization (Ari).`,
      actions: [{ label: 'Show denials to review', say: 'which denials need review?', primary: true }, { label: 'What is due soon?', say: 'which reappeals are due soon?' }] }
  }
  return glossary(q)
}
