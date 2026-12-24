/* EVA front desk (Receptionist): appointments, patient records, SSN look-up, provider groups,
   AI complaint triage and the 270 → clearinghouse → 271 eligibility check. Everything runs in
   the browser on demo data; nothing is sent anywhere. */
import { inScope } from '../admin/scope'
import { logAudit } from '../admin/audit'
import { VISITS } from '../demo/visits'

export type Gender = 'M' | 'F' | 'U'
export type Tag = 'primary' | 'secondary'
export interface Tagged { label: string; tag: Tag; ai?: boolean }

/** Final answers. Eligible = the 271 accepted coverage; the other three are the AI's reading of a rejected 271. */
export type Outcome = 'eligible' | 'expired' | 'exhausted' | 'not_eligible'
export type ApptStatus = 'draft' | 'verifying' | Outcome

export interface Card { memberId: string; payerId: string; payerName: string; group: string }
export interface Holder { relation: string; first: string; last: string; dob: string }

export interface PatientRecord {
  id: string; mrn: string; first: string; middle: string; last: string; dob: string; gender: Gender
  ssn: string; phone: string; card: Card | null; holder: Holder | null
  /** Demo: what the payer will answer for this person. */
  scenario: Outcome
}

export interface Draft {
  patientType: 'new' | 'existing'; patientId: string | null
  hasCard: boolean; card: Card; ssn: string; ssnFilled: boolean
  first: string; middle: string; last: string; dob: string; gender: Gender
  selfPlan: boolean; holder: Holder
  npi: string; visitDate: string
  /** Visit time (HH:MM, 24h) and the doctor the patient will see; both picked from dropdowns. */
  visitTime?: string; doctor?: string
  complaint: string; departments: Tagged[]; care: Tagged[]
}

export interface Stage { key: string; label: string; detail: string; state: 'done' | 'running' | 'waiting' | 'failed' }

export interface Appointment {
  id: string; mrn: string; patientName: string; serviceDate: string; createdAt: number; enteredBy: string
  draft: Draft; startedAt: number | null; outcome: Outcome | null
}

// ── reference lists ────────────────────────────────────────────

export const PAYERS = [
  { id: '60054', name: 'Aetna' }, { id: '62308', name: 'Cigna' }, { id: '87726', name: 'UnitedHealthcare' },
  { id: '00431', name: 'Blue Cross Blue Shield of Texas' }, { id: '61101', name: 'Humana' },
  { id: 'CMS01', name: 'Medicare Part B' }, { id: 'TXMCD', name: 'Texas Medicaid' }, { id: '39026', name: 'Ambetter' },
  { id: '68069', name: 'Oscar Health' }, { id: '95378', name: 'Molina Healthcare' },
]

export const PROVIDER_GROUPS = [
  { npi: '1487650213', name: 'Brightwater Family Medicine', specialty: 'Primary care' },
  { npi: '1932204871', name: 'Brightwater Heart & Vascular', specialty: 'Cardiology' },
  { npi: '1568420397', name: 'Lakeside Orthopedic Associates', specialty: 'Orthopedics' },
  { npi: '1295738460', name: 'Brightwater Women\'s Health', specialty: 'OB/GYN' },
  { npi: '1740392815', name: 'Northside Pediatrics Group', specialty: 'Pediatrics' },
  { npi: '1609824473', name: 'Brightwater Neurology Clinic', specialty: 'Neurology' },
  { npi: '1386015529', name: 'Riverbend Behavioral Health', specialty: 'Mental health' },
  { npi: '1124576308', name: 'Brightwater Imaging Center', specialty: 'Radiology' },
  { npi: '1851196042', name: 'Gulf Coast Gastroenterology', specialty: 'Gastroenterology' },
  { npi: '1013487760', name: 'Brightwater Urgent Care', specialty: 'Urgent care' },
  { npi: '1679235081', name: 'Summit Physical Therapy', specialty: 'Rehabilitation' },
  { npi: '1548873920', name: 'Brightwater Dermatology', specialty: 'Dermatology' },
]

export const RELATIONS = [
  { code: '01', label: 'Spouse' }, { code: '19', label: 'Child' }, { code: '20', label: 'Employee' },
  { code: '15', label: 'Ward (legal guardian)' }, { code: '17', label: 'Stepchild' }, { code: '53', label: 'Life partner' },
  { code: 'G8', label: 'Other relative' },
]
export const relationLabel = (code: string) => RELATIONS.find((r) => r.code === code)?.label ?? code

export const GENDERS: { value: Gender; label: string }[] = [
  { value: 'F', label: 'Female' }, { value: 'M', label: 'Male' }, { value: 'U', label: 'Not stated' },
]

export const DEPARTMENTS = [
  'Emergency', 'General medicine', 'Cardiology', 'Orthopedics', 'Neurology', 'Pulmonology', 'Gastroenterology',
  'OB/GYN', 'Pediatrics', 'Dermatology', 'ENT', 'Ophthalmology', 'Urology', 'Nephrology', 'Endocrinology',
  'Oncology', 'Psychiatry', 'Radiology', 'Physical therapy', 'Infectious disease',
]

/** Type of care → X12 service type code sent on the 270. */
export const CARE_TYPES: { label: string; code: string }[] = [
  { label: 'Office visit', code: '98' }, { label: 'Specialist visit', code: '98' }, { label: 'Emergency care', code: '86' },
  { label: 'Urgent care', code: 'UC' }, { label: 'Hospital outpatient', code: '50' }, { label: 'Hospital inpatient', code: '48' },
  { label: 'Diagnostic lab', code: '5' }, { label: 'Diagnostic X-ray', code: '4' }, { label: 'MRI / CT scan', code: '62' },
  { label: 'Physical therapy', code: 'PT' }, { label: 'Mental health', code: 'MH' }, { label: 'Maternity', code: '69' },
  { label: 'Wellness / preventive', code: 'BZ' }, { label: 'Surgical', code: '2' }, { label: 'Telehealth', code: '98' },
]
export const careCode = (label: string) => CARE_TYPES.find((c) => c.label === label)?.code ?? '30'

