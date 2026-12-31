import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const CMS_ROOT = path.resolve(__dirname, "../..");

function readCmsFile(relPath: string): string {
  return fs.readFileSync(path.join(CMS_ROOT, relPath), "utf8");
}

describe("Phase 1 — Module 4: CMS Impersonation Cookie Hardening & Active Sessions UI", () => {
  it("P1-SESS-003: Zero raw admin/super-admin JWT localStorage persistence during impersonation", () => {
    const impersonationFiles = [
      "src/app/(workspace)/tenant/users/_tabs/users-directory-tab.tsx",
      "src/app/super/tenants/page.tsx",
      "src/components/layout/WorkspaceShell.tsx",
    ];

    const forbiddenLocalStorageWrites = [
      /localStorage\.setItem\(\s*["']hrms_tenant_admin_backup_token["']/,
      /localStorage\.setItem\(\s*["']hrms_super_admin_backup_token["']/,
      /localStorage\.setItem\(\s*["']auth_token["']/,
      /localStorage\.setItem\(\s*["']token["']/,
      /localStorage\.setItem\(\s*["']master_hrms_token["']/,
      /localStorage\.setItem\(\s*["']hrms_auth_token["']/,
    ];

    for (const rel of impersonationFiles) {
      const src = readCmsFile(rel);
      for (const pattern of forbiddenLocalStorageWrites) {
        expect(src, `${rel} must NOT write raw JWTs to localStorage (${pattern})`).not.toMatch(pattern);
      }
    }

    // Tenant Login-As uses sessionStorage ONLY for non-sensitive UI banner metadata
    const usersTabSrc = readCmsFile("src/app/(workspace)/tenant/users/_tabs/users-directory-tab.tsx");
    expect(usersTabSrc).toContain('sessionStorage.setItem("hrms_impersonation_active", "tenant")');
    expect(usersTabSrc).not.toContain('localStorage.getItem("auth_token")');

    // Super Admin Impersonate uses sessionStorage ONLY for non-sensitive UI banner metadata
    const superTenantsSrc = readCmsFile("src/app/super/tenants/page.tsx");
    expect(superTenantsSrc).toContain('sessionStorage.setItem("hrms_impersonation_active", "super")');
    expect(superTenantsSrc).not.toContain('localStorage.getItem("hrms_auth_token")');

    // WorkspaceShell calls server leave-impersonation endpoints with credentials: "include"
    const shellSrc = readCmsFile("src/components/layout/WorkspaceShell.tsx");
    expect(shellSrc).toContain('"/super/leave-impersonation"');
    expect(shellSrc).toContain('"/workspace/users/leave-impersonation"');
    expect(shellSrc).toContain('credentials: "include"');
    expect(shellSrc).not.toContain('localStorage.getItem("hrms_tenant_admin_backup_token")');
    expect(shellSrc).not.toContain('localStorage.getItem("hrms_super_admin_backup_token")');
  });

  it("P2-SESS-005: ActiveSessionsCard is implemented with 44px tap targets and wired into security-tab.tsx & profile/page.tsx", () => {
    const cardPath = path.join(CMS_ROOT, "src/components/profile/active-sessions-card.tsx");
    expect(fs.existsSync(cardPath)).toBe(true);

    const cardSrc = readCmsFile("src/components/profile/active-sessions-card.tsx");
    expect(cardSrc).toContain('api.get("/auth/sessions")');
    expect(cardSrc).toContain('api.delete(`/auth/sessions/${encodeURIComponent(sessionId)}`)');
    expect(cardSrc).toContain('api.post("/auth/sessions/revoke-all", { exceptCurrent: true })');
    expect(cardSrc).toContain("Current Device");
    expect(cardSrc).toContain("Log Out Other Devices");
    expect(cardSrc).toContain("min-h-11");

    const securityTabSrc = readCmsFile("src/app/(workspace)/me/profile/_tabs/security-tab.tsx");
    expect(securityTabSrc).toContain("ActiveSessionsCard");
    expect(securityTabSrc).toContain("<ActiveSessionsCard />");

    const profilePageSrc = readCmsFile("src/app/(workspace)/profile/page.tsx");
    expect(profilePageSrc).toContain("ActiveSessionsCard");
    expect(profilePageSrc).toContain("<ActiveSessionsCard />");
  });
});
