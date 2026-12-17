export interface CalendarShareSummary {
  id: string;
  recipientId: string;
  permission: string;
  rsvpStatus: string;
  recipientName?: string | null;
  recipientEmail?: string | null;
  recipientAvatarUrl?: string | null;
}

export interface ParsedRRuleFormState {
  recurrenceFreq: "none" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  recurrenceEndType: "never" | "until" | "count";
  recurrenceUntil: string;
  recurrenceCount: number;
  recurrenceWeekdays: string[];
}

export const CURATED_IANA_TIMEZONES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "UTC", label: "UTC — Coordinated Universal Time" },
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST, India)" },
  { value: "Asia/Dubai", label: "Asia/Dubai (GST, UAE)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT)" },
  { value: "Asia/Tokyo", label: "Asia/Tokyo (JST)" },
  { value: "Asia/Hong_Kong", label: "Asia/Hong_Kong (HKT)" },
  { value: "Asia/Riyadh", label: "Asia/Riyadh (AST)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Europe/Berlin", label: "Europe/Berlin (CET/CEST)" },
  { value: "Europe/Paris", label: "Europe/Paris (CET/CEST)" },
  { value: "Europe/Amsterdam", label: "Europe/Amsterdam (CET/CEST)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Chicago", label: "America/Chicago (CT)" },
  { value: "America/Denver", label: "America/Denver (MT)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "America/Toronto", label: "America/Toronto (ET)" },
  { value: "America/Sao_Paulo", label: "America/Sao_Paulo (BRT)" },
  { value: "Australia/Sydney", label: "Australia/Sydney (AEST/AEDT)" },
  { value: "Australia/Melbourne", label: "Australia/Melbourne (AEST/AEDT)" },
  { value: "Pacific/Auckland", label: "Pacific/Auckland (NZST/NZDT)" },
];

export function isValidIanaTimeZone(tz?: string | null): tz is string {
  if (!tz || typeof tz !== "string" || !tz.trim()) return false;
  const trimmed = tz.trim();
  if (/^[+-]\d{1,2}(?::?\d{2})?$/.test(trimmed)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export function resolveDeviceTimeZone(): string {
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidIanaTimeZone(resolved)) return resolved;
  } catch {
    // ignore in restricted environments
  }
  return "UTC";
}

export function resolveEffectiveTimeZone(
  preferred?: string | null,
  tenantDefault?: string | null
): string {
  if (isValidIanaTimeZone(preferred)) return preferred.trim();
  if (isValidIanaTimeZone(tenantDefault)) return tenantDefault.trim();
  return resolveDeviceTimeZone();
}

export function getSelectableTimeZones(
  ...extras: Array<string | null | undefined>
): Array<{ value: string; label: string }> {
  const seen = new Set<string>();
  const list: Array<{ value: string; label: string }> = [];
  for (const extra of extras) {
    if (isValidIanaTimeZone(extra)) {
      const clean = extra.trim();
      if (!seen.has(clean) && !CURATED_IANA_TIMEZONES.some((z) => z.value === clean)) {
        seen.add(clean);
        list.push({ value: clean, label: `${clean} (Active)` });
      }
    }
  }
  for (const z of CURATED_IANA_TIMEZONES) {
    if (!seen.has(z.value)) {
      seen.add(z.value);
      list.push(z);
    }
  }
  return list;
}

