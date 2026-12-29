/**
 * FIX-062 (GAP-054): Privacy-Conscious Read-Only Rehire-Eligibility Screening for ATS.
 *
 * Uses existing tenant-scoped tables only (`ExitIntelligenceRecord`, terminated/inactive
 * `Employee`, and `EmployeeExit` — zero unmigrated columns) to alert authorized HR/Recruiter
 * users when a candidate matches a former employee.
 *
 * Privacy guarantee:
 * - Never exposes PAN, Aadhaar, bank details, salary, or free-text exit/rehire notes.
 * - Never blocks candidate creation or stage progression automatically (strictly read-only).
 */

export interface ExitedEmployeeRef {
  employeeCode: string;
  email: string;
  pan?: string | null;
  rehireEligible?: boolean | null;
  exitReason?: string | null;
}

/**
 * Legacy helper preserved for backward compatibility with existing unit tests.
 */
export function checkCandidateRehireWarning(
  candidate: { email?: string | null; pan?: string | null },
  exitedEmployees: ExitedEmployeeRef[]
): { matched: boolean; rehireEligible?: boolean; warning?: string; employeeCode?: string } {
  const email = String(candidate.email || "").trim().toLowerCase();
  const pan = String(candidate.pan || "").trim().toUpperCase();
  const hit = exitedEmployees.find(
    (e) =>
      (email && String(e.email || "").trim().toLowerCase() === email) ||
      (pan && e.pan && String(e.pan).trim().toUpperCase() === pan)
  );
  if (!hit) return { matched: false };
  const eligible = hit.rehireEligible !== false;
  return {
    matched: true,
    rehireEligible: eligible,
    employeeCode: hit.employeeCode,
    warning: eligible
      ? `Former employee ${hit.employeeCode} (marked eligible for rehire).`
      : `Caution: Former employee ${hit.employeeCode} is marked NOT eligible for rehire${hit.exitReason ? ` (${hit.exitReason})` : ""}.`,
  };
}

export type RehireScreeningState =
  | "none"
  | "former_employee_eligible"
  | "rehire_restricted"
  | "manual_verification_required";

export interface CandidateRehireScreening {
  state: RehireScreeningState;
  matched: boolean;
  rehireEligible: boolean | null;
  requiresManualHrReview: boolean;
  matchCount: number;
  matchBasis: "email" | "phone" | "email_and_phone" | "none";
  formerEmployeeCode: string | null;
  lastWorkingDate: string | null;
  readOnly: true;
  label: string;
  message: string;
}

export interface TenantRehireHistoryRecord {
  tenantId: string;
  employeeId: string;
  employeeCode: string;
  emails: string[];
  phones: string[];
  rehireEligibility?: string | boolean | null;
  lastWorkingDay?: Date | string | null;
  source: "exit_intelligence" | "terminated_employee";
}

const AUTHORIZED_REHIRE_ROLES = new Set([
  "super_admin",
  "tenant_admin",
  "admin",
  "hr_admin",
  "hr",
  "hr_manager",
  "recruiter",
  "talent_acquisition",
  "hiring_manager",
]);

/**
 * Role/permission visibility check so non-HR users cannot view former-employee screening warnings.
 */
export function hasRehireScreeningVisibility(user?: {
  roles?: string[];
  permissions?: string[];
} | null): boolean {
  if (!user) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  if (roles.some((r) => AUTHORIZED_REHIRE_ROLES.has(String(r).trim().toLowerCase()))) {
    return true;
  }
  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  return perms.some((p) => {
    const norm = String(p).trim().toLowerCase();
    return (
      norm === "*" ||
      norm.startsWith("hr.recruitment.") ||
      norm.startsWith("recruitment.") ||
      norm === "hr.employees.read" ||
      norm === "hr.exit.read"
    );
  });
}

export function normalizeScreeningEmail(raw?: string | null): string | null {
  const email = String(raw || "").trim().toLowerCase();
  if (!email || !email.includes("@") || email.length < 5) return null;
  return email;
}

/**
 * Normalizes phone numbers to their trailing 10 digits for privacy-safe matching.
 * Requires at least 10 digits to prevent short-number false positives.
 */
export function normalizeScreeningPhone(raw?: string | null): string | null {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.slice(-10);
}

