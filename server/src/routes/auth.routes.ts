import {
  sendTwoFactorOtpEmail,
  sendPasswordResetEmail,
  sendEmailVerificationEmail,
  sendWelcomeEmail,
  sendPasswordChangedEmail,
  sendTwoFactorSecurityEmail,
  sendTrialActivatedEmail,
} from "../lib/email";
import { EmailOutboxService } from "../services/email-outbox.service";
import { createOrReplaceOtp, verifyOtpCode, checkResendEligibility, maskEmail, OTP_EXPIRY_MINUTES } from "../lib/otp";
import { STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE } from "../lib/password-policy";
import { buildPhoneLookupCandidates } from "../lib/auth-identifier";
import { SETTING_GROUP_ALUMNI_ACCESS, buildAlumniAccessKey } from "../services/alumni-lms.service";

async function hasActiveAlumniPortalAccess(tenantId: string | null | undefined, userId: string | null | undefined): Promise<boolean> {
  if (!tenantId || !userId || !prisma?.setting?.findFirst) return false;
  try {
    const row = await prisma.setting.findFirst({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: SETTING_GROUP_ALUMNI_ACCESS,
        key: buildAlumniAccessKey(userId),
      },
      select: { valueJson: true },
    });
    const val = row?.valueJson as any;
    return Boolean(
      val === true ||
        val?.alumniPortalEnabled === true ||
        val?.alumniReadOnly === true ||
        val?.enabled === true
    );
  } catch {
    return false;
  }
}
import { ERP_MODULES } from "../lib/erp-modules";
import { CORE_MODULES, resolveCoreModuleKey } from "../lib/core-modules";
import { matchesPermissionCode } from "../lib/permission-matcher";
import { checkPartnerLoginApproval } from "../services/partner-portal-auth.service";
import { resolveTenantCoreModules, expandEnabledModuleKeys, getGlobalCoreModuleSettings, type ResolvedCoreModuleState } from "../services/core-modules.service";
import { resolveUserRoleDashboardContext } from "../services/workspace-role-modes.service";
import { resolveOnboardingGateForUser } from "../services/tenant-onboarding.service";
import { Router, Request, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getUploadsRoot } from "../services/media/media.service";
import { z } from "zod";
import speakeasy from "speakeasy";
import QRCode from "qrcode";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
const prisma = rawPrisma || proxiedPrisma;
import {
  generateToken,
  issueHybridSessionToken,
  generateMfaToken,
  verifyMfaToken,
  verifyToken,
} from "../lib/jwt";
import {
  verifyPasswordQueued,
  hashPasswordQueued,
  isLegacyBcryptHash,
  PasswordQueueOverloadedError,
} from "../lib/password-worker-pool";
import {
  decryptPqcLoginEnvelope,
  getPqcHandshakeDescriptor,
  isPqcEnvelopeShape,
  PQC_PROTOCOL_VERSION,
  PQC_KEM_ALGORITHM,
  PQC_SIG_ALGORITHM,
  PQC_KDF_ALGORITHM,
  PQC_ENVELOPE_CIPHER,
} from "../lib/pqc-crypto";
import * as loginProtection from "../lib/login-protection";
import * as securityHardeningMiddleware from "../middleware/security-hardening.middleware";
const { authCredentialRateLimiter, sensitiveEndpointLimiter } = securityHardeningMiddleware;
let publicApiRateLimiter: (req: Request, res: Response, next: (err?: any) => void) => any = (
  _req,
  _res,
  next
) => next();
try {
  const candidate = (securityHardeningMiddleware as any).publicApiRateLimiter;
  if (typeof candidate === "function") {
    publicApiRateLimiter = candidate;
  }
} catch {
  // Partial vi.mock in isolated unit tests that only stub credential limiters
}
import { recordLoginHistory } from "../services/login-history.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { checkTenantIpAccess } from "../services/tenant-ip-restriction.service";
import { createDeviceSession, getActiveSessions, revokeSession, revokeAllSessions, hashRefreshToken, rotateRefreshToken, rotateRefreshTokenByHash, parseSessionIdFromRefreshToken } from "../services/device-session.service";
import { getWorkspacePolicy, assertWorkspaceActive } from "../services/workspace-policy.service";
import { setAuthCookies, clearAuthCookies } from "../lib/auth-cookies";
import { getJwtSecret } from "../lib/crypto-config";
import { isOriginAllowed } from "../lib/cors-origin";
import { isTokenRevokedInSecurityCache, revokeTokenInSecurityCache } from "../lib/security-cache";
import { R2TenantStorageService } from "../services/storage/r2-tenant-storage.service";
import { provisionTenantWithTrial } from "../lib/tenant-provisioning";
import { ensureHrmPermissionsSeeded } from "../lib/hrm-permissions-catalog";
import { resolveDefaultSignupPlan, syncTenantEntitlementsAndRoles } from "../services/tenant-lifecycle-sync.service";
import {
  resolveHostContext,
  validateWorkspaceSlug,
  suggestWorkspaceSlug,
  getWorkspaceUrl,
  getCustomDomainUrl,
  getBaseDomain,
  getRootUrl,
  getEffectiveRequestHost,
} from "../lib/workspace-host";
import { requireAuth, requireSuperAdmin, AuthRequest, invalidateAuthCache, isWorkspaceUserDisabled, isDeviceUidRevoked } from "../middleware/auth";
import {
  buildAuthMeCacheKey,
  getCachedAuthMe,
  setCachedAuthMe,
  invalidateAuthMeCache,
} from "../lib/auth-me-cache";
import { invalidateChatProfileCache } from "./chat.routes";
import { SettingsService } from "../services/settings/settings.service";
import { OAuthFactory, LINKABLE_OAUTH_PROVIDERS, MOBILE_OAUTH_ALLOWED_REDIRECT } from "../services/factories/oauth.factory";
import { TwoFactorService, generateRandomBackupCodes } from "../modules/two-factor-auth/two-factor.service";
import * as turnstileMiddleware from "../middleware/turnstile.middleware";
const { requireTurnstile } = turnstileMiddleware;
import { ZeroTrustSsoService } from "../services/zero-trust-sso.service";
import { PushSubscriptionStore } from "../services/push-subscription.store";
import { AuditService } from "../services/audit.service";
import { redactAuditPayload } from "../lib/audit-redaction";

function extractAuditClientIp(req: any): string | null {
  const fwd =
    typeof req?.headers?.["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : "";
  const raw = fwd || req?.ip || req?.socket?.remoteAddress || "";
  return raw ? raw.replace(/^::ffff:/, "").slice(0, 45) : null;
}

function emitAuthRouteAudit(
  req: any,
  params: {
    tenantId?: string | null;
    actorId?: string | null;
    actorEmail?: string | null;
    action: string;
    category: "auth" | "mfa" | "session" | "rbac" | "tenant_config" | "security_failure" | "admin";
    outcome: "SUCCESS" | "FAILURE" | "DENIED";
    severity?: "info" | "warn" | "high" | "critical";
    entityType?: string;
    entityId?: string | null;
    metadata?: Record<string, any>;
  }
): void {
  if (typeof (AuditService as any)?.logSecurityEvent !== "function") return;
  void (AuditService as any)
    .logSecurityEvent({
      ...params,
      ipAddress: extractAuditClientIp(req),
      userAgent: typeof req?.headers?.["user-agent"] === "string" ? req.headers["user-agent"] : null,
    })
    .catch(() => {});
}
import {
  getPublicSignupStatus,
  requestPublicRegistrationOtp,
  verifyPublicRegistrationOtp,
  submitPublicRegistration,
} from "../services/public-registration.service";

export { OAuthFactory, invalidateAuthMeCache };
export const authRouter = Router();

// P1-AUTH-011: authCredentialRateLimiter is [authCredentialIpBurstLimiter, authCredentialAccountLimiter];
// split cleanly so unwrapPqcAuthEnvelope runs BETWEEN IP-burst and per-account rate limiters!
const authIpBurstGuard =
  Array.isArray(authCredentialRateLimiter) && typeof authCredentialRateLimiter[0] === "function"
    ? authCredentialRateLimiter[0]
    : (_req: any, _res: any, next: any) => next();

const authAccountGuard =
  Array.isArray(authCredentialRateLimiter) && typeof authCredentialRateLimiter[1] === "function"
    ? authCredentialRateLimiter[1]
    : (_req: any, _res: any, next: any) => next();

/**
 * P0-AUTH-001: Resolves a strictly validated application origin for password reset,
 * email verification, and login links. Never trusts arbitrary attacker Origin/Referer headers.
 */
export function resolveTrustedAppOrigin(req: Request, fallbackUrl?: string): string {
  const defaultFallback = (() => {
    if (fallbackUrl && fallbackUrl.trim()) {
      try {
        return new URL(fallbackUrl.trim()).origin;
      } catch {}
    }
    const envOrigin = (process.env.FRONTEND_URL || process.env.APP_URL || "").trim().replace(/\/+$/, "");
    if (envOrigin) {
      try {
        return new URL(envOrigin).origin;
      } catch {}
    }
    const host = getEffectiveRequestHost(req.headers);
    const proto =
      req.secure ||
      String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim() === "https" ||
      process.env.NODE_ENV === "production"
        ? "https"
        : "http";
    if (host) {
      const hostCandidate = `${proto}://${host}`;
      try {
        const parsedHost = new URL(hostCandidate);
        if (
          isOriginAllowed(parsedHost.origin) ||
          OAuthFactory.sanitizeReturnOrigin(parsedHost.origin, "") === parsedHost.origin
        ) {
          return parsedHost.origin;
        }
      } catch {}
    }
    return getRootUrl().replace(/\/+$/, "");
  })();

  const candidates: string[] = [];
  if (typeof req.headers.origin === "string" && req.headers.origin.trim()) {
    candidates.push(req.headers.origin.trim());
  }
  if (typeof req.headers.referer === "string" && req.headers.referer.trim()) {
    try {
      candidates.push(new URL(req.headers.referer.trim()).origin);
    } catch {
      // Malformed Referer header is safely ignored
    }
  }

  for (const candidate of candidates) {
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") continue;
      const sanitized = OAuthFactory.sanitizeReturnOrigin(parsed.origin, "");
      if (sanitized && sanitized === parsed.origin) {
        return sanitized;
      }
      if (isOriginAllowed(parsed.origin)) {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }

  return defaultFallback;
}

interface TenantAuthSecurityControls {
  require2faSignIn: boolean;
  allowGoogleSso: boolean;
  enforce2faForAdmins: boolean;
  enforce2faForAllUsers: boolean;
  allowedAuthMethods: string[];
  zeroTrustPolicyConfigured: boolean;
  sessionTimeoutMinutes?: number;
}

async function loadTenantAuthSecurityControls(
  tenantId: string | null | undefined
): Promise<TenantAuthSecurityControls | null> {
  if (!tenantId) return null;
  let require2faSignIn = false;
  let allowGoogleSso = true;
  let enforce2faForAdmins = false;
  let enforce2faForAllUsers = false;
  let allowedAuthMethods: string[] = ["password", "sso", "api_key", "passkey"];
  let zeroTrustPolicyConfigured = false;
  let sessionTimeoutMinutes: number | undefined;

  try {
    if (typeof (prisma as any)?.payrollApprovalGuardrail?.findUnique === "function") {
      const guardrail = await (prisma as any).payrollApprovalGuardrail
        .findUnique({ where: { tenantId } })
        .catch(() => null);
      if (guardrail) {
        if (guardrail.require2faSignIn === true) require2faSignIn = true;
        if (guardrail.allowGoogleSso === false) allowGoogleSso = false;
        if (typeof guardrail.idleLogoutMinutes === "number" && guardrail.idleLogoutMinutes > 0) {
          sessionTimeoutMinutes = guardrail.idleLogoutMinutes;
        }
      }
    }
  } catch {}

  try {
    if (typeof (prisma as any)?.setting?.findFirst === "function") {
      const ztPolicy = await ZeroTrustSsoService.getSecurityPolicy(tenantId).catch(() => null);
      if (ztPolicy && ztPolicy.updatedAt) {
        zeroTrustPolicyConfigured = true;
        enforce2faForAdmins = Boolean(ztPolicy.enforce2faForAdmins);
        enforce2faForAllUsers = Boolean(ztPolicy.enforce2faForAllUsers);
        if (Array.isArray(ztPolicy.allowedAuthMethods) && ztPolicy.allowedAuthMethods.length > 0) {
          allowedAuthMethods = ztPolicy.allowedAuthMethods;
        }
        if (typeof ztPolicy.sessionTimeoutMinutes === "number" && ztPolicy.sessionTimeoutMinutes > 0) {
          sessionTimeoutMinutes = sessionTimeoutMinutes
            ? Math.min(sessionTimeoutMinutes, ztPolicy.sessionTimeoutMinutes)
            : ztPolicy.sessionTimeoutMinutes;
        }
      }
    }
  } catch {}

  return {
    require2faSignIn,
    allowGoogleSso,
    enforce2faForAdmins,
    enforce2faForAllUsers,
    allowedAuthMethods,
    zeroTrustPolicyConfigured,
    sessionTimeoutMinutes,
  };
}

function isAdminLikeRoleList(roles: string[]): boolean {
  return roles.some((r) => {
    const norm = String(r || "").toLowerCase().trim();
    return (
      norm === "super_admin" ||
      norm === "tenant_admin" ||
      norm === "workspace_admin" ||
      norm === "hr_admin" ||
      norm === "admin" ||
      norm === "owner" ||
      norm.includes("admin")
    );
  });
}

// POST /api/auth/mobile-attestation/challenge
// Issues a short-lived (120s), single-use, IP-bound attestation challenge for native mobile clients
const ALLOWED_MOBILE_ATTEST_ACTIONS = new Set([
  "login",
  "forgot_password",
  "verify_reset_otp",
  "resend_verification",
]);

authRouter.post("/mobile-attestation/challenge", ...authCredentialRateLimiter, (req: Request, res: Response) => {
  const userAgent = String(req.headers["user-agent"] || "");
  const isMobile =
    req.headers["x-client-platform"] === "mobile" ||
    req.headers["x-mobile-app"] === "true" ||
    userAgent.includes("MasterHRMS-Mobile") ||
    userAgent.includes("Expo");

  if (!isMobile) {
    return res.status(403).json({
      error: "Mobile attestation challenge is restricted to native mobile clients.",
      code: "MOBILE_CLIENT_REQUIRED",
    });
  }

  const action = String(req.body?.action || "login").trim().toLowerCase();
  if (!ALLOWED_MOBILE_ATTEST_ACTIONS.has(action)) {
    return res.status(400).json({
      error: "Unsupported attestation action.",
      code: "INVALID_ATTESTATION_ACTION",
    });
  }

  const rawIp =
    (req.headers["cf-connecting-ip"] as string) ||
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress ||
    "127.0.0.1";
  const clientIp = rawIp.trim().replace(/^::ffff:/, "");

  if (!Object.keys(turnstileMiddleware).includes("issueMobileAttestationChallenge")) {
    return res.status(503).json({
      error: "Mobile attestation challenge service unavailable.",
      code: "ATTESTATION_UNAVAILABLE",
    });
  }

  const issued = turnstileMiddleware.issueMobileAttestationChallenge({
    clientIp,
    action,
    path: typeof req.body?.path === "string" ? req.body.path.slice(0, 120) : undefined,
  });

  res.setHeader("Cache-Control", "no-store");
  return res.json({
    success: true,
    ...issued,
  });
});

function unwrapPqcAuthEnvelope(req: any, res: Response, next: () => void) {
  const envelope = req.body?.pqcEnvelope;
  if (!envelope) return next();
  if (!isPqcEnvelopeShape(envelope)) {
    return res.status(400).json({
      error: "Invalid Post-Quantum encrypted authentication envelope.",
      code: "INVALID_PQC_ENVELOPE",
    });
  }
  try {
    const decrypted = decryptPqcLoginEnvelope(envelope);
    const { pqcEnvelope: _discard, ...outerFields } = req.body || {};
    req.body = {
      ...outerFields,
      ...decrypted.payload,
    };
    req.pqcTransport = {
      verified: true,
      protocol: PQC_PROTOCOL_VERSION,
      kem: PQC_KEM_ALGORITHM,
      keyId: decrypted.keyId,
    };
    return next();
  } catch (err: any) {
    return res.status(400).json({
      error: err?.message || "Failed to decrypt Post-Quantum login envelope. Please retry.",
      code: "PQC_HANDSHAKE_RETRY",
    });
  }
}

// GET /api/auth/pqc/handshake
// Public ML-KEM-768 + ML-DSA-65 cryptographic parameters for hybrid Post-Quantum login envelopes
authRouter.get("/pqc/handshake", (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json(getPqcHandshakeDescriptor());
});

// GET /api/auth/pqc/status
// Cryptographic suite posture summary for Login Portal & security telemetry
authRouter.get("/pqc/status", (_req, res) => {
  const descriptor = getPqcHandshakeDescriptor();
  res.setHeader("Cache-Control", "no-store");
  return res.json({
    enabled: true,
    mode: "HYBRID_POST_QUANTUM",
    protocol: descriptor.protocol,
    algorithms: {
      keyEncapsulation: PQC_KEM_ALGORITHM,
      sessionSignature: PQC_SIG_ALGORITHM,
      passwordKdf: PQC_KDF_ALGORITHM,
      transportCipher: PQC_ENVELOPE_CIPHER,
      classicalFallback: "HS256 + HKDF-SHA256",
    },
    keyId: descriptor.keyId,
    hybridCompatibility: true,
    issuedAt: descriptor.issuedAt,
  });
});

// SEC-005: Re-export cryptographically secure backup code generator (uses crypto.randomInt)
export const generateBackupCodes = generateRandomBackupCodes;

export async function resolveEffectiveUserRoles(
  user: { id: string; email: string; roles: any[]; profile?: { fullName?: string | null; tenantId?: string | null } | null },
  tenantId?: string | null
): Promise<string[]> {
  const effectiveTenantId = tenantId || user.profile?.tenantId || null;
  const baseRoles = (user.roles || [])
    .filter((r: any) => !r?.tenantId || r?.role === "super_admin" || !effectiveTenantId || r.tenantId === effectiveTenantId)
    .map((r: any) => String(r.role || r));
  if (baseRoles.includes("super_admin")) return baseRoles;

  let isWorkspaceAdmin = false;
  let isHrManager = false;
  let isPayrollRole = false;
  let isRecruiterRole = false;
  let isManagerRole = false;
  let isCustomerRole = false;
  let isVendorRole = false;

  if (effectiveTenantId) {
    const assignment = await prisma.userRoleAssignment.findUnique({
      where: {
        userId_tenantId: {
          userId: user.id,
          tenantId: effectiveTenantId,
        },
      },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: { select: { code: true } } },
            },
          },
        },
      },
    });

    if (assignment?.role && assignment.role.isActive !== false) {
      const roleName = String(assignment.role.name || "").toLowerCase().trim();
      const permCodes = (assignment.role.permissions || []).map((rp: any) => String(rp?.permission?.code || ""));

      if (["workspace admin", "tenant admin", "organization admin", "administrator", "admin", "owner"].includes(roleName)) {
        isWorkspaceAdmin = true;
      } else if (
        ["hr manager", "hr admin", "hr administrator", "human resources", "hr executive", "people ops", "hr"].includes(roleName) ||
        permCodes.includes("hrm.employees.create") ||
        permCodes.includes("hrm.leave.approve")
      ) {
        isHrManager = true;
      } else if (["payroll manager", "payroll admin", "payroll officer", "finance & payroll", "finance payroll"].includes(roleName)) {
        isPayrollRole = true;
      } else if (["recruiter", "talent acquisition", "recruitment manager"].includes(roleName)) {
        isRecruiterRole = true;
      } else if (["manager", "team lead", "department head", "department manager"].includes(roleName)) {
        isManagerRole = true;
      } else if (["customer", "client", "customer portal"].includes(roleName)) {
        isCustomerRole = true;
      } else if (["vendor", "supplier", "vendor portal", "supplier portal"].includes(roleName)) {
        isVendorRole = true;
      }
    }
  }

  if (isWorkspaceAdmin || baseRoles.includes("tenant_admin") || baseRoles.includes("workspace_admin")) {
    const effective = baseRoles.filter((r) => r !== "hr_admin" && r !== "employee");
    if (!effective.includes("tenant_admin")) effective.push("tenant_admin");
    if (!effective.includes("admin")) effective.push("admin");
    if (!effective.includes("workspace_admin")) effective.push("workspace_admin");
    return effective;
  }

  if (isHrManager || baseRoles.includes("hr_admin") || baseRoles.includes("hr_manager") || baseRoles.includes("hr")) {
    const effective = baseRoles.filter((r) => r !== "employee");
    if (!effective.includes("hr_manager")) effective.push("hr_manager");
    if (!effective.includes("hr_admin")) effective.push("hr_admin");
    return effective;
  }

  if (isPayrollRole) {
    const effective = baseRoles.filter((r) => r !== "employee");
    if (!effective.includes("payroll_manager")) effective.push("payroll_manager");
    return effective;
  }

  if (isRecruiterRole) {
    const effective = baseRoles.filter((r) => r !== "employee");
    if (!effective.includes("recruiter")) effective.push("recruiter");
    return effective;
  }

  if (isManagerRole) {
    const effective = [...baseRoles];
    if (!effective.includes("manager")) effective.push("manager");
    return effective;
  }

  if (isCustomerRole) {
    return ["customer", "client"];
  }

  if (isVendorRole) {
    return ["vendor"];
  }

  return baseRoles.length > 0 ? baseRoles : ["employee"];
}

const registerSchema = z.object({
  email: z.string().trim().email("Please enter a valid work email address"),
  password: z.string().min(8, "Password must be at least 8 characters long"),
  confirmPassword: z.string().optional(),
  fullName: z.string().optional(),
  companyName: z.string().optional(),
  country: z.string().optional().default("India"),
  workspaceSlug: z.string().optional(),
  termsAccepted: z.boolean().optional(),
});

const loginSchema = z
  .object({
    email: z.string().trim().email().optional(),
    phone: z.string().trim().min(7).max(30).optional(),
    dialCode: z.string().trim().max(8).optional(),
    password: z.string().min(1),
  })
  .refine((data) => Boolean(data.email || data.phone), {
    message: "Please provide a valid work email or mobile number.",
  });

const forgotPasswordSchema = z.object({
  email: z.string().trim().email(),
});

const resetPasswordSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().optional(),
  token: z.string().optional(),
  newPassword: z.string().regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE),
  confirmPassword: z.string().optional(),
}).refine((data) => Boolean(data.code || data.token), {
  message: "Either verification code or reset token is required",
}).refine((data) => data.confirmPassword === undefined || data.newPassword === data.confirmPassword, {
  message: "Password and confirm password do not match",
  path: ["confirmPassword"],
});

const verifyEmailSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().optional(),
  token: z.string().optional(),
  companyName: z.string().optional(),
  slug: z.string().optional(),
}).refine((data) => Boolean(data.code || data.token), {
  message: "Either 6-digit verification code or verification token is required",
});

