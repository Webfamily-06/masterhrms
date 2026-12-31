import type { ColorValue } from 'react-native';
import type { AppSymbolName } from '@/components/ui/app-symbol';
import type { CalendarEventRecord } from '@/services/hrms-api';
import type { ThemePalette } from '@/theme/tokens';

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export const RRULE_WEEKDAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;

export const REMINDER_PRESETS = [
  { minutes: 5, label: '5 min before' },
  { minutes: 15, label: '15 min before' },
  { minutes: 30, label: '30 min before' },
  { minutes: 60, label: '1 hour before' },
  { minutes: 120, label: '2 hours before' },
  { minutes: 1440, label: '1 day before' },
] as const;

export const VISIBILITY_OPTIONS = [
  { key: 'organization' as const, label: 'Organization', subtitle: 'All employees' },
  { key: 'team' as const, label: 'Team', subtitle: 'Department & shared' },
  { key: 'private' as const, label: 'Private', subtitle: 'Only me & invitees' },
];

export const RECURRENCE_OPTIONS = [
  { key: 'none' as const, label: 'No Repeat' },
  { key: 'DAILY' as const, label: 'Daily' },
  { key: 'WEEKLY' as const, label: 'Weekly' },
  { key: 'MONTHLY' as const, label: 'Monthly' },
  { key: 'YEARLY' as const, label: 'Yearly' },
];

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) {
    return null;
  }
  return d;
}

export function isValidIanaTimeZone(tz?: string | null): tz is string {
  if (!tz || typeof tz !== 'string' || !tz.trim()) return false;
  const trimmed = tz.trim();
  if (/^[+-]\d{1,2}(?::?\d{2})?$/.test(trimmed)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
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
  return 'UTC';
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
  const raw = typeof value === 'string' ? value.trim() : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  // Preserve @db.Date UTC-midnight calendar dates for all-day items across UTC-negative zones
  if (allDay && /^\d{4}-\d{2}-\d{2}[T\s]00:00:00(?:\.0+)?(?:Z|\+00:00)?$/i.test(raw)) {
    return raw.slice(0, 10);
  }
  const d = value instanceof Date ? value : new Date(raw || value);
  if (Number.isNaN(d.getTime())) {
    return toDateKey(new Date());
  }
  const effectiveTz = allDay ? 'UTC' : resolveEffectiveTimeZone(timeZone);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: effectiveTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // fallback to local calendar date
  }
  return allDay ? `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}` : toDateKey(d);
}

export function getEventDateKey(
  startDate: string,
  allDay?: boolean | null,
  timezone?: string | null
): string {
  return getDateKeyInTimeZone(startDate, timezone, allDay);
}

export function expandEventDateKeys(
  ev: Pick<CalendarEventRecord, 'startDate' | 'endDate' | 'allDay' | 'timezone'>,
  viewerTimeZone?: string | null
): string[] {
  const tz = resolveEffectiveTimeZone(viewerTimeZone, ev.timezone);
  const startKey = getDateKeyInTimeZone(ev.startDate, tz, ev.allDay);
  if (!ev.endDate) return [startKey];
  const endKey = getDateKeyInTimeZone(ev.endDate, tz, ev.allDay);
  if (!endKey || endKey <= startKey) return [startKey];
  const startD = parseDateKey(startKey);
  const endD = parseDateKey(endKey);
  if (!startD || !endD) return [startKey];
  const keys: string[] = [];
  const cursor = new Date(startD.getTime());
  // Bound multi-day span to 62 days in a single view pass
  for (let i = 0; i < 62 && cursor.getTime() <= endD.getTime(); i += 1) {
    keys.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys.length > 0 ? keys : [startKey];
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatShortDate(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDayGroupHeader(dateKey: string, todayKey: string): string {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return dateKey;
  if (dateKey === todayKey) {
    return `Today · ${parsed.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`;
  }
  return parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatTimeShort(iso?: string, timeZone?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (isValidIanaTimeZone(timeZone)) {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: timeZone.trim(),
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(d);
    } catch {
      // fall through to locale formatting
    }
  }
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export function formatTimeHm12h(hhmm?: string | null): string {
  if (!hhmm) return '';
  const trimmed = String(hhmm).trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return trimmed;
  const h24 = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  if (!Number.isFinite(h24) || !Number.isFinite(mins)) return trimmed;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatEventTimeRange(
  ev: CalendarEventRecord,
  viewerTimeZone?: string | null
): string {
  const effectiveTz = resolveEffectiveTimeZone(viewerTimeZone, ev.timezone);
  if (ev.allDay) {
    const sKey = getDateKeyInTimeZone(ev.startDate, effectiveTz, true);
    const eKey = ev.endDate ? getDateKeyInTimeZone(ev.endDate, effectiveTz, true) : sKey;
    if (eKey > sKey) return `All Day · ${sKey} → ${eKey}`;
    return 'All Day';
  }
  const start = formatTimeShort(ev.startDate, effectiveTz);
  const end = ev.endDate ? formatTimeShort(ev.endDate, effectiveTz) : '';
  const sKey = getDateKeyInTimeZone(ev.startDate, effectiveTz, false);
  const eKey = ev.endDate ? getDateKeyInTimeZone(ev.endDate, effectiveTz, false) : sKey;
  if (start && end && (eKey > sKey || start !== end)) {
    return eKey > sKey ? `${start} → ${eKey.slice(5)} ${end}` : `${start} – ${end}`;
  }
  return start || 'Scheduled';
}

export function cleanCalendarText(text?: string | null): string {
  if (!text) return '';
  return text.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}]/gu, '').trim();
}

export interface MonthGridCell {
  date: Date;
  key: string;
  dayNum: number;
  inCurrentMonth: boolean;
}

export function buildMonthGrid(year: number, monthIndex: number): MonthGridCell[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const lastOfMonth = new Date(year, monthIndex + 1, 0);
  const startDayOfWeek = firstOfMonth.getDay();
  const gridStart = new Date(year, monthIndex, 1 - startDayOfWeek);
  const totalDays = startDayOfWeek + lastOfMonth.getDate();
  const cellCount = totalDays <= 35 ? 35 : 42;

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < cellCount; i += 1) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    cells.push({
      date: d,
      key: toDateKey(d),
      dayNum: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex && d.getFullYear() === year,
    });
  }
  return cells;
}

