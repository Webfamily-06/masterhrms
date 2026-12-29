import { Router, Response, NextFunction } from "express";
import multer from "multer";
import { prisma } from "../prisma";
import { requireAuth, requireSuperAdmin, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { checkTenantEntitlement } from "../middleware/entitlements";
import {
  checkAccountMailboxEntitlement,
  checkMailboxProviderEntitlement,
  requiredAddonForProvider,
} from "../services/email/mail-entitlement.service";
import {
  encryptEmailSecret,
  decryptEmailSecret,
  tryDecryptEmailSecret,
  validateHostForSsrf,
} from "../services/email/user-email-crypto.service";
import { UserMailClientService, type OutboundEmailAttachment } from "../services/email/user-mail-client.service";
import {
  MailOAuthService,
  parseOAuthMailSecret,
  resolveMailOAuthPayloadForAccount,
  type MailOAuthProvider,
} from "../services/email/mail-oauth.service";
import { getEmailCryptoConfigDiagnostics } from "../lib/crypto-config";
import { MailCacheService, normalizeCanonicalFolderKey } from "../services/email/mail-cache.service";
import { detectCalendarInviteInEmail } from "../services/email/mail-rules-and-search.service";
import { getPublicIcloudMailAvailability } from "../services/email/icloud-mail-config.service";
import { userEmailFeaturesRouter } from "./user-email-features.routes";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

const mailAttachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 5 },
});

function maybeParseMailMultipart(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.is("multipart/form-data")) {
    return mailAttachmentUpload.array("attachments", 5)(req as any, res as any, (err: any) => {
      if (err) {
        return res.status(400).json({ error: err?.message || "Invalid attachment upload (max 5 files, 15 MB each)." });
      }
      return next();
    });
  }
  return next();
}

const SAFE_INLINE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
  "application/pdf",
]);

function parseRecipientField(raw: any): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.flatMap((v) => String(v).split(",")).map((s) => s.trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map((v) => String(v).trim()).filter(Boolean);
      } catch {}
    }
    return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

export const userEmailAccountsRouter = Router();

/**
 * Public-safe OAuth redirect handler (mounted before requireAuth in index.ts)
 */
export async function handleMailOAuthCallback(req: any, res: Response) {
  const provider = String(req.params?.provider || "").toLowerCase();
  const redirectUrl = await MailOAuthService.handleOAuthCallback(provider, req.query);
  return res.redirect(redirectUrl);
}

// Require authentication and tenant context for user mailbox routes
userEmailAccountsRouter.use(requireAuth, resolveTenantContext);

function resolvePaidMailAddonForOAuth(provider: MailOAuthProvider, _viaAddon?: string): string | null {
  // Hybrid Mail: every external mailbox provider requires an active mail add-on.
  // "email-box" unlocks all providers; provider-specific add-ons unlock their own provider.
  return requiredAddonForProvider(provider);
}

interface ListedProviderMatch {
  key: string;
  orderNumber: number;
  title: string;
  addonSlug: string | null;
}

function detectListedMailProvider(params: {
  email?: string;
  username?: string;
  incomingHost?: string;
  smtpHost?: string;
}): ListedProviderMatch | null {
  const hosts = `${String(params.incomingHost || "")} ${String(params.smtpHost || "")}`.toLowerCase();
  const emails = `${String(params.email || "")} ${String(params.username || "")}`.toLowerCase();

  const extractDomain = (val: string) => {
    const at = val.lastIndexOf("@");
    return at >= 0 ? val.slice(at + 1).trim() : "";
  };
  const emailDomain = extractDomain(String(params.email || ""));
  const userDomain = extractDomain(String(params.username || ""));
  const domainText = ` ${emailDomain} ${userDomain} `;

  if (
    hosts.includes("gmail.com") ||
    hosts.includes("googlemail.com") ||
    hosts.includes("smtp.google.com") ||
    emailDomain === "gmail.com" ||
    emailDomain === "googlemail.com" ||
    userDomain === "gmail.com" ||
    userDomain === "googlemail.com"
  ) {
    return { key: "gmail", orderNumber: 3, title: "Gmail", addonSlug: "email-box" };
  }

  if (
    hosts.includes("office365.com") ||
    hosts.includes("outlook.com") ||
    hosts.includes("hotmail.com") ||
    hosts.includes("live.com") ||
    /\s(outlook|hotmail|live|msn)\.[a-z.]+\s/.test(domainText)
  ) {
    return { key: "outlook", orderNumber: 4, title: "Outlook", addonSlug: "outlook-mail" };
  }

  if (
    hosts.includes("zoho.") ||
    hosts.includes("zohomail.") ||
    /\s(zoho|zohomail)\.[a-z.]+\s/.test(domainText)
  ) {
    return { key: "zoho", orderNumber: 5, title: "Zoho Mail", addonSlug: "zoho-mail" };
  }

  if (
    hosts.includes("mail.me.com") ||
    hosts.includes("icloud.com") ||
    emailDomain === "icloud.com" ||
    emailDomain === "me.com" ||
    emailDomain === "mac.com" ||
    userDomain === "icloud.com" ||
    userDomain === "me.com" ||
    userDomain === "mac.com" ||
    emails.endsWith("@icloud.com")
  ) {
    return { key: "icloud", orderNumber: 10, title: "iCloud", addonSlug: "icloud-mail" };
  }

  // GoDaddy, Hostinger, Titan, and Yahoo are freely configurable via standard IMAP / POP3
  return null;
}

function isIcloudMailRequest(params: {
  providerKey?: string;
  email?: string;
  username?: string;
  incomingHost?: string;
  smtpHost?: string;
}): boolean {
  if (String(params.providerKey || "").toLowerCase().trim() === "icloud") return true;
  return detectListedMailProvider(params)?.key === "icloud";
}

function resolveMailProviderForHostConfig(params: {
  providerKey?: string;
  email?: string;
  username?: string;
  incomingHost?: string;
  smtpHost?: string;
}): string {
  const key = String(params.providerKey || "").toLowerCase().trim();
  if (key === "outlook") return "microsoft";
  if (key === "zoho") return "zoho";
  if (key === "icloud") return "icloud";
  if (key === "gmail") return "google";
  if (key === "yahoo") return "yahoo";

  const detected = detectListedMailProvider(params);
  if (detected) {
    if (detected.key === "outlook") return "microsoft";
    if (detected.key === "zoho") return "zoho";
    if (detected.key === "icloud") return "icloud";
    if (detected.key === "gmail") return "google";
  }
  // Manual IMAP / POP3 / SMTP (including GoDaddy, Hostinger, Titan, Yahoo-manual)
  return String(params.providerKey || "imap").toLowerCase().includes("pop") ? "pop3" : "imap";
}

