import http from "http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ─── Hoisted Prisma & Middleware Mocks (DB-Free Deterministic Tests) ──────────
const settingStore = vi.hoisted(() => new Map<string, any>());
const customFormStore = vi.hoisted(() => new Map<string, any>());
const formSubmissionsStore = vi.hoisted(() => [] as any[]);
const formResponseValuesStore = vi.hoisted(() => [] as any[]);

function makeSettingKey(scope: string, scopeId: string | null | undefined, key: string) {
  return `${scope}::${scopeId ?? ""}::${key}`;
}

const mockPrisma = vi.hoisted(() => {
  const client: any = {
    setting: {
      findFirst: vi.fn(async (args: any) => {
        const w = args?.where || {};
        if (w.key) {
          const exact = settingStore.get(makeSettingKey(w.scope || "TENANT", w.scopeId, w.key));
          if (!exact) return null;
          if (w.group && exact.group !== w.group) return null;
          return exact;
        }
        return null;
      }),
      findMany: vi.fn(async (args: any) => {
        const w = args?.where || {};
        return Array.from(settingStore.values()).filter((row) => {
          if (w.scope && row.scope !== w.scope) return false;
          if (w.scopeId && row.scopeId !== w.scopeId) return false;
          if (w.group && row.group !== w.group) return false;
          if (w.key && row.key !== w.key) return false;
          return true;
        });
      }),
      upsert: vi.fn(async (args: any) => {
        const uniq = args?.where?.scope_scopeId_key;
        const k = makeSettingKey(uniq.scope, uniq.scopeId, uniq.key);
        const existing = settingStore.get(k);
        const now = new Date();
        const record = existing
          ? {
              ...existing,
              ...args.update,
              updatedAt: now,
            }
          : {
              id: `setting_${settingStore.size + 1}`,
              ...args.create,
              createdAt: now,
              updatedAt: now,
            };
        settingStore.set(k, record);
        return record;
      }),
    },
    customForm: {
      findMany: vi.fn(async (args: any) => {
        const tenantId = args?.where?.tenantId;
        return Array.from(customFormStore.values()).filter(
          (f) => !tenantId || f.tenantId === tenantId
        );
      }),
      findFirst: vi.fn(async (args: any) => {
        const w = args?.where || {};
        const form = customFormStore.get(w.id);
        if (!form) return null;
        if (w.tenantId && form.tenantId !== w.tenantId) return null;
        return { ...form, fields: [...(form.fields || [])] };
      }),
      findUnique: vi.fn(async (args: any) => {
        const form = customFormStore.get(args?.where?.id);
        return form ? { ...form, fields: [...(form.fields || [])] } : null;
      }),
      update: vi.fn(async (args: any) => {
        const form = customFormStore.get(args?.where?.id);
        if (!form) throw new Error("Form not found");
        if (args?.data?.responseCount?.increment) {
          form.responseCount = (form.responseCount || 0) + args.data.responseCount.increment;
        }
        customFormStore.set(form.id, form);
        return form;
      }),
    },
    formSubmission: {
      create: vi.fn(async (args: any) => {
        const sub = {
          id: `sub_${formSubmissionsStore.length + 1}`,
          submittedAt: new Date().toISOString(),
          ...args.data,
        };
        formSubmissionsStore.push(sub);
        return sub;
      }),
      findMany: vi.fn(async (args: any) => {
        const formId = args?.where?.formId;
        return formSubmissionsStore.filter((s) => !formId || s.formId === formId);
      }),
      findFirst: vi.fn(async () => null),
    },
    formResponseValue: {
      createMany: vi.fn(async (args: any) => {
        const rows = Array.isArray(args?.data) ? args.data : [];
        for (const r of rows) {
          formResponseValuesStore.push({
            id: `val_${formResponseValuesStore.length + 1}`,
            ...r,
          });
        }
        return { count: rows.length };
      }),
    },
    genericFormTemplate: {
      findMany: vi.fn(async () => []),
    },
  };

  client.$transaction = vi.fn(async (fn: any) => fn(client));
  return client;
});

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized: Missing or invalid token format" });
    }
    return next();
  },
}));

vi.mock("../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (req: any, res: any, next: any) => {
    if (!req.user?.tenantId) {
      return res.status(403).json({ error: "Forbidden: Missing tenant context." });
    }
    return next();
  },
}));

vi.mock("../../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

import {
  EsignatureEnvelopeError,
  EsignatureEnvelopeService,
  InMemoryEsignatureStore,
  PrismaEsignatureStore,
  sha256Hex,
} from "../esignature-envelope.service";
import { esignatureRouter } from "../../routes/esignature.routes";
import {
  formsRouter,
  sanitizeFormPlainText,
  validateAndSanitizePublicAnswers,
} from "../../routes/forms.routes";

// ─── Ephemeral In-Process HTTP Helper ────────────────────────────────────────
async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close();
        reject(new Error("Failed to bind ephemeral port"));
        return;
      }
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: {
            ...(payload !== undefined
              ? {
                  "Content-Type": "application/json",
                  "Content-Length": Buffer.byteLength(payload),
                }
              : {}),
            ...headers,
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            let json: any = null;
            try {
              json = JSON.parse(text);
            } catch {
              json = null;
            }
            server.close(() =>
              resolve({ status: res.statusCode || 500, json, headers: res.headers })
            );
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  });
}

