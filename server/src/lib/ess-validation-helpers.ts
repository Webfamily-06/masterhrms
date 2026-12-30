/**
 * Pure Indian statutory, payroll, expense, and helpdesk validation helpers
 * shared across Employee Self-Service routes (Wave FS-3).
 *
 * Strictly zero database mutations or schema changes.
 */

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const AADHAAR_REGEX = /^\d{12}$/;
export const BANK_ACCOUNT_REGEX = /^\d{9,18}$/;

export const INDIAN_TAX_LIMITS = {
  section80C: 150000,
  section80D: 100000, // 25k self + 50k senior parents + 25k preventive buffer
  homeLoanInterest: 200000,
  hraLandlordPanThreshold: 100000,
} as const;

export interface TaxDeclarationInput {
  taxRegime?: unknown;
  section80C?: unknown;
  section80D?: unknown;
  section80G?: unknown;
  homeLoanInterest?: unknown;
  houseRentPaid?: unknown;
  otherIncome?: unknown;
  landlordPan?: unknown;
  landlordName?: unknown;
}

export interface NormalizedTaxDeclaration {
  taxRegime: "new" | "old";
  section80C: number;
  section80D: number;
  section80G: number;
  homeLoanInterest: number;
  houseRentPaid: number;
  otherIncome: number;
  landlordPan: string | null;
  landlordName: string | null;
  warnings: string[];
}

export interface ValidationOutcome<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

function parseNonNegativeAmount(raw: unknown, label: string): ValidationOutcome<number> {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, data: 0 };
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    return { ok: false, error: `${label} must be a valid non-negative INR amount.` };
  }
  if (num > 100_000_000) {
    return { ok: false, error: `${label} exceeds maximum supported amount.` };
  }
  return { ok: true, data: Math.round(num * 100) / 100 };
}

export function validateIndianTaxDeclaration(
  input: TaxDeclarationInput
): ValidationOutcome<NormalizedTaxDeclaration> {
  const regimeRaw = String(input.taxRegime ?? "new").trim().toLowerCase();
  if (regimeRaw !== "new" && regimeRaw !== "old") {
    return { ok: false, error: "Tax regime must be either 'new' or 'old'." };
  }

  const c80 = parseNonNegativeAmount(input.section80C, "Section 80C");
  if (!c80.ok) return { ok: false, error: c80.error };

  const d80 = parseNonNegativeAmount(input.section80D, "Section 80D");
  if (!d80.ok) return { ok: false, error: d80.error };

  const g80 = parseNonNegativeAmount(input.section80G, "Section 80G");
  if (!g80.ok) return { ok: false, error: g80.error };

  const sec24 = parseNonNegativeAmount(input.homeLoanInterest, "Section 24(b) Home Loan Interest");
  if (!sec24.ok) return { ok: false, error: sec24.error };

  const hra = parseNonNegativeAmount(input.houseRentPaid, "Annual House Rent (HRA)");
  if (!hra.ok) return { ok: false, error: hra.error };

  const other = parseNonNegativeAmount(input.otherIncome, "Other Income");
  if (!other.ok) return { ok: false, error: other.error };

  const landlordPanClean =
    typeof input.landlordPan === "string" && input.landlordPan.trim()
      ? input.landlordPan.trim().toUpperCase().replace(/\s+/g, "")
      : null;

  const landlordNameClean =
    typeof input.landlordName === "string" && input.landlordName.trim()
      ? input.landlordName.trim().slice(0, 120)
      : null;

  const hraAmount = hra.data ?? 0;
  if (hraAmount > INDIAN_TAX_LIMITS.hraLandlordPanThreshold) {
    if (!landlordPanClean) {
      return {
        ok: false,
        error: "Landlord PAN is mandatory under the Indian Income Tax Act when annual house rent exceeds ₹1,00,000.",
      };
    }
    if (!PAN_REGEX.test(landlordPanClean)) {
      return {
        ok: false,
        error: "Landlord PAN must match valid 10-character Indian PAN format (e.g., ABCDE1234F).",
      };
    }
  } else if (landlordPanClean && !PAN_REGEX.test(landlordPanClean)) {
    return {
      ok: false,
      error: "Landlord PAN must match valid 10-character Indian PAN format (e.g., ABCDE1234F).",
    };
  }

  const warnings: string[] = [];
  if ((c80.data ?? 0) > INDIAN_TAX_LIMITS.section80C) {
    warnings.push("Section 80C exemption is capped at ₹1,50,000 for TDS computation.");
  }
  if ((d80.data ?? 0) > INDIAN_TAX_LIMITS.section80D) {
    warnings.push("Section 80D deduction is typically capped at ₹25,000–₹1,00,000 depending on senior citizen status.");
  }
  if ((sec24.data ?? 0) > INDIAN_TAX_LIMITS.homeLoanInterest) {
    warnings.push("Section 24(b) self-occupied home loan interest is capped at ₹2,00,000.");
  }

  return {
    ok: true,
    data: {
      taxRegime: regimeRaw,
      section80C: c80.data ?? 0,
      section80D: d80.data ?? 0,
      section80G: g80.data ?? 0,
      homeLoanInterest: sec24.data ?? 0,
      houseRentPaid: hraAmount,
      otherIncome: other.data ?? 0,
      landlordPan: landlordPanClean,
      landlordName: landlordNameClean,
      warnings,
    },
  };
}