// ── patients already in the system ─────────────────────────────

const card = (payerId: string, memberId: string, group: string): Card =>
  ({ payerId, memberId, group, payerName: PAYERS.find((p) => p.id === payerId)?.name ?? payerId })

export const PATIENTS: PatientRecord[] = [
  { id: 'P-1001', mrn: '1000001', first: 'Grace', middle: 'A', last: 'Harlow', dob: '1984-03-12', gender: 'F', ssn: '512447801', phone: '(512) 555-0142', card: card('60054', 'W284715903', 'GRP-55120'), holder: null, scenario: 'eligible' },
  { id: 'P-1002', mrn: '1000002', first: 'Daniel', middle: '', last: 'Okafor', dob: '1979-11-02', gender: 'M', ssn: '512447802', phone: '(512) 555-0188', card: card('87726', 'U90271548', 'UHC-30410'), holder: null, scenario: 'eligible' },
  { id: 'P-1003', mrn: '1000003', first: 'Arthur', middle: 'J', last: 'Bennett', dob: '1951-06-24', gender: 'M', ssn: '512447803', phone: '(737) 555-0119', card: card('CMS01', '1EG4TE5MK73', ''), holder: null, scenario: 'eligible' },
  { id: 'P-1004', mrn: '1000004', first: 'Sofia', middle: '', last: 'Nguyen', dob: '2015-09-30', gender: 'F', ssn: '512447804', phone: '(512) 555-0161', card: card('TXMCD', '518830271', ''), holder: { relation: '19', first: 'Linh', last: 'Nguyen', dob: '1988-01-17' }, scenario: 'expired' },
  { id: 'P-1005', mrn: '1000005', first: 'Marcus', middle: 'R', last: 'Bell', dob: '1990-02-14', gender: 'M', ssn: '512447805', phone: '(512) 555-0103', card: card('62308', 'C38291047', 'CIG-77801'), holder: null, scenario: 'exhausted' },
  { id: 'P-1006', mrn: '1000006', first: 'Aisha', middle: '', last: 'Bello', dob: '1993-07-08', gender: 'F', ssn: '512447806', phone: '(737) 555-0177', card: card('00431', 'XOJ830271946', 'BCB-12077'), holder: null, scenario: 'eligible' },
  { id: 'P-1007', mrn: '1000007', first: 'Owen', middle: 'T', last: 'Murphy', dob: '1968-12-19', gender: 'M', ssn: '512447807', phone: '(512) 555-0135', card: card('61101', 'H74019283', 'HUM-40022'), holder: null, scenario: 'not_eligible' },
  { id: 'P-1008', mrn: '1000008', first: 'Priya', middle: '', last: 'Shah', dob: '2009-04-05', gender: 'F', ssn: '512447808', phone: '(512) 555-0150', card: card('60054', 'W553018274', 'GRP-55120'), holder: { relation: '19', first: 'Raj', last: 'Shah', dob: '1976-10-21' }, scenario: 'eligible' },
  { id: 'P-1009', mrn: '1000009', first: 'Elena', middle: 'M', last: 'Petrova', dob: '1972-08-27', gender: 'F', ssn: '512447809', phone: '(737) 555-0126', card: card('39026', 'AMB0042817', 'AMB-TX-09'), holder: null, scenario: 'expired' },
  { id: 'P-1010', mrn: '1000010', first: 'James', middle: '', last: 'Carter', dob: '1985-05-16', gender: 'M', ssn: '512447810', phone: '(512) 555-0198', card: card('87726', 'U11846203', 'UHC-30410'), holder: { relation: '01', first: 'Monica', last: 'Carter', dob: '1986-02-03' }, scenario: 'eligible' },
  { id: 'P-1011', mrn: '1000011', first: 'Hannah', middle: 'L', last: 'Kim', dob: '1998-10-11', gender: 'F', ssn: '512447811', phone: '(512) 555-0112', card: card('68069', 'OSC7720194', 'OSC-IND'), holder: null, scenario: 'exhausted' },
  { id: 'P-1012', mrn: '1000012', first: 'Victor', middle: '', last: 'Alvarez', dob: '1962-01-29', gender: 'M', ssn: '512447812', phone: '(737) 555-0140', card: card('95378', 'MOL55102938', 'MOL-TX-03'), holder: null, scenario: 'eligible' },
  { id: 'P-1019', mrn: '1000019', first: 'Rosa', middle: '', last: 'Hernandez', dob: '1981-03-03', gender: 'F', ssn: '512447819', phone: '(512) 555-0109', card: card('61101', 'H20937461', 'HUM-40022'), holder: null, scenario: 'not_eligible' },
  { id: 'P-1021', mrn: '1000021', first: 'Liam', middle: '', last: 'Foster', dob: '1976-04-18', gender: 'M', ssn: '512447821', phone: '(512) 555-0021', card: card('60054', 'W630184527', 'GRP-55120'), holder: null, scenario: 'eligible' },
  { id: 'P-1022', mrn: '1000022', first: 'Chloe', middle: 'R', last: 'Ramirez', dob: '1989-08-09', gender: 'F', ssn: '512447822', phone: '(512) 555-0022', card: card('87726', 'U52038817', 'UHC-30410'), holder: null, scenario: 'eligible' },
  { id: 'P-1023', mrn: '1000023', first: 'Ethan', middle: '', last: 'Brooks', dob: '1958-02-25', gender: 'M', ssn: '512447823', phone: '(512) 555-0023', card: card('CMS01', '3HT8QW2LX19', ''), holder: null, scenario: 'eligible' },
  { id: 'P-1024', mrn: '1000024', first: 'Zoe', middle: 'M', last: 'Patel', dob: '1994-11-30', gender: 'F', ssn: '512447824', phone: '(512) 555-0024', card: card('62308', 'C47120985', 'CIG-77801'), holder: null, scenario: 'eligible' },
  { id: 'P-1025', mrn: '1000025', first: 'Benjamin', middle: '', last: 'Clarke', dob: '1970-07-07', gender: 'M', ssn: '512447825', phone: '(512) 555-0025', card: card('00431', 'XOJ661820473', 'BCB-12077'), holder: null, scenario: 'eligible' },
  { id: 'P-1026', mrn: '1000026', first: 'Isabella', middle: '', last: 'Moreno', dob: '2012-01-15', gender: 'F', ssn: '512447826', phone: '(512) 555-0026', card: card('TXMCD', '518842066', ''), holder: null, scenario: 'eligible' },
  { id: 'P-1027', mrn: '1000027', first: 'Samuel', middle: 'T', last: 'Wright', dob: '1963-05-21', gender: 'M', ssn: '512447827', phone: '(512) 555-0027', card: card('61101', 'H88120437', 'HUM-40022'), holder: null, scenario: 'exhausted' },
  { id: 'P-1028', mrn: '1000028', first: 'Ava', middle: '', last: 'Johnson', dob: '1987-09-03', gender: 'F', ssn: '512447828', phone: '(512) 555-0028', card: card('39026', 'AMB0091733', 'AMB-TX-09'), holder: null, scenario: 'expired' },
  { id: 'P-1029', mrn: '1000029', first: 'Noah', middle: 'J', last: 'Davis', dob: '1999-12-12', gender: 'M', ssn: '512447829', phone: '(512) 555-0029', card: card('68069', 'OSC8831025', 'OSC-IND'), holder: null, scenario: 'eligible' },
  { id: 'P-1030', mrn: '1000030', first: 'Mia', middle: '', last: 'Wilson', dob: '1981-06-28', gender: 'F', ssn: '512447830', phone: '(512) 555-0030', card: card('95378', 'MOL55308812', 'MOL-TX-03'), holder: null, scenario: 'not_eligible' },
  { id: 'P-1031', mrn: '1000031', first: 'Lucas', middle: 'A', last: 'Martin', dob: '1955-10-10', gender: 'M', ssn: '512447831', phone: '(512) 555-0031', card: card('CMS01', '9RT4ZK6NB22', ''), holder: null, scenario: 'eligible' },
  { id: 'P-1032', mrn: '1000032', first: 'Emma', middle: '', last: 'Garcia', dob: '1992-03-17', gender: 'F', ssn: '512447832', phone: '(512) 555-0032', card: card('60054', 'W771026394', 'GRP-55120'), holder: null, scenario: 'eligible' },
  { id: 'P-1033', mrn: '1000033', first: 'Henry', middle: '', last: 'Lopez', dob: '1974-12-01', gender: 'M', ssn: '512447833', phone: '(512) 555-0033', card: card('87726', 'U66013729', 'UHC-30410'), holder: null, scenario: 'eligible' },
  { id: 'P-1034', mrn: '1000034', first: 'Olivia', middle: 'K', last: 'Young', dob: '1985-02-08', gender: 'F', ssn: '512447834', phone: '(512) 555-0034', card: card('00431', 'XOJ903617285', 'BCB-12077'), holder: null, scenario: 'eligible' },
  { id: 'P-1035', mrn: '1000035', first: 'Jack', middle: '', last: 'Turner', dob: '1967-08-14', gender: 'M', ssn: '512447835', phone: '(512) 555-0035', card: card('62308', 'C55019372', 'CIG-77801'), holder: null, scenario: 'eligible' },
  { id: 'P-1036', mrn: '1000036', first: 'Lily', middle: '', last: 'Scott', dob: '1996-05-26', gender: 'F', ssn: '512447836', phone: '(512) 555-0036', card: card('61101', 'H39027715', 'HUM-40022'), holder: null, scenario: 'eligible' },
  { id: 'P-1020', mrn: '1000020', first: 'Walter', middle: 'E', last: 'Thompson', dob: '1949-09-14', gender: 'M', ssn: '512447820', phone: '(512) 555-0171', card: card('CMS01', '7KP2RA9TN44', ''), holder: null, scenario: 'eligible' },
]

