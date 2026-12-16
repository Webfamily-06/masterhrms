import test from "node:test";
import assert from "node:assert/strict";
import {
  getDateKeyInTimeZone,
  isEventOnDayInTimeZone,
  formatTimeInTimeZone,
  resolveEffectiveTimeZone,
} from "../lib/calendar-helpers.ts";

test("buckets UTC late-evening events onto the correct local day in positive and negative timezones", () => {
  // 2026-06-15 20:00 UTC -> 2026-06-16 01:30 Asia/Kolkata, still 2026-06-15 16:00 America/New_York
  const event = {
    startDate: "2026-06-15T20:00:00.000Z",
    endDate: "2026-06-15T21:00:00.000Z",
    allDay: false,
    timezone: "UTC",
  };

  assert.equal(isEventOnDayInTimeZone(event, "2026-06-16", "Asia/Kolkata"), true);
  assert.equal(isEventOnDayInTimeZone(event, "2026-06-15", "Asia/Kolkata"), false);
  assert.equal(isEventOnDayInTimeZone(event, "2026-06-15", "America/New_York"), true);
  assert.equal(isEventOnDayInTimeZone(event, "2026-06-16", "America/New_York"), false);
});

test("preserves @db.Date UTC-midnight all-day events without shifting backward in UTC-negative timezones", () => {
  const holiday = {
    startDate: "2026-07-04T00:00:00.000Z",
    endDate: "2026-07-04T00:00:00.000Z",
    allDay: true,
    timezone: "America/Los_Angeles",
  };

  assert.equal(getDateKeyInTimeZone(holiday.startDate, "America/Los_Angeles", true), "2026-07-04");
  assert.equal(isEventOnDayInTimeZone(holiday, "2026-07-04", "America/Los_Angeles"), true);
  assert.equal(isEventOnDayInTimeZone(holiday, "2026-07-03", "America/Los_Angeles"), false);
});

test("spans multi-day events across every intermediate calendar day", () => {
  const multiDay = {
    startDate: "2026-08-10",
    endDate: "2026-08-12",
    allDay: true,
  };
  assert.equal(isEventOnDayInTimeZone(multiDay, "2026-08-10", "America/New_York"), true);
  assert.equal(isEventOnDayInTimeZone(multiDay, "2026-08-11", "America/New_York"), true);
  assert.equal(isEventOnDayInTimeZone(multiDay, "2026-08-12", "America/New_York"), true);
  assert.equal(isEventOnDayInTimeZone(multiDay, "2026-08-13", "America/New_York"), false);
});

test("resolves valid IANA timezones and falls back away from invalid zones without forcing Asia/Kolkata", () => {
  assert.equal(resolveEffectiveTimeZone("Invalid/Zone", "Europe/London"), "Europe/London");
  assert.equal(
    formatTimeInTimeZone("2026-06-15T14:30:00.000Z", "UTC").toLowerCase().includes("2:30"),
    true
  );
});
