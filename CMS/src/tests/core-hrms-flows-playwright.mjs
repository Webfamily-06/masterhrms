import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR
  ? path.resolve(process.env.SCREENSHOT_DIR)
  : path.resolve(import.meta.dirname, "../../test-results/core-hrms-flows");

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

function makeJwt(payload) {
  const b64u = (obj) =>
    Buffer.from(JSON.stringify(obj), "utf8")
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u(payload)}.mock-sig`;
}

function getTodayYmd() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDaysYmd(days) {
  const d = new Date(Date.now() + days * 86400000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `${label}: horizontal overflow detected (${metrics.scrollWidth}px > ${metrics.innerWidth}px)`
  );
  return metrics;
}

async function assertMinTapTarget(locator, label, minHeight = 44, minWidth = 0) {
  await locator.waitFor({ state: "visible", timeout: 20000 });
  const box = await locator.boundingBox();
  assert.ok(box, `${label}: missing bounding box`);
  assert.ok(
    box.height >= minHeight - 0.5,
    `${label}: height ${box.height.toFixed(1)}px < ${minHeight}px`
  );
  if (minWidth > 0) {
    assert.ok(
      box.width >= minWidth - 0.5,
      `${label}: width ${box.width.toFixed(1)}px < ${minWidth}px`
    );
  }
  return { width: Number(box.width.toFixed(1)), height: Number(box.height.toFixed(1)) };
}

async function assertMinFontSize(locator, label, minPx = 16) {
  await locator.waitFor({ state: "visible", timeout: 20000 });
  const fontSize = await locator.evaluate((el) =>
    Number.parseFloat(window.getComputedStyle(el).fontSize || "0")
  );
  assert.ok(
    fontSize >= minPx,
    `${label}: computed fontSize ${fontSize}px < ${minPx}px`
  );
  return fontSize;
}

async function seedAuthContext(context, profile) {
  const token = makeJwt({
    userId: profile.id,
    tenantId: profile.tenant_id,
    roles: profile.roles,
    permissions: profile.permissions,
    deniedPermissions: profile.deniedPermissions || [],
  });
  await context.addInitScript(
    ({ tok, usr }) => {
      localStorage.setItem("hrms_auth_token", tok);
      localStorage.setItem("auth_token", tok);
      localStorage.setItem("hrms_user", JSON.stringify(usr));
    },
    { tok: token, usr: profile }
  );
}

const ALL_CORE_MODULES = [
  "hrms",
  "core_hr",
  "projects",
  "chat",
  "crm",
  "email",
  "invoices",
  "finance",
  "meetings",
  "calendar",
  "payroll",
  "attendance",
  "leave",
].map((key) => ({ key, effectiveEnabled: true, enabled: true }));

const hrAdminProfile = {
  id: "user-hr-e2e-1",
  userId: "user-hr-e2e-1",
  tenant_id: "tenant-acme",
  tenantId: "tenant-acme",
  full_name: "Maya Lin",
  email: "maya@acme.test",
  avatar_url: null,
  tenant: {
    id: "tenant-acme",
    name: "Acme Global",
    slug: "acme",
    timezone: "Asia/Kolkata",
    isOnboarded: true,
    enabledModules: ["hrms", "core_hr", "projects", "chat", "crm", "email", "invoices", "finance", "meetings", "calendar"],
  },
  roles: ["tenant_admin", "hr_admin"],
  workspaceRole: { id: "role-admin", name: "Workspace Admin", isActive: true },
  permissions: [
    "hrm.employees.view",
    "hrm.employees.create",
    "hrm.attendance.view",
    "hrm.shifts.view",
    "hrm.leave.view",
    "hrm.payroll.view",
    "hrm.events.view",
    "hrm.events.manage",
    "hrm.meetings.view",
    "hrm.meetings.manage",
    "project.dashboard.view",
    "project.projects.view",
    "project.projects.create",
    "project.projects.edit",
    "project.tasks.view",
    "project.members.view",
    "project.files.view",
    "project.discussions.view",
    "project.notifications.view",
    "project.integrations.view",
    "crm.view",
    "crm.manage",
    "invoices.view",
    "invoices.manage",
  ],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "projects", "chat", "crm", "email", "invoices", "finance", "meetings", "calendar"],
  coreModules: ALL_CORE_MODULES,
  activeAddons: ["crm", "invoices", "projects", "email"],
  allowedDashboards: ["/hr", "/tenant"],
};

const employeeProfile = {
  id: "user-emp-e2e-1",
  userId: "user-emp-e2e-1",
  tenant_id: "tenant-acme",
  tenantId: "tenant-acme",
  full_name: "Alex Rivera",
  email: "alex@acme.test",
  avatar_url: null,
  tenant: {
    id: "tenant-acme",
    name: "Acme Global",
    slug: "acme",
    timezone: "Asia/Kolkata",
    isOnboarded: true,
    enabledModules: ["hrms", "core_hr", "meetings", "calendar"],
  },
  roles: ["employee"],
  workspaceRole: { id: "role-emp", name: "Employee", isActive: true },
  permissions: ["ess.view"],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "meetings", "calendar"],
  coreModules: [
    { key: "hrms", effectiveEnabled: true, enabled: true },
    { key: "calendar", effectiveEnabled: true, enabled: true },
  ],
  activeAddons: [],
  allowedDashboards: ["/me"],
};

function buildFullHrWidgetsPayload() {
  const today = getTodayYmd();
  return {
    generatedAt: new Date().toISOString(),
    scopes: { payroll: true, recruitment: true, leave: true, attendance: true },
    whosOut: {
      staffCount: 42,
      pages: [
        {
          label: "Today",
          date: today,
          people: [
            {
              id: "emp-2",
              name: "Rohan Mehta",
              avatarUrl: null,
              reason: "vacation",
              leaveTypeName: "Annual Leave",
              back: addDaysYmd(2),
            },
          ],
        },
      ],
    },
    payrollRun: {
      runId: "run-2026-11",
      periodLabel: "November 2026",
      payDateLabel: "30 Nov 2026",
      currency: "INR",
      grossAmount: 1420000,
      netAmount: 1250000,
      headcount: 42,
      cutoffSeconds: 86400,
      approved: false,
      status: "DRAFT",
      exceptions: [],
    },
    leaveRequests: {
      departmentName: "Engineering",
      minOnShift: 4,
      team: [
        { id: "emp-1", name: "Alex Rivera", avatarUrl: null },
        { id: "emp-2", name: "Rohan Mehta", avatarUrl: null },
      ],
      days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
      booked: {},
      queue: [
        {
          id: "lv-q-1",
          employeeId: "emp-1",
          employeeName: "Alex Rivera",
          avatarUrl: null,
          departmentName: "Engineering",
          kind: "Casual Leave",
          range: "24 Nov – 25 Nov",
          daysCount: 2,
          dayIndices: [1, 2],
          balance: "9 days left",
        },
      ],
    },
    onboarding: {
      hasHire: true,
      hireId: "hire-1",
      hireName: "Neha Kulkarni",
      hireRole: "Senior QA Engineer",
      hireDepartment: "Engineering",
      hireAvatarUrl: null,
      todayIndex: 1,
      doneCount: 2,
      totalCount: 4,
      days: [
        {
          label: "Day 1",
          tasks: [
            { id: "t-1", name: "Issue workstation", owner: "IT Ops", note: "Ready", category: "IT", status: "done" },
            { id: "t-2", name: "Complete KYC", owner: "HR Ops", note: "Pending", category: "HR", status: "active" },
          ],
        },
      ],
    },
    openRoles: {
      openReqs: 3,
      staleThreshold: 30,
      roles: [
        {
          id: "req-1",
          title: "Backend Engineer",
          team: "Platform",
          manager: "Priya Nair",
          managerAvatarUrl: null,
          pipe: [12, 6, 3, 1],
          days: 14,
        },
      ],
    },
    enps: {
      surveyTitle: "Q4 Pulse",
      quarterLabel: "Q4 2026",
      totalReplies: 38,
      score: 62,
      prevScore: 55,
      goal: 60,
      promoters: 26,
      passives: 9,
      detractors: 3,
    },
    attrition: {
      employeeCount: 42,
      months: ["Jul", "Aug", "Sep", "Oct", "Nov"],
      all: { values: [2.1, 1.8, 1.5, 1.4, 1.2], target: 3.0 },
      voluntary: { values: [1.5, 1.2, 1.0, 0.9, 0.8], target: 2.0 },
    },
    orgChart: {
      orgTitle: "Acme Global",
      head: { id: "emp-ceo", name: "Maya Lin", role: "VP People", avatarUrl: null },
      teams: [
        {
          id: "team-eng",
          name: "Engineering",
          lead: { id: "emp-lead-1", name: "Priya Nair", role: "Eng Manager", avatarUrl: null },
          colorKey: "blue",
          tenure: 2.8,
          enps: 65,
          peopleCount: 18,
          openSeatsCount: 2,
          seats: [
            { kind: "person", id: "emp-1", name: "Alex Rivera", role: "Staff Engineer", avatarUrl: null },
          ],
        },
      ],
      totals: { people: 42, open: 3, tenure: 2.6, enps: 62 },
    },
  };
}

async function attachCoreMockApi(page, roleProfile, apiLog, options = {}) {
  const today = getTodayYmd();
  const futureDate = addDaysYmd(3);
  const state = {
    widgetMode: options.widgetMode || "full",
    statutoryFilings: [
      {
        id: "filing-epf-pending-1",
        returnType: "EPF_ECR",
        wageMonth: 10,
        wageYear: 2026,
        totalMembers: 25,
        totalWages: 375000,
        totalEmployeeShare: 45000,
        totalEmployerShare: 45000,
        totalChallanAmount: 90000,
        fileFormat: "txt",
        fileName: "EPF_ECR_2026_10.txt",
        challanTrrn: null,
        status: "generated",
      },
    ],
  };

  // Isolate mocked sessions from live Socket.IO port 4000
  await page.route("**/socket.io/**", (route) => route.abort());

  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method();
    apiLog.push(`${method} ${pathname}${url.search}`);

    const fulfillJson = (status, data) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });

    // Auth & Public Config
    if (pathname === "/api/auth/me") {
      if (!roleProfile) {
        return fulfillJson(401, { error: "Unauthenticated" });
      }
      return fulfillJson(200, roleProfile);
    }
    if (pathname === "/api/auth/oauth/config") {
      return fulfillJson(200, {
        google: { enabled: false },
        github: { enabled: false },
        microsoft: { enabled: false },
        apple: { enabled: false },
        linkedin: { enabled: false },
        facebook: { enabled: false },
      });
    }
    if (pathname === "/api/auth/public/tenant/credentials") {
      return fulfillJson(200, { tenant: null, credentials: null });
    }
    if (pathname === "/api/auth/forgot-password" && method === "POST") {
      return fulfillJson(404, {
        error: "No account found with this email address. Please check your email.",
      });
    }
    if (pathname === "/api/auth/login" && method === "POST") {
      return fulfillJson(401, { error: "Invalid email or password." });
    }

    // Shell / Subscription / Entitlements / Settings
    if (pathname === "/api/workspace/subscription") {
      return fulfillJson(200, {
        status: "active",
        planName: "Enterprise Sovereign",
        planId: "enterprise",
        isExpired: false,
        expiresAt: "2028-12-31T00:00:00.000Z",
      });
    }
    if (pathname === "/api/addons/entitlements") {
      return fulfillJson(200, {
        entitlements: {
          crm: true,
          invoices: true,
          projects: true,
          email: true,
          hrms: true,
        },
      });
    }
    if (pathname === "/api/system/maintenance-status") {
      return fulfillJson(200, { active: false, status: "inactive" });
    }
    if (pathname.startsWith("/api/workspace-settings") || pathname.includes("/settings/tenant")) {
      return fulfillJson(200, {
        success: true,
        data: {
          tenant: roleProfile?.tenant || { id: "tenant-acme", name: "Acme Global", slug: "acme", timezone: "Asia/Kolkata" },
          system: { defaultTimezone: "Asia/Kolkata", dateFormat: "dd/MM/yyyy", timeFormat: "hh:mm a" },
          currency: { defaultCurrency: "INR", symbol: "₹", locale: "en-IN" },
          brand: { companyName: "Acme Global", themeMode: "light" },
        },
      });
    }
    if (pathname === "/api/pusher/config") {
      return fulfillJson(200, { success: true, data: { enabled: false } });
    }
    if (pathname === "/api/public/branding" || pathname === "/api/public/app-config") {
      return fulfillJson(200, {
        name: "MasterHRMS",
        appName: "MasterHRMS",
        resolved: false,
        slug: "default",
      });
    }
    if (pathname.includes("/notifications") || pathname.includes("/announcements")) {
      return fulfillJson(200, { success: true, data: [] });
    }

    // Scenario 2: HR Dashboard & Widgets (partial + full) & Employees
    if (pathname === "/api/hr/dashboard") {
      return fulfillJson(200, {
        success: true,
        data: {
          headcount: {
            total: 42,
            active: 40,
            onLeave: 2,
            terminated: 0,
            presentToday: 36,
            byEmploymentType: { full_time: 34, part_time: 2, contract: 4, intern: 2 },
          },
          departmentDistribution: [
            { name: "Engineering", count: 18 },
            { name: "People Ops", count: 8 },
            { name: "Finance", count: 6 },
          ],
          attendanceTrend: {
            labels: ["Mon", "Tue", "Wed", "Thu", "Fri"],
            present: [38, 37, 39, 36, 36],
            absent: [2, 3, 1, 4, 4],
          },
          lateArrivalsToday: [],
          leaveSummary: {
            totalRequests: 5,
            pendingCount: 2,
            approvedCount: 3,
            distribution: [{ name: "Annual Leave", count: 3 }, { name: "Casual Leave", count: 2 }],
          },
          pendingApprovals: [],
          recruitment: { totalJobs: 4, openJobs: 3 },
          training: { totalCourses: 6, activeCourses: 3 },
          payroll: { latestNet: 1250000, latestDeductions: 170000, runsCount: 6, history: [] },
          upcomingHolidays: [],
          upcomingMeetings: [],
        },
      });
    }

    if (pathname === "/api/hr/dashboard/masterhrms-widgets") {
      if (state.widgetMode === "partial") {
        // Deliberately partial payload missing payrollRun, leaveRequests, onboarding, openRoles, enps, attrition, orgChart
        return fulfillJson(200, {
          success: true,
          data: {
            generatedAt: new Date().toISOString(),
            whosOut: { staffCount: 42, pages: [] },
          },
        });
      }
      return fulfillJson(200, { success: true, data: buildFullHrWidgetsPayload() });
    }

    if (pathname === "/api/hr/employees") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "emp-1",
            employeeCode: "EMP-001",
            firstName: "Alex",
            lastName: "Rivera",
            email: "alex@acme.test",
            phone: "+91 9876543210",
            position: "Staff Engineer",
            employmentType: "full_time",
            status: "active",
            joinedAt: "2024-03-01T00:00:00.000Z",
            department: { id: "dept-1", name: "Engineering" },
            branch: { id: "br-1", name: "Bengaluru HQ" },
            designation: { id: "des-1", name: "Staff Engineer" },
            loginStatus: "active",
            userId: "user-emp-e2e-1",
          },
        ],
        total: 1,
        totalPages: 1,
        statusCounts: { all: 1, active: 1, on_leave: 0, terminated: 0 },
      });
    }

    if (
      pathname.startsWith("/api/hr/organization/") ||
      pathname.startsWith("/api/v1/hr/organization/")
    ) {
      return fulfillJson(200, { success: true, data: [], items: [] });
    }

    if (pathname.startsWith("/api/paydesk/")) {
      return fulfillJson(200, { success: true, data: {} });
    }

    // Scenario 3: Calendar & Shifts
    if (pathname === "/api/calendar/categories") {
      return fulfillJson(200, {
        success: true,
        data: [
          { id: "cat-1", name: "Meetings", color: "#0d9488", isDefault: true },
          { id: "cat-2", name: "Training", color: "#3b82f6", isDefault: true },
        ],
      });
    }
    if (pathname === "/api/calendar/events" && method === "GET") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "evt-1",
            title: "Wave 3A Verification Sync",
            startDate: `${today}T10:00:00.000Z`,
            endDate: `${today}T11:00:00.000Z`,
            allDay: false,
            category: "Meetings",
            visibility: "team",
            status: "confirmed",
            timezone: "Asia/Kolkata",
            userId: hrAdminProfile.id,
            organizerName: "Maya Lin",
            userPermission: "owner",
            shares: [],
            reminders: [],
          },
        ],
      });
    }
    if (pathname === "/api/hr/calendar/events" || pathname === "/api/me/calendar/events") {
      return fulfillJson(200, { success: true, data: [] });
    }
    if (pathname === "/api/calendar/eligible-recipients") {
      return fulfillJson(200, { success: true, data: [] });
    }
    if (pathname === "/api/v1/hr/attendance/shifts" && method === "GET") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "shift-day-1",
            name: "Morning Shift",
            code: "MORN",
            description: "Standard office schedule",
            startTime: "09:00",
            endTime: "18:00",
            breakMinutes: 60,
            breakStartTime: "13:00",
            breakEndTime: "14:00",
            gracePeriodMinutes: 15,
            isNightShift: false,
            status: "active",
            workingHours: 8,
          },
        ],
      });
    }

    // Scenario 4: Leave, Payroll & Statutory Returns
    if (pathname === "/api/v1/hr/leave/applications/matrix") {
      return fulfillJson(200, {
        success: true,
        data: {
          days: [
            { dayNumber: 1, date: today, dayName: "Mon", isWeekend: false, isHoliday: false, holidayName: null },
          ],
          employees: [
            {
              id: "emp-1",
              firstName: "Alex",
              lastName: "Rivera",
              employeeCode: "EMP-001",
              department: { name: "Engineering" },
              leaves: [],
            },
          ],
          summary: { total: 1, pending: 0, approved: 1, rejected: 0 },
        },
      });
    }
    if (pathname === "/api/v1/hr/leave/applications") {
      return fulfillJson(200, { success: true, data: [], total: 0, page: 1, limit: 15 });
    }
    if (pathname === "/api/v1/hr/leave/types" || pathname === "/api/hr/leave/types") {
      return fulfillJson(200, {
        success: true,
        data: [{ id: "lt-1", name: "Annual Leave", color: "#0d9488", isPaid: true }],
      });
    }
    if (pathname === "/api/payroll/runs" || pathname === "/api/v1/hr/payroll/runs") {
      return fulfillJson(200, {
        success: true,
        runs: [
          {
            id: "run-2026-11",
            name: "November 2026 Pay Run",
            month: 11,
            year: 2026,
            periodMonth: 11,
            periodYear: 2026,
            period_month: 11,
            period_year: 2026,
            status: "completed",
            approvalStatus: "approved",
            approval_status: "approved",
            totalNet: 1250000,
            totalGross: 1420000,
            total_net: 1250000,
            employeeCount: 25,
            payslips_count: 25,
          },
        ],
      });
    }
    if (pathname === "/api/v1/hr/payroll/forms/summary") {
      return fulfillJson(200, {
        success: true,
        data: {
          statutoryForms: [
            {
              code: "FORM_130",
              name: "Form 130 — Annual TDS Certificate",
              description: "Income-tax Act 2025 replacement for Form 16",
              category: "Direct Tax",
              status: "ready",
            },
          ],
          metrics: { runsCount: 1, payslipsCount: 25, employeesCount: 25, declarationsCount: 18 },
        },
      });
    }
    if (pathname === "/api/compliance/labour-codes/wage-audit") {
      return fulfillJson(200, {
        success: true,
        data: {
          summary: {
            totalActiveEmployees: 25,
            evaluatedEmployees: 25,
            compliant50PercentCount: 25,
            nonCompliant50PercentCount: 0,
            complianceScorePct: 100,
            totalMonthlyWageAddBack: 0,
            totalMonthlyPfImpact: 0,
            totalMonthlyGratuityImpact: 0,
            fixedTermCount: 1,
            fixedTermEligibleCount: 1,
            missingAppointmentLettersCount: 0,
          },
          employees: [],
        },
      });
    }
    if (pathname === "/api/payroll/statutory/filings" && method === "GET") {
      return fulfillJson(200, { success: true, filings: state.statutoryFilings });
    }
    if (pathname === "/api/payroll/statutory/epf/generate" && method === "POST") {
      const generated = {
        id: "filing-epf-gen-2",
        returnType: "EPF_ECR",
        wageMonth: 11,
        wageYear: 2026,
        totalMembers: 25,
        totalWages: 375000,
        totalEmployeeShare: 45000,
        totalEmployerShare: 45000,
        totalChallanAmount: 90000,
        fileFormat: "txt",
        fileName: "EPF_ECR_2026_11.txt",
        challanTrrn: null,
        status: "generated",
      };
      state.statutoryFilings = [generated, ...state.statutoryFilings];
      return fulfillJson(201, { success: true, fileName: generated.fileName, filing: generated });
    }
    if (
      pathname.startsWith("/api/payroll/statutory/filings/") &&
      pathname.endsWith("/record-challan") &&
      method === "POST"
    ) {
      const body = req.postDataJSON() || {};
      const filingId = pathname.split("/")[5];
      state.statutoryFilings = state.statutoryFilings.map((f) =>
        f.id === filingId ? { ...f, challanTrrn: body.challanTrrn || "1012609012345", status: "paid" } : f
      );
      return fulfillJson(200, { success: true, challanTrrn: body.challanTrrn });
    }

    // Scenario 5: Suites & Mail
    if (pathname === "/api/projects/workspace") {
      return fulfillJson(200, {
        success: true,
        data: {
          favorites: [],
          allProjects: [
            {
              id: "proj-1",
              name: "Enterprise HRMS Launch",
              description: "Q4 rollout checklist",
              status: "active",
              isFavorite: false,
              members: [],
              updatedAt: new Date().toISOString(),
            },
          ],
          companyStuff: [],
          archivedProjects: [],
          deletedProjects: [],
        },
      });
    }
    if (pathname === "/api/projects/proj-1/workspace-detail") {
      return fulfillJson(200, {
        success: true,
        data: {
          project: {
            id: "proj-1",
            name: "Enterprise HRMS Launch",
            description: "Q4 rollout checklist",
            status: "active",
            members: [],
            updatedAt: new Date().toISOString(),
          },
          tasks: [],
          milestones: [],
          myAccessLevel: "can_edit",
          orgUsers: [],
        },
      });
    }
    if (pathname === "/api/crm/leads" || pathname === "/api/crm/contacts" || pathname === "/api/crm/companies") {
      return fulfillJson(200, []);
    }
    if (pathname === "/api/invoices") {
      return fulfillJson(200, []);
    }
    if (pathname === "/api/user/email-accounts") {
      return fulfillJson(200, []);
    }

    // Scenario 6: Employee Self-Service (/me/*)
    if (pathname === "/api/me/dashboard") {
      return fulfillJson(200, {
        success: true,
        data: {
          employee: {
            id: "emp-1",
            firstName: "Alex",
            lastName: "Rivera",
            employeeCode: "EMP-001",
            position: "Staff Engineer",
            department: { name: "Engineering" },
          },
          attendanceToday: { checkIn: null, checkOut: null, status: "not_checked_in" },
          attendanceSummary: { presentDays: 18, lateDays: 0, totalHours: 144 },
          leaveSummary: { remainingDays: 9, usedDays: 3, pendingCount: 1 },
          shiftToday: { name: "General Day Shift", startTime: "09:00", endTime: "18:00" },
          projects: [],
          tasks: [],
          performanceTrend: { labels: ["Mon", "Tue", "Wed"], values: [8, 8, 8], totalHours: 24, deltaPct: 0 },
          skills: [],
          teamMembers: [],
          notifications: [],
          meetings: [],
        },
      });
    }
    if (pathname === "/api/me/dashboard/masterhrms-widgets") {
      return fulfillJson(200, {
        success: true,
        data: {
          generatedAt: new Date().toISOString(),
          activityRings: {
            rings: [
              { key: "hours", label: "Hours", value: 7.5, goal: 8, unit: "h" },
              { key: "attendance", label: "Attendance", value: 96, goal: 100, unit: "%" },
              { key: "tasks", label: "Tasks", value: 4, goal: 5, unit: "" },
            ],
            primaryPct: 92,
            streak: 6,
            days: [
              { d: "Mon", v: [8, 100, 4] },
              { d: "Tue", v: [7.5, 96, 4], today: true },
            ],
          },
          teamWhosOut: { staffCount: 12, pages: [] },
          nextPayroll: {
            periodLabel: "November 2026",
            payDateLabel: "30 Nov 2026",
            daysUntil: 8,
            currency: "INR",
            lastNetAmount: 95000,
          },
          myTrack: {
            title: "Q4 Goals",
            doneCount: 2,
            totalCount: 3,
            items: [],
          },
        },
      });
    }
    if (pathname === "/api/v1/me/leave/applications") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "lv-me-1",
            leaveTypeId: "lt-1",
            leaveType: { id: "lt-1", name: "Casual Leave" },
            startDate: futureDate,
            endDate: futureDate,
            days: 1,
            status: "pending",
            reason: "Family errand",
          },
        ],
      });
    }
    if (pathname === "/api/v1/me/leave/balance") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "bal-1",
            leaveTypeId: "lt-1",
            leaveType: { id: "lt-1", name: "Casual Leave" },
            allocated: 12,
            used: 3,
            remaining: 9,
          },
        ],
      });
    }
    if (pathname === "/api/me/documents/contracts") {
      return fulfillJson(200, {
        success: true,
        data: [
          {
            id: "ctr-me-1",
            contractNumber: "CTR-2026-001",
            title: "Full-Time Employment Agreement",
            employeeId: "emp-1",
            employee: { id: "emp-1", firstName: "Alex", lastName: "Rivera", employeeCode: "EMP-001" },
            startDate: "2024-03-01",
            salary: 1200000,
            status: "active",
          },
        ],
      });
    }
    if (pathname === "/api/v1/me/attendance/shifts") {
      return fulfillJson(200, {
        rosters: [
          {
            id: "roster-me-1",
            shift: {
              id: "shift-me-1",
              name: "General Day Shift",
              description: "Employee assigned morning schedule",
              startTime: "09:00",
              endTime: "18:00",
              breakMinutes: 60,
              gracePeriodMinutes: 15,
              isNightShift: false,
              status: "active",
              workingHours: 8,
            },
          },
        ],
      });
    }

    return fulfillJson(200, { success: true, data: [] });
  });

  return state;
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const results = [];
  const diagnostics = {};

  try {
    // =========================================================================
    // SCENARIO 1 — Public & Auth (/, /pricing, /login)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachCoreMockApi(page, null, apiLog);

      // Home "/" mobile 390x844
      await page.goto(`${BASE_URL}/`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.locator("h1").first().waitFor({ state: "visible", timeout: 25000 });
      const homeOverflow = await assertNoHorizontalOverflow(page, "Public / (390x844)");

      // Pricing "/pricing" mobile 390x844
      await page.goto(`${BASE_URL}/pricing`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByText(/Full feature comparison across plans/i).waitFor({ state: "visible", timeout: 25000 });
      const pricingOverflow = await assertNoHorizontalOverflow(page, "Public /pricing (390x844)");

      // Login "/login" mobile 390x844
      const oauthConfigReq = page.waitForResponse(
        (res) => res.url().includes("/api/auth/oauth/config"),
        { timeout: 30000 }
      );
      await page.goto(`${BASE_URL}/login`, { waitUntil: "load", timeout: 45000 });
      await oauthConfigReq.catch(() => {});
      const emailInput = page.locator('input[type="email"]').first();
      const passwordInput = page.locator('input[autocomplete="current-password"]').first();
      const signInBtn = page.getByRole("button", { name: /^Sign In$/i }).first();

      const emailFont = await assertMinFontSize(emailInput, "/login email input", 16);
      const passFont = await assertMinFontSize(passwordInput, "/login password input", 16);
      const signInBox = await assertMinTapTarget(signInBtn, "/login Sign In CTA", 44);
      const loginOverflow = await assertNoHorizontalOverflow(page, "Public /login (390x844)");

      // Interactive login form validation (native required/typeMismatch + password toggle; never touching Turnstile)
      await emailInput.fill("not-an-email");
      const invalidEmail = await emailInput.evaluate((el) => el.validity.typeMismatch);
      assert.equal(invalidEmail, true, "/login email input should reject invalid email syntax");
      await emailInput.fill("alex@acme.test");
      const missingPassword = await passwordInput.evaluate((el) => el.validity.valueMissing);
      assert.equal(missingPassword, true, "/login password input should enforce required validation");

      const togglePwBtn = page.getByRole("button", { name: /Toggle password visibility/i });
      await assertMinTapTarget(togglePwBtn, "/login password toggle", 44, 44);
      await togglePwBtn.click();
      await page.waitForFunction(
        () => document.querySelector('input[autocomplete="current-password"]')?.getAttribute("type") === "text",
        null,
        { timeout: 10000 }
      );

      // Mocked auth error handling via Forgot Password flow (does not depend on Turnstile)
      await page.getByRole("button", { name: /Forgot Password\?/i }).click();
      const resetEmailInput = page.locator('input[type="email"]').first();
      await resetEmailInput.fill("missing-user@acme.test");
      await page.getByRole("button", { name: /Send Reset Instructions/i }).click();
      await page.getByText(/No account found with this email address/i).first().waitFor({ state: "visible", timeout: 15000 });
      assert.equal(
        apiLog.some((x) => x.includes("POST /api/auth/forgot-password")),
        true,
        "Expected mocked POST /api/auth/forgot-password call"
      );

      assert.equal(pageErrors.length, 0, `Scenario 1 pageErrors: ${pageErrors.join("; ")}`);
      diagnostics.scenario1 = { homeOverflow, pricingOverflow, loginOverflow, emailFont, passFont, signInBox };
      await context.close();
      results.push("Scenario 1: Public & Auth (/, /pricing, /login) mobile overflow, >=16px inputs, >=44px Sign In CTA & validation/error handling PASSED");
    }

    // =========================================================================
    // SCENARIO 2 — Core HR Dashboard & Employees (/hr, /hr/employees)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(context, hrAdminProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      const mockState = await attachCoreMockApi(page, hrAdminProfile, apiLog, { widgetMode: "partial" });

      // Part A: Partial widget payload
      await page.goto(`${BASE_URL}/hr`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const tabMetrics = {};
      for (const tabLabel of ["Overview", "Employees", "Attendance", "Payroll"]) {
        const tabBtn = page.getByRole("button", { name: new RegExp(`^${tabLabel}`, "i") }).first();
        tabMetrics[tabLabel] = await assertMinTapTarget(tabBtn, `/hr sub-tab ${tabLabel}`, 44);
      }
      // Exercise switching sub-tabs cleanly under partial widget payload
      await page.getByRole("button", { name: /^Employees/i }).first().click();
      await page.getByRole("button", { name: /^Attendance/i }).first().click();
      await page.getByRole("button", { name: /^Payroll/i }).first().click();
      await page.getByRole("button", { name: /^Overview/i }).first().click();

      // Part B: Full widget payload
      mockState.widgetMode = "full";
      await page.reload({ waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByRole("button", { name: /^Overview/i }).first().waitFor({ state: "visible", timeout: 25000 });
      await page.getByText(/November 2026|Rohan Mehta|Q4 Pulse/i).first().waitFor({ state: "visible", timeout: 25000 });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "01-hr-dashboard-and-tabs.png"), fullPage: false });

      // Part C: /hr/employees Add Employee CTA >= 44px & navigation
      await page.goto(`${BASE_URL}/hr/employees`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const addEmployeeCta = page.getByRole("link", { name: /Add Employee/i }).first();
      const addEmpBox = await assertMinTapTarget(addEmployeeCta, "/hr/employees Add Employee CTA", 44);
      await addEmployeeCta.click();
      await page.waitForURL(/\/hr\/employees\/new/, { timeout: 25000 });
      await page.locator("input").first().waitFor({ state: "visible", timeout: 25000 });

      assert.equal(pageErrors.length, 0, `Scenario 2 pageErrors: ${pageErrors.join("; ")}`);
      diagnostics.scenario2 = { tabMetrics, addEmpBox };
      await context.close();
      results.push("Scenario 2: Core HR Dashboard (/hr sub-tabs >=44px, partial & full widgets) & /hr/employees Add Employee CTA PASSED");
    }

    // =========================================================================
    // SCENARIO 3 — Calendar Wave 3A Tap Targets & 12h Compliance (/hr/calendar, /hr/attendance/shifts)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
      await seedAuthContext(context, hrAdminProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachCoreMockApi(page, hrAdminProfile, apiLog);

      // Mobile 390x844 Calendar Wave 3A check
      await page.goto(`${BASE_URL}/hr/calendar`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const prevBtn = page.getByRole("button", { name: /^Previous$/i });
      const nextBtn = page.getByRole("button", { name: /^Next$/i });
      const prevBox = await assertMinTapTarget(prevBtn, "/hr/calendar mobile Prev", 44, 44);
      const nextBox = await assertMinTapTarget(nextBtn, "/hr/calendar mobile Next", 44, 44);

      const viewPillMetrics = {};
      for (const viewLabel of ["Month", "Week", "Day", "Year", "List"]) {
        const pill = page.locator("button:visible", { hasText: new RegExp(`^${viewLabel}$`) }).first();
        viewPillMetrics[viewLabel] = await assertMinTapTarget(pill, `/hr/calendar mobile ${viewLabel} pill`, 44, 44);
      }
      const calMobileOverflow = await assertNoHorizontalOverflow(page, "/hr/calendar mobile (390x844)");
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "02-calendar-mobile-390px.png"), fullPage: false });

      // Switch to desktop and inspect /hr/attendance/shifts Create modal for 12h TimeSelect12h (zero <input type="time">)
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${BASE_URL}/hr/attendance/shifts`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const addShiftBtn = page.getByRole("button", { name: /Add Shift/i }).first();
      const addShiftBox = await assertMinTapTarget(addShiftBtn, "/hr/attendance/shifts Add Shift CTA", 44);
      await addShiftBtn.click();

      const shiftDialog = page.getByRole("dialog");
      await shiftDialog.getByText(/Add New Shift/i).waitFor({ state: "visible", timeout: 15000 });

      const nativeTimeInputs = await shiftDialog.locator('input[type="time"]').count();
      assert.equal(nativeTimeInputs, 0, `/hr/attendance/shifts modal contains ${nativeTimeInputs} native <input type="time"> elements`);

      // Verify 12h AM/PM TimeSelect12h controls exist and show AM/PM
      const startPeriod = shiftDialog.locator('[aria-label="Shift start time AM/PM"], #shift-start button').last();
      await startPeriod.waitFor({ state: "visible", timeout: 10000 });
      const dialogText = await shiftDialog.innerText();
      assert.match(dialogText, /\bAM\b/, "Shift create modal should display 12h AM selector");
      assert.match(dialogText, /\bPM\b/, "Shift create modal should display 12h PM selector");

      assert.equal(pageErrors.length, 0, `Scenario 3 pageErrors: ${pageErrors.join("; ")}`);
      diagnostics.scenario3 = { prevBox, nextBox, viewPillMetrics, calMobileOverflow, addShiftBox, nativeTimeInputs };
      await context.close();
      results.push("Scenario 3: Calendar mobile 390x844 Wave 3A tap targets (>=44px, 0px overflow) & Shifts 12h TimeSelect12h (0 type=time) PASSED");
    }

    // =========================================================================
    // SCENARIO 4 — Leave, Payroll & Statutory Returns
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(context, hrAdminProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachCoreMockApi(page, hrAdminProfile, apiLog);

      // 4A: /hr/leave/applications
      await page.goto(`${BASE_URL}/hr/leave/applications`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const addLeaveBtn = page.getByRole("button", { name: /Add Leave Application/i }).first();
      const addLeaveBox = await assertMinTapTarget(addLeaveBtn, "/hr/leave/applications Add Leave Application CTA", 44);
      await addLeaveBtn.click();
      const leaveDialog = page.getByRole("dialog");
      await leaveDialog.getByText(/New Leave Application/i).waitFor({ state: "visible", timeout: 15000 });
      assert.equal(await leaveDialog.locator('input[type="time"]').count(), 0, "Leave modal must have zero native time inputs");
      await page.keyboard.press("Escape");

      // 4B: /hr/payroll
      await page.goto(`${BASE_URL}/hr/payroll`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByText(/Payroll & Compensation/i).first().waitFor({ state: "visible", timeout: 25000 });
      const commandHubCta = page.getByRole("link", { name: /Open Command Hub/i }).first();
      const commandHubBox = await assertMinTapTarget(commandHubCta, "/hr/payroll Open Command Hub CTA", 44);

      // 4C: Record status of /hr/payroll/statutory (note: canonical statutory returns route is /hr/payroll/forms)
      const statutoryRouteProbe = await page.request.get(`${BASE_URL}/hr/payroll/statutory`);
      const statutoryRouteStatus = statutoryRouteProbe.status();

      // 4D: Statutory Returns Workspace at /hr/payroll/forms (EPF ECR & ESIC Filings tab)
      await page.goto(`${BASE_URL}/hr/payroll/forms`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByText(/Statutory Forms, Returns/i).first().waitFor({ state: "visible", timeout: 25000 });
      const ecrTab = page.getByRole("tab", { name: /EPF ECR & ESIC Filings/i });
      await ecrTab.click();

      const generateEcrBtn = page.getByRole("button", { name: /Generate ECR/i }).first();
      const generateEcrBox = await assertMinTapTarget(generateEcrBtn, "Statutory Generate ECR CTA", 44);
      await generateEcrBtn.click();

      const genDialog = page.getByRole("dialog");
      await genDialog.getByText(/Generate EPF ECR 2\.0 Return/i).waitFor({ state: "visible", timeout: 15000 });
      await genDialog.locator('[role="combobox"]').first().click();
      await page.getByRole("option", { name: /11\/2026/i }).first().click();
      const generateSubmitBtn = genDialog.getByRole("button", { name: /Generate Portal File/i });
      await assertMinTapTarget(generateSubmitBtn, "Generate Portal File CTA", 44);
      await generateSubmitBtn.click();

      await page.getByText(/EPF_ECR_2026_11\.txt|generated successfully/i).first().waitFor({ state: "visible", timeout: 15000 });
      assert.equal(
        apiLog.some((x) => x.includes("POST /api/payroll/statutory/epf/generate")),
        true,
        "Expected POST /api/payroll/statutory/epf/generate"
      );
      assert.equal(
        apiLog.some((x) => x.includes("/payroll/statutory/ecr/generate")),
        false,
        "Must NOT call legacy /payroll/statutory/ecr/generate"
      );

      // Record Challan TRRN
      const recordTrrnBtn = page.getByRole("button", { name: /Record TRRN/i }).first();
      const recordTrrnBox = await assertMinTapTarget(recordTrrnBtn, "Statutory Record TRRN CTA", 44);
      await recordTrrnBtn.click();

      const trrnDialog = page.getByRole("dialog");
      await trrnDialog.getByText(/Record Government Challan TRRN/i).waitFor({ state: "visible", timeout: 15000 });
      await trrnDialog.locator("input").first().fill("1012609012345");
      await trrnDialog.getByRole("button", { name: /Save TRRN/i }).click();
      await page.getByText(/TRRN: 1012609012345/i).first().waitFor({ state: "visible", timeout: 15000 });
      assert.equal(
        apiLog.some((x) => /POST \/api\/payroll\/statutory\/filings\/[^/]+\/record-challan/.test(x)),
        true,
        "Expected POST /api/payroll/statutory/filings/:id/record-challan"
      );

      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "03-statutory-returns-ecr-trrn.png"), fullPage: false });

      assert.equal(pageErrors.length, 0, `Scenario 4 pageErrors: ${pageErrors.join("; ")}`);
      diagnostics.scenario4 = {
        addLeaveBox,
        commandHubBox,
        statutoryRouteStatus,
        generateEcrBox,
        recordTrrnBox,
      };
      await context.close();
      results.push(
        `Scenario 4: Leave, Payroll & Statutory Returns (EPF /epf/generate + /record-challan, >=44px CTAs; /hr/payroll/statutory HTTP ${statutoryRouteStatus}, canonical workspace at /hr/payroll/forms) PASSED`
      );
    }

    // =========================================================================
    // SCENARIO 5 — Suites & Mail (/projects, /crm, /invoices, /mail -> /email)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(context, hrAdminProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachCoreMockApi(page, hrAdminProfile, apiLog);

      // 5A: /mail -> /email redirect
      await page.goto(`${BASE_URL}/mail`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForURL(/\/email(\?|$)/, { timeout: 25000 });
      await page.getByText(/Mail Inbox/i).first().waitFor({ state: "visible", timeout: 25000 });

      // 5B: /projects -> Create New Project CTA >= 44px & modal opens
      await page.goto(`${BASE_URL}/projects`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const createProjectBtn = page.getByTestId("btn-create-new-project");
      const createProjectBox = await assertMinTapTarget(createProjectBtn, "/projects Create New Project CTA", 44);
      await createProjectBtn.click();
      await page.getByRole("dialog").getByText(/Create New Project/i).first().waitFor({ state: "visible", timeout: 15000 });
      await page.keyboard.press("Escape");

      // 5C: /crm -> Add Deal / Lead CTA >= 44px & modal opens
      await page.goto(`${BASE_URL}/crm`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const addDealBtn = page.getByRole("button", { name: /Add Deal \/ Lead/i }).first();
      const addDealBox = await assertMinTapTarget(addDealBtn, "/crm Add Deal / Lead CTA", 44);
      await addDealBtn.click();
      await page.getByRole("dialog").first().waitFor({ state: "visible", timeout: 15000 });
      await page.keyboard.press("Escape");

      // 5D: /invoices -> New Invoice CTA >= 44px & navigates cleanly to /invoice/create
      await page.goto(`${BASE_URL}/invoices`, { waitUntil: "domcontentloaded", timeout: 45000 });
      const newInvoiceBtn = page.getByRole("button", { name: /New Invoice/i }).first();
      const newInvoiceBox = await assertMinTapTarget(newInvoiceBtn, "/invoices New Invoice CTA", 44);
      await newInvoiceBtn.click();
      await page.waitForURL(/\/invoice\/create/, { timeout: 25000 });
      await page.getByText(/Customer \/ Client Name/i).first().waitFor({ state: "visible", timeout: 25000 });

      assert.equal(pageErrors.length, 0, `Scenario 5 pageErrors: ${pageErrors.join("; ")}`);
      diagnostics.scenario5 = { createProjectBox, addDealBox, newInvoiceBox };
      await context.close();
      results.push("Scenario 5: Suites & Mail (/mail -> /email redirect, /projects, /crm, /invoices >=44px CTAs & modals/routes) PASSED");
    }

    // =========================================================================
    // SCENARIO 6 — Role / Portal Isolation (Employee on /me/* & /tenant/settings guard)
    // =========================================================================
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await seedAuthContext(context, employeeProfile);
      const page = await context.newPage();
      const apiLog = [];
      const pageErrors = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));
      await attachCoreMockApi(page, employeeProfile, apiLog);

      // 6A: /me/dashboard
      await page.goto(`${BASE_URL}/me/dashboard`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByText(/Alex Rivera|General Day Shift|Overview/i).first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(800);

      // 6B: /me/leave
      await page.goto(`${BASE_URL}/me/leave`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByText(/Casual Leave|Leave/i).first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(600);

      // 6C: /me/documents/contracts
      await page.goto(`${BASE_URL}/me/documents/contracts`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByText(/CTR-2026-001|Full-Time Employment Agreement/i).first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(600);

      // 6D: /me/attendance/shifts
      await page.goto(`${BASE_URL}/me/attendance/shifts`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.getByText(/General Day Shift/i).first().waitFor({ state: "visible", timeout: 25000 });
      await page.waitForTimeout(600);

      // Verify ESS routes hit self-scoped /me/* endpoints and NEVER call HR-wide admin endpoints
      assert.equal(apiLog.some((x) => x.includes("/api/me/dashboard")), true, "Expected /api/me/dashboard");
      assert.equal(apiLog.some((x) => x.includes("/api/v1/me/leave/applications")), true, "Expected /api/v1/me/leave/applications");
      assert.equal(apiLog.some((x) => x.includes("/api/v1/me/leave/balance")), true, "Expected /api/v1/me/leave/balance");
      assert.equal(apiLog.some((x) => x.includes("/api/me/documents/contracts")), true, "Expected /api/me/documents/contracts");
      assert.equal(apiLog.some((x) => x.includes("/api/v1/me/attendance/shifts")), true, "Expected /api/v1/me/attendance/shifts");

      const leakedHrCalls = apiLog.filter((x) =>
        /\/api\/(v1\/)?hr\/(dashboard|employees|leave\/applications|documents\/contracts|attendance\/shifts)/.test(x)
      );
      assert.equal(
        leakedHrCalls.length,
        0,
        `ESS routes leaked HR-wide API endpoints: ${leakedHrCalls.join(", ")}`
      );

      // 6E: Employee attempting /tenant/settings must be guarded (redirected to /me/dashboard)
      await page.goto(`${BASE_URL}/tenant/settings`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.waitForURL(/\/me\/dashboard/, { timeout: 20000 });
      const settingsVisible = await page.getByText("Settings Overview Hub").isVisible().catch(() => false);
      assert.equal(settingsVisible, false, "Employee must not see Tenant Settings Overview Hub");

      assert.equal(pageErrors.length, 0, `Scenario 6 pageErrors: ${pageErrors.join("; ")}`);
      diagnostics.scenario6 = {
        essCallsVerified: 5,
        leakedHrCalls: leakedHrCalls.length,
        redirectedFromTenantSettingsTo: page.url(),
      };
      await context.close();
      results.push("Scenario 6: Employee ESS isolation (/me/dashboard, /me/leave, /me/documents/contracts, /me/attendance/shifts) & /tenant/settings guard PASSED");
    }

    console.log(JSON.stringify({ ok: true, results, diagnostics }, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error("PLAYWRIGHT_CORE_HRMS_FAILURE:", err);
  process.exit(1);
});
