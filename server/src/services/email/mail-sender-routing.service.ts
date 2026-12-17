/**
 * MASTERHRMS — Hybrid Mail Sender Routing Service
 *
 * Sender resolution hierarchy (business mail):
 *   1. Explicit sender selected by the user for the current message (if authorized)
 *   2. User's saved preferred sender (if valid for the current module)
 *   3. Tenant module-specific default sender
 *   4. Tenant general default sender
 *   5. Platform Default Mail Service (always available)
 *
 * Security rules:
 *   - Frontend sender ids are NEVER trusted; every id is re-resolved against the caller's
 *     own connected accounts + explicitly authorized shared mailboxes.
 *   - Transactional mail always uses the platform default mail service and can never be
 *     overridden by business sender preferences.
 *   - Unauthorized sender ids are rejected (no silent fallback). Stale/disconnected
 *     preferences/defaults fall back down the hierarchy and record the actual sender + warning.
 */

import { prisma } from "../../prisma";
import { SettingsService } from "../settings/settings.service";
import { getBaseDomain } from "../../lib/workspace-host";
import {
  MailDeliveryError,
  parseSenderId,
  senderRefToId,
  type MailClassification,
  type MailSenderOption,
  type MailSenderStatus,
  type ResolvedSender,
  type SenderRef,
  type SenderResolutionSource,
  type SharedMailboxConfig,
  type TenantMailSettings,
  type TenantModuleRouting,
  type UserMailPreferences,
} from "./mail-hybrid.types";
import {
  getTenantMailAddonState,
  requiredAddonForProvider,
  resolveAccountProvider,
  type TenantMailAddonState,
} from "./mail-entitlement.service";
import {
  getSharedMailboxes,
  getTenantMailSettings,
  getTenantModuleRouting,
  getUserMailPreferences,
  isSharedMailboxAuthorizedForUser,
} from "./mail-settings.store";
import { inspectAccountCredentialHealth } from "./user-email-crypto.service";

export interface PlatformMailIdentity {
  provider: "smtp" | "resend";
  fromEmail: string;
  fromName: string;
  replyTo?: string;
  smtpHost?: string;
  configured: boolean;
}

