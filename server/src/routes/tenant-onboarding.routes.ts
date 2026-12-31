import { Router, Request, Response } from "express";
import { z } from "zod";
import { rawPrisma, prisma as proxiedPrisma } from "../prisma";
import { requireAuth, AuthRequest, invalidateAuthCache } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isPermissionExplicitlyDenied } from "../middleware/domain-rbac.middleware";
import { createOrReplaceOtp, verifyOtpCode, checkResendEligibility, maskEmail, OTP_EXPIRY_MINUTES } from "../lib/otp";
import { STRONG_PASSWORD_REGEX } from "../lib/password-policy";
import { requireTurnstile } from "../middleware/turnstile.middleware";
import { authCredentialRateLimiter } from "../middleware/security-hardening.middleware";
import { sendEmailVerificationEmail } from "../lib/email";
import { hashPasswordQueued } from "../lib/password-worker-pool";
import { issueHybridSessionToken } from "../lib/jwt";
import { setAuthCookies } from "../lib/auth-cookies";
import * as deviceSessionService from "../services/device-session.service";
const { createDeviceSession } = deviceSessionService;
import * as companyProfileModule from "../services/company-profile/company-profile.service";
const { CompanyProfileService } = companyProfileModule;
const INDIAN_GSTIN_REGEX: RegExp = Object.keys(companyProfileModule).includes("INDIAN_GSTIN_REGEX")
  ? (companyProfileModule as any).INDIAN_GSTIN_REGEX
  : /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
import { AuditService } from "../services/audit.service";
import { getWorkspaceUrl } from "../lib/workspace-host";
import { invalidateTenantCaches } from "../services/tenant-lifecycle-sync.service";
import {
  validateFinancialYearStartMonth,
  validateIncorporationDate,
} from "../lib/company-fiscal-validation";
import {
  getInvitationTokenRecord,
  getTenantOnboardingState,
  saveTenantOnboardingState,
  issuePasswordSetupToken,
  verifyPasswordSetupToken,
  markInvitationTokenUsed,
  resolveRouteForOnboardingStatus,
  isStepAtLeast,
  executeWorkspaceInitialization,
  type TourStatus,
} from "../services/tenant-onboarding.service";

const db = rawPrisma || proxiedPrisma;
export const tenantOnboardingRouter = Router();

const ALLOWED_DATE_FORMATS = new Set([
  "YYYY-MM-DD",
  "MM-DD-YYYY",
  "DD-MM-YYYY",
  "YYYY/MM/DD",
  "MM/DD/YYYY",
  "DD/MM/YYYY",
]);

const DEFAULT_WORKING_DAYS: Record<string, boolean> = {
  monday: true,
  tuesday: true,
  wednesday: true,
  thursday: true,
  friday: true,
  saturday: false,
  sunday: false,
};

const CURRENCY_META_MAP: Record<string, { symbol: string; name: string }> = {
  INR: { symbol: "₹", name: "Indian Rupee" },
  USD: { symbol: "$", name: "US Dollar" },
  EUR: { symbol: "€", name: "Euro" },
  GBP: { symbol: "£", name: "British Pound" },
  AED: { symbol: "د.إ", name: "UAE Dirham" },
  SGD: { symbol: "S$", name: "Singapore Dollar" },
  AUD: { symbol: "A$", name: "Australian Dollar" },
  CAD: { symbol: "C$", name: "Canadian Dollar" },
  SAR: { symbol: "﷼", name: "Saudi Riyal" },
  QAR: { symbol: "ر.ق", name: "Qatari Riyal" },
  MYR: { symbol: "RM", name: "Malaysian Ringgit" },
  JPY: { symbol: "¥", name: "Japanese Yen" },
};

function normalizeOnboardingDateFormat(input?: string | null): string {
  const raw = String(input || "").trim();
  if (ALLOWED_DATE_FORMATS.has(raw)) return raw;
  return "DD/MM/YYYY";
}

function normalizeOnboardingTimeFormat(input?: string | null): "12h" | "24h" {
  const raw = String(input || "").trim().toLowerCase();
  return raw === "24h" ? "24h" : "12h";
}

async function upsertTenantSystemSettingSection(
  tenantId: string,
  sectionKey: string,
  patch: Record<string, any>,
  updatedBy?: string | null
): Promise<void> {
  const existing = await db.setting
    ?.findFirst?.({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "tenant_system_settings",
        key: sectionKey,
      },
    })
    .catch(() => null);

  const mergedVal = {
    ...((existing?.valueJson as Record<string, any>) || {}),
    ...patch,
  };

  if (existing?.id) {
    await db.setting.update({
      where: { id: existing.id },
      data: { valueJson: mergedVal as any, valueType: "json", updatedBy: updatedBy || null },
    });
  } else {
    await db.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "tenant_system_settings",
        key: sectionKey,
        valueJson: mergedVal as any,
        valueType: "json",
        isSecret: false,
        updatedBy: updatedBy || null,
      },
    });
  }
}

async function isAuthorizedTenantAdmin(req: AuthRequest): Promise<boolean> {
  const userId = req.user?.userId;
  const tenantId = req.user?.tenantId;
  if (!userId || !tenantId) return false;
  const roles = (req.user?.roles || []).map((r) => String(r).toLowerCase().trim());
  const isPlatformSuper = roles.includes("super_admin") && !req.user?.isImpersonating;
  if (roles.includes("super_admin") && req.user?.isImpersonating) return true;

  const deniedPerms = Array.isArray(req.user?.deniedPermissions)
    ? req.user!.deniedPermissions!.map((p) => String(p).toLowerCase().trim()).filter(Boolean)
    : [];
  if (
    !isPlatformSuper &&
    deniedPerms.length > 0 &&
    ["tenant.settings.manage", "tenant.onboarding.manage"].some((perm) =>
      isPermissionExplicitlyDenied(perm, deniedPerms)
    )
  ) {
    return false;
  }

  if (
    roles.some((r) =>
      [
        "tenant_admin",
        "workspace_admin",
        "organization_admin",
        "company_admin",
        "companyadmin",
        "administrator",
        "admin",
        "owner",
      ].includes(r)
    )
  ) {
    return true;
  }
  const assignment = await db.userRoleAssignment
    .findUnique({
      where: { userId_tenantId: { userId, tenantId } },
      include: { role: { select: { name: true, isActive: true } } },
    })
    .catch(() => null);
  const roleName = String(assignment?.role?.name || "")
    .toLowerCase()
    .replace(/[-_ ]/g, "");
  return Boolean(
    assignment?.role?.isActive &&
      ["workspaceadmin", "tenantadmin", "organizationadmin", "companyadmin", "administrator", "owner"].includes(roleName)
  );
}

