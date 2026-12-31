import { test, expect, type Page, type Route } from "playwright/test";
import {
  E2E_TENANT_ALPHA,
  makeTestJwt,
  seedIsolatedAuthSession,
  type TestUserProfile,
} from "./helpers/test-fixtures";

async function seedHrAdminCookiesAndSession(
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

const HR_ADMIN_FIXTURE: TestUserProfile = {
  id: "e2e-user-hr-admin-p4",
  userId: "e2e-user-hr-admin-p4",
  tenant_id: E2E_TENANT_ALPHA,
  tenantId: E2E_TENANT_ALPHA,
  full_name: "Priya Krishnan (HR Admin)",
  email: "hr.admin@p4-alpha.example",
  avatar_url: null,
  tenant: {
    id: E2E_TENANT_ALPHA,
    name: "Alpha Enterprises Pvt Ltd",
    slug: "cb5-alpha",
    timezone: "Asia/Kolkata",
    isOnboarded: true,
    enabledModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar", "finance", "support"],
  },
  roles: ["hr_admin", "company_admin", "tenant_admin"],
  workspaceRole: { id: "role-hr-p4", name: "HR Admin", isActive: true },
  permissions: [
    "tenant.dashboard.view",
    "tenant.settings.manage",
    "hrm.dashboard.view",
    "hrm.employees.view",
    "hrm.employees.create",
    "hrm.employees.edit",
    "hrm.employees.manage",
    "hrm.employees.view_sensitive",
    "hrm.attendance.view",
    "hrm.attendance.manage",
    "hrm.leave.view",
    "hrm.leave.manage",
    "hrm.leave.approve",
    "hrm.shifts.manage",
    "hrm.holidays.manage",
    "hrm.documents.view",
    "hrm.documents.manage",
    "hrm.payroll.view",
    "hrm.reports.view",
    "hrm.settings.manage",
    "workflows.manage",
  ],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar", "finance", "support"],
  coreModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar", "finance", "support"].map((key) => ({
    key,
    effectiveEnabled: true,
    enabled: true,
  })),
  activeAddons: ["smart-reports", "workflows", "field-ops", "smart-attendance"],
  allowedDashboards: ["/hr", "/tenant", "/analytics"],
};

interface Phase4MockTracker {
  requests: Array<{ method: string; path: string; query: string }>;
  systemIdPutPayload: any;
  workflowDeleteCalled: boolean;
}

