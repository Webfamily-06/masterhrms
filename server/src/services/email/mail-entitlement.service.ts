/**
 * MASTERHRMS — Hybrid Mail Entitlement Service
 *
 * Business rules:
 *  - MasterHRMS Default Mail (platform sender) is ALWAYS available to every tenant,
 *    without buying any external Mail Addon.
 *  - External mailbox connections (Gmail, Outlook, Zoho, SMTP, IMAP, POP3, ...) are
 *    locked until the tenant holds an active mail addon:
 *      * "email-box" unlocks all supported external mailbox providers.
 *      * "outlook-mail" unlocks Microsoft 365 / Outlook mailboxes.
 *      * "zoho-mail" unlocks Zoho Mail mailboxes.
 *      * "icloud-mail" unlocks iCloud Mail mailboxes.
 *  - Addon purchase, provider connection and user authorization are three independent states.
 */

import { checkTenantEntitlement } from "../../middleware/entitlements";
import { parseOAuthMailSecret } from "./mail-oauth.service";
import { tryDecryptEmailSecret } from "./user-email-crypto.service";
import {
  MAIL_UNIVERSAL_ADDON_SLUG,
  normalizeEmail,
} from "./mail-hybrid.types";

export const MAIL_PROVIDER_ADDONS: Record<string, string> = {
  microsoft: "outlook-mail",
  outlook: "outlook-mail",
  zoho: "zoho-mail",
  icloud: "icloud-mail",
};

export interface MailboxEntitlementResult {
  entitled: boolean;
  requiredAddon: string;
  unlockedBy?: string;
  reason?: string;
}

export interface TenantMailAddonState {
  entitled: boolean;
  unlockedBy?: string;
  /** Addon slugs currently active for this tenant among the mail addon family */
  activeAddons: string[];
  /** Provider addon required for each provider when the universal addon is not active */
  requiredAddonFor: (provider: string) => string;
}

/**
 * Infer the external mailbox provider from a UserEmailAccount-like record.
 * Mirrors the detection logic used by the existing account routes.
 */
export function resolveAccountProvider(acc: any): string {
  if (!acc) return "unknown";

  const authMode = String(acc.authMode || "").toUpperCase();
  if (authMode === "MICROSOFT_GRAPH") return "microsoft";
  if (authMode === "ZOHO_OAUTH" || authMode === "ZOHO_API") return "zoho";
  if (authMode === "GOOGLE_XOAUTH2") return "google";
  if (authMode === "YAHOO_XOAUTH2") return "yahoo";

  if (acc.incomingPassCipher && acc.incomingPassIv && acc.incomingPassAuthTag) {
    try {
      const dec = tryDecryptEmailSecret({
        ciphertext: acc.incomingPassCipher,
        iv: acc.incomingPassIv,
        authTag: acc.incomingPassAuthTag,
      });
      if (dec?.ok) {
        const parsed = parseOAuthMailSecret(dec.plaintext);
        if (parsed?.provider) return String(parsed.provider).toLowerCase();
      }
    } catch {
      // Ignore decryption failures here — provider detection falls back to stored metadata.
    }
  }

  const declared = String(acc.provider || "").toLowerCase().trim();
  if (declared && declared !== "password") return declared;

  const email = normalizeEmail(acc.email);
  if (email.endsWith("@gmail.com") || email.endsWith("@googlemail.com")) return "google";
  if (email.endsWith("@outlook.com") || email.endsWith("@hotmail.com") || email.endsWith("@live.com")) return "microsoft";
  if (email.endsWith("@zoho.com") || email.endsWith("@zoho.in")) return "zoho";
  if (email.endsWith("@icloud.com") || email.endsWith("@me.com")) return "icloud";
  if (email.endsWith("@yahoo.com")) return "yahoo";

  const protocol = String(acc.incomingProtocol || "").toLowerCase();
  if (protocol === "pop3") return "pop3";
  if (protocol === "imap") return "imap";
  if (String(acc.smtpHost || "").toLowerCase().includes("gmail")) return "google";
  if (String(acc.smtpHost || "").toLowerCase().includes("office365") || String(acc.smtpHost || "").toLowerCase().includes("outlook")) {
    return "microsoft";
  }
  if (String(acc.smtpHost || "").toLowerCase().includes("zoho")) return "zoho";
  return "smtp";
}

