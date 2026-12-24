/* Platform audit log: every action anyone takes (sign-ins, admin changes, agent workstream decisions,
   EVA appointments, IPA plans) is appended here with who, when, what and the outcome.
   Append-only from the UI; kept in this browser (localStorage), newest first, capped at 5,000. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { useAuthStore } from '../store/authStore'
import { useAdmin } from './store'

export type AuditArea =
  | 'Sign-in' | 'Users' | 'Roles & permissions' | 'Configuration' | 'Help & support'
  | 'Lookups' | 'EVA' | 'IPA plans' | 'Cody' | 'Ari' | 'Victor' | 'Clara' | 'Remy' | 'Ask teammate' | 'Settings'

export const AUDIT_AREAS: AuditArea[] = [
  'Sign-in', 'Users', 'Roles & permissions', 'Configuration', 'Lookups', 'Settings', 'Help & support',
  'EVA', 'IPA plans', 'Cody', 'Ari', 'Victor', 'Clara', 'Remy', 'Ask teammate',
]

export interface AuditEntry {
  id: string
  at: number
  user: string
  email: string
  role: string
  area: AuditArea
  action: string
  target: string
  detail: string
  outcome: 'Success' | 'Failed'
}

interface AuditState { entries: AuditEntry[]; add: (e: AuditEntry) => void }

const MAX = 5000
let seq = 0
const newId = () => `AU-${Date.now().toString(36).toUpperCase()}${(seq++).toString(36).toUpperCase()}`

// ── demo history so the log isn't empty on first open ──────────
function seedEntries(): AuditEntry[] {
  const people = [
    ['Super Admin', 'superadmin@healtheon.ai', 'Super Admin'], ['Daniel Brooks', 'sysadmin@healtheon.ai', 'System Administrator'],
    ['Tomás Rivera', 'coder@healtheon.ai', 'Medical Coder'], ['Tomás Rivera', 'coder@healtheon.ai', 'Medical Coder'],
    ['Grace Whitfield', 'priorauth@healtheon.ai', 'Prior Authorization Specialist'], ['Nora Diaz', 'patientaccess@healtheon.ai', 'Patient Access Staff'],
    ['Hannah Okafor', 'denials@healtheon.ai', 'Denials Specialist'], ['Marcus Lee', 'biller@healtheon.ai', 'Medical Biller'],
    ['Samuel Ortiz', 'paymentposting@healtheon.ai', 'Payment Posting Specialist'], ['Maria Holt', 'revenuecycle@healtheon.ai', 'Revenue Cycle Specialist'],
  ] as const
  const events: [number, AuditArea, string, string, string, AuditEntry['outcome']?][] = [
    [0, 'Sign-in', 'Signed in', 'superadmin@healtheon.ai', 'Password + MFA'],
    [5, 'EVA', 'Scheduled appointment', 'EVA-1053 · Victor Alvarez', 'Saved as draft · visit Dec 19, 2026'],
    [5, 'EVA', 'Ran eligibility check', 'EVA-1052 · Hannah Kim', '270 sent to clearinghouse · 271: Exhausted (EB*F)'],
    [5, 'Sign-in', 'Signed in', 'patientaccess@healtheon.ai', 'Password'],
    [3, 'Cody', 'Approved codes', 'Note N-2041 · Aisha Bello', '3 ICD-10, 2 CPT · modifier 59 added'],
    [2, 'Cody', 'Edited codes', 'Note N-2038 · Owen Murphy', 'Replaced I10 with I11.9'],
    [4, 'Ari', 'Approved submission (GO)', 'Case PA-3307 · Owen Murphy', 'MRI lumbar spine · Aetna'],
    [4, 'Ari', 'Stopped case (NO-GO)', 'Case PA-3312 · Marcus Bell', 'Missing conservative therapy notes'],
    [6, 'Victor', 'Approved appeal', 'VC-3108 · Sofia Nguyen', 'Prior-auth denial CO-197 · sent to payer'],
    [6, 'Victor', 'Bulk-approved corrections', '2 claim denials', 'VC-3131, VC-3134'],
    [7, 'Clara', 'Submitted claim', 'CLM-88213 · Daniel Okafor', '837P · clearinghouse ref CH-55102'],
    [8, 'Remy', 'Approved posting', 'ERA batch RB-7741', '$18,420.55 posted · 14 claims'],
    [8, 'Remy', 'Posting blocked', 'ERA batch RB-7745', 'EFT amount mismatch', 'Failed'],
    [1, 'Users', 'Invited user', 'denials2@healtheon.ai', 'Role: Denials Specialist'],
    [1, 'Users', 'Suspended user', 'biller2@healtheon.ai', 'Status Active → Suspended'],
    [0, 'Roles & permissions', 'Granted permission', 'Medical Coder · Claims', 'Added: edit'],
    [0, 'Roles & permissions', 'Granted permission', 'Medical Biller · Claims', 'Added: export'],
    [0, 'Configuration', 'Changed settings', 'System settings', 'Password rotation: Every 60 days → Every 90 days'],
    [0, 'IPA plans', 'Uploaded plan list', 'HEALTH IPA', 'health-ipa-plans.xlsx · 9 plans'],
    [3, 'Ask teammate', 'Asked Cody', 'Ask panel', '“Which notes are waiting on documentation?”'],
    [7, 'Sign-in', 'Sign-in failed', 'biller@healtheon.ai', 'Wrong password', 'Failed'],
    [9, 'Remy', 'Ran posting to human gate', 'ERA batch RB-7750', 'Ready for review'],
    [2, 'Cody', 'Imported notes from EHR', '6 patients', 'Batch import complete · 24 codes suggested'],
    [5, 'EVA', 'Deleted appointment', 'EVA-1039 · Test Patient', 'Draft removed'],
    [6, 'Victor', 'Wrote off balance', 'VC-3140 · Elena Petrova', '$212.00 · timely filing'],
    [4, 'Ari', 'Re-checked payer status', 'Case PA-3307 · Owen Murphy', 'Payer answer: Approved'],
    [1, 'Help & support', 'Opened support request', 'SR-1042', 'Clearinghouse connection question'],
    [9, 'Sign-in', 'Signed out', 'revenuecycle@healtheon.ai', ''],
  ]
  const now = Date.now()
  return events.map(([p, area, action, target, detail, outcome], i) => {
    const [user, email, role] = people[p]
    return { id: `AU-SEED${i}`, at: now - (i + 1) * 2.7 * 3_600_000 - (i % 4) * 610_000, user, email, role, area, action, target, detail, outcome: outcome ?? 'Success' }
  })
}

export const useAudit = create<AuditState>()(
  persist(
    (set) => ({
      entries: seedEntries(),
      add: (e) => set((s) => ({ entries: [e, ...s.entries].slice(0, MAX) })),
    }),
    { name: 'healtheon-audit', version: 2, migrate: () => ({ entries: seedEntries() }) as unknown as AuditState },
  ),
)

/** The signed-in person, as the audit log names them. */
function actor(fallbackEmail?: string) {
  const email = useAuthStore.getState().user?.email ?? fallbackEmail ?? ''
  const { users, roles } = useAdmin.getState()
  const u = users.find((x) => x.email.toLowerCase() === email.toLowerCase())
  const role = u ? roles.find((r) => r.id === u.roleId)?.name ?? u.roleId : ''
  return { user: u?.name ?? (email || 'Unknown user'), email, role }
}

/** Record one action. Call it right after the action happens. */
export function logAudit(e: { area: AuditArea; action: string; target?: string; detail?: string; outcome?: AuditEntry['outcome']; email?: string; system?: string }) {
  try {
    // automatic steps (an AI teammate or the clearinghouse) are credited to the system, not the signed-in person
    const who = e.system ? { user: e.system, email: '', role: e.system === 'Clearinghouse' ? 'External system' : 'AI teammate' } : actor(e.email)
    useAudit.getState().add({
      id: newId(), at: Date.now(), ...who, area: e.area, action: e.action,
      target: e.target ?? '', detail: e.detail ?? '', outcome: e.outcome ?? 'Success',
    })
  } catch { /* the log must never break the action it records */ }
}
