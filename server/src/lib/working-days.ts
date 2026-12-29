/**
 * FIX-053 (GAP-045): Canonical Working-Days, Alternating Saturday & Timezone Helper.
 * Unifies CSV strings ("Mon,Tue,Wed,Thu,Fri"), JSON arrays, tenant_system_settings
 * day-map objects ({"monday": true, ...} or {"mon": "full", "sat": "off"}),
 * canonical `{ days, saturdayPolicy }` objects, and Indian 2nd/4th Saturday-off rules.
 */

export type SaturdayPolicy = "all_working" | "all_off" | "second_fourth_off" | "first_third_off";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

const DAY_NAME_ALIASES: Record<string, number> = {
  sun: 0,
  sunday: 0,
  "0": 0,
  mon: 1,
  monday: 1,
  "1": 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  "2": 2,
  wed: 3,
  wednesday: 3,
  "3": 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  "4": 4,
  fri: 5,
  friday: 5,
  "5": 5,
  sat: 6,
  saturday: 6,
  "6": 6,
};

function normalizeDayIndex(token: string): number {
  const cleaned = token.trim().toLowerCase();
  if (!cleaned) return -1;
  if (cleaned in DAY_NAME_ALIASES) return DAY_NAME_ALIASES[cleaned];
  const prefix = cleaned.slice(0, 3);
  return DAY_NAMES.findIndex((d) => d.toLowerCase() === prefix);
}

function tryParseJson(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return raw;
    }
  }
  return raw;
}

function isWorkingDayValue(val: unknown): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val > 0;
  if (typeof val === "string") {
    const norm = val.trim().toLowerCase();
    if (!norm || norm === "off" || norm === "false" || norm === "0" || norm === "none" || norm === "holiday" || norm === "weekend") {
      return false;
    }
    return true; // "full", "half", "working", "true", "second_fourth_off", etc.
  }
  if (val && typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if (typeof obj.enabled === "boolean") return obj.enabled;
    if (typeof obj.working === "boolean") return obj.working;
    if (typeof obj.isWorking === "boolean") return obj.isWorking;
    if (typeof obj.type === "string") return isWorkingDayValue(obj.type);
    if (typeof obj.mode === "string") return isWorkingDayValue(obj.mode);
  }
  return false;
}

export function parseSaturdayPolicy(rawPolicy?: unknown, workingDaysRaw?: unknown): SaturdayPolicy {
  const candidates: unknown[] = [rawPolicy];

  const parsedWorking = tryParseJson(workingDaysRaw);
  if (parsedWorking && typeof parsedWorking === "object" && !Array.isArray(parsedWorking)) {
    const obj = parsedWorking as Record<string, unknown>;
    if (obj.saturdayPolicy !== undefined) candidates.push(obj.saturdayPolicy);
    if (obj.saturday_policy !== undefined) candidates.push(obj.saturday_policy);
    if (typeof obj.saturday === "string") candidates.push(obj.saturday);
    if (typeof obj.sat === "string") candidates.push(obj.sat);
    if (typeof obj.Saturday === "string") candidates.push(obj.Saturday);
  }

  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue;
    const norm = candidate.trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (
      norm === "second_fourth_off" ||
      norm === "2nd_4th_off" ||
      norm === "2_4_off" ||
      norm === "alternate_2_4" ||
      norm === "alt_2_4"
    ) {
      return "second_fourth_off";
    }
    if (
      norm === "first_third_off" ||
      norm === "1st_3rd_off" ||
      norm === "1_3_off" ||
      norm === "alternate_1_3"
    ) {
      return "first_third_off";
    }
    if (norm === "all_off" || norm === "off" || norm === "closed") {
      return "all_off";
    }
    if (norm === "all_working" || norm === "working" || norm === "full" || norm === "half") {
      return "all_working";
    }
  }

  return "all_working";
}

export function parseWorkingDaysConfig(raw: unknown): Set<number> {
  const defaultDays = new Set<number>([1, 2, 3, 4, 5]); // Mon-Fri
  if (raw === null || raw === undefined || raw === "") return defaultDays;

  const unwrapped = tryParseJson(raw);

  // Support canonical wrappers: { days: [...], workingDays: [...] } or day-keyed maps: { monday: true, saturday: false }
  if (unwrapped && typeof unwrapped === "object" && !Array.isArray(unwrapped)) {
    const obj = unwrapped as Record<string, unknown>;
    if (obj.days !== undefined) {
      return parseWorkingDaysConfig(obj.days);
    }
    if (obj.workingDays !== undefined) {
      return parseWorkingDaysConfig(obj.workingDays);
    }
    if (obj.working_days !== undefined) {
      return parseWorkingDaysConfig(obj.working_days);
    }

    const parsedFromMap = new Set<number>();
    let recognizedAnyDayKey = false;
    for (const [key, val] of Object.entries(obj)) {
      const idx = normalizeDayIndex(key);
      if (idx >= 0) {
        recognizedAnyDayKey = true;
        if (isWorkingDayValue(val)) {
          parsedFromMap.add(idx);
        }
      }
    }
    if (recognizedAnyDayKey) {
      return parsedFromMap.size > 0 ? parsedFromMap : defaultDays;
    }
    return defaultDays;
  }

  const arr: string[] = Array.isArray(unwrapped)
    ? unwrapped.map(String)
    : typeof unwrapped === "string"
    ? unwrapped.split(/[,;\s]+/)
    : [];

  const parsed = new Set<number>();
  for (const token of arr) {
    const idx = normalizeDayIndex(token);
    if (idx >= 0) parsed.add(idx);
  }
  return parsed.size > 0 ? parsed : defaultDays;
}

