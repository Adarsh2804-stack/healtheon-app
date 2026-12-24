import { PICS } from '../assets/pics'
import { AVATARS } from '../assets/avatars'
/* ============================================================
   HealtheonAI Workspace — shared data layer (single context)
   The 8 agentic AI teammates (+ IRIS) and the one deployment
   config. Ported from the Workspace prototype's data/config.js;
   the Health-System / RCM-Firm switcher has been dropped — this
   app runs the Health-System context only.
   ============================================================ */

export interface Teammate {
  id: string
  name: string
  sub: string
  office: 'front' | 'mid' | 'back' | 'intel'
  tier: string
  icon: string
  img: string
  scene: string
  mode: 'shadow' | 'copilot' | 'autopilot'
  posture: 'descriptive' | 'predictive' | 'prescriptive'
  lens: Array<'clinical' | 'financial' | 'systems'>
  grad: string
  accent: string
  blurb: string
}

export const TEAMMATES: Teammate[] = [
  { id: 'aria', name: 'Sophia', sub: 'Operations Orchestrator', office: 'intel', tier: 'Orchestrator', icon: 'hub',
    img: PICS.aria_face, scene: PICS.aria,
    mode: 'autopilot', posture: 'prescriptive', lens: ['clinical', 'financial', 'systems'],
    grad: 'from-[#dfe3fb] to-[#c7ceea]', accent: '#3346d3',
    blurb: 'Human Attention Director. Routes the few events that need a person and orchestrates the other seven agents end to end.' },

  { id: 'eva', name: 'EVA', sub: 'Eligibility & Benefits', office: 'front', tier: 'Front Office', icon: 'verified_user',
    img: AVATARS.eva, scene: AVATARS.eva,
    mode: 'autopilot', posture: 'descriptive', lens: ['systems', 'financial'],
    grad: 'from-[#dfe3fb] to-[#dbe2fe]', accent: '#2f8f86',
    blurb: 'Verifies coverage and benefits before service. Fires 270/271, resolves COB, flags terminations and plan changes.' },

  { id: 'reggie', name: 'ARI', sub: 'Pre-Authorization', office: 'front', tier: 'Front Office', icon: 'fact_check',
    img: AVATARS.ari, scene: AVATARS.ari,
    mode: 'copilot', posture: 'predictive', lens: ['clinical', 'systems'],
    grad: 'from-[#dbe2fe] to-[#dfe3fb]', accent: '#3f6cae',
    blurb: 'Predicts which encounters need prior auth, compiles the clinical bundle, and escalates peer-to-peer to a human.' },

  { id: 'cody', name: 'CODY', sub: 'Coding Agent', office: 'mid', tier: 'Middle Office', icon: 'code',
    img: AVATARS.cody, scene: AVATARS.cody,
    mode: 'autopilot', posture: 'prescriptive', lens: ['clinical', 'systems'],
    grad: 'from-[#ffd6e7] to-[#c7ceea]', accent: '#7a4fb0',
    blurb: 'Codes ICD-10 / CPT / DRG with calibrated confidence. Self-audits and holds low-confidence charts for review.' },

  { id: 'tally', name: 'TALLY', sub: 'Charge Capture & Reconciliation', office: 'mid', tier: 'Middle Office', icon: 'receipt_long',
    img: PICS.tally_face, scene: PICS.tally,
    mode: 'autopilot', posture: 'descriptive', lens: ['financial'],
    grad: 'from-[#dae8c3] to-[#dfe3fb]', accent: '#566246',
    blurb: 'Reconciles charges against orders and the chargemaster. Catches missed, duplicate, and mismatched charges.' },

  { id: 'clara', name: 'CLARA', sub: 'Claims Manager', office: 'back', tier: 'Back Office', icon: 'send',
    img: AVATARS.clara, scene: AVATARS.clara,
    mode: 'copilot', posture: 'prescriptive', lens: ['clinical', 'financial'],
    grad: 'from-[#c7ceea] to-[#ffd6e7]', accent: '#b0567f',
    blurb: 'Scrubs and submits claims, then root-causes denials and drafts appeals — preparing the human for peer-to-peer.' },

  { id: 'bill', name: 'BILL', sub: 'Pending Claims & A/R Manager', office: 'back', tier: 'Back Office', icon: 'account_balance',
    img: PICS.bill_face, scene: PICS.bill,
    mode: 'autopilot', posture: 'predictive', lens: ['financial'],
    grad: 'from-[#dbe2fe] to-[#dae8c3]', accent: '#3f465d',
    blurb: 'Works the A/R aging worklist, detects contractual underpayments, and stages variance disputes.' },

  { id: 'cosmos', name: 'COSMOS', sub: 'Governance & Audit', office: 'intel', tier: 'Controls', icon: 'shield_person',
    img: PICS.cosmos_face, scene: PICS.cosmos,
    mode: 'shadow', posture: 'predictive', lens: ['clinical', 'systems'],
    grad: 'from-[#e2cff7] to-[#dbe2fe]', accent: '#5a6649',
    blurb: 'Screens OIG/SAM exclusions, watches LCD/NCD changes, and keeps an immutable audit trail behind every decision.' },
]