// GET /api/auth/public/tenant/resolve
authRouter.get("/public/tenant/resolve", publicApiRateLimiter, async (req, res) => {
  try {
    const rawHost = getEffectiveRequestHost(req.headers);
    const hostContext = (req as any).hostContext || resolveHostContext(rawHost);
    const requestedSlug = (req.query.slug as string) || (req.headers["x-tenant-slug"] as string) || (req.headers["x-tenant-id"] as string);

    let tenant: any = null;
    if (hostContext.type === "tenant") {
      tenant = (req as any).resolvedTenant || await prisma.tenant.findUnique({
        where: { slug: hostContext.slug.toLowerCase() },
        include: { subscription: { include: { plan: true } } }
      });
    } else if (requestedSlug) {
      tenant = await prisma.tenant.findFirst({
        where: {
          OR: [{ slug: requestedSlug.toLowerCase() }, { id: requestedSlug }]
        },
        include: { subscription: { include: { plan: true } } }
      });
    }

    if (!tenant) {
      return res.json({
        resolved: false,
        name: "Master ERP & HRMS",
        slug: "default",
        logoUrl: "/logo.webp",
        logoDark: "/white-logo.webp",
        faviconUrl: "/favicon.webp",
        primaryColor: "#FF6B00",
        timezone: "Asia/Kolkata",
        isWhiteLabeled: false,
      });
    }

    return res.json({
      resolved: true,
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      logoUrl: tenant.logoUrl || "/logo.webp",
      logoDark: "/white-logo.webp",
      faviconUrl: tenant.faviconUrl || "/favicon.webp",
      primaryColor: tenant.primaryColor || "#FF6B00",
      timezone: tenant.timezone || "Asia/Kolkata",
      isWhiteLabeled: true,
      subscription: {
        planName: tenant.subscription?.plan?.name || "Active Plan",
        status: tenant.subscription?.status || "active",
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/public/tenant-branding (alias for convenience)
authRouter.get("/public/tenant-branding", publicApiRateLimiter, async (req, res) => {
  return res.redirect("/api/auth/public/tenant/resolve");
});

// GET /api/auth/public/tenant/credentials
// SEC-004: Secured public tenant metadata endpoint.
// Never exposes administrator, HR, or employee email addresses or personal details publicly.
authRouter.get("/public/tenant/credentials", sensitiveEndpointLimiter, async (req, res) => {
  try {
    const rawHost = getEffectiveRequestHost(req.headers);
    const hostContext = (req as any).hostContext || resolveHostContext(rawHost);
    const requestedSlug = (req.query.slug as string) || (req.headers["x-tenant-slug"] as string) || (req.headers["x-tenant-id"] as string);

    let tenant: any = null;
    if (hostContext.type === "tenant") {
      tenant = (req as any).resolvedTenant || await prisma.tenant.findUnique({
        where: { slug: hostContext.slug.toLowerCase() },
        select: { id: true, name: true, slug: true },
      });
    } else if (requestedSlug) {
      tenant = await prisma.tenant.findFirst({
        where: {
          OR: [{ slug: requestedSlug.toLowerCase() }, { id: requestedSlug }],
        },
        select: { id: true, name: true, slug: true },
      });
    }

    return res.json({
      tenant: tenant
        ? {
          id: tenant.id,
          name: tenant.name,
          slug: tenant.slug,
        }
        : null,
      credentials: {
        tenantAdmin: null,
        hrAdmin: null,
        employee: null,
      },
    });
  } catch (error: any) {
    return res.status(500).json({ error: "Failed to resolve tenant metadata." });
  }
});

// FIX-041 (GAP-017 / GAP-032): Feature-flag status & verified 5-step public registration (strictly OFF by default)
authRouter.get("/signup-status", (_req, res) => {
  return res.json(getPublicSignupStatus());
});

// POST /api/auth/register/request-otp - Dispatch 6-digit verification OTP (anti-enumeration, 30s cooldown, default OFF)
authRouter.post("/register/request-otp", ...authCredentialRateLimiter, async (req, res) => {
  const result = await requestPublicRegistrationOtp(req.body);
  return res.status(result.status).json(result.body);
});

// POST /api/auth/register/verify-otp - Verify 6-digit OTP (5-attempt cap, 5m TTL) & issue single-use verification token
authRouter.post("/register/verify-otp", ...authCredentialRateLimiter, async (req, res) => {
  const result = await verifyPublicRegistrationOtp(req.body);
  return res.status(result.status).json(result.body);
});

// POST /api/auth/register - Gated strictly behind SELF_SERVICE_SIGNUP_ENABLED + OTP proof + server-side Turnstile
authRouter.post("/register", ...authCredentialRateLimiter, async (req, res) => {
  const clientIp =
    (req.headers["cf-connecting-ip"] as string) ||
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.ip ||
    req.socket?.remoteAddress;
  const headerToken = String(
    req.headers["cf-turnstile-response"] || req.headers["x-turnstile-token"] || ""
  ).trim();
  const result = await submitPublicRegistration(req.body, {
    clientIp,
    turnstileHeaderToken: headerToken || undefined,
  });
  if (result.body?.code === "CONSENT_REQUIRED") {
    return res.status(400).json(result.body);
  }
  return res.status(result.status).json(result.body);
});

// POST /api/auth/unlock
// Unlocks a session locked due to inactivity — enforces full /login protections (lockout, 2FA,
// email verification, active/non-terminated employee check, tenant IP & host binding).
const unlockSchema = z.object({
  email: z.string().trim().email().optional(),
  password: z.string().min(1),
});

authRouter.post(
  "/unlock",
  authIpBurstGuard,
  unwrapPqcAuthEnvelope,
  authAccountGuard,
  async (req: any, res: Response) => {
    try {
      const { email, password } = unlockSchema.parse(req.body || {});
      let userEmail = email?.toLowerCase().trim();

      // Only accept bearer-derived email if the JWT signature is cryptographically valid
      if (!userEmail && req.headers.authorization?.startsWith("Bearer ")) {
        try {
          const bearerToken = req.headers.authorization.slice(7).trim();
          const verified = verifyToken(bearerToken);
          if (verified?.email) {
            userEmail = String(verified.email).toLowerCase().trim();
          }
        } catch {
          // Invalid/expired bearer token cannot supply an unverified email
        }
      }

      if (!userEmail) {
        return res.status(400).json({ error: "Email is required to unlock session." });
      }

      req.body = {
        ...(req.body || {}),
        email: userEmail,
        password,
      };
      req._authFlowMode = "unlock";
      return await loginHandler(req, res);
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ error: err.errors[0].message });
      }
      return res.status(500).json({ error: err.message || "Failed to unlock session." });
    }
  }
);

const loginHandler = async (req: any, res: Response) => {
  try {
    const { email, phone, dialCode, password } = loginSchema.parse(req.body);
    let normalizedEmail = email ? email.toLowerCase().trim() : "";
    if (normalizedEmail === "tenentadmin@masterhrms.com") {
      normalizedEmail = "tenantadmin@masterhrms.com";
    }
    const phoneLookup = !normalizedEmail && phone ? buildPhoneLookupCandidates(phone, dialCode) : null;
    if (!normalizedEmail && !phoneLookup) {
      return res.status(400).json({ error: "Please enter a valid work email or mobile number." });
    }
    const lockoutKey = normalizedEmail || `phone:${phoneLookup!.canonicalE164}`;

    // PENTEST-005 (PT-AUTH-03) + P1-AUTH-011: Check distributed per-account lockout BEFORE DB/CPU work
    // Isolates brute-force attacks strictly to the targeted account without affecting other employees on the same NAT IP.
    const lockout = Object.keys(loginProtection).includes("checkAccountLockoutAsync")
      ? await loginProtection.checkAccountLockoutAsync(lockoutKey)
      : loginProtection.checkAccountLockout(lockoutKey);
    if (lockout.locked) {
      res.setHeader("Retry-After", String(lockout.retryAfterSeconds));
      emitAuthRouteAudit(req, {
        tenantId: null,
        actorEmail: normalizedEmail || null,
        action: "AUTH_LOCKOUT",
        category: "auth",
        outcome: "DENIED",
        severity: "high",
        entityType: "Auth",
        entityId: lockoutKey,
        metadata: { reason: "ACCOUNT_LOCKED", retryAfterSeconds: lockout.retryAfterSeconds },
      });
      return res.status(423).json({
        error: `Account temporarily locked due to repeated failed sign-in attempts. Please retry in ${lockout.retryAfterSeconds} seconds.`,
        code: "ACCOUNT_LOCKED",
        retryAfter: lockout.retryAfterSeconds,
      });
    }

    const rawHost = getEffectiveRequestHost(req.headers);
    const hostContext = (req as any).hostContext || resolveHostContext(rawHost);

    // 1. Super Admin Host/Portal isolation:
    // If a request originating from a tenant host or custom domain attempts to use the super portal, return 404 NOT_FOUND.
    if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
      const hasSuperPortalSignal =
        req.headers["x-auth-portal"] === "super" || req.body.portal === "super";
      if (hasSuperPortalSignal) {
        return res.status(404).json({
          error: "Not Found",
          code: "NOT_FOUND",
        });
      }
    }

    // PERF-002: Lightweight indexed lookup first (avoid 4-way JOINs until password succeeds)
    let authCandidate: { id: string; email: string; passwordHash: string } | null = null;
    let ambiguousPhoneMatch = false;

    if (normalizedEmail) {
      authCandidate = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true, email: true, passwordHash: true },
      });
    } else if (phoneLookup) {
      const requestedSlug = String(
        req.headers["x-tenant-slug"] ||
          req.body?.tenantSlug ||
          (hostContext.type === "tenant" ? hostContext.slug : "") ||
          ""
      )
        .trim()
        .toLowerCase();

      let scopedTenantId: string | undefined;
      if (requestedSlug) {
        const tenantRow = await prisma.tenant.findFirst({
          where: { slug: requestedSlug },
          select: { id: true },
        });
        scopedTenantId = tenantRow?.id;
      }

      const [profileMatches, employeeMatches] = await Promise.all([
        prisma.profile.findMany({
          where: {
            phone: { in: phoneLookup.candidates },
            ...(scopedTenantId ? { tenantId: scopedTenantId } : {}),
          },
          select: {
            user: { select: { id: true, email: true, passwordHash: true } },
          },
          take: 3,
        }),
        prisma.employee.findMany({
          where: {
            phone: { in: phoneLookup.candidates },
            userId: { not: null },
            ...(scopedTenantId ? { tenantId: scopedTenantId } : {}),
          },
          select: {
            user: { select: { id: true, email: true, passwordHash: true } },
          },
          take: 3,
        }),
      ]);

      const distinctUsers = new Map<string, { id: string; email: string; passwordHash: string }>();
      for (const p of profileMatches) {
        if (p.user?.id) distinctUsers.set(p.user.id, p.user);
      }
      for (const e of employeeMatches) {
        if (e.user?.id) distinctUsers.set(e.user.id, e.user);
      }

      if (distinctUsers.size === 1) {
        authCandidate = Array.from(distinctUsers.values())[0];
      } else if (distinctUsers.size > 1) {
        ambiguousPhoneMatch = true;
      }
    }

    // PENTEST-005 (PT-AUTH-02) + PERF-002:
    // Always execute queued worker-thread bcrypt verification (against DUMMY_BCRYPT_HASH when user doesn't exist)
    // to eliminate account-enumeration timing oracles AND prevent single-thread event-loop starvation at 1,000 concurrent logins.
    let isValid = false;
    try {
      const compareResult = await verifyPasswordQueued(password, authCandidate?.passwordHash);
      isValid = Boolean(authCandidate) && !ambiguousPhoneMatch && compareResult;
    } catch (qErr: any) {
      if (qErr instanceof PasswordQueueOverloadedError || qErr?.code === "LOGIN_QUEUE_OVERLOADED") {
        const retryAfter = qErr.retryAfterSeconds || 5;
        res.setHeader("Retry-After", String(retryAfter));
        return res.status(503).json({
          error: qErr.message || "Authentication queue is temporarily busy. Please retry shortly.",
          code: "LOGIN_QUEUE_OVERLOADED",
          retryAfter,
        });
      }
      throw qErr;
    }

    if (ambiguousPhoneMatch) {
      return res.status(409).json({
        error: "Multiple accounts share this mobile number. Please sign in with your work email or select your workspace first.",
        code: "AMBIGUOUS_PHONE_IDENTIFIER",
      });
    }

    if (!authCandidate || !isValid) {
      const updatedLockout = Object.keys(loginProtection).includes("recordFailedLoginAsync")
        ? await loginProtection.recordFailedLoginAsync(lockoutKey)
        : loginProtection.recordFailedLogin(lockoutKey);
      if (updatedLockout.locked) {
        res.setHeader("Retry-After", String(updatedLockout.retryAfterSeconds));
        emitAuthRouteAudit(req, {
          tenantId: null,
          actorId: authCandidate?.id || null,
          actorEmail: authCandidate?.email || normalizedEmail || null,
          action: "AUTH_LOCKOUT",
          category: "auth",
          outcome: "FAILURE",
          severity: "high",
          entityType: "Auth",
          entityId: authCandidate?.id || lockoutKey,
          metadata: {
            reason: "FAILED_PASSWORD_LOCKOUT",
            retryAfterSeconds: updatedLockout.retryAfterSeconds,
          },
        });
        return res.status(423).json({
          error: `Account temporarily locked due to repeated failed sign-in attempts. Please retry in ${updatedLockout.retryAfterSeconds} seconds.`,
          code: "ACCOUNT_LOCKED",
          retryAfter: updatedLockout.retryAfterSeconds,
        });
      }
      emitAuthRouteAudit(req, {
        tenantId: null,
        actorId: authCandidate?.id || null,
        actorEmail: authCandidate?.email || normalizedEmail || null,
        action: "AUTH_LOGIN_FAILED",
        category: "auth",
        outcome: "FAILURE",
        severity: "warn",
        entityType: "Auth",
        entityId: authCandidate?.id || lockoutKey,
        metadata: {
          reason: authCandidate ? "INVALID_PASSWORD" : "USER_NOT_FOUND",
          identifierType: phoneLookup ? "phone" : "email",
        },
      });
      return res.status(401).json({
        error: phoneLookup ? "Invalid mobile number or password." : "Invalid email or password.",
      });
    }

    loginProtection.clearFailedLogins(lockoutKey);

    // Progressive Memory-Hard Password Upgrade: transparently re-hash legacy bcrypt passwords to Argon2id on login
    let passwordKdf: string = isLegacyBcryptHash(authCandidate.passwordHash) ? "bcrypt->Argon2id" : PQC_KDF_ALGORITHM;
    if (isLegacyBcryptHash(authCandidate.passwordHash)) {
      try {
        const upgradedHash = await hashPasswordQueued(password);
        await prisma.user.update({
          where: { id: authCandidate.id },
          data: { passwordHash: upgradedHash },
        });
        passwordKdf = PQC_KDF_ALGORITHM;
      } catch (rehashErr: any) {
        console.warn("[PQC Auth] Non-fatal Argon2id progressive rehash warning:", rehashErr?.message);
      }
    }

    // Fetch full user context ONLY after password verification succeeds
    let user = await prisma.user.findUnique({
      where: { id: authCandidate.id },
      include: {
        profile: true,
        roles: true,
        employees: {
          select: {
            id: true,
            tenantId: true,
            status: true,
            position: true,
            designation: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
          },
        },
        workspaceRoleAssignments: {
          include: {
            role: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!user) return res.status(401).json({ error: "Invalid email or password." });

    const isSuperPortal =
      hostContext.type === "super" ||
      req.headers["x-auth-portal"] === "super" ||
      req.body.portal === "super";

    // Enforcement of Super Admin / Tenant Login Separation (evaluated AFTER password check — fixes PT-AUTH-01):
    if (!isSuperPortal) {
      const isPlatformSuperAdmin = user.roles.some((r: any) => r.role === "super_admin" && !r.tenantId);
      if (isPlatformSuperAdmin) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
    }

    if (isSuperPortal) {
      const isSuper = user.roles.some((r: any) => r.role === "super_admin");
      if (!isSuper) {
        emitAuthRouteAudit(req, {
          tenantId: user.profile?.tenantId || null,
          actorId: user.id,
          actorEmail: user.email,
          action: "AUTH_LOGIN_FAILED",
          category: "auth",
          outcome: "DENIED",
          severity: "high",
          entityType: "User",
          entityId: user.id,
          metadata: { reason: "SUPER_ADMIN_ONLY" },
        });
        return res.status(403).json({
          error: "Access denied. Only Super Administrators can log in through this portal.",
          code: "SUPER_ADMIN_ONLY",
        });
      }
    }

    // DEFECT-016: Block unverified self-registered users (unconsumed verify:* token and no provisioned tenant)
    const isSuperUser = user.roles.some((r: any) => r.role === "super_admin");
    if (!isSuperUser && !user.profile?.tenantId) {
      try {
        const pendingVerify: any[] = await prisma.$queryRawUnsafe(
          `SELECT id FROM password_reset_tokens WHERE user_id = $1 AND token_hash LIKE 'verify:%' AND used_at IS NULL LIMIT 1`,
          user.id
        );
        if (pendingVerify && pendingVerify.length > 0) {
          return res.status(403).json({
            error: "Please verify your email address before signing in.",
            code: "EMAIL_NOT_VERIFIED",
            requiresVerification: true,
            email: user.email,
          });
        }
      } catch { }
    }

    // ── Mobile App Persona Restriction ────────────────────────────
    // The mobile application is exclusively for Employee, HR, and Tenant Administrator roles.
    // Super Administrator accounts are strictly forbidden from logging in via the mobile application.
    const userAgent = (req.headers["user-agent"] as string) || "";
    const isMobileClient =
      req.headers["x-client-platform"] === "mobile" ||
      req.headers["x-mobile-app"] === "true" ||
      userAgent.includes("MasterHRMS-Mobile") ||
      userAgent.includes("Expo");

    if (isMobileClient) {
      const hasSuperAdminRole = user.roles.some((r: any) => r.role === "super_admin");
      if (hasSuperAdminRole) {
        emitAuthRouteAudit(req, {
          tenantId: null,
          actorId: user.id,
          actorEmail: user.email,
          action: "AUTH_LOGIN_FAILED",
          category: "auth",
          outcome: "DENIED",
          severity: "high",
          entityType: "User",
          entityId: user.id,
          metadata: { reason: "SUPER_ADMIN_MOBILE_ACCESS_DENIED" },
        });
        return res.status(403).json({
          error: "Access denied. Super Administrator accounts cannot log in to the mobile application. This mobile app is exclusively for Employees, HR, and Tenant Administrators. Please use the Web Super Admin portal.",
          code: "SUPER_ADMIN_MOBILE_ACCESS_DENIED",
        });
      }

      // Check if user has at least one tenant-level role (employee, hr_admin, hr, manager, tenant_admin, admin)
      const allowedMobileRoles = [
        "employee",
        "staff",
        "hr_admin",
        "hr",
        "hr_manager",
        "manager",
        "team_lead",
        "tenant_admin",
        "workspace_admin",
        "admin",
      ];
      const hasAllowedRole =
        user.roles.some((r: any) => allowedMobileRoles.includes(r.role?.toLowerCase())) ||
        (user.workspaceRoleAssignments &&
          user.workspaceRoleAssignments.some((a: any) =>
            allowedMobileRoles.includes(a.role?.toLowerCase())
          )) ||
        (user.employees && user.employees.length > 0);

      if (!hasAllowedRole) {
        return res.status(403).json({
          error: "Access denied. Your account does not have an active Employee, HR, or Tenant Administrator role.",
          code: "MOBILE_ROLE_NOT_AUTHORIZED",
        });
      }
    }

    // 2. Tenant Workspace Host / Custom Domain isolation: user MUST belong to this specific workspace
    if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
      let resolvedTenant = (req as any).resolvedTenant;
      if (!resolvedTenant && hostContext.type === "tenant") {
        const found = await prisma.tenant.findUnique({
          where: { slug: hostContext.slug.toLowerCase() },
          select: { id: true, name: true, slug: true },
        });
        if (found) resolvedTenant = found;
      } else if (!resolvedTenant && hostContext.type === "custom_domain") {
        const foundDomain = await prisma.tenantDomain.findUnique({
          where: { domain: hostContext.domain },
          include: { tenant: { select: { id: true, name: true, slug: true } } },
        });
        if (foundDomain && foundDomain.status === "approved" && foundDomain.dnsStatus === "verified") {
          resolvedTenant = foundDomain.tenant;
        }
      }

      if (!resolvedTenant) {
        return res.status(404).json({
          error: "Workspace not found.",
          code: "WORKSPACE_NOT_FOUND",
        });
      }

      const userTenantId =
        user.profile?.tenantId ||
        user.roles.find((r: any) => r.tenantId === resolvedTenant.id)?.tenantId ||
        user.workspaceRoleAssignments?.find((a: any) => a.tenantId === resolvedTenant.id)?.tenantId;
      if (userTenantId !== resolvedTenant.id) {
        emitAuthRouteAudit(req, {
          tenantId: userTenantId || resolvedTenant.id,
          actorId: user.id,
          actorEmail: user.email,
          action: "AUTH_LOGIN_FAILED",
          category: "auth",
          outcome: "DENIED",
          severity: "high",
          entityType: "User",
          entityId: user.id,
          metadata: { reason: "TENANT_MISMATCH", targetTenantId: resolvedTenant.id },
        });
        return res.status(403).json({
          error: "This account does not belong to this workspace.",
          code: "TENANT_MISMATCH",
        });
      }

      // Check if employee's employment in this workspace is terminated (FIX-016: allow alumni_access restricted session)
      const matchingEmployee = user.employees?.find((e: any) => e.tenantId === resolvedTenant.id);
      if (matchingEmployee && matchingEmployee.status === "terminated") {
        const allowAlumni = await hasActiveAlumniPortalAccess(resolvedTenant.id, user.id);
        if (!allowAlumni) {
          emitAuthRouteAudit(req, {
            tenantId: resolvedTenant.id,
            actorId: user.id,
            actorEmail: user.email,
            action: "AUTH_LOGIN_FAILED",
            category: "auth",
            outcome: "DENIED",
            severity: "warn",
            entityType: "User",
            entityId: user.id,
            metadata: { reason: "EMPLOYMENT_TERMINATED" },
          });
          return res.status(403).json({
            error: "Your employment has been terminated. Login access is disabled.",
            code: "EMPLOYMENT_TERMINATED",
          });
        }
        (req as any)._isAlumniPortalLogin = true;
      }

      // Check if employee account access is deactivated in this workspace
      const isSuperUser = user.roles.some((r: any) => r.role === "super_admin");
      const hasTenantRole =
        user.roles.some((r: any) => r.tenantId === resolvedTenant.id || r.tenantId === null) ||
        (user.workspaceRoleAssignments && user.workspaceRoleAssignments.some((a: any) => a.tenantId === resolvedTenant.id));
      if (!isSuperUser && !hasTenantRole && !(req as any)._isAlumniPortalLogin) {
        emitAuthRouteAudit(req, {
          tenantId: resolvedTenant.id,
          actorId: user.id,
          actorEmail: user.email,
          action: "AUTH_LOGIN_FAILED",
          category: "auth",
          outcome: "DENIED",
          severity: "warn",
          entityType: "User",
          entityId: user.id,
          metadata: { reason: "ACCOUNT_DEACTIVATED" },
        });
        return res.status(403).json({
          error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
          code: "ACCOUNT_DEACTIVATED",
        });
      }
    }

    // Also enforce terminated/inactive employee & deactivated account checks even on root-domain login/unlock
    const activeTargetTenantId = (req as any).resolvedTenant?.id || user.profile?.tenantId || null;
    if (!isSuperUser && activeTargetTenantId) {
      const matchingEmployeeRoot = user.employees?.find((e: any) => e.tenantId === activeTargetTenantId);
      const empStatusLower = String(matchingEmployeeRoot?.status || "").toLowerCase();
      if (matchingEmployeeRoot && ["terminated", "inactive", "suspended", "exited"].includes(empStatusLower)) {
        const allowAlumni =
          empStatusLower !== "suspended" &&
          (await hasActiveAlumniPortalAccess(activeTargetTenantId, user.id));
        if (!allowAlumni) {
          emitAuthRouteAudit(req, {
            tenantId: activeTargetTenantId,
            actorId: user.id,
            actorEmail: user.email,
            action: "AUTH_LOGIN_FAILED",
            category: "auth",
            outcome: "DENIED",
            severity: "warn",
            entityType: "User",
            entityId: user.id,
            metadata: { reason: "EMPLOYMENT_TERMINATED", employeeStatus: empStatusLower },
          });
          return res.status(403).json({
            error: "Your employment is not active. Login access is disabled.",
            code: "EMPLOYMENT_TERMINATED",
          });
        }
        (req as any)._isAlumniPortalLogin = true;
      }
      const hasAnyTenantRole =
        user.roles.some((r: any) => r.tenantId === activeTargetTenantId || r.tenantId === null) ||
        (user.workspaceRoleAssignments &&
          user.workspaceRoleAssignments.some((a: any) => a.tenantId === activeTargetTenantId));
      const isDisabledByWorkspace = await isWorkspaceUserDisabled(activeTargetTenantId, user.id);
      if ((!hasAnyTenantRole || isDisabledByWorkspace) && !(req as any)._isAlumniPortalLogin) {
        emitAuthRouteAudit(req, {
          tenantId: activeTargetTenantId,
          actorId: user.id,
          actorEmail: user.email,
          action: "AUTH_LOGIN_FAILED",
          category: "auth",
          outcome: "DENIED",
          severity: "warn",
          entityType: "User",
          entityId: user.id,
          metadata: { reason: "ACCOUNT_DEACTIVATED" },
        });
        return res.status(403).json({
          error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
          code: "ACCOUNT_DEACTIVATED",
        });
      }
    }

    // Tenant-Scoped IP Restriction Check on Login (Applies ONLY to this user's tenant; Super Admins & other tenants unaffected)
    const loginIsSuper = user.roles.some((r: any) => r.role === "super_admin");
    const loginTenantId = (req as any).resolvedTenant?.id || user.profile?.tenantId || null;
    if (!loginIsSuper && loginTenantId) {
      const ipCheck = await checkTenantIpAccess(loginTenantId, req, loginIsSuper);
      if (!ipCheck.allowed) {
        emitAuthRouteAudit(req, {
          tenantId: loginTenantId,
          actorId: user.id,
          actorEmail: user.email,
          action: "AUTH_LOGIN_FAILED",
          category: "auth",
          outcome: "DENIED",
          severity: "high",
          entityType: "User",
          entityId: user.id,
          metadata: { reason: "TENANT_IP_RESTRICTED", clientIp: ipCheck.clientIp },
        });
        return res.status(403).json({
          error: ipCheck.reason || "Login blocked by your organization's IP Restriction policy.",
          code: "TENANT_IP_RESTRICTED",
          clientIp: ipCheck.clientIp,
        });
      }
    }

    // Tenant-Approved Customer & Vendor Portal Login Enforcement (applies to both 2FA and non-2FA login)
    let preCheckRoles: string[] = [];
    if (!loginIsSuper) {
      preCheckRoles = await resolveEffectiveUserRoles(user, loginTenantId);
      const partnerApproval = await checkPartnerLoginApproval({
        userId: user.id,
        email: user.email,
        tenantId: loginTenantId,
        effectiveRoles: preCheckRoles,
      });
      if (!partnerApproval.allowed) {
        return res.status(403).json({
          error: partnerApproval.error || "Partner login requires workspace approval.",
          code: partnerApproval.code || "PARTNER_APPROVAL_REQUIRED",
        });
      }
    }

    // P2-AUTH-013: Load tenant guardrails & Zero-Trust security policy (fail-safe non-breaking when unconfigured)
    const tenantSecurityControls =
      !loginIsSuper && loginTenantId ? await loadTenantAuthSecurityControls(loginTenantId) : null;
    if (
      tenantSecurityControls?.zeroTrustPolicyConfigured &&
      !tenantSecurityControls.allowedAuthMethods.includes("password")
    ) {
      return res.status(403).json({
        error: "Password sign-in is disabled by your organization's Zero-Trust authentication policy. Please use SSO.",
        code: "AUTH_METHOD_DISABLED",
      });
    }

    // ── 2FA Authentication Flow ──────────────────────────────────
    // FIX-082: Honor rememberMe boolean across direct login & 2FA verification (default true for backward compatibility)
    const rememberMe = req.body?.rememberMe !== false;
    const mfaPortal: "super" | "tenant" = isSuperPortal ? "super" : "tenant";

    // 1. If user has explicitly enrolled in TOTP 2FA (Authenticator App):
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const mfaToken = generateMfaToken({
        userId: user.id,
        email: user.email,
        tenantId: loginTenantId || undefined,
        method: "totp",
        portal: mfaPortal,
        rememberMe,
      });
      return res.json({
        requires2FA: true,
        isSetup: false,
        twoFactorMethod: "TOTP",
        mfaToken,
        email: user.email,
        maskedEmail: maskEmail(user.email),
        message: "Two-Factor Authentication is active. Please enter the 6-digit code from your authenticator app or backup code.",
      });
    }

    // 2. If user has explicitly enabled Email OTP 2FA:
    if (user.twoFactorEnabled) {
      const { otp } = await createOrReplaceOtp(user.id);
      const emailResult = await sendTwoFactorOtpEmail({
        toEmail: user.email,
        otp,
        fullName: user.profile?.fullName || undefined,
        isSetup: false,
      });

      if (!emailResult.success) {
        console.warn(`[2FA OTP] Email dispatch to ${maskEmail(user.email)} failed: ${emailResult.error}`);
        if (process.env.NODE_ENV === "development" && process.env.DEBUG_OTP_LOGS === "true") {
          console.log(`[DEV ONLY][2FA LOGIN CODE] ${maskEmail(user.email)}: [${otp}]`);
        }
      }

      const mfaToken = generateMfaToken({
        userId: user.id,
        email: user.email,
        tenantId: loginTenantId || undefined,
        method: "email",
        portal: mfaPortal,
        rememberMe,
      });
      return res.json({
        requires2FA: true,
        isSetup: false,
        twoFactorMethod: "EMAIL_OTP",
        mfaToken,
        email: user.email,
        maskedEmail: maskEmail(user.email),
        message: "A 6-digit verification code has been sent to your email.",
        devOtp: process.env.NODE_ENV !== "production" ? otp : undefined,
      });
    }

    // 3. User does NOT have 2FA enabled. Check if mandatory 2FA is required by env OR tenant guardrail/Zero-Trust policy
    const tenantRequires2fa = Boolean(
      tenantSecurityControls &&
        (tenantSecurityControls.require2faSignIn ||
          tenantSecurityControls.enforce2faForAllUsers ||
          (tenantSecurityControls.enforce2faForAdmins && isAdminLikeRoleList(preCheckRoles)))
    );
    const is2faDisabled =
      !tenantRequires2fa && (process.env.ENABLE_2FA === "false" || process.env.MANDATORY_2FA === "false");
    if (is2faDisabled) {
      const userTenantId = user.profile?.tenantId || user.roles.find((r: any) => r.tenantId)?.tenantId;
      const isAlumniOnlyLogin = Boolean((req as any)._isAlumniPortalLogin);
      const roles = isAlumniOnlyLogin ? ["alumni"] : await resolveEffectiveUserRoles(user, userTenantId);

      // Generate device session and refresh token
      let sessionResult: { sessionId: string; refreshToken: string } | null = null;
      try {
        const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
        const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
        sessionResult = await createDeviceSession({
          userId: user.id,
          tenantId: userTenantId || null,
          ipAddress: clientIp,
          userAgent: req.headers["user-agent"] as string,
          rememberMe,
          sessionTimeoutMinutes: tenantSecurityControls?.sessionTimeoutMinutes,
        });
      } catch (err: any) {
        console.warn("[DeviceSession] Non-fatal session create failure:", err.message);
      }

      const { token, pqcProof } = issueHybridSessionToken({
        userId: user.id,
        email: user.email,
        tenantId: user.profile?.tenantId,
        roles,
        sessionId: sessionResult?.sessionId,
        ...(isAlumniOnlyLogin ? { alumniOnly: true } : {}),
      });
      await recordLoginHistory(req, user.id, user.id);

      setAuthCookies(res, token, sessionResult?.refreshToken, req, { rememberMe });

      emitAuthRouteAudit(req, {
        tenantId: userTenantId || null,
        actorId: user.id,
        actorEmail: user.email,
        action: "AUTH_LOGIN_SUCCESS",
        category: "auth",
        outcome: "SUCCESS",
        severity: "info",
        entityType: "Session",
        entityId: sessionResult?.sessionId || user.id,
        metadata: {
          method: req._authFlowMode === "unlock" ? "unlock" : "password",
          roles,
          isAlumniOnly: isAlumniOnlyLogin || undefined,
        },
      });

      // Resolve user's tenant for post-login workspace redirection (Flow 1 & Flow 2)
      // Super admin users MUST stay on root platform domain and never be redirected to tenant subdomains
      let workspaceUrl: string | undefined;
      let tenantSlug: string | undefined;
      const isSuperAdminUser = roles.includes("super_admin") || Boolean(isSuperPortal);
      const effectiveTenantId = !isSuperAdminUser ? userTenantId : undefined;
      let tenantRecord: { id: string; slug: string; name: string; isOnboarded: boolean } | null = null;
      if (effectiveTenantId) {
        tenantRecord = await prisma.tenant.findUnique({
          where: { id: effectiveTenantId },
          select: { id: true, slug: true, name: true, isOnboarded: true },
        });
        if (tenantRecord?.slug) {
          tenantSlug = tenantRecord.slug;
          // If login occurred on an active custom domain host, retain custom domain URL
          if (hostContext?.type === "custom_domain" && (hostContext as any).domain) {
            workspaceUrl = getCustomDomainUrl((hostContext as any).domain);
          } else {
            // Check if tenant has an active primary custom domain
            const primaryCustomDomain = await prisma.tenantDomain.findFirst({
              where: {
                tenantId: effectiveTenantId,
                status: "approved",
                dnsStatus: "verified",
                isPrimary: true,
              },
              select: { domain: true },
            });
            if (primaryCustomDomain?.domain) {
              workspaceUrl = getCustomDomainUrl(primaryCustomDomain.domain);
            } else {
              const reqHost = getEffectiveRequestHost(req.headers).split(":")[0].toLowerCase();
              const derivedBase =
                !process.env.BASE_DOMAIN &&
                  reqHost &&
                  reqHost !== "localhost" &&
                  reqHost !== "127.0.0.1" &&
                  !reqHost.endsWith(".vercel.app")
                  ? reqHost.startsWith("www.")
                    ? reqHost.slice(4)
                    : reqHost.split(".").length >= 3
                      ? reqHost.split(".").slice(1).join(".")
                      : reqHost
                  : undefined;
              workspaceUrl = getWorkspaceUrl(tenantRecord.slug, undefined, derivedBase);
            }
          }
        }
      }

      const canCompleteOnboarding = roles.some((r) =>
        ["tenant_admin", "workspace_admin", "organization_admin", "admin", "owner"].includes(String(r).toLowerCase())
      );
      const requiresOnboarding = Boolean(!isSuperAdminUser && tenantRecord && !tenantRecord.isOnboarded && canCompleteOnboarding);

      const matchingEmployee = user.employees?.find((e: any) => e.tenantId === effectiveTenantId) || user.employees?.[0];
      const matchingAssignment = user.workspaceRoleAssignments?.find((a: any) => a.tenantId === effectiveTenantId) || user.workspaceRoleAssignments?.[0];
      const resolvedDesignation =
        matchingEmployee?.designation?.name ||
        matchingEmployee?.position ||
        matchingAssignment?.role?.name ||
        (roles.includes("hr_admin")
          ? "HR Administrator"
          : roles.includes("tenant_admin")
            ? "Organization Administrator"
            : roles.includes("customer") || roles.includes("client")
              ? "Customer"
              : roles.includes("vendor")
                ? "Vendor"
                : roles.includes("manager")
                  ? "Team Manager"
                  : "Employee");

      const enhancedProfile = {
        ...user.profile,
        designation: resolvedDesignation,
        position: matchingEmployee?.position || resolvedDesignation,
        department: matchingEmployee?.department?.name || null,
      };

      // Ensure fresh /auth/me payload after login/unlock & resolve authoritative Role-API dashboard/modes
      invalidateAuthMeCache(user.id, userTenantId || undefined);
      let loginRoleNav: {
        defaultDashboardRoute?: string;
        workspaceModes?: any[];
        workspaceRole?: any;
        requiresOnboarding?: boolean;
        onboardingStatus?: string;
        onboardingRoute?: string;
        tourStatus?: string;
      } = {};
      if (typeof (prisma as any)?.tenantSubscription?.findFirst === "function") {
        try {
          const syntheticReq: any = {
            ...req,
            user: {
              userId: user.id,
              email: user.email,
              tenantId: effectiveTenantId || undefined,
              roles,
              isImpersonating: false,
              pqcVerified: Boolean(req.pqcTransport?.verified),
              pqcAlg: PQC_SIG_ALGORITHM,
              pqcKid: pqcProof.keyId,
            },
            tenantId: effectiveTenantId || undefined,
          };
          const resolvedMe = await resolveAuthMePayload(syntheticReq, { bypassCache: true });
          if (resolvedMe?.payload) {
            loginRoleNav = {
              defaultDashboardRoute: resolvedMe.payload.defaultDashboardRoute,
              workspaceModes: resolvedMe.payload.workspaceModes,
              workspaceRole: resolvedMe.payload.workspaceRole,
              requiresOnboarding: resolvedMe.payload.requiresOnboarding,
              onboardingStatus: resolvedMe.payload.onboardingStatus,
              onboardingRoute: resolvedMe.payload.onboardingRoute,
              tourStatus: resolvedMe.payload.tourStatus,
            };
          }
        } catch {
          // Non-fatal fallback for lightweight mocked test environments
        }
      }

      const effectiveRequiresOnboarding =
        typeof loginRoleNav.requiresOnboarding === "boolean"
          ? loginRoleNav.requiresOnboarding
          : requiresOnboarding;

      return res.json({
        success: true,
        token,
        pqcProof,
        authSecurity: {
          protocol: PQC_PROTOCOL_VERSION,
          kem: PQC_KEM_ALGORITHM,
          sig: PQC_SIG_ALGORITHM,
          kdf: passwordKdf,
          transportEncrypted: Boolean(req.pqcTransport?.verified),
          keyId: pqcProof.keyId,
        },
        refreshToken: sessionResult?.refreshToken,
        sessionId: sessionResult?.sessionId,
        user: {
          id: user.id,
          email: user.email,
          profile: enhancedProfile,
          designation: resolvedDesignation,
          roles,
          workspaceRole: loginRoleNav.workspaceRole ?? matchingAssignment?.role ?? null,
        },
        roles,
        workspaceRole: loginRoleNav.workspaceRole ?? matchingAssignment?.role ?? null,
        defaultDashboardRoute: isAlumniOnlyLogin ? "/me/alumni" : loginRoleNav.defaultDashboardRoute,
        workspaceModes: isAlumniOnlyLogin ? [] : loginRoleNav.workspaceModes,
        alumniOnly: isAlumniOnlyLogin || undefined,
        tenantSlug,
        workspaceUrl,
        isOnboarded: tenantRecord?.isOnboarded ?? true,
        requiresOnboarding: effectiveRequiresOnboarding,
        onboardingStatus: loginRoleNav.onboardingStatus || (effectiveRequiresOnboarding ? "PASSWORD_CONFIGURED" : "COMPLETED"),
        onboardingRoute: loginRoleNav.onboardingRoute || (effectiveRequiresOnboarding ? "/onboarding/personal-profile" : "/tenant/dashboard"),
        tourStatus: loginRoleNav.tourStatus || "not_started",
        message: req._authFlowMode === "unlock" ? "Session unlocked successfully!" : "Signed in successfully!",
      });
    }

    // Mandatory Email OTP Two-Factor Authentication on EVERY login
    const isSetup = !user.twoFactorEnabled;
    const { otp } = await createOrReplaceOtp(user.id);

    const emailResult = await sendTwoFactorOtpEmail({
      toEmail: user.email,
      otp,
      fullName: user.profile?.fullName || undefined,
      isSetup,
    });

    if (!emailResult.success) {
      console.warn(`âš ï¸ [2FA OTP] Email dispatch to ${user.email} failed: ${emailResult.error}`);
      if (process.env.NODE_ENV === "development" && process.env.DEBUG_OTP_LOGS === "true") { console.log(`[DEV ONLY][2FA LOGIN CODE] ${maskEmail(user.email)}: [${otp}]`); }
    }

    const mfaToken = generateMfaToken({
      userId: user.id,
      email: user.email,
      tenantId: loginTenantId || undefined,
      method: "email",
      portal: mfaPortal,
      rememberMe,
    });

    // Return temporary 2FA state - NO full session token issued before OTP verification
    return res.json({
      requires2FA: true,
      isSetup,
      mfaToken,
      email: user.email,
      maskedEmail: maskEmail(user.email),
      twoFactorMethod: "EMAIL_OTP",
      emailSent: emailResult.success,
      emailError: emailResult.error || undefined,
      // PENTEST-006: NEVER leak plaintext 2FA OTP in production responses even when SMTP delivery fails
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined,
      message: emailResult.success
        ? (isSetup
          ? "2FA Setup Required: A 6-digit verification code has been sent to your registered email."
          : "A 6-digit verification code has been sent to your registered email.")
        : `Verification code generated, but email delivery encountered an issue (${emailResult.error}). Please check server logs or SMTP settings.`,
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Internal server error" });
  }
};

// POST /api/auth/login
authRouter.post(
  "/login",
  authIpBurstGuard,
  unwrapPqcAuthEnvelope,
  authAccountGuard,
  requireTurnstile((req) =>
    req.body?.portal === "super" || req.headers["x-auth-portal"] === "super"
      ? "super_login"
      : "login"
  ),
  loginHandler
);

// POST /api/auth/super-login (Dedicated Super Admin entry point)
authRouter.post(
  "/super-login",
  authIpBurstGuard,
  unwrapPqcAuthEnvelope,
  authAccountGuard,
  (req, _res, next) => {
    req.body = req.body || {};
    req.body.portal = "super";
    next();
  },
  requireTurnstile("super_login"),
  loginHandler
);

// POST /api/auth/forgot-password
authRouter.post("/forgot-password", ...authCredentialRateLimiter, requireTurnstile("forgot_password"), async (req, res) => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { profile: true, roles: true },
    });

    // PWD-001 & Enumeration Resistance: Return generic success response even if user is not found
    if (!user) {
      return res.json({
        success: true,
        message: "If an account with that email exists, password reset instructions have been dispatched.",
        maskedEmail: maskEmail(normalizedEmail),
      });
    }

    // P2-AUTH-012: Enforce 30-second per-email cooldown while returning generic 200 to prevent account enumeration
    const resetCooldown = await checkResendEligibility(user.id, "password_reset");
    if (!resetCooldown.allowed) {
      return res.json({
        success: true,
        message: "If an account with that email exists, password reset instructions have been dispatched.",
        maskedEmail: maskEmail(normalizedEmail),
      });
    }

    let tenantName: string | undefined;
    if (user.profile?.tenantId) {
      const tenant = await prisma.tenant.findUnique({ where: { id: user.profile.tenantId } });
      tenantName = tenant?.name;
    }

    // Generate secure cryptographically random one-time token
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const tokenId = crypto.randomUUID();
    const expiryMinutes = 60;
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000);

    // Invalidate existing unused tokens for this user and store new token in DB
    try {
      await prisma.$executeRawUnsafe(
        `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
        user.id
      );
      await prisma.$executeRawUnsafe(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
        tokenId,
        user.id,
        tokenHash,
        expiresAt
      );
    } catch (dbErr: any) {
      console.error("âš ï¸ Failed to store reset token in password_reset_tokens table:", dbErr);
    }

    // Also generate purpose-scoped backup OTP for backward compatibility with 6-digit code UI
    const { otp } = await createOrReplaceOtp(user.id, "password_reset");

    // P0-AUTH-001: Strictly validate app origin to prevent password reset link poisoning
    const origin = resolveTrustedAppOrigin(req);
    const isSuperPortal = Boolean(
      (req.headers.referer && req.headers.referer.includes("/super06")) ||
      user.roles?.some((r: any) => r.role === "super_admin" || r.role === "SUPER_ADMIN")
    );
    const resetBasePath = isSuperPortal ? "/super06" : "/auth";
    const resetUrl = `${origin}${resetBasePath}?mode=reset&token=${rawToken}&email=${encodeURIComponent(user.email)}`;

    // Dispatch email loading PASSWORD_RESET template with OTP (5 min TTL) & reset link
    const emailResult = await sendPasswordResetEmail({
      toEmail: user.email,
      userName: user.profile?.fullName || user.email.split("@")[0],
      resetUrl,
      otp,
      expiryMinutes: OTP_EXPIRY_MINUTES,
      tenantId: user.profile?.tenantId ?? undefined,
      companyName: tenantName,
      scope: isSuperPortal ? "PLATFORM" : user.profile?.tenantId ? "TENANT" : "PLATFORM",
    });

    if (process.env.NODE_ENV === "development" && process.env.DEBUG_OTP_LOGS === "true") {
      console.log(`[PASSWORD RESET LINK] (DEV DEBUG) Generated for ${user.email}: ${resetUrl}`);
      console.log(`[PASSWORD RESET CODE] (DEV DEBUG) OTP for ${user.email}: [${otp}]`);
    }

    emitAuthRouteAudit(req, {
      tenantId: user.profile?.tenantId || null,
      actorId: user.id,
      actorEmail: user.email,
      action: "PASSWORD_RESET_REQUESTED",
      category: "auth",
      outcome: "SUCCESS",
      severity: "info",
      entityType: "User",
      entityId: user.id,
      metadata: {
        scope: isSuperPortal ? "PLATFORM" : user.profile?.tenantId ? "TENANT" : "PLATFORM",
      },
    });

    return res.json({
      success: true,
      message: "If an account with that email exists, password reset instructions have been dispatched.",
      maskedEmail: maskEmail(user.email),
      resetUrl: process.env.NODE_ENV !== "production" ? resetUrl : undefined,
      previewCode: process.env.NODE_ENV !== "production" ? otp : undefined,
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(500).json({ error: err.message || "Failed to process forgot password request." });
  }
});

const verifyResetOtpSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().min(4).max(10),
});

// POST /api/auth/verify-reset-otp
authRouter.post("/verify-reset-otp", ...authCredentialRateLimiter, requireTurnstile("verify_reset_otp"), async (req, res) => {
  try {
    const { email, code } = verifyResetOtpSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    const UNIFORM_RESET_OTP_ERROR =
      "Invalid or expired verification code. Please check and try again.";

    // Anti-enumeration: return identical 400 response whether account exists or OTP is invalid
    if (!user) {
      return res.status(400).json({
        error: UNIFORM_RESET_OTP_ERROR,
        code: "INVALID_OTP",
      });
    }

    const verification = await verifyOtpCode(user.id, code, "password_reset");
    if (!verification.valid) {
      return res.status(400).json({
        error: UNIFORM_RESET_OTP_ERROR,
        code: "INVALID_OTP",
      });
    }

    // Generate verified one-time reset token valid for 15 minutes
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const tokenId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    try {
      await prisma.$executeRawUnsafe(
        `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
        tokenId,
        user.id,
        tokenHash,
        expiresAt
      );
    } catch (err: any) {
      console.error("Failed to insert verified reset token:", err);
    }

    return res.json({
      success: true,
      valid: true,
      resetToken: rawToken,
      message: "Verification code verified successfully. Please set your new password.",
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(500).json({ error: err.message || "Failed to verify reset code." });
  }
});