function classifyRehireEligibilityValue(
  raw: string | boolean | null | undefined
): "eligible" | "restricted" | "review" {
  if (raw === false) return "restricted";
  if (raw === true) return "eligible";
  if (raw === null || raw === undefined) return "review";
  const norm = String(raw).trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!norm) return "review";
  if (
    norm === "not_eligible" ||
    norm === "ineligible" ||
    norm === "do_not_rehire" ||
    norm === "dnr" ||
    norm === "restricted" ||
    norm === "no" ||
    norm === "false" ||
    norm === "blocked"
  ) {
    return "restricted";
  }
  if (
    norm === "conditional" ||
    norm === "review" ||
    norm === "review_required" ||
    norm === "pending" ||
    norm === "pending_review" ||
    norm === "manual_review"
  ) {
    return "review";
  }
  if (norm === "eligible" || norm === "yes" || norm === "true" || norm === "rehireable") {
    return "eligible";
  }
  return "review";
}

function formatIsoDateOnly(val?: Date | string | null): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function evaluateCandidateRehireScreening(
  candidate: {
    tenantId?: string | null;
    email?: string | null;
    phone?: string | null;
  },
  tenantHistory: TenantRehireHistoryRecord[]
): CandidateRehireScreening {
  const noMatch: CandidateRehireScreening = {
    state: "none",
    matched: false,
    rehireEligible: null,
    requiresManualHrReview: false,
    matchCount: 0,
    matchBasis: "none",
    formerEmployeeCode: null,
    lastWorkingDate: null,
    readOnly: true,
    label: "No rehire warning",
    message: "No matching former employee record found.",
  };

  if (!Array.isArray(tenantHistory) || tenantHistory.length === 0) {
    return noMatch;
  }

  const candEmail = normalizeScreeningEmail(candidate.email);
  const candPhone = normalizeScreeningPhone(candidate.phone);
  if (!candEmail && !candPhone) {
    return noMatch;
  }

  const matchedRecords: Array<{
    record: TenantRehireHistoryRecord;
    matchedEmail: boolean;
    matchedPhone: boolean;
  }> = [];
  const seenEmployeeIds = new Set<string>();

  for (const record of tenantHistory) {
    // Hard tenant-isolation guard — never match across tenants
    if (candidate.tenantId && record.tenantId && record.tenantId !== candidate.tenantId) {
      continue;
    }

    const recordEmails = new Set(
      (record.emails || []).map((e) => normalizeScreeningEmail(e)).filter(Boolean) as string[]
    );
    const recordPhones = new Set(
      (record.phones || []).map((p) => normalizeScreeningPhone(p)).filter(Boolean) as string[]
    );

    const matchedEmail = Boolean(candEmail && recordEmails.has(candEmail));
    const matchedPhone = Boolean(candPhone && recordPhones.has(candPhone));
    if (!matchedEmail && !matchedPhone) continue;

    const dedupeKey = record.employeeId || record.employeeCode;
    if (seenEmployeeIds.has(dedupeKey)) continue;
    seenEmployeeIds.add(dedupeKey);

    matchedRecords.push({ record, matchedEmail, matchedPhone });
  }

  if (matchedRecords.length === 0) {
    return noMatch;
  }

  const anyEmail = matchedRecords.some((m) => m.matchedEmail);
  const anyPhone = matchedRecords.some((m) => m.matchedPhone);
  const matchBasis: CandidateRehireScreening["matchBasis"] =
    anyEmail && anyPhone ? "email_and_phone" : anyEmail ? "email" : "phone";

  const restrictedMatch = matchedRecords.find(
    (m) => classifyRehireEligibilityValue(m.record.rehireEligibility) === "restricted"
  );
  if (restrictedMatch) {
    const code = restrictedMatch.record.employeeCode || null;
    return {
      state: "rehire_restricted",
      matched: true,
      rehireEligible: false,
      requiresManualHrReview: true,
      matchCount: matchedRecords.length,
      matchBasis,
      formerEmployeeCode: code,
      lastWorkingDate: formatIsoDateOnly(restrictedMatch.record.lastWorkingDay),
      readOnly: true,
      label: "Rehire eligibility restricted",
      message:
        matchedRecords.length > 1
          ? `Matches ${matchedRecords.length} former employee records including restricted rehire status (${code || "former record"}). Manual HR verification required.`
          : `Former employee record (${code || "matched"}) is marked restricted for rehire. Manual HR review is advised before proceeding.`,
    };
  }

  const needsReviewMatch = matchedRecords.find(
    (m) => classifyRehireEligibilityValue(m.record.rehireEligibility) === "review"
  );
  if (matchedRecords.length > 1 || needsReviewMatch) {
    const primary = (needsReviewMatch || matchedRecords[0]).record;
    return {
      state: "manual_verification_required",
      matched: true,
      rehireEligible: null,
      requiresManualHrReview: true,
      matchCount: matchedRecords.length,
      matchBasis,
      formerEmployeeCode: primary.employeeCode || null,
      lastWorkingDate: formatIsoDateOnly(primary.lastWorkingDay),
      readOnly: true,
      label: "Manual HR verification required",
      message:
        matchedRecords.length > 1
          ? `Candidate matches ${matchedRecords.length} historical employee records. Please verify rehire eligibility with HR.`
          : `Potential former employee match (${primary.employeeCode || "historical record"}) with pending or conditional rehire status. Manual HR verification required.`,
    };
  }

  const single = matchedRecords[0].record;
  return {
    state: "former_employee_eligible",
    matched: true,
    rehireEligible: true,
    requiresManualHrReview: false,
    matchCount: 1,
    matchBasis,
    formerEmployeeCode: single.employeeCode || null,
    lastWorkingDate: formatIsoDateOnly(single.lastWorkingDay),
    readOnly: true,
    label: "Potential former employee match",
    message: `Matches former employee record (${single.employeeCode || "matched"}) marked eligible for rehire.`,
  };
}

