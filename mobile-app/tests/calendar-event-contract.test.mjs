import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');

test('HrMeetingsPanel sends organizerId and meetingDate without TS1382 syntax defects', () => {
  const panelSrc = fs.readFileSync(
    path.join(mobileRoot, 'components/hr/enterprise-addon-panels.tsx'),
    'utf8'
  );
  assert.equal(panelSrc.includes('organizerId: resolvedOrganizerId'), true);
  assert.equal(panelSrc.includes('meetingDate: toDateKey(startDt)'), true);
  assert.equal(panelSrc.includes("{'->'} Proposed:"), true);
});

test('calendar-event-form removes Asia/Kolkata hardcoding and hydrates Stage B event detail', () => {
  const formSrc = fs.readFileSync(
    path.join(mobileRoot, 'app/sheets/calendar-event-form.tsx'),
    'utf8'
  );
  assert.equal(formSrc.includes("timezone: 'Asia/Kolkata'"), false);
  assert.equal(formSrc.includes('hrmsApi.getCalendarEvent(String(params.eventId))'), true);
  assert.equal(formSrc.includes('<CalendarReminderEditor'), true);
  assert.equal(formSrc.includes('validateCalendarEventDraft('), true);
  assert.equal(formSrc.includes('normalizeCalendarConflicts(err.data)'), true);
});

test('calendar-event-detail supports Stage B hydration, attendee names, and scoped delete/cancel', () => {
  const detailSrc = fs.readFileSync(
    path.join(mobileRoot, 'app/sheets/calendar-event-detail.tsx'),
    'utf8'
  );
  assert.equal(detailSrc.includes('hrmsApi.getCalendarEvent(String(eventId))'), true);
  assert.equal(detailSrc.includes('s.recipientName || s.recipientEmail || s.recipientId'), true);
  assert.equal(detailSrc.includes("recurrenceScope === 'all_occurrences'"), true);
});
