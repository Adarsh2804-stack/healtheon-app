/**
 * Demo routes for Cody (clinical coding): notes, coding jobs, EHR import,
 * analytics, code search, modifiers, health, workspace reset, the RCM pipeline
 * timeline and the grounded "Ask a teammate" chat.
 *
 * All state lives in memory, so approving codes, importing from the EHR, coding
 * a pasted note or resetting the workspace shows up across the app until reload.
 */
import { defineRoutes, reply, createJob, seeded, daysAgo, pageOf } from '../registry'

// ─── Types (mirror src/types/schemas.ts) ─────────────────────────────────────

type Cat = 'ICD-10' | 'CPT' | 'ICD-10-PCS'
interface Evidence { text: string; span_start: number | null; span_end: number | null; section: string | null }
interface Code {
  code: string
  description: string
  confidence: number
  primary: boolean
  modifiers: string[]
  evidence: Evidence[]
  concept?: string
  origin?: 'reviewer_added' | 'reviewer_changed'
}
type Groups = Record<Cat, Code[]>
interface Gap { concept: string | null; missing: string | null; description: string }
interface Drg { code: string; description: string; mdc: string | null; severity: string | null; principal_dx: { code: string | null; description: string } | null; procedures: string[] }
type NoteStatus = 'completed' | 'approved' | 'pending' | 'failed'
interface Note {
  id: string
  patient_id: string
  patient_label: string
  date: string
  text: string
  status: NoteStatus
  codes: Groups
  gaps: Gap[]
  drg: Drg | null
  processing_ms: number | null
  approval: { approved: boolean; approved_by: string | null; approved_at: string | null }
}

// ─── Reference data ──────────────────────────────────────────────────────────

const PATIENTS = [
  ['Maria Gonzalez', '004821'], ['James Whitaker', '005137'], ['Aisha Rahman', '003968'], ['Robert Chen', '006204'],
  ['Linda Okafor', '002745'], ['Michael Brennan', '007391'], ['Sofia Petrova', '004456'], ['David Kim', '005820'],
  ['Patricia Moore', '003312'], ['Thomas Nguyen', '006677'], ['Grace Adeyemi', '002190'], ['Daniel Ortiz', '007045'],
  ['Emily Sullivan', '004903'], ['Henry Walsh', '005561'], ['Fatima Al-Sayed', '003774'], ['Christopher Lee', '006018'],
  ['Hannah Fischer', '002867'], ['Marcus Johnson', '007612'], ['Olivia Bennett', '004239'], ['Samuel Park', '005398'],
  ['Rachel Torres', '003156'], ['Kevin Murphy', '006831'], ['Naomi Clarke', '002504'], ['Victor Alvarez', '007208'],
].map(([name, mrn], i) => ({ id: `PT-${10400 + i * 7}`, name, mrn }))

const CODERS = ['Dana Whitfield, CPC', 'Marcus Lee, CCS', 'Priya Natarajan, CPC', 'Superadmin']

interface Scenario {
  text: string
  icd: [string, string, number, string][] // code, description, confidence, evidence phrase
  cpt: [string, string, number, string, string[]?][]
  pcs?: [string, string, number, string][]
  gaps: Gap[]
  drg?: Drg
}

