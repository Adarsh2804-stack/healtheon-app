/* =========================================================
   Admin data — Healtheon
   Seed data for the platform. Kept deliberately small:
   users → roles → permissions / dashboard,
   and tasks handed out by the agent workstreams.
   ========================================================= */

/* ── Permissions model ─────────────────────────────────────── */

/** Two levels only: see it, or work in it (create, change, approve, send). */
export type PermAction = 'view' | 'edit'
export const ACTIONS: PermAction[] = ['view', 'edit']
export const ACTION_LABEL: Record<PermAction, string> = { view: 'View', edit: 'Create & manage' }

export type ModuleId =
  | 'dashboard' | 'tasks' | 'pipeline' | 'intelligence' | 'eligibility' | 'coding' | 'priorauth' | 'claims' | 'denials' | 'payments'
  | 'users' | 'roles' | 'config'

export interface ModuleDef {
  id: ModuleId
  label: string
  icon: string
  group: 'My workspace' | 'AI Teammates' | 'Revenue Cycle' | 'Administration'
  /** Only these actions exist for the module — others are not offered. */
  actions: PermAction[]
}

/** One area per workflow, each run by its teammate. */
export const MODULES: ModuleDef[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'My workspace', actions: ['view'] },
  { id: 'tasks', label: 'Tasks', icon: 'checklist', group: 'My workspace', actions: ['view', 'edit'] },
  { id: 'pipeline', label: 'RCM Pipeline (patient journeys)', icon: 'account_tree', group: 'Revenue Cycle', actions: ['view'] },
  { id: 'intelligence', label: 'Revenue Intelligence (trends & forecasts)', icon: 'insights', group: 'Revenue Cycle', actions: ['view'] },
  { id: 'eligibility', label: 'Eligibility & benefits verification (EVA)', icon: 'verified_user', group: 'AI Teammates', actions: ['view', 'edit'] },
  { id: 'coding', label: 'Clinical documentation & coding (Cody)', icon: 'code', group: 'AI Teammates', actions: ['view', 'edit'] },
  { id: 'priorauth', label: 'Prior authorization (Ari)', icon: 'fact_check', group: 'AI Teammates', actions: ['view', 'edit'] },
  { id: 'claims', label: 'Claims preparation & submission (Clara)', icon: 'receipt_long', group: 'AI Teammates', actions: ['view', 'edit'] },
  { id: 'payments', label: 'Remittance (Remy)', icon: 'payments', group: 'AI Teammates', actions: ['view', 'edit'] },
  { id: 'denials', label: 'Denials management (Victor)', icon: 'gavel', group: 'AI Teammates', actions: ['view', 'edit'] },
  { id: 'users', label: 'Users', icon: 'manage_accounts', group: 'Administration', actions: ['view', 'edit'] },
  { id: 'roles', label: 'Roles & permissions', icon: 'shield_person', group: 'Administration', actions: ['view', 'edit'] },
  { id: 'config', label: 'Configuration', icon: 'tune', group: 'Administration', actions: ['view', 'edit'] },
]

/** Every role always has the Dashboard and Tasks (My tasks is common to all dashboards); they can't be switched off. */
export const ALWAYS_ON: ModuleId[] = ['dashboard', 'tasks']

export const ACTION_HELP: Record<PermAction, string> = {
  view: 'See the page and its data',
  edit: 'Create, change, approve and send records',
}

export type PermMatrix = Record<string, Partial<Record<ModuleId, PermAction[]>>>

/* ── Roles ─────────────────────────────────────────────────── */

export type TeammateId = 'eva' | 'cody' | 'ari' | 'clara' | 'remy' | 'victor'

export interface Role {
  id: string; name: string; description: string
  /** Built-in role (can't be removed). */
  system: boolean
  /** Locked: its permissions can't be changed by anyone. */
  locked?: boolean
  /** The workflows (teammates) this role works in — drives its dashboard. */
  teammates?: TeammateId[]
}

/** Roles that always have every permission — their matrix row can't be edited. */
export const FULL_ACCESS_ROLES = ['superadmin', 'admin']

