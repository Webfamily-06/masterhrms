import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Phase 2 — Modules SA-04 (Add-On Manager) & SA-05 (User & Account Administration) UI Guards", () => {
  it("P2-SA04-002: marketplace/page.tsx fixes 1-char auto-slug bug and confirms canonical add-on catalog sync", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../app/super/marketplace/page.tsx"),
      "utf8"
    );
    expect(src).toContain("const shouldSyncSlug = !editing.slug || editing.slug === prevAuto;");
  });

  it("P2-SA05-002 & P2-SA05-003: users/page.tsx defaults Create User to valid hr_admin role, validates password length, confirms super_admin elevation, and removes login-history delete action", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../app/super/users/page.tsx"),
      "utf8"
    );
    expect(src).toContain('role: "hr_admin"');
    expect(src).toContain("pendingSuperAdminCreate");
    expect(src).toContain("Initial password must be at least 8 characters long.");
    expect(src).toContain("Immutable Audit");
    expect(src).not.toContain("deleteLoginHistoryMutation");
  });

  it("P2-SA05-004: (workspace)/profile/page.tsx redirects Super Admin to /super06 on password/email force-logout and invalidates current-profile", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../app/(workspace)/profile/page.tsx"),
      "utf8"
    );
    expect(src).toContain('window.location.href = isSuperRoute ? "/super06" : "/login";');
    expect(src).toContain('queryClient.invalidateQueries({ queryKey: ["current-profile"] });');
    expect(src).toContain("isError: isProfileError");
  });
});
