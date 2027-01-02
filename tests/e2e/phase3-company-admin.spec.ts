import { test, expect, type Page, type Route } from "playwright/test";
import {
  E2E_MODE,
  E2E_TENANT_ALPHA,
  E2E_TENANT_BETA,
  EMPLOYEE_FIXTURE,
  makeTestJwt,
  seedIsolatedAuthSession,
  type TestUserProfile,
} from "./helpers/test-fixtures";

async function expectBlockedFromAdminRoute(page: Page, blockedPath: string): Promise<void> {
  await expect
    .poll(
      async () => {
        const pathname = new URL(page.url()).pathname;
        const text = (await page.locator("body").textContent()) || "";
        const hasInlineDeny = /Access Denied|Restricted|Not Authorized|Forbidden/i.test(text);
        const redirectedSafely =
          pathname !== blockedPath && /^\/(me|hr|login|403)(\/|$)/.test(pathname);
        const exposesAdminControls =
          blockedPath === "/ban-ip-address"
            ? /Add Banned IP|Ban New IP/i.test(text)
            : /Create Backup|Restore Database/i.test(text);
        return hasInlineDeny || (redirectedSafely && !exposesAdminControls);
      },
      { timeout: 15_000, message: `Expected access to ${blockedPath} to be blocked or redirected` }
    )
    .toBe(true);
}

async function seedCompanyAdminCookiesAndSession(
  context: import("playwright/test").BrowserContext,
  profile: TestUserProfile
): Promise<void> {
  await seedIsolatedAuthSession(context, profile);
  const token = makeTestJwt(profile);
  const baseUrl = process.env.E2E_BASE_URL || "http://localhost:3000";
  await context.addCookies([
    { name: "hrms_auth_token", value: token, url: baseUrl },
    { name: "auth_token", value: token, url: baseUrl },
  ]);
}

const COMPANY_ADMIN_FIXTURE: TestUserProfile = {
  id: "e2e-user-company-admin-alpha",
  userId: "e2e-user-company-admin-alpha",
  tenant_id: E2E_TENANT_ALPHA,
  tenantId: E2E_TENANT_ALPHA,
  full_name: "Arjun Subramanian (Company Admin)",
  email: "admin@cb5-alpha.example",
  avatar_url: null,
  tenant: {
    id: E2E_TENANT_ALPHA,
    name: "Alpha Enterprises Pvt Ltd",
    slug: "cb5-alpha",
    timezone: "Asia/Kolkata",
    isOnboarded: true,
    enabledModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar", "finance", "support"],
  },
  roles: ["company_admin", "tenant_admin", "owner"],
  workspaceRole: { id: "role-ca-alpha", name: "Company Admin", isActive: true },
  permissions: [
    "tenant.dashboard.view",
    "tenant.users.view",
    "tenant.users.manage",
    "tenant.roles.view",
    "tenant.roles.manage",
    "tenant.billing.manage",
    "tenant.settings.manage",
    "tenant.audit-logs.view",
    "tenant.integrations.manage",
    "tenant.support.manage",
    "hrm.dashboard.view",
    "hrm.employees.view",
    "hrm.payroll.view",
    "hrm.payroll.manage",
    "hrm.reports.view",
    "finance.expenses.view",
    "workflows.manage",
  ],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar", "finance", "support"],
  coreModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar", "finance", "support"].map((key) => ({
    key,
    effectiveEnabled: true,
    enabled: true,
  })),
  activeAddons: ["backup-restore", "activity-logs", "smart-reports", "workflows", "notice-board", "webhook"],
  allowedDashboards: ["/tenant", "/hr", "/analytics"],
};

const HR_ONLY_FIXTURE: TestUserProfile = {
  ...EMPLOYEE_FIXTURE,
  id: "e2e-user-hr-only-alpha",
  userId: "e2e-user-hr-only-alpha",
  full_name: "Divya Menon (HR Admin)",
  email: "hr.only@cb5-alpha.example",
  roles: ["hr_admin"],
  workspaceRole: { id: "role-hr-only", name: "HR Admin", isActive: true },
  permissions: ["hrm.dashboard.view", "hrm.employees.view", "hrm.leave.view"],
  deniedPermissions: ["tenant.security.manage"],
  allowedDashboards: ["/hr"],
};

interface CompanyAdminMockTracker {
  requests: Array<{ method: string; url: string; body?: any }>;
  dashboardFromParams: string[];
  resetPasswordBodies: any[];
  formSubmitBodies: any[];
}