export const TEAMMATE_LABEL: Record<TeammateId, string> = {
  eva: 'EVA · Eligibility', cody: 'Cody · Coding', ari: 'Ari · Prior auth', clara: 'Clara · Claims', remy: 'Remy · Remittance', victor: 'Victor · Denials',
}

/** The area each teammate works in. A person sees a teammate when their role can view that area. */
export const TEAMMATE_MODULE: Record<TeammateId, ModuleId> = {
  eva: 'eligibility', cody: 'coding', ari: 'priorauth', clara: 'claims', remy: 'payments', victor: 'denials',
}

export const ROLES: Role[] = [
  { id: 'superadmin', name: 'Super Admin', system: true, locked: true, teammates: ['eva', 'cody', 'ari', 'clara', 'remy', 'victor'],
    description: 'Owns the platform. Full access to every workflow and admin page, including managing System Administrators.' },
  { id: 'admin', name: 'System Administrator', system: true, locked: true, teammates: ['eva', 'cody', 'ari', 'clara', 'remy', 'victor'],
    description: 'Runs the platform: users and invites, roles, organization and branches, integrations, lookups, configuration and the audit log.' },
  { id: 'patientaccess', name: 'Patient Access Staff', system: true, teammates: ['eva', 'victor'],
    description: 'Registers patients, schedules visits and verifies eligibility and benefits with EVA before service. Fixes registration and eligibility issues behind denials.' },
  { id: 'receptionist', name: 'Receptionist', system: true, teammates: ['eva'],
    description: 'Front desk: registers new and existing patients, schedules appointments and runs EVA eligibility checks. EVA is their only revenue-cycle workflow.' },
  { id: 'coder', name: 'Medical Coder', system: true, teammates: ['cody', 'clara', 'victor'],
    description: 'Reviews clinical documentation and assigns ICD-10, CPT and HCPCS codes with Cody. Helps prepare claims and works coding-related denials.' },
  { id: 'codingspec', name: 'Coding Specialist', system: true, teammates: ['cody'],
    description: 'Codes doctor notes with Cody: checks the ICD-10 and CPT codes, fixes them by hand and sends them for e-sign. Cody is their only revenue-cycle workflow.' },
  { id: 'pa', name: 'Prior Authorization Specialist', system: true, teammates: ['ari'],
    description: 'Builds and submits prior authorization requests with Ari, tracks payer decisions and answers requests for more information.' },
  { id: 'clinician', name: 'Clinician', system: true, teammates: ['cody', 'ari', 'victor'],
    description: 'Reviews and e-signs codes in Cody (and can set the primary diagnosis), and gives the medical-necessity sign-off for prior authorizations and clinical appeals.' },
  { id: 'biller', name: 'Medical Biller', system: true, teammates: ['clara', 'victor'],
    description: 'Prepares, scrubs and submits claims with Clara, and works rejected and denied claims.' },
  { id: 'claimsspec', name: 'Claims Specialist', system: true, teammates: ['clara'],
    description: 'Reviews Clara\'s claims (837P / CMS-1500), approves or rejects them and submits them to the clearinghouse. Clara is their only revenue-cycle workflow.' },
  { id: 'poster', name: 'Payment Posting Specialist', system: true, teammates: ['remy'],
    description: 'Posts remittances (835) and payments with Remy, and resolves posting exceptions.' },
  { id: 'rcs', name: 'Revenue Cycle Specialist', system: true, teammates: ['remy', 'victor'],
    description: 'Oversees the revenue cycle end to end: RCM Pipeline, Revenue Intelligence, remittance and payment posting, and denials.' },
  { id: 'revintel', name: 'Revenue Intelligence Analyst', system: true, teammates: [],
    description: 'Watches the whole revenue cycle: collections, denial trends, payer mix and the RCM Pipeline. Read-only: sees every patient journey but takes no action in the teammates.' },
  { id: 'denials', name: 'Denials Specialist', system: true, teammates: ['victor'],
    description: 'Works denials and appeals with Victor, from root cause to appeal submission and follow-up.' },
]

const v: PermAction[] = ['view']
const ve: PermAction[] = ['view', 'edit']

