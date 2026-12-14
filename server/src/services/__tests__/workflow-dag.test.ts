import http from "http";
import express from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CredentialVaultService } from "../security/credential-vault.service";
import { verifyHmacSignature, type DnsLookupFn } from "../security/ssrf-guard.service";

// ─── Hoisted Prisma / Middleware / Socket Mocks ─────────────────────

const mockRulesStore = vi.hoisted(() => new Map<string, any>());
const mockLogsStore = vi.hoisted(() => [] as any[]);
const mockSettingsStore = vi.hoisted(() => new Map<string, any>());

function settingMapKey(scope: string, scopeId: string | null | undefined, key: string) {
  return `${scope}::${scopeId ?? ""}::${key}`;
}

const mockPrisma = vi.hoisted(() => ({
  automationRule: {
    findMany: vi.fn(async ({ where }: any) =>
      Array.from(mockRulesStore.values()).filter((r) => r.tenantId === where?.tenantId)
    ),
    findFirst: vi.fn(async ({ where }: any) => {
      const found = mockRulesStore.get(where?.id);
      if (!found || found.tenantId !== where?.tenantId) return null;
      return found;
    }),
    create: vi.fn(async ({ data }: any) => {
      const now = new Date();
      const record = {
        id: `rule_${mockRulesStore.size + 1}`,
        ...data,
        lastExecutedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      mockRulesStore.set(record.id, record);
      return record;
    }),
    update: vi.fn(async ({ where, data }: any) => {
      const existing = mockRulesStore.get(where.id);
      const updated = {
        ...existing,
        ...data,
        executionCount:
          data?.executionCount?.increment !== undefined
            ? (existing.executionCount || 0) + data.executionCount.increment
            : data?.executionCount ?? existing.executionCount,
        updatedAt: new Date(),
      };
      mockRulesStore.set(where.id, updated);
      return updated;
    }),
    deleteMany: vi.fn(async ({ where }: any) => {
      const existing = mockRulesStore.get(where?.id);
      if (existing && existing.tenantId === where?.tenantId) {
        mockRulesStore.delete(where.id);
        return { count: 1 };
      }
      return { count: 0 };
    }),
  },
  automationLog: {
    findMany: vi.fn(async ({ where }: any) =>
      mockLogsStore.filter((l) => l.tenantId === where?.tenantId)
    ),
    create: vi.fn(async ({ data }: any) => {
      const log = {
        id: `log_${mockLogsStore.length + 1}`,
        ...data,
        executedAt: data.executedAt || new Date(),
      };
      mockLogsStore.unshift(log);
      return log;
    }),
  },
  setting: {
    findFirst: vi.fn(async ({ where }: any) => {
      const k = settingMapKey(where?.scope || "TENANT", where?.scopeId, where?.key);
      const rec = mockSettingsStore.get(k);
      if (!rec) return null;
      if (where?.group && rec.group !== where.group) return null;
      return rec;
    }),
    upsert: vi.fn(async ({ where, create, update }: any) => {
      const uniq = where.scope_scopeId_key;
      const k = settingMapKey(uniq.scope, uniq.scopeId, uniq.key);
      const existing = mockSettingsStore.get(k);
      const now = new Date();
      const record = existing
        ? { ...existing, ...update, updatedAt: now }
        : { id: `set_${mockSettingsStore.size + 1}`, ...create, createdAt: now, updatedAt: now };
      mockSettingsStore.set(k, record);
      return record;
    }),
  },
  $transaction: vi.fn(async (ops: any[]) => Promise.all(ops)),
}));

vi.mock("../../prisma", () => ({
  prisma: mockPrisma,
  rawPrisma: mockPrisma,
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

vi.mock("../../middleware/entitlements", () => ({
  requireAddon: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock("../../socket", () => ({
  broadcastToTenant: vi.fn(),
}));

import {
  IPAAS_CONNECTOR_CATALOG,
  InMemoryWorkflowDagStore,
  PrismaWorkflowDagStore,
  WORKFLOW_DAG_SETTING_GROUP,
  WorkflowDagError,
  WorkflowDagService,
  evaluateConditionConfig,
  resolveDotPath,
  validateDagGraph,
  type WorkflowDagEdge,
  type WorkflowDagNode,
} from "../workflow-dag.service";
import { workflowsRouter } from "../../routes/workflows.routes";

// ─── Test Utilities ─────────────────────────────────────────────────

const publicDnsLookup: DnsLookupFn = async () => [{ address: "93.184.216.34", family: 4 }];
const imdsDnsLookup: DnsLookupFn = async () => [{ address: "169.254.169.254", family: 4 }];
const loopbackDnsLookup: DnsLookupFn = async () => [{ address: "127.0.0.1", family: 4 }];

function createExpenseBranchingGraph(): { nodes: WorkflowDagNode[]; edges: WorkflowDagEdge[] } {
  const nodes: WorkflowDagNode[] = [
    {
      id: "trigger_1",
      type: "trigger",
      label: "Expense Submitted",
      config: { triggerEvent: "expense.submitted" },
    },
    {
      id: "cond_amount",
      type: "condition",
      label: "High-Value Expense Check",
      config: {
        field: "payload.expense.amount",
        operator: "gte",
        value: 5000,
      },
    },
    {
      id: "approval_director",
      type: "approval",
      label: "Director Approval Gate",
      config: { approverRole: "DIRECTOR", slaHours: 12 },
    },
    {
      id: "webhook_zapier",
      type: "ipaas_webhook",
      label: "Dispatch Zapier Escalation",
      config: { providerKey: "zapier" },
    },
    {
      id: "action_auto_approve",
      type: "action",
      label: "Auto-Approve Expense",
      config: {
        actionType: "approve_expense",
        description: "Auto-approved expense {{payload.expense.id}} for {{payload.employee.name}}",
      },
    },
    {
      id: "notify_summary",
      type: "notification",
      label: "Send Status Notification",
      config: {
        channel: "email",
        recipient: "{{payload.employee.email}}",
        subject: "Expense {{payload.expense.id}} Processed",
        message: "Amount ${{payload.expense.amount}} routed.",
      },
    },
  ];

  const edges: WorkflowDagEdge[] = [
    { source: "trigger_1", target: "cond_amount" },
    { source: "cond_amount", target: "approval_director", sourceHandle: "true" },
    { source: "approval_director", target: "webhook_zapier" },
    { source: "webhook_zapier", target: "notify_summary" },
    { source: "cond_amount", target: "action_auto_approve", sourceHandle: "false" },
    { source: "action_auto_approve", target: "notify_summary" },
  ];

  return { nodes, edges };
}

function buildTestExpressApp(user?: {
  userId: string;
  tenantId: string;
  roles: string[];
}): express.Express {
  const app = express();
  app.use(express.json());
  if (user) {
    app.use((req: any, _res, next) => {
      req.user = user;
      next();
    });
  }
  app.use("/api/workflows", workflowsRouter);
  return app;
}

async function invokeApp(
  app: express.Express,
  method: string,
  path: string,
  body?: Record<string, unknown>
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
          headers:
            payload !== undefined
              ? {
                  "Content-Type": "application/json",
                  "Content-Length": Buffer.byteLength(payload),
                }
              : {},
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
            server.close(() => resolve({ status: res.statusCode || 500, json, text }));
          });
        }
      );
      req.on("error", (err) => server.close(() => reject(err)));
      if (payload !== undefined) req.write(payload);
      req.end();
    });
  });
}