/** Resolve the platform-configured default mail identity (never a tenant domain). */
export async function resolvePlatformMailIdentity(): Promise<PlatformMailIdentity> {
  let providerType = String(process.env.EMAIL_PROVIDER_TYPE || "smtp").toLowerCase();
  let host = process.env.SMTP_HOST || "";
  let user = process.env.SMTP_USER || "";
  let pass = process.env.SMTP_PASS || "";
  let fromName = process.env.SMTP_FROM_NAME || "Master HRMS";
  let fromEmail = process.env.SMTP_FROM_EMAIL || user || `notifications@${getBaseDomain()}`;
  let replyTo = process.env.SMTP_REPLY_TO || "";
  let resendKey = process.env.RESEND_API_KEY || "";
  let resendFromName = "";
  let resendFromEmail = "";
  let resendReplyTo = "";

  try {
    const platformEmail = await SettingsService.getGroup("PLATFORM", null, "email", {
      decryptSecrets: true,
      noFallback: true,
    }).catch(() => null);
    const v = (platformEmail?.values || {}) as Record<string, any>;
    const sources = (platformEmail as any)?.sources as Record<string, string> | undefined;
    // Only apply keys that actually come from persisted PLATFORM settings — registry defaults
    // must not shadow environment configuration (e.g. SMTP_FROM_EMAIL).
    const fromPlatform = (key: string): boolean => {
      if (!sources || Object.keys(sources).length === 0) return true; // test doubles / legacy shape
      return sources[key] === "PLATFORM";
    };
    if (v["email.provider_type"] && fromPlatform("email.provider_type")) providerType = String(v["email.provider_type"]).toLowerCase();
    if (v["email.smtp_host"] && fromPlatform("email.smtp_host")) host = String(v["email.smtp_host"]).trim();
    if (v["email.smtp_user"] && fromPlatform("email.smtp_user")) user = String(v["email.smtp_user"]).trim();
    if (v["email.smtp_password"] && fromPlatform("email.smtp_password")) pass = String(v["email.smtp_password"]);
    if (v["email.from_name"] && fromPlatform("email.from_name")) fromName = String(v["email.from_name"]).trim();
    if (v["email.from_email"] && fromPlatform("email.from_email")) fromEmail = String(v["email.from_email"]).trim();
    if (v["email.reply_to"] && fromPlatform("email.reply_to")) replyTo = String(v["email.reply_to"]).trim();
    if (v["email.resend_api_key"] && fromPlatform("email.resend_api_key")) resendKey = String(v["email.resend_api_key"]).trim();
    if (v["email.resend_from_name"] && fromPlatform("email.resend_from_name")) resendFromName = String(v["email.resend_from_name"]).trim();
    if (v["email.resend_from_email"] && fromPlatform("email.resend_from_email")) resendFromEmail = String(v["email.resend_from_email"]).trim();
    if (v["email.resend_reply_to"] && fromPlatform("email.resend_reply_to")) resendReplyTo = String(v["email.resend_reply_to"]).trim();
  } catch {
    // Fall back to environment configuration.
  }

  if (providerType === "resend") {
    const finalFromEmail = resendFromEmail || fromEmail;
    const finalFromName = resendFromName || fromName;
    return {
      provider: "resend",
      fromEmail: finalFromEmail,
      fromName: finalFromName,
      replyTo: resendReplyTo || replyTo || undefined,
      configured: Boolean(resendKey && finalFromEmail),
    };
  }

  return {
    provider: "smtp",
    fromEmail,
    fromName,
    replyTo: replyTo || undefined,
    smtpHost: host,
    configured: Boolean(host && user && pass && fromEmail),
  };
}

export function mapAccountStatusToSenderStatus(status: unknown): MailSenderStatus {
  switch (String(status || "").toUpperCase()) {
    case "CONNECTED":
      return "connected";
    case "SYNCING":
      return "syncing";
    case "AUTH_EXPIRED":
      return "auth_expired";
    case "REAUTH_REQUIRED":
      return "reauth_required";
    case "SYNC_FAILED":
      return "sync_failed";
    case "CONNECTION_FAILED":
      return "connection_failed";
    case "DISCONNECTED":
      return "disconnected";
    case "NOT_CONFIGURED":
      return "not_configured";
    default:
      return "unavailable";
  }
}

export function isSenderStatusSendable(status: MailSenderStatus): boolean {
  return status === "connected" || status === "syncing";
}

export interface ListSendersParams {
  tenantId: string;
  userId?: string | null;
  roles?: string[] | null;
  isSuperAdmin?: boolean;
  module?: string;
}

export interface ListSendersResult {
  senders: MailSenderOption[];
  mailAddon: TenantMailAddonState;
  platformIdentity: PlatformMailIdentity;
  tenantSettings: TenantMailSettings;
  moduleRouting: TenantModuleRouting;
  preferences: UserMailPreferences;
  defaultSenderId?: string;
}

function computeSelectable(
  baseSelectable: boolean,
  entitled: boolean,
  status: MailSenderStatus
): boolean {
  return baseSelectable && entitled && isSenderStatusSendable(status);
}

/**
 * List every sender visible to the caller (platform default + own accounts + authorized shared mailboxes),
 * including non-selectable entries so the composer can show connection/entitlement status and reconnect actions.
 */
