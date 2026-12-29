import type { BrowserContext, Page } from "playwright/test";

export const E2E_MODE = process.env.E2E_STAGING_URL ? "staging" : "local-mock";
export const E2E_TENANT_ALPHA = "tenant-cb5-e2e-alpha";
export const E2E_TENANT_BETA = "tenant-cb5-e2e-beta";

export interface TestUserProfile {
  id: string;
  userId: string;
  tenant_id: string;
  tenantId: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  tenant: {
    id: string;
    name: string;
    slug: string;
    timezone: string;
    isOnboarded: boolean;
    enabledModules: string[];
  };
  roles: string[];
  workspaceRole: { id: string; name: string; isActive: boolean };
  permissions: string[];
  deniedPermissions: string[];
  enabledModules: string[];
  coreModules: Array<{ key: string; effectiveEnabled: boolean; enabled: boolean }>;
  activeAddons: string[];
  allowedDashboards: string[];
}

const CORE_MODULES = [
  "hrms",
  "core_hr",
  "payroll",
  "attendance",
  "leave",
  "calendar",
  "meetings",
].map((key) => ({ key, effectiveEnabled: true, enabled: true }));

export const HR_ADMIN_FIXTURE: TestUserProfile = {
  id: "e2e-user-hr-alpha",
  userId: "e2e-user-hr-alpha",
  tenant_id: E2E_TENANT_ALPHA,
  tenantId: E2E_TENANT_ALPHA,
  full_name: "Priya Krishnan (Test HR)",
  email: "hr.test@cb5-alpha.example",
  avatar_url: null,
  tenant: {
    id: E2E_TENANT_ALPHA,
    name: "CB5 Alpha Test Corp",
    slug: "cb5-alpha",
    timezone: "Asia/Kolkata",
    isOnboarded: true,
    enabledModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar"],
  },
  roles: ["tenant_admin", "hr_admin", "payroll_admin"],
  workspaceRole: { id: "role-hr-alpha", name: "HR Admin", isActive: true },
  permissions: [
    "hrm.employees.view",
    "hrm.employees.create",
    "hrm.employees.edit",
    "hrm.onboarding.view",
    "hrm.onboarding.manage",
    "hrm.attendance.view",
    "hrm.attendance.manage",
    "hrm.leave.view",
    "hrm.leave.approve",
    "hrm.payroll.view",
    "hrm.payroll.manage",
    "hrm.payroll.approve",
    "hrm.lifecycle.view",
    "hrm.lifecycle.manage",
    "hrm.exit.view",
    "hrm.exit.manage",
  ],
  deniedPermissions: [],
  enabledModules: ["hrms", "core_hr", "payroll", "attendance", "leave", "calendar"],
  coreModules: CORE_MODULES,
  activeAddons: [],
  allowedDashboards: ["/hr", "/tenant"],
};

export const EMPLOYEE_FIXTURE: TestUserProfile = {
  id: "e2e-user-emp-alpha",
  userId: "e2e-user-emp-alpha",
  tenant_id: E2E_TENANT_ALPHA,
  tenantId: E2E_TENANT_ALPHA,
  full_name: "Karthik Raj (Test Employee)",
  email: "karthik.test@cb5-alpha.example",
  avatar_url: null,
  tenant: {
    id: E2E_TENANT_ALPHA,
    name: "CB5 Alpha Test Corp",
    slug: "cb5-alpha",
    timezone: "Asia/Kolkata",
    isOnboarded: true,
    enabledModules: ["hrms", "core_hr", "attendance", "leave"],
  },
  roles: ["employee"],
  workspaceRole: { id: "role-emp-alpha", name: "Employee", isActive: true },
  permissions: ["ess.view", "ess.attendance.view", "ess.leave.apply", "ess.exit.apply"],
  deniedPermissions: ["hrm.employees.create", "hrm.payroll.manage", "hrm.onboarding.manage"],
  enabledModules: ["hrms", "core_hr", "attendance", "leave"],
  coreModules: CORE_MODULES.slice(0, 5),
  activeAddons: [],
  allowedDashboards: ["/me"],
};

export function makeTestJwt(profile: TestUserProfile): string {
  const b64u = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj), "utf8")
      .toString("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
  return `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({
    userId: profile.id,
    tenantId: profile.tenantId,
    roles: profile.roles,
    permissions: profile.permissions,
    deniedPermissions: profile.deniedPermissions,
    exp: Math.floor(Date.now() / 1000) + 3600,
  })}.cb5-e2e-mock-sig`;
}