export function buildRRuleString(
  freq: string,
  endType: string,
  untilDate?: string,
  count?: number,
  weekdays?: string[],
  interval = 1
): string | undefined {
  if (!freq || freq === 'none') return undefined;
  const parts = [`FREQ=${freq}`];
  const safeInterval = Math.max(1, Math.min(365, Math.floor(Number(interval) || 1)));
  if (safeInterval > 1) {
    parts.push(`INTERVAL=${safeInterval}`);
  }
  if (freq === 'WEEKLY' && weekdays && weekdays.length > 0) {
    parts.push(`BYDAY=${weekdays.join(',')}`);
  }
  if (endType === 'until' && untilDate) {
    const trimmed = untilDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      parts.push(`UNTIL=${trimmed.replace(/-/g, '')}T235959Z`);
    } else {
      const parsed = parseDateKey(trimmed);
      if (parsed) {
        parts.push(`UNTIL=${parsed.getFullYear()}${pad2(parsed.getMonth() + 1)}${pad2(parsed.getDate())}T235959Z`);
      }
    }
  } else if (endType === 'count' && count && count > 0) {
    parts.push(`COUNT=${Math.min(500, Math.floor(count))}`);
  }
  return parts.join(';');
}

export function normalizeCategoryBucket(rawCategory?: string, sourceDomain?: string): string {
  const cat = String(rawCategory || '').toLowerCase().trim();
  const src = String(sourceDomain || '').toLowerCase().trim();
  if (cat === 'meeting' || cat === 'meetings' || src === 'meeting') return 'Meetings';
  if (cat === 'training' || src === 'training') return 'Training';
  if (cat === 'leave' || cat.includes('leave') || src === 'leave') return 'Leave';
  if (cat === 'holiday' || cat === 'holidays' || src === 'holiday') return 'Holidays';
  if (cat === 'birthday' || cat === 'birthdays' || src === 'birthday') return 'Birthdays';
  if (cat === 'anniversary' || cat.includes('anniversary') || src === 'anniversary') return 'Anniversaries';
  if (cat === 'interview' || cat.includes('interview') || src === 'interview') return 'Interviews';
  if (cat === 'onboarding' || src === 'onboarding') return 'Onboarding';
  if (cat === 'todo' || cat.includes('task') || src === 'todo') return 'Tasks';
  if (cat === 'organization' || cat === 'company' || cat === 'event' || cat === 'general') return 'Events';
  return rawCategory?.trim() || 'Events';
}

export interface CategoryVisualMeta {
  label: string;
  color: ColorValue;
  bgSoft: ColorValue;
  icon: AppSymbolName;
}

export function getCategoryMeta(rawCategory: string | undefined, theme: ThemePalette, sourceDomain?: string): CategoryVisualMeta {
  const bucket = normalizeCategoryBucket(rawCategory, sourceDomain);
  switch (bucket) {
    case 'Meetings':
      return { label: 'Meeting', color: theme.accentInfo, bgSoft: theme.bgInfoSoft, icon: 'video' };
    case 'Training':
      return { label: 'Training', color: theme.accentViolet, bgSoft: theme.bgVioletSoft, icon: 'book' };
    case 'Leave':
      return { label: 'Leave', color: theme.warning, bgSoft: theme.bgWarningSoft, icon: 'beach' };
    case 'Holidays':
      return { label: 'Holiday', color: theme.success, bgSoft: theme.bgSuccessSoft, icon: 'flag' };
    case 'Birthdays':
      return { label: 'Birthday', color: theme.danger, bgSoft: theme.bgDangerSoft, icon: 'gift' };
    case 'Anniversaries':
      return { label: 'Anniversary', color: theme.success, bgSoft: theme.bgSuccessSoft, icon: 'star' };
    case 'Interviews':
      return { label: 'Interview', color: theme.accentInfo, bgSoft: theme.bgInfoSoft, icon: 'person.2' };
    case 'Onboarding':
      return { label: 'Onboarding', color: theme.accentViolet, bgSoft: theme.bgVioletSoft, icon: 'person.badge.plus' };
    case 'Tasks':
      return { label: 'Task', color: theme.accentInfo, bgSoft: theme.bgInfoSoft, icon: 'checkmark.circle' };
    case 'Events':
      return { label: 'Event', color: theme.brandPrimary, bgSoft: theme.bgBrandSoft, icon: 'calendar' };
    default:
      return {
        label: rawCategory?.trim() || 'Event',
        color: theme.brandPrimary,
        bgSoft: theme.bgBrandSoft,
        icon: 'calendar',
      };
  }
}

export interface ParsedRRuleState {
  recurrenceFreq: 'none' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  recurrenceEndType: 'never' | 'count';
  recurrenceCount: string;
  recurrenceWeekdays: string[];
}