const SCENARIOS: Scenario[] = [
  {
    text: 'CHIEF COMPLAINT: Follow-up of diabetes and blood pressure.\nHPI: 58-year-old with type 2 diabetes mellitus with hyperglycemia, A1c 9.2% today. On basal insulin, long-term use. Essential hypertension, BP 148/92.\nASSESSMENT/PLAN: Uncontrolled T2DM - titrate insulin glargine to 28 units. Hypertension - increase lisinopril to 20 mg. Hemoglobin A1c point-of-care obtained. Moderate complexity MDM; established patient office visit.',
    icd: [['E11.65', 'Type 2 diabetes mellitus with hyperglycemia', 0.94, 'type 2 diabetes mellitus with hyperglycemia'], ['I10', 'Essential (primary) hypertension', 0.91, 'Essential hypertension'], ['Z79.4', 'Long term (current) use of insulin', 0.78, 'long-term use']],
    cpt: [['99214', 'Office/outpatient visit, established, moderate MDM', 0.88, 'Moderate complexity MDM'], ['83036', 'Hemoglobin; glycosylated (A1c)', 0.82, 'Hemoglobin A1c point-of-care']],
    gaps: [{ concept: 'Diabetes complications', missing: 'CKD / neuropathy status', description: 'Document presence or absence of diabetic complications (CKD stage, neuropathy) to support specificity.' }],
  },
  {
    text: 'ADMISSION H&P\nHPI: 72-year-old admitted with acute on chronic systolic congestive heart failure, EF 30%, 3+ pitting edema, BNP 1,840. History of hypertension and chronic kidney disease stage 3a.\nWORKUP: Transthoracic echocardiogram complete with Doppler ordered.\nPLAN: IV furosemide, strict I/O, daily weights. Comprehensive initial hospital care, high complexity.',
    icd: [['I50.23', 'Acute on chronic systolic (congestive) heart failure', 0.89, 'acute on chronic systolic congestive heart failure'], ['I13.0', 'Hypertensive heart and CKD with heart failure and stage 1-4 CKD', 0.84, 'hypertension and chronic kidney disease'], ['N18.31', 'Chronic kidney disease, stage 3a', 0.72, 'chronic kidney disease stage 3a']],
    cpt: [['99223', 'Initial hospital inpatient care, high MDM', 0.86, 'Comprehensive initial hospital care'], ['93306', 'Echocardiography, transthoracic, complete with Doppler', 0.8, 'Transthoracic echocardiogram complete with Doppler']],
    gaps: [{ concept: 'Heart failure', missing: 'Etiology linkage', description: 'Confirm whether heart failure is due to hypertension to support combination code I13.0.' }],
    drg: { code: '291', description: 'Heart Failure and Shock with MCC', mdc: '05', severity: 'MCC', principal_dx: { code: 'I13.0', description: 'Hypertensive heart and chronic kidney disease with heart failure' }, procedures: [] },
  },
  {
    text: 'HPI: 66-year-old presents with productive cough, fever 101.8F and dyspnea. Chest x-ray, 2 views, shows right lower lobe consolidation. SpO2 86% on room air - acute respiratory failure with hypoxia.\nASSESSMENT: Community-acquired pneumonia, organism unspecified.\nPLAN: Admit, ceftriaxone + azithromycin, supplemental O2 at 4L. Initial hospital care, moderate complexity.',
    icd: [['J18.9', 'Pneumonia, unspecified organism', 0.87, 'Community-acquired pneumonia'], ['J96.01', 'Acute respiratory failure with hypoxia', 0.68, 'acute respiratory failure with hypoxia']],
    cpt: [['99222', 'Initial hospital inpatient care, moderate MDM', 0.84, 'Initial hospital care, moderate complexity'], ['71046', 'Radiologic exam, chest; 2 views', 0.9, 'Chest x-ray, 2 views']],
    gaps: [{ concept: 'Respiratory failure', missing: 'Clinical indicators', description: 'Add work of breathing and ABG values to support acute respiratory failure.' }],
    drg: { code: '193', description: 'Simple Pneumonia and Pleurisy with MCC', mdc: '04', severity: 'MCC', principal_dx: { code: 'J18.9', description: 'Pneumonia, unspecified organism' }, procedures: [] },
  },
  {
    text: 'OPERATIVE NOTE\nPREOP DIAGNOSIS: Calculus of gallbladder with acute cholecystitis without obstruction.\nPROCEDURE: Laparoscopic cholecystectomy.\nFINDINGS: Distended, inflamed gallbladder with multiple stones. Gallbladder resected via percutaneous endoscopic approach. EBL 20 mL. No complications.',
    icd: [['K80.00', 'Calculus of gallbladder with acute cholecystitis without obstruction', 0.93, 'Calculus of gallbladder with acute cholecystitis without obstruction']],
    cpt: [['47562', 'Laparoscopy, surgical; cholecystectomy', 0.95, 'Laparoscopic cholecystectomy']],
    pcs: [['0FT44ZZ', 'Resection of Gallbladder, Percutaneous Endoscopic Approach', 0.9, 'resected via percutaneous endoscopic approach']],
    gaps: [],
    drg: { code: '419', description: 'Laparoscopic Cholecystectomy without C.D.E. without CC/MCC', mdc: '07', severity: null, principal_dx: { code: 'K80.00', description: 'Calculus of gallbladder with acute cholecystitis' }, procedures: ['0FT44ZZ'] },
  },
  {
    text: 'OPERATIVE NOTE\nDIAGNOSIS: Unilateral primary osteoarthritis, right knee, failed conservative management.\nPROCEDURE: Right total knee arthroplasty with cemented synthetic substitute.\nTourniquet 68 min. Components well-fixed. Patient to PACU in stable condition.',
    icd: [['M17.11', 'Unilateral primary osteoarthritis, right knee', 0.95, 'Unilateral primary osteoarthritis, right knee']],
    cpt: [['27447', 'Arthroplasty, knee, condyle and plateau (total knee)', 0.96, 'Right total knee arthroplasty', ['RT']]],
    pcs: [['0SRC0J9', 'Replacement of Right Knee Joint with Synthetic Substitute, Cemented, Open Approach', 0.88, 'cemented synthetic substitute']],
    gaps: [],
    drg: { code: '470', description: 'Major Hip and Knee Joint Replacement without MCC', mdc: '08', severity: null, principal_dx: { code: 'M17.11', description: 'Unilateral primary osteoarthritis, right knee' }, procedures: ['0SRC0J9'] },
  },
  {
    text: 'HPI: 61-year-old with chronic obstructive pulmonary disease with acute exacerbation - increased sputum and wheeze x3 days. Current every-day cigarette smoker, 1 ppd.\nTREATMENT: Albuterol/ipratropium nebulizer treatment given in clinic with improvement.\nPLAN: Prednisone burst, smoking cessation counseling. Established patient, low complexity visit.',
    icd: [['J44.1', 'Chronic obstructive pulmonary disease with (acute) exacerbation', 0.92, 'chronic obstructive pulmonary disease with acute exacerbation'], ['F17.210', 'Nicotine dependence, cigarettes, uncomplicated', 0.85, 'every-day cigarette smoker']],
    cpt: [['99213', 'Office/outpatient visit, established, low MDM', 0.81, 'Established patient, low complexity visit'], ['94640', 'Pressurized or nonpressurized inhalation treatment', 0.74, 'nebulizer treatment']],
    gaps: [{ concept: 'Smoking cessation', missing: 'Counseling time', description: 'Document minutes spent on cessation counseling to support 99406.' }],
  },
  {
    text: 'ED NOTE\nCC: Chest pain, substernal, 2 hours.\nHx: Atherosclerotic heart disease of native coronary artery, prior stent 2019.\nWORKUP: 12-lead ECG interpretation and report - no acute ST changes. Troponin x2 negative.\nDX: Chest pain, unspecified. Emergency department visit, high severity.',
    icd: [['R07.9', 'Chest pain, unspecified', 0.83, 'Chest pain, unspecified'], ['I25.10', 'Atherosclerotic heart disease of native coronary artery without angina', 0.66, 'Atherosclerotic heart disease of native coronary artery']],
    cpt: [['99284', 'Emergency department visit, moderate MDM', 0.87, 'Emergency department visit'], ['93010', 'Electrocardiogram, interpretation and report only', 0.81, '12-lead ECG interpretation and report']],
    gaps: [{ concept: 'Chest pain', missing: 'Character / suspected cause', description: 'Specify suspected etiology (e.g. angina vs. musculoskeletal) for a more specific code.' }],
  },
  {
    text: 'ADMISSION NOTE\nHPI: 79-year-old with fever, rigors, hypotension 84/50 and lactate 3.4. Urine culture with colony count positive for E. coli.\nASSESSMENT: Sepsis due to Escherichia coli secondary to urinary tract infection, site not specified.\nPLAN: 30 mL/kg fluids, piperacillin-tazobactam, admit to step-down. Initial hospital care, high complexity.',
    icd: [['A41.51', 'Sepsis due to Escherichia coli [E. coli]', 0.71, 'Sepsis due to Escherichia coli'], ['N39.0', 'Urinary tract infection, site not specified', 0.9, 'urinary tract infection, site not specified']],
    cpt: [['99223', 'Initial hospital inpatient care, high MDM', 0.85, 'Initial hospital care, high complexity'], ['87086', 'Culture, bacterial; quantitative colony count, urine', 0.79, 'Urine culture with colony count']],
    gaps: [{ concept: 'Sepsis', missing: 'Organ dysfunction', description: 'Document any associated acute organ dysfunction to evaluate severe sepsis (R65.20).' }],
    drg: { code: '872', description: 'Septicemia or Severe Sepsis without MV >96 Hours without MCC', mdc: '18', severity: 'CC', principal_dx: { code: 'A41.51', description: 'Sepsis due to Escherichia coli' }, procedures: [] },
  },
  {
    text: 'TELEHEALTH VISIT (audio-video)\nHPI: 44-year-old with major depressive disorder, recurrent, moderate. PHQ-9 score 14, down from 19. Brief emotional/behavioral assessment administered.\nPLAN: Continue sertraline 100 mg, therapy referral. Established patient, moderate complexity, synchronous telemedicine.',
    icd: [['F33.1', 'Major depressive disorder, recurrent, moderate', 0.9, 'major depressive disorder, recurrent, moderate']],
    cpt: [['99214', 'Office/outpatient visit, established, moderate MDM', 0.84, 'Established patient, moderate complexity', ['95']], ['96127', 'Brief emotional/behavioral assessment', 0.77, 'Brief emotional/behavioral assessment']],
    gaps: [],
  },
  {
    text: 'ORTHO NOTE\nHPI: 52-year-old fell on outstretched hand on ice. X-ray: nondisplaced fracture of shaft of left radius, initial encounter, closed.\nPROCEDURE: Closed treatment of radial shaft fracture without manipulation; long-arm cast applied.\nPLAN: Recheck x-ray in 1 week.',
    icd: [['S52.302A', 'Unspecified fracture of shaft of left radius, initial encounter for closed fracture', 0.9, 'fracture of shaft of left radius'], ['W00.0XXA', 'Fall on same level due to ice and snow, initial encounter', 0.73, 'fell on outstretched hand on ice']],
    cpt: [['25500', 'Closed treatment of radial shaft fracture; without manipulation', 0.86, 'Closed treatment of radial shaft fracture without manipulation', ['LT']]],
    gaps: [{ concept: 'Fracture', missing: 'Displacement', description: 'Specified as nondisplaced in narrative — S52.325A may be more specific.' }],
  },
]

