import { describe, it, expect } from "vitest";
import { matchesPermissionCode, hasAnyMappedPermission } from "../lib/permission-matcher";
import {
  HRM_PERMISSION_SEEDS,
  HR_DEFAULT_PERMISSION_CODES,
  TENANT_GENERAL_PERMISSION_SEEDS,
} from "../lib/hrm-permissions-catalog";

describe("Permission Matcher & Tenant Function Catalog", () => {
  it("maps singular/plural & action aliases cleanly for custom roles", () => {
    const customRolePerms = [
      "hrm.dashboard.manage",
      "hrm.attendances.manage_all",
      "hrm.leave-applications.approve",
      "hrm.payrolls.run",
    ];

    expect(matchesPermissionCode("hrm.dashboard.view", customRolePerms)).toBe(true);
    expect(matchesPermissionCode("hrm.attendance.view", customRolePerms)).toBe(true);
    expect(matchesPermissionCode("hrm.leave.view", customRolePerms)).toBe(true);
    expect(matchesPermissionCode("hrm.payroll.view", customRolePerms)).toBe(true);

    // Must NOT grant unmapped modules like recruitment or assets
    expect(matchesPermissionCode("hrm.recruitment.view", customRolePerms)).toBe(false);
    expect(matchesPermissionCode("hrm.assets.view", customRolePerms)).toBe(false);
  });

  it("includes expanded ordered HRM functions & excludes tenant-only resources from HR defaults", () => {
    const codes = new Set(HRM_PERMISSION_SEEDS.map((s) => s.code));
    expect(codes.has("hrm.approvals.view")).toBe(true);
    expect(codes.has("hrm.recruitment.approve")).toBe(true);
    expect(codes.has("hrm.performance.approve")).toBe(true);
    expect(codes.has("hrm.training.view")).toBe(true);
    expect(codes.has("hrm.assets.approve")).toBe(true);
    expect(codes.has("hrm.reports.export")).toBe(true);

    expect(HR_DEFAULT_PERMISSION_CODES).not.toContain("hrm.working-days.manage");
    expect(HR_DEFAULT_PERMISSION_CODES).not.toContain("hrm.ip-restricts.manage");
  });

  it("defines general tenant administration function permissions", () => {
    const tenantCodes = TENANT_GENERAL_PERMISSION_SEEDS.map((p) => p.code);
    expect(tenantCodes).toContain("tenant.dashboard.view");
    expect(tenantCodes).toContain("tenant.roles.manage");
    expect(hasAnyMappedPermission(["tenant.roles.manage"], tenantCodes)).toBe(true);
  });
});