export function parseRRuleToFormState(rrule?: string | null): ParsedRRuleState {
  const fallback: ParsedRRuleState = {
    recurrenceFreq: 'none',
    recurrenceEndType: 'never',
    recurrenceCount: '10',
    recurrenceWeekdays: [],
  };
  if (!rrule || typeof rrule !== 'string' || !rrule.trim()) return fallback;
  const clean = rrule.replace(/^RRULE:/i, '').trim();
  const pairs = clean.split(';').reduce<Record<string, string>>((acc, seg) => {
    const [k, v] = seg.split('=');
    if (k && v) acc[k.trim().toUpperCase()] = v.trim().toUpperCase();
    return acc;
  }, {});
  const freq = pairs.FREQ;
  if (freq !== 'DAILY' && freq !== 'WEEKLY' && freq !== 'MONTHLY' && freq !== 'YEARLY') {
    return fallback;
  }
  const parsedCount = pairs.COUNT ? Number.parseInt(pairs.COUNT, 10) : NaN;
  const recurrenceEndType: 'never' | 'count' =
    Number.isFinite(parsedCount) && parsedCount > 0 ? 'count' : 'never';
  const recurrenceCount =
    Number.isFinite(parsedCount) && parsedCount > 0 ? String(parsedCount) : '10';
  const recurrenceWeekdays = pairs.BYDAY
    ? pairs.BYDAY.split(',').map((d) => d.trim()).filter(Boolean)
    : [];
  return {
    recurrenceFreq: freq,
    recurrenceEndType,
    recurrenceCount,
    recurrenceWeekdays,
  };
}

export interface ConflictSummary {
  title?: string;
  startDate?: string;
  reason?: string;
}

export function normalizeCalendarConflicts(data: unknown): ConflictSummary[] {
  if (!data || typeof data !== 'object') return [];
  const obj = data as {
    conflicts?: unknown;
    error?: unknown;
  };
  const rawConflicts = obj.conflicts;
  if (Array.isArray(rawConflicts)) {
    return rawConflicts.map((item) => {
      const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      return {
        title: typeof rec.title === 'string' ? rec.title : 'Schedule conflict',
        startDate: typeof rec.startDate === 'string' ? rec.startDate : undefined,
        reason: typeof rec.reason === 'string' ? rec.reason : undefined,
      };
    });
  }
  if (rawConflicts && typeof rawConflicts === 'object') {
    const structured = rawConflicts as {
      attendeeConflicts?: Record<string, unknown>[];
      roomConflicts?: Record<string, unknown>[];
    };
    const results: ConflictSummary[] = [];
    if (Array.isArray(structured.attendeeConflicts)) {
      for (const c of structured.attendeeConflicts) {
        const who = String(c.attendeeName || c.conflictingEventTitle || c.attendeeId || 'Attendee conflict');
        const reasonParts = [
          typeof c.reason === 'string' ? c.reason : 'Overlapping commitment',
          typeof c.conflictingEventTime === 'string' ? c.conflictingEventTime : '',
        ].filter(Boolean);
        results.push({ title: who, reason: reasonParts.join(' · ') });
      }
    }
    if (Array.isArray(structured.roomConflicts)) {
      for (const c of structured.roomConflicts) {
        const room = String(c.roomName || c.conflictingEventTitle || 'Meeting Room Conflict');
        const reasonParts = [
          typeof c.reason === 'string' ? c.reason : 'Room double-booked',
          typeof c.conflictingEventTime === 'string' ? c.conflictingEventTime : '',
        ].filter(Boolean);
        results.push({ title: room, reason: reasonParts.join(' · ') });
      }
    }
    if (results.length > 0) return results;
  }
  if (typeof obj.error === 'string' && obj.error.trim()) {
    return [{ title: obj.error.trim() }];
  }
  return [{ title: 'Time or room conflict detected.' }];
}

export function preserveSecondaryReminders(
  enabled: boolean,
  minutesBefore: number,
  channel: 'email' | 'in_app' | 'both',
  existingReminders?: {
    id?: string;
    minutesBefore: number;
    channel: 'email' | 'in_app' | 'both';
    customScheduledAt?: string | null;
  }[] | null
) {
  if (!enabled) return [];
  const existing = Array.isArray(existingReminders) ? existingReminders : [];
  const primaryExisting = existing[0];
  const primary = {
    id: primaryExisting?.id || `rem-${Date.now()}`,
    minutesBefore,
    channel,
    customScheduledAt:
      primaryExisting && primaryExisting.minutesBefore === minutesBefore
        ? (primaryExisting.customScheduledAt ?? null)
        : null,
  };
  return [primary, ...existing.slice(1)];
}

export function resolveCalendarDeepLink(rawPath: string, canUseHrRoutes: boolean): string {
  let normalized = (rawPath || '').trim();
  if (/^(https?:\/\/[^/]+|masterhrms:\/\/)/i.test(normalized)) {
    normalized = normalized.replace(/^(https?:\/\/[^/]+|masterhrms:\/\/)/i, '');
    if (!normalized.startsWith('/')) {
      normalized = `/${normalized}`;
    }
  }
  const basePath = normalized.split('?')[0].replace(/\/+$/, '') || '/';
  const query = normalized.includes('?') ? normalized.slice(normalized.indexOf('?')) : '';

  if (
    basePath === '/calendar' ||
    basePath === '/apps/calendar' ||
    basePath === '/hr/calendar' ||
    basePath === '/me/calendar' ||
    basePath === '/tenant/calendar'
  ) {
    return `/apps/calendar${query}`;
  }
  const eventDetailMatch = basePath.match(/^\/(?:apps\/)?calendar\/events\/([^/]+)$/);
  if (eventDetailMatch) {
    const encodedId = encodeURIComponent(eventDetailMatch[1]);
    return `/apps/calendar?eventId=${encodedId}`;
  }
  if (basePath === '/me/meetings' || basePath === '/meetings') {
    return `/ess/meetings${query}`;
  }
  if (basePath === '/hr/meetings') {
    return `${canUseHrRoutes ? '/hr/meetings' : '/ess/meetings'}${query}`;
  }
  return normalized;
}

