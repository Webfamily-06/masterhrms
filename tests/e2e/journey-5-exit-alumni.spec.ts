import { test, expect } from "playwright/test";
import {
  E2E_MODE,
  HR_ADMIN_FIXTURE,
  EMPLOYEE_FIXTURE,
  seedIsolatedAuthSession,
  attachIsolatedHrmsApi,
  createInitialMockState,
} from "./helpers/test-fixtures";

test.describe(`Journey 5 — Exit, F&F Settlement & Alumni RBAC [${E2E_MODE}]`, () => {
  test("HR Admin reviews resignation, transitions approval status, views F&F settlement & alumni roster", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, HR_ADMIN_FIXTURE);
    const state = createInitialMockState();
    await attachIsolatedHrmsApi(page, HR_ADMIN_FIXTURE, state);

    const exitPage = await page.goto("/hr/lifecycle/resignations", { waitUntil: "domcontentloaded" });
    expect(exitPage?.status()).toBeLessThan(400);
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);

    // Approve pending resignation
    const approved = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/lifecycle/resignations/res-seed-1/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comments: "Exit workflow initiated" }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe("approved");
    expect(approved.body.data.fnfSettlement.netPayable).toBe(145000);

    // Alumni directory accessible to HR Admin (tenant-scoped)
    const alumni = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/lifecycle/alumni");
      return { status: r.status, body: await r.json() };
    });
    expect(alumni.status).toBe(200);
    expect(alumni.body.data).toHaveLength(1);
    expect(alumni.body.data[0].status).toBe("terminated");
  });

  test("Standard Employee submits resignation cleanly but is blocked from other employees' F&F and HR alumni roster (403)", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, EMPLOYEE_FIXTURE);
    const state = createInitialMockState();
    await attachIsolatedHrmsApi(page, EMPLOYEE_FIXTURE, state);

    await page.goto("/me", { waitUntil: "domcontentloaded" });

    // Missing resignation reason rejected
    const badResign = await page.evaluate(async () => {
      const r = await fetch("/api/v1/me/exit/resignations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "" }),
      });
      return r.status;
    });
    expect(badResign).toBe(400);

    // Valid resignation submission creates pending record
    const okResign = await page.evaluate(async () => {
      const r = await fetch("/api/v1/me/exit/resignations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Relocating to new city", lastWorkingDay: "2027-03-01" }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(okResign.status).toBe(201);
    expect(okResign.body.data.status).toBe("pending");

    // Cross-employee F&F settlement and HR alumni roster strictly forbidden (403)
    const restricted = await page.evaluate(async () => {
      const fnf = await fetch("/api/v1/hr/exit/fnf/other-employee");
      const alumni = await fetch("/api/v1/hr/lifecycle/alumni");
      return { fnfStatus: fnf.status, alumniStatus: alumni.status };
    });
    expect(restricted.fnfStatus).toBe(403);
    expect(restricted.alumniStatus).toBe(403);
  });
});
