import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import type { ProfileWithRoles } from "../lib/session";
import {
  isWorkspaceAdminUser,
  canAccessTenantAdminRoute,
  hasAnyDelegatedTenantAdminPermission,
  DELEGATED_TENANT_ADMIN_PERMISSIONS,
} from "../lib/permissions";
import { ROUTES } from "../lib/routes";

const CMS_SRC = path.resolve(__dirname, "..");

function readCms(relPath: string): string {
  return fs.readFileSync(path.join(CMS_SRC, relPath), "utf8");
}

function makeProfile(overrides: Partial<ProfileWithRoles> = {}): ProfileWithRoles {
  return {
    id: "u-test-1",
    tenant_id: "tenant-1",
    tenantId: "tenant-1",
    full_name: "Test User",
    email: "test@acme.test",
    avatar_url: null,
    tenant: { id: "tenant-1", name: "Acme Corp", slug: "acme", isOnboarded: true },
    roles: [],
    workspaceRole: null,
    permissions: [],
    deniedPermissions: [],
    enabledModules: [],
    allowedDashboards: [],
    ...overrides,
  };
}

describe("Phase 3 — Cluster A (CA-01 to CA-04): Company Admin Portal Governance & UX", () => {
  // =========================================================================
  // 1. P3-CA01-001: Role Aliases, Delegated RBAC Hub Access & Shell Hardening
  // =========================================================================
  describe("P3-CA01-001: isWorkspaceAdminUser, delegated /tenant/* access & WorkspaceShell hardening", () => {
    it("recognizes company_admin, companyadmin, and administrator cleanly without promoting HR Administrator", () => {
      expect(isWorkspaceAdminUser(makeProfile({ roles: ["company_admin"] }))).toBe(true);
      expect(isWorkspaceAdminUser(makeProfile({ roles: ["companyadmin"] }))).toBe(true);
      expect(isWorkspaceAdminUser(makeProfile({ roles: ["administrator"] }))).toBe(true);
      expect(
        isWorkspaceAdminUser(
          makeProfile({
            roles: ["employee"],
            workspaceRole: { id: "r-1", name: "Company Admin", isActive: true },
          })
        )
      ).toBe(true);
      expect(
        isWorkspaceAdminUser(
          makeProfile({
            roles: ["employee"],
            workspaceRole: { id: "r-2", name: "Administrator", isActive: true },
          })
        )
      ).toBe(true);

      // HR Administrator & regular employee must NOT be treated as Workspace Admin
      expect(
        isWorkspaceAdminUser(
          makeProfile({
            roles: ["hr_admin"],
            workspaceRole: { id: "r-3", name: "HR Administrator", isActive: true },
          })
        )
      ).toBe(false);
      expect(
        isWorkspaceAdminUser(
          makeProfile({
            roles: ["employee"],
            workspaceRole: { id: "r-4", name: "Employee", isActive: true },
          })
        )
      ).toBe(false);
    });

    it("grants delegated RBAC admins access ONLY to their authorized /tenant/* hub while blocking regular employees and honoring explicit DENY", () => {
      const regularEmployee = makeProfile({
        roles: ["employee"],
        permissions: [],
        deniedPermissions: [],
      });
      for (const route of [
        "/tenant/dashboard",
        "/tenant/users",
        "/tenant/roles",
        "/tenant/billing",
        "/tenant/settings",
        "/tenant/audit-logs",
        "/tenant/integrations",
        "/tenant/support",
        "/ban-ip-address",
        "/backup-restore",
      ]) {
        expect(canAccessTenantAdminRoute(route, regularEmployee), `Employee blocked on ${route}`).toBe(false);
      }
      expect(hasAnyDelegatedTenantAdminPermission(regularEmployee)).toBe(false);

      // Each of the 8 delegated permissions grants access to its exact hub
      const hubPermCases: Array<[string, string, string]> = [
        ["tenant.users.view", "/tenant/users", "/tenant/billing"],
        ["tenant.roles.view", "/tenant/roles", "/tenant/users"],
        ["tenant.dashboard.view", "/tenant/dashboard", "/tenant/roles"],
        ["tenant.billing.manage", "/tenant/billing", "/tenant/settings"],
        ["tenant.settings.manage", "/tenant/settings", "/tenant/billing"],
        ["tenant.audit-logs.view", "/tenant/audit-logs", "/tenant/users"],
        ["tenant.integrations.manage", "/tenant/integrations", "/tenant/audit-logs"],
        ["tenant.support.manage", "/tenant/support", "/tenant/integrations"],
      ];

      expect(DELEGATED_TENANT_ADMIN_PERMISSIONS).toHaveLength(8);
      for (const [perm, allowedPath, blockedPath] of hubPermCases) {
        const delegatedProfile = makeProfile({
          roles: ["employee"],
          permissions: [perm],
          deniedPermissions: [],
        });
        expect(canAccessTenantAdminRoute(allowedPath, delegatedProfile), `${perm} -> ${allowedPath}`).toBe(true);
        expect(canAccessTenantAdminRoute(blockedPath, delegatedProfile), `${perm} blocked on ${blockedPath}`).toBe(false);
        expect(hasAnyDelegatedTenantAdminPermission(delegatedProfile)).toBe(true);
      }

      // Explicit DENY wins even for a Company Admin
      const deniedCompanyAdmin = makeProfile({
        roles: ["company_admin"],
        permissions: [],
        deniedPermissions: ["tenant.billing.manage"],
      });
      expect(canAccessTenantAdminRoute("/tenant/billing", deniedCompanyAdmin)).toBe(false);
      expect(canAccessTenantAdminRoute("/tenant/users", deniedCompanyAdmin)).toBe(true);
    });

    it("guards /ban-ip-address and /backup-restore and moves maintenance redirect into useEffect in WorkspaceShell & dreams-sidebar", () => {
      const shellSrc = readCms("components/layout/WorkspaceShell.tsx");
      const sidebarSrc = readCms("components/dreams-sidebar.tsx");

      expect(shellSrc).toContain('"/ban-ip-address"');
      expect(shellSrc).toContain('"/backup-restore"');
      expect(shellSrc).toContain("canAccessTenantAdminRoute(path, profile)");
      expect(shellSrc).toMatch(/useEffect\(\(\)\s*=>\s*\{\s*if\s*\(isMaintenanceActive && path !== "\/maintenance"\)\s*\{\s*navigate\(\{\s*to:\s*"\/maintenance"\s*\}\);/);
      // Must NOT synchronously call navigate({ to: "/maintenance" }) right before return null
      expect(shellSrc).not.toMatch(/if\s*\(isMaintenanceActive\)\s*\{\s*navigate\(\{\s*to:\s*"\/maintenance"\s*\}\);/);

      expect(sidebarSrc).toContain('"/ban-ip-address"');
      expect(sidebarSrc).toContain('"/backup-restore"');
      expect(sidebarSrc).toContain("canAccessTenantAdminRoute");
      expect(sidebarSrc).toContain("isWorkspaceAdminUser(profile)");
    });
  });

  // =========================================================================
  // 2. P3-CA01-002 & P3-CA01-003: Dashboard Date Format, Error UI, Routes & 44px Tabs
  // =========================================================================
  describe("P3-CA01-002 & P3-CA01-003: Dashboard YYYY-MM-DD, honest isError UI, canonical routes & 44px tap targets", () => {
    it("formats fromDate/toDate as yyyy-MM-dd and renders an honest isError alert with Retry in dashboard-content.tsx", () => {
      const dashSrc = readCms("app/(workspace)/tenant/dashboard/_tabs/dashboard-content.tsx");
      expect(dashSrc).toContain('from: format(fromDate, "yyyy-MM-dd")');
      expect(dashSrc).toContain('to: format(toDate, "yyyy-MM-dd")');
      expect(dashSrc).not.toContain("fromDate.toISOString()");
      expect(dashSrc).not.toContain("toDate.toISOString()");
      expect(dashSrc).toContain("isError: isDashError");
      expect(dashSrc).toContain('role="alert"');
      expect(dashSrc).toContain("refetchDash()");
    });

    it("points ROUTES.tenant shortcuts to canonical consolidated hubs and enforces min-h-11 (44px) on TenantHubTabBar", () => {
      expect(ROUTES.tenant.companyProfile).toBe("/tenant/settings?tab=company");
      expect(ROUTES.tenant.subscription).toBe("/tenant/billing?tab=subscription");
      expect(ROUTES.tenant.domain).toBe("/tenant/settings?tab=domain");
      expect(ROUTES.tenant.data).toBe("/tenant/settings?tab=data");
      expect(ROUTES.tenant.hrmSetup).toBe("/tenant/settings?tab=policies");
      expect(ROUTES.tenant.mailSettings).toBe("/tenant/communications?tab=email-server");
      expect(ROUTES.tenant.mailTemplates).toBe("/tenant/communications?tab=templates");
      expect(ROUTES.tenant.files).toBe("/tenant/files");

      const tabSrc = readCms("app/(workspace)/tenant/_shared/use-tenant-tab.tsx");
      expect(tabSrc).toContain("min-h-11");
      expect(tabSrc).not.toContain("sm:min-h-[34px]");
    });
  });

  // =========================================================================
  // 3. P3-CA03-001..003: Invites, Users Directory & Permission Overrides Panel
  // =========================================================================
  describe("P3-CA03-001..003: Invites reset payload, strong passwords, error states & zero silent truncation", () => {
    it("invites-tab sends newPassword, displays authoritative temporaryPassword, aligns query key & shows isError fallback", () => {
      const invitesSrc = readCms("app/(workspace)/tenant/users/_tabs/invites-tab.tsx");
      expect(invitesSrc).toContain("newPassword: randomPass");
      expect(invitesSrc).not.toMatch(/reset-password`,\s*\{\s*password:/);
      expect(invitesSrc).toContain("res?.temporaryPassword || res?.data?.temporaryPassword");
      expect(invitesSrc).toContain('queryKey: ["tenant-workspace-users"]');
      expect(invitesSrc).toContain("isError: isUsersError");
      expect(invitesSrc).toContain('role="alert"');
    });

    it("users-directory-tab enforces 8-char strong password policy, adds isError fallback & suppresses duplicate PageHeader when embedded", () => {
      const dirSrc = readCms("app/(workspace)/tenant/users/_tabs/users-directory-tab.tsx");
      expect(dirSrc).toContain("STRONG_PASSWORD_REGEX");
      expect(dirSrc).not.toContain(".length < 6");
      expect(dirSrc).toContain("isError: isUsersError");
      expect(dirSrc).toContain("embedded = true");
      expect(dirSrc).toContain("{!embedded ? (");
    });

    it("user-permission-overrides-panel removes silent .slice(0, 120) truncation and exposes count + Load More / Show All", () => {
      const ovSrc = readCms("components/roles/user-permission-overrides-panel.tsx");
      expect(ovSrc).not.toContain(".slice(0, 120)");
      expect(ovSrc).toContain("Show All (");
      expect(ovSrc).toContain("Load 100 More");
      expect(ovSrc).toContain("matching permissions");
    });
  });

  // =========================================================================
  // 4. P3-CA04-003: Role Guardrails & Supergroups Error States & Confirm Dialogs
  // =========================================================================
  describe("P3-CA04-003: Honest guardrails error handling & supergroups delete confirmation dialogs", () => {
    it("role-guardrails-tab removes silent catch {} fake default, renders isError alert & disables Save when loading/errored", () => {
      const guardSrc = readCms("app/(workspace)/tenant/roles/_tabs/role-guardrails-tab.tsx");
      expect(guardSrc).not.toMatch(/catch\s*\{\s*return\s*\{\};\s*\}/);
      expect(guardSrc).toContain("isError");
      expect(guardSrc).toContain('role="alert"');
      expect(guardSrc).toContain("disabled={isLoading || isError || !dirty || saveMutation.isPending}");
    });

    it("supergroups-tab adds isError banners and AlertDialog confirmations before deleting supergroups or OOO delegations", () => {
      const sgSrc = readCms("app/(workspace)/tenant/roles/_tabs/supergroups-tab.tsx");
      expect(sgSrc).toContain("isError: isGroupsError");
      expect(sgSrc).toContain("isError: isDelegationsError");
      expect(sgSrc).toContain('role="alert"');
      expect(sgSrc).toContain("AlertDialog");
      expect(sgSrc).toContain("deleteGroupTarget");
      expect(sgSrc).toContain("deleteDelegationTarget");
      expect(sgSrc).toContain("setDeleteGroupTarget(sg)");
      expect(sgSrc).toContain("setDeleteDelegationTarget(d)");
    });
  });
});
