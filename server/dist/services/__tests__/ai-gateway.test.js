"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
const managed_scheduler_service_1 = require("../scheduler/managed-scheduler.service");
// In-memory Setting store backing rawPrisma/prisma mocks
const settingStore = vitest_1.vi.hoisted(() => new Map());
function settingKey(scope, scopeId, key) {
    return `${scope}::${scopeId ?? ""}::${key}`;
}
const mockSettingDelegate = vitest_1.vi.hoisted(() => ({
    findFirst: vitest_1.vi.fn(async (args) => {
        const w = args?.where || {};
        const exact = settingStore.get(settingKey(w.scope || "TENANT", w.scopeId, w.key));
        if (exact) {
            if (w.group && exact.group !== w.group)
                return null;
            return exact;
        }
        return null;
    }),
    upsert: vitest_1.vi.fn(async (args) => {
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
    update: vitest_1.vi.fn(async (args) => {
        const uniq = args?.where?.scope_scopeId_key;
        if (uniq) {
            const k = settingKey(uniq.scope, uniq.scopeId, uniq.key);
            const existing = settingStore.get(k);
            if (!existing)
                throw new Error("Setting not found");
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
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: mockSettingDelegate,
    cmsPage: {
        findUnique: vitest_1.vi.fn(async () => null),
        upsert: vitest_1.vi.fn(async () => ({})),
    },
    tenant: {
        findMany: vitest_1.vi.fn(async () => []),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    checkTenantEntitlement: vitest_1.vi.fn(async () => ({
        entitled: true,
        type: "addon",
        key: "ai-image",
        source: "addon",
        status: "active",
    })),
    requireEntitlement: () => (_req, _res, next) => next(),
    requireAddon: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, _res, next) => {
        if (!req.user) {
            return _res.status(401).json({ error: "Unauthorized" });
        }
        return next();
    },
    requireRole: (...allowedRoles) => (req, res, next) => {
        const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
        const normalizedAllowed = allowedRoles.map((r) => r.toLowerCase());
        if (!roles.some((r) => normalizedAllowed.includes(String(r).toLowerCase()))) {
            return res.status(403).json({ error: "Forbidden", code: "ROLE_REQUIRED" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
const ai_gateway_service_1 = require("../ai-gateway.service");
const ai_business_advisor_service_1 = require("../ai-business-advisor.service");
const ai_routes_1 = require("../../routes/ai.routes");
async function invokeApp(app, method, path, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: {
                    ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
                    ...headers,
                },
            }, (res) => {
                const chunks = [];
                res.on("data", (chunk) => chunks.push(chunk));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => {
                        resolve({ status: res.statusCode || 500, json, text });
                    });
                });
            });
            req.on("error", (err) => {
                server.close(() => reject(err));
            });
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.describe)("Phase 1.5 — Unified Tenant AI Gateway", () => {
    const originalEnv = { ...process.env };
    (0, vitest_1.beforeEach)(() => {
        process.env = { ...originalEnv };
        process.env.NODE_ENV = "test";
        process.env.SETTINGS_ENCRYPTION_KEY = "unit-test-ai-gateway-vault-key-with-strong-entropy-64chars!!";
        delete process.env.OPENAI_API_KEY;
        delete process.env.GEMINI_API_KEY;
        delete process.env.ANTHROPIC_API_KEY;
        settingStore.clear();
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.afterEach)(() => {
        process.env = { ...originalEnv };
    });
    // ═══════════════════════════════════════════════════════════════════
    // 1. CREDENTIAL VAULT INTEGRATION & MASKED CONFIG READS
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("CredentialVaultService encryption & masked config reads", () => {
        (0, vitest_1.it)("encrypts API keys via CredentialVaultService and never leaks raw keys on save or read", async () => {
            const rawSecret = "sk-proj-VerySecretOpenAiKey9876543210ABCD";
            const saved = await ai_gateway_service_1.TenantAiGatewayService.saveConfig("tenant-alpha", {
                provider: "openai",
                defaultTextModel: "gpt-4o",
                defaultImageModel: "dall-e-3",
                apiKey: rawSecret,
                isActive: true,
                piiRedactionEnabled: true,
                monthlyTokenLimit: 250_000,
                retentionDays: 180,
            });
            (0, vitest_1.expect)(saved.hasApiKey).toBe(true);
            (0, vitest_1.expect)(saved.apiKeyMasked).toBe("sk-proj-****...ABCD");
            (0, vitest_1.expect)(JSON.stringify(saved)).not.toContain(rawSecret);
            (0, vitest_1.expect)(JSON.stringify(saved)).not.toContain("v1:");
            // Verify persisted DB record uses versioned AES-256-GCM vault envelope and stores zero plaintext
            const rawSetting = settingStore.get(settingKey("TENANT", "tenant-alpha", "ai_gateway_config"));
            (0, vitest_1.expect)(rawSetting).toBeDefined();
            (0, vitest_1.expect)(rawSetting.isSecret).toBe(true);
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(rawSetting.valueJson.apiKeyVaultEnvelope)).toBe(true);
            (0, vitest_1.expect)(JSON.stringify(rawSetting.valueJson)).not.toContain(rawSecret);
            // Verify GET config also never leaks raw secret or ciphertext
            const loaded = await ai_gateway_service_1.TenantAiGatewayService.getConfig("tenant-alpha");
            (0, vitest_1.expect)(loaded.hasApiKey).toBe(true);
            (0, vitest_1.expect)(loaded.apiKeyMasked).toBe("sk-proj-****...ABCD");
            (0, vitest_1.expect)(loaded.retentionDays).toBe(180);
            (0, vitest_1.expect)(JSON.stringify(loaded)).not.toContain(rawSecret);
            (0, vitest_1.expect)(JSON.stringify(loaded)).not.toContain("v1:");
            // Verify internal runtime decryption succeeds for owning tenant
            const runtime = await ai_gateway_service_1.TenantAiGatewayService.resolveRuntimeCredentials("tenant-alpha");
            (0, vitest_1.expect)(runtime).not.toBeNull();
            (0, vitest_1.expect)(runtime?.apiKey).toBe(rawSecret);
            (0, vitest_1.expect)(runtime?.source).toBe("gateway_vault");
            // Verify cross-tenant AAD replay fails closed if ciphertext is copied to another tenant
            settingStore.set(settingKey("TENANT", "tenant-beta", "ai_gateway_config"), {
                ...rawSetting,
                scopeId: "tenant-beta",
            });
            const stolenRuntime = await ai_gateway_service_1.TenantAiGatewayService.resolveRuntimeCredentials("tenant-beta");
            (0, vitest_1.expect)(stolenRuntime).toBeNull();
        });
        (0, vitest_1.it)("preserves existing encrypted key when saving non-secret fields or masked placeholders and clamps retentionDays", async () => {
            const rawSecret = "sk-ant-api03-AnthropicSecretKey1234567890XYZ9";
            await ai_gateway_service_1.TenantAiGatewayService.saveConfig("tenant-alpha", {
                provider: "anthropic",
                defaultTextModel: "claude-3-5-sonnet-20241022",
                apiKey: rawSecret,
                isActive: true,
                retentionDays: 99999,
            });
            const updated = await ai_gateway_service_1.TenantAiGatewayService.saveConfig("tenant-alpha", {
                apiKey: "sk-ant-api03-****...XYZ9",
                monthlyTokenLimit: 750_000,
                retentionDays: 0,
            });
            (0, vitest_1.expect)(updated.hasApiKey).toBe(true);
            (0, vitest_1.expect)(updated.monthlyTokenLimit).toBe(750_000);
            (0, vitest_1.expect)(updated.retentionDays).toBe(1);
            const runtime = await ai_gateway_service_1.TenantAiGatewayService.resolveRuntimeCredentials("tenant-alpha");
            (0, vitest_1.expect)(runtime?.apiKey).toBe(rawSecret);
            const cleared = await ai_gateway_service_1.TenantAiGatewayService.saveConfig("tenant-alpha", {
                clearApiKey: true,
            });
            (0, vitest_1.expect)(cleared.hasApiKey).toBe(false);
            (0, vitest_1.expect)(cleared.apiKeyMasked).toBe("");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 2. DETERMINISTIC PII REDACTION MIDDLEWARE
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("redactPii deterministic scrubbing", () => {
        (0, vitest_1.it)("redacts emails, phone numbers, PAN/Aadhaar/SSN IDs, and bank/card digits deterministically", () => {
            const input = [
                "Employee Priya Sharma (priya.sharma@acme-corp.in)",
                "Phone: +91 98765 43210, US desk (415) 555-0199, Alt 9876543210",
                "PAN ABCDE1234F, SSN 123-45-6789, Aadhaar 2345 6789 0123",
                "Card 4111-1111-1111-1111, Account No: 00123456789012",
                "Date: 2026-12-08, Ref UUID: 550e8400-e29b-41d4-a716-446655440000",
            ].join(" | ");
            const first = ai_gateway_service_1.TenantAiGatewayService.redactPii(input);
            const second = ai_gateway_service_1.TenantAiGatewayService.redactPii(input);
            // Deterministic
            (0, vitest_1.expect)(first).toBe(second);
            // All PII classes scrubbed
            (0, vitest_1.expect)(first).toContain("[REDACTED_EMAIL]");
            (0, vitest_1.expect)(first).toContain("[REDACTED_PHONE]");
            (0, vitest_1.expect)(first).toContain("[REDACTED_ID]");
            (0, vitest_1.expect)(first).toContain("[REDACTED_ACCOUNT]");
            (0, vitest_1.expect)(first).not.toContain("priya.sharma@acme-corp.in");
            (0, vitest_1.expect)(first).not.toContain("98765 43210");
            (0, vitest_1.expect)(first).not.toContain("555-0199");
            (0, vitest_1.expect)(first).not.toContain("9876543210");
            (0, vitest_1.expect)(first).not.toContain("ABCDE1234F");
            (0, vitest_1.expect)(first).not.toContain("123-45-6789");
            (0, vitest_1.expect)(first).not.toContain("2345 6789 0123");
            (0, vitest_1.expect)(first).not.toContain("4111-1111-1111-1111");
            (0, vitest_1.expect)(first).not.toContain("00123456789012");
            // Non-PII operational metadata preserved
            (0, vitest_1.expect)(first).toContain("2026-12-08");
            (0, vitest_1.expect)(first).toContain("550e8400-e29b-41d4-a716-446655440000");
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 3. MONTHLY TOKEN BUDGET ENFORCEMENT (HTTP 429) & PER-CAPABILITY TRACKING
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("checkAndRecordUsage & monthlyTokenLimit enforcement", () => {
        (0, vitest_1.it)("tracks per-capability totals and fails closed with HTTP 429 when monthlyTokenLimit is exceeded", async () => {
            await ai_gateway_service_1.TenantAiGatewayService.saveConfig("tenant-alpha", {
                provider: "openai",
                isActive: true,
                monthlyTokenLimit: 1000,
            });
            const u1 = await ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "advisor", 200, 150);
            (0, vitest_1.expect)(u1.totalTokensUsed).toBe(350);
            (0, vitest_1.expect)(u1.byCapability.advisor).toEqual({ requests: 1, tokensIn: 200, tokensOut: 150, totalTokens: 350 });
            const u2 = await ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "assistant", 250, 200);
            (0, vitest_1.expect)(u2.totalTokensUsed).toBe(800);
            (0, vitest_1.expect)(u2.byCapability.assistant.totalTokens).toBe(450);
            (0, vitest_1.expect)(u2.remainingTokens).toBe(200);
            // Exceeding remaining 200 tokens must throw AiGatewayError(429)
            await (0, vitest_1.expect)(ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "document", 150, 100)).rejects.toSatisfy((err) => {
                return (err instanceof ai_gateway_service_1.AiGatewayError &&
                    err.statusCode === 429 &&
                    err.code === "AI_TOKEN_BUDGET_EXCEEDED");
            });
            // Rejected request must NOT mutate recorded totals
            const usageAfter = await ai_gateway_service_1.TenantAiGatewayService.getUsage("tenant-alpha");
            (0, vitest_1.expect)(usageAfter.totalTokensUsed).toBe(800);
            (0, vitest_1.expect)(usageAfter.byCapability.document.requests).toBe(0);
        });
        (0, vitest_1.it)("blocks disabled AI capabilities with HTTP 403", async () => {
            await ai_gateway_service_1.TenantAiGatewayService.saveConfig("tenant-alpha", {
                provider: "openai",
                isActive: true,
                enabledCapabilities: { image: false },
            });
            await (0, vitest_1.expect)(ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "image", 50, 50)).rejects.toSatisfy((err) => {
                return (err instanceof ai_gateway_service_1.AiGatewayError &&
                    err.statusCode === 403 &&
                    err.code === "AI_CAPABILITY_DISABLED");
            });
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 4. AI IMAGE GENERATION WITH PII REDACTION & BUDGET TRACKING
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("generateImage", () => {
        (0, vitest_1.it)("redacts PII before calling OpenAI Images API and tracks image capability usage", async () => {
            const apiKey = "sk-proj-ImageStudioTestKey1234567890EFGH";
            await ai_gateway_service_1.TenantAiGatewayService.saveConfig("tenant-alpha", {
                provider: "openai",
                defaultImageModel: "dall-e-3",
                apiKey,
                isActive: true,
                piiRedactionEnabled: true,
                monthlyTokenLimit: 10_000,
            });
            let capturedBody = null;
            let capturedAuth = "";
            const mockFetch = vitest_1.vi.fn(async (_url, init) => {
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
                };
            });
            const result = await ai_gateway_service_1.TenantAiGatewayService.generateImage("tenant-alpha", {
                prompt: "Team award poster for john.doe@acme.com call +1 555-234-5678",
                size: "1024x1024",
                style: "vivid",
                fetchImpl: mockFetch,
            });
            (0, vitest_1.expect)(result.success).toBe(true);
            (0, vitest_1.expect)(result.provider).toBe("openai");
            (0, vitest_1.expect)(result.model).toBe("dall-e-3");
            (0, vitest_1.expect)(result.promptRedacted).toBe(true);
            (0, vitest_1.expect)(result.imageUrl).toBe("https://cdn.example.com/generated-banner.png");
            (0, vitest_1.expect)(capturedAuth).toBe(`Bearer ${apiKey}`);
            (0, vitest_1.expect)(capturedBody.prompt).toContain("[REDACTED_EMAIL]");
            (0, vitest_1.expect)(capturedBody.prompt).toContain("[REDACTED_PHONE]");
            (0, vitest_1.expect)(capturedBody.prompt).not.toContain("john.doe@acme.com");
            (0, vitest_1.expect)(capturedBody.prompt).not.toContain("555-234-5678");
            const usage = await ai_gateway_service_1.TenantAiGatewayService.getUsage("tenant-alpha");
            (0, vitest_1.expect)(usage.byCapability.image.requests).toBe(1);
            (0, vitest_1.expect)(usage.byCapability.image.totalTokens).toBeGreaterThan(1000);
        });
        (0, vitest_1.it)("returns structured 422 error when no provider API key is configured", async () => {
            await (0, vitest_1.expect)(ai_gateway_service_1.TenantAiGatewayService.generateImage("tenant-alpha", {
                prompt: "Modern office welcome banner",
            })).rejects.toSatisfy((err) => {
                return (err instanceof ai_gateway_service_1.AiGatewayError &&
                    err.statusCode === 422 &&
                    err.code === "AI_PROVIDER_NOT_CONFIGURED");
            });
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 5. MANAGED SCHEDULER REGISTRATION FOR AI BUSINESS ADVISOR
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("AI Business Advisor ManagedScheduler registration", () => {
        (0, vitest_1.it)("registers ai.business_advisor.daily with daily UTC schedule and tenant scope", async () => {
            const store = new managed_scheduler_service_1.InMemoryScheduledJobRunStore();
            const scheduler = new managed_scheduler_service_1.ManagedScheduler({
                store,
                logger: { log: () => { }, warn: () => { }, error: () => { } },
            });
            (0, ai_business_advisor_service_1.registerDailyAdvisorSchedule)(scheduler);
            (0, vitest_1.expect)(scheduler.hasJob(ai_business_advisor_service_1.AI_ADVISOR_DAILY_JOB_KEY)).toBe(true);
            const def = scheduler.getJobDefinition(ai_business_advisor_service_1.AI_ADVISOR_DAILY_JOB_KEY);
            (0, vitest_1.expect)(def?.category).toBe("ai");
            (0, vitest_1.expect)(def?.dailyUtcHour).toBe(6);
            (0, vitest_1.expect)(def?.tenantScoped).toBe(true);
            const runResult = await scheduler.triggerJob(ai_business_advisor_service_1.AI_ADVISOR_DAILY_JOB_KEY, {
                triggerType: "manual",
            });
            (0, vitest_1.expect)(runResult.skipped).toBe(false);
            (0, vitest_1.expect)(runResult.run?.status).toBe("succeeded");
            (0, vitest_1.expect)(runResult.run?.summaryJson).toMatchObject({
                tenantsEvaluated: 0,
                succeeded: 0,
                failed: 0,
            });
        });
    });
    // ═══════════════════════════════════════════════════════════════════
    // 6. EXPRESS ROUTE SECURITY & HTTP 429 ENFORCEMENT
    // ═══════════════════════════════════════════════════════════════════
    (0, vitest_1.describe)("AI Gateway HTTP Routes (/api/ai/gateway/* & /api/ai/image/generate)", () => {
        function buildTestApp(user) {
            const app = (0, express_1.default)();
            app.use(express_1.default.json());
            app.use((req, _res, next) => {
                req.user = user;
                req.tenantId = user.tenantId;
                next();
            });
            app.use("/api/ai", ai_routes_1.aiRouter);
            return app;
        }
        (0, vitest_1.it)("enforces tenant-admin authorization on PUT /gateway/config and masks API keys on every response", async () => {
            const employeeApp = buildTestApp({
                userId: "emp-1",
                tenantId: "tenant-alpha",
                roles: ["employee"],
            });
            const forbidden = await invokeApp(employeeApp, "PUT", "/api/ai/gateway/config", {
                provider: "openai",
                apiKey: "sk-proj-ShouldBeRejected12345678",
            });
            (0, vitest_1.expect)(forbidden.status).toBe(403);
            (0, vitest_1.expect)(forbidden.json?.code).toBe("TENANT_ADMIN_REQUIRED");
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
            (0, vitest_1.expect)(putRes.status).toBe(200);
            (0, vitest_1.expect)(putRes.json?.data?.hasApiKey).toBe(true);
            (0, vitest_1.expect)(putRes.json?.data?.apiKeyMasked).toBe("sk-proj-****...1234");
            (0, vitest_1.expect)(putRes.text).not.toContain(rawKey);
            const getRes = await invokeApp(adminApp, "GET", "/api/ai/gateway/config");
            (0, vitest_1.expect)(getRes.status).toBe(200);
            (0, vitest_1.expect)(getRes.json?.data?.apiKeyMasked).toBe("sk-proj-****...1234");
            (0, vitest_1.expect)(getRes.text).not.toContain(rawKey);
            const testRes = await invokeApp(adminApp, "POST", "/api/ai/gateway/test", {});
            (0, vitest_1.expect)(testRes.status).toBe(200);
            (0, vitest_1.expect)(testRes.json?.success).toBe(true);
            (0, vitest_1.expect)(testRes.text).not.toContain(rawKey);
            // Exhaust monthly budget (limit is 1000) and verify POST /image/generate returns HTTP 429
            await ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage("tenant-alpha", "assistant", 600, 400);
            const usageRes = await invokeApp(adminApp, "GET", "/api/ai/gateway/usage");
            (0, vitest_1.expect)(usageRes.status).toBe(200);
            (0, vitest_1.expect)(usageRes.json?.data?.budgetExceeded).toBe(true);
            const imgRes = await invokeApp(adminApp, "POST", "/api/ai/image/generate", {
                prompt: "Enterprise onboarding illustration",
            });
            (0, vitest_1.expect)(imgRes.status).toBe(429);
            (0, vitest_1.expect)(imgRes.json?.code).toBe("AI_TOKEN_BUDGET_EXCEEDED");
        });
    });
});