export async function seedIsolatedAuthSession(
  context: BrowserContext,
  profile: TestUserProfile
): Promise<void> {
  const token = makeTestJwt(profile);
  await context.addInitScript(
    ({ tok, usr }) => {
      localStorage.setItem("hrms_auth_token", tok);
      localStorage.setItem("auth_token", tok);
      localStorage.setItem("hrms_user", JSON.stringify(usr));
    },
    { tok: token, usr: profile }
  );
}

export interface MockHrmsState {
  onboardingRecords: Array<Record<string, any>>;
  employees: Array<Record<string, any>>;
  attendanceRecords: Array<Record<string, any>>;
  leaveApplications: Array<Record<string, any>>;
  payrollRuns: Array<Record<string, any>>;
  resignations: Array<Record<string, any>>;
  alumni: Array<Record<string, any>>;
  apiCalls: string[];
}

export function createInitialMockState(): MockHrmsState {
  return {
    onboardingRecords: [
      {
        id: "onb-seed-1",
        tenantId: E2E_TENANT_ALPHA,
        candidateName: "Ananya Iyer",
        email: "ananya.iyer@cb5-alpha.example",
        department: "Engineering",
        designation: "QA Engineer",
        joiningDate: "2027-01-15",
        status: "in_progress",
        completionPct: 50,
      },
    ],
    employees: [
      {
        id: "emp-alpha-1",
        tenantId: E2E_TENANT_ALPHA,
        employeeCode: "EMP-1001",
        firstName: "Karthik",
        lastName: "Raj",
        email: "karthik.test@cb5-alpha.example",
        phone: "+919876543210",
        position: "Software Engineer",
        employmentType: "full_time",
        status: "active",
        joinedAt: "2025-04-01T00:00:00.000Z",
        department: { id: "dept-eng", name: "Engineering" },
        branch: { id: "br-blr", name: "Bengaluru HQ" },
        designation: { id: "des-se", name: "Software Engineer" },
      },
      {
        id: "emp-beta-secret",
        tenantId: E2E_TENANT_BETA,
        employeeCode: "BETA-999",
        firstName: "Isolated",
        lastName: "TenantB",
        email: "secret@cb5-beta.example",
        status: "active",
      },
    ],
    attendanceRecords: [
      {
        id: "att-1",
        tenantId: E2E_TENANT_ALPHA,
        employeeId: "emp-alpha-1",
        date: "2026-12-28",
        checkIn: "2026-12-28T03:45:00.000Z",
        checkOut: "2026-12-28T12:30:00.000Z",
        status: "present",
        workHours: 8.75,
      },
    ],
    leaveApplications: [
      {
        id: "lv-seed-1",
        tenantId: E2E_TENANT_ALPHA,
        employeeId: "emp-alpha-1",
        employee: { firstName: "Karthik", lastName: "Raj", employeeCode: "EMP-1001" },
        leaveType: { id: "lt-cl", name: "Casual Leave", color: "#0d9488" },
        startDate: "2027-01-20",
        endDate: "2027-01-21",
        days: 2,
        reason: "Family function",
        status: "pending",
      },
    ],
    payrollRuns: [
      {
        id: "run-2026-11",
        tenantId: E2E_TENANT_ALPHA,
        name: "November 2026 Test Cycle",
        periodMonth: 11,
        periodYear: 2026,
        month: 11,
        year: 2026,
        status: "draft",
        approvalStatus: "pending",
        employeeCount: 1,
        totalGross: 100000,
        totalDeductions: 14200,
        totalNet: 85800,
      },
    ],
    resignations: [
      {
        id: "res-seed-1",
        tenantId: E2E_TENANT_ALPHA,
        employeeId: "emp-alpha-1",
        employee: { firstName: "Karthik", lastName: "Raj", employeeCode: "EMP-1001" },
        resignationDate: "2026-12-29",
        lastWorkingDay: "2027-02-27",
        reason: "Higher studies",
        status: "pending",
        fnfSettlement: {
          status: "draft",
          netPayable: 145000,
          gratuityAmount: 0,
          leaveEncashment: 22000,
          recoveries: 0,
        },
      },
    ],
    alumni: [
      {
        id: "emp-alumni-1",
        tenantId: E2E_TENANT_ALPHA,
        employeeCode: "EMP-0420",
        firstName: "Divya",
        lastName: "Menon",
        email: "divya.alumni@cb5-alpha.example",
        status: "terminated",
        exitDate: "2026-08-31",
        rehireEligible: true,
      },
    ],
    apiCalls: [],
  };
}

