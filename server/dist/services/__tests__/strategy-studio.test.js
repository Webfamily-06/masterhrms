"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const settingStore = vitest_1.vi.hoisted(() => new Map());
const mockEmployeeData = vitest_1.vi.hoisted(() => ({ rows: [] }));
const mockDepartmentData = vitest_1.vi.hoisted(() => ({ rows: [] }));
const mockOkrData = vitest_1.vi.hoisted(() => ({ rows: [] }));
const mockSaleData = vitest_1.vi.hoisted(() => ({ rows: [] }));
const mockPayrollRunData = vitest_1.vi.hoisted(() => ({ rows: [] }));
const mockPayslipData = vitest_1.vi.hoisted(() => ({ rows: [] }));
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
}));
const mockPrisma = vitest_1.vi.hoisted(() => ({
    setting: mockSettingDelegate,
    cmsPage: {
        findUnique: vitest_1.vi.fn(async () => null),
    },
    auditLog: {
        create: vitest_1.vi.fn(async (args) => ({ id: "audit_1", ...args.data })),
    },
    outboxEvent: {
        create: vitest_1.vi.fn(async (args) => ({ id: "outbox_1", ...args.data })),
    },
    employee: {
        findMany: vitest_1.vi.fn(async (args) => {
            const tenantId = args?.where?.tenantId;
            const select = args?.select;
            return mockEmployeeData.rows
                .filter((r) => !tenantId || r.tenantId === tenantId)
                .map((r) => {
                if (!select)
                    return r;
                const projected = {};
                for (const key of Object.keys(select)) {
                    if (select[key])
                        projected[key] = r[key];
                }
                return projected;
            });
        }),
    },
    department: {
        findMany: vitest_1.vi.fn(async (args) => {
            const tenantId = args?.where?.tenantId;
            return mockDepartmentData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
        }),
    },
    okrObjective: {
        findMany: vitest_1.vi.fn(async (args) => {
            const tenantId = args?.where?.tenantId;
            return mockOkrData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
        }),
    },
    sale: {
        findMany: vitest_1.vi.fn(async (args) => {
            const tenantId = args?.where?.tenantId;
            return mockSaleData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
        }),
    },
    payrollRun: {
        findMany: vitest_1.vi.fn(async (args) => {
            const tenantId = args?.where?.tenantId;
            return mockPayrollRunData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
        }),
    },
    payslip: {
        findMany: vitest_1.vi.fn(async (args) => {
            const tenantId = args?.where?.tenantId;
            return mockPayslipData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
        }),
    },
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
}));
const mockEntitlement = vitest_1.vi.hoisted(() => ({ entitled: true, status: "active" }));
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    checkTenantEntitlement: vitest_1.vi.fn(async (_tenantId, key) => ({
        entitled: mockEntitlement.entitled,
        type: "addon",
        key,
        source: "addon",
        status: mockEntitlement.status,
    })),
}));
vitest_1.vi.mock("../../middleware/auth", () => ({
    requireAuth: (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        return next();
    },
}));
vitest_1.vi.mock("../../middleware/tenant-context.middleware", () => ({
    resolveTenantContext: (_req, _res, next) => next(),
}));
const strategy_studio_service_1 = require("../strategy-studio.service");
const ai_gateway_service_1 = require("../ai-gateway.service");
const strategy_studio_routes_1 = require("../../routes/strategy-studio.routes");
async function invokeApp(app, method, path, body) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, "127.0.0.1", () => {
            const addr = server.address();
            if (!addr || typeof addr === "string") {
                server.close();
                reject(new Error("Failed to bind ephemeral test port"));
                return;
            }
            const payload = body !== undefined ? JSON.stringify(body) : undefined;
            const req = http_1.default.request({
                hostname: "127.0.0.1",
                port: addr.port,
                path,
                method,
                headers: payload
                    ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
                    : {},
            }, (res) => {
                const chunks = [];
                res.on("data", (c) => chunks.push(c));
                res.on("end", () => {
                    const text = Buffer.concat(chunks).toString("utf8");
                    let json = null;
                    try {
                        json = JSON.parse(text);
                    }
                    catch {
                        json = null;
                    }
                    server.close(() => resolve({ status: res.statusCode || 500, json }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload)
                req.write(payload);
            req.end();
        });
    });
}
(0, vitest_1.describe)("StrategyStudioService (Plan 2.5 Unified Executive Strategy Studio)", () => {
    const originalEnv = { ...process.env };
    (0, vitest_1.beforeEach)(() => {
        settingStore.clear();
        mockEmployeeData.rows = [];
        mockDepartmentData.rows = [];
        mockOkrData.rows = [];
        mockSaleData.rows = [];
        mockPayrollRunData.rows = [];
        mockPayslipData.rows = [];
        mockEntitlement.entitled = true;
        mockEntitlement.status = "active";
        delete process.env.OPENAI_API_KEY;
        delete process.env.GEMINI_API_KEY;
        delete process.env.ANTHROPIC_API_KEY;
        strategy_studio_service_1.StrategyStudioService.resetStore();
        vitest_1.vi.clearAllMocks();
    });
    (0, vitest_1.afterEach)(() => {
        process.env = { ...originalEnv };
        vitest_1.vi.restoreAllMocks();
    });
    (0, vitest_1.it)("exposes all 8 consolidated framework schemas with complete categories and resolves aliases", () => {
        const frameworks = strategy_studio_service_1.StrategyStudioService.getAllFrameworks();
        (0, vitest_1.expect)(frameworks).toHaveLength(8);
        const expectedCounts = {
            swot: 4,
            pestel: 6,
            "porter-five-forces": 5,
            "mckinsey-7s": 7,
            "business-model-canvas": 9,
            "business-plan": 6,
            "marketing-plan": 5,
            "planning-roadmap": 5,
        };
        for (const [fwKey, count] of Object.entries(expectedCounts)) {
            const tpl = strategy_studio_service_1.StrategyStudioService.getTemplate(fwKey);
            (0, vitest_1.expect)(tpl.matrixType).toBe(fwKey);
            (0, vitest_1.expect)(tpl.categories).toHaveLength(count);
            for (const cat of tpl.categories) {
                (0, vitest_1.expect)(cat.key.length).toBeGreaterThan(0);
                (0, vitest_1.expect)(cat.label.length).toBeGreaterThan(0);
            }
        }
        // Verify aliases consolidate WorkDo's 9 fragmented SKUs cleanly
        const pestTpl = strategy_studio_service_1.StrategyStudioService.getTemplate("pest");
        (0, vitest_1.expect)(pestTpl.matrixType).toBe("pestel");
        (0, vitest_1.expect)(pestTpl.categories.map((c) => c.key)).toEqual([
            "political",
            "economic",
            "social",
            "technological",
            "environmental",
            "legal",
        ]);
        const bmcTpl = strategy_studio_service_1.StrategyStudioService.getTemplate("bmc");
        (0, vitest_1.expect)(bmcTpl.matrixType).toBe("business-model-canvas");
        (0, vitest_1.expect)(bmcTpl.categories).toHaveLength(9);
        const porterAlias = strategy_studio_service_1.StrategyStudioService.getTemplate("porters-five-forces");
        (0, vitest_1.expect)(porterAlias.matrixType).toBe("porter-five-forces");
        (0, vitest_1.expect)(porterAlias.categories).toHaveLength(5);
        const planningAlias = strategy_studio_service_1.StrategyStudioService.getTemplate("planning");
        (0, vitest_1.expect)(planningAlias.matrixType).toBe("planning-roadmap");
        (0, vitest_1.expect)(planningAlias.categories.map((c) => c.key)).toEqual([
            "challenges",
            "strategic_initiatives",
            "owners",
            "target_quarters",
            "status",
        ]);
        (0, vitest_1.expect)(() => strategy_studio_service_1.StrategyStudioService.getTemplate("nonexistent-framework")).toThrow(strategy_studio_service_1.StrategyStudioError);
    });
    (0, vitest_1.it)("persists documents durably in tenant-scoped Prisma Setting rows and survives store reloads", async () => {
        const tenantId = "tenant-durable-1";
        const created = await strategy_studio_service_1.StrategyStudioService.createDocument(tenantId, {
            matrixType: "pest",
            title: "FY26 Macro Risk Assessment",
            description: "Created via pest alias",
        }, "user-exec-1");
        (0, vitest_1.expect)(created.matrixType).toBe("pestel");
        (0, vitest_1.expect)(created.version).toBe(1);
        const afterAdd = await strategy_studio_service_1.StrategyStudioService.addItem(tenantId, created.id, "legal", { text: "DPDP data residency audit required in Q3", impactScore: 5 }, "user-exec-1");
        (0, vitest_1.expect)(afterAdd.version).toBe(2);
        const addedItemId = afterAdd.sections.legal[0].id;
        // Verify exact Prisma setting storage shape
        const storedRow = settingStore.get(settingKey("TENANT", tenantId, strategy_studio_service_1.STRATEGY_SETTING_KEY));
        (0, vitest_1.expect)(storedRow).toBeDefined();
        (0, vitest_1.expect)(storedRow.group).toBe(strategy_studio_service_1.STRATEGY_SETTING_GROUP);
        (0, vitest_1.expect)(storedRow.key).toBe(strategy_studio_service_1.STRATEGY_SETTING_KEY);
        (0, vitest_1.expect)(storedRow.scopeId).toBe(tenantId);
        // Simulate process reload by resetting store instance (zero in-memory cache retained)
        strategy_studio_service_1.StrategyStudioService.resetStore();
        const reloadedDocs = await strategy_studio_service_1.StrategyStudioService.listDocuments(tenantId);
        (0, vitest_1.expect)(reloadedDocs).toHaveLength(1);
        (0, vitest_1.expect)(reloadedDocs[0].id).toBe(created.id);
        (0, vitest_1.expect)(reloadedDocs[0].sections.legal).toHaveLength(1);
        (0, vitest_1.expect)(reloadedDocs[0].sections.legal[0].text).toBe("DPDP data residency audit required in Q3");
        // Update and delete item, then delete document
        const afterUpdate = await strategy_studio_service_1.StrategyStudioService.updateItem(tenantId, created.id, addedItemId, { text: "DPDP & GDPR data residency audit complete", impactScore: 4 }, "user-exec-1");
        (0, vitest_1.expect)(afterUpdate.sections.legal[0].text).toBe("DPDP & GDPR data residency audit complete");
        (0, vitest_1.expect)(afterUpdate.sections.legal[0].impactScore).toBe(4);
        const afterDeleteItem = await strategy_studio_service_1.StrategyStudioService.deleteItem(tenantId, created.id, addedItemId, "user-exec-1");
        (0, vitest_1.expect)(afterDeleteItem.sections.legal).toHaveLength(0);
        const delDoc = await strategy_studio_service_1.StrategyStudioService.deleteDocument(tenantId, created.id, "user-exec-1");
        (0, vitest_1.expect)(delDoc).toEqual({ deleted: true, id: created.id });
        (0, vitest_1.expect)(await strategy_studio_service_1.StrategyStudioService.listDocuments(tenantId)).toHaveLength(0);
    });
    (0, vitest_1.it)("supports injectable store and enforces strict multi-tenant isolation", async () => {
        const sharedBacking = new Map();
        strategy_studio_service_1.StrategyStudioService.setStore(new strategy_studio_service_1.InMemoryStrategyDocumentStore(sharedBacking));
        const docA = await strategy_studio_service_1.StrategyStudioService.createDocument("tenant-alpha", {
            matrixType: "porter-five-forces",
            title: "Alpha Industry Moat",
        });
        // Reload with a fresh InMemoryStrategyDocumentStore pointing at the same serialized backing
        strategy_studio_service_1.StrategyStudioService.setStore(new strategy_studio_service_1.InMemoryStrategyDocumentStore(sharedBacking));
        (0, vitest_1.expect)(await strategy_studio_service_1.StrategyStudioService.listDocuments("tenant-alpha")).toHaveLength(1);
        (0, vitest_1.expect)(await strategy_studio_service_1.StrategyStudioService.listDocuments("tenant-beta")).toHaveLength(0);
        (0, vitest_1.expect)(await strategy_studio_service_1.StrategyStudioService.getDocument("tenant-beta", docA.id)).toBeNull();
        await (0, vitest_1.expect)(strategy_studio_service_1.StrategyStudioService.addItem("tenant-beta", docA.id, "competitive_rivalry", { text: "Unauthorized cross-tenant write" })).rejects.toThrow(strategy_studio_service_1.StrategyStudioError);
        await (0, vitest_1.expect)(strategy_studio_service_1.StrategyStudioService.deleteDocument("tenant-beta", docA.id)).rejects.toThrow(strategy_studio_service_1.StrategyStudioError);
        await (0, vitest_1.expect)(strategy_studio_service_1.StrategyStudioService.exportDocument("tenant-beta", docA.id)).rejects.toThrow(strategy_studio_service_1.StrategyStudioError);
    });
    (0, vitest_1.it)("aggregates live Master HRMS telemetry without leaking any personal employee PII", async () => {
        const tenantId = "tenant-telemetry";
        mockDepartmentData.rows = [
            { id: "dept-eng", tenantId, name: "Engineering", status: "active" },
            { id: "dept-sales", tenantId, name: "Sales", status: "active" },
        ];
        mockEmployeeData.rows = [
            {
                id: "emp-1",
                tenantId,
                status: "active",
                departmentId: "dept-eng",
                firstName: "Alice",
                lastName: "Sensitive",
                email: "alice.sensitive@company.com",
                phone: "+91-9876543210",
                pan: "ABCDE1234F",
            },
            {
                id: "emp-2",
                tenantId,
                status: "active",
                departmentId: "dept-eng",
                firstName: "Bob",
                email: "bob@company.com",
            },
            {
                id: "emp-3",
                tenantId,
                status: "active",
                departmentId: "dept-sales",
                firstName: "Carol",
                email: "carol@company.com",
            },
            {
                id: "emp-4",
                tenantId,
                status: "terminated",
                departmentId: "dept-sales",
                firstName: "Dave",
                email: "dave@company.com",
            },
        ];
        mockOkrData.rows = [
            { id: "okr-1", tenantId, status: "in_progress", progress: 60 },
            { id: "okr-2", tenantId, status: "in_progress", progress: 80 },
            { id: "okr-3", tenantId, status: "completed", progress: 100 },
        ];
        mockSaleData.rows = [
            { id: "s-1", tenantId, total: 120000 },
            { id: "s-2", tenantId, total: 80000 },
        ];
        mockPayrollRunData.rows = [{ id: "pr-1", tenantId, totalAmount: 90000, totalNet: 78000 }];
        const snapshot = await strategy_studio_service_1.StrategyStudioService.getLiveHrmsTelemetrySnapshot(tenantId);
        (0, vitest_1.expect)(snapshot.sanitized).toBe(true);
        (0, vitest_1.expect)(snapshot.workforce.activeHeadcount).toBe(3);
        (0, vitest_1.expect)(snapshot.workforce.totalHeadcount).toBe(4);
        (0, vitest_1.expect)(snapshot.workforce.departmentCount).toBe(2);
        (0, vitest_1.expect)(snapshot.workforce.departments[0]).toMatchObject({
            departmentName: "Engineering",
            activeCount: 2,
        });
        (0, vitest_1.expect)(snapshot.okrs.activeObjectives).toBe(2);
        (0, vitest_1.expect)(snapshot.okrs.completedObjectives).toBe(1);
        (0, vitest_1.expect)(snapshot.okrs.averageProgressPct).toBe(80);
        (0, vitest_1.expect)(snapshot.financials.monthlyRevenue).toBe(200000);
        (0, vitest_1.expect)(snapshot.financials.monthlyPayroll).toBe(90000);
        (0, vitest_1.expect)(snapshot.financials.netMarginAfterPayroll).toBe(110000);
        (0, vitest_1.expect)(snapshot.financials.marginPct).toBe(55);
        (0, vitest_1.expect)(snapshot.financials.payrollToRevenuePct).toBe(45);
        // Strictly verify ZERO personal employee PII leaked in select or response
        const serialized = JSON.stringify(snapshot);
        (0, vitest_1.expect)(serialized).not.toContain("alice.sensitive@company.com");
        (0, vitest_1.expect)(serialized).not.toContain("+91-9876543210");
        (0, vitest_1.expect)(serialized).not.toContain("ABCDE1234F");
        (0, vitest_1.expect)(serialized).not.toContain("Alice");
        (0, vitest_1.expect)(mockPrisma.employee.findMany).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
            where: { tenantId },
            select: { status: true, departmentId: true },
        }));
    });
    (0, vitest_1.it)("redacts PII and gracefully falls back to structured telemetry-backed drafts when no LLM key is configured", async () => {
        const tenantId = "tenant-ai-fallback";
        mockDepartmentData.rows = [{ id: "d1", tenantId, name: "Product", status: "active" }];
        mockEmployeeData.rows = [{ id: "e1", tenantId, status: "active", departmentId: "d1" }];
        const doc = await strategy_studio_service_1.StrategyStudioService.createDocument(tenantId, {
            matrixType: "business-plan",
            title: "FY26 Expansion Plan",
        });
        const redactSpy = vitest_1.vi.spyOn(ai_gateway_service_1.TenantAiGatewayService, "redactPii");
        const usageSpy = vitest_1.vi.spyOn(ai_gateway_service_1.TenantAiGatewayService, "checkAndRecordUsage");
        const result = await strategy_studio_service_1.StrategyStudioService.generateAiDraftItems(tenantId, doc.id, {
            promptContext: "Coordinate with CFO jane.doe@enterprise.io at +1-415-555-0199 regarding PAN ABCDE1234F expansion.",
            actorId: "user-1",
        });
        (0, vitest_1.expect)(redactSpy).toHaveBeenCalled();
        (0, vitest_1.expect)(usageSpy).toHaveBeenCalledWith(tenantId, "advisor", 0, 0);
        (0, vitest_1.expect)(result.source).toBe("template_fallback");
        (0, vitest_1.expect)(result.piiRedacted).toBe(true);
        (0, vitest_1.expect)(result.appended).toBe(true);
        (0, vitest_1.expect)(result.generatedItems).toHaveLength(6); // All 6 business-plan sections
        const persistedText = JSON.stringify(result.document);
        (0, vitest_1.expect)(persistedText).not.toContain("jane.doe@enterprise.io");
        (0, vitest_1.expect)(persistedText).not.toContain("+1-415-555-0199");
        (0, vitest_1.expect)(persistedText).not.toContain("ABCDE1234F");
        (0, vitest_1.expect)(persistedText).toContain("[REDACTED_EMAIL]");
    });
    (0, vitest_1.it)("calls configured AI Gateway provider with redacted prompt and records token usage", async () => {
        const tenantId = "tenant-ai-live";
        await ai_gateway_service_1.TenantAiGatewayService.saveConfig(tenantId, {
            provider: "openai",
            defaultTextModel: "gpt-4o-mini",
            apiKey: "sk-live-strategy-test-key-1234567890",
            isActive: true,
            monthlyTokenLimit: 100_000,
        });
        const doc = await strategy_studio_service_1.StrategyStudioService.createDocument(tenantId, {
            matrixType: "swot",
            title: "Q4 Competitive Position",
        });
        let capturedBody = "";
        const mockFetch = vitest_1.vi.fn(async (_url, init) => {
            capturedBody = String(init?.body || "");
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    choices: [
                        {
                            message: {
                                content: JSON.stringify([
                                    { category: "strengths", text: "Unified multi-tenant ERP+HRMS telemetry", impactScore: 5 },
                                    { category: "opportunities", text: "Consolidate 9 customer planning workflows", impactScore: 4 },
                                ]),
                            },
                        },
                    ],
                    usage: { prompt_tokens: 180, completion_tokens: 95 },
                }),
            };
        });
        const result = await strategy_studio_service_1.StrategyStudioService.generateAiDraftItems(tenantId, doc.id, {
            promptContext: "Internal sponsor contact: exec@corp.test phone +44 20 7946 0958",
            fetchImpl: mockFetch,
        });
        (0, vitest_1.expect)(mockFetch).toHaveBeenCalledTimes(1);
        (0, vitest_1.expect)(capturedBody).not.toContain("exec@corp.test");
        (0, vitest_1.expect)(capturedBody).not.toContain("+44 20 7946 0958");
        (0, vitest_1.expect)(capturedBody).toContain("[REDACTED_EMAIL]");
        (0, vitest_1.expect)(result.source).toBe("ai_gateway");
        (0, vitest_1.expect)(result.provider).toBe("openai");
        (0, vitest_1.expect)(result.model).toBe("gpt-4o-mini");
        (0, vitest_1.expect)(result.generatedItems).toHaveLength(2);
        const usage = await ai_gateway_service_1.TenantAiGatewayService.getUsage(tenantId);
        (0, vitest_1.expect)(usage.totalTokensUsed).toBe(275);
        (0, vitest_1.expect)(usage.byCapability.advisor.requests).toBe(1);
    });
    (0, vitest_1.it)("fails closed with HTTP 429 when tenant monthly AI token budget is exceeded", async () => {
        const tenantId = "tenant-budget-cap";
        await ai_gateway_service_1.TenantAiGatewayService.saveConfig(tenantId, {
            provider: "openai",
            monthlyTokenLimit: 1000,
            isActive: true,
        });
        await ai_gateway_service_1.TenantAiGatewayService.checkAndRecordUsage(tenantId, "advisor", 600, 400);
        const doc = await strategy_studio_service_1.StrategyStudioService.createDocument(tenantId, {
            matrixType: "marketing-plan",
            title: "Q1 Demand Plan",
        });
        await (0, vitest_1.expect)(strategy_studio_service_1.StrategyStudioService.generateAiDraftItems(tenantId, doc.id)).rejects.toSatisfy((err) => err instanceof ai_gateway_service_1.AiGatewayError &&
            err.statusCode === 429 &&
            err.code === "AI_TOKEN_BUDGET_EXCEEDED");
    });
    (0, vitest_1.it)("serves /frameworks, /telemetry-snapshot, CRUD, /ai-draft, and Markdown export over HTTP routes", async () => {
        const app = (0, express_1.default)();
        app.use(express_1.default.json());
        app.use((req, _res, next) => {
            req.user = { userId: "u-1", tenantId: "tenant-http-1", roles: ["tenant_admin"] };
            next();
        });
        app.use("/api/strategy-studio", strategy_studio_routes_1.strategyStudioRouter);
        const fwRes = await invokeApp(app, "GET", "/api/strategy-studio/frameworks");
        (0, vitest_1.expect)(fwRes.status).toBe(200);
        (0, vitest_1.expect)(fwRes.json.count).toBe(8);
        const telRes = await invokeApp(app, "GET", "/api/strategy-studio/telemetry-snapshot");
        (0, vitest_1.expect)(telRes.status).toBe(200);
        (0, vitest_1.expect)(telRes.json.telemetry.sanitized).toBe(true);
        const createRes = await invokeApp(app, "POST", "/api/strategy-studio/documents", {
            matrixType: "planning-roadmap",
            title: "2026 Enterprise Charter",
        });
        (0, vitest_1.expect)(createRes.status).toBe(201);
        const docId = createRes.json.document.id;
        const draftRes = await invokeApp(app, "POST", `/api/strategy-studio/documents/${docId}/ai-draft`, {
            promptContext: "Prioritize Q2 compliance milestones",
        });
        (0, vitest_1.expect)(draftRes.status).toBe(200);
        (0, vitest_1.expect)(draftRes.json.source).toBe("template_fallback");
        (0, vitest_1.expect)(draftRes.json.generatedItems.length).toBe(5);
        const firstItemId = draftRes.json.generatedItems[0].id;
        const exportRes = await invokeApp(app, "GET", `/api/strategy-studio/documents/${docId}/export?format=markdown`);
        (0, vitest_1.expect)(exportRes.status).toBe(200);
        (0, vitest_1.expect)(exportRes.json.exportFormat).toBe("MARKDOWN");
        (0, vitest_1.expect)(exportRes.json.markdown).toContain("# 2026 Enterprise Charter");
        const delItemRes = await invokeApp(app, "DELETE", `/api/strategy-studio/documents/${docId}/items/${firstItemId}`);
        (0, vitest_1.expect)(delItemRes.status).toBe(200);
        const delDocRes = await invokeApp(app, "DELETE", `/api/strategy-studio/documents/${docId}`);
        (0, vitest_1.expect)(delDocRes.status).toBe(200);
        (0, vitest_1.expect)(delDocRes.json.deleted).toBe(true);
    });
});