const CODE_LIBRARY: Record<Cat, [string, string][]> = {
  'ICD-10': [
    ['E11.65', 'Type 2 diabetes mellitus with hyperglycemia'], ['E11.9', 'Type 2 diabetes mellitus without complications'], ['E11.22', 'Type 2 diabetes mellitus with diabetic chronic kidney disease'],
    ['E78.5', 'Hyperlipidemia, unspecified'], ['I10', 'Essential (primary) hypertension'], ['I13.0', 'Hypertensive heart and CKD with heart failure'],
    ['I25.10', 'Atherosclerotic heart disease of native coronary artery without angina'], ['I48.91', 'Unspecified atrial fibrillation'], ['I50.23', 'Acute on chronic systolic heart failure'],
    ['I50.33', 'Acute on chronic diastolic heart failure'], ['J18.9', 'Pneumonia, unspecified organism'], ['J44.1', 'COPD with (acute) exacerbation'],
    ['J45.909', 'Unspecified asthma, uncomplicated'], ['J96.01', 'Acute respiratory failure with hypoxia'], ['K80.00', 'Calculus of gallbladder with acute cholecystitis without obstruction'],
    ['K21.9', 'Gastro-esophageal reflux disease without esophagitis'], ['M17.11', 'Unilateral primary osteoarthritis, right knee'], ['M17.12', 'Unilateral primary osteoarthritis, left knee'],
    ['M54.50', 'Low back pain, unspecified'], ['N18.31', 'Chronic kidney disease, stage 3a'], ['N39.0', 'Urinary tract infection, site not specified'],
    ['A41.51', 'Sepsis due to Escherichia coli'], ['A41.9', 'Sepsis, unspecified organism'], ['R65.20', 'Severe sepsis without septic shock'],
    ['F33.1', 'Major depressive disorder, recurrent, moderate'], ['F41.1', 'Generalized anxiety disorder'], ['F17.210', 'Nicotine dependence, cigarettes, uncomplicated'],
    ['R07.9', 'Chest pain, unspecified'], ['S52.302A', 'Fracture of shaft of left radius, initial encounter'], ['Z79.4', 'Long term (current) use of insulin'], ['Z79.01', 'Long term (current) use of anticoagulants'],
  ],
  CPT: [
    ['99202', 'Office visit, new patient, straightforward MDM'], ['99203', 'Office visit, new patient, low MDM'], ['99204', 'Office visit, new patient, moderate MDM'],
    ['99212', 'Office visit, established, straightforward MDM'], ['99213', 'Office visit, established, low MDM'], ['99214', 'Office visit, established, moderate MDM'],
    ['99215', 'Office visit, established, high MDM'], ['99221', 'Initial hospital care, low MDM'], ['99222', 'Initial hospital care, moderate MDM'],
    ['99223', 'Initial hospital care, high MDM'], ['99284', 'Emergency department visit, moderate MDM'], ['99285', 'Emergency department visit, high MDM'],
    ['93000', 'Electrocardiogram, complete'], ['93010', 'Electrocardiogram, interpretation and report only'], ['93306', 'Echocardiography, transthoracic, complete with Doppler'],
    ['71046', 'Radiologic exam, chest; 2 views'], ['83036', 'Hemoglobin; glycosylated (A1c)'], ['80053', 'Comprehensive metabolic panel'],
    ['85025', 'Complete blood count with automated differential'], ['87086', 'Urine culture, quantitative colony count'], ['94640', 'Inhalation treatment for airway obstruction'],
    ['96127', 'Brief emotional/behavioral assessment'], ['99406', 'Smoking cessation counseling, 3-10 minutes'], ['47562', 'Laparoscopic cholecystectomy'],
    ['27447', 'Total knee arthroplasty'], ['25500', 'Closed treatment of radial shaft fracture; without manipulation'], ['36415', 'Collection of venous blood by venipuncture'],
  ],
  'ICD-10-PCS': [
    ['0FT44ZZ', 'Resection of Gallbladder, Percutaneous Endoscopic Approach'], ['0SRC0J9', 'Replacement of Right Knee Joint with Synthetic Substitute, Cemented, Open'],
    ['0SRD0J9', 'Replacement of Left Knee Joint with Synthetic Substitute, Cemented, Open'], ['0DTJ4ZZ', 'Resection of Appendix, Percutaneous Endoscopic Approach'],
    ['02703ZZ', 'Dilation of Coronary Artery, One Artery, Percutaneous'], ['5A1955Z', 'Respiratory Ventilation, Greater than 96 Consecutive Hours'],
    ['B2111ZZ', 'Fluoroscopy of Multiple Coronary Arteries using Low Osmolar Contrast'], ['0W9G3ZZ', 'Drainage of Peritoneal Cavity, Percutaneous Approach'],
  ],
}