async function requireOnboardingAdmin(req: AuthRequest, res: Response): Promise<boolean> {
  if (!req.user?.tenantId) {
    res.status(403).json({ error: "Tenant workspace context required.", code: "TENANT_CONTEXT_REQUIRED" });
    return false;
  }
  const ok = await isAuthorizedTenantAdmin(req);
  if (!ok) {
    res.status(403).json({
      error: "Only Tenant Administrators can perform workspace onboarding.",
      code: "TENANT_ADMIN_ONLY",
    });
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// 1. PUBLIC — GET /api/onboarding/invitation/:token
// Validates invitation URL and returns Tenant Name, Admin Name, Admin Email & state
// ---------------------------------------------------------------------------
tenantOnboardingRouter.get("/invitation/:token", async (req: Request, res: Response) => {
  try {
    const rawToken = String(req.params.token || "").trim();
    if (!rawToken || rawToken.length < 16) {
      return res.status(400).json({
        valid: false,
        code: "INVITATION_INVALID",
        error: "Invalid invitation link. Please request a fresh invitation from your Platform Administrator.",
      });
    }

    const { tokenHash, record } = await getInvitationTokenRecord(rawToken);
    if (!record) {
      return res.status(404).json({
        valid: false,
        code: "INVITATION_INVALID",
        error: "This invitation link is invalid or does not exist.",
      });
    }

    if (record.revokedAt) {
      return res.status(410).json({
        valid: false,
        code: "INVITATION_REVOKED",
        error: "A newer invitation was sent for this workspace. Please open the latest invitation link.",
      });
    }

    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      return res.status(410).json({
        valid: false,
        code: "INVITATION_EXPIRED",
        error: "This invitation link has expired. Please ask your Platform Administrator to resend the invitation.",
      });
    }

    const [tenant, state] = await Promise.all([
      db.tenant.findUnique({
        where: { id: record.tenantId },
        select: { id: true, name: true, slug: true, logoUrl: true, isOnboarded: true, createdAt: true },
      }),
      getTenantOnboardingState(record.tenantId),
    ]);

    if (!tenant) {
      return res.status(404).json({
        valid: false,
        code: "TENANT_NOT_FOUND",
        error: "Associated tenant workspace was not found.",
      });
    }

    if (record.usedAt || isStepAtLeast(state.status, "PASSWORD_CONFIGURED")) {
      return res.status(409).json({
        valid: false,
        code: "INVITATION_ALREADY_ACTIVATED",
        error: "This administrator account has already been activated. Please sign in to continue.",
        tenantName: tenant.name,
        adminEmail: record.email,
        loginUrl: `${getWorkspaceUrl(tenant.slug)}/login`,
      });
    }

    // P3-CA02-001: NEVER re-issue a fresh setupToken on unauthenticated GET once ACTIVATED.
    // Only echo an existing caller-provided setupToken if cryptographically verified for this invitation.
    const emailVerified = Boolean(state.steps.emailVerifiedAt || state.status === "ACTIVATED");
    const providedSetupToken = String(
      (req.headers["x-setup-token"] as string) || (req.query?.setupToken as string) || ""
    ).trim();
    let verifiedSetupToken: string | null = null;
    if (emailVerified && providedSetupToken) {
      const decoded = verifyPasswordSetupToken(providedSetupToken);
      if (
        decoded &&
        decoded.inviteTokenHash === tokenHash &&
        decoded.tenantId === tenant.id &&
        decoded.userId === record.userId
      ) {
        verifiedSetupToken = providedSetupToken;
      }
    }

    return res.json({
      valid: true,
      status: state.status,
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      tenantLogoUrl: tenant.logoUrl || null,
      adminName: record.adminName,
      adminEmail: record.email,
      maskedEmail: maskEmail(record.email),
      expiresAt: record.expiresAt,
      emailVerified,
      setupToken: verifiedSetupToken,
      requiresOtpReverification: Boolean(emailVerified && !verifiedSetupToken),
      currentRoute: resolveRouteForOnboardingStatus(state.status),
    });
  } catch (err: any) {
    return res.status(500).json({ valid: false, error: err?.message || "Failed to verify invitation." });
  }
});

// ---------------------------------------------------------------------------
// 2. PUBLIC — POST /api/onboarding/invitation/:token/send-otp
// Sends a 6-digit email verification code via the existing secure OTP system
// ---------------------------------------------------------------------------
tenantOnboardingRouter.post("/invitation/:token/send-otp", requireTurnstile("onboarding_send_otp"), async (req: Request, res: Response) => {
  try {
    const rawToken = String(req.params.token || "").trim();
    const { record } = await getInvitationTokenRecord(rawToken);
    if (!record || record.revokedAt || record.usedAt) {
      return res.status(400).json({ error: "Invitation link is invalid or no longer active.", code: "INVITATION_INVALID" });
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      return res.status(410).json({ error: "Invitation link has expired.", code: "INVITATION_EXPIRED" });
    }

    const eligibility = await checkResendEligibility(record.userId);
    if (!eligibility.allowed) {
      return res.status(429).json({
        error: `Please wait ${eligibility.secondsRemaining} seconds before requesting another verification code.`,
        waitSeconds: eligibility.secondsRemaining,
      });
    }

    const [tenant, otp] = await Promise.all([
      db.tenant.findUnique({ where: { id: record.tenantId }, select: { id: true, name: true, slug: true } }),
      createOrReplaceOtp(record.userId, "email_verify"),
    ]);

    const emailResult = await sendEmailVerificationEmail({
      toEmail: record.email,
      userName: record.adminName,
      otpCode: otp.otp,
      verificationUrl: `${getWorkspaceUrl(tenant?.slug || "app")}/tenant/activate?token=${encodeURIComponent(rawToken)}`,
      expiryMinutes: OTP_EXPIRY_MINUTES,
      tenantId: record.tenantId,
      scope: "PLATFORM",
    });

    const isDevLocal =
      process.env.NODE_ENV !== "production" &&
      String(emailResult.messageId || "").startsWith("dev-verify-");

    return res.json({
      success: true,
      maskedEmail: maskEmail(record.email),
      expiresAt: otp.expiresAt.toISOString(),
      message: `A 6-digit verification code has been sent to ${maskEmail(record.email)}.`,
      ...(isDevLocal ? { devDeliveryNote: "SMTP is in local dev mode — check server console for the verification code." } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to send verification code." });
  }
});

// ---------------------------------------------------------------------------
// 3. PUBLIC — POST /api/onboarding/invitation/:token/verify-email
// Verifies the 6-digit OTP and transitions INVITED -> ACTIVATED + returns setupToken
// ---------------------------------------------------------------------------
const VerifyInviteOtpSchema = z.object({
  code: z.string().trim().min(4).max(10),
});

tenantOnboardingRouter.post("/invitation/:token/verify-email", ...authCredentialRateLimiter, async (req: Request, res: Response) => {
  try {
    const rawToken = String(req.params.token || "").trim();
    const parsed = VerifyInviteOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Please enter the 6-digit verification code sent to your email." });
    }

    const { tokenHash, record } = await getInvitationTokenRecord(rawToken);
    if (!record || record.revokedAt) {
      return res.status(400).json({ error: "Invitation link is invalid or revoked.", code: "INVITATION_INVALID" });
    }
    if (record.usedAt) {
      return res.status(409).json({ error: "Account is already activated. Please sign in.", code: "INVITATION_ALREADY_ACTIVATED" });
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      return res.status(410).json({ error: "Invitation link has expired.", code: "INVITATION_EXPIRED" });
    }

    const verification = await verifyOtpCode(record.userId, parsed.data.code, "email_verify");
    if (!verification.valid) {
      return res.status(400).json({
        error: verification.error || "Invalid or expired verification code.",
      });
    }

    const state = await getTenantOnboardingState(record.tenantId);
    const nowIso = new Date().toISOString();
    state.status = isStepAtLeast(state.status, "ACTIVATED") ? state.status : "ACTIVATED";
    state.steps.invitationAcceptedAt = state.steps.invitationAcceptedAt || nowIso;
    state.steps.emailVerifiedAt = nowIso;
    await saveTenantOnboardingState(record.tenantId, state, record.userId);

    const setupToken = issuePasswordSetupToken({
      tenantId: record.tenantId,
      userId: record.userId,
      email: record.email,
      inviteTokenHash: tokenHash,
    });

    return res.json({
      success: true,
      verified: true,
      setupToken,
      status: state.status,
      nextRoute: `/tenant/setup-password?token=${encodeURIComponent(rawToken)}`,
      message: "Email identity verified. Continue to create your password.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Email verification failed." });
  }
});

// ---------------------------------------------------------------------------
// 4. PUBLIC (with verified setupToken) — POST /api/onboarding/setup-password
// Sets strong password, activates admin session, transitions ACTIVATED -> PASSWORD_CONFIGURED
// ---------------------------------------------------------------------------
const SetupPasswordSchema = z.object({
  token: z.string().trim().min(16),
  setupToken: z.string().trim().min(20),
  password: z.string().min(8, "Password must be at least 8 characters long.").max(128),
  confirmPassword: z.string().min(8).max(128),
});

tenantOnboardingRouter.post("/setup-password", ...authCredentialRateLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = SetupPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid password setup payload." });
    }

    const { token: rawToken, setupToken, password, confirmPassword } = parsed.data;
    if (password !== confirmPassword) {
      return res.status(400).json({ error: "Passwords do not match." });
    }
    if (!STRONG_PASSWORD_REGEX.test(password)) {
      return res.status(400).json({
        error: "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.",
      });
    }

    const decodedSetup = verifyPasswordSetupToken(setupToken);
    if (!decodedSetup) {
      return res.status(401).json({
        error: "Your verification session expired. Please verify your email code again.",
        code: "SETUP_TOKEN_EXPIRED",
      });
    }

    const { tokenHash, record } = await getInvitationTokenRecord(rawToken);
    if (!record || tokenHash !== decodedSetup.inviteTokenHash || record.revokedAt) {
      return res.status(400).json({ error: "Invitation token does not match verification session.", code: "INVITATION_INVALID" });
    }
    if (record.usedAt) {
      return res.status(409).json({ error: "Password has already been configured. Please sign in.", code: "INVITATION_ALREADY_ACTIVATED" });
    }
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      return res.status(410).json({ error: "Invitation link has expired.", code: "INVITATION_EXPIRED" });
    }

    const state = await getTenantOnboardingState(record.tenantId);
    if (!isStepAtLeast(state.status, "ACTIVATED")) {
      return res.status(400).json({
        error: "Please verify your email address before setting a password.",
        code: "EMAIL_VERIFICATION_REQUIRED",
        nextRoute: `/tenant/activate?token=${encodeURIComponent(rawToken)}`,
      });
    }

    const passwordHash = await hashPasswordQueued(password);
    await db.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });

    if (Object.keys(deviceSessionService).includes("revokeAllSessions")) {
      await deviceSessionService.revokeAllSessions(record.userId).catch(() => {});
    }
    await markInvitationTokenUsed(tokenHash, record.userId);

    const nowIso = new Date().toISOString();
    state.status = "PASSWORD_CONFIGURED";
    state.steps.passwordConfiguredAt = nowIso;
    state.invitation.usedAt = nowIso;
    await saveTenantOnboardingState(record.tenantId, state, record.userId);

    // Issue authenticated session scoped to this tenant admin (onboarding guard still prevents dashboard bypass!)
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /setup-password (userRole) requires complete scoped set for transactional/business integrity
    const userRoles = await db.userRole.findMany({
      where: { userId: record.userId, tenantId: record.tenantId },
      select: { role: true },
    });
    const roles = Array.from(
      new Set(["tenant_admin", "workspace_admin", "admin", ...userRoles.map((r) => String(r.role))])
    );

    const rawIp = (req.headers["x-forwarded-for"] as string) || req.socket?.remoteAddress || "127.0.0.1";
    const clientIp = rawIp.split(",")[0].trim().replace(/^::ffff:/, "");
    const sessionResult = await createDeviceSession({
      userId: record.userId,
      tenantId: record.tenantId,
      ipAddress: clientIp,
      userAgent: req.headers["user-agent"] || "MasterHRMS Onboarding",
    });

    const { token, pqcProof } = issueHybridSessionToken({
      userId: record.userId,
      email: record.email,
      tenantId: record.tenantId,
      roles,
      sessionId: sessionResult?.sessionId,
      isImpersonating: false,
    });

    setAuthCookies(res, token, sessionResult?.refreshToken || null, req);
    invalidateAuthCache(record.userId, record.tenantId);

    if (typeof AuditService?.logMutation === "function") {
      await AuditService.logMutation({
        tenantId: record.tenantId,
        actorId: record.userId,
        actorEmail: record.email,
        action: "ONBOARDING_PASSWORD_CONFIGURED",
        entityType: "TenantOnboarding",
        entityId: record.tenantId,
        oldState: { status: "ACTIVATED" },
        newState: { status: state.status, passwordConfiguredAt: nowIso },
        ipAddress: clientIp,
        userAgent: typeof req.get === "function" ? req.get("user-agent") || null : null,
        outcome: "SUCCESS",
        category: "auth",
        severity: "high",
      }).catch(() => {});
    }

    return res.json({
      success: true,
      token,
      pqcProof,
      status: state.status,
      nextRoute: "/onboarding/personal-profile",
      message: "Password created and administrator account activated.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to configure password." });
  }
});

