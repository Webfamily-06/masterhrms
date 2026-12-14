import http from "http";
import express from "express";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { CredentialVaultService } from "../security/credential-vault.service";
import {
  InMemoryScheduledJobRunStore,
  ManagedScheduler,
} from "../scheduler/managed-scheduler.service";

// In-memory Setting store backing rawPrisma/prisma mocks
const settingStore = vi.hoisted(() => new Map<string, any>());

function settingKey(scope: string, scopeId: string | null | undefined, key: string) {
  return `${scope}::${scopeId ?? ""}::${key}`;
}

const mockSettingDelegate = vi.hoisted(() => ({
  findFirst: vi.fn(async (args: any) => {
    const w = args?.where || {};
    const exact = settingStore.get(settingKey(w.scope || "TENANT", w.scopeId, w.key));
    if (exact) {
      if (w.group && exact.group !== w.group) return null;
      return exact;
    }
    return null;
  }),
  upsert: vi.fn(async (args: any) => {
    const uniq = args?.where?.scope_scopeId_key;
    const k = settingKey(uniq.scope, uniq.scopeId, uniq.key);
    const existing = settingStore.get(k);
    const now = new Date();
    const record = existing
      ? {
          ...existing,
          ...args.update,
          updatedAt: now,
        }
      : {
          id: `set_${settingStore.size + 1}`,
          ...args.create,
          createdAt: now,
          updatedAt: now,
        };
    settingStore.set(k, record);
    return record;
  }),
  update: vi.fn(async (args: any) => {
    const uniq = args?.where?.scope_scopeId_key;
    if (uniq) {
      const k = settingKey(uniq.scope, uniq.scopeId, uniq.key);
      const existing = settingStore.get(k);
      if (!existing) throw new Error("Setting not found");
      const updated = { ...existing, ...args.data, updatedAt: new Date() };
      settingStore.set(k, updated);
      return updated;
    }
    for (const [k, v] of settingStore.entries()) {
      if (v.id === args?.where?.id) {
        const updated = { ...v, ...args.data, updatedAt: new Date() };
        settingStore.set(k, updated);
        return updated;
      }
    }
    throw new Error("Setting not found");
  }),
}));

const mockPrisma = vi.hoisted(() => ({
  setting: mockSettingDelegate,
  cmsPage: {
    findUnique: vi.fn(async () => null),
    upsert: vi.fn(async () => ({})),
  },
  tenant: {
    findMany: vi.fn(async () => []),
  },
}));

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

vi.mock("../../middleware/entitlements", () => ({
  checkTenantEntitlement: vi.fn(async () => ({
    entitled: true,
    type: "addon",
    key: "ai-image",
    source: "addon",
    status: "active",
  })),
  requireEntitlement: () => (_req: any, _res: any, next: any) => next(),
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, _res: any, next: any) => {
    if (!req.user) {
      return _res.status(401).json({ error: "Unauthorized" });
    }
    return next();
  },
  requireRole: (...allowedRoles: string[]) => (req: any, res: any, next: any) => {
    const roles: string[] = Array.isArray(req.user?.roles) ? req.user.roles : [];
    const normalizedAllowed = allowedRoles.map((r) => r.toLowerCase());
    if (!roles.some((r) => normalizedAllowed.includes(String(r).toLowerCase()))) {
      return res.status(403).json({ error: "Forbidden", code: "ROLE_REQUIRED" });
    }
    return next();
  },
}));

vi.mock("../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

import { AiGatewayError, TenantAiGatewayService } from "../ai-gateway.service";
import {
  AI_ADVISOR_DAILY_JOB_KEY,
  registerDailyAdvisorSchedule,
} from "../ai-business-advisor.service";
import { aiRouter } from "../../routes/ai.routes";

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: Record<string, unknown>,
  headers: Record<string, string> = {}
): Promise<{ status: number; json: any; text: string }> {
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
            ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
            ...headers,
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            const text = Buffer.concat(chunks).toString("utf8");
            let json: any = null;
            try {
              json = JSON.parse(text);
            } catch {
              json = null;
            }
            server.close(() => {
              resolve({ status: res.statusCode || 500, json, text });
            });
          });
        }
      );
      req.on("error", (err) => {
        server.close(() => reject(err));
      });
      if (payload) req.write(payload);
      req.end();
    });
  });
}