function allFor(): Partial<Record<ModuleId, PermAction[]>> {
  return Object.fromEntries(MODULES.map((m) => [m.id, [...m.actions]])) as Partial<Record<ModuleId, PermAction[]>>
}

/** The Revenue Cycle menu (RCM Pipeline, Revenue Intelligence and the whole-cycle pages) is for revenue cycle
    roles and administrators only. Everyone else works from their teammates. */
export const REVENUE_CYCLE_ROLES = ['rcs', 'revintel']

export const PERMISSIONS: PermMatrix = {
  superadmin: allFor(),
  admin: allFor(),
  patientaccess: { dashboard: v, tasks: ve, eligibility: ve, denials: ve },
  receptionist: { dashboard: v, tasks: ve, eligibility: ve },
  coder: { dashboard: v, tasks: ve, coding: ve, claims: ve, denials: ve },
  codingspec: { dashboard: v, tasks: ve, coding: ve },
  pa: { dashboard: v, tasks: ve, priorauth: ve },
  clinician: { dashboard: v, tasks: ve, coding: ve, priorauth: ve, denials: ve },
  biller: { dashboard: v, tasks: ve, claims: ['view', 'edit'], denials: ve },
  claimsspec: { dashboard: v, tasks: ve, claims: ['view', 'edit'] },
  poster: { dashboard: v, tasks: ve, payments: ['view', 'edit'] },
  rcs: { dashboard: v, tasks: ve, pipeline: v, intelligence: v, payments: ['view', 'edit'], denials: ve },
  denials: { dashboard: v, tasks: ve, denials: ve },
  revintel: { dashboard: v, tasks: v, pipeline: ['view'], intelligence: ['view'] },
}

/* ── Users (staff who sign in) ─────────────────────────────── */

export type UserStatus = 'Active' | 'Invited' | 'Suspended'

export interface AppUser {
  id: string
  name: string
  email: string
  roleId: string
  status: UserStatus
  lastActive: string
  mfa: boolean
  /** HQ and branches this person works in. HQ sees every branch; a branch sees only its own records. */
  branchIds?: string[]
  /** Clinicians only: National Provider Identifier (10 digits) and what they practise. */
  npi?: string
  speciality?: string
}

/** Clinician roles need an NPI and a speciality: the built-in one, or any role an administrator names that way. */
export const isClinicianRole = (r?: Pick<Role, 'id' | 'name'>) => !!r && (r.id === 'clinician' || /\b(clinician|physician|doctor|nurse practitioner)s?\b/i.test(r.name))

/* ── Organization: the HQ and its branches ──────────────────── */

export interface Branch { id: string; name: string; code: string; kind: 'HQ' | 'Branch'; city: string; address: string; active: boolean }
export const BRANCHES: Branch[] = [
  { id: 'hq', name: 'Brightwater Regional Health', code: 'HQ', kind: 'HQ', city: 'Houston, TX', address: '1200 Main St, Houston, TX 77002', active: true },
  { id: 'cedar', name: 'Cedar Park Clinic', code: 'CPK', kind: 'Branch', city: 'Cedar Park, TX', address: '501 Whitestone Blvd, Cedar Park, TX 78613', active: true },
  { id: 'lakeside', name: 'Lakeside Medical Center', code: 'LKS', kind: 'Branch', city: 'Sugar Land, TX', address: '88 Lakeside Dr, Sugar Land, TX 77478', active: true },
]
/** Branch each demo user is mapped to (HQ unless listed). */
const USER_BRANCHES: Record<string, string[]> = {
  'receptionist@healtheon.ai': ['cedar'], 'patientaccess@healtheon.ai': ['cedar', 'lakeside'], 'coding@healtheon.ai': ['lakeside'],
}