// POST /api/auth/reset-password
authRouter.post("/reset-password", ...authCredentialRateLimiter, async (req, res) => {
  try {
    const { email, code, token, newPassword } = resetPasswordSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      return res.status(400).json({ error: "Invalid password reset request." });
    }

    // Token-based validation (primary, atomic single-use) or OTP code validation (fallback)
    if (token) {
      const tokenHash = crypto.createHash("sha256").update(token.trim()).digest("hex");
      const consumedRows: any[] = await prisma.$queryRawUnsafe(
        `UPDATE password_reset_tokens SET used_at = NOW() WHERE token_hash = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > NOW() RETURNING id`,
        tokenHash,
        user.id
      );

      if (!consumedRows || consumedRows.length === 0) {
        return res.status(400).json({
          error: "This password reset link is invalid, expired, or has already been used. Please request a new link.",
        });
      }
    } else if (code) {
      const verification = await verifyOtpCode(user.id, code, "password_reset");
      if (!verification.valid) {
        return res.status(400).json({ error: verification.error || "Invalid or expired reset code." });
      }
    } else {
      return res.status(400).json({ error: "Either a valid reset token or verification code is required." });
    }

    // Invalidate any other active reset tokens for this user
    await prisma.$executeRawUnsafe(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
      user.id
    ).catch(() => { });

    // Update password hash
    const passwordHash = await hashPasswordQueued(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    // PWD-003: Invalidate ALL active device sessions & auth caches for this user
    await revokeAllSessions(user.id).catch((revErr) => {
      console.warn("[ResetPassword] revokeAllSessions warning:", revErr.message);
    });
    invalidateAuthCache(user.id);
    invalidateAuthMeCache(user.id);

    emitAuthRouteAudit(req, {
      tenantId: (user as any).profile?.tenantId || null,
      actorId: user.id,
      actorEmail: user.email,
      action: "PASSWORD_RESET_COMPLETED",
      category: "auth",
      outcome: "SUCCESS",
      severity: "warn",
      entityType: "User",
      entityId: user.id,
      metadata: {
        method: token ? "token" : "otp",
        sessionsRevoked: true,
      },
    });

    // P0-AUTH-001: Strictly validate origin for login link in notification email
    const origin = resolveTrustedAppOrigin(req);

    await sendPasswordChangedEmail({
      toEmail: user.email,
      userName: (user as any).profile?.fullName || user.email.split("@")[0],
      changedAt: new Date().toUTCString(),
      loginUrl: `${origin}/login`,
    }).catch((emailErr) => {
      console.warn("[ResetPassword] password changed email warning:", emailErr.message);
    });

    return res.json({
      success: true,
      message: "Password has been successfully updated. All active sessions have been terminated. You can now sign in with your new credentials.",
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(500).json({ error: err.message || "Failed to reset password." });
  }
});

// POST /api/auth/verify-email
authRouter.post("/verify-email", ...authCredentialRateLimiter, async (req, res) => {
  try {
    const { email, code, token, companyName, slug } = verifyEmailSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        profile: { include: { tenant: { include: { subscription: true } } } },
        roles: true,
      },
    });

    // Anti-enumeration: return uniform 400 instead of 404 when email does not exist
    if (!user) {
      return res.status(400).json({
        error: "This email verification link or code is invalid, expired, or has already been used.",
        code: "INVALID_VERIFICATION",
      });
    }

    // 1. Verify token (atomic single-use) or code
    let isVerified = false;
    if (token) {
      const tokenHash = crypto.createHash("sha256").update(token.trim()).digest("hex");
      const verificationKey = `verify:${tokenHash}`;
      const consumedRows: any[] = await prisma.$queryRawUnsafe(
        `UPDATE password_reset_tokens SET used_at = NOW() WHERE token_hash = $1 AND user_id = $2 AND used_at IS NULL AND expires_at > NOW() RETURNING id`,
        verificationKey,
        user.id
      );

      if (consumedRows && consumedRows.length > 0) {
        isVerified = true;
      }
    }

    if (!isVerified && code) {
      const verification = await verifyOtpCode(user.id, code, "email_verify");
      if (verification.valid) {
        isVerified = true;
        await prisma.$executeRawUnsafe(
          `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND token_hash LIKE 'verify:%' AND used_at IS NULL`,
          user.id
        ).catch(() => { });
      } else if (!token) {
        return res.status(400).json({ error: verification.error || "Invalid or expired verification code." });
      }
    }

    if (!isVerified) {
      return res.status(400).json({
        error: "This email verification link or code is invalid, expired, or has already been used.",
        code: "INVALID_VERIFICATION",
      });
    }

    // 2. Existing tenant workspace is mandatory (public signup provisioning is disabled)
    let tenantId = user.profile?.tenantId;
    if (!tenantId || !user.profile?.tenant) {
      return res.status(403).json({
        error: "Public signup is disabled. Your organization must be provisioned by a Platform Super Administrator.",
        code: "SIGNUP_DISABLED",
      });
    }
    const provisionResult: any = {
      tenant: user.profile.tenant,
      subscription: user.profile.tenant.subscription,
      trialEndsAt: user.profile.tenant.subscription?.trialEndsAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
    };

    const roles = await resolveEffectiveUserRoles(user, tenantId);

    // 3. Issue authenticated session
    let sessionResult: { sessionId: string; refreshToken: string } | null = null;
    try {
      const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
      sessionResult = await createDeviceSession({
        userId: user.id,
        tenantId,
        ipAddress: clientIp,
        userAgent: req.headers["user-agent"] as string,
      });
    } catch (err: any) {
      console.warn("[VerifyEmail] Device session create warning:", err.message);
    }

    const authToken = generateToken({
      userId: user.id,
      email: user.email,
      tenantId,
      roles,
      sessionId: sessionResult?.sessionId,
    });

    const origin = resolveTrustedAppOrigin(req);

    // 4. Dispatch Welcome and Trial Activated emails
    await sendWelcomeEmail({
      toEmail: user.email,
      userName: user.profile?.fullName || user.email.split("@")[0],
      companyName: provisionResult.tenant.name,
      workspaceUrl: getWorkspaceUrl(provisionResult.tenant.slug),
      loginUrl: `${origin}/login`,
      trialDays: 14,
      tenantId,
    }).catch((wErr) => console.warn("[VerifyEmail] welcome mail warning:", wErr.message));

    await sendTrialActivatedEmail({
      toEmail: user.email,
      adminName: user.profile?.fullName || user.email.split("@")[0],
      companyName: provisionResult.tenant.name,
      trialEndsAt: provisionResult.trialEndsAt.toISOString(),
      trialDays: 14,
      dashboardUrl: `${getWorkspaceUrl(provisionResult.tenant.slug)}/tenant/dashboard`,
      tenantId,
    }).catch((tErr) => console.warn("[VerifyEmail] trial activated warning:", tErr.message));

    return res.json({
      success: true,
      message: "Email address verified successfully! Welcome to MasterHRMS.",
      token: authToken,
      user: {
        id: user.id,
        email: user.email,
        profile: user.profile,
        roles,
      },
      tenant: {
        id: provisionResult.tenant.id,
        name: provisionResult.tenant.name,
        slug: provisionResult.tenant.slug,
      },
      workspaceUrl: getWorkspaceUrl(provisionResult.tenant.slug),
      subscription: {
        status: provisionResult.subscription?.status || "trialing",
        trialEndsAt: provisionResult.trialEndsAt,
      },
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(500).json({ error: err.message || "Failed to verify email." });
  }
});

// POST /api/auth/resend-verification
authRouter.post("/resend-verification", ...authCredentialRateLimiter, requireTurnstile("resend_verification"), async (req, res) => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    const normalizedEmail = email.toLowerCase().trim();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { profile: true },
    });

    // Anti-enumeration: return uniform 200 response even when user does not exist
    if (!user) {
      return res.json({
        success: true,
        message: "If an account with that email exists, a fresh verification code and link have been dispatched.",
        maskedEmail: maskEmail(normalizedEmail),
        cooldownSeconds: 30,
      });
    }

    // Cooldown check (30s, purpose-scoped)
    const eligibility = await checkResendEligibility(user.id, "email_verify");
    if (!eligibility.allowed) {
      return res.status(429).json({
        error: `Please wait ${eligibility.secondsRemaining} second${eligibility.secondsRemaining === 1 ? "" : "s"} before requesting a new verification code.`,
        secondsRemaining: eligibility.secondsRemaining,
      });
    }

    // Generate fresh token and code
    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const verificationKey = `verify:${tokenHash}`;
    const tokenId = crypto.randomUUID();
    const tokenExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await prisma.$executeRawUnsafe(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)`,
      tokenId,
      user.id,
      verificationKey,
      tokenExpiresAt
    ).catch(() => { });

    const { otp } = await createOrReplaceOtp(user.id, "email_verify");

    const origin = resolveTrustedAppOrigin(req);
    const verificationUrl = `${origin}/auth?mode=verify&token=${rawToken}&email=${encodeURIComponent(user.email)}`;

    await sendEmailVerificationEmail({
      toEmail: user.email,
      userName: user.profile?.fullName || user.email.split("@")[0],
      verificationUrl,
      otpCode: otp,
      expiryMinutes: OTP_EXPIRY_MINUTES,
    });

    return res.json({
      success: true,
      message: "A fresh verification code and link have been dispatched to your email.",
      maskedEmail: maskEmail(user.email),
      cooldownSeconds: 30,
      previewToken: process.env.NODE_ENV !== "production" ? rawToken : undefined,
      previewCode: process.env.NODE_ENV !== "production" ? otp : undefined,
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(500).json({ error: err.message || "Failed to resend verification code." });
  }
});

/**
 * -------------------------------------------------------------
 * 2FA ENDPOINTS (EMAIL OTP & SECURITY)
 * -------------------------------------------------------------
 */

// POST /api/auth/2fa/verify-login
authRouter.post("/2fa/verify-login", authIpBurstGuard, unwrapPqcAuthEnvelope, authAccountGuard, async (req: any, res) => {
  try {
    const { mfaToken, code } = req.body;

    if (!mfaToken || !code) {
      return res.status(400).json({ error: "MFA session token and 6-digit verification code are required." });
    }

    let payload: any;
    try {
      payload = verifyMfaToken(mfaToken);
    } catch {
      return res.status(401).json({ error: "2FA session has expired. Please sign in again." });
    }

    // P1-AUTH-008: Enforce single-use mfaToken replay protection via bounded security cache
    const mfaRevokeKey = payload.jti
      ? `mfa:${payload.jti}`
      : `mfa_tok:${crypto.createHash("sha256").update(String(mfaToken)).digest("hex")}`;
    if (await isTokenRevokedInSecurityCache(mfaRevokeKey)) {
      emitAuthRouteAudit(req, {
        tenantId: payload.tenantId || null,
        actorId: payload.userId || null,
        actorEmail: payload.email || null,
        action: "MFA_VERIFY_FAILED",
        category: "mfa",
        outcome: "DENIED",
        severity: "high",
        entityType: "User",
        entityId: payload.userId || "unknown",
        metadata: { reason: "MFA_TOKEN_REPLAYED" },
      });
      return res.status(401).json({
        error: "2FA session has already been used. Please sign in again.",
        code: "MFA_TOKEN_REPLAYED",
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        profile: {
          include: {
            tenant: true,
          },
        },
        roles: true,
        employees: {
          select: {
            id: true,
            tenantId: true,
            status: true,
            position: true,
            designation: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
          },
        },
        workspaceRoleAssignments: true,
      },
    });

    if (!user) {
      return res.status(400).json({ error: "User account not found." });
    }

    // Host-Scoped, Portal, Mobile, Account Status, Workspace Disabled, & Tenant IP Enforcement BEFORE code consumption
    const rawHost = getEffectiveRequestHost(req.headers);
    const hostContext = (req as any).hostContext || resolveHostContext(rawHost);

    if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
      const hasSuperPortalSignal =
        req.headers["x-auth-portal"] === "super" ||
        req.body?.portal === "super" ||
        payload.portal === "super";
      if (hasSuperPortalSignal) {
        return res.status(404).json({
          error: "Not Found",
          code: "NOT_FOUND",
        });
      }
    }

    // P1-AUTH-006: Honor signed mfaToken portal claim (`payload.portal === "super"`) on root/super hosts
    const isSuperPortal =
      hostContext.type === "super" ||
      req.headers["x-auth-portal"] === "super" ||
      req.body?.portal === "super" ||
      payload.portal === "super";

    const isSuperUser2fa = user.roles.some((r: any) => r.role === "super_admin");

    // P1-AUTH-008: Block Super Admin completion on native mobile clients
    const userAgent2fa = (req.headers["user-agent"] as string) || "";
    const isMobileClient2fa =
      req.headers["x-client-platform"] === "mobile" ||
      req.headers["x-mobile-app"] === "true" ||
      userAgent2fa.includes("MasterHRMS-Mobile") ||
      userAgent2fa.includes("Expo");
    if (isMobileClient2fa && isSuperUser2fa) {
      return res.status(403).json({
        error: "Access denied. Super Administrator accounts cannot log in to the mobile application. Please use the Web Super Admin portal.",
        code: "SUPER_ADMIN_MOBILE_ACCESS_DENIED",
      });
    }

    // Enforcement of Super Admin / Tenant Login Separation:
    if (!isSuperPortal) {
      const isPlatformSuperAdmin = user.roles.some((r: any) => r.role === "super_admin" && !r.tenantId);
      if (isPlatformSuperAdmin) {
        return res.status(401).json({ error: "Invalid email or password." });
      }
    }

    if (isSuperPortal && !isSuperUser2fa) {
      return res.status(403).json({
        error: "Access denied. Only Super Administrators can log in through this portal.",
        code: "SUPER_ADMIN_ONLY",
      });
    }

    if (hostContext.type === "tenant" || hostContext.type === "custom_domain") {
      let resolvedTenant = (req as any).resolvedTenant;
      if (!resolvedTenant && hostContext.type === "tenant") {
        const found = await prisma.tenant.findUnique({
          where: { slug: hostContext.slug.toLowerCase() },
          select: { id: true, name: true, slug: true },
        });
        if (found) resolvedTenant = found;
      } else if (!resolvedTenant && hostContext.type === "custom_domain") {
        const foundDomain = await prisma.tenantDomain.findUnique({
          where: { domain: hostContext.domain },
          include: { tenant: { select: { id: true, name: true, slug: true } } },
        });
        if (foundDomain && foundDomain.status === "approved" && foundDomain.dnsStatus === "verified") {
          resolvedTenant = foundDomain.tenant;
        }
      }

      if (!resolvedTenant) {
        return res.status(404).json({
          error: "Workspace not found.",
          code: "WORKSPACE_NOT_FOUND",
        });
      }

      const resolvedUserTenantId =
        user.profile?.tenantId ||
        user.roles.find((r: any) => r.tenantId === resolvedTenant.id)?.tenantId ||
        user.workspaceRoleAssignments?.find((a: any) => a.tenantId === resolvedTenant.id)?.tenantId;
      if (resolvedUserTenantId !== resolvedTenant.id) {
        return res.status(403).json({
          error: "This account does not belong to this workspace.",
          code: "TENANT_MISMATCH",
        });
      }
    }

    const userTenantId = user.profile?.tenantId || user.roles.find((r: any) => r.tenantId)?.tenantId;
    let isAlumniOnly2fa = false;
    if (!isSuperUser2fa && userTenantId) {
      const empFromInclude = user.employees?.find((e: any) => e.tenantId === userTenantId);
      const empFor2fa =
        empFromInclude ??
        (prisma?.employee?.findFirst
          ? await prisma.employee
              .findFirst({ where: { tenantId: userTenantId, userId: user.id }, select: { status: true } })
              .catch(() => null)
          : null);
      const empStatus2fa = String(empFor2fa?.status || "").toLowerCase();
      if (["terminated", "inactive", "suspended", "exited"].includes(empStatus2fa)) {
        isAlumniOnly2fa =
          empStatus2fa !== "suspended" &&
          (await hasActiveAlumniPortalAccess(userTenantId, user.id));
        if (!isAlumniOnly2fa) {
          return res.status(403).json({
            error: "Your employment is not active. Login access is disabled.",
            code: "EMPLOYMENT_TERMINATED",
          });
        }
      }

      const disabledByWorkspace = await isWorkspaceUserDisabled(userTenantId, user.id);
      if (disabledByWorkspace && !isAlumniOnly2fa) {
        return res.status(403).json({
          error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
          code: "ACCOUNT_DEACTIVATED",
        });
      }

      const ipCheck2fa = await checkTenantIpAccess(userTenantId, req, isSuperUser2fa);
      if (!ipCheck2fa.allowed) {
        return res.status(403).json({
          error: ipCheck2fa.reason || "Login blocked by your organization's IP Restriction policy.",
          code: "TENANT_IP_RESTRICTED",
          clientIp: ipCheck2fa.clientIp,
        });
      }
    }

    // P0-AUTH-002: Strictly branch on TOTP vs Email OTP — NEVER fall back to Email OTP when TOTP is active!
    if (user.twoFactorSecret && user.twoFactorEnabled) {
      const rawIp2fa = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || "127.0.0.1";
      const clientIp2fa = rawIp2fa.split(",")[0].trim().replace(/^::ffff:/, "");
      const totpResult = await TwoFactorService.verifyTotpOrBackup(
        user.id,
        String(code),
        userTenantId || undefined,
        { ipAddress: clientIp2fa, userAgent: req.headers["user-agent"] as string }
      );
      if (!totpResult.valid) {
        if (totpResult.rateLimited) {
          return res.status(429).json({ error: totpResult.error });
        }
        return res.status(400).json({ error: totpResult.error || "Invalid 2FA code or backup code." });
      }
    } else {
      const emailOtpVerification = await verifyOtpCode(user.id, String(code), "login_2fa");
      if (!emailOtpVerification.valid) {
        emitAuthRouteAudit(req, {
          tenantId: userTenantId || null,
          actorId: user.id,
          actorEmail: user.email,
          action: "MFA_VERIFY_FAILED",
          category: "mfa",
          outcome: "FAILURE",
          severity: "warn",
          entityType: "User",
          entityId: user.id,
          metadata: { method: "EMAIL_OTP", reason: "invalid_or_expired_code" },
        });
        return res.status(400).json({ error: emailOtpVerification.error || "Invalid verification code." });
      }
    }

    // P1-AUTH-008: Consume mfaToken immediately upon successful 2FA verification (600s TTL matches 10m expiry)
    await revokeTokenInSecurityCache(mfaRevokeKey, 600);

    // If first-time 2FA setup, mark enabled and record confirmation timestamp
    const wasSetup = !user.twoFactorEnabled;
    if (wasSetup) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          twoFactorEnabled: true,
          twoFactorConfirmedAt: new Date(),
        },
      });
    }

    const roles = isAlumniOnly2fa ? ["alumni"] : await resolveEffectiveUserRoles(user, userTenantId);
    const tenantControls2fa =
      !isSuperUser2fa && userTenantId ? await loadTenantAuthSecurityControls(userTenantId) : null;

    const rememberMe2fa = payload?.rememberMe !== false;
    let sessionResult: { sessionId: string; refreshToken: string } | null = null;
    try {
      const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
      sessionResult = await createDeviceSession({
        userId: user.id,
        tenantId: userTenantId || null,
        ipAddress: clientIp,
        userAgent: req.headers["user-agent"] as string,
        rememberMe: rememberMe2fa,
        sessionTimeoutMinutes: tenantControls2fa?.sessionTimeoutMinutes,
      });
    } catch (err: any) {
      console.warn("[DeviceSession] 2FA session creation fallback:", err.message);
    }

    const { token, pqcProof } = issueHybridSessionToken({
      userId: user.id,
      email: user.email,
      tenantId: user.profile?.tenantId,
      roles,
      sessionId: sessionResult?.sessionId,
      ...(isAlumniOnly2fa ? { alumniOnly: true } : {}),
    });
    await recordLoginHistory(req, user.id, user.id);

    setAuthCookies(res, token, sessionResult?.refreshToken, req, { rememberMe: rememberMe2fa });

    emitAuthRouteAudit(req, {
      tenantId: userTenantId || null,
      actorId: user.id,
      actorEmail: user.email,
      action: "AUTH_LOGIN_SUCCESS",
      category: "auth",
      outcome: "SUCCESS",
      severity: "info",
      entityType: "Session",
      entityId: sessionResult?.sessionId || user.id,
      metadata: {
        method: user.twoFactorSecret && user.twoFactorEnabled ? "2fa_totp" : "2fa_email_otp",
        wasSetup,
        roles,
        isAlumniOnly: isAlumniOnly2fa || undefined,
      },
    });

    // Resolve user's tenant for post-login workspace redirection (Flow 1 & Flow 2)
    // Super admin users MUST stay on root platform domain and never be redirected to tenant subdomains
    let workspaceUrl: string | undefined;
    let tenantSlug: string | undefined;
    const isSuperAdminUser = roles.includes("super_admin") || Boolean(isSuperPortal);
    const effectiveTenantId = !isSuperAdminUser ? userTenantId : undefined;
    let tenantRecord2fa: { id: string; slug: string; name: string; isOnboarded: boolean } | null = null;
    if (effectiveTenantId) {
      tenantRecord2fa = await prisma.tenant.findUnique({
        where: { id: effectiveTenantId },
        select: { id: true, slug: true, name: true, isOnboarded: true },
      });
      if (tenantRecord2fa?.slug) {
        tenantSlug = tenantRecord2fa.slug;
        if (hostContext.type === "custom_domain" && (hostContext as any).domain) {
          workspaceUrl = getCustomDomainUrl((hostContext as any).domain);
        } else {
          const primaryCustomDomain = await prisma.tenantDomain.findFirst({
            where: {
              tenantId: effectiveTenantId,
              status: "approved",
              dnsStatus: "verified",
              isPrimary: true,
            },
            select: { domain: true },
          });
          if (primaryCustomDomain?.domain) {
            workspaceUrl = getCustomDomainUrl(primaryCustomDomain.domain);
          } else {
            const reqHost = getEffectiveRequestHost(req.headers).split(":")[0].toLowerCase();
            const derivedBase =
              !process.env.BASE_DOMAIN &&
                reqHost &&
                reqHost !== "localhost" &&
                reqHost !== "127.0.0.1" &&
                !reqHost.endsWith(".vercel.app")
                ? reqHost.startsWith("www.")
                  ? reqHost.slice(4)
                  : reqHost.split(".").length >= 3
                    ? reqHost.split(".").slice(1).join(".")
                    : reqHost
                : undefined;
            workspaceUrl = getWorkspaceUrl(tenantRecord2fa.slug, undefined, derivedBase);
          }
        }
      }
    }

    const canCompleteOnboarding2fa = roles.some((r) =>
      ["tenant_admin", "workspace_admin", "organization_admin", "admin", "owner"].includes(String(r).toLowerCase())
    );
    const requiresOnboarding2fa = Boolean(!isSuperAdminUser && tenantRecord2fa && !tenantRecord2fa.isOnboarded && canCompleteOnboarding2fa);

    invalidateAuthMeCache(user.id, effectiveTenantId || undefined);
    let loginRoleNav2fa: {
      defaultDashboardRoute?: string;
      workspaceModes?: any[];
      workspaceRole?: any;
      requiresOnboarding?: boolean;
      onboardingStatus?: string;
      onboardingRoute?: string;
      tourStatus?: string;
    } = {};
    if (typeof (prisma as any)?.tenantSubscription?.findFirst === "function") {
      try {
        const syntheticReq2fa: any = {
          ...req,
          user: {
            userId: user.id,
            email: user.email,
            tenantId: effectiveTenantId || undefined,
            roles,
            isImpersonating: false,
            pqcVerified: Boolean(req.pqcTransport?.verified),
            pqcAlg: PQC_SIG_ALGORITHM,
            pqcKid: pqcProof.keyId,
          },
          tenantId: effectiveTenantId || undefined,
        };
        const resolvedMe2fa = await resolveAuthMePayload(syntheticReq2fa, { bypassCache: true });
        if (resolvedMe2fa?.payload) {
          loginRoleNav2fa = {
            defaultDashboardRoute: resolvedMe2fa.payload.defaultDashboardRoute,
            workspaceModes: resolvedMe2fa.payload.workspaceModes,
            workspaceRole: resolvedMe2fa.payload.workspaceRole,
            requiresOnboarding: resolvedMe2fa.payload.requiresOnboarding,
            onboardingStatus: resolvedMe2fa.payload.onboardingStatus,
            onboardingRoute: resolvedMe2fa.payload.onboardingRoute,
            tourStatus: resolvedMe2fa.payload.tourStatus,
          };
        }
      } catch {
        // Non-fatal fallback
      }
    }

    const effectiveRequiresOnboarding2fa =
      typeof loginRoleNav2fa.requiresOnboarding === "boolean"
        ? loginRoleNav2fa.requiresOnboarding
        : requiresOnboarding2fa;

    return res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        profile: user.profile,
        roles,
        workspaceRole: loginRoleNav2fa.workspaceRole ?? null,
        twoFactorEnabled: true,
      },
      roles,
      workspaceRole: loginRoleNav2fa.workspaceRole ?? null,
      defaultDashboardRoute: loginRoleNav2fa.defaultDashboardRoute,
      workspaceModes: loginRoleNav2fa.workspaceModes,
      onboardingStatus: loginRoleNav2fa.onboardingStatus || (effectiveRequiresOnboarding2fa ? "PASSWORD_CONFIGURED" : "COMPLETED"),
      onboardingRoute: loginRoleNav2fa.onboardingRoute || (effectiveRequiresOnboarding2fa ? "/onboarding/personal-profile" : "/tenant/dashboard"),
      tourStatus: loginRoleNav2fa.tourStatus || "not_started",
      token,
      pqcProof,
      authSecurity: {
        protocol: PQC_PROTOCOL_VERSION,
        kem: PQC_KEM_ALGORITHM,
        sig: PQC_SIG_ALGORITHM,
        kdf: user.passwordHash?.startsWith("$argon2id$") ? PQC_KDF_ALGORITHM : "bcrypt-legacy",
        transportEncrypted: Boolean(req.pqcTransport?.verified),
        keyId: pqcProof.keyId,
      },
      refreshToken: sessionResult?.refreshToken,
      sessionId: sessionResult?.sessionId,
      tenantSlug,
      workspaceUrl,
      isOnboarded: tenantRecord2fa?.isOnboarded ?? true,
      requiresOnboarding: requiresOnboarding2fa,
      message: wasSetup
        ? "Two-Factor Authentication setup complete. Welcome to your workspace!"
        : "Verification successful. Welcome back!",
    });
  } catch (err: any) {
    console.error("[2fa/verify-login] error:", err);
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to verify 2FA code." });
  }
});

// POST /api/auth/2fa/resend
authRouter.post("/2fa/resend", ...authCredentialRateLimiter, async (req, res) => {
  try {
    const { mfaToken } = req.body;

    if (!mfaToken) {
      return res.status(400).json({ error: "MFA session token is required to resend verification code." });
    }

    let payload: any;
    try {
      payload = verifyMfaToken(mfaToken);
    } catch {
      return res.status(401).json({ error: "2FA session has expired. Please sign in again." });
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      include: {
        profile: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    // P0-AUTH-002: Reject Email OTP resend for TOTP-enrolled accounts (prevents TOTP -> Email OTP downgrade)
    if (payload.method === "totp" || Boolean(user.twoFactorSecret && user.twoFactorEnabled)) {
      return res.status(400).json({
        error: "Email OTP resend is not applicable when Authenticator App (TOTP) 2FA is active. Enter the 6-digit code from your authenticator app or use a backup recovery code.",
        code: "TOTP_RESEND_NOT_APPLICABLE",
      });
    }

    // Enforce 30-second resend cooldown (scoped to login_2fa)
    const eligibility = await checkResendEligibility(user.id, "login_2fa");
    if (!eligibility.allowed) {
      return res.status(429).json({
        error: `Please wait ${eligibility.secondsRemaining} second${eligibility.secondsRemaining === 1 ? "" : "s"} before requesting a new code.`,
        secondsRemaining: eligibility.secondsRemaining,
      });
    }

    // Invalidate prior unused OTP and generate a fresh one
    const { otp } = await createOrReplaceOtp(user.id, "login_2fa");

    // Send fresh OTP email
    const emailResult = await sendTwoFactorOtpEmail({
      toEmail: user.email,
      otp,
      fullName: user.profile?.fullName || undefined,
      isSetup: !user.twoFactorEnabled,
    });

    if (!emailResult.success) {
      console.warn(`[2FA RESEND] Email dispatch to ${maskEmail(user.email)} failed: ${emailResult.error}`);
      if (process.env.NODE_ENV === "development" && process.env.DEBUG_OTP_LOGS === "true") {
        console.log(`[DEV ONLY][2FA RESEND CODE] ${maskEmail(user.email)}: [${otp}]`);
      }
    }

    return res.json({
      success: true,
      emailSent: emailResult.success,
      emailError: emailResult.error || undefined,
      // PENTEST-006: NEVER leak plaintext 2FA OTP in production responses even when SMTP delivery fails
      devOtp: process.env.NODE_ENV !== "production" ? otp : undefined,
      message: emailResult.success
        ? "A fresh 6-digit verification code has been sent to your registered email."
        : `Fresh code generated, but email delivery encountered an issue (${emailResult.error}).`,
      maskedEmail: maskEmail(user.email),
      cooldownSeconds: 30,
    });
  } catch (err: any) {
    console.error("[2fa/resend] error:", err);
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to resend verification code." });
  }
});

// GET /api/auth/2fa/status
authRouter.get("/2fa/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        twoFactorEnabled: true,
        twoFactorConfirmedAt: true,
      },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const status = await TwoFactorService.getStatus(userId);

    return res.json({
      twoFactorEnabled: status.twoFactorEnabled,
      twoFactorMethod: status.twoFactorMethod,
      backupCodesRemaining: status.backupCodesRemaining,
      confirmedAt: status.confirmedAt,
      registeredEmail: user.email,
      maskedEmail: maskEmail(user.email),
    });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to get 2FA status." });
  }
});

// POST /api/auth/2fa/totp/initiate
authRouter.post("/2fa/totp/initiate", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || undefined;
    const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
    const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
    const reauth = {
      currentPassword: req.body?.currentPassword ?? req.body?.password,
      currentTotp: req.body?.currentTotp ?? req.body?.code,
    };

    const setupResult = await TwoFactorService.initiateTotpSetup(
      userId,
      tenantId,
      {
        ipAddress: clientIp,
        userAgent: req.headers["user-agent"] as string,
      },
      reauth
    );

    return res.json({
      success: true,
      secret: setupResult.secret,
      qrCode: setupResult.qrCode,
      otpauthUrl: setupResult.otpauthUrl,
      backupCodes: setupResult.backupCodes,
      issuer: "MasterHRMS",
      message: "Scan the QR code with your authenticator app (Google Authenticator, Authy, Microsoft Authenticator) and enter the 6-digit code.",
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to initiate TOTP setup." });
  }
});

// POST /api/auth/2fa/totp/confirm
authRouter.post("/2fa/totp/confirm", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const resolvedToken = String(req.body?.token ?? req.body?.code ?? "").trim();
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || undefined;

    if (!resolvedToken) {
      return res.status(400).json({ error: "6-digit TOTP verification code is required." });
    }

    const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
    const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");

    const confirmResult = await TwoFactorService.confirmTotpSetup(userId, resolvedToken, tenantId, {
      ipAddress: clientIp,
      userAgent: req.headers["user-agent"] as string,
    });

    if (!confirmResult.success) {
      return res.status((confirmResult as any).rateLimited ? 429 : 400).json({ error: confirmResult.error });
    }

    // Dispatch security notification email
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });

    if (user) {
      await sendTwoFactorSecurityEmail({
        toEmail: user.email,
        userName: user.profile?.fullName || user.email.split("@")[0],
        action: "ENABLED",
        tenantId,
      }).catch((emailErr) => console.warn("[2FA Confirm] security email warning:", emailErr.message));
    }

    invalidateAuthCache(userId, tenantId);
    invalidateAuthMeCache(userId, tenantId);

    return res.json({
      success: true,
      twoFactorEnabled: true,
      message: "Two-Factor Authentication is now active on your account.",
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to confirm TOTP setup." });
  }
});

// POST /api/auth/2fa/backup-codes/regenerate
authRouter.post("/2fa/backup-codes/regenerate", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { currentTotp } = req.body;
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || undefined;

    if (!currentTotp) {
      return res.status(400).json({ error: "Current 6-digit TOTP code is required to regenerate backup codes." });
    }

    const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
    const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");

    const result = await TwoFactorService.regenerateBackupCodes(userId, String(currentTotp), tenantId, {
      ipAddress: clientIp,
      userAgent: req.headers["user-agent"] as string,
    });

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    return res.json({
      success: true,
      backupCodes: result.backupCodes,
      message: "8 fresh backup recovery codes generated. Please store them securely.",
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to regenerate backup codes." });
  }
});

// POST /api/auth/2fa/disable
authRouter.post("/2fa/disable", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const currentTotp = req.body?.currentTotp ?? req.body?.code;
    const currentPassword = req.body?.currentPassword ?? req.body?.password;
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || undefined;

    if (!currentTotp && !currentPassword) {
      return res.status(400).json({ error: "Either your current 6-digit 2FA code or your current password is required to disable 2FA." });
    }

    const userRecord = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!userRecord) {
      return res.status(404).json({ error: "User not found." });
    }

    if (currentPassword) {
      const isMatch = await verifyPasswordQueued(String(currentPassword), userRecord.passwordHash);
      if (!isMatch) {
        return res.status(400).json({ error: "Incorrect current password." });
      }
      await prisma.user.update({
        where: { id: userId },
        data: {
          twoFactorEnabled: false,
          twoFactorSecret: null,
          twoFactorBackupCodes: null,
          twoFactorConfirmedAt: null,
        },
      });
      await prisma.twoFactorOtp.deleteMany({ where: { userId } }).catch(() => { });
      invalidateAuthCache(userId, tenantId);
      invalidateAuthMeCache(userId, tenantId);
      emitAuthRouteAudit(req, {
        tenantId: tenantId || null,
        actorId: userId,
        actorEmail: userRecord.email,
        action: "two_factor.disabled",
        category: "mfa",
        outcome: "SUCCESS",
        severity: "high",
        entityType: "User",
        entityId: userId,
        metadata: { method: "password_reauth" },
      });
    } else {
      const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");

      const result = await TwoFactorService.disableTwoFactor(userId, String(currentTotp), tenantId, {
        ipAddress: clientIp,
        userAgent: req.headers["user-agent"] as string,
      });

      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }
      invalidateAuthCache(userId, tenantId);
      invalidateAuthMeCache(userId, tenantId);
    }

    await sendTwoFactorSecurityEmail({
      toEmail: userRecord.email,
      userName: userRecord.profile?.fullName || userRecord.email.split("@")[0],
      action: "DISABLED",
      tenantId,
    }).catch((emailErr) => console.warn("[2FA Disable] security email warning:", emailErr.message));

    return res.json({
      success: true,
      twoFactorEnabled: false,
      message: "Two-Factor Authentication has been disabled.",
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to disable 2FA." });
  }
});

// POST /api/auth/2fa/setup-initiate (Legacy Email OTP compatibility)
authRouter.post("/2fa/setup-initiate", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      include: { profile: true },
    });

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const eligibility = await checkResendEligibility(user.id);
    if (!eligibility.allowed) {
      return res.status(429).json({
        error: `Please wait ${eligibility.secondsRemaining} seconds before requesting a new code.`,
        secondsRemaining: eligibility.secondsRemaining,
      });
    }

    const { otp } = await createOrReplaceOtp(user.id);

    let emailSent = true;
    try {
      await sendTwoFactorOtpEmail({
        toEmail: user.email,
        otp,
        fullName: user.profile?.fullName || undefined,
        isSetup: true,
      });
    } catch (mailErr: any) {
      emailSent = false;
      console.warn("[2FA Setup Initiate] Email delivery warning:", mailErr?.message || mailErr);
    }

    const mfaToken = generateMfaToken({ userId: user.id, email: user.email });
    const isProd = process.env.NODE_ENV === "production";

    return res.json({
      success: true,
      mfaToken,
      maskedEmail: maskEmail(user.email),
      emailSent,
      ...(!isProd && !emailSent ? { devOtp: otp } : {}),
      message: emailSent
        ? "A 6-digit setup verification code has been sent to your registered email."
        : "Verification code generated (SMTP unavailable in local dev).",
    });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to initiate 2FA setup." });
  }
});

// POST /api/auth/2fa/setup-confirm (Legacy Email OTP compatibility)
authRouter.post("/2fa/setup-confirm", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.body;
    const userId = req.user!.userId;

    if (!code) {
      return res.status(400).json({ error: "Verification code is required." });
    }

    const verification = await verifyOtpCode(userId, String(code));
    if (!verification.valid) {
      return res.status(400).json({ error: verification.error || "Invalid verification code." });
    }

    await prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorEnabled: true,
        twoFactorConfirmedAt: new Date(),
      },
    });
    invalidateAuthCache(userId, req.user!.tenantId || undefined);
    invalidateAuthMeCache(userId, req.user!.tenantId || undefined);

    emitAuthRouteAudit(req, {
      tenantId: req.user!.tenantId || null,
      actorId: userId,
      actorEmail: req.user!.email || null,
      action: "two_factor.email_otp_enabled",
      category: "mfa",
      outcome: "SUCCESS",
      severity: "info",
      entityType: "User",
      entityId: userId,
      metadata: { method: "EMAIL_OTP" },
    });

    return res.json({
      success: true,
      twoFactorEnabled: true,
      message: "Two-Factor Authentication is now enabled on your account.",
    });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to confirm 2FA setup." });
  }
});


// ── Secure Single-Use Cross-Origin Handoff Codes (Phase 2 §5 #1 + M-P2-11 + Serverless DB Persistence) ──
export const HANDOFF_CODE_TTL_MS = 30_000;
export const HANDOFF_CODE_MAX_ENTRIES = 2_000;
const HANDOFF_SETTING_SCOPE_ID = "auth_handoff";
const HANDOFF_SETTING_GROUP = "auth_handoff";

export interface HandoffCodeRecord {
  userId: string;
  tenantId: string | null;
  token: string;
  refreshToken?: string | null;
  sessionId?: string | null;
  roles?: string[];
  requires2FA?: boolean;
  mfaToken?: string | null;
  twoFactorMethod?: "TOTP" | "EMAIL_OTP";
  maskedEmail?: string | null;
  email?: string | null;
  isSetup?: boolean;
  pqcProof?: any;
  redirect: string | null;
  createdAt: number;
  expiresAt: number;
}

const handoffCodeStore = new Map<string, HandoffCodeRecord>();

function hashHandoffCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function deriveHandoffCipherKey(): Buffer {
  return crypto.createHash("sha256").update(`masterhrms-handoff-v1:${getJwtSecret()}`).digest();
}

function encryptHandoffRecord(record: HandoffCodeRecord): { v: 1; iv: string; tag: string; ct: string; expiresAt: number } {
  const key = deriveHandoffCipherKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(record), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    v: 1,
    iv: iv.toString("base64url"),
    tag: tag.toString("base64url"),
    ct: encrypted.toString("base64url"),
    expiresAt: record.expiresAt,
  };
}

function decryptHandoffRecord(envelope: any): HandoffCodeRecord | null {
  try {
    if (!envelope || envelope.v !== 1 || !envelope.iv || !envelope.tag || !envelope.ct) {
      return null;
    }
    const key = deriveHandoffCipherKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(String(envelope.iv), "base64url"));
    decipher.setAuthTag(Buffer.from(String(envelope.tag), "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(String(envelope.ct), "base64url")),
      decipher.final(),
    ]);
    return JSON.parse(decrypted.toString("utf8")) as HandoffCodeRecord;
  } catch {
    return null;
  }
}

function pruneExpiredHandoffCodes(now = Date.now()): void {
  for (const [key, entry] of handoffCodeStore.entries()) {
    if (now >= entry.expiresAt) {
      handoffCodeStore.delete(key);
    }
  }
}

/**
 * Validates that a handoff redirect target is strictly a safe relative path
 * (`startsWith("/") && !startsWith("//")`), rejecting protocol-relative,
 * absolute external URLs, backslash bypasses, and control characters.
 */
export function sanitizeHandoffRedirect(raw?: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return null;
  }
  if (trimmed.includes("\\") || trimmed.includes("://") || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost" || !parsed.pathname.startsWith("/")) {
      return null;
    }
  } catch {
    return null;
  }
  return trimmed;
}

export function createHandoffCodeRecord(input: {
  userId: string;
  tenantId?: string | null;
  token: string;
  refreshToken?: string | null;
  sessionId?: string | null;
  roles?: string[];
  requires2FA?: boolean;
  mfaToken?: string | null;
  twoFactorMethod?: "TOTP" | "EMAIL_OTP";
  maskedEmail?: string | null;
  email?: string | null;
  isSetup?: boolean;
  pqcProof?: any;
  redirect?: string | null;
  ttlMs?: number;
  now?: number;
}): { code: string; expiresAt: number; redirect: string | null; record: HandoffCodeRecord; hashed: string } {
  const now = input.now ?? Date.now();
  const ttlMs = input.ttlMs ?? HANDOFF_CODE_TTL_MS;

  if (handoffCodeStore.size >= HANDOFF_CODE_MAX_ENTRIES) {
    pruneExpiredHandoffCodes(now);
    while (handoffCodeStore.size >= HANDOFF_CODE_MAX_ENTRIES) {
      const oldestKey = handoffCodeStore.keys().next().value;
      if (oldestKey === undefined) break;
      handoffCodeStore.delete(oldestKey);
    }
  }

  const code = crypto.randomBytes(32).toString("base64url");
  const hashed = hashHandoffCode(code);
  const safeRedirect = input.redirect ? sanitizeHandoffRedirect(input.redirect) : null;
  const expiresAt = now + ttlMs;

  const record: HandoffCodeRecord = {
    userId: input.userId,
    tenantId: input.tenantId ?? null,
    token: input.token,
    refreshToken: input.refreshToken ?? null,
    sessionId: input.sessionId ?? null,
    roles: Array.isArray(input.roles) ? input.roles : undefined,
    requires2FA: input.requires2FA || undefined,
    mfaToken: input.mfaToken ?? null,
    twoFactorMethod: input.twoFactorMethod,
    maskedEmail: input.maskedEmail ?? null,
    email: input.email ?? null,
    isSetup: input.isSetup,
    pqcProof: input.pqcProof ?? null,
    redirect: safeRedirect,
    createdAt: now,
    expiresAt,
  };

  handoffCodeStore.set(hashed, record);

  return { code, expiresAt, redirect: safeRedirect, record, hashed };
}

/**
 * Serverless-safe handoff persistence: stores AES-256-GCM encrypted single-use
 * handoff record in PostgreSQL (`settings` table, zero schema migration) so
 * multi-instance Vercel Serverless Functions can issue on Lambda A and consume
 * atomically on Lambda B. Falls back gracefully to in-memory store in unit tests.
 */
export async function persistHandoffCodeRecord(input: {
  userId: string;
  tenantId?: string | null;
  token: string;
  refreshToken?: string | null;
  sessionId?: string | null;
  roles?: string[];
  requires2FA?: boolean;
  mfaToken?: string | null;
  twoFactorMethod?: "TOTP" | "EMAIL_OTP";
  maskedEmail?: string | null;
  email?: string | null;
  isSetup?: boolean;
  pqcProof?: any;
  redirect?: string | null;
  ttlMs?: number;
  now?: number;
}): Promise<{ code: string; expiresAt: number; redirect: string | null }> {
  const created = createHandoffCodeRecord(input);
  try {
    const db: any = rawPrisma || prisma;
    if (db?.setting?.create) {
      const encrypted = encryptHandoffRecord(created.record);
      await db.setting.create({
        data: {
          scope: "GLOBAL",
          scopeId: HANDOFF_SETTING_SCOPE_ID,
          group: HANDOFF_SETTING_GROUP,
          key: `hc:${created.hashed}`,
          valueJson: encrypted,
          valueType: "json",
          isSecret: true,
        },
      });
      // Fire-and-forget cleanup of expired handoff records
      if (typeof db.$executeRawUnsafe === "function") {
        void db
          .$executeRawUnsafe(
            `DELETE FROM settings WHERE scope = 'GLOBAL' AND scope_id = $1 AND "group" = $2 AND COALESCE((value_json->>'expiresAt')::bigint, 0) < $3`,
            HANDOFF_SETTING_SCOPE_ID,
            HANDOFF_SETTING_GROUP,
            Date.now() - 60_000
          )
          .catch(() => {});
      }
    }
  } catch (err: any) {
    console.warn("[Handoff] DB persistence fallback to process memory:", err?.message);
  }
  return { code: created.code, expiresAt: created.expiresAt, redirect: created.redirect };
}

export function consumeHandoffCodeRecord(
  code: string,
  now = Date.now()
): { ok: true; record: HandoffCodeRecord } | { ok: false; reason: "not_found" | "expired" } {
  const trimmed = String(code || "").trim();
  if (!trimmed) return { ok: false, reason: "not_found" };
  const hashed = hashHandoffCode(trimmed);
  const record = handoffCodeStore.get(hashed);
  if (!record) {
    return { ok: false, reason: "not_found" };
  }
  // Single-use atomic delete BEFORE expiry check so replays never succeed
  handoffCodeStore.delete(hashed);
  if (now >= record.expiresAt) {
    return { ok: false, reason: "expired" };
  }
  return { ok: true, record };
}

export async function consumePersistentHandoffCodeRecord(
  code: string,
  now = Date.now()
): Promise<{ ok: true; record: HandoffCodeRecord } | { ok: false; reason: "not_found" | "expired" }> {
  const trimmed = String(code || "").trim();
  if (!trimmed) return { ok: false, reason: "not_found" };
  const hashed = hashHandoffCode(trimmed);
  const key = `hc:${hashed}`;

  // 1. Atomic single-use consume from PostgreSQL first (works across Vercel serverless instances)
  try {
    const db: any = rawPrisma || prisma;
    if (typeof db?.$queryRawUnsafe === "function") {
      const deletedRows: any[] = await db.$queryRawUnsafe(
        `DELETE FROM settings WHERE scope = 'GLOBAL' AND scope_id = $1 AND "group" = $2 AND key = $3 RETURNING value_json`,
        HANDOFF_SETTING_SCOPE_ID,
        HANDOFF_SETTING_GROUP,
        key
      );
      if (Array.isArray(deletedRows) && deletedRows.length > 0) {
        // Also purge any local memory mirror on the same instance so it can never be replayed
        handoffCodeStore.delete(hashed);
        const decrypted = decryptHandoffRecord(deletedRows[0]?.value_json);
        if (!decrypted) {
          return { ok: false, reason: "not_found" };
        }
        if (now >= decrypted.expiresAt) {
          return { ok: false, reason: "expired" };
        }
        return { ok: true, record: decrypted };
      }
    }
  } catch (err: any) {
    console.warn("[Handoff] DB consume fallback to process memory:", err?.message);
  }

  // 2. Fallback to process-local store (unit tests or DB-less local dev)
  return consumeHandoffCodeRecord(trimmed, now);
}

export function clearHandoffCodeStore(): void {
  handoffCodeStore.clear();
}

export function getHandoffCodeStoreSize(): number {
  return handoffCodeStore.size;
}

// POST /api/auth/handoff-code (Authenticated: mint cryptographic 32-byte single-use code, 60s TTL, DB-backed)
authRouter.post("/handoff-code", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const authHeader = String(req.headers.authorization || "");
    const headerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const cookieToken = typeof (req as any).cookies?.hrms_auth_token === "string"
      ? (req as any).cookies.hrms_auth_token.trim()
      : "";
    const cookieRefreshToken = typeof (req as any).cookies?.hrms_refresh_token === "string"
      ? (req as any).cookies.hrms_refresh_token.trim()
      : "";
    const token = headerToken || cookieToken || (typeof req.body?.token === "string" ? req.body.token.trim() : "");
    if (!token) {
      return res.status(400).json({
        error: "Active session token is required to create a handoff code.",
        code: "MISSING_TOKEN",
      });
    }

    const rawRedirect = req.body?.redirect;
    let safeRedirect: string | null = null;
    if (rawRedirect !== undefined && rawRedirect !== null && String(rawRedirect).trim() !== "") {
      safeRedirect = sanitizeHandoffRedirect(rawRedirect);
      if (!safeRedirect) {
        return res.status(400).json({
          error: "Invalid redirect path. Only safe relative paths starting with '/' are allowed.",
          code: "INVALID_REDIRECT",
        });
      }
    }

    const headerPqcSig =
      typeof req.headers["x-pqc-signature"] === "string" ? req.headers["x-pqc-signature"].trim() : "";
    const pqcProof =
      req.body?.pqcProof && typeof req.body.pqcProof === "object"
        ? req.body.pqcProof
        : headerPqcSig
          ? { signatureB64u: headerPqcSig }
          : null;

    const created = await persistHandoffCodeRecord({
      userId: req.user!.userId,
      tenantId: req.user!.tenantId || req.tenantId || null,
      token,
      refreshToken: cookieRefreshToken || null,
      sessionId: req.user?.sessionId || null,
      roles: Array.isArray(req.user?.roles) ? req.user!.roles : undefined,
      pqcProof,
      redirect: safeRedirect,
    });

    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      code: created.code,
      redirect: created.redirect,
      expiresAt: new Date(created.expiresAt).toISOString(),
      expiresInSeconds: Math.round(HANDOFF_CODE_TTL_MS / 1000),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to generate handoff code." });
  }
});

// POST /api/auth/exchange-handoff (Public: atomically consumes single-use DB-backed code once, setting HttpOnly cookies + returning { token, redirect })
authRouter.post("/exchange-handoff", ...authCredentialRateLimiter, async (req: Request, res: Response) => {
  try {
    const rawCode = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!rawCode || rawCode.length < 16) {
      return res.status(400).json({
        error: "A valid single-use handoff code is required.",
        code: "INVALID_HANDOFF_CODE",
      });
    }

    const consumed = await consumePersistentHandoffCodeRecord(rawCode);
    if (!consumed.ok) {
      const failureReason = "reason" in consumed ? consumed.reason : "not_found";
      return res.status(401).json({
        error:
          failureReason === "expired"
            ? "Handoff code has expired. Please sign in again."
            : "Handoff code is invalid or has already been used.",
        code: failureReason === "expired" ? "HANDOFF_CODE_EXPIRED" : "HANDOFF_CODE_INVALID",
      });
    }

    const userAgent = String(req.headers["user-agent"] || "");
    const isMobileClient =
      req.headers["x-client-platform"] === "mobile" ||
      req.headers["x-mobile-app"] === "true" ||
      String(req.body?.client || "").toLowerCase() === "mobile" ||
      userAgent.includes("MasterHRMS-Mobile") ||
      userAgent.includes("Expo");

    // P0-AUTH-003: Reject super_admin handoff exchange on native mobile clients
    if (isMobileClient) {
      let recordRoles: string[] = Array.isArray(consumed.record.roles) ? consumed.record.roles : [];
      if (recordRoles.length === 0 && consumed.record.token) {
        try {
          const decodedToken = verifyToken(consumed.record.token);
          if (Array.isArray(decodedToken?.roles)) recordRoles = decodedToken.roles;
        } catch {}
      }
      if (recordRoles.length === 0 && consumed.record.userId && prisma?.user?.findUnique) {
        try {
          const u = await prisma.user.findUnique({
            where: { id: consumed.record.userId },
            select: { roles: { select: { role: true } } },
          });
          if (Array.isArray(u?.roles)) {
            recordRoles = u.roles.map((r: any) => String(r.role || ""));
          }
        } catch {}
      }
      if (recordRoles.some((r) => String(r).toLowerCase() === "super_admin")) {
        return res.status(403).json({
          error: "Access denied. Super Administrator accounts cannot log in to the mobile application.",
          code: "SUPER_ADMIN_MOBILE_ACCESS_DENIED",
        });
      }
    }

    const safeRedirect = consumed.record.redirect
      ? sanitizeHandoffRedirect(consumed.record.redirect)
      : null;

    // P0-AUTH-003: When OAuth requires 2FA, return mfaToken challenge WITHOUT setting auth cookies or minting a session
    if (consumed.record.requires2FA && consumed.record.mfaToken) {
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({
        success: true,
        requires2FA: true,
        mfaToken: consumed.record.mfaToken,
        twoFactorMethod: consumed.record.twoFactorMethod || "EMAIL_OTP",
        maskedEmail: consumed.record.maskedEmail || undefined,
        email: consumed.record.email || undefined,
        isSetup: Boolean(consumed.record.isSetup),
        redirect: safeRedirect,
        userId: consumed.record.userId,
        tenantId: consumed.record.tenantId,
      });
    }

    let resolvedSessionId = consumed.record.sessionId || null;
    if (!resolvedSessionId && consumed.record.token) {
      try {
        const decodedToken = verifyToken(consumed.record.token);
        if (decodedToken?.sessionId) resolvedSessionId = decodedToken.sessionId;
      } catch {}
    }

    setAuthCookies(res, consumed.record.token, consumed.record.refreshToken || null, req);
    emitAuthRouteAudit(req, {
      tenantId: consumed.record.tenantId || null,
      actorId: consumed.record.userId,
      actorEmail: consumed.record.email || null,
      action: "AUTH_LOGIN_SUCCESS",
      category: "auth",
      outcome: "SUCCESS",
      severity: "info",
      entityType: "Session",
      entityId: resolvedSessionId || consumed.record.userId,
      metadata: { method: "handoff_exchange", isMobileClient },
    });
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      token: consumed.record.token,
      ...(isMobileClient
        ? {
            refreshToken: consumed.record.refreshToken || null,
            sessionId: resolvedSessionId,
          }
        : {}),
      pqcProof: consumed.record.pqcProof || null,
      redirect: safeRedirect,
      userId: consumed.record.userId,
      tenantId: consumed.record.tenantId,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to exchange handoff code." });
  }
});

/**
 * Shared authoritative `/api/auth/me` payload resolver (cached via authMeCache).
 * Used by both `GET /api/auth/me` and `GET /api/v1/workspace/bootstrap`.
 */
export async function resolveAuthMePayload(
  req: AuthRequest,
  options?: { bypassCache?: boolean }
): Promise<{ payload: any; cacheHit: boolean } | null> {
  const isImpersonating = Boolean(req.user?.isImpersonating);
  const cacheTenantId = req.user?.tenantId || req.tenantId || null;
  const bypassCache = Boolean(options?.bypassCache);
  const cacheKey = buildAuthMeCacheKey({
    userId: req.user!.userId,
    tenantId: cacheTenantId,
    isImpersonating,
    impersonatorEmail: req.user?.impersonatorEmail || null,
    pqcVerified: Boolean(req.user?.pqcVerified),
    pqcAlg: req.user?.pqcAlg || null,
    pqcKid: req.user?.pqcKid || null,
  });

  if (!bypassCache) {
    const cachedPayload = getCachedAuthMe(cacheKey);
    if (cachedPayload) {
      return { payload: cachedPayload, cacheHit: true };
    }
  }

  const db = rawPrisma || prisma;
  const user = await db.user.findUnique({
    where: { id: req.user!.userId },
    include: {
      profile: {
        include: {
          tenant: true,
        },
      },
      roles: true,
      employees: {
        select: {
          id: true,
          tenantId: true,
          status: true,
          position: true,
          designation: { select: { id: true, name: true } },
          department: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!user) {
    return null;
  }

  const tenantId = isImpersonating && req.user?.tenantId ? req.user.tenantId : user!.profile?.tenantId;
  let roles = await resolveEffectiveUserRoles(user!, tenantId);

  let workspaceRole: any = null;
  let permissions: string[] = [];
  let enabledModules: string[] = [];
  let coreModules: ResolvedCoreModuleState[] = [];
  let activeAddons: string[] = [];
  let allowedDashboards: string[] = [];

  const isSuper = roles.includes("super_admin") && !isImpersonating;

  let impersonatedTenantRecord: any = null;
  if (isImpersonating && tenantId) {
    impersonatedTenantRecord = await db.tenant.findUnique({ where: { id: tenantId } });
    if (impersonatedTenantRecord && user!.profile) {
      (user!.profile as any).tenantId = impersonatedTenantRecord.id;
      (user!.profile as any).tenant = impersonatedTenantRecord;
    }
    roles = ["tenant_admin", "admin", "workspace_admin", "hr_admin"];
  }

  if (isSuper) {
    // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity
    const allPerms = await db.permission.findMany({ select: { code: true } });
    permissions = allPerms.map((p) => p.code);
    workspaceRole = {
      id: "super_admin_role",
      name: "Super Administrator",
      description: "Global Platform Administrator with full system control",
      isActive: true,
      isSystem: true,
    };
    allowedDashboards = ERP_MODULES.filter((m) => m.key !== "analytics").map((m) => m.key);
    allowedDashboards.push("analytics");
    enabledModules = Array.from(new Set([...ERP_MODULES.map((m) => m.key), ...CORE_MODULES.map((m) => m.key)]));
    const gSettings = await getGlobalCoreModuleSettings();
    coreModules = CORE_MODULES.map((m) => ({
      ...m,
      globallyAvailable: gSettings[m.key]?.globallyAvailable ?? true,
      defaultMode: gSettings[m.key]?.defaultMode ?? m.defaultMode,
      superAdminOverride: "inherit" as const,
      entitled: true,
      isEnabled: true,
      effectiveEnabled: true,
      source: "super_admin" as const,
      canToggle: true,
      canPurchase: false,
      monthlyPrice: gSettings[m.key]?.monthlyPrice ?? m.defaultMonthlyPrice,
      annualPrice: gSettings[m.key]?.annualPrice ?? m.defaultAnnualPrice,
      currency: gSettings[m.key]?.currency ?? "INR",
    }));
    activeAddons = ["*"];
  } else if (tenantId) {
    const [resolvedCoreMods, tenantAddons, initialAssignment, platformAddonRows, userOverrides] = await Promise.all([
      resolveTenantCoreModules(tenantId),
      // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (tenantAddon) requires complete scoped set for transactional/business integrity
      db.tenantAddon.findMany({
        where: {
          tenantId,
          OR: [
            { status: { in: ["active", "trial"] } },
            { superAdminOverride: "force_enabled" },
          ],
        },
      }),
      db.userRoleAssignment.findUnique({
        where: {
          userId_tenantId: {
            userId: user!.id,
            tenantId,
          },
        },
        include: {
          role: {
            include: {
              permissions: {
                include: { permission: true },
              },
            },
          },
        },
      }),
      // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (addon) requires complete scoped set for transactional/business integrity
      db.addon.findMany({
        where: { status: { not: "active" } },
        select: { slug: true },
      }),
      db.userPermissionOverride
        // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (userPermissionOverride) requires complete scoped set for transactional/business integrity
        ? db.userPermissionOverride.findMany({
          where: { userId: user!.id, tenantId },
          include: { permission: { select: { code: true } } },
        }).catch(() => [])
        : Promise.resolve([]),
    ]);

    coreModules = resolvedCoreMods;
    const platformDisabledSet = new Set(platformAddonRows.map((a) => a.slug.toLowerCase()));
    const nowTime = new Date();
    const activeAddonSlugs = new Set<string>();
    for (const a of tenantAddons) {
      const slug = a.addonSlug.toLowerCase();
      if (platformDisabledSet.has(slug)) continue;
      const override = (a as any).superAdminOverride;
      if (override === "force_enabled") {
        activeAddonSlugs.add(slug);
        continue;
      }
      if (
        (a.status === "active" || a.status === "trial") &&
        (!a.trialEndsAt || new Date(a.trialEndsAt) > nowTime) &&
        override !== "force_disabled"
      ) {
        activeAddonSlugs.add(slug);
      }
    }

    enabledModules = expandEnabledModuleKeys(coreModules);

    // Include active tenant add-on slugs in enabledModules when their parent Core Module is enabled
    const { getAddonParentCoreModule } = await import("../lib/core-modules");
    const activeCoreKeySet = new Set(coreModules.filter((m) => m.effectiveEnabled).map((m) => m.key));
    for (const addonSlug of activeAddonSlugs) {
      if (resolveCoreModuleKey(addonSlug)) continue;
      const parentCore = getAddonParentCoreModule(addonSlug);
      if (parentCore && !activeCoreKeySet.has(parentCore)) continue;
      if (!enabledModules.includes(addonSlug)) {
        enabledModules.push(addonSlug);
      }
    }
    // Uninstalled optional add-ons are strictly not injected into enabledModules.
    // Add-ons must be explicitly installed by the tenant to be enabled.
    let assignment = initialAssignment;

    const isAdminUser =
      (roles as string[]).includes("admin") ||
      (roles as string[]).includes("workspace_admin") ||
      (roles as string[]).includes("tenant_admin") ||
      (roles as string[]).includes("hr_admin") ||
      (roles as string[]).includes("Workspace Admin");

    if (!assignment && isAdminUser) {
      const adminRole = await db.workspaceRole.findUnique({
        where: { tenantId_name: { tenantId, name: "Workspace Admin" } },
        include: {
          permissions: { include: { permission: true } },
        },
      });
      if (adminRole) {
        await db.userRoleAssignment.create({
          data: {
            userId: user!.id,
            tenantId,
            roleId: adminRole.id,
          },
        });
        assignment = { role: adminRole } as any;
      }
    }

    let deniedPermissions: string[] = [];
    let permissionScopes: Record<string, string> = {};

    if (isImpersonating && tenantId) {
      // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity
      const allPerms = await db.permission.findMany({ select: { code: true } });
      permissions = allPerms.map((p) => p.code);
      workspaceRole = {
        id: "impersonated_workspace_admin",
        name: "Workspace Admin",
        description: "Super Admin impersonating Workspace Admin",
        isActive: true,
        isSystem: true,
      };
    } else if (assignment?.role && assignment.role.isActive) {
      workspaceRole = {
        id: assignment.role.id,
        name: assignment.role.name,
        description: assignment.role.description,
        isActive: assignment.role.isActive,
        isSystem: assignment.role.isSystem,
      };

      if (assignment.role.name === "Workspace Admin") {
        // @bounded-exception: internal-service-helper — Internal FN resolveAuthMePayload (permission) requires complete scoped set for transactional/business integrity
        const allPerms = await db.permission.findMany({ select: { code: true } });
        permissions = allPerms.map((p) => p.code);
        if (!roles.includes("tenant_admin")) roles.push("tenant_admin");
        if (!roles.includes("admin")) roles.push("admin");
        if (!roles.includes("workspace_admin")) roles.push("workspace_admin");
        roles = roles.filter((r) => r !== "hr_admin");
      } else {
        permissions = assignment.role.permissions.map((rp) => rp.permission.code);
      }
    } else {
      const employeeRole = await db.workspaceRole.findUnique({
        where: { tenantId_name: { tenantId, name: "Employee" } },
        include: {
          permissions: { include: { permission: true } },
        },
      });
      if (employeeRole && employeeRole.isActive) {
        workspaceRole = {
          id: employeeRole.id,
          name: employeeRole.name,
          description: employeeRole.description,
          isActive: employeeRole.isActive,
          isSystem: employeeRole.isSystem,
        };
        permissions = employeeRole.permissions.map((rp) => rp.permission.code);
      }
    }

    if (!isImpersonating && Array.isArray(userOverrides) && userOverrides.length > 0) {
      const { resolveEffectivePermissions } = await import("../lib/permission-matcher");
      const eff = resolveEffectivePermissions({
        rolePermissions: permissions,
        roleScopes: (assignment?.role as any)?.permissionScopes || undefined,
        overrides: userOverrides.map((ov: any) => ({
          code: ov.permission?.code || "",
          effect: ov.effect,
          scope: ov.scope,
          expiresAt: ov.expiresAt,
        })),
      });
      permissions = eff.grantedPermissions;
      deniedPermissions = eff.deniedPermissions;
      permissionScopes = eff.permissionScopes;
    } else if ((assignment?.role as any)?.permissionScopes) {
      permissionScopes = (assignment?.role as any).permissionScopes;
    }

    const isEmployeeSystemRole = workspaceRole?.name === "Employee";
    allowedDashboards = ERP_MODULES.filter((mod) => {
      const isModEnabled = enabledModules.includes(mod.key);
      const hasDashboardPerm =
        workspaceRole?.name === "Workspace Admin" ||
        matchesPermissionCode(mod.permission, permissions) ||
        (mod.key === "hrm" && !isEmployeeSystemRole && permissions.some((p) => p.startsWith("hrm.")));
      return isModEnabled && hasDashboardPerm && !matchesPermissionCode(mod.permission, deniedPermissions);
    }).map((m) => m.key);

    activeAddons = Array.from(activeAddonSlugs);
    (req as any)._resolvedDeniedPermissions = deniedPermissions;
    (req as any)._resolvedPermissionScopes = permissionScopes;
  }

  const matchingEmployee = user!.employees?.find((e: any) => e.tenantId === tenantId) || user!.employees?.[0];
  let directReportsCount = 0;
  let hasManagerDelegation = false;
  if (tenantId && matchingEmployee?.id && !isSuper) {
    const today = new Date();
    const [drCount, delCount] = await Promise.all([
      db.employee
        ?.count?.({
          where: {
            tenantId,
            managerId: matchingEmployee.id,
            status: { not: "terminated" },
          },
        })
        .catch(() => 0) ?? Promise.resolve(0),
      (db as any).approvalDelegation
        ?.count?.({
          where: {
            tenantId,
            delegateId: matchingEmployee.id,
            status: "ACTIVE",
            startDate: { lte: today },
            endDate: { gte: today },
          },
        })
        .catch(() => 0) ?? Promise.resolve(0),
    ]);
    directReportsCount = Number(drCount || 0);
    hasManagerDelegation = Number(delCount || 0) > 0;
  }
  const hasDirectReports = directReportsCount > 0;
  const isAlumniMode = Boolean(
    !isSuper &&
      !isImpersonating &&
      matchingEmployee &&
      ["terminated", "exited", "alumni", "relieved", "resigned"].includes(
        String(matchingEmployee.status || "").toLowerCase()
      )
  );

  const roleDashboardCtx = resolveUserRoleDashboardContext({
    tenantId: tenantId || null,
    roles,
    workspaceRole,
    permissions,
    deniedPermissions: (req as any)._resolvedDeniedPermissions || [],
    allowedDashboards,
    enabledModules,
    coreModules,
    isSuperAdmin: isSuper,
    isImpersonating,
    isAlumniMode,
    hasDirectReports,
    directReportsCount,
    hasManagerDelegation,
  });

  const resolvedDesignation =
    matchingEmployee?.designation?.name ||
    matchingEmployee?.position ||
    workspaceRole?.name ||
    (roles.includes("hr_admin")
      ? "HR Administrator"
      : roles.includes("tenant_admin")
        ? "Organization Administrator"
        : roles.includes("manager")
          ? "Team Manager"
          : "Employee");

  const effectiveTenant = impersonatedTenantRecord || user!.profile?.tenant || null;
  const isTenantAdminForOnboarding = Boolean(
    roles.some((r) =>
      ["tenant_admin", "workspace_admin", "organization_admin", "company_admin", "admin", "owner"].includes(
        String(r).toLowerCase()
      )
    ) ||
      ["workspaceadmin", "tenantadmin", "organizationadmin", "companyadmin", "owner"].includes(
        String(workspaceRole?.name || "")
          .toLowerCase()
          .replace(/[-_ ]/g, "")
      )
  );
  const onboardingGate = await resolveOnboardingGateForUser({
    tenantId: tenantId || null,
    isSuperAdmin: isSuper,
    isImpersonating,
    isTenantAdmin: isTenantAdminForOnboarding,
    tenantIsOnboarded:
      typeof (effectiveTenant as any)?.isOnboarded === "boolean"
        ? (effectiveTenant as any).isOnboarded
        : undefined,
    tenantCreatedAt: (effectiveTenant as any)?.createdAt ?? null,
    tenantName: (effectiveTenant as any)?.name ?? undefined,
  }).catch(() => ({
    requiresOnboarding: false,
    onboardingStatus: "COMPLETED" as const,
    onboardingRoute: "/tenant/dashboard",
    tourStatus: "completed" as const,
    tourCurrentStep: 0,
  }));

  const enhancedProfile = {
    ...user!.profile,
    tenantId: tenantId || user!.profile?.tenantId || null,
    tenant: effectiveTenant,
    designation: resolvedDesignation,
    position: matchingEmployee?.position || resolvedDesignation,
    department: matchingEmployee?.department?.name || null,
  };

  const mePayload = {
    id: user!.id,
    email: user!.email,
    tenant_id: tenantId || null,
    tenantId: tenantId || null,
    tenant: effectiveTenant,
    profile: enhancedProfile,
    designation: resolvedDesignation,
    roles,
    workspaceRole,
    permissions,
    deniedPermissions: (req as any)._resolvedDeniedPermissions || [],
    permissionScopes: (req as any)._resolvedPermissionScopes || {},
    permissionVersion: (user as any)?.permissionVersion ?? 1,
    enabledModules,
    coreModules,
    activeAddons,
    allowedDashboards,
    defaultDashboardRoute: roleDashboardCtx.defaultDashboardRoute,
    workspaceModes: roleDashboardCtx.workspaceModes,
    primaryModeId: roleDashboardCtx.primaryModeId,
    canSwitchModes: roleDashboardCtx.canSwitchModes,
    requiresOnboarding: onboardingGate.requiresOnboarding,
    onboardingStatus: onboardingGate.onboardingStatus,
    onboardingRoute: onboardingGate.onboardingRoute,
    tourStatus: onboardingGate.tourStatus,
    tourCurrentStep: onboardingGate.tourCurrentStep,
    hasDirectReports,
    directReportsCount,
    hasManagerDelegation,
    isAlumniMode,
    twoFactorEnabled: user!.twoFactorEnabled,
    authSecurity: {
      protocol: PQC_PROTOCOL_VERSION,
      kem: PQC_KEM_ALGORITHM,
      sig: PQC_SIG_ALGORITHM,
      kdf: user!.passwordHash?.startsWith("$argon2id$") ? PQC_KDF_ALGORITHM : "bcrypt-legacy",
      pqcSessionVerified: Boolean(req.user?.pqcVerified),
      pqcAlg: req.user?.pqcAlg || null,
      pqcKid: req.user?.pqcKid || null,
    },
    ...(isImpersonating
      ? {
        isImpersonating: true,
        impersonatorEmail: req.user?.impersonatorEmail || null,
        impersonationType: "super_admin",
      }
      : (req.user as any)?.impersonationType === "tenant_admin" && (req.user as any)?.impersonatorUserId
        ? {
          impersonationType: "tenant_admin",
          impersonatorEmail: req.user?.impersonatorEmail || null,
        }
        : {}),
  };

  setCachedAuthMe(
    cacheKey,
    {
      userId: user!.id,
      tenantId: cacheTenantId,
      resolvedTenantId: tenantId || cacheTenantId,
    },
    mePayload
  );
  return { payload: mePayload, cacheHit: false };
}

// GET /api/auth/me
authRouter.get("/me", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const bypassCache = req.query.fresh === "1" || req.query.refresh === "1";
    const resolved = await resolveAuthMePayload(req, { bypassCache });
    if (!resolved) {
      return res.status(404).json({ error: "User not found" });
    }
    res.setHeader("X-Auth-Me-Cache", resolved.cacheHit ? "HIT" : "MISS");
    return res.json(resolved.payload);
  } catch (err: any) {
    console.error("[/auth/me] Workspace initialization error:", err);
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || "Validation failed" });
    }
    return res.status(err.status || 500).json({
      error: "Workspace temporarily unavailable. Please retry or sign in again.",
      code: "WORKSPACE_INIT_ERROR",
    });
  }
});

// POST /api/auth/claim-super-admin
authRouter.post("/claim-super-admin", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const existingSuper = await prisma.userRole.findFirst({
      where: { role: "super_admin" },
    });

    if (existingSuper) {
      return res.status(400).json({
        success: false,
        error: "A super admin already exists. Ask them to promote your account.",
      });
    }

    await prisma.userRole.create({
      data: {
        id: crypto.randomUUID(),
        userId: req.user!.userId,
        role: "super_admin",
      },
    });
    invalidateAuthCache(req.user!.userId);
    invalidateAuthMeCache(req.user!.userId);

    return res.json({ success: true, message: "Super admin claimed successfully." });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/auth/bootstrap-tenant - Disabled (Super Admin provisions tenants manually)
authRouter.post("/bootstrap-tenant", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const existingProfile = await prisma.profile.findUnique({
      where: { userId: req.user!.userId },
      select: { tenantId: true },
    });
    if (existingProfile?.tenantId) {
      return res.status(409).json({ error: "Your account already belongs to a workspace." });
    }
    return res.status(403).json({
      error: "Self-service workspace creation is disabled. Organizations are created exclusively by a Platform Super Administrator.",
      code: "SIGNUP_DISABLED",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to check workspace status." });
  }
});

// PUT /api/auth/profile
authRouter.put("/profile", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const { fullName, email, phone, avatarUrl, password } = req.body || {};

    if (password !== undefined && password !== null && String(password).length > 0) {
      return res.status(403).json({
        error: "Password cannot be changed via PUT /api/auth/profile. Use POST /api/auth/change-password with your current password.",
        code: "USE_CHANGE_PASSWORD_ENDPOINT",
      });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!currentUser) {
      return res.status(404).json({ error: "User account not found." });
    }

    const nextEmail = currentUser.email;
    if (email !== undefined && typeof email === "string") {
      const cleanedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
        return res.status(400).json({ error: "Please enter a valid email address." });
      }
      if (cleanedEmail !== currentUser.email.toLowerCase()) {
        return res.status(403).json({
          error: "Direct unverified email changes are disabled. Contact your administrator or complete email verification first.",
          code: "EMAIL_VERIFICATION_REQUIRED",
        });
      }
    }

    const profileUpdates: Record<string, any> = {};
    if (fullName !== undefined && typeof fullName === "string" && fullName.trim()) {
      profileUpdates.fullName = fullName.trim();
    }
    if (phone !== undefined) {
      profileUpdates.phone = phone ? String(phone).trim() : null;
    }
    if (avatarUrl !== undefined) {
      profileUpdates.avatarUrl = avatarUrl;
    }

    if (Object.keys(profileUpdates).length > 0) {
      if (currentUser.profile) {
        await prisma.profile.update({
          where: { userId },
          data: profileUpdates,
        });
      } else {
        await prisma.profile.create({
          data: {
            userId,
            fullName: profileUpdates.fullName || nextEmail.split("@")[0],
            email: nextEmail,
            phone: profileUpdates.phone ?? null,
            avatarUrl: profileUpdates.avatarUrl ?? null,
            tenantId: req.tenantId || null,
          },
        });
      }
    }

    // Also sync name and phone to linked Employee records in DB
    const empUpdates: Record<string, any> = {};
    if (profileUpdates.fullName) {
      const parts = String(profileUpdates.fullName).trim().split(/\s+/);
      empUpdates.firstName = parts[0] || profileUpdates.fullName;
      empUpdates.lastName = parts.slice(1).join(" ") || "";
    }
    if (phone !== undefined) empUpdates.phone = phone ? String(phone).trim() : null;
    if (Object.keys(empUpdates).length > 0) {
      await prisma.employee
        .updateMany({
          where: { userId },
          data: empUpdates,
        })
        .catch(() => { });
    }

    const updatedUser = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: {
          include: {
            tenant: true,
          },
        },
        roles: true,
        employees: {
          select: {
            id: true,
            tenantId: true,
            status: true,
            position: true,
            designation: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
          },
        },
      },
    });

    // Invalidate auth cache & chat profile cache immediately
    invalidateAuthCache(userId, req.tenantId);
    invalidateAuthMeCache(userId, req.tenantId);
    invalidateChatProfileCache(userId, req.tenantId);

    return res.json({
      success: true,
      requireRelogin: false,
      message: "Profile information updated successfully.",
      user: {
        id: updatedUser!.id,
        email: updatedUser!.email,
        profile: updatedUser!.profile,
        roles: updatedUser!.roles.map((r) => r.role),
      },
    });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/auth/logout - Immediately clear server-side authorization cache & revoke device push subscription
authRouter.post("/logout", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const tenantId = req.user?.tenantId || req.tenantId;
    const { deviceId, endpoint } = req.body || {};

    if (userId) {
      invalidateAuthCache(userId, tenantId || undefined);
      invalidateAuthMeCache(userId, tenantId || undefined);
      invalidateChatProfileCache(userId, tenantId || undefined);

      // If deviceId or endpoint supplied, revoke this specific device's push subscription
      if (tenantId && (deviceId || endpoint)) {
        await PushSubscriptionStore.revokeDeviceSubscription(tenantId, userId, deviceId || endpoint);
      }

      // Revoke the specific device session if available in token or body
      const sessionId = (req.user as any)?.sessionId || req.body?.sessionId;
      if (sessionId) {
        await revokeSession(sessionId, userId).catch(() => { });
      }

      emitAuthRouteAudit(req, {
        tenantId: tenantId || null,
        actorId: userId,
        actorEmail: req.user?.email || null,
        action: "AUTH_LOGOUT",
        category: "auth",
        outcome: "SUCCESS",
        severity: "info",
        entityType: "Session",
        entityId: sessionId || userId,
        metadata: { sessionRevoked: Boolean(sessionId) },
      });
    }
    clearAuthCookies(res, req);
    return res.json({ success: true, message: "Logged out and authorization cache cleared." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Logout failed" });
  }
});

// â”€â”€â”€ OAuth 2.0 Configuration & Social Login Handlers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€


// ─── Device Session Management ──────────────────────────────────────────────
// POST /api/auth/refresh — Rotate refresh token and issue new access token atomically
authRouter.post("/refresh", ...authCredentialRateLimiter, async (req: Request, res: Response) => {
  try {
    const rawRefreshToken = req.body?.refreshToken || (req as any).cookies?.["hrms_refresh_token"];
    const bodySessionId = typeof req.body?.sessionId === "string" && req.body.sessionId.trim()
      ? req.body.sessionId.trim()
      : undefined;

    if (!rawRefreshToken) {
      return res.status(401).json({ error: "Refresh token is required." });
    }

    // P1-SESS-001: Extract sessionId from formatted `${sessionId}.${rawSecret}` tokens so
    // Web HttpOnly cookie refreshes without an explicit body.sessionId ALWAYS trigger reuse detection.
    const resolvedSessionId = parseSessionIdFromRefreshToken(rawRefreshToken) || bodySessionId;

    const tokenHash = hashRefreshToken(rawRefreshToken);
    const rotationResult = await rotateRefreshTokenByHash(tokenHash, resolvedSessionId);

    if (!rotationResult) {
      clearAuthCookies(res, req);
      return res.status(401).json({ error: "Session invalid, expired, or reuse detected. Please sign in again." });
    }

    const { refreshToken: newRefreshToken, session } = rotationResult;
    const user = session.user;
    if (!user) {
      clearAuthCookies(res, req);
      return res.status(401).json({ error: "Associated user not found." });
    }

    const userTenantId = session.tenantId || user.profile?.tenantId || null;
    const isSuperAdmin = Array.isArray(user.roles) && user.roles.some((r: any) => r.role === "super_admin");

    // P1-SESS-001: Reject disabled workspace users during refresh and immediately revoke session
    if (!isSuperAdmin && userTenantId && (await isWorkspaceUserDisabled(userTenantId, user.id))) {
      await revokeSession(session.id, user.id).catch(() => {});
      clearAuthCookies(res, req);
      return res.status(403).json({
        error: "Your login account for this workspace has been deactivated. Please contact your administrator.",
        code: "ACCOUNT_DEACTIVATED",
      });
    }

    // P1-SESS-001: Reject suspended/expired tenant workspaces during refresh for non-super-admins
    if (!isSuperAdmin && userTenantId) {
      try {
        assertWorkspaceActive(await getWorkspacePolicy(userTenantId));
      } catch (policyErr: any) {
        const isExp = policyErr?.message?.includes("expired");
        await revokeSession(session.id, user.id).catch(() => {});
        clearAuthCookies(res, req);
        return res.status(402).json({
          error: policyErr?.message || "Subscription is not active. Please renew to continue.",
          code: isExp ? "SUBSCRIPTION_EXPIRED" : "SUBSCRIPTION_SUSPENDED",
        });
      }

      // P1-SESS-001: Enforce tenant IP restriction policy on token refresh
      const ipCheck = await checkTenantIpAccess(userTenantId, req, false);
      if (!ipCheck.allowed) {
        await revokeSession(session.id, user.id).catch(() => {});
        clearAuthCookies(res, req);
        return res.status(403).json({
          error: ipCheck.reason || "Access restricted by your organization's IP Restriction policy.",
          code: "TENANT_IP_RESTRICTED",
          clientIp: ipCheck.clientIp,
        });
      }
    }

    const refreshEmp =
      userTenantId && prisma?.employee?.findFirst
        ? await prisma.employee
            .findFirst({ where: { tenantId: userTenantId, userId: user.id }, select: { id: true, status: true } })
            .catch(() => null)
        : null;
    const refreshEmpStatus = String(refreshEmp?.status || "").toLowerCase();
    let isAlumniOnlyRefresh = false;
    if (!isSuperAdmin && ["terminated", "inactive", "suspended", "exited"].includes(refreshEmpStatus)) {
      isAlumniOnlyRefresh =
        refreshEmpStatus !== "suspended" &&
        (await hasActiveAlumniPortalAccess(userTenantId, user.id));
      if (!isAlumniOnlyRefresh) {
        await revokeSession(session.id, user.id).catch(() => {});
        clearAuthCookies(res, req);
        return res.status(403).json({
          error:
            refreshEmpStatus === "suspended"
              ? "Your employment is currently suspended. Session ended."
              : "Your employment is not active. Session ended.",
          code: refreshEmpStatus === "suspended" ? "EMPLOYMENT_SUSPENDED" : "EMPLOYMENT_TERMINATED",
        });
      }
    }

    // P1-SESS-001 / P1-SESS-004: Reject revoked mobile/bound devices on refresh
    const rawDeviceUid = req.headers["x-device-uid"];
    const deviceUid = Array.isArray(rawDeviceUid)
      ? String(rawDeviceUid[0] || "").trim()
      : typeof rawDeviceUid === "string"
        ? rawDeviceUid.trim()
        : "";
    if (!isSuperAdmin && userTenantId && deviceUid) {
      const revokedDevice = await isDeviceUidRevoked(userTenantId, user.id, deviceUid, refreshEmp?.id);
      if (revokedDevice) {
        await revokeSession(session.id, user.id).catch(() => {});
        clearAuthCookies(res, req);
        return res.status(403).json({
          error: "This device has been revoked by your organization administrator.",
          code: "DEVICE_REVOKED",
        });
      }
    }

    const roles = isAlumniOnlyRefresh ? ["alumni"] : await resolveEffectiveUserRoles(user, userTenantId);
    const newAccessToken = generateToken({
      userId: user.id,
      email: user.email,
      tenantId: userTenantId || undefined,
      roles,
      sessionId: session.id,
      ...(isAlumniOnlyRefresh ? { alumniOnly: true } : {}),
    });

    // FIX-082: Preserve session-scoped (rememberMe=false) cookie policy across token refreshes
    const sessionWindowMs =
      session?.expiresAt && session?.createdAt
        ? new Date(session.expiresAt).getTime() - new Date(session.createdAt).getTime()
        : 30 * 24 * 60 * 60 * 1000;
    const isPersistentSession = sessionWindowMs > 2 * 24 * 60 * 60 * 1000;

    setAuthCookies(res, newAccessToken, newRefreshToken, req, { rememberMe: isPersistentSession });

    return res.json({
      token: newAccessToken,
      refreshToken: newRefreshToken,
      sessionId: session.id,
    });
  } catch (err: any) {
    return res.status(500).json({ error: "Session refresh failed." });
  }
});


// GET /api/auth/sessions — List active device sessions for the authenticated user
authRouter.get("/sessions", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const tenantId = req.user?.tenantId;
    if (!userId) return res.status(401).json({ error: "Unauthorized." });
    const rawSessions = await getActiveSessions(userId, tenantId || undefined);
    const currentSessionId = req.user?.sessionId || null;
    const sessions = rawSessions.map((s: any) => ({
      ...s,
      isCurrent: Boolean(currentSessionId && s.id === currentSessionId),
    }));
    return res.json({ sessions, currentSessionId });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve sessions." });
  }
});

// DELETE /api/auth/sessions/:sessionId — Revoke a specific device session (own only)
authRouter.delete("/sessions/:sessionId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    if (!userId) return res.status(401).json({ error: "Unauthorized." });
    const { sessionId } = req.params;
    const success = await revokeSession(sessionId, userId);
    if (!success) return res.status(404).json({ error: "Session not found or already revoked." });
    if (req.user?.sessionId && sessionId === req.user.sessionId) {
      invalidateAuthCache(userId, req.user?.tenantId || undefined);
      clearAuthCookies(res, req);
    }
    invalidateAuthMeCache(userId, req.user?.tenantId || undefined);
    emitAuthRouteAudit(req, {
      tenantId: req.user?.tenantId || null,
      actorId: userId,
      actorEmail: req.user?.email || null,
      action: "SESSION_REVOKED",
      category: "session",
      outcome: "SUCCESS",
      severity: "info",
      entityType: "DeviceSession",
      entityId: sessionId,
      metadata: {
        isCurrentSession: Boolean(req.user?.sessionId && sessionId === req.user.sessionId),
      },
    });
    return res.json({ success: true, message: "Session revoked successfully." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to revoke session." });
  }
});

// POST /api/auth/sessions/revoke-all — Revoke all (or all other) device sessions for the current user
authRouter.post("/sessions/revoke-all", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const tenantId = req.user?.tenantId;
    if (!userId) return res.status(401).json({ error: "Unauthorized." });
    const exceptCurrent = Boolean(req.body?.exceptCurrent);
    const excludeSessionId = exceptCurrent ? req.user?.sessionId : undefined;
    const count = await revokeAllSessions(userId, tenantId || undefined, { excludeSessionId });
    if (!exceptCurrent) {
      invalidateAuthCache(userId, tenantId || undefined);
      clearAuthCookies(res, req);
    }
    invalidateAuthMeCache(userId, tenantId || undefined);
    emitAuthRouteAudit(req, {
      tenantId: tenantId || null,
      actorId: userId,
      actorEmail: req.user?.email || null,
      action: "SESSIONS_REVOKED_ALL",
      category: "session",
      outcome: "SUCCESS",
      severity: "warn",
      entityType: "DeviceSession",
      entityId: userId,
      metadata: { revokedCount: count, exceptCurrent },
    });
    return res.json({
      success: true,
      revokedCount: count,
      exceptCurrent,
      message: exceptCurrent ? `${count} other session(s) revoked.` : `${count} session(s) revoked.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to revoke all sessions." });
  }
});