function resolvePaidMailAddonForHostConfig(params: {
  providerKey?: string;
  email?: string;
  username?: string;
  incomingHost?: string;
  smtpHost?: string;
}): string {
  return requiredAddonForProvider(resolveMailProviderForHostConfig(params));
}

// Helper to sanitize account output (strip all cryptographic secrets)
function sanitizeAccount(acc: any) {
  const {
    incomingPassCipher,
    incomingPassIv,
    incomingPassAuthTag,
    smtpPassCipher,
    smtpPassIv,
    smtpPassAuthTag,
    ...safe
  } = acc;

  let isOAuth = false;
  let oauthProvider: MailOAuthProvider | undefined;
  let credentialDecryptError = false;
  let credentialDecryptCode: string | undefined;

  if (incomingPassCipher && incomingPassIv && incomingPassAuthTag) {
    const dec = tryDecryptEmailSecret({
      ciphertext: incomingPassCipher,
      iv: incomingPassIv,
      authTag: incomingPassAuthTag,
    });
    if (dec.ok) {
      const parsed = parseOAuthMailSecret(dec.plaintext);
      if (parsed) {
        isOAuth = true;
        oauthProvider = parsed.provider;
      }
    } else {
      credentialDecryptError = true;
      credentialDecryptCode = dec.code;
      const msg = String(acc?.statusMessage || "").toLowerCase();
      if (acc?.authMode === "MICROSOFT_GRAPH" || msg.includes("microsoft")) {
        isOAuth = true;
        oauthProvider = "microsoft";
      } else if (acc?.authMode === "ZOHO_OAUTH" || acc?.authMode === "ZOHO_API" || msg.includes("zoho")) {
        isOAuth = true;
        oauthProvider = "zoho";
      } else if (acc?.authMode === "GOOGLE_XOAUTH2" || msg.includes("google")) {
        isOAuth = true;
        oauthProvider = "google";
      } else if (acc?.authMode === "YAHOO_XOAUTH2" || msg.includes("yahoo")) {
        isOAuth = true;
        oauthProvider = "yahoo";
      }
    }
  }

  if (!oauthProvider && acc?.provider && ["microsoft", "google", "zoho", "yahoo"].includes(String(acc.provider))) {
    isOAuth = true;
    oauthProvider = acc.provider as MailOAuthProvider;
  }

  const effectiveStatus = credentialDecryptError
    ? "REAUTH_REQUIRED"
    : safe.status;
  const effectiveStatusMessage = credentialDecryptError
    ? "Stored email credentials could not be decrypted with the active server key. Please reconnect this mailbox account."
    : safe.statusMessage;

  return {
    ...safe,
    status: effectiveStatus,
    statusMessage: effectiveStatusMessage,
    credentialDecryptError,
    ...(credentialDecryptCode ? { credentialDecryptCode } : {}),
    authMode:
      safe.authMode ||
      (oauthProvider === "microsoft"
        ? "MICROSOFT_GRAPH"
        : oauthProvider
          ? `${oauthProvider.toUpperCase()}_OAUTH`
          : "PASSWORD"),
    provider: safe.provider || oauthProvider || String(safe.incomingProtocol || "imap").toLowerCase(),
    isOAuth,
    oauthProvider,
    hasIncomingPassword: Boolean(incomingPassCipher),
    hasSmtpPassword: Boolean(smtpPassCipher),
  };
}

function sendMailAdapterFailure(res: Response, failure: any, fallbackMessage: string) {
  const upstreamStatus = Number(failure?.upstreamStatus || failure?.graphError?.status || 0) || undefined;
  const requiresReauth = Boolean(failure?.requiresReauth || failure?.graphError?.requiresReauth);
  const authExpired = Boolean(failure?.authExpired || failure?.graphError?.authExpired);
  const accountStatus =
    failure?.accountStatus ||
    failure?.status ||
    failure?.graphError?.classification ||
    (requiresReauth ? "REAUTH_REQUIRED" : authExpired ? "AUTH_EXPIRED" : "SYNC_FAILED");

  let code = String(failure?.code || "");
  if (!code) {
    if (accountStatus === "REAUTH_REQUIRED" || requiresReauth) code = "MAIL_REAUTH_REQUIRED";
    else if (accountStatus === "AUTH_EXPIRED" || authExpired) code = "MAIL_AUTH_EXPIRED";
    else if (upstreamStatus === 401) code = "MAIL_GRAPH_UNAUTHORIZED";
    else code = "MAIL_SYNC_FAILED";
  }

  const httpStatus = requiresReauth || authExpired || upstreamStatus === 401 || upstreamStatus === 403 ? 424 : 502;
  return res.status(httpStatus).json({
    success: false,
    code,
    accountStatus,
    upstreamStatus,
    requiresReauth,
    authExpired,
    error: failure?.error || failure?.message || fallbackMessage,
    errorCode: failure?.errorCode || failure?.graphError?.errorCode,
    graphError: failure?.graphError,
    protocolNote: failure?.protocolNote,
  });
}

async function assertAccountAddonEntitled(
  req: AuthRequest,
  acc: any
): Promise<{ entitled: boolean; reason?: string; requiredAddon?: string }> {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return { entitled: false, reason: "Missing workspace tenant context", requiredAddon: "" };
  }
  const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
  const result = await checkAccountMailboxEntitlement(tenantId, acc, isSuperAdmin);
  if (result.entitled) return { entitled: true };
  return {
    entitled: false,
    reason: result.reason,
    requiredAddon: result.requiredAddon,
  };
}

async function disconnectAndDeleteAccount(userId: string, tenantId: string, existing: any) {
  await prisma.userEmailAccount
    .update({
      where: { id: existing.id },
      data: { status: "DISCONNECTED", statusMessage: "Mailbox disconnected by user." },
    })
    .catch(() => {});

  const revokeResult = await MailOAuthService.revokeAccountToken(existing);
  await prisma.userEmailAccount.delete({
    where: { id: existing.id },
  });

  let promotedAccountId: string | null = null;
  if (existing.isDefault) {
    const nextAcc = await prisma.userEmailAccount.findFirst({
      where: { userId, tenantId },
      orderBy: [{ createdAt: "desc" }],
    });
    if (nextAcc) {
      await prisma.userEmailAccount.update({
        where: { id: nextAcc.id },
        data: { isDefault: true },
      });
      promotedAccountId = nextAcc.id;
    }
  }

  return {
    success: true,
    revokedOAuth: revokeResult.revoked,
    oauthProvider: revokeResult.provider,
    promotedAccountId,
    message: revokeResult.provider
      ? `Email account ${existing.email} disconnected and OAuth session revoked.`
      : `Email account ${existing.email} disconnected and deleted.`,
  };
}