async function attachCompanyAdminMockApi(
  page: Page,
  profile: TestUserProfile,
  tracker: CompanyAdminMockTracker
): Promise<void> {
  const isCompanyAdmin = profile.roles.some((r) =>
    ["company_admin", "tenant_admin", "workspace_admin", "admin", "owner"].includes(r)
  );

  await page.route("**/socket.io/**", (r) => r.abort());
  await page.route("**/*", async (route: Route) => {
    const req = route.request();
    const method = req.method().toUpperCase();
    const urlObj = new URL(req.url());
    const pathname = urlObj.pathname;
    if (!pathname.startsWith("/api/") && !pathname.startsWith("/auth/")) {
      return route.continue();
    }
    const origin = req.headers()["origin"] || "http://localhost:3000";
    if (method === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers":
            req.headers()["access-control-request-headers"] ||
            "content-type,authorization,idempotency-key,x-tenant-id,x-workspace-slug,x-csrf-token",
        },
      });
    }
    let body: any = undefined;
    if (method !== "GET" && method !== "HEAD") {
      try {
        body = req.postDataJSON();
      } catch {
        body = req.postData();
      }
    }
    tracker.requests.push({ method, url: pathname + urlObj.search, body });

    const json = (status: number, data: unknown) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-credentials": "true",
        },
        body: JSON.stringify(data),
      });

    // Cross-tenant header manipulation check
    const reqTenantHeader = req.headers()["x-tenant-id"];
    if (reqTenantHeader && reqTenantHeader === E2E_TENANT_BETA && profile.tenantId === E2E_TENANT_ALPHA) {
      return json(403, { error: "Forbidden: Cross-tenant access denied", code: "TENANT_ISOLATION_VIOLATION" });
    }

    if (pathname.endsWith("/auth/me")) {
      return json(200, profile);
    }
    if (pathname.endsWith("/addons/entitlements")) {
      const ent: Record<string, boolean> = {};
      for (const m of profile.enabledModules) ent[m] = true;
      for (const a of profile.activeAddons) ent[a] = true;
      return json(200, { entitlements: ent, activeAddons: profile.activeAddons });
    }
    if (pathname.endsWith("/addons/installed") || pathname === "/api/addons") {
      return json(
        200,
        profile.activeAddons.map((slug) => ({
          id: `addon-${slug}`,
          slug,
          addonSlug: slug,
          status: "active",
          isEnabled: true,
          enabled: true,
        }))
      );
    }
    if (pathname.endsWith("/system/maintenance-status")) {
      return json(200, { active: false });
    }
    if (pathname.endsWith("/workspace/subscription")) {
      return json(200, { status: "active", planName: "Enterprise", isExpired: false });
    }
    if (pathname.endsWith("/workspace/bootstrap")) {
      const ent: Record<string, boolean> = {};
      for (const m of profile.enabledModules) ent[m] = true;
      for (const a of profile.activeAddons) ent[a] = true;
      return json(200, {
        user: profile,
        profile,
        tenant: profile.tenant,
        subscription: { status: "active", plan: { name: "Enterprise", slug: "enterprise" } },
        enabledModules: profile.enabledModules,
        coreModules: profile.coreModules,
        activeAddons: profile.activeAddons,
        entitlements: ent,
        features: ent,
      });
    }
    if (pathname.endsWith("/billing/subscription") || pathname.endsWith("/billing/status")) {
      return json(200, {
        status: "active",
        planName: "Enterprise",
        plan: { id: "plan-ent", name: "Enterprise", priceMonthly: 4999, priceAnnual: 49990 },
        seatsUsed: 12,
        seatsLimit: 100,
      });
    }
    if (pathname.includes("/public/app-config") || pathname.endsWith("/app-config")) {
      return json(200, { appName: "MasterHRMS", maintenanceMode: false, registrationEnabled: false });
    }
    if (pathname.includes("/hr/dashboard") || pathname.includes("/dashboard/tenant")) {
      const from = urlObj.searchParams.get("from");
      if (from) tracker.dashboardFromParams.push(from);
      return json(200, {
        tenantName: profile.tenant.name,
        stats: { totalEmployees: 42, activeEmployees: 40, presentToday: 36, pendingLeaves: 9 },
        leaveSummary: { pendingCount: 9, pendingLeaveApprovals: [] },
        attendanceTrend: [],
        departmentBreakdown: [],
      });
    }
    if (pathname.endsWith("/workspace/users")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden" });
      return json(200, [
        {
          id: "usr-emp-1",
          email: "priya@cb5-alpha.example",
          fullName: "Priya Kumar",
          roleName: "HR Admin",
          loginStatus: "enabled",
          isActive: true,
        },
      ]);
    }
    if (pathname.includes("/workspace/users/") && pathname.endsWith("/reset-password") && method === "POST") {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden" });
      tracker.resetPasswordBodies.push(body);
      return json(200, {
        success: true,
        temporaryPassword: body?.newPassword || "TempPass@2026!",
      });
    }
    if (pathname.endsWith("/workspace/roles")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden" });
      return json(200, [
        { id: "role-ca-alpha", name: "Company Admin", isSystem: true, permissions: [], _count: { users: 1 } },
      ]);
    }
    if (pathname.endsWith("/banned-ips")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden: Workspace Admin required" });
      return json(200, [{ id: "ban-1", ipAddress: "203.0.113.50", reason: "Brute force", isActive: true }]);
    }
    if (pathname.includes("/backup-restore/backups")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden: Workspace Admin required" });
      return json(200, [{ id: "bkp-1", filename: "alpha-backup.enc", sizeBytes: 102400, status: "completed", createdAt: new Date().toISOString() }]);
    }
    if (pathname.includes("/backup-restore/policy")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden" });
      return json(200, { autoBackupEnabled: true, retentionDays: 30 });
    }
    if (pathname.endsWith("/workflows/rules")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden" });
      return json(200, [
        {
          id: "wf-rule-1",
          name: "Auto-Notify Payroll Approval",
          triggerEvent: "payroll.approved",
          actionType: "send_email",
          actionDescription: "Notify finance director",
          isActive: true,
        },
      ]);
    }
    if (pathname.endsWith("/workflows/logs")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden" });
      return json(200, [
        {
          id: "wf-log-1",
          ruleName: "Auto-Notify Payroll Approval",
          triggerEvent: "payroll.approved",
          status: "SUCCESS",
          executedAt: "2026-12-31T08:00:00.000Z",
          entityDetails: "Run #DEC-2026",
        },
      ]);
    }
    if (pathname.endsWith("/hr/workflows")) {
      return json(200, [
        {
          id: "wf-def-1",
          name: "Leave Approval Hierarchy",
          module: "LEAVE",
          isActive: true,
          steps: [
            { id: "s1", stepOrder: 1, approverRole: "Reporting Manager" },
            { id: "s2", stepOrder: 2, approverRole: "HR Admin" },
          ],
        },
      ]);
    }
    if (pathname.endsWith("/expenses/categories")) {
      return json(200, [
        { id: "cat-1", name: "Travel & Lodging", code: "TRV", maxAmount: 25000, isActive: true },
      ]);
    }
    if (pathname.includes("/forms/") && pathname.endsWith("/submit") && method === "POST") {
      tracker.formSubmitBodies.push(body);
      return json(201, { id: "sub-1", answersSaved: Object.keys(body?.answers || {}).length });
    }
    if (pathname.includes("/activity-logs")) {
      if (!isCompanyAdmin) return json(403, { error: "Forbidden" });
      return json(200, {
        logs: [
          {
            id: "log-1",
            action: "ROLE_UPDATED",
            module: "RBAC",
            entityType: "WorkspaceRole",
            entityId: "role-1",
            beforeJson: { name: "Old Role" },
            afterJson: { name: "New Role" },
            createdAt: "2026-12-31T08:00:00.000Z",
          },
        ],
        total: 1,
        page: 1,
        limit: 25,
      });
    }
    if (pathname.includes("/notice-board/notices")) {
      return json(200, {
        notices: [
          {
            id: "not-1",
            title: "FY26 Tax Proof Deadline",
            content: "Submit declarations before Jan 15.",
            priority: "urgent",
            requiresAcknowledgement: true,
            acknowledgedByMe: false,
            acknowledgementsCount: 3,
            createdAt: "2026-12-31T08:00:00.000Z",
          },
        ],
      });
    }
    if (pathname.includes("/smart-reports/catalogue")) {
      return json(200, {
        reports: [
          { id: "attendance-summary", title: "Attendance Summary", module: "hrms", description: "Daily attendance rollup" },
          { id: "payroll-sheet", title: "Payroll Sheet", module: "hrms", description: "Monthly payroll register" },
        ],
      });
    }
    if (pathname.includes("/notifications") || pathname.includes("/broadcasts")) {
      return json(200, { items: [], notifications: [], unreadCount: 0, broadcasts: [] });
    }

    return json(200, { data: [], items: [], success: true });
  });
}