// ---------------------------------------------------------------------------
// 5. AUTHENTICATED (Tenant Admin Only) — GET /api/onboarding/state
// Server-authoritative onboarding progress, prefill data & next required route
// ---------------------------------------------------------------------------
tenantOnboardingRouter.get("/state", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!tenantId || !userId) {
      return res.status(403).json({ error: "Workspace context required." });
    }

    const canOnboard = await isAuthorizedTenantAdmin(req);
    const [tenant, profile, companyProfile, gstReg, brandPage, sysSettingRows, state] = await Promise.all([
      db.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          phone: true,
          address: true,
          currency: true,
          timezone: true,
          industry: true,
          companySize: true,
          isOnboarded: true,
          createdAt: true,
        },
      }),
      db.profile.findUnique({
        where: { userId },
        select: { fullName: true, email: true, phone: true, avatarUrl: true },
      }),
      db.companyProfile.findUnique({ where: { tenantId } }).catch(() => null),
      db.gSTRegistration
        ?.findFirst?.({ where: { tenantId, isPrimary: true }, select: { gstin: true } })
        .catch(() => null) ?? Promise.resolve(null),
      db.cmsPage.findUnique({ where: { slug: `tenant-${tenantId}-settings` }, select: { content: true } }).catch(() => null),
      // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped setting set required for GET /state integrity
      db.setting
        ?.findMany?.({
          where: { scope: "TENANT", scopeId: tenantId, group: "tenant_system_settings" },
          select: { key: true, valueJson: true },
        })
        .catch(() => []) ?? Promise.resolve([]),
      getTenantOnboardingState(tenantId),
    ]);

    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found." });
    }

    const brandContent =
      brandPage?.content && typeof brandPage.content === "object" && !Array.isArray(brandPage.content)
        ? (brandPage.content as Record<string, any>)
        : {};

    const sysSettingsMap: Record<string, Record<string, any>> = {};
    if (Array.isArray(sysSettingRows)) {
      for (const row of sysSettingRows) {
        if (row?.key && row.valueJson && typeof row.valueJson === "object") {
          sysSettingsMap[row.key] = row.valueJson as Record<string, any>;
        }
      }
    }
    const sysSystem = sysSettingsMap.system || {};
    const sysBrand = sysSettingsMap.brand || {};
    const sysCurrency = sysSettingsMap.currency || {};
    const sysCompany = sysSettingsMap.company || {};
    const sysWorkingDays = sysSettingsMap.working_days || DEFAULT_WORKING_DAYS;

    const resolvedHorizontalLight =
      state.companyProfile?.logoHorizontalLight ||
      sysBrand.logoDark ||
      state.companyProfile?.logoLight ||
      brandContent.logoLight ||
      state.companyProfile?.logoUrl ||
      tenant.logoUrl ||
      "";
    const resolvedHorizontalDark =
      state.companyProfile?.logoHorizontalDark ||
      sysBrand.logoLight ||
      state.companyProfile?.logoDark ||
      brandContent.logoDark ||
      "";
    const resolvedVerticalLight =
      state.companyProfile?.logoVerticalLight ||
      sysBrand.logoVerticalLight ||
      brandContent.logoVerticalLight ||
      "";
    const resolvedVerticalDark =
      state.companyProfile?.logoVerticalDark ||
      sysBrand.logoVerticalDark ||
      brandContent.logoVerticalDark ||
      "";

    const resolvedCompanyName = state.companyProfile?.companyName || tenant.name || "";
    const resolvedCurrency =
      state.companyProfile?.currency || sysCurrency.defaultCurrency || tenant.currency || "INR";
    const resolvedCurrencyMeta = CURRENCY_META_MAP[resolvedCurrency.toUpperCase()] || {
      symbol: sysCurrency.symbol || resolvedCurrency,
      name: sysCurrency.currencyName || resolvedCurrency,
    };

    const requiredRoute = resolveRouteForOnboardingStatus(state.status);

    return res.json({
      canOnboard,
      isCompleted: state.status === "COMPLETED",
      status: state.status,
      requiredRoute,
      workspaceUrl: getWorkspaceUrl(tenant.slug),
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        logoUrl: resolvedHorizontalLight || tenant.logoUrl || resolvedHorizontalDark || resolvedVerticalLight || "",
        logoDark: resolvedHorizontalDark || resolvedHorizontalLight || tenant.logoUrl || "",
        isOnboarded: Boolean(tenant.isOnboarded),
      },
      steps: state.steps,
      tour: state.tour,
      initialization: state.initialization,
      personalProfile: {
        fullName: state.personalProfile?.fullName || profile?.fullName || "",
        designation: state.personalProfile?.designation || "Workspace Administrator",
        phone: state.personalProfile?.phone || profile?.phone || tenant.phone || "",
        personalEmail: state.personalProfile?.personalEmail || "",
        workEmail: profile?.email || req.user?.email || "",
        avatarUrl: state.personalProfile?.avatarUrl || profile?.avatarUrl || "",
      },
      companyProfile: {
        companyName: resolvedCompanyName,
        legalName: state.companyProfile?.legalName || companyProfile?.legalName || resolvedCompanyName,
        logoUrl: resolvedHorizontalLight || resolvedHorizontalDark || resolvedVerticalLight || "",
        logoLight: resolvedHorizontalLight,
        logoDark: resolvedHorizontalDark,
        logoHorizontalLight: resolvedHorizontalLight,
        logoHorizontalDark: resolvedHorizontalDark,
        logoVerticalLight: resolvedVerticalLight,
        logoVerticalDark: resolvedVerticalDark,
        favicon:
          state.companyProfile?.favicon ||
          sysBrand.favicon ||
          brandContent.favicon ||
          resolvedVerticalLight ||
          "",
        website: state.companyProfile?.website || companyProfile?.website || "",
        industry: state.companyProfile?.industry || tenant.industry || "information_technology_it",
        companyType: state.companyProfile?.companyType || companyProfile?.businessType || "pvt_ltd",
        companySize: state.companyProfile?.companySize || tenant.companySize || "10-50",
        phone: state.companyProfile?.phone || companyProfile?.phone || tenant.phone || "",
        alternatePhone: state.companyProfile?.alternatePhone || "",
        email: state.companyProfile?.email || companyProfile?.email || profile?.email || req.user?.email || "",
        emailFromName:
          state.companyProfile?.emailFromName ||
          sysCompany.emailFromName ||
          (resolvedCompanyName ? `${resolvedCompanyName} HR` : "MasterHRMS"),
        titleText:
          state.companyProfile?.titleText ||
          sysBrand.titleText ||
          brandContent.titleText ||
          resolvedCompanyName,
        footerText:
          state.companyProfile?.footerText ||
          sysBrand.footerText ||
          (resolvedCompanyName ? `© ${new Date().getFullYear()} ${resolvedCompanyName}. All rights reserved.` : ""),
        addressLine1: state.companyProfile?.addressLine1 || companyProfile?.registeredAddress || tenant.address || "",
        addressLine2: state.companyProfile?.addressLine2 || "",
        country: state.companyProfile?.country || companyProfile?.registeredCountry || "India",
        state: state.companyProfile?.state || companyProfile?.registeredState || "",
        city: state.companyProfile?.city || companyProfile?.registeredCity || "",
        pincode: state.companyProfile?.pincode || companyProfile?.registeredPostalCode || "",
        gstin: state.companyProfile?.gstin || (gstReg as any)?.gstin || "",
        pan: state.companyProfile?.pan || companyProfile?.pan || "",
        cin: state.companyProfile?.cin || companyProfile?.cin || "",
        incorporationDate:
          state.companyProfile?.incorporationDate || sysCompany.incorporationDate || null,
        financialYearStartMonth:
          state.companyProfile?.financialYearStartMonth ??
          (sysCompany.financialYearStartMonth !== undefined
            ? Number(sysCompany.financialYearStartMonth)
            : 4),
        currency: resolvedCurrency,
        currencySymbol: state.companyProfile?.currencySymbol || resolvedCurrencyMeta.symbol,
        currencyName: state.companyProfile?.currencyName || resolvedCurrencyMeta.name,
        symbolPosition:
          state.companyProfile?.symbolPosition ||
          (sysCurrency.symbolPosition === "suffix" ? "suffix" : "prefix"),
        timezone: state.companyProfile?.timezone || sysSystem.defaultTimezone || tenant.timezone || "Asia/Kolkata",
        dateFormat: normalizeOnboardingDateFormat(state.companyProfile?.dateFormat || sysSystem.dateFormat),
        timeFormat: normalizeOnboardingTimeFormat(state.companyProfile?.timeFormat || sysSystem.timeFormat),
        defaultLanguage: state.companyProfile?.defaultLanguage || sysSystem.defaultLanguage || "en",
        workingDays: {
          ...DEFAULT_WORKING_DAYS,
          ...(sysWorkingDays || {}),
          ...(state.companyProfile?.workingDays || {}),
        },
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load onboarding state." });
  }
});

