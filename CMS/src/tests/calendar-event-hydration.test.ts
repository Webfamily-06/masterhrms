import test from "node:test";
import assert from "node:assert/strict";
import { parseRRuleToFormState, unwrapSharesResponse } from "../lib/calendar-helpers.ts";

test("parses WEEKLY RRULE with BYDAY and COUNT for edit form hydration", () => {
  const parsed = parseRRuleToFormState("RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=12");
  assert.deepEqual(parsed, {
    recurrenceFreq: "WEEKLY",
    recurrenceEndType: "count",
    recurrenceUntil: "",
    recurrenceCount: 12,
    recurrenceWeekdays: ["MO", "WE", "FR"],
  });
});

test("parses DAILY RRULE with UNTIL timestamp for edit form hydration", () => {
  const parsed = parseRRuleToFormState("FREQ=DAILY;UNTIL=20260831T235959Z");
  assert.deepEqual(parsed, {
    recurrenceFreq: "DAILY",
    recurrenceEndType: "until",
    recurrenceUntil: "2026-08-31",
    recurrenceCount: 10,
    recurrenceWeekdays: [],
  });
});

test("unwraps Stage B nested { data: { shares } } envelopes and legacy { shares } envelopes", () => {
  const share = {
    id: "sh-1",
    recipientId: "usr-2",
    recipientName: "Asha Rao",
    permission: "edit",
    rsvpStatus: "accepted",
  };
  assert.deepEqual(unwrapSharesResponse({ success: true, data: { shares: [share] } }), [share]);
  assert.deepEqual(unwrapSharesResponse({ shares: [share] }), [share]);
  assert.deepEqual(unwrapSharesResponse({ data: [share] }), [share]);
  assert.deepEqual(unwrapSharesResponse({}), []);
});
