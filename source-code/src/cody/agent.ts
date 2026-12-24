/* Ask Cody · the coder's work from chat: check a note, code the next one, pull from the EHR,
   list notes by status, show a note's codes or why it failed. Anything else returns null and
   goes to the grounded Q&A. */
import type { AgentReply } from '../eva/agent'
import { STATUS_WORD, check, finalCheck, get, list, pullFromEhr, signNote, statusOf, type CodeStatus, type NoteRecord } from './coding'
import { sendToClara, get as getClaim, CLAIM_WORD } from '../clara/claims'

const WAIT_MS = 10_600 // a little longer than Cody's four coding steps

const byId = (q: string) => {
  const m = q.match(/\bcdy[-\s]?(\d{3,5})\b/i)
  return m ? get(`CDY-${m[1]}`) : null
}
const byName = (q: string) => {
  const low = q.toLowerCase()
  return list().find((r) => low.includes(r.patientName.toLowerCase()) || low.includes(r.patientName.split(' ')[1].toLowerCase())) ?? null
}
const target = (q: string) => byId(q) ?? byName(q)

function codesText(r: NoteRecord) {
  const s = statusOf(r)
  if (s === 'procedure_pending') return `**${r.id}** (${r.patientName}) hasn't been checked yet.`
  if (s === 'verifying' || s === 'in_progress') return `**${r.id}** (${r.patientName}) is still being coded.`
  if (!r.result || s === 'failed') return `**${r.id}** (${r.patientName}) failed: ${r.result?.failed ?? 'no codes'}`
  const lines = r.result.codes.map((c) => `- **${c.code}** ${c.desc} (${c.kind.toLowerCase()})`).join('\n')
  const procs = r.result.procedures.map((p) => p.name).join(', ')
  const auth = !r.result.priorAuth ? '' : s === 'coded' && r.auth ? `\n\nPrior auth **${r.auth.ref}** on file for **${procs}**. CPT coding is finished.` : r.auth ? `\n\nPrior auth **${r.auth.ref}** is back from Ari. Run the final check to finish CPT coding for **${procs}**.` : `\n\nPartially coded: **${procs}** needs prior authorization from Ari.`
  return `**${r.id}** · ${r.patientName} · ${r.setting ?? ''} · ${STATUS_WORD[s]}\n\n${lines}${auth}`
}

function startCheck(r: NoteRecord): AgentReply {
  if (r.startedAt !== null) return { text: codesText(r), actions: [{ label: `Open ${r.id}`, to: `/cody/records/${r.id}` }] }
  check(r.id)
  return {
    text: `Checking **${r.id}** for ${r.patientName}. I'm reading the doctor notes and assigning ICD-10-CM codes. Status: **Verifying**.`,
    later: new Promise((res) => setTimeout(() => {
      const done = get(r.id)!
      res({ text: codesText(done), actions: [{ label: `Open ${r.id}`, to: `/cody/records/${r.id}`, primary: true }, ...(done.result?.priorAuth ? [{ label: 'Send to Ari', to: '/ari' }] : [])] })
    }, WAIT_MS)),
  }
}

const STATUS_WORDS: [RegExp, CodeStatus][] = [
  [/fail/, 'failed'], [/partial/, 'partially_coded'], [/pending|waiting|to code|not (yet )?coded/, 'procedure_pending'],
  [/in progress|being coded/, 'in_progress'], [/verifying/, 'verifying'], [/\bcoded\b|done|finished/, 'coded'],
]

export function resetCodyAgent() { /* stateless */ }

const FINAL_WAIT = 5_600 // a little longer than the final CPT check
const open = (r: NoteRecord, primary = true) => ({ label: `Open ${r.id}`, to: `/cody/records/${r.id}`, primary })

