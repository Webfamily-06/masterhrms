import net from "net";
import tls from "tls";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { prisma, rawPrisma } from "../../prisma";
import { runWithTenantContext, type TenancyStrategy, type WorkspaceStatus } from "../../context/tenant-context";
import { TenantConnectionManager } from "../tenant-connection-manager.service";
import { getJwtSecret } from "../../lib/crypto-config";
import { getRootUrl } from "../../lib/workspace-host";
import { SettingsService } from "../settings/settings.service";
import {
  encryptEmailSecret,
  decryptEmailSecret,
  decryptEmailSecretDetailed,
  tryDecryptEmailSecret,
} from "./user-email-crypto.service";
import {
  MicrosoftGraphMailAdapter,
  OAUTH_SECRET_PREFIX,
  encodeOAuthPayload,
  parseOAuthPayload,
  type SyncFolderInfo,
  type SyncMailboxResult,
} from "./microsoft-graph-mail.adapter";
import {
  redactSensitiveText,
  type MailAccountStatus,
  type MailAuthMode,
  type MailOAuthProvider,
  type MicrosoftGraphDiagnosticError,
  type OAuthMailSecretPayload,
  type PlatformOAuthCredentials,
  type ZohoMailRegion,
} from "./mail-status.types";
import {
  UserMailClientService,
  type MailboxMessageDetail,
  type MailboxMessageSummary,
  type OutboundEmailAttachment,
} from "./user-mail-client.service";
import { buildCleanEmailHtml } from "../../lib/email-deliverability";
import { MailCacheService, normalizeCanonicalFolderKey, type ExtendedMailAction } from "./mail-cache.service";
import type { MailboxAttachmentMeta } from "./mail-mime.helper";

export type {
  MailOAuthProvider,
  ZohoMailRegion,
  OAuthMailSecretPayload,
  MailAccountStatus,
  MailAuthMode,
  PlatformOAuthCredentials,
};
export { OAUTH_SECRET_PREFIX };

export const ZOHO_REGION_ENDPOINTS: Record<
  ZohoMailRegion,
  { accountsBase: string; mailApiBase: string; imapHost: string; smtpHost: string }
> = {
  com: {
    accountsBase: "https://accounts.zoho.com",
    mailApiBase: "https://mail.zoho.com",
    imapHost: "imap.zoho.com",
    smtpHost: "smtp.zoho.com",
  },
  in: {
    accountsBase: "https://accounts.zoho.in",
    mailApiBase: "https://mail.zoho.in",
    imapHost: "imap.zoho.in",
    smtpHost: "smtp.zoho.in",
  },
  eu: {
    accountsBase: "https://accounts.zoho.eu",
    mailApiBase: "https://mail.zoho.eu",
    imapHost: "imap.zoho.eu",
    smtpHost: "smtp.zoho.eu",
  },
  "com.au": {
    accountsBase: "https://accounts.zoho.com.au",
    mailApiBase: "https://mail.zoho.com.au",
    imapHost: "imap.zoho.com.au",
    smtpHost: "smtp.zoho.com.au",
  },
  jp: {
    accountsBase: "https://accounts.zoho.jp",
    mailApiBase: "https://mail.zoho.jp",
    imapHost: "imap.zoho.jp",
    smtpHost: "smtp.zoho.jp",
  },
};

export function encodeOAuthMailSecret(payload: OAuthMailSecretPayload): string {
  return encodeOAuthPayload(payload);
}

export function parseOAuthMailSecret(raw?: string | null): OAuthMailSecretPayload | null {
  return parseOAuthPayload(raw);
}

export function mapZohoApiDomainToRegion(apiDomain?: string | null): ZohoMailRegion | null {
  const raw = String(apiDomain || "").trim().toLowerCase();
  if (!raw) return null;
  if (raw.includes(".com.au")) return "com.au";
  if (raw.includes(".in")) return "in";
  if (raw.includes(".eu")) return "eu";
  if (raw.includes(".jp")) return "jp";
  if (raw.includes(".com")) return "com";
  return null;
}

function getSafeCallbackOrigin(req?: any): string {
  const configured =
    process.env.MAIL_OAUTH_CALLBACK_ORIGIN ||
    process.env.OAUTH_PUBLIC_ORIGIN ||
    process.env.PUBLIC_APP_URL;
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }

  const rootUrl = getRootUrl().replace(/\/+$/, "");
  let rootHost = "localhost";
  try {
    rootHost = new URL(rootUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {}

  if (req) {
    const xfProto = String(req.headers?.["x-forwarded-proto"] || "").split(",")[0].trim();
    const proto = xfProto || req.protocol || "https";
    const xfHost = String(req.headers?.["x-forwarded-host"] || "").split(",")[0].trim();
    const rawHost = xfHost || req.get?.("host") || "";
    const hostOnly = rawHost.split(":")[0].toLowerCase();

    if (hostOnly === "localhost" || hostOnly === "127.0.0.1" || hostOnly.endsWith(".localhost")) {
      const devPort = process.env.FRONTEND_PORT || "3000";
      return `http://localhost:${devPort}`;
    }

    if (rootHost !== "localhost" && (hostOnly === rootHost || hostOnly === `www.${rootHost}` || hostOnly.endsWith(`.${rootHost}`))) {
      return `https://${rootHost === "masterhrms.com" ? "www.masterhrms.com" : `www.${rootHost}`}`;
    }

    if (rawHost) {
      return `${proto}://${rawHost}`.replace(/\/+$/, "");
    }
  }

  if (rootHost === "masterhrms.com") {
    return "https://www.masterhrms.com";
  }
  return rootUrl;
}

function sanitizeReturnOrigin(origin?: string | null): string {
  const fallback = getRootUrl().replace(/\/+$/, "");
  if (!origin || typeof origin !== "string") return fallback;
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return fallback;
    const host = url.hostname.toLowerCase();
    const rootHost = new URL(fallback).hostname.toLowerCase().replace(/^www\./, "");
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".localhost") ||
      host === rootHost ||
      host.endsWith(`.${rootHost}`)
    ) {
      return url.origin;
    }
  } catch {}
  return fallback;
}

export async function getPlatformOAuthCredentials(provider: MailOAuthProvider): Promise<PlatformOAuthCredentials> {
  const [grp, maskedGrp] = await Promise.all([
    SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: true }).catch(() => null),
    SettingsService.getGroup("PLATFORM", null, "oauth", { decryptSecrets: false }).catch(() => null),
  ]);
  const v = grp?.values || {};
  const mv = maskedGrp?.values || {};
  const enabled = Boolean(v[`oauth.${provider}_enabled`]);
  const clientId = String(v[`oauth.${provider}_client_id`] || "").trim();
  const clientSecret = String(v[`oauth.${provider}_client_secret`] || "").trim();
  const secretMeta = mv[`oauth.${provider}_client_secret`];
  const secretUnreadable = Boolean(
    clientId &&
      !clientSecret &&
      secretMeta &&
      typeof secretMeta === "object" &&
      (secretMeta as any).set &&
      (secretMeta as any).decryptFailed
  );
  const microsoftTenantId = String(v["oauth.microsoft_tenant_id"] || "common").trim() || "common";
  // Mail OAuth MUST default to 'common' so Outlook.com consumer & multi-tenant M365 accounts
  // resolve their real home mailbox instead of becoming Entra B2B #EXT# shadow guests.
  const microsoftMailTenantId = String(v["oauth.microsoft_mail_tenant_id"] || "common").trim() || "common";
  const rawZohoRegion = String(v["oauth.zoho_region"] || "in").trim() as ZohoMailRegion;
  const zohoRegion: ZohoMailRegion = ZOHO_REGION_ENDPOINTS[rawZohoRegion] ? rawZohoRegion : "in";

  return {
    enabled,
    configured: Boolean(clientId && clientSecret),
    ready: Boolean(enabled && clientId && clientSecret),
    secretUnreadable,
    clientId,
    clientSecret,
    microsoftTenantId,
    microsoftMailTenantId,
    zohoRegion,
  };
}

function buildXOAuth2Token(email: string, accessToken: string): string {
  return Buffer.from(`user=${email}\x01auth=Bearer ${accessToken}\x01\x01`, "utf8").toString("base64");
}

function resolveImapFolderForOAuthProvider(provider: MailOAuthProvider, requestedFolder: string): string {
  const upper = String(requestedFolder || "INBOX").toUpperCase();
  if (upper === "INBOX") return "INBOX";
  if (provider === "google") {
    if (upper.includes("SENT")) return "[Gmail]/Sent Mail";
    if (upper.includes("DRAFT")) return "[Gmail]/Drafts";
    if (upper.includes("TRASH") || upper.includes("DELETED")) return "[Gmail]/Trash";
    if (upper.includes("SPAM") || upper.includes("JUNK")) return "[Gmail]/Spam";
    return requestedFolder;
  }
  if (provider === "yahoo") {
    if (upper.includes("SENT")) return "Sent";
    if (upper.includes("DRAFT")) return "Draft";
    if (upper.includes("TRASH") || upper.includes("DELETED")) return "Trash";
    if (upper.includes("SPAM") || upper.includes("JUNK")) return "Bulk Mail";
    return requestedFolder;
  }
  return requestedFolder;
}

function matchZohoFolderType(folderObj: any, requestedFolder: string): boolean {
  const reqUp = String(requestedFolder || "INBOX").toUpperCase();
  const fName = String(folderObj?.folderName || "").toUpperCase();
  const fType = String(folderObj?.folderType || "").toUpperCase();
  if (reqUp === "INBOX") return fType === "INBOX" || fName === "INBOX";
  if (reqUp.includes("SENT")) return fType === "SENT" || fName.includes("SENT");
  if (reqUp.includes("DRAFT")) return fType === "DRAFTS" || fName.includes("DRAFT");
  if (reqUp.includes("TRASH")) return fType === "TRASH" || fName.includes("TRASH");
  if (reqUp.includes("SPAM") || reqUp.includes("JUNK")) return fType === "SPAM" || fName.includes("SPAM");
  return false;
}

function authModeForProvider(provider: MailOAuthProvider): MailAuthMode {
  if (provider === "microsoft") return "MICROSOFT_GRAPH";
  if (provider === "google") return "GOOGLE_XOAUTH2";
  if (provider === "zoho") return "ZOHO_OAUTH";
  return "YAHOO_XOAUTH2";
}