export async function listAvailableSenders(params: ListSendersParams): Promise<ListSendersResult> {
  const { tenantId, userId, roles, isSuperAdmin, module } = params;
  const normalizedModule = String(module || "general").toLowerCase();

  const [platformIdentity, tenantSettings, moduleRouting, sharedMailboxes, addonState] = await Promise.all([
    resolvePlatformMailIdentity(),
    getTenantMailSettings(tenantId),
    getTenantModuleRouting(tenantId),
    getSharedMailboxes(tenantId),
    getTenantMailAddonState(tenantId, Boolean(isSuperAdmin)),
  ]);

  const preferences: UserMailPreferences = userId
    ? await getUserMailPreferences(userId).catch(() => ({}))
    : {};

  const senders: MailSenderOption[] = [];

  // 1) Platform Default Mail Service — always available, never gated by addons.
  const platformName = tenantSettings.fromDisplayName || platformIdentity.fromName || "Master HRMS";
  const platformStatus: MailSenderStatus = platformIdentity.configured ? "connected" : "not_configured";
  senders.push({
    id: "platform",
    kind: "platform",
    email: platformIdentity.fromEmail,
    name: platformName,
    label: "MasterHRMS Default Mail",
    provider: "platform_default",
    status: platformStatus,
    selectable: platformIdentity.configured,
    isPlatformDefault: true,
    entitled: true,
    notice: platformIdentity.configured
      ? "Sent through the MasterHRMS default mail service."
      : "Platform default mail is not configured by the administrator yet.",
  });

  const ownedAccounts = userId
    ? await prisma.userEmailAccount
        .findMany({ where: { tenantId, userId } })
        .catch(() => [] as any[])
    : [];

  const accountEntitledCache = new Map<string, { entitled: boolean; requiredAddon: string }>();
  const isProviderEntitled = (provider: string) => {
    const key = String(provider || "").toLowerCase();
    if (isSuperAdmin) return { entitled: true, requiredAddon: "super_admin_bypass" };
    if (accountEntitledCache.has(key)) return accountEntitledCache.get(key)!;
    const requiredAddon = requiredAddonForProvider(key);
    const entitled =
      addonState.activeAddons.includes("email-box") ||
      (addonState.activeAddons.includes(requiredAddon) && requiredAddon !== "email-box");
    const res = { entitled, requiredAddon };
    accountEntitledCache.set(key, res);
    return res;
  };

  const buildAccountSender = (acc: any, kind: "account" | "shared", mailbox?: SharedMailboxConfig): MailSenderOption => {
    const provider = resolveAccountProvider(acc);
    const ent = isProviderEntitled(provider);
    const credHealth = inspectAccountCredentialHealth(acc);
    let status = mapAccountStatusToSenderStatus(acc.status);
    if (credHealth.decryptError && (status === "connected" || status === "syncing")) {
      status = "reauth_required";
    }
    const entitled = Boolean(ent.entitled);
    const selectable = computeSelectable(Boolean(acc.email), entitled, status);
    let notice: string | undefined;
    if (!entitled) {
      notice = `Requires the '${ent.requiredAddon}' add-on${
        ent.requiredAddon !== "email-box" ? " (or 'email-box')" : ""
      }.`;
    } else if (credHealth.decryptError) {
      notice = credHealth.message;
    } else if (status !== "connected" && status !== "syncing") {
      notice =
        status === "auth_expired" || status === "reauth_required"
          ? "Connection expired — reconnect this mailbox."
          : status === "disconnected"
            ? "Mailbox disconnected."
            : `Mailbox is not ready (${String(status).replace(/_/g, " ")}).`;
    }
    const id = kind === "shared" ? `shared:${mailbox!.id}` : `account:${acc.id}`;
    const displayName = mailbox?.displayName || acc.fromName || acc.displayName || acc.email;
    return {
      id,
      kind,
      email: acc.email,
      name: String(displayName || acc.email),
      label: kind === "shared" ? `Shared: ${displayName || acc.email}` : String(displayName || acc.email),
      provider: String(provider || "unknown"),
      status,
      selectable,
      entitled,
      notice,
      accountId: acc.id,
      mailboxId: mailbox?.id,
      isPlatformDefault: false,
    };
  };

  // 2) Caller's own connected accounts (including unavailable ones for status display).
  for (const acc of ownedAccounts) {
    senders.push(buildAccountSender(acc, "account"));
  }

  // 3) Shared mailboxes explicitly authorized for this user/role.
  const enabledShared = sharedMailboxes.filter((mb) =>
    isSharedMailboxAuthorizedForUser(mb, userId, roles, isSuperAdmin)
  );
  if (enabledShared.length > 0) {
    const accountIds = Array.from(new Set(enabledShared.map((mb) => mb.accountId)));
    const sharedAccounts = await prisma.userEmailAccount
      .findMany({ where: { tenantId, id: { in: accountIds } } })
      .catch(() => [] as any[]);
    const accountMap = new Map<string, any>(
      sharedAccounts.map((a: any) => [String(a.id), a] as [string, any])
    );
    for (const mb of enabledShared) {
      const acc = accountMap.get(mb.accountId);
      if (!acc) continue; // dangling shared mailbox config — skip rather than trust stale data
      if (ownedAccounts.some((o: any) => o.id === acc.id)) continue; // avoid duplicate sender entries
      senders.push(buildAccountSender(acc, "shared", mb));
    }
  }

  // 4) Compute current default sender id (without explicit selection) for UI hinting.
  let defaultSenderId = "platform";
  const findSelectable = (ref?: SenderRef | null) => {
    const id = ref ? senderRefToId(ref) : null;
    if (!id) return null;
    return senders.find((s) => s.id === id && s.selectable) || null;
  };

  const prefModuleId = preferences.moduleSenders?.[normalizedModule];
  const prefModule = prefModuleId ? findSelectable(parseSenderId(prefModuleId)) : null;
  const prefDefault = preferences.defaultSenderId ? findSelectable(parseSenderId(preferences.defaultSenderId)) : null;
  const moduleDefault = findSelectable(moduleRouting[normalizedModule]);
  const tenantDefault = findSelectable(tenantSettings.defaultSender);

  if (prefModule) defaultSenderId = prefModule.id;
  else if (prefDefault) defaultSenderId = prefDefault.id;
  else if (moduleDefault) defaultSenderId = moduleDefault.id;
  else if (tenantDefault) defaultSenderId = tenantDefault.id;
  else defaultSenderId = "platform";

  for (const s of senders) {
    s.isDefault = s.id === defaultSenderId;
  }

  return {
    senders,
    mailAddon: addonState,
    platformIdentity,
    tenantSettings,
    moduleRouting,
    preferences,
    defaultSenderId,
  };
}

