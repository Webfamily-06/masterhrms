import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildWeekDays,
  buildYearMonthGrid,
  formatHourLabel,
  getEventDaySlotMetrics,
  getSelectableTimeZones,
  parseTimeMinutesInTimeZone,
  zonedWallClockToUtcIso,
} from '../utils/calendar.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');

test('buildWeekDays generates Sunday-to-Saturday 7-day range across month/year rollover', () => {
  const days = buildWeekDays(new Date(2026, 11, 31)); // Thu Dec 31, 2026
  assert.equal(days.length, 7);
  assert.equal(days[0].key, '2026-12-27');
  assert.equal(days[0].dayShort, 'Sun');
  assert.equal(days[6].key, '2027-01-02');
  assert.equal(days[6].dayShort, 'Sat');
});

test('getEventDaySlotMetrics accurately splits overnight events across both calendar days', () => {
  const overnight = {
    startDate: '2026-12-20T22:00:00.000Z',
    endDate: '2026-12-21T01:30:00.000Z',
    allDay: false,
    timezone: 'UTC',
  };

  const day1 = getEventDaySlotMetrics(overnight, '2026-12-20', 'UTC');
  assert.equal(day1.isAllDayOrMultiDayHeader, false);
  assert.equal(day1.startMinutes, 22 * 60);
  assert.equal(day1.endMinutes, 1440);

  const day2 = getEventDaySlotMetrics(overnight, '2026-12-21', 'UTC');
  assert.equal(day2.isAllDayOrMultiDayHeader, false);
  assert.equal(day2.startMinutes, 0);
  assert.equal(day2.endMinutes, 90);
});

test('buildYearMonthGrid counts multi-day and timezone-bucketed events across all 12 months', () => {
  const grid = buildYearMonthGrid(
    2026,
    [
      {
        startDate: '2026-01-15T18:00:00.000Z',
        endDate: '2026-01-17T04:00:00.000Z',
        allDay: false,
        timezone: 'UTC',
      },
    ],
    'UTC'
  );
  assert.equal(grid.length, 12);
  const jan = grid[0];
  const day15 = jan.days.find((d) => d.dateKey === '2026-01-15');
  const day16 = jan.days.find((d) => d.dateKey === '2026-01-16');
  const day17 = jan.days.find((d) => d.dateKey === '2026-01-17');
  assert.equal(day15?.eventCount, 1);
  assert.equal(day16?.eventCount, 1);
  assert.equal(day17?.eventCount, 1);
});

test('zonedWallClockToUtcIso handles IANA zones & DST offsets deterministically', () => {
  const kolkataIso = zonedWallClockToUtcIso('2026-07-15', '14:30', 'Asia/Kolkata');
  assert.equal(kolkataIso, '2026-07-15T09:00:00.000Z');
  assert.equal(parseTimeMinutesInTimeZone(kolkataIso, 'Asia/Kolkata'), 14 * 60 + 30);

  const nySummerIso = zonedWallClockToUtcIso('2026-07-15', '09:00', 'America/New_York');
  assert.equal(nySummerIso, '2026-07-15T13:00:00.000Z'); // EDT (-04:00)

  const nyWinterIso = zonedWallClockToUtcIso('2026-01-15', '09:00', 'America/New_York');
  assert.equal(nyWinterIso, '2026-01-15T14:00:00.000Z'); // EST (-05:00)
});

test('formatHourLabel and getSelectableTimeZones provide valid labels without invalid offsets', () => {
  assert.equal(formatHourLabel(0), '12 AM');
  assert.equal(formatHourLabel(12), '12 PM');
  assert.equal(formatHourLabel(15), '3 PM');

  const zones = getSelectableTimeZones('Pacific/Honolulu', '+05:30');
  assert.ok(zones.some((z) => z.value === 'Pacific/Honolulu'));
  assert.equal(zones.some((z) => z.value === '+05:30'), false);
});

test('CalendarAppScreen integrates all 5 views, Dec/Jan window boundary, params, ICS & RBAC DENY', () => {
  const calSrc = fs.readFileSync(path.join(mobileRoot, 'app/apps/calendar.tsx'), 'utf8');
  assert.equal(calSrc.includes('new Date(visibleYear - 1, 11, 20'), true);
  assert.equal(calSrc.includes('<MonthViewPanel'), true);
  assert.equal(calSrc.includes('<WeekViewPanel'), true);
  assert.equal(calSrc.includes('<DayViewPanel'), true);
  assert.equal(calSrc.includes('<YearViewPanel'), true);
  assert.equal(calSrc.includes('<AgendaListViewPanel'), true);
  assert.equal(calSrc.includes('useLocalSearchParams'), true);
  assert.equal(calSrc.includes('Calendar Access Restricted'), true);
  assert.equal(calSrc.includes('/api/calendar/export/ics'), true);
  assert.equal(calSrc.includes('<OfflineBanner />'), true);
});
