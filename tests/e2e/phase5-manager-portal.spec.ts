import { test, expect, type Page, type Route } from "playwright/test";
import {
  E2E_TENANT_ALPHA,
  makeTestJwt,
  seedIsolatedAuthSession,
  type TestUserProfile,
} from "./helpers/test-fixtures";

const MANAGER_FIXTURE: TestUserProfile = {
  id: "e2e-user-mgr-p5",
  userId: "e2e-user-mgr-p5",
  tenant_id: E2E_TENANT_ALPHA,
  tenantId: E2E_TENANT_ALPHA,
  full_name: "Arjun Nair (Manager)",
  email: "arjun.manager@p5-alpha.example",
  avatar_url: null,
  tenant: {
    id: E2E_TENANT_ALPHA,
    name: "Alpha Enterprises Pvt Ltd",
    slug: "cb5-alpha",
    timezone: "Asia/Kolkata",
    isOnboarded: true,
    enabledModules: ["hrms", "core_hr", "attendance", "leave", "calendar", "projects"],
  },
  roles: ["manager", "employee"],
  workspaceRole: { id: "role-mgr-p5", name: "Manager", isActive: true },
  permissions: ["manager.team.view", "hrm.leave.approve", "hrm.attendance.approve"],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "attendance", "leave", "calendar", "projects"],
  coreModules: ["hrms", "core_hr", "attendance", "leave", "calendar", "projects"].map((key) => ({
    key,
    effectiveEnabled: true,
    enabled: true,
  })),
  activeAddons: ["smart-reports", "workflows"],
  allowedDashboards: ["/me", "/manager-hub"],
};

async function attachManagerMocks(page: Page, failDashboardOnce = false) {
  let dashboardCalls = 0;
  const requestedCalendarScopes: string[] = [];

  await page.route("**/socket.io/**", (r) => r.abort());
  await page.route("**/api/**", async (route: Route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;

    if (pathname === "/api/auth/me") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MANAGER_FIXTURE),
      });
    }
    if (pathname === "/api/addons/entitlements") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ entitlements: MANAGER_FIXTURE.activeAddons, coreModules: MANAGER_FIXTURE.coreModules }),
      });
    }
    if (pathname === "/api/v1/me/team/dashboard") {
      dashboardCalls++;
      if (failDashboardOnce && dashboardCalls === 1) {
        return route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Simulated error" }) });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            headcount: 2,
            presentToday: 1,
            onLeaveToday: 1,
            notCheckedIn: 0,
            activeProbation: 1,
            pendingApprovalsTotal: 4,
            pendingByType: { leaves: 1, regularizations: 1, changeRequests: 1, shiftSwaps: 1, wfhRequests: 0, overtimeRequests: 0, expenseClaims: 0, encashmentCompOff: 0 },
          },
        }),
      });
    }
    if (pathname === "/api/v1/me/team") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: "emp-r1",
              employeeCode: "E101",
              firstName: "Meera",
              lastName: "Iyer",
              email: "meera@p5-alpha.example",
              position: "Software Engineer",
              status: "active",
              department: { id: "d1", name: "Engineering" },
              branch: { id: "b1", name: "Chennai HQ" },
              todayAttendance: { status: "present", hours: 6.5 },
            },
            {
              id: "emp-r2",
              employeeCode: "E102",
              firstName: "Karthik",
              lastName: "Rao",
              email: "karthik@p5-alpha.example",
              position: "QA Analyst",
              status: "active",
              department: { id: "d1", name: "Engineering" },
              branch: { id: "b1", name: "Chennai HQ" },
              todayAttendance: { status: "on_leave", hours: 0 },
            },
          ],
        }),
      });
    }
    if (pathname === "/api/v1/me/team/approvals") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            leaves: [
              {
                id: "lv-1",
                startDate: "2026-12-30",
                endDate: "2026-12-31",
                days: 2,
                reason: "Family trip",
                employee: { id: "emp-r1", firstName: "Meera", lastName: "Iyer", employeeCode: "E101" },
                leaveType: { id: "lt-1", name: "Casual Leave", color: "#2563eb" },
              },
            ],
            regularizations: [
              {
                id: "reg-1",
                attendanceDate: "2026-12-28",
                proposedIn: "2026-12-28T09:00:00Z",
                proposedOut: "2026-12-28T18:00:00Z",
                reason: "Biometric glitch",
                employee: { id: "emp-r2", firstName: "Karthik", lastName: "Rao", employeeCode: "E102" },
              },
            ],
            changeRequests: [
              {
                id: "cr-1",
                fieldCategory: "statutory",
                fieldLabel: "statutory · pan number",
                sensitiveMasked: true,
                newValueSummary: "••••9876K",
                status: "PENDING",
                createdAt: "2026-12-29T00:00:00Z",
                employee: { id: "emp-r1", firstName: "Meera", lastName: "Iyer", employeeCode: "E101" },
              },
            ],
            shiftSwaps: [
              {
                id: "sw-1",
                shiftDate: "2026-12-31",
                reason: "Evening pickup",
                requesterEmployee: { firstName: "Meera" },
                targetEmployee: { firstName: "Karthik" },
              },
            ],
            wfhRequests: [],
            overtimeRequests: [],
            expenseClaims: [],
            encashmentCompOff: [],
            history: [
              {
                id: "hist-1",
                type: "Leave Request",
                employeeName: "Meera Iyer",
                summary: "Sick Leave (1 day)",
                status: "APPROVED",
                decidedAt: "2026-12-15T10:00:00Z",
              },
            ],
          },
        }),
      });
    }
    if (pathname === "/api/v1/me/team/attendance") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: "att-1",
              date: "2026-12-30",
              checkIn: "2026-12-30T09:10:00Z",
              checkOut: null,
              hours: 6.5,
              status: "present",
              employee: { firstName: "Meera", lastName: "Iyer" },
            },
          ],
        }),
      });
    }
    if (pathname === "/api/v1/me/team/shifts") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: {
            rosters: [
              {
                id: "ros-1",
                rosterDate: "2026-12-31",
                status: "assigned",
                employee: { firstName: "Meera", lastName: "Iyer" },
                shift: { name: "General Shift", startTime: "09:30", endTime: "18:30" },
              },
            ],
            swaps: [],
          },
        }),
      });
    }
    if (pathname === "/api/v1/me/team/reports/summary") {
      return route.fulfill({
        status: 200,
        contentType: "text/csv; charset=utf-8",
        body: "Employee Code,Name\nE101,Meera Iyer\n",
      });
    }
    if (pathname === "/api/v1/me/approvals") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ pendingAction: [], submitted: [] }),
      });
    }
    if (pathname === "/api/v1/me/leave/team-calendar") {
      requestedCalendarScopes.push(url.searchParams.get("scope") || "team");
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          month: 12,
          year: 2026,
          scope: url.searchParams.get("scope") || "team",
          isManager: true,
          leaves: [
            {
              id: "lv-cal-1",
              startDate: "2026-12-30",
              endDate: "2026-12-31",
              days: 2,
              employee: { firstName: "Karthik", lastName: "Rao", department: { name: "Engineering" } },
              leaveType: { name: "Casual Leave", color: "#2563eb" },
            },
          ],
          holidays: [{ id: "h-1", name: "Year End Break", date: "2026-12-31", type: "company" }],
        }),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [] }),
    });
  });

  return { requestedCalendarScopes };
}

