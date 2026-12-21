import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import express from "express";
import http from "http";

// Mock prisma BEFORE importing services/routes so tests NEVER touch any remote DB
const mockOtpRows: Array<{
  id: string;
  userId: string;
  codeHash: string;
  attemptCount: number;
  usedAt: Date | null;
  verifiedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
}> = [];

const mockEmployeeRecord: Record<string, any> = {
  id: "emp-1",
  tenantId: "tenant-stat-1",
  employeeCode: "EMP001",
  firstName: "Aarav",
  lastName: "Sharma",
  uan: "",
  esiNumber: "",
  pan: "",
  bankAccount: "",
  bankIfsc: "",
  salary: 50000,
  status: "active",
};

vi.mock("../prisma", () => {
  const prismaMock: any = {
    twoFactorOtp: {
      updateMany: vi.fn(async ({ where, data }: any) => {
        for (const r of mockOtpRows) {
          if (where.userId && r.userId !== where.userId) continue;
          if (where.usedAt === null && r.usedAt !== null) continue;
          if (where.codeHash?.startsWith && !r.codeHash.startsWith(where.codeHash.startsWith)) continue;
          if (where.OR) {
            const matched = where.OR.some((clause: any) => {
              if (clause.codeHash?.startsWith) return r.codeHash.startsWith(clause.codeHash.startsWith);
              if (clause.NOT?.codeHash?.contains) return !r.codeHash.includes(clause.NOT.codeHash.contains);
              return false;
            });
            if (!matched) continue;
          }
          Object.assign(r, data);
        }
        return { count: 1 };
      }),
      create: vi.fn(async ({ data }: any) => {
        const row = {
          id: `otp-${mockOtpRows.length + 1}`,
          attemptCount: 0,
          usedAt: null,
          verifiedAt: null,
          createdAt: new Date(),
          ...data,
        };
        mockOtpRows.push(row);
        return row;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const filtered = mockOtpRows
          .filter((r) => {
            if (where.userId && r.userId !== where.userId) return false;
            if (where.usedAt === null && r.usedAt !== null) return false;
            if (where.codeHash?.startsWith && !r.codeHash.startsWith(where.codeHash.startsWith)) return false;
            if (where.OR) {
              const matched = where.OR.some((clause: any) => {
                if (clause.codeHash?.startsWith) return r.codeHash.startsWith(clause.codeHash.startsWith);
                if (clause.NOT?.codeHash?.contains) return !r.codeHash.includes(clause.NOT.codeHash.contains);
                return false;
              });
              if (!matched) return false;
            }
            return true;
          })
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return filtered[0] || null;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = mockOtpRows.find((r) => r.id === where.id);
        if (!row) return null;
        Object.assign(row, data);
        return row;
      }),
    },
    employee: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where.id === mockEmployeeRecord.id && where.tenantId === mockEmployeeRecord.tenantId) {
          return { ...mockEmployeeRecord };
        }
        return null;
      }),
    },
    tenant: {
      findUnique: vi.fn(async () => ({ id: "tenant-stat-1", name: "Acme India", slug: "acme-in" })),
    },
    companyDocument: {
      findFirst: vi.fn(async () => null),
    },
    storedDocument: {
      findFirst: vi.fn(async () => ({
        id: "doc-missing-blob",
        tenantId: "tenant-doc-1",
        originalName: "contract.pdf",
        mimeType: "application/pdf",
        sizeBytes: 1200,
      })),
    },
    user: {
      findUnique: vi.fn(async () => null),
    },
    $queryRaw: vi.fn(async () => []),
  };
  return {
    prisma: prismaMock,
    rawPrisma: prismaMock,
    default: prismaMock,
  };
});

import { createOrReplaceOtp, verifyOtpCode } from "../lib/otp";
import { SsrfGuardService, SsrfGuardError } from "../services/security/ssrf-guard.service";
import { updateAlertConfig } from "../services/alert-notification.service";
import { addShopifyLog, getShopifyLogs, clearShopifyLogs } from "../services/shopify-sync.service";
import { CertificateStudioService } from "../services/certificate-studio.service";
import { csvCell, sanitizeCsvFormula } from "../lib/csv";
import { decryptPqcLoginEnvelope } from "../lib/pqc-crypto";
import { requireTurnstile } from "../middleware/turnstile.middleware";
import { EpfoEsicService } from "../services/epfo-esic.service";
import {
  CloudDriveVaultService,
  InMemoryCloudDriveKbStore,
} from "../services/cloud-drive-vault.service";