/**
 * GET /api/user/email-accounts
 * List all email accounts belonging to current authenticated user
 */
userEmailAccountsRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;

    if (!userId || !tenantId) {
      return res.status(401).json({ error: "Unauthorized user or workspace context" });
    }

    const accounts = await prisma.userEmailAccount.findMany({
      where: { userId, tenantId },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    return res.json(accounts.map(sanitizeAccount));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list email accounts" });
  }
});

/**
 * GET /api/user/email-accounts/crypto-diagnostics
 * Returns non-secret derived-key fingerprint & key-ring metadata for active Mail runtime verification
 */
userEmailAccountsRouter.get("/crypto-diagnostics", requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  return res.json({
    success: true,
    ...getEmailCryptoConfigDiagnostics(),
  });
});

/**
 * GET /api/user/email-accounts/oauth/providers
 * Lists which OAuth mail providers Super Admin has configured & enabled
 */
userEmailAccountsRouter.get("/oauth/providers", async (_req: AuthRequest, res: Response) => {
  try {
    const [providers, icloud] = await Promise.all([
      MailOAuthService.getAvailableProviders(),
      getPublicIcloudMailAvailability().catch(() => ({
        enabled: false,
        configured: false,
        ready: false,
        published: false,
        comingSoon: true,
        status: "coming_soon",
        incomingProtocol: "IMAP",
        incomingHost: "imap.mail.me.com",
        incomingPort: 993,
        incomingSecurity: "SSL/TLS",
        smtpHost: "smtp.mail.me.com",
        smtpPort: 587,
        smtpSecurity: "STARTTLS",
      })),
    ]);
    return res.json({ success: true, providers: { ...providers, icloud } });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load OAuth mail providers" });
  }
});

/**
 * POST /api/user/email-accounts/oauth/:provider/authorize
 * Generate OAuth authorization URL for direct user mailbox connect (Google / Zoho / Microsoft / Yahoo)
 */
userEmailAccountsRouter.post("/oauth/:provider/authorize", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    if (!userId || !tenantId) {
      return res.status(401).json({ error: "Unauthorized user or workspace context" });
    }

    const provider = String(req.params.provider || "").toLowerCase() as MailOAuthProvider;
    if (!["google", "zoho", "microsoft", "yahoo"].includes(provider)) {
      return res.status(400).json({ error: `Unsupported OAuth mail provider: ${provider}` });
    }

    const viaAddon = String(req.body?.viaAddon || "").toLowerCase().trim() || undefined;
    const requiredAddon = resolvePaidMailAddonForOAuth(provider, viaAddon);
    {
      const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
      const entitlement = await checkMailboxProviderEntitlement(tenantId, provider, isSuperAdmin);
      if (!entitlement.entitled) {
        return res.status(403).json({
          error:
            entitlement.reason ||
            `An active mail add-on ('${entitlement.requiredAddon || requiredAddon}') is required to connect this mail provider. Contact your Workspace Admin.`,
          code: "ADDON_NOT_ENTITLED",
          requiredAddon: entitlement.requiredAddon || requiredAddon,
        });
      }
    }

    let reconnectAccountId: string | undefined;
    if (req.body?.reconnectAccountId) {
      const owned = await prisma.userEmailAccount.findFirst({
        where: { id: String(req.body.reconnectAccountId), userId, tenantId },
        select: { id: true },
      });
      if (owned) reconnectAccountId = owned.id;
    }

    const result = await MailOAuthService.createAuthorizeUrl({
      provider,
      userId,
      tenantId,
      zohoRegion: req.body?.zohoRegion,
      authority: typeof req.body?.authority === "string" ? req.body.authority : undefined,
      reconnectAccountId,
      returnOrigin: req.body?.returnOrigin || req.headers?.origin,
      returnPath: req.body?.returnPath || "/email",
      oauthFlow: req.body?.oauthFlow === "tab" ? "tab" : "redirect",
      req,
    });

    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to initialize OAuth connection" });
  }
});

userEmailAccountsRouter.use("/", userEmailFeaturesRouter);

/**
 * GET /api/user/email-accounts/:id
 * Retrieve a single account details
 */
userEmailAccountsRouter.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    const account = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!account) {
      return res.status(404).json({ error: "Email account not found" });
    }

    return res.json(sanitizeAccount(account));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch email account" });
  }
});

/**
 * POST /api/user/email-accounts
 * Create a new personal email account
 */
userEmailAccountsRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;

    if (!userId || !tenantId) {
      return res.status(401).json({ error: "Unauthorized user or workspace context" });
    }

    const {
      providerKey,
      email,
      displayName,
      fromName,
      username,
      incomingProtocol = "IMAP",
      incomingHost,
      incomingPort = 993,
      incomingSecurity = "SSL/TLS",
      incomingPassword,
      smtpHost,
      smtpPort = 465,
      smtpSecurity = "SSL/TLS",
      smtpUser,
      smtpPassword,
      isDefault = false,
    } = req.body;

    const normalizedKey = String(providerKey || "").toLowerCase().trim();
    const isManualSlot = !normalizedKey || normalizedKey === "manual_imap" || normalizedKey === "manual_pop";
    if (isManualSlot) {
      const listedMatch = detectListedMailProvider({
        email,
        username,
        incomingHost,
        smtpHost,
      });
      if (listedMatch) {
        return res.status(400).json({
          error: `${listedMatch.title} cannot be added through generic IMAP/POP. Please select #${listedMatch.orderNumber} ${listedMatch.title} from the Mail Provider list${listedMatch.addonSlug ? ` (requires the '${listedMatch.addonSlug}' add-on)` : ""
            }.`,
          code: "MANUAL_PROVIDER_NOT_ALLOWED",
          suggestedProvider: listedMatch.key,
          requiredAddon: listedMatch.addonSlug,
        });
      }
    }

    if (isIcloudMailRequest({ providerKey, email, username, incomingHost, smtpHost })) {
      const icloudAvailability = await getPublicIcloudMailAvailability().catch(() => null);
      if (!icloudAvailability?.published) {
        return res.status(403).json({
          error: "iCloud Mail is currently in Pre-Booking (Coming Soon) and is not open for live connections yet.",
          code: "ICLOUD_PREBOOKING_ONLY",
          requiredAddon: "icloud-mail",
        });
      }
    }

    const requiredAddon = resolvePaidMailAddonForHostConfig({
      providerKey,
      email,
      username,
      incomingHost,
      smtpHost,
    });
    {
      const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
      const entitlement = await checkMailboxProviderEntitlement(
        tenantId,
        resolveMailProviderForHostConfig({ providerKey, email, username, incomingHost, smtpHost }),
        isSuperAdmin
      );
      if (!entitlement.entitled) {
        return res.status(403).json({
          error:
            entitlement.reason ||
            `An active mail add-on ('${entitlement.requiredAddon || requiredAddon}') is required to connect this provider. Contact your Workspace Admin.`,
          code: "ADDON_NOT_ENTITLED",
          requiredAddon: entitlement.requiredAddon || requiredAddon,
        });
      }
    }

    if (!email || !email.includes("@")) {
      return res.status(400).json({ error: "Valid email address is required" });
    }
    if (!incomingHost || !smtpHost) {
      return res.status(400).json({ error: "Incoming and SMTP server hostnames are required" });
    }
    if (!incomingPassword || !smtpPassword) {
      return res.status(400).json({ error: "Incoming and SMTP passwords or app passwords are required" });
    }

    // SSRF checks
    const incomingSsrf = await validateHostForSsrf(incomingHost);
    if (!incomingSsrf.valid) {
      return res.status(400).json({ error: `Invalid incoming host: ${incomingSsrf.reason}` });
    }
    const smtpSsrf = await validateHostForSsrf(smtpHost);
    if (!smtpSsrf.valid) {
      return res.status(400).json({ error: `Invalid SMTP host: ${smtpSsrf.reason}` });
    }

    // Identity/deduplication guard: a user cannot create duplicate connections for the same
    // normalized mailbox address inside a tenant. Existing connections are reconnected/updated instead.
    const normalizedMailboxEmail = email.trim().toLowerCase();
    const duplicateConnection = await prisma.userEmailAccount.findFirst({
      where: { userId, tenantId, email: normalizedMailboxEmail },
    });
    if (duplicateConnection) {
      return res.status(409).json({
        error: "This mailbox is already connected for your account. Reconnect or update the existing connection instead.",
        code: "MAIL_ACCOUNT_ALREADY_EXISTS",
        accountId: duplicateConnection.id,
      });
    }

    // Encrypt credentials
    const encIncoming = encryptEmailSecret(incomingPassword);
    const encSmtp = encryptEmailSecret(smtpPassword);

    // If marked default, unset other defaults for this user
    if (isDefault) {
      await prisma.userEmailAccount.updateMany({
        where: { userId, tenantId },
        data: { isDefault: false },
      });
    }

    // If first account for user, make it default automatically
    const existingCount = await prisma.userEmailAccount.count({
      where: { userId, tenantId },
    });
    const makeDefault = isDefault || existingCount === 0;

    const account = await prisma.userEmailAccount.create({
      data: {
        userId,
        tenantId,
        email: normalizedMailboxEmail,
        displayName: displayName?.trim() || email.trim(),
        fromName: fromName?.trim() || displayName?.trim() || email.trim(),
        username: username?.trim() || email.trim(),
        incomingProtocol: incomingProtocol.toUpperCase() === "POP3" ? "POP3" : "IMAP",
        incomingHost: incomingHost.trim(),
        incomingPort: Number(incomingPort),
        incomingSecurity: incomingSecurity || "SSL/TLS",
        incomingPassCipher: encIncoming.ciphertext,
        incomingPassIv: encIncoming.iv,
        incomingPassAuthTag: encIncoming.authTag,
        smtpHost: smtpHost.trim(),
        smtpPort: Number(smtpPort),
        smtpSecurity: smtpSecurity || "SSL/TLS",
        smtpUser: smtpUser?.trim() || username?.trim() || email.trim(),
        smtpPassCipher: encSmtp.ciphertext,
        smtpPassIv: encSmtp.iv,
        smtpPassAuthTag: encSmtp.authTag,
        status: "NOT_CONFIGURED",
        isDefault: makeDefault,
      },
    });

    return res.status(201).json(sanitizeAccount(account));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create email account" });
  }
});

/**
 * PUT /api/user/email-accounts/:id
 * Update an existing email account (preserves existing password if not re-submitted)
 */
userEmailAccountsRouter.put("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    const existing = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const {
      email,
      displayName,
      fromName,
      username,
      incomingProtocol,
      incomingHost,
      incomingPort,
      incomingSecurity,
      incomingPassword,
      smtpHost,
      smtpPort,
      smtpSecurity,
      smtpUser,
      smtpPassword,
      isDefault,
    } = req.body;

    const resultingEmail = email ? email.trim().toLowerCase() : existing.email;
    const resultingUsername = username !== undefined ? username?.trim() : existing.username;
    const resultingIncomingHost = incomingHost ? incomingHost.trim() : existing.incomingHost;
    const resultingSmtpHost = smtpHost ? smtpHost.trim() : existing.smtpHost;

    if (
      isIcloudMailRequest({
        providerKey: req.body?.providerKey,
        email: resultingEmail,
        username: resultingUsername || undefined,
        incomingHost: resultingIncomingHost,
        smtpHost: resultingSmtpHost,
      })
    ) {
      const icloudAvailability = await getPublicIcloudMailAvailability().catch(() => null);
      if (!icloudAvailability?.published) {
        return res.status(403).json({
          error: "iCloud Mail is currently in Pre-Booking (Coming Soon) and is not open for live connections yet.",
          code: "ICLOUD_PREBOOKING_ONLY",
          requiredAddon: "icloud-mail",
        });
      }
    }

    const requiredAddonOnUpdate = resolvePaidMailAddonForHostConfig({
      providerKey: req.body?.providerKey,
      email: resultingEmail,
      username: resultingUsername || undefined,
      incomingHost: resultingIncomingHost,
      smtpHost: resultingSmtpHost,
    });
    {
      const isSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
      const entitlement = await checkMailboxProviderEntitlement(
        tenantId,
        resolveMailProviderForHostConfig({
          providerKey: req.body?.providerKey,
          email: resultingEmail,
          username: resultingUsername || undefined,
          incomingHost: resultingIncomingHost,
          smtpHost: resultingSmtpHost,
        }),
        isSuperAdmin
      );
      if (!entitlement.entitled) {
        return res.status(403).json({
          error:
            entitlement.reason ||
            `An active mail add-on ('${entitlement.requiredAddon || requiredAddonOnUpdate}') is required for this mail provider host/domain.`,
          code: "ADDON_NOT_ENTITLED",
          requiredAddon: entitlement.requiredAddon || requiredAddonOnUpdate,
        });
      }
    }

    const isOAuthAccount =
      existing.authMode !== "PASSWORD" || sanitizeAccount(existing).isOAuth;

    const dataToUpdate: any = {};

    if (!isOAuthAccount) {
      if (email) dataToUpdate.email = email.trim().toLowerCase();
      if (username !== undefined) dataToUpdate.username = username?.trim();
      if (incomingProtocol) dataToUpdate.incomingProtocol = incomingProtocol.toUpperCase() === "POP3" ? "POP3" : "IMAP";

      if (incomingHost) {
        const ssrf = await validateHostForSsrf(incomingHost);
        if (!ssrf.valid) return res.status(400).json({ error: ssrf.reason });
        dataToUpdate.incomingHost = incomingHost.trim();
      }
      if (incomingPort) dataToUpdate.incomingPort = Number(incomingPort);
      if (incomingSecurity) dataToUpdate.incomingSecurity = incomingSecurity;

      if (incomingPassword && incomingPassword.trim().length > 0) {
        const enc = encryptEmailSecret(incomingPassword);
        dataToUpdate.incomingPassCipher = enc.ciphertext;
        dataToUpdate.incomingPassIv = enc.iv;
        dataToUpdate.incomingPassAuthTag = enc.authTag;
      }

      if (smtpHost) {
        const ssrf = await validateHostForSsrf(smtpHost);
        if (!ssrf.valid) return res.status(400).json({ error: ssrf.reason });
        dataToUpdate.smtpHost = smtpHost.trim();
      }
      if (smtpPort) dataToUpdate.smtpPort = Number(smtpPort);
      if (smtpSecurity) dataToUpdate.smtpSecurity = smtpSecurity;
      if (smtpUser !== undefined) dataToUpdate.smtpUser = smtpUser?.trim();

      if (smtpPassword && smtpPassword.trim().length > 0) {
        const enc = encryptEmailSecret(smtpPassword);
        dataToUpdate.smtpPassCipher = enc.ciphertext;
        dataToUpdate.smtpPassIv = enc.iv;
        dataToUpdate.smtpPassAuthTag = enc.authTag;
      }
    }

    if (displayName !== undefined) dataToUpdate.displayName = displayName?.trim();
    if (fromName !== undefined) dataToUpdate.fromName = fromName?.trim();

    if (isDefault !== undefined && isDefault) {
      await prisma.userEmailAccount.updateMany({
        where: { userId, tenantId },
        data: { isDefault: false },
      });
      dataToUpdate.isDefault = true;
    }

    const updated = await prisma.userEmailAccount.update({
      where: { id },
      data: dataToUpdate,
    });

    return res.json(sanitizeAccount(updated));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update email account" });
  }
});

