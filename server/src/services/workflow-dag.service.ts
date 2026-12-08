import crypto from "crypto";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import {
  CredentialVaultService,
  type VaultKeyOptions,
} from "./security/credential-vault.service";
import {
  assertSafeOutboundUrl,
  computeHmacSignature,
  SsrfGuardError,
  type DnsLookupFn,
  type SsrfGuardOptions,
} from "./security/ssrf-guard.service";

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

export const WORKFLOW_DAG_SETTING_GROUP = "workflow_dag";
export const WORKFLOW_DAGS_SETTING_KEY = "workflow_dags";
export const WORKFLOW_DAG_RUNS_SETTING_KEY = "workflow_dag_runs";
export const WORKFLOW_IPAAS_CONNECTORS_SETTING_KEY = "workflow_ipaas_connectors";

const MAX_PERSISTED_RUNS_PER_TENANT = 200;
const IPAAS_HTTP_TIMEOUT_MS = 10_000;
const FORBIDDEN_PATH_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);
const SENSITIVE_HEADER_PATTERN = /(secret|token|key|auth|password|cookie|signature)/i;

// ─── Error Model ────────────────────────────────────────────────────

export type WorkflowDagErrorCode =
  | "WORKFLOW_CYCLE_DETECTED"
  | "WORKFLOW_INVALID_GRAPH"
  | "WORKFLOW_DAG_NOT_FOUND"
  | "WORKFLOW_IPAAS_UNKNOWN_PROVIDER"
  | "WORKFLOW_IPAAS_NOT_CONFIGURED"
  | "WORKFLOW_SSRF_BLOCKED"
  | "WORKFLOW_TENANT_REQUIRED"
  | "WORKFLOW_VALIDATION_ERROR";

export class WorkflowDagError extends Error {
  public readonly statusCode: number;
  public readonly status: number;
  public readonly code: WorkflowDagErrorCode;
  public readonly details?: Record<string, unknown>;

  constructor(
    message: string,
    statusCode = 400,
    code: WorkflowDagErrorCode = "WORKFLOW_VALIDATION_ERROR",
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "WorkflowDagError";
    this.statusCode = statusCode;
    this.status = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, WorkflowDagError.prototype);
  }
}

// ─── Unified iPaaS Connector Catalog ────────────────────────────────

export type IpaasProviderKey =
  | "zapier"
  | "n8n"
  | "make"
  | "pabbly_connect"
  | "custom_webhook";

export interface IpaasFieldSchema {
  key: string;
  label: string;
  required: boolean;
  secret?: boolean;
  placeholder?: string;
}

export interface IpaasConnectorCatalogEntry {
  providerKey: IpaasProviderKey;
  name: string;
  description: string;
  category: "ipaas" | "webhook";
  defaultSignatureHeader: string;
  signatureAlgorithm: "hmac-sha256";
  signaturePrefix: "sha256=";
  defaultAuthHeader: string;
  replacesWorkdoSkus: readonly string[];
  secretSchema: readonly IpaasFieldSchema[];
  headerSchema: readonly IpaasFieldSchema[];
  docsUrl: string;
}