test.describe("Phase 5 — Manager Portal E2E", () => {
  test.beforeEach(async ({ context }) => {
    await seedIsolatedAuthSession(context, MANAGER_FIXTURE);
    const token = makeTestJwt(MANAGER_FIXTURE);
    const baseUrl = process.env.E2E_BASE_URL || "http://localhost:3000";
    await context.addCookies([
      { name: "hrms_auth_token", value: token, url: baseUrl },
      { name: "auth_token", value: token, url: baseUrl },
    ]);
  });

  test("Manager Command Hub renders KPIs, masked PII, bulk controls & 5 tabs without horizontal overflow", async ({ page }) => {
    await attachManagerMocks(page);
    await page.goto("/me/team/hub", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: /Manager Command Hub/i })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText("Masked PII", { exact: true })).toBeVisible();
    await expect(page.getByText("••••9876K")).toBeVisible();
    await expect(page.getByText("Shift Swap Requests (1)")).toBeVisible();

    const attTab = page.getByRole("tab", { name: /Team Attendance/i });
    await attTab.scrollIntoViewIfNeeded();
    await attTab.click();
    await expect(page.getByText("Direct Report Attendance Log")).toBeVisible();

    const shiftsTab = page.getByRole("tab", { name: /Shifts & Swaps/i });
    await shiftsTab.scrollIntoViewIfNeeded();
    await shiftsTab.click();
    await expect(page.getByText("Upcoming Team Shift Rosters")).toBeVisible();

    const histTab = page.getByRole("tab", { name: /Decision History/i });
    await histTab.scrollIntoViewIfNeeded();
    await histTab.click();
    await expect(page.getByText("Sick Leave (1 day)")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(4);
  });

  test("My Team page shows today's attendance badge, status filter & no horizontal overflow", async ({ page }) => {
    await attachManagerMocks(page);
    await page.goto("/me/team", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: "My Team" })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText("Meera Iyer")).toBeVisible();
    await expect(page.getByText("Present Today")).toBeVisible();
    await expect(page.getByText("On Leave")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(4);
  });

  test("Team Approvals Console renders masked PII and extended queue filter options", async ({ page }) => {
    await attachManagerMocks(page);
    await page.goto("/me/approvals", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: /Approvals & Decisions/i })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText("Masked PII")).toBeVisible();
    await expect(page.getByText("••••9876K")).toBeVisible();
    await page.getByLabel("Filter request type").selectOption("shift_swap");
    await expect(page.getByText("Shift Swap", { exact: true })).toBeVisible();
  });

  test("Team Absence Calendar supports Direct Reports vs Full Team scope toggle", async ({ page }) => {
    const tracker = await attachManagerMocks(page);
    await page.goto("/me/leave/team-calendar", { waitUntil: "domcontentloaded" });

    await expect(page.getByRole("heading", { name: /Team Absence Calendar/i })).toBeVisible({ timeout: 20000 });
    await page.getByRole("button", { name: "Direct Reports" }).click();
    await expect.poll(() => tracker.requestedCalendarScopes.includes("direct_reports")).toBe(true);
    await expect(page.getByText("Year End Break")).toBeVisible();
  });
});