/** One demo account per role; the email says the role. Password for all: Demo@123. */
export const USERS_SEED: AppUser[] = [
  { id: 'u0', name: 'Super Admin', email: 'superadmin@healtheon.ai', roleId: 'superadmin', status: 'Active', lastActive: '2026-11-26T09:20', mfa: true },
  { id: 'u1', name: 'Daniel Brooks', email: 'sysadmin@healtheon.ai', roleId: 'admin', status: 'Active', lastActive: '2026-11-26T08:47', mfa: true },
  { id: 'u2', name: 'Nora Diaz', email: 'patientaccess@healtheon.ai', roleId: 'patientaccess', status: 'Active', lastActive: '2026-11-26T08:05', mfa: false },
  { id: 'u12', name: 'Lena Park', email: 'receptionist@healtheon.ai', roleId: 'receptionist', status: 'Active', lastActive: '2026-11-26T08:15', mfa: false },
  { id: 'u3', name: 'Tomás Rivera', email: 'coder@healtheon.ai', roleId: 'coder', status: 'Active', lastActive: '2026-11-26T07:31', mfa: true },
  { id: 'u13', name: 'Aiden Cole', email: 'coding@healtheon.ai', roleId: 'codingspec', status: 'Active', lastActive: '2026-11-26T08:10', mfa: true },
  { id: 'u4', name: 'Grace Whitfield', email: 'priorauth@healtheon.ai', roleId: 'pa', status: 'Active', lastActive: '2026-11-26T06:05', mfa: true },
  { id: 'u5', name: 'Dr. Priya Raman', email: 'clinician@healtheon.ai', roleId: 'clinician', status: 'Active', lastActive: '2026-11-26T08:58', mfa: true, npi: '1356472098', speciality: 'Family medicine' },
  { id: 'u6', name: 'Marcus Lee', email: 'biller@healtheon.ai', roleId: 'biller', status: 'Active', lastActive: '2026-11-26T08:20', mfa: true },
  { id: 'u14', name: 'Sofia Bennett', email: 'claims@healtheon.ai', roleId: 'claimsspec', status: 'Active', lastActive: '2026-11-26T08:25', mfa: true },
  { id: 'u7', name: 'Samuel Ortiz', email: 'paymentposting@healtheon.ai', roleId: 'poster', status: 'Active', lastActive: '2026-11-26T06:44', mfa: true },
  { id: 'u8', name: 'Maria Holt', email: 'revenuecycle@healtheon.ai', roleId: 'rcs', status: 'Active', lastActive: '2026-11-26T09:12', mfa: true },
  { id: 'u9', name: 'Hannah Okafor', email: 'denials@healtheon.ai', roleId: 'denials', status: 'Active', lastActive: '2026-11-26T09:01', mfa: true },
  { id: 'u10', name: 'Olivia Grant', email: 'denials2@healtheon.ai', roleId: 'denials', status: 'Invited', lastActive: '', mfa: false },
  { id: 'u11', name: 'Ethan Moore', email: 'biller2@healtheon.ai', roleId: 'biller', status: 'Suspended', lastActive: '2026-10-02T13:55', mfa: false },
  { id: 'u20', name: 'Leo Fernandes', email: 'intelligence@healtheon.ai', roleId: 'revintel', status: 'Active', lastActive: '2026-12-20T16:40', mfa: true },
]

export const USERS: AppUser[] = USERS_SEED.map((u) => ({ ...u, branchIds: USER_BRANCHES[u.email] ?? ['hq'] }))

/* ── Dashboard catalog (admin assigns cards to roles) ──────── */

export type Tone = 'good' | 'warn' | 'bad' | 'neutral'

export interface CardDef { id: string; label: string; value: string; note: string; tone: Tone; icon: string; area: string }
export interface ChartDef { id: string; title: string; unit: string; labels: string[]; values: number[]; target?: number; area: string; /** bar highlighted when nothing is hovered (default: the last) */ focus?: number; /** headline shows the total (e.g. "this month") instead of the average */ totalLabel?: string }
export interface WidgetDef { id: 'tasks'; label: string; description: string }

const M26 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov']