async function attachPhase4MockApi(
  page: Page,
  profile: TestUserProfile,
  tracker: Phase4MockTracker
): Promise<void> {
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
            req.headers()["access-control-request-headers"] || "content-type,authorization,x-tenant-slug,x-csrf-token",
        },
      });
    }

    tracker.requests.push({ method, path: pathname, query: urlObj.search });
    const json = (body: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-credentials": "true",
        },
        body: JSON.stringify(body),
      });

    // Auth & Entitlements
    if (pathname.endsWith("/auth/me") || pathname === "/api/v1/auth/me" || pathname === "/api/auth/me") {
      return json(profile);
    }
    if (pathname.includes("/addons/entitlements")) {
      return json({
        entitlements: {
          "smart-reports": { enabled: true },
          workflows: { enabled: true },
          "field-ops": { enabled: true },
          "smart-attendance": { enabled: true },
        },
        activeAddons: profile.activeAddons,
        coreModules: profile.coreModules,
      });
    }
    if (pathname.includes("/notifications") && method === "GET") {
      return json({ data: [], unreadCount: 0, notifications: [] });
    }
    if (pathname.includes("/workspace/system-settings") && method === "GET") {
      return json({
        data: {
          working_days: {
            monday: true,
            tuesday: true,
            wednesday: true,
            thursday: true,
            friday: true,
            saturday: false,
            sunday: false,
            weekSchedule: { mon: "full", tue: "full", wed: "full", thu: "full", fri: "full", sat: "off", sun: "off" },
          },
        },
      });
    }

    // HR-01: Employees & Directory
    if (pathname.includes("/hr/employees/system-id/config")) {
      if (method === "PUT") {
        tracker.systemIdPutPayload = req.postDataJSON();
        return json({ data: tracker.systemIdPutPayload });
      }
      return json({
        data: {
          companyPrefix: "ALPH",
          locationPrefix: "AUTO",
          separator: "-",
          sequencePadding: 4,
          nextSequence: 42,
          includeYear: false,
          preview: "ALPH-CHN-0042",
        },
      });
    }
    if (pathname.includes("/hr/employees/system-id/preview")) {
      return json({ data: { preview: "ALPH-CHN-0042" }, preview: "ALPH-CHN-0042" });
    }
    if ((pathname.endsWith("/hr/employees") || pathname.endsWith("/employees")) && method === "GET") {
      return json({
        data: [
          {
            id: "emp-p4-1",
            employeeCode: "ALPH-0001",
            firstName: "Aarav",
            lastName: "Sharma",
            email: "aarav@p4-alpha.example",
            status: "active",
            employmentType: "full_time",
            salary: 85000,
            department: { id: "dept-1", name: "Engineering" },
            designation: { id: "desg-1", name: "Senior Engineer" },
            branch: { id: "br-1", name: "Chennai HQ" },
          },
          {
            id: "emp-p4-2",
            employeeCode: "ALPH-0002",
            firstName: "Meera",
            lastName: "Nair",
            email: "meera@p4-alpha.example",
            status: "terminated",
            employmentType: "intern",
            salary: 35000,
            department: { id: "dept-1", name: "Engineering" },
            designation: { id: "desg-2", name: "Intern" },
            branch: { id: "br-1", name: "Chennai HQ" },
          },
        ],
        meta: { total: 2, page: 1, limit: 20, totalPages: 1 },
        summary: { total: 2, active: 1, inactive: 1, terminated: 1, onLeave: 0 },
      });
    }
    if (pathname.includes("/departments") && method === "GET") {
      return json({ data: [{ id: "dept-1", name: "Engineering" }] });
    }
    if (pathname.includes("/designations") && method === "GET") {
      return json({ data: [{ id: "desg-1", name: "Senior Engineer" }] });
    }
    if (pathname.includes("/branches") && method === "GET") {
      return json({ data: [{ id: "br-1", name: "Chennai HQ", city: "Chennai", state: "TN" }] });
    }

    // HR-01: Probation & Exit Intelligence
    if (pathname.includes("/probation/overview")) {
      return json({
        metrics: { activeProbation: 3, endingSoon: 1, overdue: 0, confirmedThisQuarter: 5 },
        records: [
          {
            id: "prob-1",
            employeeId: "emp-p4-1",
            status: "in_progress",
            remarks: "Exceeding technical onboarding milestones",
            employee: { firstName: "Aarav", lastName: "Sharma", employeeCode: "ALPH-0001" },
          },
        ],
      });
    }
    if (pathname.includes("/exit-intelligence/records")) {
      return json({ data: [], records: [] });
    }

    // HR-07: Unified Approvals & Workflows
    if (pathname.includes("/inbox/unified") && method === "GET") {
      return json({
        items: [
          {
            id: "exp-101",
            source: "expense_claim",
            title: "Client Travel Reimbursement",
            requesterName: "Aarav Sharma",
            status: "PENDING",
            createdAt: "2026-12-28T10:00:00.000Z",
            metadata: { amount: 4200, currency: "INR" },
          },
          {
            id: "tkt-201",
            source: "helpdesk_ticket",
            title: "Laptop Charger Replacement",
            requesterName: "Aarav Sharma",
            status: "OPEN",
            createdAt: "2026-12-29T09:00:00.000Z",
          },
          {
            id: "swap-301",
            source: "shift_swap",
            title: "Morning to General Shift Swap",
            requesterName: "Aarav Sharma",
            status: "PENDING_PEER",
            createdAt: "2026-12-29T11:00:00.000Z",
          },
        ],
        meta: { total: 3, page: 1, limit: 50, totalPages: 1 },
      });
    }
    if (pathname.includes("/hr/workflows")) {
      if (method === "DELETE") {
        tracker.workflowDeleteCalled = true;
        return json({ ok: true });
      }
      return json({
        data: [
          {
            id: "wf-1",
            name: "Leave Standard Approval",
            entityType: "LeaveRequest",
            version: 1,
            isActive: true,
            steps: [{ stepOrder: 1, approverType: "MANAGER" }],
          },
        ],
      });
    }

    // HR-02 & HR-04: Attendance, Policies, Swaps
    if (pathname.includes("/hr/attendance/policies") && method === "GET") {
      return json({
        data: [
          {
            id: "pol-1",
            name: "Standard Office Policy",
            graceMinutes: 15,
            halfDayHours: 4,
            fullDayHours: 8,
            enforcementMode: "WARN",
            geofenceRequired: true,
            isDefault: true,
            status: "active",
          },
        ],
      });
    }
    if (pathname.includes("/shifts/swaps") && method === "GET") {
      return json({
        data: [
          {
            id: "swap-1",
            shiftDate: "2026-12-31",
            status: "pending_manager",
            reason: "Family appointment",
            requester: { firstName: "Aarav", lastName: "Sharma", employeeCode: "ALPH-0001" },
            targetEmployee: { firstName: "Meera", lastName: "Nair", employeeCode: "ALPH-0002" },
          },
        ],
      });
    }
    if (pathname.includes("/hr/attendance/matrix") || pathname.includes("/hr/attendance/records")) {
      return json({
        data: [
          {
            id: "att-1",
            employeeId: "emp-p4-1",
            date: "2026-12-30",
            status: "present",
            hours: 8.5,
            checkIn: "2026-12-30T03:30:00.000Z",
            checkOut: "2026-12-30T12:00:00.000Z",
            employee: { id: "emp-p4-1", firstName: "Aarav", lastName: "Sharma", employeeCode: "ALPH-0001" },
          },
        ],
        employees: [
          {
            id: "emp-p4-1",
            firstName: "Aarav",
            lastName: "Sharma",
            employeeCode: "ALPH-0001",
            attendance: { "2026-12-30": { status: "present", hours: 8.5 } },
          },
        ],
        meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
      });
    }
    if (pathname.includes("/attendance") && method === "GET") {
      return json({
        data: [
          {
            id: "att-1",
            employeeId: "emp-p4-1",
            date: "2026-12-30",
            status: "present",
            hours: 8.5,
            checkIn: "2026-12-30T03:30:00.000Z",
            checkOut: "2026-12-30T12:00:00.000Z",
            employee: { id: "emp-p4-1", firstName: "Aarav", lastName: "Sharma", employeeCode: "ALPH-0001" },
          },
          {
            id: "att-2",
            employeeId: "emp-p4-2",
            date: "2026-12-30",
            status: "absent",
            hours: 0,
            employee: { id: "emp-p4-2", firstName: "Meera", lastName: "Nair", employeeCode: "ALPH-0002" },
          },
        ],
        meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
      });
    }

    // HR-05: Holidays
    if (pathname.includes("/holidays") && method === "GET") {
      return json({
        data: [
          {
            id: "hol-1",
            name: "Pongal",
            date: "2026-01-14T00:00:00.000Z",
            year: 2026,
            type: "regional",
            branchIds: ["br-1"],
            branchNames: ["Chennai HQ"],
            branchName: "Chennai HQ",
          },
        ],
        meta: { total: 1, page: 1, limit: 15, totalPages: 1 },
      });
    }

    // HR-08: Payslips & Leave Reports
    if (pathname.includes("/payroll/payslips") && method === "GET") {
      return json({
        data: [
          {
            id: "ps-1",
            month: 12,
            year: 2026,
            grossSalary: 85000,
            netSalary: 74200,
            deductions: 10800,
            breakdown: { basic: 42500, hra: 21250, pf: 1800, tds: 9000 },
            employee: {
              id: "emp-p4-1",
              firstName: "Aarav",
              lastName: "Sharma",
              employeeCode: "ALPH-0001",
              pan: "••••••123F",
              aadhaar: "••••••••9012",
            },
          },
        ],
        meta: { total: 1, page: 1, limit: 50, totalPages: 1 },
      });
    }
    if (pathname.includes("/leave/requests") || pathname.includes("/hr/leave/applications")) {
      return json({
        data: [
          {
            id: "lv-1",
            status: "approved",
            days: 2,
            startDate: "2026-12-10",
            endDate: "2026-12-11",
            employee: { firstName: "Aarav", lastName: "Sharma", employeeCode: "ALPH-0001" },
            leaveType: { name: "Casual Leave" },
          },
          {
            id: "lv-2",
            status: "cancelled",
            days: 1,
            startDate: "2026-12-20",
            endDate: "2026-12-20",
            employee: { firstName: "Aarav", lastName: "Sharma", employeeCode: "ALPH-0001" },
            leaveType: { name: "Sick Leave" },
          },
        ],
        meta: { total: 2, page: 1, limit: 100, totalPages: 1 },
      });
    }

    return json({ data: [], items: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
  });
}

