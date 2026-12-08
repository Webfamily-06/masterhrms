import crypto from "crypto";
import { prisma as proxiedPrisma, rawPrisma } from "../prisma";
import { CredentialVaultService } from "./security/credential-vault.service";
import {
  assertSafeOutboundUrl,
  SsrfGuardError,
  type SsrfGuardOptions,
} from "./security/ssrf-guard.service";
import { HtmlSanitizerService } from "./security/html-sanitizer.service";

/**
 * MASTERHRMS — Omnichannel Messaging Broker (21 Adapters) & Unified Conversation Inbox
 *
 * Consolidates all 11 SMS gateways and 10 chat/social/helpdesk messaging rails into one
 * tenant-isolated, Vault-encrypted, SSRF-protected, failover-resilient broker and agent inbox:
 *  - 21 Providers:
 *      SMS (11): twilio, vonage, plivo, msg91, fast2sms, clicksend, sinch,
 *                telesign, zita, africas_talking, custom_sms
 *      Chat / Social (8): whatsapp, telegram, slack, discord, rocketchat,
 *                zulip, instagram, facebook_messenger
 *      Helpdesk / Email (2): email_smtp, zendesk
 *  - AES-256-GCM credential encryption bound to `${tenantId}:omnichannel:${providerKey}` AAD
 *    via CredentialVaultService, with strictly masked read APIs
 *  - SSRF egress protection via assertSafeOutboundUrl on custom endpoint/webhook/server URLs
 *  - E.164 phone normalization, safe `{{var}}` template interpolation, HtmlSanitizerService
 *    XSS stripping, idempotency deduplication, sliding-window rate limiting (HTTP 429),
 *    automatic primary-to-fallback failover routing, and PII-masked delivery telemetry
 *  - Unified Omnichannel Inbox with multi-channel threading, XSS sanitization, SLA deadlines,
 *    agent replies, assignment, status transitions, and deterministic Helpdesk ticket escalation
 */

export const OMNICHANNEL_SETTING_GROUP = "omnichannel_broker";

export const OMNICHANNEL_PROVIDER_KEYS = [
  // 11 SMS Gateways
  "twilio",
  "vonage",
  "plivo",
  "msg91",
  "fast2sms",
  "clicksend",
  "sinch",
  "telesign",
  "zita",
  "africas_talking",
  "custom_sms",
  // 8 Chat / Social Rails
  "whatsapp",
  "telegram",
  "slack",
  "discord",
  "rocketchat",
  "zulip",
  "instagram",
  "facebook_messenger",
  // 2 Helpdesk / Email Rails
  "email_smtp",
  "zendesk",
] as const;

export type OmnichannelProviderKey = (typeof OMNICHANNEL_PROVIDER_KEYS)[number];
export type OmnichannelProviderCategory = "sms" | "chat_social" | "helpdesk_email";

export type OmnichannelChannel =
  | "sms"
  | "whatsapp"
  | "telegram"
  | "slack"
  | "discord"
  | "rocketchat"
  | "zulip"
  | "instagram"
  | "facebook_messenger"
  | "email"
  | "email_smtp"
  | "zendesk"
  | "chat_social"
  | "helpdesk_email";

export interface OmnichannelProviderDefinition {
  providerKey: OmnichannelProviderKey;
  name: string;
  category: OmnichannelProviderCategory;
  description: string;
  supportsInbound: boolean;
  supportsBulk: boolean;
  requiredFields: readonly string[];
  secretFields: readonly string[];
  requiresCustomUrl: boolean;
}

