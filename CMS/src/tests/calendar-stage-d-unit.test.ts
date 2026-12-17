import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCalendarEventDraft,
  formatReminderDeliveryDisplay,
  buildRRuleString,
  parseRRuleInterval,
  parseRRuleToFormState,
  getTimeHmInTimeZone,
  parseTimeMinutesInTimeZone,
  getEventDaySlotMetrics,
  buildYearMonthGrid,
  hasElevatedCalendarAccess,
  isExplicitPermissionDenied,
  canOverrideSchedulingConflicts,
  validatePublicBookingForm,
  normalizeConflictPayload,
  formatTimeHm12h,
  zonedWallClockToIso,
} from "../lib/calendar-helpers.ts";

test("validateCalendarEventDraft rejects empty title, past date, inverted times, invalid timezone, and bad custom reminder", () => {
  const err1 = validateCalendarEventDraft({
    title: "   ",
    date: "2026-05-01",
    endDate: "2026-05-01",
    startTime: "10:00",
    endTime: "11:00",
    allDay: false,
    timezone: "Not/A_Zone",
    minDateYmd: "2026-05-10",
    recurrenceFreq: "WEEKLY",
    recurrenceEndType: "count",
    recurrenceUntil: "",
    recurrenceCount: 999,
    reminders: [{ customScheduledAt: "not-a-date" }],
  });

  assert.ok(err1.title);
  assert.ok(err1.date);
  assert.ok(err1.timezone);
  assert.ok(err1.recurrence);
  assert.ok(err1.reminders);

  const err2 = validateCalendarEventDraft({
    title: "Valid Title",
    date: "2026-06-15",
    endDate: "2026-06-14",
    startTime: "14:00",
    endTime: "15:00",
    allDay: false,
    timezone: "America/New_York",
    recurrenceFreq: "none",
    recurrenceEndType: "never",
    recurrenceUntil: "",
    recurrenceCount: 1,
    reminders: [],
  });
  assert.ok(err2.endDate);
  assert.ok(err2.time);

  const futureDate = "2099-07-01";
  const ok = validateCalendarEventDraft({
    title: "All Hands",
    date: futureDate,
    endDate: "2099-07-02",
    startTime: "22:00",
    endTime: "01:00",
    allDay: false,
    timezone: "Asia/Tokyo",
    minDateYmd: "2026-01-01",
    recurrenceFreq: "DAILY",
    recurrenceEndType: "until",
    recurrenceUntil: "2099-07-10",
    recurrenceCount: 5,
    reminders: [{ minutesBefore: 15, customScheduledAt: "2099-07-01T21:00:00" }],
  });
  assert.deepEqual(ok, {});
});

test("buildRRuleString & parseRRuleInterval support INTERVAL while keeping parseRRuleToFormState 5-key shape", () => {
  const rrule = buildRRuleString("WEEKLY", "count", "", 8, ["MO", "WE"], 2);
  assert.equal(rrule, "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=8");
  assert.equal(parseRRuleInterval(rrule), 2);
  assert.equal(parseRRuleInterval("FREQ=DAILY"), 1);

  const parsed = parseRRuleToFormState(rrule);
  assert.deepEqual(parsed, {
    recurrenceFreq: "WEEKLY",
    recurrenceEndType: "count",
    recurrenceUntil: "",
    recurrenceCount: 8,
    recurrenceWeekdays: ["MO", "WE"],
  });
});

test("formatReminderDeliveryDisplay accurately reflects dispatched, retryable, failed, processing, and scheduled states", () => {
  assert.deepEqual(
    formatReminderDeliveryDisplay({
      status: "dispatched",
      dispatchedAt: "2026-06-01T09:00:00Z",
      channelStatus: { email: "sent", in_app: "sent" },
    }),
    { overallLabel: "Delivered", overallTone: "success", emailStatus: "sent", inAppStatus: "sent" }
  );

  // If dispatched status lacks dispatchedAt, do not claim Delivered
  assert.equal(
    formatReminderDeliveryDisplay({ status: "dispatched", dispatchedAt: null }).overallLabel,
    "Scheduled"
  );
  assert.equal(
    formatReminderDeliveryDisplay({ status: "retryable_failure" }).overallTone,
    "warning"
  );
  assert.equal(formatReminderDeliveryDisplay({ status: "failed" }).overallTone, "error");
  assert.equal(formatReminderDeliveryDisplay({ status: "processing" }).overallLabel, "Delivering");
});

