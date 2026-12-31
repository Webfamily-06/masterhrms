import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  matchesPermissionCode,
  normalizeCanonicalPermissionCode,
  resolveHrRouteRequiredPermissions,
} from "@/lib/permissions";
import { hrSidebar, filterHRSidebar } from "@/nav/hr-sidebar";
import type { ProfileWithRoles } from "@/lib/session";

const CMS_ROOT = path.resolve(__dirname, "../..");

function readCmsFile(relPath: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, relPath), "utf8");
}

function makeProfile(overrides: Partial<ProfileWithRoles> = {}): ProfileWithRoles {
  return {
    id: "u-1",
    tenant_id: "t-1",
    tenantId: "t-1",
    full_name: "Test User",
    email: "user@acme.test",
    avatar_url: null,
    tenant: { id: "t-1", name: "Acme", slug: "acme" },
    roles: ["employee"],
    workspaceRole: { id: "r-emp", name: "Employee", isActive: true, isSystem: true },
    permissions: [],
    deniedPermissions: [],
    enabledModules: ["hrms", "projects", "crm", "pos", "finance", "support"],
    allowedDashboards: [],
    ...overrides,
  };
}

describe("Phase 1 — Module 3: CMS RBAC, Explicit DENY, Canonical Aliases & Cache Invalidation", () => {
  it("P1-RBAC-009: hasAnyPermission & hasAllPermissions enforce explicit DENY even for Workspace Admin", () => {
    const tenantAdminWithDeny = makeProfile({
      roles: ["tenant_admin", "admin"],
      workspaceRole: { id: "r-admin", name: "Workspace Admin", isActive: true, isSystem: true },
      permissions: ["*"],
      deniedPermissions: ["hrm.payroll.view", "hrm.payroll.manage"],
    });

    // Explicit DENY blocks hasPermission, hasAnyPermission, and hasAllPermissions
    expect(hasPermission("hrm.payroll.view", tenantAdminWithDeny)).toBe(false);
    expect(hasAnyPermission(["hrm.payroll.view", "hrm.payrolls.view"], tenantAdminWithDeny)).toBe(false);
    expect(hasAllPermissions(["hrm.employees.view", "hrm.payroll.view"], tenantAdminWithDeny)).toBe(false);

    // Non-denied permissions still succeed for Workspace Admin
    expect(hasAnyPermission(["hrm.employees.view", "hrm.payroll.view"], tenantAdminWithDeny)).toBe(true);
    expect(hasAllPermissions(["hrm.employees.view", "hrm.attendance.view"], tenantAdminWithDeny)).toBe(true);
  });

  it("P1-RBAC-009: Canonical permission normalizer & alias groups match backend parity (todo/tasks, calendar/meetings, colon codes)", () => {
    expect(normalizeCanonicalPermissionCode("hr:employees:read")).toBe("hrm.employees.view");
    expect(normalizeCanonicalPermissionCode("hr:payroll:run")).toBe("hrm.payroll.run");
    expect(normalizeCanonicalPermissionCode("meetings.view")).toBe("hrm.meetings.view");

    expect(matchesPermissionCode("hrm.employees.view", ["hr:employees:read"])).toBe(true);
    expect(matchesPermissionCode("hrm.meetings.view", ["hrm.calendar.view"])).toBe(true);
    expect(matchesPermissionCode("hrm.calendars.view", ["meetings.view"])).toBe(true);
    expect(matchesPermissionCode("hrm.todo.view", ["hrm.tasks.manage"])).toBe(true);
    expect(matchesPermissionCode("hrm.collaboration.view", ["hrm.todos.view"])).toBe(true);
    expect(matchesPermissionCode("hrm.attendance.manage", ["hrm.attendance.manage_all"])).toBe(true);
  });

  it("P1-RBAC-009: filterHRSidebar honors deniedPermissions BEFORE Workspace Admin & HR grants", () => {
    const adminFiltered = filterHRSidebar(hrSidebar, {
      isWorkspaceAdmin: true,
      isSuperAdmin: false,
      isHrAdmin: false,
      permissions: ["*"],
      deniedPermissions: ["hrm.payroll.view", "hrm.payrolls.manage"],
      isAddonActive: () => true,
      isCoreModuleActive: () => true,
    });

    const payrollSection = adminFiltered.find((s) => s.label === "Payroll Management");
    expect(payrollSection).toBeUndefined();

    // Workforce Management remains visible when not denied
    const workforceSection = adminFiltered.find((s) => s.label === "Workforce Management");
    expect(workforceSection).toBeDefined();

    // Super Admin bypasses tenant deny
    const superFiltered = filterHRSidebar(hrSidebar, {
      isWorkspaceAdmin: true,
      isSuperAdmin: true,
      permissions: ["*"],
      deniedPermissions: ["hrm.payroll.view"],
      isAddonActive: () => true,
      isCoreModuleActive: () => true,
    });
    expect(superFiltered.find((s) => s.label === "Payroll Management")).toBeDefined();

    // dreams-sidebar.tsx passes deniedPermissions into filterHRSidebar
    const dreamsSidebarSrc = readCmsFile("src/components/dreams-sidebar.tsx");
    expect(dreamsSidebarSrc).toContain("deniedPermissions: profile?.deniedPermissions || []");
  });

  it("P1-RBAC-008: WorkspaceShell & resolveHrRouteRequiredPermissions block non-ESS custom roles & denied users on /hr/* routes", () => {
    const cashier = makeProfile({
      roles: ["cashier"],
      workspaceRole: { id: "r-cashier", name: "Cashier", isActive: true, isSystem: false },
      permissions: ["pos.terminal.view", "pos.sales.create"],
    });
    const payrollAdmin = makeProfile({
      roles: ["payroll_admin"],
      workspaceRole: { id: "r-pay", name: "Payroll Admin", isActive: true, isSystem: false },
      permissions: ["hrm.dashboard.view", "hrm.payroll.view", "hrm.payroll.run"],
    });
    const hrAdmin = makeProfile({
      roles: ["hr_admin"],
      workspaceRole: { id: "r-hr", name: "HR Admin", isActive: true, isSystem: true },
      permissions: ["hrm.dashboard.view", "hrm.employees.view", "hrm.hr-settings.view"],
    });
    const superAdmin = makeProfile({
      roles: ["super_admin"],
      workspaceRole: { id: "r-super", name: "Super Administrator", isActive: true, isSystem: true },
      permissions: ["*"],
    });

    const payrollPerms = resolveHrRouteRequiredPermissions("/hr/payroll/runs")!;
    const settingsPerms = resolveHrRouteRequiredPermissions("/hr/settings")!;
    const hrDashPerms = resolveHrRouteRequiredPermissions("/hr/dashboard")!;

    expect(payrollPerms).toBeTruthy();
    expect(settingsPerms).toBeTruthy();
    expect(hrDashPerms).toBeTruthy();

    // Cashier blocked across /hr/payroll, /hr/settings, /hr/dashboard
    expect(hasAnyPermission(payrollPerms, cashier)).toBe(false);
    expect(hasAnyPermission(settingsPerms, cashier)).toBe(false);
    expect(hasAnyPermission(hrDashPerms, cashier)).toBe(false);

    // Payroll Admin allowed on /hr/payroll, denied on /hr/settings
    expect(hasAnyPermission(payrollPerms, payrollAdmin)).toBe(true);
    expect(hasAnyPermission(settingsPerms, payrollAdmin)).toBe(false);

    // HR Admin allowed on /hr/settings & /hr/dashboard
    expect(hasAnyPermission(settingsPerms, hrAdmin)).toBe(true);
    expect(hasAnyPermission(hrDashPerms, hrAdmin)).toBe(true);

    // Super Admin allowed
    expect(hasAnyPermission(payrollPerms, superAdmin)).toBe(true);

    // WorkspaceShell wires resolveHrRouteRequiredPermissions & renders AccessDenied
    const shellSrc = readCmsFile("src/components/layout/WorkspaceShell.tsx");
    expect(shellSrc).toContain("resolveHrRouteRequiredPermissions(path)");
    expect(shellSrc).toContain("isHrRouteDenied");
    expect(shellSrc).toContain('moduleName="HR Management"');
  });

  it("P1-RBAC-007: Role & override consoles invalidate SESSION_USER_QUERY_KEY and ['workspace-bootstrap'] (zero stale ['current-profile'])", () => {
    const files = [
      "src/components/roles/user-permission-overrides-panel.tsx",
      "src/components/roles/manage-roles-console.tsx",
      "src/app/(workspace)/tenant/roles/_tabs/roles-simplified-tab.tsx",
    ];

    for (const rel of files) {
      const src = readCmsFile(rel);
      expect(src, `${rel} must NOT use stale ['current-profile'] cache key`).not.toContain('["current-profile"]');
      expect(src, `${rel} must import SESSION_USER_QUERY_KEY`).toContain("SESSION_USER_QUERY_KEY");
      expect(src, `${rel} must invalidate SESSION_USER_QUERY_KEY`).toContain(
        "invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY })"
      );
      expect(src, `${rel} must invalidate ['workspace-bootstrap']`).toContain(
        'invalidateQueries({ queryKey: ["workspace-bootstrap"] })'
      );
    }
  });

  it("P1-RBAC-002 (Web): api.ts watches X-Permission-Version header and session.ts refreshes on hrms:permissions-updated", () => {
    const apiSrc = readCmsFile("src/lib/api.ts");
    const sessionSrc = readCmsFile("src/lib/session.ts");

    expect(apiSrc).toContain('response.headers.get("X-Permission-Version")');
    expect(apiSrc).toContain('"hrms:permissions-updated"');
    expect(sessionSrc).toContain('"hrms:permissions-updated"');
    expect(sessionSrc).toContain("invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY })");
    expect(sessionSrc).toContain('invalidateQueries({ queryKey: ["workspace-bootstrap"] })');
  });
});