export function mergeCalendarEvents(
  primary: CalendarEventRecord[],
  composite: CalendarEventRecord[]
): CalendarEventRecord[] {
  const byId = new Map<string, CalendarEventRecord>();
  const seenSourceKeys = new Set<string>();
  const seenCalendarIds = new Set<string>();
  const seenMeetingLinks = new Set<string>();
  const seenMeetingSignatures = new Set<string>();

  const buildMeetingSig = (ev: CalendarEventRecord): string => {
    const cleanTitle = String(ev.title || '')
      .replace(/^\[?Meeting\]?\s*[:\-–]?\s*/i, '')
      .trim()
      .toLowerCase();
    const startMs = new Date(ev.startDate).getTime();
    if (!cleanTitle || Number.isNaN(startMs)) return '';
    return `${cleanTitle}::${Math.floor(startMs / 60_000)}`;
  };

  const trackMeetingRecord = (ev: CalendarEventRecord) => {
    const domain = String(ev.sourceDomain || 'calendar').toLowerCase();
    const cat = String(ev.category || '').toLowerCase();
    if (domain !== 'meetings' && domain !== 'meeting' && cat !== 'meetings' && cat !== 'meeting') {
      return;
    }
    const link = String(ev.meetingLink || '').trim().toLowerCase();
    if (link) seenMeetingLinks.add(link);
    const sig = buildMeetingSig(ev);
    if (sig) seenMeetingSignatures.add(sig);
  };

  for (const ev of primary) {
    if (!ev?.id || !ev?.startDate) continue;
    const domain = ev.sourceDomain || 'calendar';
    byId.set(ev.id, {
      ...ev,
      sourceDomain: domain,
    });
    if (domain === 'calendar') {
      seenCalendarIds.add(ev.id);
      if (ev.masterEventId) seenCalendarIds.add(ev.masterEventId);
      seenSourceKeys.add(`calendar:${ev.id}`);
    }
    if (ev.sourceId) seenSourceKeys.add(`${domain}:${ev.sourceId}`);
    trackMeetingRecord(ev);
  }

  for (const ev of composite) {
    if (!ev?.id || !ev?.startDate) continue;
    if (ev.sourceDomain === 'calendar') {
      // Backend /api/v1/hr/calendar/events prefixes calendar IDs as `event-<uuid>` with `sourceId: <uuid>`.
      const canonicalId = String(ev.sourceId || ev.id.replace(/^event-/, '')).trim();
      if (
        byId.has(ev.id) ||
        byId.has(canonicalId) ||
        seenCalendarIds.has(canonicalId) ||
        seenSourceKeys.has(`calendar:${canonicalId}`)
      ) {
        continue;
      }
      seenCalendarIds.add(canonicalId);
      seenSourceKeys.add(`calendar:${canonicalId}`);
      byId.set(canonicalId, {
        ...ev,
        id: canonicalId,
      });
      trackMeetingRecord(ev);
      continue;
    }
    const dom = String(ev.sourceDomain || '').toLowerCase();
    if (dom === 'meetings' || dom === 'meeting') {
      const link = String(ev.meetingLink || '').trim().toLowerCase();
      const sig = buildMeetingSig(ev);
      if ((link && seenMeetingLinks.has(link)) || (sig && seenMeetingSignatures.has(sig))) {
        continue;
      }
    }
    const sourceKey = ev.sourceDomain && ev.sourceId ? `${ev.sourceDomain}:${ev.sourceId}` : '';
    if (sourceKey && seenSourceKeys.has(sourceKey)) continue;
    if (!byId.has(ev.id)) {
      byId.set(ev.id, ev);
      if (sourceKey) seenSourceKeys.add(sourceKey);
      trackMeetingRecord(ev);
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime()
  );
}

// Lightweight in-memory selection store for passing full event record to native detail/edit formSheets
let selectedCalendarEventCache: CalendarEventRecord | null = null;

export function setSelectedCalendarEventCache(event: CalendarEventRecord | null) {
  selectedCalendarEventCache = event;
}

export function buildGoogleCalendarUrl(ev: CalendarEventRecord): string {
  const start = new Date(ev.startDate);
  const safeStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const rawEnd = ev.endDate ? new Date(ev.endDate) : null;
  const safeEnd =
    rawEnd && !Number.isNaN(rawEnd.getTime()) && rawEnd.getTime() >= safeStart.getTime()
      ? rawEnd
      : ev.allDay
        ? new Date(safeStart.getTime() + 86400000)
        : new Date(safeStart.getTime() + 3600000);

  const fmtUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const fmtDate = (isoOrDate: Date | string) => {
    const key = getDateKeyInTimeZone(isoOrDate, ev.timezone, Boolean(ev.allDay));
    return key.replace(/-/g, '');
  };

  let dates: string;
  if (ev.allDay) {
    const startKey = getDateKeyInTimeZone(ev.startDate, ev.timezone, true);
    const endKey = ev.endDate ? getDateKeyInTimeZone(ev.endDate, ev.timezone, true) : startKey;
    const endParsed = parseDateKey(endKey && endKey > startKey ? endKey : startKey) || safeStart;
    const exclusiveEnd = new Date(endParsed.getFullYear(), endParsed.getMonth(), endParsed.getDate() + 1);
    dates = `${fmtDate(startKey)}/${exclusiveEnd.getFullYear()}${pad2(exclusiveEnd.getMonth() + 1)}${pad2(exclusiveEnd.getDate())}`;
  } else {
    dates = `${fmtUtc(safeStart)}/${fmtUtc(safeEnd)}`;
  }

  const details = [
    ev.description || '',
    ev.meetingLink ? `Meeting Link: ${ev.meetingLink}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const query = [
    'action=TEMPLATE',
    `text=${encodeURIComponent(cleanCalendarText(ev.title) || 'MasterHRMS Event')}`,
    `dates=${encodeURIComponent(dates)}`,
    details ? `details=${encodeURIComponent(details)}` : '',
    ev.location || ev.room?.name ? `location=${encodeURIComponent(ev.location || ev.room?.name || '')}` : '',
  ]
    .filter(Boolean)
    .join('&');

  return `https://calendar.google.com/calendar/render?${query}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildEventIcsContent(ev: CalendarEventRecord): string {
  const start = new Date(ev.startDate);
  const safeStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const rawEnd = ev.endDate ? new Date(ev.endDate) : null;
  const safeEnd =
    rawEnd && !Number.isNaN(rawEnd.getTime()) && rawEnd.getTime() >= safeStart.getTime()
      ? rawEnd
      : ev.allDay
        ? new Date(safeStart.getTime() + 86400000)
        : new Date(safeStart.getTime() + 3600000);

  const fmtUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MasterHRMS//Mobile Calendar//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(ev.id)}@masterhrms.com`,
    `DTSTAMP:${fmtUtc(new Date())}`,
  ];

  if (ev.allDay) {
    const startKey = getDateKeyInTimeZone(ev.startDate, ev.timezone, true);
    const endKey = ev.endDate ? getDateKeyInTimeZone(ev.endDate, ev.timezone, true) : startKey;
    const endParsed = parseDateKey(endKey && endKey > startKey ? endKey : startKey) || safeStart;
    const exclusiveEnd = new Date(endParsed.getFullYear(), endParsed.getMonth(), endParsed.getDate() + 1);
    const exclusiveKey = `${exclusiveEnd.getFullYear()}${pad2(exclusiveEnd.getMonth() + 1)}${pad2(exclusiveEnd.getDate())}`;
    lines.push(`DTSTART;VALUE=DATE:${startKey.replace(/-/g, '')}`);
    lines.push(`DTEND;VALUE=DATE:${exclusiveKey}`);
  } else {
    lines.push(`DTSTART:${fmtUtc(safeStart)}`);
    lines.push(`DTEND:${fmtUtc(safeEnd)}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(cleanCalendarText(ev.title) || 'MasterHRMS Event')}`);
  const desc = cleanCalendarText(ev.description);
  if (desc) lines.push(`DESCRIPTION:${escapeIcsText(desc)}`);
  const loc = cleanCalendarText(ev.location || ev.room?.name || '');
  if (loc) lines.push(`LOCATION:${escapeIcsText(loc)}`);
  if (ev.meetingLink) lines.push(`URL:${ev.meetingLink}`);
  lines.push(`STATUS:${ev.status === 'cancelled' ? 'CANCELLED' : 'CONFIRMED'}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
}

export function getSelectedCalendarEventCache(): CalendarEventRecord | null {
  return selectedCalendarEventCache;
}

// ── Stage E Extended Helpers (Web/Mobile Parity) ────────────────────────────

export interface IanaTimeZoneOption {
  value: string;
  label: string;
}

export const CURATED_IANA_TIMEZONES: readonly IanaTimeZoneOption[] = [
  { value: 'UTC', label: 'UTC — Coordinated Universal Time' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, India)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UAE)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST)' },
  { value: 'Asia/Hong_Kong', label: 'Asia/Hong_Kong (HKT)' },
  { value: 'Asia/Riyadh', label: 'Asia/Riyadh (AST)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST)' },
  { value: 'Europe/Berlin', label: 'Europe/Berlin (CET/CEST)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST)' },
  { value: 'Europe/Amsterdam', label: 'Europe/Amsterdam (CET/CEST)' },
  { value: 'America/New_York', label: 'America/New_York (ET)' },
  { value: 'America/Chicago', label: 'America/Chicago (CT)' },
  { value: 'America/Denver', label: 'America/Denver (MT)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PT)' },
  { value: 'America/Toronto', label: 'America/Toronto (ET)' },
  { value: 'America/Sao_Paulo', label: 'America/Sao_Paulo (BRT)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT)' },
  { value: 'Australia/Melbourne', label: 'Australia/Melbourne (AEST/AEDT)' },
  { value: 'Pacific/Auckland', label: 'Pacific/Auckland (NZST/NZDT)' },
];

export function getSelectableTimeZones(
  ...extras: (string | null | undefined)[]
): IanaTimeZoneOption[] {
  const seen = new Set<string>();
  const list: IanaTimeZoneOption[] = [];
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

export function getTimeHmInTimeZone(
  value: string | Date,
  timeZone?: string | null
): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const localMatch = raw.match(/^\d{4}-\d{2}-\d{2}[T\s](\d{2}):(\d{2})/);
  if (localMatch && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    return `${localMatch[1]}:${localMatch[2]}`;
  }
  const d = value instanceof Date ? value : new Date(raw || value);
  if (Number.isNaN(d.getTime())) return '10:00';
  const effectiveTz = resolveEffectiveTimeZone(timeZone);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: effectiveTz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);
    const h = parts.find((p) => p.type === 'hour')?.value;
    const m = parts.find((p) => p.type === 'minute')?.value;
    if (h && m) {
      return `${h === '24' ? '00' : h}:${m}`;
    }
  } catch {
    // fallback below
  }
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function parseTimeMinutesInTimeZone(
  value: string | Date,
  timeZone?: string | null
): number {
  const hm = getTimeHmInTimeZone(value, timeZone);
  const [hStr, mStr] = hm.split(':');
  const h = Number.parseInt(hStr || '0', 10);
  const m = Number.parseInt(mStr || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

export function formatHourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

export function formatTimeInTimeZone(
  value: string | Date,
  timeZone?: string | null
): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: resolveEffectiveTimeZone(timeZone),
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(d);
  } catch {
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
  }
}

export function formatDateLongInTimeZone(
  value: string | Date,
  timeZone?: string | null
): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: resolveEffectiveTimeZone(timeZone),
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d);
  } catch {
    return d.toDateString();
  }
}

function getZonedWallClockPartsMobile(utcDate: Date, timeZone: string) {
  const tz = resolveEffectiveTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(utcDate);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number.parseInt(p.value, 10);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour,
    minute: map.minute,
    second: map.second,
  };
}

function getTimeZoneOffsetMsMobile(utcDate: Date, timeZone: string): number {
  const parts = getZonedWallClockPartsMobile(utcDate, timeZone);
  const wallAsUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  );
  const truncatedUtcMs = Math.floor(utcDate.getTime() / 1000) * 1000;
  return wallAsUtcMs - truncatedUtcMs;
}

export function zonedWallClockToUtcIso(
  dateYmd: string,
  timeHm: string,
  timeZone?: string | null,
  second = 0
): string {
  const dateMatch = dateYmd.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = timeHm.trim().match(/^(\d{2}):(\d{2})$/);
  if (!dateMatch || !timeMatch) {
    return `${dateYmd}T${timeHm}:00`;
  }
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = Number(dateMatch[3]);
  const hour = Math.max(0, Math.min(23, Number(timeMatch[1])));
  const minute = Math.max(0, Math.min(59, Number(timeMatch[2])));
  const tz = resolveEffectiveTimeZone(timeZone);

  try {
    const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
    const offset1 = getTimeZoneOffsetMsMobile(new Date(guessUtcMs), tz);
    let candidateMs = guessUtcMs - offset1;
    const offset2 = getTimeZoneOffsetMsMobile(new Date(candidateMs), tz);
    if (offset2 !== offset1) {
      const adjustedMs = guessUtcMs - offset2;
      const check = getZonedWallClockPartsMobile(new Date(adjustedMs), tz);
      if (check.hour === hour && check.minute === minute && check.day === day) {
        candidateMs = adjustedMs;
      } else {
        const recheck = getZonedWallClockPartsMobile(new Date(candidateMs), tz);
        if (recheck.day !== day && offset2 > offset1) {
          candidateMs = adjustedMs;
        }
      }
    }
    return new Date(candidateMs).toISOString();
  } catch {
    return `${dateYmd}T${timeHm}:${pad2(second)}`;
  }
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
  if (!event.endDate) return startKey === dayStr;
  const endKey = getDateKeyInTimeZone(event.endDate, tz, event.allDay);
  if (!endKey || endKey < startKey) return startKey === dayStr;
  return dayStr >= startKey && dayStr <= endKey;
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

export interface WeekDayCell {
  date: Date;
  key: string;
  dayShort: string;
  dayNum: number;
}

export function buildWeekDays(anchorDate: Date): WeekDayCell[] {
  const safe = Number.isNaN(anchorDate.getTime()) ? new Date() : anchorDate;
  const start = new Date(safe.getFullYear(), safe.getMonth(), safe.getDate() - safe.getDay());
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const list: WeekDayCell[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    list.push({
      date: d,
      key: toDateKey(d),
      dayShort: weekdays[d.getDay()],
      dayNum: d.getDate(),
    });
  }
  return list;
}

export interface YearMonthCellSummary {
  monthIndex: number;
  days: {
    dateKey: string;
    dayNumber: number;
    inMonth: boolean;
    eventCount: number;
  }[];
}

export function buildYearMonthGrid(
  year: number,
  events: {
    startDate: string;
    endDate?: string | null;
    allDay?: boolean | null;
    timezone?: string | null;
  }[],
  timeZone?: string | null
): YearMonthCellSummary[] {
  const months: YearMonthCellSummary[] = [];
  for (let m = 0; m < 12; m += 1) {
    const first = new Date(year, m, 1);
    const startWeekday = first.getDay();
    const daysInCurrent = new Date(year, m + 1, 0).getDate();
    const days: YearMonthCellSummary['days'] = [];

    for (let i = 0; i < startWeekday; i += 1) {
      days.push({ dateKey: `pad-${m}-pre-${i}`, dayNumber: 0, inMonth: false, eventCount: 0 });
    }
    for (let d = 1; d <= daysInCurrent; d += 1) {
      const dateKey = `${year}-${pad2(m + 1)}-${pad2(d)}`;
      let count = 0;
      for (const ev of events) {
        if (isEventOnDayInTimeZone(ev, dateKey, timeZone)) count += 1;
      }
      days.push({ dateKey, dayNumber: d, inMonth: true, eventCount: count });
    }
    months.push({ monthIndex: m, days });
  }
  return months;
}

export function parseRRuleInterval(rrule?: string | null): number {
  if (!rrule || typeof rrule !== 'string') return 1;
  const match = rrule.toUpperCase().match(/(?:^|;)INTERVAL=(\d+)/);
  if (!match) return 1;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(365, parsed);
}

export interface ParsedRRuleDetails {
  recurrenceFreq: 'none' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  recurrenceInterval: number;
  recurrenceEndType: 'never' | 'until' | 'count';
  recurrenceUntil: string;
  recurrenceCount: number;
  recurrenceWeekdays: string[];
}

export function parseRRuleDetails(rrule?: string | null): ParsedRRuleDetails {
  const base = parseRRuleToFormState(rrule);
  const recurrenceInterval = parseRRuleInterval(rrule);
  let recurrenceUntil = '';
  let recurrenceEndType: 'never' | 'until' | 'count' = base.recurrenceEndType;

  if (rrule && typeof rrule === 'string') {
    const match = rrule.toUpperCase().match(/(?:^|;)UNTIL=([^;]+)/);
    if (match) {
      recurrenceEndType = 'until';
      const u = match[1].trim();
      const ymd = u.match(/^(\d{4})(\d{2})(\d{2})/);
      if (ymd) {
        recurrenceUntil = `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
      } else if (/^\d{4}-\d{2}-\d{2}/.test(u)) {
        recurrenceUntil = u.slice(0, 10);
      }
    }
  }

  return {
    recurrenceFreq: base.recurrenceFreq,
    recurrenceInterval,
    recurrenceEndType,
    recurrenceUntil,
    recurrenceCount: Math.max(1, Math.min(500, Number.parseInt(String(base.recurrenceCount || '10'), 10) || 10)),
    recurrenceWeekdays: base.recurrenceWeekdays,
  };
}