export interface ResolveSenderParams {
  tenantId: string;
  userId?: string | null;
  roles?: string[] | null;
  isSuperAdmin?: boolean;
  module?: string;
  requestedSenderId?: string | null;
  classification?: MailClassification;
}

/**
 * Resolve the actual sender for a message according to the hierarchy and security policy.
 */
export async function resolveSenderForSend(params: ResolveSenderParams): Promise<ResolvedSender> {
  const {
    tenantId,
    userId,
    roles,
    isSuperAdmin,
    requestedSenderId,
    classification = "business",
  } = params;
  const moduleKey = String(params.module || "general").toLowerCase();

  const listing = await listAvailableSenders({ tenantId, userId, roles, isSuperAdmin, module: moduleKey });
  const allSenders = listing.senders;
  const byId = new Map(allSenders.map((s) => [s.id, s]));
  const warnings: string[] = [];

  const platformSender = byId.get("platform")!;

  // ── Transactional mail: platform default only. Never overridable by business sender settings.
  if (classification === "transactional") {
    if (requestedSenderId && requestedSenderId !== "platform") {
      warnings.push("Transactional email is always sent through the MasterHRMS default mail service.");
    }
    if (!platformSender.selectable) {
      throw new MailDeliveryError(
        "Platform default mail service is not configured for transactional delivery.",
        "MAIL_GATEWAY_NOT_CONFIGURED",
        503
      );
    }
    return {
      sender: { ...platformSender, isDefault: true },
      source: "platform_default",
      requestedSenderId: requestedSenderId || null,
      requestedSenderLabel: requestedSenderId
        ? byId.get(requestedSenderId)?.label || requestedSenderId
        : null,
      fallbackApplied: Boolean(requestedSenderId && requestedSenderId !== "platform"),
      warning: warnings.length > 0 ? warnings.join(" ") : null,
    };
  }

  // ── Business mail: explicit selection → user preference → tenant module → tenant default → platform.
  let fallbackApplied = false;
  let requestedLabel: string | null = null;

  if (requestedSenderId) {
    const requested = byId.get(requestedSenderId);
    if (!requested) {
      // Unknown, another user's account, or a shared mailbox the caller is not authorized for.
      throw new MailDeliveryError(
        "The selected sender is not available to your account in this workspace.",
        "MAIL_SENDER_NOT_AUTHORIZED",
        403,
        { requestedSenderId }
      );
    }
    requestedLabel = requested.label;
    if (requested.selectable) {
      return {
        sender: { ...requested, isDefault: requested.isDefault || false },
        source: "explicit",
        requestedSenderId,
        requestedSenderLabel: requestedLabel,
      };
    }
    if (!requested.entitled) {
      throw new MailDeliveryError(
        requested.notice || "The selected sender requires an active mail add-on.",
        "MAIL_ADDON_REQUIRED",
        403,
        { requestedSenderId, accountId: requested.accountId }
      );
    }
    // Owned/authorized sender but disconnected/expired -> approved fallback with warning.
    fallbackApplied = true;
    warnings.push(
      `Selected sender "${requested.label}" is unavailable${
        requested.notice ? ` (${requested.notice.replace(/\.$/, "")})` : ""
      }. Using the next authorized sender.`
    );
  }

  const trySenderId = (
    id: string | null | undefined,
    source: SenderResolutionSource
  ): ResolvedSender | null => {
    if (!id) return null;
    const sender = byId.get(id);
    if (!sender) return null;
    if (sender.selectable) {
      return {
        sender: { ...sender },
        source,
        requestedSenderId: requestedSenderId || null,
        requestedSenderLabel: requestedLabel,
        fallbackApplied,
        warning: warnings.length > 0 ? warnings.join(" ") : null,
      };
    }
    if (sender.id !== "platform") {
      fallbackApplied = true;
      warnings.push(
        `Sender "${sender.label}" configured at ${source.replace(/_/g, " ")} is unavailable; using the next authorized sender.`
      );
    }
    return null;
  };

  // 2. User preferred sender (module override first, then global preference).
  const userPrefIds: string[] = [];
  const preferredModuleId = listing.preferences.moduleSenders?.[moduleKey];
  if (preferredModuleId) userPrefIds.push(preferredModuleId);
  if (listing.preferences.defaultSenderId) userPrefIds.push(listing.preferences.defaultSenderId);
  for (const id of userPrefIds) {
    const hit = trySenderId(id, "user_preference");
    if (hit) return hit;
  }

  // 3. Tenant module-specific default sender.
  const moduleRouteRef = listing.moduleRouting[moduleKey];
  const moduleHit = moduleRouteRef
    ? trySenderId(senderRefToId(moduleRouteRef), "tenant_module_default")
    : null;
  if (moduleHit) return moduleHit;

  // 4. Tenant general default sender.
  const tenantHit = listing.tenantSettings.defaultSender
    ? trySenderId(senderRefToId(listing.tenantSettings.defaultSender), "tenant_default")
    : null;
  if (tenantHit) return tenantHit;

  // 5. Platform Default Mail Service.
  if (!platformSender.selectable) {
    throw new MailDeliveryError(
      "No authorized sender is available and the platform default mail service is not configured.",
      "MAIL_GATEWAY_NOT_CONFIGURED",
      503
    );
  }
  return {
    sender: platformSender,
    source: "platform_default",
    requestedSenderId: requestedSenderId || null,
    requestedSenderLabel: requestedLabel,
    fallbackApplied,
    warning: warnings.length > 0 ? warnings.join(" ") : null,
  };
}
