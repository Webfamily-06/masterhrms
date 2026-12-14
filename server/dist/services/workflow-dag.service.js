"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkflowDagService = exports.InMemoryWorkflowDagStore = exports.PrismaWorkflowDagStore = exports.ALLOWED_CONDITION_OPERATORS = exports.ALLOWED_NODE_TYPES = exports.IPAAS_CONNECTOR_CATALOG = exports.WorkflowDagError = exports.WORKFLOW_IPAAS_CONNECTORS_SETTING_KEY = exports.WORKFLOW_DAG_RUNS_SETTING_KEY = exports.WORKFLOW_DAGS_SETTING_KEY = exports.WORKFLOW_DAG_SETTING_GROUP = void 0;
exports.getIpaasCatalogEntry = getIpaasCatalogEntry;
exports.resolveDotPath = resolveDotPath;
exports.evaluateConditionRule = evaluateConditionRule;
exports.evaluateConditionConfig = evaluateConditionConfig;
exports.validateDagGraph = validateDagGraph;
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../prisma");
const credential_vault_service_1 = require("./security/credential-vault.service");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
/**
 * MASTERHRMS — Visual Workflow DAG Engine & Unified iPaaS Connector Hub
 *
 * Consolidates WorkDo's fragmented automation & iPaaS add-ons
 * (`Workflow Automation`, `Webhook`, `Zapier`, `n8n`, `Pabbly Connect`,
 * `Make`, `Custom Alert`, `Reminder`) into a single cycle-safe multi-step
 * Directed Acyclic Graph (DAG) workflow engine with:
 *  - Kahn's topological sort validation (HTTP 400 `WORKFLOW_CYCLE_DETECTED` on any cycle)
 *  - Safe zero-eval dot-path conditional branching (`eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `in`, `exists`)
 *  - Dry-run simulation & live execution with full step-by-step sanitized traces
 *  - Vault-encrypted (`CredentialVaultService` AES-256-GCM with tenant+provider AAD) iPaaS connectors
 *  - SSRF-guarded (`assertSafeOutboundUrl`) & HMAC-SHA256-signed outbound webhook dispatch
 */
exports.WORKFLOW_DAG_SETTING_GROUP = "workflow_dag";
exports.WORKFLOW_DAGS_SETTING_KEY = "workflow_dags";
exports.WORKFLOW_DAG_RUNS_SETTING_KEY = "workflow_dag_runs";
exports.WORKFLOW_IPAAS_CONNECTORS_SETTING_KEY = "workflow_ipaas_connectors";
const MAX_PERSISTED_RUNS_PER_TENANT = 200;
const IPAAS_HTTP_TIMEOUT_MS = 10_000;
const FORBIDDEN_PATH_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);
const SENSITIVE_HEADER_PATTERN = /(secret|token|key|auth|password|cookie|signature)/i;
class WorkflowDagError extends Error {
    statusCode;
    status;
    code;
    details;
    constructor(message, statusCode = 400, code = "WORKFLOW_VALIDATION_ERROR", details) {
        super(message);
        this.name = "WorkflowDagError";
        this.statusCode = statusCode;
        this.status = statusCode;
        this.code = code;
        this.details = details;
        Object.setPrototypeOf(this, WorkflowDagError.prototype);
    }
}
exports.WorkflowDagError = WorkflowDagError;
exports.IPAAS_CONNECTOR_CATALOG = Object.freeze([
    {
        providerKey: "zapier",
        name: "Zapier",
        description: "Connect Master HRMS workflow triggers and DAG steps to Zapier Catch Hooks with HMAC-SHA256 signatures and SSRF egress protection.",
        category: "ipaas",
        defaultSignatureHeader: "X-MasterHRMS-Signature",
        signatureAlgorithm: "hmac-sha256",
        signaturePrefix: "sha256=",
        defaultAuthHeader: "Authorization",
        replacesWorkdoSkus: ["Zapier", "Webhook"],
        secretSchema: [
            {
                key: "signingSecret",
                label: "HMAC Signing Secret",
                required: false,
                secret: true,
                placeholder: "whsec_...",
            },
            {
                key: "apiKey",
                label: "Zapier API / Bearer Key",
                required: false,
                secret: true,
                placeholder: "Optional bearer token sent in Authorization header",
            },
        ],
        headerSchema: [
            {
                key: "X-Zapier-Event",
                label: "Zapier Event Tag",
                required: false,
                placeholder: "hrms.workflow.event",
            },
        ],
        docsUrl: "https://zapier.com/apps/webhook/integrations",
    },
    {
        providerKey: "n8n",
        name: "n8n",
        description: "Trigger self-hosted or cloud n8n Webhook nodes from conditional HRMS DAG branches with encrypted API credentials and signed payloads.",
        category: "ipaas",
        defaultSignatureHeader: "X-N8N-Signature",
        signatureAlgorithm: "hmac-sha256",
        signaturePrefix: "sha256=",
        defaultAuthHeader: "Authorization",
        replacesWorkdoSkus: ["n8n", "Webhook"],
        secretSchema: [
            {
                key: "signingSecret",
                label: "HMAC Signing Secret",
                required: false,
                secret: true,
                placeholder: "whsec_...",
            },
            {
                key: "apiKey",
                label: "n8n Header Auth / API Key",
                required: false,
                secret: true,
                placeholder: "n8n_api_...",
            },
        ],
        headerSchema: [
            {
                key: "X-N8N-Webhook-Id",
                label: "n8n Webhook Identifier",
                required: false,
                placeholder: "workflow-node-id",
            },
        ],
        docsUrl: "https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.webhook/",
    },
    {
        providerKey: "make",
        name: "Make (Integromat)",
        description: "Dispatch real-time HR, Payroll, and Operations DAG events to Make Custom Webhooks and multi-step Scenarios.",
        category: "ipaas",
        defaultSignatureHeader: "X-Make-Signature",
        signatureAlgorithm: "hmac-sha256",
        signaturePrefix: "sha256=",
        defaultAuthHeader: "Authorization",
        replacesWorkdoSkus: ["Make", "Webhook"],
        secretSchema: [
            {
                key: "signingSecret",
                label: "HMAC Signing Secret",
                required: false,
                secret: true,
                placeholder: "whsec_...",
            },
            {
                key: "apiKey",
                label: "Make API Token",
                required: false,
                secret: true,
                placeholder: "Optional Make scenario token",
            },
        ],
        headerSchema: [
            {
                key: "X-Make-Scenario",
                label: "Make Scenario Label",
                required: false,
                placeholder: "hr-onboarding-sync",
            },
        ],
        docsUrl: "https://www.make.com/en/help/tools/webhooks",
    },
    {
        providerKey: "pabbly_connect",
        name: "Pabbly Connect",
        description: "Push structured Master HRMS DAG outputs into Pabbly Connect Webhook triggers with deterministic HMAC-SHA256 verification.",
        category: "ipaas",
        defaultSignatureHeader: "X-Pabbly-Signature",
        signatureAlgorithm: "hmac-sha256",
        signaturePrefix: "sha256=",
        defaultAuthHeader: "Authorization",
        replacesWorkdoSkus: ["Pabbly Connect", "Webhook"],
        secretSchema: [
            {
                key: "signingSecret",
                label: "HMAC Signing Secret",
                required: false,
                secret: true,
                placeholder: "whsec_...",
            },
            {
                key: "apiKey",
                label: "Pabbly Bearer Key",
                required: false,
                secret: true,
                placeholder: "Optional bearer token",
            },
        ],
        headerSchema: [
            {
                key: "X-Pabbly-Source",
                label: "Pabbly Workflow Source",
                required: false,
                placeholder: "master-hrms",
            },
        ],
        docsUrl: "https://www.pabbly.com/connect/integrations/webhook/",
    },
    {
        providerKey: "custom_webhook",
        name: "Custom Webhook",
        description: "Enterprise-grade generic HTTPS webhook endpoint with SSRF DNS-rebinding defense, Vault-encrypted secrets, and HMAC-SHA256 signing.",
        category: "webhook",
        defaultSignatureHeader: "X-MasterHRMS-Signature",
        signatureAlgorithm: "hmac-sha256",
        signaturePrefix: "sha256=",
        defaultAuthHeader: "Authorization",
        replacesWorkdoSkus: ["Webhook", "Workflow Automation", "Custom Alert", "Reminder"],
        secretSchema: [
            {
                key: "signingSecret",
                label: "HMAC Signing Secret",
                required: false,
                secret: true,
                placeholder: "whsec_...",
            },
            {
                key: "apiKey",
                label: "Bearer API Key",
                required: false,
                secret: true,
                placeholder: "Optional Authorization bearer key",
            },
        ],
        headerSchema: [
            {
                key: "X-MasterHRMS-Source",
                label: "Custom Source Header",
                required: false,
                placeholder: "master-hrms-dag",
            },
        ],
        docsUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview",
    },
]);
const IPAAS_CATALOG_MAP = new Map(exports.IPAAS_CONNECTOR_CATALOG.map((entry) => [entry.providerKey, entry]));
function getIpaasCatalogEntry(providerKey) {
    const normalized = String(providerKey || "").trim().toLowerCase();
    const entry = IPAAS_CATALOG_MAP.get(normalized);
    if (!entry) {
        throw new WorkflowDagError(`Unsupported iPaaS provider '${providerKey}'. Supported providers: ${exports.IPAAS_CONNECTOR_CATALOG.map((p) => p.providerKey).join(", ")}.`, 400, "WORKFLOW_IPAAS_UNKNOWN_PROVIDER");
    }
    return entry;
}
exports.ALLOWED_NODE_TYPES = new Set([
    "trigger",
    "condition",
    "action",
    "notification",
    "approval",
    "delay",
    "ipaas_webhook",
]);
exports.ALLOWED_CONDITION_OPERATORS = new Set([
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "contains",
    "in",
    "exists",
]);
function getDb() {
    return prisma_1.rawPrisma || prisma_1.prisma;
}
/**
 * Durable PostgreSQL persistence backed by tenant-scoped Prisma `Setting` rows
 * (`scope: "TENANT"`, `scopeId: tenantId`, `group: "workflow_dag"`).
 */
