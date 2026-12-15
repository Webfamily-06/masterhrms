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

export function getEventDateKey(startDate: string): string {
  const parsed = new Date(startDate);
  if (Number.isNaN(parsed.getTime())) {
    return toDateKey(new Date());
  }
  return toDateKey(parsed);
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

export function mergeCalendarEvents(
  primary: CalendarEventRecord[],
  composite: CalendarEventRecord[]
): CalendarEventRecord[] {
  const byId = new Map<string, CalendarEventRecord>();
  for (const ev of primary) {
    if (!ev?.id || !ev?.startDate) continue;
    byId.set(ev.id, {
      ...ev,
      sourceDomain: ev.sourceDomain || 'calendar',
    });
  }
  for (const ev of composite) {
    if (!ev?.id || !ev?.startDate) continue;
    if (ev.sourceDomain === 'calendar') continue;
    if (!byId.has(ev.id)) {
      byId.set(ev.id, ev);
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
  const fmtDate = (d: Date) => `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`;

  const dates = ev.allDay
    ? `${fmtDate(safeStart)}/${fmtDate(safeEnd <= safeStart ? new Date(safeStart.getTime() + 86400000) : safeEnd)}`
    : `${fmtUtc(safeStart)}/${fmtUtc(safeEnd)}`;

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
