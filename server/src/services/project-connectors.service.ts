import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { CredentialVaultService } from "./security/credential-vault.service";
import {
  assertSafeOutboundUrl,
  SsrfGuardError,
  type SsrfGuardOptions,
} from "./security/ssrf-guard.service";

/**
 * MASTERHRMS — Project External Connectors Service
 *
 * Manages all 10 WorkDo-parity project connectors across Management
 * (`github`, `clickup`, `asana`, `jira`, `trello`, `microsoft_todo`, `wrike`)
 * and Communications (`slack`, `telegram`, `whatsapp`):
 *  - AES-256-GCM tenant+project+provider AAD secret encryption via `CredentialVaultService`
 *  - Strictly masked credential reads (never returns raw tokens or webhook secrets)
 *  - SSRF egress protection via `assertSafeOutboundUrl` on self-hosted/custom `baseUrl`
 *  - Canonical task normalization for Jira, Trello, Asana, Microsoft To Do, GitHub, ClickUp, and Wrike
 *  - Idempotent external task deduplication by deterministic `externalKey = "${providerKey}:${externalId}"`
 */

export const PROJECT_CONNECTOR_SETTING_GROUP = "project_connectors";

export const PROJECT_CONNECTOR_PROVIDER_KEYS = [
  "github",
  "clickup",
  "asana",
  "jira",
  "trello",
  "microsoft_todo",
  "wrike",
  "slack",
  "telegram",
  "whatsapp",
] as const;

export type ProjectConnectorProviderKey = (typeof PROJECT_CONNECTOR_PROVIDER_KEYS)[number];
export type ProjectConnectorCategory = "management" | "communications";

export interface ProjectIntegrationCatalogEntry {
  providerKey: ProjectConnectorProviderKey;
  name: string;
  domain: string;
  category: ProjectConnectorCategory;
  description: string;
}

export const PROJECT_INTEGRATION_CATALOG: readonly ProjectIntegrationCatalogEntry[] = [
  {
    providerKey: "github",
    name: "GitHub",
    domain: "github.io",
    category: "management",
    description:
      "GitHub integration links apps/services with GitHub for smooth collaboration, aiding version control, code review, and workflow automation.",
  },
  {
    providerKey: "clickup",
    name: "ClickUp",
    domain: "clickup.com",
    category: "management",
    description:
      "ClickUp: Versatile project management platform for seamless task organization, collaboration, and productivity.",
  },
  {
    providerKey: "asana",
    name: "Asana",
    domain: "asana.com",
    category: "management",
    description:
      "Asana streamlines project management with intuitive tools for seamless collaboration and simplifying task tracking.",
  },
  {
    providerKey: "jira",
    name: "Jira Atlassian",
    domain: "atlassian.com",
    category: "management",
    description:
      "Jira is a robust project management tool that facilitates team collaboration and task tracking, equipped with powerful features.",
  },
  {
    providerKey: "trello",
    name: "Trello",
    domain: "trello.com",
    category: "management",
    description:
      "Trello connects visual boards, lists, and cards with your Master HRMS project workspace for seamless task synchronization.",
  },
  {
    providerKey: "microsoft_todo",
    name: "Microsoft To Do",
    domain: "to-do.office.com",
    category: "management",
    description:
      "Microsoft To Do synchronizes Microsoft 365 task lists, priorities, and due dates directly into your project task backlog.",
  },
  {
    providerKey: "wrike",
    name: "Wrike",
    domain: "wrike.com",
    category: "management",
    description:
      "Wrike is a versatile project management platform that simplifies team collaboration and task management, offering customizable features.",
  },
  {
    providerKey: "slack",
    name: "Slack",
    domain: "slack.com",
    category: "communications",
    description:
      "Slack is a popular communication platform that simplifies team collaboration, offering real-time messaging and file sharing.",
  },
  {
    providerKey: "telegram",
    name: "Telegram",
    domain: "telegram.org",
    category: "communications",
    description:
      "Telegram is a messaging app offering secure, fast communication with features like chats, groups, and file sharing.",
  },
  {
    providerKey: "whatsapp",
    name: "WhatsApp",
    domain: "whatsapp.com",
    category: "communications",
    description:
      "WhatsApp is a widely-used messaging app known for its ease of use, enabling text, voice, and video alerts across devices.",
  },
] as const;

export const DEFAULT_CONNECTOR_SCOPES = ["contact", "timeline_events", "basic_auth"] as const;

export type ProjectConnectorErrorCode =
  | "INVALID_TENANT"
  | "INVALID_PROJECT"
  | "UNKNOWN_PROVIDER"
  | "INVALID_EXTERNAL_ITEM"
  | "CONNECTOR_DISABLED";

export class ProjectConnectorError extends Error {
  public readonly code: ProjectConnectorErrorCode;
  public readonly statusCode: number;