async function sendExpressRequest(
  app: express.Express,
  method: string,
  reqPath: string,
  opts: { headers?: Record<string, string>; body?: any } = {}
): Promise<{ status: number; body: any }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      const payload = opts.body !== undefined ? JSON.stringify(opts.body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path: reqPath,
          method,
          headers: {
            ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
            ...(opts.headers || {}),
          },
        },
        (res) => {
          let raw = "";
          res.on("data", (chunk) => (raw += chunk));
          res.on("end", () => {
            server.close();
            try {
              resolve({ status: res.statusCode || 0, body: raw ? JSON.parse(raw) : null });
            } catch {
              resolve({ status: res.statusCode || 0, body: raw });
            }
          });
        }
      );
      req.on("error", (err) => {
        server.close();
        reject(err);
      });
      if (payload) req.write(payload);
      req.end();
    });
  });
}

describe("Audit Security & Flow Remediation Regression Suite", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    mockOtpRows.length = 0;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  describe("SEC-CRIT-01..04: OTP Purpose Binding, Tenant Log Isolation & Default Passwords", () => {
    it("binds OTP codes strictly to their purpose so password_reset OTP cannot verify login_2fa", async () => {
      const { otp } = await createOrReplaceOtp("user-otp-1", "password_reset");

      // Cross-purpose verification MUST fail
      const wrongPurpose = await verifyOtpCode("user-otp-1", otp, "login_2fa");
      expect(wrongPurpose.valid).toBe(false);

      const wrongPurpose2 = await verifyOtpCode("user-otp-1", otp, "email_verify");
      expect(wrongPurpose2.valid).toBe(false);

      // Matching purpose succeeds once
      const ok = await verifyOtpCode("user-otp-1", otp, "password_reset");
      expect(ok.valid).toBe(true);

      // Replay MUST fail
      const replay = await verifyOtpCode("user-otp-1", otp, "password_reset");
      expect(replay.valid).toBe(false);
    });

    it("isolates Shopify sync logs strictly per tenant", () => {
      clearShopifyLogs("tenant-shop-a");
      clearShopifyLogs("tenant-shop-b");

      addShopifyLog("tenant-shop-a", "orders.pull", "success", "Imported 5 orders for Tenant A");
      expect(getShopifyLogs("tenant-shop-a")).toHaveLength(1);
      expect(getShopifyLogs("tenant-shop-b")).toHaveLength(0);

      clearShopifyLogs("tenant-shop-a");
      expect(getShopifyLogs("tenant-shop-a")).toHaveLength(0);
    });

    it("contains zero hardcoded Password@123 fallback in auth-helpers.ts, biometric.routes.ts, or recruitment.routes.ts", () => {
      const authHelpers = fs.readFileSync(path.resolve(__dirname, "../lib/auth-helpers.ts"), "utf8");
      const biometricRoutes = fs.readFileSync(path.resolve(__dirname, "../routes/biometric.routes.ts"), "utf8");
      const recruitmentRoutes = fs.readFileSync(path.resolve(__dirname, "../routes/recruitment.routes.ts"), "utf8");
      expect(authHelpers).not.toContain("Password@123");
      expect(biometricRoutes).not.toContain("Password@123");
      expect(recruitmentRoutes).not.toContain("Password@123");
    });
  });

  describe("SEC-HIGH-04, SEC-HIGH-05 & SEC-MED-07: SSRF, TLS & Webhook Fail-Closed", () => {
    it("blocks loopback, IMDS, RFC1918, and non-HTTP schemes via SsrfGuardService", async () => {
      const blockedUrls = [
        "http://169.254.169.254/latest/meta-data/",
        "http://127.0.0.1:4000/api/health",
        "https://10.0.0.1/internal",
        "https://192.168.1.1/admin",
        "file:///etc/passwd",
        "javascript:alert(1)",
      ];
      for (const u of blockedUrls) {
        await expect(
          SsrfGuardService.assertSafeOutboundUrl(u, { nodeEnv: "production" })
        ).rejects.toBeInstanceOf(SsrfGuardError);
      }
    });

    it("rejects SSRF Slack webhook URLs in updateAlertConfig", async () => {
      await expect(
        updateAlertConfig("tenant-alert-ssrf", {
          slack: {
            enabled: true,
            webhookUrl: "http://169.254.169.254/latest/meta-data",
            highValueThreshold: 10000,
            alertOnLowStock: true,
          },
        })
      ).rejects.toBeInstanceOf(SsrfGuardError);
    });

    it("removes unconditional rejectUnauthorized:false and whsec_fallback_secret across server code", () => {
      const wooSync = fs.readFileSync(path.resolve(__dirname, "../services/woocommerce-sync.service.ts"), "utf8");
      const mailTpl = fs.readFileSync(path.resolve(__dirname, "../routes/hr-mail-templates.routes.ts"), "utf8");
      const workspace = fs.readFileSync(path.resolve(__dirname, "../routes/workspace.routes.ts"), "utf8");
      const whSvc = fs.readFileSync(
        path.resolve(__dirname, "../modules/outbound-webhooks/outbound-webhooks.service.ts"),
        "utf8"
      );
      const whWorker = fs.readFileSync(
        path.resolve(__dirname, "../modules/outbound-webhooks/webhook-retry.worker.ts"),
        "utf8"
      );

      expect(wooSync).not.toContain("rejectUnauthorized: false");
      expect(mailTpl).not.toContain("rejectUnauthorized: false");
      expect(workspace).not.toContain("rejectUnauthorized: false");
      expect(whSvc).not.toContain("whsec_fallback_secret");
      expect(whWorker).not.toContain("whsec_fallback_secret");
    });
  });

  describe("SEC-MED-05, SEC-MED-06, CSV Injection & PQC Timestamp Hardening", () => {
    it("sanitizes malicious SVG scripts, foreignObject, event handlers, and javascript hrefs", () => {
      const maliciousSvg =
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(2)</script><foreignObject><body><img src=x onerror=alert(3)></body></foreignObject><a xlink:href="javascript:alert(4)">Click</a><rect width="10" height="10"/></svg>';
      const clean = CertificateStudioService.sanitizeSvg(maliciousSvg);
      expect(clean.toLowerCase()).not.toContain("<script");
      expect(clean.toLowerCase()).not.toContain("foreignobject");
      expect(clean.toLowerCase()).not.toContain("onload");
      expect(clean.toLowerCase()).not.toContain("javascript:");
      expect(clean).toContain("<rect");
    });

    it("neutralizes CSV spreadsheet formula injection payloads", () => {
      expect(sanitizeCsvFormula("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
      expect(sanitizeCsvFormula("+1+1")).toBe("'+1+1");
      expect(sanitizeCsvFormula("-2+3")).toBe("'-2+3");
      expect(sanitizeCsvFormula("@SUM(1+1)")).toBe("'@SUM(1+1)");
      expect(sanitizeCsvFormula("\t=1+1")).toBe("'\t=1+1");
      expect(sanitizeCsvFormula("Regular Employee Name")).toBe("Regular Employee Name");
      expect(csvCell("=HYPERLINK(\"http://evil\",\"click\")")).toBe("\"'=HYPERLINK(\"\"http://evil\"\",\"\"click\"\")\"");
    });

    it("rejects PQC auth envelopes missing issuedAt in production", () => {
      process.env.NODE_ENV = "production";
      expect(() =>
        decryptPqcLoginEnvelope({
          version: "HYBRID-PQC-AUTH-V1",
          keyId: "key-1",
          encapsulatedKeyB64: "AAAA",
          ivB64: "BBBB",
          ciphertextB64: "CCCC",
        } as any)
      ).toThrow(/issuedAt/i);
    });

    it("blocks spoofed mobile Turnstile bypass headers in production without signed HMAC attestation", async () => {
      process.env.NODE_ENV = "production";
      process.env.TURNSTILE_ENFORCEMENT_MODE = "enforce";
      process.env.TURNSTILE_SECRET_KEY = "test-secret-key";
      process.env.MOBILE_APP_ATTESTATION_SECRET = "strong-attestation-secret-32bytes!!";

      const app = express();
      app.use(express.json());
      app.post("/test-login", requireTurnstile("login"), (_req, res) => {
        res.json({ ok: true });
      });

      // Spoofed plain header MUST be blocked (403)
      const spoofed = await sendExpressRequest(app, "POST", "/test-login", {
        headers: {
          "x-client-platform": "mobile",
          "x-masterhrms-mobile": "1",
        },
        body: {},
      });
      expect(spoofed.status).toBe(403);

      // Valid signed HMAC attestation passes
      const ts = String(Date.now());
      const sig = crypto
        .createHmac("sha256", process.env.MOBILE_APP_ATTESTATION_SECRET)
        .update(`${ts}:/test-login`)
        .digest("hex");
      const attested = await sendExpressRequest(app, "POST", "/test-login", {
        headers: {
          "x-client-platform": "mobile",
          "x-mobile-attestation-ts": ts,
          "x-mobile-attestation": sig,
        },
        body: {},
      });
      expect(attested.status).toBe(200);
      expect(attested.body?.ok).toBe(true);
    });
  });

  describe("FLOW-01 & FLOW-08: Cloud Drive PKCE Callback & Statutory/Document Fail-Closed", () => {
    it("completes Cloud Drive OAuth PKCE callback, validates state/tenant binding, and rejects replay", async () => {
      const memStore = new InMemoryCloudDriveKbStore();
      CloudDriveVaultService.setStore(memStore);
      const mockDns = async () => [{ address: "142.250.190.78", family: 4 }];

      await CloudDriveVaultService.saveCloudDriveConfig("tenant-pkce-1", "google_drive", {
        clientId: "cid-123",
        clientSecret: "csec-456",
        enabled: true,
      });

      const started = await CloudDriveVaultService.generateOAuthPkceStart(
        "tenant-pkce-1",
        "google_drive",
        "https://app.masterhrms.com/oauth/callback/google_drive",
        { ssrfOptions: { dnsLookup: mockDns } }
      );

      // Cross-tenant state replay MUST fail
      await expect(
        CloudDriveVaultService.completeOAuthPkceCallback(
          "tenant-pkce-OTHER",
          "google_drive",
          { code: "auth-code-1", state: started.state },
          { ssrfOptions: { dnsLookup: mockDns } }
        )
      ).rejects.toThrow(/mismatch|state/i);

      // Mock token exchange response
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            access_token: "ya29.real-token",
            refresh_token: "1//real-refresh",
            token_type: "Bearer",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

      const completed = await CloudDriveVaultService.completeOAuthPkceCallback(
        "tenant-pkce-1",
        "google_drive",
        { code: "auth-code-1", state: started.state },
        { actor: "admin-1", ssrfOptions: { dnsLookup: mockDns } }
      );
      expect(completed.connected).toBe(true);
      expect(completed.providerKey).toBe("google_drive");
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // Reusing same state/session MUST fail (one-time PKCE consumption)
      await expect(
        CloudDriveVaultService.completeOAuthPkceCallback(
          "tenant-pkce-1",
          "google_drive",
          { code: "auth-code-1", state: started.state },
          { ssrfOptions: { dnsLookup: mockDns } }
        )
      ).rejects.toThrow(/expired|consumed|session/i);
    });

    it("fails closed with 422 STATUTORY_FIELDS_MISSING in EpfoEsicService when statutory/bank fields are missing", async () => {
      await expect(
        EpfoEsicService.generateClaim({
          tenantId: "tenant-stat-1",
          employeeId: "emp-1",
          claimType: "FORM_19",
          generatedBy: "hr@acme.test",
        })
      ).rejects.toMatchObject({
        statusCode: 422,
        code: "STATUTORY_FIELDS_MISSING",
      });
    });

    it("does not contain synthetic %PDF-1.4 fallback stub in documents.routes.ts", () => {
      const docRoutes = fs.readFileSync(path.resolve(__dirname, "../routes/documents.routes.ts"), "utf8");
      expect(docRoutes).not.toContain("%PDF-1.4\\n1 0 obj");
      expect(docRoutes).toContain("DOCUMENT_CONTENT_UNAVAILABLE");
    });
  });
});