/**
 * POST /api/user/email-accounts/:id/set-default
 * Set account as user's primary/default mail account
 */
userEmailAccountsRouter.post("/:id/set-default", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    // Unset other defaults for this user
    await prisma.userEmailAccount.updateMany({
      where: { userId, tenantId },
      data: { isDefault: false },
    });

    const updated = await prisma.userEmailAccount.update({
      where: { id },
      data: { isDefault: true },
    });

    return res.json(sanitizeAccount(updated));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to set default account" });
  }
});

/**
 * POST /api/user/email-accounts/:id/disconnect
 * Revoke OAuth session (if applicable), disconnect mailbox, and promote next remaining account
 */
userEmailAccountsRouter.post("/:id/disconnect", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    const existing = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const result = await disconnectAndDeleteAccount(userId!, tenantId!, existing);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to disconnect email account" });
  }
});

/**
 * DELETE /api/user/email-accounts/:id
 * Disconnect, revoke OAuth session (if applicable), and remove saved configuration
 */
userEmailAccountsRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    const existing = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!existing) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const result = await disconnectAndDeleteAccount(userId!, tenantId!, existing);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete email account" });
  }
});

/**
 * POST /api/user/email-accounts/:id/test-incoming
 * Test incoming Graph OAuth, Zoho OAuth, Google/Yahoo XOAUTH2, or manual IMAP/POP3 connectivity
 */
userEmailAccountsRouter.post("/:id/test-incoming", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );

    const result: any = oauth
      ? await MailOAuthService.testIncomingOAuth(acc, oauth)
      : await UserMailClientService.testIncoming({
          protocol: acc.incomingProtocol as any,
          host: acc.incomingHost,
          port: acc.incomingPort,
          security: acc.incomingSecurity as any,
          user: acc.username || acc.email,
          pass: password,
        });

    const newStatus = result.success
      ? "CONNECTED"
      : result.status ||
        (/auth/i.test(`${result.message} ${result.error || ""}`) ? "REAUTH_REQUIRED" : "SYNC_FAILED");
    const detailText = result.message + (result.error ? `: ${result.error}` : "");

    await prisma.userEmailAccount.update({
      where: { id },
      data: {
        status: newStatus,
        statusMessage: detailText.slice(0, 1000),
        lastTestedAt: new Date(),
        ...(result.success
          ? { lastErrorCode: null, lastErrorDetail: null, lastErrorRequestId: null, lastErrorAt: null }
          : {
              lastErrorCode: result.errorCode || result.diagnostic?.errorCode || "CONNECTION_TEST_FAILED",
              lastErrorDetail: detailText,
              lastErrorRequestId: result.diagnostic?.requestId || result.diagnostic?.clientRequestId || null,
              lastErrorAt: new Date(),
            }),
      },
    });

    return res.json({
      success: result.success,
      status: newStatus,
      message: result.message,
      error: result.error,
      errorCode: result.errorCode,
      upstreamStatus: result.upstreamStatus,
      graphError: result.diagnostic,
    });
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Failed to verify mailbox authentication");
    }
    return res.status(500).json({ error: err.message || "Failed to test incoming connection" });
  }
});

/**
 * POST /api/user/email-accounts/:id/test-outgoing
 * Test outgoing Graph OAuth send permission or SMTP connectivity
 */
userEmailAccountsRouter.post("/:id/test-outgoing", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.smtpPassCipher,
      acc.smtpPassIv,
      acc.smtpPassAuthTag
    );

    const result: any = oauth
      ? await MailOAuthService.testOutgoingOAuth(acc, oauth)
      : await UserMailClientService.testSmtp({
          host: acc.smtpHost,
          port: acc.smtpPort,
          security: acc.smtpSecurity as any,
          user: acc.smtpUser || acc.username || acc.email,
          pass: password,
        });

    const newStatus = result.success
      ? "CONNECTED"
      : result.status ||
        (/auth/i.test(`${result.message} ${result.error || ""}`) ? "REAUTH_REQUIRED" : "SYNC_FAILED");
    const detailText = result.message + (result.error ? `: ${result.error}` : "");

    await prisma.userEmailAccount.update({
      where: { id },
      data: {
        status: newStatus,
        statusMessage: detailText.slice(0, 1000),
        lastTestedAt: new Date(),
        ...(result.success
          ? { lastErrorCode: null, lastErrorDetail: null, lastErrorRequestId: null, lastErrorAt: null }
          : {
              lastErrorCode: result.errorCode || result.diagnostic?.errorCode || "OUTGOING_TEST_FAILED",
              lastErrorDetail: detailText,
              lastErrorRequestId: result.diagnostic?.requestId || result.diagnostic?.clientRequestId || null,
              lastErrorAt: new Date(),
            }),
      },
    });

    return res.json({
      success: result.success,
      status: newStatus,
      message: result.message,
      error: result.error,
      errorCode: result.errorCode,
      upstreamStatus: result.upstreamStatus,
      graphError: result.diagnostic,
    });
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Failed to verify outgoing mail permissions");
    }
    return res.status(500).json({ error: err.message || "Failed to test SMTP connection" });
  }
});