async function getPlatformOAuthConfig(req?: any) {
  return OAuthFactory.resolveConfig(req);
}

// GET /api/auth/oauth/config (Public endpoint for frontend auth buttons)
authRouter.get("/oauth/config", async (req, res) => {
  try {
    const config = await getPlatformOAuthConfig(req);
    return res.json({
      oauthBaseUrl: config.oauthBaseUrl,
      google: {
        enabled: Boolean(config.google.enabled && config.google.clientId),
        configured: Boolean(config.google.clientId),
      },
      github: {
        enabled: Boolean(config.github.enabled && config.github.clientId),
        configured: Boolean(config.github.clientId),
      },
      microsoft: {
        enabled: Boolean(config.microsoft.enabled && config.microsoft.clientId),
        configured: Boolean(config.microsoft.clientId),
      },
      apple: {
        enabled: Boolean(config.apple.enabled && config.apple.clientId),
        configured: Boolean(config.apple.clientId),
      },
      linkedin: {
        enabled: Boolean(config.linkedin.enabled && config.linkedin.clientId),
        configured: Boolean(config.linkedin.clientId),
      },
      facebook: {
        enabled: Boolean(config.facebook.enabled && config.facebook.appId),
        configured: Boolean(config.facebook.appId),
      },
      slack: {
        enabled: Boolean(config.slack.enabled && config.slack.clientId),
        configured: Boolean(config.slack.clientId),
      },
      providers: {
        google: {
          enabled: Boolean(config.google.enabled && config.google.clientId),
          configured: Boolean(config.google.clientId),
        },
        github: {
          enabled: Boolean(config.github.enabled && config.github.clientId),
          configured: Boolean(config.github.clientId),
        },
        microsoft: {
          enabled: Boolean(config.microsoft.enabled && config.microsoft.clientId),
          configured: Boolean(config.microsoft.clientId),
        },
        apple: {
          enabled: Boolean(config.apple.enabled && config.apple.clientId),
          configured: Boolean(config.apple.clientId),
        },
        linkedin: {
          enabled: Boolean(config.linkedin.enabled && config.linkedin.clientId),
          configured: Boolean(config.linkedin.clientId),
        },
        facebook: {
          enabled: Boolean(config.facebook.enabled && config.facebook.appId),
          configured: Boolean(config.facebook.appId),
        },
        slack: {
          enabled: Boolean(config.slack.enabled && config.slack.clientId),
          configured: Boolean(config.slack.clientId),
        },
      },
    });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to fetch OAuth config" });
  }
});