  constructor(code: ProjectConnectorErrorCode, message: string, statusCode = 400) {
    super(message);
    this.name = "ProjectConnectorError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface ProjectConnectorSecretBundle {
  apiToken?: string;
  webhookSecret?: string;
}

export interface StoredProjectConnectorRecord {
  tenantId: string;
  projectId: string;
  providerKey: ProjectConnectorProviderKey;
  category: ProjectConnectorCategory;
  isEnabled: boolean;
  scopes: string[];
  baseUrl: string | null;
  workspaceKey: string | null;
  /** AES-256-GCM versioned envelope from CredentialVaultService (`v1:<iv>:<tag>:<cipher>`). */
  encryptedCredentials: string | null;
  hasApiToken: boolean;
  maskedToken: string;
  hasWebhookSecret: boolean;
  maskedWebhookSecret: string;
  connectedBy: string | null;
  connectedAt: string | null;
  lastSyncedAt: string | null;
  syncedCount: number;
  syncedExternalKeys: string[];
  updatedAt: string;
  updatedBy: string | null;
}

export interface SaveProjectConnectorConfigInput {
  tenantId: string;
  projectId: string;
  providerKey: string;
  isEnabled: boolean;
  scopes?: string[];
  baseUrl?: string | null;
  apiToken?: string | null;
  webhookSecret?: string | null;
  workspaceKey?: string | null;
  actor?: string | null;
  /** Optional SSRF guard options (e.g., injectable DNS lookup for deterministic tests). */
  ssrfOptions?: SsrfGuardOptions;
}

export interface MaskedProjectConnectorConfig {
  providerKey: ProjectConnectorProviderKey;
  name: string;
  domain: string;
  category: ProjectConnectorCategory;
  description: string;
  isEnabled: boolean;
  scopes: string[];
  baseUrl: string | null;
  workspaceKey: string | null;
  hasApiToken: boolean;
  maskedToken: string;
  hasWebhookSecret: boolean;
  maskedWebhookSecret: string;
  connectedAt: string | null;
  connectedBy: string | null;
  lastSyncedAt: string | null;
  syncedCount: number;
  updatedAt: string | null;
}

export interface NormalizedProjectTask {
  externalKey: string;
  providerKey: ProjectConnectorProviderKey;
  externalId: string;
  taskKey: string;
  title: string;
  description: string;
  status: "todo" | "in_progress" | "in_review" | "done";
  priority: "low" | "medium" | "high" | "critical";
  dueDate: string | null;
  tags: string[];
  externalUrl: string | null;
  assigneeName: string | null;
  rawStatus: string | null;
  sourceMetadata: Record<string, unknown>;
}

export interface SyncExternalTasksInput {
  tenantId: string;
  projectId: string;
  providerKey: string;
  items: unknown[];
  existingExternalKeys?: Iterable<string> | Map<string, string> | Record<string, string>;
}

export interface SyncExternalTasksResult {
  providerKey: ProjectConnectorProviderKey;
  syncedCount: number;
  created: number;
  updated: number;
  skipped: number;
  lastSyncedAt: string;
  createdTasks: NormalizedProjectTask[];
  updatedTasks: Array<NormalizedProjectTask & { existingTaskId?: string }>;
  tasks: NormalizedProjectTask[];
}

export interface ProjectConnectorsStore {
  getRecord(
    tenantId: string,
    projectId: string,
    providerKey: ProjectConnectorProviderKey
  ): Promise<StoredProjectConnectorRecord | null>;
  listRecords(tenantId: string, projectId: string): Promise<StoredProjectConnectorRecord[]>;
  saveRecord(record: StoredProjectConnectorRecord): Promise<void>;
}

function getDb() {
  return (rawPrisma || proxiedPrisma) as any;
}

function connectorSettingKey(projectId: string, providerKey: ProjectConnectorProviderKey): string {
  // Max length: 3 ("pc:") + 36 (UUID) + 1 (":") + 14 ("microsoft_todo") = 54 <= 100 (Setting.key VarChar(100))
  return `pc:${projectId}:${providerKey}`;
}

function connectorSettingPrefix(projectId: string): string {
  return `pc:${projectId}:`;
}

class PrismaProjectConnectorsStore implements ProjectConnectorsStore {
  async getRecord(
    tenantId: string,
    projectId: string,
    providerKey: ProjectConnectorProviderKey
  ): Promise<StoredProjectConnectorRecord | null> {
    const db = getDb();
    if (!db?.setting?.findFirst) return null;
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: PROJECT_CONNECTOR_SETTING_GROUP,
        key: connectorSettingKey(projectId, providerKey),
      },
    });
    if (!row?.valueJson || typeof row.valueJson !== "object") return null;
    return row.valueJson as StoredProjectConnectorRecord;
  }

  async listRecords(tenantId: string, projectId: string): Promise<StoredProjectConnectorRecord[]> {
    const db = getDb();
    if (!db?.setting?.findMany) return [];
    const prefix = connectorSettingPrefix(projectId);
    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: PROJECT_CONNECTOR_SETTING_GROUP,
        key: { startsWith: prefix },
      },
    });
    return (Array.isArray(rows) ? rows : [])
      .map((r: any) => r?.valueJson)
      .filter((v: any): v is StoredProjectConnectorRecord => Boolean(v && typeof v === "object"));
  }

  async saveRecord(record: StoredProjectConnectorRecord): Promise<void> {
    const db = getDb();
    if (!db?.setting?.upsert) return;
    const key = connectorSettingKey(record.projectId, record.providerKey);
    await db.setting.upsert({
      where: {
        scope_scopeId_key: {
          scope: "TENANT",
          scopeId: record.tenantId,
          key,
        },
      },
      create: {
        scope: "TENANT",
        scopeId: record.tenantId,
        group: PROJECT_CONNECTOR_SETTING_GROUP,
        key,
        valueJson: record as any,
        valueType: "json",
        isSecret: Boolean(record.encryptedCredentials),
        updatedBy: record.updatedBy ? record.updatedBy.slice(0, 36) : null,
      },
      update: {
        group: PROJECT_CONNECTOR_SETTING_GROUP,
        valueJson: record as any,
        valueType: "json",
        isSecret: Boolean(record.encryptedCredentials),
        updatedBy: record.updatedBy ? record.updatedBy.slice(0, 36) : null,
      },
    });
  }
}

export class InMemoryProjectConnectorsStore implements ProjectConnectorsStore {
  private readonly records = new Map<string, StoredProjectConnectorRecord>();

  private mapKey(tenantId: string, projectId: string, providerKey: string): string {
    return `${tenantId}::${projectId}::${providerKey}`;
  }

