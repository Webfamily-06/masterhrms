import type { SegmentOption } from '@/components/ui/segmented-control';
import type { CalendarEventRecord } from '@/services/hrms-api';

export type CalendarViewMode = 'day' | 'week' | 'month' | 'year' | 'all';

export const CALENDAR_VIEW_SEGMENTS: SegmentOption<CalendarViewMode>[] = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
  { key: 'year', label: 'Year' },
  { key: 'all', label: 'List' },
];

export type CalendarStatusFilter = 'all' | 'confirmed' | 'tentative' | 'cancelled';
export type CalendarVisibilityFilter = 'all' | 'private' | 'team' | 'organization';
export type CalendarParticipantFilter = 'all' | 'organized' | 'invited';
export type CalendarSourceFilter =
  | 'all'
  | 'calendar'
  | 'meeting'
  | 'holiday'
  | 'leave'
  | 'birthday'
  | 'anniversary'
  | 'interview'
  | 'onboarding'
  | 'training';

export interface CalendarFilterState {
  status: CalendarStatusFilter;
  visibility: CalendarVisibilityFilter;
  participant: CalendarParticipantFilter;
  source: CalendarSourceFilter;
  category: string;
}

export const INITIAL_CALENDAR_FILTERS: CalendarFilterState = {
  status: 'all',
  visibility: 'all',
  participant: 'all',
  source: 'all',
  category: 'all',
};

export function countActiveCalendarFilters(filters: CalendarFilterState): number {
  let count = 0;
  if (filters.status !== 'all') count += 1;
  if (filters.visibility !== 'all') count += 1;
  if (filters.participant !== 'all') count += 1;
  if (filters.source !== 'all') count += 1;
  if (filters.category !== 'all') count += 1;
  return count;
}

export function eventMatchesFilters(
  ev: CalendarEventRecord,
  filters: CalendarFilterState,
  currentUserId?: string | null,
  searchQuery?: string
): boolean {
  const statusVal = String(ev.status || 'confirmed').toLowerCase();
  if (filters.status !== 'all' && statusVal !== filters.status) {
    return false;
  }
  const visVal = String(ev.visibility || 'team').toLowerCase();
  if (filters.visibility !== 'all' && visVal !== filters.visibility) {
    return false;
  }
  if (filters.source !== 'all') {
    const src = String(ev.sourceDomain || 'calendar').toLowerCase();
    if (src !== filters.source) return false;
  }
  if (filters.participant === 'organized') {
    if (!currentUserId || ev.userId !== currentUserId) return false;
  } else if (filters.participant === 'invited') {
    const isInvited =
      ev.isShared ||
      (currentUserId && ev.userId && ev.userId !== currentUserId) ||
      Boolean(ev.userRsvp);
    if (!isInvited) return false;
  }
  if (filters.category !== 'all') {
    const evCat = String(ev.category || '').toLowerCase();
    if (evCat !== filters.category.toLowerCase()) return false;
  }
  const q = String(searchQuery || '').trim().toLowerCase();
  if (q) {
    const hay = [
      ev.title,
      ev.description,
      ev.location,
      ev.category,
      ev.organizerName,
      ev.organizerEmail,
      ev.employeeName,
      ev.room?.name,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function resolveEventAccentColor(
  ev: CalendarEventRecord,
  categoryColorMap: Record<string, string>
): string {
  const catKey = String(ev.category || '').toLowerCase();
  if (categoryColorMap[catKey]) return categoryColorMap[catKey];
  if (ev.sourceDomain === 'holiday') return '#059669';
  if (ev.sourceDomain === 'leave') return '#D97706';
  if (ev.sourceDomain === 'meeting') return '#0D9488';
  if (ev.sourceDomain === 'birthday') return '#E11D48';
  if (ev.sourceDomain === 'anniversary') return '#0D9488';
  if (ev.sourceDomain === 'interview') return '#0891B2';
  if (ev.sourceDomain === 'training') return '#7C3AED';
  return '#6C61FE';
}
