/* Lookups (administrators): every dropdown on the platform lives here, one lookup per field.
   Each lookup has a unique key (its shortcut, e.g. EVA_DEPARTMENT), says where it is used
   (module › screen › field) and holds its values. Admins add values and switch them Active /
   Inactive; inactive values disappear from the dropdown. Most lookups are kept in the platform;
   a few are also fed by a source system (clearinghouse or EHR), and only those carry a source code.
   Kept in this browser (localStorage); every change goes to the audit log. */
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { CARE_TYPES, DEPARTMENTS, GENDERS, PAYERS, PROVIDER_GROUPS, RELATIONS } from '../eva/frontdesk'
import { FAQS } from './data'
import { logAudit } from './audit'

export type LookupSource = 'Platform' | 'Clearinghouse' | 'EHR'

export interface LookupValue {
  /** Value key: what the platform stores. Unique within the lookup. */
  code: string
  label: string
  /** Code the source system sends. Only used when the lookup is fed by a source system. */
  ext: string
  source: LookupSource
  active: boolean
}
export interface LookupUse { module: string; screen: string; field: string }
export interface LookupList {
  id: string
  /** Unique shortcut, e.g. EVA_DEPARTMENT. */
  key: string
  name: string
  module: string
  uses: LookupUse[]
  /** 'Platform' = kept by admins only; otherwise also fed by that system. */
  source: LookupSource
  feed: string
  lastSync: number | null
  values: LookupValue[]
}

export const MODULES = ['EVA', 'Cody', 'Ari', 'Victor', 'Clara', 'Remy', 'Administration', 'Help & support']


const val = (code: string, label: string, source: LookupSource = 'Platform', ext = '', active = true): LookupValue => ({ code, label, ext, source, active })
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
/** Suggested key for a new lookup: MODULE_FIELD in capitals. */
export const keyOf = (module: string, field: string) => `${module} ${field}`.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '')
/** Short value key from a label, like a country code (India → IN): initials of the words, or the first
    letters of a single word, in capitals; made unique against `taken`. */
export function shortKey(label: string, taken: Iterable<string> = []) {
  const used = new Set([...taken].map((x) => x.toUpperCase()))
  const words = label.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  const tries = words.length > 1
    ? [words.map((w) => w[0]).join('').slice(0, 4), words[0].slice(0, 2) + words[1][0], words[0].slice(0, 3) + words[1][0]]
    : [words[0].slice(0, 3), words[0].slice(0, 4), words[0].slice(0, 5)]
  for (const k of tries) if (k && !used.has(k)) return k
  for (let n = 2; ; n++) { const k = `${tries[0]}${n}`; if (!used.has(k)) return k }
}
/** Hand-picked short keys where a well-known abbreviation exists. */
const KNOWN: Record<string, string> = {
  Emergency: 'ER', 'General medicine': 'GM', Cardiology: 'CARD', Orthopedics: 'ORTH', Neurology: 'NEUR', Pulmonology: 'PULM',
  Gastroenterology: 'GI', 'OB/GYN': 'OBGYN', Pediatrics: 'PEDS', Dermatology: 'DERM', ENT: 'ENT', Ophthalmology: 'OPHT', Urology: 'URO',
  Nephrology: 'NEPH', Endocrinology: 'ENDO', Oncology: 'ONC', Psychiatry: 'PSY', Radiology: 'RAD', 'Physical therapy': 'PT', 'Infectious disease': 'ID',
  'Emergency care': 'EC', 'Urgent care': 'UC', 'MRI / CT scan': 'MRI', 'Diagnostic X-ray': 'XRAY', 'Diagnostic lab': 'LAB', 'Mental health': 'MH',
  'Every 60 days': '60D', 'Every 90 days': '90D', 'Every 180 days': '180D', 'Never (SSO only)': 'SSO',
  'Urgent (patient care or cash at risk)': 'URG', Low: 'LOW', Normal: 'NOR', High: 'HIGH',
}
const plain = (labels: string[]) => {
  const taken: string[] = []
  return labels.map((l) => { const k = KNOWN[l] && !taken.includes(KNOWN[l]) ? KNOWN[l] : shortKey(l, taken); taken.push(k); return val(k, l) })
}
const timeZones = (labels: string[]) => labels.map((l) => val(({ Central: 'CST', Eastern: 'EST', Mountain: 'MST', Pacific: 'PST' } as Record<string, string>)[l.match(/\((\w+)\)/)?.[1] ?? ''] ?? shortKey(l), l))
const H = 3_600_000

