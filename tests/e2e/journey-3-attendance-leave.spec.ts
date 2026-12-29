import { test, expect } from "playwright/test";
import {
  E2E_MODE,
  HR_ADMIN_FIXTURE,
  EMPLOYEE_FIXTURE,
  seedIsolatedAuthSession,
  attachIsolatedHrmsApi,
  createInitialMockState,
} from "./helpers/test-fixtures";

test.describe(`Journey 3 — Attendance & Leave Lifecycle [${E2E_MODE}]`, () => {
  test("Employee inspects attendance view, validates regularization input, and submits leave application", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, EMPLOYEE_FIXTURE);
    const state = createInitialMockState();
    await attachIsolatedHrmsApi(page, EMPLOYEE_FIXTURE, state);

    const attRes = await page.goto("/me/attendance", { waitUntil: "domcontentloaded" });
    expect(attRes?.status()).toBeLessThan(400);
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);

    // Reject blank regularization reason
    const invalidReg = await page.evaluate(async () => {
      const r = await fetch("/api/v1/me/attendance/regularizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date: "2026-12-28", reason: "No" }),
      });
      return r.status;
    });
    expect(invalidReg).toBe(400);

    // Navigate to ESS leave applications and submit a valid leave request
    const leavePage = await page.goto("/me/leave/applications", { waitUntil: "domcontentloaded" });
    expect(leavePage?.status()).toBeLessThan(400);

    const submitted = await page.evaluate(async () => {
      const r = await fetch("/api/v1/me/leave/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leaveTypeId: "lt-cl",
          startDate: "2027-02-10",
          endDate: "2027-02-11",
          days: 2,
          reason: "Personal travel",
        }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.status).toBe("pending");
  });

  test("HR Admin enforces rejection reason requirement and transitions leave status cleanly", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, HR_ADMIN_FIXTURE);
    const state = createInitialMockState();
    await attachIsolatedHrmsApi(page, HR_ADMIN_FIXTURE, state);

    const hrLeaveRes = await page.goto("/hr/leave/applications", { waitUntil: "domcontentloaded" });
    expect(hrLeaveRes?.status()).toBeLessThan(400);

    // Reject without reason must return 400
    const rejectNoReason = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/leave/applications/lv-seed-1/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reject" }),
      });
      return r.status;
    });
    expect(rejectNoReason).toBe(400);

    // Approve transitions status to approved
    const approved = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/leave/applications/lv-seed-1/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", comments: "Approved for E2E test" }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe("approved");
  });
});
