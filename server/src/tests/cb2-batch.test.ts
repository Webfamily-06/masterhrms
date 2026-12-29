import crypto from "crypto";
import dns from "dns";
import fs from "fs";
import path from "path";
import express from "express";
import request from "supertest";
import jwt from "jsonwebtoken";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

import { rawPrisma, prisma } from "../prisma";
import { authAccountCache, invalidateAuthCache } from "../middleware/auth";
import { bankDisbursementRouter } from "../routes/bank-disbursement.routes";
import { esignatureRouter } from "../routes/esignature.routes";
import { publicApiRouter } from "../modules/public-api/public-api.routes";
import { PublicApiService } from "../modules/public-api/public-api.service";
import { samlSsoRouter } from "../routes/saml-sso.routes";
import {
  getDirectBankPayoutStatus,
  verifyAndParseRazorpayXWebhook,
} from "../services/banking/direct-bank-payout.service";
import { getAadhaarEsignEspStatus } from "../services/esign/aadhaar-esign-adapter.service";
import { validateX509CertificatePem } from "../services/sso/saml-sp.service";
import { EsignatureEnvelopeService } from "../services/esignature-envelope.service";
import { AuditService } from "../services/audit.service";
import { TenantConnectionManager } from "../services/tenant-connection-manager.service";

const REPO_ROOT = path.resolve(__dirname, "../../..");
const TEST_SECRET = process.env.JWT_SECRET || "dev-only-jwt-secret-key-change-in-production";

function makeAuthToken(opts: {
  userId: string;
  email: string;
  tenantId: string;
  sessionId: string;
  roles: string[];
  permissions?: string[];
}) {
  return jwt.sign(
    {
      userId: opts.userId,
      email: opts.email,
      tenantId: opts.tenantId,
      sessionId: opts.sessionId,
      roles: opts.roles,
      permissions: opts.permissions || [],
    },
    TEST_SECRET,
    { expiresIn: "15m" }
  );
}

function seedCachedUser(opts: {
  userId: string;
  email: string;
  tenantId: string;
  roles: string[];
  permissions?: string[];
}) {
  authAccountCache.set(`${opts.userId}:${opts.tenantId}`, {
    account: {
      id: opts.userId,
      email: opts.email,
      isActive: true,
      profile: { tenantId: opts.tenantId, fullName: opts.email },
      roles: opts.roles.map((r) => ({ role: r, tenantId: opts.tenantId })),
      employees: [{ id: `emp-${opts.userId}`, tenantId: opts.tenantId, status: "active" }],
      workspaceRoleAssignments: [],
    },
    userPermissions: opts.permissions || [],
    deniedPermissions: [],
    permissionScopes: {},
    permissionVersion: 1,
    roleAssignmentLoaded: true,
    isWorkspaceDisabled: false,
    expiresAt: Date.now() + 60_000,
  });
}