export function validateProfileChangePayload(params: {
  category?: string;
  fieldKey?: string;
  newValue?: unknown;
  changes?: Record<string, unknown>;
}): ValidationOutcome {
  const flat: Record<string, unknown> = { ...(params.changes || {}) };
  if (params.fieldKey && params.newValue !== undefined) {
    flat[params.fieldKey] = params.newValue;
  }

  if (flat.bankIfsc !== undefined && String(flat.bankIfsc).trim() !== "") {
    const ifsc = String(flat.bankIfsc).trim().toUpperCase();
    if (!IFSC_REGEX.test(ifsc)) {
      return {
        ok: false,
        error: "Invalid Indian IFSC code. Expected 11 characters (e.g., HDFC0001234).",
      };
    }
  }

  if (flat.bankAccount !== undefined && String(flat.bankAccount).trim() !== "") {
    const acct = String(flat.bankAccount).trim().replace(/\s+/g, "");
    if (!BANK_ACCOUNT_REGEX.test(acct)) {
      return {
        ok: false,
        error: "Bank account number must contain 9 to 18 digits.",
      };
    }
  }

  if (flat.pan !== undefined && String(flat.pan).trim() !== "") {
    const pan = String(flat.pan).trim().toUpperCase();
    if (!PAN_REGEX.test(pan)) {
      return {
        ok: false,
        error: "Invalid PAN format. Expected 10 characters (e.g., ABCDE1234F).",
      };
    }
  }

  if (flat.aadhaar !== undefined && String(flat.aadhaar).trim() !== "") {
    const aadhaar = String(flat.aadhaar).trim().replace(/[\s-]+/g, "");
    if (!AADHAAR_REGEX.test(aadhaar)) {
      return {
        ok: false,
        error: "Invalid Aadhaar number. Expected exactly 12 digits.",
      };
    }
  }

  return { ok: true };
}

export interface ExpenseCategorySummaryItem {
  category: string;
  amount: number;
  count: number;
  pct: number;
}

export interface ExpenseClaimsSummary {
  totalClaimed: number;
  approvedAmount: number;
  pendingAmount: number;
  paidAmount: number;
  rejectedAmount: number;
  claimCount: number;
  byCategory: ExpenseCategorySummaryItem[];
}

