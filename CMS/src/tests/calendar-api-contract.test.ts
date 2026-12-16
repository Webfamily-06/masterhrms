import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { hasElevatedCalendarAccess, isCompositeReadOnlyEvent } from "../lib/calendar-helpers.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const cmsRoot = path.resolve(__dirname, "..");

test("employees without HR/admin roles never resolve elevated HR composite access", () => {
  assert.equal(hasElevatedCalendarAccess({ role: "employee", roles: ["employee"] }, null), false);
  assert.equal(hasElevatedCalendarAccess({ role: "hr_manager" }, null), true);
  assert.equal(
    hasElevatedCalendarAccess(
      { role: "employee", permissions: [{ code: "hrm.events.view", effect: "DENY" }] },
      null
    ),
    false
  );
});

test("composite events from external modules are flagged read-only while calendar events remain mutable", () => {
  assert.equal(isCompositeReadOnlyEvent({ sourceDomain: "holiday" }), true);
  assert.equal(isCompositeReadOnlyEvent({ sourceDomain: "todo" }), true);
  assert.equal(isCompositeReadOnlyEvent({ sourceDomain: "calendar" }), false);
  assert.equal(isCompositeReadOnlyEvent({ sourceDomain: undefined }), false);
});

test("hr/meetings/page.tsx uses /book route instead of exposing raw /api/calendar/public JSON URL", () => {
  const meetingsSrc = fs.readFileSync(
    path.join(cmsRoot, "app/(workspace)/hr/meetings/page.tsx"),
    "utf8"
  );
  assert.equal(meetingsSrc.includes("/api/calendar/public/bookings/"), false);
  assert.equal(meetingsSrc.includes("`/book/${tenantId || \":tenantId\"}/${bt.slug}`"), true);
});

test("mail-utility-panel.tsx uses canonical team/organization visibility instead of shared/public", () => {
  const mailPanelSrc = fs.readFileSync(
    path.join(cmsRoot, "components/email/mail-utility-panel.tsx"),
    "utf8"
  );
  assert.equal(mailPanelSrc.includes('"private" | "shared" | "public"'), false);
  assert.equal(mailPanelSrc.includes('"private" | "team" | "organization"'), true);
});

test("WorkspaceShell includes /hr/calendar in command search and guards /tenant/calendar", () => {
  const shellSrc = fs.readFileSync(
    path.join(cmsRoot, "components/layout/WorkspaceShell.tsx"),
    "utf8"
  );
  assert.equal(shellSrc.includes('url: "/hr/calendar"'), true);
  assert.equal(shellSrc.includes('"/tenant/calendar",'), true);
});