export function getDateKeyInTimeZone(
  value: string | Date,
  timeZone?: string | null,
  allDay?: boolean | null
): string {
  const raw = typeof value === "string" ? value.trim() : "";
  // Preserve pure YYYY-MM-DD strings and UTC-midnight @db.Date records for all-day items
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }
  if (allDay && /^\d{4}-\d{2}-\d{2}[T\s]00:00:00(?:\.0+)?(?:Z|\+00:00)?$/i.test(raw)) {
    return raw.slice(0, 10);
  }
  const d = value instanceof Date ? value : new Date(raw || value);
  if (isNaN(d.getTime())) {
    return raw.slice(0, 10);
  }
  const effectiveTz = allDay ? "UTC" : resolveEffectiveTimeZone(timeZone);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: effectiveTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(d);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // fallback below
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function getTimeHmInTimeZone(
  value: string | Date,
  timeZone?: string | null
): string {
  const raw = typeof value === "string" ? value.trim() : "";
  const localMatch = raw.match(/^\d{4}-\d{2}-\d{2}[T\s](\d{2}):(\d{2})/);
  if (localMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    return `${localMatch[1]}:${localMatch[2]}`;
  }
  const d = value instanceof Date ? value : new Date(raw || value);
  if (isNaN(d.getTime())) return "10:00";
  const effectiveTz = resolveEffectiveTimeZone(timeZone);
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: effectiveTz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const h = parts.find((p) => p.type === "hour")?.value;
    const m = parts.find((p) => p.type === "minute")?.value;
    if (h && m) {
      return `${h === "24" ? "00" : h}:${m}`;
    }
  } catch {
    // fallback below
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseTimeMinutesInTimeZone(
  value: string | Date,
  timeZone?: string | null
): number {
  const hm = getTimeHmInTimeZone(value, timeZone);
  const [hStr, mStr] = hm.split(":");
  const h = Number.parseInt(hStr || "0", 10);
  const m = Number.parseInt(mStr || "0", 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return "12 AM";
  if (h < 12) return `${h} AM`;
  if (h === 12) return "12 PM";
  return `${h - 12} PM`;
}

export function getEventDaySlotMetrics(
  event: {
    startDate: string;
    endDate?: string | null;
    allDay?: boolean | null;
    timezone?: string | null;
  },
  dayStr: string,
  viewerTimeZone?: string | null
): {
  isAllDayOrMultiDayHeader: boolean;
  startMinutes: number;
  endMinutes: number;
} {
  const tz = resolveEffectiveTimeZone(viewerTimeZone, event.timezone);
  const startKey = getDateKeyInTimeZone(event.startDate, tz, event.allDay);
  const endKey = event.endDate ? getDateKeyInTimeZone(event.endDate, tz, event.allDay) : startKey;

  if (event.allDay) {
    return { isAllDayOrMultiDayHeader: true, startMinutes: 0, endMinutes: 1440 };
  }

  let startMinutes = 0;
  if (dayStr === startKey) {
    startMinutes = parseTimeMinutesInTimeZone(event.startDate, tz);
  }

  let endMinutes = 1440;
  if (!event.endDate) {
    endMinutes = Math.min(1440, startMinutes + 60);
  } else if (dayStr === endKey) {
    const rawEnd = parseTimeMinutesInTimeZone(event.endDate, tz);
    endMinutes = rawEnd > startMinutes ? rawEnd : Math.min(1440, startMinutes + 30);
  }

  const isMultiDayTimed = Boolean(event.endDate && endKey > startKey);
  return {
    isAllDayOrMultiDayHeader: isMultiDayTimed && endMinutes - startMinutes >= 1410,
    startMinutes,
    endMinutes: Math.max(startMinutes + 30, Math.min(1440, endMinutes)),
  };
}

export function isEventOnDayInTimeZone(
  event: {
    startDate: string;
    endDate?: string | null;
    allDay?: boolean | null;
    timezone?: string | null;
  },
  dayStr: string,
  viewerTimeZone?: string | null
): boolean {
  const tz = resolveEffectiveTimeZone(viewerTimeZone, event.timezone);
  const startKey = getDateKeyInTimeZone(event.startDate, tz, event.allDay);
  if (!event.endDate) {
    return startKey === dayStr;
  }
  const endKey = getDateKeyInTimeZone(event.endDate, tz, event.allDay);
  if (!endKey || endKey < startKey) {
    return startKey === dayStr;
  }
  return dayStr >= startKey && dayStr <= endKey;
}

export function formatTimeInTimeZone(
  value: string | Date,
  timeZone?: string | null
): string {
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: resolveEffectiveTimeZone(timeZone),
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(d);
  } catch {
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
  }
}

export function formatTimeHm12h(hhmm?: string | null): string {
  const raw = String(hhmm || "").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return raw;
  const h24 = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (Number.isNaN(h24) || Number.isNaN(m) || h24 < 0 || h24 > 23 || m < 0 || m > 59) {
    return raw;
  }
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

export function formatDateLongInTimeZone(
  value: string | Date,
  timeZone?: string | null
): string {
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: resolveEffectiveTimeZone(timeZone),
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(d);
  } catch {
    return d.toDateString();
  }
}

export function buildRRuleString(
  freq: string,
  endType: string,
  untilDate?: string,
  count?: number,
  weekdays?: string[],
  interval = 1
): string | null {
  if (!freq || freq === "none") return null;
  const parts = [`FREQ=${freq}`];
  const safeInterval = Math.max(1, Math.min(365, Math.floor(Number(interval) || 1)));
  if (safeInterval > 1) {
    parts.push(`INTERVAL=${safeInterval}`);
  }
  if (freq === "WEEKLY" && weekdays && weekdays.length > 0) {
    parts.push(`BYDAY=${weekdays.join(",")}`);
  }
  if (endType === "until" && untilDate) {
    const trimmed = untilDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      parts.push(`UNTIL=${trimmed.replace(/-/g, "")}T235959Z`);
    } else {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) {
        const pad = (n: number) => String(n).padStart(2, "0");
        parts.push(`UNTIL=${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T235959Z`);
      }
    }
  } else if (endType === "count" && count && count > 0) {
    parts.push(`COUNT=${Math.min(500, Math.floor(count))}`);
  }
  return parts.join(";");
}