const MODIFIERS = [
  { code: '25', label: 'Significant, separately identifiable E/M service', auto: true },
  { code: '59', label: 'Distinct procedural service', auto: false },
  { code: 'XS', label: 'Separate structure', auto: false },
  { code: '26', label: 'Professional component', auto: false },
  { code: 'TC', label: 'Technical component', auto: false },
  { code: 'RT', label: 'Right side', auto: true },
  { code: 'LT', label: 'Left side', auto: true },
  { code: '50', label: 'Bilateral procedure', auto: false },
  { code: '76', label: 'Repeat procedure by same physician', auto: false },
  { code: '91', label: 'Repeat clinical diagnostic laboratory test', auto: false },
  { code: '95', label: 'Synchronous telemedicine service', auto: true },
  { code: 'GT', label: 'Interactive audio and video telecommunication', auto: false },
]

// ─── Builders ────────────────────────────────────────────────────────────────

function evidence(text: string, phrase: string): Evidence[] {
  const i = text.toLowerCase().indexOf(phrase.toLowerCase())
  if (i < 0) return [{ text: phrase, span_start: null, span_end: null, section: null }]
  const before = text.slice(0, i)
  const header = before.match(/([A-Z][A-Z /&-]{2,}):[^\n]*$/m) ?? [...before.matchAll(/^([A-Z][A-Z /&-]{2,}):/gm)].pop()
  return [{ text: text.slice(i, i + phrase.length), span_start: i, span_end: i + phrase.length, section: header ? header[1] : null }]
}

function codesFor(s: Scenario, jitter = 0): Groups {
  const adj = (c: number) => Math.max(0.35, Math.min(0.99, +(c + jitter).toFixed(2)))
  return {
    'ICD-10': s.icd.map(([code, description, c, ev], i) => ({ code, description, confidence: adj(c), primary: i === 0, modifiers: [], evidence: evidence(s.text, ev) })),
    CPT: s.cpt.map(([code, description, c, ev, mods], i) => ({ code, description, confidence: adj(c), primary: i === 0, modifiers: mods ?? [], evidence: evidence(s.text, ev) })),
    'ICD-10-PCS': (s.pcs ?? []).map(([code, description, c, ev], i) => ({ code, description, confidence: adj(c), primary: i === 0, modifiers: [], evidence: evidence(s.text, ev) })),
  }
}

const emptyGroups = (): Groups => ({ 'ICD-10': [], CPT: [], 'ICD-10-PCS': [] })
const countCodes = (g: Groups) => g['ICD-10'].length + g.CPT.length + g['ICD-10-PCS'].length
const label = (p: { name: string; mrn: string }) => `${p.name} · MRN ${p.mrn}`

// ─── State ───────────────────────────────────────────────────────────────────

let notes: Note[] = []
/** Un-coded notes still in the EHR, keyed by patient id. */
let backlog: { patient_id: string; scenario: number; date: string }[] = []
let noteSeq = 5000

function seed() {
  const rnd = seeded(20261211)
  notes = []
  backlog = []
  for (let i = 0; i < 22; i++) {
    const p = PATIENTS[i % 20]
    const sIdx = (i * 3 + 1) % SCENARIOS.length
    const s = SCENARIOS[sIdx]
    const r = rnd()
    const status: NoteStatus = i < 2 ? 'completed' : i === 9 || i === 17 ? 'failed' : i === 5 || i === 12 ? 'pending' : r < 0.32 ? 'approved' : r < 0.78 ? 'completed' : r < 0.9 ? 'pending' : 'failed'
    const date = daysAgo(i * 0.9 + rnd() * 0.6 + 0.05)
    const failed = status === 'failed'
    notes.push({
      id: `note-${4100 + i * 13}`,
      patient_id: p.id,
      patient_label: label(p),
      date,
      text: s.text,
      status,
      codes: failed ? emptyGroups() : codesFor(s, status === 'pending' ? -0.3 : (rnd() - 0.5) * 0.06),
      gaps: failed ? [] : s.gaps,
      drg: failed ? null : s.drg ?? null,
      processing_ms: failed ? null : Math.round(18_000 + rnd() * 52_000),
      approval: status === 'approved'
        ? { approved: true, approved_by: CODERS[Math.floor(rnd() * 3)], approved_at: daysAgo(i * 0.9) }
        : { approved: false, approved_by: null, approved_at: null },
    })
  }
  for (let i = 20; i < PATIENTS.length; i++) {
    backlog.push({ patient_id: PATIENTS[i].id, scenario: i % SCENARIOS.length, date: daysAgo(0.2 + (i - 20) * 0.1) })
  }
  backlog.push({ patient_id: PATIENTS[3].id, scenario: 6, date: daysAgo(0.15) })
  backlog.push({ patient_id: PATIENTS[8].id, scenario: 2, date: daysAgo(0.1) })
}
seed()

const sortedNotes = () => [...notes].sort((a, b) => b.date.localeCompare(a.date))

function detail(n: Note) {
  return {
    note: { id: n.id, patient_label: n.patient_label, date: n.date, text: n.text, patient_id: n.patient_id },
    codes: n.codes,
    documentation_gaps: n.gaps,
    status: n.status,
    drg: n.drg,
    approval: n.approval,
  }
}

// ─── Coding a pasted note ────────────────────────────────────────────────────