export interface CalendarReminderDisplayInput {
  minutesBefore?: number;
  customScheduledAt?: string | null;
  customLabel?: string | null;
  status?: string | null;
  channel?: string | null;
  dispatchedAt?: string | null;
  lastError?: string | null;
  channelStatus?: Record<string, unknown> | null;
}

export interface ReminderDeliveryDisplay {
  overallLabel: string;
  overallTone: 'success' | 'warning' | 'error' | 'muted';
  emailStatus?: string;
  inAppStatus?: string;
}

export function formatReminderDeliveryDisplay(
  rem: CalendarReminderDisplayInput
): ReminderDeliveryDisplay {
  const status = String(rem.status || 'pending').toLowerCase();
  const cs = rem.channelStatus && typeof rem.channelStatus === 'object' ? rem.channelStatus : null;
  const emailStatus = typeof cs?.email === 'string' ? cs.email : undefined;
  const inAppStatus = typeof cs?.in_app === 'string' ? cs.in_app : undefined;

  if (status === 'dispatched' && Boolean(rem.dispatchedAt)) {
    return { overallLabel: 'Delivered', overallTone: 'success', emailStatus, inAppStatus };
  }
  if (status === 'retryable_failure') {
    return { overallLabel: 'Retrying', overallTone: 'warning', emailStatus, inAppStatus };
  }
  if (status === 'failed') {
    return { overallLabel: 'Delivery failed', overallTone: 'error', emailStatus, inAppStatus };
  }
  if (status === 'processing') {
    return { overallLabel: 'Delivering', overallTone: 'muted', emailStatus, inAppStatus };
  }
  return { overallLabel: 'Scheduled', overallTone: 'muted', emailStatus, inAppStatus };
}