class PrismaWorkflowDagStore {
    async readSettingArray(tenantId, key, field) {
        const db = getDb();
        const setting = await db.setting.findFirst({
            where: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.WORKFLOW_DAG_SETTING_GROUP,
                key,
            },
        });
        const raw = setting?.valueJson;
        if (Array.isArray(raw))
            return raw;
        if (raw && typeof raw === "object" && Array.isArray(raw[field])) {
            return raw[field];
        }
        return [];
    }
    async writeSettingArray(tenantId, key, field, items, isSecret, actorId) {
        const db = getDb();
        const payload = {
            schemaVersion: 1,
            updatedAt: new Date().toISOString(),
            [field]: items,
        };
        await db.setting.upsert({
            where: {
                scope_scopeId_key: {
                    scope: "TENANT",
                    scopeId: tenantId,
                    key,
                },
            },
            create: {
                scope: "TENANT",
                scopeId: tenantId,
                group: exports.WORKFLOW_DAG_SETTING_GROUP,
                key,
                valueType: "json",
                valueJson: payload,
                isSecret,
                updatedBy: actorId || null,
            },
            update: {
                group: exports.WORKFLOW_DAG_SETTING_GROUP,
                valueJson: payload,
                isSecret,
                updatedBy: actorId || null,
            },
        });
    }
    async loadDags(tenantId) {
        return this.readSettingArray(tenantId, exports.WORKFLOW_DAGS_SETTING_KEY, "dags");
    }
    async saveDags(tenantId, dags, actorId) {
        await this.writeSettingArray(tenantId, exports.WORKFLOW_DAGS_SETTING_KEY, "dags", dags, false, actorId);
    }
    async loadRuns(tenantId) {
        return this.readSettingArray(tenantId, exports.WORKFLOW_DAG_RUNS_SETTING_KEY, "runs");
    }
    async saveRuns(tenantId, runs, actorId) {
        await this.writeSettingArray(tenantId, exports.WORKFLOW_DAG_RUNS_SETTING_KEY, "runs", runs, false, actorId);
    }
    async loadIpaasConnectors(tenantId) {
        return this.readSettingArray(tenantId, exports.WORKFLOW_IPAAS_CONNECTORS_SETTING_KEY, "connectors");
    }
    async saveIpaasConnectors(tenantId, connectors, actorId) {
        await this.writeSettingArray(tenantId, exports.WORKFLOW_IPAAS_CONNECTORS_SETTING_KEY, "connectors", connectors, true, actorId);
    }
}
exports.PrismaWorkflowDagStore = PrismaWorkflowDagStore;
/**
 * Injectable serialized in-memory store for fast DB-free Vitest unit & integration tests.
 * Stores serialized JSON per tenant to guarantee mutation & cross-tenant isolation.
 */
class InMemoryWorkflowDagStore {
    dagsByTenant = new Map();
    runsByTenant = new Map();
    connectorsByTenant = new Map();
    async loadDags(tenantId) {
        const raw = this.dagsByTenant.get(tenantId);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    }
    async saveDags(tenantId, dags) {
        this.dagsByTenant.set(tenantId, JSON.stringify(dags));
    }
    async loadRuns(tenantId) {
        const raw = this.runsByTenant.get(tenantId);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    }
    async saveRuns(tenantId, runs) {
        this.runsByTenant.set(tenantId, JSON.stringify(runs));
    }
    async loadIpaasConnectors(tenantId) {
        const raw = this.connectorsByTenant.get(tenantId);
        if (!raw)
            return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    }
    async saveIpaasConnectors(tenantId, connectors) {
        this.connectorsByTenant.set(tenantId, JSON.stringify(connectors));
    }
    /** Inspection helper for security tests proving secrets are encrypted at rest. */
    getRawSerializedConnectors(tenantId) {
        return this.connectorsByTenant.get(tenantId) || "";
    }
    clear() {
        this.dagsByTenant.clear();
        this.runsByTenant.clear();
        this.connectorsByTenant.clear();
    }
}
exports.InMemoryWorkflowDagStore = InMemoryWorkflowDagStore;
// ─── Safe Dot-Path & Condition Evaluation (Zero eval / new Function) ─
function assertTenantId(tenantId) {
    if (typeof tenantId !== "string") {
        throw new WorkflowDagError("Valid tenantId is required.", 403, "WORKFLOW_TENANT_REQUIRED");
    }
    const clean = tenantId.trim();
    if (!clean || clean === "default") {
        throw new WorkflowDagError("Forbidden: Valid workspace tenantId is required.", 403, "WORKFLOW_TENANT_REQUIRED");
    }
    return clean;
}
function traverseSegments(root, segments) {
    let current = root;
    for (const segment of segments) {
        if (!segment || FORBIDDEN_PATH_SEGMENTS.has(segment)) {
            return undefined;
        }
        if (current === null || current === undefined) {
            return undefined;
        }
        if (Array.isArray(current)) {
            if (!/^(0|[1-9][0-9]*)$/.test(segment)) {
                return undefined;
            }
            const idx = Number.parseInt(segment, 10);
            current = idx >= 0 && idx < current.length ? current[idx] : undefined;
            continue;
        }
        if (typeof current === "object") {
            if (!Object.prototype.hasOwnProperty.call(current, segment)) {
                return undefined;
            }
            current = current[segment];
            continue;
        }
        return undefined;
    }
    return current;
}
/**
 * Safely resolves nested dot-paths (e.g. `payload.employee.salary`, `employee.salary`,
 * `amount`, `items.0.sku`) without ever calling `eval` or `new Function`.
 * Blocks prototype-chain traversal (`__proto__`, `constructor`, `prototype`).
 */