type Seed = Omit<LookupList, 'id' | 'lastSync' | 'feed' | 'source'> & { source?: LookupSource; feed?: string; lastSync?: number | null }
/** What a clinician practises; used when an administrator invites or edits a clinician. */
const SPECIALITY_LIST = (L: (s: Seed) => LookupList) => L({ key: 'ADMIN_SPECIALITY', name: 'Speciality', module: 'Administration', uses: [{ module: 'Administration', screen: 'Users', field: 'Speciality' }],
  values: plain(['Anesthesiology', 'Cardiology', 'Dermatology', 'Emergency medicine', 'Endocrinology', 'Family medicine', 'Gastroenterology', 'General surgery', 'Internal medicine', 'Neurology', 'OB/GYN',
    'Oncology', 'Ophthalmology', 'Orthopedics', 'Pediatrics', 'Psychiatry', 'Pulmonology', 'Radiology', 'Rehabilitation', 'Urology']) })
function seedLists(): LookupList[] {
  const now = Date.now()
  const L = (s: Seed): LookupList => ({ id: slug(s.key), source: 'Platform', feed: '', lastSync: null, ...s })
  return [
    // EVA
    L({ key: 'EVA_DEPARTMENT', name: 'Department', module: 'EVA', uses: [{ module: 'EVA', screen: 'Complaint registration', field: 'Department' }],
      values: plain(DEPARTMENTS) }),
    L({ key: 'EVA_TYPE_OF_CARE', name: 'Type of care', module: 'EVA', uses: [{ module: 'EVA', screen: 'Complaint registration', field: 'Type of care' }, { module: 'Ari', screen: 'Prior-auth case', field: 'Service type' }],
      source: 'Clearinghouse', feed: 'X12 service type codes (EQ01)', lastSync: now - 30 * H,
      values: plain(CARE_TYPES.map((c) => c.label)).map((x, i) => ({ ...x, source: 'Clearinghouse' as const, ext: CARE_TYPES[i].code })) }),
    L({ key: 'EVA_PAYER', name: 'Insurance payer', module: 'EVA', uses: [{ module: 'EVA', screen: 'Insurance card', field: 'Insurance payer' }, { module: 'Clara', screen: 'Claims', field: 'Payer' }],
      source: 'Clearinghouse', feed: 'Clearinghouse payer list', lastSync: now - 5 * H,
      values: PAYERS.map((p) => val(p.id, p.name, 'Clearinghouse', p.id)) }),
    L({ key: 'EVA_RELATIONSHIP', name: 'Relationship to plan holder', module: 'EVA', uses: [{ module: 'EVA', screen: 'Whose plan is it?', field: "Patient is the holder's" }],
      values: RELATIONS.map((r) => val(r.code, r.label)) }),
    L({ key: 'EVA_GENDER', name: 'Gender', module: 'EVA', uses: [{ module: 'EVA', screen: 'Patient', field: 'Gender' }],
      values: GENDERS.map((g) => val(g.value, g.label)) }),
    L({ key: 'EVA_PROVIDER_GROUP', name: 'Provider group', module: 'EVA', uses: [{ module: 'EVA', screen: 'Visit', field: 'Provider group' }, { module: 'EVA', screen: 'IPA plans', field: 'Provider group' }],
      source: 'EHR', feed: 'Epic FHIR · Organization', lastSync: now - 3 * H,
      values: PROVIDER_GROUPS.map((g) => val(g.npi, g.name, 'EHR', `ORG-${g.npi.slice(-4)}`)) }),
    // Cody
    L({ key: 'CODY_PLACE_OF_SERVICE', name: 'Place of service', module: 'Cody', uses: [{ module: 'Cody', screen: 'Note coding', field: 'Place of service' }],
      values: [val('02', 'Telehealth'), val('11', 'Office'), val('19', 'Off-campus outpatient hospital'), val('21', 'Inpatient hospital'), val('22', 'On-campus outpatient hospital'), val('23', 'Emergency room')] }),
    L({ key: 'CODY_EDIT_REASON', name: 'Code edit reason', module: 'Cody', uses: [{ module: 'Cody', screen: 'Note coding', field: 'Why the code changed' }],
      values: plain(['Documentation supports a more specific code', 'Missing modifier', 'Wrong laterality', 'Bundling rule', 'Payer policy']) }),
    // Victor
    L({ key: 'VICTOR_DENIAL_REASON', name: 'Denial reason (CARC)', module: 'Victor', uses: [{ module: 'Victor', screen: 'Appeals', field: 'Denial reason' }, { module: 'Remy', screen: 'Remittance', field: 'Adjustment reason' }],
      source: 'Clearinghouse', feed: 'X12 claim adjustment reason codes', lastSync: now - 26 * H,
      values: [
        val('CO-16', 'Missing or invalid information', 'Clearinghouse', '16'), val('CO-29', 'Timely filing limit passed', 'Clearinghouse', '29'),
        val('CO-45', 'Charge exceeds fee schedule', 'Clearinghouse', '45'), val('CO-50', 'Not medically necessary', 'Clearinghouse', '50'),
        val('CO-97', 'Bundled with another service', 'Clearinghouse', '97'), val('CO-197', 'Prior authorization missing', 'Clearinghouse', '197'),
        val('PR-1', 'Deductible amount', 'Clearinghouse', '1'), val('PR-2', 'Coinsurance amount', 'Clearinghouse', '2'),
      ] }),
    L({ key: 'VICTOR_DENIAL_CATEGORY', name: 'Denial category', module: 'Victor', uses: [{ module: 'Victor', screen: 'Appeals', field: 'Category' }, { module: 'Administration', screen: 'Appeals & Denials', field: 'Category filter' }],
      values: plain(['Prior authorization', 'Medical necessity', 'Coding error', 'Eligibility', 'Timely filing', 'Duplicate claim', 'Missing information']) }),
    L({ key: 'VICTOR_WRITE_OFF_REASON', name: 'Write-off reason', module: 'Victor', uses: [{ module: 'Victor', screen: 'Appeal detail', field: 'Write-off reason' }],
      values: plain(['Timely filing', 'Small balance', 'Appeal exhausted', 'Charity care', 'Contractual adjustment']) }),
    // Clara / Remy
    L({ key: 'CLARA_CLAIM_STATUS', name: 'Claim status', module: 'Clara', uses: [{ module: 'Clara', screen: 'Claims', field: 'Status filter' }, { module: 'Administration', screen: 'RCM Pipeline', field: 'Claim status' }],
      source: 'Clearinghouse', feed: 'X12 277 claim status categories', lastSync: now - 8 * H,
      values: [val('ACC', 'Accepted', 'Clearinghouse', 'A1'), val('REJ', 'Rejected', 'Clearinghouse', 'A3'), val('PEND', 'Pending review', 'Clearinghouse', 'P1'),
        val('PAID', 'Finalized · paid', 'Clearinghouse', 'F1'), val('DEN', 'Finalized · denied', 'Clearinghouse', 'F2')] }),
    L({ key: 'REMY_PAYMENT_METHOD', name: 'Payment method', module: 'Remy', uses: [{ module: 'Remy', screen: 'Remittance', field: 'Payment method' }],
      values: [val('ACH', 'ACH / EFT'), val('CHK', 'Paper check'), val('VCC', 'Virtual card')] }),
    // Administration / Help
    SPECIALITY_LIST(L),
    L({ key: 'ADMIN_TIME_ZONE', name: 'Time zone', module: 'Administration', uses: [{ module: 'Administration', screen: 'Configuration', field: 'Time zone' }],
      values: timeZones(['America/Chicago (Central)', 'America/New_York (Eastern)', 'America/Denver (Mountain)', 'America/Los_Angeles (Pacific)']) }),
    L({ key: 'ADMIN_DATE_FORMAT', name: 'Date format', module: 'Administration', uses: [{ module: 'Administration', screen: 'Configuration', field: 'Date format' }],
      values: [val('DMY', 'DD Mon YYYY'), val('MDY', 'MM/DD/YYYY'), val('ISO', 'YYYY-MM-DD')] }),
    L({ key: 'ADMIN_CURRENCY', name: 'Currency', module: 'Administration', uses: [{ module: 'Administration', screen: 'Configuration', field: 'Currency' }],
      values: [val('USD', 'USD ($)')] }),
    L({ key: 'ADMIN_PASSWORD_CHANGE', name: 'Password change', module: 'Administration', uses: [{ module: 'Administration', screen: 'Configuration', field: 'Password change' }],
      values: plain(['Every 60 days', 'Every 90 days', 'Every 180 days', 'Never (SSO only)']) }),
    L({ key: 'HELP_TOPIC', name: 'Support topic', module: 'Help & support', uses: [{ module: 'Help & support', screen: 'Contact support', field: 'Topic' }],
      values: plain([...new Set(FAQS.map((f) => f.cat)), 'Integrations', 'Something else']) }),
    L({ key: 'HELP_PRIORITY', name: 'Support urgency', module: 'Help & support', uses: [{ module: 'Help & support', screen: 'Contact support', field: 'How urgent?' }],
      values: plain(['Low', 'Normal', 'High', 'Urgent (patient care or cash at risk)']) }),
  ]
}

