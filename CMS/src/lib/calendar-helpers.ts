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

export function isValidIanaTimeZone(tz?: string | null): tz is string {
  if (!tz || typeof tz !== "string" || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz.trim() });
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
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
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
  "hr",
  "hr_admin",
  "hr_manager",
]);

interface RolePermHolder {
  role?: string | null;
  roles?: unknown;
  permissions?: unknown;
  data?: {
    role?: string | null;
    roles?: unknown;
    permissions?: unknown;
  } | null;
}

export function hasElevatedCalendarAccess(
  user?: RolePermHolder | object | null,
  profile?: RolePermHolder | object | null
): boolean {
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
  if (roleCandidates.some((r) => ELEVATED_CALENDAR_ROLES.has(r))) {
    return true;
  }

  const perms = [
    ...(Array.isArray(u?.permissions) ? u.permissions : []),
    ...(Array.isArray(u?.data?.permissions) ? u.data.permissions : []),
    ...(Array.isArray(pr?.permissions) ? pr.permissions : []),
    ...(Array.isArray(pr?.data?.permissions) ? pr.data.permissions : []),
  ];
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

export function isCompositeReadOnlyEvent(evt?: {
  sourceDomain?: string | null;
} | null): boolean {
  if (!evt?.sourceDomain) return false;
  return evt.sourceDomain !== "calendar";
}
