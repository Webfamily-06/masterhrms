/**
 * MASTERHRMS — Hybrid Mail Architecture: shared types
 *
 * Centralized default-mail + optional external provider addons.
 * These types are the single contract used by the delivery engine, sender routing,
 * entitlement checks, settings APIs, and the client sender dropdown.
 */

export type MailClassification = "transactional" | "business";

export type MailSenderKind = "platform" | "account" | "shared";

export type MailSenderStatus =
  | "connected"
  | "syncing"
  | "disconnected"
  | "auth_expired"
  | "reauth_required"
  | "sync_failed"
  | "connection_failed"
  | "not_configured"
  | "unavailable";

export type SenderResolutionSource =
  | "explicit"
  | "user_preference"
  | "tenant_module_default"
  | "tenant_default"
  | "platform_default";

export interface SenderRef {
  kind: MailSenderKind;
  /** UserEmailAccount.id when kind === "account" */
  accountId?: string;
  /** Shared mailbox config id when kind === "shared" */
  mailboxId?: string;
}

export interface MailSenderOption {
  /** Stable opaque sender id: "platform" | "account:<id>" | "shared:<id>" */
  id: string;
  kind: MailSenderKind;
  email: string;
  name: string;
  /** Human label for the composer dropdown */
  label: string;
  /** Provider key: platform_default | gmail | microsoft | zoho | yahoo | imap | pop3 | smtp */
  provider: string;
  status: MailSenderStatus;
  /** True only when the sender can actually be used right now */
  selectable: boolean;
  /** Whether this sender comes from the always-available platform default mail service */
  isPlatformDefault?: boolean;
  /** Whether the caller may use this sender given tenant addon entitlement */
  entitled: boolean;
  /** Human readable explanation when not selectable */
  notice?: string;
  /** Owning account id for account/shared senders */
  accountId?: string;
  /** Shared mailbox id for shared senders */
  mailboxId?: string;
  /** True when this is the currently resolved default for the caller/module */
  isDefault?: boolean;
}

export interface TenantMailSettings {
  /** Tenant general default sender. Absent => platform default mail. */
  defaultSender?: SenderRef;
  /** Approved business display name for the platform default sender (From display name only). */
  fromDisplayName?: string;
  /** Verified Reply-To address for outbound business mail. */
  replyTo?: string;
  /** Tenant email signature appended to business email HTML. */
  signatureHtml?: string;
  /** Per-tenant daily outbound quota for the default mail service. */
  dailyQuota?: number;
}

export interface TenantModuleRouting {
  [module: string]: SenderRef;
}

export interface SharedMailboxConfig {
  id: string;
  /** The connected UserEmailAccount backing this shared mailbox */
  accountId: string;
  email: string;
  displayName?: string;
  provider?: string;
  /** Explicitly authorized user ids (never create duplicate employee accounts) */
  authorizedUserIds?: string[];
  /** Explicitly authorized role keys (lowercase) */
  authorizedRoles?: string[];
  enabled?: boolean;
}

export interface UserMailPreferences {
  /** Preferred sender id: "platform" | "account:<id>" | "shared:<id>" */
  defaultSenderId?: string;
  /** Optional per-module sender overrides */
  moduleSenders?: Record<string, string>;
}

export interface SendMailAttachment {
  filename: string;
  content: Buffer;
  contentType?: string;
}

export interface SendMailInput {
  tenantId: string;
  userId?: string | null;
  actorEmail?: string | null;
  isSuperAdmin?: boolean;
  roles?: string[];
  /** Source module key, e.g. finance | crm | recruitment | hr | projects | helpdesk | procurement */
  sourceModule?: string;
  sourceResourceId?: string | null;
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  subject?: string;
  text?: string;
  html?: string;
  /** TenantMailTemplate id/eventKey or authoritative template id */
  templateId?: string | null;
  templateVariables?: Record<string, string>;
  attachments?: SendMailAttachment[];
  requestedSenderId?: string | null;
  classification?: MailClassification;
  idempotencyKey?: string | null;
  replyTo?: string | null;
  /** Optional explicit per-message signature override (still tenant-approved) */
  skipSignature?: boolean;
  /** @internal Used by retryMailDelivery to update the existing delivery record in place. */
  _reuseDeliveryId?: string;
}