/** Values a source system sends on its next sync (demo). */
const INCOMING: Record<string, LookupValue[]> = {
  eva_payer: [val('94036', 'Kaiser Permanente', 'Clearinghouse', '94036'), val('SX065', 'Oscar Health', 'Clearinghouse', 'SX065')],
  eva_type_of_care: [val('PHT', 'Physical therapy', 'Clearinghouse', 'PT')],
  victor_denial_reason: [val('CO-18', 'Duplicate claim or service', 'Clearinghouse', '18')],
  clara_claim_status: [val('INFO', 'More information requested', 'Clearinghouse', 'R1')],
  eva_provider_group: [val('1609987234', 'Brightwater Sleep Center', 'EHR', 'ORG-7234')],
}

/** Returns an error message, or null when the change was saved. */
type Result = string | null
export interface LookupDraft { name: string; key: string; module: string; screen: string; field: string }

interface LookupState {
  lists: LookupList[]
  sync: (id: string) => number
  addValue: (id: string, code: string, label: string) => Result
  editValue: (id: string, oldCode: string, code: string, label: string) => Result
  toggleValue: (id: string, code: string) => void
  setExt: (id: string, code: string, ext: string) => void
  removeValue: (id: string, code: string) => void
  addList: (d: LookupDraft) => Result
  editList: (id: string, d: Pick<LookupDraft, 'name' | 'key'>) => Result
  addUse: (id: string, u: LookupUse) => Result
  removeUse: (id: string, index: number) => Result
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
export const KEY_RE = /^[A-Z][A-Z0-9_]{2,40}$/

export const useLookups = create<LookupState>()(
  persist(
    (set, get) => {
      const edit = (id: string, f: (l: LookupList) => LookupList) => set((s) => ({ lists: s.lists.map((l) => (l.id === id ? f(l) : l)) }))
      const find = (id: string) => get().lists.find((l) => l.id === id)
      const tag = (id: string) => { const l = find(id); return l ? `${l.key} · ${l.name}` : id }
      const log = (action: string, id: string, detail = '') => logAudit({ area: 'Lookups', action, target: tag(id), detail })
      function checkValue(l: LookupList, code: string, label: string, except?: string): Result {
        if (!code.trim()) return 'Enter a value key.'
        if (!label.trim()) return 'Enter a label.'
        const others = l.values.filter((x) => x.code !== except)
        if (others.some((x) => same(x.code, code))) return `The key “${code.trim()}” is already in ${l.key}. Use a different key.`
        if (others.some((x) => same(x.label, label))) return `“${label.trim()}” is already in ${l.key}.`
        return null
      }
      function fieldOwner(u: LookupUse) {
        return get().lists.find((l) => l.uses.some((x) => x.module === u.module && same(x.screen, u.screen.trim() || '—') && same(x.field, u.field)))
      }
      function checkList(name: string, key: string, module: string, except?: string): Result {
        if (!name.trim()) return 'Enter a lookup name.'
        if (!KEY_RE.test(key)) return 'The key must be capitals, digits and underscores, 3 to 41 characters, starting with a letter (e.g. EVA_DEPARTMENT).'
        const others = get().lists.filter((l) => l.id !== except)
        const k = others.find((l) => l.key === key)
        if (k) return `The key ${key} is already used by “${k.name}”. Keys must be unique.`
        if (others.some((l) => l.module === module && same(l.name, name))) return `${module} already has a lookup named “${name.trim()}”.`
        return null
      }
      return {
        lists: seedLists(),
        sync: (id) => {
          const l = find(id)
          if (!l || l.source === 'Platform') return 0
          const fresh = (INCOMING[id] ?? []).filter((n) => !l.values.some((x) => same(x.code, n.code) || same(x.label, n.label)))
          edit(id, (x) => ({ ...x, lastSync: Date.now(), values: [...x.values, ...fresh] }))
          log(`Synced from ${l.source === 'EHR' ? 'EHR' : 'clearinghouse'}`, id, fresh.length ? `${fresh.length} new: ${fresh.map((f) => f.label).join(', ')}` : 'No changes')
          return fresh.length
        },
        addValue: (id, code, label) => {
          const l = find(id)
          if (!l) return 'Lookup not found.'
          const err = checkValue(l, code, label)
          if (err) return err
          edit(id, (x) => ({ ...x, values: [...x.values, val(code.trim(), label.trim())] }))
          log('Added lookup value', id, `${code.trim()} · ${label.trim()}`)
          return null
        },
        editValue: (id, oldCode, code, label) => {
          const l = find(id)
          const cur = l?.values.find((x) => x.code === oldCode)
          if (!l || !cur) return 'Value not found.'
          const err = checkValue(l, code, label, oldCode)
          if (err) return err
          if (cur.code === code.trim() && cur.label === label.trim()) return null
          edit(id, (x) => ({ ...x, values: x.values.map((y) => (y.code === oldCode ? { ...y, code: code.trim(), label: label.trim() } : y)) }))
          log('Edited lookup value', id, `${cur.code} · ${cur.label} → ${code.trim()} · ${label.trim()}`)
          return null
        },
        toggleValue: (id, code) => {
          const cur = find(id)?.values.find((x) => x.code === code)
          edit(id, (x) => ({ ...x, values: x.values.map((y) => (y.code === code ? { ...y, active: !y.active } : y)) }))
          log(cur?.active ? 'Made value inactive' : 'Made value active', id, cur ? `${cur.code} · ${cur.label}` : code)
        },
        setExt: (id, code, ext) => {
          const cur = find(id)?.values.find((x) => x.code === code)
          if (!cur || cur.ext === ext) return
          edit(id, (x) => ({ ...x, values: x.values.map((y) => (y.code === code ? { ...y, ext } : y)) }))
          log('Mapped source code', id, `${cur.label}: ${cur.ext || '—'} → ${ext || '—'}`)
        },
        removeValue: (id, code) => {
          const cur = find(id)?.values.find((x) => x.code === code)
          edit(id, (x) => ({ ...x, values: x.values.filter((y) => y.code !== code) }))
          log('Removed lookup value', id, cur ? `${cur.code} · ${cur.label}` : code)
        },
        addList: (d) => {
          const key = d.key.trim().toUpperCase()
          const owner = d.field.trim() ? fieldOwner({ module: d.module, screen: d.screen, field: d.field }) : undefined
          const err = checkList(d.name, key, d.module) ?? (!d.field.trim() ? 'Every lookup is mapped to a field. Enter the field this dropdown belongs to.' : owner ? `That field is already mapped to ${owner.key}.` : null)
          if (err) return err
          const list: LookupList = { id: slug(key), key, name: d.name.trim(), module: d.module, uses: [{ module: d.module, screen: d.screen.trim() || '—', field: d.field.trim() }], source: 'Platform', feed: '', lastSync: null, values: [] }
          set((s) => ({ lists: [...s.lists, list] }))
          log('Created lookup', list.id, `Used in ${d.module} › ${d.screen.trim() || '—'} › ${d.field.trim()}`)
          return null
        },
        editList: (id, d) => {
          const l = find(id)
          if (!l) return 'Lookup not found.'
          const key = d.key.trim().toUpperCase()
          const err = checkList(d.name, key, l.module, id)
          if (err) return err
          if (l.key === key && l.name === d.name.trim()) return null
          edit(id, (x) => ({ ...x, key, name: d.name.trim() }))
          logAudit({ area: 'Lookups', action: 'Edited lookup', target: `${key} · ${d.name.trim()}`, detail: `Was ${l.key} · ${l.name}` })
          return null
        },
        addUse: (id, u) => {
          const l = find(id)
          if (!l) return 'Lookup not found.'
          if (!u.field.trim()) return 'Enter the field.'
          const owner = fieldOwner(u)
          if (owner) return owner.id === id ? 'This field is already mapped to this lookup.' : `${u.module} › ${u.screen} › ${u.field} is already mapped to ${owner.key}. A field gets its dropdown from one lookup.`
          const use = { module: u.module, screen: u.screen.trim() || '—', field: u.field.trim() }
          edit(id, (x) => ({ ...x, uses: [...x.uses, use] }))
          log('Mapped lookup to field', id, `${use.module} › ${use.screen} › ${use.field}`)
          return null
        },
        removeUse: (id, index) => {
          const l = find(id)
          if (!l) return 'Lookup not found.'
          if (l.uses.length <= 1) return 'Every lookup must be mapped to at least one field. Map it to another field first.'
          const u = l.uses[index]
          edit(id, (x) => ({ ...x, uses: x.uses.filter((_, i) => i !== index) }))
          log('Unmapped lookup from field', id, u ? `${u.module} › ${u.screen} › ${u.field}` : '')
          return null
        },
            }
    },
    // v3: short value keys (like IN for India). v2: lookups are per field with a unique key; source system optional.
    // v4: adds the Speciality lookup and drops source mapping; everything an administrator changed stays.
    { name: 'healtheon-lookups', version: 4, migrate: (old, v) => {
      if (v !== 3) return {} as LookupState
      const { maps: _maps, ...s } = old as LookupState & { maps?: unknown }; void _maps
      return s.lists.some((l) => l.key === 'ADMIN_SPECIALITY') ? s : { ...s, lists: [...s.lists, ...seedLists().filter((l) => l.key === 'ADMIN_SPECIALITY')] }
    } },
  ),
)

/** Active values of a lookup (by key, e.g. 'EVA_DEPARTMENT'), for dropdowns anywhere on the platform. */
export function useLookupValues(key: string): LookupValue[] {
  const list = useLookups((s) => s.lists.find((l) => l.key === key))
  return (list?.values ?? []).filter((x) => x.active)
}
/** Active labels of a lookup, for simple string dropdowns. */
export function useLookupLabels(key: string): string[] {
  return useLookupValues(key).map((x) => x.label)
}
