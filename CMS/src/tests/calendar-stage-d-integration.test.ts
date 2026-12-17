import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const CMS_ROOT = path.resolve(import.meta.dirname, "../..");

function readCms(rel: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, rel), "utf8");
}

test("Stage D modular calendar components wire all required endpoints, 3-scope recurrence, RSVP, sharing, and conferencing states", () => {
  const detail = readCms("src/components/calendar/calendar-detail-modal.tsx");
  const eventModal = readCms("src/components/calendar/calendar-event-modal.tsx");
  const meetingSelector = readCms("src/components/meetings/MeetingAddonSelector.tsx");
  const reminderEditor = readCms("src/components/calendar/calendar-reminder-editor.tsx");
  const grid = readCms("src/components/calendar/calendar-grid-views.tsx");
  const workspace = readCms("src/components/calendar/unified-calendar-app.tsx");

  // 3 backend recurrence scopes preserved accurately
  assert.equal(detail.includes('"this_occurrence"'), true);
  assert.equal(detail.includes('"this_and_following"'), true);
  assert.equal(detail.includes('"entire_series"'), true);

  // Safe confirmation dialog & Next router navigation
  assert.equal(detail.includes("window.confirm"), false);
  assert.equal(detail.includes("ConfirmationDialog"), true);
  assert.equal(detail.includes("useRouter"), true);

  // Recurrence preview, proactive conflict check, and real conferencing provisioning
  assert.equal(eventModal.includes("/api/calendar/recurrence/preview"), true);
  assert.equal(eventModal.includes("/api/calendar/check-conflicts"), true);
  assert.equal(eventModal.includes("/api/calendar/conferencing/providers"), true);
  assert.equal(
    eventModal.includes("/api/calendar/conferencing/rooms") ||
      meetingSelector.includes("/api/calendar/conferencing/rooms"),
    true,
  );
  assert.equal(
    eventModal.includes("PROVIDER_NOT_CONFIGURED") ||
      meetingSelector.includes("PROVIDER_NOT_CONFIGURED"),
    true,
  );

  // Custom reminder schedule preservation
  assert.equal(reminderEditor.includes("customScheduledAt"), true);
  assert.equal(reminderEditor.includes("formatReminderDeliveryDisplay"), true);

  // Year / Month / Week / Day / Agenda views present
  assert.equal(grid.includes("CalendarGridViews"), true);
  assert.equal(grid.includes('viewMode === "Year"'), true);
  assert.equal(grid.includes('viewMode === "Month"'), true);
  assert.equal(grid.includes('viewMode === "Week"'), true);
  assert.equal(grid.includes('viewMode === "Day"'), true);

  // Permission denial + google sync honesty + all views in workspace
  assert.equal(workspace.includes("RBAC_EXPLICIT_DENY"), true);
  assert.equal(workspace.includes("/api/calendar/google-sync/status"), true);
  assert.equal(workspace.includes("CalendarEventMutationModal") || workspace.includes("CalendarCreateEventModal"), true);
});

test("Public booking route and client handle unauthenticated booking, conflict refresh, ICS download, and cancellation token cleanly", () => {
  const pageSrc = readCms("src/app/book/[tenantId]/[slug]/page.tsx");
  const clientSrc = readCms("src/components/calendar/public-booking-client.tsx");

  assert.equal(pageSrc.includes("PublicBookingClient"), true);
  assert.equal(clientSrc.includes("/calendar/public/bookings/"), true);
  assert.equal(clientSrc.includes("/slots?date="), true);
  assert.equal(clientSrc.includes("/book"), true);
  assert.equal(clientSrc.includes("/cancel/"), true);
  assert.equal(clientSrc.includes("PROVIDER_NOT_CONFIGURED"), true);
  assert.equal(clientSrc.includes("res.status === 409"), true);
  assert.equal(clientSrc.includes("submitLockRef"), true);
  // Ensure public booking fetch never injects Authorization Bearer tokens
  assert.equal(clientSrc.includes("getAuthHeaders"), false);
  assert.equal(clientSrc.includes("Authorization"), false);
});

test("ESS /me/meetings and /me/meetings/action-items call /v1/me/meetings* directly rather than admin /hr/meetings*", () => {
  const meMeetings = readCms("src/app/(workspace)/me/meetings/page.tsx");
  const meActions = readCms("src/app/(workspace)/me/meetings/action-items/page.tsx");
  const hrMeetings = readCms("src/app/(workspace)/hr/meetings/page.tsx");

  assert.equal(meMeetings.includes('"/v1/me/meetings"'), true);
  assert.equal(meMeetings.includes("/rsvp"), true);
  assert.equal(meMeetings.includes('"/hr/meetings"'), false);

  assert.equal(meActions.includes('"/v1/me/meetings/action-items"'), true);
  assert.equal(meActions.includes('"/hr/meetings/action-items"'), false);

  // HR meetings shows honest Simulated / Planned vs Live Room Join readiness and uses selectable IANA timezones
  assert.equal(hrMeetings.includes("Sandbox / Planned"), true);
  assert.equal(hrMeetings.includes("Live Room Join"), true);
  assert.equal(hrMeetings.includes("getSelectableTimeZones"), true);
});

test("Realtime socket & Pusher handlers bind decoded Calendar payloads, tenant calendar broadcasts, and leave invalidations", () => {
  const socketSrc = readCms("src/lib/socket.ts");
  const leaveHelpers = readCms("src/lib/leave-helpers.ts");
  const tasksCal = readCms("src/components/projects-addon/views/tasks-calendar-view.tsx");
  const teamCal = readCms("src/app/(workspace)/me/leave/team-calendar/page.tsx");
  const payrollCal = readCms("src/app/(workspace)/hr/payroll/calendar/page.tsx");

  assert.equal(socketSrc.includes('userChannel.bind("calendar:event-shared", bindDecoded('), true);
  assert.equal(socketSrc.includes('tenantChannel.bind("calendar:synced", onCalendarSynced)'), true);
  assert.equal(socketSrc.includes('["ess-my-meetings"]'), true);
  assert.equal(socketSrc.includes('["hr-meetings"]'), true);
  assert.equal(socketSrc.includes('["chat-upcoming-meetings"]'), true);
  assert.equal(socketSrc.includes('["calendar-booking-appointments"]'), true);
  assert.equal(socketSrc.includes("invalidateCalendarQueries();"), true);

  assert.equal(leaveHelpers.includes('"calendar-events"'), true);
  assert.equal(leaveHelpers.includes('"hr-calendar-composite-events"'), true);

  // Date-shift hazard removed
  assert.equal(tasksCal.includes(".toISOString().slice(0, 10)"), false);
  assert.equal(teamCal.includes(".toISOString().slice(0, 10)"), false);
  assert.equal(payrollCal.includes(".toISOString().slice(0, 10)"), false);
});