export const CARDS: CardDef[] = [
  { id: 'ncr', label: 'Net collection rate', value: '96.4%', note: '+0.5 pts vs October', tone: 'good', icon: 'savings', area: 'Finance' },
  { id: 'dar', label: 'Days in A/R', value: '38.6', note: '−0.8 days vs October', tone: 'good', icon: 'hourglass_top', area: 'Finance' },
  { id: 'unposted', label: 'Remittances not posted', value: '7', note: 'Cigna feed delayed', tone: 'warn', icon: 'payments', area: 'Finance' },
  { id: 'ccr', label: 'Clean claim rate', value: '91.8%', note: 'Target 95%', tone: 'warn', icon: 'task_alt', area: 'Billing' },
  { id: 'denials', label: 'Open denials', value: '214', note: '$1.82M at risk', tone: 'bad', icon: 'gavel', area: 'Denials' },
  { id: 'appeals_due', label: 'Appeals due this week', value: '9', note: '2 due in 48 hours', tone: 'bad', icon: 'event_busy', area: 'Denials' },
  { id: 'charts_waiting', label: 'Charts waiting', value: '86', note: '31 older than 2 days', tone: 'warn', icon: 'inbox', area: 'Coding' },
  { id: 'coding_acc', label: 'Coding accuracy', value: '97.6%', note: 'Audit sample of 240', tone: 'good', icon: 'verified', area: 'Coding' },
  { id: 'coding_tat', label: 'Avg. coding turnaround', value: '1.1 d', note: 'Target 2 days', tone: 'good', icon: 'timer', area: 'Coding' },
  { id: 'cdi_open', label: 'Open CDI queries', value: '12', note: '3 overdue', tone: 'bad', icon: 'quiz', area: 'Coding' },
  { id: 'in_house', label: 'Patients in house', value: '612', note: '94% occupancy', tone: 'neutral', icon: 'bed', area: 'Patient access' },
  { id: 'elig', label: 'Eligibility verified', value: '98.7%', note: 'Before service', tone: 'good', icon: 'verified_user', area: 'Patient access' },
  { id: 'pa_pending', label: 'Prior auths pending', value: '23', note: '4 due tomorrow', tone: 'warn', icon: 'fact_check', area: 'Patient access' },
  { id: 'reg_errors', label: 'Registration errors', value: '1.2%', note: 'Target under 2%', tone: 'good', icon: 'how_to_reg', area: 'Patient access' },
  { id: 'active_users', label: 'Active users', value: '248', note: '12 signed in now', tone: 'neutral', icon: 'group', area: 'Platform' },
  { id: 'access_req', label: 'Access requests', value: '3', note: '1 waiting for approval', tone: 'warn', icon: 'person_add', area: 'Platform' },
  { id: 'failed_signins', label: 'Failed sign-ins (24h)', value: '17', note: '5 from one IP', tone: 'bad', icon: 'lock', area: 'Platform' },
  { id: 'integrations', label: 'Integrations healthy', value: '5 / 6', note: 'Cigna ERA feed delayed', tone: 'warn', icon: 'hub', area: 'Platform' },
]

export const CHARTS: ChartDef[] = [
  { id: 'collections', title: 'Collections by month, 2026', unit: '$M', labels: M26, values: [41.2, 39.8, 43.5, 42.1, 44.0, 43.2, 44.8, 45.3, 44.1, 45.8, 38.9], target: 44, area: 'Finance' },
  { id: 'denials_trend', title: 'New denials by month, 2026', unit: 'denials', labels: M26, values: [182, 171, 195, 188, 176, 169, 181, 174, 166, 158, 132], area: 'Denials' },
  { id: 'coded', title: 'Charts coded by month, 2026', unit: 'charts', labels: M26, values: [4210, 3980, 4420, 4310, 4505, 4390, 4610, 4702, 4550, 4815, 4019], area: 'Coding' },
  { id: 'registrations', title: 'Registrations by month, 2026', unit: 'patients', labels: M26, values: [9120, 8640, 9410, 9205, 9530, 9310, 9705, 9820, 9460, 9915, 8302], area: 'Patient access' },
  { id: 'signins', title: 'Daily sign-ins, last 11 days', unit: 'sign-ins', labels: ['16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26'], values: [212, 230, 226, 219, 204, 88, 71, 215, 228, 233, 141], area: 'Platform' },
]

export const WIDGETS: WidgetDef[] = [
  { id: 'tasks', label: 'My tasks', description: 'The person’s open tasks (read-only, links to Tasks)' },
]