  async getRecord(
    tenantId: string,
    projectId: string,
    providerKey: ProjectConnectorProviderKey
  ): Promise<StoredProjectConnectorRecord | null> {
    const rec = this.records.get(this.mapKey(tenantId, projectId, providerKey));
    return rec ? structuredClone(rec) : null;
  }

  async listRecords(tenantId: string, projectId: string): Promise<StoredProjectConnectorRecord[]> {
    const prefix = `${tenantId}::${projectId}::`;
    const list: StoredProjectConnectorRecord[] = [];
    for (const [k, v] of this.records.entries()) {
      if (k.startsWith(prefix)) list.push(structuredClone(v));
    }
    return list;
  }

  async saveRecord(record: StoredProjectConnectorRecord): Promise<void> {
    this.records.set(
      this.mapKey(record.tenantId, record.projectId, record.providerKey),
      structuredClone(record)
    );
  }

  clear(): void {
    this.records.clear();
  }
}

const CATALOG_MAP = new Map<ProjectConnectorProviderKey, ProjectIntegrationCatalogEntry>(
  PROJECT_INTEGRATION_CATALOG.map((entry) => [entry.providerKey, entry])
);

function isProviderKey(value: string): value is ProjectConnectorProviderKey {
  return CATALOG_MAP.has(value as ProjectConnectorProviderKey);
}

function requireTenantId(tenantId: string): string {
  const clean = typeof tenantId === "string" ? tenantId.trim() : "";
  if (!clean || clean.includes(":") || clean.includes("\0")) {
    throw new ProjectConnectorError(
      "INVALID_TENANT",
      "A valid tenantId (without ':' or null bytes) is required.",
      400
    );
  }
  return clean;
}

function requireProjectId(projectId: string): string {
  const clean = typeof projectId === "string" ? projectId.trim() : "";
  if (!clean) {
    throw new ProjectConnectorError("INVALID_PROJECT", "A valid projectId is required.", 400);
  }
  return clean;
}

function requireProviderDefinition(providerKey: string): ProjectIntegrationCatalogEntry {
  const clean = typeof providerKey === "string" ? providerKey.trim().toLowerCase() : "";
  if (!isProviderKey(clean)) {
    throw new ProjectConnectorError(
      "UNKNOWN_PROVIDER",
      `Unsupported project integration provider '${String(providerKey)}'.`,
      404
    );
  }
  return CATALOG_MAP.get(clean)!;
}

function looksLikeMaskedPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === "****" || trimmed.startsWith("****...") || trimmed.includes("****...");
}

function normalizeStatus(
  rawStatus?: unknown,
  completed?: boolean
): "todo" | "in_progress" | "in_review" | "done" {
  if (completed === true) return "done";
  const text = String(rawStatus ?? "")
    .trim()
    .toLowerCase();
  if (!text) return "todo";

  if (
    /(^|[\s_-])(done|complete|completed|closed|resolved|finished|shipped|archived)([\s_-]|$)/.test(
      text
    )
  ) {
    return "done";
  }
  if (
    /(review|qa|testing|verify|verification|waiting|waitingonothers|approval|pull.?request)/.test(
      text
    )
  ) {
    return "in_review";
  }
  if (/(progress|inprogress|doing|active|working|started|developing|ongoing)/.test(text)) {
    return "in_progress";
  }
  return "todo";
}

function normalizePriority(rawPriority?: unknown): "low" | "medium" | "high" | "critical" {
  const text = String(rawPriority ?? "")
    .trim()
    .toLowerCase();
  if (!text) return "medium";

  if (/(critical|highest|urgent|blocker|p0|p1|emergency|immediate)/.test(text)) {
    return "critical";
  }
  if (/(high|important|major|p2)/.test(text)) {
    return "high";
  }
  if (/(low|lowest|minor|trivial|p4|backlog)/.test(text)) {
    return "low";
  }
  return "medium";
}

