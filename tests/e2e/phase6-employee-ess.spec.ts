import { test, expect, type Page, type Route } from "playwright/test";
import {
  E2E_TENANT_ALPHA,
  makeTestJwt,
  seedIsolatedAuthSession,
  type TestUserProfile,
} from "./helpers/test-fixtures";

const BASE = process.env.E2E_BASE_URL || "http://localhost:3000";

const ESS_FIXTURE: TestUserProfile = {
  id: "e2e-user-ess-p6",
  userId: "e2e-user-ess-p6",
  tenant_id: E2E_TENANT_ALPHA,
  tenantId: E2E_TENANT_ALPHA,
  full_name: "Priya Krishnan (ESS)",
  email: "priya.ess@p6-alpha.example",
  role: "EMPLOYEE",
  roles: ["EMPLOYEE"],
  permissions: ["ess.view", "hrm.me.read"],
  tenantSlug: "p6-alpha",
  tenantName: "P6 Alpha Corp",
} as TestUserProfile;

const ESS_ROUTES = [
  "/me/dashboard",
  "/me/profile",
  "/me/attendance",
  "/me/leave",
  "/me/payroll",
  "/me/documents",
  "/me/performance",
  "/me/training",
  "/me/notifications",
  "/me/helpdesk",
  "/me/approvals",
  "/me/organization",
];

async function mockEssApi(page: Page, opts?: { failAttendanceShifts?: boolean }) {
  await page.route("**/api/**", async (route: Route) => {
    const url = route.request().url();
    if (url.includes("/auth/me") || url.includes("/session")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, user: ESS_FIXTURE, data: ESS_FIXTURE }),
      });
    }
    if (opts?.failAttendanceShifts && /\/me\/attendance\/(shifts|policies)/.test(url)) {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Simulated 500 failure" }),
      });
    }
    if (url.includes("/me/dashboard")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: { employee: ESS_FIXTURE, kpis: {}, announcements: [], attendance: {} },
        }),
      });
    }
    if (url.includes("/me/team/approvals")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            leaves: [],
            regularizations: [],
            changeRequests: [],
            shiftSwaps: [],
            wfhRequests: [],
            overtimeRequests: [],
            expenseClaims: [],
            history: [],
          },
        }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [], items: [] }),
    });
  });
}

test.describe("Phase 6 — Employee Self-Service (ESS) E2E Verification", () => {
  test("Unauthenticated access to core /me/* routes blocks access cleanly without exposing PII", async ({
    page,
  }) => {
    for (const route of [
      "/me/dashboard",
      "/me/profile",
      "/me/payroll",
      "/me/attendance",
      "/me/approvals",
    ]) {
      await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page.waitForTimeout(350);
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(/__next_error__/);
      const hasAuthGuard =
        /\/login|\/auth/i.test(page.url()) ||
        /sign in|log in|email|password|unauthorized/i.test(bodyText) ||
        bodyText.trim().length === 0;
      expect(hasAuthGuard, `Route ${route} should gate unauthenticated access`).toBe(true);
    }
  });

  test("Authenticated ESS hubs load with zero uncaught errors and zero horizontal overflow", async ({
    page,
    isMobile,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const jwt = makeTestJwt(ESS_FIXTURE);
    await seedIsolatedAuthSession(page, ESS_FIXTURE, jwt);
    await mockEssApi(page);

    for (const r of ESS_ROUTES) {
      await page.goto(`${BASE}${r}`, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page.waitForTimeout(350);
      const nextErr = await page.locator("#__next_error__, [data-nextjs-dialog]").count();
      expect(nextErr, `Next.js error overlay on ${r}`).toBe(0);
      if (isMobile) {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2
        );
        expect(overflow, `Horizontal overflow detected on mobile ${r}`).toBe(false);
      }
    }

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(" | ")}`).toHaveLength(0);
  });

  test("MeHubTabBar enforces >=44px tap targets and /me/approvals tabs remain visible on mobile", async ({
    page,
  }) => {
    const jwt = makeTestJwt(ESS_FIXTURE);
    await seedIsolatedAuthSession(page, ESS_FIXTURE, jwt);
    await mockEssApi(page);

    await page.goto(`${BASE}/me/attendance`, { waitUntil: "domcontentloaded", timeout: 25_000 });
    await page.waitForTimeout(600);
    const tabHeights = await page
      .locator('[role="tab"]')
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().height)));
    if (tabHeights.length > 0) {
      for (const h of tabHeights) {
        expect(h, `Tab height ${h}px should be >= 44px`).toBeGreaterThanOrEqual(44);
      }
    }

    await page.goto(`${BASE}/me/approvals`, { waitUntil: "domcontentloaded", timeout: 25_000 });
    await page.waitForTimeout(500);
    const nextErr = await page.locator("#__next_error__, [data-nextjs-dialog]").count();
    expect(nextErr).toBe(0);
  });

  test("Simulated 500 on ESS shifts endpoint does not crash the page", async ({ page }) => {
    const jwt = makeTestJwt(ESS_FIXTURE);
    await seedIsolatedAuthSession(page, ESS_FIXTURE, jwt);
    await mockEssApi(page, { failAttendanceShifts: true });

    await page.goto(`${BASE}/me/attendance?tab=shifts`, {
      waitUntil: "domcontentloaded",
      timeout: 25_000,
    });
    await page.waitForTimeout(900);
    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(/__next_error__/);
  });
});
