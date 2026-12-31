import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

describe("Phase 2 — Modules SA-04 (Add-On Manager) & SA-05 (User & Account Administration) Backend Guards", () => {
  const superRoutesSrc = fs.readFileSync(
    path.resolve(__dirname, "../routes/super.routes.ts"),
    "utf8"
  );

  it("P2-SA04-001 & P2-SA04-003: POST /addons validates price/status/URL schemes, legacy toggle invalidates cache & broadcasts, and Tally readiness is not hardcoded true", () => {
    expect(superRoutesSrc).toContain('code: "INVALID_ADDON_INPUT"');
    expect(superRoutesSrc).toContain('code: "INVALID_ADDON_URL"');
    expect(superRoutesSrc).toContain("invalidateCmsAddonsCache(addonSlug);");
    expect(superRoutesSrc).toContain('broadcastToTenant(id, "addon:updated", { addonSlug, status: newStatus });');
    expect(superRoutesSrc).not.toContain("const tallyConfigured = true;");
  });

  it("P2-SA05-001: DELETE /users/:id, PUT /users/:id, POST /users/:id/reset-2fa & PUT /users/:id/roles enforce last-super_admin guard, session revocation & cache invalidation", () => {
    expect(superRoutesSrc).toContain('code: "LAST_SUPER_ADMIN"');
    expect(superRoutesSrc).toContain("await revokeAllSessions(targetUser.id).catch(() => {});");
    expect(superRoutesSrc).toContain("await revokeAllSessions(user.id).catch(() => {});");
    expect(superRoutesSrc).toContain("await revokeAllSessions(userId, profile.tenantId || undefined).catch(() => {});");
    expect(superRoutesSrc).toContain("invalidateAuthCache(userId, profile.tenantId || undefined);");
  });

  it("P2-SA05-002: DELETE /super/users/login-history/:id enforces immutable audit policy (403 AUDIT_LOG_IMMUTABLE)", () => {
    expect(superRoutesSrc).toContain('code: "AUDIT_LOG_IMMUTABLE"');
    expect(superRoutesSrc).not.toContain("await prisma.loginHistory.delete({ where: { id } });");
  });
});