export function parseRRuleInterval(rrule?: string | null): number {
  if (!rrule || typeof rrule !== "string") return 1;
  const match = rrule.toUpperCase().match(/(?:^|;)INTERVAL=(\d+)/);
  if (!match) return 1;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(365, parsed);
}

export function parseRRuleToFormState(rrule?: string | null): ParsedRRuleFormState {
  const fallback: ParsedRRuleFormState = {
    recurrenceFreq: "none",
    recurrenceEndType: "never",
    recurrenceUntil: "",
    recurrenceCount: 10,
    recurrenceWeekdays: [],
  };
  if (!rrule || typeof rrule !== "string" || !rrule.trim()) return fallback;

  const clean = rrule.replace(/^RRULE:/i, "").trim();
  const pairs = clean.split(";").reduce<Record<string, string>>((acc, segment) => {
    const [k, v] = segment.split("=");
    if (k && v) acc[k.trim().toUpperCase()] = v.trim().toUpperCase();
    return acc;
  }, {});

  const freq = pairs.FREQ;
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY" && freq !== "YEARLY") {
    return fallback;
  }

  let recurrenceEndType: "never" | "until" | "count" = "never";
  let recurrenceUntil = "";
  let recurrenceCount = 10;

  if (pairs.UNTIL) {
    recurrenceEndType = "until";
    const m = pairs.UNTIL.match(/^(\d{4})(\d{2})(\d{2})/);
    if (m) {
      recurrenceUntil = `${m[1]}-${m[2]}-${m[3]}`;
    } else if (/^\d{4}-\d{2}-\d{2}/.test(pairs.UNTIL)) {
      recurrenceUntil = pairs.UNTIL.slice(0, 10);
    }
  } else if (pairs.COUNT) {
    const parsedCount = Number.parseInt(pairs.COUNT, 10);
    if (Number.isFinite(parsedCount) && parsedCount > 0) {
      recurrenceEndType = "count";
      recurrenceCount = parsedCount;
    }
  }

  const recurrenceWeekdays = pairs.BYDAY
    ? pairs.BYDAY.split(",").map((d) => d.trim()).filter(Boolean)
    : [];

  return {
    recurrenceFreq: freq,
    recurrenceEndType,
    recurrenceUntil,
    recurrenceCount,
    recurrenceWeekdays,
  };
}

export function unwrapSharesResponse<T = CalendarShareSummary>(res: unknown): T[] {
  if (!res || typeof res !== "object") {
    return Array.isArray(res) ? (res as T[]) : [];
  }
  const obj = res as {
    shares?: unknown;
    data?: unknown;
  };
  if (obj.data && typeof obj.data === "object" && !Array.isArray(obj.data)) {
    const inner = obj.data as { shares?: unknown };
    if (Array.isArray(inner.shares)) return inner.shares as T[];
  }
  if (Array.isArray(obj.shares)) return obj.shares as T[];
  if (Array.isArray(obj.data)) return obj.data as T[];
  return [];
}

