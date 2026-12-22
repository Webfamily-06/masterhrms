/**
 * MASTERHRMS — Hybrid Mail settings store.
 *
 * Reuses the existing SettingsService registry (no schema change / no migration):
 *   - TENANT scope group "mail":  mail.tenant_settings | mail.module_routing | mail.shared_mailboxes
 *   - USER   scope group "mail":  mail.user_preferences
 *
 * Must be called inside an active tenant request context (requireAuth -> resolveTenantContext)
 * or inside tenantStorage.run(...) for background work.
 */

import { SettingsService } from "../settings/settings.service";
import {
  isValidEmail,
  parseSenderId,
  sanitizeHeaderValue,
  senderRefToId,
  type MailSenderKind,
  type SenderRef,
  type SharedMailboxConfig,
  type TenantMailSettings,
  type TenantModuleRouting,
  type UserMailPreferences,
} from "./mail-hybrid.types";

export interface MailSettingsWriteContext {
  userId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const GROUP = "mail";
const KEY_TENANT_SETTINGS = "mail.tenant_settings";
const KEY_MODULE_ROUTING = "mail.module_routing";
const KEY_SHARED_MAILBOXES = "mail.shared_mailboxes";
const KEY_USER_PREFERENCES = "mail.user_preferences";

function toWriteContext(ctx?: MailSettingsWriteContext) {
  return {
    userId: ctx?.userId || undefined,
    ipAddress: ctx?.ipAddress || undefined,
    userAgent: ctx?.userAgent || undefined,
  };
}

export function sanitizeSenderRef(raw: any): SenderRef | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const kind = String(raw.kind || "").trim().toLowerCase() as MailSenderKind;
  if (kind === "platform") return { kind: "platform" };
  if (kind === "account") {
    const accountId = String(raw.accountId || "").trim();
    if (!accountId) return undefined;
    return { kind: "account", accountId };
  }
  if (kind === "shared") {
    const mailboxId = String(raw.mailboxId || "").trim();
    if (!mailboxId) return undefined;
    return { kind: "shared", mailboxId };
  }
  // Backwards-friendly: accept a sender id string
  return parseSenderId(String(raw.id || raw.senderId || "")) || undefined;
}

export function sanitizeTenantMailSettings(raw: any): TenantMailSettings {
  const out: TenantMailSettings = {};
  if (!raw || typeof raw !== "object") return out;

  const defaultSender = sanitizeSenderRef(raw.defaultSender);
  if (defaultSender) out.defaultSender = defaultSender;

  if (typeof raw.fromDisplayName === "string" && raw.fromDisplayName.trim()) {
    out.fromDisplayName = sanitizeHeaderValue(raw.fromDisplayName, 120);
  }
  if (typeof raw.replyTo === "string" && raw.replyTo.trim()) {
    const email = raw.replyTo.trim();
    if (isValidEmail(email)) out.replyTo = email;
  }
  if (typeof raw.signatureHtml === "string" && raw.signatureHtml.trim()) {
    out.signatureHtml = raw.signatureHtml.slice(0, 20000);
  }
  if (raw.dailyQuota !== undefined && raw.dailyQuota !== null) {
    const n = Number(raw.dailyQuota);
    if (Number.isFinite(n) && n >= 1 && n <= 100000) out.dailyQuota = Math.floor(n);
  }
  return out;
}

export function sanitizeModuleRouting(raw: any): TenantModuleRouting {
  const out: TenantModuleRouting = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw)) {
    const moduleKey = String(key || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "");
    if (!moduleKey) continue;
    const ref = sanitizeSenderRef(val);
    if (ref) out[moduleKey] = ref;
  }
  return out;
}

export function sanitizeSharedMailboxes(raw: any): SharedMailboxConfig[] {
  if (!Array.isArray(raw)) return [];
  const out: SharedMailboxConfig[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const id = String(item.id || "").trim().slice(0, 80);
    const accountId = String(item.accountId || "").trim().slice(0, 64);
    const email = String(item.email || "").trim().toLowerCase();
    if (!id || !accountId || !isValidEmail(email) || seenIds.has(id)) continue;
    seenIds.add(id);
    const authorizedUserIds = Array.isArray(item.authorizedUserIds)
      ? item.authorizedUserIds.map((v: any) => String(v || "").trim()).filter(Boolean).slice(0, 500)
      : [];
    const authorizedRoles = Array.isArray(item.authorizedRoles)
      ? item.authorizedRoles.map((v: any) => String(v || "").trim().toLowerCase()).filter(Boolean).slice(0, 100)
      : [];
    out.push({
      id,
      accountId,
      email,
      displayName: item.displayName ? sanitizeHeaderValue(item.displayName, 120) : undefined,
      provider: item.provider ? String(item.provider).trim().toLowerCase().slice(0, 40) : undefined,
      authorizedUserIds,
      authorizedRoles,
      enabled: item.enabled !== false,
    });
  }
  return out;
}

