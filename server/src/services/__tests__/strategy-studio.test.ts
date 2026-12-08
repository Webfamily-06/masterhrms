import http from "http";
import express from "express";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const settingStore = vi.hoisted(() => new Map<string, any>());
const mockEmployeeData = vi.hoisted(() => ({ rows: [] as any[] }));
const mockDepartmentData = vi.hoisted(() => ({ rows: [] as any[] }));
const mockOkrData = vi.hoisted(() => ({ rows: [] as any[] }));
const mockSaleData = vi.hoisted(() => ({ rows: [] as any[] }));
const mockPayrollRunData = vi.hoisted(() => ({ rows: [] as any[] }));
const mockPayslipData = vi.hoisted(() => ({ rows: [] as any[] }));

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
}));

const mockPrisma = vi.hoisted(() => ({
  setting: mockSettingDelegate,
  cmsPage: {
    findUnique: vi.fn(async () => null),
  },
  auditLog: {
    create: vi.fn(async (args: any) => ({ id: "audit_1", ...args.data })),
  },
  outboxEvent: {
    create: vi.fn(async (args: any) => ({ id: "outbox_1", ...args.data })),
  },
  employee: {
    findMany: vi.fn(async (args: any) => {
      const tenantId = args?.where?.tenantId;
      const select = args?.select;
      return mockEmployeeData.rows
        .filter((r) => !tenantId || r.tenantId === tenantId)
        .map((r) => {
          if (!select) return r;
          const projected: Record<string, any> = {};
          for (const key of Object.keys(select)) {
            if (select[key]) projected[key] = r[key];
          }
          return projected;
        });
    }),
  },
  department: {
    findMany: vi.fn(async (args: any) => {
      const tenantId = args?.where?.tenantId;
      return mockDepartmentData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
    }),
  },
  okrObjective: {
    findMany: vi.fn(async (args: any) => {
      const tenantId = args?.where?.tenantId;
      return mockOkrData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
    }),
  },
  sale: {
    findMany: vi.fn(async (args: any) => {
      const tenantId = args?.where?.tenantId;
      return mockSaleData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
    }),
  },
  payrollRun: {
    findMany: vi.fn(async (args: any) => {
      const tenantId = args?.where?.tenantId;
      return mockPayrollRunData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
    }),
  },
  payslip: {
    findMany: vi.fn(async (args: any) => {
      const tenantId = args?.where?.tenantId;
      return mockPayslipData.rows.filter((r) => !tenantId || r.tenantId === tenantId);
    }),
  },
}));

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
}));

const mockEntitlement = vi.hoisted(() => ({ entitled: true, status: "active" }));

vi.mock("../../middleware/entitlements", () => ({
  checkTenantEntitlement: vi.fn(async (_tenantId: string, key: string) => ({
    entitled: mockEntitlement.entitled,
    type: "addon",
    key,
    source: "addon",
    status: mockEntitlement.status,
  })),
}));

vi.mock("../../middleware/auth", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    return next();
  },
}));

vi.mock("../../middleware/tenant-context.middleware", () => ({
  resolveTenantContext: (_req: any, _res: any, next: any) => next(),
}));

import {
  InMemoryStrategyDocumentStore,
  STRATEGY_SETTING_GROUP,
  STRATEGY_SETTING_KEY,
  StrategyStudioError,
  StrategyStudioService,
} from "../strategy-studio.service";
import { AiGatewayError, TenantAiGatewayService } from "../ai-gateway.service";
import { strategyStudioRouter } from "../../routes/strategy-studio.routes";

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: Record<string, unknown>
): Promise<{ status: number; json: any }> {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        server.close();
        reject(new Error("Failed to bind ephemeral test port"));
        return;
      }
      const payload = body !== undefined ? JSON.stringify(body) : undefined;
      const req = http.request(
        {
          hostname: "127.0.0.1",
          port: addr.port,
          path,
          method,
          headers: payload
            ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }
            : {},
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
            server.close(() => resolve({ status: res.statusCode || 500, json }));
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload) req.write(payload);
      req.end();
    });
  });
}