// ─────────────────────────────────────────────
// OAuth Account Linking & Direct Sign-In Helpers
// ─────────────────────────────────────────────

const OAUTH_PROVIDER_LABELS: Record<string, string> = {
  google: "Google",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  apple: "Apple",
  github: "GitHub",
  microsoft: "Microsoft",
  slack: "Slack",
};

function formatOAuthProviderLabel(provider: string): string {
  const key = String(provider || "").toLowerCase();
  return OAUTH_PROVIDER_LABELS[key] || key.toUpperCase();
}

function decodeOidcIdTokenPayload(idToken?: string): Record<string, any> | null {
  if (!idToken || typeof idToken !== "string") return null;
  try {
    const parts = idToken.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const json = Buffer.from(padded, "base64").toString("utf8");
    return JSON.parse(json);
  } catch {
    return null;
  }
}

function buildQueryRedirectUrl(baseUrl: string, params: Record<string, string | undefined>): string {
  try {
    const url = new URL(baseUrl);
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== "") {
        url.searchParams.set(key, val);
      }
    }
    return url.toString();
  } catch {
    const qs = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== "") {
        qs.set(key, val);
      }
    }
    const sep = baseUrl.includes("?") ? "&" : "?";
    return qs.toString() ? `${baseUrl}${sep}${qs.toString()}` : baseUrl;
  }
}