/** 1-indexed occurrence of weekday within its month (e.g. 2 for 2nd Saturday). */
export function getWeekdayOccurrenceInMonth(date: Date): number {
  return Math.floor((date.getUTCDate() - 1) / 7) + 1;
}

export function isWorkingDay(
  date: Date,
  workingDaysInput: unknown,
  saturdayPolicy?: SaturdayPolicy
): boolean {
  const dow = date.getUTCDay();
  const workingSet = parseWorkingDaysConfig(workingDaysInput);
  const resolvedSatPolicy = saturdayPolicy ?? parseSaturdayPolicy(undefined, workingDaysInput);
  if (dow === 6 && resolvedSatPolicy !== "all_working") {
    const occ = getWeekdayOccurrenceInMonth(date);
    if (resolvedSatPolicy === "all_off") return false;
    if (resolvedSatPolicy === "second_fourth_off") {
      if (!workingSet.has(6)) return false;
      return occ !== 2 && occ !== 4;
    }
    if (resolvedSatPolicy === "first_third_off") {
      if (!workingSet.has(6)) return false;
      return occ !== 1 && occ !== 3;
    }
  }
  return workingSet.has(dow);
}

export function countWorkingDaysInMonth(
  year: number,
  month1to12: number,
  workingDaysInput: unknown,
  saturdayPolicy: SaturdayPolicy = "all_working"
): number {
  const daysInMonth = new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
  let count = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    if (isWorkingDay(new Date(Date.UTC(year, month1to12 - 1, d)), workingDaysInput, saturdayPolicy)) {
      count++;
    }
  }
  return count;
}

/**
 * Formats an instant into YYYY-MM-DD in the supplied IANA timezone (e.g. "Asia/Kolkata", "America/New_York").
 * Falls back cleanly to UTC if the timezone identifier is invalid.
 */
export function formatDateKeyInTimeZone(date: Date, timeZone = "UTC"): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Invalid timezone falls back to UTC
  }
  return date.toISOString().slice(0, 10);
}

/** Converts a YYYY-MM-DD calendar date key to a UTC midnight Date for deterministic weekday math. */
export function parseDateKeyToUtcDate(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export interface MonthWindow {
  year: number;
  month: number; // 1-12
  start: Date; // UTC midnight start of month (inclusive)
  end: Date; // UTC midnight start of next month (exclusive)
  startKey: string; // YYYY-MM-DD
  endKey: string; // YYYY-MM-DD (inclusive last day of month)
  label: string; // YYYY-MM
  timeZone: string;
}

/**
 * Computes the previous calendar month window in the tenant's configured timezone.
 * For example, on 2026-04-01T00:30:00Z:
 *  - in Asia/Kolkata (+05:30, already April 1), previous month is 2026-03.
 *  - in America/Los_Angeles (-07:00, still March 31), previous month is 2026-02.
 */
export function getPreviousMonthWindow(referenceDate: Date = new Date(), timeZone = "UTC"): MonthWindow {
  const localKey = formatDateKeyInTimeZone(referenceDate, timeZone);
  const [curYear, curMonth] = localKey.split("-").map(Number);
  const year = curMonth === 1 ? curYear - 1 : curYear;
  const month = curMonth === 1 ? 12 : curMonth - 1;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 1));
  const label = `${year}-${String(month).padStart(2, "0")}`;
  return {
    year,
    month,
    start,
    end,
    startKey: `${label}-01`,
    endKey: `${label}-${String(daysInMonth).padStart(2, "0")}`,
    label,
    timeZone: timeZone || "UTC",
  };
}

export interface AttendancePolicyLite {
  id?: string;
  branchId?: string | null;
  departmentId?: string | null;
  isDefault?: boolean;
  workingDays?: unknown;
  saturdayPolicy?: string | null;
}

export interface ResolvedWorkingDaysConfig {
  workingDaysInput: unknown;
  saturdayPolicy: SaturdayPolicy;
  timeZone: string;
  source: "attendance_policy" | "tenant_system_settings" | "default";
}

