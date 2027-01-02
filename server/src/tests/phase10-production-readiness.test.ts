import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import {
  securityHeadersMiddleware,
  stripPrototypePollutionKeys,
} from "../middleware/security-hardening.middleware";
import {
  encryptPii,
  readEmployeePii,
  maskIdentifier,
} from "../lib/pii-encryption";

const ROOT = path.resolve(__dirname, "../../..");

describe("Phase 10 — Security, Privacy & Production Readiness Verification", () => {
  it("P10-SEC-001: tenant-storage public share endpoints enforce sensitiveEndpointLimiter", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "server/src/routes/tenant-storage.routes.ts"),
      "utf8"
    );
    expect(src).toContain(
      'import { sensitiveEndpointLimiter } from "../middleware/security-hardening.middleware";'
    );
    expect(src).toContain(
      'tenantStorageRouter.get("/public/shares/:token", sensitiveEndpointLimiter,'
    );
    expect(src).toContain(
      'tenantStorageRouter.post("/public/shares/:token/access", sensitiveEndpointLimiter,'
    );
  });

  it("P10-SEC-002: cms public enquiry submission enforces sensitiveEndpointLimiter", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "server/src/routes/cms.routes.ts"),
      "utf8"
    );
    expect(src).toContain(
      'import { sensitiveEndpointLimiter } from "../middleware/security-hardening.middleware";'
    );
    expect(src).toContain(
      'cmsRouter.post("/enquiries", sensitiveEndpointLimiter,'
    );
  });

  it("P10-SEC-003: billing public calculate & validate-coupon are rate-limited and block untrusted tenantId", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "server/src/routes/billing.routes.ts"),
      "utf8"
    );
    expect(src).toContain(
      'import { sensitiveEndpointLimiter } from "../middleware/security-hardening.middleware";'
    );
    expect(src).toContain(
      'billingRouter.post("/calculate", sensitiveEndpointLimiter,'
    );
    expect(src).toContain(
      'billingRouter.post("/validate-coupon", sensitiveEndpointLimiter,'
    );
    expect(src).not.toContain("tenantId: tenantId || req.user?.tenantId");
    expect(src).toContain("const trustedTenantId = req.user?.tenantId || (req as any).resolvedTenant?.id || undefined;");
    expect(src).toContain('req.user?.roles?.includes("super_admin")');
  });

  it("P10-SEC-004: public invoice create-order & pay endpoints enforce sensitiveEndpointLimiter", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "server/src/routes/invoices.routes.ts"),
      "utf8"
    );
    expect(src).toContain(
      'import { sensitiveEndpointLimiter } from "../middleware/security-hardening.middleware";'
    );
    expect(src).toContain(
      'invoicesRouter.post("/public/:id/create-order", sensitiveEndpointLimiter,'
    );
    expect(src).toContain(
      'invoicesRouter.post("/public/:id/pay", sensitiveEndpointLimiter,'
    );
  });

  it("P10-REG-001: auth.routes.ts restores FIX-010 anti-enumeration compliance", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "server/src/routes/auth.routes.ts"),
      "utf8"
    );
    expect(src).not.toContain('code: "USER_NOT_FOUND"');
    expect(src).toContain('code: "ACCOUNT_NOT_FOUND"');
  });

  it("securityHeadersMiddleware sets all mandatory hardening headers and removes X-Powered-By", () => {
    const headers: Record<string, string> = {};
    const removed: string[] = [];
    const req: any = { secure: true, headers: {} };
    const res: any = {
      setHeader: (k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      },
      getHeader: (k: string) => headers[k.toLowerCase()],
      removeHeader: (k: string) => {
        removed.push(k.toLowerCase());
      },
    };
    let nextCalled = false;
    securityHeadersMiddleware(req, res, () => {
      nextCalled = true;
    });
    expect(nextCalled).toBe(true);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["content-security-policy"]).toContain("default-src 'none'");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(removed).toContain("x-powered-by");
  });

  it("stripPrototypePollutionKeys removes __proto__, constructor, and prototype recursively", () => {
    const payload = JSON.parse(
      '{"name":"ok","__proto__":{"polluted":true},"nested":{"constructor":{"x":1},"prototype":{"y":2},"safe":42}}'
    );
    stripPrototypePollutionKeys(payload);
    expect(Object.prototype.hasOwnProperty.call(payload, "__proto__")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(payload.nested, "constructor")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(payload.nested, "prototype")).toBe(false);
    expect(payload.name).toBe("ok");
    expect(payload.nested.safe).toBe(42);
    expect(({} as any).polluted).toBeUndefined();
  });

  it("readEmployeePii dual-reads encrypted *_enc over legacy plaintext and masks identifiers", () => {
    const panEnc = encryptPii("ABCDE1234F");
    const bankEnc = encryptPii("123456789012");
    const pii = readEmployeePii({
      panEnc,
      pan: "LEGACY0000Z",
      aadhaar: "999988887777",
      bankAccountEnc: bankEnc,
      bankAccount: "0000",
    });
    expect(pii.pan).toBe("ABCDE1234F");
    expect(pii.aadhaar).toBe("999988887777");
    expect(pii.bankAccount).toBe("123456789012");
    expect(maskIdentifier(pii.pan, 4)).toBe("••••••234F");
    expect(maskIdentifier(pii.bankAccount, 4)).toBe("••••••••9012");
  });
});