const ELEVATED_CALENDAR_ROLES = new Set([
  "admin",
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "owner",
  "hr",
  "hr_admin",
  "hr_manager",
]);

const CONFLICT_OVERRIDE_ROLES = new Set([
  "admin",
  "super_admin",
  "tenant_admin",
  "workspace_admin",
  "owner",
  "hr",
  "hr_admin",
  "hr_manager",
  "manager",
]);

export interface RolePermHolder {
  role?: string | null;
  roles?: unknown;
  permissions?: unknown;
  deniedPermissions?: unknown;
  data?: {
    role?: string | null;
    roles?: unknown;
    permissions?: unknown;
    deniedPermissions?: unknown;
  } | null;
}

function collectRoleAndPermCandidates(
  user?: RolePermHolder | object | null,
  profile?: RolePermHolder | object | null
) {
  const u = (user && typeof user === "object" ? user : null) as RolePermHolder | null;
  const pr = (profile && typeof profile === "object" ? profile : null) as RolePermHolder | null;
  const roleCandidates: string[] = [];
  if (u?.role) roleCandidates.push(String(u.role).toLowerCase());
  if (u?.data?.role) roleCandidates.push(String(u.data.role).toLowerCase());
  if (pr?.role) roleCandidates.push(String(pr.role).toLowerCase());
  if (pr?.data?.role) roleCandidates.push(String(pr.data.role).toLowerCase());
  for (const list of [u?.roles, u?.data?.roles, pr?.roles, pr?.data?.roles]) {
    if (Array.isArray(list)) {
      for (const r of list) roleCandidates.push(String(r).toLowerCase());
    }
  }
  const perms = [
    ...(Array.isArray(u?.permissions) ? u.permissions : []),
    ...(Array.isArray(u?.data?.permissions) ? u.data.permissions : []),
    ...(Array.isArray(pr?.permissions) ? pr.permissions : []),
    ...(Array.isArray(pr?.data?.permissions) ? pr.data.permissions : []),
  ];
  const deniedPerms = [
    ...(Array.isArray(u?.deniedPermissions) ? u.deniedPermissions : []),
    ...(Array.isArray(u?.data?.deniedPermissions) ? u.data.deniedPermissions : []),
    ...(Array.isArray(pr?.deniedPermissions) ? pr.deniedPermissions : []),
    ...(Array.isArray(pr?.data?.deniedPermissions) ? pr.data.deniedPermissions : []),
  ].map((d) => String(d).toLowerCase());
  return { roleCandidates, perms, deniedPerms };
}

