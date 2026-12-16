import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCalendarConflicts, preserveSecondaryReminders } from '../utils/calendar.ts';

test('preserves secondary and custom web reminders when mobile edits primary reminder toggle', () => {
  const existing = [
    { id: 'r1', minutesBefore: 15, channel: 'both', customScheduledAt: null },
    { id: 'r2', minutesBefore: 1440, channel: 'email', customScheduledAt: null },
    {
      id: 'r3',
      minutesBefore: 30,
      channel: 'in_app',
      customScheduledAt: '2026-07-01T08:00:00.000Z',
    },
  ];
  const saved = preserveSecondaryReminders(true, 30, 'in_app', existing);
  assert.equal(saved.length, 3);
  assert.equal(saved[0]?.id, 'r1');
  assert.equal(saved[0]?.minutesBefore, 30);
  assert.equal(saved[0]?.channel, 'in_app');
  assert.deepEqual(saved[1], existing[1]);
  assert.deepEqual(saved[2], existing[2]);
});

test('normalizes structured attendeeConflicts and roomConflicts 409 payloads cleanly', () => {
  const list = normalizeCalendarConflicts({
    conflicts: {
      attendeeConflicts: [
        {
          attendeeName: 'Priya Nair',
          reason: 'Scheduled Interview',
          conflictingEventTime: '10:00–11:00',
        },
      ],
      roomConflicts: [
        {
          roomName: 'Boardroom Alpha',
          reason: 'Room already reserved',
          conflictingEventTime: '10:00–11:00',
        },
      ],
    },
  });
  assert.equal(list.length, 2);
  assert.deepEqual(list[0], { title: 'Priya Nair', reason: 'Scheduled Interview · 10:00–11:00' });
  assert.deepEqual(list[1], { title: 'Boardroom Alpha', reason: 'Room already reserved · 10:00–11:00' });
});