/* IRIS is the revenue-intelligence layer (analytics persona behind the
   Revenue Intelligence screen) rather than one of the eight workflow agents. */
export const IRIS: Teammate = {
  id: 'iris', name: 'IRIS', sub: 'Revenue Intelligence', office: 'intel', tier: 'Intelligence', icon: 'insights',
  img: PICS.iris_face, scene: PICS.iris,
  mode: 'copilot', posture: 'prescriptive', lens: ['financial'],
  grad: 'from-[#dfe3fb] to-[#e2cff7]', accent: '#2a37b0',
  blurb: 'Forecasts yield, ranks opportunities, and models payer-contract what-ifs for finance leadership.',
}

export function byId(id: string): Teammate {
  if (id === 'iris') return IRIS
  return TEAMMATES.find((t) => t.id === id) || IRIS
}

export interface WorkspaceConfig {
  key: string
  org: { name: string; short: string; type: string; descriptor: string }
  user: { name: string; role: string; initials: string }
  entities: string[]
  payers: string[]
  cmd: Record<string, string>
  roi: Record<string, string>
  iris: Record<string, string>
  war: { title: string; room: string; driver: string }
}

/* ---- The single deployment context (Health System) ---- */
export const CFG: WorkspaceConfig = {
  key: 'health',
  org: {
    name: 'Brightwater Regional Health', short: 'Brightwater Regional',
    type: 'Regional Health System',
    descriptor: '4 hospitals · 1,180 beds · $540M net patient revenue',
  },
  user: { name: 'Maria Holt', role: 'VP, Revenue Cycle', initials: 'MH' },
  entities: ['Brightwater Heart Institute', 'Lakeside Medical Center', 'Brightwater Children’s', 'Cedar Ridge Surgical'],
  payers: ['Aetna', 'UnitedHealth', 'BCBS of the Heartland', 'Cigna', 'Medicare'],
  cmd: {
    headlineLead: 'Today, attend to', headlineCount: 'seven', headlineTail: 'things.',
    autoHandled: '14,206', autoTotal: '14,213',
    claims: '12,847', auths: '2,340', cash: '$4.7M', coded: '8,914',
    ncr: '96.4%', daysAR: '38.2', clean: '97.8%', denial: '5.9%',
    eventsAuto: '14,206', eventsTotal: '14,213', pct: '99.95%',
  },
  roi: {
    recovered: '$2.14M', recoveredDelta: '+14% vs last month',
    costToCollect: '1.9%', costFrom: 'from 4.8%', costReduction: '61%',
    scopeLabel: 'Across 4 facilities',
  },
  iris: {
    horizon: '90-Day Revenue Forecast', budget: '$42.5M', forecast: '$40.4M',
    shortfall: '$2.1M', driver: '14% rise in cardiology technical denials',
    scenarioImpact: '$3.8M', scope: 'Brightwater enterprise',
  },
  war: {
    title: 'Cardiology Denial Surge', room: 'Brightwater Heart Institute',
    driver: 'Aetna · LCD-37841 silent policy change',
  },
}