export interface ResolvedSender {
  sender: MailSenderOption;
  source: SenderResolutionSource;
  requestedSenderId?: string | null;
  requestedSenderLabel?: string | null;
  fallbackApplied?: boolean;
  warning?: string | null;
}

export interface SendMailResult {
  success: true;
  deliveryId: string;
  messageId?: string;
  status: "SENT";
  classification: MailClassification;
  sender: {
    id: string;
    kind: MailSenderKind;
    email: string;
    name: string;
    provider: string;
    source: SenderResolutionSource;
  };
  requestedSenderId?: string | null;
  fallbackApplied: boolean;
  warning?: string | null;
  recipients: { to: string[]; cc: string[]; bcc: string[] };
  subject: string;
  sourceModule: string;
  sourceResourceId?: string | null;
  idempotentReplay?: boolean;
}

export interface MailDeliveryRecord {
  id: string;
  tenantId: string;
  status: string;
  eventType: string;
  classification: MailClassification;
  sourceModule: string;
  sourceResourceId?: string | null;
  senderId?: string | null;
  senderKind?: MailSenderKind | null;
  senderEmail?: string | null;
  senderName?: string | null;
  senderSource?: SenderResolutionSource | null;
  requestedSenderId?: string | null;
  fallbackApplied?: boolean;
  warning?: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  provider?: string | null;
  messageId?: string | null;
  error?: string | null;
  retryCount: number;
  createdAt: string;
  processedAt?: string | null;
  actorId?: string | null;
}

/** Modules recognized by the sender routing admin UI. Unknown module keys are still accepted but flagged. */
export const MAIL_MODULES = [
  "finance",
  "crm",
  "recruitment",
  "hr",
  "projects",
  "helpdesk",
  "procurement",
  "training",
  "performance",
  "calendar",
  "payroll",
  "attendance",
  "general",
] as const;

export type MailModuleKey = (typeof MAIL_MODULES)[number];

/** Addon slugs that unlock external mailbox connections. */
export const MAIL_ADDON_SLUGS = ["email-box", "outlook-mail", "zoho-mail", "icloud-mail"] as const;

/** The all-provider unlock addon. */
export const MAIL_UNIVERSAL_ADDON_SLUG = "email-box";

export function senderRefToId(ref?: SenderRef | null): string {
  if (!ref) return "platform";
  if (ref.kind === "platform") return "platform";
  if (ref.kind === "account" && ref.accountId) return `account:${ref.accountId}`;
  if (ref.kind === "shared" && ref.mailboxId) return `shared:${ref.mailboxId}`;
  return "platform";
}

export function parseSenderId(id?: string | null): SenderRef | null {
  if (!id) return null;
  const raw = String(id).trim();
  if (raw === "platform") return { kind: "platform" };
  if (raw.startsWith("account:")) {
    const accountId = raw.slice("account:".length).trim();
    return accountId ? { kind: "account", accountId } : null;
  }
  if (raw.startsWith("shared:")) {
    const mailboxId = raw.slice("shared:".length).trim();
    return mailboxId ? { kind: "shared", mailboxId } : null;
  }
  return null;
}

export const SIMPLE_EMAIL_REGEX = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[^\s@<>()[\],;:"]+$/;

export function isValidEmail(value: unknown): value is string {
  return typeof value === "string" && value.length <= 320 && SIMPLE_EMAIL_REGEX.test(value.trim());
}

/** Strip CR/LF and control characters from header values (header-injection defense). */
export function sanitizeHeaderValue(value: unknown, maxLength = 255): string {
  return String(value ?? "")
    .replace(/[\r\n\t\0]+/g, " ")
    .replace(/[<>"]/g, "")
    .trim()
    .slice(0, maxLength);
}

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function normalizeMailModule(value: unknown): string {
  const raw = String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
  return raw || "general";
}

export class MailDeliveryError extends Error {
  public status: number;
  public code: string;
  public details?: Record<string, any>;

  constructor(message: string, code: string, status = 400, details?: Record<string, any>) {
    super(message);
    this.name = "MailDeliveryError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
