import { test, expect, type Page, type Route } from "playwright/test";
import {
  E2E_TENANT_ALPHA,
  makeTestJwt,
  seedIsolatedAuthSession,
  type TestUserProfile,
} from "./helpers/test-fixtures";

const BASE = process.env.E2E_BASE_URL || "http://localhost:3000";

const ADMIN_FIXTURE: TestUserProfile = {
  id: "e2e-user-admin-p7",
  userId: "e2e-user-admin-p7",
  tenant_id: E2E_TENANT_ALPHA,
  tenantId: E2E_TENANT_ALPHA,
  full_name: "Arjun Rao (Admin)",
  email: "arjun.admin@p7-alpha.example",
  role: "TENANT_ADMIN",
  roles: ["TENANT_ADMIN", "HR_ADMIN", "SUPER_ADMIN"],
  permissions: ["*"],
  tenantSlug: "p7-alpha",
  tenantName: "P7 Alpha Corp",
} as TestUserProfile;

const PHASE7_ROUTES = [
  "/workflows",
  "/okr",
  "/analytics",
  "/training",
  "/hr/recruitment/candidates",
  "/hr/benefits",
  "/hr/compliance",
  "/hr/engagement",
];

async function mockExtendedApi(page: Page, opts?: { failWorkflows?: boolean; failAnalytics?: boolean }) {
  await page.route("**/api/**", async (route: Route) => {
    const url = route.request().url();
    if (url.includes("/auth/me") || url.includes("/session")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, user: ADMIN_FIXTURE, data: ADMIN_FIXTURE }),
      });
    }
    if (opts?.failWorkflows && /\/workflows\/dags/.test(url)) {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Simulated workflows 500" }),
      });
    }
    if (opts?.failAnalytics && /\/api\/employees|\/api\/v1\/hr\/payroll\/runs|\/api\/invoices/.test(url)) {
      return route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: "Simulated analytics 500" }),
      });
    }
    if (url.includes("/entitlements") || url.includes("/addons/status")) {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, enabled: true, entitled: true, addons: ["okr-performance", "posh-compliance", "benefits-admin", "smart-reports"] }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [], items: [], dags: [], objectives: [], summary: {}, courses: [], sessions: [] }),
    });
  });
}

test.describe("Phase 7 — Extended Enterprise Modules E2E Verification", () => {
  test("Unauthenticated access to extended enterprise routes blocks access cleanly", async ({ page }) => {
    for (const r of ["/workflows", "/okr", "/analytics", "/training", "/hr/compliance"]) {
      await page.goto(`${BASE}${r}`, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page
        .waitForFunction(
          () =>
            /\/login|\/auth/i.test(window.location.href) ||
            /sign in|log in|session expired|email address|password|unauthorized/i.test(
              document.body.innerText
            ),
          { timeout: 8_000 }
        )
        .catch(() => {});
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(/__next_error__/);
      const hasAuthGuard =
        /\/login|\/auth/i.test(page.url()) ||
        /sign in|log in|session expired|email|password|unauthorized/i.test(bodyText) ||
        bodyText.trim().length === 0;
      expect(hasAuthGuard, `Route ${r} should gate unauthenticated access`).toBe(true);
    }
  });

  test("Authenticated Phase 7 routes render without Next.js error overlays or uncaught page errors", async ({
    page,
    isMobile,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const jwt = makeTestJwt(ADMIN_FIXTURE);
    await seedIsolatedAuthSession(page, ADMIN_FIXTURE, jwt);
    await mockExtendedApi(page);

    for (const r of PHASE7_ROUTES) {
      await page.goto(`${BASE}${r}`, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page.waitForTimeout(400);
      const nextErr = await page.locator("#__next_error__, [data-nextjs-dialog]").count();
      expect(nextErr, `Next.js error overlay on ${r}`).toBe(0);
      if (isMobile) {
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2
        );
        expect(overflow, `Horizontal overflow on mobile ${r}`).toBe(false);
      }
    }

    expect(pageErrors, `Uncaught page errors: ${pageErrors.join(" | ")}`).toHaveLength(0);
  });

  test("Tab switching on /workflows, /okr, /analytics, /training does not crash or throw errors", async ({
    page,
  }) => {
    const jwt = makeTestJwt(ADMIN_FIXTURE);
    await seedIsolatedAuthSession(page, ADMIN_FIXTURE, jwt);
    await mockExtendedApi(page);

    for (const r of ["/workflows", "/okr", "/analytics", "/training"]) {
      await page.goto(`${BASE}${r}`, { waitUntil: "domcontentloaded", timeout: 25_000 });
      await page.waitForTimeout(500);
      const tabs = page.locator('[role="tab"]');
      const count = await tabs.count();
      if (count >= 2) {
        await tabs.nth(1).click();
        await page.waitForTimeout(250);
      }
      const nextErr = await page.locator("#__next_error__, [data-nextjs-dialog]").count();
      expect(nextErr, `Error after tab click on ${r}`).toBe(0);
    }
  });

  test("Simulated 500 on /workflows and /analytics keeps UI resilient without crashing", async ({ page }) => {
    const jwt = makeTestJwt(ADMIN_FIXTURE);
    await seedIsolatedAuthSession(page, ADMIN_FIXTURE, jwt);
    await mockExtendedApi(page, { failWorkflows: true, failAnalytics: true });

    await page.goto(`${BASE}/workflows`, { waitUntil: "domcontentloaded", timeout: 25_000 });
    await page.waitForTimeout(900);
    expect(await page.locator("body").innerText()).not.toMatch(/__next_error__/);

    await page.goto(`${BASE}/analytics`, { waitUntil: "domcontentloaded", timeout: 25_000 });
    await page.waitForTimeout(900);
    expect(await page.locator("body").innerText()).not.toMatch(/__next_error__/);
  });
});