export function sanitizeUserMailPreferences(raw: any): UserMailPreferences {
  const out: UserMailPreferences = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;

  if (typeof raw.defaultSenderId === "string") {
    const parsed = parseSenderId(raw.defaultSenderId);
    if (parsed) out.defaultSenderId = senderRefToId(parsed);
  }
  if (raw.moduleSenders && typeof raw.moduleSenders === "object" && !Array.isArray(raw.moduleSenders)) {
    const mapping: Record<string, string> = {};
    for (const [key, val] of Object.entries(raw.moduleSenders)) {
      const moduleKey = String(key || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "");
      if (!moduleKey) continue;
      const parsed = parseSenderId(typeof val === "string" ? val : (val as any)?.id);
      if (parsed) mapping[moduleKey] = senderRefToId(parsed);
    }
    if (Object.keys(mapping).length > 0) out.moduleSenders = mapping;
  }
  return out;
}

async function readMailGroup(scope: "TENANT" | "USER", scopeId: string): Promise<Record<string, any>> {
  try {
    const group = await SettingsService.getGroup(scope as any, scopeId, GROUP, { noFallback: true });
    return (group?.values as Record<string, any>) || {};
  } catch {
    return {};
  }
}

export async function getTenantMailConfigBundle(tenantId: string): Promise<{
  settings: TenantMailSettings;
  moduleRouting: TenantModuleRouting;
  sharedMailboxes: SharedMailboxConfig[];
}> {
  const values = await readMailGroup("TENANT", tenantId);
  return {
    settings: sanitizeTenantMailSettings(values[KEY_TENANT_SETTINGS]),
    moduleRouting: sanitizeModuleRouting(values[KEY_MODULE_ROUTING]),
    sharedMailboxes: sanitizeSharedMailboxes(values[KEY_SHARED_MAILBOXES]),
  };
}

export async function getTenantMailSettings(tenantId: string): Promise<TenantMailSettings> {
  const values = await readMailGroup("TENANT", tenantId);
  return sanitizeTenantMailSettings(values[KEY_TENANT_SETTINGS]);
}

export async function setTenantMailSettings(
  tenantId: string,
  settings: TenantMailSettings,
  ctx?: MailSettingsWriteContext
): Promise<TenantMailSettings> {
  const clean = sanitizeTenantMailSettings(settings);
  await SettingsService.setGroup(
    "TENANT",
    tenantId,
    GROUP,
    { [KEY_TENANT_SETTINGS]: clean },
    toWriteContext(ctx)
  );
  return clean;
}

export async function getTenantModuleRouting(tenantId: string): Promise<TenantModuleRouting> {
  const values = await readMailGroup("TENANT", tenantId);
  return sanitizeModuleRouting(values[KEY_MODULE_ROUTING]);
}

export async function setTenantModuleRouting(
  tenantId: string,
  routing: TenantModuleRouting,
  ctx?: MailSettingsWriteContext
): Promise<TenantModuleRouting> {
  const clean = sanitizeModuleRouting(routing);
  await SettingsService.setGroup(
    "TENANT",
    tenantId,
    GROUP,
    { [KEY_MODULE_ROUTING]: clean },
    toWriteContext(ctx)
  );
  return clean;
}

export async function getSharedMailboxes(tenantId: string): Promise<SharedMailboxConfig[]> {
  const values = await readMailGroup("TENANT", tenantId);
  return sanitizeSharedMailboxes(values[KEY_SHARED_MAILBOXES]);
}

export async function setSharedMailboxes(
  tenantId: string,
  mailboxes: SharedMailboxConfig[],
  ctx?: MailSettingsWriteContext
): Promise<SharedMailboxConfig[]> {
  const clean = sanitizeSharedMailboxes(mailboxes);
  await SettingsService.setGroup(
    "TENANT",
    tenantId,
    GROUP,
    { [KEY_SHARED_MAILBOXES]: clean },
    toWriteContext(ctx)
  );
  return clean;
}

export async function getUserMailPreferences(userId: string): Promise<UserMailPreferences> {
  const values = await readMailGroup("USER", userId);
  return sanitizeUserMailPreferences(values[KEY_USER_PREFERENCES]);
}

export async function setUserMailPreferences(
  userId: string,
  prefs: UserMailPreferences,
  ctx?: MailSettingsWriteContext
): Promise<UserMailPreferences> {
  const clean = sanitizeUserMailPreferences(prefs);
  await SettingsService.setGroup(
    "USER",
    userId,
    GROUP,
    { [KEY_USER_PREFERENCES]: clean },
    toWriteContext(ctx)
  );
  return clean;
}

/**
 * Shared mailbox access check: explicit user id OR explicit role match.
 * Tenant admins are NOT implicitly authorized unless listed — access is always explicit.
 */
export function isSharedMailboxAuthorizedForUser(
  mailbox: SharedMailboxConfig,
  userId?: string | null,
  roles?: string[] | null,
  isSuperAdmin?: boolean
): boolean {
  if (!mailbox || mailbox.enabled === false) return false;
  if (isSuperAdmin) return true;
  if (userId && Array.isArray(mailbox.authorizedUserIds) && mailbox.authorizedUserIds.includes(userId)) {
    return true;
  }
  const userRoles = new Set((roles || []).map((r) => String(r || "").toLowerCase().trim()).filter(Boolean));
  if (Array.isArray(mailbox.authorizedRoles)) {
    for (const role of mailbox.authorizedRoles) {
      if (userRoles.has(String(role || "").toLowerCase().trim())) return true;
    }
  }
  return false;
}

export const MAIL_SETTINGS_KEYS = {
  GROUP,
  KEY_TENANT_SETTINGS,
  KEY_MODULE_ROUTING,
  KEY_SHARED_MAILBOXES,
  KEY_USER_PREFERENCES,
} as const;
