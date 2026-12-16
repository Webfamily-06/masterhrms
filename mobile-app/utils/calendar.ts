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
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() });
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

export function formatTimeShort(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export function formatEventTimeRange(ev: CalendarEventRecord): string {
  if (ev.allDay) return 'All Day';
  const start = formatTimeShort(ev.startDate);
  const end = ev.endDate ? formatTimeShort(ev.endDate) : '';
  if (start && end && start !== end) return `${start} – ${end}`;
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
  weekdays?: string[]
): string | undefined {
  if (!freq || freq === 'none') return undefined;
  const parts = [`FREQ=${freq}`];
  if (freq === 'WEEKLY' && weekdays && weekdays.length > 0) {
    parts.push(`BYDAY=${weekdays.join(',')}`);
  }
  if (endType === 'until' && untilDate) {
    const parsed = parseDateKey(untilDate);
    if (parsed) {
      parts.push(`UNTIL=${parsed.getFullYear()}${pad2(parsed.getMonth() + 1)}${pad2(parsed.getDate())}T235959Z`);
    }
  } else if (endType === 'count' && count && count > 0) {
    parts.push(`COUNT=${count}`);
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
      attendeeConflicts?: Array<Record<string, unknown>>;
      roomConflicts?: Array<Record<string, unknown>>;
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
  existingReminders?: Array<{
    id?: string;
    minutesBefore: number;
    channel: 'email' | 'in_app' | 'both';
    customScheduledAt?: string | null;
  }> | null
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
  const normalized = (rawPath || '').trim();
  const basePath = normalized.split('?')[0].replace(/\/+$/, '') || '/';
  const query = normalized.includes('?') ? normalized.slice(normalized.indexOf('?')) : '';

  if (
    basePath === '/calendar' ||
    basePath === '/hr/calendar' ||
    basePath === '/me/calendar' ||
    basePath === '/tenant/calendar'
  ) {
    return `/apps/calendar${query}`;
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
  for (const ev of primary) {
    if (!ev?.id || !ev?.startDate) continue;
    const domain = ev.sourceDomain || 'calendar';
    byId.set(ev.id, {
      ...ev,
      sourceDomain: domain,
    });
    if (ev.sourceId) seenSourceKeys.add(`${domain}:${ev.sourceId}`);
  }
  for (const ev of composite) {
    if (!ev?.id || !ev?.startDate) continue;
    if (ev.sourceDomain === 'calendar') {
      if (!byId.has(ev.id)) {
        byId.set(ev.id, ev);
      }
      continue;
    }
    const sourceKey = ev.sourceDomain && ev.sourceId ? `${ev.sourceDomain}:${ev.sourceId}` : '';
    if (sourceKey && seenSourceKeys.has(sourceKey)) continue;
    if (!byId.has(ev.id)) {
      byId.set(ev.id, ev);
      if (sourceKey) seenSourceKeys.add(sourceKey);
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

export function getSelectedCalendarEventCache(): CalendarEventRecord | null {
  return selectedCalendarEventCache;
}