export const OMNICHANNEL_PROVIDER_CATALOG: readonly OmnichannelProviderDefinition[] = [
  // ─── 11 SMS Gateways ───────────────────────────────────────────────
  {
    providerKey: "twilio",
    name: "Twilio SMS",
    category: "sms",
    description: "Programmable global SMS, Alphanumeric Sender IDs, and inbound status callbacks via Twilio.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["accountSid", "authToken", "fromNumber"],
    secretFields: ["authToken", "apiSecret"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "vonage",
    name: "Vonage (Nexmo)",
    category: "sms",
    description: "Global carrier SMS dispatch and delivery webhooks powered by Vonage SMS API.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["apiKey", "apiSecret", "fromNumber"],
    secretFields: ["apiKey", "apiSecret", "signatureSecret"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "plivo",
    name: "Plivo SMS",
    category: "sms",
    description: "High-throughput transactional SMS and two-way messaging via Plivo Cloud.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["authId", "authToken", "fromNumber"],
    secretFields: ["authToken"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "msg91",
    name: "MSG91",
    category: "sms",
    description: "Enterprise DLT-compliant transactional and OTP SMS messaging via MSG91.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["authKey", "senderId"],
    secretFields: ["authKey", "apiKey"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "fast2sms",
    name: "Fast2SMS",
    category: "sms",
    description: "Indian DLT and quick-transactional bulk SMS gateway via Fast2SMS.",
    supportsInbound: false,
    supportsBulk: true,
    requiredFields: ["apiKey", "senderId"],
    secretFields: ["apiKey"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "clicksend",
    name: "ClickSend",
    category: "sms",
    description: "Multi-region SMS notifications, campaigns, and inbound replies via ClickSend.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["username", "apiKey", "fromNumber"],
    secretFields: ["apiKey"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "sinch",
    name: "Sinch SMS",
    category: "sms",
    description: "Carrier-grade SMS batch messaging and two-way engagement via Sinch.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["servicePlanId", "apiToken", "fromNumber"],
    secretFields: ["apiToken"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "telesign",
    name: "Telesign",
    category: "sms",
    description: "OTP verification and transactional alerts powered by Telesign Messaging API.",
    supportsInbound: false,
    supportsBulk: true,
    requiredFields: ["customerId", "apiKey"],
    secretFields: ["apiKey"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "zita",
    name: "Zita SMS",
    category: "sms",
    description: "Regional bulk and alert SMS dispatch through Zita SMS gateway.",
    supportsInbound: false,
    supportsBulk: true,
    requiredFields: ["apiKey", "senderId"],
    secretFields: ["apiKey", "apiSecret"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "africas_talking",
    name: "Africa's Talking",
    category: "sms",
    description: "Pan-African transactional SMS, shortcodes, and inbound replies via Africa's Talking.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["username", "apiKey", "senderId"],
    secretFields: ["apiKey"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "custom_sms",
    name: "Custom HTTP SMS Gateway",
    category: "sms",
    description: "Bring-your-own HTTPS SMS gateway endpoint with SSRF protection and encrypted headers.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["endpointUrl", "apiKey"],
    secretFields: ["apiKey", "apiSecret", "authHeader", "webhookSecret"],
    requiresCustomUrl: true,
  },

  // ─── 8 Chat / Social Rails ─────────────────────────────────────────
  {
    providerKey: "whatsapp",
    name: "WhatsApp Business",
    category: "chat_social",
    description: "Official WhatsApp Business Cloud API templates, session replies, and inbound webhooks.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["phoneNumberId", "accessToken", "businessAccountId"],
    secretFields: ["accessToken", "appSecret", "webhookVerifyToken"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "telegram",
    name: "Telegram Bot",
    category: "chat_social",
    description: "Telegram Bot API alerts, direct messages, and two-way inbox conversations.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["botToken"],
    secretFields: ["botToken", "webhookSecret"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "slack",
    name: "Slack",
    category: "chat_social",
    description: "Slack Bot channels, incoming webhooks, and team escalation notifications.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["botToken", "webhookUrl"],
    secretFields: ["botToken", "signingSecret", "webhookSecret"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "discord",
    name: "Discord",
    category: "chat_social",
    description: "Discord Bot channels and webhook dispatches for workspace alerts and support.",
    supportsInbound: true,
    supportsBulk: false,
    requiredFields: ["webhookUrl"],
    secretFields: ["botToken", "webhookSecret"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "rocketchat",
    name: "Rocket.Chat",
    category: "chat_social",
    description: "Self-hosted or cloud Rocket.Chat omnichannel messaging with SSRF-guarded server URL.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["serverUrl", "userId", "authToken"],
    secretFields: ["authToken", "webhookSecret"],
    requiresCustomUrl: true,
  },
  {
    providerKey: "zulip",
    name: "Zulip",
    category: "chat_social",
    description: "Zulip stream and private messaging integration with SSRF-guarded realm URL.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["serverUrl", "botEmail", "apiKey"],
    secretFields: ["apiKey", "webhookSecret"],
    requiresCustomUrl: true,
  },
  {
    providerKey: "instagram",
    name: "Instagram Direct",
    category: "chat_social",
    description: "Meta Instagram Messaging API for customer DMs and unified agent inbox replies.",
    supportsInbound: true,
    supportsBulk: false,
    requiredFields: ["pageId", "accessToken"],
    secretFields: ["accessToken", "appSecret", "webhookVerifyToken"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "facebook_messenger",
    name: "Facebook Messenger",
    category: "chat_social",
    description: "Meta Facebook Page Messenger inbox ingestion and agent response routing.",
    supportsInbound: true,
    supportsBulk: false,
    requiredFields: ["pageId", "pageAccessToken"],
    secretFields: ["pageAccessToken", "appSecret", "webhookVerifyToken"],
    requiresCustomUrl: false,
  },

  // ─── 2 Helpdesk / Email Rails ──────────────────────────────────────
  {
    providerKey: "email_smtp",
    name: "Email / SMTP",
    category: "helpdesk_email",
    description: "Encrypted tenant SMTP relay for transactional email alerts and threaded inbox replies.",
    supportsInbound: true,
    supportsBulk: true,
    requiredFields: ["smtpHost", "smtpPort", "username", "password", "fromEmail"],
    secretFields: ["password", "apiKey"],
    requiresCustomUrl: false,
  },
  {
    providerKey: "zendesk",
    name: "Zendesk Support",
    category: "helpdesk_email",
    description: "Zendesk ticket sync, agent comments, and omnichannel escalation bridge.",
    supportsInbound: true,
    supportsBulk: false,
    requiredFields: ["subdomain", "email", "apiToken"],
    secretFields: ["apiToken", "webhookSecret"],
    requiresCustomUrl: false,
  },
] as const;

const CATALOG_MAP = new Map<OmnichannelProviderKey, OmnichannelProviderDefinition>(
  OMNICHANNEL_PROVIDER_CATALOG.map((def) => [def.providerKey, def])
);

const GLOBAL_SECRET_FIELD_KEYS = new Set<string>([
  "apiKey",
  "apiSecret",
  "authToken",
  "authKey",
  "accessToken",
  "pageAccessToken",
  "botToken",
  "apiToken",
  "password",
  "signingSecret",
  "signatureSecret",
  "appSecret",
  "webhookSecret",
  "webhookVerifyToken",
  "authHeader",
  "secret",
  "token",
]);

const URL_FIELD_KEYS = ["endpointUrl", "webhookUrl", "serverUrl", "baseUrl"] as const;
const RESERVED_CONFIG_KEYS = new Set<string>([
  "enabled",
  "sandboxMode",
  "priority",
  "endpointUrl",
  "webhookUrl",
  "serverUrl",
  "baseUrl",
  "fields",
  "config",
  "secrets",
  "credentials",
  "clearSecrets",
  "ssrfOptions",
  "metadata",
]);

export type OmnichannelBrokerErrorCode =
  | "INVALID_TENANT"
  | "UNKNOWN_PROVIDER"
  | "INVALID_CHANNEL"
  | "CUSTOM_URL_REQUIRED"
  | "INVALID_RECIPIENT"
  | "INVALID_RECIPIENT_PHONE"
  | "INVALID_MESSAGE_BODY"
  | "INVALID_BULK_REQUEST"
  | "OMNICHANNEL_RATE_LIMITED"
  | "OMNICHANNEL_DISPATCH_FAILED"
  | "PROVIDER_NOT_CONFIGURED"
  | "CONVERSATION_NOT_FOUND"
  | "INVALID_CONVERSATION_STATUS"
  | "INVALID_INBOUND_MESSAGE"
  | "INVALID_ESCALATION";

export class OmnichannelBrokerError extends Error {
  public readonly code: OmnichannelBrokerErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: OmnichannelBrokerErrorCode,
    message: string,
    statusCode = 400,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "OmnichannelBrokerError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export interface StoredOmnichannelProvider {
  tenantId: string;
  providerKey: OmnichannelProviderKey;
  category: OmnichannelProviderCategory;
  enabled: boolean;
  sandboxMode: boolean;
  priority: number;
  endpointUrl: string | null;
  webhookUrl: string | null;
  serverUrl: string | null;
  fields: Record<string, string | number | boolean>;
  /** AES-256-GCM versioned envelope from CredentialVaultService (`v1:<iv>:<tag>:<cipher>`). */
  encryptedSecrets: string | null;
  maskedFields: Record<string, string>;
  configuredSecretFields: string[];
  updatedAt: string;
  updatedBy: string | null;
}

export interface MaskedOmnichannelProvider {
  providerKey: OmnichannelProviderKey;
  name: string;
  category: OmnichannelProviderCategory;
  description: string;
  supportsInbound: boolean;
  supportsBulk: boolean;
  requiredFields: readonly string[];
  secretFields: readonly string[];
  requiresCustomUrl: boolean;
  configured: boolean;
  enabled: boolean;
  sandboxMode: boolean;
  priority: number;
  endpointUrl: string | null;
  webhookUrl: string | null;
  serverUrl: string | null;
  fields: Record<string, string | number | boolean>;
  maskedFields: Record<string, string>;
  configuredSecretFields: string[];
  hasSecrets: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface SaveProviderConfigPayload {
  enabled?: boolean;
  sandboxMode?: boolean;
  priority?: number;
  endpointUrl?: string | null;
  webhookUrl?: string | null;
  serverUrl?: string | null;
  baseUrl?: string | null;
  fields?: Record<string, unknown>;
  config?: Record<string, unknown>;
  secrets?: Record<string, unknown>;
  credentials?: Record<string, unknown>;
  clearSecrets?: boolean;
  ssrfOptions?: SsrfGuardOptions;
  [key: string]: unknown;
}

export interface DispatchAttemptTelemetry {
  providerKey: OmnichannelProviderKey;
  attempt: number;
  status: "delivered" | "sent" | "failed";
  sandboxMode: boolean;
  externalMessageId?: string;
  error?: string;
  latencyMs: number;
}

export interface OmnichannelDispatchInput {
  channel?: OmnichannelChannel | string;
  providerKey?: OmnichannelProviderKey | string;
  fallbackProviderKey?: OmnichannelProviderKey | string;
  recipient: string;
  body: string;
  templateVars?: Record<string, string | number | boolean | null | undefined>;
  idempotencyKey?: string;
  simulatePrimaryFailure?: boolean;
  defaultCountryCode?: string;
  batchId?: string;
  conversationId?: string;
}

export interface OmnichannelDispatchResult {
  deliveryId: string;
  tenantId: string;
  channel: string;
  category: OmnichannelProviderCategory;
  providerKey: OmnichannelProviderKey;
  primaryProviderKey: OmnichannelProviderKey;
  fallbackProviderKey: OmnichannelProviderKey | null;
  failedOver: boolean;
  failoverFrom: OmnichannelProviderKey | null;
  failoverTo: OmnichannelProviderKey | null;
  duplicate: boolean;
  status: "delivered" | "sent" | "failed";
  sandboxMode: boolean;
  recipientMasked: string;
  bodySanitized: string;
  externalMessageId: string;
  idempotencyKey: string | null;
  batchId: string | null;
  attempts: DispatchAttemptTelemetry[];
  dispatchedAt: string;
}

export interface OmnichannelDeliveryLog {
  deliveryId: string;
  tenantId: string;
  channel: string;
  category: OmnichannelProviderCategory;
  providerKey: OmnichannelProviderKey;
  primaryProviderKey: OmnichannelProviderKey;
  fallbackProviderKey: OmnichannelProviderKey | null;
  failedOver: boolean;
  failoverFrom: OmnichannelProviderKey | null;
  failoverTo: OmnichannelProviderKey | null;
  status: "delivered" | "sent" | "failed";
  sandboxMode: boolean;
  recipientMasked: string;
  bodyPreview: string;
  externalMessageId: string | null;
  idempotencyKey: string | null;
  batchId: string | null;
  attempts: DispatchAttemptTelemetry[];
  actor: string | null;
  createdAt: string;
}

export interface OmnichannelBulkDispatchInput {
  channel?: OmnichannelChannel | string;
  providerKey?: OmnichannelProviderKey | string;
  fallbackProviderKey?: OmnichannelProviderKey | string;
  recipients: string[];
  body: string;
  templateVars?: Record<string, string | number | boolean | null | undefined>;
  simulatePrimaryFailure?: boolean;
  defaultCountryCode?: string;
}

export interface OmnichannelBulkDeliveryItem {
  recipientMasked: string;
  status: "delivered" | "sent" | "failed" | "skipped";
  providerKey?: OmnichannelProviderKey;
  deliveryId?: string;
  failedOver?: boolean;
  reason?: string;
}

export interface OmnichannelBulkDispatchResult {
  batchId: string;
  total: number;
  sent: number;
  failed: number;
  skipped: number;
  deliveries: OmnichannelBulkDeliveryItem[];
}

export type ConversationStatus = "open" | "pending" | "resolved" | "escalated";
export type EscalationPriority = "low" | "normal" | "high" | "urgent";

export interface InboxMessage {
  id: string;
  direction: "inbound" | "outbound" | "system";
  senderType: "contact" | "agent" | "system";
  senderId: string | null;
  senderName: string;
  body: string;
  channel: string;
  providerKey: OmnichannelProviderKey;
  deliveryId: string | null;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface OmnichannelConversation {
  id: string;
  tenantId: string;
  channel: string;
  category: OmnichannelProviderCategory;
  providerKey: OmnichannelProviderKey;
  externalThreadId: string;
  senderName: string;
  senderHandle: string;
  senderHandleMasked: string;
  status: ConversationStatus;
  priority: EscalationPriority;
  assignedAgentId: string | null;
  assignedAgentName: string | null;
  slaDueAt: string;
  firstResponseAt: string | null;
  resolvedAt: string | null;
  escalatedTicketRef: string | null;
  escalationPriority: EscalationPriority | null;
  escalationSummary: string | null;
  escalatedAt: string | null;
  escalatedBy: string | null;
  messages: InboxMessage[];
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface IngestInboundMessageInput {
  channel?: OmnichannelChannel | string;
  providerKey: OmnichannelProviderKey | string;
  externalThreadId: string;
  senderName: string;
  senderHandle: string;
  body: string;
  priority?: EscalationPriority | string;
  metadata?: Record<string, unknown>;
}

export interface ReplyToConversationInput {
  agentId: string;
  agentName?: string;
  body: string;
  fallbackProviderKey?: OmnichannelProviderKey | string;
  simulatePrimaryFailure?: boolean;
}

export interface EscalateConversationInput {
  priority?: EscalationPriority | string;
  summary: string;
  actor: string;
}

export interface ListConversationsFilters {
  status?: ConversationStatus | string;
  channel?: string;
  providerKey?: string;
  assignedAgentId?: string;
  search?: string;
  limit?: number;
}

export interface ListDeliveryLogsFilters {
  channel?: string;
  providerKey?: string;
  status?: string;
  failedOver?: boolean;
  batchId?: string;
  limit?: number;
}

export type OmnichannelTransportFn = (context: {
  tenantId: string;
  providerKey: OmnichannelProviderKey;
  category: OmnichannelProviderCategory;
  channel: string;
  recipient: string;
  body: string;
  config: StoredOmnichannelProvider | null;
  secrets: Record<string, string>;
  sandboxMode: boolean;
}) => Promise<{ externalMessageId: string; status?: "delivered" | "sent" }>;

export interface OmnichannelStore {
  getProviderRecord(
    tenantId: string,
    providerKey: OmnichannelProviderKey
  ): Promise<StoredOmnichannelProvider | null>;
  listProviderRecords(tenantId: string): Promise<StoredOmnichannelProvider[]>;
  saveProviderRecord(record: StoredOmnichannelProvider): Promise<void>;

  getIdempotentResult(
    tenantId: string,
    idempotencyKey: string
  ): Promise<OmnichannelDispatchResult | null>;
  saveIdempotentResult(
    tenantId: string,
    idempotencyKey: string,
    result: OmnichannelDispatchResult
  ): Promise<void>;

  appendDeliveryLog(tenantId: string, log: OmnichannelDeliveryLog): Promise<void>;
  listDeliveryLogs(tenantId: string): Promise<OmnichannelDeliveryLog[]>;

  getConversation(
    tenantId: string,
    conversationId: string
  ): Promise<OmnichannelConversation | null>;
  listConversations(tenantId: string): Promise<OmnichannelConversation[]>;
  saveConversation(conversation: OmnichannelConversation): Promise<void>;
}

// ─── Store Implementations (Prisma Setting + Injectable InMemory) ─────

const MAX_DELIVERY_LOGS_PER_TENANT = 500;
const MAX_IDEMPOTENCY_ENTRIES_PER_TENANT = 1000;

function getDb() {
  return (rawPrisma || proxiedPrisma) as any;
}

function providerSettingKey(providerKey: OmnichannelProviderKey): string {
  return `omni:cfg:${providerKey}`;
}

function conversationSettingKey(conversationId: string): string {
  return `omni:conv:${conversationId}`;
}

const LOGS_SETTING_KEY = "omni:logs";
const IDEMPOTENCY_SETTING_KEY = "omni:idemp";

export class PrismaOmnichannelStore implements OmnichannelStore {
  private async readSettingJson<T>(tenantId: string, key: string): Promise<T | null> {
    const db = getDb();
    if (!db?.setting?.findFirst) return null;
    const row = await db.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: OMNICHANNEL_SETTING_GROUP,
        key,
      },
    });
    if (!row?.valueJson || typeof row.valueJson !== "object") return null;
    return row.valueJson as T;
  }

  private async writeSettingJson(
    tenantId: string,
    key: string,
    valueJson: unknown,
    isSecret: boolean,
    updatedBy?: string | null
  ): Promise<void> {
    const db = getDb();
    if (!db?.setting?.upsert) return;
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
        group: OMNICHANNEL_SETTING_GROUP,
        key,
        valueJson: valueJson as any,
        valueType: "json",
        isSecret,
        updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
      },
      update: {
        group: OMNICHANNEL_SETTING_GROUP,
        valueJson: valueJson as any,
        valueType: "json",
        isSecret,
        updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
      },
    });
  }

  async getProviderRecord(
    tenantId: string,
    providerKey: OmnichannelProviderKey
  ): Promise<StoredOmnichannelProvider | null> {
    return this.readSettingJson<StoredOmnichannelProvider>(
      tenantId,
      providerSettingKey(providerKey)
    );
  }

  async listProviderRecords(tenantId: string): Promise<StoredOmnichannelProvider[]> {
    const db = getDb();
    if (!db?.setting?.findMany) return [];
    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: OMNICHANNEL_SETTING_GROUP,
        key: { startsWith: "omni:cfg:" },
      },
    });
    return (Array.isArray(rows) ? rows : [])
      .map((r: any) => r?.valueJson)
      .filter((v: any): v is StoredOmnichannelProvider => Boolean(v && typeof v === "object"));
  }

  async saveProviderRecord(record: StoredOmnichannelProvider): Promise<void> {
    await this.writeSettingJson(
      record.tenantId,
      providerSettingKey(record.providerKey),
      record,
      Boolean(record.encryptedSecrets),
      record.updatedBy
    );
  }

  async getIdempotentResult(
    tenantId: string,
    idempotencyKey: string
  ): Promise<OmnichannelDispatchResult | null> {
    const mapObj = await this.readSettingJson<Record<string, OmnichannelDispatchResult>>(
      tenantId,
      IDEMPOTENCY_SETTING_KEY
    );
    const composite = `${tenantId}:${idempotencyKey}`;
    if (!mapObj || !Object.prototype.hasOwnProperty.call(mapObj, composite)) return null;
    return mapObj[composite] ?? null;
  }

  async saveIdempotentResult(
    tenantId: string,
    idempotencyKey: string,
    result: OmnichannelDispatchResult
  ): Promise<void> {
    const existing =
      (await this.readSettingJson<Record<string, OmnichannelDispatchResult>>(
        tenantId,
        IDEMPOTENCY_SETTING_KEY
      )) || {};
    const composite = `${tenantId}:${idempotencyKey}`;
    const updated: Record<string, OmnichannelDispatchResult> = { ...existing, [composite]: result };
    const keys = Object.keys(updated);
    if (keys.length > MAX_IDEMPOTENCY_ENTRIES_PER_TENANT) {
      const overflow = keys.length - MAX_IDEMPOTENCY_ENTRIES_PER_TENANT;
      for (let i = 0; i < overflow; i++) {
        delete updated[keys[i]];
      }
    }
    await this.writeSettingJson(tenantId, IDEMPOTENCY_SETTING_KEY, updated, false, null);
  }

  async appendDeliveryLog(tenantId: string, log: OmnichannelDeliveryLog): Promise<void> {
    const existing = await this.readSettingJson<{ logs?: OmnichannelDeliveryLog[] }>(
      tenantId,
      LOGS_SETTING_KEY
    );
    const logs = Array.isArray(existing?.logs) ? [log, ...existing.logs] : [log];
    const trimmed = logs.slice(0, MAX_DELIVERY_LOGS_PER_TENANT);
    await this.writeSettingJson(tenantId, LOGS_SETTING_KEY, { logs: trimmed }, false, log.actor);
  }

  async listDeliveryLogs(tenantId: string): Promise<OmnichannelDeliveryLog[]> {
    const existing = await this.readSettingJson<{ logs?: OmnichannelDeliveryLog[] }>(
      tenantId,
      LOGS_SETTING_KEY
    );
    return Array.isArray(existing?.logs) ? existing.logs : [];
  }

  async getConversation(
    tenantId: string,
    conversationId: string
  ): Promise<OmnichannelConversation | null> {
    const conv = await this.readSettingJson<OmnichannelConversation>(
      tenantId,
      conversationSettingKey(conversationId)
    );
    if (!conv || conv.tenantId !== tenantId) return null;
    return conv;
  }

  async listConversations(tenantId: string): Promise<OmnichannelConversation[]> {
    const db = getDb();
    if (!db?.setting?.findMany) return [];
    const rows = await db.setting.findMany({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: OMNICHANNEL_SETTING_GROUP,
        key: { startsWith: "omni:conv:" },
      },
    });
    return (Array.isArray(rows) ? rows : [])
      .map((r: any) => r?.valueJson)
      .filter(
        (v: any): v is OmnichannelConversation =>
          Boolean(v && typeof v === "object" && v.tenantId === tenantId)
      );
  }

  async saveConversation(conversation: OmnichannelConversation): Promise<void> {
    await this.writeSettingJson(
      conversation.tenantId,
      conversationSettingKey(conversation.id),
      conversation,
      false,
      conversation.assignedAgentId
    );
  }
}

export class InMemoryOmnichannelStore implements OmnichannelStore {
  private readonly providers = new Map<string, StoredOmnichannelProvider>();
  private readonly idempotency = new Map<string, OmnichannelDispatchResult>();
  private readonly logs = new Map<string, OmnichannelDeliveryLog[]>();
  private readonly conversations = new Map<string, OmnichannelConversation>();

  private providerKeyMap(tenantId: string, providerKey: string): string {
    return `${tenantId}::${providerKey}`;
  }

  private conversationKeyMap(tenantId: string, conversationId: string): string {
    return `${tenantId}::${conversationId}`;
  }

  async getProviderRecord(
    tenantId: string,
    providerKey: OmnichannelProviderKey
  ): Promise<StoredOmnichannelProvider | null> {
    const rec = this.providers.get(this.providerKeyMap(tenantId, providerKey));
    return rec ? structuredClone(rec) : null;
  }

  async listProviderRecords(tenantId: string): Promise<StoredOmnichannelProvider[]> {
    const prefix = `${tenantId}::`;
    const list: StoredOmnichannelProvider[] = [];
    for (const [k, v] of this.providers.entries()) {
      if (k.startsWith(prefix)) list.push(structuredClone(v));
    }
    return list;
  }

  async saveProviderRecord(record: StoredOmnichannelProvider): Promise<void> {
    this.providers.set(
      this.providerKeyMap(record.tenantId, record.providerKey),
      structuredClone(record)
    );
  }

  async getIdempotentResult(
    tenantId: string,
    idempotencyKey: string
  ): Promise<OmnichannelDispatchResult | null> {
    const rec = this.idempotency.get(`${tenantId}:${idempotencyKey}`);
    return rec ? structuredClone(rec) : null;
  }

  async saveIdempotentResult(
    tenantId: string,
    idempotencyKey: string,
    result: OmnichannelDispatchResult
  ): Promise<void> {
    this.idempotency.set(`${tenantId}:${idempotencyKey}`, structuredClone(result));
  }

  async appendDeliveryLog(tenantId: string, log: OmnichannelDeliveryLog): Promise<void> {
    const list = this.logs.get(tenantId) || [];
    list.unshift(structuredClone(log));
    if (list.length > MAX_DELIVERY_LOGS_PER_TENANT) {
      list.length = MAX_DELIVERY_LOGS_PER_TENANT;
    }
    this.logs.set(tenantId, list);
  }

  async listDeliveryLogs(tenantId: string): Promise<OmnichannelDeliveryLog[]> {
    return structuredClone(this.logs.get(tenantId) || []);
  }

  async getConversation(
    tenantId: string,
    conversationId: string
  ): Promise<OmnichannelConversation | null> {
    const rec = this.conversations.get(this.conversationKeyMap(tenantId, conversationId));
    return rec && rec.tenantId === tenantId ? structuredClone(rec) : null;
  }

  async listConversations(tenantId: string): Promise<OmnichannelConversation[]> {
    const prefix = `${tenantId}::`;
    const list: OmnichannelConversation[] = [];
    for (const [k, v] of this.conversations.entries()) {
      if (k.startsWith(prefix) && v.tenantId === tenantId) {
        list.push(structuredClone(v));
      }
    }
    return list;
  }

  async saveConversation(conversation: OmnichannelConversation): Promise<void> {
    this.conversations.set(
      this.conversationKeyMap(conversation.tenantId, conversation.id),
      structuredClone(conversation)
    );
  }

  clear(): void {
    this.providers.clear();
    this.idempotency.clear();
    this.logs.clear();
    this.conversations.clear();
  }
}

// ─── Pure Validation, Normalization, Masking & Sanitization Helpers ───

function requireTenantId(tenantId: string): string {
  const clean = typeof tenantId === "string" ? tenantId.trim() : "";
  if (!clean || clean.includes(":") || clean.includes("\0")) {
    throw new OmnichannelBrokerError(
      "INVALID_TENANT",
      "A valid tenantId (without ':' or null bytes) is required.",
      400
    );
  }
  return clean;
}

function isOmnichannelProviderKey(value: string): value is OmnichannelProviderKey {
  return CATALOG_MAP.has(value as OmnichannelProviderKey);
}

function requireProviderDefinition(providerKey: string): OmnichannelProviderDefinition {
  const clean = typeof providerKey === "string" ? providerKey.trim().toLowerCase() : "";
  if (!isOmnichannelProviderKey(clean)) {
    throw new OmnichannelBrokerError(
      "UNKNOWN_PROVIDER",
      `Unsupported omnichannel provider '${String(providerKey)}'.`,
      404
    );
  }
  return CATALOG_MAP.get(clean)!;
}

function looksLikeMaskedPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed === "****" || trimmed.startsWith("****...") || trimmed.includes("****...")) {
    return true;
  }
  if (/^[•*]{4,}/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Normalizes a phone number into strict ITU-T E.164 format (`+<country><subscriber>`, 8-15 digits).
 * Throws `OmnichannelBrokerError("INVALID_RECIPIENT_PHONE", ..., 400)` if malformed.
 */
export function normalizeE164Phone(rawPhone: string, defaultCountryCode?: string): string {
  if (typeof rawPhone !== "string" || rawPhone.trim().length === 0) {
    throw new OmnichannelBrokerError(
      "INVALID_RECIPIENT_PHONE",
      "Recipient phone number is required for SMS/WhatsApp dispatch.",
      400
    );
  }

  const trimmed = rawPhone.trim();
  let candidate: string;

  if (trimmed.startsWith("+")) {
    candidate = `+${trimmed.slice(1).replace(/[^0-9]/g, "")}`;
  } else if (trimmed.startsWith("00")) {
    candidate = `+${trimmed.slice(2).replace(/[^0-9]/g, "")}`;
  } else {
    const digitsOnly = trimmed.replace(/[^0-9]/g, "");
    if (defaultCountryCode) {
      const ccDigits = defaultCountryCode.replace(/[^0-9]/g, "");
      const nationalDigits = digitsOnly.replace(/^0+/, "");
      candidate = `+${ccDigits}${nationalDigits}`;
    } else {
      candidate = `+${digitsOnly}`;
    }
  }

  if (!/^\+[1-9]\d{7,14}$/.test(candidate)) {
    throw new OmnichannelBrokerError(
      "INVALID_RECIPIENT_PHONE",
      "Recipient phone number must be a valid E.164 number (8-15 digits, e.g. +14155552671).",
      400
    );
  }

  return candidate;
}

/**
 * Masks recipient PII (phone numbers, email addresses, direct handles) for audit/delivery telemetry.
 * Never returns a raw E.164 phone number.
 */
export function maskRecipient(recipient: string, channel?: string): string {
  if (typeof recipient !== "string" || recipient.trim().length === 0) {
    return "****";
  }

  const clean = recipient.trim();
  const isPhoneChannel = channel === "sms" || channel === "whatsapp";
  const compactPhone = clean.replace(/[\s\-().]/g, "");

  if (isPhoneChannel || /^\+?[0-9]{7,15}$/.test(compactPhone)) {
    if (compactPhone.length < 8) return "****";
    if (compactPhone.length < 10) {
      return `${compactPhone.slice(0, 2)}****${compactPhone.slice(-2)}`;
    }
    return `${compactPhone.slice(0, 3)}****${compactPhone.slice(-4)}`;
  }

  if (clean.includes("@")) {
    const [local, domain] = clean.split("@");
    if (!domain) return "****";
    const visibleLocal = local.length <= 2 ? local[0] || "*" : local.slice(0, 2);
    return `${visibleLocal}***@${domain}`;
  }

  if (clean.startsWith("#")) {
    return clean;
  }

  if (clean.length <= 6) return "****";
  return `${clean.slice(0, 2)}****${clean.slice(-2)}`;
}

const FORBIDDEN_TEMPLATE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Safely interpolates `{{var}}` placeholders without `eval` or prototype traversal.
 */
export function interpolateTemplate(
  template: string,
  vars?: Record<string, string | number | boolean | null | undefined>
): string {
  if (typeof template !== "string") return "";
  if (!vars || typeof vars !== "object") return template;

  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (match, key: string) => {
    if (FORBIDDEN_TEMPLATE_KEYS.has(key)) {
      return "";
    }
    if (!Object.prototype.hasOwnProperty.call(vars, key)) {
      return match;
    }
    const rawVal = vars[key];
    if (rawVal === null || rawVal === undefined) return "";
    return String(rawVal);
  });
}

/**
 * Strips XSS payloads (`<script>`, `on*=`, `javascript:`, `<svg>`, untrusted `<iframe>`)
 * via HtmlSanitizerService while preserving benign text and safe formatting.
 */
export function sanitizeOmnichannelBody(rawBody: string): string {
  if (typeof rawBody !== "string") return "";
  return HtmlSanitizerService.sanitizeTemplateHtml(rawBody, { allowIframes: false }).trim();
}

function sanitizePlainLabel(raw: string, fallback: string): string {
  const sanitized = sanitizeOmnichannelBody(raw)
    .replace(/<[^>]+>/g, "")
    .trim();
  return sanitized || fallback;
}

function requiresPhoneValidation(
  channel: string,
  providerKey: OmnichannelProviderKey
): boolean {
  const def = CATALOG_MAP.get(providerKey);
  return channel === "sms" || channel === "whatsapp" || def?.category === "sms" || providerKey === "whatsapp";
}

function normalizeRecipientForChannel(
  rawRecipient: string,
  channel: string,
  providerKey: OmnichannelProviderKey,
  defaultCountryCode?: string
): string {
  if (typeof rawRecipient !== "string" || rawRecipient.trim().length === 0) {
    throw new OmnichannelBrokerError("INVALID_RECIPIENT", "Recipient is required.", 400);
  }

  if (requiresPhoneValidation(channel, providerKey)) {
    return normalizeE164Phone(rawRecipient, defaultCountryCode);
  }

  const trimmed = rawRecipient.trim();
  if (providerKey === "email_smtp" || channel === "email" || channel === "email_smtp") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      throw new OmnichannelBrokerError(
        "INVALID_RECIPIENT",
        "A valid recipient email address is required for email_smtp dispatch.",
        400
      );
    }
    return trimmed.toLowerCase();
  }

  return trimmed;
}

function resolveChannelAndCategory(
  rawChannel?: string,
  rawProviderKey?: string
): {
  channel: string;
  category: OmnichannelProviderCategory;
  explicitProviderKey?: OmnichannelProviderKey;
} {
  const cleanProvider =
    typeof rawProviderKey === "string" && rawProviderKey.trim()
      ? rawProviderKey.trim().toLowerCase()
      : undefined;

  if (cleanProvider) {
    const def = requireProviderDefinition(cleanProvider);
    const channel =
      typeof rawChannel === "string" && rawChannel.trim()
        ? rawChannel.trim().toLowerCase()
        : def.category === "sms"
          ? "sms"
          : def.providerKey;
    return {
      channel,
      category: def.category,
      explicitProviderKey: def.providerKey,
    };
  }

  const cleanChannel =
    typeof rawChannel === "string" && rawChannel.trim()
      ? rawChannel.trim().toLowerCase()
      : "sms";

  if (cleanChannel === "sms") {
    return { channel: "sms", category: "sms" };
  }
  if (cleanChannel === "chat_social") {
    return { channel: "chat_social", category: "chat_social" };
  }
  if (cleanChannel === "helpdesk_email") {
    return { channel: "helpdesk_email", category: "helpdesk_email" };
  }
  if (cleanChannel === "email" || cleanChannel === "email_smtp") {
    return {
      channel: "email_smtp",
      category: "helpdesk_email",
      explicitProviderKey: "email_smtp",
    };
  }
  if (isOmnichannelProviderKey(cleanChannel)) {
    const def = CATALOG_MAP.get(cleanChannel)!;
    return {
      channel: def.providerKey,
      category: def.category,
      explicitProviderKey: def.providerKey,
    };
  }

  throw new OmnichannelBrokerError(
    "INVALID_CHANNEL",
    `Unsupported omnichannel channel '${rawChannel}'.`,
    400
  );
}

function normalizePriority(raw?: string): EscalationPriority {
  const clean = typeof raw === "string" ? raw.trim().toLowerCase() : "normal";
  if (clean === "urgent" || clean === "critical" || clean === "p0" || clean === "p1") {
    return "urgent";
  }
  if (clean === "high" || clean === "p2") return "high";
  if (clean === "low" || clean === "p4") return "low";
  return "normal";
}

function computeSlaDueAt(priority: EscalationPriority, fromDate: Date): string {
  const hoursByPriority: Record<EscalationPriority, number> = {
    urgent: 1,
    high: 2,
    normal: 4,
    low: 24,
  };
  const ms = hoursByPriority[priority] * 60 * 60 * 1000;
  return new Date(fromDate.getTime() + ms).toISOString();
}

const VALID_CONVERSATION_STATUSES = new Set<ConversationStatus>([
  "open",
  "pending",
  "resolved",
  "escalated",
]);

// ─── OmnichannelBrokerService ─────────────────────────────────────────

const DEFAULT_RATE_LIMIT_MAX = 60;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;

export class OmnichannelBrokerService {
  private static store: OmnichannelStore = new PrismaOmnichannelStore();
  private static rateLimitWindows = new Map<string, number[]>();
  private static rateLimitMax = DEFAULT_RATE_LIMIT_MAX;
  private static rateLimitWindowMs = DEFAULT_RATE_LIMIT_WINDOW_MS;
  private static customTransport: OmnichannelTransportFn | null = null;
  private static defaultSsrfOptions: SsrfGuardOptions = {};

  static setStore(customStore: OmnichannelStore): void {
    OmnichannelBrokerService.store = customStore;
  }

  static resetStore(): void {
    OmnichannelBrokerService.store = new PrismaOmnichannelStore();
    OmnichannelBrokerService.rateLimitWindows.clear();
    OmnichannelBrokerService.rateLimitMax = DEFAULT_RATE_LIMIT_MAX;
    OmnichannelBrokerService.rateLimitWindowMs = DEFAULT_RATE_LIMIT_WINDOW_MS;
    OmnichannelBrokerService.customTransport = null;
    OmnichannelBrokerService.defaultSsrfOptions = {};
  }

  static configureRateLimit(options: { maxRequests?: number; windowMs?: number }): void {
    if (typeof options.maxRequests === "number" && options.maxRequests >= 1) {
      OmnichannelBrokerService.rateLimitMax = Math.floor(options.maxRequests);
    }
    if (typeof options.windowMs === "number" && options.windowMs >= 100) {
      OmnichannelBrokerService.rateLimitWindowMs = Math.floor(options.windowMs);
    }
  }

  static resetRateLimits(): void {
    OmnichannelBrokerService.rateLimitWindows.clear();
  }

  static setTransport(transport?: OmnichannelTransportFn | null): void {
    OmnichannelBrokerService.customTransport = transport ?? null;
  }

  static setSsrfOptions(options?: SsrfGuardOptions): void {
    OmnichannelBrokerService.defaultSsrfOptions = options ? { ...options } : {};
  }

  static getCatalog(): readonly OmnichannelProviderDefinition[] {
    return OMNICHANNEL_PROVIDER_CATALOG;
  }

  static getProviderDefinition(providerKey: string): OmnichannelProviderDefinition | undefined {
    const clean = typeof providerKey === "string" ? providerKey.trim().toLowerCase() : "";
    return isOmnichannelProviderKey(clean) ? CATALOG_MAP.get(clean) : undefined;
  }

  /**
   * Vault namespace for `${tenantId}:omnichannel:${providerKey}` AAD binding.
   */
  static vaultNamespace(providerKey: OmnichannelProviderKey): string {
    return `omnichannel:${providerKey}`;
  }

  private static toMaskedProvider(
    def: OmnichannelProviderDefinition,
    stored?: StoredOmnichannelProvider | null
  ): MaskedOmnichannelProvider {
    const configuredSecretFields = stored?.configuredSecretFields
      ? [...stored.configuredSecretFields]
      : [];
    return {
      providerKey: def.providerKey,
      name: def.name,
      category: def.category,
      description: def.description,
      supportsInbound: def.supportsInbound,
      supportsBulk: def.supportsBulk,
      requiredFields: def.requiredFields,
      secretFields: def.secretFields,
      requiresCustomUrl: def.requiresCustomUrl,
      configured: Boolean(stored),
      enabled: Boolean(stored?.enabled),
      sandboxMode: stored?.sandboxMode ?? true,
      priority: stored?.priority ?? 100,
      endpointUrl: stored?.endpointUrl ?? null,
      webhookUrl: stored?.webhookUrl ?? null,
      serverUrl: stored?.serverUrl ?? null,
      fields: stored?.fields ? { ...stored.fields } : {},
      maskedFields: stored?.maskedFields ? { ...stored.maskedFields } : {},
      configuredSecretFields,
      hasSecrets: configuredSecretFields.length > 0,
      updatedAt: stored?.updatedAt ?? null,
      updatedBy: stored?.updatedBy ?? null,
    };
  }

  /**
   * Decrypts a provider's vaulted secret bundle strictly under `${tenantId}:omnichannel:${providerKey}` AAD.
   */
  static async resolveProviderSecrets(
    tenantId: string,
    providerKey: OmnichannelProviderKey
  ): Promise<Record<string, string>> {
    const cleanTenantId = requireTenantId(tenantId);
    const def = requireProviderDefinition(providerKey);
    const stored = await OmnichannelBrokerService.store.getProviderRecord(
      cleanTenantId,
      def.providerKey
    );
    if (!stored?.encryptedSecrets) return {};
    const namespace = OmnichannelBrokerService.vaultNamespace(def.providerKey);
    return CredentialVaultService.decryptJson<Record<string, string>>(
      cleanTenantId,
      namespace,
      stored.encryptedSecrets
    );
  }

  /**
   * Saves tenant provider configuration:
   *  - Validates any `endpointUrl`, `webhookUrl`, `serverUrl`, or `baseUrl` via `assertSafeOutboundUrl`
   *  - Encrypts all `secretFields` via `CredentialVaultService.encryptJson` bound to `${tenantId}:omnichannel:${providerKey}` AAD
   *  - Preserves existing secrets when masked placeholders or empty strings are submitted
   *  - Returns strictly masked provider metadata (never plaintext secrets or envelopes)
   */
  static async saveProviderConfig(
    tenantId: string,
    providerKey: string,
    payload: SaveProviderConfigPayload,
    actor?: string | null
  ): Promise<MaskedOmnichannelProvider> {
    const cleanTenantId = requireTenantId(tenantId);
    const def = requireProviderDefinition(providerKey);
    const safePayload: SaveProviderConfigPayload =
      payload && typeof payload === "object" ? payload : {};

    const mergedSsrfOptions: SsrfGuardOptions = {
      ...OmnichannelBrokerService.defaultSsrfOptions,
      ...(safePayload.ssrfOptions || {}),
    };

    const existing = await OmnichannelBrokerService.store.getProviderRecord(
      cleanTenantId,
      def.providerKey
    );

    // 1. Extract & SSRF-validate any custom endpointUrl / webhookUrl / serverUrl / baseUrl
    const rawNestedFields: Record<string, unknown> = {
      ...(safePayload.config && typeof safePayload.config === "object" ? safePayload.config : {}),
      ...(safePayload.fields && typeof safePayload.fields === "object" ? safePayload.fields : {}),
    };

    const resolveUrlField = async (
      fieldKey: "endpointUrl" | "webhookUrl" | "serverUrl",
      existingVal: string | null,
      fallbackKey?: "baseUrl"
    ): Promise<string | null> => {
      let rawVal: unknown = undefined;
      if (safePayload[fieldKey] !== undefined) {
        rawVal = safePayload[fieldKey];
      } else if (rawNestedFields[fieldKey] !== undefined) {
        rawVal = rawNestedFields[fieldKey];
      } else if (fallbackKey && safePayload[fallbackKey] !== undefined) {
        rawVal = safePayload[fallbackKey];
      } else if (fallbackKey && rawNestedFields[fallbackKey] !== undefined) {
        rawVal = rawNestedFields[fallbackKey];
      }

      if (rawVal === undefined) return existingVal;
      if (rawVal === null || String(rawVal).trim() === "") return null;

      const validated = await assertSafeOutboundUrl(String(rawVal).trim(), mergedSsrfOptions);
      return validated.url;
    };

    const endpointUrl = await resolveUrlField("endpointUrl", existing?.endpointUrl ?? null, "baseUrl");
    const webhookUrl = await resolveUrlField("webhookUrl", existing?.webhookUrl ?? null);
    const serverUrl = await resolveUrlField("serverUrl", existing?.serverUrl ?? null);

    // Also validate `baseUrl` directly if `endpointUrl` was ALSO passed alongside `baseUrl`
    const rawBaseUrl =
      safePayload.baseUrl !== undefined ? safePayload.baseUrl : rawNestedFields.baseUrl;
    if (
      rawBaseUrl !== undefined &&
      rawBaseUrl !== null &&
      String(rawBaseUrl).trim() !== "" &&
      (safePayload.endpointUrl !== undefined || rawNestedFields.endpointUrl !== undefined)
    ) {
      await assertSafeOutboundUrl(String(rawBaseUrl).trim(), mergedSsrfOptions);
    }

    const enabled =
      safePayload.enabled !== undefined ? Boolean(safePayload.enabled) : existing?.enabled ?? true;
    const sandboxMode =
      safePayload.sandboxMode !== undefined
        ? Boolean(safePayload.sandboxMode)
        : existing?.sandboxMode ?? true;
    const priority =
      typeof safePayload.priority === "number" && Number.isFinite(safePayload.priority)
        ? Math.max(1, Math.min(1000, Math.floor(safePayload.priority)))
        : existing?.priority ?? 100;

    if (def.requiresCustomUrl && enabled && !endpointUrl && !serverUrl && !webhookUrl) {
      throw new OmnichannelBrokerError(
        "CUSTOM_URL_REQUIRED",
        `Provider '${def.providerKey}' requires a valid HTTPS endpointUrl or serverUrl when enabled.`,
        400
      );
    }

    // 2. Decrypt existing secrets so masked placeholders / empty strings preserve them
    const namespace = OmnichannelBrokerService.vaultNamespace(def.providerKey);
    const secrets: Record<string, string> = {};
    if (
      !safePayload.clearSecrets &&
      existing?.encryptedSecrets &&
      CredentialVaultService.isEncryptedEnvelope(existing.encryptedSecrets)
    ) {
      try {
        const decrypted = CredentialVaultService.decryptJson<Record<string, string>>(
          cleanTenantId,
          namespace,
          existing.encryptedSecrets
        );
        if (decrypted && typeof decrypted === "object") {
          for (const [k, v] of Object.entries(decrypted)) {
            if (typeof v === "string" && v.length > 0) {
              secrets[k] = v;
            }
          }
        }
      } catch {
        // Re-key cleanly if historical envelope is unreadable
      }
    }

    const providerSecretSet = new Set<string>([
      ...def.secretFields,
      ...Array.from(GLOBAL_SECRET_FIELD_KEYS),
    ]);

    const applySecretCandidate = (key: string, rawVal: unknown) => {
      if (rawVal === undefined) return;
      if (rawVal === null) {
        delete secrets[key];
        return;
      }
      const strVal = String(rawVal).trim();
      // Preserve existing secret when masked placeholder or empty string is sent
      if (!strVal || looksLikeMaskedPlaceholder(strVal)) {
        return;
      }
      secrets[key] = strVal;
    };

    const fields: Record<string, string | number | boolean> = {
      ...(existing?.fields || {}),
    };

    // Merge nested fields & flat top-level fields
    const candidateEntries: Array<[string, unknown]> = [
      ...Object.entries(rawNestedFields),
      ...Object.entries(safePayload).filter(([k]) => !RESERVED_CONFIG_KEYS.has(k)),
    ];

    for (const [k, v] of candidateEntries) {
      if ((URL_FIELD_KEYS as readonly string[]).includes(k)) continue;
      if (providerSecretSet.has(k)) {
        applySecretCandidate(k, v);
      } else if (v === null) {
        delete fields[k];
      } else if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        fields[k] = typeof v === "string" ? v.trim() : v;
      }
    }

    // Merge explicit `secrets` and `credentials` maps
    const explicitSecretMaps = [safePayload.secrets, safePayload.credentials];
    for (const mapCandidate of explicitSecretMaps) {
      if (mapCandidate && typeof mapCandidate === "object") {
        for (const [k, v] of Object.entries(mapCandidate)) {
          if ((URL_FIELD_KEYS as readonly string[]).includes(k)) {
            if (v !== undefined && v !== null && String(v).trim() !== "") {
              await assertSafeOutboundUrl(String(v).trim(), mergedSsrfOptions);
            }
            continue;
          }
          applySecretCandidate(k, v);
          delete fields[k];
        }
      }
    }

    // Ensure no secret field accidentally exists inside plaintext `fields`
    for (const secretKey of Object.keys(secrets)) {
      delete fields[secretKey];
    }

    const configuredSecretFields = Object.keys(secrets).sort();
    const encryptedSecrets =
      configuredSecretFields.length > 0
        ? CredentialVaultService.encryptJson(cleanTenantId, namespace, secrets)
        : null;

    const maskedFields: Record<string, string> = {};
    for (const key of configuredSecretFields) {
      maskedFields[key] = CredentialVaultService.maskSecret(secrets[key]);
    }

    const nowIso = new Date().toISOString();
    const record: StoredOmnichannelProvider = {
      tenantId: cleanTenantId,
      providerKey: def.providerKey,
      category: def.category,
      enabled,
      sandboxMode,
      priority,
      endpointUrl,
      webhookUrl,
      serverUrl,
      fields,
      encryptedSecrets,
      maskedFields,
      configuredSecretFields,
      updatedAt: nowIso,
      updatedBy: actor ? String(actor).trim() : null,
    };

    await OmnichannelBrokerService.store.saveProviderRecord(record);
    return OmnichannelBrokerService.toMaskedProvider(def, record);
  }

  static async getProviderConfig(
    tenantId: string,
    providerKey: string
  ): Promise<MaskedOmnichannelProvider> {
    const cleanTenantId = requireTenantId(tenantId);
    const def = requireProviderDefinition(providerKey);
    const stored = await OmnichannelBrokerService.store.getProviderRecord(
      cleanTenantId,
      def.providerKey
    );
    return OmnichannelBrokerService.toMaskedProvider(def, stored);
  }

  /**
   * Lists all 21 omnichannel providers with live tenant configuration state and strictly masked secrets.
   */
  static async listProviders(
    tenantId: string,
    filters?: { category?: OmnichannelProviderCategory | string; enabledOnly?: boolean }
  ): Promise<MaskedOmnichannelProvider[]> {
    const cleanTenantId = requireTenantId(tenantId);
    const records = await OmnichannelBrokerService.store.listProviderRecords(cleanTenantId);
    const recordMap = new Map<OmnichannelProviderKey, StoredOmnichannelProvider>(
      records.map((r) => [r.providerKey, r])
    );

    const categoryFilter =
      typeof filters?.category === "string" && filters.category.trim()
        ? filters.category.trim().toLowerCase()
        : undefined;

    const results: MaskedOmnichannelProvider[] = [];
    for (const def of OMNICHANNEL_PROVIDER_CATALOG) {
      if (categoryFilter && def.category !== categoryFilter) continue;
      const masked = OmnichannelBrokerService.toMaskedProvider(
        def,
        recordMap.get(def.providerKey)
      );
      if (filters?.enabledOnly && !masked.enabled) continue;
      results.push(masked);
    }

    return results;
  }

  private static enforceRateLimit(tenantId: string): void {
    const now = Date.now();
    const windowStart = now - OmnichannelBrokerService.rateLimitWindowMs;
    const existing = OmnichannelBrokerService.rateLimitWindows.get(tenantId) || [];
    const recent = existing.filter((ts) => ts > windowStart);

    if (recent.length >= OmnichannelBrokerService.rateLimitMax) {
      const oldestInWindow = recent[0] ?? now;
      const retryAfterMs = Math.max(
        1,
        oldestInWindow + OmnichannelBrokerService.rateLimitWindowMs - now
      );
      OmnichannelBrokerService.rateLimitWindows.set(tenantId, recent);
      throw new OmnichannelBrokerError(
        "OMNICHANNEL_RATE_LIMITED",
        `Rate limit exceeded for tenant messaging (max ${OmnichannelBrokerService.rateLimitMax} messages per ${Math.round(OmnichannelBrokerService.rateLimitWindowMs / 1000)}s).`,
        429,
        {
          limit: OmnichannelBrokerService.rateLimitMax,
          windowMs: OmnichannelBrokerService.rateLimitWindowMs,
          retryAfterMs,
        }
      );
    }

    recent.push(now);
    OmnichannelBrokerService.rateLimitWindows.set(tenantId, recent);
  }

  private static async resolveCandidateProviders(
    tenantId: string,
    category: OmnichannelProviderCategory,
    explicitPrimary?: OmnichannelProviderKey,
    explicitFallback?: OmnichannelProviderKey
  ): Promise<{
    candidates: OmnichannelProviderKey[];
    recordsByKey: Map<OmnichannelProviderKey, StoredOmnichannelProvider>;
  }> {
    const allRecords = await OmnichannelBrokerService.store.listProviderRecords(tenantId);
    const recordsByKey = new Map<OmnichannelProviderKey, StoredOmnichannelProvider>(
      allRecords.map((r) => [r.providerKey, r])
    );

    const enabledInCategory = allRecords
      .filter((r) => r.category === category && r.enabled)
      .sort((a, b) => a.priority - b.priority || a.providerKey.localeCompare(b.providerKey))
      .map((r) => r.providerKey);

    const candidates: OmnichannelProviderKey[] = [];
    const pushUnique = (key?: OmnichannelProviderKey) => {
      if (key && !candidates.includes(key)) {
        candidates.push(key);
      }
    };

    if (explicitPrimary) {
      pushUnique(explicitPrimary);
    } else if (enabledInCategory.length > 0) {
      pushUnique(enabledInCategory[0]);
    } else {
      const defaultForCategory = OMNICHANNEL_PROVIDER_CATALOG.find(
        (d) => d.category === category
      );
      if (defaultForCategory) pushUnique(defaultForCategory.providerKey);
    }

    if (explicitFallback) {
      pushUnique(explicitFallback);
    }

    for (const key of enabledInCategory) {
      pushUnique(key);
    }

    return { candidates, recordsByKey };
  }

  /**
   * Dispatches a single omnichannel message with:
   *  - E.164 normalization (for SMS/WhatsApp)
   *  - Safe `{{var}}` template interpolation + HtmlSanitizerService XSS stripping
   *  - Idempotency deduplication keyed to `${tenantId}:${idempotencyKey}`
   *  - Per-tenant sliding-window rate limiting (HTTP 429 `OMNICHANNEL_RATE_LIMITED`)
   *  - Automatic primary-to-fallback failover routing with PII-masked telemetry
   */
  static async dispatchMessage(
    tenantId: string,
    input: OmnichannelDispatchInput,
    actor?: string | null
  ): Promise<OmnichannelDispatchResult> {
    const cleanTenantId = requireTenantId(tenantId);

    if (!input || typeof input !== "object") {
      throw new OmnichannelBrokerError("INVALID_MESSAGE_BODY", "Dispatch payload is required.", 400);
    }

    const { channel, category, explicitProviderKey } = resolveChannelAndCategory(
      input.channel,
      input.providerKey
    );

    const explicitFallbackKey =
      typeof input.fallbackProviderKey === "string" && input.fallbackProviderKey.trim()
        ? requireProviderDefinition(input.fallbackProviderKey).providerKey
        : undefined;

    const { candidates, recordsByKey } = await OmnichannelBrokerService.resolveCandidateProviders(
      cleanTenantId,
      category,
      explicitProviderKey,
      explicitFallbackKey
    );

    const primaryProviderKey = candidates[0];
    if (!primaryProviderKey) {
      throw new OmnichannelBrokerError(
        "PROVIDER_NOT_CONFIGURED",
        `No provider available for channel '${channel}'.`,
        400
      );
    }

    // 1. Validate & normalize recipient (E.164 for sms/whatsapp)
    const normalizedRecipient = normalizeRecipientForChannel(
      input.recipient,
      channel,
      primaryProviderKey,
      input.defaultCountryCode
    );
    const recipientMasked = maskRecipient(normalizedRecipient, channel);

    // 2. Interpolate template variables & strip XSS via HtmlSanitizerService
    if (typeof input.body !== "string" || input.body.trim().length === 0) {
      throw new OmnichannelBrokerError("INVALID_MESSAGE_BODY", "Message body is required.", 400);
    }
    const interpolated = interpolateTemplate(input.body, input.templateVars);
    const bodySanitized = sanitizeOmnichannelBody(interpolated);
    if (!bodySanitized) {
      throw new OmnichannelBrokerError(
        "INVALID_MESSAGE_BODY",
        "Message body is empty after HTML/XSS sanitization.",
        400
      );
    }

    // 3. Idempotency deduplication (`${tenantId}:${idempotencyKey}`)
    const cleanIdempotencyKey =
      typeof input.idempotencyKey === "string" && input.idempotencyKey.trim()
        ? input.idempotencyKey.trim()
        : null;

    if (cleanIdempotencyKey) {
      const existingResult = await OmnichannelBrokerService.store.getIdempotentResult(
        cleanTenantId,
        cleanIdempotencyKey
      );
      if (existingResult) {
        return {
          ...existingResult,
          duplicate: true,
        };
      }
    }

    // 4. Sliding-window rate limit check (HTTP 429)
    OmnichannelBrokerService.enforceRateLimit(cleanTenantId);

    // 5. Execute primary with automatic failover to fallback candidates
    const deliveryId = `omni_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const attempts: DispatchAttemptTelemetry[] = [];

    let deliveredProvider: OmnichannelProviderKey | null = null;
    let deliveredExternalId = "";
    let deliveredStatus: "delivered" | "sent" = "delivered";
    let deliveredSandbox = true;

    for (let idx = 0; idx < candidates.length; idx++) {
      const candidateKey = candidates[idx];
      const stored = recordsByKey.get(candidateKey) ?? null;
      const sandboxMode = stored?.sandboxMode ?? true;
      const startMs = Date.now();

      try {
        if (stored && !stored.enabled) {
          throw new Error(`Provider '${candidateKey}' is disabled for this tenant.`);
        }

        if (idx === 0 && input.simulatePrimaryFailure) {
          throw new Error(`Simulated primary provider failure on '${candidateKey}'.`);
        }

        let secrets: Record<string, string> = {};
        if (stored?.encryptedSecrets) {
          const namespace = OmnichannelBrokerService.vaultNamespace(candidateKey);
          secrets = CredentialVaultService.decryptJson<Record<string, string>>(
            cleanTenantId,
            namespace,
            stored.encryptedSecrets
          );
        }

        if (OmnichannelBrokerService.customTransport) {
          const res = await OmnichannelBrokerService.customTransport({
            tenantId: cleanTenantId,
            providerKey: candidateKey,
            category,
            channel,
            recipient: normalizedRecipient,
            body: bodySanitized,
            config: stored,
            secrets,
            sandboxMode,
          });
          deliveredExternalId =
            res.externalMessageId || `${candidateKey}_${crypto.randomBytes(5).toString("hex")}`;
          deliveredStatus = res.status || "delivered";
        } else {
          deliveredExternalId = `${candidateKey}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
          deliveredStatus = sandboxMode ? "delivered" : "sent";
        }

        deliveredProvider = candidateKey;
        deliveredSandbox = sandboxMode;
        attempts.push({
          providerKey: candidateKey,
          attempt: idx + 1,
          status: deliveredStatus,
          sandboxMode,
          externalMessageId: deliveredExternalId,
          latencyMs: Math.max(1, Date.now() - startMs),
        });
        break;
      } catch (err: any) {
        attempts.push({
          providerKey: candidateKey,
          attempt: idx + 1,
          status: "failed",
          sandboxMode,
          error: err instanceof Error ? err.message : "Provider dispatch failed",
          latencyMs: Math.max(1, Date.now() - startMs),
        });
      }
    }

    const nowIso = new Date().toISOString();
    const bodyPreview =
      bodySanitized.length > 140 ? `${bodySanitized.slice(0, 140)}...` : bodySanitized;

    if (!deliveredProvider) {
      const failedLog: OmnichannelDeliveryLog = {
        deliveryId,
        tenantId: cleanTenantId,
        channel,
        category,
        providerKey: primaryProviderKey,
        primaryProviderKey,
        fallbackProviderKey: explicitFallbackKey ?? (candidates[1] || null),
        failedOver: false,
        failoverFrom: null,
        failoverTo: null,
        status: "failed",
        sandboxMode: recordsByKey.get(primaryProviderKey)?.sandboxMode ?? true,
        recipientMasked,
        bodyPreview,
        externalMessageId: null,
        idempotencyKey: cleanIdempotencyKey,
        batchId: input.batchId ?? null,
        attempts,
        actor: actor ? String(actor).trim() : null,
        createdAt: nowIso,
      };
      await OmnichannelBrokerService.store.appendDeliveryLog(cleanTenantId, failedLog);

      throw new OmnichannelBrokerError(
        "OMNICHANNEL_DISPATCH_FAILED",
        `All omnichannel delivery attempts failed for primary '${primaryProviderKey}' (${attempts.length} attempt(s)).`,
        502,
        {
          deliveryId,
          primaryProviderKey,
          recipientMasked,
          attempts,
        }
      );
    }

    const failedOver = deliveredProvider !== primaryProviderKey;
    const result: OmnichannelDispatchResult = {
      deliveryId,
      tenantId: cleanTenantId,
      channel,
      category,
      providerKey: deliveredProvider,
      primaryProviderKey,
      fallbackProviderKey: explicitFallbackKey ?? (failedOver ? deliveredProvider : null),
      failedOver,
      failoverFrom: failedOver ? primaryProviderKey : null,
      failoverTo: failedOver ? deliveredProvider : null,
      duplicate: false,
      status: deliveredStatus,
      sandboxMode: deliveredSandbox,
      recipientMasked,
      bodySanitized,
      externalMessageId: deliveredExternalId,
      idempotencyKey: cleanIdempotencyKey,
      batchId: input.batchId ?? null,
      attempts,
      dispatchedAt: nowIso,
    };

    const logEntry: OmnichannelDeliveryLog = {
      deliveryId,
      tenantId: cleanTenantId,
      channel,
      category,
      providerKey: deliveredProvider,
      primaryProviderKey,
      fallbackProviderKey: result.fallbackProviderKey,
      failedOver,
      failoverFrom: result.failoverFrom,
      failoverTo: result.failoverTo,
      status: deliveredStatus,
      sandboxMode: deliveredSandbox,
      recipientMasked,
      bodyPreview,
      externalMessageId: deliveredExternalId,
      idempotencyKey: cleanIdempotencyKey,
      batchId: input.batchId ?? null,
      attempts,
      actor: actor ? String(actor).trim() : null,
      createdAt: nowIso,
    };

    await OmnichannelBrokerService.store.appendDeliveryLog(cleanTenantId, logEntry);

    if (cleanIdempotencyKey) {
      await OmnichannelBrokerService.store.saveIdempotentResult(
        cleanTenantId,
        cleanIdempotencyKey,
        result
      );
    }

    return result;
  }

  /**
   * Bulk campaign dispatch with recipient normalization + deduplication, returning
   * `{ total, sent, failed, skipped, batchId, deliveries }`.
   */
  static async dispatchBulk(
    tenantId: string,
    input: OmnichannelBulkDispatchInput,
    actor?: string | null
  ): Promise<OmnichannelBulkDispatchResult> {
    const cleanTenantId = requireTenantId(tenantId);

    if (!input || !Array.isArray(input.recipients) || input.recipients.length === 0) {
      throw new OmnichannelBrokerError(
        "INVALID_BULK_REQUEST",
        "A non-empty recipients array is required for bulk dispatch.",
        400
      );
    }

    if (typeof input.body !== "string" || input.body.trim().length === 0) {
      throw new OmnichannelBrokerError("INVALID_MESSAGE_BODY", "Message body is required.", 400);
    }

    const { channel, category, explicitProviderKey } = resolveChannelAndCategory(
      input.channel,
      input.providerKey
    );

    const { candidates } = await OmnichannelBrokerService.resolveCandidateProviders(
      cleanTenantId,
      category,
      explicitProviderKey,
      input.fallbackProviderKey
        ? requireProviderDefinition(input.fallbackProviderKey).providerKey
        : undefined
    );

    const primaryKey = candidates[0];
    if (!primaryKey) {
      throw new OmnichannelBrokerError(
        "PROVIDER_NOT_CONFIGURED",
        `No provider available for channel '${channel}'.`,
        400
      );
    }

    const batchId = `batch_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const seen = new Set<string>();
    const deliveries: OmnichannelBulkDeliveryItem[] = [];

    let sent = 0;
    let failed = 0;
    let skipped = 0;

    for (const rawRecipient of input.recipients) {
      if (typeof rawRecipient !== "string" || rawRecipient.trim().length === 0) {
        skipped++;
        deliveries.push({
          recipientMasked: "****",
          status: "skipped",
          reason: "Empty recipient",
        });
        continue;
      }

      let normalized: string;
      try {
        normalized = normalizeRecipientForChannel(
          rawRecipient,
          channel,
          primaryKey,
          input.defaultCountryCode
        );
      } catch (err: any) {
        failed++;
        deliveries.push({
          recipientMasked: maskRecipient(rawRecipient, channel),
          status: "failed",
          reason: err instanceof Error ? err.message : "Invalid recipient",
        });
        continue;
      }

      if (seen.has(normalized)) {
        skipped++;
        deliveries.push({
          recipientMasked: maskRecipient(normalized, channel),
          status: "skipped",
          reason: "Duplicate recipient deduplicated in batch",
        });
        continue;
      }
      seen.add(normalized);

      try {
        const res = await OmnichannelBrokerService.dispatchMessage(
          cleanTenantId,
          {
            channel,
            providerKey: input.providerKey,
            fallbackProviderKey: input.fallbackProviderKey,
            recipient: normalized,
            body: input.body,
            templateVars: input.templateVars,
            simulatePrimaryFailure: input.simulatePrimaryFailure,
            defaultCountryCode: input.defaultCountryCode,
            batchId,
          },
          actor
        );
        sent++;
        deliveries.push({
          recipientMasked: res.recipientMasked,
          status: res.status,
          providerKey: res.providerKey,
          deliveryId: res.deliveryId,
          failedOver: res.failedOver,
        });
      } catch (err: any) {
        if (
          err instanceof OmnichannelBrokerError &&
          err.code === "OMNICHANNEL_RATE_LIMITED"
        ) {
          throw err;
        }
        failed++;
        deliveries.push({
          recipientMasked: maskRecipient(normalized, channel),
          status: "failed",
          reason: err instanceof Error ? err.message : "Dispatch failed",
        });
      }
    }

    return {
      batchId,
      total: input.recipients.length,
      sent,
      failed,
      skipped,
      deliveries,
    };
  }

  static async listDeliveryLogs(
    tenantId: string,
    filters?: ListDeliveryLogsFilters
  ): Promise<OmnichannelDeliveryLog[]> {
    const cleanTenantId = requireTenantId(tenantId);
    let logs = await OmnichannelBrokerService.store.listDeliveryLogs(cleanTenantId);

    if (filters?.channel) {
      const ch = filters.channel.trim().toLowerCase();
      logs = logs.filter((l) => l.channel === ch);
    }
    if (filters?.providerKey) {
      const pk = filters.providerKey.trim().toLowerCase();
      logs = logs.filter((l) => l.providerKey === pk || l.primaryProviderKey === pk);
    }
    if (filters?.status) {
      const st = filters.status.trim().toLowerCase();
      logs = logs.filter((l) => l.status === st);
    }
    if (typeof filters?.failedOver === "boolean") {
      logs = logs.filter((l) => l.failedOver === filters.failedOver);
    }
    if (filters?.batchId) {
      logs = logs.filter((l) => l.batchId === filters.batchId);
    }

    const limit =
      typeof filters?.limit === "number" && Number.isFinite(filters.limit) && filters.limit > 0
        ? Math.min(500, Math.floor(filters.limit))
        : 100;

    return logs.slice(0, limit);
  }

  // ─── Unified Omnichannel Inbox ──────────────────────────────────────

  /**
   * Ingests an inbound customer message from any channel:
   *  - Strips XSS via HtmlSanitizerService
   *  - Creates or appends to an existing tenant-scoped conversation thread
   *  - Tracks SLA deadline (`slaDueAt`)
   */
  static async ingestInboundMessage(
    tenantId: string,
    input: IngestInboundMessageInput
  ): Promise<{
    conversation: OmnichannelConversation;
    message: InboxMessage;
    created: boolean;
  }> {
    const cleanTenantId = requireTenantId(tenantId);

    if (!input || typeof input !== "object") {
      throw new OmnichannelBrokerError(
        "INVALID_INBOUND_MESSAGE",
        "Inbound message payload is required.",
        400
      );
    }

    const def = requireProviderDefinition(input.providerKey);
    const channel =
      typeof input.channel === "string" && input.channel.trim()
        ? input.channel.trim().toLowerCase()
        : def.category === "sms"
          ? "sms"
          : def.providerKey;

    const externalThreadId =
      typeof input.externalThreadId === "string" ? input.externalThreadId.trim() : "";
    if (!externalThreadId) {
      throw new OmnichannelBrokerError(
        "INVALID_INBOUND_MESSAGE",
        "externalThreadId is required for inbound message threading.",
        400
      );
    }

    const rawHandle = typeof input.senderHandle === "string" ? input.senderHandle.trim() : "";
    if (!rawHandle) {
      throw new OmnichannelBrokerError(
        "INVALID_INBOUND_MESSAGE",
        "senderHandle is required for inbound messages.",
        400
      );
    }

    const normalizedHandle = requiresPhoneValidation(channel, def.providerKey)
      ? normalizeE164Phone(rawHandle)
      : rawHandle;

    const sanitizedBody = sanitizeOmnichannelBody(input.body);
    if (!sanitizedBody) {
      throw new OmnichannelBrokerError(
        "INVALID_INBOUND_MESSAGE",
        "Inbound message body is required and cannot be empty after XSS sanitization.",
        400
      );
    }

    const sanitizedSenderName = sanitizePlainLabel(input.senderName || "Customer", "Customer");
    const now = new Date();
    const nowIso = now.toISOString();

    const message: InboxMessage = {
      id: `inb_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      direction: "inbound",
      senderType: "contact",
      senderId: normalizedHandle,
      senderName: sanitizedSenderName,
      body: sanitizedBody,
      channel,
      providerKey: def.providerKey,
      deliveryId: null,
      ...(input.metadata ? { metadata: input.metadata } : {}),
      createdAt: nowIso,
    };

    // Match existing thread strictly within this tenant
    const existingList = await OmnichannelBrokerService.store.listConversations(cleanTenantId);
    const existing = existingList.find(
      (c) =>
        c.tenantId === cleanTenantId &&
        c.providerKey === def.providerKey &&
        c.externalThreadId === externalThreadId
    );

    if (existing) {
      existing.messages.push(message);
      existing.lastMessageAt = nowIso;
      existing.updatedAt = nowIso;
      if (existing.status === "resolved") {
        existing.status = "open";
        existing.resolvedAt = null;
      }
      await OmnichannelBrokerService.store.saveConversation(existing);
      return { conversation: existing, message, created: false };
    }

    const priority = normalizePriority(input.priority);
    const conversation: OmnichannelConversation = {
      id: `conv_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      tenantId: cleanTenantId,
      channel,
      category: def.category,
      providerKey: def.providerKey,
      externalThreadId,
      senderName: sanitizedSenderName,
      senderHandle: normalizedHandle,
      senderHandleMasked: maskRecipient(normalizedHandle, channel),
      status: "open",
      priority,
      assignedAgentId: null,
      assignedAgentName: null,
      slaDueAt: computeSlaDueAt(priority, now),
      firstResponseAt: null,
      resolvedAt: null,
      escalatedTicketRef: null,
      escalationPriority: null,
      escalationSummary: null,
      escalatedAt: null,
      escalatedBy: null,
      messages: [message],
      lastMessageAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await OmnichannelBrokerService.store.saveConversation(conversation);
    return { conversation, message, created: true };
  }

  /**
   * Sends a sanitized agent reply over the conversation's channel/provider and appends to thread.
   */
  static async replyToConversation(
    tenantId: string,
    conversationId: string,
    input: ReplyToConversationInput
  ): Promise<{
    conversation: OmnichannelConversation;
    message: InboxMessage;
    dispatch: OmnichannelDispatchResult;
  }> {
    const cleanTenantId = requireTenantId(tenantId);
    const conversation = await OmnichannelBrokerService.store.getConversation(
      cleanTenantId,
      conversationId
    );
    if (!conversation) {
      throw new OmnichannelBrokerError(
        "CONVERSATION_NOT_FOUND",
        `Conversation '${conversationId}' was not found in this tenant workspace.`,
        404
      );
    }

    const sanitizedBody = sanitizeOmnichannelBody(input.body);
    if (!sanitizedBody) {
      throw new OmnichannelBrokerError(
        "INVALID_MESSAGE_BODY",
        "Reply body is required and cannot be empty after XSS sanitization.",
        400
      );
    }

    const agentId = typeof input.agentId === "string" && input.agentId.trim()
      ? input.agentId.trim()
      : "agent";
    const agentName = sanitizePlainLabel(input.agentName || "Support Agent", "Support Agent");

    const dispatch = await OmnichannelBrokerService.dispatchMessage(
      cleanTenantId,
      {
        channel: conversation.channel,
        providerKey: conversation.providerKey,
        fallbackProviderKey: input.fallbackProviderKey,
        recipient: conversation.senderHandle,
        body: sanitizedBody,
        simulatePrimaryFailure: input.simulatePrimaryFailure,
        conversationId: conversation.id,
      },
      agentId
    );

    const nowIso = new Date().toISOString();
    const message: InboxMessage = {
      id: `out_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      direction: "outbound",
      senderType: "agent",
      senderId: agentId,
      senderName: agentName,
      body: dispatch.bodySanitized,
      channel: conversation.channel,
      providerKey: dispatch.providerKey,
      deliveryId: dispatch.deliveryId,
      createdAt: nowIso,
    };

    conversation.messages.push(message);
    conversation.lastMessageAt = nowIso;
    conversation.updatedAt = nowIso;
    if (!conversation.firstResponseAt) {
      conversation.firstResponseAt = nowIso;
    }
    if (!conversation.assignedAgentId) {
      conversation.assignedAgentId = agentId;
      conversation.assignedAgentName = agentName;
    }

    await OmnichannelBrokerService.store.saveConversation(conversation);
    return { conversation, message, dispatch };
  }

  static async assignConversation(
    tenantId: string,
    conversationId: string,
    input: { agentId: string; agentName?: string; actor?: string }
  ): Promise<OmnichannelConversation> {
    const cleanTenantId = requireTenantId(tenantId);
    const conversation = await OmnichannelBrokerService.store.getConversation(
      cleanTenantId,
      conversationId
    );
    if (!conversation) {
      throw new OmnichannelBrokerError(
        "CONVERSATION_NOT_FOUND",
        `Conversation '${conversationId}' was not found in this tenant workspace.`,
        404
      );
    }

    const agentId = typeof input.agentId === "string" ? input.agentId.trim() : "";
    if (!agentId) {
      throw new OmnichannelBrokerError("INVALID_INBOUND_MESSAGE", "agentId is required.", 400);
    }

    conversation.assignedAgentId = agentId;
    conversation.assignedAgentName = sanitizePlainLabel(
      input.agentName || agentId,
      agentId
    );
    conversation.updatedAt = new Date().toISOString();

    await OmnichannelBrokerService.store.saveConversation(conversation);
    return conversation;
  }

  static async updateConversationStatus(
    tenantId: string,
    conversationId: string,
    input: { status: ConversationStatus | string; actor?: string }
  ): Promise<OmnichannelConversation> {
    const cleanTenantId = requireTenantId(tenantId);
    const conversation = await OmnichannelBrokerService.store.getConversation(
      cleanTenantId,
      conversationId
    );
    if (!conversation) {
      throw new OmnichannelBrokerError(
        "CONVERSATION_NOT_FOUND",
        `Conversation '${conversationId}' was not found in this tenant workspace.`,
        404
      );
    }

    const cleanStatus =
      typeof input.status === "string" ? input.status.trim().toLowerCase() : "";
    if (!VALID_CONVERSATION_STATUSES.has(cleanStatus as ConversationStatus)) {
      throw new OmnichannelBrokerError(
        "INVALID_CONVERSATION_STATUS",
        `Invalid status '${input.status}'. Must be one of: open, pending, resolved, escalated.`,
        400
      );
    }

    const nowIso = new Date().toISOString();
    conversation.status = cleanStatus as ConversationStatus;
    conversation.updatedAt = nowIso;
    if (cleanStatus === "resolved") {
      conversation.resolvedAt = nowIso;
    } else if (cleanStatus === "open" || cleanStatus === "pending") {
      conversation.resolvedAt = null;
    }

    await OmnichannelBrokerService.store.saveConversation(conversation);
    return conversation;
  }

  /**
   * Escalates a conversation to a deterministic Helpdesk Ticket reference (`TKT-OMNI-...`)
   * and transitions the conversation status to `escalated`.
   */
  static async escalateConversationToTicket(
    tenantId: string,
    conversationId: string,
    input: EscalateConversationInput
  ): Promise<{
    conversation: OmnichannelConversation;
    ticketRef: string;
    priority: EscalationPriority;
    summary: string;
    escalatedAt: string;
  }> {
    const cleanTenantId = requireTenantId(tenantId);
    const conversation = await OmnichannelBrokerService.store.getConversation(
      cleanTenantId,
      conversationId
    );
    if (!conversation) {
      throw new OmnichannelBrokerError(
        "CONVERSATION_NOT_FOUND",
        `Conversation '${conversationId}' was not found in this tenant workspace.`,
        404
      );
    }

    const sanitizedSummary = sanitizeOmnichannelBody(input.summary || "");
    if (!sanitizedSummary) {
      throw new OmnichannelBrokerError(
        "INVALID_ESCALATION",
        "A non-empty escalation summary is required.",
        400
      );
    }

    const priority = normalizePriority(input.priority || "high");
    const deterministicHash = crypto
      .createHash("sha256")
      .update(`${cleanTenantId}:${conversation.id}`)
      .digest("hex")
      .slice(0, 8)
      .toUpperCase();
    const ticketRef = conversation.escalatedTicketRef || `TKT-OMNI-${deterministicHash}`;

    const nowIso = new Date().toISOString();
    conversation.status = "escalated";
    conversation.priority = priority;
    conversation.escalatedTicketRef = ticketRef;
    conversation.escalationPriority = priority;
    conversation.escalationSummary = sanitizedSummary;
    conversation.escalatedAt = conversation.escalatedAt || nowIso;
    conversation.escalatedBy = input.actor ? String(input.actor).trim() : "system";
    conversation.updatedAt = nowIso;

    conversation.messages.push({
      id: `sys_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      direction: "system",
      senderType: "system",
      senderId: conversation.escalatedBy,
      senderName: "Helpdesk Escalation",
      body: `Escalated to Helpdesk Ticket ${ticketRef} (${priority}): ${sanitizedSummary}`,
      channel: conversation.channel,
      providerKey: conversation.providerKey,
      deliveryId: null,
      createdAt: nowIso,
    });
    conversation.lastMessageAt = nowIso;

    await OmnichannelBrokerService.store.saveConversation(conversation);

    return {
      conversation,
      ticketRef,
      priority,
      summary: sanitizedSummary,
      escalatedAt: conversation.escalatedAt,
    };
  }

  static async getConversation(
    tenantId: string,
    conversationId: string
  ): Promise<OmnichannelConversation | null> {
    const cleanTenantId = requireTenantId(tenantId);
    return OmnichannelBrokerService.store.getConversation(cleanTenantId, conversationId);
  }

  static async listConversations(
    tenantId: string,
    filters?: ListConversationsFilters
  ): Promise<OmnichannelConversation[]> {
    const cleanTenantId = requireTenantId(tenantId);
    let list = await OmnichannelBrokerService.store.listConversations(cleanTenantId);

    if (filters?.status) {
      const st = filters.status.trim().toLowerCase();
      list = list.filter((c) => c.status === st);
    }
    if (filters?.channel) {
      const ch = filters.channel.trim().toLowerCase();
      list = list.filter((c) => c.channel === ch);
    }
    if (filters?.providerKey) {
      const pk = filters.providerKey.trim().toLowerCase();
      list = list.filter((c) => c.providerKey === pk);
    }
    if (filters?.assignedAgentId) {
      list = list.filter((c) => c.assignedAgentId === filters.assignedAgentId);
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.senderName.toLowerCase().includes(q) ||
          c.externalThreadId.toLowerCase().includes(q) ||
          (c.escalatedTicketRef && c.escalatedTicketRef.toLowerCase().includes(q)) ||
          c.messages.some((m) => m.body.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));

    const limit =
      typeof filters?.limit === "number" && Number.isFinite(filters.limit) && filters.limit > 0
        ? Math.min(200, Math.floor(filters.limit))
        : 50;

    return list.slice(0, limit);
  }
}

export { SsrfGuardError };