export function isExplicitPermissionDenied(
  permissionCode: string,
  user?: RolePermHolder | object | null,
  profile?: RolePermHolder | object | null
): boolean {
  const target = permissionCode.toLowerCase();
  const { perms, deniedPerms } = collectRoleAndPermCandidates(user, profile);
  if (
    deniedPerms.some(
      (code) => code === target || code === "hrm.events.*" || code === "hrm.calendar.*" || code === "*"
    )
  ) {
    return true;
  }
  for (const p of perms) {
    if (p && typeof p === "object") {
      const rec = p as { code?: unknown; effect?: unknown; allowed?: unknown };
      const code = typeof rec.code === "string" ? rec.code.toLowerCase() : "";
      if (
        (code === target || code === "hrm.events.*" || code === "hrm.calendar.*") &&
        (String(rec.effect || "").toUpperCase() === "DENY" || rec.allowed === false)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function hasElevatedCalendarAccess(
  user?: RolePermHolder | object | null,
  profile?: RolePermHolder | object | null
): boolean {
  if (isExplicitPermissionDenied("hrm.events.view", user, profile)) {
    return false;
  }
  const { roleCandidates, perms } = collectRoleAndPermCandidates(user, profile);
  if (roleCandidates.some((r) => ELEVATED_CALENDAR_ROLES.has(r))) {
    return true;
  }
  for (const p of perms) {
    if (typeof p === "string") {
      const code = p.toLowerCase();
      if (code === "hr.*" || code === "hrm.events.view" || code === "hrm.events.manage" || code === "*") {
        return true;
      }
    } else if (p && typeof p === "object") {
      const rec = p as { code?: unknown; effect?: unknown; allowed?: unknown };
      const code = typeof rec.code === "string" ? rec.code.toLowerCase() : "";
      if (
        (code === "hr.*" || code === "hrm.events.view" || code === "hrm.events.manage" || code === "*") &&
        String(rec.effect || "").toUpperCase() !== "DENY" &&
        rec.allowed !== false
      ) {
        return true;
      }
    }
  }
  return false;
}

export function canOverrideSchedulingConflicts(
  user?: RolePermHolder | object | null,
  profile?: RolePermHolder | object | null
): boolean {
  if (isExplicitPermissionDenied("hrm.events.manage", user, profile)) {
    return false;
  }
  const { roleCandidates, perms } = collectRoleAndPermCandidates(user, profile);
  if (roleCandidates.some((r) => CONFLICT_OVERRIDE_ROLES.has(r))) {
    return true;
  }
  for (const p of perms) {
    if (typeof p === "string") {
      const code = p.toLowerCase();
      if (
        code === "hr.*" ||
        code === "*" ||
        code === "hrm.events.manage" ||
        code === "hrm.events.manage_all" ||
        code === "hrm.calendar.manage"
      ) {
        return true;
      }
    } else if (p && typeof p === "object") {
      const rec = p as { code?: unknown; effect?: unknown; allowed?: unknown };
      const code = typeof rec.code === "string" ? rec.code.toLowerCase() : "";
      if (
        (code === "hr.*" ||
          code === "*" ||
          code === "hrm.events.manage" ||
          code === "hrm.events.manage_all" ||
          code === "hrm.calendar.manage") &&
        String(rec.effect || "").toUpperCase() !== "DENY" &&
        rec.allowed !== false
      ) {
        return true;
      }
    }
  }
  return false;
}

export function isCompositeReadOnlyEvent(evt?: {
  sourceDomain?: string | null;
} | null): boolean {
  if (!evt?.sourceDomain) return false;
  return evt.sourceDomain !== "calendar";
}

export interface CalendarEventFormValidationInput {
  title: string;
  date: string;
  endDate: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  timezone: string;
  minDateYmd?: string;
  recurrenceFreq: string;
  recurrenceEndType: string;
  recurrenceUntil: string;
  recurrenceCount: number;
  reminders: Array<{
    customScheduledAt?: string | null;
    minutesBefore?: number;
  }>;
}

export type CalendarEventFieldErrors = Partial<
  Record<
    "title" | "date" | "endDate" | "time" | "timezone" | "recurrence" | "reminders",
    string
  >
>;

export function validateCalendarEventDraft(
  input: CalendarEventFormValidationInput
): CalendarEventFieldErrors {
  const errors: CalendarEventFieldErrors = {};
  if (!input.title || !input.title.trim()) {
    errors.title = "Event title is required.";
  } else if (input.title.trim().length > 200) {
    errors.title = "Event title cannot exceed 200 characters.";
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || "")) {
    errors.date = "Please choose a valid start date.";
  } else if (input.minDateYmd && input.date < input.minDateYmd) {
    errors.date = `Start date cannot be earlier than ${input.minDateYmd}.`;
  }

  const effectiveEndDate = input.endDate || input.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveEndDate)) {
    errors.endDate = "Please choose a valid end date.";
  } else if (effectiveEndDate < input.date) {
    errors.endDate = "End date must be on or after the start date.";
  }

  if (!input.allDay) {
    const startIso = `${input.date}T${input.startTime || "10:00"}:00`;
    const endIso = `${effectiveEndDate}T${input.endTime || "11:00"}:00`;
    const s = new Date(startIso).getTime();
    const e = new Date(endIso).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) {
      errors.time = "End date and time must be later than start date and time.";
    }
  }

  if (!isValidIanaTimeZone(input.timezone)) {
    errors.timezone = "Select a valid IANA timezone identifier.";
  }

  if (input.recurrenceFreq && input.recurrenceFreq !== "none") {
    if (input.recurrenceEndType === "until") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.recurrenceUntil || "")) {
        errors.recurrence = "Select a valid recurrence end date.";
      } else if (input.recurrenceUntil < input.date) {
        errors.recurrence = "Recurrence end date must be on or after the event start date.";
      }
    } else if (
      input.recurrenceEndType === "count" &&
      (!Number.isFinite(input.recurrenceCount) || input.recurrenceCount < 1 || input.recurrenceCount > 500)
    ) {
      errors.recurrence = "Occurrence count must be between 1 and 500.";
    }
  }

  const startMs = new Date(`${input.date}T${input.allDay ? "00:00" : input.startTime || "10:00"}:00`).getTime();
  for (const rem of input.reminders || []) {
    if (rem.customScheduledAt) {
      const customMs = new Date(rem.customScheduledAt).getTime();
      if (Number.isNaN(customMs)) {
        errors.reminders = "Custom reminder date and time is invalid.";
        break;
      }
      if (customMs < Date.now() - 60000) {
        errors.reminders = "Custom reminder cannot be scheduled in the past.";
        break;
      }
      if (!Number.isNaN(startMs) && customMs > startMs) {
        errors.reminders = "Custom reminder cannot be scheduled after the event start time.";
        break;
      }
    }
  }

  return errors;
}