/**
 * GET /api/user/email-accounts/:id/folders
 * List mapped mailbox folders (synced via Graph API for Microsoft or standard protocol folders)
 */
userEmailAccountsRouter.get("/:id/folders", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    const forceSync = String(req.query.sync || "") === "1";

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });
    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );

    if (!oauth) {
      return res.json({
        success: true,
        folders: [
          { id: "INBOX", folderKey: "INBOX", displayName: "Inbox", unreadCount: 0, totalCount: 0 },
          { id: "Sent", folderKey: "Sent", displayName: "Sent", unreadCount: 0, totalCount: 0 },
          { id: "Drafts", folderKey: "Drafts", displayName: "Drafts", unreadCount: 0, totalCount: 0 },
          { id: "Trash", folderKey: "Trash", displayName: "Trash", unreadCount: 0, totalCount: 0 },
          { id: "Spam", folderKey: "Spam", displayName: "Spam / Junk", unreadCount: 0, totalCount: 0 },
        ],
      });
    }

    const result = await MailOAuthService.listFoldersOAuth(acc, oauth, { forceSync });
    if (!result.success) {
      return sendMailAdapterFailure(res, result, "Failed to list mailbox folders");
    }

    return res.json(result);
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to retrieve folders" });
  }
});

/**
 * POST /api/user/email-accounts/:id/sync
 * Trigger explicit incremental or full synchronization for a mailbox folder
 */
userEmailAccountsRouter.post("/:id/sync", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    const folder = String(req.body?.folder || req.query?.folder || "INBOX");
    const page = Math.max(1, parseInt(String(req.body?.page || req.query?.page || "1"), 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(String(req.body?.limit || "25"), 10) || 25));
    const fullResync = Boolean(req.body?.fullResync);
    const syncMode = req.body?.mode === "older" ? "older" : "incremental";

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });
    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );

    let result: any;
    if (oauth) {
      result = await MailOAuthService.fetchMessagesOAuth(acc, oauth, {
        folder,
        page,
        limit,
        syncMode,
        fullResync,
      });
    } else {
      result = await UserMailClientService.fetchMessages(
        {
          protocol: acc.incomingProtocol as any,
          host: acc.incomingHost,
          port: acc.incomingPort,
          security: acc.incomingSecurity as any,
          user: acc.username || acc.email,
          pass: password,
        },
        { folder, page, limit }
      );
      if (result.success) {
        await MailCacheService.upsertFolderMessages({
          acc,
          folderKey: normalizeCanonicalFolderKey(folder),
          remoteTotal: result.total,
          items: result.messages || [],
        });
      }
    }

    if (!result.success) {
      return sendMailAdapterFailure(res, result, "Mailbox synchronization failed");
    }

    return res.json(result);
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to synchronize mailbox" });
  }
});

/**
 * POST /api/user/email-accounts/:id/send-test
 * Send a single controlled test email from user's account
 */
userEmailAccountsRouter.post("/:id/send-test", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    const { testRecipient } = req.body;

    const targetRecipient = testRecipient || req.user?.email;
    if (!targetRecipient || !targetRecipient.includes("@")) {
      return res.status(400).json({ error: "A valid recipient email address is required for test email." });
    }

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.smtpPassCipher,
      acc.smtpPassIv,
      acc.smtpPassAuthTag
    );

    const testMailBody = {
      to: targetRecipient,
      subject: `[MASTERHRMS Test] Email Account Verification for ${acc.email}`,
      body: `Hello,\n\nThis is a verified test email sent from your configured email account (${acc.email}) on MASTERHRMS.\nTimestamp: ${new Date().toISOString()}`,
    };

    const result = oauth
      ? await MailOAuthService.sendOAuthMail(acc, oauth, testMailBody)
      : await UserMailClientService.sendSmtp(
          {
            host: acc.smtpHost,
            port: acc.smtpPort,
            security: acc.smtpSecurity as any,
            user: acc.smtpUser || acc.username || acc.email,
            pass: password,
            fromName: acc.fromName || acc.displayName || acc.email,
            fromEmail: acc.email,
          },
          testMailBody
        );

    if (!result.success) {
      if (oauth) {
        return sendMailAdapterFailure(res, result, "Failed to dispatch test email");
      }
      return res.status(500).json({
        success: false,
        error: result.error || "Failed to dispatch test email",
        code: "TEST_EMAIL_FAILED",
      });
    }

    return res.json({
      success: true,
      message: `Test email dispatched successfully to ${targetRecipient}`,
      messageId: result.messageId,
    });
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to send test email" });
  }
});

/**
 * GET /api/user/email-accounts/:id/messages
 * Sync & fetch messages from mailbox
 */