const KEYWORDS: [RegExp, Cat, string, number][] = [
  [/type 2 diabetes|t2dm|\bdm2\b/i, 'ICD-10', 'E11.65', 0.86], [/hypertension|\bhtn\b/i, 'ICD-10', 'I10', 0.9],
  [/heart failure|\bchf\b/i, 'ICD-10', 'I50.23', 0.78], [/pneumonia/i, 'ICD-10', 'J18.9', 0.88], [/copd/i, 'ICD-10', 'J44.1', 0.84],
  [/asthma/i, 'ICD-10', 'J45.909', 0.83], [/chest pain/i, 'ICD-10', 'R07.9', 0.8], [/atrial fibrillation|a-?fib/i, 'ICD-10', 'I48.91', 0.86],
  [/hyperlipidemia|cholesterol/i, 'ICD-10', 'E78.5', 0.82], [/sepsis/i, 'ICD-10', 'A41.9', 0.7], [/urinary tract infection|\buti\b/i, 'ICD-10', 'N39.0', 0.88],
  [/depress/i, 'ICD-10', 'F33.1', 0.79], [/anxiety/i, 'ICD-10', 'F41.1', 0.8], [/back pain/i, 'ICD-10', 'M54.50', 0.85],
  [/reflux|gerd/i, 'ICD-10', 'K21.9', 0.87], [/smok|nicotine|tobacco/i, 'ICD-10', 'F17.210', 0.8], [/osteoarthritis/i, 'ICD-10', 'M17.11', 0.74],
  [/kidney disease|\bckd\b/i, 'ICD-10', 'N18.31', 0.7], [/insulin/i, 'ICD-10', 'Z79.4', 0.76],
  [/\becg\b|\bekg\b|electrocardiogram/i, 'CPT', '93000', 0.83], [/x-?ray|radiograph/i, 'CPT', '71046', 0.78], [/a1c/i, 'CPT', '83036', 0.85],
  [/metabolic panel|\bcmp\b/i, 'CPT', '80053', 0.86], [/\bcbc\b|blood count/i, 'CPT', '85025', 0.86], [/echocardiogra/i, 'CPT', '93306', 0.8],
  [/nebuliz/i, 'CPT', '94640', 0.76], [/cholecystectomy/i, 'CPT', '47562', 0.92], [/knee arthroplasty/i, 'CPT', '27447', 0.93],
]
const describe = (cat: Cat, code: string) => CODE_LIBRARY[cat].find(([c]) => c === code)?.[1] ?? code

function codeText(text: string): { codes: Groups; gaps: Gap[]; drg: Drg | null } {
  const codes = emptyGroups()
  for (const [re, cat, code, conf] of KEYWORDS) {
    const m = text.match(re)
    if (m && !codes[cat].some((c) => c.code === code)) {
      const i = m.index ?? 0
      codes[cat].push({ code, description: describe(cat, code), confidence: conf, primary: codes[cat].length === 0, modifiers: [], evidence: [{ text: m[0], span_start: i, span_end: i + m[0].length, section: null }] })
    }
  }
  const inpatient = /admit|hospital|inpatient/i.test(text)
  const em = /\bed\b|emergency/i.test(text) ? '99284' : inpatient ? '99222' : /new patient/i.test(text) ? '99203' : codes['ICD-10'].length >= 2 ? '99214' : '99213'
  codes.CPT.unshift({ code: em, description: describe('CPT', em), confidence: 0.81, primary: true, modifiers: [], evidence: [{ text: 'Visit level inferred from documented MDM', span_start: null, span_end: null, section: 'ASSESSMENT/PLAN' }] })
  codes.CPT.slice(1).forEach((c) => (c.primary = false))
  if (codes['ICD-10'].length === 0) {
    codes['ICD-10'].push({ code: 'R69', description: 'Illness, unspecified', confidence: 0.42, primary: true, modifiers: [], evidence: [{ text: text.slice(0, 60), span_start: 0, span_end: Math.min(60, text.length), section: null }] })
  }
  const gaps: Gap[] = [{ concept: 'Medical decision making', missing: 'Data reviewed / risk', description: 'Document data reviewed and management risk to firmly support the E/M level.' }]
  if (codes['ICD-10'].some((c) => c.confidence < 0.8)) gaps.push({ concept: 'Diagnosis specificity', missing: 'Laterality / acuity / type', description: 'One or more diagnoses lack specificity; add acuity, type or laterality where known.' })
  const pdx = codes['ICD-10'].find((c) => c.code === 'J18.9') ?? codes['ICD-10'][0]
  const drg: Drg | null = inpatient ? { code: '194', description: 'Simple Pneumonia and Pleurisy with CC', mdc: '04', severity: 'CC', principal_dx: { code: pdx.code, description: pdx.description }, procedures: [] } : null
  if (drg && pdx.code !== 'J18.9') { drg.code = '690'; drg.description = 'Medical Admission, Other Diagnoses'; drg.mdc = null }
  return { codes, gaps, drg }
}

// ─── EHR import jobs ─────────────────────────────────────────────────────────

interface EhrJob { job_id: string; start: number; items: { patient_id: string; scenario: number; date: string }[]; applied: number }
const ehrJobs = new Map<string, EhrJob>()
const STEP_MS = 1400

function ehrSnapshot(j: EhrJob) {
  const elapsed = Date.now() - j.start
  const processed = Math.min(j.items.length, Math.floor(elapsed / STEP_MS))
  // Materialise the newly coded notes into the history.
  while (j.applied < processed) {
    const it = j.items[j.applied]
    const p = PATIENTS.find((x) => x.id === it.patient_id)!
    const s = SCENARIOS[it.scenario]
    const codes = codesFor(s, -0.02)
    notes.push({
      id: `note-${noteSeq++}`, patient_id: p.id, patient_label: label(p), date: new Date().toISOString(), text: s.text,
      status: 'completed', codes, gaps: s.gaps, drg: s.drg ?? null, processing_ms: STEP_MS * 20 + j.applied * 1700,
      approval: { approved: false, approved_by: null, approved_at: null },
    })
    backlog = backlog.filter((b) => b !== it)
    j.applied++
  }
  const results = notes.slice(notes.length - j.applied).map((n) => ({ note_id: n.id, icd_count: n.codes['ICD-10'].length, cpt_count: n.codes.CPT.length, status: 'ok' as const }))
  const running = processed < j.items.length
  const cur = running ? j.items[processed] : null
  const curP = cur ? PATIENTS.find((x) => x.id === cur.patient_id)! : null
  return {
    job_id: j.job_id,
    status: running ? ('running' as const) : ('done' as const),
    total: j.items.length,
    processed,
    failed: 0,
    current: cur && curP ? { index: processed, patient_label: label(curP), icd_count: SCENARIOS[cur.scenario].icd.length, cpt_count: SCENARIOS[cur.scenario].cpt.length } : null,
    results,
    started_at: new Date(j.start).toISOString(),
    duration_ms: running ? null : j.items.length * STEP_MS,
  }
}

