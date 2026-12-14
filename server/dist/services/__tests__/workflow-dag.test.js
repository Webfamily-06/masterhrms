"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const express_1 = __importDefault(require("express"));
const vitest_1 = require("vitest");
const credential_vault_service_1 = require("../security/credential-vault.service");
const ssrf_guard_service_1 = require("../security/ssrf-guard.service");
// ─── Hoisted Prisma / Middleware / Socket Mocks ─────────────────────
const mockRulesStore = vitest_1.vi.hoisted(() => new Map());
const mockLogsStore = vitest_1.vi.hoisted(() => []);
const mockSettingsStore = vitest_1.vi.hoisted(() => new Map());
function settingMapKey(scope, scopeId, key) {
    return `${scope}::${scopeId ?? ""}::${key}`;
}
const mockPrisma = vitest_1.vi.hoisted(() => ({
    automationRule: {
        findMany: vitest_1.vi.fn(async ({ where }) => Array.from(mockRulesStore.values()).filter((r) => r.tenantId === where?.tenantId)),
        findFirst: vitest_1.vi.fn(async ({ where }) => {
            const found = mockRulesStore.get(where?.id);
            if (!found || found.tenantId !== where?.tenantId)
                return null;
            return found;
        }),
        create: vitest_1.vi.fn(async ({ data }) => {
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
        update: vitest_1.vi.fn(async ({ where, data }) => {
            const existing = mockRulesStore.get(where.id);
            const updated = {
                ...existing,
                ...data,
                executionCount: data?.executionCount?.increment !== undefined
                    ? (existing.executionCount || 0) + data.executionCount.increment
                    : data?.executionCount ?? existing.executionCount,
                updatedAt: new Date(),
            };
            mockRulesStore.set(where.id, updated);
            return updated;
        }),
        deleteMany: vitest_1.vi.fn(async ({ where }) => {
            const existing = mockRulesStore.get(where?.id);
            if (existing && existing.tenantId === where?.tenantId) {
                mockRulesStore.delete(where.id);
                return { count: 1 };
            }
            return { count: 0 };
        }),
    },
    automationLog: {
        findMany: vitest_1.vi.fn(async ({ where }) => mockLogsStore.filter((l) => l.tenantId === where?.tenantId)),
        create: vitest_1.vi.fn(async ({ data }) => {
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
        findFirst: vitest_1.vi.fn(async ({ where }) => {
            const k = settingMapKey(where?.scope || "TENANT", where?.scopeId, where?.key);
            const rec = mockSettingsStore.get(k);
            if (!rec)
                return null;
            if (where?.group && rec.group !== where.group)
                return null;
            return rec;
        }),
        upsert: vitest_1.vi.fn(async ({ where, create, update }) => {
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
    $transaction: vitest_1.vi.fn(async (ops) => Promise.all(ops)),
}));
vitest_1.vi.mock("../../prisma", () => ({
    prisma: mockPrisma,
    rawPrisma: mockPrisma,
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
vitest_1.vi.mock("../../middleware/entitlements", () => ({
    requireAddon: () => (_req, _res, next) => next(),
}));
vitest_1.vi.mock("../../socket", () => ({
    broadcastToTenant: vitest_1.vi.fn(),
}));
const workflow_dag_service_1 = require("../workflow-dag.service");
const workflows_routes_1 = require("../../routes/workflows.routes");
// ─── Test Utilities ─────────────────────────────────────────────────
const publicDnsLookup = async () => [{ address: "93.184.216.34", family: 4 }];
const imdsDnsLookup = async () => [{ address: "169.254.169.254", family: 4 }];
const loopbackDnsLookup = async () => [{ address: "127.0.0.1", family: 4 }];
function createExpenseBranchingGraph() {
    const nodes = [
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
    const edges = [
        { source: "trigger_1", target: "cond_amount" },
        { source: "cond_amount", target: "approval_director", sourceHandle: "true" },
        { source: "approval_director", target: "webhook_zapier" },
        { source: "webhook_zapier", target: "notify_summary" },
        { source: "cond_amount", target: "action_auto_approve", sourceHandle: "false" },
        { source: "action_auto_approve", target: "notify_summary" },
    ];
    return { nodes, edges };
}
function buildTestExpressApp(user) {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    if (user) {
        app.use((req, _res, next) => {
            req.user = user;
            next();
        });
    }
    app.use("/api/workflows", workflows_routes_1.workflowsRouter);
    return app;
}
async function invokeApp(app, method, path, body) {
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
                headers: payload !== undefined
                    ? {
                        "Content-Type": "application/json",
                        "Content-Length": Buffer.byteLength(payload),
                    }
                    : {},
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
                    server.close(() => resolve({ status: res.statusCode || 500, json, text }));
                });
            });
            req.on("error", (err) => server.close(() => reject(err)));
            if (payload !== undefined)
                req.write(payload);
            req.end();
        });
    });
}
// ─── Tests ──────────────────────────────────────────────────────────
(0, vitest_1.describe)("Plan 4.1 — Visual Workflow DAG Engine & Unified iPaaS Hub", () => {
    (0, vitest_1.beforeEach)(() => {
        mockRulesStore.clear();
        mockLogsStore.length = 0;
        mockSettingsStore.clear();
        vitest_1.vi.clearAllMocks();
        workflow_dag_service_1.WorkflowDagService.resetDefaultInstance();
    });
    (0, vitest_1.afterEach)(() => {
        workflow_dag_service_1.WorkflowDagService.resetDefaultInstance();
    });
    // ── 1. Kahn's Topological Sort & Cycle Detection ─────────────────
    (0, vitest_1.describe)("validateDagGraph (Kahn's topological sort & cycle detection)", () => {
        (0, vitest_1.it)("accepts valid multi-branch diamond DAG and produces a valid topological order", () => {
            const { nodes, edges } = createExpenseBranchingGraph();
            const result = (0, workflow_dag_service_1.validateDagGraph)(nodes, edges);
            (0, vitest_1.expect)(result.valid).toBe(true);
            (0, vitest_1.expect)(result.nodeCount).toBe(6);
            (0, vitest_1.expect)(result.edgeCount).toBe(6);
            (0, vitest_1.expect)(result.triggerNodeIds).toEqual(["trigger_1"]);
            (0, vitest_1.expect)(result.unreachableNodeIds).toEqual([]);
            (0, vitest_1.expect)(result.topologicalOrder).toHaveLength(6);
            // Verify every edge (source -> target) respects topological precedence
            const indexOf = (id) => result.topologicalOrder.indexOf(id);
            for (const edge of edges) {
                (0, vitest_1.expect)(indexOf(edge.source)).toBeLessThan(indexOf(edge.target));
            }
            (0, vitest_1.expect)(indexOf("trigger_1")).toBe(0);
        });
        (0, vitest_1.it)("rejects self-loops with HTTP 400 WORKFLOW_CYCLE_DETECTED", () => {
            const nodes = [
                { id: "t1", type: "trigger", label: "Trigger" },
                { id: "a1", type: "action", label: "Self Loop Action" },
            ];
            const edges = [
                { source: "t1", target: "a1" },
                { source: "a1", target: "a1" },
            ];
            try {
                (0, workflow_dag_service_1.validateDagGraph)(nodes, edges);
                vitest_1.expect.unreachable("Expected self-loop cycle error");
            }
            catch (err) {
                (0, vitest_1.expect)(err).toBeInstanceOf(workflow_dag_service_1.WorkflowDagError);
                const dagErr = err;
                (0, vitest_1.expect)(dagErr.statusCode).toBe(400);
                (0, vitest_1.expect)(dagErr.code).toBe("WORKFLOW_CYCLE_DETECTED");
            }
        });
        (0, vitest_1.it)("rejects direct 2-node cycle with HTTP 400 WORKFLOW_CYCLE_DETECTED", () => {
            const nodes = [
                { id: "t1", type: "trigger", label: "Trigger" },
                { id: "a1", type: "action", label: "Action A" },
                { id: "a2", type: "action", label: "Action B" },
            ];
            const edges = [
                { source: "t1", target: "a1" },
                { source: "a1", target: "a2" },
                { source: "a2", target: "a1" },
            ];
            try {
                (0, workflow_dag_service_1.validateDagGraph)(nodes, edges);
                vitest_1.expect.unreachable("Expected direct cycle error");
            }
            catch (err) {
                (0, vitest_1.expect)(err).toBeInstanceOf(workflow_dag_service_1.WorkflowDagError);
                const dagErr = err;
                (0, vitest_1.expect)(dagErr.statusCode).toBe(400);
                (0, vitest_1.expect)(dagErr.code).toBe("WORKFLOW_CYCLE_DETECTED");
                (0, vitest_1.expect)(dagErr.details?.cycleNodes).toEqual(vitest_1.expect.arrayContaining(["a1", "a2"]));
            }
        });
        (0, vitest_1.it)("rejects indirect 3-node cycle and disconnected cycles with HTTP 400 WORKFLOW_CYCLE_DETECTED", () => {
            const indirectNodes = [
                { id: "t1", type: "trigger", label: "Start" },
                { id: "n1", type: "action", label: "Step 1" },
                { id: "n2", type: "delay", label: "Wait" },
                { id: "n3", type: "notification", label: "Alert" },
            ];
            const indirectEdges = [
                { source: "t1", target: "n1" },
                { source: "n1", target: "n2" },
                { source: "n2", target: "n3" },
                { source: "n3", target: "n1" },
            ];
            (0, vitest_1.expect)(() => (0, workflow_dag_service_1.validateDagGraph)(indirectNodes, indirectEdges)).toThrowError(workflow_dag_service_1.WorkflowDagError);
            try {
                (0, workflow_dag_service_1.validateDagGraph)(indirectNodes, indirectEdges);
            }
            catch (err) {
                (0, vitest_1.expect)(err.statusCode).toBe(400);
                (0, vitest_1.expect)(err.code).toBe("WORKFLOW_CYCLE_DETECTED");
            }
            // Disconnected cycle outside trigger reachability
            const disconnectedNodes = [
                { id: "t1", type: "trigger", label: "Start" },
                { id: "a1", type: "action", label: "Valid Action" },
                { id: "x1", type: "action", label: "Island 1" },
                { id: "x2", type: "action", label: "Island 2" },
            ];
            const disconnectedEdges = [
                { source: "t1", target: "a1" },
                { source: "x1", target: "x2" },
                { source: "x2", target: "x1" },
            ];
            try {
                (0, workflow_dag_service_1.validateDagGraph)(disconnectedNodes, disconnectedEdges);
                vitest_1.expect.unreachable("Expected disconnected cycle error");
            }
            catch (err) {
                (0, vitest_1.expect)(err.statusCode).toBe(400);
                (0, vitest_1.expect)(err.code).toBe("WORKFLOW_CYCLE_DETECTED");
            }
        });
        (0, vitest_1.it)("detects unreachable nodes and rejects missing trigger or broken edges", () => {
            const withUnreachable = (0, workflow_dag_service_1.validateDagGraph)([
                { id: "t1", type: "trigger", label: "Start" },
                { id: "a1", type: "action", label: "Connected" },
                { id: "orphan", type: "notification", label: "Orphan Alert" },
            ], [{ source: "t1", target: "a1" }]);
            (0, vitest_1.expect)(withUnreachable.valid).toBe(true);
            (0, vitest_1.expect)(withUnreachable.unreachableNodeIds).toEqual(["orphan"]);
            (0, vitest_1.expect)(withUnreachable.warnings.some((w) => w.includes("orphan"))).toBe(true);
            // Missing trigger
            (0, vitest_1.expect)(() => (0, workflow_dag_service_1.validateDagGraph)([{ id: "a1", type: "action", label: "No Trigger" }], [])).toThrowError(workflow_dag_service_1.WorkflowDagError);
            // Unknown edge target
            (0, vitest_1.expect)(() => (0, workflow_dag_service_1.validateDagGraph)([{ id: "t1", type: "trigger", label: "Start" }], [{ source: "t1", target: "missing_node" }])).toThrowError(workflow_dag_service_1.WorkflowDagError);
        });
    });
    // ── 2. Safe Dot-Path Resolver & Condition Operators ──────────────
    (0, vitest_1.describe)("Safe condition evaluator (dot-paths & operators, zero eval)", () => {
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
        (0, vitest_1.it)("resolves nested dot-paths with and without `payload.` prefix and blocks prototype keys", () => {
            (0, vitest_1.expect)((0, workflow_dag_service_1.resolveDotPath)(samplePayload, "payload.employee.salary")).toBe(125000);
            (0, vitest_1.expect)((0, workflow_dag_service_1.resolveDotPath)(samplePayload, "employee.salary")).toBe(125000);
            (0, vitest_1.expect)((0, workflow_dag_service_1.resolveDotPath)(samplePayload, "amount")).toBe(4500);
            (0, vitest_1.expect)((0, workflow_dag_service_1.resolveDotPath)(samplePayload, "items.0.sku")).toBe("LAP-01");
            (0, vitest_1.expect)((0, workflow_dag_service_1.resolveDotPath)(samplePayload, "__proto__.polluted")).toBeUndefined();
            (0, vitest_1.expect)((0, workflow_dag_service_1.resolveDotPath)(samplePayload, "employee.constructor.name")).toBeUndefined();
            (0, vitest_1.expect)((0, workflow_dag_service_1.resolveDotPath)(samplePayload, "payload.prototype")).toBeUndefined();
        });
        (0, vitest_1.it)("evaluates all 9 operators (eq, neq, gt, gte, lt, lte, contains, in, exists) accurately", () => {
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "payload.employee.department",
                operator: "eq",
                value: "Engineering",
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "employee.department",
                operator: "neq",
                value: "Sales",
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "payload.employee.salary",
                operator: "gt",
                value: 100000,
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "amount",
                operator: "gte",
                value: 4500,
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "amount",
                operator: "lt",
                value: 5000,
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "amount",
                operator: "lte",
                value: 4500,
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "note",
                operator: "contains",
                value: "hardware",
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "employee.tags",
                operator: "contains",
                value: "remote",
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "employee.department",
                operator: "in",
                value: ["Finance", "Engineering", "Operations"],
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "employee.name",
                operator: "exists",
                value: true,
            }).matched).toBe(true);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "employee.managerId",
                operator: "exists",
                value: true,
            }).matched).toBe(false);
            (0, vitest_1.expect)((0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                field: "employee.managerId",
                operator: "exists",
                value: false,
            }).matched).toBe(true);
        });
        (0, vitest_1.it)("supports compound AND / OR rules", () => {
            const andRes = (0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                combinator: "and",
                rules: [
                    { field: "employee.salary", operator: "gt", value: 100000 },
                    { field: "employee.department", operator: "eq", value: "Finance" },
                ],
            });
            (0, vitest_1.expect)(andRes.matched).toBe(false);
            const orRes = (0, workflow_dag_service_1.evaluateConditionConfig)(samplePayload, {
                combinator: "or",
                rules: [
                    { field: "employee.salary", operator: "gt", value: 100000 },
                    { field: "employee.department", operator: "eq", value: "Finance" },
                ],
            });
            (0, vitest_1.expect)(orRes.matched).toBe(true);
        });
    });
    // ── 3. Conditional Branching, Dry-Run Simulation & HMAC Signing ──
    (0, vitest_1.describe)("WorkflowDagService execution, dry-run simulation, and HMAC webhook delivery", () => {
        (0, vitest_1.it)("routes true vs false conditional branches strictly without executing skipped branches", async () => {
            const store = new workflow_dag_service_1.InMemoryWorkflowDagStore();
            const fetchMock = vitest_1.vi.fn();
            const service = new workflow_dag_service_1.WorkflowDagService({
                store,
                dnsLookup: publicDnsLookup,
                fetchImpl: fetchMock,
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
            const trueRun = await service.executeDag("tenant_alpha", dag.id, {
                expense: { id: "EXP-901", amount: 7500 },
                employee: { name: "Sara Ali", email: "sara@example.com" },
            }, { dryRun: true });
            (0, vitest_1.expect)(trueRun.dryRun).toBe(true);
            (0, vitest_1.expect)(trueRun.status).toBe("simulated");
            (0, vitest_1.expect)(fetchMock).not.toHaveBeenCalled();
            (0, vitest_1.expect)(trueRun.executedNodeIds).toEqual([
                "trigger_1",
                "cond_amount",
                "approval_director",
                "webhook_zapier",
                "notify_summary",
            ]);
            (0, vitest_1.expect)(trueRun.skippedNodeIds).toEqual(["action_auto_approve"]);
            const skippedStep = trueRun.steps.find((s) => s.nodeId === "action_auto_approve");
            (0, vitest_1.expect)(skippedStep?.status).toBe("skipped");
            (0, vitest_1.expect)(skippedStep?.reason).toBe("branch_not_taken");
            // Verify HMAC-SHA256 preview matches real signingSecret and zero plaintext secrets leak
            const webhookStep = trueRun.steps.find((s) => s.nodeId === "webhook_zapier");
            (0, vitest_1.expect)(webhookStep?.status).toBe("simulated");
            (0, vitest_1.expect)(webhookStep?.output?.httpDispatched).toBe(false);
            const previewSig = String(webhookStep?.output?.signature || "");
            const previewPayloadJson = JSON.stringify(webhookStep?.output?.payloadPreview);
            (0, vitest_1.expect)(previewSig.startsWith("sha256=")).toBe(true);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(previewPayloadJson, previewSig, signingSecret, "sha256")).toBe(true);
            const serializedTrueRun = JSON.stringify(trueRun);
            (0, vitest_1.expect)(serializedTrueRun).not.toContain(signingSecret);
            (0, vitest_1.expect)(serializedTrueRun).not.toContain(apiKey);
            (0, vitest_1.expect)(webhookStep?.output?.headersPreview?.Authorization).toContain("****...");
            // Case 2: Low value expense (< 5000) -> takes FALSE branch, SKIPS director approval & Zapier webhook
            const falseRun = await service.executeDag("tenant_alpha", dag.id, {
                expense: { id: "EXP-902", amount: 1200 },
                employee: { name: "Omar Farooq", email: "omar@example.com" },
            }, { dryRun: true });
            (0, vitest_1.expect)(falseRun.executedNodeIds).toEqual([
                "trigger_1",
                "cond_amount",
                "action_auto_approve",
                "notify_summary",
            ]);
            (0, vitest_1.expect)(falseRun.skippedNodeIds).toEqual(["approval_director", "webhook_zapier"]);
            const autoApproveStep = falseRun.steps.find((s) => s.nodeId === "action_auto_approve");
            (0, vitest_1.expect)(autoApproveStep?.output?.description).toBe("Auto-approved expense EXP-902 for Omar Farooq");
        });
        (0, vitest_1.it)("dispatches live HMAC-signed HTTP POST with redirect:error when dryRun is false", async () => {
            const store = new workflow_dag_service_1.InMemoryWorkflowDagStore();
            let capturedUrl = "";
            let capturedInit;
            const fetchMock = vitest_1.vi.fn(async (url, init) => {
                capturedUrl = String(url);
                capturedInit = init;
                return new Response(JSON.stringify({ ok: true }), { status: 200 });
            });
            const service = new workflow_dag_service_1.WorkflowDagService({
                store,
                dnsLookup: publicDnsLookup,
                fetchImpl: fetchMock,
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
            const liveRun = await service.executeDag("tenant_beta", dag.id, { payrollRunId: "PR-2026-12", totalNet: 85000 }, { dryRun: false });
            (0, vitest_1.expect)(liveRun.status).toBe("completed");
            (0, vitest_1.expect)(liveRun.dryRun).toBe(false);
            (0, vitest_1.expect)(fetchMock).toHaveBeenCalledTimes(1);
            (0, vitest_1.expect)(capturedUrl).toBe("https://n8n.example.com/webhook/hrms-payroll");
            (0, vitest_1.expect)(capturedInit?.method).toBe("POST");
            (0, vitest_1.expect)(capturedInit?.redirect).toBe("error");
            const sentHeaders = capturedInit?.headers;
            const sentBody = String(capturedInit?.body || "");
            (0, vitest_1.expect)(sentHeaders["Authorization"]).toBe(`Bearer ${apiKey}`);
            (0, vitest_1.expect)((0, ssrf_guard_service_1.verifyHmacSignature)(sentBody, sentHeaders["X-N8N-Signature"], signingSecret, "sha256")).toBe(true);
            // Persisted run trace must never contain plaintext secrets
            const persistedRuns = await service.listRuns("tenant_beta", dag.id);
            (0, vitest_1.expect)(persistedRuns).toHaveLength(1);
            (0, vitest_1.expect)(JSON.stringify(persistedRuns)).not.toContain(signingSecret);
            (0, vitest_1.expect)(JSON.stringify(persistedRuns)).not.toContain(apiKey);
        });
    });
    // ── 4. Unified iPaaS Hub Vault Encryption, SSRF Guard & Isolation ─
    (0, vitest_1.describe)("Unified iPaaS connectors (Vault encryption, SSRF guard, tenant isolation)", () => {
        (0, vitest_1.it)("catalogs all 5 unified iPaaS providers with signature headers and schemas", () => {
            const keys = workflow_dag_service_1.IPAAS_CONNECTOR_CATALOG.map((c) => c.providerKey);
            (0, vitest_1.expect)(keys).toEqual(["zapier", "n8n", "make", "pabbly_connect", "custom_webhook"]);
            for (const entry of workflow_dag_service_1.IPAAS_CONNECTOR_CATALOG) {
                (0, vitest_1.expect)(entry.defaultSignatureHeader).toBeTruthy();
                (0, vitest_1.expect)(entry.secretSchema.length).toBeGreaterThanOrEqual(2);
            }
        });
        (0, vitest_1.it)("encrypts secrets via CredentialVaultService, returns masked reads, and preserves secrets on masked updates", async () => {
            const store = new workflow_dag_service_1.InMemoryWorkflowDagStore();
            const service = new workflow_dag_service_1.WorkflowDagService({ store, dnsLookup: publicDnsLookup });
            const rawSigningSecret = "whsec_top_secret_signing_value_443322";
            const rawApiKey = "sk_live_make_integration_secret_776655";
            const saved = await service.saveIpaasConnector("tenant_vault", "make", {
                webhookUrl: "https://hook.eu1.make.com/abc123def456",
                signingSecret: rawSigningSecret,
                apiKey: rawApiKey,
                enabled: true,
            });
            // Public response must be masked and omit ciphertext
            (0, vitest_1.expect)(saved.configured).toBe(true);
            (0, vitest_1.expect)(saved.hasSigningSecret).toBe(true);
            (0, vitest_1.expect)(saved.hasApiKey).toBe(true);
            (0, vitest_1.expect)(saved.signingSecretMasked).toBe("whsec_****...3322");
            (0, vitest_1.expect)(saved.apiKeyMasked).toBe("sk_live_****...6655");
            (0, vitest_1.expect)(saved.encryptedSecrets).toBeUndefined();
            (0, vitest_1.expect)(JSON.stringify(saved)).not.toContain(rawSigningSecret);
            (0, vitest_1.expect)(JSON.stringify(saved)).not.toContain(rawApiKey);
            // Raw persisted store record must contain AES-256-GCM v1 envelope and zero plaintext secrets
            const rawPersisted = store.getRawSerializedConnectors("tenant_vault");
            (0, vitest_1.expect)(rawPersisted).not.toContain(rawSigningSecret);
            (0, vitest_1.expect)(rawPersisted).not.toContain(rawApiKey);
            const storedRecords = await store.loadIpaasConnectors("tenant_vault");
            (0, vitest_1.expect)(credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(storedRecords[0].encryptedSecrets)).toBe(true);
            // Cross-tenant Vault AAD decryption attempt must fail cryptographically
            (0, vitest_1.expect)(() => credential_vault_service_1.CredentialVaultService.decryptJson("tenant_attacker", "workflow_ipaas:make", storedRecords[0].encryptedSecrets)).toThrow();
            // Re-saving with masked placeholder must keep original secrets intact
            const updated = await service.saveIpaasConnector("tenant_vault", "make", {
                webhookUrl: "https://hook.eu2.make.com/rotated-url",
                signingSecret: saved.signingSecretMasked,
                apiKey: saved.apiKeyMasked,
                enabled: true,
            });
            (0, vitest_1.expect)(updated.webhookUrl).toBe("https://hook.eu2.make.com/rotated-url");
            (0, vitest_1.expect)(updated.signingSecretMasked).toBe("whsec_****...3322");
            (0, vitest_1.expect)(updated.apiKeyMasked).toBe("sk_live_****...6655");
        });
        (0, vitest_1.it)("blocks SSRF URLs (IMDS 169.254.169.254, loopback 127.0.0.1, localhost, private IPs, DNS rebinding)", async () => {
            const store = new workflow_dag_service_1.InMemoryWorkflowDagStore();
            const service = new workflow_dag_service_1.WorkflowDagService({ store, dnsLookup: publicDnsLookup });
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
                await (0, vitest_1.expect)(service.saveIpaasConnector("tenant_sec", "zapier", { webhookUrl: badUrl })).rejects.toMatchObject({
                    statusCode: 400,
                    code: "WORKFLOW_SSRF_BLOCKED",
                });
            }
            // DNS rebinding to cloud metadata IP or loopback IP must also be blocked
            const rebindingImdsService = new workflow_dag_service_1.WorkflowDagService({ store, dnsLookup: imdsDnsLookup });
            await (0, vitest_1.expect)(rebindingImdsService.saveIpaasConnector("tenant_sec", "pabbly_connect", {
                webhookUrl: "https://evil-rebind.example.com/hook",
            })).rejects.toMatchObject({
                statusCode: 400,
                code: "WORKFLOW_SSRF_BLOCKED",
            });
            const rebindingLoopbackService = new workflow_dag_service_1.WorkflowDagService({
                store,
                dnsLookup: loopbackDnsLookup,
            });
            await (0, vitest_1.expect)(rebindingLoopbackService.saveIpaasConnector("tenant_sec", "custom_webhook", {
                webhookUrl: "https://loopback-rebind.example.com/hook",
            })).rejects.toMatchObject({
                statusCode: 400,
                code: "WORKFLOW_SSRF_BLOCKED",
            });
        });
        (0, vitest_1.it)("enforces strict cross-tenant isolation for DAGs, runs, and iPaaS connectors", async () => {
            const store = new workflow_dag_service_1.InMemoryWorkflowDagStore();
            const service = new workflow_dag_service_1.WorkflowDagService({ store, dnsLookup: publicDnsLookup });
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
            (0, vitest_1.expect)(await service.listDags("tenant_B")).toEqual([]);
            (0, vitest_1.expect)(await service.getDag("tenant_B", dagA.id)).toBeNull();
            (0, vitest_1.expect)(await service.deleteDag("tenant_B", dagA.id)).toBe(false);
            (0, vitest_1.expect)(await service.listRuns("tenant_B", dagA.id)).toEqual([]);
            const connectorsB = await service.listIpaasConnectors("tenant_B");
            const zapierB = connectorsB.find((c) => c.providerKey === "zapier");
            (0, vitest_1.expect)(zapierB?.configured).toBe(false);
            (0, vitest_1.expect)(zapierB?.webhookUrl).toBeNull();
            (0, vitest_1.expect)(zapierB?.signingSecretMasked).toBe("");
        });
        (0, vitest_1.it)("persists DAGs and iPaaS connectors via PrismaWorkflowDagStore using Setting group `workflow_dag`", async () => {
            const prismaStore = new workflow_dag_service_1.PrismaWorkflowDagStore();
            const service = new workflow_dag_service_1.WorkflowDagService({ store: prismaStore, dnsLookup: publicDnsLookup });
            const savedDag = await service.saveDag("tenant_prisma", {
                name: "Prisma Stored DAG",
                nodes: [
                    { id: "t1", type: "trigger", label: "Start" },
                    { id: "a1", type: "action", label: "Finish" },
                ],
                edges: [{ source: "t1", target: "a1" }],
            });
            (0, vitest_1.expect)(mockPrisma.setting.upsert).toHaveBeenCalledWith(vitest_1.expect.objectContaining({
                create: vitest_1.expect.objectContaining({
                    scope: "TENANT",
                    scopeId: "tenant_prisma",
                    group: workflow_dag_service_1.WORKFLOW_DAG_SETTING_GROUP,
                }),
            }));
            const reloaded = await service.getDag("tenant_prisma", savedDag.id);
            (0, vitest_1.expect)(reloaded?.id).toBe(savedDag.id);
            (0, vitest_1.expect)(reloaded?.name).toBe("Prisma Stored DAG");
        });
    });
    // ── 5. Express Router Integration Tests & Backward Compatibility ──
    (0, vitest_1.describe)("Express workflowsRouter (/dags/*, /ipaas/*, and legacy /rules & /logs preservation)", () => {
        (0, vitest_1.it)("supports DAG validation (HTTP 400 on cycle), CRUD, dry-run simulation, live execution, and runs listing", async () => {
            const store = new workflow_dag_service_1.InMemoryWorkflowDagStore();
            const fetchMock = vitest_1.vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));
            workflow_dag_service_1.WorkflowDagService.configureDefaultInstance({
                store,
                dnsLookup: publicDnsLookup,
                fetchImpl: fetchMock,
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
            (0, vitest_1.expect)(cyclicValidate.status).toBe(400);
            (0, vitest_1.expect)(cyclicValidate.json.code).toBe("WORKFLOW_CYCLE_DETECTED");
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
            (0, vitest_1.expect)(cyclicCreate.status).toBe(400);
            (0, vitest_1.expect)(cyclicCreate.json.code).toBe("WORKFLOW_CYCLE_DETECTED");
            // 3. Configure Zapier connector with Vault encryption
            const rawSecret = "whsec_router_test_secret_11223344";
            const zapierRes = await invokeApp(app, "PUT", "/api/workflows/ipaas/connectors/zapier", {
                webhookUrl: "https://hooks.zapier.com/hooks/catch/999/router-test/",
                signingSecret: rawSecret,
                apiKey: "sk_live_router_api_key_55667788",
                enabled: true,
            });
            (0, vitest_1.expect)(zapierRes.status).toBe(200);
            (0, vitest_1.expect)(zapierRes.json.connector.configured).toBe(true);
            (0, vitest_1.expect)(zapierRes.json.connector.signingSecretMasked).toBe("whsec_****...3344");
            (0, vitest_1.expect)(zapierRes.text).not.toContain(rawSecret);
            (0, vitest_1.expect)(zapierRes.text).not.toContain("sk_live_router_api_key_55667788");
            // 4. Create valid branching DAG -> HTTP 201
            const graph = createExpenseBranchingGraph();
            const createRes = await invokeApp(app, "POST", "/api/workflows/dags", {
                name: "HTTP Expense Branching DAG",
                triggerEvent: "expense.submitted",
                ...graph,
            });
            (0, vitest_1.expect)(createRes.status).toBe(201);
            const dagId = createRes.json.dag.id;
            (0, vitest_1.expect)(dagId).toBeTruthy();
            // 5. GET /dags and GET /dags/:id
            const listRes = await invokeApp(app, "GET", "/api/workflows/dags");
            (0, vitest_1.expect)(listRes.status).toBe(200);
            (0, vitest_1.expect)(listRes.json.count).toBe(1);
            const getRes = await invokeApp(app, "GET", `/api/workflows/dags/${dagId}`);
            (0, vitest_1.expect)(getRes.status).toBe(200);
            (0, vitest_1.expect)(getRes.json.dag.name).toBe("HTTP Expense Branching DAG");
            // 6. PUT /dags/:id
            const updateRes = await invokeApp(app, "PUT", `/api/workflows/dags/${dagId}`, {
                name: "HTTP Expense Branching DAG v2",
            });
            (0, vitest_1.expect)(updateRes.status).toBe(200);
            (0, vitest_1.expect)(updateRes.json.dag.version).toBe(2);
            // 7. POST /dags/:id/simulate (dry-run -> HTTP 200, no external HTTP, masked secrets)
            const simRes = await invokeApp(app, "POST", `/api/workflows/dags/${dagId}/simulate`, {
                payload: {
                    expense: { id: "EXP-500", amount: 9000 },
                    employee: { name: "Nadia", email: "nadia@example.com" },
                },
            });
            (0, vitest_1.expect)(simRes.status).toBe(200);
            (0, vitest_1.expect)(simRes.json.dryRun).toBe(true);
            (0, vitest_1.expect)(simRes.json.run.executedNodeIds).toContain("webhook_zapier");
            (0, vitest_1.expect)(simRes.json.run.skippedNodeIds).toEqual(["action_auto_approve"]);
            (0, vitest_1.expect)(fetchMock).not.toHaveBeenCalled();
            (0, vitest_1.expect)(simRes.text).not.toContain(rawSecret);
            // 8. POST /dags/:id/execute (live -> HTTP 200, invokes fetchMock)
            const execRes = await invokeApp(app, "POST", `/api/workflows/dags/${dagId}/execute`, {
                payload: {
                    expense: { id: "EXP-501", amount: 9500 },
                    employee: { name: "Nadia", email: "nadia@example.com" },
                },
            });
            (0, vitest_1.expect)(execRes.status).toBe(200);
            (0, vitest_1.expect)(execRes.json.dryRun).toBe(false);
            (0, vitest_1.expect)(execRes.json.run.status).toBe("completed");
            (0, vitest_1.expect)(fetchMock).toHaveBeenCalledTimes(1);
            // 9. GET /dags/:id/runs -> returns both simulated and live runs
            const runsRes = await invokeApp(app, "GET", `/api/workflows/dags/${dagId}/runs`);
            (0, vitest_1.expect)(runsRes.status).toBe(200);
            (0, vitest_1.expect)(runsRes.json.count).toBe(2);
            // 10. Cross-tenant isolation via HTTP router
            const otherTenantApp = buildTestExpressApp({
                userId: "user_other",
                tenantId: "tenant_http_2",
                roles: ["admin"],
            });
            const crossGet = await invokeApp(otherTenantApp, "GET", `/api/workflows/dags/${dagId}`);
            (0, vitest_1.expect)(crossGet.status).toBe(404);
            // 11. DELETE /dags/:id
            const delRes = await invokeApp(app, "DELETE", `/api/workflows/dags/${dagId}`);
            (0, vitest_1.expect)(delRes.status).toBe(200);
            (0, vitest_1.expect)(delRes.json.success).toBe(true);
        });
        (0, vitest_1.it)("blocks SSRF URLs with HTTP 400 on PUT /api/workflows/ipaas/connectors/zapier and returns masked reads on GET", async () => {
            const store = new workflow_dag_service_1.InMemoryWorkflowDagStore();
            workflow_dag_service_1.WorkflowDagService.configureDefaultInstance({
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
            (0, vitest_1.expect)(imdsBlock.status).toBe(400);
            (0, vitest_1.expect)(imdsBlock.json.code).toBe("WORKFLOW_SSRF_BLOCKED");
            const loopbackBlock = await invokeApp(app, "PUT", "/api/workflows/ipaas/connectors/zapier", {
                webhookUrl: "http://127.0.0.1/admin",
            });
            (0, vitest_1.expect)(loopbackBlock.status).toBe(400);
            (0, vitest_1.expect)(loopbackBlock.json.code).toBe("WORKFLOW_SSRF_BLOCKED");
            // Valid save + GET masked list
            const secretVal = "whsec_http_list_masked_99887766";
            const okPut = await invokeApp(app, "PUT", "/api/workflows/ipaas/connectors/zapier", {
                webhookUrl: "https://hooks.zapier.com/hooks/catch/555/safe/",
                signingSecret: secretVal,
            });
            (0, vitest_1.expect)(okPut.status).toBe(200);
            const listConnectors = await invokeApp(app, "GET", "/api/workflows/ipaas/connectors");
            (0, vitest_1.expect)(listConnectors.status).toBe(200);
            (0, vitest_1.expect)(listConnectors.json.count).toBe(5);
            (0, vitest_1.expect)(listConnectors.text).not.toContain(secretVal);
            const zapier = listConnectors.json.connectors.find((c) => c.providerKey === "zapier");
            (0, vitest_1.expect)(zapier.configured).toBe(true);
            (0, vitest_1.expect)(zapier.signingSecretMasked).toBe("whsec_****...7766");
        });
        (0, vitest_1.it)("preserves 100% backward compatibility on all existing /api/workflows/rules* and /api/workflows/logs routes", async () => {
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
            (0, vitest_1.expect)(createRule.status).toBe(201);
            (0, vitest_1.expect)(createRule.json.name).toBe("Legacy Expense Escalation");
            (0, vitest_1.expect)(createRule.json.executionCount).toBe(0);
            const ruleId = createRule.json.id;
            // GET /rules
            const listRules = await invokeApp(app, "GET", "/api/workflows/rules");
            (0, vitest_1.expect)(listRules.status).toBe(200);
            (0, vitest_1.expect)(Array.isArray(listRules.json)).toBe(true);
            (0, vitest_1.expect)(listRules.json).toHaveLength(1);
            (0, vitest_1.expect)(listRules.json[0].id).toBe(ruleId);
            // PUT /rules/:id
            const updateRule = await invokeApp(app, "PUT", `/api/workflows/rules/${ruleId}`, {
                name: "Legacy Expense Escalation Updated",
                isActive: false,
            });
            (0, vitest_1.expect)(updateRule.status).toBe(200);
            (0, vitest_1.expect)(updateRule.json.name).toBe("Legacy Expense Escalation Updated");
            (0, vitest_1.expect)(updateRule.json.isActive).toBe(false);
            // POST /rules/:id/trigger
            const triggerRule = await invokeApp(app, "POST", `/api/workflows/rules/${ruleId}/trigger`, {
                entityDetails: "Test Expense #42",
            });
            (0, vitest_1.expect)(triggerRule.status).toBe(200);
            (0, vitest_1.expect)(triggerRule.json.success).toBe(true);
            (0, vitest_1.expect)(triggerRule.json.log.entityDetails).toBe("Test Expense #42");
            // GET /logs
            const listLogs = await invokeApp(app, "GET", "/api/workflows/logs");
            (0, vitest_1.expect)(listLogs.status).toBe(200);
            (0, vitest_1.expect)(Array.isArray(listLogs.json)).toBe(true);
            (0, vitest_1.expect)(listLogs.json).toHaveLength(1);
            (0, vitest_1.expect)(listLogs.json[0].ruleId).toBe(ruleId);
            // DELETE /rules/:id
            const deleteRule = await invokeApp(app, "DELETE", `/api/workflows/rules/${ruleId}`);
            (0, vitest_1.expect)(deleteRule.status).toBe(200);
            (0, vitest_1.expect)(deleteRule.json).toEqual({ success: true });
        });
    });
});