/** People the SSN look-up can find who are not patients yet (for walk-ins with no card). */
const SSN_ONLY: (Omit<PatientRecord, 'id' | 'mrn' | 'phone'>)[] = [
  { first: 'Lucas', middle: 'D', last: 'Ferreira', dob: '1995-12-01', gender: 'M', ssn: '623118490', card: card('62308', 'C90127736', 'CIG-77801'), holder: null, scenario: 'eligible' },
  { first: 'Maya', middle: '', last: 'Robinson', dob: '1988-06-20', gender: 'F', ssn: '623118491', card: card('00431', 'XOJ552019384', 'BCB-12077'), holder: null, scenario: 'expired' },
  { first: 'Noah', middle: 'K', last: 'Whitman', dob: '2001-02-09', gender: 'M', ssn: '623118492', card: card('87726', 'U30298174', 'UHC-30410'), holder: null, scenario: 'exhausted' },
]

export const onlyDigits = (s: string) => s.replace(/\D/g, '')
export const fmtSsn = (s: string) => {
  const d = onlyDigits(s).slice(0, 9)
  return d.length > 5 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d
}
export const maskSsn = (s: string) => `•••-••-${onlyDigits(s).slice(-4)}`

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** EVA finds the person and their coverage by SSN (no card at the desk). */
export async function lookupSsn(ssn: string) {
  await sleep(900)
  const d = onlyDigits(ssn)
  const hit = PATIENTS.find((p) => p.ssn === d) ?? SSN_ONLY.find((p) => p.ssn === d)
  return hit ? { ...hit, existing: 'id' in hit ? (hit as PatientRecord) : null } : null
}

