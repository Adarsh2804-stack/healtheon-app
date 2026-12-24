import { logAudit } from '../admin/audit'
/* IPA plans (admins): which plans each IPA is contracted for, and which IPA each provider group
   bills through. Kept in this browser (localStorage) so admin changes survive a reload. */
import { PROVIDER_GROUPS } from './frontdesk'

export interface IpaPlan { healthplan: string; product: string }
export interface Ipa { name: string; plans: IpaPlan[]; change: string }
interface IpaState { ipas: Ipa[]; groupIpa: Record<string, string> }

const KEY = 'healtheon-eva-ipa'
const stamp = (what: string, who: string) =>
  `${what} by ${who}, ${new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}`

const SAMPLE: IpaPlan[] = [
  ['HEALTH IPA AETNA POS', 'Aetna Choice POS II'], ['HEALTH IPA AETNA POS', 'AETNA CHOICE POINT OF SERVICE II (CP2)'],
  ['HEALTH IPA AETNA EPO', 'Aetna Elect Choice EPO'], ['HEALTH IPA HUMANA PPO', 'Humana Gold Plan'],
  ['HEALTH IPA UNITEDHEALTHCARE HMO', 'Gold Plan HMO'], ['HEALTH IPA UNITEDHEALTHCARE PPO', 'CHOICE PLUS'],
  ['HEALTH IPA BLUE CROSS PPO', 'INCENTIVE'], ['HEALTH IPA CIGNA', 'Open Access Plus'], ['HEALTH IPA OSCAR', 'OSCARGOLD'],
].map(([healthplan, product]) => ({ healthplan, product }))

const SAMPLE2: IpaPlan[] = [
  ['GULF COAST IPA AETNA HMO', 'Aetna Select HMO'], ['GULF COAST IPA CIGNA', 'Cigna Connect'],
  ['GULF COAST IPA MOLINA', 'Molina Marketplace Silver'], ['GULF COAST IPA AMBETTER', 'Ambetter Balanced Care'],
].map(([healthplan, product]) => ({ healthplan, product }))

function initial(): IpaState {
  const groupIpa: Record<string, string> = {}
  PROVIDER_GROUPS.forEach((g, i) => { groupIpa[g.npi] = i % 3 === 2 ? '' : i % 4 === 3 ? 'GULF COAST IPA' : 'HEALTH IPA' })
  return {
    ipas: [
      { name: 'HEALTH IPA', plans: SAMPLE, change: 'sample list loaded (9 plans) by practice data, Dec 2, 2026, 4:05 PM' },
      { name: 'GULF COAST IPA', plans: SAMPLE2, change: 'sample list loaded (4 plans) by practice data, Dec 2, 2026, 4:06 PM' },
    ],
    groupIpa,
  }
}

export function loadIpa(): IpaState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as IpaState
  } catch { /* fall through to the sample */ }
  return initial()
}
function store(s: IpaState) { localStorage.setItem(KEY, JSON.stringify(s)); return s }

export function setGroupIpa(s: IpaState, npi: string, ipa: string) {
  logAudit({ area: 'IPA plans', action: 'Changed provider group IPA', target: `NPI ${npi}`, detail: `${s.groupIpa[npi] || 'No IPA'} → ${ipa || 'No IPA'}` })
  return store({ ...s, groupIpa: { ...s.groupIpa, [npi]: ipa } })
}

export function replacePlans(s: IpaState, name: string, plans: IpaPlan[], who: string, file: string) {
  const change = stamp(`${file} uploaded (${plans.length} plans)`, who)
  const exists = s.ipas.some((i) => i.name === name)
  logAudit({ area: 'IPA plans', action: exists ? 'Uploaded plan list' : 'Added IPA', target: name, detail: `${file} · ${plans.length} plans` })
  const ipas = exists ? s.ipas.map((i) => (i.name === name ? { ...i, plans, change } : i)) : [...s.ipas, { name, plans, change }]
  return store({ ...s, ipas })
}
export function addPlan(s: IpaState, name: string, plan: IpaPlan, who: string) {
  logAudit({ area: 'IPA plans', action: 'Added plan', target: name, detail: `${plan.healthplan} · ${plan.product}` })
  return store({ ...s, ipas: s.ipas.map((i) => (i.name === name ? { ...i, plans: [...i.plans, plan], change: stamp(`added ${plan.product}`, who) } : i)) })
}
export function removePlan(s: IpaState, name: string, idx: number, who: string) {
  const p = s.ipas.find((i) => i.name === name)?.plans[idx]
  logAudit({ area: 'IPA plans', action: 'Removed plan', target: name, detail: p ? `${p.healthplan} · ${p.product}` : '' })
  return store({ ...s, ipas: s.ipas.map((i) => (i.name === name ? { ...i, plans: i.plans.filter((_, k) => k !== idx), change: stamp(`removed ${i.plans[idx]?.product ?? 'a plan'}`, who) } : i)) })
}

/** Turn sheet rows into plans: needs the header columns "Healthplan Name" and "Product Names". */
export function plansFromRows(rows: string[][]): IpaPlan[] {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '')
  const h = rows.findIndex((r) => r.some((c) => norm(c) === 'healthplanname') && r.some((c) => norm(c) === 'productnames'))
  if (h < 0) throw new Error('The file needs the columns "Healthplan Name" and "Product Names" in its first rows.')
  const hp = rows[h].findIndex((c) => norm(c) === 'healthplanname')
  const pr = rows[h].findIndex((c) => norm(c) === 'productnames')
  const plans = rows.slice(h + 1).map((r) => ({ healthplan: (r[hp] ?? '').trim(), product: (r[pr] ?? '').trim() })).filter((p) => p.healthplan || p.product)
  if (!plans.length) throw new Error('The file has the right columns but no plans under them.')
  return plans
}