function endpointMetadataForProvider(provider: MailOAuthProvider, zohoRegion: ZohoMailRegion) {
  if (provider === "microsoft") {
    // Dedicated Graph transport metadata — NEVER conflate Graph OAuth with outlook.office365.com:993 IMAP
    return {
      inProtocol: "GRAPH",
      inHost: "graph.microsoft.com",
      inPort: 443,
      inSec: "HTTPS",
      smtpHost: "graph.microsoft.com",
      smtpPort: 443,
      smtpSec: "HTTPS",
    };
  }
  if (provider === "google") {
    return {
      inProtocol: "IMAP",
      inHost: "imap.gmail.com",
      inPort: 993,
      inSec: "SSL/TLS",
      smtpHost: "smtp.gmail.com",
      smtpPort: 465,
      smtpSec: "SSL/TLS",
    };
  }
  if (provider === "zoho") {
    return {
      inProtocol: "ZOHO_API",
      inHost: new URL(ZOHO_REGION_ENDPOINTS[zohoRegion].mailApiBase).hostname,
      inPort: 443,
      inSec: "HTTPS",
      smtpHost: new URL(ZOHO_REGION_ENDPOINTS[zohoRegion].mailApiBase).hostname,
      smtpPort: 443,
      smtpSec: "HTTPS",
    };
  }
  return {
    inProtocol: "IMAP",
    inHost: "imap.mail.yahoo.com",
    inPort: 993,
    inSec: "SSL/TLS",
    smtpHost: "smtp.mail.yahoo.com",
    smtpPort: 465,
    smtpSec: "SSL/TLS",
  };
}

export class MailOAuthService {
  /**
   * Public provider availability for the logged-in Mail UI (never exposes secrets)
   */
  static async getAvailableProviders() {
    const [google, zoho, microsoft, yahoo] = await Promise.all([
      getPlatformOAuthCredentials("google"),
      getPlatformOAuthCredentials("zoho"),
      getPlatformOAuthCredentials("microsoft"),
      getPlatformOAuthCredentials("yahoo"),
    ]);

    return {
      google: {
        enabled: google.enabled,
        configured: google.configured,
        ready: google.ready,
        secretUnreadable: google.secretUnreadable,
      },
      zoho: {
        enabled: zoho.enabled,
        configured: zoho.configured,
        ready: zoho.ready,
        secretUnreadable: zoho.secretUnreadable,
        region: zoho.zohoRegion,
      },
      microsoft: {
        enabled: microsoft.enabled,
        configured: microsoft.configured,
        ready: microsoft.ready,
        secretUnreadable: microsoft.secretUnreadable,
        authority: microsoft.microsoftMailTenantId,
      },
      yahoo: {
        enabled: yahoo.enabled,
        configured: yahoo.configured,
        ready: yahoo.ready,
        secretUnreadable: yahoo.secretUnreadable,
      },
    };
  }