userEmailAccountsRouter.get("/:id/messages", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    const folder = (req.query.folder as string) || "INBOX";
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || "25", 10) || 25));
    const search = String(req.query.q || req.query.search || "").trim();
    const filter = String(req.query.filter || "all").toLowerCase();
    const category = String(req.query.category || "").toLowerCase();
    const label = String(req.query.label || "").trim();
    const fullResync = String(req.query.fullResync || "") === "1";

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const canonicalFolder = normalizeCanonicalFolderKey(folder);
    const isVirtualFolder = ["Starred", "Important", "Unread", "All", "Snoozed"].includes(canonicalFolder);
    const hasOperatorSearch = /\b(from|to|subject|filename|label|category|has|is|after|before):/i.test(search);

    if (isVirtualFolder || label || (category && canonicalFolder === "INBOX" && category !== "all") || hasOperatorSearch) {
      // For virtual views, label filters, category tabs, or operator queries, read from the multi-tenant DB cache first
      if (!fullResync) {
        const cached = await MailCacheService.queryMessages({
          acc,
          folderKey: canonicalFolder,
          page,
          limit,
          q: search,
          filter,
          category: category !== "all" ? category : undefined,
          label: label || undefined,
        });
        if (cached && (cached.messages.length > 0 || isVirtualFolder || label || hasOperatorSearch || (category && category !== "primary"))) {
          return res.json({
            success: true,
            accountStatus: acc.status || "CONNECTED",
            ...cached,
            hasOlderRemote: cached.hasMore,
          });
        }
      }
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );

    let result: any;
    if (oauth) {
      result = await MailOAuthService.fetchMessagesOAuth(acc, oauth, {
        folder,
        page,
        limit,
        search,
        filter,
        fullResync,
      });
    } else {
      result = await UserMailClientService.fetchMessages(
        {
          protocol: acc.incomingProtocol as any,
          host: acc.incomingHost,
          port: acc.incomingPort,
          security: acc.incomingSecurity as any,
          user: acc.username || acc.email,
          pass: password,
        },
        { folder, page, limit, search }
      );
      if (result.success) {
        await MailCacheService.upsertFolderMessages({
          acc,
          folderKey: normalizeCanonicalFolderKey(folder),
          remoteTotal: result.total,
          items: result.messages || [],
        });
        const cachedView = await MailCacheService.queryMessages({
          acc,
          folderKey: normalizeCanonicalFolderKey(folder),
          page,
          limit,
          q: search,
          filter,
          category: category && category !== "all" ? category : undefined,
          label: label || undefined,
          remoteTotalOverride: !search && !label && (!category || category === "all") && filter === "all" ? result.total : undefined,
        });
        if (cachedView && cachedView.messages.length > 0) {
          result.messages = cachedView.messages;
          result.total = cachedView.total;
          result.totalPages = cachedView.totalPages;
          result.hasMore = cachedView.hasMore;
        } else if (filter === "unread" && Array.isArray(result.messages)) {
          result.messages = result.messages.filter((m: any) => m.unread);
        } else if (filter === "starred" && Array.isArray(result.messages)) {
          result.messages = result.messages.filter((m: any) => m.starred || m.isStarred);
        } else if (filter === "has_attachments" && Array.isArray(result.messages)) {
          result.messages = result.messages.filter((m: any) => m.hasAttachments);
        }
      }
    }

    if (!result.success) {
      return sendMailAdapterFailure(res, result, "Failed to retrieve messages from mail server");
    }

    return res.json(result);
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to fetch mailbox messages" });
  }
});

/**
 * POST /api/user/email-accounts/:id/messages/bulk
 * Perform bulk or single mailbox mutations (mark_read, mark_unread, star, unstar, trash, delete, archive, move)
 */
userEmailAccountsRouter.post("/:id/messages/bulk", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    const action = String(req.body?.action || "").toLowerCase();
    const folder = String(req.body?.folder || "INBOX");
    const targetFolder = req.body?.targetFolder ? String(req.body.targetFolder) : undefined;
    const label = req.body?.label ? String(req.body.label) : req.body?.labelId ? String(req.body.labelId) : undefined;
    const snoozedUntil = req.body?.snoozedUntil ? String(req.body.snoozedUntil) : undefined;
    const uids: string[] = Array.isArray(req.body?.uids)
      ? req.body.uids.map((u: any) => String(u).trim()).filter(Boolean).slice(0, 100)
      : [];

    const allowedActions = new Set([
      "mark_read",
      "mark_unread",
      "star",
      "unstar",
      "mark_important",
      "unmark_important",
      "trash",
      "delete",
      "restore",
      "archive",
      "report_spam",
      "not_spam",
      "apply_label",
      "remove_label",
      "snooze",
      "move",
    ]);
    if (!allowedActions.has(action) || uids.length === 0) {
      return res.status(400).json({ error: "Valid action and non-empty uids array are required." });
    }

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });
    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );

    let result: any;
    if (oauth) {
      result = await MailOAuthService.mutateMessagesOAuth(acc, oauth, {
        uids,
        folder,
        action: action as any,
        targetFolder,
        label,
        snoozedUntil,
      });
    } else {
      result = await UserMailClientService.mutateMessages(
        {
          protocol: acc.incomingProtocol as any,
          host: acc.incomingHost,
          port: acc.incomingPort,
          security: acc.incomingSecurity as any,
          user: acc.username || acc.email,
          pass: password,
        },
        { uids, folder, action: action as any, targetFolder }
      );
      if (result.success) {
        await MailCacheService.applyLocalMutation({
          accountId: acc.id,
          tenantId: acc.tenantId,
          userId: acc.userId,
          uids,
          action: action as any,
          targetFolder,
          label,
          snoozedUntil,
        });
      }
    }

    if (!result.success) {
      return sendMailAdapterFailure(res, result, result.error || "Failed to update messages");
    }

    return res.json({ success: true, action, affected: result.affected || uids.length });
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to perform bulk message action" });
  }
});

/**
 * GET /api/user/email-accounts/:id/messages/:uid/attachments/:attachmentId
 * Download or inline-preview an email attachment securely
 */