export function formatReminderLabel(
  rem: CalendarReminderDisplayInput,
  timeZone?: string | null
): string {
  if (rem.customLabel && rem.customLabel.trim()) {
    return rem.customLabel.trim();
  }
  if (rem.customScheduledAt) {
    const d = new Date(rem.customScheduledAt);
    if (!Number.isNaN(d.getTime())) {
      return `Custom: ${formatDateLongInTimeZone(d, timeZone)} ${formatTimeInTimeZone(d, timeZone)}`;
    }
  }
  const m = Number(rem.minutesBefore) || 0;
  if (m === 0) return 'At start time';
  if (m < 60) return `${m} min before`;
  if (m === 60) return '1 hour before';
  if (m % 60 === 0 && m < 1440) return `${m / 60} hours before`;
  if (m === 1440) return '1 day before';
  if (m % 1440 === 0) return `${m / 1440} days before`;
  return `${m} minutes before`;
}

export interface CalendarEventDraftValidationInput {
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
  reminders: {
    customScheduledAt?: string | null;
    minutesBefore?: number;
  }[];
}

export type CalendarEventFieldErrors = Partial<
  Record<
    'title' | 'date' | 'endDate' | 'time' | 'timezone' | 'recurrence' | 'reminders',
    string
  >
>;

export function validateCalendarEventDraft(
  input: CalendarEventDraftValidationInput
): CalendarEventFieldErrors {
  const errors: CalendarEventFieldErrors = {};
  if (!input.title || !input.title.trim()) {
    errors.title = 'Event title is required.';
  } else if (input.title.trim().length > 200) {
    errors.title = 'Event title cannot exceed 200 characters.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) {
    errors.date = 'Select a valid start date.';
  } else if (input.minDateYmd && input.date < input.minDateYmd) {
    errors.date = `Start date cannot be earlier than ${input.minDateYmd}.`;
  }

  const effectiveEndDate = input.endDate || input.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveEndDate)) {
    errors.endDate = 'Select a valid end date.';
  } else if (effectiveEndDate < input.date) {
    errors.endDate = 'End date must be on or after the start date.';
  }

  if (!input.allDay) {
    const startIso = zonedWallClockToUtcIso(input.date, input.startTime || '10:00', input.timezone);
    const endIso = zonedWallClockToUtcIso(effectiveEndDate, input.endTime || '11:00', input.timezone);
    const s = new Date(startIso).getTime();
    const e = new Date(endIso).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) {
      errors.time = 'End date and time must be later than start date and time.';
    }
  }

  if (!isValidIanaTimeZone(input.timezone)) {
    errors.timezone = 'Select a valid IANA timezone identifier.';
  }

  if (input.recurrenceFreq && input.recurrenceFreq !== 'none') {
    if (input.recurrenceEndType === 'until') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.recurrenceUntil || '')) {
        errors.recurrence = 'Select a valid recurrence end date.';
      } else if (input.recurrenceUntil < input.date) {
        errors.recurrence = 'Recurrence end date must be on or after start date.';
      }
    } else if (
      input.recurrenceEndType === 'count' &&
      (!Number.isFinite(input.recurrenceCount) || input.recurrenceCount < 1 || input.recurrenceCount > 500)
    ) {
      errors.recurrence = 'Occurrence count must be between 1 and 500.';
    }
  }

  const eventStartIso = zonedWallClockToUtcIso(
    input.date,
    input.allDay ? '00:00' : input.startTime || '10:00',
    input.timezone
  );
  const startMs = new Date(eventStartIso).getTime();
  for (const rem of input.reminders || []) {
    if (rem.customScheduledAt) {
      const customMs = new Date(rem.customScheduledAt).getTime();
      if (Number.isNaN(customMs)) {
        errors.reminders = 'Custom reminder date and time is invalid.';
        break;
      }
      if (customMs < Date.now() - 60000) {
        errors.reminders = 'Custom reminder cannot be scheduled in the past.';
        break;
      }
      if (!Number.isNaN(startMs) && customMs > startMs) {
        errors.reminders = 'Custom reminder cannot be scheduled after event start time.';
        break;
      }
    }
  }

  return errors;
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
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateYmd || '')) {
    errors.dateYmd = 'Select a valid date.';
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input.startTime || '')) {
    errors.startTime = 'Select an available time slot.';
  }
  if (!input.inviteeName || input.inviteeName.trim().length < 2) {
    errors.inviteeName = 'Please enter your full name.';
  }
  if (!input.inviteeEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.inviteeEmail.trim())) {
    errors.inviteeEmail = 'Please enter a valid email address.';
  }
  return errors;
}