/**
 * Loads tenant-scoped former-employee screening records using ONLY existing production columns.
 * Never fetches PAN, Aadhaar, bank, salary, or free-text exit/rehire notes.
 */
export async function loadTenantRehireHistory(
  db: any,
  tenantId: string
): Promise<TenantRehireHistoryRecord[]> {
  if (!db || !tenantId) return [];

  try {
    const [exitIntelRows, exitedEmployees, employeeExits] = await Promise.all([
      db.exitIntelligenceRecord
        ? db.exitIntelligenceRecord
            .findMany({
              where: { tenantId },
              select: {
                tenantId: true,
                employeeId: true,
                employeeCode: true,
                lastWorkingDay: true,
                rehireEligibility: true,
                alumniEmail: true,
                alumniPhone: true,
                employee: {
                  select: {
                    email: true,
                    phone: true,
                  },
                },
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      db.employee
        ? db.employee
            .findMany({
              where: {
                tenantId,
                status: { in: ["terminated", "inactive"] },
              },
              select: {
                id: true,
                tenantId: true,
                employeeCode: true,
                email: true,
                phone: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      db.employeeExit
        ? db.employeeExit
            .findMany({
              where: { tenantId },
              select: {
                employeeId: true,
                lastWorkingDay: true,
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const exitDateByEmpId = new Map<string, Date | string | null>();
    for (const ex of employeeExits || []) {
      if (ex.employeeId && ex.lastWorkingDay) {
        exitDateByEmpId.set(ex.employeeId, ex.lastWorkingDay);
      }
    }

    const byEmployeeId = new Map<string, TenantRehireHistoryRecord>();

    for (const intel of exitIntelRows || []) {
      if (!intel.employeeId) continue;
      const emails = [intel.alumniEmail, intel.employee?.email].filter(Boolean) as string[];
      const phones = [intel.alumniPhone, intel.employee?.phone].filter(Boolean) as string[];
      byEmployeeId.set(intel.employeeId, {
        tenantId: intel.tenantId || tenantId,
        employeeId: intel.employeeId,
        employeeCode: intel.employeeCode || "",
        emails,
        phones,
        rehireEligibility: intel.rehireEligibility ?? null,
        lastWorkingDay: intel.lastWorkingDay || exitDateByEmpId.get(intel.employeeId) || null,
        source: "exit_intelligence",
      });
    }

    for (const emp of exitedEmployees || []) {
      const existing = byEmployeeId.get(emp.id);
      if (existing) {
        if (emp.email && !existing.emails.includes(emp.email)) existing.emails.push(emp.email);
        if (emp.phone && !existing.phones.includes(emp.phone)) existing.phones.push(emp.phone);
        if (!existing.employeeCode && emp.employeeCode) existing.employeeCode = emp.employeeCode;
        continue;
      }
      byEmployeeId.set(emp.id, {
        tenantId: emp.tenantId || tenantId,
        employeeId: emp.id,
        employeeCode: emp.employeeCode || "",
        emails: emp.email ? [emp.email] : [],
        phones: emp.phone ? [emp.phone] : [],
        // No ExitIntelligenceRecord recorded yet — require manual HR verification
        rehireEligibility: null,
        lastWorkingDay: exitDateByEmpId.get(emp.id) || null,
        source: "terminated_employee",
      });
    }

    return Array.from(byEmployeeId.values());
  } catch {
    return [];
  }
}