export async function attachIsolatedHrmsApi(
  page: Page,
  profile: TestUserProfile | null,
  state: MockHrmsState = createInitialMockState()
): Promise<MockHrmsState> {
  await page.route("**/socket.io/**", (r) => r.abort());
  const isHr = Boolean(profile?.roles.some((r) => ["tenant_admin", "hr_admin", "payroll_admin"].includes(r)));

  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    if (!pathname.startsWith("/api/") && !pathname.startsWith("/auth/")) {
      return route.continue();
    }
    const method = req.method();
    const origin = req.headers()["origin"] || "http://127.0.0.1:3000";
    if (method === "OPTIONS") {
      return route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
          "access-control-allow-headers":
            req.headers()["access-control-request-headers"] ||
            "content-type,authorization,idempotency-key,x-tenant-id,x-workspace-slug",
        },
      });
    }
    state.apiCalls.push(`${method} ${pathname}`);

    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: {
          "access-control-allow-origin": origin,
          "access-control-allow-credentials": "true",
        },
        body: JSON.stringify(body),
      });

    // Public auth & signup status (FIX-041 fail-closed default)
    if (pathname.includes("/auth/signup-status")) {
      return json(200, {
        enabled: false,
        mode: "super_admin_only",
        turnstileConfigured: false,
        turnstileMode: "enforce",
        turnstileSiteKey: null,
        smtpConfigured: false,
        otpExpiryMinutes: 5,
        resendCooldownSeconds: 30,
        maxOtpAttempts: 5,
      });
    }
    if (pathname === "/api/auth/me") {
      if (!profile) return json(401, { error: "Unauthenticated" });
      return json(200, profile);
    }
    if (pathname === "/api/auth/oauth/config") {
      return json(200, { google: { enabled: false }, microsoft: { enabled: false } });
    }
    if (pathname === "/api/workspace/subscription") {
      return json(200, { status: "active", planName: "Enterprise Test", isExpired: false });
    }
    if (pathname === "/api/addons/entitlements") {
      return json(200, { entitlements: { hrms: true, payroll: true } });
    }
    if (pathname === "/api/system/maintenance-status") {
      return json(200, { active: false });
    }
    if (pathname.startsWith("/api/workspace-settings") || pathname.includes("/settings/tenant")) {
      return json(200, {
        success: true,
        data: {
          tenant: profile?.tenant || { id: E2E_TENANT_ALPHA, name: "CB5 Alpha Test Corp", slug: "cb5-alpha" },
          currency: { defaultCurrency: "INR", symbol: "₹", locale: "en-IN" },
          system: { defaultTimezone: "Asia/Kolkata", dateFormat: "dd/MM/yyyy", timeFormat: "hh:mm a" },
        },
      });
    }
    if (pathname === "/api/pusher/config") return json(200, { success: true, data: { enabled: false } });
    if (pathname === "/api/public/branding" || pathname === "/api/public/app-config") {
      return json(200, { name: "MasterHRMS", appName: "MasterHRMS", resolved: false, slug: "default" });
    }
    if (pathname.includes("/notifications") || pathname.includes("/announcements")) {
      return json(200, { success: true, data: [] });
    }

    // Journey 1 — Employee Onboarding
    if (pathname.includes("/onboarding") && !pathname.includes("/tenant-onboarding")) {
      if (!profile) return json(401, { error: "Unauthorized" });
      if (!isHr && (method !== "GET" || pathname.includes("/hr/"))) {
        return json(403, { error: "Forbidden: HR admin permission required" });
      }
      if (method === "GET") {
        return json(200, {
          success: true,
          data: state.onboardingRecords.filter((r) => r.tenantId === profile.tenantId),
        });
      }
      if (method === "POST") {
        const body = req.postDataJSON() || {};
        if (!body.candidateName || !body.email) {
          return json(400, { success: false, error: "candidateName and email are required" });
        }
        const rec = {
          id: `onb-${Date.now()}`,
          tenantId: profile.tenantId,
          candidateName: body.candidateName,
          email: body.email,
          department: body.department || "Engineering",
          designation: body.designation || "Associate",
          joiningDate: body.joiningDate || "2027-02-01",
          status: "pending",
          completionPct: 0,
        };
        state.onboardingRecords.unshift(rec);
        return json(201, { success: true, data: rec });
      }
    }

    // Journey 2 — Employee Create, Detail, Edit & Tenant Isolation
    if (pathname === "/api/hr/employees" || pathname === "/api/v1/hr/employees") {
      if (!profile) return json(401, { error: "Unauthorized" });
      if (!isHr) return json(403, { error: "Forbidden: HR permission required" });
      if (method === "GET") {
        const visible = state.employees.filter((e) => e.tenantId === profile.tenantId);
        return json(200, {
          success: true,
          data: visible,
          total: visible.length,
          totalPages: 1,
          statusCounts: { all: visible.length, active: visible.length, on_leave: 0, terminated: 0 },
        });
      }
      if (method === "POST") {
        const body = req.postDataJSON() || {};
        if (!body.firstName || !body.lastName || !body.email) {
          return json(400, { success: false, error: "First name, last name, and email are required." });
        }
        if (body.confirmBankAccount && body.confirmBankAccount !== body.bankAccount) {
          return json(400, { success: false, error: "Bank account number and confirmation do not match." });
        }
        const created = {
          id: `emp-alpha-${state.employees.length + 1}`,
          tenantId: profile.tenantId,
          employeeCode: body.employeeCode || `EMP-${1000 + state.employees.length + 1}`,
          firstName: body.firstName,
          lastName: body.lastName,
          email: body.email,
          phone: body.phone || "+919876543211",
          position: body.position || "Engineer",
          employmentType: body.employmentType || "full_time",
          status: "active",
          joinedAt: new Date().toISOString(),
        };
        state.employees.push(created);
        return json(201, { success: true, data: created });
      }
    }
    const empMatch = pathname.match(/^\/api(?:\/v1)?\/hr\/employees\/([^/]+)$/);
    if (empMatch) {
      if (!profile) return json(401, { error: "Unauthorized" });
      if (!isHr) return json(403, { error: "Forbidden" });
      const target = state.employees.find((e) => e.id === empMatch[1]);
      if (!target || target.tenantId !== profile.tenantId) {
        return json(404, { success: false, error: "Employee not found in current tenant" });
      }
      if (method === "GET") return json(200, { success: true, data: target });
      if (method === "PUT" || method === "PATCH") {
        const patch = req.postDataJSON() || {};
        Object.assign(target, patch);
        return json(200, { success: true, data: target });
      }
    }

    // Organization master lookups
    if (pathname.includes("/hr/organization/") || pathname.includes("/hr/attendance/shifts")) {
      return json(200, {
        success: true,
        data: [
          { id: "dept-eng", name: "Engineering" },
          { id: "br-blr", name: "Bengaluru HQ" },
        ],
      });
    }

    // Journey 3 — Attendance & Leave
    if (pathname.includes("/attendance") && method === "GET") {
      return json(200, {
        success: true,
        data: state.attendanceRecords.filter((a) => a.tenantId === profile?.tenantId),
        today: { checkIn: null, checkOut: null, status: "not_checked_in" },
      });
    }
    if (pathname.includes("/attendance/regularizations") && method === "POST") {
      const body = req.postDataJSON() || {};
      if (!body.reason || String(body.reason).trim().length < 5) {
        return json(400, { success: false, error: "Regularization reason must be at least 5 characters." });
      }
      return json(201, { success: true, data: { id: "reg-1", status: "pending", ...body } });
    }
    if (pathname.includes("/leave/types")) {
      return json(200, {
        success: true,
        data: [
          { id: "lt-cl", name: "Casual Leave", color: "#0d9488", isPaid: true },
          { id: "lt-sl", name: "Sick Leave", color: "#ef4444", isPaid: true },
        ],
      });
    }
    if (pathname.includes("/leave/balances")) {
      return json(200, {
        success: true,
        data: [{ leaveTypeId: "lt-cl", leaveTypeName: "Casual Leave", allocated: 12, used: 3, remaining: 9 }],
      });
    }
    if (pathname.includes("/leave/applications")) {
      if (method === "GET") {
        return json(200, {
          success: true,
          data: state.leaveApplications.filter((l) => l.tenantId === profile?.tenantId),
          total: state.leaveApplications.length,
          page: 1,
          limit: 15,
        });
      }
      if (method === "POST" && !pathname.includes("/action") && !pathname.includes("/approve") && !pathname.includes("/reject")) {
        const body = req.postDataJSON() || {};
        if (!body.startDate || !body.endDate || !body.reason) {
          return json(400, { success: false, error: "Start date, end date, and reason are required." });
        }
        const created = {
          id: `lv-${Date.now()}`,
          tenantId: profile?.tenantId || E2E_TENANT_ALPHA,
          employeeId: "emp-alpha-1",
          employee: { firstName: "Karthik", lastName: "Raj", employeeCode: "EMP-1001" },
          leaveType: { id: body.leaveTypeId || "lt-cl", name: "Casual Leave", color: "#0d9488" },
          startDate: body.startDate,
          endDate: body.endDate,
          days: body.days || 1,
          reason: body.reason,
          status: "pending",
        };
        state.leaveApplications.unshift(created);
        return json(201, { success: true, data: created });
      }
      if (method === "POST" || method === "PATCH" || method === "PUT") {
        if (!isHr) return json(403, { error: "Forbidden: approver permission required" });
        const body = req.postDataJSON() || {};
        const nextStatus = body.action === "reject" || pathname.includes("reject") ? "rejected" : "approved";
        if (nextStatus === "rejected" && !body.comments && !body.reason) {
          return json(400, { success: false, error: "Rejection reason is required." });
        }
        const target = state.leaveApplications[0];
        if (target) target.status = nextStatus;
        return json(200, { success: true, data: target });
      }
    }

    // Journey 4 — Payroll Run & Fail-Closed Bank Payout
    if (pathname.includes("/payroll/runs") || pathname.includes("/hr/payroll/runs")) {
      if (!isHr) return json(403, { error: "Forbidden: payroll permission required" });
      if (method === "GET") {
        return json(200, { success: true, runs: state.payrollRuns, data: state.payrollRuns });
      }
      if (pathname.includes("/approve") && (method === "POST" || method === "PATCH")) {
        state.payrollRuns[0].status = "approved";
        state.payrollRuns[0].approvalStatus = "approved";
        return json(200, { success: true, data: state.payrollRuns[0] });
      }
      if (method === "POST") {
        const body = req.postDataJSON() || {};
        if (!body.periodMonth || !body.periodYear) {
          return json(400, { success: false, error: "periodMonth and periodYear are required." });
        }
        const created = {
          id: `run-${body.periodYear}-${body.periodMonth}`,
          tenantId: profile?.tenantId || E2E_TENANT_ALPHA,
          name: `Test Run ${body.periodMonth}/${body.periodYear}`,
          periodMonth: body.periodMonth,
          periodYear: body.periodYear,
          status: "processed",
          approvalStatus: "pending",
          employeeCount: 1,
          totalGross: 100000,
          totalDeductions: 14200,
          totalNet: 85800,
        };
        state.payrollRuns.unshift(created);
        return json(201, { success: true, data: created });
      }
    }
    if (pathname.includes("/direct-payout") || pathname.includes("/bank-disbursement/direct-payout")) {
      // Strictly fail-closed — NEVER simulates real bank transfer
      return json(503, {
        success: false,
        code: "DIRECT_BANK_PAYOUT_NOT_CONFIGURED",
        error: "Direct bank payout provider credentials are not configured in this test environment.",
      });
    }

    // Journey 5 — Exit, F&F Settlement & Alumni RBAC
    if (pathname.includes("/resignations") || pathname.includes("/exit")) {
      if (pathname.includes("/fnf/other-employee") && !isHr) {
        return json(403, { success: false, error: "Forbidden: cannot access another employee's F&F settlement" });
      }
      if (method === "GET") {
        return json(200, {
          success: true,
          data: state.resignations.filter((r) => r.tenantId === profile?.tenantId),
        });
      }
      if (method === "POST" && !pathname.includes("/approve") && !pathname.includes("/reject")) {
        const body = req.postDataJSON() || {};
        if (!body.reason) return json(400, { success: false, error: "Resignation reason is required" });
        const created = {
          id: `res-${Date.now()}`,
          tenantId: profile?.tenantId || E2E_TENANT_ALPHA,
          employeeId: "emp-alpha-1",
          employee: { firstName: "Karthik", lastName: "Raj", employeeCode: "EMP-1001" },
          resignationDate: "2026-12-29",
          lastWorkingDay: body.lastWorkingDay || "2027-02-27",
          reason: body.reason,
          status: "pending",
        };
        state.resignations.unshift(created);
        return json(201, { success: true, data: created });
      }
      if (method === "PATCH" || method === "POST" || method === "PUT") {
        if (!isHr) return json(403, { error: "Forbidden: HR approval required" });
        if (state.resignations[0]) state.resignations[0].status = "approved";
        return json(200, { success: true, data: state.resignations[0] });
      }
    }
    if (pathname.includes("/alumni")) {
      if (!isHr) return json(403, { success: false, error: "Forbidden: alumni directory restricted to HR" });
      return json(200, {
        success: true,
        data: state.alumni.filter((a) => a.tenantId === profile?.tenantId),
      });
    }

    // Default safe empty JSON for auxiliary widgets
    return json(200, { success: true, data: [] });
  });

  return state;
}