function buildTestApp(user?: { userId: string; tenantId: string; email?: string; roles?: string[] }) {
  const app = express();
  app.use(express.json());
  if (user) {
    app.use((req: any, _res, next) => {
      req.user = user;
      next();
    });
  }
  app.use("/api/esignature", esignatureRouter);
  app.use("/api/forms", formsRouter);
  return app;
}

describe("Plan 4.2 — Cryptographic E-Signature Envelopes & Hardened Public Forms", () => {
  let esigStore: InMemoryEsignatureStore;

  const SAMPLE_OFFER_DOC = [
    "<h1>Employment Offer Letter</h1>",
    "<p>Employee: Priya Sharma</p>",
    "<p>Annual Compensation: INR 24,00,000</p>",
    "<p>Effective Date: 2026-05-01</p>",
  ].join("\n");

  beforeEach(() => {
    settingStore.clear();
    customFormStore.clear();
    formSubmissionsStore.length = 0;
    formResponseValuesStore.length = 0;
    esigStore = new InMemoryEsignatureStore();
    EsignatureEnvelopeService.setStore(esigStore);
    vi.clearAllMocks();
  });

  afterEach(() => {
    EsignatureEnvelopeService.resetStore();
  });

  // =========================================================================
  // 1. EsignatureEnvelopeService Unit Tests
  // =========================================================================
  describe("EsignatureEnvelopeService — Cryptography, Sequencing & Lifecycle", () => {
    it("creates draft envelope with immutable SHA-256 documentHash and sanitized metadata", async () => {
      const env = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "<script>alert(1)</script>Offer Letter Q2",
        documentTitle: "Senior Engineer Offer <img src=x onerror=alert(2)>",
        documentContent: SAMPLE_OFFER_DOC,
        entityType: "offer_letter",
        entityId: "offer-101",
        signingOrder: "sequential",
        signers: [
          { name: "Priya <b>Sharma</b>", email: "Priya@Example.com", role: "Candidate", order: 1 },
          { name: "Rohan Verma", email: "rohan@company.com", role: "HR Director", order: 2 },
        ],
        createdBy: "hr-admin-1",
      });

      expect(env.status).toBe("draft");
      expect(env.documentHash).toBe(sha256Hex(SAMPLE_OFFER_DOC));
      expect(env.title).toBe("Offer Letter Q2");
      expect(env.documentTitle).toBe("Senior Engineer Offer");
      expect(env.title).not.toContain("<script>");
      expect(env.documentTitle).not.toContain("onerror");
      expect(env.signers[0].name).toBe("Priya Sharma");
      expect(env.signers[0].email).toBe("priya@example.com");
      expect(env.signers[0].tokenHash).toBeNull();
      expect(env.auditTrail).toHaveLength(1);
      expect(env.auditTrail[0].type).toBe("ENVELOPE_CREATED");
    });

    it("rejects invalid create inputs (duplicate emails, empty signers, non-positive or duplicate sequential orders)", async () => {
      await expect(
        EsignatureEnvelopeService.createEnvelope({
          tenantId: "tenant-alpha",
          title: "NDA",
          documentTitle: "Mutual NDA",
          documentContent: "NDA terms",
          signingOrder: "sequential",
          signers: [],
          createdBy: "admin",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_SIGNERS" });

      await expect(
        EsignatureEnvelopeService.createEnvelope({
          tenantId: "tenant-alpha",
          title: "NDA",
          documentTitle: "Mutual NDA",
          documentContent: "NDA terms",
          signingOrder: "sequential",
          signers: [
            { name: "Alice", email: "alice@acme.com", order: 1 },
            { name: "Alice Clone", email: "ALICE@acme.com", order: 2 },
          ],
          createdBy: "admin",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "DUPLICATE_SIGNER_EMAIL" });

      await expect(
        EsignatureEnvelopeService.createEnvelope({
          tenantId: "tenant-alpha",
          title: "NDA",
          documentTitle: "Mutual NDA",
          documentContent: "NDA terms",
          signingOrder: "sequential",
          signers: [
            { name: "Alice", email: "alice@acme.com", order: 0 },
          ],
          createdBy: "admin",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_SIGNING_ORDER" });

      await expect(
        EsignatureEnvelopeService.createEnvelope({
          tenantId: "tenant-alpha",
          title: "NDA",
          documentTitle: "Mutual NDA",
          documentContent: "NDA terms",
          signingOrder: "sequential",
          signers: [
            { name: "Alice", email: "alice@acme.com", order: 1 },
            { name: "Bob", email: "bob@acme.com", order: 1 },
          ],
          createdBy: "admin",
        })
      ).rejects.toMatchObject({ statusCode: 400, code: "INVALID_SIGNING_ORDER" });
    });

    it("stores signer tokens ONLY as SHA-256 hashes (raw token returned once on send and never stored/listed)", async () => {
      const draft = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Executive NDA",
        documentTitle: "NDA v2",
        documentContent: "Confidentiality Agreement Body",
        signingOrder: "sequential",
        signers: [
          { name: "Alice", email: "alice@example.com", order: 1 },
          { name: "Bob", email: "bob@example.com", order: 2 },
        ],
        createdBy: "hr-1",
      });

      const sent = await EsignatureEnvelopeService.sendEnvelope("tenant-alpha", draft.id, "hr-1");
      expect(sent.envelope.status).toBe("sent");
      expect(sent.signerLinks).toHaveLength(2);

      const rawToken1 = sent.signerLinks[0].token;
      const rawToken2 = sent.signerLinks[1].token;
      expect(rawToken1.length).toBeGreaterThanOrEqual(40);
      expect(rawToken2.length).toBeGreaterThanOrEqual(40);
      expect(rawToken1).not.toBe(rawToken2);

      // Stored records hold ONLY SHA-256 hashes
      const persistedRawJson = esigStore.getBackingMap().get("tenant-alpha") || "";
      expect(persistedRawJson).not.toContain(rawToken1);
      expect(persistedRawJson).not.toContain(rawToken2);
      expect(persistedRawJson).toContain(sha256Hex(rawToken1));
      expect(persistedRawJson).toContain(sha256Hex(rawToken2));

      // getEnvelope and listEnvelopes MUST NEVER expose raw tokens
      const fetched = await EsignatureEnvelopeService.getEnvelope("tenant-alpha", draft.id);
      const listed = await EsignatureEnvelopeService.listEnvelopes("tenant-alpha");
      expect(JSON.stringify(fetched)).not.toContain(rawToken1);
      expect(JSON.stringify(fetched)).not.toContain(rawToken2);
      expect(JSON.stringify(listed)).not.toContain(rawToken1);
      expect(JSON.stringify(listed)).not.toContain(rawToken2);
      expect(fetched.signers[0].tokenHash).toBe(sha256Hex(rawToken1));
      expect(fetched.signers[1].tokenHash).toBe(sha256Hex(rawToken2));
      expect(fetched.auditTrail.some((e) => e.type === "ENVELOPE_SENT")).toBe(true);
    });

    it("enforces sequential signing order (409 SIGNING_ORDER_VIOLATION), consent guard, RSA-SHA256 seal, and 1-byte tamper detection", async () => {
      const docWithInlineXss = `${SAMPLE_OFFER_DOC}\n<script>stealCookies()</script><img src=x onerror=alert(1)>`;
      const draft = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Sequential Offer Signing",
        documentTitle: "Offer Letter",
        documentContent: docWithInlineXss,
        signingOrder: "sequential",
        signers: [
          { name: "Signer One", email: "s1@example.com", role: "Employee", order: 1 },
          { name: "Signer Two", email: "s2@example.com", role: "VP HR", order: 2 },
        ],
        createdBy: "hr-admin",
      });

      const { signerLinks } = await EsignatureEnvelopeService.sendEnvelope(
        "tenant-alpha",
        draft.id,
        "hr-admin"
      );
      const token1 = signerLinks.find((l) => l.order === 1)!.token;
      const token2 = signerLinks.find((l) => l.order === 2)!.token;

      // Public session preview strips XSS and accurately reports turn status
      const session2Before = await EsignatureEnvelopeService.getPublicSigningSession(token2);
      expect(session2Before.canSignNow).toBe(false);
      expect(session2Before.pendingPriorSigners).toHaveLength(1);
      expect(session2Before.documentPreview).not.toContain("<script>");
      expect(session2Before.documentPreview).not.toContain("onerror");

      // Signer #2 blocked with HTTP 409 SIGNING_ORDER_VIOLATION before Signer #1 signs
      await expect(
        EsignatureEnvelopeService.signByToken(token2, {
          signatureData: "Signer Two",
          consentAccepted: true,
          ipAddress: "203.0.113.20",
          userAgent: "Vitest/1.0",
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        code: "SIGNING_ORDER_VIOLATION",
      });

      // Signer #1 blocked with HTTP 400 when consentAccepted !== true
      await expect(
        EsignatureEnvelopeService.signByToken(token1, {
          signatureData: "Signer One",
          consentAccepted: false,
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "CONSENT_REQUIRED",
      });

      // Signer #1 signs -> partially_signed
      const sign1 = await EsignatureEnvelopeService.signByToken(token1, {
        signatureData: "Signer One /s/",
        signatureType: "typed",
        consentAccepted: true,
        ipAddress: "203.0.113.10",
        userAgent: "Mozilla/5.0",
      });
      expect(sign1.status).toBe("partially_signed");
      expect(sign1.completed).toBe(false);
      expect(sign1.completionSeal).toBeNull();

      // Now Signer #2 can sign -> completed + RSA-SHA256 sealed
      const session2After = await EsignatureEnvelopeService.getPublicSigningSession(token2);
      expect(session2After.canSignNow).toBe(true);
      expect(session2After.pendingPriorSigners).toHaveLength(0);

      const sign2 = await EsignatureEnvelopeService.signByToken(token2, {
        signatureData: "Signer Two /s/",
        signatureType: "drawn",
        consentAccepted: true,
        ipAddress: "203.0.113.20",
        userAgent: "Mozilla/5.0",
      });
      expect(sign2.status).toBe("completed");
      expect(sign2.completed).toBe(true);
      expect(sign2.completionSeal).not.toBeNull();
      expect(sign2.completionSeal!.algorithm).toBe("SHA256withRSA");
      expect(sign2.completionSeal!.signatureDigest.length).toBeGreaterThan(64);
      expect(sign2.completionSeal!.certificateFingerprint).toHaveLength(64);

      // Re-using already-signed token is rejected
      await expect(
        EsignatureEnvelopeService.signByToken(token1, {
          signatureData: "Replay",
          consentAccepted: true,
        })
      ).rejects.toBeInstanceOf(EsignatureEnvelopeError);

      // Integrity verification PASSES on exact original document
      const validCheck = await EsignatureEnvelopeService.verifyEnvelopeIntegrity(
        "tenant-alpha",
        draft.id,
        docWithInlineXss
      );
      expect(validCheck.valid).toBe(true);
      expect(validCheck.documentMatches).toBe(true);
      expect(validCheck.sealValid).toBe(true);
      expect(validCheck.tamperDetected).toBe(false);
      expect(validCheck.auditEventCount).toBe(5); // CREATED, SENT, SIGNED x2, COMPLETED

      // 1-byte post-signing document tampering MUST be detected
      const tamperedOneByte = docWithInlineXss.replace("24,00,000", "24,00,001");
      expect(Buffer.byteLength(tamperedOneByte, "utf8")).toBe(
        Buffer.byteLength(docWithInlineXss, "utf8")
      );
      const tamperedCheck = await EsignatureEnvelopeService.verifyEnvelopeIntegrity(
        "tenant-alpha",
        draft.id,
        tamperedOneByte
      );
      expect(tamperedCheck.valid).toBe(false);
      expect(tamperedCheck.documentMatches).toBe(false);
      expect(tamperedCheck.sealValid).toBe(false);
      expect(tamperedCheck.tamperDetected).toBe(true);
    });

    it("supports parallel signing mode where higher-order signer may sign first", async () => {
      const draft = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Board Resolution",
        documentTitle: "Resolution #42",
        documentContent: "Resolved unanimously.",
        signingOrder: "parallel",
        signers: [
          { name: "Director A", email: "a@corp.com", order: 1 },
          { name: "Director B", email: "b@corp.com", order: 2 },
        ],
        createdBy: "corp-sec",
      });

      const { signerLinks } = await EsignatureEnvelopeService.sendEnvelope(
        "tenant-alpha",
        draft.id,
        "corp-sec"
      );
      const tokenA = signerLinks.find((l) => l.order === 1)!.token;
      const tokenB = signerLinks.find((l) => l.order === 2)!.token;

      // Director B signs first -> allowed in parallel mode
      const resB = await EsignatureEnvelopeService.signByToken(tokenB, {
        signatureData: "Director B",
        consentAccepted: true,
      });
      expect(resB.status).toBe("partially_signed");

      // Director A signs second -> completed & sealed
      const resA = await EsignatureEnvelopeService.signByToken(tokenA, {
        signatureData: "Director A",
        consentAccepted: true,
      });
      expect(resA.status).toBe("completed");
      expect(resA.completionSeal).not.toBeNull();

      const verify = await EsignatureEnvelopeService.verifyEnvelopeIntegrity(
        "tenant-alpha",
        draft.id,
        "Resolved unanimously."
      );
      expect(verify.valid).toBe(true);
      expect(verify.tamperDetected).toBe(false);
    });

    it("enforces decline, void, expiration guards, and strict cross-tenant isolation", async () => {
      // 1. Decline flow
      const env1 = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Vendor MSA",
        documentTitle: "MSA v1",
        documentContent: "Master Services Agreement",
        signingOrder: "sequential",
        signers: [{ name: "Vendor Rep", email: "vendor@ext.com", order: 1 }],
        createdBy: "legal-1",
      });
      const sent1 = await EsignatureEnvelopeService.sendEnvelope("tenant-alpha", env1.id, "legal-1");
      const token1 = sent1.signerLinks[0].token;

      const declined = await EsignatureEnvelopeService.declineByToken(token1, {
        reason: "Liability cap needs revision <script>bad()</script>",
        ipAddress: "198.51.100.5",
      });
      expect(declined.status).toBe("declined");
      expect(declined.reason).toBe("Liability cap needs revision");

      await expect(
        EsignatureEnvelopeService.signByToken(token1, {
          signatureData: "Late Sign",
          consentAccepted: true,
        })
      ).rejects.toMatchObject({ statusCode: 409, code: "ENVELOPE_DECLINED" });

      // 2. Void flow & completed-cannot-be-voided guard
      const env2 = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Policy Ack",
        documentTitle: "Security Policy",
        documentContent: "Policy text v1",
        signingOrder: "sequential",
        signers: [{ name: "Emp", email: "emp@acme.com", order: 1 }],
        createdBy: "hr-1",
      });
      const sent2 = await EsignatureEnvelopeService.sendEnvelope("tenant-alpha", env2.id, "hr-1");
      await EsignatureEnvelopeService.voidEnvelope(
        "tenant-alpha",
        env2.id,
        "hr-1",
        "Superseded by v2"
      );

      await expect(
        EsignatureEnvelopeService.getPublicSigningSession(sent2.signerLinks[0].token)
      ).rejects.toMatchObject({ statusCode: 410, code: "ENVELOPE_VOIDED" });

      // Completed envelope cannot be voided
      const env3 = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Completed Policy",
        documentTitle: "Signed Policy",
        documentContent: "Immutable policy",
        signingOrder: "sequential",
        signers: [{ name: "Emp 3", email: "emp3@acme.com", order: 1 }],
        createdBy: "hr-1",
      });
      const sent3 = await EsignatureEnvelopeService.sendEnvelope("tenant-alpha", env3.id, "hr-1");
      await EsignatureEnvelopeService.signByToken(sent3.signerLinks[0].token, {
        signatureData: "Emp 3",
        consentAccepted: true,
      });

      await expect(
        EsignatureEnvelopeService.voidEnvelope("tenant-alpha", env3.id, "hr-1", "Try to void")
      ).rejects.toMatchObject({ statusCode: 409, code: "CANNOT_VOID_COMPLETED" });

      // 3. Expired envelope guard
      const envExp = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Expiring Offer",
        documentTitle: "Offer Expiring",
        documentContent: "Expires soon",
        signingOrder: "sequential",
        signers: [{ name: "Late Signer", email: "late@acme.com", order: 1 }],
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        createdBy: "hr-1",
      });
      const sentExp = await EsignatureEnvelopeService.sendEnvelope("tenant-alpha", envExp.id, "hr-1");
      // Backdate expiresAt in store to simulate expiration elapsed after send
      const storedAfterSend = JSON.parse(esigStore.getBackingMap().get("tenant-alpha") || "[]");
      const expEntry = storedAfterSend.find((e: any) => e.id === envExp.id);
      expEntry.expiresAt = new Date(Date.now() - 10_000).toISOString();
      esigStore.getBackingMap().set("tenant-alpha", JSON.stringify(storedAfterSend));

      await expect(
        EsignatureEnvelopeService.getPublicSigningSession(sentExp.signerLinks[0].token)
      ).rejects.toMatchObject({ statusCode: 410, code: "ENVELOPE_EXPIRED" });
      await expect(
        EsignatureEnvelopeService.signByToken(sentExp.signerLinks[0].token, {
          signatureData: "Too Late",
          consentAccepted: true,
        })
      ).rejects.toMatchObject({ statusCode: 410, code: "ENVELOPE_EXPIRED" });

      // 4. Cross-tenant isolation (tenant-beta cannot see or touch tenant-alpha's envelopes)
      const betaList = await EsignatureEnvelopeService.listEnvelopes("tenant-beta");
      expect(betaList).toHaveLength(0);
      await expect(
        EsignatureEnvelopeService.getEnvelope("tenant-beta", env3.id)
      ).rejects.toMatchObject({ statusCode: 404, code: "ENVELOPE_NOT_FOUND" });
      await expect(
        EsignatureEnvelopeService.verifyEnvelopeIntegrity("tenant-beta", env3.id, "Immutable policy")
      ).rejects.toMatchObject({ statusCode: 404, code: "ENVELOPE_NOT_FOUND" });
    });

    it("detects post-signing tampering of stored completion seal metadata in persistence", async () => {
      const env = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-alpha",
        title: "Executive Contract",
        documentTitle: "Contract 2026",
        documentContent: "Contract Body Original",
        signingOrder: "sequential",
        signers: [{ name: "CEO", email: "ceo@acme.com", order: 1 }],
        createdBy: "board-1",
      });
      const sent = await EsignatureEnvelopeService.sendEnvelope("tenant-alpha", env.id, "board-1");
      await EsignatureEnvelopeService.signByToken(sent.signerLinks[0].token, {
        signatureData: "CEO Signature",
        consentAccepted: true,
      });

      // Mutate stored signer email directly in backing store without re-signing RSA seal
      const stored = JSON.parse(esigStore.getBackingMap().get("tenant-alpha") || "[]");
      stored[0].signers[0].email = "attacker@evil.com";
      esigStore.getBackingMap().set("tenant-alpha", JSON.stringify(stored));

      const verify = await EsignatureEnvelopeService.verifyEnvelopeIntegrity(
        "tenant-alpha",
        env.id,
        "Contract Body Original"
      );
      expect(verify.documentMatches).toBe(true);
      expect(verify.sealValid).toBe(false);
      expect(verify.valid).toBe(false);
      expect(verify.tamperDetected).toBe(true);
    });

    it("persists and resolves hashed signing tokens via PrismaEsignatureStore backed by Setting", async () => {
      EsignatureEnvelopeService.setStore(new PrismaEsignatureStore());

      const env = await EsignatureEnvelopeService.createEnvelope({
        tenantId: "tenant-prisma",
        title: "Prisma Persisted NDA",
        documentTitle: "NDA Doc",
        documentContent: "Prisma Setting backed contract text",
        signingOrder: "sequential",
        signers: [{ name: "Alex Rivera", email: "alex@prisma.test", order: 1 }],
        createdBy: "admin-prisma",
      });

      const sent = await EsignatureEnvelopeService.sendEnvelope(
        "tenant-prisma",
        env.id,
        "admin-prisma"
      );
      const rawToken = sent.signerLinks[0].token;

      // Ensure raw token is NOT persisted in Prisma Setting store
      const persistedSettingsJson = JSON.stringify(Array.from(settingStore.values()));
      expect(persistedSettingsJson).not.toContain(rawToken);
      expect(persistedSettingsJson).toContain(sha256Hex(rawToken));

      const session = await EsignatureEnvelopeService.getPublicSigningSession(rawToken);
      expect(session.envelopeId).toBe(env.id);
      expect(session.canSignNow).toBe(true);

      const signed = await EsignatureEnvelopeService.signByToken(rawToken, {
        signatureData: "Alex Rivera",
        consentAccepted: true,
      });
      expect(signed.completed).toBe(true);

      const integrity = await EsignatureEnvelopeService.verifyEnvelopeIntegrity(
        "tenant-prisma",
        env.id,
        "Prisma Setting backed contract text"
      );
      expect(integrity.valid).toBe(true);
      expect(integrity.tamperDetected).toBe(false);
    });
  });

  // =========================================================================
  // 2. Express HTTP Integration Tests — /api/esignature
  // =========================================================================
  describe("Express HTTP Integration — /api/esignature", () => {
    it("protects management endpoints with auth and executes full public sequential signing + tamper verify flow", async () => {
      const unauthApp = buildTestApp();
      const authApp = buildTestApp({
        userId: "user-hr-1",
        tenantId: "tenant-alpha",
        email: "hr@alpha.com",
        roles: ["hr_admin"],
      });

      // Unauthenticated access to management route -> 401
      const unauthList = await invokeApp(unauthApp, "GET", "/api/esignature/envelopes");
      expect(unauthList.status).toBe(401);

      // Authenticated create -> 201
      const createRes = await invokeApp(authApp, "POST", "/api/esignature/envelopes", {
        title: "Employment Agreement",
        documentTitle: "Agreement v3",
        documentContent: SAMPLE_OFFER_DOC,
        signingOrder: "sequential",
        signers: [
          { name: "Candidate One", email: "c1@example.com", role: "Candidate", order: 1 },
          { name: "HR Approver", email: "hr@alpha.com", role: "Approver", order: 2 },
        ],
      });
      expect(createRes.status).toBe(201);
      const envelopeId = createRes.json.envelope.id;

      // Authenticated send -> 200 with one-time signerLinks
      const sendRes = await invokeApp(authApp, "POST", `/api/esignature/envelopes/${envelopeId}/send`);
      expect(sendRes.status).toBe(200);
      expect(sendRes.json.signerLinks).toHaveLength(2);
      const token1 = sendRes.json.signerLinks.find((l: any) => l.order === 1).token;
      const token2 = sendRes.json.signerLinks.find((l: any) => l.order === 2).token;

      // Subsequent authenticated GET does NOT contain raw tokens
      const getRes = await invokeApp(authApp, "GET", `/api/esignature/envelopes/${envelopeId}`);
      expect(getRes.status).toBe(200);
      expect(JSON.stringify(getRes.json)).not.toContain(token1);
      expect(JSON.stringify(getRes.json)).not.toContain(token2);

      // Unauthenticated public session lookup for signer #2 -> 200, canSignNow: false
      const pubSession2 = await invokeApp(unauthApp, "GET", `/api/esignature/public/${token2}`);
      expect(pubSession2.status).toBe(200);
      expect(pubSession2.json.canSignNow).toBe(false);

      // Unauthenticated out-of-order signing attempt by signer #2 -> 409 SIGNING_ORDER_VIOLATION
      const outOfOrder = await invokeApp(unauthApp, "POST", `/api/esignature/public/${token2}/sign`, {
        signatureData: "HR Approver",
        consentAccepted: true,
      });
      expect(outOfOrder.status).toBe(409);
      expect(outOfOrder.json.code).toBe("SIGNING_ORDER_VIOLATION");

      // Unauthenticated signing by signer #1 -> 200 partially_signed
      const sign1Res = await invokeApp(unauthApp, "POST", `/api/esignature/public/${token1}/sign`, {
        signatureData: "Candidate One",
        consentAccepted: true,
      });
      expect(sign1Res.status).toBe(200);
      expect(sign1Res.json.status).toBe("partially_signed");

      // Unauthenticated signing by signer #2 -> 200 completed + sealed
      const sign2Res = await invokeApp(unauthApp, "POST", `/api/esignature/public/${token2}/sign`, {
        signatureData: "HR Approver",
        consentAccepted: true,
      });
      expect(sign2Res.status).toBe(200);
      expect(sign2Res.json.status).toBe("completed");
      expect(sign2Res.json.completed).toBe(true);
      expect(sign2Res.json.completionSeal.signatureDigest).toBeTruthy();

      // Authenticated verify on untampered document -> valid: true
      const verifyOk = await invokeApp(
        authApp,
        "POST",
        `/api/esignature/envelopes/${envelopeId}/verify`,
        { documentContent: SAMPLE_OFFER_DOC }
      );
      expect(verifyOk.status).toBe(200);
      expect(verifyOk.json.valid).toBe(true);
      expect(verifyOk.json.tamperDetected).toBe(false);

      // Authenticated verify on 1-byte tampered document -> valid: false, tamperDetected: true
      const verifyTampered = await invokeApp(
        authApp,
        "POST",
        `/api/esignature/envelopes/${envelopeId}/verify`,
        { documentContent: `${SAMPLE_OFFER_DOC} ` }
      );
      expect(verifyTampered.status).toBe(200);
      expect(verifyTampered.json.valid).toBe(false);
      expect(verifyTampered.json.documentMatches).toBe(false);
      expect(verifyTampered.json.sealValid).toBe(false);
      expect(verifyTampered.json.tamperDetected).toBe(true);

      // HTTP public decline & authenticated void flows
      const declineEnvRes = await invokeApp(authApp, "POST", "/api/esignature/envelopes", {
        title: "NDA For Decline",
        documentTitle: "NDA",
        documentContent: "NDA text",
        signingOrder: "sequential",
        signers: [{ name: "External Counsel", email: "counsel@ext.com", order: 1 }],
      });
      const declineSendRes = await invokeApp(
        authApp,
        "POST",
        `/api/esignature/envelopes/${declineEnvRes.json.envelope.id}/send`
      );
      const declineRes = await invokeApp(
        unauthApp,
        "POST",
        `/api/esignature/public/${declineSendRes.json.signerLinks[0].token}/decline`,
        { reason: "Clause 4 requires modification" }
      );
      expect(declineRes.status).toBe(200);
      expect(declineRes.json.status).toBe("declined");

      const voidEnvRes = await invokeApp(authApp, "POST", "/api/esignature/envelopes", {
        title: "Draft To Void",
        documentTitle: "Voidable Doc",
        documentContent: "Draft text",
        signingOrder: "sequential",
        signers: [{ name: "Signer", email: "signer@ext.com", order: 1 }],
      });
      const voidRes = await invokeApp(
        authApp,
        "POST",
        `/api/esignature/envelopes/${voidEnvRes.json.envelope.id}/void`,
        { reason: "Replaced by updated template" }
      );
      expect(voidRes.status).toBe(200);
      expect(voidRes.json.envelope.status).toBe("voided");
    });
  });

  // =========================================================================
  // 3. Hardened Public Form Submission & Auth Preservation — /api/forms
  // =========================================================================
  describe("Hardened Public Form Routes & Validation — /api/forms", () => {
    const samplePublishedForm = {
      id: "form-public-1",
      tenantId: "tenant-alpha",
      title: "External Candidate Feedback",
      description: "Tell us about your interview experience",
      category: "recruitment",
      status: "published",
      targetAudience: "all_company",
      isAnonymous: true,
      allowMultipleSubmissions: true,
      deadline: null,
      authorName: "Talent Ops",
      responseCount: 0,
      fields: [
        {
          id: "f_name",
          formId: "form-public-1",
          label: "Full Name",
          fieldType: "short_text",
          isRequired: true,
          orderIndex: 0,
          options: null,
        },
        {
          id: "f_email",
          formId: "form-public-1",
          label: "Contact Email",
          fieldType: "email",
          isRequired: true,
          orderIndex: 1,
          options: null,
        },
        {
          id: "f_rating",
          formId: "form-public-1",
          label: "Experience Rating",
          fieldType: "number",
          isRequired: true,
          orderIndex: 2,
          options: JSON.stringify({ min: 1, max: 5 }),
        },
        {
          id: "f_role",
          formId: "form-public-1",
          label: "Applied Track",
          fieldType: "select",
          isRequired: true,
          orderIndex: 3,
          options: JSON.stringify(["Engineering", "Design", "Product"]),
        },
        {
          id: "f_notes",
          formId: "form-public-1",
          label: "Additional Comments",
          fieldType: "textarea",
          isRequired: false,
          orderIndex: 4,
          options: null,
        },
      ],
    };

    beforeEach(() => {
      customFormStore.set(samplePublishedForm.id, {
        ...samplePublishedForm,
        responseCount: 0,
        fields: samplePublishedForm.fields.map((f) => ({ ...f })),
      });
    });

    it("keeps ALL existing /api/forms/* private endpoints strictly auth-protected (401 without user)", async () => {
      const unauthApp = buildTestApp();

      const protectedChecks = [
        invokeApp(unauthApp, "GET", "/api/forms"),
        invokeApp(unauthApp, "GET", "/api/forms/summary/stats"),
        invokeApp(unauthApp, "GET", "/api/forms/form-public-1"),
        invokeApp(unauthApp, "POST", "/api/forms", { title: "Unauth Form" }),
        invokeApp(unauthApp, "POST", "/api/forms/form-public-1/share-token"),
        invokeApp(unauthApp, "GET", "/api/forms/form-public-1/submissions"),
        invokeApp(unauthApp, "GET", "/api/forms/statutory-catalog"),
        invokeApp(unauthApp, "GET", "/api/forms/templates"),
      ];

      const responses = await Promise.all(protectedChecks);
      for (const res of responses) {
        expect(res.status).toBe(401);
      }
    });

    it("rotates share tokens safely (hashed-only storage), validates fields, and strips XSS on public form submission", async () => {
      const unauthApp = buildTestApp();
      const authApp = buildTestApp({
        userId: "user-hr-1",
        tenantId: "tenant-alpha",
        email: "hr@alpha.com",
      });

      // 1. Authenticated share-token generation
      const tokenRes = await invokeApp(
        authApp,
        "POST",
        "/api/forms/form-public-1/share-token"
      );
      expect(tokenRes.status).toBe(200);
      const shareToken = tokenRes.json.shareToken as string;
      expect(shareToken.length).toBeGreaterThanOrEqual(24);

      // Verify raw shareToken is NOT stored in plaintext in Setting store
      const serializedSettings = JSON.stringify(Array.from(settingStore.values()));
      expect(serializedSettings).not.toContain(shareToken);
      expect(serializedSettings).toContain(sha256Hex(shareToken));

      // 2. Unauthenticated GET /api/forms/public/:shareToken -> 200
      const publicFormRes = await invokeApp(unauthApp, "GET", `/api/forms/public/${shareToken}`);
      expect(publicFormRes.status).toBe(200);
      expect(publicFormRes.json.id).toBe("form-public-1");
      expect(publicFormRes.json.fields).toHaveLength(5);

      // 3. Missing required field -> 400 VALIDATION_ERROR
      const missingReqRes = await invokeApp(
        unauthApp,
        "POST",
        `/api/forms/public/${shareToken}/submit`,
        {
          answers: {
            f_email: "candidate@example.com",
            f_rating: 5,
            f_role: "Engineering",
          },
        }
      );
      expect(missingReqRes.status).toBe(400);
      expect(missingReqRes.json.code).toBe("VALIDATION_ERROR");
      expect(missingReqRes.json.details.some((d: any) => d.fieldId === "f_name" && d.code === "REQUIRED_FIELD")).toBe(true);

      // 4. Invalid email, out-of-range number, and disallowed select option -> 400
      const badTypesRes = await invokeApp(
        unauthApp,
        "POST",
        `/api/forms/public/${shareToken}/submit`,
        {
          answers: {
            f_name: "Jane Doe",
            f_email: "not-an-email",
            f_rating: 99,
            f_role: "HackerTrack",
          },
        }
      );
      expect(badTypesRes.status).toBe(400);
      expect(badTypesRes.json.details.map((d: any) => d.code)).toEqual(
        expect.arrayContaining(["INVALID_EMAIL", "NUMBER_OUT_OF_RANGE", "INVALID_OPTION"])
      );

      // 5. Required text field with ONLY XSS payload fails required check after stripping
      const pureXssRes = await invokeApp(
        unauthApp,
        "POST",
        `/api/forms/public/${shareToken}/submit`,
        {
          answers: {
            f_name: "<script>alert('xss')</script><img src=x onerror=alert(1)>",
            f_email: "jane@example.com",
            f_rating: 4,
            f_role: "Engineering",
          },
        }
      );
      expect(pureXssRes.status).toBe(400);
      expect(pureXssRes.json.details[0].code).toBe("REQUIRED_FIELD");

      // 6. Valid submission with embedded XSS payloads -> 201 and XSS stripped before persistence
      const validXssSubmitRes = await invokeApp(
        unauthApp,
        "POST",
        `/api/forms/public/${shareToken}/submit`,
        {
          answers: {
            f_name: "<script>alert('xss')</script>Jane <img src=x onerror=alert(1)>Doe",
            f_email: "Jane.Doe@Example.com",
            f_rating: 5,
            f_role: "Engineering",
            f_notes: "<svg onload=alert(2)>Great interview!<a href=\"javascript:steal()\">Review</a>",
          },
        }
      );
      expect(validXssSubmitRes.status).toBe(201);
      expect(validXssSubmitRes.json.success).toBe(true);
      expect(validXssSubmitRes.json.sanitizedAnswers.f_name).toBe("Jane Doe");
      expect(validXssSubmitRes.json.sanitizedAnswers.f_email).toBe("jane.doe@example.com");
      expect(validXssSubmitRes.json.sanitizedAnswers.f_notes).not.toContain("<svg");
      expect(validXssSubmitRes.json.sanitizedAnswers.f_notes).not.toContain("onload");
      expect(validXssSubmitRes.json.sanitizedAnswers.f_notes).not.toContain("javascript:");
      expect(validXssSubmitRes.json.sanitizedAnswers.f_notes).toContain("Great interview!");

      // Verify persisted FormResponseValue rows are 100% XSS-free
      const persistedValues = JSON.stringify(formResponseValuesStore);
      expect(persistedValues).not.toContain("<script");
      expect(persistedValues).not.toContain("onerror");
      expect(persistedValues).not.toContain("onload");
      expect(persistedValues).not.toContain("javascript:");
      expect(customFormStore.get("form-public-1").responseCount).toBe(1);

      // 7. Token rotation invalidates previous shareToken
      const rotatedRes = await invokeApp(
        authApp,
        "POST",
        "/api/forms/form-public-1/share-token"
      );
      expect(rotatedRes.status).toBe(200);
      const newShareToken = rotatedRes.json.shareToken as string;
      expect(newShareToken).not.toBe(shareToken);

      const oldTokenLookup = await invokeApp(unauthApp, "GET", `/api/forms/public/${shareToken}`);
      expect(oldTokenLookup.status).toBe(404);

      const newTokenLookup = await invokeApp(unauthApp, "GET", `/api/forms/public/${newShareToken}`);
      expect(newTokenLookup.status).toBe(200);
    });

    it("rejects share-token generation on unpublished draft forms and sanitizes tricky XSS helpers directly", async () => {
      customFormStore.set("form-draft-1", {
        ...samplePublishedForm,
        id: "form-draft-1",
        status: "draft",
      });

      const authApp = buildTestApp({
        userId: "user-hr-1",
        tenantId: "tenant-alpha",
      });
      const draftTokenRes = await invokeApp(
        authApp,
        "POST",
        "/api/forms/form-draft-1/share-token"
      );
      expect(draftTokenRes.status).toBe(400);
      expect(draftTokenRes.json.code).toBe("FORM_NOT_PUBLISHED");

      // Direct sanitizer checks
      expect(sanitizeFormPlainText("<script>alert(1)</script>Safe Text")).toBe("Safe Text");
      expect(sanitizeFormPlainText('<img src=x onerror="alert(1)">Clean')).toBe("Clean");
      expect(sanitizeFormPlainText("<img src=x onerror=alert(1)")).toBe("");
      expect(sanitizeFormPlainText("javascript:alert(1) hello")).toBe("alert(1) hello");
      expect(sanitizeFormPlainText("O'Brien & Co. — 100%")).toBe("O'Brien & Co. — 100%");

      // Direct field validation check for rating default bounds (1-5)
      const ratingCheck = validateAndSanitizePublicAnswers(
        [{ id: "r1", label: "Rating", fieldType: "rating", isRequired: true }],
        { r1: 6 }
      );
      expect(ratingCheck.valid).toBe(false);
      expect(ratingCheck.errors[0].code).toBe("NUMBER_OUT_OF_RANGE");
    });
  });
});