export interface ReminderDeliveryDisplay {
  overallLabel: string;
  overallTone: "success" | "warning" | "error" | "muted";
  emailStatus?: string;
  inAppStatus?: string;
}

export function formatReminderDeliveryDisplay(rem: {
  status?: string | null;
  channel?: string | null;
  dispatchedAt?: string | null;
  lastError?: string | null;
  channelStatus?: Record<string, unknown> | null;
}): ReminderDeliveryDisplay {
  const status = String(rem.status || "pending").toLowerCase();
  const cs = rem.channelStatus && typeof rem.channelStatus === "object" ? rem.channelStatus : null;
  const emailStatus = typeof cs?.email === "string" ? cs.email : undefined;
  const inAppStatus = typeof cs?.in_app === "string" ? cs.in_app : undefined;

  if (status === "dispatched" && Boolean(rem.dispatchedAt)) {
    return { overallLabel: "Delivered", overallTone: "success", emailStatus, inAppStatus };
  }
  if (status === "retryable_failure") {
    return { overallLabel: "Retrying", overallTone: "warning", emailStatus, inAppStatus };
  }
  if (status === "failed") {
    return { overallLabel: "Delivery failed", overallTone: "error", emailStatus, inAppStatus };
  }
  if (status === "processing") {
    return { overallLabel: "Delivering", overallTone: "muted", emailStatus, inAppStatus };
  }
  return { overallLabel: "Scheduled", overallTone: "muted", emailStatus, inAppStatus };
}

export interface YearMonthCellSummary {
  monthIndex: number; // 0..11
  days: Array<{
    dateKey: string;
    dayNumber: number;
    inMonth: boolean;
    eventCount: number;
  }>;
}

export function buildYearMonthGrid(
  year: number,
  events: Array<{
    startDate: string;
    endDate?: string | null;
    allDay?: boolean | null;
    timezone?: string | null;
  }>,
  timeZone?: string | null
): YearMonthCellSummary[] {
  const months: YearMonthCellSummary[] = [];
  const pad = (n: number) => String(n).padStart(2, "0");

  for (let m = 0; m < 12; m++) {
    const first = new Date(year, m, 1);
    const startWeekday = first.getDay();
    const daysInCurrent = new Date(year, m + 1, 0).getDate();
    const days: YearMonthCellSummary["days"] = [];

    for (let i = 0; i < startWeekday; i++) {
      days.push({ dateKey: `pad-${m}-pre-${i}`, dayNumber: 0, inMonth: false, eventCount: 0 });
    }
    for (let d = 1; d <= daysInCurrent; d++) {
      const dateKey = `${year}-${pad(m + 1)}-${pad(d)}`;
      let count = 0;
      for (const ev of events) {
        if (isEventOnDayInTimeZone(ev, dateKey, timeZone)) count++;
      }
      days.push({ dateKey, dayNumber: d, inMonth: true, eventCount: count });
    }
    months.push({ monthIndex: m, days });
  }
  return months;
}

export interface PublicBookingFormInput {
  dateYmd: string;
  startTime: string;
  inviteeName: string;
  inviteeEmail: string;
}

