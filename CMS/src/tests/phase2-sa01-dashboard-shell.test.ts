import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { isSuperAdminUser } from "../lib/permissions";
import type { ProfileWithRoles } from "../lib/session";
import {
  SUPER_NAV_ITEMS,
  SUPER_SIDEBAR_ITEMS,
  SUPER_SIDEBAR_GROUP_ORDER,
} from "../nav/super-sidebar";

function makeProfile(overrides: Partial<ProfileWithRoles>): ProfileWithRoles {
  return {
    id: "usr-test-1",
    tenant_id: "tenant-test-1",
    full_name: "Test User",
    email: "test@masterhrms.local",
    avatar_url: null,
    tenant: null,
    roles: ["employee"],
    workspaceRole: null,
    permissions: [],
    enabledModules: [],
    allowedDashboards: [],
    ...overrides,
  };
}

describe("Phase 2 — Module SA-01: Super Admin Permissions, Auth Shell, Nav & Dashboard Guards", () => {
  it("P2-SA01-003: isSuperAdminUser strictly requires authoritative roles.includes('super_admin')", () => {
    expect(isSuperAdminUser(makeProfile({ roles: ["super_admin"] }))).toBe(true);
    // Custom tenant workspaceRole display name MUST NOT grant Super Admin privileges
    expect(
      isSuperAdminUser(
        makeProfile({
          roles: ["employee"],
          workspaceRole: { id: "wr-1", name: "Super Administrator", isActive: true },
        })
      )
    ).toBe(false);
    expect(
      isSuperAdminUser(
        makeProfile({
          roles: ["tenant_admin", "hr_admin"],
          workspaceRole: { id: "wr-1", name: "Super Administrator", isActive: true },
        })
      )
    ).toBe(false);
    expect(isSuperAdminUser(null)).toBe(false);
  });

  it("P2-SA01-007: Canonical super-sidebar.ts covers all 6 groups and includes /super/profile in Cmd+K search", () => {
    expect(SUPER_SIDEBAR_GROUP_ORDER).toHaveLength(6);
    expect(SUPER_SIDEBAR_ITEMS.length).toBeGreaterThanOrEqual(20);
    const profileEntry = SUPER_NAV_ITEMS.find((item) => item.to === "/super/profile");
    expect(profileEntry).toBeDefined();
    expect(profileEntry?.searchOnly).toBe(true);
    expect(SUPER_SIDEBAR_ITEMS.find((item) => item.to === "/super/profile")).toBeUndefined();
  });

  it("P2-SA01-002 & P2-SA01-004: SuperShell & Super06AuthPage remove legacy backup-token localStorage reads and preserve safe /super redirect", () => {
    const shellSrc = fs.readFileSync(
      path.resolve(__dirname, "../components/layout/SuperShell.tsx"),
      "utf8"
    );
    const authSrc = fs.readFileSync(
      path.resolve(__dirname, "../components/auth/Super06AuthPage.tsx"),
      "utf8"
    );

    expect(shellSrc).not.toContain("localStorage.getItem('hrms_super_admin_backup_token')");
    expect(authSrc).not.toContain("localStorage.getItem('hrms_super_admin_backup_token')");
    expect(shellSrc).toContain("sessionStorage.getItem('hrms_impersonation_active')");
    expect(authSrc).toContain("sessionStorage.getItem('hrms_impersonation_active')");
    expect(authSrc).toContain("rawRedirect.startsWith('/super')");
    expect(authSrc).toContain("isLocalDev && mfaDevOtp");
    expect(authSrc).toContain("!turnstileReady || turnstileError");
  });

  it("P2-SA01-005: Super Admin Dashboard uses dynamic currency formatting, confirmation dialog on reminders, and tenant deep-links", () => {
    const dashSrc = fs.readFileSync(
      path.resolve(__dirname, "../app/super/page.tsx"),
      "utf8"
    );
    expect(dashSrc).not.toContain("function formatINR(");
    expect(dashSrc).toContain("function formatCurrency(");
    expect(dashSrc).toContain("remindConfirmTarget");
    expect(dashSrc).toContain("Send renewal reminder to");
    expect(dashSrc).toContain("/super/tenants?search=");
  });
});