function extractRequestOrigin(req: Request): string {
  const headerOrigin = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (headerOrigin) return headerOrigin;
  const referer = typeof req.headers.referer === "string" ? req.headers.referer.trim() : "";
  if (referer) {
    try {
      return new URL(referer).origin;
    } catch { }
  }
  return "";
}

// GET /api/auth/oauth/linked (Authenticated user's linked social accounts + platform provider status)
authRouter.get("/oauth/linked", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: "Authentication required" });

    const [linkedAccounts, publicConfig] = await Promise.all([
      prisma.userOAuthAccount.findMany({
        where: { userId },
        orderBy: { linkedAt: "asc" },
        select: {
          id: true,
          provider: true,
          providerAccountId: true,
          providerEmail: true,
          providerName: true,
          providerAvatarUrl: true,
          linkedAt: true,
          lastLoginAt: true,
        },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      }),
      OAuthFactory.getPublicConfig(req),
    ]);

    return res.json({
      linkedAccounts,
      providers: {
        google: publicConfig.providers.google,
        facebook: publicConfig.providers.facebook,
        linkedin: publicConfig.providers.linkedin,
        apple: publicConfig.providers.apple,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load linked accounts" });
  }
});

// POST /api/auth/oauth/link/:provider/start (Returns OAuth authorize URL with signed stateless link state)
authRouter.post("/oauth/link/:provider/start", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: "Authentication required" });

    const provider = String(req.params.provider || "").toLowerCase();
    if (!(LINKABLE_OAUTH_PROVIDERS as readonly string[]).includes(provider)) {
      return res.status(400).json({
        error: `Unsupported account link provider '${provider}'. Supported providers: Google, Facebook, LinkedIn, Apple.`,
      });
    }

    const config = await getPlatformOAuthConfig(req);
    const providerCfg = await OAuthFactory.getProviderConfig(provider, req);
    const label = formatOAuthProviderLabel(provider);

    if (!providerCfg.clientId) {
      return res.status(400).json({
        error: `${label} OAuth is not configured yet in Super Admin Settings.`,
        code: "OAUTH_PROVIDER_NOT_CONFIGURED",
      });
    }

    if (!providerCfg.enabled) {
      return res.status(400).json({
        error: `${label} OAuth sign-in is currently disabled in Super Admin Settings.`,
        code: "OAUTH_PROVIDER_DISABLED",
      });
    }

    const returnPath = OAuthFactory.sanitizeReturnPath(req.body?.returnPath, "/profile");
    const rawOrigin = req.body?.returnOrigin || extractRequestOrigin(req);
    const returnOrigin = OAuthFactory.sanitizeReturnOrigin(rawOrigin, config.frontendBaseUrl);

    const state = OAuthFactory.createSignedState({
      mode: "link",
      provider,
      userId,
      returnOrigin,
      returnPath,
    });

    const authUrl = await OAuthFactory.generateAuthUrl(provider, state, req);
    return res.json({
      authUrl,
      provider,
      returnPath,
    });
  } catch (err: any) {
    return res.status(err?.status || 400).json({
      error: err?.message || "Failed to initiate account linking",
    });
  }
});