// ---------------------------------------------------------------------------
// 6. AUTHENTICATED (Tenant Admin Only) — PUT /api/onboarding/personal-profile
// Validates & saves Tenant Admin personal profile -> transitions to PERSONAL_PROFILE
// ---------------------------------------------------------------------------
const PersonalProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters.").max(120),
  designation: z.string().trim().min(2, "Designation is required.").max(100),
  phone: z.string().trim().min(7, "Please enter a valid contact number.").max(25),
  personalEmail: z.string().trim().email("Please enter a valid personal email address.").optional().or(z.literal("")),
  avatarUrl: z.string().trim().max(2048).optional().or(z.literal("")),
});

tenantOnboardingRouter.put("/personal-profile", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireOnboardingAdmin(req, res))) return;
    const tenantId = req.user!.tenantId!;
    const userId = req.user!.userId;

    const parsed = PersonalProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid personal profile data." });
    }

    const state = await getTenantOnboardingState(tenantId);
    if (!isStepAtLeast(state.status, "PASSWORD_CONFIGURED")) {
      return res.status(400).json({
        error: "Password setup must be completed before Personal Profile Setup.",
        requiredRoute: resolveRouteForOnboardingStatus(state.status),
      });
    }

    const { fullName, designation, phone, personalEmail, avatarUrl } = parsed.data;

    await db.profile.upsert({
      where: { userId },
      create: {
        userId,
        email: req.user?.email || "",
        fullName,
        phone,
        avatarUrl: avatarUrl || null,
        tenantId,
      },
      update: {
        fullName,
        phone,
        ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
      },
    });

    // Keep linked Employee record in sync if one already exists
    const linkedEmp = await db.employee.findFirst({ where: { userId, tenantId }, select: { id: true } }).catch(() => null);
    if (linkedEmp) {
      const parts = fullName.split(/\s+/);
      await db.employee
        .update({
          where: { id: linkedEmp.id },
          data: {
            firstName: parts[0] || fullName,
            lastName: parts.slice(1).join(" ") || "",
            position: designation,
            phone,
          },
        })
        .catch(() => {});
    }

    const nowIso = new Date().toISOString();
    state.personalProfile = {
      fullName,
      designation,
      phone,
      personalEmail: personalEmail || undefined,
      avatarUrl: avatarUrl || undefined,
    };
    state.steps.personalProfileCompletedAt = nowIso;
    if (!isStepAtLeast(state.status, "PERSONAL_PROFILE")) {
      state.status = "PERSONAL_PROFILE";
    }
    await saveTenantOnboardingState(tenantId, state, userId);
    invalidateAuthCache(userId, tenantId);

    return res.json({
      success: true,
      status: state.status,
      nextRoute: "/onboarding/company-profile",
      personalProfile: state.personalProfile,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to save personal profile." });
  }
});