export interface CalendarRolePermHolder {
  role?: string | null;
  roles?: unknown;
  permissions?: unknown;
  deniedPermissions?: unknown;
}

const ELEVATED_CALENDAR_ROLES = new Set([
  'admin',
  'tenant_admin',
  'tenant_owner',
  'workspace_admin',
  'company_admin',
  'companyadmin',
  'administrator',
  'owner',
  'hr',
  'hr_admin',
  'hr_manager',
]);

const CONFLICT_OVERRIDE_ROLES = new Set([
  'admin',
  'tenant_admin',
  'tenant_owner',
  'workspace_admin',
  'company_admin',
  'companyadmin',
  'administrator',
  'owner',
  'hr',
  'hr_admin',
  'hr_manager',
  'manager',
]);

const BLOCKED_MOBILE_SUPER_ROLES = new Set([
  'super_admin',
  'superadmin',
  'platform_admin',
  'platformadmin',
  'root_admin',
  'rootadmin',
]);

function collectRolePermSets(user?: CalendarRolePermHolder | null) {
  const roleCandidates: string[] = [];
  if (user?.role) roleCandidates.push(String(user.role).toLowerCase());
  if (Array.isArray(user?.roles)) {
    for (const r of user.roles) {
      if (typeof r === 'string') roleCandidates.push(r.toLowerCase());
    }
  }
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  const denied = Array.isArray(user?.deniedPermissions)
    ? user.deniedPermissions.map((d) => String(d).toLowerCase())
    : [];
  return { roleCandidates, perms, denied };
}

