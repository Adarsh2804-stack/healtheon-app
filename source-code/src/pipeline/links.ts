/* The "Teammates" a record shows, read from its real journey (EVA → Cody → Ari → Clara → Remy / Victor).
   A record only shows teammates the visit has actually reached: a draft EVA visit shows none, an eligible
   one shows Cody once the visit has been sent on, and so on. One source of truth for every table and preview. */
import { journeys, FLOW, type Journey, type StepState } from './journey'
import type { TeammateLink } from '../cody/coding'
import type { TeammateKey } from '../components/common/TeammateAvatar'

const SHORT: Record<TeammateKey, string> = { eva: 'EVA', cody: 'CODY', ari: 'ARI', clara: 'CLARA', remy: 'REMY', victor: 'VICTOR' }
const TONE: Record<StepState, TeammateLink['tone']> = { done: 'good', working: 'info', waiting: 'warn', problem: 'bad', none: 'info', skipped: 'info' }

// journeys() reads every teammate's records; a table asks once per row, so keep one copy per moment
let cache: { at: number; list: Journey[] } | null = null
function all(): Journey[] {
  if (!cache || Date.now() - cache.at > 400) cache = { at: Date.now(), list: journeys() }
  return cache.list
}

/** Call after a change so the next read sees it at once. */
export function clearLinks() { cache = null }

function journeyOf(recordId: string): Journey | undefined {
  return all().find((j) => j.visitId === recordId || FLOW.some((t) => j.steps[t].items.some((i) => i.id === recordId)))
}

/** Every other teammate this record's visit has reached, in flow order, with that teammate's status. */
export function linksFor(owner: TeammateKey, recordId: string): TeammateLink[] {
  const j = journeyOf(recordId)
  if (!j) return []
  const out: TeammateLink[] = []
  FLOW.forEach((t) => {
    if (t === owner) return
    const step = j.steps[t]
    const item = step.items[0]
    // reached = the visit was really sent there, so that teammate holds a record for it
    if (!item) return
    out.push({
      id: t, short: SHORT[t], label: item.word,
      detail: `${item.id} · ${item.word}`,
      to: item.to,
      tone: TONE[step.state],
    })
  })
  return out
}