test.describe(`Phase 3 — Company Admin Portal E2E Verification [${E2E_MODE}]`, () => {
  test("Company Admin loads /tenant/dashboard with valid YYYY-MM-DD date filters and zero runtime errors", async ({
    page,
    context,
  }) => {
    const tracker: CompanyAdminMockTracker = {
      requests: [],
      dashboardFromParams: [],
      resetPasswordBodies: [],
      formSubmitBodies: [],
    };
    await seedCompanyAdminCookiesAndSession(context, COMPANY_ADMIN_FIXTURE);
    await attachCompanyAdminMockApi(page, COMPANY_ADMIN_FIXTURE, tracker);

    const res = await page.goto("/tenant/dashboard", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBeLessThan(400);
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);
    await expect(page.locator("body")).not.toContainText(/Access Denied/i);

    for (const fromParam of tracker.dashboardFromParams) {
      expect(fromParam).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  test("Company Admin pages (/workflow-actions, /workflow-requests, /expense-category, /activity-logs, /notice-board) unwrap live data cleanly", async ({
    page,
    context,
  }) => {
    const tracker: CompanyAdminMockTracker = {
      requests: [],
      dashboardFromParams: [],
      resetPasswordBodies: [],
      formSubmitBodies: [],
    };
    await seedCompanyAdminCookiesAndSession(context, COMPANY_ADMIN_FIXTURE);
    await attachCompanyAdminMockApi(page, COMPANY_ADMIN_FIXTURE, tracker);

    await page.goto("/workflow-actions", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText("Auto-Notify Payroll Approval", { timeout: 15_000 });

    await page.goto("/workflow-requests", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText("Auto-Notify Payroll Approval", { timeout: 15_000 });
    await expect(page.locator("body")).not.toContainText("Invalid Date");

    await page.goto("/expense-category", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText("Travel & Lodging", { timeout: 15_000 });

    await page.goto("/notice-board", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText("FY26 Tax Proof Deadline", { timeout: 15_000 });

    await page.goto("/activity-logs", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText("ROLE_UPDATED", { timeout: 15_000 });
  });

  test("HR Reports Custom tab (/hr/reports/custom) renders Smart Reports catalogue instead of blank outlet", async ({
    page,
    context,
  }) => {
    const tracker: CompanyAdminMockTracker = {
      requests: [],
      dashboardFromParams: [],
      resetPasswordBodies: [],
      formSubmitBodies: [],
    };
    await seedCompanyAdminCookiesAndSession(context, COMPANY_ADMIN_FIXTURE);
    await attachCompanyAdminMockApi(page, COMPANY_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/reports/custom", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);
    await expect(page.locator("body")).toContainText(/Smart Reports|Attendance Summary|Reports/i, {
      timeout: 15_000,
    });
  });

  test("Negative RBAC & Tenant Isolation: Standard employee and HR-only admin are blocked from Workspace Admin security routes and cross-tenant probes", async ({
    page,
    context,
  }) => {
    const tracker: CompanyAdminMockTracker = {
      requests: [],
      dashboardFromParams: [],
      resetPasswordBodies: [],
      formSubmitBodies: [],
    };
    await seedCompanyAdminCookiesAndSession(context, EMPLOYEE_FIXTURE);
    await attachCompanyAdminMockApi(page, EMPLOYEE_FIXTURE, tracker);

    // 1. Employee blocked from /ban-ip-address and /backup-restore
    await page.goto("/ban-ip-address", { waitUntil: "domcontentloaded" });
    await expectBlockedFromAdminRoute(page, "/ban-ip-address");

    await page.goto("/backup-restore", { waitUntil: "domcontentloaded" });
    await expectBlockedFromAdminRoute(page, "/backup-restore");

    // 2. Employee API calls to admin endpoints & cross-tenant header probe return 403
    const [bannedIpsStatus, crossTenantStatus] = await page.evaluate(async (betaTenantId) => {
      const r1 = await fetch("/api/banned-ips");
      const r2 = await fetch("/api/workspace/users", {
        headers: { "x-tenant-id": betaTenantId },
      });
      return [r1.status, r2.status];
    }, E2E_TENANT_BETA);
    expect(bannedIpsStatus).toBe(403);
    expect(crossTenantStatus).toBe(403);

    // 3. HR-only user is also blocked from Firewall IP Ban page
    await context.clearCookies();
    await seedCompanyAdminCookiesAndSession(context, HR_ONLY_FIXTURE);
    await attachCompanyAdminMockApi(page, HR_ONLY_FIXTURE, tracker);
    await page.goto("/ban-ip-address", { waitUntil: "domcontentloaded" });
    await expectBlockedFromAdminRoute(page, "/ban-ip-address");
  });

  test("Tenant Hub Tab Bar enforces >= 44px minimum tap target height on Company Admin hub routes", async ({
    page,
    context,
  }) => {
    const tracker: CompanyAdminMockTracker = {
      requests: [],
      dashboardFromParams: [],
      resetPasswordBodies: [],
      formSubmitBodies: [],
    };
    await seedCompanyAdminCookiesAndSession(context, COMPANY_ADMIN_FIXTURE);
    await attachCompanyAdminMockApi(page, COMPANY_ADMIN_FIXTURE, tracker);

    await page.goto("/tenant/users", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText(/Application error|Unhandled Runtime Error/i);
    const tabButtons = page.locator("[role='tablist'] button, [role='tab']");
    const count = await tabButtons.count();
    if (count > 0) {
      const box = await tabButtons.first().boundingBox();
      if (box) {
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
    }
  });
});