export function isExplicitCalendarPermissionDenied(
  permissionCode: string,
  user?: CalendarRolePermHolder | null
): boolean {
  const target = permissionCode.toLowerCase();
  const { perms, denied } = collectRolePermSets(user);
  if (
    denied.some(
      (code) =>
        code === target ||
        code === 'hrm.events.*' ||
        code === 'hrm.calendar.*' ||
        code === '*'
    )
  ) {
    return true;
  }
  for (const p of perms) {
    if (p && typeof p === 'object') {
      const rec = p as { code?: unknown; effect?: unknown; allowed?: unknown };
      const code = typeof rec.code === 'string' ? rec.code.toLowerCase() : '';
      if (
        (code === target || code === 'hrm.events.*' || code === 'hrm.calendar.*') &&
        (String(rec.effect || '').toUpperCase() === 'DENY' || rec.allowed === false)
      ) {
        return true;
      }
    }
  }
  return false;
}

export function hasElevatedCalendarAccess(user?: CalendarRolePermHolder | null): boolean {
  const { roleCandidates, perms } = collectRolePermSets(user);
  if (roleCandidates.some((r) => BLOCKED_MOBILE_SUPER_ROLES.has(r))) {
    return false;
  }
  if (isExplicitCalendarPermissionDenied('hrm.events.view', user)) {
    return false;
  }
  if (roleCandidates.some((r) => ELEVATED_CALENDAR_ROLES.has(r))) {
    return true;
  }
  for (const p of perms) {
    if (typeof p === 'string') {
      const code = p.toLowerCase();
      if (code === 'hr.*' || code === 'hrm.events.view' || code === 'hrm.events.manage' || code === '*') {
        return true;
      }
    } else if (p && typeof p === 'object') {
      const rec = p as { code?: unknown; effect?: unknown; allowed?: unknown };
      const code = typeof rec.code === 'string' ? rec.code.toLowerCase() : '';
      if (
        (code === 'hr.*' || code === 'hrm.events.view' || code === 'hrm.events.manage' || code === '*') &&
        String(rec.effect || '').toUpperCase() !== 'DENY' &&
        rec.allowed !== false
      ) {
        return true;
      }
    }
  }
  return false;
}

export function canOverrideSchedulingConflicts(
  user?: CalendarRolePermHolder | null
): boolean {
  const { roleCandidates, perms } = collectRolePermSets(user);
  if (roleCandidates.some((r) => BLOCKED_MOBILE_SUPER_ROLES.has(r))) {
    return false;
  }
  if (isExplicitCalendarPermissionDenied('hrm.events.manage', user)) {
    return false;
  }
  if (roleCandidates.some((r) => CONFLICT_OVERRIDE_ROLES.has(r))) {
    return true;
  }
  for (const p of perms) {
    if (typeof p === 'string') {
      const code = p.toLowerCase();
      if (
        code === 'hr.*' ||
        code === '*' ||
        code === 'hrm.events.manage' ||
        code === 'hrm.events.manage_all' ||
        code === 'hrm.calendar.manage'
      ) {
        return true;
      }
    } else if (p && typeof p === 'object') {
      const rec = p as { code?: unknown; effect?: unknown; allowed?: unknown };
      const code = typeof rec.code === 'string' ? rec.code.toLowerCase() : '';
      if (
        (code === 'hr.*' ||
          code === '*' ||
          code === 'hrm.events.manage' ||
          code === 'hrm.events.manage_all' ||
          code === 'hrm.calendar.manage') &&
        String(rec.effect || '').toUpperCase() !== 'DENY' &&
        rec.allowed !== false
      ) {
        return true;
      }
    }
  }
  return false;
}

export function isCalendarExplicitDenyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; code?: string; data?: { code?: string }; message?: string };
  const code = String(e.code || e.data?.code || '').toUpperCase();
  if (code === 'RBAC_EXPLICIT_DENY' || code === 'PERMISSION_DENIED') return true;
  return e.status === 403 && /explicitly denied|permission denied/i.test(String(e.message || ''));
}

export function isCompositeReadOnlyEvent(evt?: { sourceDomain?: string | null } | null): boolean {
  if (!evt?.sourceDomain) return false;
  return evt.sourceDomain !== 'calendar';
}