// ── AI complaint triage ───────────────────────────────────────

const RULES: { re: RegExp; dept: string[]; care: string[] }[] = [
  { re: /chest pain|palpitat|heart|angina|shortness of breath|bp |blood pressure|hypertens/i, dept: ['Cardiology', 'Emergency'], care: ['Specialist visit', 'Emergency care'] },
  { re: /fractur|broke|sprain|knee|shoulder|back pain|hip|joint|ankle|wrist/i, dept: ['Orthopedics', 'Radiology'], care: ['Specialist visit', 'Diagnostic X-ray'] },
  { re: /headache|migraine|seizure|numb|dizz|stroke|faint/i, dept: ['Neurology'], care: ['Specialist visit', 'MRI / CT scan'] },
  { re: /cough|asthma|wheez|breath|pneumon|bronch/i, dept: ['Pulmonology', 'General medicine'], care: ['Office visit', 'Diagnostic X-ray'] },
  { re: /stomach|abdom|nausea|vomit|diarrh|reflux|constipat/i, dept: ['Gastroenterology', 'General medicine'], care: ['Office visit', 'Diagnostic lab'] },
  { re: /pregnan|prenatal|pelvic|menstru|period/i, dept: ['OB/GYN'], care: ['Maternity', 'Specialist visit'] },
  { re: /child|infant|baby|vaccin|immuniz/i, dept: ['Pediatrics'], care: ['Office visit', 'Wellness / preventive'] },
  { re: /rash|skin|itch|acne|mole|eczema/i, dept: ['Dermatology'], care: ['Specialist visit'] },
  { re: /ear|sinus|throat|tonsil/i, dept: ['ENT'], care: ['Specialist visit'] },
  { re: /eye|vision|blurr/i, dept: ['Ophthalmology'], care: ['Specialist visit'] },
  { re: /urin|kidney|bladder/i, dept: ['Urology', 'Nephrology'], care: ['Specialist visit', 'Diagnostic lab'] },
  { re: /diabet|thyroid|sugar|insulin/i, dept: ['Endocrinology'], care: ['Specialist visit', 'Diagnostic lab'] },
  { re: /anxiety|depress|stress|insomnia|panic|mental/i, dept: ['Psychiatry'], care: ['Mental health'] },
  { re: /fever|flu|infection|covid|cold/i, dept: ['General medicine', 'Infectious disease'], care: ['Office visit', 'Diagnostic lab'] },
  { re: /physio|rehab|therapy|mobility/i, dept: ['Physical therapy'], care: ['Physical therapy'] },
  { re: /check.?up|physical|annual|routine|wellness/i, dept: ['General medicine'], care: ['Wellness / preventive'] },
  { re: /bleed|unconscious|severe|trauma|accident/i, dept: ['Emergency'], care: ['Emergency care'] },
]

/** The AI reads the reason for visit and suggests departments and types of care (first = primary). */
export async function triage(complaint: string): Promise<{ departments: Tagged[]; care: Tagged[] }> {
  await sleep(700)
  const dept: string[] = []
  const care: string[] = []
  for (const r of RULES) if (r.re.test(complaint)) { dept.push(...r.dept); care.push(...r.care) }
  if (!dept.length) { dept.push('General medicine'); care.push('Office visit') }
  const tag = (xs: string[]): Tagged[] => Array.from(new Set(xs)).slice(0, 3).map((label, i) => ({ label, tag: i === 0 ? 'primary' : 'secondary', ai: true }))
  return { departments: tag(dept), care: tag(care) }
}

// ── appointments & the eligibility check ───────────────────────

const STAGE_MS = 1300
const STAGES = [
  { key: 'draft', label: 'Appointment saved', detail: 'Patient, visit and complaint recorded.' },
  { key: '270', label: '270 request built', detail: 'Eligibility inquiry (X12 270) created from the record.' },
  { key: 'ch', label: 'Sent to clearinghouse', detail: 'The clearinghouse routes the 270 to the payer.' },
  { key: '271', label: '271 response received', detail: 'The payer answered with an X12 271.' },
  { key: 'ai', label: 'AI reviews the 271', detail: 'EVA reads the benefit and reject codes and sets the status.' },
]