export function computeExpenseCategorySummary(
  claims: Array<{
    amount?: unknown;
    status?: unknown;
    category?: { name?: unknown } | string | null;
    description?: unknown;
  }>
): ExpenseClaimsSummary {
  let totalClaimed = 0;
  let approvedAmount = 0;
  let pendingAmount = 0;
  let paidAmount = 0;
  let rejectedAmount = 0;
  const catMap = new Map<string, { amount: number; count: number }>();

  for (const c of claims || []) {
    const amt = Number(c?.amount ?? 0);
    const safeAmt = Number.isFinite(amt) && amt > 0 ? amt : 0;
    const status = String(c?.status || "pending").toLowerCase();

    totalClaimed += safeAmt;
    if (status === "paid" || status === "settled" || status === "reimbursed") {
      paidAmount += safeAmt;
      approvedAmount += safeAmt;
    } else if (status === "approved") {
      approvedAmount += safeAmt;
    } else if (status === "rejected" || status === "cancelled") {
      rejectedAmount += safeAmt;
    } else {
      pendingAmount += safeAmt;
    }

    let catName = "General";
    if (typeof c?.category === "string" && c.category.trim()) {
      catName = c.category.trim();
    } else if (c?.category && typeof c.category === "object" && typeof c.category.name === "string" && c.category.name.trim()) {
      catName = c.category.name.trim();
    }
    const existing = catMap.get(catName) || { amount: 0, count: 0 };
    existing.amount += safeAmt;
    existing.count += 1;
    catMap.set(catName, existing);
  }

  const byCategory: ExpenseCategorySummaryItem[] = Array.from(catMap.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .map(([category, agg]) => ({
      category,
      amount: Math.round(agg.amount * 100) / 100,
      count: agg.count,
      pct: totalClaimed > 0 ? Math.round((agg.amount / totalClaimed) * 100) : 0,
    }));

  return {
    totalClaimed: Math.round(totalClaimed * 100) / 100,
    approvedAmount: Math.round(approvedAmount * 100) / 100,
    pendingAmount: Math.round(pendingAmount * 100) / 100,
    paidAmount: Math.round(paidAmount * 100) / 100,
    rejectedAmount: Math.round(rejectedAmount * 100) / 100,
    claimCount: Array.isArray(claims) ? claims.length : 0,
    byCategory,
  };
}

export const HELPDESK_TAXONOMY = {
  categories: [
    "IT & Hardware",
    "Payroll & Salary",
    "Leave & Attendance",
    "HR Policies",
    "Workplace & Facilities",
  ] as const,
  subCategoriesByCategory: {
    "IT & Hardware": [
      "Laptop / Desktop",
      "VPN & Remote Access",
      "Email & Account Access",
      "Software License",
      "Other IT",
    ],
    "Payroll & Salary": [
      "Payslip Discrepancy",
      "TDS / Tax Deduction",
      "EPF / UAN / ESIC",
      "Reimbursement Payout",
      "Bank Account Update",
    ],
    "Leave & Attendance": [
      "Leave Balance Correction",
      "Biometric / Punch Issue",
      "Shift / Roster Change",
      "Regularization Query",
    ],
    "HR Policies": [
      "HR Letter / NOC",
      "Benefits & Insurance",
      "Onboarding / Probation",
      "Policy Clarification",
    ],
    "Workplace & Facilities": [
      "ID Card / Access Badge",
      "Seating & Desk",
      "Transport & Parking",
      "Office Maintenance",
    ],
  } as Record<string, readonly string[]>,
  priorities: [
    { key: "low", label: "Low", slaHours: 48 },
    { key: "medium", label: "Medium", slaHours: 24 },
    { key: "high", label: "High", slaHours: 12 },
    { key: "urgent", label: "Urgent", slaHours: 4 },
  ] as const,
};

export function validateHelpdeskTicketInput(input: {
  subject?: unknown;
  description?: unknown;
  category?: unknown;
  subCategory?: unknown;
  priority?: unknown;
  attachmentUrl?: unknown;
}): ValidationOutcome<{
  subject: string;
  description: string;
  category: string;
  priority: "low" | "medium" | "high" | "urgent";
}> {
  const subject = String(input.subject ?? "").trim();
  const baseDescription = String(input.description ?? "").trim();
  if (subject.length < 3 || subject.length > 150) {
    return { ok: false, error: "Ticket subject must be between 3 and 150 characters." };
  }
  if (baseDescription.length < 5 || baseDescription.length > 2000) {
    return { ok: false, error: "Ticket description must be between 5 and 2000 characters." };
  }

  const priorityRaw = String(input.priority ?? "medium").trim().toLowerCase();
  const allowedPriorities = new Set(["low", "medium", "high", "urgent"]);
  const priority = (allowedPriorities.has(priorityRaw) ? priorityRaw : "medium") as
    | "low"
    | "medium"
    | "high"
    | "urgent";

  const category = String(input.category ?? "IT & Hardware").trim() || "IT & Hardware";
  const subCategory = typeof input.subCategory === "string" ? input.subCategory.trim() : "";
  const attachmentUrl = typeof input.attachmentUrl === "string" ? input.attachmentUrl.trim() : "";

  const parts: string[] = [];
  if (subCategory) parts.push(`[Sub-Category: ${subCategory}]`);
  parts.push(baseDescription);
  if (attachmentUrl && /^(https?:\/\/|\/uploads\/|\/api\/)/i.test(attachmentUrl)) {
    parts.push(`[Attachment: ${attachmentUrl}]`);
  }

  return {
    ok: true,
    data: {
      subject,
      description: parts.join("\n"),
      category,
      priority,
    },
  };
}