describe("StrategyStudioService (Plan 2.5 Unified Executive Strategy Studio)", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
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
    StrategyStudioService.resetStore();
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("exposes all 8 consolidated framework schemas with complete categories and resolves aliases", () => {
    const frameworks = StrategyStudioService.getAllFrameworks();
    expect(frameworks).toHaveLength(8);

    const expectedCounts: Record<string, number> = {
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
      const tpl = StrategyStudioService.getTemplate(fwKey);
      expect(tpl.matrixType).toBe(fwKey);
      expect(tpl.categories).toHaveLength(count);
      for (const cat of tpl.categories) {
        expect(cat.key.length).toBeGreaterThan(0);
        expect(cat.label.length).toBeGreaterThan(0);
      }
    }

    // Verify aliases consolidate WorkDo's 9 fragmented SKUs cleanly
    const pestTpl = StrategyStudioService.getTemplate("pest");
    expect(pestTpl.matrixType).toBe("pestel");
    expect(pestTpl.categories.map((c) => c.key)).toEqual([
      "political",
      "economic",
      "social",
      "technological",
      "environmental",
      "legal",
    ]);

    const bmcTpl = StrategyStudioService.getTemplate("bmc");
    expect(bmcTpl.matrixType).toBe("business-model-canvas");
    expect(bmcTpl.categories).toHaveLength(9);

    const porterAlias = StrategyStudioService.getTemplate("porters-five-forces");
    expect(porterAlias.matrixType).toBe("porter-five-forces");
    expect(porterAlias.categories).toHaveLength(5);

    const planningAlias = StrategyStudioService.getTemplate("planning");
    expect(planningAlias.matrixType).toBe("planning-roadmap");
    expect(planningAlias.categories.map((c) => c.key)).toEqual([
      "challenges",
      "strategic_initiatives",
      "owners",
      "target_quarters",
      "status",
    ]);

    expect(() => StrategyStudioService.getTemplate("nonexistent-framework")).toThrow(StrategyStudioError);
  });

  it("persists documents durably in tenant-scoped Prisma Setting rows and survives store reloads", async () => {
    const tenantId = "tenant-durable-1";

    const created = await StrategyStudioService.createDocument(
      tenantId,
      {
        matrixType: "pest",
        title: "FY26 Macro Risk Assessment",
        description: "Created via pest alias",
      },
      "user-exec-1"
    );

    expect(created.matrixType).toBe("pestel");
    expect(created.version).toBe(1);

    const afterAdd = await StrategyStudioService.addItem(
      tenantId,
      created.id,
      "legal",
      { text: "DPDP data residency audit required in Q3", impactScore: 5 },
      "user-exec-1"
    );
    expect(afterAdd.version).toBe(2);
    const addedItemId = afterAdd.sections.legal[0].id;

    // Verify exact Prisma setting storage shape
    const storedRow = settingStore.get(settingKey("TENANT", tenantId, STRATEGY_SETTING_KEY));
    expect(storedRow).toBeDefined();
    expect(storedRow.group).toBe(STRATEGY_SETTING_GROUP);
    expect(storedRow.key).toBe(STRATEGY_SETTING_KEY);
    expect(storedRow.scopeId).toBe(tenantId);

    // Simulate process reload by resetting store instance (zero in-memory cache retained)
    StrategyStudioService.resetStore();

    const reloadedDocs = await StrategyStudioService.listDocuments(tenantId);
    expect(reloadedDocs).toHaveLength(1);
    expect(reloadedDocs[0].id).toBe(created.id);
    expect(reloadedDocs[0].sections.legal).toHaveLength(1);
    expect(reloadedDocs[0].sections.legal[0].text).toBe("DPDP data residency audit required in Q3");

    // Update and delete item, then delete document
    const afterUpdate = await StrategyStudioService.updateItem(
      tenantId,
      created.id,
      addedItemId,
      { text: "DPDP & GDPR data residency audit complete", impactScore: 4 },
      "user-exec-1"
    );
    expect(afterUpdate.sections.legal[0].text).toBe("DPDP & GDPR data residency audit complete");
    expect(afterUpdate.sections.legal[0].impactScore).toBe(4);

    const afterDeleteItem = await StrategyStudioService.deleteItem(tenantId, created.id, addedItemId, "user-exec-1");
    expect(afterDeleteItem.sections.legal).toHaveLength(0);

    const delDoc = await StrategyStudioService.deleteDocument(tenantId, created.id, "user-exec-1");
    expect(delDoc).toEqual({ deleted: true, id: created.id });
    expect(await StrategyStudioService.listDocuments(tenantId)).toHaveLength(0);
  });

  it("supports injectable store and enforces strict multi-tenant isolation", async () => {
    const sharedBacking = new Map<string, string>();
    StrategyStudioService.setStore(new InMemoryStrategyDocumentStore(sharedBacking));

    const docA = await StrategyStudioService.createDocument("tenant-alpha", {
      matrixType: "porter-five-forces",
      title: "Alpha Industry Moat",
    });

    // Reload with a fresh InMemoryStrategyDocumentStore pointing at the same serialized backing
    StrategyStudioService.setStore(new InMemoryStrategyDocumentStore(sharedBacking));

    expect(await StrategyStudioService.listDocuments("tenant-alpha")).toHaveLength(1);
    expect(await StrategyStudioService.listDocuments("tenant-beta")).toHaveLength(0);
    expect(await StrategyStudioService.getDocument("tenant-beta", docA.id)).toBeNull();

    await expect(
      StrategyStudioService.addItem("tenant-beta", docA.id, "competitive_rivalry", { text: "Unauthorized cross-tenant write" })
    ).rejects.toThrow(StrategyStudioError);

    await expect(StrategyStudioService.deleteDocument("tenant-beta", docA.id)).rejects.toThrow(StrategyStudioError);
    await expect(StrategyStudioService.exportDocument("tenant-beta", docA.id)).rejects.toThrow(StrategyStudioError);
  });

  it("aggregates live Master HRMS telemetry without leaking any personal employee PII", async () => {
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

    const snapshot = await StrategyStudioService.getLiveHrmsTelemetrySnapshot(tenantId);

    expect(snapshot.sanitized).toBe(true);
    expect(snapshot.workforce.activeHeadcount).toBe(3);
    expect(snapshot.workforce.totalHeadcount).toBe(4);
    expect(snapshot.workforce.departmentCount).toBe(2);
    expect(snapshot.workforce.departments[0]).toMatchObject({
      departmentName: "Engineering",
      activeCount: 2,
    });
    expect(snapshot.okrs.activeObjectives).toBe(2);
    expect(snapshot.okrs.completedObjectives).toBe(1);
    expect(snapshot.okrs.averageProgressPct).toBe(80);
    expect(snapshot.financials.monthlyRevenue).toBe(200000);
    expect(snapshot.financials.monthlyPayroll).toBe(90000);
    expect(snapshot.financials.netMarginAfterPayroll).toBe(110000);
    expect(snapshot.financials.marginPct).toBe(55);
    expect(snapshot.financials.payrollToRevenuePct).toBe(45);

    // Strictly verify ZERO personal employee PII leaked in select or response
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain("alice.sensitive@company.com");
    expect(serialized).not.toContain("+91-9876543210");
    expect(serialized).not.toContain("ABCDE1234F");
    expect(serialized).not.toContain("Alice");
    expect(mockPrisma.employee.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId },
        select: { status: true, departmentId: true },
      })
    );
  });

  it("redacts PII and gracefully falls back to structured telemetry-backed drafts when no LLM key is configured", async () => {
    const tenantId = "tenant-ai-fallback";
    mockDepartmentData.rows = [{ id: "d1", tenantId, name: "Product", status: "active" }];
    mockEmployeeData.rows = [{ id: "e1", tenantId, status: "active", departmentId: "d1" }];

    const doc = await StrategyStudioService.createDocument(tenantId, {
      matrixType: "business-plan",
      title: "FY26 Expansion Plan",
    });

    const redactSpy = vi.spyOn(TenantAiGatewayService, "redactPii");
    const usageSpy = vi.spyOn(TenantAiGatewayService, "checkAndRecordUsage");

    const result = await StrategyStudioService.generateAiDraftItems(tenantId, doc.id, {
      promptContext:
        "Coordinate with CFO jane.doe@enterprise.io at +1-415-555-0199 regarding PAN ABCDE1234F expansion.",
      actorId: "user-1",
    });

    expect(redactSpy).toHaveBeenCalled();
    expect(usageSpy).toHaveBeenCalledWith(tenantId, "advisor", 0, 0);
    expect(result.source).toBe("template_fallback");
    expect(result.piiRedacted).toBe(true);
    expect(result.appended).toBe(true);
    expect(result.generatedItems).toHaveLength(6); // All 6 business-plan sections

    const persistedText = JSON.stringify(result.document);
    expect(persistedText).not.toContain("jane.doe@enterprise.io");
    expect(persistedText).not.toContain("+1-415-555-0199");
    expect(persistedText).not.toContain("ABCDE1234F");
    expect(persistedText).toContain("[REDACTED_EMAIL]");
  });

  it("calls configured AI Gateway provider with redacted prompt and records token usage", async () => {
    const tenantId = "tenant-ai-live";
    await TenantAiGatewayService.saveConfig(tenantId, {
      provider: "openai",
      defaultTextModel: "gpt-4o-mini",
      apiKey: "sk-live-strategy-test-key-1234567890",
      isActive: true,
      monthlyTokenLimit: 100_000,
    });

    const doc = await StrategyStudioService.createDocument(tenantId, {
      matrixType: "swot",
      title: "Q4 Competitive Position",
    });

    let capturedBody = "";
    const mockFetch = vi.fn(async (_url: any, init: any) => {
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
      } as any;
    });

    const result = await StrategyStudioService.generateAiDraftItems(tenantId, doc.id, {
      promptContext: "Internal sponsor contact: exec@corp.test phone +44 20 7946 0958",
      fetchImpl: mockFetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(capturedBody).not.toContain("exec@corp.test");
    expect(capturedBody).not.toContain("+44 20 7946 0958");
    expect(capturedBody).toContain("[REDACTED_EMAIL]");

    expect(result.source).toBe("ai_gateway");
    expect(result.provider).toBe("openai");
    expect(result.model).toBe("gpt-4o-mini");
    expect(result.generatedItems).toHaveLength(2);

    const usage = await TenantAiGatewayService.getUsage(tenantId);
    expect(usage.totalTokensUsed).toBe(275);
    expect(usage.byCapability.advisor.requests).toBe(1);
  });

  it("fails closed with HTTP 429 when tenant monthly AI token budget is exceeded", async () => {
    const tenantId = "tenant-budget-cap";
    await TenantAiGatewayService.saveConfig(tenantId, {
      provider: "openai",
      monthlyTokenLimit: 1000,
      isActive: true,
    });
    await TenantAiGatewayService.checkAndRecordUsage(tenantId, "advisor", 600, 400);

    const doc = await StrategyStudioService.createDocument(tenantId, {
      matrixType: "marketing-plan",
      title: "Q1 Demand Plan",
    });

    await expect(StrategyStudioService.generateAiDraftItems(tenantId, doc.id)).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof AiGatewayError &&
        err.statusCode === 429 &&
        err.code === "AI_TOKEN_BUDGET_EXCEEDED"
    );
  });

  it("serves /frameworks, /telemetry-snapshot, CRUD, /ai-draft, and Markdown export over HTTP routes", async () => {
    const app = express();
    app.use(express.json());
    app.use((req: any, _res, next) => {
      req.user = { userId: "u-1", tenantId: "tenant-http-1", roles: ["tenant_admin"] };
      next();
    });
    app.use("/api/strategy-studio", strategyStudioRouter);

    const fwRes = await invokeApp(app, "GET", "/api/strategy-studio/frameworks");
    expect(fwRes.status).toBe(200);
    expect(fwRes.json.count).toBe(8);

    const telRes = await invokeApp(app, "GET", "/api/strategy-studio/telemetry-snapshot");
    expect(telRes.status).toBe(200);
    expect(telRes.json.telemetry.sanitized).toBe(true);

    const createRes = await invokeApp(app, "POST", "/api/strategy-studio/documents", {
      matrixType: "planning-roadmap",
      title: "2026 Enterprise Charter",
    });
    expect(createRes.status).toBe(201);
    const docId = createRes.json.document.id;

    const draftRes = await invokeApp(app, "POST", `/api/strategy-studio/documents/${docId}/ai-draft`, {
      promptContext: "Prioritize Q2 compliance milestones",
    });
    expect(draftRes.status).toBe(200);
    expect(draftRes.json.source).toBe("template_fallback");
    expect(draftRes.json.generatedItems.length).toBe(5);

    const firstItemId = draftRes.json.generatedItems[0].id;
    const exportRes = await invokeApp(app, "GET", `/api/strategy-studio/documents/${docId}/export?format=markdown`);
    expect(exportRes.status).toBe(200);
    expect(exportRes.json.exportFormat).toBe("MARKDOWN");
    expect(exportRes.json.markdown).toContain("# 2026 Enterprise Charter");

    const delItemRes = await invokeApp(
      app,
      "DELETE",
      `/api/strategy-studio/documents/${docId}/items/${firstItemId}`
    );
    expect(delItemRes.status).toBe(200);

    const delDocRes = await invokeApp(app, "DELETE", `/api/strategy-studio/documents/${docId}`);
    expect(delDocRes.status).toBe(200);
    expect(delDocRes.json.deleted).toBe(true);
  });
});