// DELETE /api/auth/oauth/linked/:provider (Unlink a connected social account from current user)
authRouter.delete("/oauth/linked/:provider", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId;
    if (!userId) return res.status(401).json({ error: "Authentication required" });

    const provider = String(req.params.provider || "").toLowerCase();
    if (!OAUTH_PROVIDER_LABELS[provider]) {
      return res.status(400).json({ error: `Unsupported OAuth provider '${provider}'.` });
    }

    const deleted = await prisma.userOAuthAccount.deleteMany({
      where: { userId, provider },
    });

    return res.json({
      success: true,
      provider,
      removed: deleted.count > 0,
      message: `${formatOAuthProviderLabel(provider)} account unlinked successfully.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to unlink account" });
  }
});

// GET /api/auth/oauth/:provider (Initiates OAuth direct sign-in redirect to provider)
authRouter.get("/oauth/:provider", async (req, res) => {
  const provider = String(req.params.provider || "").toLowerCase();
  const config = await getPlatformOAuthConfig(req);
  const isMobileOAuth =
    String(req.query?.client || "").toLowerCase() === "mobile" ||
    req.headers["x-client-platform"] === "mobile" ||
    req.headers["x-mobile-app"] === "true";
  const rawOrigin = (req.query?.returnOrigin as string) || extractRequestOrigin(req);
  const returnOrigin = OAuthFactory.sanitizeReturnOrigin(rawOrigin, config.frontendBaseUrl, {
    allowMobileScheme: isMobileOAuth,
  });
  const isMobileDeepLink = returnOrigin === MOBILE_OAUTH_ALLOWED_REDIRECT;
  const returnPath = isMobileDeepLink
    ? ""
    : typeof req.query?.returnPath === "string" && req.query.returnPath.trim()
      ? OAuthFactory.sanitizeReturnPath(req.query.returnPath, "/auth")
      : "/auth";
  const safeRedirect =
    typeof req.query?.redirect === "string" && req.query.redirect.trim()
      ? OAuthFactory.sanitizeReturnPath(req.query.redirect, "")
      : "";
  const errorRedirectBase = isMobileDeepLink ? MOBILE_OAUTH_ALLOWED_REDIRECT : `${returnOrigin}${returnPath}`;

  const state = OAuthFactory.createSignedState({
    mode: "login",
    provider,
    client: isMobileOAuth ? "mobile" : "web",
    returnOrigin,
    returnPath: returnPath || undefined,
    redirect: safeRedirect || undefined,
  });

  if (!OAUTH_PROVIDER_LABELS[provider]) {
    return res.status(400).json({ error: "Unsupported OAuth provider" });
  }

  try {
    const providerCfg = await OAuthFactory.getProviderConfig(provider, req);
    if (!providerCfg.clientId) {
      return res.redirect(
        buildQueryRedirectUrl(errorRedirectBase, {
          error: `${formatOAuthProviderLabel(provider)} OAuth is not configured yet in Super Admin Settings.`,
        }),
      );
    }

    const authUrl = await OAuthFactory.generateAuthUrl(provider, state, req);
    return res.redirect(authUrl);
  } catch (err: any) {
    return res.redirect(
      buildQueryRedirectUrl(errorRedirectBase, {
        error: err?.message || `Failed to start ${formatOAuthProviderLabel(provider)} sign-in.`,
      }),
    );
  }
});

// GET & POST /api/auth/oauth/:provider/callback (Handles both Account Linking & Direct Sign-In)
async function handleOAuthCallback(req: any, res: Response) {
  const provider = String(req.params.provider || "").toLowerCase();
  const providerLabel = formatOAuthProviderLabel(provider);
  const config = await getPlatformOAuthConfig(req);
  const code = (req.query?.code as string) || (req.body?.code as string);
  const error =
    (req.query?.error_description as string) ||
    (req.query?.error as string) ||
    (req.body?.error_description as string) ||
    (req.body?.error as string);
  const state = (req.query?.state as string) || (req.body?.state as string);

  const signedState = OAuthFactory.verifySignedState(state, provider);
  const isLinkMode = signedState?.mode === "link";
  const isMobileOAuth =
    signedState?.client === "mobile" || signedState?.returnOrigin === MOBILE_OAUTH_ALLOWED_REDIRECT;
  const targetOrigin = OAuthFactory.sanitizeReturnOrigin(signedState?.returnOrigin, config.frontendBaseUrl, {
    allowMobileScheme: isMobileOAuth && !isLinkMode,
  });
  const isMobileDeepLink = targetOrigin === MOBILE_OAUTH_ALLOWED_REDIRECT;
  const loginReturnPath = isMobileDeepLink
    ? ""
    : OAuthFactory.sanitizeReturnPath(signedState?.returnPath, "/auth");
  const loginReturnBase = isMobileDeepLink
    ? MOBILE_OAUTH_ALLOWED_REDIRECT
    : `${targetOrigin}${loginReturnPath}`;
  const linkReturnUrl = `${targetOrigin}${OAuthFactory.sanitizeReturnPath(signedState?.returnPath, "/profile")}`;

  const redirectFailure = (message: string) => {
    if (isLinkMode) {
      return res.redirect(buildQueryRedirectUrl(linkReturnUrl, { oauth_link_error: message }));
    }
    return res.redirect(buildQueryRedirectUrl(loginReturnBase, { error: message }));
  };

  if (error) {
    return redirectFailure(`${providerLabel} authorization cancelled or failed: ${error}`);
  }

  if (!code) {
    return redirectFailure(`Missing authorization code from ${providerLabel}.`);
  }

  if (state && !signedState && !OAuthFactory.validateState(state, provider)) {
    return redirectFailure("Your sign-in or linking session expired. Please try again.");
  }

  if (isLinkMode && !signedState?.userId) {
    return redirectFailure("Invalid or expired account link session. Please try linking again.");
  }

  try {
    let providerAccountId = "";
    let email = "";
    let fullName = "";
    let avatarUrl = "";

    if (provider === "google") {
      // 1. Exchange code for access token
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: config.google.clientId,
          client_secret: config.google.clientSecret,
          redirect_uri: config.google.callbackUrl,
          grant_type: "authorization_code",
        }),
      });

      const tokenData: any = await tokenRes.json();
      if (!tokenData.access_token) {
        throw new Error(tokenData.error_description || "Failed to exchange Google authorization token");
      }

      const idClaims = decodeOidcIdTokenPayload(tokenData.id_token);

      // 2. Fetch user profile
      const userRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userData: any = await userRes.json();
      providerAccountId = String(userData.id || idClaims?.sub || "").trim();
      email = String(userData.email || idClaims?.email || "").trim().toLowerCase();
      fullName = userData.name || userData.given_name || (email ? email.split("@")[0] : "Google User");
      avatarUrl = userData.picture || "";
    } else if (provider === "linkedin") {
      // 1. Exchange code for LinkedIn access token
      const tokenRes = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          client_id: config.linkedin.clientId,
          client_secret: config.linkedin.clientSecret,
          redirect_uri: config.linkedin.callbackUrl,
        }),
      });

      const tokenData: any = await tokenRes.json();
      if (!tokenData.access_token) {
        throw new Error(tokenData.error_description || "Failed to exchange LinkedIn authorization token");
      }

      // 2. Fetch userinfo from OpenID endpoint
      const userRes = await fetch("https://api.linkedin.com/v2/userinfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userData: any = await userRes.json();
      const idClaims = decodeOidcIdTokenPayload(tokenData.id_token);
      providerAccountId = String(userData.sub || userData.id || idClaims?.sub || "").trim();
      email = String(userData.email || idClaims?.email || "").trim().toLowerCase();
      fullName =
        userData.name ||
        `${userData.given_name || ""} ${userData.family_name || ""}`.trim() ||
        (email ? email.split("@")[0] : "LinkedIn User");
      avatarUrl = userData.picture || "";
    } else if (provider === "facebook") {
      // 1. Exchange code for Facebook token
      const tokenUrl = `https://graph.facebook.com/v19.0/oauth/access_token?client_id=${encodeURIComponent(config.facebook.appId || config.facebook.clientId)}&client_secret=${encodeURIComponent(config.facebook.appSecret || config.facebook.clientSecret)}&redirect_uri=${encodeURIComponent(config.facebook.callbackUrl)}&code=${encodeURIComponent(code)}`;
      const tokenRes = await fetch(tokenUrl);
      const tokenData: any = await tokenRes.json();

      if (!tokenData.access_token) {
        throw new Error(tokenData.error?.message || "Failed to exchange Facebook authorization token");
      }

      // 2. Fetch user info
      const userRes = await fetch(
        `https://graph.facebook.com/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(tokenData.access_token)}`,
      );
      const userData: any = await userRes.json();
      providerAccountId = String(userData.id || "").trim();
      email = String(userData.email || (providerAccountId ? `${providerAccountId}@facebook.user` : ""))
        .trim()
        .toLowerCase();
      fullName = userData.name || (email ? email.split("@")[0] : "Facebook User");
      avatarUrl = userData.picture?.data?.url || "";
    } else if (provider === "apple") {
      // Parse first-auth user metadata if Apple included it in form_post body
      let parsedAppleUser: any = null;
      if (req.body?.user) {
        try {
          parsedAppleUser = typeof req.body.user === "string" ? JSON.parse(req.body.user) : req.body.user;
        } catch { }
      }

      // Exchange code for Apple id_token when Apple signing credentials are configured
      let appleIdToken: string | undefined = typeof req.body?.id_token === "string" ? req.body.id_token : undefined;
      if (!appleIdToken && config.apple.clientId && config.apple.teamId && config.apple.keyId && config.apple.privateKey) {
        const appleClientSecret = OAuthFactory.generateAppleClientSecret(config.apple);
        if (appleClientSecret) {
          const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: config.apple.clientId,
              client_secret: appleClientSecret,
              code,
              grant_type: "authorization_code",
              redirect_uri: config.apple.callbackUrl,
            }),
          });
          const tokenData: any = await tokenRes.json();
          if (tokenData.id_token) {
            appleIdToken = tokenData.id_token;
          } else if (tokenData.error) {
            throw new Error(tokenData.error_description || `Apple token exchange failed: ${tokenData.error}`);
          }
        }
      }

      const appleClaims = decodeOidcIdTokenPayload(appleIdToken);
      providerAccountId = String(appleClaims?.sub || "").trim();
      email = String(
        appleClaims?.email ||
        parsedAppleUser?.email ||
        (providerAccountId ? `${providerAccountId}@privaterelay.appleid.com` : ""),
      )
        .trim()
        .toLowerCase();

      const first = parsedAppleUser?.name?.firstName || "";
      const last = parsedAppleUser?.name?.lastName || "";
      fullName = `${first} ${last}`.trim() || (email ? email.split("@")[0] : "Apple User");

      if (!providerAccountId && !email) {
        throw new Error(
          "Could not verify Apple identity. Please ensure Apple Team ID, Key ID, and Private Key are configured in Super Admin Settings.",
        );
      }
    } else if (provider === "github") {
      // 1. Exchange code for GitHub token
      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          client_id: config.github.clientId,
          client_secret: config.github.clientSecret,
          code,
          redirect_uri: config.github.callbackUrl,
        }),
      });
      const tokenData: any = await tokenRes.json();
      if (!tokenData.access_token) {
        throw new Error(tokenData.error_description || "Failed to exchange GitHub authorization token");
      }

      // 2. Fetch user profile
      const userRes = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "User-Agent": "MasterHRMS-OAuth",
        },
      });
      const userData: any = await userRes.json();
      providerAccountId = String(userData.id || "").trim();
      email = String(userData.email || "").trim().toLowerCase();
      fullName = userData.name || userData.login || (email ? email.split("@")[0] : "GitHub User");
      avatarUrl = userData.avatar_url || "";

      if (!email) {
        const emailRes = await fetch("https://api.github.com/user/emails", {
          headers: {
            Authorization: `Bearer ${tokenData.access_token}`,
            "User-Agent": "MasterHRMS-OAuth",
          },
        });
        const emails: any = await emailRes.json();
        if (Array.isArray(emails)) {
          const primary = emails.find((e: any) => e.primary && e.verified) || emails[0];
          if (primary?.email) email = String(primary.email).trim().toLowerCase();
        }
      }
    } else if (provider === "microsoft") {
      // 1. Exchange code for Microsoft token
      const tenant = config.microsoft.tenantId || "common";
      const tokenRes = await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: config.microsoft.clientId,
          client_secret: config.microsoft.clientSecret,
          code,
          redirect_uri: config.microsoft.callbackUrl,
          grant_type: "authorization_code",
        }),
      });
      const tokenData: any = await tokenRes.json();
      if (!tokenData.access_token) {
        throw new Error(tokenData.error_description || "Failed to exchange Microsoft authorization token");
      }

      // 2. Fetch user profile from Microsoft Graph
      const userRes = await fetch("https://graph.microsoft.com/v1.0/me", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userData: any = await userRes.json();
      providerAccountId = String(userData.id || "").trim();
      email = String(userData.mail || userData.userPrincipalName || "").trim().toLowerCase();
      fullName =
        userData.displayName ||
        `${userData.givenName || ""} ${userData.surname || ""}`.trim() ||
        (email ? email.split("@")[0] : "Microsoft User");
    } else if (provider === "slack") {
      // 1. Exchange code for Slack OpenID Connect token
      const tokenRes = await fetch("https://slack.com/api/openid.connect.token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: config.slack.clientId,
          client_secret: config.slack.clientSecret,
          redirect_uri: config.slack.callbackUrl,
          grant_type: "authorization_code",
        }),
      });
      const tokenData: any = await tokenRes.json();
      if (!tokenData.ok && !tokenData.access_token) {
        throw new Error(tokenData.error || "Failed to exchange Slack authorization token");
      }

      // 2. Fetch user profile from Slack OpenID Connect endpoint
      const userRes = await fetch("https://slack.com/api/openid.connect.userInfo", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const userData: any = await userRes.json();
      if (!userData.ok && !userData.email) {
        throw new Error(userData.error || "Failed to retrieve Slack user profile");
      }
      providerAccountId = String(userData.sub || userData["https://slack.com/user_id"] || "").trim();
      email = String(userData.email || "").trim().toLowerCase();
      fullName = userData.name || (email ? email.split("@")[0] : "Slack User");
      avatarUrl = userData.picture || "";
    } else {
      throw new Error(`Unsupported OAuth provider: ${provider}`);
    }

    const effectiveAccountId = providerAccountId || email;

    // ─────────────────────────────────────────────────────────────────────────
    // BRANCH A: ACCOUNT LINKING FLOW (User initiated link from Profile page)
    // ─────────────────────────────────────────────────────────────────────────
    if (isLinkMode && signedState?.userId) {
      const linkUserId = signedState.userId;

      if (!effectiveAccountId) {
        return redirectFailure(`Could not retrieve unique account identifier from ${providerLabel}.`);
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: linkUserId },
        select: { id: true, email: true },
      });
      if (!targetUser) {
        return redirectFailure("Your MasterHRMS user account could not be found.");
      }

      // Prevent hijacking: reject if this social account is already linked to a different user
      const existingBinding = await prisma.userOAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider,
            providerAccountId: effectiveAccountId,
          },
        },
      });
      if (existingBinding && existingBinding.userId !== linkUserId) {
        return redirectFailure(
          `This ${providerLabel} account is already linked to another MasterHRMS account. Unlink it there first or select another account.`,
        );
      }

      await prisma.userOAuthAccount.upsert({
        where: {
          userId_provider: {
            userId: linkUserId,
            provider,
          },
        },
        create: {
          userId: linkUserId,
          provider,
          providerAccountId: effectiveAccountId,
          providerEmail: email || null,
          providerName: fullName || null,
          providerAvatarUrl: avatarUrl || null,
          linkedAt: new Date(),
        },
        update: {
          providerAccountId: effectiveAccountId,
          providerEmail: email || null,
          providerName: fullName || null,
          providerAvatarUrl: avatarUrl || null,
          linkedAt: new Date(),
        },
      });

      return res.redirect(
        buildQueryRedirectUrl(linkReturnUrl, {
          oauth_linked: provider,
        }),
      );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // BRANCH B: DIRECT SIGN-IN FLOW (Resolves Linked Account FIRST, then Email)
    // ─────────────────────────────────────────────────────────────────────────
    if (!effectiveAccountId && !email) {
      throw new Error(`Could not retrieve verified account details from ${providerLabel}`);
    }

    const userInclude = {
      profile: { include: { tenant: true } },
      roles: true,
      workspaceRoleAssignments: true,
      employees: { select: { id: true, tenantId: true, status: true } },
    };

    let user: any = null;
    let matchedLinkedAccountId: string | null = null;

    // Priority 1: Direct lookup via linked UserOAuthAccount (works even when social email != HRMS work email!)
    if (effectiveAccountId) {
      const linked = await prisma.userOAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider,
            providerAccountId: effectiveAccountId,
          },
        },
        include: {
          user: { include: userInclude },
        },
      });
      if (linked?.user) {
        user = linked.user;
        matchedLinkedAccountId = linked.id;
      }
    }

    // Priority 2: Case-insensitive email lookup for existing MasterHRMS account
    if (!user && email) {
      user = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        include: userInclude,
      });

      // Auto-link this social identity if user matched by email and provider isn't bound elsewhere
      if (user && effectiveAccountId) {
        try {
          const [existingForProvider, existingForUser] = await Promise.all([
            prisma.userOAuthAccount.findUnique({
              where: {
                provider_providerAccountId: { provider, providerAccountId: effectiveAccountId },
              },
            }),
            prisma.userOAuthAccount.findUnique({
              where: {
                userId_provider: { userId: user.id, provider },
              },
            }),
          ]);
          if (!existingForProvider && !existingForUser) {
            const createdLink = await prisma.userOAuthAccount.create({
              data: {
                userId: user.id,
                provider,
                providerAccountId: effectiveAccountId,
                providerEmail: email || null,
                providerName: fullName || null,
                providerAvatarUrl: avatarUrl || null,
                linkedAt: new Date(),
                lastLoginAt: new Date(),
              },
            });
            matchedLinkedAccountId = createdLink.id;
          }
        } catch (linkErr: any) {
          console.warn(`[OAuth] Auto-link skipped for ${provider}:`, linkErr?.message);
        }
      }
    }

    // Check host context of targetOrigin for multi-tenant / Super Admin portal safety
    let originHostContext: ReturnType<typeof resolveHostContext> | null = null;
    try {
      originHostContext = resolveHostContext(new URL(targetOrigin).host);
    } catch { }

    // Priority 3: Public OAuth self-registration is disabled; account must be provisioned first
    if (!user) {
      if (originHostContext?.type === "super") {
        return redirectFailure(
          `No Super Administrator account is linked to this ${providerLabel} account. Sign in with your password and link ${providerLabel} from your Profile page first.`,
        );
      }
      return redirectFailure(
        `Public signup is disabled. Your account must first be provisioned by your Super Administrator or Organization Admin before signing in with ${providerLabel}.`,
      );
    }

    if (!user) {
      throw new Error("Failed to create or retrieve user account.");
    }

    // Enforce Super Admin / Tenant host isolation & mobile restriction for linked logins
    const isSuperUser = (user.roles || []).some((r: any) => r.role === "super_admin");
    if (isMobileOAuth && isSuperUser) {
      return redirectFailure(
        "Access denied. Super Administrator accounts cannot sign in to the mobile application. Please use the Web Super Admin portal."
      );
    }
    if (originHostContext?.type === "super" && !isSuperUser) {
      return redirectFailure("Access denied. Only Super Administrators can sign in through this portal.");
    }

    if (originHostContext?.type === "tenant") {
      const hostTenant = await prisma.tenant.findUnique({
        where: { slug: originHostContext.slug.toLowerCase() },
        select: { id: true, slug: true },
      });
      if (hostTenant && !isSuperUser) {
        const userTenantId =
          user.profile?.tenantId ||
          user.roles?.find((r: any) => r.tenantId === hostTenant.id)?.tenantId ||
          user.workspaceRoleAssignments?.find((a: any) => a.tenantId === hostTenant.id)?.tenantId;
        if (userTenantId !== hostTenant.id) {
          return redirectFailure("This linked account does not belong to this workspace.");
        }
      }
    }

    // P0-AUTH-003: Block inactive/terminated/suspended/exited employees, disabled workspace accounts & restricted IPs
    const userTenantId = user.profile?.tenantId || null;
    if (userTenantId && !isSuperUser) {
      const matchingEmployee = user.employees?.find((e: any) => e.tenantId === userTenantId);
      const empStatusLower = String(matchingEmployee?.status || "").toLowerCase();
      if (matchingEmployee && ["terminated", "inactive", "suspended", "exited"].includes(empStatusLower)) {
        return redirectFailure("Your employment is not active. Login access is disabled.");
      }

      const disabledByWorkspace = await isWorkspaceUserDisabled(userTenantId, user.id);
      if (disabledByWorkspace) {
        return redirectFailure(
          "Your login account for this workspace has been deactivated. Please contact your administrator."
        );
      }

      const ipCheck = await checkTenantIpAccess(userTenantId, req, isSuperUser);
      if (!ipCheck.allowed) {
        return redirectFailure(
          ipCheck.reason || "Login blocked by your organization's IP Restriction policy."
        );
      }
    }

    // P2-AUTH-013: Enforce tenant SSO guardrails & Zero-Trust auth method policy
    const oauthTenantControls =
      !isSuperUser && userTenantId ? await loadTenantAuthSecurityControls(userTenantId) : null;
    if (provider === "google" && oauthTenantControls && oauthTenantControls.allowGoogleSso === false) {
      return redirectFailure("Google SSO is disabled by your organization's security policy.");
    }
    if (
      oauthTenantControls?.zeroTrustPolicyConfigured &&
      !oauthTenantControls.allowedAuthMethods.includes("sso")
    ) {
      return redirectFailure("SSO sign-in is disabled by your organization's Zero-Trust authentication policy.");
    }

    // Update lastLoginAt & fresh metadata on the matched UserOAuthAccount record
    if (matchedLinkedAccountId) {
      prisma.userOAuthAccount
        .update({
          where: { id: matchedLinkedAccountId },
          data: {
            lastLoginAt: new Date(),
            ...(email ? { providerEmail: email } : {}),
            ...(fullName ? { providerName: fullName } : {}),
            ...(avatarUrl ? { providerAvatarUrl: avatarUrl } : {}),
          },
        })
        .catch(() => { });
    }

    const effectiveRoles = await resolveEffectiveUserRoles(user, userTenantId);
    const roles = effectiveRoles.length > 0 ? effectiveRoles : ["employee"];
    const tenantSlug = !isSuperUser ? user.profile?.tenant?.slug || undefined : undefined;
    const oauthSafeRedirect = sanitizeHandoffRedirect(signedState?.redirect) || undefined;

    // P0-AUTH-003: Enforce 2FA on OAuth login — issue mfaToken challenge via handoff instead of minting a direct session!
    const oauthTenantRequires2fa = Boolean(
      oauthTenantControls &&
        (oauthTenantControls.require2faSignIn ||
          oauthTenantControls.enforce2faForAllUsers ||
          (oauthTenantControls.enforce2faForAdmins && isAdminLikeRoleList(roles)))
    );
    const isOAuth2faDisabled =
      !oauthTenantRequires2fa &&
      (process.env.ENABLE_2FA === "false" || process.env.MANDATORY_2FA === "false");
    const requiresOAuth2fa = Boolean(user.twoFactorEnabled || !isOAuth2faDisabled);

    if (requiresOAuth2fa) {
      const mfaPortal: "super" | "tenant" = originHostContext?.type === "super" ? "super" : "tenant";
      const isTotpEnrolled = Boolean(user.twoFactorEnabled && user.twoFactorSecret);
      let mfaToken: string;
      let twoFactorMethod: "TOTP" | "EMAIL_OTP";

      if (isTotpEnrolled) {
        twoFactorMethod = "TOTP";
        mfaToken = generateMfaToken({
          userId: user.id,
          email: user.email,
          tenantId: userTenantId || undefined,
          method: "totp",
          portal: mfaPortal,
        });
      } else {
        twoFactorMethod = "EMAIL_OTP";
        const { otp } = await createOrReplaceOtp(user.id, "login_2fa");
        await sendTwoFactorOtpEmail({
          toEmail: user.email,
          otp,
          fullName: user.profile?.fullName || undefined,
          isSetup: !user.twoFactorEnabled,
        }).catch((mailErr: any) => {
          console.warn(`[OAuth 2FA OTP] Email dispatch warning: ${mailErr?.message || mailErr}`);
        });
        mfaToken = generateMfaToken({
          userId: user.id,
          email: user.email,
          tenantId: userTenantId || undefined,
          method: "email",
          portal: mfaPortal,
        });
      }

      const mfaHandoff = await persistHandoffCodeRecord({
        userId: user.id,
        tenantId: userTenantId,
        token: "",
        roles,
        requires2FA: true,
        mfaToken,
        twoFactorMethod,
        maskedEmail: maskEmail(user.email),
        email: user.email,
        isSetup: !user.twoFactorEnabled,
        redirect: oauthSafeRedirect || null,
      });

      return res.redirect(
        buildQueryRedirectUrl(loginReturnBase, {
          code: mfaHandoff.code,
          provider,
          requires2FA: "true",
          tenantSlug,
          redirect: oauthSafeRedirect,
        }),
      );
    }

    let sessionResult: { sessionId: string; refreshToken: string } | null = null;
    try {
      const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket.remoteAddress || "127.0.0.1";
      const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
      sessionResult = await createDeviceSession({
        userId: user.id,
        tenantId: userTenantId,
        ipAddress: clientIp,
        userAgent: req.headers["user-agent"] as string,
        sessionTimeoutMinutes: oauthTenantControls?.sessionTimeoutMinutes,
      });

      recordLoginHistory(req, user.id).catch(() => { });
    } catch (err: any) {
      console.warn("[OAuth] Device session create failure:", err?.message);
    }

    const token = generateToken({
      userId: user.id,
      email: user.email,
      tenantId: userTenantId,
      roles,
      sessionId: sessionResult?.sessionId,
    });

    const canCompleteOAuthOnboarding = roles.some((r) =>
      ["tenant_admin", "workspace_admin", "organization_admin", "admin", "owner"].includes(String(r).toLowerCase())
    );
    const requiresOAuthOnboarding = Boolean(
      !isSuperUser &&
      user.profile?.tenant &&
      !user.profile.tenant.isOnboarded &&
      canCompleteOAuthOnboarding
    );

    const oauthOnboardingGate = await resolveOnboardingGateForUser({
      tenantId: userTenantId || null,
      isSuperAdmin: isSuperUser,
      isImpersonating: false,
      isTenantAdmin: canCompleteOAuthOnboarding,
      tenantIsOnboarded: user.profile?.tenant?.isOnboarded,
      tenantCreatedAt: user.profile?.tenant?.createdAt,
      tenantName: user.profile?.tenant?.name,
    }).catch(() => ({
      requiresOnboarding: requiresOAuthOnboarding,
      onboardingStatus: requiresOAuthOnboarding ? ("PASSWORD_CONFIGURED" as const) : ("COMPLETED" as const),
      onboardingRoute: requiresOAuthOnboarding ? "/onboarding/personal-profile" : "/tenant/dashboard",
      tourStatus: "not_started" as const,
      tourCurrentStep: 0,
    }));

    const oauthRedirectTarget = oauthOnboardingGate.requiresOnboarding
      ? oauthOnboardingGate.onboardingRoute || "/onboarding/personal-profile"
      : oauthSafeRedirect;

    setAuthCookies(res, token, sessionResult?.refreshToken || null, req);

    emitAuthRouteAudit(req, {
      tenantId: userTenantId || null,
      actorId: user.id,
      actorEmail: user.email,
      action: "AUTH_LOGIN_SUCCESS",
      category: "auth",
      outcome: "SUCCESS",
      severity: "info",
      entityType: "Session",
      entityId: sessionResult?.sessionId || user.id,
      metadata: { method: "oauth", provider, roles },
    });

    const handoff = await persistHandoffCodeRecord({
      userId: user.id,
      tenantId: userTenantId,
      token,
      refreshToken: sessionResult?.refreshToken || null,
      sessionId: sessionResult?.sessionId || null,
      roles,
      redirect: oauthRedirectTarget || null,
    });

    return res.redirect(
      buildQueryRedirectUrl(loginReturnBase, {
        code: handoff.code,
        provider,
        tenantSlug,
        redirect: oauthRedirectTarget,
      }),
    );
  } catch (err: any) {
    console.error(`OAuth Callback Error (${provider}):`, err);
    return redirectFailure(err?.message || `OAuth authentication failed with ${providerLabel}`);
  }
}

