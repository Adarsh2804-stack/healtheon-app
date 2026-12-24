// Plain-language labels for what Eva returns. The codes stay in the API; people see the words.
import type { Copay, Outcome, Plan, Result, VisitStatus } from "./types";

export const OUTCOME: Record<Outcome, { word: string; meaning: string; tone: "ok" | "hold" | "off" | "rej" }> = {
  VERIFIED: { word: "Verified", meaning: "The patient is covered for this visit.", tone: "ok" },
  HOLD: { word: "On hold", meaning: "Something must happen before the visit can be cleared.", tone: "hold" },
  INACTIVE: { word: "Inactive", meaning: "No active insurance for this visit.", tone: "off" },
  REJECTED: { word: "Rejected", meaning: "The insurer refused the details. A person should look.", tone: "rej" },
};

export const VISIT_STATUS: Record<VisitStatus, { word: string; tone: "ok" | "hold" | "off" | "rej" | "run" | "none" }> = {
  not_checked: { word: "Not checked", tone: "none" },
  checking: { word: "Checking", tone: "run" },
  needs_pick: { word: "Needs your pick", tone: "hold" },
  VERIFIED: { word: "Verified", tone: "ok" },
  HOLD: { word: "On hold", tone: "hold" },
  INACTIVE: { word: "Inactive", tone: "off" },
  REJECTED: { word: "Rejected", tone: "rej" },
  failed: { word: "Didn't finish", tone: "rej" },
};

export const NETWORK: Record<string, string> = {
  in: "In network", out: "Out of network", both: "Same in or out of network", unknown: "Not stated",
};
export const LEVEL: Record<string, string> = {
  IND: "Individual", FAM: "Family", EMP: "Employee only", ESP: "Employee + spouse", CHD: "Children only",
  ECH: "Employee + children",
};
export const RELATIONSHIP: Record<string, string> = { "18": "Self", "01": "Spouse", "19": "Child", G8: "Other relative" };
export const PLACE: Record<string, string> = {
  "11": "Doctor's office", "02": "Telehealth", "22": "Hospital outpatient", "21": "Hospital inpatient",
  "23": "Emergency room", "20": "Urgent care facility", "12": "Home",
};
// What the front desk picks → the insurer's service type codes ("General plan check", 30, is always added).
export const CARE: { label: string; codes: string[] }[] = [
  { label: "General plan check", codes: ["30"] },
  { label: "Office visit", codes: ["98"] }, { label: "Specialist visit", codes: ["98"] },
  { label: "Wellness / physical", codes: ["98"] }, { label: "Lab tests", codes: ["5"] },
  { label: "X-ray / imaging", codes: ["4"] }, { label: "MRI / CT", codes: ["62"] },
  { label: "Urgent care", codes: ["UC"] }, { label: "Emergency", codes: ["86"] },
  { label: "Physical therapy", codes: ["PT"] }, { label: "Chiropractic", codes: ["33"] },
  { label: "Mental health", codes: ["MH"] },
];
/** The type-of-care choices that give these insurer codes (the first choice per code). */
export function careFromCodes(codes: string[]): string[] {
  const picked = codes.filter((c) => c !== "30").map((c) => CARE.find((x) => x.codes.includes(c))?.label)
    .filter((x): x is string => !!x);
  return picked.length ? Array.from(new Set(picked)) : ["General plan check"];
}

export const SOURCE: Record<string, string> = {
  card: "From the card", discovery: "Found by Eva", "front-desk": "Typed in at the pick",
};
export const PROVIDER_TYPE: Record<string, string> = {
  primary_care: "primary care", specialist: "specialist", facility: "facility", other: "other",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function day(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return y ? `${MONTHS[m - 1]} ${d}, ${y}` : iso;
}
export function money(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "Not stated";
  return `$${Number(v).toFixed(2)}`;
}
export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function copayLine(c: Copay | null): string {
  if (!c) return "Not stated";
  const who = c.provider_type ? ` (${PROVIDER_TYPE[c.provider_type] ?? c.provider_type})` : "";
  return `${money(c.amount)}${who}`;
}

export function primaryOf(r: Result): Plan | undefined {
  return r.plans.find((p) => p.order === "primary" && (p.status === "VERIFIED" || p.status === "HOLD"));
}

export function nextStep(r: Result): string {
  const p = primaryOf(r);
  switch (r.status) {
    case "VERIFIED": {
      const c = p?.visit_copay;
      if (c && Number(c.amount) > 0) return `Check the patient in and collect the ${money(c.amount)} copay.`;
      return c ? "Check the patient in. No copay today." : "Check the patient in.";
    }
    case "HOLD":
      return p?.auth_required
        ? "Get prior authorization for this visit before it happens."
        : "Fix what's listed above, then run Eva again.";
    case "INACTIVE":
      return "Ask the patient for a current insurance card, or talk about self-pay before the visit.";
    case "REJECTED":
      return "Check the patient's name, date of birth and member ID with them, then run Eva again.";
  }
}

export function sayToPatient(r: Result): string {
  const p = primaryOf(r);
  if (r.status === "VERIFIED" && p) {
    let line = `You're covered by ${p.insurer}${p.plan_name ? ` (${p.plan_name})` : ""} for today's visit.`;
    if (p.visit_copay) line += Number(p.visit_copay.amount) === 0 ? " You have no copay today." : ` Your copay today is ${money(p.visit_copay.amount)}.`;
    const sec = r.plans.find((x) => x.order === "secondary" && x.status === "VERIFIED");
    if (sec) line += ` We also have ${sec.insurer} as your secondary insurance.`;
    return line;
  }
  if (r.status === "INACTIVE")
    return "We couldn't find active insurance for today's visit. Do you have a newer insurance card? If not, we can go over self-pay options before you're seen.";
  if (r.status === "REJECTED")
    return "Your insurer didn't recognise these details. Could we double-check your name, date of birth and member ID?";
  return "We need to confirm one thing with your insurance before your visit. It'll only take a moment.";
}