export interface DashboardConfig { cards: string[]; charts: string[]; widgets: WidgetDef['id'][] }

/** Starting dashboards per role (to be replaced per teammate). Dashboard is always on. */
export const DASHBOARDS: Record<string, DashboardConfig> = {
  superadmin: { cards: ['active_users', 'access_req', 'ncr', 'denials'], charts: ['signins', 'collections'], widgets: ['tasks'] },
  admin: { cards: ['active_users', 'access_req', 'failed_signins', 'integrations'], charts: ['signins'], widgets: ['tasks'] },
  revintel: { cards: ['ncr', 'dar', 'ccr', 'denials'], charts: ['collections'], widgets: ['tasks'] },
  patientaccess: { cards: ['in_house', 'elig', 'reg_errors', 'denials'], charts: ['registrations'], widgets: ['tasks'] },
  receptionist: { cards: [], charts: [], widgets: ['tasks'] },
  coder: { cards: ['charts_waiting', 'coding_acc', 'coding_tat', 'cdi_open'], charts: ['coded'], widgets: ['tasks'] },
  codingspec: { cards: [], charts: [], widgets: ['tasks'] },
  claimsspec: { cards: [], charts: [], widgets: ['tasks'] },
  pa: { cards: ['pa_pending', 'elig', 'in_house'], charts: ['registrations'], widgets: ['tasks'] },
  clinician: { cards: ['pa_pending', 'cdi_open', 'appeals_due'], charts: ['denials_trend'], widgets: ['tasks'] },
  biller: { cards: ['ccr', 'dar', 'denials', 'unposted'], charts: ['denials_trend'], widgets: ['tasks'] },
  poster: { cards: ['ncr', 'dar', 'unposted', 'integrations'], charts: ['collections'], widgets: ['tasks'] },
  rcs: { cards: ['ncr', 'dar', 'ccr', 'unposted'], charts: ['collections'], widgets: ['tasks'] },
  denials: { cards: ['denials', 'appeals_due', 'ccr'], charts: ['denials_trend'], widgets: ['tasks'] },
}

/* ── Tasks ─────────────────────────────────────────────────── */

/** Tasks only come from the agent workstreams in the Spotlight menu. */
export type WorkstreamId = 'eva' | 'cody' | 'ari' | 'victor' | 'clara' | 'remy' | 'note'
export interface Workstream { id: WorkstreamId; label: string; icon: string; route: string; module: ModuleId }

export const WORKSTREAMS: Workstream[] = [
  { id: 'eva', label: 'EVA · Eligibility', icon: 'verified_user', route: '/eva', module: 'eligibility' },
  { id: 'cody', label: 'Cody · Coding', icon: 'code', route: '/cody', module: 'coding' },
  { id: 'ari', label: 'Ari · Prior auth', icon: 'fact_check', route: '/ari', module: 'priorauth' },
  { id: 'victor', label: 'Victor · Appeals', icon: 'gavel', route: '/victor', module: 'denials' },
  { id: 'clara', label: 'Clara · Claims', icon: 'receipt_long', route: '/clara', module: 'claims' },
  { id: 'remy', label: 'Remy · Remittance', icon: 'payments', route: '/remy', module: 'payments' },
  { id: 'note', label: 'Code a Note', icon: 'edit_note', route: '/chat', module: 'coding' },
]

/** Someone who clicked "Sign up" on the sign-in page. An administrator approves them (with a role) or declines. */
export interface SignupRequest {
  id: string
  name: string
  email: string
  at: string // ISO time
  note?: string
  status: 'Pending' | 'Approved' | 'Declined'
  roleId?: string
  decidedBy?: string
  reason?: string
}

export const SIGNUPS: SignupRequest[] = [
  { id: 'SU-104', name: 'Rachel Kim', email: 'rachel.kim@healtheon.ai', at: '2026-12-21T08:42', note: 'Front desk, Cedar Park clinic', status: 'Pending' },
  { id: 'SU-103', name: 'Omar Haddad', email: 'omar.haddad@healtheon.ai', at: '2026-12-20T17:15', note: 'New coder on the HIM team', status: 'Pending' },
  { id: 'SU-102', name: 'Grace Liu', email: 'grace.liu@healtheon.ai', at: '2026-12-20T11:03', note: 'Billing, starts Monday', status: 'Pending' },
  { id: 'SU-101', name: 'Victor Hale', email: 'victor.hale@healtheon.ai', at: '2026-12-18T09:30', status: 'Approved', roleId: 'denials', decidedBy: 'Daniel Brooks' },
]


