import { test, expect } from "playwright/test";
import {
  E2E_MODE,
  HR_ADMIN_FIXTURE,
  EMPLOYEE_FIXTURE,
  seedIsolatedAuthSession,
  attachIsolatedHrmsApi,
  createInitialMockState,
} from "./helpers/test-fixtures";

test.describe(`Journey 1 — Employee Onboarding [${E2E_MODE}]`, () => {
  test("Public /register stays feature-gated and fails closed by default (FIX-041)", async ({
    page,
  }) => {
    await attachIsolatedHrmsApi(page, null);
    const res = await page.goto("/register", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(400);
    await expect(page.locator("[data-testid='registration-disabled-card']")).toBeVisible({
      timeout: 15_000,
    });
  });

  test("HR Admin validates required onboarding fields, submits onboarding record, and observes pending status", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, HR_ADMIN_FIXTURE);
    const state = createInitialMockState();
    await attachIsolatedHrmsApi(page, HR_ADMIN_FIXTURE, state);

    await page.goto("/hr/lifecycle/probation", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);

    // Verify required-field rejection on onboarding API
    const invalidRes = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ candidateName: "" }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(invalidRes.status).toBe(400);
    expect(invalidRes.body.error).toMatch(/required/i);

    // Verify valid onboarding initiation creates pending record
    const createRes = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateName: "Meera Nair",
          email: "meera.nair@cb5-alpha.example",
          department: "Engineering",
          designation: "Backend Engineer",
          joiningDate: "2027-02-01",
        }),
      });
      return { status: r.status, body: await r.json() };
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe("pending");
    expect(createRes.body.data.candidateName).toBe("Meera Nair");
  });

  test("Unauthorized standard employee cannot initiate restricted HR onboarding operations", async ({
    page,
    context,
  }) => {
    await seedIsolatedAuthSession(context, EMPLOYEE_FIXTURE);
    await attachIsolatedHrmsApi(page, EMPLOYEE_FIXTURE);

    await page.goto("/me", { waitUntil: "domcontentloaded" });
    const forbidden = await page.evaluate(async () => {
      const r = await fetch("/api/v1/hr/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateName: "Unauthorized Hire",
          email: "unauth@cb5-alpha.example",
        }),
      });
      return r.status;
    });
    expect(forbidden).toBe(403);
  });
});