export const IPAAS_CONNECTOR_CATALOG: readonly IpaasConnectorCatalogEntry[] = Object.freeze([
  {
    providerKey: "zapier",
    name: "Zapier",
    description:
      "Connect Master HRMS workflow triggers and DAG steps to Zapier Catch Hooks with HMAC-SHA256 signatures and SSRF egress protection.",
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
    description:
      "Trigger self-hosted or cloud n8n Webhook nodes from conditional HRMS DAG branches with encrypted API credentials and signed payloads.",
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
    description:
      "Dispatch real-time HR, Payroll, and Operations DAG events to Make Custom Webhooks and multi-step Scenarios.",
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
    description:
      "Push structured Master HRMS DAG outputs into Pabbly Connect Webhook triggers with deterministic HMAC-SHA256 verification.",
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
    description:
      "Enterprise-grade generic HTTPS webhook endpoint with SSRF DNS-rebinding defense, Vault-encrypted secrets, and HMAC-SHA256 signing.",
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

const IPAAS_CATALOG_MAP = new Map<IpaasProviderKey, IpaasConnectorCatalogEntry>(
  IPAAS_CONNECTOR_CATALOG.map((entry) => [entry.providerKey, entry])
);

export function getIpaasCatalogEntry(providerKey: string): IpaasConnectorCatalogEntry {
  const normalized = String(providerKey || "").trim().toLowerCase() as IpaasProviderKey;
  const entry = IPAAS_CATALOG_MAP.get(normalized);
  if (!entry) {
    throw new WorkflowDagError(
      `Unsupported iPaaS provider '${providerKey}'. Supported providers: ${IPAAS_CONNECTOR_CATALOG.map((p) => p.providerKey).join(", ")}.`,
      400,
      "WORKFLOW_IPAAS_UNKNOWN_PROVIDER"
    );
  }
  return entry;
}

// ─── Workflow DAG Types ─────────────────────────────────────────────

export type WorkflowDagNodeType =
  | "trigger"
  | "condition"
  | "action"
  | "notification"
  | "approval"
  | "delay"
  | "ipaas_webhook";

export const ALLOWED_NODE_TYPES: ReadonlySet<WorkflowDagNodeType> = new Set([
  "trigger",
  "condition",
  "action",
  "notification",
  "approval",
  "delay",
  "ipaas_webhook",
]);

export type ConditionOperator =
  | "eq"
  | "neq"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "contains"
  | "in"
  | "exists";

export const ALLOWED_CONDITION_OPERATORS: ReadonlySet<ConditionOperator> = new Set([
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

export interface ConditionRule {
  field: string;
  operator: ConditionOperator;
  value?: unknown;
  caseSensitive?: boolean;
}

export interface ConditionConfig {
  field?: string;
  operator?: ConditionOperator;
  value?: unknown;
  caseSensitive?: boolean;
  combinator?: "and" | "or";
  rules?: ConditionRule[];
}

export interface WorkflowDagNode {
  id: string;
  type: WorkflowDagNodeType;
  label: string;
  position?: { x: number; y: number };
  config?: Record<string, unknown>;
}

export interface WorkflowDagEdge {
  id?: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  label?: string;
}

export interface DagValidationResult {
  valid: true;
  topologicalOrder: string[];
  triggerNodeIds: string[];
  unreachableNodeIds: string[];
  warnings: string[];
  nodeCount: number;
  edgeCount: number;
}

export interface WorkflowDagDefinition {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  triggerEvent: string;
  isActive: boolean;
  version: number;
  nodes: WorkflowDagNode[];
  edges: WorkflowDagEdge[];
  topologicalOrder: string[];
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
  updatedBy?: string | null;
}

export interface SaveWorkflowDagInput {
  id?: string;
  name: string;
  description?: string;
  triggerEvent?: string;
  isActive?: boolean;
  nodes: WorkflowDagNode[];
  edges: WorkflowDagEdge[];
}

export interface UpdateWorkflowDagInput {
  name?: string;
  description?: string;
  triggerEvent?: string;
  isActive?: boolean;
  nodes?: WorkflowDagNode[];
  edges?: WorkflowDagEdge[];
}

export interface ConditionRuleEvaluation {
  field: string;
  operator: ConditionOperator;
  expected: unknown;
  actual: unknown;
  matched: boolean;
}

export interface ConditionEvaluationResult {
  matched: boolean;
  combinator: "and" | "or";
  evaluations: ConditionRuleEvaluation[];
}

export type WorkflowDagStepStatus = "executed" | "simulated" | "skipped" | "failed";

export interface WorkflowDagStepTrace {
  nodeId: string;
  nodeType: WorkflowDagNodeType;
  label: string;
  status: WorkflowDagStepStatus;
  reason?: string;
  branchTaken?: "true" | "false";
  activatedTargets?: string[];
  skippedTargets?: string[];
  output?: Record<string, unknown>;
  error?: string;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
}

export interface WorkflowDagRun {
  id: string;
  tenantId: string;
  dagId: string;
  dagName: string;
  dagVersion: number;
  triggerEvent: string;
  dryRun: boolean;
  status: "completed" | "simulated" | "failed";
  topologicalOrder: string[];
  executedNodeIds: string[];
  skippedNodeIds: string[];
  failedNodeIds: string[];
  steps: WorkflowDagStepTrace[];
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  triggeredBy?: string | null;
}

export interface ExecuteDagOptions {
  dryRun?: boolean;
  actorId?: string | null;
  fetchImpl?: typeof fetch;
  dnsLookup?: DnsLookupFn;
}

// ─── iPaaS Connector Types ──────────────────────────────────────────

interface IpaasSecretBundle {
  signingSecret: string;
  apiKey?: string;
}

export interface StoredIpaasConnector {
  providerKey: IpaasProviderKey;
  tenantId: string;
  name: string;
  enabled: boolean;
  webhookUrl: string;
  signatureHeader: string;
  customHeaders: Record<string, string>;
  encryptedSecrets: string;
  hasSigningSecret: boolean;
  hasApiKey: boolean;
  signingSecretMasked: string;
  apiKeyMasked: string;
  updatedAt: string;
  updatedBy?: string | null;
}

export interface SaveIpaasConnectorInput {
  name?: string;
  enabled?: boolean;
  webhookUrl: string;
  signatureHeader?: string;
  customHeaders?: Record<string, string>;
  signingSecret?: string;
  apiKey?: string;
}

export interface PublicIpaasConnector {
  providerKey: IpaasProviderKey;
  name: string;
  description: string;
  category: "ipaas" | "webhook";
  enabled: boolean;
  configured: boolean;
  webhookUrl: string | null;
  signatureHeader: string;
  signatureAlgorithm: "hmac-sha256";
  signaturePrefix: "sha256=";
  customHeaders: Record<string, string>;
  hasSigningSecret: boolean;
  hasApiKey: boolean;
  signingSecretMasked: string;
  apiKeyMasked: string;
  replacesWorkdoSkus: readonly string[];
  secretSchema: readonly IpaasFieldSchema[];
  headerSchema: readonly IpaasFieldSchema[];
  docsUrl: string;
  updatedAt: string | null;
}

// ─── Persistence Store Interfaces ───────────────────────────────────

export interface WorkflowDagStore {
  loadDags(tenantId: string): Promise<WorkflowDagDefinition[]>;
  saveDags(tenantId: string, dags: WorkflowDagDefinition[], actorId?: string | null): Promise<void>;
  loadRuns(tenantId: string): Promise<WorkflowDagRun[]>;
  saveRuns(tenantId: string, runs: WorkflowDagRun[], actorId?: string | null): Promise<void>;
  loadIpaasConnectors(tenantId: string): Promise<StoredIpaasConnector[]>;
  saveIpaasConnectors(
    tenantId: string,
    connectors: StoredIpaasConnector[],
    actorId?: string | null
  ): Promise<void>;
}

function getDb() {
  return rawPrisma || proxiedPrisma;
}

/**
 * Durable PostgreSQL persistence backed by tenant-scoped Prisma `Setting` rows
 * (`scope: "TENANT"`, `scopeId: tenantId`, `group: "workflow_dag"`).
 */
export class PrismaWorkflowDagStore implements WorkflowDagStore {
  private async readSettingArray<T>(tenantId: string, key: string, field: string): Promise<T[]> {
    const db = getDb();
    const setting = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: WORKFLOW_DAG_SETTING_GROUP,
        key,
      },
    });
    const raw = setting?.valueJson as any;
    if (Array.isArray(raw)) return raw as T[];
    if (raw && typeof raw === "object" && Array.isArray(raw[field])) {
      return raw[field] as T[];
    }
    return [];
  }

  private async writeSettingArray<T>(
    tenantId: string,
    key: string,
    field: string,
    items: T[],
    isSecret: boolean,
    actorId?: string | null
  ): Promise<void> {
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
        group: WORKFLOW_DAG_SETTING_GROUP,
        key,
        valueType: "json",
        valueJson: payload as any,
        isSecret,
        updatedBy: actorId || null,
      },
      update: {
        group: WORKFLOW_DAG_SETTING_GROUP,
        valueJson: payload as any,
        isSecret,
        updatedBy: actorId || null,
      },
    });
  }

  async loadDags(tenantId: string): Promise<WorkflowDagDefinition[]> {
    return this.readSettingArray<WorkflowDagDefinition>(tenantId, WORKFLOW_DAGS_SETTING_KEY, "dags");
  }

  async saveDags(
    tenantId: string,
    dags: WorkflowDagDefinition[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSettingArray(tenantId, WORKFLOW_DAGS_SETTING_KEY, "dags", dags, false, actorId);
  }

  async loadRuns(tenantId: string): Promise<WorkflowDagRun[]> {
    return this.readSettingArray<WorkflowDagRun>(tenantId, WORKFLOW_DAG_RUNS_SETTING_KEY, "runs");
  }

  async saveRuns(
    tenantId: string,
    runs: WorkflowDagRun[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSettingArray(tenantId, WORKFLOW_DAG_RUNS_SETTING_KEY, "runs", runs, false, actorId);
  }

  async loadIpaasConnectors(tenantId: string): Promise<StoredIpaasConnector[]> {
    return this.readSettingArray<StoredIpaasConnector>(
      tenantId,
      WORKFLOW_IPAAS_CONNECTORS_SETTING_KEY,
      "connectors"
    );
  }

  async saveIpaasConnectors(
    tenantId: string,
    connectors: StoredIpaasConnector[],
    actorId?: string | null
  ): Promise<void> {
    await this.writeSettingArray(
      tenantId,
      WORKFLOW_IPAAS_CONNECTORS_SETTING_KEY,
      "connectors",
      connectors,
      true,
      actorId
    );
  }
}

/**
 * Injectable serialized in-memory store for fast DB-free Vitest unit & integration tests.
 * Stores serialized JSON per tenant to guarantee mutation & cross-tenant isolation.
 */
export class InMemoryWorkflowDagStore implements WorkflowDagStore {
  private readonly dagsByTenant = new Map<string, string>();
  private readonly runsByTenant = new Map<string, string>();
  private readonly connectorsByTenant = new Map<string, string>();

  async loadDags(tenantId: string): Promise<WorkflowDagDefinition[]> {
    const raw = this.dagsByTenant.get(tenantId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  }

  async saveDags(tenantId: string, dags: WorkflowDagDefinition[]): Promise<void> {
    this.dagsByTenant.set(tenantId, JSON.stringify(dags));
  }

  async loadRuns(tenantId: string): Promise<WorkflowDagRun[]> {
    const raw = this.runsByTenant.get(tenantId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  }

  async saveRuns(tenantId: string, runs: WorkflowDagRun[]): Promise<void> {
    this.runsByTenant.set(tenantId, JSON.stringify(runs));
  }

  async loadIpaasConnectors(tenantId: string): Promise<StoredIpaasConnector[]> {
    const raw = this.connectorsByTenant.get(tenantId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  }

  async saveIpaasConnectors(tenantId: string, connectors: StoredIpaasConnector[]): Promise<void> {
    this.connectorsByTenant.set(tenantId, JSON.stringify(connectors));
  }

  /** Inspection helper for security tests proving secrets are encrypted at rest. */
  getRawSerializedConnectors(tenantId: string): string {
    return this.connectorsByTenant.get(tenantId) || "";
  }

  clear(): void {
    this.dagsByTenant.clear();
    this.runsByTenant.clear();
    this.connectorsByTenant.clear();
  }
}

// ─── Safe Dot-Path & Condition Evaluation (Zero eval / new Function) ─

function assertTenantId(tenantId: string): string {
  if (typeof tenantId !== "string") {
    throw new WorkflowDagError("Valid tenantId is required.", 403, "WORKFLOW_TENANT_REQUIRED");
  }
  const clean = tenantId.trim();
  if (!clean || clean === "default") {
    throw new WorkflowDagError(
      "Forbidden: Valid workspace tenantId is required.",
      403,
      "WORKFLOW_TENANT_REQUIRED"
    );
  }
  return clean;
}

function traverseSegments(root: unknown, segments: string[]): unknown {
  let current: unknown = root;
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
      current = (current as Record<string, unknown>)[segment];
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
export function resolveDotPath(
  payload: Record<string, unknown> | null | undefined,
  dotPath: string
): unknown {
  if (!payload || typeof payload !== "object" || typeof dotPath !== "string") {
    return undefined;
  }
  const trimmed = dotPath.trim();
  if (!trimmed) return undefined;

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
  if (
    segments[0] === "payload" &&
    segments.length > 1 &&
    !Object.prototype.hasOwnProperty.call(payload, "payload")
  ) {
    return traverseSegments(payload, segments.slice(1));
  }

  return undefined;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function evaluateEquality(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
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

export function evaluateConditionRule(
  payload: Record<string, unknown>,
  rule: ConditionRule
): ConditionRuleEvaluation {
  if (!rule || typeof rule.field !== "string" || !rule.field.trim()) {
    throw new WorkflowDagError(
      "Condition rule must specify a non-empty dot-path field.",
      400,
      "WORKFLOW_INVALID_GRAPH"
    );
  }
  if (!ALLOWED_CONDITION_OPERATORS.has(rule.operator)) {
    throw new WorkflowDagError(
      `Unsupported condition operator '${String(rule.operator)}'.`,
      400,
      "WORKFLOW_INVALID_GRAPH"
    );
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
      } else if (typeof actual === "string" && expected !== null && expected !== undefined) {
        const needle = String(expected);
        matched = rule.caseSensitive
          ? actual.includes(needle)
          : actual.toLowerCase().includes(needle.toLowerCase());
      } else {
        matched = false;
      }
      break;
    }
    case "in": {
      if (Array.isArray(expected)) {
        matched = expected.some((item) => evaluateEquality(actual, item));
      } else if (typeof expected === "string" && actual !== null && actual !== undefined) {
        const candidates = expected.split(",").map((s) => s.trim());
        matched = candidates.some((item) => evaluateEquality(actual, item));
      } else {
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

function extractConditionRules(config?: Record<string, unknown>): {
  combinator: "and" | "or";
  rules: ConditionRule[];
} {
  const cfg = (config || {}) as ConditionConfig;
  const combinator: "and" | "or" = cfg.combinator === "or" ? "or" : "and";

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
  throw new WorkflowDagError(
    "Condition node requires either `field` + `operator` or a non-empty `rules` array.",
    400,
    "WORKFLOW_INVALID_GRAPH"
  );
}

export function evaluateConditionConfig(
  payload: Record<string, unknown>,
  config?: Record<string, unknown>
): ConditionEvaluationResult {
  const { combinator, rules } = extractConditionRules(config);
  const evaluations = rules.map((rule) => evaluateConditionRule(payload, rule));
  const matched =
    combinator === "or"
      ? evaluations.some((ev) => ev.matched)
      : evaluations.every((ev) => ev.matched);

  return {
    matched,
    combinator,
    evaluations,
  };
}

function interpolateTemplate(
  template: string,
  payload: Record<string, unknown>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, pathKey: string) => {
    const val = resolveDotPath(payload, pathKey);
    if (val === undefined || val === null) return "";
    if (typeof val === "object") return JSON.stringify(val);
    return String(val);
  });
}

// ─── Kahn's Algorithm DAG Validation ────────────────────────────────

function normalizeBranchHandle(edge: WorkflowDagEdge): "true" | "false" | "default" {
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
export function validateDagGraph(
  nodes: WorkflowDagNode[],
  edges: WorkflowDagEdge[]
): DagValidationResult {
  if (!Array.isArray(nodes) || nodes.length === 0) {
    throw new WorkflowDagError(
      "Workflow DAG must contain at least one node.",
      400,
      "WORKFLOW_INVALID_GRAPH"
    );
  }
  if (!Array.isArray(edges)) {
    throw new WorkflowDagError(
      "Workflow DAG edges must be an array.",
      400,
      "WORKFLOW_INVALID_GRAPH"
    );
  }

  const nodeMap = new Map<string, WorkflowDagNode>();
  const triggerNodeIds: string[] = [];

  for (const node of nodes) {
    if (!node || typeof node !== "object") {
      throw new WorkflowDagError("Workflow DAG contains a malformed node.", 400, "WORKFLOW_INVALID_GRAPH");
    }
    const nodeId = typeof node.id === "string" ? node.id.trim() : "";
    if (!nodeId) {
      throw new WorkflowDagError("Every workflow DAG node must have a non-empty id.", 400, "WORKFLOW_INVALID_GRAPH");
    }
    if (nodeMap.has(nodeId)) {
      throw new WorkflowDagError(
        `Duplicate workflow DAG node id '${nodeId}'.`,
        400,
        "WORKFLOW_INVALID_GRAPH"
      );
    }
    if (!ALLOWED_NODE_TYPES.has(node.type)) {
      throw new WorkflowDagError(
        `Node '${nodeId}' has unsupported type '${String(node.type)}'.`,
        400,
        "WORKFLOW_INVALID_GRAPH"
      );
    }
    if (node.type === "trigger") {
      triggerNodeIds.push(nodeId);
    }
    if (node.type === "condition") {
      const { rules } = extractConditionRules(node.config);
      for (const r of rules) {
        if (!r || typeof r.field !== "string" || !r.field.trim()) {
          throw new WorkflowDagError(
            `Condition node '${nodeId}' has a rule with an empty field path.`,
            400,
            "WORKFLOW_INVALID_GRAPH"
          );
        }
        if (!ALLOWED_CONDITION_OPERATORS.has(r.operator)) {
          throw new WorkflowDagError(
            `Condition node '${nodeId}' has unsupported operator '${String(r.operator)}'.`,
            400,
            "WORKFLOW_INVALID_GRAPH"
          );
        }
      }
    }
    nodeMap.set(nodeId, node);
  }

  if (triggerNodeIds.length === 0) {
    throw new WorkflowDagError(
      "Workflow DAG must contain at least one 'trigger' node.",
      400,
      "WORKFLOW_INVALID_GRAPH"
    );
  }

  const inDegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();
  const outgoingEdgesByNode = new Map<string, WorkflowDagEdge[]>();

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
      throw new WorkflowDagError(
        "Every workflow DAG edge must specify non-empty source and target node IDs.",
        400,
        "WORKFLOW_INVALID_GRAPH"
      );
    }
    if (!nodeMap.has(source)) {
      throw new WorkflowDagError(
        `Edge source node '${source}' does not exist in workflow DAG.`,
        400,
        "WORKFLOW_INVALID_GRAPH"
      );
    }
    if (!nodeMap.has(target)) {
      throw new WorkflowDagError(
        `Edge target node '${target}' does not exist in workflow DAG.`,
        400,
        "WORKFLOW_INVALID_GRAPH"
      );
    }
    if (source === target) {
      throw new WorkflowDagError(
        `Cycle detected: self-loop on node '${source}' is not permitted in a workflow DAG.`,
        400,
        "WORKFLOW_CYCLE_DETECTED",
        { cycleNodes: [source], selfLoop: true }
      );
    }

    adjacency.get(source)!.push(target);
    outgoingEdgesByNode.get(source)!.push(edge);
    inDegree.set(target, (inDegree.get(target) || 0) + 1);
  }

  // Kahn's topological sort — seed triggers with in-degree 0 first for deterministic execution order
  const queue: string[] = [];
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

  const topologicalOrder: string[] = [];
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
    throw new WorkflowDagError(
      `Cycle detected in workflow DAG involving nodes: ${cycleNodes.join(", ")}.`,
      400,
      "WORKFLOW_CYCLE_DETECTED",
      { cycleNodes }
    );
  }

  // Reachability BFS from all trigger nodes
  const reachable = new Set<string>(triggerNodeIds);
  const bfsQueue: string[] = [...triggerNodeIds];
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

  const unreachableNodeIds: string[] = [];
  const warnings: string[] = [];

  for (const node of nodes) {
    if (!reachable.has(node.id)) {
      unreachableNodeIds.push(node.id);
      warnings.push(
        `Node '${node.id}' (${node.label || node.type}) is unreachable from any trigger node.`
      );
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

function sanitizeCustomHeaders(raw?: Record<string, string>): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  const cleaned: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || "").trim();
    const val = String(v ?? "").trim();
    if (!key || !/^[A-Za-z0-9-]+$/.test(key)) {
      throw new WorkflowDagError(
        `Invalid custom header name '${key}'. Only alphanumeric characters and hyphens are allowed.`,
        400,
        "WORKFLOW_VALIDATION_ERROR"
      );
    }
    if (/[\r\n\0]/.test(val)) {
      throw new WorkflowDagError(
        `Invalid header value for '${key}': control characters are prohibited.`,
        400,
        "WORKFLOW_VALIDATION_ERROR"
      );
    }
    cleaned[key] = val;
  }
  return cleaned;
}

function isMaskedPlaceholder(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed === "****" || trimmed.startsWith("****...") || trimmed.includes("****...");
}

function maskHeadersForPreview(headers: Record<string, string>): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === "authorization") {
      if (value.startsWith("Bearer ")) {
        safe[key] = `Bearer ${CredentialVaultService.maskSecret(value.slice(7))}`;
      } else {
        safe[key] = CredentialVaultService.maskSecret(value);
      }
    } else if (
      SENSITIVE_HEADER_PATTERN.test(key) &&
      !key.toLowerCase().endsWith("-signature")
    ) {
      safe[key] = CredentialVaultService.maskSecret(value);
    } else {
      safe[key] = value;
    }
  }
  return safe;
}

function vaultNamespaceForProvider(providerKey: IpaasProviderKey): string {
  return `workflow_ipaas:${providerKey}`;
}

function normalizeDagNodes(nodes: WorkflowDagNode[]): WorkflowDagNode[] {
  return nodes.map((n) => ({
    id: n.id.trim(),
    type: n.type,
    label: (n.label && n.label.trim()) || `${n.type}:${n.id.trim()}`,
    ...(n.position ? { position: { x: Number(n.position.x) || 0, y: Number(n.position.y) || 0 } } : {}),
    config: n.config && typeof n.config === "object" ? { ...n.config } : {},
  }));
}

function normalizeDagEdges(edges: WorkflowDagEdge[]): WorkflowDagEdge[] {
  return edges.map((e, idx) => ({
    id: e.id?.trim() || `edge_${idx + 1}_${e.source.trim()}_${e.target.trim()}`,
    source: e.source.trim(),
    target: e.target.trim(),
    ...(e.sourceHandle !== undefined ? { sourceHandle: e.sourceHandle } : {}),
    ...(e.label !== undefined ? { label: e.label } : {}),
  }));
}

// ─── WorkflowDagService ─────────────────────────────────────────────

export interface WorkflowDagServiceOptions {
  store?: WorkflowDagStore;
  dnsLookup?: DnsLookupFn;
  fetchImpl?: typeof fetch;
  vaultKeyOptions?: VaultKeyOptions;
  allowHttpInDev?: boolean;
  nodeEnv?: string;
}

export class WorkflowDagService {
  private static defaultInstance: WorkflowDagService | null = null;

  private readonly store: WorkflowDagStore;
  private readonly dnsLookup?: DnsLookupFn;
  private readonly fetchImpl?: typeof fetch;
  private readonly vaultKeyOptions?: VaultKeyOptions;
  private readonly allowHttpInDev: boolean;
  private readonly nodeEnv?: string;

  constructor(options: WorkflowDagServiceOptions = {}) {
    this.store = options.store ?? new PrismaWorkflowDagStore();
    this.dnsLookup = options.dnsLookup;
    this.fetchImpl = options.fetchImpl;
    this.vaultKeyOptions = options.vaultKeyOptions;
    this.allowHttpInDev = options.allowHttpInDev ?? false;
    this.nodeEnv = options.nodeEnv;
  }

  static getDefaultInstance(): WorkflowDagService {
    if (!WorkflowDagService.defaultInstance) {
      WorkflowDagService.defaultInstance = new WorkflowDagService();
    }
    return WorkflowDagService.defaultInstance;
  }

  static configureDefaultInstance(options: WorkflowDagServiceOptions): WorkflowDagService {
    WorkflowDagService.defaultInstance = new WorkflowDagService(options);
    return WorkflowDagService.defaultInstance;
  }

  static resetDefaultInstance(): void {
    WorkflowDagService.defaultInstance = null;
  }

  private buildSsrfOptions(overrideDnsLookup?: DnsLookupFn): SsrfGuardOptions {
    return {
      allowHttpInDev: this.allowHttpInDev,
      nodeEnv: this.nodeEnv,
      dnsLookup: overrideDnsLookup ?? this.dnsLookup,
    };
  }

  private async assertSafeUrl(rawUrl: string, overrideDnsLookup?: DnsLookupFn) {
    try {
      return await assertSafeOutboundUrl(rawUrl, this.buildSsrfOptions(overrideDnsLookup));
    } catch (err) {
      if (err instanceof SsrfGuardError) {
        throw new WorkflowDagError(err.message, 400, "WORKFLOW_SSRF_BLOCKED", {
          ssrfReason: err.code,
        });
      }
      throw err;
    }
  }

  // ── DAG CRUD ──────────────────────────────────────────────────────

  async listDags(tenantId: string): Promise<WorkflowDagDefinition[]> {
    const cleanTenantId = assertTenantId(tenantId);
    const dags = await this.store.loadDags(cleanTenantId);
    return dags
      .filter((d) => d.tenantId === cleanTenantId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async getDag(tenantId: string, dagId: string): Promise<WorkflowDagDefinition | null> {
    const cleanTenantId = assertTenantId(tenantId);
    const cleanId = String(dagId || "").trim();
    if (!cleanId) return null;
    const dags = await this.store.loadDags(cleanTenantId);
    return dags.find((d) => d.id === cleanId && d.tenantId === cleanTenantId) || null;
  }

  async saveDag(
    tenantId: string,
    input: SaveWorkflowDagInput,
    actorId?: string | null
  ): Promise<WorkflowDagDefinition> {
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
    const targetId = input.id?.trim() || `dag_${crypto.randomUUID()}`;
    const existingIdx = existingList.findIndex(
      (d) => d.id === targetId && d.tenantId === cleanTenantId
    );

    const existing = existingIdx >= 0 ? existingList[existingIdx] : null;
    const saved: WorkflowDagDefinition = {
      id: targetId,
      tenantId: cleanTenantId,
      name,
      description: input.description !== undefined ? String(input.description).trim() : existing?.description,
      triggerEvent:
        typeof input.triggerEvent === "string" && input.triggerEvent.trim()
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
    } else {
      nextList.unshift(saved);
    }

    await this.store.saveDags(cleanTenantId, nextList, actorId);
    return saved;
  }

  async updateDag(
    tenantId: string,
    dagId: string,
    input: UpdateWorkflowDagInput,
    actorId?: string | null
  ): Promise<WorkflowDagDefinition> {
    const cleanTenantId = assertTenantId(tenantId);
    const existing = await this.getDag(cleanTenantId, dagId);
    if (!existing) {
      throw new WorkflowDagError(
        `Workflow DAG '${dagId}' not found.`,
        404,
        "WORKFLOW_DAG_NOT_FOUND"
      );
    }

    return this.saveDag(
      cleanTenantId,
      {
        id: existing.id,
        name: input.name !== undefined ? input.name : existing.name,
        description: input.description !== undefined ? input.description : existing.description,
        triggerEvent: input.triggerEvent !== undefined ? input.triggerEvent : existing.triggerEvent,
        isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
        nodes: input.nodes !== undefined ? input.nodes : existing.nodes,
        edges: input.edges !== undefined ? input.edges : existing.edges,
      },
      actorId
    );
  }

  async deleteDag(tenantId: string, dagId: string, actorId?: string | null): Promise<boolean> {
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

  private toPublicConnector(
    catalog: IpaasConnectorCatalogEntry,
    stored?: StoredIpaasConnector | null
  ): PublicIpaasConnector {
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

  async listIpaasConnectors(tenantId: string): Promise<PublicIpaasConnector[]> {
    const cleanTenantId = assertTenantId(tenantId);
    const storedList = await this.store.loadIpaasConnectors(cleanTenantId);
    const byProvider = new Map<IpaasProviderKey, StoredIpaasConnector>(
      storedList
        .filter((c) => c.tenantId === cleanTenantId)
        .map((c) => [c.providerKey, c])
    );

    return IPAAS_CONNECTOR_CATALOG.map((catalog) =>
      this.toPublicConnector(catalog, byProvider.get(catalog.providerKey))
    );
  }

  async getIpaasConnector(
    tenantId: string,
    providerKey: string
  ): Promise<PublicIpaasConnector> {
    const cleanTenantId = assertTenantId(tenantId);
    const catalog = getIpaasCatalogEntry(providerKey);
    const storedList = await this.store.loadIpaasConnectors(cleanTenantId);
    const stored = storedList.find(
      (c) => c.providerKey === catalog.providerKey && c.tenantId === cleanTenantId
    );
    return this.toPublicConnector(catalog, stored);
  }

  async saveIpaasConnector(
    tenantId: string,
    providerKey: string,
    input: SaveIpaasConnectorInput,
    actorId?: string | null,
    overrideDnsLookup?: DnsLookupFn
  ): Promise<PublicIpaasConnector> {
    const cleanTenantId = assertTenantId(tenantId);
    const catalog = getIpaasCatalogEntry(providerKey);

    const rawUrl = typeof input?.webhookUrl === "string" ? input.webhookUrl.trim() : "";
    if (!rawUrl) {
      throw new WorkflowDagError(
        "iPaaS connector webhookUrl is required.",
        400,
        "WORKFLOW_VALIDATION_ERROR"
      );
    }

    // Strict SSRF validation before persisting connector
    const safeUrl = await this.assertSafeUrl(rawUrl, overrideDnsLookup);

    const signatureHeader =
      typeof input.signatureHeader === "string" && input.signatureHeader.trim()
        ? input.signatureHeader.trim()
        : catalog.defaultSignatureHeader;

    if (!/^[A-Za-z0-9-]+$/.test(signatureHeader)) {
      throw new WorkflowDagError(
        `Invalid signatureHeader '${signatureHeader}'.`,
        400,
        "WORKFLOW_VALIDATION_ERROR"
      );
    }

    const customHeaders = sanitizeCustomHeaders(input.customHeaders);
    const existingList = await this.store.loadIpaasConnectors(cleanTenantId);
    const existingIdx = existingList.findIndex(
      (c) => c.providerKey === catalog.providerKey && c.tenantId === cleanTenantId
    );
    const existing = existingIdx >= 0 ? existingList[existingIdx] : null;
    const vaultNamespace = vaultNamespaceForProvider(catalog.providerKey);

    let existingSecrets: Partial<IpaasSecretBundle> = {};
    if (existing?.encryptedSecrets && CredentialVaultService.isEncryptedEnvelope(existing.encryptedSecrets)) {
      existingSecrets = CredentialVaultService.decryptJson<IpaasSecretBundle>(
        cleanTenantId,
        vaultNamespace,
        existing.encryptedSecrets,
        this.vaultKeyOptions
      );
    }

    let resolvedSigningSecret: string;
    if (
      typeof input.signingSecret === "string" &&
      input.signingSecret.trim().length > 0 &&
      !isMaskedPlaceholder(input.signingSecret)
    ) {
      resolvedSigningSecret = input.signingSecret.trim();
    } else if (existingSecrets.signingSecret) {
      resolvedSigningSecret = existingSecrets.signingSecret;
    } else {
      resolvedSigningSecret = `whsec_${crypto.randomBytes(24).toString("hex")}`;
    }

    let resolvedApiKey: string | undefined;
    if (typeof input.apiKey === "string") {
      const trimmedApiKey = input.apiKey.trim();
      if (trimmedApiKey.length === 0) {
        resolvedApiKey = undefined;
      } else if (isMaskedPlaceholder(trimmedApiKey)) {
        resolvedApiKey = existingSecrets.apiKey;
      } else {
        resolvedApiKey = trimmedApiKey;
      }
    } else {
      resolvedApiKey = existingSecrets.apiKey;
    }

    const secretBundle: IpaasSecretBundle = {
      signingSecret: resolvedSigningSecret,
      ...(resolvedApiKey ? { apiKey: resolvedApiKey } : {}),
    };

    const encryptedSecrets = CredentialVaultService.encryptJson(
      cleanTenantId,
      vaultNamespace,
      secretBundle,
      this.vaultKeyOptions
    );

    const storedRecord: StoredIpaasConnector = {
      providerKey: catalog.providerKey,
      tenantId: cleanTenantId,
      name:
        typeof input.name === "string" && input.name.trim()
          ? input.name.trim()
          : existing?.name || catalog.name,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : existing?.enabled ?? true,
      webhookUrl: safeUrl.url,
      signatureHeader,
      customHeaders,
      encryptedSecrets,
      hasSigningSecret: Boolean(resolvedSigningSecret),
      hasApiKey: Boolean(resolvedApiKey),
      signingSecretMasked: CredentialVaultService.maskSecret(resolvedSigningSecret, {
        preserveKnownPrefix: true,
      }),
      apiKeyMasked: resolvedApiKey
        ? CredentialVaultService.maskSecret(resolvedApiKey, { preserveKnownPrefix: true })
        : "",
      updatedAt: new Date().toISOString(),
      updatedBy: actorId ?? null,
    };

    const nextList = [...existingList];
    if (existingIdx >= 0) {
      nextList[existingIdx] = storedRecord;
    } else {
      nextList.push(storedRecord);
    }

    await this.store.saveIpaasConnectors(cleanTenantId, nextList, actorId);
    return this.toPublicConnector(catalog, storedRecord);
  }

  private async resolveConnectorForExecution(
    tenantId: string,
    providerKey: IpaasProviderKey
  ): Promise<{ stored: StoredIpaasConnector; secrets: IpaasSecretBundle } | null> {
    const storedList = await this.store.loadIpaasConnectors(tenantId);
    const stored = storedList.find(
      (c) => c.providerKey === providerKey && c.tenantId === tenantId
    );
    if (!stored) return null;

    const secrets = CredentialVaultService.decryptJson<IpaasSecretBundle>(
      tenantId,
      vaultNamespaceForProvider(providerKey),
      stored.encryptedSecrets,
      this.vaultKeyOptions
    );
    return { stored, secrets };
  }

  // ── DAG Execution & Dry-Run Simulation ────────────────────────────

  async executeDag(
    tenantId: string,
    dagId: string,
    triggerPayload: Record<string, unknown> = {},
    options: ExecuteDagOptions = {}
  ): Promise<WorkflowDagRun> {
    const cleanTenantId = assertTenantId(tenantId);
    const dag = await this.getDag(cleanTenantId, dagId);
    if (!dag) {
      throw new WorkflowDagError(
        `Workflow DAG '${dagId}' not found.`,
        404,
        "WORKFLOW_DAG_NOT_FOUND"
      );
    }

    // Re-verify topological ordering on execution (defense-in-depth)
    const validation = validateDagGraph(dag.nodes, dag.edges);
    const dryRun = Boolean(options.dryRun);
    const payload =
      triggerPayload && typeof triggerPayload === "object" ? triggerPayload : {};

    const runId = `run_${crypto.randomUUID()}`;
    const runStartMs = Date.now();
    const runStartedAt = new Date(runStartMs).toISOString();

    const nodeById = new Map<string, WorkflowDagNode>(dag.nodes.map((n) => [n.id, n]));
    const outgoingEdges = new Map<string, WorkflowDagEdge[]>();
    for (const node of dag.nodes) {
      outgoingEdges.set(node.id, []);
    }
    for (const edge of dag.edges) {
      outgoingEdges.get(edge.source)?.push(edge);
    }

    const activeNodeIds = new Set<string>(validation.triggerNodeIds);
    const unreachableSet = new Set<string>(validation.unreachableNodeIds);
    const steps: WorkflowDagStepTrace[] = [];
    const executedNodeIds: string[] = [];
    const skippedNodeIds: string[] = [];
    const failedNodeIds: string[] = [];

    for (const nodeId of validation.topologicalOrder) {
      const node = nodeById.get(nodeId)!;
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
        for (const target of activatedTargets) activeNodeIds.add(target);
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
        const branchTaken: "true" | "false" = evalResult.matched ? "true" : "false";
        const activatedTargets: string[] = [];
        const skippedTargets: string[] = [];

        for (const edge of outs) {
          const handle = normalizeBranchHandle(edge);
          const edgeMatches =
            branchTaken === "true"
              ? handle === "true" || handle === "default"
              : handle === "false";
          if (edgeMatches) {
            activeNodeIds.add(edge.target);
            activatedTargets.push(edge.target);
          } else {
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
          for (const target of activatedTargets) activeNodeIds.add(target);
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
        } catch (err: any) {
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
      for (const target of activatedTargets) activeNodeIds.add(target);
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
    const runStatus: WorkflowDagRun["status"] =
      failedNodeIds.length > 0 ? "failed" : dryRun ? "simulated" : "completed";

    const run: WorkflowDagRun = {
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

  private executeBuiltinNode(
    node: WorkflowDagNode,
    payload: Record<string, unknown>,
    dryRun: boolean
  ): Record<string, unknown> {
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
      const durationSeconds =
        cfg.durationSeconds !== undefined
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
    const description =
      typeof cfg.description === "string"
        ? interpolateTemplate(cfg.description, payload)
        : node.label;
    return {
      actionType,
      description,
      parameters: cfg.parameters && typeof cfg.parameters === "object" ? cfg.parameters : {},
      applied: !dryRun,
    };
  }

  private async executeIpaasWebhookNode(params: {
    tenantId: string;
    dag: WorkflowDagDefinition;
    runId: string;
    node: WorkflowDagNode;
    payload: Record<string, unknown>;
    dryRun: boolean;
    fetchImpl?: typeof fetch;
    dnsLookup?: DnsLookupFn;
  }): Promise<Record<string, unknown>> {
    const cfg = params.node.config || {};
    const providerKeyInput = String(cfg.providerKey || "custom_webhook");
    const catalog = getIpaasCatalogEntry(providerKeyInput);

    const connectorCtx = await this.resolveConnectorForExecution(
      params.tenantId,
      catalog.providerKey
    );

    const overrideUrl = typeof cfg.webhookUrl === "string" ? cfg.webhookUrl.trim() : "";
    const targetUrl = overrideUrl || connectorCtx?.stored.webhookUrl || "";

    if (!targetUrl) {
      throw new WorkflowDagError(
        `iPaaS connector '${catalog.providerKey}' is not configured with a webhookUrl for this tenant.`,
        400,
        "WORKFLOW_IPAAS_NOT_CONFIGURED"
      );
    }

    if (connectorCtx && !connectorCtx.stored.enabled && !overrideUrl) {
      throw new WorkflowDagError(
        `iPaaS connector '${catalog.providerKey}' is currently disabled.`,
        400,
        "WORKFLOW_IPAAS_NOT_CONFIGURED"
      );
    }

    // Re-validate outbound destination URL on every execution (SSRF + DNS rebinding guard)
    const safeUrl = await this.assertSafeUrl(targetUrl, params.dnsLookup);

    const signingSecret =
      connectorCtx?.secrets.signingSecret ||
      `ephemeral_${crypto.randomBytes(16).toString("hex")}`;
    const apiKey = connectorCtx?.secrets.apiKey;

    const signatureHeader =
      (typeof cfg.signatureHeader === "string" && cfg.signatureHeader.trim()) ||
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
    const hmacHex = computeHmacSignature(serializedBody, signingSecret, "sha256");
    const formattedSignature = `${catalog.signaturePrefix}${hmacHex}`;

    const nodeCustomHeaders = sanitizeCustomHeaders(
      cfg.customHeaders as Record<string, string> | undefined
    );
    const outboundHeaders: Record<string, string> = {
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
    const signingSecretMasked = CredentialVaultService.maskSecret(signingSecret, {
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
    } finally {
      clearTimeout(timeout);
    }
  }

  async listRuns(
    tenantId: string,
    dagId?: string,
    limit = 50
  ): Promise<WorkflowDagRun[]> {
    const cleanTenantId = assertTenantId(tenantId);
    const runs = await this.store.loadRuns(cleanTenantId);
    const clampedLimit = Math.max(1, Math.min(200, Number(limit) || 50));
    const filtered = runs.filter(
      (r) => r.tenantId === cleanTenantId && (!dagId || r.dagId === dagId)
    );
    return filtered.slice(0, clampedLimit);
  }
}