test("timezone hourly grid metrics bucket events accurately across multi-day and overnight spans", () => {
  const iso = "2026-06-10T14:30:00Z";
  assert.equal(getTimeHmInTimeZone(iso, "UTC"), "14:30");
  assert.equal(parseTimeMinutesInTimeZone(iso, "UTC"), 14 * 60 + 30);

  const singleMetrics = getEventDaySlotMetrics(
    { startDate: "2026-06-10T09:30:00Z", endDate: "2026-06-10T11:00:00Z" },
    "2026-06-10",
    "UTC"
  );
  assert.equal(singleMetrics.startMinutes, 9 * 60 + 30);
  assert.equal(singleMetrics.endMinutes, 11 * 60);

  // Overnight multi-day event: Day 1 starts at 22:00 through 24:00; Day 2 runs 00:00 to 02:30
  const day1 = getEventDaySlotMetrics(
    { startDate: "2026-06-10T22:00:00Z", endDate: "2026-06-11T02:30:00Z" },
    "2026-06-10",
    "UTC"
  );
  assert.equal(day1.startMinutes, 22 * 60);
  assert.equal(day1.endMinutes, 24 * 60);

  const day2 = getEventDaySlotMetrics(
    { startDate: "2026-06-10T22:00:00Z", endDate: "2026-06-11T02:30:00Z" },
    "2026-06-11",
    "UTC"
  );
  assert.equal(day2.startMinutes, 0);
  assert.equal(day2.endMinutes, 150);

  const yearGrid = buildYearMonthGrid(
    2026,
    [{ startDate: "2026-06-10T00:00:00Z", allDay: true }],
    "America/Los_Angeles"
  );
  assert.equal(yearGrid.length, 12);
  const juneDay10 = yearGrid[5].days.find((d) => d.dateKey === "2026-06-10");
  assert.equal(juneDay10?.eventCount, 1);
});

test("RBAC helpers honor explicit DENY overrides, custom role permissions, and conflict override rules", () => {
  const hrAdmin = { roles: ["hr_admin"], permissions: ["hrm.events.view", "hrm.events.manage"] };
  assert.equal(hasElevatedCalendarAccess(hrAdmin, null), true);
  assert.equal(canOverrideSchedulingConflicts(hrAdmin, null), true);

  const explicitDenyAdmin = {
    roles: ["hr_admin"],
    permissions: [{ code: "hrm.events.view", effect: "DENY" }],
  };
  assert.equal(isExplicitPermissionDenied("hrm.events.view", explicitDenyAdmin, null), true);
  assert.equal(hasElevatedCalendarAccess(explicitDenyAdmin, null), false);

  const deniedPermsArrayUser = {
    roles: ["tenant_admin"],
    deniedPermissions: ["hrm.events.view"],
  };
  assert.equal(isExplicitPermissionDenied("hrm.events.view", deniedPermsArrayUser, null), true);
  assert.equal(hasElevatedCalendarAccess(deniedPermsArrayUser, null), false);

  const employee = { roles: ["employee"], permissions: ["ess.view"] };
  assert.equal(hasElevatedCalendarAccess(employee, null), false);
  assert.equal(canOverrideSchedulingConflicts(employee, null), false);

  const customAllowed = { roles: ["custom_coordinator"], permissions: ["hrm.events.view"] };
  assert.equal(hasElevatedCalendarAccess(customAllowed, null), true);
  assert.equal(canOverrideSchedulingConflicts(customAllowed, null), false);
});

test("validatePublicBookingForm & normalizeConflictPayload enforce integrity contracts", () => {
  const invalid = validatePublicBookingForm({
    dateYmd: "",
    startTime: "",
    inviteeName: " ",
    inviteeEmail: "not-an-email",
  });
  assert.ok(invalid.dateYmd);
  assert.ok(invalid.startTime);
  assert.ok(invalid.inviteeName);
  assert.ok(invalid.inviteeEmail);

  const valid = validatePublicBookingForm({
    dateYmd: "2026-08-01",
    startTime: "10:30",
    inviteeName: "Jordan Lee",
    inviteeEmail: "jordan@example.com",
  });
  assert.deepEqual(valid, {});

  assert.equal(normalizeConflictPayload({}), null);
  const normalized = normalizeConflictPayload({
    response: {
      data: {
        conflicts: {
          attendeeConflicts: [{ userId: "u1", name: "Pat", conflictingTitle: "Standup" }],
          roomConflict: { roomId: "r1", roomName: "Boardroom A", conflictingTitle: "Review" },
        },
      },
    },
  });
  assert.equal(normalized?.hasConflict, true);
  assert.equal(normalized?.attendeeConflicts?.length, 1);
  assert.equal(normalized?.roomConflicts?.length, 1);
});

test("formatTimeHm12h renders 12-hour AM/PM labels and zonedWallClockToIso resolves tenant wall clock accurately", () => {
  assert.equal(formatTimeHm12h("00:05"), "12:05 AM");
  assert.equal(formatTimeHm12h("12:00"), "12:00 PM");
  assert.equal(formatTimeHm12h("14:30"), "2:30 PM");

  // 2026-12-17 02:30 PM IST (Asia/Kolkata = UTC+05:30) -> 09:00:00.000Z
  assert.equal(zonedWallClockToIso("2026-12-17", "14:30", "Asia/Kolkata"), "2026-12-17T09:00:00.000Z");
  // 2026-12-17 09:30 AM EST (America/New_York = UTC-05:00 in Dec) -> 14:30:00.000Z
  assert.equal(zonedWallClockToIso("2026-12-17", "09:30", "America/New_York"), "2026-12-17T14:30:00.000Z");
});