function resolveDotPath(payload, dotPath) {
    if (!payload || typeof payload !== "object" || typeof dotPath !== "string") {
        return undefined;
    }
    const trimmed = dotPath.trim();
    if (!trimmed)
        return undefined;
    const segments = trimmed.split(".").map((s) => s.trim());
    if (segments.some((s) => !s || FORBIDDEN_PATH_SEGMENTS.has(s))) {
        return undefined;
    }
    // First attempt direct resolution against payload
    const direct = traverseSegments(payload, segments);
    if (direct !== undefined) {
        return direct;
    }
    // Support optional `payload.` root alias when caller supplies flat trigger payload
    if (segments[0] === "payload" &&
        segments.length > 1 &&
        !Object.prototype.hasOwnProperty.call(payload, "payload")) {
        return traverseSegments(payload, segments.slice(1));
    }
    return undefined;
}
function toFiniteNumber(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
        return value;
    }
    if (typeof value === "string") {
        const trimmed = value.trim();
        if (trimmed.length === 0)
            return null;
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
}
function evaluateEquality(actual, expected) {
    if (actual === expected)
        return true;
    if (typeof actual === "number" && typeof expected === "string") {
        const numExpected = toFiniteNumber(expected);
        return numExpected !== null && actual === numExpected;
    }
    if (typeof expected === "number" && typeof actual === "string") {
        const numActual = toFiniteNumber(actual);
        return numActual !== null && numActual === expected;
    }
    return false;
}
function evaluateConditionRule(payload, rule) {
    if (!rule || typeof rule.field !== "string" || !rule.field.trim()) {
        throw new WorkflowDagError("Condition rule must specify a non-empty dot-path field.", 400, "WORKFLOW_INVALID_GRAPH");
    }
    if (!exports.ALLOWED_CONDITION_OPERATORS.has(rule.operator)) {
        throw new WorkflowDagError(`Unsupported condition operator '${String(rule.operator)}'.`, 400, "WORKFLOW_INVALID_GRAPH");
    }
    const actual = resolveDotPath(payload, rule.field);
    const expected = rule.value;
    let matched = false;
    switch (rule.operator) {
        case "eq":
            matched = evaluateEquality(actual, expected);
            break;
        case "neq":
            matched = !evaluateEquality(actual, expected);
            break;
        case "gt": {
            const a = toFiniteNumber(actual);
            const b = toFiniteNumber(expected);
            matched = a !== null && b !== null && a > b;
            break;
        }
        case "gte": {
            const a = toFiniteNumber(actual);
            const b = toFiniteNumber(expected);
            matched = a !== null && b !== null && a >= b;
            break;
        }
        case "lt": {
            const a = toFiniteNumber(actual);
            const b = toFiniteNumber(expected);
            matched = a !== null && b !== null && a < b;
            break;
        }
        case "lte": {
            const a = toFiniteNumber(actual);
            const b = toFiniteNumber(expected);
            matched = a !== null && b !== null && a <= b;
            break;
        }
        case "contains": {
            if (Array.isArray(actual)) {
                matched = actual.some((item) => evaluateEquality(item, expected));
            }
            else if (typeof actual === "string" && expected !== null && expected !== undefined) {
                const needle = String(expected);
                matched = rule.caseSensitive
                    ? actual.includes(needle)
                    : actual.toLowerCase().includes(needle.toLowerCase());
            }
            else {
                matched = false;
            }
            break;
        }
        case "in": {
            if (Array.isArray(expected)) {
                matched = expected.some((item) => evaluateEquality(actual, item));
            }
            else if (typeof expected === "string" && actual !== null && actual !== undefined) {
                const candidates = expected.split(",").map((s) => s.trim());
                matched = candidates.some((item) => evaluateEquality(actual, item));
            }
            else {
                matched = false;
            }
            break;
        }
        case "exists": {
            const doesExist = actual !== undefined && actual !== null;
            matched = expected === false ? !doesExist : doesExist;
            break;
        }
    }
    return {
        field: rule.field,
        operator: rule.operator,
        expected,
        actual,
        matched,
    };
}
function extractConditionRules(config) {
    const cfg = (config || {});
    const combinator = cfg.combinator === "or" ? "or" : "and";
    if (Array.isArray(cfg.rules) && cfg.rules.length > 0) {
        return { combinator, rules: cfg.rules };
    }
    if (typeof cfg.field === "string" && cfg.field.trim() && cfg.operator) {
        return {
            combinator,
            rules: [
                {
                    field: cfg.field,
                    operator: cfg.operator,
                    value: cfg.value,
                    caseSensitive: cfg.caseSensitive,
                },
            ],
        };
    }
    throw new WorkflowDagError("Condition node requires either `field` + `operator` or a non-empty `rules` array.", 400, "WORKFLOW_INVALID_GRAPH");
}
function evaluateConditionConfig(payload, config) {
    const { combinator, rules } = extractConditionRules(config);
    const evaluations = rules.map((rule) => evaluateConditionRule(payload, rule));
    const matched = combinator === "or"
        ? evaluations.some((ev) => ev.matched)
        : evaluations.every((ev) => ev.matched);
    return {
        matched,
        combinator,
        evaluations,
    };
}
function interpolateTemplate(template, payload) {
    return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, pathKey) => {
        const val = resolveDotPath(payload, pathKey);
        if (val === undefined || val === null)
            return "";
        if (typeof val === "object")
            return JSON.stringify(val);
        return String(val);
    });
}
// ─── Kahn's Algorithm DAG Validation ────────────────────────────────
function normalizeBranchHandle(edge) {
    const raw = (edge.sourceHandle ?? edge.label ?? "").toString().trim().toLowerCase();
    if (raw === "true" || raw === "yes" || raw === "pass" || raw === "matched" || raw === "on_true") {
        return "true";
    }
    if (raw === "false" || raw === "no" || raw === "fail" || raw === "else" || raw === "unmatched" || raw === "on_false") {
        return "false";
    }
    return "default";
}
/**
 * Validates a workflow graph structure and computes a deterministic topological order
 * using Kahn's algorithm.
 *
 * Guarantees:
 *  - At least one `trigger` node exists
 *  - Every edge references existing `source` and `target` nodes
 *  - Zero self-loops and zero direct/indirect cycles (throws HTTP 400 `WORKFLOW_CYCLE_DETECTED`)
 *  - Identifies unreachable nodes from trigger roots and condition branch warnings
 */
