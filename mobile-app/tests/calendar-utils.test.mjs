import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEventIcsContent,
  buildGoogleCalendarUrl,
  expandEventDateKeys,
  formatTimeHm12h,
  formatTimeShort,
  getEventDateKey,
  mergeCalendarEvents,
  parseRRuleToFormState,
  resolveEffectiveTimeZone,
} from '../utils/calendar.ts';

test('preserves @db.Date UTC-midnight all-day events across UTC-negative timezones', () => {
  const key = getEventDateKey('2026-07-04T00:00:00.000Z', true, 'America/Los_Angeles');
  assert.equal(key, '2026-07-04');

  const googleUrl = buildGoogleCalendarUrl({
    id: 'hol-1',
    title: 'Independence Day',
    startDate: '2026-07-04T00:00:00.000Z',
    endDate: '2026-07-04T00:00:00.000Z',
    allDay: true,
    category: 'holiday',
    timezone: 'America/Los_Angeles',
  });
  assert.equal(googleUrl.includes('dates=20260704%2F20260705'), true);
});

test('expands multi-day spans and buckets timed events in viewer timezone', () => {
  const multi = expandEventDateKeys(
    { startDate: '2026-09-01', endDate: '2026-09-03', allDay: true, timezone: 'UTC' },
    'America/New_York'
  );
  assert.deepEqual(multi, ['2026-09-01', '2026-09-02', '2026-09-03']);

  assert.equal(
    getEventDateKey('2026-06-15T20:30:00.000Z', false, 'Asia/Kolkata'),
    '2026-06-16'
  );
  assert.equal(
    getEventDateKey('2026-06-15T20:30:00.000Z', false, 'America/New_York'),
    '2026-06-15'
  );
});

test('parses RRULE into mobile edit form state without resetting frequency', () => {
  assert.deepEqual(parseRRuleToFormState('FREQ=WEEKLY;BYDAY=TU,TH;COUNT=8'), {
    recurrenceFreq: 'WEEKLY',
    recurrenceEndType: 'count',
    recurrenceCount: '8',
    recurrenceWeekdays: ['TU', 'TH'],
  });
});

test('mergeCalendarEvents deduplicates primary and composite feeds by id and sourceDomain:sourceId', () => {
  const merged = mergeCalendarEvents(
    [
      {
        id: 'ev-1',
        title: 'Primary Event',
        startDate: '2026-06-15T10:00:00.000Z',
        category: 'Meetings',
        sourceDomain: 'calendar',
        sourceId: 'ev-1',
      },
    ],
    [
      {
        id: 'ev-1',
        title: 'Duplicate Primary',
        startDate: '2026-06-15T10:00:00.000Z',
        category: 'Meetings',
        sourceDomain: 'calendar',
      },
      {
        id: 'leave-99',
        title: 'Approved Leave',
        startDate: '2026-06-16T00:00:00.000Z',
        category: 'leave',
        sourceDomain: 'leave',
        sourceId: '99',
      },
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.title, 'Primary Event');
  assert.equal(merged[1]?.id, 'leave-99');
});

test('mergeCalendarEvents deduplicates event-<uuid> composite records against primary UUID records and strips prefix when composite-only', () => {
  const merged = mergeCalendarEvents(
    [
      {
        id: '0de2725d-3002-43b7-8da4-bb539eb549eb',
        masterEventId: '0de2725d-3002-43b7-8da4-bb539eb549eb',
        title: 'Primary Sync',
        startDate: '2026-12-18T08:30:00.000Z',
        category: 'Meetings',
        sourceDomain: 'calendar',
        sourceId: null,
        organizerName: 'Sarah HR Lead',
      },
    ],
    [
      {
        id: 'event-0de2725d-3002-43b7-8da4-bb539eb549eb',
        title: 'Primary Sync',
        startDate: '2026-12-18T08:30:00.000Z',
        category: 'Meetings',
        sourceDomain: 'calendar',
        sourceId: '0de2725d-3002-43b7-8da4-bb539eb549eb',
      },
      {
        id: 'event-99999999-1111-2222-3333-444444444444',
        title: 'Composite Only Org Event',
        startDate: '2026-12-19T10:00:00.000Z',
        category: 'Meetings',
        sourceDomain: 'calendar',
        sourceId: '99999999-1111-2222-3333-444444444444',
      },
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.organizerName, 'Sarah HR Lead');
  assert.equal(merged[1]?.id, '99999999-1111-2222-3333-444444444444');
});

test('buildEventIcsContent formats VCALENDAR VEVENT safely for all-day composite events', () => {
  const ics = buildEventIcsContent({
    id: 'leave-123',
    title: 'Annual Leave, Q4',
    description: 'Approved leave',
    startDate: '2026-12-17T00:00:00.000Z',
    endDate: '2026-12-18T00:00:00.000Z',
    allDay: true,
    category: 'leave',
    sourceDomain: 'leave',
    timezone: 'Asia/Kolkata',
  });
  assert.equal(ics.includes('BEGIN:VCALENDAR'), true);
  assert.equal(ics.includes('DTSTART;VALUE=DATE:20261217'), true);
  assert.equal(ics.includes('DTEND;VALUE=DATE:20261219'), true);
  assert.equal(ics.includes('SUMMARY:Annual Leave\\, Q4'), true);
  assert.equal(ics.includes('END:VCALENDAR'), true);
});

test('resolveEffectiveTimeZone avoids invalid IANA zones cleanly', () => {
  assert.equal(resolveEffectiveTimeZone('Invalid/Place', 'America/Chicago'), 'America/Chicago');
});

test('formatTimeHm12h and formatTimeShort strictly output 12-hour AM/PM times', () => {
  assert.equal(formatTimeHm12h('00:15'), '12:15 AM');
  assert.equal(formatTimeHm12h('15:45'), '3:45 PM');
  assert.equal(formatTimeShort('2026-12-17T09:00:00.000Z', 'Asia/Kolkata'), '2:30 PM');
});

test('mergeCalendarEvents deduplicates matching Meeting and CalendarEvent records across domains', () => {
  const merged = mergeCalendarEvents(
    [
      {
        id: 'cal-meet-1',
        title: 'Sprint Sync',
        startDate: '2026-12-18T09:00:00.000Z',
        category: 'Meetings',
        sourceDomain: 'calendar',
        meetingLink: 'https://meet.jit.si/sprint-sync-123',
      },
    ],
    [
      {
        id: 'meeting-hr-1',
        title: 'Meeting: Sprint Sync',
        startDate: '2026-12-18T09:00:00.000Z',
        category: 'Meetings',
        sourceDomain: 'meetings',
        sourceId: 'hr-1',
        meetingLink: 'https://meet.jit.si/sprint-sync-123',
      },
      {
        id: 'meeting-hr-2',
        title: 'Design Review',
        startDate: '2026-12-18T11:00:00.000Z',
        category: 'Meetings',
        sourceDomain: 'meetings',
        sourceId: 'hr-2',
      },
    ]
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0]?.id, 'cal-meet-1');
  assert.equal(merged[1]?.id, 'meeting-hr-2');
});
