import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildRRuleString,
  formatReminderDeliveryDisplay,
  formatReminderLabel,
  parseRRuleDetails,
  validateCalendarEventDraft,
} from '../utils/calendar.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, '..');

test('buildRRuleString and parseRRuleDetails round-trip INTERVAL, BYDAY, UNTIL, and COUNT', () => {
  const rruleUntil = buildRRuleString('WEEKLY', 'until', '2027-03-31', undefined, ['MO', 'WE', 'FR'], 2);
  assert.equal(rruleUntil, 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE,FR;UNTIL=20270331T235959Z');

  const parsedUntil = parseRRuleDetails(rruleUntil);
  assert.equal(parsedUntil.recurrenceFreq, 'WEEKLY');
  assert.equal(parsedUntil.recurrenceInterval, 2);
  assert.equal(parsedUntil.recurrenceEndType, 'until');
  assert.equal(parsedUntil.recurrenceUntil, '2027-03-31');
  assert.deepEqual(parsedUntil.recurrenceWeekdays, ['MO', 'WE', 'FR']);

  const rruleCount = buildRRuleString('MONTHLY', 'count', undefined, 6, undefined, 3);
  assert.equal(rruleCount, 'FREQ=MONTHLY;INTERVAL=3;COUNT=6');
  const parsedCount = parseRRuleDetails(rruleCount);
  assert.equal(parsedCount.recurrenceInterval, 3);
  assert.equal(parsedCount.recurrenceEndType, 'count');
  assert.equal(parsedCount.recurrenceCount, 6);
});

test('validateCalendarEventDraft allows overnight spans across dates while catching same-day invalid end time', () => {
  const validOvernight = validateCalendarEventDraft({
    title: 'Night Cutover Window',
    date: '2099-12-20',
    endDate: '2099-12-21',
    startTime: '22:00',
    endTime: '02:00',
    allDay: false,
    timezone: 'UTC',
    recurrenceFreq: 'none',
    recurrenceEndType: 'never',
    recurrenceUntil: '',
    recurrenceCount: 10,
    reminders: [],
  });
  assert.deepEqual(validOvernight, {});

  const invalidSameDay = validateCalendarEventDraft({
    title: 'Same Day Reversed',
    date: '2099-12-20',
    endDate: '2099-12-20',
    startTime: '14:00',
    endTime: '13:00',
    allDay: false,
    timezone: 'UTC',
    recurrenceFreq: 'none',
    recurrenceEndType: 'never',
    recurrenceUntil: '',
    recurrenceCount: 10,
    reminders: [],
  });
  assert.ok(invalidSameDay.time);
});

test('formatReminderDeliveryDisplay strictly requires dispatched + dispatchedAt for Delivered status', () => {
  assert.equal(
    formatReminderDeliveryDisplay({ status: 'dispatched', dispatchedAt: null }).overallLabel,
    'Scheduled'
  );
  assert.equal(
    formatReminderDeliveryDisplay({ status: 'dispatched', dispatchedAt: '2026-12-16T10:00:00Z' })
      .overallLabel,
    'Delivered'
  );
  assert.equal(
    formatReminderDeliveryDisplay({ status: 'retryable_failure' }).overallLabel,
    'Retrying'
  );
  assert.equal(
    formatReminderDeliveryDisplay({ status: 'failed', lastError: 'SMTP 550' }).overallLabel,
    'Delivery failed'
  );
  assert.equal(formatReminderLabel({ minutesBefore: 60 }), '1 hour before');
  assert.equal(formatReminderLabel({ customLabel: 'Prep slides', minutesBefore: 30 }), 'Prep slides');
});

test('Form and Detail sheets implement multi-day, 3-scope recurrence, check-conflicts, video readiness, share/revoke, and ICS export', () => {
  const formSrc = fs.readFileSync(
    path.join(mobileRoot, 'app/sheets/calendar-event-form.tsx'),
    'utf8'
  );
  assert.equal(formSrc.includes('endDate:'), true);
  assert.equal(formSrc.includes("value: 'this_and_following'"), true);
  assert.equal(formSrc.includes("value: 'entire_series'"), true);
  assert.equal(formSrc.includes('hrmsApi.previewCalendarRecurrence('), true);
  assert.equal(formSrc.includes('hrmsApi.checkCalendarConflicts('), true);
  assert.equal(formSrc.includes('hrmsApi.provisionConferencingRoom('), true);
  assert.equal(formSrc.includes('canOverrideSchedulingConflicts(user)'), true);
  assert.equal(formSrc.includes('!isEditMode ||'), false);

  const detailSrc = fs.readFileSync(
    path.join(mobileRoot, 'app/sheets/calendar-event-detail.tsx'),
    'utf8'
  );
  assert.equal(detailSrc.includes("key: 'this_and_following'"), true);
  assert.equal(detailSrc.includes("key: 'entire_series'"), true);
  assert.equal(detailSrc.includes('hrmsApi.shareCalendarEvent('), true);
  assert.equal(detailSrc.includes('hrmsApi.revokeCalendarEventShare('), true);
  assert.equal(detailSrc.includes('/export/ics'), true);
  assert.equal(detailSrc.includes('formatReminderDeliveryDisplay('), true);
});