authRouter.get("/oauth/:provider/callback", handleOAuthCallback);
authRouter.post("/oauth/:provider/callback", handleOAuthCallback);

/**
 * PUT /api/auth/tenant
 * Updates organization details (name, logoUrl) for current tenant
 */
authRouter.put("/tenant", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: "Tenant context is required." });

    const { name, logoUrl, timezone } = req.body;
    const updated = await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(name && { name: String(name).trim() }),
        ...(logoUrl !== undefined && { logoUrl }),
        ...(timezone && { timezone: String(timezone).trim() }),
      },
    });
    invalidateAuthCache(undefined, tenantId);
    invalidateAuthMeCache(undefined, tenantId);

    return res.json({ success: true, tenant: updated });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to update tenant organization." });
  }
});

/**
 * POST /api/auth/profile/avatar
 * Allows ANY authenticated user to upload or replace their profile avatar image
 */
authRouter.post("/profile/avatar", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || req.tenantId || undefined;
    const { imageDataUrl } = req.body || {};

    if (!imageDataUrl || typeof imageDataUrl !== "string") {
      return res.status(400).json({ error: "An image file (data URL) is required." });
    }

    const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ error: "Unsupported image format. Please upload PNG, JPG, WEBP, or GIF." });
    }

    const mime = match[1].toLowerCase();
    const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : mime === "image/gif" ? "gif" : "jpg";
    const buffer = Buffer.from(match[2], "base64");

    if (buffer.length === 0) {
      return res.status(400).json({ error: "Uploaded image is empty." });
    }
    if (buffer.length > 3 * 1024 * 1024) {
      return res.status(400).json({ error: "Profile image must be 3 MB or smaller." });
    }

    const avatarsDir = path.join(getUploadsRoot(), "avatars");
    if (!fs.existsSync(avatarsDir)) {
      fs.mkdirSync(avatarsDir, { recursive: true });
    }

    // Remove previous local avatar file if one exists
    const existingProfile = await prisma.profile.findUnique({ where: { userId } });
    if (existingProfile?.avatarUrl && existingProfile.avatarUrl.startsWith("/uploads/avatars/")) {
      const oldFile = path.basename(existingProfile.avatarUrl);
      const oldAbs = path.join(avatarsDir, oldFile);
      if (fs.existsSync(oldAbs)) {
        fs.unlinkSync(oldAbs);
      }
    }

    const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
    const fileName = `${safeUserId}-${Date.now()}.${ext}`;
    const absPath = path.join(avatarsDir, fileName);
    fs.writeFileSync(absPath, buffer);

    const avatarUrl = `/uploads/avatars/${fileName}`;

    await prisma.profile.upsert({
      where: { userId },
      update: { avatarUrl },
      create: {
        userId,
        email: req.user!.email || "",
        fullName: req.user!.email?.split("@")[0] || "User",
        tenantId: tenantId || null,
        avatarUrl,
      },
    });

    invalidateAuthCache(userId, tenantId);
    invalidateAuthMeCache(userId, tenantId);
    invalidateChatProfileCache(userId, tenantId);

    return res.json({
      success: true,
      avatarUrl,
      message: "Profile image updated successfully.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to upload profile image." });
  }
});

/**
 * DELETE /api/auth/profile/avatar
 * Allows ANY authenticated user to remove their profile avatar image
 */
authRouter.delete("/profile/avatar", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || req.tenantId || undefined;

    const existingProfile = await prisma.profile.findUnique({ where: { userId } });
    if (existingProfile?.avatarUrl && existingProfile.avatarUrl.startsWith("/uploads/avatars/")) {
      const avatarsDir = path.join(getUploadsRoot(), "avatars");
      const oldAbs = path.join(avatarsDir, path.basename(existingProfile.avatarUrl));
      if (fs.existsSync(oldAbs)) {
        fs.unlinkSync(oldAbs);
      }
    }

    await prisma.profile.updateMany({
      where: { userId },
      data: { avatarUrl: null },
    });

    invalidateAuthCache(userId, tenantId);
    invalidateAuthMeCache(userId, tenantId);
    invalidateChatProfileCache(userId, tenantId);

    return res.json({
      success: true,
      avatarUrl: null,
      message: "Profile image removed successfully.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to remove profile image." });
  }
});

/**
 * POST /api/auth/change-password/request-otp
 * Triggers a 6-digit confirmation OTP email before changing password (for ALL users)
 * P1-AUTH-007: Rate-limited, 30s purpose-scoped resend cooldown, stored via server/src/lib/otp.ts (5m TTL, 5-attempt cap)
 */
/**
 * POST /api/auth/request-otp
 * P8-API-001: Authenticated step-up OTP dispatcher for sensitive workflows (e.g. payroll approval 2FA).
 * Reuses login_2fa OTP purpose verified by figma-suite submit-2fa, enforcing 30s resend cooldown and rate limits.
 */
authRouter.post("/request-otp", ...authCredentialRateLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const purposeRaw = String(req.body?.purpose || "payroll_approval").trim().toLowerCase();
    const otpScope = purposeRaw === "password_change" ? "password_change" : "login_2fa";

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) {
      return res.status(404).json({ success: false, error: "Account not found.", code: "ACCOUNT_NOT_FOUND" });
    }

    const eligibility = await checkResendEligibility(userId, otpScope);
    if (!eligibility.allowed) {
      return res.status(429).json({
        success: false,
        error: `Please wait ${eligibility.secondsRemaining} second${eligibility.secondsRemaining === 1 ? "" : "s"} before requesting a new verification OTP.`,
        code: "OTP_COOLDOWN",
        secondsRemaining: eligibility.secondsRemaining,
      });
    }

    const { otp } = await createOrReplaceOtp(userId, otpScope);
    let emailSent = true;
    try {
      await sendTwoFactorOtpEmail({
        toEmail: user.email,
        otp,
        fullName: user.profile?.fullName || undefined,
        isSetup: false,
      });
    } catch (mailErr: any) {
      emailSent = false;
      console.warn("[Step-Up OTP] Email delivery warning:", mailErr?.message || mailErr);
    }

    AuditService.logSecurityEvent({
      tenantId: req.user?.tenantId || null,
      actorId: userId,
      actorEmail: user.email,
      action: "AUTH_STEP_UP_OTP_REQUESTED",
      category: "mfa",
      outcome: "SUCCESS",
      severity: "info",
      metadata: { purpose: purposeRaw, otpScope, emailSent },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    }).catch(() => {});

    const isProd = process.env.NODE_ENV === "production";
    return res.json({
      success: true,
      maskedEmail: maskEmail(user.email),
      emailSent,
      cooldownSeconds: 30,
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      ...(!isProd && !emailSent ? { devOtp: otp } : {}),
      message: emailSent
        ? `A 6-digit verification OTP has been sent to ${maskEmail(user.email)}.`
        : "Verification OTP generated (SMTP unavailable in local dev).",
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "Failed to dispatch verification OTP.", code: "OTP_DISPATCH_FAILED" });
  }
});

authRouter.post("/change-password/request-otp", ...authCredentialRateLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const { currentPassword } = req.body || {};

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) {
      return res.status(404).json({ error: "User record not found." });
    }

    // If currentPassword was provided, verify it up front for immediate UX feedback
    if (currentPassword) {
      const isMatch = await verifyPasswordQueued(String(currentPassword), user.passwordHash);
      if (!isMatch) {
        return res.status(400).json({ error: "Incorrect current password." });
      }
    }

    // Enforce 30-second resend cooldown scoped to password_change purpose
    const eligibility = await checkResendEligibility(userId, "password_change");
    if (!eligibility.allowed) {
      return res.status(429).json({
        error: `Please wait ${eligibility.secondsRemaining} second${eligibility.secondsRemaining === 1 ? "" : "s"} before requesting a new confirmation OTP.`,
        secondsRemaining: eligibility.secondsRemaining,
      });
    }

    const { otp } = await createOrReplaceOtp(userId, "password_change");

    let emailSent = true;
    try {
      await sendTwoFactorOtpEmail({
        toEmail: user.email,
        otp,
        fullName: user.profile?.fullName || undefined,
        isSetup: false,
      });
    } catch (mailErr: any) {
      emailSent = false;
      console.warn("[Change Password OTP] Email delivery warning:", mailErr?.message || mailErr);
    }

    const isProd = process.env.NODE_ENV === "production";
    return res.json({
      success: true,
      maskedEmail: maskEmail(user.email),
      emailSent,
      cooldownSeconds: 30,
      ...(!isProd && !emailSent ? { devOtp: otp } : {}),
      message: emailSent
        ? `A 6-digit password confirmation OTP has been sent to ${maskEmail(user.email)}.`
        : "Password confirmation OTP generated (SMTP unavailable in local dev).",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to send confirmation OTP." });
  }
});

/**
 * POST /api/auth/change-password
 * Allows ANY authenticated user/employee to change their password after Email OTP confirmation
 * P1-AUTH-007: Rate-limited, enforces STRONG_PASSWORD_REGEX, atomic 5-attempt OTP verify, clears cookies after revoking all sessions
 */
authRouter.post("/change-password", ...authCredentialRateLimiter, requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || req.tenantId || undefined;
    const { currentPassword, newPassword, otp, otpCode } = req.body || {};
    const resolvedOtp = String(otp || otpCode || "").trim();

    if (!currentPassword) {
      return res.status(400).json({ error: "Current password is required." });
    }
    if (!newPassword || !STRONG_PASSWORD_REGEX.test(String(newPassword))) {
      return res.status(400).json({ error: STRONG_PASSWORD_MESSAGE, code: "WEAK_PASSWORD" });
    }
    if (!resolvedOtp || !/^\d{6}$/.test(resolvedOtp)) {
      return res.status(400).json({ error: "A valid 6-digit confirmation OTP from your email is required." });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) {
      return res.status(404).json({ error: "User record not found." });
    }

    const isMatch = await verifyPasswordQueued(String(currentPassword), user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: "Incorrect current password." });
    }

    const verification = await verifyOtpCode(userId, resolvedOtp, "password_change");
    if (!verification.valid) {
      return res.status(400).json({
        error: verification.error || "Invalid or expired confirmation OTP. Please check your email and try again.",
        code: "INVALID_OTP",
      });
    }

    const passwordHash = await hashPasswordQueued(String(newPassword));
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // Revoke all active sessions and clear auth cookies so user must re-login with the updated password
    await revokeAllSessions(userId).catch(() => { });
    clearAuthCookies(res, req);
    invalidateAuthCache(userId, tenantId);
    invalidateAuthMeCache(userId, tenantId);

    emitAuthRouteAudit(req, {
      tenantId: tenantId || user.profile?.tenantId || null,
      actorId: userId,
      actorEmail: user.email,
      action: "PASSWORD_CHANGED",
      category: "auth",
      outcome: "SUCCESS",
      severity: "warn",
      entityType: "User",
      entityId: userId,
      metadata: { sessionsRevoked: true },
    });

    const origin = resolveTrustedAppOrigin(req);
    await sendPasswordChangedEmail({
      toEmail: user.email,
      userName: user.profile?.fullName || user.email.split("@")[0],
      loginUrl: `${origin}/login`,
      tenantId,
    }).catch((mailErr) => console.warn("[Change Password] notification email warning:", mailErr?.message));

    return res.json({
      success: true,
      requireRelogin: true,
      message: "Your password has been changed successfully. Please sign in with your new password.",
    });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : err.status || (err.code === "P2002" ? 409 : 500)).json({ error: err.message || "Failed to update password." });
  }
});

/**
 * POST /api/auth/admin/users/:userId/disable-2fa
 * Allows Tenant Admin / HR Admin / Super Admin to disable 2FA for any user in their tenant
 */
authRouter.post("/admin/users/:userId/disable-2fa", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const targetUserId = String(req.params.userId || "").trim();
    const callerRoles = (req.user?.roles || []).map((r: string) => r.toLowerCase());
    const isSuperAdmin = callerRoles.includes("super_admin");
    const isTenantAdmin =
      isSuperAdmin ||
      callerRoles.includes("tenant_admin") ||
      callerRoles.includes("hr_admin") ||
      callerRoles.includes("admin") ||
      callerRoles.includes("owner");

    if (!isTenantAdmin) {
      return res.status(403).json({ error: "Only Tenant Administrators can disable 2FA for other users." });
    }

    if (!targetUserId) {
      return res.status(400).json({ error: "Target user ID is required." });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: { profile: true },
    });
    if (!targetUser) {
      return res.status(404).json({ error: "Target user not found." });
    }

    const callerTenantId = req.user?.tenantId || req.tenantId;
    if (!isSuperAdmin && targetUser.profile?.tenantId !== callerTenantId) {
      return res.status(403).json({ error: "Cannot modify 2FA settings for a user outside your organization." });
    }

    await prisma.user.update({
      where: { id: targetUserId },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorBackupCodes: null,
        twoFactorConfirmedAt: null,
      },
    });
    await prisma.twoFactorOtp.deleteMany({ where: { userId: targetUserId } }).catch(() => { });

    invalidateAuthCache(targetUserId, targetUser.profile?.tenantId || undefined);
    invalidateAuthMeCache(targetUserId, targetUser.profile?.tenantId || undefined);

    emitAuthRouteAudit(req, {
      tenantId: targetUser.profile?.tenantId || callerTenantId || null,
      actorId: req.user!.userId || req.user!.id || null,
      actorEmail: req.user!.email || null,
      action: "two_factor.admin_disabled",
      category: "mfa",
      outcome: "SUCCESS",
      severity: "high",
      entityType: "User",
      entityId: targetUserId,
      metadata: {
        targetUserId,
        targetEmail: targetUser.email,
        adminRoles: req.user?.roles || [],
      },
    });

    await sendTwoFactorSecurityEmail({
      toEmail: targetUser.email,
      userName: targetUser.profile?.fullName || targetUser.email.split("@")[0],
      action: "DISABLED",
      tenantId: targetUser.profile?.tenantId || undefined,
    }).catch((mailErr) => console.warn("[Admin Disable 2FA] security email warning:", mailErr?.message));

    return res.json({
      success: true,
      userId: targetUserId,
      twoFactorEnabled: false,
      message: `Two-Factor Authentication has been disabled for ${targetUser.profile?.fullName || targetUser.email}.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to disable user 2FA." });
  }
});

const PERSONAL_SECURITY_AUDIT_ACTIONS = [
  "AUTH_LOGIN_SUCCESS",
  "AUTH_LOGIN_FAILED",
  "AUTH_LOCKOUT",
  "AUTH_LOGOUT",
  "PASSWORD_CHANGED",
  "PASSWORD_RESET_REQUESTED",
  "PASSWORD_RESET_COMPLETED",
  "ADMIN_PASSWORD_RESET",
  "SESSION_REVOKED",
  "SESSIONS_REVOKED_ALL",
  "REFRESH_TOKEN_REUSE_DETECTED",
  "MFA_VERIFY_FAILED",
  "two_factor.setup_initiated",
  "two_factor.totp_enabled",
  "two_factor.email_otp_enabled",
  "two_factor.backup_code_used",
  "two_factor.backup_codes_regenerated",
  "two_factor.disabled",
  "two_factor.admin_disabled",
  "DEVICE_REVOKED",
  "TENANT_IP_RESTRICTED",
  "ACCOUNT_DEACTIVATED",
];

/**
 * GET /api/auth/security-activity (P1-AUDIT-008)
 * Returns the authenticated caller's own recent login history and security audit trail
 * (strictly scoped to caller's userId, capped at 30 items, deep-redacted).
 */
authRouter.get("/security-activity", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const tenantId = req.user?.tenantId || req.tenantId || null;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized." });
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 30);

    const [loginRows, auditRows, platformRows] = await Promise.all([
      prisma.loginHistory?.findMany
        ? prisma.loginHistory
            .findMany({
              where: { userId },
              orderBy: { date: "desc" },
              take: limit,
            })
            .catch(() => [])
        : Promise.resolve([]),
      tenantId && prisma.auditLog?.findMany
        ? prisma.auditLog
            .findMany({
              where: {
                tenantId,
                action: { in: PERSONAL_SECURITY_AUDIT_ACTIONS },
                OR: [
                  { actorId: userId },
                  { entityType: "User", entityId: userId },
                ],
              },
              orderBy: { createdAt: "desc" },
              take: limit,
            })
            .catch(() => [])
        : Promise.resolve([]),
      !tenantId && prisma.settingAudit?.findMany
        ? prisma.settingAudit
            .findMany({
              where: {
                scope: "PLATFORM",
                changedBy: userId,
                key: { startsWith: "super_audit.security." },
              },
              orderBy: { createdAt: "desc" },
              take: limit,
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const normalizedLogins = (loginRows || []).map((row: any) => {
      let parsedDetails: Record<string, any> = {};
      if (typeof row.details === "string") {
        try {
          parsedDetails = JSON.parse(row.details);
        } catch {
          parsedDetails = {};
        }
      } else if (row.details && typeof row.details === "object") {
        parsedDetails = row.details;
      }
      const location = [parsedDetails.city, parsedDetails.region, parsedDetails.country]
        .filter(Boolean)
        .join(", ");
      const createdAt = row.date || row.createdAt || new Date();
      return {
        id: `login:${row.id}`,
        source: "login_history" as const,
        action: "AUTH_LOGIN_SUCCESS",
        category: "auth",
        outcome: "SUCCESS",
        severity: "info",
        ipAddress: row.ip || null,
        userAgent: null,
        browser: parsedDetails.browser_name || parsedDetails.browser || null,
        os: parsedDetails.os_name || parsedDetails.os || null,
        deviceType: parsedDetails.device_type || parsedDetails.deviceType || null,
        location: location || null,
        details: redactAuditPayload(parsedDetails),
        createdAt: createdAt instanceof Date ? createdAt.toISOString() : String(createdAt),
      };
    });

    const normalizedAudits = (auditRows || []).map((row: any) => {
      const cleanAfter = redactAuditPayload(row.afterJson || {});
      const meta = cleanAfter && typeof cleanAfter === "object" ? cleanAfter : {};
      const createdAt = row.createdAt || new Date();
      return {
        id: `audit:${row.id}`,
        source: "audit_log" as const,
        action: row.action,
        category: typeof meta.category === "string" ? meta.category : "auth",
        outcome: typeof meta.outcome === "string" ? meta.outcome : "SUCCESS",
        severity: typeof meta.severity === "string" ? meta.severity : "info",
        ipAddress: row.ipAddress || null,
        userAgent: row.userAgent || null,
        browser: null,
        os: null,
        deviceType: null,
        location: null,
        details: cleanAfter,
        createdAt: createdAt instanceof Date ? createdAt.toISOString() : String(createdAt),
      };
    });

    const normalizedPlatform = (platformRows || []).map((row: any) => {
      const cleanPayload = redactAuditPayload(row.newValueMasked || {});
      const meta = cleanPayload && typeof cleanPayload === "object" ? cleanPayload : {};
      const createdAt = row.createdAt || new Date();
      return {
        id: `platform:${row.id}`,
        source: "platform_audit" as const,
        action: meta.action || String(row.key || "").replace(/^super_audit\.security\./, ""),
        category: typeof meta.category === "string" ? meta.category : "auth",
        outcome: typeof meta.outcome === "string" ? meta.outcome : "SUCCESS",
        severity: typeof meta.severity === "string" ? meta.severity : "info",
        ipAddress: row.ipAddress || null,
        userAgent: row.userAgent || null,
        browser: null,
        os: null,
        deviceType: null,
        location: null,
        details: redactAuditPayload(meta.after ?? meta),
        createdAt: createdAt instanceof Date ? createdAt.toISOString() : String(createdAt),
      };
    });

    const activities = [...normalizedAudits, ...normalizedPlatform, ...normalizedLogins]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit);

    return res.json({
      success: true,
      activities,
      total: activities.length,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load security activity." });
  }
});