/** Current snapshot of a demo EHR import job (used by useEhrJobStatus). */
export function demoEhrJob(id: string) {
  const j = ehrJobs.get(id)
  return j ? ehrSnapshot(j) : null
}

// ─── Analytics ───────────────────────────────────────────────────────────────

function analytics() {
  const all = notes
  const coded = all.filter((n) => n.status !== 'failed')
  const totalCodes = all.reduce((s, n) => s + countCodes(n.codes), 0)
  const timed = coded.filter((n) => n.processing_ms != null)
  const bands = (cat: Cat) => {
    const b = { high: 0, medium: 0, low: 0, total: 0 }
    for (const n of all) for (const c of n.codes[cat]) {
      b.total++
      if (c.confidence >= 0.8) b.high++
      else if (c.confidence >= 0.5) b.medium++
      else b.low++
    }
    return b
  }
  const trend = Array.from({ length: 14 }, (_, k) => {
    const day = new Date(Date.now() - (13 - k) * 86_400_000).toISOString().slice(0, 10)
    const ns = all.filter((n) => n.date.slice(0, 10) === day)
    return { date: day, notes: ns.length, codes: ns.reduce((s, n) => s + countCodes(n.codes), 0) }
  })
  return {
    total_notes: all.length,
    total_codes: totalCodes,
    avg_codes_per_note: all.length ? +(totalCodes / all.length).toFixed(1) : 0,
    success_rate: all.length ? coded.length / all.length : 0,
    avg_processing_ms: timed.length ? Math.round(timed.reduce((s, n) => s + (n.processing_ms ?? 0), 0) / timed.length) : null,
    pending: all.filter((n) => n.status === 'pending').length,
    pending_in_ehr: backlog.length,
    failed: all.filter((n) => n.status === 'failed').length,
    confidence_buckets: { 'ICD-10': bands('ICD-10'), CPT: bands('CPT'), 'ICD-10-PCS': bands('ICD-10-PCS') },
    trend,
    recent_activity: sortedNotes().slice(0, 8).map((n) => ({ id: n.id, patient_label: n.patient_label, status: n.status, date: n.date })),
  }
}

// ─── RCM pipeline ────────────────────────────────────────────────────────────

const AGENT_LABEL = { eva: 'Eligibility (Eva)', cody: 'Coding (Cody)', ari: 'Prior auth & charges (Ari)', clara: 'Claim scrub & submit (Clara)' } as const
type Agent = keyof typeof AGENT_LABEL

function pipelineFor(idx: number) {
  const p = PATIENTS[idx]
  const rnd = seeded(7000 + idx)
  const stage = idx % 6 === 5 ? 1 : idx % 5 === 4 ? 2 : idx % 7 === 3 ? 3 : 4 // how many agents finished
  const failAt = idx === 6 ? 'ari' : idx === 13 ? 'clara' : null
  const agents: Record<string, string> = {}
  const order: Agent[] = ['eva', 'cody', 'ari', 'clara']
  order.forEach((a, k) => {
    if (a === failAt) agents[a] = 'FAILED'
    else if (k < stage) agents[a] = 'SUCCESS'
    else if (k === stage) agents[a] = rnd() < 0.5 ? 'RUNNING' : 'PENDING'
  })
  const base = idx * 0.7 + 0.3
  return { p, agents, base, rnd }
}

function rcmSummary(idx: number) {
  const { p, agents, base } = pipelineFor(idx)
  return { patient_id: p.id, patient_name: p.name, agents, last_updated: daysAgo(base - 0.2) }
}

function rcmTimeline(idx: number) {
  const { p, agents, base } = pipelineFor(idx)
  const order: Agent[] = ['eva', 'cody', 'ari', 'clara']
  const toStep = (s: string | undefined) => (s === 'SUCCESS' ? 'complete' : s === 'RUNNING' ? 'running' : s === 'FAILED' ? 'failed' : s === 'PENDING' ? 'pending' : 'not_started')
  const steps: unknown[] = order.map((a, k) => {
    const st = agents[a]
    const t0 = daysAgo(base - k * 0.05)
    return {
      agent: a,
      label: AGENT_LABEL[a],
      status: toStep(st),
      started_at: st ? t0 : null,
      updated_at: st ? daysAgo(base - k * 0.05 - 0.02) : null,
      jobs: st ? [{ id: `job-${a}-${p.id.slice(3)}`, kind: `${a}_${a === 'eva' ? 'verify' : a === 'cody' ? 'code_note' : a === 'ari' ? 'review' : 'submit'}`, status: st, created_at: t0, updated_at: daysAgo(base - k * 0.05 - 0.02), error: st === 'FAILED' ? (a === 'ari' ? 'Payer portal timeout while checking prior auth (retry scheduled)' : 'Scrubber edit: NCCI bundling conflict 93010 / 93000') : null }] : [],
    }
  })
  const denied = idx % 8 === 2
  steps.push({
    agent: 'victor', label: 'Denials & appeals (Victor)', status: denied ? 'active' : 'not_started',
    cases: denied ? [{ case_id: `VIC-${2300 + idx}`, category: 'Medical necessity', amount_cents: 184_250 + idx * 1_310, confidence_band: 'high', filing_deadline: daysAgo(-24).slice(0, 10), mode: 'appeal' }] : [],
  })
  const vals = Object.values(agents)
  const overall = vals.includes('FAILED') ? 'failed' : vals.length === 4 && vals.every((v) => v === 'SUCCESS') ? 'complete' : 'running'
  return { patient_id: p.id, overall_status: overall, steps }
}

// ─── Ask a teammate ──────────────────────────────────────────────────────────

