import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Phase 2 SA-06: CMS Roles & Compliance UI Contracts", () => {
  const rolesPath = path.resolve(__dirname, "../app/super/roles/page.tsx");
  const compliancePath = path.resolve(__dirname, "../app/super/compliance/page.tsx");

  it("P2-SA06-002: Roles studio uses canonical dot permissions, surfaces query errors, and fixes slug/delete bugs", () => {
    const src = fs.readFileSync(rolesPath, "utf8");
    expect(src).toContain('"platform.tenants.manage"');
    expect(src).toContain('"hrm.payroll.approve"');
    expect(src).not.toContain('"hr:employees"');
    expect(src).not.toContain("DEFAULT_ROLES");
    expect(src).toContain("isError");
    expect(src).toContain("isRoleKeyManuallyEdited");
    expect(src).toContain("isLoading={deleteRoleTemplateMutation.isPending}");
  });

  it("P2-SA06-003: Compliance control center has rule-type presets, Approve/Publish confirmations, pagination, and PT/LWF proposed comparison", () => {
    const src = fs.readFileSync(compliancePath, "utf8");
    expect(src).toContain("RULE_TYPE_PRESETS");
    expect(src).toContain("SOCIAL_SECURITY_ESI");
    expect(src).toContain("pendingApproveRule");
    expect(src).toContain("pendingPublishRule");
    expect(src).toContain("isRulesError");
    expect(src).toContain("isAuditError");
    expect(src).toContain("r.proposed?.pt");
    expect(src).toContain("r.proposed?.lwfEmployee");
    expect(src).toContain('params.append("offset"');
  });
});
