/**
 * Demo routes for Clara (claim build, review and submission): /api/clara/*.
 * 16 Cody-coded patients wait in "Ready for claim review" and 12 claims are in
 * history. Running a claim builds an 837P (plus an 837I for facility visits)
 * and parks it at the human gate; APPROVE submits it to the clearinghouse and
 * REJECT holds it. Both update the in-memory lists.
 */
import { createJob, defineRoutes, reply, seeded } from '../registry'

type Line = { lineNumber: number; procedureCode: string; quantity: number; billedAmount: string; modifiers?: string[]; diagnosisPointers?: number[]; revenueCode?: string }

interface Visit {
  dx: [string, string][]
  lines: [string, number, number, string[]?][] // cpt, qty, unit price, modifiers
  pos: string
  facility?: [string, string, number][] // revenue code, hcpcs, amount
  pa?: boolean
}

const VISITS: Visit[] = [
  { dx: [['E11.65', 'ABK'], ['I10', 'ABF']], lines: [['99214', 1, 215, ['25']], ['11200', 1, 128], ['83036', 1, 42]], pos: '11' },
  { dx: [['M54.16', 'ABK'], ['M51.26', 'ABF']], lines: [['99204', 1, 325], ['72148', 1, 1840]], pos: '22', pa: true, facility: [['0610', '72148', 2450], ['0510', 'G0463', 380]] },
  { dx: [['J45.41', 'ABK']], lines: [['99213', 1, 145], ['94060', 1, 96], ['J7613', 2, 18]], pos: '11' },
  { dx: [['S83.241A', 'ABK'], ['M23.211', 'ABF']], lines: [['29881', 1, 4350, ['RT']], ['01400', 1, 860]], pos: '22', pa: true, facility: [['0360', '29881', 6125], ['0370', '01400', 1450], ['0250', 'J2704', 95]] },
  { dx: [['Z00.00', 'ABK'], ['E78.5', 'ABF']], lines: [['99396', 1, 285], ['80061', 1, 58], ['85025', 1, 24]], pos: '11' },
  { dx: [['I50.32', 'ABK'], ['I34.0', 'ABF']], lines: [['99215', 1, 295], ['93306', 1, 1420]], pos: '11' },
  { dx: [['K63.5', 'ABK'], ['Z12.11', 'ABF']], lines: [['45380', 1, 1650], ['88305', 2, 135]], pos: '24', facility: [['0750', '45380', 2860], ['0300', '88305', 240]] },
  { dx: [['F41.1', 'ABK']], lines: [['90837', 1, 210]], pos: '02' },
  { dx: [['M17.11', 'ABK']], lines: [['99213', 1, 145, ['25']], ['20610', 1, 380, ['RT']], ['J1030', 1, 32]], pos: '11' },
  { dx: [['L40.50', 'ABK'], ['M07.30', 'ABF']], lines: [['99214', 1, 215], ['J0135', 2, 3490], ['96372', 1, 45]], pos: '11', pa: true },
  { dx: [['N39.0', 'ABK']], lines: [['99283', 1, 540], ['81001', 1, 18], ['87086', 1, 34]], pos: '23', facility: [['0450', '99283', 1180], ['0300', '81001', 60]] },
  { dx: [['M25.511', 'ABK']], lines: [['97110', 4, 46], ['97140', 2, 48], ['97161', 1, 165]], pos: '11' },
]

const PATIENTS = [
  'Grace Harlow', 'Marcus Bell', 'Sofia Rivera', 'Daniel Okafor', 'Priya Nair', 'Henry Walsh', 'Amara Johnson',
  'Lucas Moreau', 'Evelyn Chen', 'Tomás Alvarez', 'Ruth Feldman', 'Kwame Mensah', 'Olivia Brandt', 'Samuel Ortiz',
  'Nadia Haddad', 'Isaac Turner', 'Mei Tanaka', 'Robert Kline', 'Aisha Bello', 'Victor Lindqvist', 'Hannah Price',
  'Diego Navarro', 'Fatima Qureshi', 'Leo Gallagher', 'Chloe Dubois', 'Arjun Mehta', 'Beatrice Lowe', 'Jonah Weiss',
]
const PAYER_IDS = ['60054', '87726', '62308', '00621', '61101', '00952', '47198']

interface Claim {
  claim_id: string
  patient_id: string
  patient_label: string
  visit: Visit
  payerId: string
  memberId: string
  dos: string
  ran: boolean
  human_decision: 'APPROVE' | 'REJECT' | null
  submission_state: string | null
  ch_ref: Record<string, string> | null
  inst_ch_ref: Record<string, string> | null
  pipeline_coded: boolean
}

const rnd = seeded(5150)
const money = (n: number) => n.toFixed(2)