// ---------------------------------------------------------------------------
// 7. AUTHENTICATED (Tenant Admin Only) — PUT /api/onboarding/company-profile
// Validates & saves Company Info, Contact, Address, Branding & Tax -> COMPANY_PROFILE
// ---------------------------------------------------------------------------
const CompanyProfileOnboardingSchema = z.object({
  companyName: z.string().trim().min(2, "Official company name is required.").max(160),
  legalName: z.string().trim().max(160).optional().or(z.literal("")),
  logoUrl: z.string().trim().max(2048).optional().or(z.literal("")),
  logoLight: z.string().trim().max(2048).optional().or(z.literal("")),
  logoDark: z.string().trim().max(2048).optional().or(z.literal("")),
  logoHorizontalLight: z.string().trim().max(2048).optional().or(z.literal("")),
  logoHorizontalDark: z.string().trim().max(2048).optional().or(z.literal("")),
  logoVerticalLight: z.string().trim().max(2048).optional().or(z.literal("")),
  logoVerticalDark: z.string().trim().max(2048).optional().or(z.literal("")),
  favicon: z.string().trim().max(2048).optional().or(z.literal("")),
  website: z.string().trim().max(255).optional().or(z.literal("")),
  industry: z.string().trim().min(1, "Industry / business category is required.").max(100),
  companyType: z.string().trim().max(60).optional().or(z.literal("")),
  companySize: z.string().trim().max(40).optional().or(z.literal("")),
  phone: z.string().trim().min(7, "Company phone number is required.").max(25),
  alternatePhone: z.string().trim().max(25).optional().or(z.literal("")),
  email: z.string().trim().email("Official company email is required."),
  emailFromName: z.string().trim().max(120).optional().or(z.literal("")),
  titleText: z.string().trim().max(160).optional().or(z.literal("")),
  footerText: z.string().trim().max(240).optional().or(z.literal("")),
  addressLine1: z.string().trim().min(3, "Address Line 1 is required.").max(255),
  addressLine2: z.string().trim().max(255).optional().or(z.literal("")),
  country: z.string().trim().min(2, "Country is required.").max(100),
  state: z.string().trim().min(2, "State / Province is required.").max(100),
  city: z.string().trim().min(2, "City is required.").max(100),
  pincode: z.string().trim().min(3, "Pincode / ZIP Code is required.").max(20),
  gstin: z.string().trim().max(20).optional().or(z.literal("")),
  pan: z.string().trim().max(20).optional().or(z.literal("")),
  cin: z.string().trim().max(30).optional().or(z.literal("")),
  incorporationDate: z.string().trim().max(20).optional().nullable().or(z.literal("")),
  financialYearStartMonth: z.union([z.number(), z.string()]).optional().nullable(),
  currency: z.string().trim().min(3).max(10).optional(),
  currencySymbol: z.string().trim().max(8).optional(),
  currencyName: z.string().trim().max(80).optional(),
  symbolPosition: z.enum(["prefix", "suffix"]).optional(),
  timezone: z.string().trim().min(2).max(80).optional(),
  dateFormat: z.string().trim().max(20).optional(),
  timeFormat: z.enum(["12h", "24h"]).optional(),
  defaultLanguage: z.string().trim().min(2).max(10).optional(),
  workingDays: z.record(z.string(), z.boolean()).optional(),
});