/** Addon slug that unlocks a given provider, when the universal addon is not active. */
export function requiredAddonForProvider(provider: string): string {
  const key = String(provider || "").toLowerCase().trim();
  return MAIL_PROVIDER_ADDONS[key] || MAIL_UNIVERSAL_ADDON_SLUG;
}

/**
 * Inspect tenant mail addon entitlements (single source of truth for both API and UI).
 */
export async function getTenantMailAddonState(
  tenantId: string,
  isSuperAdmin = false
): Promise<TenantMailAddonState> {
  const state: TenantMailAddonState = {
    entitled: false,
    activeAddons: [],
    requiredAddonFor: requiredAddonForProvider,
  };

  if (!tenantId) return state;
  if (isSuperAdmin) {
    return { ...state, entitled: true, unlockedBy: "super_admin_bypass" };
  }

  const candidates = [MAIL_UNIVERSAL_ADDON_SLUG, "outlook-mail", "zoho-mail", "icloud-mail"];
  const results = await Promise.all(
    candidates.map(async (slug) => {
      try {
        const res = await checkTenantEntitlement(tenantId, slug, false);
        return { slug, entitled: Boolean(res?.entitled), status: res?.status };
      } catch {
        return { slug, entitled: false, status: "error" };
      }
    })
  );

  state.activeAddons = results.filter((r) => r.entitled).map((r) => r.slug);
  const universal = results.find((r) => r.slug === MAIL_UNIVERSAL_ADDON_SLUG && r.entitled);
  if (universal) {
    state.entitled = true;
    state.unlockedBy = MAIL_UNIVERSAL_ADDON_SLUG;
  } else if (state.activeAddons.length > 0) {
    state.entitled = true;
    state.unlockedBy = state.activeAddons[0];
  }
  return state;
}

/**
 * Check whether a specific external mailbox provider is entitled for a tenant.
 * The platform default mail service is always entitled and never calls this.
 */
export async function checkMailboxProviderEntitlement(
  tenantId: string,
  provider: string,
  isSuperAdmin = false
): Promise<MailboxEntitlementResult> {
  const requiredAddon = requiredAddonForProvider(provider);
  if (!tenantId) {
    return { entitled: false, requiredAddon, reason: "Missing workspace tenant context" };
  }
  if (isSuperAdmin) {
    return { entitled: true, requiredAddon, unlockedBy: "super_admin_bypass" };
  }

  // 1) Universal addon unlocks every supported external provider.
  try {
    const universal = await checkTenantEntitlement(tenantId, MAIL_UNIVERSAL_ADDON_SLUG, false);
    if (universal?.entitled) {
      return { entitled: true, requiredAddon, unlockedBy: MAIL_UNIVERSAL_ADDON_SLUG };
    }
  } catch {
    // fall through to provider-specific check
  }

  // 2) Provider-specific addon (universal addon already checked above).
  if (requiredAddon !== MAIL_UNIVERSAL_ADDON_SLUG) {
    try {
      const specific = await checkTenantEntitlement(tenantId, requiredAddon, false);
      if (specific?.entitled) {
        return { entitled: true, requiredAddon, unlockedBy: requiredAddon };
      }
      return {
        entitled: false,
        requiredAddon,
        reason:
          specific?.reason ||
          `An active '${requiredAddon}' or '${MAIL_UNIVERSAL_ADDON_SLUG}' add-on is required to connect this mailbox.`,
      };
    } catch {
      // fall through to generic reason
    }
  }

  return {
    entitled: false,
    requiredAddon,
    reason: `External mailbox connections require an active '${MAIL_UNIVERSAL_ADDON_SLUG}' add-on${
      requiredAddon !== MAIL_UNIVERSAL_ADDON_SLUG ? ` (or '${requiredAddon}')` : ""
    }. MasterHRMS Default Mail remains available without an add-on.`,
  };
}

/**
 * Check whether an existing UserEmailAccount record is entitled to be used.
 */
export async function checkAccountMailboxEntitlement(
  tenantId: string,
  acc: any,
  isSuperAdmin = false
): Promise<MailboxEntitlementResult> {
  const provider = resolveAccountProvider(acc);
  return checkMailboxProviderEntitlement(tenantId, provider, isSuperAdmin);
}

/** Default mail is always available regardless of addon purchase. */
export function isDefaultMailAvailable(): boolean {
  return true;
}