function askAnswer(teammate: string, question: string, sessionId?: string) {
  const q = question.toLowerCase()
  const name = teammate.charAt(0).toUpperCase() + teammate.slice(1)
  const patient = PATIENTS.find((p) => q.includes(p.name.toLowerCase()) || q.includes(p.name.split(' ')[0].toLowerCase()))
  const a = analytics()
  let text: string
  let rows: Record<string, unknown>[] = []
  let citations: string[] = []
  let strategy = 'hybrid'
  let intent = 'general'
  if (patient) {
    const pn = sortedNotes().filter((n) => n.patient_id === patient.id)
    const n = pn[0]
    intent = 'patient_summary'
    strategy = 'sql'
    if (n) {
      const icd = n.codes['ICD-10'].map((c) => `${c.code} (${Math.round(c.confidence * 100)}%)`).join(', ')
      const cpt = n.codes.CPT.map((c) => c.code + (c.modifiers.length ? `-${c.modifiers.join('-')}` : '')).join(', ')
      text = `${patient.name} (MRN ${patient.mrn}) has ${pn.length} coded note${pn.length === 1 ? '' : 's'}. The most recent, from ${new Date(n.date).toLocaleDateString()}, is ${n.status} with ICD-10 ${icd || 'none'} and CPT ${cpt || 'none'}.${n.gaps.length ? ` One documentation gap is open: ${n.gaps[0].description}` : ' No documentation gaps are open.'}`
      rows = pn.slice(0, 5).map((x) => ({ note_id: x.id, date: x.date.slice(0, 10), status: x.status, codes: countCodes(x.codes) }))
      citations = pn.slice(0, 3).map((x) => x.id)
    } else {
      text = `${patient.name} (MRN ${patient.mrn}) has a note waiting in the EHR that hasn't been coded yet. Use Connect to EHR on the Cody dashboard to import and code it.`
    }
  } else if (/denial|denied|appeal/.test(q)) {
    intent = 'denials'
    text = `There are 6 denials routed back for a coding fix this week. The most common reasons are CO-11 (diagnosis inconsistent with procedure) and CO-97 (bundled service). Victor has 3 appeals drafted with high confidence; the largest is $1,842.50 for a medical-necessity denial.`
    citations = ['VIC-2302', 'VIC-2310', 'VIC-2318']
  } else if (/pending|backlog|queue|waiting/.test(q)) {
    intent = 'backlog'
    strategy = 'sql'
    text = `${a.pending} coded notes are in medium-confidence review and ${a.pending_in_ehr} notes are still waiting in the EHR. Clearing the review queue first would release about ${a.pending * 2} codes to billing.`
    rows = sortedNotes().filter((n) => n.status === 'pending').slice(0, 5).map((n) => ({ note_id: n.id, patient: n.patient_label, date: n.date.slice(0, 10) }))
  } else if (/confidence|accuracy|quality/.test(q)) {
    intent = 'quality'
    const b = a.confidence_buckets['ICD-10']
    text = `ICD-10 confidence is strong: ${b.high} of ${b.total} codes are high confidence (≥80%), ${b.medium} medium and ${b.low} low. The overall success rate is ${Math.round(a.success_rate * 100)}%, and low-confidence codes mostly involve sepsis and respiratory-failure specificity.`
  } else {
    text = `Here's where things stand: ${a.total_notes} notes coded with ${a.total_codes} codes (${a.avg_codes_per_note} per note) at a ${Math.round(a.success_rate * 100)}% success rate. ${a.pending} notes need review and ${a.failed} failed and should be re-run. Ask me about a specific patient, denials, or the coding backlog for more detail.`
    strategy = 'semantic'
  }
  return {
    teammate, text, citations, strategy, intent, patient: patient?.name ?? null, abstained: false, fallback: false, llm_used: true,
    rows, chunks: [], sql_preview: strategy === 'sql' ? `SELECT id, status, code_count FROM notes WHERE ... -- ${name} demo` : '',
    clarification: false,
    memory: { thread_id: sessionId ?? null, resolution: patient ? 'explicit' : 'none', standalone_question: question, active_patient: patient?.id ?? null, messages: 1, degraded: false },
    inspector: {},
  }
}

// ─── Routes ──────────────────────────────────────────────────────────────────