tenantOnboardingRouter.put("/company-profile", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireOnboardingAdmin(req, res))) return;
    const tenantId = req.user!.tenantId!;
    const userId = req.user!.userId;

    const parsed = CompanyProfileOnboardingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Please complete all required company fields." });
    }

    const state = await getTenantOnboardingState(tenantId);
    if (!isStepAtLeast(state.status, "PERSONAL_PROFILE")) {
      return res.status(400).json({
        error: "Personal Profile Setup must be completed before Company Profile Setup.",
        requiredRoute: resolveRouteForOnboardingStatus(state.status),
      });
    }

    const data = parsed.data;
    // P3-CA02-002: Enforce strict 15-character Indian GSTIN format whenever GSTIN is supplied
    const cleanGstin = (data.gstin || "").trim().toUpperCase();
    if (cleanGstin.length > 0 && !INDIAN_GSTIN_REGEX.test(cleanGstin)) {
      return res.status(400).json({
        error: "Invalid 15-character Indian GSTIN format (e.g. 29AABCT1234F1Z5).",
        code: "INVALID_GSTIN",
      });
    }
    // FIX-081: Validate incorporationDate (YYYY-MM-DD, non-future) and financialYearStartMonth (1..12)
    const incCheck = validateIncorporationDate(data.incorporationDate);
    if (!incCheck.valid) {
      return res.status(400).json({ error: incCheck.error, code: "INVALID_INCORPORATION_DATE" });
    }
    const fyCheck = validateFinancialYearStartMonth(data.financialYearStartMonth);
    if (!fyCheck.valid) {
      return res.status(400).json({ error: fyCheck.error, code: "INVALID_FINANCIAL_YEAR" });
    }
    const resolvedIncorporationDate = incCheck.value || "";
    const resolvedFinancialYearStartMonth = fyCheck.value;
    const logoHorizontalLight = data.logoHorizontalLight ?? data.logoLight ?? data.logoUrl ?? "";
    const logoHorizontalDark = data.logoHorizontalDark ?? data.logoDark ?? "";
    const logoVerticalLight = data.logoVerticalLight ?? "";
    const logoVerticalDark = data.logoVerticalDark ?? "";
    const effectiveLogo =
      logoHorizontalLight || logoHorizontalDark || logoVerticalLight || logoVerticalDark || data.logoUrl || "";
    const effectiveFavicon = data.favicon || logoVerticalLight || effectiveLogo || "";

    const resolvedDateFormat = normalizeOnboardingDateFormat(data.dateFormat);
    const resolvedTimeFormat = normalizeOnboardingTimeFormat(data.timeFormat);
    const resolvedLanguage = (data.defaultLanguage || "en").trim().toLowerCase();
    const resolvedCurrency = (data.currency || "INR").trim().toUpperCase();
    const currencyMeta = CURRENCY_META_MAP[resolvedCurrency] || {
      symbol: data.currencySymbol || resolvedCurrency,
      name: data.currencyName || resolvedCurrency,
    };
    const resolvedSymbol = data.currencySymbol || currencyMeta.symbol;
    const resolvedCurrencyName = data.currencyName || currencyMeta.name;
    const resolvedSymbolPosition: "prefix" | "suffix" =
      data.symbolPosition === "suffix" ? "suffix" : "prefix";
    const resolvedTimezone = (data.timezone || "Asia/Kolkata").trim();
    const resolvedTitleText = (data.titleText || data.companyName).trim();
    const resolvedFooterText =
      (data.footerText || `© ${new Date().getFullYear()} ${data.companyName}. All rights reserved.`).trim();
    const resolvedEmailFromName = (data.emailFromName || `${data.companyName} HR`).trim();
    const resolvedWorkingDays: Record<string, boolean> = {
      ...DEFAULT_WORKING_DAYS,
      ...(data.workingDays || {}),
    };

    const combinedAddress = [data.addressLine1, data.addressLine2].filter(Boolean).join(", ");
    const fullDisplayAddress = [combinedAddress, data.city, data.state, data.pincode, data.country]
      .filter(Boolean)
      .join(", ");

    // 1. Update Tenant record (does NOT set isOnboarded=true yet — Initialization step does that!)
    await db.tenant.update({
      where: { id: tenantId },
      data: {
        name: data.companyName,
        phone: data.phone,
        address: fullDisplayAddress,
        industry: data.industry,
        ...(data.companySize ? { companySize: data.companySize } : {}),
        currency: resolvedCurrency,
        timezone: resolvedTimezone,
        ...(effectiveLogo !== undefined ? { logoUrl: effectiveLogo || null } : {}),
      },
    });

    // 2. Upsert authoritative CompanyProfile (FIX-024: fail visibly on validation error instead of silently swallowing)
    try {
      await CompanyProfileService.upsertProfile(
        tenantId,
        {
          legalName: data.legalName || data.companyName,
          tradeName: data.companyName,
          businessType: (data.companyType as any) || "pvt_ltd",
          email: data.email,
          phone: data.phone,
          website: data.website || null,
          pan: data.pan ? data.pan.toUpperCase() : null,
          cin: data.cin ? data.cin.toUpperCase() : null,
          registeredAddress: combinedAddress,
          registeredAddressLine1: data.addressLine1,
          registeredAddressLine2: data.addressLine2 || null,
          registeredCity: data.city,
          registeredState: data.state,
          registeredPostalCode: data.pincode,
          registeredCountry: data.country,
          billingAddress: combinedAddress,
          billingCity: data.city,
          billingState: data.state,
          billingPostalCode: data.pincode,
          billingCountry: data.country,
          sameAsRegistered: true,
        },
        { userId, ipAddress: req.ip, userAgent: req.get("user-agent") }
      );
    } catch (err: any) {
      if (err?.name === "ZodError" && Array.isArray(err.errors)) {
        return res.status(400).json({
          error: err.errors[0]?.message || "Invalid company profile details.",
          code: "INVALID_COMPANY_PROFILE",
        });
      }
      throw err;
    }

    // 3. Upsert primary GSTIN if provided (strictly 15-char validated above; never swallow DB write errors)
    if (cleanGstin.length === 15) {
      const cpRow = await db.companyProfile.findUnique({ where: { tenantId }, select: { id: true } });
      const existingGst = await db.gSTRegistration.findFirst({ where: { tenantId, isPrimary: true }, select: { id: true } });
      if (existingGst) {
        await db.gSTRegistration.update({
          where: { id: existingGst.id },
          data: {
            gstin: cleanGstin,
            legalName: data.legalName || data.companyName,
            tradeName: data.companyName,
          },
        });
      } else if (cpRow?.id) {
        await db.gSTRegistration.create({
          data: {
            companyProfileId: cpRow.id,
            tenantId,
            gstin: cleanGstin,
            stateCode: cleanGstin.slice(0, 2),
            legalName: data.legalName || data.companyName,
            tradeName: data.companyName,
            isPrimary: true,
            status: "ACTIVE",
          },
        });
      }
    }

    // 4. Sync brand assets to CmsPage tenant settings so logo renders across dashboard/topbar immediately
    const pageSlug = `tenant-${tenantId}-settings`;
    const prevPage = await db.cmsPage.findUnique({ where: { slug: pageSlug } }).catch(() => null);
    const prevContent =
      prevPage?.content && typeof prevPage.content === "object" && !Array.isArray(prevPage.content)
        ? (prevPage.content as Record<string, any>)
        : {};
    await db.cmsPage.upsert({
      where: { slug: pageSlug },
      create: {
        slug: pageSlug,
        title: `${data.companyName} Settings`,
        content: {
          ...prevContent,
          logoUrl: effectiveLogo || "",
          logoLight: logoHorizontalLight || effectiveLogo || "",
          logoDark: logoHorizontalDark || effectiveLogo || "",
          logoVerticalLight,
          logoVerticalDark,
          favicon: effectiveFavicon,
          titleText: resolvedTitleText,
          footerText: resolvedFooterText,
        },
      },
      update: {
        title: `${data.companyName} Settings`,
        content: {
          ...prevContent,
          logoUrl: effectiveLogo || "",
          logoLight: logoHorizontalLight || effectiveLogo || "",
          logoDark: logoHorizontalDark || effectiveLogo || "",
          logoVerticalLight,
          logoVerticalDark,
          favicon: effectiveFavicon,
          titleText: resolvedTitleText,
          footerText: resolvedFooterText,
        },
      },
    });

    // 5. Sync directly into authoritative Tenant System Settings (System, Company, Brand, Currency, Working Days)
    // Note: in tenant_system_settings.brand, `logoDark` = light-surface dark-ink logo, `logoLight` = dark-surface light-ink logo
    const digitsOnlyPhone = data.phone.replace(/\D/g, "");
    await Promise.all([
      upsertTenantSystemSettingSection(
        tenantId,
        "system",
        {
          defaultLanguage: resolvedLanguage,
          dateFormat: resolvedDateFormat,
          timeFormat: resolvedTimeFormat,
          defaultTimezone: resolvedTimezone,
        },
        userId
      ),
      upsertTenantSystemSettingSection(
        tenantId,
        "company",
        {
          companyName: data.companyName,
          registrationNumber: data.cin ? data.cin.toUpperCase() : "",
          companyAddress: combinedAddress,
          countryName: data.country,
          state: data.state,
          city: data.city,
          zipCode: data.pincode,
          telephone: digitsOnlyPhone,
          companyEmail: data.email,
          emailFromName: resolvedEmailFromName,
          taxNumberEnabled: Boolean(cleanGstin),
          taxType: "GST",
          taxNumber: cleanGstin,
          incorporationDate: resolvedIncorporationDate || null,
          financialYearStartMonth: resolvedFinancialYearStartMonth,
        },
        userId
      ),
      upsertTenantSystemSettingSection(
        tenantId,
        "brand",
        {
          logoDark: logoHorizontalLight || effectiveLogo || "",
          logoLight: logoHorizontalDark || effectiveLogo || "",
          logoVerticalLight,
          logoVerticalDark,
          favicon: effectiveFavicon,
          titleText: resolvedTitleText,
          companyName: data.companyName,
          footerText: resolvedFooterText,
          companyMobile: data.phone,
          companyEmail: data.email,
          companyAddress: fullDisplayAddress,
          taxNumber: cleanGstin,
        },
        userId
      ),
      upsertTenantSystemSettingSection(
        tenantId,
        "currency",
        {
          defaultCurrency: resolvedCurrency,
          symbol: resolvedSymbol,
          currencyName: resolvedCurrencyName,
          symbolPosition: resolvedSymbolPosition,
          decimalPlaces: 2,
          decimalSeparator: ".",
          thousandsSeparator: ",",
          showDecimals: true,
          addSpace: false,
        },
        userId
      ),
      upsertTenantSystemSettingSection(tenantId, "working_days", resolvedWorkingDays, userId),
    ]);

    const nowIso = new Date().toISOString();
    state.companyProfile = {
      ...data,
      logoUrl: effectiveLogo,
      logoLight: logoHorizontalLight,
      logoDark: logoHorizontalDark,
      logoHorizontalLight,
      logoHorizontalDark,
      logoVerticalLight,
      logoVerticalDark,
      favicon: effectiveFavicon,
      titleText: resolvedTitleText,
      footerText: resolvedFooterText,
      emailFromName: resolvedEmailFromName,
      currency: resolvedCurrency,
      currencySymbol: resolvedSymbol,
      currencyName: resolvedCurrencyName,
      symbolPosition: resolvedSymbolPosition,
      timezone: resolvedTimezone,
      dateFormat: resolvedDateFormat,
      timeFormat: resolvedTimeFormat,
      defaultLanguage: resolvedLanguage,
      workingDays: resolvedWorkingDays,
      gstin: cleanGstin || undefined,
      incorporationDate: resolvedIncorporationDate || undefined,
      financialYearStartMonth: resolvedFinancialYearStartMonth,
    };
    state.steps.companyProfileCompletedAt = nowIso;
    if (!isStepAtLeast(state.status, "COMPANY_PROFILE")) {
      state.status = "COMPANY_PROFILE";
    }
    await saveTenantOnboardingState(tenantId, state, userId);
    invalidateTenantCaches(tenantId);

    if (typeof AuditService?.logMutation === "function") {
      await AuditService.logMutation({
        tenantId,
        actorId: userId,
        actorEmail: req.user?.email || null,
        action: "ONBOARDING_COMPANY_PROFILE_SAVED",
        entityType: "TenantOnboarding",
        entityId: tenantId,
        newState: {
          status: state.status,
          companyName: data.companyName,
          gstin: cleanGstin || null,
          incorporationDate: resolvedIncorporationDate || null,
          financialYearStartMonth: resolvedFinancialYearStartMonth,
        },
        ipAddress: req.ip || null,
        userAgent: typeof req.get === "function" ? req.get("user-agent") || null : null,
        outcome: "SUCCESS",
        category: "tenant_config",
        severity: "info",
      }).catch(() => {});
    }

    return res.json({
      success: true,
      status: state.status,
      nextRoute: "/onboarding/initializing",
      companyProfile: state.companyProfile,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to save company profile." });
  }
});

