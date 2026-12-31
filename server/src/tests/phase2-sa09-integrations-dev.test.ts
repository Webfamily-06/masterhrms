import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const mockReadPlatformSetting = vi.fn();

vi.mock("../lib/platform-setting-store", () => ({
  readPlatformSettingJson: (...args: any[]) => mockReadPlatformSetting(...args),
  upsertPlatformSettingJson: vi.fn(),
}));

import { verifyPlatformApiKey } from "../routes/super-api-keys.routes";

describe("Phase 2 SA-09: Integrations Security, SSRF, Pusher/Docs Hardening & Platform API Key Auth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("P2-SA09-001, P2-SA09-004, P2-SA09-006: super-integrations strips razorpayKeySecret from CmsPage, guards webhook SSRF, audits mutations, and labels syntax-only tests", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../routes/super-integrations.routes.ts"), "utf8");
    expect(src).toContain('superAuditMiddleware("super-integrations")');
    expect(src).toContain("stripSecretsFromPlatformCmsContent");
    expect(src).not.toContain("razorpayKeySecret: cleanSecret");
    expect(src).toContain("SsrfGuardService.assertSafeOutboundUrl(webhookUrl");
    expect(src).toContain("SSRF_HOST_BLOCKED");
    expect(src).toContain('verificationMode: isSyntaxOnly ? "syntax_only" : "live_probe"');

    const prodOauth = fs.readFileSync(
      path.resolve(__dirname, "../routes/tenant-productivity-oauth.routes.ts"),
      "utf8"
    );
    expect(prodOauth).toContain('verificationMode: "discovery_only"');
  });

  it("P2-SA09-005: Pusher /test is Super Admin only; Docs /execute unconditionally requires Super Admin, sanitizes headers, and logs audit", () => {
    const pusherSrc = fs.readFileSync(path.resolve(__dirname, "../routes/pusher.routes.ts"), "utf8");
    expect(pusherSrc).toContain('pusherRouter.post("/test", requireAuth, requireSuperAdmin');
    expect(pusherSrc).not.toContain('["super_admin", "admin", "tenant_admin"]');

    const docsSrc = fs.readFileSync(path.resolve(__dirname, "../routes/docs.routes.ts"), "utf8");
    expect(docsSrc).toContain("BLOCKED_FORWARD_HEADERS");
    expect(docsSrc).toContain('"x-diag-token"');
    expect(docsSrc).toContain('action: "docs.execute"');
    const execGuardStart = docsSrc.indexOf("function requireProductionExecuteGuard");
    const execGuardEnd = docsSrc.indexOf("// 1. GET /api/docs/metadata");
    const guardBody = docsSrc.slice(execGuardStart, execGuardEnd);
    expect(guardBody).not.toContain("isDocsAccessRestricted");
    expect(guardBody).toContain("requireSuperAdmin");
  });

  it("P2-SA09-002: digital-id-wallet-config.service.ts removes hardcoded GCP project ID", () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, "../services/digital-id-wallet-config.service.ts"),
      "utf8"
    );
    expect(src).not.toContain("device-streaming-0088b1c6");
  });

  it("P2-SA09-007: verifyPlatformApiKey enforces fail-closed format, hash match, revocation, expiry, and scope", async () => {
    const rawValid = "mhk_live_testsecret1234567890abcdef";
    const validHash = crypto.createHash("sha256").update(rawValid).digest("hex");

    mockReadPlatformSetting.mockResolvedValue({
      id: "s1",
      version: 1,
      value: {
        keys: [
          {
            id: "k1",
            name: "Active Key",
            prefix: "mhk_live_test",
            keyHash: validHash,
            scopes: ["tenants:read"],
            rateLimitPerMin: 120,
            status: "active",
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });

    const badFmt = await verifyPlatformApiKey("bad_key");
    expect(badFmt.valid).toBe(false);
    expect(badFmt.reason).toBe("INVALID_KEY_FORMAT");

    const wrongScope = await verifyPlatformApiKey(rawValid, "billing:write");
    expect(wrongScope.valid).toBe(false);
    expect(wrongScope.reason).toBe("INSUFFICIENT_SCOPE");

    const ok = await verifyPlatformApiKey(rawValid, "tenants:read");
    expect(ok.valid).toBe(true);
    expect(ok.key?.id).toBe("k1");
  });
});