/**
 * Resolves the effective working-days configuration for an employee within a tenant:
 * 1. Most specific active `attendance_policies` row matching branch + department, branch, department, or tenant default.
 * 2. Tenant-level `tenant_system_settings.working_days` / `saturday_policy`.
 * 3. Canonical Mon–Fri default (never hardcoded Sunday-only).
 */
export function resolveEmployeeWorkingDaysConfig(params: {
  policies?: AttendancePolicyLite[];
  tenantWorkingDaysSetting?: unknown;
  tenantSaturdayPolicySetting?: unknown;
  tenantTimeZone?: string | null;
  employee?: {
    branchId?: string | null;
    departmentId?: string | null;
  };
}): ResolvedWorkingDaysConfig {
  const timeZone = params.tenantTimeZone?.trim() || "Asia/Kolkata";
  const policies = params.policies || [];
  const empBranch = params.employee?.branchId || null;
  const empDept = params.employee?.departmentId || null;

  const matchedPolicy =
    (empBranch && empDept
      ? policies.find((p) => p.branchId === empBranch && p.departmentId === empDept)
      : undefined) ||
    (empBranch ? policies.find((p) => p.branchId === empBranch && !p.departmentId) : undefined) ||
    (empDept ? policies.find((p) => p.departmentId === empDept && !p.branchId) : undefined) ||
    policies.find((p) => p.isDefault) ||
    policies.find((p) => !p.branchId && !p.departmentId);

  if (matchedPolicy && matchedPolicy.workingDays !== undefined && matchedPolicy.workingDays !== null && matchedPolicy.workingDays !== "") {
    const satPolicy = parseSaturdayPolicy(
      matchedPolicy.saturdayPolicy ?? params.tenantSaturdayPolicySetting,
      matchedPolicy.workingDays
    );
    return {
      workingDaysInput: matchedPolicy.workingDays,
      saturdayPolicy: satPolicy,
      timeZone,
      source: "attendance_policy",
    };
  }

  if (params.tenantWorkingDaysSetting !== undefined && params.tenantWorkingDaysSetting !== null && params.tenantWorkingDaysSetting !== "") {
    const satPolicy = parseSaturdayPolicy(
      params.tenantSaturdayPolicySetting,
      params.tenantWorkingDaysSetting
    );
    return {
      workingDaysInput: params.tenantWorkingDaysSetting,
      saturdayPolicy: satPolicy,
      timeZone,
      source: "tenant_system_settings",
    };
  }

  return {
    workingDaysInput: "Mon,Tue,Wed,Thu,Fri",
    saturdayPolicy: parseSaturdayPolicy(params.tenantSaturdayPolicySetting),
    timeZone,
    source: "default",
  };
}

export interface HolidayRecordLite {
  date: Date | string;
  type?: string | null;
  branchIds?: string[] | null;
  stateCodes?: string[] | null;
  status?: string | null;
}

/**
 * Builds the set of YYYY-MM-DD mandatory holiday keys applicable to a specific employee.
 * Respects holiday status, branchIds, stateCodes, and excludes optional/restricted holidays.
 */
export function buildApplicableHolidayKeySet(
  holidays: HolidayRecordLite[],
  employee?: {
    branchId?: string | null;
    state?: string | null;
    workStateCode?: string | null;
  },
  timeZone = "UTC"
): Set<string> {
  const keys = new Set<string>();
  const empBranch = employee?.branchId || null;
  const empStates = [employee?.workStateCode, employee?.state]
    .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
    .map((s) => s.trim().toLowerCase());

  for (const h of holidays) {
    if (h.status && h.status.toLowerCase() !== "active") continue;
    const hType = String(h.type || "public").toLowerCase();
    // Optional / restricted holidays are taken via leave requests, not blanket mandatory non-working days
    if (hType === "optional" || hType === "restricted") continue;

    const branchIds = Array.isArray(h.branchIds) ? h.branchIds.filter(Boolean) : [];
    if (branchIds.length > 0 && (!empBranch || !branchIds.includes(empBranch))) {
      continue;
    }

    const stateCodes = Array.isArray(h.stateCodes) ? h.stateCodes.filter(Boolean) : [];
    if (stateCodes.length > 0) {
      const normalizedHolidayStates = stateCodes.map((s) => s.trim().toLowerCase());
      const matchesState = empStates.some((s) => normalizedHolidayStates.includes(s));
      if (!matchesState) continue;
    }

    const d = h.date instanceof Date ? h.date : new Date(h.date);
    if (!Number.isNaN(d.getTime())) {
      // Holiday dates stored at UTC midnight (e.g. 2026-01-26T00:00:00Z) should map cleanly to their date key
      // while full timestamps honor the tenant timezone.
      const isUtcMidnight =
        d.getUTCHours() === 0 &&
        d.getUTCMinutes() === 0 &&
        d.getUTCSeconds() === 0 &&
        d.getUTCMilliseconds() === 0;
      keys.add(isUtcMidnight ? d.toISOString().slice(0, 10) : formatDateKeyInTimeZone(d, timeZone));
    }
  }
  return keys;
}
