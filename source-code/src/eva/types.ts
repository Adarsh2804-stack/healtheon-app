// EVA (eligibility & benefits verification): the shapes Eva's API uses. In this app they are answered
// in the browser by a mock built from recorded responses of Eva's API (./mock/recording.json).

export type VisitStatus =
  | "not_checked" | "checking" | "needs_pick" | "VERIFIED" | "HOLD" | "INACTIVE" | "REJECTED" | "failed";
export type Outcome = "VERIFIED" | "HOLD" | "INACTIVE" | "REJECTED";

export interface User { id: string; name: string }
export interface Session { token: string; user: User; expires_at: string }
export interface Me extends User { can_pick: boolean }
export interface Provider { npi: string; name: string; provider_type: string | null }

export interface VisitRow {
  appointment_id: string; encounter_id: string; patient_id: string; patient_name: string; dob: string;
  service_date: string; provider_npi: string; provider_name: string | null; status: VisitStatus;
  hold_reason: string | null; insurance: string | null; workflow_id: string | null; entered_by: string | null;
  updated_at: string;
}

export interface Address { line1: string; line2?: string | null; city: string; state: string; zip: string }
export interface Card { member_id?: string | null; payer_id?: string | null; group_number?: string | null; card_payer_name?: string | null }
export interface Holder {
  relationship_code: string; first_name: string; middle_name?: string | null; last_name: string; dob: string;
  gender?: "M" | "F" | "U";
}
export interface PatientDetail {
  patient: { patient_id: string; first_name: string; middle_name: string | null; last_name: string; dob: string;
             gender: "M" | "F" | "U"; mrn: string | null } | null;
  address: Address | null; card: Card | null; holder: Holder | null;
}
export interface Visit extends VisitRow {
  entered: PatientDetail & { visit: { appointment_id: string; encounter_id: string; service_date: string;
    place_of_service_code: string; provider_npi: string; service_type_codes: string[] } | null };
}
export interface PatientHit { patient_id: string; name: string; dob: string; last_visit: string }

export interface Copay {
  amount: string; service_type_code: string | null; place_of_service_code: string | null;
  provider_type: string | null; network: string | null; description: string | null;
}
export interface PracticePatient {
  key: string; group: "stedi" | "eva"; label: string; note: string; form: Omit<VisitForm, "run">;
}
export interface Connection {
  mode: "stub" | "sandbox" | "stedi"; editable: boolean; sandbox_available: boolean; reason: string | null;
}
export interface Plan {
  order: "primary" | "secondary" | "tertiary" | "unknown" | "ended" | null; status: Outcome; reason: string | null;
  decision_id: string | null; answered_by?: string | null;
  insurer: string; payer_id: string; member_id: string; source: "card" | "discovery" | "front-desk" | null;
  plan_name: string | null; insurance_product: string | null; plan_type: string | null; group_number: string | null;
  coverage_level: string | null; plan_begin: string | null; plan_end: string | null; network: string | null;
  auth_required: boolean | null; copays: Copay[]; visit_copay: Copay | null; holder: string | null;
  relationship_code: string | null;
}
export interface Result {
  status: Outcome; reason: string | null; route: "card" | "discovery" | "card_then_discovery" | null;
  card_check_failed: string | null; selection: { mode: string; by: string | null; reason: string | null } | null;
  calls: { discovery: number; checks: number }; approvals: number; plans: Plan[];
}
export interface Step {
  name: "details" | "card" | "search" | "pick" | "checks" | "answer";
  state: "done" | "skipped" | "failed" | "running" | "waiting" | "waiting_for_you"; detail: string;
}
export interface Candidate { payer_id: string; payer_name: string | null; member_id: string; confidence: string | null }
export interface Verification {
  workflow_id: string; state: "starting" | "running" | "awaiting_human" | "completed" | "failed";
  appointment_id?: string; verification_status?: Outcome | null; hold_reason?: string | null;
  waiting_for?: { reason: string; candidates: Candidate[]; card_check_failed: string | null } | null;
  steps: Step[]; result: Result | null;
}

export interface VisitForm {
  patient: { patient_id?: string; first_name: string; middle_name?: string; last_name: string; dob: string;
             gender: "M" | "F" | "U" };
  address?: Address;
  visit: { service_date: string; provider_npi: string; place_of_service_code: string; service_type_codes: string[] };
  card?: Card;
  holder?: Holder;
  run: boolean;
}
export interface Saved { appointment_id: string; patient_id: string; encounter_id: string; workflow_id: string | null; status: VisitStatus }