const claims: Claim[] = PATIENTS.map((name, i) => {
  const slug = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, '-')
  const dos = new Date(Date.now() - (2 + Math.floor(rnd() * 18)) * 86_400_000).toISOString().slice(0, 10)
  const history = i >= 16
  const decision = history ? (i === 21 || i === 26 ? 'REJECT' : i === 24 ? null : 'APPROVE') : null
  return {
    claim_id: `CLM-${String(26_1040 + i * 13)}`,
    patient_id: slug,
    patient_label: name,
    visit: VISITS[(i * 5) % VISITS.length],
    payerId: PAYER_IDS[i % PAYER_IDS.length],
    memberId: `${['W', 'U', 'C', 'X', 'H', '1E', 'A'][i % 7]}${Math.floor(100000000 + rnd() * 899999999)}`,
    dos,
    ran: history,
    human_decision: decision,
    submission_state: decision === 'APPROVE' ? (i === 19 ? 'queued' : 'submitted') : decision === 'REJECT' ? 'rejected' : null,
    ch_ref: decision === 'APPROVE' ? { claim_id: `CH${880000 + i * 71}`, trace_id: `TRN-${(9_400_000 + i * 977).toString(36).toUpperCase()}` } : null,
    inst_ch_ref: null,
    pipeline_coded: true,
  }
})
for (const c of claims) if (c.ch_ref && c.visit.facility) c.inst_ch_ref = { claim_id: `CHI${880000 + Number(c.claim_id.slice(-4))}`, trace_id: `${c.ch_ref.trace_id}-I` }

function profRequest(c: Claim) {
  const v = c.visit
  const lines: Line[] = v.lines.map(([cpt, qty, price, mods], i) => ({
    lineNumber: i + 1, procedureCode: cpt, quantity: qty, billedAmount: money(qty * price),
    ...(mods ? { modifiers: mods } : {}), diagnosisPointers: v.dx.map((_, j) => j + 1).slice(0, 2),
  }))
  const total = v.lines.reduce((s, [, q, p]) => s + q * p, 0)
  return {
    claimType: 'professional' as const, payerId: c.payerId, npi: '1467582301', taxId: '36-4820917', memberId: c.memberId,
    billedAmount: money(total), dateOfService: c.dos, placeOfService: v.pos,
    diagnoses: v.dx.map(([code, qualifier]) => ({ code, qualifier })),
    serviceLines: lines,
    ...(v.pa ? { priorAuthNumber: `PA${c.claim_id.slice(-6)}77` } : {}),
  }
}

function instRequest(c: Claim) {
  const f = c.visit.facility
  if (!f) return null
  return {
    claimType: 'institutional' as const, payerId: c.payerId, npi: '1952318470', taxId: '36-4820917', memberId: c.memberId,
    billedAmount: money(f.reduce((s, [, , a]) => s + a, 0)), dateOfService: c.dos, placeOfService: c.visit.pos,
    diagnoses: c.visit.dx.map(([code], i) => ({ code, qualifier: i === 0 ? 'ABK' : 'ABF' })),
    serviceLines: f.map(([rev, hcpcs, amt], i) => ({ lineNumber: i + 1, procedureCode: hcpcs, revenueCode: rev, quantity: 1, billedAmount: money(amt) })),
    ...(c.visit.pa ? { priorAuthNumber: `PA${c.claim_id.slice(-6)}77` } : {}),
  }
}

function x12(c: Claim, kind: 'I' | 'P') {
  const req = kind === 'P' ? profRequest(c) : instRequest(c)!
  const d = c.dos.replace(/-/g, '')
  const ctl = c.claim_id.replace(/\D/g, '').padStart(9, '0')
  const segs = [
    `ISA*00*          *00*          *ZZ*BRIGHTWATER    *ZZ*CLEARHOUSE     *${d.slice(2)}*1200*^*00501*${ctl}*0*P*:`,
    `GS*HC*BRIGHTWATER*CLEARHOUSE*${d}*1200*${Number(ctl)}*X*005010X22${kind === 'P' ? '2A1' : '3A2'}`,
    `ST*837*0001*005010X22${kind === 'P' ? '2A1' : '3A2'}`,
    `BHT*0019*00*${c.claim_id}*${d}*1200*CH`,
    `NM1*85*2*BRIGHTWATER HEALTH*****XX*${req.npi}`,
    `REF*EI*${req.taxId.replace('-', '')}`,
    `NM1*IL*1*${c.patient_label.split(' ').reverse().join('*').toUpperCase()}****MI*${c.memberId}`,
    `NM1*PR*2*PAYER ${c.payerId}*****PI*${c.payerId}`,
    `CLM*${c.claim_id}*${req.billedAmount}***${req.placeOfService}:${kind === 'P' ? 'B' : 'A'}:1*Y*A*Y*Y`,
    `HI*${req.diagnoses.map((x, i) => `${i === 0 ? (kind === 'P' ? 'ABK' : 'ABK') : 'ABF'}:${x.code.replace('.', '')}`).join('*')}`,
    ...req.serviceLines.flatMap((l) => [
      `LX*${l.lineNumber}`,
      kind === 'P'
        ? `SV1*HC:${l.procedureCode}${'modifiers' in l && l.modifiers ? ':' + l.modifiers.join(':') : ''}*${l.billedAmount}*UN*${l.quantity}***1`
        : `SV2*${'revenueCode' in l ? l.revenueCode : ''}*HC:${l.procedureCode}*${l.billedAmount}*UN*${l.quantity}`,
      `DTP*472*D8*${d}`,
    ]),
    `SE*${18 + req.serviceLines.length * 3}*0001`,
    `GE*1*${Number(ctl)}`,
    `IEA*1*${ctl}`,
  ]
  return segs.join('~\n') + '~'
}