// ─── Tests ──────────────────────────────────────────────────────────

describe("Plan 4.1 — Visual Workflow DAG Engine & Unified iPaaS Hub", () => {
  beforeEach(() => {
    mockRulesStore.clear();
    mockLogsStore.length = 0;
    mockSettingsStore.clear();
    vi.clearAllMocks();
    WorkflowDagService.resetDefaultInstance();
  });

  afterEach(() => {
    WorkflowDagService.resetDefaultInstance();
  });

  // ── 1. Kahn's Topological Sort & Cycle Detection ─────────────────

  describe("validateDagGraph (Kahn's topological sort & cycle detection)", () => {
    it("accepts valid multi-branch diamond DAG and produces a valid topological order", () => {
      const { nodes, edges } = createExpenseBranchingGraph();
      const result = validateDagGraph(nodes, edges);

      expect(result.valid).toBe(true);
      expect(result.nodeCount).toBe(6);
      expect(result.edgeCount).toBe(6);
      expect(result.triggerNodeIds).toEqual(["trigger_1"]);
      expect(result.unreachableNodeIds).toEqual([]);
      expect(result.topologicalOrder).toHaveLength(6);

      // Verify every edge (source -> target) respects topological precedence
      const indexOf = (id: string) => result.topologicalOrder.indexOf(id);
      for (const edge of edges) {
        expect(indexOf(edge.source)).toBeLessThan(indexOf(edge.target));
      }
      expect(indexOf("trigger_1")).toBe(0);
    });

    it("rejects self-loops with HTTP 400 WORKFLOW_CYCLE_DETECTED", () => {
      const nodes: WorkflowDagNode[] = [
        { id: "t1", type: "trigger", label: "Trigger" },
        { id: "a1", type: "action", label: "Self Loop Action" },
      ];
      const edges: WorkflowDagEdge[] = [
        { source: "t1", target: "a1" },
        { source: "a1", target: "a1" },
      ];

      try {
        validateDagGraph(nodes, edges);
        expect.unreachable("Expected self-loop cycle error");
      } catch (err) {
        expect(err).toBeInstanceOf(WorkflowDagError);
        const dagErr = err as WorkflowDagError;
        expect(dagErr.statusCode).toBe(400);
        expect(dagErr.code).toBe("WORKFLOW_CYCLE_DETECTED");
      }
    });

    it("rejects direct 2-node cycle with HTTP 400 WORKFLOW_CYCLE_DETECTED", () => {
      const nodes: WorkflowDagNode[] = [
        { id: "t1", type: "trigger", label: "Trigger" },
        { id: "a1", type: "action", label: "Action A" },
        { id: "a2", type: "action", label: "Action B" },
      ];
      const edges: WorkflowDagEdge[] = [
        { source: "t1", target: "a1" },
        { source: "a1", target: "a2" },
        { source: "a2", target: "a1" },
      ];

      try {
        validateDagGraph(nodes, edges);
        expect.unreachable("Expected direct cycle error");
      } catch (err) {
        expect(err).toBeInstanceOf(WorkflowDagError);
        const dagErr = err as WorkflowDagError;
        expect(dagErr.statusCode).toBe(400);
        expect(dagErr.code).toBe("WORKFLOW_CYCLE_DETECTED");
        expect(dagErr.details?.cycleNodes).toEqual(expect.arrayContaining(["a1", "a2"]));
      }
    });

    it("rejects indirect 3-node cycle and disconnected cycles with HTTP 400 WORKFLOW_CYCLE_DETECTED", () => {
      const indirectNodes: WorkflowDagNode[] = [
        { id: "t1", type: "trigger", label: "Start" },
        { id: "n1", type: "action", label: "Step 1" },
        { id: "n2", type: "delay", label: "Wait" },
        { id: "n3", type: "notification", label: "Alert" },
      ];
      const indirectEdges: WorkflowDagEdge[] = [
        { source: "t1", target: "n1" },
        { source: "n1", target: "n2" },
        { source: "n2", target: "n3" },
        { source: "n3", target: "n1" },
      ];

      expect(() => validateDagGraph(indirectNodes, indirectEdges)).toThrowError(WorkflowDagError);
      try {
        validateDagGraph(indirectNodes, indirectEdges);
      } catch (err) {
        expect((err as WorkflowDagError).statusCode).toBe(400);
        expect((err as WorkflowDagError).code).toBe("WORKFLOW_CYCLE_DETECTED");
      }

      // Disconnected cycle outside trigger reachability
      const disconnectedNodes: WorkflowDagNode[] = [
        { id: "t1", type: "trigger", label: "Start" },
        { id: "a1", type: "action", label: "Valid Action" },
        { id: "x1", type: "action", label: "Island 1" },
        { id: "x2", type: "action", label: "Island 2" },
      ];
      const disconnectedEdges: WorkflowDagEdge[] = [
        { source: "t1", target: "a1" },
        { source: "x1", target: "x2" },
        { source: "x2", target: "x1" },
      ];
      try {
        validateDagGraph(disconnectedNodes, disconnectedEdges);
        expect.unreachable("Expected disconnected cycle error");
      } catch (err) {
        expect((err as WorkflowDagError).statusCode).toBe(400);
        expect((err as WorkflowDagError).code).toBe("WORKFLOW_CYCLE_DETECTED");
      }
    });

    it("detects unreachable nodes and rejects missing trigger or broken edges", () => {
      const withUnreachable = validateDagGraph(
        [
          { id: "t1", type: "trigger", label: "Start" },
          { id: "a1", type: "action", label: "Connected" },
          { id: "orphan", type: "notification", label: "Orphan Alert" },
        ],
        [{ source: "t1", target: "a1" }]
      );
      expect(withUnreachable.valid).toBe(true);
      expect(withUnreachable.unreachableNodeIds).toEqual(["orphan"]);
      expect(withUnreachable.warnings.some((w) => w.includes("orphan"))).toBe(true);

      // Missing trigger
      expect(() =>
        validateDagGraph([{ id: "a1", type: "action", label: "No Trigger" }], [])
      ).toThrowError(WorkflowDagError);

      // Unknown edge target
      expect(() =>
        validateDagGraph(
          [{ id: "t1", type: "trigger", label: "Start" }],
          [{ source: "t1", target: "missing_node" }]
        )
      ).toThrowError(WorkflowDagError);
    });
  });

  // ── 2. Safe Dot-Path Resolver & Condition Operators ──────────────

  describe("Safe condition evaluator (dot-paths & operators, zero eval)", () => {
    const samplePayload = {
      employee: {
        name: "Ayesha Khan",
        salary: 125000,
        department: "Engineering",
        tags: ["senior", "remote"],
        managerId: null,
      },
      amount: 4500,
      note: "Urgent hardware replacement",
      items: [{ sku: "LAP-01", qty: 2 }],
    };

    it("resolves nested dot-paths with and without `payload.` prefix and blocks prototype keys", () => {
      expect(resolveDotPath(samplePayload, "payload.employee.salary")).toBe(125000);
      expect(resolveDotPath(samplePayload, "employee.salary")).toBe(125000);
      expect(resolveDotPath(samplePayload, "amount")).toBe(4500);
      expect(resolveDotPath(samplePayload, "items.0.sku")).toBe("LAP-01");
      expect(resolveDotPath(samplePayload, "__proto__.polluted")).toBeUndefined();
      expect(resolveDotPath(samplePayload, "employee.constructor.name")).toBeUndefined();
      expect(resolveDotPath(samplePayload, "payload.prototype")).toBeUndefined();
    });

    it("evaluates all 9 operators (eq, neq, gt, gte, lt, lte, contains, in, exists) accurately", () => {
      expect(
        evaluateConditionConfig(samplePayload, {
          field: "payload.employee.department",
          operator: "eq",
          value: "Engineering",
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "employee.department",
          operator: "neq",
          value: "Sales",
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "payload.employee.salary",
          operator: "gt",
          value: 100000,
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "amount",
          operator: "gte",
          value: 4500,
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "amount",
          operator: "lt",
          value: 5000,
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "amount",
          operator: "lte",
          value: 4500,
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "note",
          operator: "contains",
          value: "hardware",
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "employee.tags",
          operator: "contains",
          value: "remote",
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "employee.department",
          operator: "in",
          value: ["Finance", "Engineering", "Operations"],
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "employee.name",
          operator: "exists",
          value: true,
        }).matched
      ).toBe(true);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "employee.managerId",
          operator: "exists",
          value: true,
        }).matched
      ).toBe(false);

      expect(
        evaluateConditionConfig(samplePayload, {
          field: "employee.managerId",
          operator: "exists",
          value: false,
        }).matched
      ).toBe(true);
    });

    it("supports compound AND / OR rules", () => {
      const andRes = evaluateConditionConfig(samplePayload, {
        combinator: "and",
        rules: [
          { field: "employee.salary", operator: "gt", value: 100000 },
          { field: "employee.department", operator: "eq", value: "Finance" },
        ],
      });
      expect(andRes.matched).toBe(false);

      const orRes = evaluateConditionConfig(samplePayload, {
        combinator: "or",
        rules: [
          { field: "employee.salary", operator: "gt", value: 100000 },
          { field: "employee.department", operator: "eq", value: "Finance" },
        ],
      });
      expect(orRes.matched).toBe(true);
    });
  });

  // ── 3. Conditional Branching, Dry-Run Simulation & HMAC Signing ──

  describe("WorkflowDagService execution, dry-run simulation, and HMAC webhook delivery", () => {
    it("routes true vs false conditional branches strictly without executing skipped branches", async () => {
      const store = new InMemoryWorkflowDagStore();
      const fetchMock = vi.fn();
      const service = new WorkflowDagService({
        store,
        dnsLookup: publicDnsLookup,
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const signingSecret = "whsec_live_super_secret_signing_key_987654";
      const apiKey = "sk_live_zapier_bearer_token_1234567890";

      await service.saveIpaasConnector("tenant_alpha", "zapier", {
        webhookUrl: "https://hooks.zapier.com/hooks/catch/12345/abcdef/",
        signingSecret,
        apiKey,
        enabled: true,
      });

      const graph = createExpenseBranchingGraph();
      const dag = await service.saveDag("tenant_alpha", {
        name: "Expense Escalation DAG",
        triggerEvent: "expense.submitted",
        ...graph,
      });

      // Case 1: High value expense (>= 5000) -> takes TRUE branch, SKIPS action_auto_approve
      const trueRun = await service.executeDag(
        "tenant_alpha",
        dag.id,
        {
          expense: { id: "EXP-901", amount: 7500 },
          employee: { name: "Sara Ali", email: "sara@example.com" },
        },
        { dryRun: true }
      );

      expect(trueRun.dryRun).toBe(true);
      expect(trueRun.status).toBe("simulated");
      expect(fetchMock).not.toHaveBeenCalled();
      expect(trueRun.executedNodeIds).toEqual([
        "trigger_1",
        "cond_amount",
        "approval_director",
        "webhook_zapier",
        "notify_summary",
      ]);
      expect(trueRun.skippedNodeIds).toEqual(["action_auto_approve"]);

      const skippedStep = trueRun.steps.find((s) => s.nodeId === "action_auto_approve");
      expect(skippedStep?.status).toBe("skipped");
      expect(skippedStep?.reason).toBe("branch_not_taken");

      // Verify HMAC-SHA256 preview matches real signingSecret and zero plaintext secrets leak
      const webhookStep = trueRun.steps.find((s) => s.nodeId === "webhook_zapier");
      expect(webhookStep?.status).toBe("simulated");
      expect(webhookStep?.output?.httpDispatched).toBe(false);
      const previewSig = String(webhookStep?.output?.signature || "");
      const previewPayloadJson = JSON.stringify(webhookStep?.output?.payloadPreview);
      expect(previewSig.startsWith("sha256=")).toBe(true);
      expect(verifyHmacSignature(previewPayloadJson, previewSig, signingSecret, "sha256")).toBe(true);

      const serializedTrueRun = JSON.stringify(trueRun);
      expect(serializedTrueRun).not.toContain(signingSecret);
      expect(serializedTrueRun).not.toContain(apiKey);
      expect((webhookStep?.output?.headersPreview as any)?.Authorization).toContain("****...");

      // Case 2: Low value expense (< 5000) -> takes FALSE branch, SKIPS director approval & Zapier webhook
      const falseRun = await service.executeDag(
        "tenant_alpha",
        dag.id,
        {
          expense: { id: "EXP-902", amount: 1200 },
          employee: { name: "Omar Farooq", email: "omar@example.com" },
        },
        { dryRun: true }
      );

      expect(falseRun.executedNodeIds).toEqual([
        "trigger_1",
        "cond_amount",
        "action_auto_approve",
        "notify_summary",
      ]);
      expect(falseRun.skippedNodeIds).toEqual(["approval_director", "webhook_zapier"]);
      const autoApproveStep = falseRun.steps.find((s) => s.nodeId === "action_auto_approve");
      expect(autoApproveStep?.output?.description).toBe(
        "Auto-approved expense EXP-902 for Omar Farooq"
      );
    });

    it("dispatches live HMAC-signed HTTP POST with redirect:error when dryRun is false", async () => {
      const store = new InMemoryWorkflowDagStore();
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        capturedUrl = String(url);
        capturedInit = init;
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      });

      const service = new WorkflowDagService({
        store,
        dnsLookup: publicDnsLookup,
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const signingSecret = "whsec_live_n8n_signing_secret_abcdef";
      const apiKey = "n8n_secret_api_key_999888777";

      await service.saveIpaasConnector("tenant_beta", "n8n", {
        webhookUrl: "https://n8n.example.com/webhook/hrms-payroll",
        signingSecret,
        apiKey,
        enabled: true,
      });

      const dag = await service.saveDag("tenant_beta", {
        name: "Payroll Sync to n8n",
        triggerEvent: "payroll.approved",
        nodes: [
          { id: "t1", type: "trigger", label: "Payroll Approved" },
          { id: "w1", type: "ipaas_webhook", label: "n8n Webhook", config: { providerKey: "n8n" } },
        ],
        edges: [{ source: "t1", target: "w1" }],
      });

      const liveRun = await service.executeDag(
        "tenant_beta",
        dag.id,
        { payrollRunId: "PR-2026-12", totalNet: 85000 },
        { dryRun: false }
      );

      expect(liveRun.status).toBe("completed");
      expect(liveRun.dryRun).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(capturedUrl).toBe("https://n8n.example.com/webhook/hrms-payroll");
      expect(capturedInit?.method).toBe("POST");
      expect(capturedInit?.redirect).toBe("error");

      const sentHeaders = capturedInit?.headers as Record<string, string>;
      const sentBody = String(capturedInit?.body || "");
      expect(sentHeaders["Authorization"]).toBe(`Bearer ${apiKey}`);
      expect(verifyHmacSignature(sentBody, sentHeaders["X-N8N-Signature"], signingSecret, "sha256")).toBe(
        true
      );

      // Persisted run trace must never contain plaintext secrets
      const persistedRuns = await service.listRuns("tenant_beta", dag.id);
      expect(persistedRuns).toHaveLength(1);
      expect(JSON.stringify(persistedRuns)).not.toContain(signingSecret);
      expect(JSON.stringify(persistedRuns)).not.toContain(apiKey);
    });
  });

  // ── 4. Unified iPaaS Hub Vault Encryption, SSRF Guard & Isolation ─

  describe("Unified iPaaS connectors (Vault encryption, SSRF guard, tenant isolation)", () => {
    it("catalogs all 5 unified iPaaS providers with signature headers and schemas", () => {
      const keys = IPAAS_CONNECTOR_CATALOG.map((c) => c.providerKey);
      expect(keys).toEqual(["zapier", "n8n", "make", "pabbly_connect", "custom_webhook"]);
      for (const entry of IPAAS_CONNECTOR_CATALOG) {
        expect(entry.defaultSignatureHeader).toBeTruthy();
        expect(entry.secretSchema.length).toBeGreaterThanOrEqual(2);
      }
    });

    it("encrypts secrets via CredentialVaultService, returns masked reads, and preserves secrets on masked updates", async () => {
      const store = new InMemoryWorkflowDagStore();
      const service = new WorkflowDagService({ store, dnsLookup: publicDnsLookup });

      const rawSigningSecret = "whsec_top_secret_signing_value_443322";
      const rawApiKey = "sk_live_make_integration_secret_776655";

      const saved = await service.saveIpaasConnector("tenant_vault", "make", {
        webhookUrl: "https://hook.eu1.make.com/abc123def456",
        signingSecret: rawSigningSecret,
        apiKey: rawApiKey,
        enabled: true,
      });

      // Public response must be masked and omit ciphertext
      expect(saved.configured).toBe(true);
      expect(saved.hasSigningSecret).toBe(true);
      expect(saved.hasApiKey).toBe(true);
      expect(saved.signingSecretMasked).toBe("whsec_****...3322");
      expect(saved.apiKeyMasked).toBe("sk_live_****...6655");
      expect((saved as any).encryptedSecrets).toBeUndefined();
      expect(JSON.stringify(saved)).not.toContain(rawSigningSecret);
      expect(JSON.stringify(saved)).not.toContain(rawApiKey);

      // Raw persisted store record must contain AES-256-GCM v1 envelope and zero plaintext secrets
      const rawPersisted = store.getRawSerializedConnectors("tenant_vault");
      expect(rawPersisted).not.toContain(rawSigningSecret);
      expect(rawPersisted).not.toContain(rawApiKey);
      const storedRecords = await store.loadIpaasConnectors("tenant_vault");
      expect(CredentialVaultService.isEncryptedEnvelope(storedRecords[0].encryptedSecrets)).toBe(true);

      // Cross-tenant Vault AAD decryption attempt must fail cryptographically
      expect(() =>
        CredentialVaultService.decryptJson(
          "tenant_attacker",
          "workflow_ipaas:make",
          storedRecords[0].encryptedSecrets
        )
      ).toThrow();

      // Re-saving with masked placeholder must keep original secrets intact
      const updated = await service.saveIpaasConnector("tenant_vault", "make", {
        webhookUrl: "https://hook.eu2.make.com/rotated-url",
        signingSecret: saved.signingSecretMasked,
        apiKey: saved.apiKeyMasked,
        enabled: true,
      });
      expect(updated.webhookUrl).toBe("https://hook.eu2.make.com/rotated-url");
      expect(updated.signingSecretMasked).toBe("whsec_****...3322");
      expect(updated.apiKeyMasked).toBe("sk_live_****...6655");
    });

    it("blocks SSRF URLs (IMDS 169.254.169.254, loopback 127.0.0.1, localhost, private IPs, DNS rebinding)", async () => {
      const store = new InMemoryWorkflowDagStore();
      const service = new WorkflowDagService({ store, dnsLookup: publicDnsLookup });

      const blockedUrls = [
        "http://169.254.169.254/latest/meta-data/",
        "https://169.254.169.254/latest/meta-data/",
        "http://127.0.0.1:8080/internal",
        "https://127.0.0.1/admin",
        "https://localhost/hook",
        "https://10.0.0.15/internal-api",
        "https://192.168.1.50/webhook",
      ];

      for (const badUrl of blockedUrls) {
        await expect(
          service.saveIpaasConnector("tenant_sec", "zapier", { webhookUrl: badUrl })
        ).rejects.toMatchObject({
          statusCode: 400,
          code: "WORKFLOW_SSRF_BLOCKED",
        });
      }

      // DNS rebinding to cloud metadata IP or loopback IP must also be blocked
      const rebindingImdsService = new WorkflowDagService({ store, dnsLookup: imdsDnsLookup });
      await expect(
        rebindingImdsService.saveIpaasConnector("tenant_sec", "pabbly_connect", {
          webhookUrl: "https://evil-rebind.example.com/hook",
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "WORKFLOW_SSRF_BLOCKED",
      });

      const rebindingLoopbackService = new WorkflowDagService({
        store,
        dnsLookup: loopbackDnsLookup,
      });
      await expect(
        rebindingLoopbackService.saveIpaasConnector("tenant_sec", "custom_webhook", {
          webhookUrl: "https://loopback-rebind.example.com/hook",
        })
      ).rejects.toMatchObject({
        statusCode: 400,
        code: "WORKFLOW_SSRF_BLOCKED",
      });
    });

    it("enforces strict cross-tenant isolation for DAGs, runs, and iPaaS connectors", async () => {
      const store = new InMemoryWorkflowDagStore();
      const service = new WorkflowDagService({ store, dnsLookup: publicDnsLookup });

      const dagA = await service.saveDag("tenant_A", {
        name: "Tenant A Onboarding",
        ...createExpenseBranchingGraph(),
      });
      await service.saveIpaasConnector("tenant_A", "zapier", {
        webhookUrl: "https://hooks.zapier.com/hooks/catch/tenant-a/1",
        signingSecret: "whsec_tenant_a_secret_11112222",
      });
      await service.executeDag("tenant_A", dagA.id, { expense: { amount: 200 } }, { dryRun: true });

      // Tenant B must see zero DAGs, zero runs, and unconfigured Zapier connector
      expect(await service.listDags("tenant_B")).toEqual([]);
      expect(await service.getDag("tenant_B", dagA.id)).toBeNull();
      expect(await service.deleteDag("tenant_B", dagA.id)).toBe(false);
      expect(await service.listRuns("tenant_B", dagA.id)).toEqual([]);

      const connectorsB = await service.listIpaasConnectors("tenant_B");
      const zapierB = connectorsB.find((c) => c.providerKey === "zapier");
      expect(zapierB?.configured).toBe(false);
      expect(zapierB?.webhookUrl).toBeNull();
      expect(zapierB?.signingSecretMasked).toBe("");
    });

    it("persists DAGs and iPaaS connectors via PrismaWorkflowDagStore using Setting group `workflow_dag`", async () => {
      const prismaStore = new PrismaWorkflowDagStore();
      const service = new WorkflowDagService({ store: prismaStore, dnsLookup: publicDnsLookup });

      const savedDag = await service.saveDag("tenant_prisma", {
        name: "Prisma Stored DAG",
        nodes: [
          { id: "t1", type: "trigger", label: "Start" },
          { id: "a1", type: "action", label: "Finish" },
        ],
        edges: [{ source: "t1", target: "a1" }],
      });

      expect(mockPrisma.setting.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          create: expect.objectContaining({
            scope: "TENANT",
            scopeId: "tenant_prisma",
            group: WORKFLOW_DAG_SETTING_GROUP,
          }),
        })
      );

      const reloaded = await service.getDag("tenant_prisma", savedDag.id);
      expect(reloaded?.id).toBe(savedDag.id);
      expect(reloaded?.name).toBe("Prisma Stored DAG");
    });
  });

  // ── 5. Express Router Integration Tests & Backward Compatibility ──

  describe("Express workflowsRouter (/dags/*, /ipaas/*, and legacy /rules & /logs preservation)", () => {
    it("supports DAG validation (HTTP 400 on cycle), CRUD, dry-run simulation, live execution, and runs listing", async () => {
      const store = new InMemoryWorkflowDagStore();
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
      WorkflowDagService.configureDefaultInstance({
        store,
        dnsLookup: publicDnsLookup,
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const app = buildTestExpressApp({
        userId: "user_admin_1",
        tenantId: "tenant_http_1",
        roles: ["admin"],
      });

      // 1. Validate cyclic DAG -> HTTP 400 WORKFLOW_CYCLE_DETECTED
      const cyclicValidate = await invokeApp(app, "POST", "/api/workflows/dags/validate", {
        nodes: [
          { id: "t1", type: "trigger", label: "Start" },
          { id: "a1", type: "action", label: "A" },
          { id: "a2", type: "action", label: "B" },
        ],
        edges: [
          { source: "t1", target: "a1" },
          { source: "a1", target: "a2" },
          { source: "a2", target: "a1" },
        ],
      });
      expect(cyclicValidate.status).toBe(400);
      expect(cyclicValidate.json.code).toBe("WORKFLOW_CYCLE_DETECTED");

      // 2. Saving cyclic DAG also rejected with HTTP 400 WORKFLOW_CYCLE_DETECTED
      const cyclicCreate = await invokeApp(app, "POST", "/api/workflows/dags", {
        name: "Invalid Loop",
        nodes: [
          { id: "t1", type: "trigger", label: "Start" },
          { id: "a1", type: "action", label: "Loop" },
        ],
        edges: [
          { source: "t1", target: "a1" },
          { source: "a1", target: "a1" },
        ],
      });
      expect(cyclicCreate.status).toBe(400);
      expect(cyclicCreate.json.code).toBe("WORKFLOW_CYCLE_DETECTED");

      // 3. Configure Zapier connector with Vault encryption
      const rawSecret = "whsec_router_test_secret_11223344";
      const zapierRes = await invokeApp(app, "PUT", "/api/workflows/ipaas/connectors/zapier", {
        webhookUrl: "https://hooks.zapier.com/hooks/catch/999/router-test/",
        signingSecret: rawSecret,
        apiKey: "sk_live_router_api_key_55667788",
        enabled: true,
      });
      expect(zapierRes.status).toBe(200);
      expect(zapierRes.json.connector.configured).toBe(true);
      expect(zapierRes.json.connector.signingSecretMasked).toBe("whsec_****...3344");
      expect(zapierRes.text).not.toContain(rawSecret);
      expect(zapierRes.text).not.toContain("sk_live_router_api_key_55667788");

      // 4. Create valid branching DAG -> HTTP 201
      const graph = createExpenseBranchingGraph();
      const createRes = await invokeApp(app, "POST", "/api/workflows/dags", {
        name: "HTTP Expense Branching DAG",
        triggerEvent: "expense.submitted",
        ...graph,
      });
      expect(createRes.status).toBe(201);
      const dagId = createRes.json.dag.id;
      expect(dagId).toBeTruthy();

      // 5. GET /dags and GET /dags/:id
      const listRes = await invokeApp(app, "GET", "/api/workflows/dags");
      expect(listRes.status).toBe(200);
      expect(listRes.json.count).toBe(1);

      const getRes = await invokeApp(app, "GET", `/api/workflows/dags/${dagId}`);
      expect(getRes.status).toBe(200);
      expect(getRes.json.dag.name).toBe("HTTP Expense Branching DAG");

      // 6. PUT /dags/:id
      const updateRes = await invokeApp(app, "PUT", `/api/workflows/dags/${dagId}`, {
        name: "HTTP Expense Branching DAG v2",
      });
      expect(updateRes.status).toBe(200);
      expect(updateRes.json.dag.version).toBe(2);

      // 7. POST /dags/:id/simulate (dry-run -> HTTP 200, no external HTTP, masked secrets)
      const simRes = await invokeApp(app, "POST", `/api/workflows/dags/${dagId}/simulate`, {
        payload: {
          expense: { id: "EXP-500", amount: 9000 },
          employee: { name: "Nadia", email: "nadia@example.com" },
        },
      });
      expect(simRes.status).toBe(200);
      expect(simRes.json.dryRun).toBe(true);
      expect(simRes.json.run.executedNodeIds).toContain("webhook_zapier");
      expect(simRes.json.run.skippedNodeIds).toEqual(["action_auto_approve"]);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(simRes.text).not.toContain(rawSecret);

      // 8. POST /dags/:id/execute (live -> HTTP 200, invokes fetchMock)
      const execRes = await invokeApp(app, "POST", `/api/workflows/dags/${dagId}/execute`, {
        payload: {
          expense: { id: "EXP-501", amount: 9500 },
          employee: { name: "Nadia", email: "nadia@example.com" },
        },
      });
      expect(execRes.status).toBe(200);
      expect(execRes.json.dryRun).toBe(false);
      expect(execRes.json.run.status).toBe("completed");
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 9. GET /dags/:id/runs -> returns both simulated and live runs
      const runsRes = await invokeApp(app, "GET", `/api/workflows/dags/${dagId}/runs`);
      expect(runsRes.status).toBe(200);
      expect(runsRes.json.count).toBe(2);

      // 10. Cross-tenant isolation via HTTP router
      const otherTenantApp = buildTestExpressApp({
        userId: "user_other",
        tenantId: "tenant_http_2",
        roles: ["admin"],
      });
      const crossGet = await invokeApp(otherTenantApp, "GET", `/api/workflows/dags/${dagId}`);
      expect(crossGet.status).toBe(404);

      // 11. DELETE /dags/:id
      const delRes = await invokeApp(app, "DELETE", `/api/workflows/dags/${dagId}`);
      expect(delRes.status).toBe(200);
      expect(delRes.json.success).toBe(true);
    });

    it("blocks SSRF URLs with HTTP 400 on PUT /api/workflows/ipaas/connectors/zapier and returns masked reads on GET", async () => {
      const store = new InMemoryWorkflowDagStore();
      WorkflowDagService.configureDefaultInstance({
        store,
        dnsLookup: publicDnsLookup,
      });

      const app = buildTestExpressApp({
        userId: "user_admin_2",
        tenantId: "tenant_ipaas_http",
        roles: ["admin"],
      });

      const imdsBlock = await invokeApp(app, "PUT", "/api/workflows/ipaas/connectors/zapier", {
        webhookUrl: "http://169.254.169.254/latest/meta-data/",
        signingSecret: "whsec_should_not_save_12345678",
      });
      expect(imdsBlock.status).toBe(400);
      expect(imdsBlock.json.code).toBe("WORKFLOW_SSRF_BLOCKED");

      const loopbackBlock = await invokeApp(app, "PUT", "/api/workflows/ipaas/connectors/zapier", {
        webhookUrl: "http://127.0.0.1/admin",
      });
      expect(loopbackBlock.status).toBe(400);
      expect(loopbackBlock.json.code).toBe("WORKFLOW_SSRF_BLOCKED");

      // Valid save + GET masked list
      const secretVal = "whsec_http_list_masked_99887766";
      const okPut = await invokeApp(app, "PUT", "/api/workflows/ipaas/connectors/zapier", {
        webhookUrl: "https://hooks.zapier.com/hooks/catch/555/safe/",
        signingSecret: secretVal,
      });
      expect(okPut.status).toBe(200);

      const listConnectors = await invokeApp(app, "GET", "/api/workflows/ipaas/connectors");
      expect(listConnectors.status).toBe(200);
      expect(listConnectors.json.count).toBe(5);
      expect(listConnectors.text).not.toContain(secretVal);
      const zapier = listConnectors.json.connectors.find((c: any) => c.providerKey === "zapier");
      expect(zapier.configured).toBe(true);
      expect(zapier.signingSecretMasked).toBe("whsec_****...7766");
    });

    it("preserves 100% backward compatibility on all existing /api/workflows/rules* and /api/workflows/logs routes", async () => {
      const app = buildTestExpressApp({
        userId: "user_legacy",
        tenantId: "tenant_legacy",
        roles: ["admin"],
      });

      // POST /rules
      const createRule = await invokeApp(app, "POST", "/api/workflows/rules", {
        name: "Legacy Expense Escalation",
        triggerEvent: "expense_submitted",
        condition: "amount > 5000",
        actionType: "escalate_to_director",
        actionDescription: "Notify Finance Director",
      });
      expect(createRule.status).toBe(201);
      expect(createRule.json.name).toBe("Legacy Expense Escalation");
      expect(createRule.json.executionCount).toBe(0);
      const ruleId = createRule.json.id;

      // GET /rules
      const listRules = await invokeApp(app, "GET", "/api/workflows/rules");
      expect(listRules.status).toBe(200);
      expect(Array.isArray(listRules.json)).toBe(true);
      expect(listRules.json).toHaveLength(1);
      expect(listRules.json[0].id).toBe(ruleId);

      // PUT /rules/:id
      const updateRule = await invokeApp(app, "PUT", `/api/workflows/rules/${ruleId}`, {
        name: "Legacy Expense Escalation Updated",
        isActive: false,
      });
      expect(updateRule.status).toBe(200);
      expect(updateRule.json.name).toBe("Legacy Expense Escalation Updated");
      expect(updateRule.json.isActive).toBe(false);

      // POST /rules/:id/trigger
      const triggerRule = await invokeApp(app, "POST", `/api/workflows/rules/${ruleId}/trigger`, {
        entityDetails: "Test Expense #42",
      });
      expect(triggerRule.status).toBe(200);
      expect(triggerRule.json.success).toBe(true);
      expect(triggerRule.json.log.entityDetails).toBe("Test Expense #42");

      // GET /logs
      const listLogs = await invokeApp(app, "GET", "/api/workflows/logs");
      expect(listLogs.status).toBe(200);
      expect(Array.isArray(listLogs.json)).toBe(true);
      expect(listLogs.json).toHaveLength(1);
      expect(listLogs.json[0].ruleId).toBe(ruleId);

      // DELETE /rules/:id
      const deleteRule = await invokeApp(app, "DELETE", `/api/workflows/rules/${ruleId}`);
      expect(deleteRule.status).toBe(200);
      expect(deleteRule.json).toEqual({ success: true });
    });
  });
});
