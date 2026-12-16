import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGoogleCalendarUrl,
  expandEventDateKeys,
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

test('resolveEffectiveTimeZone avoids invalid IANA zones cleanly', () => {
  assert.equal(resolveEffectiveTimeZone('Invalid/Place', 'America/Chicago'), 'America/Chicago');
});