function sendText(r: NoteRecord, me: string): AgentReply {
  const s = statusOf(r)
  if (r.claimId) { const c = getClaim(r.claimId); return { text: `**${r.id}** is already with Clara as claim **${r.claimId}**${c ? ` (${CLAIM_WORD[c.status]})` : ''}.`, actions: [{ label: `Open ${r.claimId}`, to: `/clara/claims/${r.claimId}`, primary: true }] } }
  if (s !== 'coded') return { text: `**${r.id}** is ${STATUS_WORD[s].toLowerCase()}. Only coded notes go to Clara${s === 'partially_coded' ? ': it needs prior auth from Ari and the final check first' : ''}.`, actions: [open(r)] }
  const id = sendToClara(r.id, me)
  return { text: `Sent **${r.id}** (${r.patientName}) to Clara. She built claim **${id}** as a CMS-1500 / 837P${r.auth ? ` with prior auth ${r.auth.ref}` : ''}. Status: **Ready for review**.`, actions: [{ label: `Open ${id} in Clara`, to: `/clara/claims/${id}`, primary: true }, open(r, false)] }
}

export async function runCodyAgent(raw: string, me = 'Medical coder'): Promise<AgentReply | null> {
  const q = raw.trim().toLowerCase()
  const t0 = target(q)

  if (/^confirm\b/.test(q) && t0) {
    if (/\bclara\b/.test(q)) return sendText(t0, me)
    if (/\bsign\b/.test(q)) {
      if (t0.signed) return { text: `**${t0.id}** is already e-signed by ${t0.signed.by}.`, actions: [open(t0)] }
      signNote(t0.id, me)
      return { text: `E-signed the codes on **${t0.id}** as ${me}. The signature and time are saved on the note and in the logs.`, actions: [...(statusOf(t0) === 'coded' && !t0.claimId ? [{ label: 'Send to Clara', say: `send ${t0.id} to clara`, primary: true }] : []), open(t0, false)] }
    }
  }
  if (q === 'cancel') return { text: 'Okay, nothing was changed.' }

  // send coded notes to Clara (one, the next, or all)
  if (/\bclara\b|\bclaim\b/.test(q) && /\b(send|bill|create|make)\b/.test(q)) {
    if (/\ball\b/.test(q)) {
      const ready = list().filter((r) => statusOf(r) === 'coded' && !r.claimId)
      if (!ready.length) return { text: 'Every coded note is already with Clara.' }
      const ids = ready.map((r) => sendToClara(r.id, me)).filter(Boolean)
      return { text: `Sent **${ids.length} coded note${ids.length === 1 ? '' : 's'}** to Clara: claims ${ids.join(', ')}. They're **Ready for review** in Clara.`, actions: [{ label: 'Open Clara', to: '/clara', primary: true }] }
    }
    const r = t0 ?? (/\b(next|oldest|first)\b/.test(q) ? list().filter((x) => statusOf(x) === 'coded' && !x.claimId).sort((a, b) => a.createdAt - b.createdAt)[0] ?? null : null)
    if (!r) return { text: /\b(next|oldest|first)\b/.test(q) ? 'Every coded note is already with Clara.' : 'Which note? Say "send CDY-2045 to Clara", or "send the next coded note to Clara".' }
    if (statusOf(r) !== 'coded' || r.claimId) return sendText(r, me)
    return { text: `Send **${r.id}** (${r.patientName}) to Clara to build the claim?\n\n${codesText(r)}`, actions: [{ label: 'Yes, send to Clara', say: `confirm clara ${r.id}`, primary: true }, { label: 'Cancel', say: 'cancel' }] }
  }

  // final CPT check after Ari's approval
  if (/\bfinal\b|finish coding|cpt coding/.test(q)) {
    const r = t0 ?? list().filter((x) => statusOf(x) === 'partially_coded' && x.auth).sort((a, b) => a.createdAt - b.createdAt)[0] ?? null
    if (!r) return { text: 'No partially coded notes have prior auth back from Ari yet.', actions: [{ label: 'Open Ari', to: '/ari' }] }
    if (statusOf(r) !== 'partially_coded') return { text: `**${r.id}** is ${STATUS_WORD[statusOf(r)].toLowerCase()}, so it doesn't need the final check.`, actions: [open(r)] }
    if (!r.auth) return { text: `**${r.id}** is waiting for prior auth from Ari before the final check.`, actions: [{ label: 'Open Ari', to: '/ari', primary: true }] }
    finalCheck(r.id)
    return { text: `Running the final check on **${r.id}** with prior auth **${r.auth.ref}**. I'm finishing the CPT coding…`,
      later: new Promise((res) => setTimeout(() => { const d = get(r.id)!; res({ text: `**${d.id}** is now **${STATUS_WORD[statusOf(d)]}**.\n\n${codesText(d)}`, actions: [{ label: 'Send to Clara', say: `send ${d.id} to clara`, primary: true }, open(d, false)] }) }, FINAL_WAIT)) }
  }

  // doctor e-signature
  if (t0 && /e-?sign|signature|\bsign\b/.test(q)) {
    if (!t0.result || statusOf(t0) === 'procedure_pending' || statusOf(t0) === 'verifying' || statusOf(t0) === 'in_progress') return { text: `**${t0.id}** has no codes to sign yet.`, actions: [open(t0)] }
    if (t0.signed) return { text: `**${t0.id}** is already e-signed by ${t0.signed.by}.`, actions: [open(t0)] }
    return { text: `E-sign the codes on **${t0.id}** as ${me}?\n\n${codesText(t0)}`, actions: [{ label: 'Yes, e-sign', say: `confirm sign ${t0.id}`, primary: true }, { label: 'Cancel', say: 'cancel' }] }
  }

  if (/pull|sync|import|fetch/.test(q) && /ehr|notes?/.test(q)) {
    const n = pullFromEhr()
    return { text: `Pulled **${n} new doctor note${n === 1 ? '' : 's'}** from the EHR. ${n === 1 ? 'It is' : 'They are'} now **Pending**.`, actions: [{ label: 'Code next note', say: 'code the next note', primary: true }, { label: 'Open doctor notes', to: '/cody?status=procedure_pending' }] }
  }

  if (/\b(next|oldest)\b/.test(q) && /\b(code|check|note)\b/.test(q)) {
    const next = list().filter((r) => statusOf(r) === 'procedure_pending').sort((a, b) => a.createdAt - b.createdAt)[0]
    return next ? startCheck(next) : { text: 'No notes are waiting. Everything is coded or in progress.', actions: [{ label: 'Pull from EHR', say: 'pull notes from the EHR' }] }
  }

  if (/\b(check|code|run)\b/.test(q) && /\ball\b/.test(q)) {
    const pend = list().filter((r) => statusOf(r) === 'procedure_pending')
    if (!pend.length) return { text: 'No notes are waiting for coding.' }
    pend.forEach((r) => check(r.id))
    return { text: `Started coding **${pend.length} note${pend.length === 1 ? '' : 's'}**: ${pend.map((r) => r.id).join(', ')}. They show **Verifying** for a few seconds.`, actions: [{ label: 'Open doctor notes', to: '/cody' }] }
  }

  const r = target(q)
  if (r && /\b(why|reason)\b/.test(q)) {
    return { text: statusOf(r) === 'failed' ? `**${r.id}** failed: ${r.result?.failed} Correct the notes on its page and check again.` : codesText(r), actions: [{ label: `Open ${r.id}`, to: `/cody/records/${r.id}` }] }
  }
  if (r && /\b(check|code|run|start)\b/.test(q) && !/\bcodes\b/.test(q)) return startCheck(r)
  if (r && /\b(codes?|status|show|what|open|icd)\b/.test(q)) return { text: codesText(r), actions: [{ label: `Open ${r.id}`, to: statusOf(r) === 'procedure_pending' || statusOf(r) === 'verifying' ? '/cody' : `/cody/records/${r.id}` }] }

  if (/\b(show|list|which|how many)\b/.test(q)) {
    const hit = STATUS_WORDS.find(([re]) => re.test(q))
    if (hit) {
      const rows = list().filter((x) => statusOf(x) === hit[1])
      if (!rows.length) return { text: `No notes are **${STATUS_WORD[hit[1]]}** right now.` }
      const table = rows.slice(0, 8).map((x) => `| ${x.id} | ${x.patientName} | ${x.serviceDate} |`).join('\n')
      return { text: `**${rows.length}** note${rows.length === 1 ? ' is' : 's are'} **${STATUS_WORD[hit[1]]}**:\n\n| ID | Patient | Service date |\n|---|---|---|\n${table}${rows.length > 8 ? `\n\n…and ${rows.length - 8} more.` : ''}`,
        actions: [{ label: 'Open the list', to: `/cody?status=${hit[1]}` }] }
    }
  }
  return null
}
