import { describe, it, expect } from "vitest";
import { ConfigAuditService } from "../services/config-audit.service";

describe("Phase 2 SA-10: Audit Logs & Config Monitoring Sanitization", () => {
  it("P2-SA10-001: sanitizeValue redacts JWT_SECRET and sensitive keys to length-only indicator without leaking prefix/suffix chars", () => {
    const secret = "SuperSecretJwtSigningKey987654321!";
    const sanitized = ConfigAuditService.sanitizeValue("JWT_SECRET", secret);
    expect(sanitized).toBe(`[CONFIGURED (${secret.length} chars)]`);
    expect(sanitized).not.toContain("Sup");
    expect(sanitized).not.toContain("21!");
    expect(ConfigAuditService.sanitizeValue("SMTP_PASSWORD", "myPass123")).toBe("[CONFIGURED (9 chars)]");
    expect(ConfigAuditService.sanitizeValue("JWT_SECRET", undefined)).toBe("[NOT CONFIGURED]");
  });
});