userEmailAccountsRouter.get("/:id/messages/:uid/attachments/:attachmentId", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id, uid, attachmentId } = req.params;
    const folder = (req.query.folder as string) || "INBOX";
    const wantInline = String(req.query.inline || "") === "1";

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });
    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );

    const result = oauth
      ? await MailOAuthService.fetchAttachmentOAuth(acc, oauth, uid, attachmentId, folder)
      : await UserMailClientService.fetchMessageAttachment(
          {
            protocol: acc.incomingProtocol as any,
            host: acc.incomingHost,
            port: acc.incomingPort,
            security: acc.incomingSecurity as any,
            user: acc.username || acc.email,
            pass: password,
          },
          uid,
          attachmentId,
          folder
        );

    if (!result.success || !result.attachment) {
      return sendMailAdapterFailure(res, result, result.error || "Attachment not found");
    }

    const att = result.attachment;
    const safeName = String(att.filename || "attachment")
      .replace(/[/\\?%*:|"<>]/g, "_")
      .replace(/[\r\n]/g, "")
      .slice(0, 180);
    const mimeLow = String(att.contentType || "application/octet-stream").toLowerCase().split(";")[0].trim();
    const dispositionType = wantInline && SAFE_INLINE_MIME_TYPES.has(mimeLow) ? "inline" : "attachment";

    res.setHeader("Content-Type", mimeLow || "application/octet-stream");
    res.setHeader("Content-Disposition", `${dispositionType}; filename="${safeName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.send(att.content);
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to fetch attachment" });
  }
});

/**
 * GET /api/user/email-accounts/:id/messages/:uid
 * Fetch message body content
 */
userEmailAccountsRouter.get("/:id/messages/:uid", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id, uid } = req.params;
    const folder = (req.query.folder as string) || "INBOX";

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.incomingPassCipher,
      acc.incomingPassIv,
      acc.incomingPassAuthTag
    );

    const result = oauth
      ? await MailOAuthService.fetchMessageDetailOAuth(acc, oauth, uid, folder)
      : await UserMailClientService.fetchMessageDetail(
          {
            protocol: acc.incomingProtocol as any,
            host: acc.incomingHost,
            port: acc.incomingPort,
            security: acc.incomingSecurity as any,
            user: acc.username || acc.email,
            pass: password,
          },
          uid,
          folder
        );

    if (!result.success) {
      return sendMailAdapterFailure(res, result, "Failed to retrieve message detail");
    }

    // Persist parsed detail into DB cache for password IMAP/POP3 too (safe no-op if unavailable)
    if (result.message && !oauth) {
      await MailCacheService.persistMessageDetail({
        accountId: acc.id,
        tenantId: acc.tenantId,
        userId: acc.userId,
        uid,
        text: result.message.text,
        html: result.message.html,
        rawHeadersText: result.message.rawHeadersText,
        internetMessageId: result.message.internetMessageId,
        attachments: result.message.attachments,
      });
    }

    let icsText: string | undefined;
    const rawPayloads = Array.isArray((result.message as any)?.attachmentPayloads)
      ? (result.message as any).attachmentPayloads
      : [];
    for (const att of rawPayloads) {
      if (
        /\.ics$/i.test(String(att?.filename || "")) ||
        /text\/calendar|application\/ics/i.test(String(att?.contentType || ""))
      ) {
        if (Buffer.isBuffer(att?.content)) {
          icsText = att.content.toString("utf8");
          break;
        }
        if (typeof att?.content === "string") {
          icsText = att.content;
          break;
        }
      }
    }

    const cleanMessage: any = result.message ? { ...result.message } : undefined;
    if (cleanMessage && "attachmentPayloads" in cleanMessage) {
      delete cleanMessage.attachmentPayloads;
    }
    if (cleanMessage) {
      cleanMessage.calendarInvite = detectCalendarInviteInEmail({
        subject: cleanMessage.subject,
        from: cleanMessage.from,
        text: cleanMessage.text,
        html: cleanMessage.html,
        icsText,
        attachments: cleanMessage.attachments,
      });
    }

    return res.json(cleanMessage);
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      const cached = await prisma.userEmailMessage
        .findFirst({
          where: { accountId: req.params.id, userId: req.user?.id || req.user?.userId, tenantId: req.user?.tenantId, externalMessageId: req.params.uid },
        })
        .catch(() => null);
      if (cached && (cached.bodyHtml || cached.bodyText)) {
        return res.json({
          uid: cached.externalMessageId,
          subject: cached.subject,
          from: cached.fromFormatted || cached.fromAddress || "",
          to: Array.isArray(cached.toRecipients) ? cached.toRecipients.join(", ") : "",
          cc: Array.isArray(cached.ccRecipients) ? cached.ccRecipients.join(", ") : undefined,
          date: cached.receivedAt ? cached.receivedAt.toISOString() : cached.createdAt.toISOString(),
          unread: !cached.isRead,
          isRead: cached.isRead,
          starred: cached.isStarred,
          isStarred: cached.isStarred,
          text: cached.bodyText || "",
          html: cached.bodyHtml || "",
          rawHeadersText: cached.rawHeadersText || "",
          internetMessageId: cached.internetMessageId || undefined,
          attachments: Array.isArray(cached.attachmentsJson) ? cached.attachmentsJson : [],
          cachedFallback: true,
        });
      }
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to fetch message detail" });
  }
});

/**
 * POST /api/user/email-accounts/:id/send
 * Compose and send an email (JSON or multipart/form-data with up to 5 file attachments, Cc & Bcc)
 */
userEmailAccountsRouter.post("/:id/send", maybeParseMailMultipart, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id || req.user?.userId;
    const tenantId = req.user?.tenantId;
    const { id } = req.params;
    const { to, recipients, cc, bcc, subject, body, content, inReplyTo } = req.body;

    const toList = parseRecipientField(recipients && recipients.length > 0 ? recipients : to);
    const ccList = parseRecipientField(cc);
    const bccList = parseRecipientField(bcc);

    if (toList.length === 0) {
      return res.status(400).json({ error: "At least one recipient email is required", code: "RECIPIENT_REQUIRED" });
    }

    const uploadedFiles = Array.isArray((req as any).files) ? ((req as any).files as Express.Multer.File[]) : [];
    const totalAttachmentBytes = uploadedFiles.reduce((sum, f) => sum + (f.size || f.buffer?.length || 0), 0);
    if (totalAttachmentBytes > 20 * 1024 * 1024) {
      return res.status(400).json({ error: "Combined email attachments must be 20 MB or smaller." });
    }
    const attachments: OutboundEmailAttachment[] = uploadedFiles.map((f) => ({
      filename: f.originalname || "attachment",
      content: f.buffer,
      contentType: f.mimetype || "application/octet-stream",
    }));

    const acc = await prisma.userEmailAccount.findFirst({
      where: { id, userId, tenantId },
    });

    if (!acc) {
      return res.status(404).json({ error: "Email account not found" });
    }

    const entCheck = await assertAccountAddonEntitled(req, acc);
    if (!entCheck.entitled) {
      return res.status(403).json({
        error: entCheck.reason,
        code: "ADDON_NOT_ENTITLED",
        requiredAddon: entCheck.requiredAddon,
      });
    }

    const { plain: password, oauth } = await resolveMailOAuthPayloadForAccount(
      acc,
      acc.smtpPassCipher,
      acc.smtpPassIv,
      acc.smtpPassAuthTag
    );

    const sendPayload = {
      to: toList,
      ...(ccList.length > 0 ? { cc: ccList } : {}),
      ...(bccList.length > 0 ? { bcc: bccList } : {}),
      ...(inReplyTo ? { inReplyTo: String(inReplyTo) } : {}),
      subject: subject || "No Subject",
      body: body || content || "",
      ...(attachments.length > 0 ? { attachments } : {}),
    };

    const result = oauth
      ? await MailOAuthService.sendOAuthMail(acc, oauth, sendPayload)
      : await UserMailClientService.sendSmtp(
          {
            host: acc.smtpHost,
            port: acc.smtpPort,
            security: acc.smtpSecurity as any,
            user: acc.smtpUser || acc.username || acc.email,
            pass: password,
            fromName: acc.fromName || acc.displayName || acc.email,
            fromEmail: acc.email,
          },
          sendPayload
        );

    if (!result.success) {
      if (oauth) {
        return sendMailAdapterFailure(res, result, "Outbound email delivery failed");
      }
      return res.status(500).json({
        success: false,
        error: result.error || "Outbound email delivery failed",
        code: "MAIL_DELIVERY_FAILED",
      });
    }

    return res.json({
      success: true,
      messageId: result.messageId,
      accepted: result.accepted,
      to: toList,
      sender: acc.email,
    });
  } catch (err: any) {
    if (err?.code?.startsWith("MAIL_")) {
      return sendMailAdapterFailure(res, err, "Mailbox authentication expired or requires reconnection");
    }
    return res.status(500).json({ error: err.message || "Failed to dispatch email" });
  }
});