// ---------------------------------------------------------------------------
// 8. AUTHENTICATED (Tenant Admin Only) — POST /api/onboarding/initialize
// Runs the 6 real idempotent backend initialization tasks & returns real state
// ---------------------------------------------------------------------------
tenantOnboardingRouter.post("/initialize", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireOnboardingAdmin(req, res))) return;
    const tenantId = req.user!.tenantId!;
    const userId = req.user!.userId;
    const userEmail = req.user!.email || "";

    const result = await executeWorkspaceInitialization({ tenantId, userId, userEmail });
    if (!result.success) {
      return res.status(500).json({
        success: false,
        retryable: true,
        failedTaskId: result.failedTaskId,
        error: result.error,
        initialization: result.state.initialization,
      });
    }

    return res.json({
      success: true,
      status: result.state.status,
      nextRoute: "/onboarding/welcome",
      initialization: result.state.initialization,
    });
  } catch (err: any) {
    return res.status(err?.status || 500).json({
      success: false,
      retryable: true,
      error: err?.message || "Workspace initialization failed.",
    });
  }
});

// ---------------------------------------------------------------------------
// 9. AUTHENTICATED (Tenant Admin Only) — GET /api/onboarding/initialize/status
// Polled by the initialization screen to display live server task states
// ---------------------------------------------------------------------------
tenantOnboardingRouter.get("/initialize/status", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireOnboardingAdmin(req, res))) return;
    const state = await getTenantOnboardingState(req.user!.tenantId!);
    const tasks = state.initialization?.tasks || [];
    const completedCount = tasks.filter((t) => t.status === "completed").length;
    const progressPct = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;
    return res.json({
      status: state.status,
      isInitialized: isStepAtLeast(state.status, "INITIALIZED"),
      progressPct,
      initialization: state.initialization,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to fetch initialization status." });
  }
});