describe("Batch CB-2: Fail-Closed Integration Wiring (FIX-072, FIX-049, FIX-050, FIX-051)", () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
    invalidateAuthCache();
    PublicApiService.resetRateLimiter();
    process.env = { ...savedEnv };
    vi.spyOn(AuditService, "log").mockResolvedValue(undefined as any);
    vi.spyOn(rawPrisma.auditLog, "create").mockResolvedValue({ id: "audit-cb2-mock" } as any);
    vi.spyOn(rawPrisma.setting, "findMany").mockResolvedValue([] as any);
    vi.spyOn(TenantConnectionManager.getInstance(), "getClientForTenant").mockResolvedValue({
      client: rawPrisma as any,
      strategy: "SHARED",
      status: "ACTIVE",
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    invalidateAuthCache();
    process.env = { ...savedEnv };
  });

  // =========================================================================
  // FIX-072: Fail-Closed Direct Bank Payout Wiring
  // =========================================================================
  describe("FIX-072: Direct Bank Payout Routes, SoD, Idempotency & Webhook HMAC", () => {
    it("reports honest fail-closed gateway status when RazorpayX env vars are unset", () => {
      delete process.env.RAZORPAYX_KEY_ID;
      delete process.env.RAZORPAYX_KEY_SECRET;
      delete process.env.RAZORPAYX_ACCOUNT_NUMBER;
      delete process.env.RAZORPAYX_WEBHOOK_SECRET;

      const status = getDirectBankPayoutStatus();
      expect(status.configured).toBe(false);
      expect(status.provider).toBe("unconfigured_fail_closed");
      expect(status.mode).toBe("fail_closed_unconfigured");
      expect(status.webhookConfigured).toBe(false);
      expect(status.requiresMakerChecker).toBe(true);
      expect(status.requiresIdempotencyKey).toBe(true);
      expect(status.missingConfig).toEqual([
        "RAZORPAYX_KEY_ID",
        "RAZORPAYX_KEY_SECRET",
        "RAZORPAYX_ACCOUNT_NUMBER",
      ]);
    });

    it("enforces Idempotency-Key, Maker-Checker SoD, RBAC, and fail-closed 503 on direct-payout route", async () => {
      delete process.env.RAZORPAYX_KEY_ID;
      delete process.env.RAZORPAYX_KEY_SECRET;
      delete process.env.RAZORPAYX_ACCOUNT_NUMBER;

      vi.spyOn(rawPrisma.deviceSession, "findUnique").mockImplementation(async ({ where }: any) => {
        if (where?.id === "sess-fin-cb2") {
          return {
            id: "sess-fin-cb2",
            userId: "u-fin-cb2",
            tenantId: "t-cb2",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          } as any;
        }
        if (where?.id === "sess-emp-cb2") {
          return {
            id: "sess-emp-cb2",
            userId: "u-emp-cb2",
            tenantId: "t-cb2",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          } as any;
        }
        return null;
      });
      vi.spyOn(rawPrisma.deviceSession, "updateMany").mockResolvedValue({ count: 1 } as any);
      vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({
        id: "t-cb2",
        slug: "cb2-corp",
        status: "active",
      } as any);

      seedCachedUser({
        userId: "u-fin-cb2",
        email: "checker@cb2.test",
        tenantId: "t-cb2",
        roles: ["finance_admin"],
        permissions: ["payroll.disbursement"],
      });
      seedCachedUser({
        userId: "u-emp-cb2",
        email: "emp@cb2.test",
        tenantId: "t-cb2",
        roles: ["employee"],
        permissions: [],
      });

      const finToken = makeAuthToken({
        userId: "u-fin-cb2",
        email: "checker@cb2.test",
        tenantId: "t-cb2",
        sessionId: "sess-fin-cb2",
        roles: ["finance_admin"],
        permissions: ["payroll.disbursement"],
      });
      const empToken = makeAuthToken({
        userId: "u-emp-cb2",
        email: "emp@cb2.test",
        tenantId: "t-cb2",
        sessionId: "sess-emp-cb2",
        roles: ["employee"],
      });

      const app = express();
      app.use(express.json());
      app.use("/api/payroll/disbursement", bankDisbursementRouter);

      // 1. Employee RBAC blocked -> 403
      const empStatus = await request(app)
        .get("/api/payroll/disbursement/direct-payout/status")
        .set("Authorization", `Bearer ${empToken}`);
      expect(empStatus.status).toBe(403);

      // 2. Finance Admin gets honest fail-closed status -> 200
      const finStatus = await request(app)
        .get("/api/payroll/disbursement/direct-payout/status")
        .set("Authorization", `Bearer ${finToken}`);
      expect(finStatus.status).toBe(200);
      expect(finStatus.body?.configured).toBe(false);
      expect(finStatus.body?.provider).toBe("unconfigured_fail_closed");

      // 3. Missing Idempotency-Key rejected -> 400
      const noIdem = await request(app)
        .post("/api/payroll/disbursement/batches/bat-1/direct-payout")
        .set("Authorization", `Bearer ${finToken}`)
        .send({});
      expect(noIdem.status).toBe(400);
      expect(noIdem.body?.code).toBe("IDEMPOTENCY_KEY_REQUIRED");

      // 4. Same Maker & Checker rejected -> 403 SOD_VIOLATION
      const findBatchSpy = vi.spyOn(rawPrisma.bankDisbursementBatch, "findFirst");
      findBatchSpy.mockResolvedValueOnce({
        id: "bat-sod",
        tenantId: "t-cb2",
        payrollRunId: "run-1",
        batchReference: "BAT-SOD",
        status: "approved",
        generatedBy: "checker@cb2.test",
        reconciledBy: "checker@cb2.test",
        items: [],
      } as any);
      const sodRes = await request(app)
        .post("/api/payroll/disbursement/batches/bat-sod/direct-payout")
        .set("Authorization", `Bearer ${finToken}`)
        .set("Idempotency-Key", "idem-sod-12345678")
        .send({ mode: "NEFT" });
      expect(sodRes.status).toBe(403);
      expect(sodRes.body?.code).toBe("SOD_VIOLATION");

      // 5. Distinct Maker & Checker but unconfigured RazorpayX creds -> fail-closed 503
      findBatchSpy.mockResolvedValueOnce({
        id: "bat-ok",
        tenantId: "t-cb2",
        payrollRunId: "run-1",
        batchReference: "BAT-OK",
        status: "approved",
        generatedBy: "maker@cb2.test",
        reconciledBy: "checker@cb2.test",
        items: [],
      } as any);
      const unconfRes = await request(app)
        .post("/api/payroll/disbursement/batches/bat-ok/direct-payout")
        .set("Authorization", `Bearer ${finToken}`)
        .set("Idempotency-Key", "idem-unconf-12345678")
        .send({ mode: "NEFT" });
      expect(unconfRes.status).toBe(503);
      expect(unconfRes.body?.code).toBe("DIRECT_PAYOUT_UNCONFIGURED");
      expect(unconfRes.body?.provider).toBe("unconfigured_fail_closed");
    });

    it("enforces constant-time HMAC-SHA256 verification on /webhooks/razorpayx", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/payroll/disbursement", bankDisbursementRouter);

      // Unconfigured secret -> 503
      delete process.env.RAZORPAYX_WEBHOOK_SECRET;
      const noSecretRes = await request(app)
        .post("/api/payroll/disbursement/webhooks/razorpayx")
        .send({ event: "payout.processed" });
      expect(noSecretRes.status).toBe(503);
      expect(noSecretRes.body?.code).toBe("DIRECT_PAYOUT_WEBHOOK_UNCONFIGURED");

      // Invalid HMAC -> 401
      process.env.RAZORPAYX_WEBHOOK_SECRET = "test-webhook-secret-hmac-2026";
      const payload = {
        event: "payout.processed",
        payload: {
          payout: { entity: { id: "pout_123", utr: "HDFCR5202612290001", status: "processed" } },
        },
      };
      const badSigRes = await request(app)
        .post("/api/payroll/disbursement/webhooks/razorpayx")
        .set("x-razorpay-signature", "0".repeat(64))
        .send(payload);
      expect(badSigRes.status).toBe(401);
      expect(badSigRes.body?.code).toBe("INVALID_WEBHOOK_SIGNATURE");

      // Valid HMAC -> 200 and updates item UTR
      const rawBody = JSON.stringify(payload);
      const validSig = crypto
        .createHmac("sha256", process.env.RAZORPAYX_WEBHOOK_SECRET)
        .update(rawBody, "utf8")
        .digest("hex");
      expect(verifyAndParseRazorpayXWebhook(rawBody, validSig).valid).toBe(true);

      const updateSpy = vi
        .spyOn(rawPrisma.bankDisbursementItem, "updateMany")
        .mockResolvedValue({ count: 1 } as any);

      const okRes = await request(app)
        .post("/api/payroll/disbursement/webhooks/razorpayx")
        .set("x-razorpay-signature", validSig)
        .send(payload);
      expect(okRes.status).toBe(200);
      expect(okRes.body?.ok).toBe(true);
      expect(okRes.body?.utr).toBe("HDFCR5202612290001");
      expect(okRes.body?.reconciledItems).toBe(1);
      expect(updateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { transactionReference: "pout_123" },
          data: expect.objectContaining({ status: "success", utrNumber: "HDFCR5202612290001" }),
        })
      );
    });
  });

  // =========================================================================
  // FIX-049: Fail-Closed Aadhaar eSign ESP Wiring
  // =========================================================================
  describe("FIX-049: Aadhaar eSign ESP Status & Fail-Closed Initiation Routes", () => {
    it("reports honest ESP Not Configured status when ESIGN_PROVIDER is unset", () => {
      delete process.env.ESIGN_PROVIDER;
      const st = getAadhaarEsignEspStatus();
      expect(st.configured).toBe(false);
      expect(st.mode).toBe("esp_not_configured");
      expect(st.provider).toBe("unconfigured_fail_closed");
      expect(st.supportedWorkflows).toContain("offer_letter");
      expect(st.supportedWorkflows).toContain("exit_relieving_letter");
    });

    it("exposes /aadhaar-esp/status and fails closed (503) on envelope & workflow initiation when unconfigured", async () => {
      delete process.env.ESIGN_PROVIDER;

      vi.spyOn(rawPrisma.deviceSession, "findUnique").mockResolvedValue({
        id: "sess-hr-esig",
        userId: "u-hr-esig",
        tenantId: "t-esig",
        revoked: false,
        expiresAt: new Date(Date.now() + 3600_000),
      } as any);
      vi.spyOn(rawPrisma.deviceSession, "updateMany").mockResolvedValue({ count: 1 } as any);
      vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({
        id: "t-esig",
        slug: "esig-corp",
        status: "active",
      } as any);
      // Bypass signature addon check via super_admin or mock tenant addon
      seedCachedUser({
        userId: "u-hr-esig",
        email: "hr@esig.test",
        tenantId: "t-esig",
        roles: ["super_admin", "hr_admin"],
        permissions: ["*"],
      });
      const token = makeAuthToken({
        userId: "u-hr-esig",
        email: "hr@esig.test",
        tenantId: "t-esig",
        sessionId: "sess-hr-esig",
        roles: ["super_admin", "hr_admin"],
        permissions: ["*"],
      });

      const app = express();
      app.use(express.json());
      app.use("/api/esignature", esignatureRouter);

      // 1. Status endpoint
      const statusRes = await request(app)
        .get("/api/esignature/aadhaar-esp/status")
        .set("Authorization", `Bearer ${token}`);
      expect(statusRes.status).toBe(200);
      expect(statusRes.body?.configured).toBe(false);
      expect(statusRes.body?.mode).toBe("esp_not_configured");

      // 2. Direct workflow initiation fails closed -> 503 ESIGN_ESP_NOT_CONFIGURED
      const wfRes = await request(app)
        .post("/api/esignature/aadhaar-esp/initiate")
        .set("Authorization", `Bearer ${token}`)
        .send({
          workflowType: "offer_letter",
          referenceId: "offer-99",
          documentName: "Offer-Letter.pdf",
          documentBase64Pdf: Buffer.from("%PDF-1.7").toString("base64"),
          signers: [{ name: "Priya", email: "priya@example.com", signMode: "aadhaar_esign" }],
        });
      expect(wfRes.status).toBe(503);
      expect(wfRes.body?.code).toBe("ESIGN_ESP_NOT_CONFIGURED");
      expect(wfRes.body?.provider).toBe("unconfigured_fail_closed");

      // 3. Invalid workflow rejected -> 400
      const badWf = await request(app)
        .post("/api/esignature/aadhaar-esp/initiate")
        .set("Authorization", `Bearer ${token}`)
        .send({ workflowType: "unknown_doc", referenceId: "r1", documentName: "a.pdf", signers: [] });
      expect(badWf.status).toBe(400);
      expect(badWf.body?.code).toBe("INVALID_WORKFLOW_TYPE");

      // 4. Envelope initiation rejects voided envelope (409) and fails closed (503) on draft envelope
      const getEnvSpy = vi.spyOn(EsignatureEnvelopeService, "getEnvelope");
      getEnvSpy.mockResolvedValueOnce({
        id: "env-void",
        tenantId: "t-esig",
        title: "Voided Offer",
        documentTitle: "Offer.pdf",
        documentContent: "content",
        status: "voided",
        signers: [{ name: "Priya", email: "priya@example.com" }],
      } as any);
      const voidRes = await request(app)
        .post("/api/esignature/envelopes/env-void/initiate-aadhaar-esign")
        .set("Authorization", `Bearer ${token}`)
        .send({ workflowType: "offer_letter" });
      expect(voidRes.status).toBe(409);
      expect(voidRes.body?.code).toBe("ENVELOPE_NOT_SIGNABLE");

      getEnvSpy.mockResolvedValueOnce({
        id: "env-draft",
        tenantId: "t-esig",
        title: "Exit Relieving Letter",
        documentTitle: "Relieving.pdf",
        documentContent: "Relieving content",
        entityType: "exit_relieving_letter",
        status: "draft",
        signers: [{ name: "Arjun", email: "arjun@example.com" }],
      } as any);
      const draftRes = await request(app)
        .post("/api/esignature/envelopes/env-draft/initiate-aadhaar-esign")
        .set("Authorization", `Bearer ${token}`)
        .send({ workflowType: "exit_relieving_letter" });
      expect(draftRes.status).toBe(503);
      expect(draftRes.body?.code).toBe("ESIGN_ESP_NOT_CONFIGURED");
    });
  });

  // =========================================================================
  // FIX-050: Public REST API Write Scopes, Idempotency & OpenAPI 3.1
  // =========================================================================
  describe("FIX-050: Public API Write Scopes, Zod Validation, Idempotency & OpenAPI 3.1", () => {
    it("serves OpenAPI 3.1.0 spec with write scopes and mounts /api/v1/public/openapi.json in index.ts", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/v1/public-api", publicApiRouter);

      const specRes = await request(app).get("/api/v1/public-api/openapi.json");
      expect(specRes.status).toBe(200);
      expect(specRes.body?.openapi).toBe("3.1.0");
      expect(specRes.body?.paths?.["/employees"]?.post).toBeDefined();
      expect(specRes.body?.paths?.["/attendance"]?.post).toBeDefined();
      expect(specRes.body?.paths?.["/leave"]?.post).toBeDefined();

      const scopesRes = await request(app).get("/api/v1/public-api/scopes");
      expect(scopesRes.status).toBe(200);
      expect(scopesRes.body?.scopes).toEqual(
        expect.arrayContaining(["employees:write", "attendance:write", "leave:write"])
      );
      expect(scopesRes.body?.rateLimitRuntime?.scope).toBe("process_local_bounded");

      const indexSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/index.ts"), "utf8");
      expect(indexSrc).toContain('"/api/v1/public/openapi.json"');
    });

    it("enforces write scopes, Zod validation, tenant isolation, idempotency replay, and rate limits", async () => {
      const readOnlyKey = "mhr_live_111122223333444455556666777788889999aaaabbbb";
      const writeKey = "mhr_live_aaaa1111bbbb2222cccc3333dddd4444eeee5555ffff";

      const keyRows = [
        {
          id: "set-ro",
          scopeId: "t-pub-1",
          valueJson: {
            id: "key-ro",
            name: "Read Only",
            keyHash: PublicApiService.hashKey(readOnlyKey),
            scopes: ["employees:read", "attendance:read", "leave:read"],
            rateLimit: 20,
            status: "active",
          },
        },
        {
          id: "set-rw",
          scopeId: "t-pub-1",
          valueJson: {
            id: "key-rw",
            name: "Write Integration",
            keyHash: PublicApiService.hashKey(writeKey),
            scopes: ["employees:write", "attendance:write", "leave:write"],
            rateLimit: 20,
            status: "active",
          },
        },
      ];

      vi.spyOn(rawPrisma.setting, "findMany").mockResolvedValue(keyRows as any);
      vi.spyOn(rawPrisma.setting, "update").mockResolvedValue({} as any);

      const app = express();
      app.use(express.json());
      app.use("/api/v1/public-api", publicApiRouter);

      // 1. Read-only key cannot call write endpoints -> 403 INSUFFICIENT_SCOPE
      const forbiddenEmp = await request(app)
        .post("/api/v1/public-api/employees")
        .set("X-API-Key", readOnlyKey)
        .send({ firstName: "A", lastName: "B", email: "a@b.com" });
      expect(forbiddenEmp.status).toBe(403);
      expect(forbiddenEmp.body?.code).toBe("INSUFFICIENT_SCOPE");

      // 2. Invalid Zod payloads rejected -> 400 VALIDATION_ERROR
      const badEmp = await request(app)
        .post("/api/v1/public-api/employees")
        .set("X-API-Key", writeKey)
        .send({ firstName: "", lastName: "Doe", email: "not-an-email" });
      expect(badEmp.status).toBe(400);
      expect(badEmp.body?.code).toBe("VALIDATION_ERROR");

      const badLeave = await request(app)
        .post("/api/v1/public-api/leave")
        .set("X-API-Key", writeKey)
        .send({ employeeId: "emp-1", startDate: "2026-06-10", endDate: "2026-06-05" });
      expect(badLeave.status).toBe(400);
      expect(badLeave.body?.code).toBe("VALIDATION_ERROR");

      // 3. Cross-tenant employeeId on attendance rejected -> 404 EMPLOYEE_NOT_FOUND
      const empFindSpy = vi.spyOn(rawPrisma.employee, "findFirst");
      empFindSpy.mockResolvedValueOnce(null);
      const foreignAtt = await request(app)
        .post("/api/v1/public-api/attendance")
        .set("X-API-Key", writeKey)
        .send({ employeeId: "foreign-emp-999", date: "2026-06-01", status: "present" });
      expect(foreignAtt.status).toBe(404);
      expect(foreignAtt.body?.code).toBe("EMPLOYEE_NOT_FOUND");

      // 4. Valid POST /employees succeeds (201) and Idempotency-Key replays cached response without re-creating
      empFindSpy.mockResolvedValueOnce(null); // duplicate check
      const empCreateSpy = vi.spyOn(rawPrisma.employee, "create").mockResolvedValue({
        id: "emp-created-1",
        employeeCode: "EMP-API01",
        firstName: "Neha",
        lastName: "Kulkarni",
        email: "neha@corp.test",
        employmentType: "full_time",
        status: "active",
      } as any);

      const create1 = await request(app)
        .post("/api/v1/public-api/employees")
        .set("Authorization", `Bearer ${writeKey}`)
        .set("Idempotency-Key", "emp-create-idem-001")
        .send({
          firstName: "Neha",
          lastName: "Kulkarni",
          email: "neha@corp.test",
          employeeCode: "EMP-API01",
        });
      expect(create1.status).toBe(201);
      expect(create1.headers["x-ratelimit-scope"]).toBe("process_local_bounded");
      expect(create1.body?.data?.id).toBe("emp-created-1");

      const createReplay = await request(app)
        .post("/api/v1/public-api/employees")
        .set("Authorization", `Bearer ${writeKey}`)
        .set("Idempotency-Key", "emp-create-idem-001")
        .send({
          firstName: "Neha",
          lastName: "Kulkarni",
          email: "neha@corp.test",
          employeeCode: "EMP-API01",
        });
      expect(createReplay.status).toBe(201);
      expect(createReplay.headers["x-idempotency-replayed"]).toBe("true");
      expect(empCreateSpy).toHaveBeenCalledTimes(1);

      // 5. Valid POST /attendance and POST /leave succeed (201)
      empFindSpy.mockResolvedValueOnce({ id: "emp-created-1" } as any);
      vi.spyOn(rawPrisma.attendance, "upsert").mockResolvedValue({
        id: "att-1",
        employeeId: "emp-created-1",
        date: new Date("2026-06-01T00:00:00Z"),
        status: "present",
        source: "PUBLIC_API",
      } as any);
      const okAtt = await request(app)
        .post("/api/v1/public-api/attendance")
        .set("X-API-Key", writeKey)
        .send({ employeeId: "emp-created-1", date: "2026-06-01", status: "present" });
      expect(okAtt.status).toBe(201);
      expect(okAtt.body?.data?.id).toBe("att-1");

      empFindSpy.mockResolvedValueOnce({ id: "emp-created-1" } as any);
      vi.spyOn(rawPrisma.leaveRequest, "create").mockResolvedValue({
        id: "lr-1",
        employeeId: "emp-created-1",
        status: "pending",
        days: 2,
      } as any);
      const okLeave = await request(app)
        .post("/api/v1/public-api/leave")
        .set("X-API-Key", writeKey)
        .send({ employeeId: "emp-created-1", startDate: "2026-06-10", endDate: "2026-06-11", reason: "Family event" });
      expect(okLeave.status).toBe(201);
      expect(okLeave.body?.data?.status).toBe("pending");
    });
  });

  // =========================================================================
  // FIX-051: SAML 2.0 SP Metadata, Fail-Closed ACS & Tenant IdP Config API
  // =========================================================================
  describe("FIX-051: SAML 2.0 Tenant IdP Config, SP Metadata XML & Fail-Closed ACS", () => {
    it("serves downloadable SP Metadata XML and keeps POST /acs strictly fail-closed", async () => {
      const app = express();
      app.use(express.json());
      app.use("/api/v1/saml", samlSsoRouter);

      // 1. SP Metadata XML download
      const metaRes = await request(app).get("/api/v1/saml/metadata/acme-corp");
      expect(metaRes.status).toBe(200);
      expect(metaRes.headers["content-type"]).toContain("application/samlmetadata+xml");
      expect(metaRes.text).toContain('WantAssertionsSigned="true"');
      expect(metaRes.text).toContain("/api/v1/saml/acs");

      // 2. ACS missing SAMLResponse -> 400
      const missingRes = await request(app).post("/api/v1/saml/acs").send({});
      expect(missingRes.status).toBe(400);
      expect(missingRes.body?.code).toBe("MISSING_SAML_RESPONSE");

      // 3. ACS without configured tenant IdP cert -> 503
      vi.spyOn(rawPrisma.setting, "findFirst").mockResolvedValueOnce(null);
      const unconfRes = await request(app)
        .post("/api/v1/saml/acs")
        .send({
          tenantId: "t-saml-empty",
          SAMLResponse: Buffer.from("<samlp:Response/>", "utf8").toString("base64"),
        });
      expect(unconfRes.status).toBe(503);
      expect(unconfRes.body?.code).toBe("IDP_CERT_UNCONFIGURED");

      // 4. ACS rejects unsigned assertion -> 401
      vi.spyOn(rawPrisma.setting, "findFirst").mockResolvedValueOnce({
        valueJson: {
          idpCertificatePem: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----",
        },
      } as any);
      const unsignedRes = await request(app)
        .post("/api/v1/saml/acs")
        .send({
          tenantId: "t-saml-1",
          SAMLResponse: Buffer.from("<samlp:Response><Assertion/></samlp:Response>", "utf8").toString("base64"),
        });
      expect(unsignedRes.status).toBe(401);
      expect(unsignedRes.body?.code).toBe("UNSIGNED_ASSERTION_REJECTED");

      // 5. ACS rejects signed assertion until @node-saml/node-saml installed -> 501 (never sets cookies/session)
      vi.spyOn(rawPrisma.setting, "findFirst").mockResolvedValueOnce({
        valueJson: {
          idpCertificatePem: "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----",
        },
      } as any);
      const signedRes = await request(app)
        .post("/api/v1/saml/acs")
        .send({
          tenantId: "t-saml-1",
          SAMLResponse: Buffer.from(
            "<samlp:Response><ds:Signature><ds:SignatureValue>abc</ds:SignatureValue></ds:Signature></samlp:Response>",
            "utf8"
          ).toString("base64"),
        });
      expect(signedRes.status).toBe(501);
      expect(signedRes.body?.code).toBe("XMLDSIG_VERIFIER_REQUIRED");
      expect(signedRes.headers["set-cookie"]).toBeUndefined();
    });

    it("validates X.509 PEM certificates, blocks SSRF/HTTP & super_admin provisioning, and enforces Tenant Admin RBAC", async () => {
      // Invalid PEM rejected cleanly
      const badPem = validateX509CertificatePem("not-a-cert");
      expect(badPem.valid).toBe(false);

      vi.spyOn(rawPrisma.deviceSession, "findUnique").mockImplementation(async ({ where }: any) => {
        if (where?.id === "sess-tadmin") {
          return {
            id: "sess-tadmin",
            userId: "u-tadmin",
            tenantId: "t-saml-cfg",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          } as any;
        }
        if (where?.id === "sess-temp") {
          return {
            id: "sess-temp",
            userId: "u-temp",
            tenantId: "t-saml-cfg",
            revoked: false,
            expiresAt: new Date(Date.now() + 3600_000),
          } as any;
        }
        return null;
      });
      vi.spyOn(rawPrisma.deviceSession, "updateMany").mockResolvedValue({ count: 1 } as any);
      vi.spyOn(rawPrisma.tenant, "findUnique").mockResolvedValue({
        id: "t-saml-cfg",
        slug: "saml-corp",
        status: "active",
      } as any);

      seedCachedUser({
        userId: "u-tadmin",
        email: "admin@saml.test",
        tenantId: "t-saml-cfg",
        roles: ["tenant_admin"],
        permissions: ["*"],
      });
      seedCachedUser({
        userId: "u-temp",
        email: "emp@saml.test",
        tenantId: "t-saml-cfg",
        roles: ["employee"],
      });

      const adminToken = makeAuthToken({
        userId: "u-tadmin",
        email: "admin@saml.test",
        tenantId: "t-saml-cfg",
        sessionId: "sess-tadmin",
        roles: ["tenant_admin"],
      });
      const empToken = makeAuthToken({
        userId: "u-temp",
        email: "emp@saml.test",
        tenantId: "t-saml-cfg",
        sessionId: "sess-temp",
        roles: ["employee"],
      });

      const app = express();
      app.use(express.json());
      app.use("/api/v1/saml", samlSsoRouter);

      // Non-admin employee blocked -> 403
      const empRes = await request(app)
        .get("/api/v1/saml/config")
        .set("Authorization", `Bearer ${empToken}`);
      expect(empRes.status).toBe(403);

      // SSRF / insecure HTTP IdP URL blocked -> 400
      vi.spyOn(rawPrisma.setting, "findFirst").mockResolvedValue(null);
      const ssrfRes = await request(app)
        .put("/api/v1/saml/config")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          idpName: "Bad IdP",
          idpEntityId: "https://idp.example.com",
          idpSsoUrl: "http://169.254.169.254/latest/meta-data",
        });
      expect(ssrfRes.status).toBe(400);

      // DNS rebinding to RFC-1918 private IP blocked -> 400
      const dnsSpy = vi.spyOn(dns.promises, "lookup");
      dnsSpy.mockResolvedValueOnce([{ address: "10.0.0.5", family: 4 }] as any);
      const rebindRes = await request(app)
        .put("/api/v1/saml/config")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          idpName: "Internal DNS",
          idpEntityId: "https://internal.corp.example",
          idpSsoUrl: "https://internal.corp.example/sso",
        });
      expect(rebindRes.status).toBe(400);

      // Public DNS resolution for subsequent HTTPS validation tests (deterministic offline CI)
      dnsSpy.mockResolvedValue([{ address: "20.190.159.1", family: 4 }] as any);

      // Privileged super_admin auto-provision role blocked -> 400
      const privRes = await request(app)
        .put("/api/v1/saml/config")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          idpName: "Okta",
          idpEntityId: "https://okta.example.com/app",
          idpSsoUrl: "https://okta.example.com/sso/saml",
          autoProvisionRole: "super_admin",
        });
      expect(privRes.status).toBe(400);
      expect(privRes.body?.code).toBe("PRIVILEGED_ROLE_FORBIDDEN");

      // Invalid PEM rejected -> 400
      const badCertRes = await request(app)
        .put("/api/v1/saml/config")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          idpName: "Okta",
          idpEntityId: "https://okta.example.com/app",
          idpSsoUrl: "https://okta.example.com/sso/saml",
          idpCertificatePem: "-----BEGIN CERTIFICATE-----\nINVALID\n-----END CERTIFICATE-----",
        });
      expect(badCertRes.status).toBe(400);
      expect(badCertRes.body?.code).toBe("INVALID_X509_CERTIFICATE");

      // Valid draft save (HTTPS URL, no cert yet, enabled=false) succeeds & stays fail-closed
      vi.spyOn(rawPrisma.setting, "create").mockResolvedValue({ id: "set-saml-1" } as any);
      vi.spyOn(rawPrisma.setting, "findMany").mockResolvedValue([]);
      const saveOk = await request(app)
        .put("/api/v1/saml/config")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          idpName: "Microsoft Entra ID",
          idpEntityId: "https://sts.windows.net/test-tenant/",
          idpSsoUrl: "https://login.microsoftonline.com/test-tenant/saml2",
          allowedDomains: "acme.com, acme.in",
          autoProvisionRole: "employee",
          enabled: false,
        });
      expect(saveOk.status).toBe(200);
      expect(saveOk.body?.config?.liveAcsEnabled).toBe(false);
      expect(saveOk.body?.config?.acsVerifierStatus).toBe("xml_dsig_package_required");
      expect(saveOk.body?.config?.allowedDomains).toEqual(["acme.com", "acme.in"]);

      // Verify SAML router is mounted in server/src/index.ts
      const indexSrc = fs.readFileSync(path.join(REPO_ROOT, "server/src/index.ts"), "utf8");
      expect(indexSrc).toContain('"/api/v1/saml"');
    });
  });
});