function payload(c: Claim) {
  const prof = profRequest(c)
  const inst = instRequest(c)
  return {
    claim_type: inst ? 'professional+institutional' : 'professional',
    built_claim: { claim_id: c.claim_id, patient_id: c.patient_id, encounter_date: c.dos, line_count: prof.serviceLines.length, source: 'cody' },
    ch_claim_request: prof,
    institutional_ch_claim_request: inst,
    professional_ch_claim_request: prof,
    x12_837i: inst ? x12(c, 'I') : null,
    x12_837p: x12(c, 'P'),
  }
}

function resolved(c: Claim) {
  return {
    resolved: true, already_resolved: true, review: null, ...payload(c),
    decision: c.human_decision, human_decision: c.human_decision,
    submission_state: c.submission_state, clearinghouse_ref: c.ch_ref,
    institutional_clearinghouse_ref: c.inst_ch_ref,
    professional_clearinghouse_ref: c.ch_ref,
    institutional_submission_state: c.visit.facility ? c.submission_state : null,
    professional_submission_state: c.submission_state,
  }
}

const find = (id: string) => claims.find((c) => c.claim_id === id)

defineRoutes([
  {
    method: 'get', path: '/api/clara/claims',
    handle: () => {
      const items = claims.filter((c) => c.ran).reverse().map((c) => ({
        claim_id: c.claim_id, patient_id: c.patient_id, patient_label: c.patient_label,
        claim_type: c.visit.facility ? 'professional+institutional' : 'professional',
        total_charge: profRequest(c).billedAmount,
        human_decision: c.human_decision, submission_state: c.submission_state,
      }))
      return { items, total: items.length }
    },
  },
  {
    method: 'get', path: '/api/clara/patients/ready',
    handle: () => {
      const items = claims.filter((c) => !c.ran).map((c) => ({ patient_id: c.patient_id, patient_label: c.patient_label, claim_id: c.claim_id, pipeline_coded: c.pipeline_coded }))
      return { items, total: items.length }
    },
  },
  {
    method: 'post', path: '/api/clara/claims/:id/run',
    handle: ({ params }) => {
      const c = find(params.id)
      if (!c) return reply(404, { detail: 'Claim not found' })
      if (c.human_decision) return createJob('clara_run', resolved(c), 700, { patient_id: c.patient_id })
      // Move it to history right away (the run is under way), as the real demo data does.
      c.ran = true
      return createJob('clara_run', () => {
        const p = payload(c)
        return {
          parked: true,
          review: { type: 'claim_review', claim_id: c.claim_id, patient_id: c.patient_id, prompt: 'Review the built claim and APPROVE to submit to the clearinghouse, or REJECT to hold it.', ...p },
          ...p,
          emit: ['CO-1 intake complete', 'CO-2 scrub passed (0 edits)', 'CO-3 claim built — waiting at human gate'],
        }
      }, 1800, { patient_id: c.patient_id })
    },
  },
  {
    method: 'post', path: '/api/clara/claims/:id/decision',
    handle: ({ params, body }) => {
      const c = find(params.id)
      if (!c) return reply(404, { detail: 'Claim not found' })
      if (c.human_decision) return createJob('clara_decision', resolved(c), 600, { patient_id: c.patient_id })
      const decision = body?.decision === 'REJECT' ? 'REJECT' : 'APPROVE'
      c.ran = true
      c.human_decision = decision
      c.submission_state = decision === 'APPROVE' ? 'submitted' : 'rejected'
      if (decision === 'APPROVE') {
        const n = Date.now().toString(36).toUpperCase()
        c.ch_ref = { claim_id: `CH${n}`, trace_id: `TRN-${n}` }
        if (c.visit.facility) c.inst_ch_ref = { claim_id: `CHI${n}`, trace_id: `TRN-${n}-I` }
      }
      return createJob('clara_decision', () => ({
        ...resolved(c), resolved: false, already_resolved: false,
        emit: decision === 'APPROVE' ? ['CO-5 submitted to clearinghouse', '999 accepted'] : ['Claim held — not submitted'],
      }), 1500, { patient_id: c.patient_id })
    },
  },
])