describe("Phase 1.5 — Unified Tenant AI Gateway", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    process.env.NODE_ENV = "test";
    process.env.SETTINGS_ENCRYPTION_KEY = "unit-test-ai-gateway-vault-key-with-strong-entropy-64chars!!";
    delete process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    settingStore.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  // ═══════════════════════════════════════════════════════════════════
  // 1. CREDENTIAL VAULT INTEGRATION & MASKED CONFIG READS
  // ═══════════════════════════════════════════════════════════════════
  describe("CredentialVaultService encryption & masked config reads", () => {
    it("encrypts API keys via CredentialVaultService and never leaks raw keys on save or read", async () => {
      const rawSecret = "sk-proj-VerySecretOpenAiKey9876543210ABCD";

      const saved = await TenantAiGatewayService.saveConfig("tenant-alpha", {
        provider: "openai",
        defaultTextModel: "gpt-4o",
        defaultImageModel: "dall-e-3",
        apiKey: rawSecret,
        isActive: true,
        piiRedactionEnabled: true,
        monthlyTokenLimit: 250_000,
        retentionDays: 180,
      });

      expect(saved.hasApiKey).toBe(true);
      expect(saved.apiKeyMasked).toBe("sk-proj-****...ABCD");
      expect(JSON.stringify(saved)).not.toContain(rawSecret);
      expect(JSON.stringify(saved)).not.toContain("v1:");

      // Verify persisted DB record uses versioned AES-256-GCM vault envelope and stores zero plaintext
      const rawSetting = settingStore.get(settingKey("TENANT", "tenant-alpha", "ai_gateway_config"));
      expect(rawSetting).toBeDefined();
      expect(rawSetting.isSecret).toBe(true);
      expect(CredentialVaultService.isEncryptedEnvelope(rawSetting.valueJson.apiKeyVaultEnvelope)).toBe(true);
      expect(JSON.stringify(rawSetting.valueJson)).not.toContain(rawSecret);

      // Verify GET config also never leaks raw secret or ciphertext
      const loaded = await TenantAiGatewayService.getConfig("tenant-alpha");
      expect(loaded.hasApiKey).toBe(true);
      expect(loaded.apiKeyMasked).toBe("sk-proj-****...ABCD");
      expect(loaded.retentionDays).toBe(180);
      expect(JSON.stringify(loaded)).not.toContain(rawSecret);
      expect(JSON.stringify(loaded)).not.toContain("v1:");

      // Verify internal runtime decryption succeeds for owning tenant
      const runtime = await TenantAiGatewayService.resolveRuntimeCredentials("tenant-alpha");
      expect(runtime).not.toBeNull();
      expect(runtime?.apiKey).toBe(rawSecret);
      expect(runtime?.source).toBe("gateway_vault");

      // Verify cross-tenant AAD replay fails closed if ciphertext is copied to another tenant
      settingStore.set(settingKey("TENANT", "tenant-beta", "ai_gateway_config"), {
        ...rawSetting,
        scopeId: "tenant-beta",
      });
      const stolenRuntime = await TenantAiGatewayService.resolveRuntimeCredentials("tenant-beta");
      expect(stolenRuntime).toBeNull();
    });

    it("preserves existing encrypted key when saving non-secret fields or masked placeholders and clamps retentionDays", async () => {
      const rawSecret = "sk-ant-api03-AnthropicSecretKey1234567890XYZ9";
      await TenantAiGatewayService.saveConfig("tenant-alpha", {
        provider: "anthropic",
        defaultTextModel: "claude-3-5-sonnet-20241022",
        apiKey: rawSecret,
        isActive: true,
        retentionDays: 99999,
      });

      const updated = await TenantAiGatewayService.saveConfig("tenant-alpha", {
        apiKey: "sk-ant-api03-****...XYZ9",
        monthlyTokenLimit: 750_000,
        retentionDays: 0,
      });

      expect(updated.hasApiKey).toBe(true);
      expect(updated.monthlyTokenLimit).toBe(750_000);
      expect(updated.retentionDays).toBe(1);

      const runtime = await TenantAiGatewayService.resolveRuntimeCredentials("tenant-alpha");
      expect(runtime?.apiKey).toBe(rawSecret);

      const cleared = await TenantAiGatewayService.saveConfig("tenant-alpha", {
        clearApiKey: true,
      });
      expect(cleared.hasApiKey).toBe(false);
      expect(cleared.apiKeyMasked).toBe("");
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 2. DETERMINISTIC PII REDACTION MIDDLEWARE
  // ═══════════════════════════════════════════════════════════════════
  describe("redactPii deterministic scrubbing", () => {
    it("redacts emails, phone numbers, PAN/Aadhaar/SSN IDs, and bank/card digits deterministically", () => {
      const input = [
        "Employee Priya Sharma (priya.sharma@acme-corp.in)",
        "Phone: +91 98765 43210, US desk (415) 555-0199, Alt 9876543210",
        "PAN ABCDE1234F, SSN 123-45-6789, Aadhaar 2345 6789 0123",
        "Card 4111-1111-1111-1111, Account No: 00123456789012",
        "Date: 2026-12-08, Ref UUID: 550e8400-e29b-41d4-a716-446655440000",
      ].join(" | ");

      const first = TenantAiGatewayService.redactPii(input);
      const second = TenantAiGatewayService.redactPii(input);

      // Deterministic
      expect(first).toBe(second);

      // All PII classes scrubbed
      expect(first).toContain("[REDACTED_EMAIL]");
      expect(first).toContain("[REDACTED_PHONE]");
      expect(first).toContain("[REDACTED_ID]");
      expect(first).toContain("[REDACTED_ACCOUNT]");

      expect(first).not.toContain("priya.sharma@acme-corp.in");
      expect(first).not.toContain("98765 43210");
      expect(first).not.toContain("555-0199");
      expect(first).not.toContain("9876543210");
      expect(first).not.toContain("ABCDE1234F");
      expect(first).not.toContain("123-45-6789");
      expect(first).not.toContain("2345 6789 0123");
      expect(first).not.toContain("4111-1111-1111-1111");
      expect(first).not.toContain("00123456789012");

      // Non-PII operational metadata preserved
      expect(first).toContain("2026-12-08");
      expect(first).toContain("550e8400-e29b-41d4-a716-446655440000");
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 3. MONTHLY TOKEN BUDGET ENFORCEMENT (HTTP 429) & PER-CAPABILITY TRACKING
  // ═══════════════════════════════════════════════════════════════════
  describe("checkAndRecordUsage & monthlyTokenLimit enforcement", () => {
    it("tracks per-capability totals and fails closed with HTTP 429 when monthlyTokenLimit is exceeded", async () => {
      await TenantAiGatewayService.saveConfig("tenant-alpha", {
        provider: "openai",
        isActive: true,
        monthlyTokenLimit: 1000,
      });

      const u1 = await TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "advisor", 200, 150);
      expect(u1.totalTokensUsed).toBe(350);
      expect(u1.byCapability.advisor).toEqual({ requests: 1, tokensIn: 200, tokensOut: 150, totalTokens: 350 });

      const u2 = await TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "assistant", 250, 200);
      expect(u2.totalTokensUsed).toBe(800);
      expect(u2.byCapability.assistant.totalTokens).toBe(450);
      expect(u2.remainingTokens).toBe(200);

      // Exceeding remaining 200 tokens must throw AiGatewayError(429)
      await expect(
        TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "document", 150, 100)
      ).rejects.toSatisfy((err: unknown) => {
        return (
          err instanceof AiGatewayError &&
          err.statusCode === 429 &&
          err.code === "AI_TOKEN_BUDGET_EXCEEDED"
        );
      });

      // Rejected request must NOT mutate recorded totals
      const usageAfter = await TenantAiGatewayService.getUsage("tenant-alpha");
      expect(usageAfter.totalTokensUsed).toBe(800);
      expect(usageAfter.byCapability.document.requests).toBe(0);
    });

    it("blocks disabled AI capabilities with HTTP 403", async () => {
      await TenantAiGatewayService.saveConfig("tenant-alpha", {
        provider: "openai",
        isActive: true,
        enabledCapabilities: { image: false },
      });

      await expect(
        TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "image", 50, 50)
      ).rejects.toSatisfy((err: unknown) => {
        return (
          err instanceof AiGatewayError &&
          err.statusCode === 403 &&
          err.code === "AI_CAPABILITY_DISABLED"
        );
      });
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 4. AI IMAGE GENERATION WITH PII REDACTION & BUDGET TRACKING
  // ═══════════════════════════════════════════════════════════════════
  describe("generateImage", () => {
    it("redacts PII before calling OpenAI Images API and tracks image capability usage", async () => {
      const apiKey = "sk-proj-ImageStudioTestKey1234567890EFGH";
      await TenantAiGatewayService.saveConfig("tenant-alpha", {
        provider: "openai",
        defaultImageModel: "dall-e-3",
        apiKey,
        isActive: true,
        piiRedactionEnabled: true,
        monthlyTokenLimit: 10_000,
      });

      let capturedBody: any = null;
      let capturedAuth = "";
      const mockFetch = vi.fn(async (_url: any, init: any) => {
        capturedAuth = String(init?.headers?.Authorization || "");
        capturedBody = JSON.parse(String(init?.body || "{}"));
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: [
              {
                url: "https://cdn.example.com/generated-banner.png",
                revised_prompt: "Clean enterprise celebration banner",
              },
            ],
          }),
        } as any;
      });

      const result = await TenantAiGatewayService.generateImage("tenant-alpha", {
        prompt: "Team award poster for john.doe@acme.com call +1 555-234-5678",
        size: "1024x1024",
        style: "vivid",
        fetchImpl: mockFetch as any,
      });

      expect(result.success).toBe(true);
      expect(result.provider).toBe("openai");
      expect(result.model).toBe("dall-e-3");
      expect(result.promptRedacted).toBe(true);
      expect(result.imageUrl).toBe("https://cdn.example.com/generated-banner.png");
      expect(capturedAuth).toBe(`Bearer ${apiKey}`);
      expect(capturedBody.prompt).toContain("[REDACTED_EMAIL]");
      expect(capturedBody.prompt).toContain("[REDACTED_PHONE]");
      expect(capturedBody.prompt).not.toContain("john.doe@acme.com");
      expect(capturedBody.prompt).not.toContain("555-234-5678");

      const usage = await TenantAiGatewayService.getUsage("tenant-alpha");
      expect(usage.byCapability.image.requests).toBe(1);
      expect(usage.byCapability.image.totalTokens).toBeGreaterThan(1000);
    });

    it("returns structured 422 error when no provider API key is configured", async () => {
      await expect(
        TenantAiGatewayService.generateImage("tenant-alpha", {
          prompt: "Modern office welcome banner",
        })
      ).rejects.toSatisfy((err: unknown) => {
        return (
          err instanceof AiGatewayError &&
          err.statusCode === 422 &&
          err.code === "AI_PROVIDER_NOT_CONFIGURED"
        );
      });
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 5. MANAGED SCHEDULER REGISTRATION FOR AI BUSINESS ADVISOR
  // ═══════════════════════════════════════════════════════════════════
  describe("AI Business Advisor ManagedScheduler registration", () => {
    it("registers ai.business_advisor.daily with daily UTC schedule and tenant scope", async () => {
      const store = new InMemoryScheduledJobRunStore();
      const scheduler = new ManagedScheduler({
        store,
        logger: { log: () => {}, warn: () => {}, error: () => {} },
      });

      registerDailyAdvisorSchedule(scheduler);

      expect(scheduler.hasJob(AI_ADVISOR_DAILY_JOB_KEY)).toBe(true);
      const def = scheduler.getJobDefinition(AI_ADVISOR_DAILY_JOB_KEY);
      expect(def?.category).toBe("ai");
      expect(def?.dailyUtcHour).toBe(6);
      expect(def?.tenantScoped).toBe(true);

      const runResult = await scheduler.triggerJob(AI_ADVISOR_DAILY_JOB_KEY, {
        triggerType: "manual",
      });
      expect(runResult.skipped).toBe(false);
      expect(runResult.run?.status).toBe("succeeded");
      expect(runResult.run?.summaryJson).toMatchObject({
        tenantsEvaluated: 0,
        succeeded: 0,
        failed: 0,
      });
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 6. EXPRESS ROUTE SECURITY & HTTP 429 ENFORCEMENT
  // ═══════════════════════════════════════════════════════════════════
  describe("AI Gateway HTTP Routes (/api/ai/gateway/* & /api/ai/image/generate)", () => {
    function buildTestApp(user: { userId: string; tenantId: string; roles: string[] }) {
      const app = express();
      app.use(express.json());
      app.use((req: any, _res, next) => {
        req.user = user;
        req.tenantId = user.tenantId;
        next();
      });
      app.use("/api/ai", aiRouter);
      return app;
    }

    it("enforces tenant-admin authorization on PUT /gateway/config and masks API keys on every response", async () => {
      const employeeApp = buildTestApp({
        userId: "emp-1",
        tenantId: "tenant-alpha",
        roles: ["employee"],
      });

      const forbidden = await invokeApp(employeeApp, "PUT", "/api/ai/gateway/config", {
        provider: "openai",
        apiKey: "sk-proj-ShouldBeRejected12345678",
      });
      expect(forbidden.status).toBe(403);
      expect(forbidden.json?.code).toBe("TENANT_ADMIN_REQUIRED");

      const adminApp = buildTestApp({
        userId: "admin-1",
        tenantId: "tenant-alpha",
        roles: ["tenant_admin"],
      });

      const rawKey = "sk-proj-RouteIntegrationSecretKey00001234";
      const putRes = await invokeApp(adminApp, "PUT", "/api/ai/gateway/config", {
        provider: "openai",
        defaultTextModel: "gpt-4o",
        defaultImageModel: "dall-e-3",
        apiKey: rawKey,
        isActive: true,
        piiRedactionEnabled: true,
        monthlyTokenLimit: 1000,
        retentionDays: 365,
      });
      expect(putRes.status).toBe(200);
      expect(putRes.json?.data?.hasApiKey).toBe(true);
      expect(putRes.json?.data?.apiKeyMasked).toBe("sk-proj-****...1234");
      expect(putRes.text).not.toContain(rawKey);

      const getRes = await invokeApp(adminApp, "GET", "/api/ai/gateway/config");
      expect(getRes.status).toBe(200);
      expect(getRes.json?.data?.apiKeyMasked).toBe("sk-proj-****...1234");
      expect(getRes.text).not.toContain(rawKey);

      const testRes = await invokeApp(adminApp, "POST", "/api/ai/gateway/test", {});
      expect(testRes.status).toBe(200);
      expect(testRes.json?.success).toBe(true);
      expect(testRes.text).not.toContain(rawKey);

      // Exhaust monthly budget (limit is 1000) and verify POST /image/generate returns HTTP 429
      await TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "assistant", 600, 400);
      const usageRes = await invokeApp(adminApp, "GET", "/api/ai/gateway/usage");
      expect(usageRes.status).toBe(200);
      expect(usageRes.json?.data?.budgetExceeded).toBe(true);

      const imgRes = await invokeApp(adminApp, "POST", "/api/ai/image/generate", {
        prompt: "Enterprise onboarding illustration",
      });
      expect(imgRes.status).toBe(429);
      expect(imgRes.json?.code).toBe("AI_TOKEN_BUDGET_EXCEEDED");
    });
  });
});