function validateDagGraph(nodes, edges) {
    if (!Array.isArray(nodes) || nodes.length === 0) {
        throw new WorkflowDagError("Workflow DAG must contain at least one node.", 400, "WORKFLOW_INVALID_GRAPH");
    }
    if (!Array.isArray(edges)) {
        throw new WorkflowDagError("Workflow DAG edges must be an array.", 400, "WORKFLOW_INVALID_GRAPH");
    }
    const nodeMap = new Map();
    const triggerNodeIds = [];
    for (const node of nodes) {
        if (!node || typeof node !== "object") {
            throw new WorkflowDagError("Workflow DAG contains a malformed node.", 400, "WORKFLOW_INVALID_GRAPH");
        }
        const nodeId = typeof node.id === "string" ? node.id.trim() : "";
        if (!nodeId) {
            throw new WorkflowDagError("Every workflow DAG node must have a non-empty id.", 400, "WORKFLOW_INVALID_GRAPH");
        }
        if (nodeMap.has(nodeId)) {
            throw new WorkflowDagError(`Duplicate workflow DAG node id '${nodeId}'.`, 400, "WORKFLOW_INVALID_GRAPH");
        }
        if (!exports.ALLOWED_NODE_TYPES.has(node.type)) {
            throw new WorkflowDagError(`Node '${nodeId}' has unsupported type '${String(node.type)}'.`, 400, "WORKFLOW_INVALID_GRAPH");
        }
        if (node.type === "trigger") {
            triggerNodeIds.push(nodeId);
        }
        if (node.type === "condition") {
            const { rules } = extractConditionRules(node.config);
            for (const r of rules) {
                if (!r || typeof r.field !== "string" || !r.field.trim()) {
                    throw new WorkflowDagError(`Condition node '${nodeId}' has a rule with an empty field path.`, 400, "WORKFLOW_INVALID_GRAPH");
                }
                if (!exports.ALLOWED_CONDITION_OPERATORS.has(r.operator)) {
                    throw new WorkflowDagError(`Condition node '${nodeId}' has unsupported operator '${String(r.operator)}'.`, 400, "WORKFLOW_INVALID_GRAPH");
                }
            }
        }
        nodeMap.set(nodeId, node);
    }
    if (triggerNodeIds.length === 0) {
        throw new WorkflowDagError("Workflow DAG must contain at least one 'trigger' node.", 400, "WORKFLOW_INVALID_GRAPH");
    }
    const inDegree = new Map();
    const adjacency = new Map();
    const outgoingEdgesByNode = new Map();
    for (const nodeId of nodeMap.keys()) {
        inDegree.set(nodeId, 0);
        adjacency.set(nodeId, []);
        outgoingEdgesByNode.set(nodeId, []);
    }
    for (const edge of edges) {
        if (!edge || typeof edge !== "object") {
            throw new WorkflowDagError("Workflow DAG contains a malformed edge.", 400, "WORKFLOW_INVALID_GRAPH");
        }
        const source = typeof edge.source === "string" ? edge.source.trim() : "";
        const target = typeof edge.target === "string" ? edge.target.trim() : "";
        if (!source || !target) {
            throw new WorkflowDagError("Every workflow DAG edge must specify non-empty source and target node IDs.", 400, "WORKFLOW_INVALID_GRAPH");
        }
        if (!nodeMap.has(source)) {
            throw new WorkflowDagError(`Edge source node '${source}' does not exist in workflow DAG.`, 400, "WORKFLOW_INVALID_GRAPH");
        }
        if (!nodeMap.has(target)) {
            throw new WorkflowDagError(`Edge target node '${target}' does not exist in workflow DAG.`, 400, "WORKFLOW_INVALID_GRAPH");
        }
        if (source === target) {
            throw new WorkflowDagError(`Cycle detected: self-loop on node '${source}' is not permitted in a workflow DAG.`, 400, "WORKFLOW_CYCLE_DETECTED", { cycleNodes: [source], selfLoop: true });
        }
        adjacency.get(source).push(target);
        outgoingEdgesByNode.get(source).push(edge);
        inDegree.set(target, (inDegree.get(target) || 0) + 1);
    }
    // Kahn's topological sort — seed triggers with in-degree 0 first for deterministic execution order
    const queue = [];
    for (const node of nodes) {
        if (node.type === "trigger" && inDegree.get(node.id) === 0) {
            queue.push(node.id);
        }
    }
    for (const node of nodes) {
        if (node.type !== "trigger" && inDegree.get(node.id) === 0) {
            queue.push(node.id);
        }
    }
    const topologicalOrder = [];
    let cursor = 0;
    while (cursor < queue.length) {
        const currentId = queue[cursor++];
        topologicalOrder.push(currentId);
        const neighbors = adjacency.get(currentId) || [];
        for (const nextId of neighbors) {
            const nextDegree = (inDegree.get(nextId) || 0) - 1;
            inDegree.set(nextId, nextDegree);
            if (nextDegree === 0) {
                queue.push(nextId);
            }
        }
    }
    if (topologicalOrder.length !== nodeMap.size) {
        const cycleNodes = Array.from(inDegree.entries())
            .filter(([, deg]) => deg > 0)
            .map(([id]) => id);
        throw new WorkflowDagError(`Cycle detected in workflow DAG involving nodes: ${cycleNodes.join(", ")}.`, 400, "WORKFLOW_CYCLE_DETECTED", { cycleNodes });
    }
    // Reachability BFS from all trigger nodes
    const reachable = new Set(triggerNodeIds);
    const bfsQueue = [...triggerNodeIds];
    let bfsCursor = 0;
    while (bfsCursor < bfsQueue.length) {
        const curr = bfsQueue[bfsCursor++];
        for (const target of adjacency.get(curr) || []) {
            if (!reachable.has(target)) {
                reachable.add(target);
                bfsQueue.push(target);
            }
        }
    }
    const unreachableNodeIds = [];
    const warnings = [];
    for (const node of nodes) {
        if (!reachable.has(node.id)) {
            unreachableNodeIds.push(node.id);
            warnings.push(`Node '${node.id}' (${node.label || node.type}) is unreachable from any trigger node.`);
        }
        if (node.type === "condition") {
            const outs = outgoingEdgesByNode.get(node.id) || [];
            const handles = new Set(outs.map(normalizeBranchHandle));
            if (!handles.has("true") && !handles.has("default")) {
                warnings.push(`Condition node '${node.id}' has no outgoing 'true' branch.`);
            }
            if (!handles.has("false")) {
                warnings.push(`Condition node '${node.id}' has no outgoing 'false' branch.`);
            }
        }
    }
    return {
        valid: true,
        topologicalOrder,
        triggerNodeIds,
        unreachableNodeIds,
        warnings,
        nodeCount: nodes.length,
        edgeCount: edges.length,
    };
}
// ─── Header & Secret Helpers ────────────────────────────────────────
function sanitizeCustomHeaders(raw) {
    if (!raw || typeof raw !== "object")
        return {};
    const cleaned = {};
    for (const [k, v] of Object.entries(raw)) {
        const key = String(k || "").trim();
        const val = String(v ?? "").trim();
        if (!key || !/^[A-Za-z0-9-]+$/.test(key)) {
            throw new WorkflowDagError(`Invalid custom header name '${key}'. Only alphanumeric characters and hyphens are allowed.`, 400, "WORKFLOW_VALIDATION_ERROR");
        }
        if (/[\r\n\0]/.test(val)) {
            throw new WorkflowDagError(`Invalid header value for '${key}': control characters are prohibited.`, 400, "WORKFLOW_VALIDATION_ERROR");
        }
        cleaned[key] = val;
    }
    return cleaned;
}
function isMaskedPlaceholder(value) {
    if (!value)
        return false;
    const trimmed = value.trim();
    return trimmed === "****" || trimmed.startsWith("****...") || trimmed.includes("****...");
}
function maskHeadersForPreview(headers) {
    const safe = {};
    for (const [key, value] of Object.entries(headers)) {
        if (key.toLowerCase() === "authorization") {
            if (value.startsWith("Bearer ")) {
                safe[key] = `Bearer ${credential_vault_service_1.CredentialVaultService.maskSecret(value.slice(7))}`;
            }
            else {
                safe[key] = credential_vault_service_1.CredentialVaultService.maskSecret(value);
            }
        }
        else if (SENSITIVE_HEADER_PATTERN.test(key) &&
            !key.toLowerCase().endsWith("-signature")) {
            safe[key] = credential_vault_service_1.CredentialVaultService.maskSecret(value);
        }
        else {
            safe[key] = value;
        }
    }
    return safe;
}
function vaultNamespaceForProvider(providerKey) {
    return `workflow_ipaas:${providerKey}`;
}
function normalizeDagNodes(nodes) {
    return nodes.map((n) => ({
        id: n.id.trim(),
        type: n.type,
        label: (n.label && n.label.trim()) || `${n.type}:${n.id.trim()}`,
        ...(n.position ? { position: { x: Number(n.position.x) || 0, y: Number(n.position.y) || 0 } } : {}),
        config: n.config && typeof n.config === "object" ? { ...n.config } : {},
    }));
}
function normalizeDagEdges(edges) {
    return edges.map((e, idx) => ({
        id: e.id?.trim() || `edge_${idx + 1}_${e.source.trim()}_${e.target.trim()}`,
        source: e.source.trim(),
        target: e.target.trim(),
        ...(e.sourceHandle !== undefined ? { sourceHandle: e.sourceHandle } : {}),
        ...(e.label !== undefined ? { label: e.label } : {}),
    }));
}
class WorkflowDagService {
    static defaultInstance = null;
    store;
    dnsLookup;
    fetchImpl;
    vaultKeyOptions;
    allowHttpInDev;
    nodeEnv;
    constructor(options = {}) {
        this.store = options.store ?? new PrismaWorkflowDagStore();
        this.dnsLookup = options.dnsLookup;
        this.fetchImpl = options.fetchImpl;
        this.vaultKeyOptions = options.vaultKeyOptions;
        this.allowHttpInDev = options.allowHttpInDev ?? false;
        this.nodeEnv = options.nodeEnv;
    }
    static getDefaultInstance() {
        if (!WorkflowDagService.defaultInstance) {
            WorkflowDagService.defaultInstance = new WorkflowDagService();
        }
        return WorkflowDagService.defaultInstance;
    }
    static configureDefaultInstance(options) {
        WorkflowDagService.defaultInstance = new WorkflowDagService(options);
        return WorkflowDagService.defaultInstance;
    }
    static resetDefaultInstance() {
        WorkflowDagService.defaultInstance = null;
    }
    buildSsrfOptions(overrideDnsLookup) {
        return {
            allowHttpInDev: this.allowHttpInDev,
            nodeEnv: this.nodeEnv,
            dnsLookup: overrideDnsLookup ?? this.dnsLookup,
        };
    }
    async assertSafeUrl(rawUrl, overrideDnsLookup) {
        try {
            return await (0, ssrf_guard_service_1.assertSafeOutboundUrl)(rawUrl, this.buildSsrfOptions(overrideDnsLookup));
        }
        catch (err) {
            if (err instanceof ssrf_guard_service_1.SsrfGuardError) {
                throw new WorkflowDagError(err.message, 400, "WORKFLOW_SSRF_BLOCKED", {
                    ssrfReason: err.code,
                });
            }
            throw err;
        }
    }
    // ── DAG CRUD ──────────────────────────────────────────────────────
    async listDags(tenantId) {
        const cleanTenantId = assertTenantId(tenantId);
        const dags = await this.store.loadDags(cleanTenantId);
        return dags
            .filter((d) => d.tenantId === cleanTenantId)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    async getDag(tenantId, dagId) {
        const cleanTenantId = assertTenantId(tenantId);
        const cleanId = String(dagId || "").trim();
        if (!cleanId)
            return null;
        const dags = await this.store.loadDags(cleanTenantId);
        return dags.find((d) => d.id === cleanId && d.tenantId === cleanTenantId) || null;
    }
    async saveDag(tenantId, input, actorId) {
        const cleanTenantId = assertTenantId(tenantId);
        const name = typeof input?.name === "string" ? input.name.trim() : "";
        if (!name) {
            throw new WorkflowDagError("Workflow DAG name is required.", 400, "WORKFLOW_VALIDATION_ERROR");
        }
        const nodes = normalizeDagNodes(input.nodes);
        const edges = normalizeDagEdges(input.edges);
        const validation = validateDagGraph(nodes, edges);
        const existingList = await this.store.loadDags(cleanTenantId);
        const now = new Date().toISOString();
        const targetId = input.id?.trim() || `dag_${crypto_1.default.randomUUID()}`;
        const existingIdx = existingList.findIndex((d) => d.id === targetId && d.tenantId === cleanTenantId);
        const existing = existingIdx >= 0 ? existingList[existingIdx] : null;
        const saved = {
            id: targetId,
            tenantId: cleanTenantId,
            name,
            description: input.description !== undefined ? String(input.description).trim() : existing?.description,
            triggerEvent: typeof input.triggerEvent === "string" && input.triggerEvent.trim()
                ? input.triggerEvent.trim()
                : existing?.triggerEvent || "workflow.manual",
            isActive: input.isActive !== undefined ? Boolean(input.isActive) : existing?.isActive ?? true,
            version: existing ? existing.version + 1 : 1,
            nodes,
            edges,
            topologicalOrder: validation.topologicalOrder,
            createdAt: existing?.createdAt || now,
            updatedAt: now,
            createdBy: existing?.createdBy ?? actorId ?? null,
            updatedBy: actorId ?? null,
        };
        const nextList = [...existingList];
        if (existingIdx >= 0) {
            nextList[existingIdx] = saved;
        }
        else {
            nextList.unshift(saved);
        }
        await this.store.saveDags(cleanTenantId, nextList, actorId);
        return saved;
    }
    async updateDag(tenantId, dagId, input, actorId) {
        const cleanTenantId = assertTenantId(tenantId);
        const existing = await this.getDag(cleanTenantId, dagId);
        if (!existing) {
            throw new WorkflowDagError(`Workflow DAG '${dagId}' not found.`, 404, "WORKFLOW_DAG_NOT_FOUND");
        }
        return this.saveDag(cleanTenantId, {
            id: existing.id,
            name: input.name !== undefined ? input.name : existing.name,
            description: input.description !== undefined ? input.description : existing.description,
            triggerEvent: input.triggerEvent !== undefined ? input.triggerEvent : existing.triggerEvent,
            isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
            nodes: input.nodes !== undefined ? input.nodes : existing.nodes,
            edges: input.edges !== undefined ? input.edges : existing.edges,
        }, actorId);
    }
    async deleteDag(tenantId, dagId, actorId) {
        const cleanTenantId = assertTenantId(tenantId);
        const cleanId = String(dagId || "").trim();
        const existingList = await this.store.loadDags(cleanTenantId);
        const filtered = existingList.filter((d) => !(d.id === cleanId && d.tenantId === cleanTenantId));
        if (filtered.length === existingList.length) {
            return false;
        }
        await this.store.saveDags(cleanTenantId, filtered, actorId);
        return true;
    }
    // ── iPaaS Connector Hub (Vault Encrypted + SSRF Guarded) ─────────
    toPublicConnector(catalog, stored) {
        return {
            providerKey: catalog.providerKey,
            name: stored?.name || catalog.name,
            description: catalog.description,
            category: catalog.category,
            enabled: stored?.enabled ?? false,
            configured: Boolean(stored && stored.webhookUrl),
            webhookUrl: stored?.webhookUrl ?? null,
            signatureHeader: stored?.signatureHeader || catalog.defaultSignatureHeader,
            signatureAlgorithm: catalog.signatureAlgorithm,
            signaturePrefix: catalog.signaturePrefix,
            customHeaders: stored?.customHeaders ? { ...stored.customHeaders } : {},
            hasSigningSecret: Boolean(stored?.hasSigningSecret),
            hasApiKey: Boolean(stored?.hasApiKey),
            signingSecretMasked: stored?.signingSecretMasked || "",
            apiKeyMasked: stored?.apiKeyMasked || "",
            replacesWorkdoSkus: catalog.replacesWorkdoSkus,
            secretSchema: catalog.secretSchema,
            headerSchema: catalog.headerSchema,
            docsUrl: catalog.docsUrl,
            updatedAt: stored?.updatedAt ?? null,
        };
    }
    async listIpaasConnectors(tenantId) {
        const cleanTenantId = assertTenantId(tenantId);
        const storedList = await this.store.loadIpaasConnectors(cleanTenantId);
        const byProvider = new Map(storedList
            .filter((c) => c.tenantId === cleanTenantId)
            .map((c) => [c.providerKey, c]));
        return exports.IPAAS_CONNECTOR_CATALOG.map((catalog) => this.toPublicConnector(catalog, byProvider.get(catalog.providerKey)));
    }
    async getIpaasConnector(tenantId, providerKey) {
        const cleanTenantId = assertTenantId(tenantId);
        const catalog = getIpaasCatalogEntry(providerKey);
        const storedList = await this.store.loadIpaasConnectors(cleanTenantId);
        const stored = storedList.find((c) => c.providerKey === catalog.providerKey && c.tenantId === cleanTenantId);
        return this.toPublicConnector(catalog, stored);
    }
    async saveIpaasConnector(tenantId, providerKey, input, actorId, overrideDnsLookup) {
        const cleanTenantId = assertTenantId(tenantId);
        const catalog = getIpaasCatalogEntry(providerKey);
        const rawUrl = typeof input?.webhookUrl === "string" ? input.webhookUrl.trim() : "";
        if (!rawUrl) {
            throw new WorkflowDagError("iPaaS connector webhookUrl is required.", 400, "WORKFLOW_VALIDATION_ERROR");
        }
        // Strict SSRF validation before persisting connector
        const safeUrl = await this.assertSafeUrl(rawUrl, overrideDnsLookup);
        const signatureHeader = typeof input.signatureHeader === "string" && input.signatureHeader.trim()
            ? input.signatureHeader.trim()
            : catalog.defaultSignatureHeader;
        if (!/^[A-Za-z0-9-]+$/.test(signatureHeader)) {
            throw new WorkflowDagError(`Invalid signatureHeader '${signatureHeader}'.`, 400, "WORKFLOW_VALIDATION_ERROR");
        }
        const customHeaders = sanitizeCustomHeaders(input.customHeaders);
        const existingList = await this.store.loadIpaasConnectors(cleanTenantId);
        const existingIdx = existingList.findIndex((c) => c.providerKey === catalog.providerKey && c.tenantId === cleanTenantId);
        const existing = existingIdx >= 0 ? existingList[existingIdx] : null;
        const vaultNamespace = vaultNamespaceForProvider(catalog.providerKey);
        let existingSecrets = {};
        if (existing?.encryptedSecrets && credential_vault_service_1.CredentialVaultService.isEncryptedEnvelope(existing.encryptedSecrets)) {
            existingSecrets = credential_vault_service_1.CredentialVaultService.decryptJson(cleanTenantId, vaultNamespace, existing.encryptedSecrets, this.vaultKeyOptions);
        }
        let resolvedSigningSecret;
        if (typeof input.signingSecret === "string" &&
            input.signingSecret.trim().length > 0 &&
            !isMaskedPlaceholder(input.signingSecret)) {
            resolvedSigningSecret = input.signingSecret.trim();
        }
        else if (existingSecrets.signingSecret) {
            resolvedSigningSecret = existingSecrets.signingSecret;
        }
        else {
            resolvedSigningSecret = `whsec_${crypto_1.default.randomBytes(24).toString("hex")}`;
        }
        let resolvedApiKey;
        if (typeof input.apiKey === "string") {
            const trimmedApiKey = input.apiKey.trim();
            if (trimmedApiKey.length === 0) {
                resolvedApiKey = undefined;
            }
            else if (isMaskedPlaceholder(trimmedApiKey)) {
                resolvedApiKey = existingSecrets.apiKey;
            }
            else {
                resolvedApiKey = trimmedApiKey;
            }
        }
        else {
            resolvedApiKey = existingSecrets.apiKey;
        }
        const secretBundle = {
            signingSecret: resolvedSigningSecret,
            ...(resolvedApiKey ? { apiKey: resolvedApiKey } : {}),
        };
        const encryptedSecrets = credential_vault_service_1.CredentialVaultService.encryptJson(cleanTenantId, vaultNamespace, secretBundle, this.vaultKeyOptions);
        const storedRecord = {
            providerKey: catalog.providerKey,
            tenantId: cleanTenantId,
            name: typeof input.name === "string" && input.name.trim()
                ? input.name.trim()
                : existing?.name || catalog.name,
            enabled: input.enabled !== undefined ? Boolean(input.enabled) : existing?.enabled ?? true,
            webhookUrl: safeUrl.url,
            signatureHeader,
            customHeaders,
            encryptedSecrets,
            hasSigningSecret: Boolean(resolvedSigningSecret),
            hasApiKey: Boolean(resolvedApiKey),
            signingSecretMasked: credential_vault_service_1.CredentialVaultService.maskSecret(resolvedSigningSecret, {
                preserveKnownPrefix: true,
            }),
            apiKeyMasked: resolvedApiKey
                ? credential_vault_service_1.CredentialVaultService.maskSecret(resolvedApiKey, { preserveKnownPrefix: true })
                : "",
            updatedAt: new Date().toISOString(),
            updatedBy: actorId ?? null,
        };
        const nextList = [...existingList];
        if (existingIdx >= 0) {
            nextList[existingIdx] = storedRecord;
        }
        else {
            nextList.push(storedRecord);
        }
        await this.store.saveIpaasConnectors(cleanTenantId, nextList, actorId);
        return this.toPublicConnector(catalog, storedRecord);
    }
    async resolveConnectorForExecution(tenantId, providerKey) {
        const storedList = await this.store.loadIpaasConnectors(tenantId);
        const stored = storedList.find((c) => c.providerKey === providerKey && c.tenantId === tenantId);
        if (!stored)
            return null;
        const secrets = credential_vault_service_1.CredentialVaultService.decryptJson(tenantId, vaultNamespaceForProvider(providerKey), stored.encryptedSecrets, this.vaultKeyOptions);
        return { stored, secrets };
    }
    // ── DAG Execution & Dry-Run Simulation ────────────────────────────
    async executeDag(tenantId, dagId, triggerPayload = {}, options = {}) {
        const cleanTenantId = assertTenantId(tenantId);
        const dag = await this.getDag(cleanTenantId, dagId);
        if (!dag) {
            throw new WorkflowDagError(`Workflow DAG '${dagId}' not found.`, 404, "WORKFLOW_DAG_NOT_FOUND");
        }
        // Re-verify topological ordering on execution (defense-in-depth)
        const validation = validateDagGraph(dag.nodes, dag.edges);
        const dryRun = Boolean(options.dryRun);
        const payload = triggerPayload && typeof triggerPayload === "object" ? triggerPayload : {};
        const runId = `run_${crypto_1.default.randomUUID()}`;
        const runStartMs = Date.now();
        const runStartedAt = new Date(runStartMs).toISOString();
        const nodeById = new Map(dag.nodes.map((n) => [n.id, n]));
        const outgoingEdges = new Map();
        for (const node of dag.nodes) {
            outgoingEdges.set(node.id, []);
        }
        for (const edge of dag.edges) {
            outgoingEdges.get(edge.source)?.push(edge);
        }
        const activeNodeIds = new Set(validation.triggerNodeIds);
        const unreachableSet = new Set(validation.unreachableNodeIds);
        const steps = [];
        const executedNodeIds = [];
        const skippedNodeIds = [];
        const failedNodeIds = [];
        for (const nodeId of validation.topologicalOrder) {
            const node = nodeById.get(nodeId);
            const stepStartMs = Date.now();
            const stepStartedAt = new Date(stepStartMs).toISOString();
            if (!activeNodeIds.has(nodeId)) {
                const finishedAt = new Date().toISOString();
                skippedNodeIds.push(nodeId);
                steps.push({
                    nodeId: node.id,
                    nodeType: node.type,
                    label: node.label,
                    status: "skipped",
                    reason: unreachableSet.has(nodeId) ? "unreachable_from_trigger" : "branch_not_taken",
                    startedAt: stepStartedAt,
                    finishedAt,
                    durationMs: 0,
                });
                continue;
            }
            const outs = outgoingEdges.get(nodeId) || [];
            if (node.type === "trigger") {
                const activatedTargets = outs.map((e) => e.target);
                for (const target of activatedTargets)
                    activeNodeIds.add(target);
                const stepEndMs = Date.now();
                executedNodeIds.push(node.id);
                steps.push({
                    nodeId: node.id,
                    nodeType: node.type,
                    label: node.label,
                    status: "executed",
                    activatedTargets,
                    output: {
                        triggerEvent: String(node.config?.triggerEvent || dag.triggerEvent),
                        payloadKeys: Object.keys(payload),
                    },
                    startedAt: stepStartedAt,
                    finishedAt: new Date(stepEndMs).toISOString(),
                    durationMs: stepEndMs - stepStartMs,
                });
                continue;
            }
            if (node.type === "condition") {
                const evalResult = evaluateConditionConfig(payload, node.config);
                const branchTaken = evalResult.matched ? "true" : "false";
                const activatedTargets = [];
                const skippedTargets = [];
                for (const edge of outs) {
                    const handle = normalizeBranchHandle(edge);
                    const edgeMatches = branchTaken === "true"
                        ? handle === "true" || handle === "default"
                        : handle === "false";
                    if (edgeMatches) {
                        activeNodeIds.add(edge.target);
                        activatedTargets.push(edge.target);
                    }
                    else {
                        skippedTargets.push(edge.target);
                    }
                }
                const stepEndMs = Date.now();
                executedNodeIds.push(node.id);
                steps.push({
                    nodeId: node.id,
                    nodeType: node.type,
                    label: node.label,
                    status: "executed",
                    branchTaken,
                    activatedTargets,
                    skippedTargets,
                    output: {
                        matched: evalResult.matched,
                        combinator: evalResult.combinator,
                        evaluations: evalResult.evaluations,
                    },
                    startedAt: stepStartedAt,
                    finishedAt: new Date(stepEndMs).toISOString(),
                    durationMs: stepEndMs - stepStartMs,
                });
                continue;
            }
            if (node.type === "ipaas_webhook") {
                try {
                    const webhookOutput = await this.executeIpaasWebhookNode({
                        tenantId: cleanTenantId,
                        dag,
                        runId,
                        node,
                        payload,
                        dryRun,
                        fetchImpl: options.fetchImpl,
                        dnsLookup: options.dnsLookup,
                    });
                    const activatedTargets = outs.map((e) => e.target);
                    for (const target of activatedTargets)
                        activeNodeIds.add(target);
                    const stepEndMs = Date.now();
                    executedNodeIds.push(node.id);
                    steps.push({
                        nodeId: node.id,
                        nodeType: node.type,
                        label: node.label,
                        status: dryRun ? "simulated" : "executed",
                        activatedTargets,
                        output: webhookOutput,
                        startedAt: stepStartedAt,
                        finishedAt: new Date(stepEndMs).toISOString(),
                        durationMs: stepEndMs - stepStartMs,
                    });
                }
                catch (err) {
                    // Propagate explicit SSRF security blocks in dryRun or live immediately as 400
                    if (err instanceof WorkflowDagError && err.code === "WORKFLOW_SSRF_BLOCKED") {
                        throw err;
                    }
                    const stepEndMs = Date.now();
                    failedNodeIds.push(node.id);
                    steps.push({
                        nodeId: node.id,
                        nodeType: node.type,
                        label: node.label,
                        status: "failed",
                        error: err?.message || "iPaaS webhook execution failed.",
                        startedAt: stepStartedAt,
                        finishedAt: new Date(stepEndMs).toISOString(),
                        durationMs: stepEndMs - stepStartMs,
                    });
                }
                continue;
            }
            // Built-in action / notification / approval / delay nodes
            const nodeOutput = this.executeBuiltinNode(node, payload, dryRun);
            const activatedTargets = outs.map((e) => e.target);
            for (const target of activatedTargets)
                activeNodeIds.add(target);
            const stepEndMs = Date.now();
            executedNodeIds.push(node.id);
            steps.push({
                nodeId: node.id,
                nodeType: node.type,
                label: node.label,
                status: dryRun ? "simulated" : "executed",
                activatedTargets,
                output: nodeOutput,
                startedAt: stepStartedAt,
                finishedAt: new Date(stepEndMs).toISOString(),
                durationMs: stepEndMs - stepStartMs,
            });
        }
        const runEndMs = Date.now();
        const runStatus = failedNodeIds.length > 0 ? "failed" : dryRun ? "simulated" : "completed";
        const run = {
            id: runId,
            tenantId: cleanTenantId,
            dagId: dag.id,
            dagName: dag.name,
            dagVersion: dag.version,
            triggerEvent: dag.triggerEvent,
            dryRun,
            status: runStatus,
            topologicalOrder: validation.topologicalOrder,
            executedNodeIds,
            skippedNodeIds,
            failedNodeIds,
            steps,
            startedAt: runStartedAt,
            finishedAt: new Date(runEndMs).toISOString(),
            durationMs: runEndMs - runStartMs,
            triggeredBy: options.actorId ?? null,
        };
        const existingRuns = await this.store.loadRuns(cleanTenantId);
        const nextRuns = [run, ...existingRuns].slice(0, MAX_PERSISTED_RUNS_PER_TENANT);
        await this.store.saveRuns(cleanTenantId, nextRuns, options.actorId);
        return run;
    }
    executeBuiltinNode(node, payload, dryRun) {
        const cfg = node.config || {};
        if (node.type === "notification") {
            const channel = String(cfg.channel || "in_app");
            const rawRecipient = String(cfg.recipient || cfg.to || "hr_admin");
            const rawSubject = String(cfg.subject || node.label);
            const rawMessage = String(cfg.message || cfg.template || "");
            return {
                channel,
                recipient: interpolateTemplate(rawRecipient, payload),
                subject: interpolateTemplate(rawSubject, payload),
                message: interpolateTemplate(rawMessage, payload),
                dispatched: !dryRun,
            };
        }
        if (node.type === "approval") {
            return {
                approverRole: String(cfg.approverRole || "MANAGER"),
                approverUserId: cfg.approverUserId ? String(cfg.approverUserId) : null,
                slaHours: Math.max(1, Number(cfg.slaHours) || 24),
                escalationAction: String(cfg.escalationAction || "notify_hr"),
                approvalQueued: !dryRun,
            };
        }
        if (node.type === "delay") {
            const durationMinutes = Math.max(0, Number(cfg.durationMinutes) || 0);
            const durationSeconds = cfg.durationSeconds !== undefined
                ? Math.max(0, Number(cfg.durationSeconds) || 0)
                : durationMinutes * 60;
            const resumeAt = new Date(Date.now() + durationSeconds * 1000).toISOString();
            return {
                durationSeconds,
                scheduledResumeAt: resumeAt,
                simulated: dryRun,
            };
        }
        // Default: "action" node
        const actionType = String(cfg.actionType || "custom_action");
        const description = typeof cfg.description === "string"
            ? interpolateTemplate(cfg.description, payload)
            : node.label;
        return {
            actionType,
            description,
            parameters: cfg.parameters && typeof cfg.parameters === "object" ? cfg.parameters : {},
            applied: !dryRun,
        };
    }
    async executeIpaasWebhookNode(params) {
        const cfg = params.node.config || {};
        const providerKeyInput = String(cfg.providerKey || "custom_webhook");
        const catalog = getIpaasCatalogEntry(providerKeyInput);
        const connectorCtx = await this.resolveConnectorForExecution(params.tenantId, catalog.providerKey);
        const overrideUrl = typeof cfg.webhookUrl === "string" ? cfg.webhookUrl.trim() : "";
        const targetUrl = overrideUrl || connectorCtx?.stored.webhookUrl || "";
        if (!targetUrl) {
            throw new WorkflowDagError(`iPaaS connector '${catalog.providerKey}' is not configured with a webhookUrl for this tenant.`, 400, "WORKFLOW_IPAAS_NOT_CONFIGURED");
        }
        if (connectorCtx && !connectorCtx.stored.enabled && !overrideUrl) {
            throw new WorkflowDagError(`iPaaS connector '${catalog.providerKey}' is currently disabled.`, 400, "WORKFLOW_IPAAS_NOT_CONFIGURED");
        }
        // Re-validate outbound destination URL on every execution (SSRF + DNS rebinding guard)
        const safeUrl = await this.assertSafeUrl(targetUrl, params.dnsLookup);
        const signingSecret = connectorCtx?.secrets.signingSecret ||
            `ephemeral_${crypto_1.default.randomBytes(16).toString("hex")}`;
        const apiKey = connectorCtx?.secrets.apiKey;
        const signatureHeader = (typeof cfg.signatureHeader === "string" && cfg.signatureHeader.trim()) ||
            connectorCtx?.stored.signatureHeader ||
            catalog.defaultSignatureHeader;
        const timestamp = new Date().toISOString();
        const outboundBody = {
            event: params.dag.triggerEvent,
            dagId: params.dag.id,
            dagName: params.dag.name,
            dagVersion: params.dag.version,
            runId: params.runId,
            nodeId: params.node.id,
            providerKey: catalog.providerKey,
            tenantId: params.tenantId,
            timestamp,
            dryRun: params.dryRun,
            data: params.payload,
        };
        const serializedBody = JSON.stringify(outboundBody);
        const hmacHex = (0, ssrf_guard_service_1.computeHmacSignature)(serializedBody, signingSecret, "sha256");
        const formattedSignature = `${catalog.signaturePrefix}${hmacHex}`;
        const nodeCustomHeaders = sanitizeCustomHeaders(cfg.customHeaders);
        const outboundHeaders = {
            "Content-Type": "application/json",
            ...(connectorCtx?.stored.customHeaders || {}),
            ...nodeCustomHeaders,
            [signatureHeader]: formattedSignature,
            "X-MasterHRMS-Timestamp": timestamp,
            "X-MasterHRMS-Run-Id": params.runId,
        };
        if (apiKey) {
            outboundHeaders[catalog.defaultAuthHeader] = `Bearer ${apiKey}`;
        }
        const sanitizedHeadersPreview = maskHeadersForPreview(outboundHeaders);
        const signingSecretMasked = credential_vault_service_1.CredentialVaultService.maskSecret(signingSecret, {
            preserveKnownPrefix: true,
        });
        if (params.dryRun) {
            return {
                providerKey: catalog.providerKey,
                targetUrl: safeUrl.url,
                resolvedAddresses: safeUrl.resolvedAddresses,
                signatureHeader,
                signature: formattedSignature,
                signatureAlgorithm: "hmac-sha256",
                signingSecretMasked,
                headersPreview: sanitizedHeadersPreview,
                payloadPreview: outboundBody,
                httpDispatched: false,
            };
        }
        const fetchFn = params.fetchImpl ?? this.fetchImpl ?? globalThis.fetch;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), IPAAS_HTTP_TIMEOUT_MS);
        try {
            const response = await fetchFn(safeUrl.url, {
                method: "POST",
                headers: outboundHeaders,
                body: serializedBody,
                redirect: "error",
                signal: controller.signal,
            });
            if (!response.ok) {
                throw new Error(`Outbound iPaaS webhook responded with HTTP ${response.status}.`);
            }
            return {
                providerKey: catalog.providerKey,
                targetUrl: safeUrl.url,
                resolvedAddresses: safeUrl.resolvedAddresses,
                signatureHeader,
                signature: formattedSignature,
                signatureAlgorithm: "hmac-sha256",
                signingSecretMasked,
                headersPreview: sanitizedHeadersPreview,
                httpDispatched: true,
                httpStatus: response.status,
            };
        }
        finally {
            clearTimeout(timeout);
        }
    }
    async listRuns(tenantId, dagId, limit = 50) {
        const cleanTenantId = assertTenantId(tenantId);
        const runs = await this.store.loadRuns(cleanTenantId);
        const clampedLimit = Math.max(1, Math.min(200, Number(limit) || 50));
        const filtered = runs.filter((r) => r.tenantId === cleanTenantId && (!dagId || r.dagId === dagId));
        return filtered.slice(0, clampedLimit);
    }
}
exports.WorkflowDagService = WorkflowDagService;