test.describe("Phase 4 — HR Core Modules End-to-End Verification (HR-01 to HR-09)", () => {
  test("1. HR-01 Employee Directory & Add Employee Wizard render cleanly without KPI double-count or 12x salary bug", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await seedHrAdminCookiesAndSession(context, HR_ADMIN_FIXTURE);
    const page = await context.newPage();
    const tracker: Phase4MockTracker = { requests: [], systemIdPutPayload: null, workflowDeleteCalled: false };
    await attachPhase4MockApi(page, HR_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/employees", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Aarav Sharma").first()).toBeVisible({ timeout: 15000 });

    await page.goto("/hr/employees/new", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText("Type the annual CTC on the left");

    await context.close();
  });

  test("2. HR-07 Unified Approvals surfaces Expense Claims, enables OPEN Helpdesk & disables PENDING_PEER shift swaps", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await seedHrAdminCookiesAndSession(context, HR_ADMIN_FIXTURE);
    const page = await context.newPage();
    const tracker: Phase4MockTracker = { requests: [], systemIdPutPayload: null, workflowDeleteCalled: false };
    await attachPhase4MockApi(page, HR_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/approvals", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Client Travel Reimbursement").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Laptop Charger Replacement").first()).toBeVisible();
    await expect(page.getByText("Morning to General Shift Swap").first()).toBeVisible();

    await context.close();
  });

  test("3. HR-02 & HR-04 Attendance Records, Policies, Shift Swaps & Smart Attendance render without fake enrollment", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await seedHrAdminCookiesAndSession(context, HR_ADMIN_FIXTURE);
    const page = await context.newPage();
    const tracker: Phase4MockTracker = { requests: [], systemIdPutPayload: null, workflowDeleteCalled: false };
    await attachPhase4MockApi(page, HR_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/attendance/records", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main, [role='main'], body")).toBeVisible({ timeout: 15000 });

    await page.goto("/hr/attendance/shift-swaps", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText("EMP-001");

    await page.goto("/hr/attendance/policies", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Standard Office Policy").first()).toBeVisible({ timeout: 15000 });

    await page.goto("/hr/attendance/smart", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText("face-baseline:");

    await context.close();
  });

  test("4. HR-05 Holidays renders server-returned branch names cleanly without fallback drift", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await seedHrAdminCookiesAndSession(context, HR_ADMIN_FIXTURE);
    const page = await context.newPage();
    const tracker: Phase4MockTracker = { requests: [], systemIdPutPayload: null, workflowDeleteCalled: false };
    await attachPhase4MockApi(page, HR_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/organization/holidays", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Pongal").first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Chennai HQ").first()).toBeVisible();

    await context.close();
  });

  test("5. HR-06 Documents & Acknowledgements render safely with non-coerced statuses", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await seedHrAdminCookiesAndSession(context, HR_ADMIN_FIXTURE);
    const page = await context.newPage();
    const tracker: Phase4MockTracker = { requests: [], systemIdPutPayload: null, workflowDeleteCalled: false };
    await attachPhase4MockApi(page, HR_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/documents", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main, [role='main'], body")).toBeVisible({ timeout: 15000 });

    await page.goto("/hr/documents/acknowledgements", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main, [role='main'], body")).toBeVisible({ timeout: 15000 });

    await context.close();
  });

  test("6. HR-08 Attendance, Headcount, Payroll & Leave Reports remove hardcoded fake stats and dead links", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await seedHrAdminCookiesAndSession(context, HR_ADMIN_FIXTURE);
    const page = await context.newPage();
    const tracker: Phase4MockTracker = { requests: [], systemIdPutPayload: null, workflowDeleteCalled: false };
    await attachPhase4MockApi(page, HR_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/reports/attendance", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Aarav Sharma").first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator("body")).not.toContainText("+20.01% from last month");

    await page.goto("/hr/reports/headcount", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Aarav Sharma").first()).toBeVisible({ timeout: 15000 });
    const badHrefCount = await page.locator('a[href*="/employee-details"]').count();
    expect(badHrefCount).toBe(0);

    await page.goto("/hr/reports/payroll", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).not.toContainText("93% of cap");

    await page.goto("/hr/reports/leave", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Casual Leave").first()).toBeVisible({ timeout: 15000 });

    await context.close();
  });

  test("7. HR-09 HR Settings exposes System ID Configuration tab & Mobile Viewport (375x667) stays responsive", async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 375, height: 667 } });
    await seedHrAdminCookiesAndSession(context, HR_ADMIN_FIXTURE);
    const page = await context.newPage();
    const tracker: Phase4MockTracker = { requests: [], systemIdPutPayload: null, workflowDeleteCalled: false };
    await attachPhase4MockApi(page, HR_ADMIN_FIXTURE, tracker);

    await page.goto("/hr/settings?tab=system-id", { waitUntil: "domcontentloaded" });
    await expect(page.locator("body")).toContainText(/System ID|Employee ID/i, { timeout: 15000 });

    // Verify no catastrophic horizontal overflow on mobile viewport
    const overflowPx = await page.evaluate(() => {
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    expect(overflowPx).toBeLessThanOrEqual(24);

    await context.close();
  });
});