/** Doctors who see patients in each provider group (by NPI). */
export const DOCTORS: Record<string, string[]> = {
  '1487650213': ['Dr. Priya Raman', 'Dr. Samuel Ortiz'], '1932204871': ['Dr. Mei Chen', 'Dr. Arjun Mehta'],
  '1568420397': ['Dr. Karl Weiss', 'Dr. Lena Novak'], '1295738460': ['Dr. Hannah Cole', 'Dr. Rosa Alvarez'],
  '1740392815': ['Dr. Nina Brooks', 'Dr. Tom Hale'], '1609824473': ['Dr. Omar Siddiqui', 'Dr. Julia Park'],
  '1386015529': ['Dr. Grace Lin', 'Dr. Marcus Reid'], '1124576308': ['Dr. Victor Hughes', 'Dr. Elena Rossi'],
  '1851196042': ['Dr. David Kim', 'Dr. Sara Patel'], '1013487760': ['Dr. Ben Carter', 'Dr. Aisha Bello'],
  '1679235081': ['Dr. Luke Turner', 'Dr. Maya Singh'], '1548873920': ['Dr. Ana Ruiz', 'Dr. Noah Fischer'],
}
export const doctorsFor = (npi: string) => DOCTORS[npi] ?? []
/** Appointment times, every 30 minutes from 8:00 to 17:30. */
export const TIME_SLOTS = Array.from({ length: 20 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
export const timeLabel = (hhmm?: string) => {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}

export function newDraft(): Draft {
  return {
    patientType: 'new', patientId: null, hasCard: true, card: { memberId: '', payerId: '', payerName: '', group: '' },
    ssn: '', ssnFilled: false, first: '', middle: '', last: '', dob: '', gender: 'U',
    selfPlan: true, holder: { relation: '', first: '', last: '', dob: '' },
    npi: '', visitDate: '', visitTime: '', doctor: '', complaint: '', departments: [], care: [],
  }
}

function fromPatient(p: PatientRecord, d: Partial<Draft>): Draft {
  return {
    ...newDraft(), patientType: 'existing', patientId: p.id, hasCard: !!p.card,
    card: p.card ?? { memberId: '', payerId: '', payerName: '', group: '' }, ssn: p.card ? '' : p.ssn,
    first: p.first, middle: p.middle, last: p.last, dob: p.dob, gender: p.gender,
    selfPlan: !p.holder, holder: p.holder ?? { relation: '', first: '', last: '', dob: '' }, ...d,
  }
}
export const draftFromPatient = (p: PatientRecord) => fromPatient(p, {})

const appts = new Map<string, Appointment>()
let seq = 1040
let mrnSeq = 1000040

function iso(daysFromToday: number) {
  const d = new Date(Date.now() + daysFromToday * 86_400_000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function seed() {
  const rows: [string, number, Outcome | 'draft' | 'verifying', string, string[], string[]][] = [
    ['P-1020', 0, 'verifying', 'Follow-up for high blood pressure and dizziness', ['Cardiology', 'Neurology'], ['Specialist visit']],
    ['P-1019', 0, 'not_eligible', 'Lower back pain after lifting', ['Orthopedics'], ['Specialist visit', 'Diagnostic X-ray']],
    ['P-1002', -10, 'eligible', 'Persistent cough for two weeks', ['Pulmonology', 'General medicine'], ['Office visit']],
    ['P-1001', -10, 'eligible', 'Annual physical', ['General medicine'], ['Wellness / preventive']],
    ['P-1003', -11, 'eligible', 'Chest pain on exertion', ['Cardiology'], ['Specialist visit']],
    ['P-1002', -11, 'eligible', 'Lab follow-up', ['General medicine'], ['Diagnostic lab']],
    ['P-1004', -2, 'expired', 'Fever and sore throat', ['Pediatrics', 'ENT'], ['Office visit']],
    ['P-1005', -3, 'exhausted', 'Knee rehab session', ['Physical therapy'], ['Physical therapy']],
    ['P-1006', -4, 'eligible', 'Prenatal visit, 20 weeks', ['OB/GYN'], ['Maternity']],
    ['P-1007', -5, 'not_eligible', 'Migraine with blurred vision', ['Neurology', 'Ophthalmology'], ['Specialist visit']],
    ['P-1008', -6, 'eligible', 'Skin rash on arms', ['Dermatology'], ['Specialist visit']],
    ['P-1009', -7, 'expired', 'Thyroid follow-up', ['Endocrinology'], ['Specialist visit', 'Diagnostic lab']],
    ['P-1011', -8, 'exhausted', 'Anxiety and trouble sleeping', ['Psychiatry'], ['Mental health']],
    ['P-1012', 1, 'draft', 'Burning on urination', ['Urology'], ['Specialist visit']],
    ['P-1021', 0, 'eligible', 'Follow-up for type 2 diabetes', ['General medicine', 'Endocrinology'], ['Office visit']],
    ['P-1022', 0, 'eligible', 'Prenatal visit, 12 weeks', ['OB/GYN'], ['Maternity']],
    ['P-1023', 0, 'verifying', 'Shortness of breath on stairs', ['Cardiology', 'Pulmonology'], ['Specialist visit']],
    ['P-1024', 1, 'draft', 'Wrist pain after a fall', ['Orthopedics', 'Emergency'], ['Emergency care', 'Diagnostic X-ray']],
    ['P-1025', -1, 'eligible', 'Severe headache since this morning', ['Emergency', 'Neurology'], ['Emergency care']],
    ['P-1026', -1, 'eligible', 'Ear pain and fever', ['Pediatrics', 'ENT'], ['Office visit']],
    ['P-1027', -2, 'exhausted', 'Shoulder physical therapy', ['Physical therapy'], ['Physical therapy']],
    ['P-1028', -2, 'expired', 'Allergy flare-up', ['General medicine'], ['Office visit']],
    ['P-1029', -3, 'eligible', 'Sprained ankle playing soccer', ['Orthopedics'], ['Urgent care', 'Diagnostic X-ray']],
    ['P-1030', -3, 'not_eligible', 'Depression follow-up', ['Psychiatry'], ['Mental health']],
    ['P-1031', -4, 'eligible', 'Cataract evaluation', ['Ophthalmology'], ['Specialist visit']],
    ['P-1032', -4, 'eligible', 'Annual physical', ['General medicine'], ['Wellness / preventive']],
    ['P-1033', -5, 'eligible', 'Abdominal pain, right side', ['Emergency', 'General surgery'], ['Emergency care']],
    ['P-1034', -5, 'eligible', 'Mammogram follow-up', ['OB/GYN', 'Radiology'], ['Diagnostic imaging']],
    ['P-1035', -6, 'eligible', 'Chest pain at rest', ['Emergency', 'Cardiology'], ['Emergency care']],
    ['P-1036', -6, 'eligible', 'Acne treatment', ['Dermatology'], ['Specialist visit']],
    ['P-1001', -7, 'eligible', 'Blood work follow-up', ['General medicine'], ['Diagnostic lab']],
    ['P-1003', -8, 'eligible', 'Cardiac rehab check-in', ['Cardiology'], ['Specialist visit']],
    ['P-1006', -9, 'eligible', 'Prenatal visit, 24 weeks', ['OB/GYN'], ['Maternity']],
    ['P-1010', -9, 'eligible', 'Knee pain, considering surgery', ['Orthopedics'], ['Specialist visit']],
    ['P-1020', -12, 'eligible', 'Blood pressure check', ['Cardiology'], ['Office visit']],
    ['P-1022', -13, 'eligible', 'Pregnancy confirmation', ['OB/GYN'], ['Maternity']],
    ['P-1025', -14, 'eligible', 'Back pain after a car accident', ['Orthopedics'], ['Specialist visit']],
    ['P-1031', 2, 'draft', 'Pre-op visit for cataract surgery', ['Ophthalmology'], ['Specialist visit']],
    ['P-1033', 3, 'draft', 'Post-op wound check', ['General surgery'], ['Office visit']],
  ]
  // every doctor's-note visit was scheduled and found eligible first
  for (const [pid, day, , setting, , dept, , note] of VISITS) {
    if (rows.some((r) => r[0] === pid && r[1] === day)) continue
    const complaint = note.split(/[.;]/)[0].replace(/^(Patient seen for |Admitted with )/, '').slice(0, 60)
    rows.push([pid, day, 'eligible', complaint.charAt(0).toUpperCase() + complaint.slice(1), [dept], [setting === 'Inpatient' ? 'Hospital inpatient' : dept === 'General medicine' ? 'Office visit' : 'Specialist visit']])
  }
  rows.sort((x, y) => x[1] - y[1])
  const groups = PROVIDER_GROUPS
  rows.forEach(([pid, day, status, complaint, dept, care], i) => {
    const p = PATIENTS.find((x) => x.id === pid)!
    const id = `EVA-${seq++}`
    const tag = (xs: string[]): Tagged[] => xs.map((label, k) => ({ label, tag: k === 0 ? 'primary' : 'secondary', ai: true }))
    const npi = groups[i % groups.length].npi
    const draft = fromPatient(p, { npi, visitDate: iso(day), visitTime: TIME_SLOTS[(i * 7) % TIME_SLOTS.length], doctor: doctorsFor(npi)[i % 2], complaint, departments: tag(dept), care: tag(care) })
    // scheduled two days before the visit (never in the future)
    const createdAt = Math.min(Date.now() - (rows.length - i) * 60_000, new Date(`${iso(day)}T09:00:00`).getTime() - 2 * 86_400_000 + i * 60_000)
    appts.set(id, {
      id, mrn: p.mrn, patientName: `${p.first} ${p.last}`, serviceDate: draft.visitDate, createdAt, enteredBy: 'Nora Diaz',
      draft,
      startedAt: status === 'draft' ? null : status === 'verifying' ? Date.now() - 10 * 60_000 : createdAt,
      outcome: status === 'draft' || status === 'verifying' ? null : status,
    })
  })
}
const STORE = 'healtheon-eva-appointments-v6'
function persist() {
  try { localStorage.setItem(STORE, JSON.stringify({ seq, mrnSeq, appts: [...appts.values()] })) } catch { /* storage full or blocked: keep in memory */ }
}
(function load() {
  try {
    const raw = localStorage.getItem(STORE)
    if (raw) {
      const s = JSON.parse(raw) as { seq: number; mrnSeq: number; appts: Appointment[] }
      seq = s.seq; mrnSeq = s.mrnSeq
      s.appts.forEach((a) => appts.set(a.id, a))
      return
    }
  } catch { /* fall back to the demo rows */ }
  seed()
  persist()
})()

function scenarioOf(a: Appointment): Outcome {
  const d = a.draft
  const known = d.patientId ? PATIENTS.find((p) => p.id === d.patientId) : null
  if (known) return known.scenario
  const bySsn = [...PATIENTS, ...SSN_ONLY].find((p) => p.ssn && p.ssn === onlyDigits(d.ssn))
  if (bySsn) return bySsn.scenario
  if (!d.hasCard || !d.card.memberId.trim()) return 'not_eligible'
  // a typed-in card: deterministic by member ID
  const n = [...d.card.memberId].reduce((s, c) => s + c.charCodeAt(0), 0) % 10
  return n < 6 ? 'eligible' : n < 7 ? 'expired' : n < 8 ? 'exhausted' : 'not_eligible'
}

/** Status shown in the table. A demo "verifying" row seeded long ago stays verifying. */
export function statusOf(a: Appointment): ApptStatus {
  if (a.startedAt === null) return 'draft'
  if (a.outcome && Date.now() - a.startedAt >= STAGES.length * STAGE_MS) return a.outcome
  return 'verifying'
}

export function stagesOf(a: Appointment): Stage[] {
  if (a.startedAt === null) return STAGES.map((s, i) => ({ ...s, state: i === 0 ? 'done' : 'waiting' }))
  const st = statusOf(a)
  const step = st === 'verifying' ? (a.outcome ? Math.floor((Date.now() - a.startedAt) / STAGE_MS) : 2) : STAGES.length
  return STAGES.map((s, i) => ({ ...s, state: i < step ? 'done' : i === step ? 'running' : 'waiting' }))
}

export const listAll = () => [...appts.values()].sort((a, b) => b.createdAt - a.createdAt)
/** Records the signed-in person may see (their HQ or branches). */
export const list = (): Appointment[] => listAll().filter((x) => inScope(x.mrn))
export const get = (id: string) => appts.get(id) ?? null
export const remove = (id: string) => {
  const a = appts.get(id)
  appts.delete(id); persist()
  if (a) logAudit({ area: 'EVA', action: 'Deleted appointment', target: `${a.id} · ${a.patientName}`, detail: a.outcome ? `Status was ${a.outcome.replace('_', ' ')}` : 'Draft removed' })
}

export function save(d: Draft, enteredBy: string, run: boolean): Appointment {
  const existing = d.patientId ? PATIENTS.find((p) => p.id === d.patientId) : null
  const id = `EVA-${seq++}`
  const a: Appointment = {
    id, mrn: existing?.mrn ?? String(mrnSeq++), patientName: `${d.first.trim()} ${d.last.trim()}`, serviceDate: d.visitDate,
    createdAt: Date.now(), enteredBy, draft: structuredClone(d), startedAt: null, outcome: null,
  }
  appts.set(id, a)
  logAudit({ area: 'EVA', action: 'Scheduled appointment', target: `${id} · ${a.patientName}`, detail: `${d.patientType === 'existing' ? 'Existing' : 'New'} patient · visit ${d.visitDate || 'not set'}${run ? '' : ' · saved as draft'}` })
  if (run) check(id)
  persist()
  return a
}

export function update(id: string, d: Draft) {
  const a = appts.get(id)
  if (!a) return
  a.draft = structuredClone(d)
  a.patientName = `${d.first.trim()} ${d.last.trim()}`
  a.serviceDate = d.visitDate
  persist()
  logAudit({ area: 'EVA', action: 'Edited appointment', target: `${a.id} · ${a.patientName}` })
}

/** Receptionist moves the visit to another date, time or doctor. A checked appointment is checked again,
    because coverage is confirmed for a date of service. */
export function reschedule(id: string, next: { visitDate: string; visitTime: string; doctor: string }, by: string) {
  const a = appts.get(id)
  if (!a) return
  const d = a.draft
  const was = `${d.visitDate} ${timeLabel(d.visitTime)} · ${d.doctor || 'any doctor'}`
  a.draft = { ...d, ...next }
  a.serviceDate = next.visitDate
  const rechecked = a.startedAt !== null && next.visitDate !== d.visitDate
  persist()
  logAudit({ area: 'EVA', action: 'Rescheduled appointment', target: `${a.id} · ${a.patientName}`,
    detail: `${was} → ${next.visitDate} ${timeLabel(next.visitTime)} · ${next.doctor || 'any doctor'} · by ${by}${rechecked ? ' · eligibility checked again for the new date' : ''}` })
  if (rechecked) check(id)
}

/** Receptionist clicks Check: 270 goes to the clearinghouse, the 271 comes back, the AI sets the status. */
export function check(id: string) {
  const a = appts.get(id)
  if (!a) return
  a.startedAt = Date.now()
  a.outcome = scenarioOf(a)
  persist()
  logAudit({ area: 'EVA', action: 'Ran eligibility check', target: `${a.id} · ${a.patientName}`, detail: `270 sent to clearinghouse · 271: ${OUTCOME_WORD[a.outcome]}` })
}

// ── what the 271 said, and the AI's reading of it ──────────────

export interface Reading {
  outcome: Outcome; title: string; meaning: string; code: string; codeText: string; why: string; next: string
  plan: { payer: string; payerId: string; memberId: string; group: string; planName: string; begin: string; end: string | null; copay: string | null; deductibleLeft: string | null }
}

export const OUTCOME_WORD: Record<ApptStatus, string> = {
  draft: 'Draft', verifying: 'Verifying…', eligible: 'Eligible', expired: 'Expired', exhausted: 'Exhausted', not_eligible: 'Not eligible',
}

export function coverageCard(a: Appointment): Card {
  const d = a.draft
  if (d.hasCard && d.card.memberId) return d.card
  const p = [...PATIENTS, ...SSN_ONLY].find((x) => x.ssn === onlyDigits(d.ssn) || (d.patientId && 'id' in x && x.id === d.patientId))
  return p?.card ?? { memberId: '—', payerId: '—', payerName: 'No payer found', group: '' }
}

export function readingOf(a: Appointment): Reading | null {
  if (!a.outcome || statusOf(a) === 'verifying' || statusOf(a) === 'draft') return null
  const c = coverageCard(a)
  const visit = a.serviceDate
  const primaryCare = a.draft.care.find((x) => x.tag === 'primary')?.label ?? a.draft.care[0]?.label ?? 'Office visit'
  const yearStart = `${visit.slice(0, 4)}-01-01`
  const base = { payer: c.payerName, payerId: c.payerId, memberId: c.memberId, group: c.group || '—', planName: `${c.payerName} ${c.payerId === 'CMS01' ? 'Original Medicare' : c.payerId === 'TXMCD' ? 'STAR Kids' : 'Choice PPO'}`, begin: yearStart, end: null as string | null, copay: '$30.00', deductibleLeft: '$420.00' }
  switch (a.outcome) {
    case 'eligible':
      return { outcome: 'eligible', title: 'Eligible', meaning: 'The payer accepted the 270. The patient has active coverage for this visit.', code: 'EB*1', codeText: 'Active coverage', why: `Active coverage for service type ${careCode(primaryCare)} (${primaryCare}) on ${visit}.`, next: 'Confirm the appointment and collect the copay at check-in.', plan: base }
    case 'expired': {
      const end = `${String(Number(visit.slice(0, 4)) - (visit.slice(5, 7) <= '03' ? 1 : 0))}-${visit.slice(5, 7) <= '03' ? '12-31' : '09-30'}`
      return { outcome: 'expired', title: 'Expired', meaning: 'The 271 was rejected: the plan ended before the visit date.', code: 'EB*6 · DTP*347', codeText: 'Inactive · plan end date', why: `Coverage ended on ${end}, before the visit on ${visit}.`, next: 'Ask the patient for a newer insurance card, or set up self-pay before the visit.', plan: { ...base, end, copay: null, deductibleLeft: null } }
    }
    case 'exhausted':
      return { outcome: 'exhausted', title: 'Exhausted', meaning: 'The 271 was rejected for this service: the benefit limit for the plan year has been used up.', code: 'EB*F · HSD*VS*20', codeText: 'Limitation · benefit maximum reached', why: `${primaryCare}: 20 of 20 covered visits used this plan year. $0 benefit remaining.`, next: 'Tell the patient this visit is not covered by the plan. Offer self-pay or ask the doctor about a medical-necessity exception.', plan: { ...base, copay: null, deductibleLeft: '$0.00' } }
    case 'not_eligible': {
      const aaa = a.draft.hasCard ? { code: 'AAA*N**72', text: 'Invalid / missing subscriber ID', why: `The payer has no member with ID ${c.memberId} and this name and date of birth.` } : { code: 'AAA*N**75', text: 'Subscriber / insured not found', why: 'No member matched the SSN, name and date of birth at any payer searched.' }
      return { outcome: 'not_eligible', title: 'Not eligible', meaning: 'The 271 was rejected: the payer could not confirm this patient as a member.', code: aaa.code, codeText: aaa.text, why: aaa.why, next: 'Check the name, date of birth and member ID with the patient, then run the check again. If nothing matches, discuss self-pay.', plan: { ...base, copay: null, deductibleLeft: null } }
    }
  }
}

/** Plain X12 snippets for the preview page (shortened). */
export function x12(a: Appointment) {
  const d = a.draft
  const c = coverageCard(a)
  const ymd = (s: string) => s.replace(/-/g, '')
  const g = PROVIDER_GROUPS.find((p) => p.npi === d.npi)
  const sub = d.selfPlan ? `NM1*IL*1*${d.last.toUpperCase()}*${d.first.toUpperCase()}****MI*${c.memberId}~\nDMG*D8*${ymd(d.dob)}*${d.gender}~`
    : `NM1*IL*1*${d.holder.last.toUpperCase()}*${d.holder.first.toUpperCase()}****MI*${c.memberId}~\nDMG*D8*${ymd(d.holder.dob)}~\nHL*4*3*23*0~\nNM1*03*1*${d.last.toUpperCase()}*${d.first.toUpperCase()}~\nINS*N*${d.holder.relation}~\nDMG*D8*${ymd(d.dob)}*${d.gender}~`
  const eq = (d.care.length ? d.care : [{ label: 'Office visit', tag: 'primary' as Tag }]).map((x) => `EQ*${careCode(x.label)}~`).join('\n')
  const req = `ST*270*0001*005010X279A1~\nBHT*0022*13*${a.id}*${ymd(a.serviceDate)}~\nNM1*PR*2*${c.payerName.toUpperCase()}*****PI*${c.payerId}~\nNM1*1P*2*${(g?.name ?? '').toUpperCase()}*****XX*${d.npi}~\n${sub}\nDTP*291*D8*${ymd(a.serviceDate)}~\n${eq}\nSE*14*0001~`
  const r = readingOf(a)
  const body = !r ? '' : r.outcome === 'eligible' ? `EB*1*IND*${careCode(d.care[0]?.label ?? 'Office visit')}**${r.plan.planName.toUpperCase()}~\nEB*B*IND*98***27*30~\nEB*C*IND*30***23*420~\nDTP*346*D8*${ymd(r.plan.begin)}~`
    : r.outcome === 'expired' ? `EB*6*IND*30~\nDTP*346*D8*${ymd(r.plan.begin)}~\nDTP*347*D8*${ymd(r.plan.end ?? '')}~\nMSG*COVERAGE TERMINATED~`
      : r.outcome === 'exhausted' ? `EB*1*IND*30~\nEB*F*IND*${careCode(d.care[0]?.label ?? 'Office visit')}*****VS*20~\nHSD*VS*20***22~\nMSG*BENEFIT MAXIMUM MET FOR PLAN YEAR~`
        : `${r.code.replace('AAA*N**', 'AAA*N**')}*C~\nMSG*${r.codeText.toUpperCase()}~`
  const res = r ? `ST*271*0001*005010X279A1~\nBHT*0022*11*${a.id}*${ymd(a.serviceDate)}~\nNM1*PR*2*${c.payerName.toUpperCase()}*****PI*${c.payerId}~\nNM1*IL*1*${(d.selfPlan ? d.last : d.holder.last).toUpperCase()}*${(d.selfPlan ? d.first : d.holder.first).toUpperCase()}****MI*${c.memberId}~\n${body}\nSE*12*0001~` : ''
  return { req, res }
}


/** Emergency visits: AI or the receptionist tagged the Emergency department, or emergency / urgent care. */
export const isEmergency = (a: Appointment) =>
  a.draft.departments.some((d) => d.label === 'Emergency') || a.draft.care.some((c) => c.label === 'Emergency care' || c.label === 'Urgent care')
/** Today as YYYY-MM-DD in local time. */
export const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