  /**
   * Build Authorize URL for a given user + provider using Super Admin Platform OAuth credentials
   */
  static async createAuthorizeUrl(params: {
    provider: MailOAuthProvider;
    userId: string;
    tenantId: string;
    zohoRegion?: string;
    authority?: string;
    reconnectAccountId?: string;
    returnOrigin?: string;
    returnPath?: string;
    oauthFlow?: "tab" | "redirect";
    req?: any;
  }): Promise<{ url: string; callbackUrl: string }> {
    const creds = await getPlatformOAuthCredentials(params.provider);
    if (creds.secretUnreadable) {
      throw new Error(
        `${params.provider.toUpperCase()} Mail OAuth Client Secret is stored in DB but cannot be decrypted by this server (SETTINGS_ENCRYPTION_KEY mismatch). Re-save the Client Secret in /super/integrations or set the matching SETTINGS_ENCRYPTION_KEY.`
      );
    }
    if (!creds.enabled || !creds.configured) {
      throw new Error(
        `${params.provider.toUpperCase()} Mail OAuth is not enabled or configured by the Platform Super Admin in /super/integrations.`
      );
    }

    const origin = getSafeCallbackOrigin(params.req);
    const callbackUrl = `${origin}/api/oauth/mail/${params.provider}/callback`;
    const region: ZohoMailRegion =
      params.zohoRegion && ZOHO_REGION_ENDPOINTS[params.zohoRegion as ZohoMailRegion]
        ? (params.zohoRegion as ZohoMailRegion)
        : creds.zohoRegion;

    const requestedAuthority = String(params.authority || "").trim();
    const microsoftAuthority =
      params.provider === "microsoft"
        ? requestedAuthority || creds.microsoftMailTenantId || "common"
        : undefined;

    const state = jwt.sign(
      {
        kind: "mail_oauth",
        provider: params.provider,
        userId: params.userId,
        tenantId: params.tenantId,
        zohoRegion: region,
        authority: microsoftAuthority,
        reconnectAccountId: params.reconnectAccountId || undefined,
        returnOrigin: sanitizeReturnOrigin(params.returnOrigin),
        returnPath: params.returnPath && params.returnPath.startsWith("/") ? params.returnPath : "/email",
        oauthFlow: params.oauthFlow === "tab" ? "tab" : "redirect",
        redirectUri: callbackUrl,
      },
      getJwtSecret(),
      { expiresIn: "10m" }
    );

    if (params.provider === "google") {
      const qs = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: callbackUrl,
        response_type: "code",
        access_type: "offline",
        prompt: "consent",
        scope: "https://mail.google.com/ https://www.googleapis.com/auth/gmail.settings.basic openid email profile",
        state,
      });
      return { url: `https://accounts.google.com/o/oauth2/v2/auth?${qs.toString()}`, callbackUrl };
    }

    if (params.provider === "microsoft") {
      const qs = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: callbackUrl,
        response_type: "code",
        response_mode: "query",
        prompt: "consent",
        scope: "offline_access User.Read Mail.Read Mail.ReadWrite Mail.Send openid email profile",
        state,
      });
      return {
        url: `https://login.microsoftonline.com/${encodeURIComponent(microsoftAuthority || "common")}/oauth2/v2.0/authorize?${qs.toString()}`,
        callbackUrl,
      };
    }

    if (params.provider === "zoho") {
      const reg = ZOHO_REGION_ENDPOINTS[region];
      const qs = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: callbackUrl,
        response_type: "code",
        access_type: "offline",
        prompt: "consent",
        scope: "ZohoMail.accounts.READ,ZohoMail.messages.ALL,ZohoMail.folders.ALL,AaaServer.profile.READ",
        state,
      });
      return { url: `${reg.accountsBase}/oauth/v2/auth?${qs.toString()}`, callbackUrl };
    }

    const qs = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: callbackUrl,
      response_type: "code",
      scope: "openid email profile mail-w",
      state,
    });
    return { url: `https://api.login.yahoo.com/oauth2/request_auth?${qs.toString()}`, callbackUrl };
  }

  /**
   * Handle browser redirect callback from Google / Microsoft / Zoho / Yahoo.
   * NEVER marks Microsoft accounts CONNECTED unless both /v1.0/me AND /v1.0/me/mailFolders/inbox succeed.
   */
  static async handleOAuthCallback(providerParam: string, query: any): Promise<string> {
    const provider = String(providerParam || "").toLowerCase() as MailOAuthProvider;
    const rawState = String(query?.state || "");
    const errorParam = String(query?.error_description || query?.error || "").trim();

    let returnOrigin = getRootUrl().replace(/\/+$/, "");
    let returnPath = "/email";
    let oauthFlow: "tab" | "redirect" = "redirect";

    const buildReturnUrl = (qsParams: Record<string, string>) => {
      const qs = new URLSearchParams(qsParams);
      if (oauthFlow === "tab") {
        qs.set("mailOAuthFlow", "tab");
      }
      return `${returnOrigin}${returnPath}?${qs.toString()}`;
    };

    try {
      const decoded: any = jwt.verify(rawState, getJwtSecret());
      if (!decoded || decoded.kind !== "mail_oauth" || decoded.provider !== provider) {
        throw new Error("Invalid OAuth state");
      }
      returnOrigin = sanitizeReturnOrigin(decoded.returnOrigin);
      returnPath = decoded.returnPath && String(decoded.returnPath).startsWith("/") ? String(decoded.returnPath) : "/email";
      oauthFlow = decoded.oauthFlow === "tab" ? "tab" : "redirect";

      if (errorParam) {
        return buildReturnUrl({ mailOAuthError: redactSensitiveText(errorParam) });
      }

      const code = String(query?.code || "").trim();
      if (!code) {
        return buildReturnUrl({ mailOAuthError: "Missing authorization code" });
      }

      const creds = await getPlatformOAuthCredentials(provider);
      if (!creds.configured) {
        return buildReturnUrl({ mailOAuthError: "Platform OAuth app is not configured" });
      }

      const redirectUri = String(decoded.redirectUri || `${returnOrigin}/api/oauth/mail/${provider}/callback`);
      let zohoRegion: ZohoMailRegion =
        decoded.zohoRegion && ZOHO_REGION_ENDPOINTS[decoded.zohoRegion as ZohoMailRegion]
          ? (decoded.zohoRegion as ZohoMailRegion)
          : creds.zohoRegion;
      const msAuthority =
        provider === "microsoft"
          ? String(decoded.authority || creds.microsoftMailTenantId || "common").trim() || "common"
          : undefined;

      // 1. Exchange authorization code for tokens
      let tokenJson: any = {};
      if (provider === "google") {
        const res = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: creds.clientId,
            client_secret: creds.clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        tokenJson = await res.json();
        if (!res.ok || !tokenJson.access_token) {
          throw new Error(tokenJson.error_description || tokenJson.error || "Google token exchange failed");
        }
      } else if (provider === "microsoft") {
        const res = await fetch(`https://login.microsoftonline.com/${encodeURIComponent(msAuthority!)}/oauth2/v2.0/token`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: creds.clientId,
            client_secret: creds.clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        tokenJson = await res.json();
        if (!res.ok || !tokenJson.access_token) {
          const errCode = Array.isArray(tokenJson?.error_codes) && tokenJson.error_codes[0] ? ` (AADSTS${tokenJson.error_codes[0]})` : "";
          throw new Error(
            redactSensitiveText(tokenJson.error_description || tokenJson.error || "Microsoft token exchange failed") + errCode
          );
        }
      } else if (provider === "zoho") {
        const reg = ZOHO_REGION_ENDPOINTS[zohoRegion];
        const res = await fetch(`${reg.accountsBase}/oauth/v2/token`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: creds.clientId,
            client_secret: creds.clientSecret,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        tokenJson = await res.json();
        if (!res.ok || !tokenJson.access_token) {
          throw new Error(tokenJson.error || "Zoho token exchange failed");
        }
      } else if (provider === "yahoo") {
        const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
        const res = await fetch("https://api.login.yahoo.com/oauth2/get_token", {
          method: "POST",
          headers: {
            Authorization: `Basic ${basic}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            code,
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        tokenJson = await res.json();
        if (!res.ok || !tokenJson.access_token) {
          throw new Error(tokenJson.error_description || tokenJson.error || "Yahoo token exchange failed");
        }
      }

      const tenantRecord = await rawPrisma.tenant.findUnique({
        where: { id: decoded.tenantId },
        select: { id: true },
      });
      if (!tenantRecord) {
        throw new Error("Workspace tenant not found for OAuth mailbox linking.");
      }

      const expiresInSec = Number(tokenJson.expires_in || 3600);
      const expiresAt = Date.now() + expiresInSec * 1000;
      const grantedScope = tokenJson.scope ? String(tokenJson.scope) : undefined;

      let email = "";
      let displayName = "";
      let zohoAccountId: string | undefined;
      let subjectId: string | undefined;
      let verifiedMailboxEmail: string | undefined;
      let verifiedStatus: MailAccountStatus = "CONNECTED";
      let verifiedStatusMessage = `Connected via ${provider.toUpperCase()} OAuth 2.0`;

      if (provider === "microsoft") {
        let secretPayload: OAuthMailSecretPayload = {
          v: 1,
          provider: "microsoft",
          authority: msAuthority,
          scope: grantedScope,
          accessToken: String(tokenJson.access_token),
          refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : undefined,
          expiresAt,
        };

        const verification = await MicrosoftGraphMailAdapter.verifyConnection({
          payload: secretPayload,
          getCredentials: () => getPlatformOAuthCredentials("microsoft"),
          requireSendPermission: false,
        });
        secretPayload = verification.payload;

        if (!verification.success || !verification.identity) {
          // NEVER mark an account CONNECTED if Graph mailbox connectivity fails (e.g. #EXT# shadow or missing permissions)
          const errDetail = verification.error || verification.message;
          const reconnectId = decoded.reconnectAccountId ? String(decoded.reconnectAccountId) : null;
          if (reconnectId) {
            await (rawPrisma as any).userEmailAccount
              ?.updateMany?.({
                where: { id: reconnectId, userId: decoded.userId, tenantId: tenantRecord.id },
                data: {
                  status: verification.status,
                  statusMessage: errDetail.slice(0, 1000),
                  lastErrorCode: verification.errorCode || "GRAPH_VERIFY_FAILED",
                  lastErrorDetail: errDetail,
                  lastErrorRequestId: verification.diagnostic?.requestId || verification.diagnostic?.clientRequestId || null,
                  lastErrorAt: new Date(),
                },
              })
              .catch(() => {});
          }
          return buildReturnUrl({ mailOAuthError: errDetail });
        }

        email = verification.identity.email;
        displayName = verification.identity.displayName;
        subjectId = verification.identity.id || undefined;
        verifiedMailboxEmail = verification.identity.email;
        verifiedStatus = "CONNECTED";
        verifiedStatusMessage = verification.message;

        secretPayload.subjectId = subjectId;
        secretPayload.verifiedEmail = verifiedMailboxEmail;

        const encrypted = encryptEmailSecret(encodeOAuthMailSecret(secretPayload));
        const endpoints = endpointMetadataForProvider("microsoft", zohoRegion);
        const tenantConn = TenantConnectionManager.getInstance();
        const resolvedTenant = await tenantConn
          .getClientForTenant(tenantRecord.id)
          .catch(() => ({
            client: rawPrisma,
            strategy: "SHARED_SCHEMA" as TenancyStrategy,
            status: "ACTIVE" as WorkspaceStatus,
          }));

        let savedAccount: any = null;
        await runWithTenantContext(
          {
            tenantId: tenantRecord.id,
            userId: decoded.userId,
            roles: [],
            status: resolvedTenant.status,
            tenancyStrategy: resolvedTenant.strategy,
            db: (resolvedTenant.client as any)?.__isDynamicProxyFacade
              ? rawPrisma
              : resolvedTenant.client || rawPrisma,
          },
          async () => {
            let existing: any = null;
            if (decoded.reconnectAccountId) {
              existing = await prisma.userEmailAccount.findFirst({
                where: { id: String(decoded.reconnectAccountId), userId: decoded.userId, tenantId: decoded.tenantId },
              });
            }
            if (!existing) {
              existing = await prisma.userEmailAccount.findFirst({
                where: { userId: decoded.userId, tenantId: decoded.tenantId, email },
              });
            }
            const existingCount = await prisma.userEmailAccount.count({
              where: { userId: decoded.userId, tenantId: decoded.tenantId },
            });

            const accountData = {
              email,
              displayName: displayName || email,
              fromName: displayName || email,
              username: email,
              authMode: authModeForProvider("microsoft"),
              provider: "microsoft",
              authority: msAuthority,
              grantedScopes: secretPayload.scope || grantedScope || null,
              externalSubjectId: subjectId || null,
              verifiedMailboxEmail,
              tokenExpiresAt: new Date(secretPayload.expiresAt),
              incomingProtocol: endpoints.inProtocol,
              incomingHost: endpoints.inHost,
              incomingPort: endpoints.inPort,
              incomingSecurity: endpoints.inSec,
              incomingPassCipher: encrypted.ciphertext,
              incomingPassIv: encrypted.iv,
              incomingPassAuthTag: encrypted.authTag,
              smtpHost: endpoints.smtpHost,
              smtpPort: endpoints.smtpPort,
              smtpSecurity: endpoints.smtpSec,
              smtpUser: email,
              smtpPassCipher: encrypted.ciphertext,
              smtpPassIv: encrypted.iv,
              smtpPassAuthTag: encrypted.authTag,
              status: verifiedStatus,
              statusMessage: verifiedStatusMessage,
              lastTestedAt: new Date(),
              lastErrorCode: null,
              lastErrorDetail: null,
              lastErrorRequestId: null,
              lastErrorAt: null,
            };

            if (existing) {
              savedAccount = await prisma.userEmailAccount.update({
                where: { id: existing.id },
                data: accountData,
              });
              // Clear old folder delta links if the identity switched (e.g. from legacy #EXT# to real Outlook)
              if (existing.email !== email) {
                await (rawPrisma as any)?.userEmailFolder
                  ?.deleteMany?.({ where: { accountId: existing.id } })
                  .catch(() => {});
                await (rawPrisma as any)?.userEmailMessage
                  ?.deleteMany?.({ where: { accountId: existing.id } })
                  .catch(() => {});
              }
            } else {
              savedAccount = await prisma.userEmailAccount.create({
                data: {
                  userId: decoded.userId,
                  tenantId: decoded.tenantId,
                  ...accountData,
                  isDefault: existingCount === 0,
                },
              });
            }
          }
        );

        // Kick off initial bounded INBOX sync + fetch Microsoft Graph profile avatar non-fatally
        if (savedAccount?.id) {
          const [_, msAvatarUrl] = await Promise.all([
            MicrosoftGraphMailAdapter.syncAndListMessages({
              acc: savedAccount,
              payload: secretPayload,
              getCredentials: () => getPlatformOAuthCredentials("microsoft"),
              folder: "INBOX",
              limit: 25,
              maxSyncPages: 1,
            }).catch(() => null),
            MicrosoftGraphMailAdapter.fetchProfilePhotoDataUrl({
              acc: savedAccount,
              payload: secretPayload,
              getCredentials: () => getPlatformOAuthCredentials("microsoft"),
            }).catch(() => null),
          ]);
          if (msAvatarUrl) {
            await rawPrisma.userEmailAccount
              .update({
                where: { id: savedAccount.id },
                data: { avatarUrl: msAvatarUrl },
              })
              .catch(() => {});
          }
        }

        return buildReturnUrl({ mailConnected: provider, email });
      }

      // Google / Zoho / Yahoo profile resolution
      let avatarUrl: string | undefined = undefined;
      if (provider === "google") {
        const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        const info: any = await infoRes.json();
        email = String(info.email || "").trim().toLowerCase();
        displayName = String(info.name || email).trim();
        subjectId = info.id ? String(info.id) : undefined;
        avatarUrl = info.picture ? String(info.picture) : undefined;
      } else if (provider === "zoho") {
        const zohoCtx = await MailOAuthService.discoverZohoAccountContext({
          accessToken: String(tokenJson.access_token),
          preferredRegion: zohoRegion,
          apiDomain: tokenJson.api_domain,
        });
        zohoRegion = zohoCtx.zohoRegion;
        zohoAccountId = zohoCtx.accountId || undefined;
        subjectId = zohoCtx.zuid || undefined;
        email = zohoCtx.email;
        displayName = zohoCtx.displayName;

        if (!email) {
          const userInfoRes = await fetch(`${zohoCtx.reg.accountsBase}/oauth/user/info`, {
            headers: { Authorization: `Zoho-oauthtoken ${tokenJson.access_token}` },
          });
          const uInfo: any = await userInfoRes.json().catch(() => ({}));
          email = String(uInfo.Email || uInfo.email || "").trim().toLowerCase();
          displayName = String(uInfo.Display_Name || uInfo.First_Name || email).trim();
        }
        if (!zohoAccountId) {
          throw new Error(
            `Zoho Mail account ID not found${email ? ` for ${email}` : ""}. Ensure Zoho Mail mailbox provisioning is active and grant ZohoMail.accounts.READ scope.`
          );
        }
      } else if (provider === "yahoo") {
        const infoRes = await fetch("https://api.login.yahoo.com/openid/v1/userinfo", {
          headers: { Authorization: `Bearer ${tokenJson.access_token}` },
        });
        const info: any = await infoRes.json();
        email = String(info.email || "").trim().toLowerCase();
        displayName = String(info.name || email).trim();
        subjectId = info.sub ? String(info.sub) : undefined;
        avatarUrl = info.picture ? String(info.picture) : undefined;
      }

      if (!email || !email.includes("@")) {
        throw new Error("Could not resolve mailbox email address from OAuth profile.");
      }

      const secretPayload: OAuthMailSecretPayload = {
        v: 1,
        provider,
        zohoRegion: provider === "zoho" ? zohoRegion : undefined,
        zohoAccountId,
        scope: grantedScope,
        subjectId,
        verifiedEmail: email,
        accessToken: String(tokenJson.access_token),
        refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : undefined,
        expiresAt,
      };
      const encrypted = encryptEmailSecret(encodeOAuthMailSecret(secretPayload));
      const endpoints = endpointMetadataForProvider(provider, zohoRegion);

      const tenantConn = TenantConnectionManager.getInstance();
      const resolvedTenant = await tenantConn
        .getClientForTenant(tenantRecord.id)
        .catch(() => ({
          client: rawPrisma,
          strategy: "SHARED_SCHEMA" as TenancyStrategy,
          status: "ACTIVE" as WorkspaceStatus,
        }));

      await runWithTenantContext(
        {
          tenantId: tenantRecord.id,
          userId: decoded.userId,
          roles: [],
          status: resolvedTenant.status,
          tenancyStrategy: resolvedTenant.strategy,
          db: (resolvedTenant.client as any)?.__isDynamicProxyFacade
            ? rawPrisma
            : resolvedTenant.client || rawPrisma,
        },
        async () => {
          const existing = await prisma.userEmailAccount.findFirst({
            where: { userId: decoded.userId, tenantId: decoded.tenantId, email },
          });

          const existingCount = await prisma.userEmailAccount.count({
            where: { userId: decoded.userId, tenantId: decoded.tenantId },
          });

          const baseData = {
            displayName: displayName || email,
            fromName: displayName || email,
            username: email,
            authMode: authModeForProvider(provider),
            provider,
            grantedScopes: grantedScope || null,
            externalSubjectId: subjectId || null,
            verifiedMailboxEmail: email,
            ...(avatarUrl ? { avatarUrl } : {}),
            tokenExpiresAt: new Date(expiresAt),
            incomingProtocol: endpoints.inProtocol,
            incomingHost: endpoints.inHost,
            incomingPort: endpoints.inPort,
            incomingSecurity: endpoints.inSec,
            incomingPassCipher: encrypted.ciphertext,
            incomingPassIv: encrypted.iv,
            incomingPassAuthTag: encrypted.authTag,
            smtpHost: endpoints.smtpHost,
            smtpPort: endpoints.smtpPort,
            smtpSecurity: endpoints.smtpSec,
            smtpUser: email,
            smtpPassCipher: encrypted.ciphertext,
            smtpPassIv: encrypted.iv,
            smtpPassAuthTag: encrypted.authTag,
            status: "CONNECTED",
            statusMessage: `Connected via ${provider.toUpperCase()} OAuth 2.0`,
            lastTestedAt: new Date(),
            lastErrorCode: null,
            lastErrorDetail: null,
            lastErrorRequestId: null,
            lastErrorAt: null,
          };

          if (existing) {
            await prisma.userEmailAccount.update({
              where: { id: existing.id },
              data: baseData,
            });
          } else {
            await prisma.userEmailAccount.create({
              data: {
                userId: decoded.userId,
                tenantId: decoded.tenantId,
                email,
                ...baseData,
                isDefault: existingCount === 0,
              },
            });
          }
        }
      );

      return buildReturnUrl({ mailConnected: provider, email });
    } catch (err: any) {
      console.error(
        `[MailOAuthService] handleOAuthCallback(${provider}) failed:`,
        redactSensitiveText(err?.stack || err?.message || String(err))
      );
      return buildReturnUrl({ mailOAuthError: redactSensitiveText(err?.message || "Mail OAuth connection failed") });
    }
  }

  /**
   * Best-effort upstream OAuth token revocation when disconnecting a mailbox.
   */
  static async revokeAccountToken(acc: any): Promise<{
    attempted: boolean;
    revoked: boolean;
    provider?: MailOAuthProvider;
  }> {
    try {
      if (!acc?.incomingPassCipher || !acc?.incomingPassIv || !acc?.incomingPassAuthTag) {
        return { attempted: false, revoked: false };
      }
      const plain = decryptEmailSecret({
        ciphertext: acc.incomingPassCipher,
        iv: acc.incomingPassIv,
        authTag: acc.incomingPassAuthTag,
      });
      const oauth = parseOAuthMailSecret(plain);
      if (!oauth) {
        return { attempted: false, revoked: false };
      }

      const tokenToRevoke = oauth.refreshToken || oauth.accessToken;
      if (!tokenToRevoke) {
        return { attempted: false, revoked: false, provider: oauth.provider };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        if (oauth.provider === "google") {
          const res = await fetch("https://oauth2.googleapis.com/revoke", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ token: tokenToRevoke }),
            signal: controller.signal,
          });
          return { attempted: true, revoked: res.ok, provider: oauth.provider };
        }
        if (oauth.provider === "zoho") {
          const reg = ZOHO_REGION_ENDPOINTS[oauth.zohoRegion || "in"];
          const res = await fetch(`${reg.accountsBase}/oauth/v2/token/revoke`, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ token: tokenToRevoke }),
            signal: controller.signal,
          });
          return { attempted: true, revoked: res.ok, provider: oauth.provider };
        }
      } finally {
        clearTimeout(timeout);
      }

      return { attempted: false, revoked: true, provider: oauth.provider };
    } catch {
      return { attempted: false, revoked: false };
    }
  }

  /**
   * Ensure stored OAuth accessToken is valid; delegates Microsoft to MicrosoftGraphMailAdapter
   * (with concurrency lock, rotation persistence, and failure detection).
   */
  static async resolveValidOAuthToken(
    accountOrId: string | any,
    rawSecret: string
  ): Promise<OAuthMailSecretPayload | null> {
    const parsed = parseOAuthMailSecret(rawSecret);
    if (!parsed) return null;

    const acc = typeof accountOrId === "string" ? { id: accountOrId } : accountOrId || { id: "" };
    const accountId = String(acc.id || "");

    if (parsed.provider === "microsoft") {
      const outcome = await MicrosoftGraphMailAdapter.ensureValidToken(
        acc,
        parsed,
        () => getPlatformOAuthCredentials("microsoft")
      );
      if (outcome.ok && outcome.payload) {
        return outcome.payload;
      }
      // Throw structured auth failure instead of returning an expired accessToken!
      const err: any = new Error(outcome.message || "Microsoft OAuth authentication expired or revoked.");
      err.code = outcome.classification === "REAUTH_REQUIRED" ? "MAIL_REAUTH_REQUIRED" : "MAIL_AUTH_EXPIRED";
      err.accountStatus = outcome.classification || "REAUTH_REQUIRED";
      err.errorCode = outcome.errorCode;
      err.upstreamStatus = 401;
      err.requiresReauth = outcome.classification === "REAUTH_REQUIRED";
      err.authExpired = outcome.classification === "AUTH_EXPIRED";
      throw err;
    }

    if (parsed.expiresAt && parsed.expiresAt - 60_000 > Date.now()) {
      return parsed;
    }

    if (!parsed.refreshToken) {
      return parsed;
    }

    const creds = await getPlatformOAuthCredentials(parsed.provider);
    if (!creds.configured) return parsed;

    let tokenJson: any = null;
    if (parsed.provider === "google") {
      const res = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          refresh_token: parsed.refreshToken,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          grant_type: "refresh_token",
        }),
      });
      if (res.ok) tokenJson = await res.json();
    } else if (parsed.provider === "zoho") {
      const reg = ZOHO_REGION_ENDPOINTS[parsed.zohoRegion || creds.zohoRegion];
      const res = await fetch(`${reg.accountsBase}/oauth/v2/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          refresh_token: parsed.refreshToken,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          grant_type: "refresh_token",
        }),
      });
      if (res.ok) tokenJson = await res.json();
    } else if (parsed.provider === "yahoo") {
      const basic = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64");
      const res = await fetch("https://api.login.yahoo.com/oauth2/get_token", {
        method: "POST",
        headers: {
          Authorization: `Basic ${basic}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          refresh_token: parsed.refreshToken,
          grant_type: "refresh_token",
        }),
      });
      if (res.ok) tokenJson = await res.json();
    }

    if (tokenJson?.access_token) {
      const expiresAt = Date.now() + Number(tokenJson.expires_in || 3600) * 1000;
      const updated: OAuthMailSecretPayload = {
        ...parsed,
        accessToken: String(tokenJson.access_token),
        refreshToken: tokenJson.refresh_token ? String(tokenJson.refresh_token) : parsed.refreshToken,
        expiresAt,
      };
      const enc = encryptEmailSecret(encodeOAuthMailSecret(updated));
      if (accountId && typeof (rawPrisma as any)?.userEmailAccount?.update === "function") {
        await (rawPrisma as any).userEmailAccount
          .update({
            where: { id: accountId },
            data: {
              incomingPassCipher: enc.ciphertext,
              incomingPassIv: enc.iv,
              incomingPassAuthTag: enc.authTag,
              smtpPassCipher: enc.ciphertext,
              smtpPassIv: enc.iv,
              smtpPassAuthTag: enc.authTag,
              tokenExpiresAt: new Date(expiresAt),
            },
          })
          .catch(() => {});
      }
      return updated;
    }

    const authErr: any = new Error(`${parsed.provider.toUpperCase()} OAuth token expired or revoked. Please reconnect.`);
    authErr.code = "MAIL_REAUTH_REQUIRED";
    authErr.accountStatus = "REAUTH_REQUIRED";
    authErr.upstreamStatus = 401;
    authErr.requiresReauth = true;
    throw authErr;
  }

  static async testIncomingOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload
  ): Promise<{
    success: boolean;
    status?: MailAccountStatus;
    message: string;
    error?: string;
    errorCode?: string;
    upstreamStatus?: number;
    diagnostic?: MicrosoftGraphDiagnosticError;
  }> {
    if (oauth.provider === "microsoft") {
      const res = await MicrosoftGraphMailAdapter.verifyConnection({
        acc,
        payload: oauth,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
        expectedSubjectId: acc.externalSubjectId,
        expectedEmail: acc.verifiedMailboxEmail || acc.email,
      });
      return {
        success: res.success,
        status: res.status,
        message: res.message,
        error: res.error,
        errorCode: res.errorCode,
        upstreamStatus: res.diagnostic?.status,
        diagnostic: res.diagnostic,
      };
    }

    if (oauth.provider === "zoho") {
      const ctx = await this.resolveZohoAccountContext(acc, oauth);
      if (!ctx.accountId) {
        return {
          success: false,
          status: ctx.upstreamStatus === 401 ? "AUTH_EXPIRED" : "SYNC_FAILED",
          message: "Zoho Mail API verification failed",
          error: ctx.error || "Zoho Mail account ID not found",
          upstreamStatus: ctx.upstreamStatus,
        };
      }
      return { success: true, status: "CONNECTED", message: `Verified Zoho Mail inbox (${acc.email}) via Zoho OAuth.` };
    }

    // Google / Yahoo IMAP XOAUTH2
    return new Promise((resolve) => {
      const isTls = acc.incomingSecurity === "SSL/TLS" || Number(acc.incomingPort) === 993;
      let buffer = "";
      let resolved = false;
      const finish = (r: { success: boolean; status?: MailAccountStatus; message: string; error?: string }) => {
        if (resolved) return;
        resolved = true;
        try {
          socket.destroy();
        } catch {}
        resolve(r);
      };
      const inHost = String(acc.incomingHost || "").trim();
      const opts = {
        host: inHost,
        port: Number(acc.incomingPort) || 993,
        timeout: 8000,
        rejectUnauthorized: true,
        ...(inHost && net.isIP(inHost) === 0 ? { servername: inHost } : {}),
      };
      const socket = isTls ? tls.connect(opts) : net.connect(opts);
      let xoauthPromptSent = false;
      let xoauthChallengeAck = false;
      socket.on("timeout", () => finish({ success: false, status: "SYNC_FAILED", message: "IMAP XOAUTH2 timeout", error: "ETIMEDOUT" }));
      socket.on("error", (err: any) => finish({ success: false, status: "SYNC_FAILED", message: "IMAP XOAUTH2 error", error: err?.message }));
      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        if (buffer.includes("* OK") && !xoauthPromptSent) {
          xoauthPromptSent = true;
          const xoauth2 = buildXOAuth2Token(acc.email, oauth.accessToken);
          socket.write(`a001 AUTHENTICATE XOAUTH2 ${xoauth2}\r\n`);
        } else if (buffer.includes("a001 OK")) {
          finish({ success: true, status: "CONNECTED", message: `Verified ${oauth.provider.toUpperCase()} IMAP XOAUTH2 (${acc.email}).` });
        } else if (buffer.includes("a001 NO") || buffer.includes("a001 BAD")) {
          finish({ success: false, status: "REAUTH_REQUIRED", message: "IMAP XOAUTH2 authentication rejected", error: "OAuth token rejected" });
        } else if (!xoauthChallengeAck && /(?:^|\r?\n)\+ [^\r\n]*\r?\n/.test(buffer)) {
          xoauthChallengeAck = true;
          socket.write("\r\n");
        }
      });
    });
  }

  static async testOutgoingOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload
  ): Promise<{
    success: boolean;
    status?: MailAccountStatus;
    message: string;
    error?: string;
    errorCode?: string;
    upstreamStatus?: number;
    diagnostic?: MicrosoftGraphDiagnosticError;
  }> {
    if (oauth.provider === "microsoft") {
      const res = await MicrosoftGraphMailAdapter.verifyConnection({
        acc,
        payload: oauth,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
        requireSendPermission: true,
        expectedSubjectId: acc.externalSubjectId,
        expectedEmail: acc.verifiedMailboxEmail || acc.email,
      });
      return {
        success: res.success,
        status: res.status,
        message: res.message,
        error: res.error,
        errorCode: res.errorCode,
        upstreamStatus: res.diagnostic?.status,
        diagnostic: res.diagnostic,
      };
    }

    if (oauth.provider === "zoho") {
      return this.testIncomingOAuth(acc, oauth);
    }

    try {
      const isSsl = acc.smtpSecurity === "SSL/TLS" || Number(acc.smtpPort) === 465;
      const smtpHostTrimmed = String(acc.smtpHost || "").trim();
      const transporter = nodemailer.createTransport({
        host: acc.smtpHost,
        port: Number(acc.smtpPort) || 465,
        secure: isSsl,
        auth: {
          type: "OAuth2",
          user: acc.email,
          accessToken: oauth.accessToken,
        },
        tls: {
          rejectUnauthorized: true,
          ...(smtpHostTrimmed && net.isIP(smtpHostTrimmed) === 0 ? { servername: smtpHostTrimmed } : {}),
        },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
      });
      await transporter.verify();
      return { success: true, status: "CONNECTED", message: `Verified ${oauth.provider.toUpperCase()} SMTP OAuth2 (${acc.email}).` };
    } catch (err: any) {
      return { success: false, status: "SYNC_FAILED", message: "SMTP OAuth2 verification failed", error: err?.message || "SMTP error" };
    }
  }

  static async listFoldersOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload,
    options: { forceSync?: boolean } = {}
  ): Promise<{
    success: boolean;
    folders: SyncFolderInfo[];
    error?: string;
    upstreamStatus?: number;
    graphError?: MicrosoftGraphDiagnosticError;
    requiresReauth?: boolean;
    authExpired?: boolean;
  }> {
    if (oauth.provider === "microsoft") {
      if (!options.forceSync && typeof (rawPrisma as any)?.userEmailFolder?.findMany === "function" && acc?.id) {
        const cached = await (rawPrisma as any).userEmailFolder.findMany({
          where: { accountId: acc.id, tenantId: acc.tenantId, userId: acc.userId },
          orderBy: [{ displayName: "asc" }],
        });
        if (cached.length > 0) {
          return { success: true, folders: cached };
        }
      }
      const res = await MicrosoftGraphMailAdapter.syncFolders({
        acc,
        payload: oauth,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      });
      return {
        success: res.ok,
        folders: res.folders,
        error: res.diagnostic?.message,
        upstreamStatus: res.diagnostic?.status,
        graphError: res.diagnostic,
        requiresReauth: res.diagnostic?.requiresReauth,
        authExpired: res.diagnostic?.authExpired,
      };
    }

    return {
      success: true,
      folders: [
        { id: "INBOX", remoteFolderId: "INBOX", wellKnownName: "inbox", folderKey: "INBOX", displayName: "Inbox", unreadCount: 0, totalCount: 0 },
        { id: "Sent", remoteFolderId: "Sent", wellKnownName: "sentitems", folderKey: "Sent", displayName: "Sent", unreadCount: 0, totalCount: 0 },
        { id: "Trash", remoteFolderId: "Trash", wellKnownName: "deleteditems", folderKey: "Trash", displayName: "Trash", unreadCount: 0, totalCount: 0 },
        { id: "Spam", remoteFolderId: "Spam", wellKnownName: "junkemail", folderKey: "Spam", displayName: "Spam / Junk", unreadCount: 0, totalCount: 0 },
      ],
    };
  }

  static async fetchMessagesOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload,
    options: {
      folder?: string;
      page?: number;
      limit?: number;
      search?: string;
      filter?: string;
      syncMode?: "incremental" | "older";
      fullResync?: boolean;
    } = {}
  ): Promise<
    SyncMailboxResult & {
      protocolNote?: string;
    }
  > {
    const folder = options.folder || "INBOX";
    const page = Math.max(1, Number(options.page || 1));
    const limit = Math.min(50, Math.max(1, Number(options.limit || 25)));
    const search = String(options.search || "").trim();
    const filter = String(options.filter || "all").toLowerCase();

    if (oauth.provider === "microsoft") {
      return MicrosoftGraphMailAdapter.syncAndListMessages({
        acc,
        payload: oauth,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
        folder,
        page,
        limit,
        search,
        filter,
        syncMode: options.syncMode,
        fullResync: options.fullResync,
      });
    }

    if (oauth.provider === "zoho") {
      const ctx = await this.resolveZohoAccountContext(acc, oauth);
      const reg = ctx.reg;
      const accountId = ctx.accountId;
      if (!accountId) {
        return {
          success: false,
          accountStatus: ctx.upstreamStatus === 401 ? "AUTH_EXPIRED" : "SYNC_FAILED",
          total: 0,
          messages: [],
          error: ctx.error || "Zoho Mail account ID not found",
          upstreamStatus: ctx.upstreamStatus,
          requiresReauth: ctx.upstreamStatus === 401,
        };
      }

      const foldersRes = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/folders`, {
        headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
      });
      const foldersJson: any = await foldersRes.json();
      const folderObj = (Array.isArray(foldersJson?.data) ? foldersJson.data : []).find((f: any) =>
        matchZohoFolderType(f, folder)
      );
      const startOffset = (page - 1) * limit + 1;
      const folderParam = folderObj?.folderId ? `&folderId=${encodeURIComponent(folderObj.folderId)}` : "";
      const searchParam = search ? `&searchKey=${encodeURIComponent(search)}` : "";
      const filterParam = filter === "unread" ? "&status=unread" : filter === "starred" ? "&flagid=important" : "";

      const listRes = await fetch(
        `${reg.mailApiBase}/api/accounts/${accountId}/messages/view?start=${startOffset}&limit=${limit}${folderParam}${searchParam}${filterParam}`,
        { headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` } }
      );
      if (!listRes.ok) {
        return {
          success: false,
          accountStatus: listRes.status === 401 ? "AUTH_EXPIRED" : "SYNC_FAILED",
          total: 0,
          messages: [],
          error: `Zoho Mail API error (${listRes.status})`,
          upstreamStatus: listRes.status,
          requiresReauth: listRes.status === 401,
          authExpired: listRes.status === 401,
        };
      }
      const listJson: any = await listRes.json();
      const rows = Array.isArray(listJson?.data) ? listJson.data : [];
      const folderTotal = Number(folderObj?.mailCount || folderObj?.messageCount || 0);
      const effectiveTotal = Math.max(folderTotal, startOffset - 1 + rows.length);

      const messages: MailboxMessageSummary[] = rows.map((m: any) => ({
        uid: `${m.folderId || folderObj?.folderId || "0"}:${m.messageId}`,
        subject: m.subject || "(No Subject)",
        from: m.fromAddress || m.sender || "Unknown Sender",
        to: m.toAddress || acc.email,
        date: m.receivedTime ? new Date(Number(m.receivedTime)).toISOString() : new Date().toISOString(),
        unread: m.status === "0" || m.status === 0,
        isRead: !(m.status === "0" || m.status === 0),
        starred: m.flagid && m.flagid !== "0",
        isStarred: Boolean(m.flagid && m.flagid !== "0"),
        hasAttachments: m.hasAttachment === "1" || m.hasAttachment === true,
        snippet: m.summary || "",
      }));

      if (acc?.id && acc?.tenantId && acc?.userId) {
        await MailCacheService.upsertFolderMessages({
          acc,
          folderKey: normalizeCanonicalFolderKey(folder),
          remoteTotal: effectiveTotal,
          items: messages.map((m) => ({ ...m, to: m.to || acc.email, unread: m.unread })),
        });
      }

      const totalPages = Math.max(1, Math.ceil(effectiveTotal / limit));
      return {
        success: true,
        accountStatus: "CONNECTED",
        total: effectiveTotal,
        page,
        limit,
        totalPages,
        hasMore: page < totalPages,
        hasOlderRemote: page < totalPages,
        messages,
      };
    }

    // Google / Yahoo IMAP XOAUTH2 (shared UserMailClientService with pagination, RFC2047 decoding & search)
    const live = await UserMailClientService.fetchMessages(
      {
        protocol: "IMAP",
        host: acc.incomingHost,
        port: Number(acc.incomingPort) || 993,
        security: (acc.incomingSecurity || "SSL/TLS") as any,
        user: acc.email,
        pass: "",
        oauthAccessToken: oauth.accessToken,
      },
      { folder, page, limit, search, oauthProvider: oauth.provider }
    );

    if (!live.success) {
      return {
        success: false,
        accountStatus: /auth/i.test(String(live.error || "")) ? "REAUTH_REQUIRED" : "SYNC_FAILED",
        total: 0,
        messages: [],
        error: live.error || "IMAP XOAUTH2 synchronization failed",
        requiresReauth: /auth/i.test(String(live.error || "")),
      };
    }

    if (acc?.id && acc?.tenantId && acc?.userId) {
      await MailCacheService.upsertFolderMessages({
        acc,
        folderKey: normalizeCanonicalFolderKey(folder),
        remoteTotal: live.total,
        items: live.messages.map((m) => ({ ...m, to: m.to || acc.email })),
      });
    }

    return {
      success: true,
      accountStatus: "CONNECTED",
      total: live.total,
      page: live.page,
      limit: live.limit,
      totalPages: live.totalPages,
      hasMore: live.hasMore,
      hasOlderRemote: live.hasMore,
      messages: live.messages,
    };
  }

  static async fetchMessageDetailOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload,
    uid: string,
    folder: string = "INBOX"
  ): Promise<{
    success: boolean;
    message?: MailboxMessageDetail;
    error?: string;
    upstreamStatus?: number;
    graphError?: MicrosoftGraphDiagnosticError;
    requiresReauth?: boolean;
    authExpired?: boolean;
  }> {
    if (oauth.provider === "microsoft") {
      return MicrosoftGraphMailAdapter.fetchMessageDetail({
        acc,
        payload: oauth,
        uid,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      });
    }

    if (oauth.provider === "zoho") {
      const ctx = await this.resolveZohoAccountContext(acc, oauth);
      const reg = ctx.reg;
      const accountId = ctx.accountId;
      const [folderId, messageId] = uid.includes(":") ? uid.split(":", 2) : ["0", uid];
      if (!accountId) return { success: false, error: ctx.error || "Zoho Mail account ID not found", upstreamStatus: ctx.upstreamStatus };
      const [contentRes, attRes] = await Promise.all([
        fetch(
          `${reg.mailApiBase}/api/accounts/${accountId}/folders/${encodeURIComponent(folderId)}/messages/${encodeURIComponent(messageId)}/content`,
          { headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` } }
        ),
        fetch(
          `${reg.mailApiBase}/api/accounts/${accountId}/folders/${encodeURIComponent(folderId)}/messages/${encodeURIComponent(messageId)}/attachmentinfo`,
          { headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` } }
        ).catch(() => null),
      ]);
      if (!contentRes.ok) return { success: false, error: `Zoho Mail API error (${contentRes.status})`, upstreamStatus: contentRes.status };
      const json: any = await contentRes.json();
      const content = json?.data?.content || "";
      const attJson: any = attRes && attRes.ok ? await attRes.json().catch(() => ({})) : {};
      const zohoAttRows = Array.isArray(attJson?.data?.attachments) ? attJson.data.attachments : [];
      const attachments: MailboxAttachmentMeta[] = zohoAttRows.map((a: any) => ({
        id: String(a.attachmentId),
        filename: String(a.attachmentName || "attachment"),
        contentType: String(a.attachmentType || "application/octet-stream"),
        size: Number(a.attachmentSize || 0),
        isInline: false,
      }));
      const text = content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

      if (acc?.id && acc?.tenantId && acc?.userId) {
        await MailCacheService.persistMessageDetail({
          accountId: acc.id,
          tenantId: acc.tenantId,
          userId: acc.userId,
          uid,
          text,
          html: content,
          attachments,
        });
      }

      return {
        success: true,
        message: {
          uid,
          subject: json?.data?.subject || "Zoho Message",
          from: json?.data?.fromAddress || "",
          to: json?.data?.toAddress || acc.email,
          cc: json?.data?.ccAddress || undefined,
          date: json?.data?.receivedTime ? new Date(Number(json.data.receivedTime)).toISOString() : new Date().toISOString(),
          unread: false,
          isRead: true,
          hasAttachments: attachments.length > 0,
          attachmentCount: attachments.length,
          text,
          html: content,
          attachments,
        },
      };
    }

    // Google / Yahoo IMAP XOAUTH2 parsed via `mailparser`
    const detail = await UserMailClientService.fetchMessageDetail(
      {
        protocol: "IMAP",
        host: acc.incomingHost,
        port: Number(acc.incomingPort) || 993,
        security: (acc.incomingSecurity || "SSL/TLS") as any,
        user: acc.email,
        pass: "",
        oauthAccessToken: oauth.accessToken,
      },
      uid,
      folder,
      oauth.provider
    );
    if (detail.success && detail.message && acc?.id && acc?.tenantId && acc?.userId) {
      await MailCacheService.persistMessageDetail({
        accountId: acc.id,
        tenantId: acc.tenantId,
        userId: acc.userId,
        uid,
        text: detail.message.text,
        html: detail.message.html,
        rawHeadersText: detail.message.rawHeadersText,
        internetMessageId: detail.message.internetMessageId,
        attachments: detail.message.attachments,
      });
    }
    return detail;
  }

  static async fetchAttachmentOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload,
    uid: string,
    attachmentId: string,
    folder: string = "INBOX"
  ): Promise<{
    success: boolean;
    attachment?: { id: string; filename: string; contentType: string; size: number; content: Buffer; isInline?: boolean };
    error?: string;
    upstreamStatus?: number;
  }> {
    if (oauth.provider === "microsoft") {
      return MicrosoftGraphMailAdapter.fetchAttachment({
        acc,
        payload: oauth,
        uid,
        attachmentId,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      });
    }

    if (oauth.provider === "zoho") {
      const ctx = await this.resolveZohoAccountContext(acc, oauth);
      const reg = ctx.reg;
      const accountId = ctx.accountId;
      const [folderId, messageId] = uid.includes(":") ? uid.split(":", 2) : ["0", uid];
      if (!accountId) return { success: false, error: ctx.error || "Zoho Mail account ID not found", upstreamStatus: ctx.upstreamStatus };
      const res = await fetch(
        `${reg.mailApiBase}/api/accounts/${accountId}/folders/${encodeURIComponent(folderId)}/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`,
        { headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` } }
      );
      if (!res.ok) return { success: false, error: `Zoho attachment download error (${res.status})`, upstreamStatus: res.status };
      const buf = Buffer.from(await res.arrayBuffer());
      const disp = res.headers.get("content-disposition") || "";
      const nameMatch = disp.match(/filename="?([^";]+)"?/i);
      return {
        success: true,
        attachment: {
          id: attachmentId,
          filename: nameMatch?.[1] || `attachment-${attachmentId}`,
          contentType: res.headers.get("content-type") || "application/octet-stream",
          size: buf.length,
          content: buf,
        },
      };
    }

    return UserMailClientService.fetchMessageAttachment(
      {
        protocol: "IMAP",
        host: acc.incomingHost,
        port: Number(acc.incomingPort) || 993,
        security: (acc.incomingSecurity || "SSL/TLS") as any,
        user: acc.email,
        pass: "",
        oauthAccessToken: oauth.accessToken,
      },
      uid,
      attachmentId,
      folder,
      oauth.provider
    );
  }

  static async mutateMessagesOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload,
    params: {
      uids: string[];
      folder: string;
      action: ExtendedMailAction;
      targetFolder?: string;
      label?: string;
      snoozedUntil?: string | null;
    }
  ): Promise<{ success: boolean; affected: number; error?: string; upstreamStatus?: number }> {
    if (oauth.provider === "microsoft") {
      return MicrosoftGraphMailAdapter.mutateMessages({
        acc,
        payload: oauth,
        uids: params.uids,
        action: params.action,
        targetFolder: params.targetFolder,
        label: params.label,
        snoozedUntil: params.snoozedUntil,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      });
    }

    if (oauth.provider === "zoho") {
      const cacheOnly =
        params.action === "mark_important" ||
        params.action === "unmark_important" ||
        params.action === "apply_label" ||
        params.action === "remove_label" ||
        params.action === "snooze";

      if (!cacheOnly) {
        const ctx = await this.resolveZohoAccountContext(acc, oauth);
        const reg = ctx.reg;
        const accountId = ctx.accountId;
        if (!accountId) return { success: false, affected: 0, error: ctx.error || "Zoho Mail account ID not found" };

        const modeMap: Record<string, string> = {
          mark_read: "markAsRead",
          mark_unread: "markAsUnread",
          star: "flag",
          unstar: "unflag",
          trash: "moveToTrash",
          report_spam: "spam",
          not_spam: "unspam",
          restore: "moveMessage",
          archive: "archive",
          move: "moveMessage",
        };

        const messageIds = params.uids.map((u) => (u.includes(":") ? u.split(":", 2)[1] : u)).filter(Boolean);
        const folderId = params.uids[0]?.includes(":") ? params.uids[0].split(":", 2)[0] : "0";

        if (params.action === "delete") {
          for (const msgId of messageIds) {
            const delRes = await fetch(
              `${reg.mailApiBase}/api/accounts/${accountId}/folders/${encodeURIComponent(folderId)}/messages/${encodeURIComponent(msgId)}`,
              {
                method: "DELETE",
                headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
              }
            );
            if (!delRes.ok) {
              return { success: false, affected: 0, error: `Zoho delete failed (${delRes.status})`, upstreamStatus: delRes.status };
            }
          }
        } else {
          const res = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/updatemessage`, {
            method: "PUT",
            headers: {
              Authorization: `Zoho-oauthtoken ${oauth.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              mode: modeMap[params.action] || "markAsRead",
              messageId: messageIds,
              ...(params.targetFolder ? { destfolderId: params.targetFolder } : {}),
            }),
          });
          if (!res.ok) {
            return { success: false, affected: 0, error: `Zoho message update error (${res.status})`, upstreamStatus: res.status };
          }
        }
      }

      if (acc?.id && acc?.tenantId && acc?.userId) {
        await MailCacheService.applyLocalMutation({
          accountId: acc.id,
          tenantId: acc.tenantId,
          userId: acc.userId,
          uids: params.uids,
          action: params.action,
          targetFolder: params.targetFolder,
          label: params.label,
          snoozedUntil: params.snoozedUntil,
        });
      }
      return { success: true, affected: params.uids.length };
    }

    const res = await UserMailClientService.mutateMessages(
      {
        protocol: "IMAP",
        host: acc.incomingHost,
        port: Number(acc.incomingPort) || 993,
        security: (acc.incomingSecurity || "SSL/TLS") as any,
        user: acc.email,
        pass: "",
        oauthAccessToken: oauth.accessToken,
      },
      { ...params, oauthProvider: oauth.provider }
    );
    if (res.success && acc?.id && acc?.tenantId && acc?.userId) {
      await MailCacheService.applyLocalMutation({
        accountId: acc.id,
        tenantId: acc.tenantId,
        userId: acc.userId,
        uids: params.uids,
        action: params.action,
        targetFolder: params.targetFolder,
        label: params.label,
        snoozedUntil: params.snoozedUntil,
      });
    }
    return res;
  }

  static async manageFolderOAuth(
    acc: any,
    oauth: OAuthMailSecretPayload,
    params: {
      action: "create" | "rename" | "delete";
      folderId?: string;
      displayName: string;
    }
  ): Promise<{ success: boolean; folder?: any; error?: string; upstreamStatus?: number }> {
    if (oauth.provider === "microsoft") {
      return MicrosoftGraphMailAdapter.manageFolder({
        acc,
        payload: oauth,
        op: params.action,
        remoteFolderId: params.folderId,
        displayName: params.displayName,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      });
    }
    if (oauth.provider === "zoho") {
      const ctx = await this.resolveZohoAccountContext(acc, oauth);
      const reg = ctx.reg;
      const accountId = ctx.accountId;
      if (!accountId) return { success: false, error: ctx.error || "Zoho Mail account ID not found", upstreamStatus: ctx.upstreamStatus };
      if (params.action === "create") {
        const res = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/folders`, {
          method: "POST",
          headers: {
            Authorization: `Zoho-oauthtoken ${oauth.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ folderName: params.displayName }),
        });
        const j: any = await res.json().catch(() => ({}));
        if (!res.ok) return { success: false, error: j?.status?.description || `Zoho folder create failed (${res.status})`, upstreamStatus: res.status };
        return { success: true, folder: j?.data };
      }
      if (params.action === "rename" && params.folderId) {
        const res = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/folders/${encodeURIComponent(params.folderId)}`, {
          method: "PUT",
          headers: {
            Authorization: `Zoho-oauthtoken ${oauth.accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ mode: "rename", folderName: params.displayName }),
        });
        if (!res.ok) return { success: false, error: `Zoho folder rename failed (${res.status})`, upstreamStatus: res.status };
        return { success: true };
      }
      if (params.action === "delete" && params.folderId) {
        const res = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/folders/${encodeURIComponent(params.folderId)}`, {
          method: "DELETE",
          headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
        });
        if (!res.ok) return { success: false, error: `Zoho folder delete failed (${res.status})`, upstreamStatus: res.status };
        return { success: true };
      }
      return { success: false, error: "Unsupported Zoho folder operation" };
    }

    return UserMailClientService.manageImapFolder(
      {
        protocol: "IMAP",
        host: acc.incomingHost,
        port: Number(acc.incomingPort) || 993,
        security: (acc.incomingSecurity || "SSL/TLS") as any,
        user: acc.email,
        pass: "",
        oauthAccessToken: oauth.accessToken,
      },
      {
        action: params.action,
        folderName: params.folderId || params.displayName,
        newName: params.action === "rename" ? params.displayName : undefined,
      }
    );
  }

  static async sendOAuthMail(
    acc: any,
    oauth: OAuthMailSecretPayload,
    emailData: {
      to: string | string[];
      cc?: string | string[];
      bcc?: string | string[];
      subject: string;
      body: string;
      html?: string;
      inReplyTo?: string;
      attachments?: OutboundEmailAttachment[];
    }
  ): Promise<{
    success: boolean;
    messageId?: string;
    accepted?: any;
    error?: string;
    upstreamStatus?: number;
    graphError?: MicrosoftGraphDiagnosticError;
    requiresReauth?: boolean;
    authExpired?: boolean;
  }> {
    const toList = Array.isArray(emailData.to) ? emailData.to : [emailData.to];

    if (oauth.provider === "microsoft") {
      return MicrosoftGraphMailAdapter.sendMail({
        acc,
        payload: oauth,
        emailData,
        getCredentials: () => getPlatformOAuthCredentials("microsoft"),
      });
    }

    if (oauth.provider === "zoho") {
      const ctx = await this.resolveZohoAccountContext(acc, oauth);
      const reg = ctx.reg;
      const accountId = ctx.accountId;
      if (!accountId) return { success: false, error: ctx.error || "Zoho Mail account ID not found", upstreamStatus: ctx.upstreamStatus };

      const uploadedAttachments: any[] = [];
      if (emailData.attachments && emailData.attachments.length > 0) {
        for (const att of emailData.attachments) {
          const form = new FormData();
          form.append("attach", new Blob([new Uint8Array(att.content)], { type: att.contentType || "application/octet-stream" }), att.filename);
          const upRes = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/messages/attachments?uploadType=multipart`, {
            method: "POST",
            headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
            body: form,
          });
          const upJson: any = await upRes.json().catch(() => ({}));
          if (!upRes.ok || !upJson?.data) {
            return { success: false, error: `Failed to upload attachment ${att.filename} to Zoho Mail` };
          }
          uploadedAttachments.push(upJson.data);
        }
      }

      const ccList = emailData.cc ? (Array.isArray(emailData.cc) ? emailData.cc.join(", ") : emailData.cc) : undefined;
      const bccList = emailData.bcc ? (Array.isArray(emailData.bcc) ? emailData.bcc.join(", ") : emailData.bcc) : undefined;

      const res = await fetch(`${reg.mailApiBase}/api/accounts/${accountId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Zoho-oauthtoken ${oauth.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fromAddress: acc.email,
          toAddress: toList.join(", "),
          ...(ccList ? { ccAddress: ccList } : {}),
          ...(bccList ? { bccAddress: bccList } : {}),
          subject: emailData.subject || "No Subject",
          content: emailData.html || buildCleanEmailHtml(emailData.body || ""),
          mailFormat: "html",
          ...(uploadedAttachments.length > 0 ? { attachments: uploadedAttachments } : {}),
        }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok || json?.status?.code >= 400) {
        return { success: false, error: json?.data?.moreInfo || json?.status?.description || `Zoho Mail send error (${res.status})`, upstreamStatus: res.status };
      }
      return { success: true, messageId: String(json?.data?.messageId || `zoho-${Date.now()}`), accepted: toList };
    }

    // Google / Yahoo SMTP OAuth2 via shared UserMailClientService (clean HTML, attachments, Cc/Bcc & EHLO alignment)
    return UserMailClientService.sendSmtp(
      {
        host: acc.smtpHost,
        port: Number(acc.smtpPort) || 465,
        security: (acc.smtpSecurity || "SSL/TLS") as any,
        user: acc.email,
        pass: "",
        oauthAccessToken: oauth.accessToken,
        fromName: acc.fromName || acc.displayName || acc.email,
        fromEmail: acc.email,
      },
      emailData
    );
  }

  /**
   * Discovers email signatures configured on the upstream mail provider where the provider API supports it.
   * Explicitly reports protocol limitations for Microsoft Graph v1.0 mailboxSettings and standard IMAP/POP3/SMTP.
   */
  static async fetchProviderSignatures(
    acc: any,
    oauth?: OAuthMailSecretPayload | null
  ): Promise<{
    supported: boolean;
    provider: string;
    connectedScopeMissing?: boolean;
    reason?: string;
    signatures: Array<{
      externalId: string;
      name: string;
      email: string;
      htmlBody: string;
      isDefault: boolean;
    }>;
  }> {
    const providerKey = String(
      oauth?.provider ||
        acc?.provider ||
        (acc?.incomingProtocol === "GRAPH" || acc?.authMode === "MICROSOFT_GRAPH"
          ? "microsoft"
          : acc?.protocol || acc?.incomingProtocol || "imap")
    ).toLowerCase();

    if (providerKey === "microsoft" || providerKey === "outlook") {
      return {
        supported: false,
        provider: "microsoft",
        reason:
          "Microsoft Graph v1.0 mailboxSettings API exposes out-of-office, timezone, and working hours, but does not expose Outlook HTML email signatures via Graph API. Copy/paste or manage your signature directly in MasterHRMS Mail.",
        signatures: [],
      };
    }

    if (!oauth) {
      if (providerKey === "google" || providerKey === "gmail" || providerKey === "zoho") {
        return {
          supported: true,
          provider: providerKey === "gmail" ? "google" : providerKey,
          connectedScopeMissing: true,
          reason: "This OAuth mailbox needs to be reconnected before reading provider signatures.",
          signatures: [],
        };
      }
      return {
        supported: false,
        provider: providerKey,
        reason:
          "Standard IMAP, POP3, and SMTP protocols do not provide an API to fetch remote email signatures. Create or paste your HTML signature directly in MasterHRMS Mail.",
        signatures: [],
      };
    }

    if (oauth.provider === "google") {
      try {
        const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs", {
          headers: { Authorization: `Bearer ${oauth.accessToken}` },
        });
        const json: any = await res.json().catch(() => ({}));
        if (res.status === 403 || res.status === 401) {
          return {
            supported: true,
            provider: "google",
            connectedScopeMissing: true,
            reason:
              "This Google mailbox needs to be reconnected to grant Gmail signature read permission (gmail.settings.basic).",
            signatures: [],
          };
        }
        if (!res.ok) {
          return {
            supported: true,
            provider: "google",
            reason: json?.error?.message || `Gmail sendAs settings request failed (${res.status})`,
            signatures: [],
          };
        }
        const entries = Array.isArray(json?.sendAs) ? json.sendAs : [];
        const signatures = entries
          .filter((entry: any) => typeof entry?.signature === "string" && entry.signature.trim().length > 0)
          .map((entry: any) => ({
            externalId: String(entry.sendAsEmail || acc.email),
            name: String(entry.displayName || entry.sendAsEmail || "Gmail Signature"),
            email: String(entry.sendAsEmail || acc.email),
            htmlBody: String(entry.signature),
            isDefault: Boolean(entry.isPrimary || entry.isDefault),
          }));
        return {
          supported: true,
          provider: "google",
          reason:
            signatures.length === 0
              ? "No HTML signature is configured in Gmail web settings for this address."
              : undefined,
          signatures,
        };
      } catch (err: any) {
        return {
          supported: true,
          provider: "google",
          reason: err?.message || "Failed to fetch Gmail sendAs signatures",
          signatures: [],
        };
      }
    }

    if (oauth.provider === "zoho") {
      try {
        const ctx = await this.resolveZohoAccountContext(acc, oauth);
        const reg = ctx.reg;
        const res = await fetch(`${reg.mailApiBase}/api/accounts/signature`, {
          headers: { Authorization: `Zoho-oauthtoken ${oauth.accessToken}` },
        });
        const json: any = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) {
          return {
            supported: true,
            provider: "zoho",
            connectedScopeMissing: true,
            reason: "Zoho Mail account signature access requires ZohoMail.accounts.READ permission. Reconnect Zoho Mail to refresh access.",
            signatures: [],
          };
        }
        if (!res.ok || json?.status?.code >= 400) {
          return {
            supported: true,
            provider: "zoho",
            reason: json?.status?.description || `Zoho signature request failed (${res.status})`,
            signatures: [],
          };
        }
        const rawList = Array.isArray(json?.data) ? json.data : json?.data ? [json.data] : [];
        const signatures = rawList
          .filter((entry: any) => typeof (entry?.content || entry?.signature) === "string" && String(entry.content || entry.signature).trim().length > 0)
          .map((entry: any, idx: number) => ({
            externalId: String(entry.id || entry.signatureId || `zoho-sig-${idx + 1}`),
            name: String(entry.name || entry.signatureName || `Zoho Signature ${idx + 1}`),
            email: String(entry.fromAddress || acc.email),
            htmlBody: String(entry.content || entry.signature),
            isDefault: Boolean(entry.isDefault || idx === 0),
          }));
        return {
          supported: true,
          provider: "zoho",
          reason:
            signatures.length === 0
              ? "No signature found in Zoho Mail settings for this account."
              : undefined,
          signatures,
        };
      } catch (err: any) {
        return {
          supported: true,
          provider: "zoho",
          reason: err?.message || "Failed to fetch Zoho Mail signatures",
          signatures: [],
        };
      }
    }

    if (oauth.provider === "microsoft") {
      return {
        supported: false,
        provider: "microsoft",
        reason:
          "Microsoft Graph v1.0 mailboxSettings API exposes out-of-office, timezone, and working hours, but does not expose Outlook HTML email signatures via Graph API. Copy/paste or manage your signature inside MasterHRMS Mail.",
        signatures: [],
      };
    }

    return {
      supported: false,
      provider: providerKey,
      reason: `Provider '${providerKey}' does not expose an external email signature sync API. Create or paste your signature directly in MasterHRMS Mail.`,
      signatures: [],
    };
  }

  /**
   * Discovers Zoho Mail account ID and active Data Center (preferring token api_domain & India DC .in)
   * without failing prematurely on region mismatch.
   */
  static async discoverZohoAccountContext(params: {
    accessToken: string;
    preferredRegion?: ZohoMailRegion | null;
    emailHint?: string | null;
    apiDomain?: string | null;
  }): Promise<{
    accountId: string;
    zohoRegion: ZohoMailRegion;
    reg: (typeof ZOHO_REGION_ENDPOINTS)[ZohoMailRegion];
    email: string;
    displayName: string;
    zuid?: string;
    upstreamStatus?: number;
    error?: string;
  }> {
    const domainRegion = mapZohoApiDomainToRegion(params.apiDomain);
    const candidateRegions: ZohoMailRegion[] = [];
    for (const r of [
      domainRegion,
      params.preferredRegion || null,
      "in" as ZohoMailRegion,
      "com" as ZohoMailRegion,
      "eu" as ZohoMailRegion,
      "com.au" as ZohoMailRegion,
      "jp" as ZohoMailRegion,
    ]) {
      if (r && ZOHO_REGION_ENDPOINTS[r] && !candidateRegions.includes(r)) {
        candidateRegions.push(r);
      }
    }

    const hint = String(params.emailHint || "").trim().toLowerCase();
    let lastStatus: number | undefined;
    let lastError: string | undefined;

    for (const region of candidateRegions) {
      const reg = ZOHO_REGION_ENDPOINTS[region];
      try {
        const res = await fetch(`${reg.mailApiBase}/api/accounts`, {
          headers: { Authorization: `Zoho-oauthtoken ${params.accessToken}` },
        });
        lastStatus = res.status;
        const json: any = await res.json().catch(() => ({}));
        if (!res.ok) {
          lastError = json?.status?.description || `Zoho Mail accounts API returned HTTP ${res.status}`;
          continue;
        }
        const rows = Array.isArray(json?.data)
          ? json.data
          : json?.data && typeof json.data === "object"
            ? [json.data]
            : [];
        if (rows.length === 0) {
          lastError = json?.status?.description || `No Zoho Mail accounts returned for region ${region}`;
          continue;
        }

        const matched =
          (hint
            ? rows.find((entry: any) =>
                [entry?.primaryEmailAddress, entry?.mailboxAddress, entry?.incomingUserName, entry?.emailAddress]
                  .map((v) => String(v || "").trim().toLowerCase())
                  .includes(hint)
              )
            : null) || rows[0];

        const accountId = String(matched?.accountId || matched?.accountKey || "").trim();
        const email = String(
          matched?.primaryEmailAddress || matched?.mailboxAddress || matched?.incomingUserName || hint || ""
        )
          .trim()
          .toLowerCase();
        const displayName = String(matched?.displayName || matched?.accountName || email).trim();
        const zuid = matched?.zuid ? String(matched.zuid) : undefined;

        if (accountId) {
          return {
            accountId,
            zohoRegion: region,
            reg,
            email,
            displayName,
            zuid,
            upstreamStatus: res.status,
          };
        }
      } catch (err: any) {
        lastError = err?.message || `Failed to query Zoho ${region} accounts API`;
      }
    }

    const fallbackRegion = domainRegion || params.preferredRegion || "in";
    return {
      accountId: "",
      zohoRegion: fallbackRegion,
      reg: ZOHO_REGION_ENDPOINTS[fallbackRegion],
      email: hint,
      displayName: hint,
      upstreamStatus: lastStatus,
      error: lastError || "Zoho Mail account ID not found",
    };
  }

  /**
   * Resolves Zoho accountId + region from stored OAuth payload, discovering & persisting if absent.
   */
  static async resolveZohoAccountContext(
    acc: any,
    oauth: OAuthMailSecretPayload
  ): Promise<{
    accountId: string;
    zohoRegion: ZohoMailRegion;
    reg: (typeof ZOHO_REGION_ENDPOINTS)[ZohoMailRegion];
    zuid?: string;
    persisted: boolean;
    upstreamStatus?: number;
    error?: string;
  }> {
    const initialRegion: ZohoMailRegion =
      oauth.zohoRegion && ZOHO_REGION_ENDPOINTS[oauth.zohoRegion] ? oauth.zohoRegion : "in";
    if (oauth.zohoAccountId && String(oauth.zohoAccountId).trim()) {
      return {
        accountId: String(oauth.zohoAccountId).trim(),
        zohoRegion: initialRegion,
        reg: ZOHO_REGION_ENDPOINTS[initialRegion],
        zuid: acc?.externalSubjectId ? String(acc.externalSubjectId) : oauth.subjectId,
        persisted: false,
      };
    }

    const discovered = await this.discoverZohoAccountContext({
      accessToken: oauth.accessToken,
      preferredRegion: initialRegion,
      emailHint: oauth.verifiedEmail || acc?.email,
    });

    if (!discovered.accountId) {
      return {
        accountId: "",
        zohoRegion: discovered.zohoRegion,
        reg: discovered.reg,
        persisted: false,
        upstreamStatus: discovered.upstreamStatus,
        error: discovered.error || "Zoho Mail account ID not found",
      };
    }

    // Update in-memory payload for downstream calls in the same request
    oauth.zohoAccountId = discovered.accountId;
    oauth.zohoRegion = discovered.zohoRegion;
    if (discovered.zuid && !oauth.subjectId) {
      oauth.subjectId = discovered.zuid;
    }

    let persisted = false;
    if (acc?.id && typeof (rawPrisma as any)?.userEmailAccount?.update === "function") {
      try {
        const enc = encryptEmailSecret(encodeOAuthMailSecret(oauth));
        await (rawPrisma as any).userEmailAccount.update({
          where: { id: acc.id },
          data: {
            incomingPassCipher: enc.ciphertext,
            incomingPassIv: enc.iv,
            incomingPassAuthTag: enc.authTag,
            smtpPassCipher: enc.ciphertext,
            smtpPassIv: enc.iv,
            smtpPassAuthTag: enc.authTag,
            incomingHost: discovered.reg.imapHost,
            smtpHost: discovered.reg.smtpHost,
            ...(discovered.zuid && !acc.externalSubjectId ? { externalSubjectId: discovered.zuid } : {}),
          },
        });
        persisted = true;
      } catch {
        // Non-fatal persistence failure (e.g. read-only test mock)
      }
    }

    return {
      accountId: discovered.accountId,
      zohoRegion: discovered.zohoRegion,
      reg: discovered.reg,
      zuid: discovered.zuid,
      persisted,
      upstreamStatus: discovered.upstreamStatus,
    };
  }
}

export async function resolveMailOAuthPayloadForAccount(acc: any, cipher: string, iv: string, authTag: string) {
  let decryptResult: ReturnType<typeof decryptEmailSecretDetailed>;
  try {
    decryptResult = decryptEmailSecretDetailed({ ciphertext: cipher, iv, authTag });
  } catch (decErr: any) {
    const isCorruptPayload = decErr?.code === "MAIL_CRYPTO_INVALID_PAYLOAD";
    const err: any = new Error(
      isCorruptPayload
        ? "Stored email credentials are incomplete or corrupted. Please reconnect this mailbox account."
        : "Stored email credentials could not be decrypted with the active server key. Please reconnect this mailbox account."
    );
    err.code = "MAIL_REAUTH_REQUIRED";
    err.accountStatus = "REAUTH_REQUIRED";
    err.requiresReauth = true;
    err.upstreamStatus = 401;
    err.cause = decErr;
    throw err;
  }

  let plain = decryptResult.plaintext;

  // Non-destructive key-rotation upgrade: re-encrypt under active key ONLY after verified decryption
  if (
    decryptResult.usedLegacyKey &&
    plain &&
    acc?.id &&
    typeof (rawPrisma as any)?.userEmailAccount?.update === "function"
  ) {
    const isOAuth = plain.startsWith(OAUTH_SECRET_PREFIX);
    const parsedOk = !isOAuth || Boolean(parseOAuthMailSecret(plain));
    if (parsedOk) {
      try {
        const reEncryptedIncoming = encryptEmailSecret(plain);
        const updateData: Record<string, any> = {
          incomingPassCipher: reEncryptedIncoming.ciphertext,
          incomingPassIv: reEncryptedIncoming.iv,
          incomingPassAuthTag: reEncryptedIncoming.authTag,
        };
        if (acc.smtpPassCipher && acc.smtpPassIv && acc.smtpPassAuthTag) {
          if (
            acc.smtpPassCipher === acc.incomingPassCipher &&
            acc.smtpPassIv === acc.incomingPassIv &&
            acc.smtpPassAuthTag === acc.incomingPassAuthTag
          ) {
            updateData.smtpPassCipher = reEncryptedIncoming.ciphertext;
            updateData.smtpPassIv = reEncryptedIncoming.iv;
            updateData.smtpPassAuthTag = reEncryptedIncoming.authTag;
          } else {
            const smtpDec = tryDecryptEmailSecret({
              ciphertext: acc.smtpPassCipher,
              iv: acc.smtpPassIv,
              authTag: acc.smtpPassAuthTag,
            });
            if (smtpDec.ok && smtpDec.usedLegacyKey && smtpDec.plaintext) {
              const reEncryptedSmtp = encryptEmailSecret(smtpDec.plaintext);
              updateData.smtpPassCipher = reEncryptedSmtp.ciphertext;
              updateData.smtpPassIv = reEncryptedSmtp.iv;
              updateData.smtpPassAuthTag = reEncryptedSmtp.authTag;
            }
          }
        }
        await (rawPrisma as any).userEmailAccount.update({
          where: { id: acc.id },
          data: updateData,
        });
      } catch {
        // Non-fatal: keep functioning cleanly with decrypted plaintext
      }
    }
  }

  const oauth = await MailOAuthService.resolveValidOAuthToken(acc, plain);
  return { plain, oauth };
}