// ---------------------------------------------------------------------------
// 10. AUTHENTICATED (Tenant Admin Only) — POST /api/onboarding/welcome-action
// Completes mandatory onboarding -> launches Guided Tour or skips to Dashboard
// ---------------------------------------------------------------------------
const WelcomeActionSchema = z.object({
  action: z.enum(["start_tour", "skip_tour"]),
});

tenantOnboardingRouter.post("/welcome-action", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireOnboardingAdmin(req, res))) return;
    const tenantId = req.user!.tenantId!;
    const userId = req.user!.userId;

    const parsed = WelcomeActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Action must be 'start_tour' or 'skip_tour'." });
    }

    const state = await getTenantOnboardingState(tenantId);
    if (!isStepAtLeast(state.status, "INITIALIZED")) {
      return res.status(400).json({
        error: "Workspace initialization must complete before entering the dashboard.",
        requiredRoute: resolveRouteForOnboardingStatus(state.status),
      });
    }

    const nowIso = new Date().toISOString();
    state.status = "COMPLETED";
    state.steps.welcomeAcknowledgedAt = state.steps.welcomeAcknowledgedAt || nowIso;
    state.steps.onboardingCompletedAt = state.steps.onboardingCompletedAt || nowIso;

    if (parsed.data.action === "start_tour") {
      state.tour = {
        status: "in_progress",
        currentStep: 0,
        completedAt: null,
        skippedAt: null,
      };
    } else {
      state.tour = {
        status: "skipped",
        currentStep: 0,
        completedAt: null,
        skippedAt: nowIso,
      };
    }

    await saveTenantOnboardingState(tenantId, state, userId);
    await db.tenant.update({ where: { id: tenantId }, data: { isOnboarded: true } });
    invalidateAuthCache(userId, tenantId);
    invalidateTenantCaches(tenantId);

    if (typeof AuditService?.logMutation === "function") {
      await AuditService.logMutation({
        tenantId,
        actorId: userId,
        actorEmail: req.user?.email || null,
        action: "ONBOARDING_COMPLETED",
        entityType: "TenantOnboarding",
        entityId: tenantId,
        newState: {
          status: state.status,
          action: parsed.data.action,
          tourStatus: state.tour.status,
        },
        ipAddress: req.ip || null,
        userAgent: typeof req.get === "function" ? req.get("user-agent") || null : null,
        outcome: "SUCCESS",
        category: "tenant_config",
        severity: "info",
      }).catch(() => {});
    }

    return res.json({
      success: true,
      status: state.status,
      tour: state.tour,
      nextRoute: parsed.data.action === "start_tour" ? "/tenant/dashboard?tour=1" : "/tenant/dashboard",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to finalize welcome action." });
  }
});

// ---------------------------------------------------------------------------
// 11. AUTHENTICATED — PUT /api/onboarding/tour
// Persists Guided Product Tour progress, completion, skip, or relaunch
// ---------------------------------------------------------------------------
const TourUpdateSchema = z.object({
  status: z.enum(["not_started", "in_progress", "completed", "skipped"]),
  currentStep: z.number().int().min(0).max(50).optional(),
});

tenantOnboardingRouter.put("/tour", requireAuth, resolveTenantContext, async (req: AuthRequest, res: Response) => {
  try {
    if (!(await requireOnboardingAdmin(req, res))) return;
    const tenantId = req.user!.tenantId!;
    const userId = req.user!.userId;

    const parsed = TourUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid tour update payload." });
    }

    const state = await getTenantOnboardingState(tenantId);
    const nowIso = new Date().toISOString();
    const nextStatus: TourStatus = parsed.data.status;

    state.tour = {
      status: nextStatus,
      currentStep: parsed.data.currentStep ?? state.tour?.currentStep ?? 0,
      completedAt: nextStatus === "completed" ? nowIso : state.tour?.completedAt ?? null,
      skippedAt: nextStatus === "skipped" ? nowIso : state.tour?.skippedAt ?? null,
    };

    await saveTenantOnboardingState(tenantId, state, userId);
    invalidateAuthCache(userId, tenantId);

    return res.json({
      success: true,
      tour: state.tour,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to update tour status." });
  }
});