/* ── Help ─────────────────────────────────────────────────── */

export const FAQS = [
  { cat: 'Getting started', q: 'How do I reset my password?', a: 'On the sign-in page choose “Forgot password”. A reset link is sent to your work email and expires after 30 minutes.' },
  { cat: 'Getting started', q: 'What do the teammates (EVA, Cody, Ari, Clara, Remy, Victor) do?', a: 'Each handles one part of the revenue cycle: EVA checks eligibility, Ari handles prior auth, Cody suggests codes, Clara builds and sends claims, Remy posts payments and Victor works denials and appeals. They hand work to people when a decision needs a human.' },
  { cat: 'Users & access', q: 'Why can’t I see a page or button?', a: 'Your role decides which pages you can view and where you can create and manage records. An administrator can change it in Roles & Permissions.' },
  { cat: 'Users & access', q: 'Who decides what is on my dashboard?', a: 'Your dashboard follows your role. What each role sees is set up by the Healtheon team.' },
  { cat: 'Tasks', q: 'Where do tasks come from?', a: 'From the work itself. When a record in EVA, Cody, Ari, Clara, Remy or Victor needs a person to act, it shows in Tasks for the roles that can do it. Open a task to do the work.' },
  { cat: 'Tasks', q: 'How do I finish a task?', a: 'Open it and do the work in that teammate. The task leaves your list as soon as the work is done.' },
  { cat: 'Security', q: 'How often do I need to change my password?', a: 'An administrator sets this in Configuration → Security & sign-in. You are asked to choose a new password when it is due.' },
]

export const SUPPORT_TICKETS = [
  { id: 'HS-1042', subject: 'ERA from Cigna not posting automatically', status: 'In progress', updated: '2026-11-25T14:00', priority: 'High' },
  { id: 'HS-1038', subject: 'Add Lakeside Community Hospital NPI', status: 'Resolved', updated: '2026-11-20T10:30', priority: 'Normal' },
]

/* ── Formatting helpers ───────────────────────────────────── */

export const TODAY = '2026-11-26'
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function fmtDateTime(iso: string, withYear = true): string {
  if (!iso) return '—'
  const [d, t] = iso.split('T')
  const [y, m, day] = d.split('-')
  const time = t ? t.slice(0, 5) : ''
  return `${Number(day)} ${MON[Number(m) - 1]}${withYear ? ' ' + y : ''}${time ? ', ' + time : ''}`
}
export function fmtDate(iso: string): string {
  if (!iso) return '—'
  const [y, m, day] = iso.slice(0, 10).split('-')
  return `${Number(day)} ${MON[Number(m) - 1]} ${y}`
}
export function money(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: n % 1 ? 2 : 0 })
}
export function ageOf(dob: string): number {
  const [y, m, d] = dob.split('-').map(Number)
  const [ty, tm, td] = TODAY.split('-').map(Number)
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0)
}
export function stayLength(a: string, b?: string): string {
  if (!b) return 'In house'
  const h = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 36e5)
  if (h < 24) return `${h} h`
  const days = Math.round(h / 24)
  return `${days} day${days === 1 ? '' : 's'}`
}
export function relTime(iso: string): string {
  if (!iso) return 'Never'
  const diff = Math.max(0, Date.now() - new Date(iso).getTime())
  const m = Math.round(diff / 6e4)
  if (m < 1) return 'Just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'Yesterday' : `${d} days ago`
}

export const TEAMMATE_COLORS: Record<string, string> = {
  EVA: '#2563eb', ARI: '#7c3aed', CODY: '#0b6e6b', CLARA: '#db2777', REMY: '#cb7a07', VICTOR: '#dc2626', IRIS: '#6d28d9',
}