function normalizeIsoDate(rawDate: unknown): string | null {
  if (rawDate === null || rawDate === undefined || rawDate === "") return null;

  if (rawDate instanceof Date) {
    return Number.isNaN(rawDate.getTime()) ? null : rawDate.toISOString();
  }

  if (typeof rawDate === "number" && Number.isFinite(rawDate)) {
    const d = new Date(rawDate);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  if (typeof rawDate === "object" && rawDate !== null && "dateTime" in rawDate) {
    return normalizeIsoDate((rawDate as Record<string, unknown>).dateTime);
  }

  const str = String(rawDate).trim();
  if (!str) return null;

  // ClickUp often delivers due_date as stringified epoch milliseconds (e.g., "1766188800000")
  if (/^\d{10,13}$/.test(str)) {
    const ms = str.length === 10 ? Number(str) * 1000 : Number(str);
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // Handle Microsoft Graph timestamps like "2026-12-20T00:00:00.0000000" (append Z if missing tz)
  const normalizedStr =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(str) ? `${str}Z` : str;
  const parsed = new Date(normalizedStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function extractJiraDescription(desc: unknown): string {
  if (typeof desc === "string") return desc.trim();
  if (!desc || typeof desc !== "object") return "";
  // Extract plain text from Atlassian Document Format (ADF) trees safely
  const chunks: string[] = [];
  const walk = (node: any) => {
    if (!node || typeof node !== "object") return;
    if (typeof node.text === "string") chunks.push(node.text);
    if (Array.isArray(node.content)) {
      for (const child of node.content) walk(child);
    }
  };
  walk(desc);
  return chunks.join(" ").trim();
}

function extractTagNames(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const out: string[] = [];
  for (const item of rawList) {
    if (typeof item === "string" && item.trim()) {
      out.push(item.trim());
    } else if (item && typeof item === "object") {
      const label = (item as any).name ?? (item as any).label ?? (item as any).title;
      if (typeof label === "string" && label.trim()) {
        out.push(label.trim());
      }
    }
  }
  return out;
}

function dedupeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

function inferPriorityFromLabels(labels: string[]): "low" | "medium" | "high" | "critical" {
  for (const label of labels) {
    const mapped = normalizePriority(label);
    if (mapped !== "medium") return mapped;
  }
  return "medium";
}

function buildShortTaskKey(prefix: string, rawCode: string): string {
  const sanitized = rawCode.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 20);
  const candidate = sanitized ? `${prefix}-${sanitized}` : `${prefix}-EXT`;
  return candidate.slice(0, 30);
}

function toExistingKeyMap(
  existingExternalKeys?: Iterable<string> | Map<string, string> | Record<string, string>
): Map<string, string | undefined> | null {
  if (existingExternalKeys === undefined) return null;
  const map = new Map<string, string | undefined>();
  if (existingExternalKeys instanceof Map) {
    for (const [k, v] of existingExternalKeys.entries()) {
      if (k) map.set(String(k), v);
    }
    return map;
  }
  if (Symbol.iterator in Object(existingExternalKeys)) {
    for (const k of existingExternalKeys as Iterable<string>) {
      if (k) map.set(String(k), undefined);
    }
    return map;
  }
  for (const [k, v] of Object.entries(existingExternalKeys as Record<string, string>)) {
    if (k) map.set(k, v);
  }
  return map;
}

export class ProjectConnectorsService {
  private static store: ProjectConnectorsStore = new PrismaProjectConnectorsStore();

  static setStore(customStore: ProjectConnectorsStore): void {
    ProjectConnectorsService.store = customStore;
  }

  static resetStore(): void {
    ProjectConnectorsService.store = new PrismaProjectConnectorsStore();
  }

  static getCatalog(): readonly ProjectIntegrationCatalogEntry[] {
    return PROJECT_INTEGRATION_CATALOG;
  }

  static getProviderDefinition(providerKey: string): ProjectIntegrationCatalogEntry | undefined {
    const clean = typeof providerKey === "string" ? providerKey.trim().toLowerCase() : "";
    return isProviderKey(clean) ? CATALOG_MAP.get(clean) : undefined;
  }

  static vaultNamespace(projectId: string, providerKey: ProjectConnectorProviderKey): string {
    return `project_connector:${projectId}:${providerKey}`;
  }

  private static toMaskedView(
    def: ProjectIntegrationCatalogEntry,
    stored?: StoredProjectConnectorRecord | null,
    dbConn?: {
      isEnabled?: boolean;
      scopes?: unknown;
      connectedAt?: Date | string | null;
      connectedBy?: string | null;
      updatedAt?: Date | string | null;
    } | null
  ): MaskedProjectConnectorConfig {
    const scopes = Array.isArray(dbConn?.scopes)
      ? dbConn!.scopes.map(String)
      : Array.isArray(stored?.scopes) && stored!.scopes.length > 0
        ? stored!.scopes
        : [...DEFAULT_CONNECTOR_SCOPES];

    const connectedAtRaw = dbConn?.connectedAt ?? stored?.connectedAt ?? null;
    const connectedAt =
      connectedAtRaw instanceof Date
        ? connectedAtRaw.toISOString()
        : typeof connectedAtRaw === "string"
          ? connectedAtRaw
          : null;

    const updatedAtRaw = stored?.updatedAt ?? dbConn?.updatedAt ?? null;
    const updatedAt =
      updatedAtRaw instanceof Date
        ? updatedAtRaw.toISOString()
        : typeof updatedAtRaw === "string"
          ? updatedAtRaw
          : null;

    return {
      providerKey: def.providerKey,
      name: def.name,
      domain: def.domain,
      category: def.category,
      description: def.description,
      isEnabled: dbConn?.isEnabled !== undefined ? Boolean(dbConn.isEnabled) : Boolean(stored?.isEnabled),
      scopes,
      baseUrl: stored?.baseUrl ?? null,
      workspaceKey: stored?.workspaceKey ?? null,
      hasApiToken: Boolean(stored?.hasApiToken),
      maskedToken: stored?.maskedToken ?? "",
      hasWebhookSecret: Boolean(stored?.hasWebhookSecret),
      maskedWebhookSecret: stored?.maskedWebhookSecret ?? "",
      connectedAt,
      connectedBy: dbConn?.connectedBy ?? stored?.connectedBy ?? null,
      lastSyncedAt: stored?.lastSyncedAt ?? null,
      syncedCount: Number(stored?.syncedCount ?? 0),
      updatedAt,
    };
  }

  /**
   * Saves a project connector configuration:
   * - Validates optional custom `baseUrl` via `assertSafeOutboundUrl` (blocks loopback/RFC-1918/IMDS)
   * - Encrypts `apiToken` and `webhookSecret` via `CredentialVaultService.encryptJson` bound to tenant+project+provider AAD
   * - Returns strictly masked metadata (`hasApiToken`, `maskedToken`, never plaintext secrets)
   */
  static async saveConnectorConfig(
    input: SaveProjectConnectorConfigInput
  ): Promise<MaskedProjectConnectorConfig> {
    const cleanTenantId = requireTenantId(input.tenantId);
    const cleanProjectId = requireProjectId(input.projectId);
    const def = requireProviderDefinition(input.providerKey);

    // 1. Validate optional custom baseUrl via SSRF guard
    let resolvedBaseUrl: string | null | undefined = undefined;
    if (input.baseUrl !== undefined) {
      if (input.baseUrl === null || String(input.baseUrl).trim() === "") {
        resolvedBaseUrl = null;
      } else {
        const validated = await assertSafeOutboundUrl(String(input.baseUrl).trim(), input.ssrfOptions);
        resolvedBaseUrl = validated.url;
      }
    }

    const existing = await ProjectConnectorsService.store.getRecord(
      cleanTenantId,
      cleanProjectId,
      def.providerKey
    );

    const namespace = ProjectConnectorsService.vaultNamespace(cleanProjectId, def.providerKey);

    // 2. Preserve existing encrypted credentials unless explicitly overwritten or cleared
    const secrets: ProjectConnectorSecretBundle = {};
    if (
      existing?.encryptedCredentials &&
      CredentialVaultService.isEncryptedEnvelope(existing.encryptedCredentials)
    ) {
      try {
        const decrypted = CredentialVaultService.decryptJson<ProjectConnectorSecretBundle>(
          cleanTenantId,
          namespace,
          existing.encryptedCredentials
        );
        if (decrypted?.apiToken) secrets.apiToken = decrypted.apiToken;
        if (decrypted?.webhookSecret) secrets.webhookSecret = decrypted.webhookSecret;
      } catch {
        // Re-key cleanly if previous envelope is unreadable
      }
    }

    if (input.apiToken !== undefined) {
      if (input.apiToken === null || String(input.apiToken).trim() === "") {
        delete secrets.apiToken;
      } else if (!looksLikeMaskedPlaceholder(String(input.apiToken))) {
        secrets.apiToken = String(input.apiToken).trim();
      }
    }

    if (input.webhookSecret !== undefined) {
      if (input.webhookSecret === null || String(input.webhookSecret).trim() === "") {
        delete secrets.webhookSecret;
      } else if (!looksLikeMaskedPlaceholder(String(input.webhookSecret))) {
        secrets.webhookSecret = String(input.webhookSecret).trim();
      }
    }

    const hasAnySecret = Boolean(secrets.apiToken || secrets.webhookSecret);
    const encryptedCredentials = hasAnySecret
      ? CredentialVaultService.encryptJson(cleanTenantId, namespace, secrets)
      : null;

    const nowIso = new Date().toISOString();
    const scopes = Array.isArray(input.scopes)
      ? input.scopes.map((s) => String(s).trim()).filter(Boolean)
      : existing?.scopes && existing.scopes.length > 0
        ? existing.scopes
        : [...DEFAULT_CONNECTOR_SCOPES];

    const workspaceKey =
      input.workspaceKey !== undefined
        ? input.workspaceKey
          ? String(input.workspaceKey).trim()
          : null
        : existing?.workspaceKey ?? null;

    const actor = input.actor ? String(input.actor).trim() : null;
    const isEnabled = Boolean(input.isEnabled);

    const record: StoredProjectConnectorRecord = {
      tenantId: cleanTenantId,
      projectId: cleanProjectId,
      providerKey: def.providerKey,
      category: def.category,
      isEnabled,
      scopes,
      baseUrl: resolvedBaseUrl !== undefined ? resolvedBaseUrl : existing?.baseUrl ?? null,
      workspaceKey,
      encryptedCredentials,
      hasApiToken: Boolean(secrets.apiToken),
      maskedToken: secrets.apiToken
        ? CredentialVaultService.maskSecret(secrets.apiToken, { preserveKnownPrefix: true })
        : "",
      hasWebhookSecret: Boolean(secrets.webhookSecret),
      maskedWebhookSecret: secrets.webhookSecret
        ? CredentialVaultService.maskSecret(secrets.webhookSecret, { preserveKnownPrefix: true })
        : "",
      connectedBy: isEnabled ? actor || existing?.connectedBy || null : null,
      connectedAt: isEnabled ? existing?.connectedAt || nowIso : null,
      lastSyncedAt: existing?.lastSyncedAt ?? null,
      syncedCount: existing?.syncedCount ?? 0,
      syncedExternalKeys: Array.isArray(existing?.syncedExternalKeys)
        ? existing!.syncedExternalKeys
        : [],
      updatedAt: nowIso,
      updatedBy: actor,
    };

    await ProjectConnectorsService.store.saveRecord(record);
    return ProjectConnectorsService.toMaskedView(def, record);
  }

  /**
   * Returns masked metadata for a single connector (zero plaintext secrets).
   */
  static async getMaskedConnectorConfig(
    tenantId: string,
    projectId: string,
    providerKey: string
  ): Promise<MaskedProjectConnectorConfig> {
    const cleanTenantId = requireTenantId(tenantId);
    const cleanProjectId = requireProjectId(projectId);
    const def = requireProviderDefinition(providerKey);
    const stored = await ProjectConnectorsService.store.getRecord(
      cleanTenantId,
      cleanProjectId,
      def.providerKey
    );
    return ProjectConnectorsService.toMaskedView(def, stored);
  }

  /**
   * Lists all 10 connectors for a project, merging DB connection state with Vault-backed masked metadata.
   */
  static async listMaskedConnectorConfigs(
    tenantId: string,
    projectId: string,
    dbConnections: Array<{
      providerKey: string;
      isEnabled?: boolean;
      scopes?: unknown;
      connectedAt?: Date | string | null;
      connectedBy?: string | null;
      updatedAt?: Date | string | null;
    }> = []
  ): Promise<MaskedProjectConnectorConfig[]> {
    const cleanTenantId = requireTenantId(tenantId);
    const cleanProjectId = requireProjectId(projectId);

    const [storedList] = await Promise.all([
      ProjectConnectorsService.store.listRecords(cleanTenantId, cleanProjectId),
    ]);

    const storedMap = new Map(storedList.map((rec) => [rec.providerKey, rec]));
    const dbMap = new Map(dbConnections.map((conn) => [conn.providerKey, conn]));

    return PROJECT_INTEGRATION_CATALOG.map((def) =>
      ProjectConnectorsService.toMaskedView(
        def,
        storedMap.get(def.providerKey),
        dbMap.get(def.providerKey)
      )
    );
  }

  /**
   * Decrypts stored credentials for outbound sync execution using tenant+project+provider AAD.
   * Throws `CredentialVaultError` if tampered or decrypted under a mismatched tenant/project/provider.
   */
  static async decryptConnectorSecrets(
    tenantId: string,
    projectId: string,
    providerKey: string
  ): Promise<ProjectConnectorSecretBundle> {
    const cleanTenantId = requireTenantId(tenantId);
    const cleanProjectId = requireProjectId(projectId);
    const def = requireProviderDefinition(providerKey);
    const stored = await ProjectConnectorsService.store.getRecord(
      cleanTenantId,
      cleanProjectId,
      def.providerKey
    );
    if (!stored?.encryptedCredentials) return {};
    return CredentialVaultService.decryptJson<ProjectConnectorSecretBundle>(
      cleanTenantId,
      ProjectConnectorsService.vaultNamespace(cleanProjectId, def.providerKey),
      stored.encryptedCredentials
    );
  }

  /**
   * Internal / audit inspection accessor returning the persisted Vault record (contains ciphertext envelope, never plaintext).
   */
  static async getStoredConnectorRecord(
    tenantId: string,
    projectId: string,
    providerKey: string
  ): Promise<StoredProjectConnectorRecord | null> {
    const cleanTenantId = requireTenantId(tenantId);
    const cleanProjectId = requireProjectId(projectId);
    const def = requireProviderDefinition(providerKey);
    return ProjectConnectorsService.store.getRecord(cleanTenantId, cleanProjectId, def.providerKey);
  }

  /**
   * Updates sync telemetry (`lastSyncedAt`, `syncedCount`, `syncedExternalKeys`) after a sync run.
   */
  static async recordSyncMetadata(params: {
    tenantId: string;
    projectId: string;
    providerKey: string;
    syncedCount: number;
    lastSyncedAt: string;
    externalKeys?: string[];
  }): Promise<void> {
    const cleanTenantId = requireTenantId(params.tenantId);
    const cleanProjectId = requireProjectId(params.projectId);
    const def = requireProviderDefinition(params.providerKey);
    const existing = await ProjectConnectorsService.store.getRecord(
      cleanTenantId,
      cleanProjectId,
      def.providerKey
    );
    const mergedKeys = Array.from(
      new Set([...(existing?.syncedExternalKeys || []), ...(params.externalKeys || [])])
    );
    const effectiveSyncedCount = Math.max(params.syncedCount, mergedKeys.length);

    const record: StoredProjectConnectorRecord = existing
      ? {
          ...existing,
          lastSyncedAt: params.lastSyncedAt,
          syncedCount: effectiveSyncedCount,
          syncedExternalKeys: mergedKeys,
          updatedAt: params.lastSyncedAt,
        }
      : {
          tenantId: cleanTenantId,
          projectId: cleanProjectId,
          providerKey: def.providerKey,
          category: def.category,
          isEnabled: true,
          scopes: [...DEFAULT_CONNECTOR_SCOPES],
          baseUrl: null,
          workspaceKey: null,
          encryptedCredentials: null,
          hasApiToken: false,
          maskedToken: "",
          hasWebhookSecret: false,
          maskedWebhookSecret: "",
          connectedBy: null,
          connectedAt: params.lastSyncedAt,
          lastSyncedAt: params.lastSyncedAt,
          syncedCount: effectiveSyncedCount,
          syncedExternalKeys: mergedKeys,
          updatedAt: params.lastSyncedAt,
          updatedBy: null,
        };

    await ProjectConnectorsService.store.saveRecord(record);
  }

  /**
   * Normalizes an external provider item (Jira, Trello, Asana, Microsoft To Do, GitHub, ClickUp, Wrike)
   * into a canonical Master HRMS `NormalizedProjectTask` with deterministic `externalKey = "${providerKey}:${externalId}"`.
   */
  static normalizeExternalTask(providerKey: string, rawItem: unknown): NormalizedProjectTask {
    const def = requireProviderDefinition(providerKey);
    if (!rawItem || typeof rawItem !== "object") {
      throw new ProjectConnectorError(
        "INVALID_EXTERNAL_ITEM",
        `External ${def.providerKey} item must be a non-null object.`,
        400
      );
    }

    const raw = rawItem as Record<string, any>;
    let externalId = "";
    let taskKey = "";
    let title = "";
    let description = "";
    let status: "todo" | "in_progress" | "in_review" | "done" = "todo";
    let priority: "low" | "medium" | "high" | "critical" = "medium";
    let dueDate: string | null = null;
    let tags: string[] = [];
    let externalUrl: string | null = null;
    let assigneeName: string | null = null;
    let rawStatus: string | null = null;
    let sourceMetadata: Record<string, unknown> = {};

    switch (def.providerKey) {
      case "jira": {
        const fields = (raw.fields && typeof raw.fields === "object" ? raw.fields : {}) as Record<
          string,
          any
        >;
        externalId = String(raw.key ?? raw.id ?? "").trim();
        taskKey = externalId ? externalId.slice(0, 30) : "";
        title = String(fields.summary ?? raw.summary ?? raw.title ?? "").trim();
        description = extractJiraDescription(fields.description ?? raw.description);
        rawStatus = fields.status?.name ? String(fields.status.name) : raw.status ? String(raw.status) : null;
        status = normalizeStatus(rawStatus);
        priority = normalizePriority(fields.priority?.name ?? raw.priority);
        dueDate = normalizeIsoDate(fields.duedate ?? fields.dueDate ?? raw.dueDate);
        tags = dedupeTags(["jira", ...extractTagNames(fields.labels ?? raw.labels)]);
        assigneeName = fields.assignee?.displayName ?? fields.assignee?.name ?? null;
        externalUrl = typeof raw.self === "string" ? raw.self : typeof raw.url === "string" ? raw.url : null;
        sourceMetadata = {
          jiraKey: raw.key ?? null,
          issueType: fields.issuetype?.name ?? null,
        };
        break;
      }

      case "trello": {
        externalId = String(raw.id ?? "").trim();
        taskKey = buildShortTaskKey("TRL", String(raw.idShort ?? externalId.slice(0, 8).toUpperCase()));
        title = String(raw.name ?? raw.title ?? "").trim();
        description = String(raw.desc ?? raw.description ?? "").trim();
        const trelloListSignal = raw.listName ?? raw.list?.name ?? raw.status ?? raw.idList ?? "";
        rawStatus = trelloListSignal ? String(trelloListSignal) : null;
        status = normalizeStatus(trelloListSignal, Boolean(raw.closed || raw.dueComplete));
        const trelloLabels = extractTagNames(raw.labels);
        priority = raw.priority ? normalizePriority(raw.priority) : inferPriorityFromLabels(trelloLabels);
        dueDate = normalizeIsoDate(raw.due ?? raw.dueDate);
        tags = dedupeTags(["trello", ...trelloLabels]);
        externalUrl =
          typeof raw.shortUrl === "string"
            ? raw.shortUrl
            : typeof raw.url === "string"
              ? raw.url
              : null;
        sourceMetadata = {
          idList: raw.idList ?? null,
          idBoard: raw.idBoard ?? null,
        };
        break;
      }

      case "asana": {
        externalId = String(raw.gid ?? raw.id ?? "").trim();
        taskKey = buildShortTaskKey("ASN", externalId.slice(-8));
        title = String(raw.name ?? raw.title ?? "").trim();
        description = String(raw.notes ?? raw.description ?? "").trim();
        const sectionName = raw.memberships?.[0]?.section?.name ?? raw.status ?? null;
        rawStatus = raw.completed ? "completed" : sectionName ? String(sectionName) : null;
        status = normalizeStatus(sectionName, Boolean(raw.completed));
        const customPriority = Array.isArray(raw.custom_fields)
          ? raw.custom_fields.find((f: any) => String(f?.name || "").toLowerCase() === "priority")
              ?.display_value
          : undefined;
        priority = normalizePriority(raw.priority ?? customPriority);
        dueDate = normalizeIsoDate(raw.due_at ?? raw.due_on ?? raw.dueDate);
        tags = dedupeTags(["asana", ...extractTagNames(raw.tags)]);
        assigneeName = raw.assignee?.name ?? null;
        externalUrl =
          typeof raw.permalink_url === "string"
            ? raw.permalink_url
            : typeof raw.url === "string"
              ? raw.url
              : null;
        sourceMetadata = {
          asanaGid: raw.gid ?? null,
          completed: Boolean(raw.completed),
        };
        break;
      }

      case "microsoft_todo": {
        externalId = String(raw.id ?? "").trim();
        taskKey = buildShortTaskKey("MS", externalId.slice(0, 10).toUpperCase());
        title = String(raw.title ?? raw.subject ?? raw.name ?? "").trim();
        description = String(raw.body?.content ?? raw.description ?? "").trim();
        rawStatus = raw.status ? String(raw.status) : null;
        status = normalizeStatus(rawStatus);
        priority = normalizePriority(raw.importance ?? raw.priority);
        dueDate = normalizeIsoDate(raw.dueDateTime?.dateTime ?? raw.dueDateTime ?? raw.dueDate);
        tags = dedupeTags(["microsoft_todo", ...extractTagNames(raw.categories)]);
        externalUrl = typeof raw.webLink === "string" ? raw.webLink : typeof raw.url === "string" ? raw.url : null;
        sourceMetadata = {
          importance: raw.importance ?? null,
          dueTimeZone: raw.dueDateTime?.timeZone ?? null,
        };
        break;
      }

      case "github": {
        externalId = String(raw.number ?? raw.id ?? "").trim();
        taskKey = buildShortTaskKey("GH", externalId);
        title = String(raw.title ?? raw.name ?? "").trim();
        description = String(raw.body ?? raw.description ?? "").trim();
        rawStatus = raw.state ? String(raw.state) : raw.status ? String(raw.status) : null;
        status =
          String(raw.state || "").toLowerCase() === "closed"
            ? "done"
            : normalizeStatus(raw.status ?? (raw.draft ? "in_progress" : "todo"));
        const ghLabels = extractTagNames(raw.labels);
        priority = raw.priority ? normalizePriority(raw.priority) : inferPriorityFromLabels(ghLabels);
        dueDate = normalizeIsoDate(raw.milestone?.due_on ?? raw.dueDate);
        tags = dedupeTags(["github", ...ghLabels]);
        assigneeName = raw.assignee?.login ?? raw.assignees?.[0]?.login ?? null;
        externalUrl = typeof raw.html_url === "string" ? raw.html_url : typeof raw.url === "string" ? raw.url : null;
        sourceMetadata = {
          issueNumber: raw.number ?? null,
          state: raw.state ?? null,
        };
        break;
      }

      case "clickup": {
        externalId = String(raw.id ?? raw.custom_id ?? "").trim();
        taskKey = buildShortTaskKey("CU", String(raw.custom_id ?? externalId.slice(0, 10)));
        title = String(raw.name ?? raw.title ?? "").trim();
        description = String(raw.description ?? raw.text_content ?? "").trim();
        rawStatus =
          typeof raw.status === "string"
            ? raw.status
            : raw.status?.status
              ? String(raw.status.status)
              : raw.status?.type
                ? String(raw.status.type)
                : null;
        status = normalizeStatus(rawStatus);
        const cuPriority = typeof raw.priority === "string" ? raw.priority : raw.priority?.priority;
        priority = normalizePriority(cuPriority);
        dueDate = normalizeIsoDate(raw.due_date ?? raw.dueDate);
        tags = dedupeTags(["clickup", ...extractTagNames(raw.tags)]);
        assigneeName = raw.assignees?.[0]?.username ?? raw.assignees?.[0]?.email ?? null;
        externalUrl = typeof raw.url === "string" ? raw.url : null;
        sourceMetadata = {
          customId: raw.custom_id ?? null,
        };
        break;
      }

      case "wrike": {
        externalId = String(raw.id ?? "").trim();
        taskKey = buildShortTaskKey("WRK", externalId.slice(0, 10).toUpperCase());
        title = String(raw.title ?? raw.name ?? "").trim();
        description = String(raw.description ?? raw.briefDescription ?? "").trim();
        rawStatus = raw.status ? String(raw.status) : null;
        status = normalizeStatus(rawStatus);
        priority = normalizePriority(raw.importance ?? raw.priority);
        dueDate = normalizeIsoDate(raw.dates?.due ?? raw.dueDate);
        tags = dedupeTags(["wrike", ...extractTagNames(raw.tags)]);
        externalUrl = typeof raw.permalink === "string" ? raw.permalink : typeof raw.url === "string" ? raw.url : null;
        sourceMetadata = {
          scope: raw.scope ?? null,
        };
        break;
      }

      default: {
        externalId = String(raw.id ?? raw.ts ?? raw.messageId ?? "").trim();
        taskKey = buildShortTaskKey(def.providerKey.slice(0, 4).toUpperCase(), externalId.slice(0, 10));
        title = String(raw.title ?? raw.name ?? raw.text ?? raw.summary ?? "").trim();
        description = String(raw.description ?? raw.text ?? "").trim();
        rawStatus = raw.status ? String(raw.status) : null;
        status = normalizeStatus(rawStatus, Boolean(raw.completed));
        priority = normalizePriority(raw.priority);
        dueDate = normalizeIsoDate(raw.dueDate ?? raw.due);
        tags = dedupeTags([def.providerKey, ...extractTagNames(raw.tags)]);
        externalUrl = typeof raw.url === "string" ? raw.url : null;
        break;
      }
    }

    if (!externalId) {
      throw new ProjectConnectorError(
        "INVALID_EXTERNAL_ITEM",
        `External ${def.providerKey} item is missing a deterministic external identifier.`,
        400
      );
    }

    if (!title) {
      throw new ProjectConnectorError(
        "INVALID_EXTERNAL_ITEM",
        `External ${def.providerKey} item '${externalId}' is missing a title/summary.`,
        400
      );
    }

    const externalKey = `${def.providerKey}:${externalId}`;

    return {
      externalKey,
      providerKey: def.providerKey,
      externalId,
      taskKey: (taskKey || buildShortTaskKey(def.providerKey.slice(0, 4).toUpperCase(), externalId)).slice(0, 30),
      title: title.slice(0, 255),
      description,
      status,
      priority,
      dueDate,
      tags,
      externalUrl,
      assigneeName,
      rawStatus,
      sourceMetadata,
    };
  }

  /**
   * Normalizes and deduplicates external tasks idempotently by `externalKey = "${providerKey}:${externalId}"`.
   * Re-running sync with previously synced items updates existing mappings and creates 0 duplicate tasks.
   */
  static async syncExternalTasks(input: SyncExternalTasksInput): Promise<SyncExternalTasksResult> {
    const cleanTenantId = requireTenantId(input.tenantId);
    const cleanProjectId = requireProjectId(input.projectId);
    const def = requireProviderDefinition(input.providerKey);
    const rawItems = Array.isArray(input.items) ? input.items : [];

    // Resolve existing keys either from explicit caller map/set or persisted connector sync state
    let existingMap = toExistingKeyMap(input.existingExternalKeys);
    if (existingMap === null) {
      const stored = await ProjectConnectorsService.store.getRecord(
        cleanTenantId,
        cleanProjectId,
        def.providerKey
      );
      existingMap = new Map<string, string | undefined>(
        (stored?.syncedExternalKeys || []).map((k) => [k, undefined])
      );
    }

    const seenInBatch = new Set<string>();
    const createdTasks: NormalizedProjectTask[] = [];
    const updatedTasks: Array<NormalizedProjectTask & { existingTaskId?: string }> = [];
    let skipped = 0;

    for (const rawItem of rawItems) {
      let normalized: NormalizedProjectTask;
      try {
        normalized = ProjectConnectorsService.normalizeExternalTask(def.providerKey, rawItem);
      } catch {
        skipped += 1;
        continue;
      }

      if (seenInBatch.has(normalized.externalKey)) {
        // Duplicate item inside the same incoming payload — skip to guarantee idempotency
        skipped += 1;
        continue;
      }
      seenInBatch.add(normalized.externalKey);

      if (existingMap.has(normalized.externalKey)) {
        updatedTasks.push({
          ...normalized,
          existingTaskId: existingMap.get(normalized.externalKey),
        });
      } else {
        createdTasks.push(normalized);
      }
    }

    const lastSyncedAt = new Date().toISOString();
    const allSyncedTasks = [...createdTasks, ...updatedTasks];
    const syncedCount = allSyncedTasks.length;

    await ProjectConnectorsService.recordSyncMetadata({
      tenantId: cleanTenantId,
      projectId: cleanProjectId,
      providerKey: def.providerKey,
      syncedCount,
      lastSyncedAt,
      externalKeys: allSyncedTasks.map((t) => t.externalKey),
    });

    return {
      providerKey: def.providerKey,
      syncedCount,
      created: createdTasks.length,
      updated: updatedTasks.length,
      skipped,
      lastSyncedAt,
      createdTasks,
      updatedTasks,
      tasks: allSyncedTasks,
    };
  }
}

export { SsrfGuardError };