defineRoutes([
  { method: 'get', path: '/api/health', handle: () => ({ status: 'ok', version: 'demo', database: 'ok', llm: 'ok', mode: 'demo' }) },

  // Notes
  {
    method: 'get', path: '/api/notes', handle: ({ query }) => {
      let list = sortedNotes()
      if (query.status) list = list.filter((n) => n.status === query.status)
      if (query.search) {
        const s = query.search.toLowerCase()
        list = list.filter((n) => n.patient_label.toLowerCase().includes(s) || n.id.includes(s) || countCodes(n.codes) && Object.values(n.codes).flat().some((c) => c.code.toLowerCase().includes(s)))
      }
      const pg = pageOf(list, query, 20)
      return { ...pg, items: pg.items.map((n) => ({ id: n.id, patient_label: n.patient_label, date: n.date, status: n.status, code_count: countCodes(n.codes), processing_ms: n.processing_ms })) }
    },
  },
  {
    method: 'get', path: '/api/notes/:id', handle: ({ params }) => {
      const n = notes.find((x) => x.id === params.id)
      return n ? detail(n) : reply(404, { detail: 'Note not found' })
    },
  },
  {
    method: 'put', path: '/api/notes/:id/codes', handle: ({ params, body }) => {
      const n = notes.find((x) => x.id === params.id)
      if (!n) return reply(404, { detail: 'Note not found' })
      const g = (body?.codes ?? {}) as Partial<Groups>
      n.codes = { 'ICD-10': g['ICD-10'] ?? [], CPT: g.CPT ?? [], 'ICD-10-PCS': g['ICD-10-PCS'] ?? [] }
      n.status = 'approved'
      n.approval = { approved: true, approved_by: body?.approved_by ?? 'Superadmin', approved_at: new Date().toISOString() }
      return detail(n)
    },
  },
  {
    method: 'get', path: '/api/codes/search', handle: ({ query }) => {
      const sys = (query.system as Cat) in CODE_LIBRARY ? (query.system as Cat) : 'ICD-10'
      const q = (query.q ?? '').toLowerCase()
      const limit = Number(query.limit) || 20
      const results = CODE_LIBRARY[sys].filter(([c, d]) => c.toLowerCase().includes(q) || d.toLowerCase().includes(q)).slice(0, limit).map(([code, description]) => ({ code, description }))
      return { available: true, results }
    },
  },
  { method: 'get', path: '/api/modifiers', handle: () => MODIFIERS },

  // Coding a pasted note (202 → job)
  {
    method: 'post', path: '/api/chat', handle: ({ body }) => {
      const text = String(body?.note_text ?? '')
      const ms = 3200 + Math.min(3000, text.length * 3)
      return createJob('cody_coding', () => {
        const { codes, gaps, drg } = codeText(text)
        const id = `note-${noteSeq++}`
        const p = PATIENTS[noteSeq % PATIENTS.length]
        notes.push({ id, patient_id: p.id, patient_label: 'Pasted note', date: new Date().toISOString(), text, status: 'completed', codes, gaps, drg, processing_ms: ms, approval: { approved: false, approved_by: null, approved_at: null } })
        return { id, note_text: text, codes, documentation_gaps: gaps, timings_ms: { total: ms, l2_extract: Math.round(ms * 0.3), l5_code: Math.round(ms * 0.5), l7_validate: Math.round(ms * 0.2) }, created_at: new Date().toISOString(), drg }
      }, ms, { patient_id: body?.patient_id ?? null, thread_id: body?.session_id ?? null })
    },
  },

  // EHR import
  {
    method: 'get', path: '/api/ehr/patients', handle: () => ({
      patients: PATIENTS.map((p) => {
        const pending = backlog.filter((b) => b.patient_id === p.id).length
        const coded = notes.filter((n) => n.patient_id === p.id).length
        return { id: p.id, name: p.name, mrn: p.mrn, status: pending ? 'pending' : 'completed', note_count: pending || coded }
      }).sort((a, b) => (a.status === b.status ? 0 : a.status === 'pending' ? -1 : 1)),
      // (status 'completed' = already coded; the picker greys those out)
    }),
  },
  {
    method: 'post', path: '/api/ehr/connect', handle: ({ body }) => {
      const ids: string[] | undefined = body?.patient_ids
      const limit = Number(body?.limit) || 25
      let items = ids?.length ? backlog.filter((b) => ids.includes(b.patient_id)) : backlog.slice(0, limit)
      // Selected patients with nothing pending get re-coded from their latest scenario.
      if (ids?.length) {
        for (const id of ids) {
          if (!items.some((b) => b.patient_id === id)) items.push({ patient_id: id, scenario: (PATIENTS.findIndex((p) => p.id === id) + 4) % SCENARIOS.length, date: new Date().toISOString() })
        }
      }
      if (items.length === 0) items = [{ patient_id: PATIENTS[0].id, scenario: 0, date: new Date().toISOString() }]
      const job_id = `ehr-${Date.now().toString(36)}`
      ehrJobs.set(job_id, { job_id, start: Date.now(), items, applied: 0 })
      return { job_id, total: items.length }
    },
  },
  {
    method: 'get', path: '/api/ehr/jobs/active', handle: () => {
      for (const j of ehrJobs.values()) {
        const s = ehrSnapshot(j)
        if (s.status === 'running') return { job: s }
      }
      return { job: null }
    },
  },
  {
    method: 'get', path: '/api/ehr/jobs/:id', handle: ({ params }) => demoEhrJob(params.id) ?? reply(404, { detail: 'job_not_found' }),
  },

  // Dashboard
  { method: 'get', path: '/api/analytics', handle: analytics },
  {
    method: 'get', path: '/api/cody/patient-queue', handle: () => ({
      patients: PATIENTS.slice(0, 16).map((p, i) => {
        const pending = backlog.some((b) => b.patient_id === p.id)
        const hasNote = notes.some((n) => n.patient_id === p.id)
        return { patient_id: p.id, patient_name: p.name, mrn: p.mrn, service_date: daysAgo(i * 0.8 + 0.4).slice(0, 10), workflow_id: `wf-eva-${p.id.slice(3)}`, status: pending ? 'queued' : hasNote ? 'coded' : 'queued' }
      }).concat(backlog.filter((b) => PATIENTS.findIndex((p) => p.id === b.patient_id) >= 16).map((b) => {
        const p = PATIENTS.find((x) => x.id === b.patient_id)!
        return { patient_id: p.id, patient_name: p.name, mrn: p.mrn, service_date: b.date.slice(0, 10), workflow_id: `wf-eva-${p.id.slice(3)}`, status: 'queued' as const }
      })),
    }),
  },
  {
    method: 'get', path: '/api/cody/denial-reviews', handle: () => {
      const issues: [string[], string[]][] = [
        [['CO-11'], ['Diagnosis inconsistent with procedure', 'Link R07.9 to 93306']], [['CO-97'], ['93010 bundled into 93000 on same DOS']],
        [['CO-4'], ['Missing modifier 25 on E/M with procedure']], [['CO-16'], ['Laterality modifier missing (RT/LT)']],
        [['CO-50'], ['Medical necessity: J96.01 not supported by documentation']], [['CO-11', 'N290'], ['Principal dx sequencing: A41.51 must precede N39.0']],
      ]
      return issues.map(([codes, iss], i) => {
        const p = PATIENTS[(i * 4 + 2) % 20]
        const n = sortedNotes().find((x) => x.patient_id === p.id)
        return { victor_case_id: `VIC-${2302 + i * 8}`, patient_id: p.id, note_id: n?.id ?? null, denial_codes: codes, coding_issues: iss, detail: iss.join('; '), created_at: daysAgo(i * 1.3 + 0.5) }
      })
    },
  },

  // Settings
  {
    method: 'post', path: '/api/admin/reset', handle: () => {
      const kept = notes.length
      for (const n of notes) if (!backlog.some((b) => b.patient_id === n.patient_id)) {
        backlog.push({ patient_id: n.patient_id, scenario: Math.max(0, SCENARIOS.findIndex((s) => s.text === n.text)), date: n.date })
      }
      notes = []
      ehrJobs.clear()
      return { status: 'ok', scope: 'generated', notes_kept: kept, patients_cleared: PATIENTS.length, tables_cleared: 9, rcm_tables_cleared: 6, checkpoint_tables_cleared: 3, message: 'Workspace reset. Doctor notes kept; codes and pipeline state cleared.' }
    },
  },

  // RCM pipeline
  { method: 'get', path: '/api/rcm/patients', handle: () => PATIENTS.slice(0, 22).map((_, i) => rcmSummary(i)) },
  {
    method: 'get', path: '/api/rcm/patients/:id/timeline', handle: ({ params }) => {
      const idx = PATIENTS.findIndex((p) => p.id === decodeURIComponent(params.id))
      return idx < 0 ? reply(404, { detail: 'Patient not found' }) : rcmTimeline(idx)
    },
  },

  // Grounded teammate chat
  { method: 'post', path: '/api/ask', handle: ({ body }) => askAnswer(String(body?.teammate ?? 'cody'), String(body?.question ?? ''), body?.session_id) },
])