export function validatePublicBookingForm(
  input: PublicBookingFormInput
): Partial<Record<keyof PublicBookingFormInput, string>> {
  const errors: Partial<Record<keyof PublicBookingFormInput, string>> = {};
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateYmd || "")) {
    errors.dateYmd = "Select a valid date.";
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.startTime || "")) {
    errors.startTime = "Select an available time slot.";
  }
  if (!input.inviteeName || input.inviteeName.trim().length < 2) {
    errors.inviteeName = "Please enter your full name.";
  }
  if (!input.inviteeEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.inviteeEmail.trim())) {
    errors.inviteeEmail = "Please enter a valid email address.";
  }
  return errors;
}

export interface CalendarAttendeeConflict {
  attendeeId?: string;
  attendeeName?: string;
  reason?: string;
  conflictingEventTitle?: string;
  conflictingEventTime?: string;
  startDate?: string;
  endDate?: string;
}

export interface CalendarRoomConflict {
  roomId?: string;
  roomName?: string;
  reason?: string;
  conflictingEventTitle?: string;
  conflictingTitle?: string;
  conflictingEventTime?: string;
  startDate?: string;
  endDate?: string;
}

export interface CalendarConflictInfo {
  hasConflict?: boolean;
  attendeeConflicts?: CalendarAttendeeConflict[];
  roomConflicts?: CalendarRoomConflict[];
  roomConflict?: CalendarRoomConflict | null;
}

export interface CalendarErrorLike {
  message?: string;
  status?: number;
  code?: string;
  conflicts?: CalendarConflictInfo;
  data?: { conflicts?: CalendarConflictInfo; code?: string };
  response?: {
    status?: number;
    data?: { conflicts?: CalendarConflictInfo; code?: string; error?: string };
  };
}

export function normalizeConflictPayload(
  err: CalendarErrorLike | CalendarConflictInfo | Record<string, unknown> | null | undefined
): CalendarConflictInfo | null {
  if (!err || typeof err !== "object") return null;
  const raw =
    (err as CalendarErrorLike).response?.data?.conflicts ||
    (err as CalendarErrorLike).data?.conflicts ||
    (err as CalendarErrorLike).conflicts ||
    (err as CalendarConflictInfo);
  if (!raw || typeof raw !== "object") return null;

  const attendeeConflicts = Array.isArray(raw.attendeeConflicts) ? raw.attendeeConflicts : [];
  const roomConflicts = Array.isArray(raw.roomConflicts)
    ? raw.roomConflicts
    : raw.roomConflict
      ? [raw.roomConflict]
      : [];

  if (attendeeConflicts.length === 0 && roomConflicts.length === 0) {
    return null;
  }
  return {
    hasConflict: true,
    attendeeConflicts,
    roomConflicts,
  };
}

/**
 * Convert a wall-clock YYYY-MM-DD and HH:mm pair in an IANA timezone into a canonical UTC ISO string.
 */
export function zonedWallClockToIso(
  ymd: string,
  hhmm = "00:00",
  timeZone?: string | null
): string {
  const effectiveTz = resolveEffectiveTimeZone(timeZone, "UTC");
  const dateParts = String(ymd || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateParts) {
    const parsed = new Date(`${ymd}T${hhmm || "00:00"}:00`);
    return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
  }
  const timeParts = String(hhmm || "00:00").trim().match(/^(\d{1,2}):(\d{2})/);
  const year = Number(dateParts[1]);
  const month = Number(dateParts[2]);
  const day = Number(dateParts[3]);
  const hour = Math.max(0, Math.min(23, Number(timeParts?.[1] ?? 0)));
  const minute = Math.max(0, Math.min(59, Number(timeParts?.[2] ?? 0)));

  const targetAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const measureOffset = (utcMs: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: effectiveTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(new Date(utcMs));
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    const hVal = Number(map.hour || 0) % 24;
    const renderedAsUtc = Date.UTC(
      Number(map.year || year),
      Number(map.month || month) - 1,
      Number(map.day || day),
      hVal,
      Number(map.minute || 0),
      Number(map.second || 0),
      0
    );
    return renderedAsUtc - utcMs;
  };
  try {
    const offset1 = measureOffset(targetAsUtc);
    const pass1 = targetAsUtc - offset1;
    const offset2 = measureOffset(pass1);
    return new Date(targetAsUtc - offset2).toISOString();
  } catch {
    return new Date(targetAsUtc).toISOString();
  }
}
