import {
  sendTwoFactorOtpEmail,
  sendSubscriptionLifecycleEmail,
  sendPaymentConfirmationEmail,
  sendPaymentRejectionEmail,
  sendCalendarNotificationEmail,
  sendTodoNotificationEmail,
  sendWelcomeEmail,
} from "../lib/email";
import { WhatsAppTemplateService } from "../services/whatsapp-template.service";
import { Router, Response } from "express";
import { rawPrisma as prisma } from "../prisma";
import { requireAuth, requireSuperAdmin, AuthRequest, invalidateAuthCache } from "../middleware/auth";
import { generateToken, verifyToken } from "../lib/jwt";
import {
  setAuthCookies,
  setImpersonationBackupCookie,
  clearImpersonationBackupCookie,
  extractRequestAuthToken,
  IMPERSONATION_BACKUP_COOKIE,
} from "../lib/auth-cookies";
import { createDeviceSession, revokeSession, revokeAllSessions } from "../services/device-session.service";
import { isTokenRevokedInSecurityCache } from "../lib/security-cache";
import {
  STRONG_PASSWORD_REGEX,
  STRONG_PASSWORD_MESSAGE,
  generateStrongTemporaryPassword,
} from "../lib/password-policy";
import { z } from "zod";
import { hashPasswordQueued } from "../lib/password-worker-pool";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { getIO, broadcastToTenant } from "../socket";
import { getWorkspacePolicy, getWorkspacePoliciesBatch, resolveWorkspacePolicy, syncSubscriptionPlans, invalidateWorkspacePolicyCache } from "../services/workspace-policy.service";
import { generateDatabaseBackup, listBackupSnapshots, getBackupFilePath, deleteBackupSnapshot, verifyBackupIntegrityAndDisposableRestore } from "../services/backup.service";
import { ConfigAuditService } from "../services/config-audit.service";
import { redactPlatformSettingsContent, stripSecretsFromPlatformCmsContent } from "../lib/platform-settings-sanitizer";
import { upsertPlatformSettingJson } from "../lib/platform-setting-store";
import { writeSuperAuditLog } from "../lib/super-audit";
import { getLanguagesList, getLanguagePhrases, saveLanguagePhrases, createLanguagePack, deleteLanguagePack, toggleLanguagePackStatus } from "../services/language.service";
import { handleTenantSuspension, handleTenantReactivation } from "../services/subscription-lifecycle.service";
import { R2TenantStorageService } from "../services/storage/r2-tenant-storage.service";
import {
  ensureHrmPermissionsSeeded,
} from "../lib/hrm-permissions-catalog";
import {
  getConfiguredDefaultSignupPlanId,
  invalidateTenantCaches,
  resolveDefaultSignupPlan,
  syncTenantEntitlementsAndRoles,
} from "../services/tenant-lifecycle-sync.service";
import {
  getTenantOnboardingState,
  issueAndDispatchTenantInvitation,
  ONBOARDING_SETTING_GROUP,
  ONBOARDING_STATE_KEY,
  INVITATION_RESEND_COOLDOWN_MS,
  resolveRouteForOnboardingStatus,
} from "../services/tenant-onboarding.service";
import {
  validateBillableUserCount,
  calculatePlanPricing,
  ACTIVE_BILLING_DURATIONS,
  HISTORICAL_BILLING_DURATIONS,
  normalizeExpiryDateKolkata,
  normalizeStartDateKolkata,
} from "../services/billing-duration.service";

import { TenantUsageMetricsService } from "../services/tenant-usage-metrics.service";
import { invalidateMaintenanceCache } from "../middleware/maintenance";
import { invalidateCmsAddonsCache } from "./cms.routes";
import { SettingsService } from "../services/settings/settings.service";
import { ReferralService } from "../services/referral.service";
import { getBaseDomain, getWorkspaceUrl, getSuperAdminUrl, getRootUrl, invalidateCustomDomainCache, getCustomDomainUrl } from "../lib/workspace-host";
import { validateCustomDomain } from "../lib/domain-normalization";
import { getRequiredDnsRecords, verifyDomainDns, getPlatformCnameTarget } from "../services/domain-dns.service";
import {
  mapPaymentProvider,
  resolveDocumentClassification,
  getAuthoritativeCanonicalInvoice,
  crossVerifyTransaction,
  formatDocumentDate,
  getVerificationMode,
  resolveVerificationStatus,
  type VerificationMode,
  type VerificationStatus,
} from "../services/invoice-engine.service";
import { generateInvoicePdf } from "../services/invoice-pdf.service";
import {
  findCanonicalProduct,
  CANONICAL_CATALOG_REGISTRY,
  UnifiedCatalogService,
} from "../services/unified-catalog.service";

import { complianceControlRouter } from "./compliance-control.routes";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { QuotaGovernanceService } from "../services/files/quota-governance.service";
import { syncCanonical133Addons } from "../seeds/canonical-133-addons.seed";
import { superAuditMiddleware } from "../lib/super-audit";
import { redactAuditPayload } from "../lib/audit-redaction";
import { CORE_MODULES, resolveCoreModuleKey, type CoreModuleKey } from "../lib/core-modules";
import {
  getGlobalCoreModuleSettings,
  saveGlobalCoreModuleSettings,
  resolveTenantCoreModules,
} from "../services/core-modules.service";
import { ERP_MODULES } from "../lib/erp-modules";

export const superRouter = Router();

// Platform-wide audit trail for every successful privileged Super Admin mutation
superRouter.use(superAuditMiddleware("super"));

// Mount Super Admin Compliance Control Center
superRouter.use("/compliance", complianceControlRouter);

// Must mirror the Prisma `AppRole` enum exactly — anything else is rejected before touching the DB.
const ALLOWED_PLATFORM_ROLES = new Set<string>(["super_admin", "hr_admin", "manager", "employee"]);

const policySchema = z.object({
  planId: z.string().nullable(),
  status: z.enum(["active", "suspended"]),
  maxEmployees: z.number().int().min(0).max(2147483647).nullable(),
  maxUsers: z.number().int().min(0).max(2147483647).nullable(),
  expiresAt: z.string().datetime().nullable(),
  billingCycle: z.enum(["monthly", "annual"]),
});

superRouter.put("/tenants/:id/policy", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const policy = policySchema.parse(req.body);
    const result = await prisma.$transaction(async (tx: any) => {
      const rows = await tx.$queryRaw`SELECT id FROM tenants WHERE id = ${req.params.id} FOR UPDATE`;
      if (!rows.length) throw Object.assign(new Error("Workspace not found"), { status: 404 });

      let dbPlan: any = null;
      const catalog = await tx.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
      const plans = catalog?.content?.plans || [];
      if (policy.planId) {
        dbPlan = await tx.subscriptionPlan.findUnique({ where: { id: policy.planId } });
        if (!dbPlan && !plans.some((p: any) => p.id === policy.planId)) {
          throw Object.assign(new Error("Select a saved subscription plan."), { status: 400 });
        }
      }
      if (!dbPlan && plans.length > 0) {
        await syncSubscriptionPlans(plans, tx);
      }
      const slug = `tenant-${req.params.id}-subscription`;
      const previous = await tx.cmsPage.findUnique({ where: { slug } });
      const content = { ...(previous?.content || {}), ...policy };
      const previousSubscription = await tx.tenantSubscription.findUnique({ where: { tenantId: req.params.id } });
      const relationalSubscription = await tx.tenantSubscription.upsert({
        where: { tenantId: req.params.id },
        create: {
          tenantId: req.params.id,
          planId: policy.planId,
          status: policy.status,
          maxEmployees: policy.maxEmployees,
          maxUsers: policy.maxUsers,
          expiresAt: policy.expiresAt ? new Date(policy.expiresAt) : null,
          billingCycle: policy.billingCycle,
        },
        update: {
          planId: policy.planId,
          status: policy.status,
          maxEmployees: policy.maxEmployees,
          maxUsers: policy.maxUsers,
          expiresAt: policy.expiresAt ? new Date(policy.expiresAt) : null,
          billingCycle: policy.billingCycle,
        },
      });
      await tx.subscriptionPolicyAudit.create({
        data: {
          tenantId: req.params.id,
          subscriptionId: relationalSubscription.id,
          actorUserId: req.user!.userId,
          before: previousSubscription ? {
            planId: previousSubscription.planId, status: previousSubscription.status,
            maxEmployees: previousSubscription.maxEmployees, maxUsers: previousSubscription.maxUsers,
            expiresAt: previousSubscription.expiresAt?.toISOString() || null,
            billingCycle: previousSubscription.billingCycle,
          } : null,
          after: policy,
        },
      });
      await syncTenantEntitlementsAndRoles(req.params.id, {
        planId: policy.planId,
        tx,
        syncRoles: true,
        replacePlanModuleStates: true,
      });
      await tx.cmsPage.upsert({ where: { slug },
        create: { slug, title: "Workspace subscription", content, published: false, updatedBy: req.user!.userId },
        update: { content, published: false, updatedBy: req.user!.userId },
      });
      // Keep an immutable legacy record while old deployment clients still read CMS.
      await tx.cmsPage.create({ data: {
        slug: `system-workspace-policy-audit-${crypto.randomUUID()}`, title: "Workspace policy changed", published: false,
        updatedBy: req.user!.userId,
        content: { tenant_id: req.params.id, actor: req.user!.userId, before: previous?.content || null, after: policy, at: new Date().toISOString() },
      } });
      const effectivePlans = dbPlan
        ? [
            {
              id: dbPlan.id,
              name: dbPlan.name,
              maxEmployees: dbPlan.maxEmployees,
              maxUsers: dbPlan.maxUsers,
            },
            ...plans,
          ]
        : plans;
      return resolveWorkspacePolicy(content, effectivePlans);
    });
    invalidateTenantCaches(req.params.id);
    if (result.status === "suspended" || (result.expiresAt && new Date(result.expiresAt) <= new Date())) {
      getIO()?.in(`tenant:${req.params.id}`).disconnectSockets(true);
    }
    return res.json(result);
  } catch (error: any) {
    return res.status(error instanceof z.ZodError ? 400 : error.status || 500).json({ error: error instanceof z.ZodError ? error.errors[0].message : error.message });
  }
});

// PUT /api/super/tenants/:id/quota - Tenant Resource Quota Management (FN-061)
superRouter.put("/tenants/:id/quota", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const {
      storageQuotaGb,
      quotaBytes,
      maxUsers,
      maxEmployees,
      reason = "Super Admin quota allocation",
    } = req.body;

    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: { subscription: true },
    });

    if (!tenant) {
      return res.status(404).json({ error: "Tenant not found." });
    }

    // Resolve target storage quota in bytes (strict integer validation prevents BigInt SyntaxError)
    let targetQuotaBytes: bigint | null = null;
    if (quotaBytes !== undefined && quotaBytes !== null && quotaBytes !== "") {
      const rawStr = String(quotaBytes).trim();
      if (!/^\d+$/.test(rawStr)) {
        return res.status(400).json({ error: "quotaBytes must be a non-negative integer string.", code: "INVALID_QUOTA_BYTES" });
      }
      targetQuotaBytes = BigInt(rawStr);
    } else if (storageQuotaGb !== undefined && storageQuotaGb !== null && storageQuotaGb !== "") {
      const gbNum = Number(storageQuotaGb);
      if (!Number.isFinite(gbNum) || gbNum <= 0) {
        return res.status(400).json({ error: "storageQuotaGb must be a positive number.", code: "INVALID_QUOTA_GB" });
      }
      targetQuotaBytes = BigInt(Math.round(gbNum * 1024 * 1024 * 1024));
    }

    let quotaResult = null;
    if (targetQuotaBytes && targetQuotaBytes > BigInt(0)) {
      quotaResult = await QuotaGovernanceService.setTenantQuotaOverride(
        id,
        targetQuotaBytes,
        (req.user as any)?.userId || (req.user as any)?.id,
        reason
      );
    }

    // If maxUsers or maxEmployees or storageLimitGb are provided, update active tenant subscription
    let updatedSubscription = null;
    const activeSub = tenant.subscription;
    if (activeSub && (maxUsers !== undefined || maxEmployees !== undefined || storageQuotaGb !== undefined)) {
      const subUpdateData: any = {};
      if (maxUsers !== undefined) {
        if (maxUsers === null || maxUsers === "") { subUpdateData.maxUsers = null; }
        else { const mu = Number(maxUsers); if (!Number.isInteger(mu) || mu < 0 || mu > 1000000) return res.status(400).json({ error: "maxUsers must be an integer between 0 and 1,000,000.", code: "INVALID_QUOTA_LIMIT" }); subUpdateData.maxUsers = mu; }
      }
      if (maxEmployees !== undefined) {
        if (maxEmployees === null || maxEmployees === "") { subUpdateData.maxEmployees = null; }
        else { const me = Number(maxEmployees); if (!Number.isInteger(me) || me < 0 || me > 1000000) return res.status(400).json({ error: "maxEmployees must be an integer between 0 and 1,000,000.", code: "INVALID_QUOTA_LIMIT" }); subUpdateData.maxEmployees = me; }
      }
      if (storageQuotaGb !== undefined) subUpdateData.storageLimitGb = Number(storageQuotaGb);

      updatedSubscription = await prisma.tenantSubscription.update({
        where: { id: activeSub.id },
        data: subUpdateData,
      });
    }

    invalidateWorkspacePolicyCache(id);

    // Fetch refreshed governance summary
    const summary = await QuotaGovernanceService.getTenantQuotaGovernanceSummary(id);

    return res.json({
      success: true,
      message: `Tenant quota successfully updated for workspace '${tenant.name}'`,
      tenantId: id,
      quota: quotaResult,
      subscription: updatedSubscription,
      summary,
    });
  } catch (err: any) {
    console.error("[super/tenants/:id/quota error]:", err);
    return res.status(500).json({ error: err.message || "Failed to update tenant quota." });
  }
});

// GET /api/super/tenants/:id/quota - Retrieve Tenant Resource Quota Governance Summary (FN-061)
superRouter.get("/tenants/:id/quota", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: { subscription: true },
    });

    if (!tenant) {
      return res.status(404).json({ error: "Tenant not found." });
    }

    const summary = await QuotaGovernanceService.getTenantQuotaGovernanceSummary(id);

    return res.json({
      success: true,
      tenantId: id,
      tenantName: tenant.name,
      subscription: tenant.subscription || null,
      summary,
    });
  } catch (err: any) {
    console.error("[super/tenants/:id/quota get error]:", err);
    return res.status(500).json({ error: err.message || "Failed to retrieve tenant quota." });
  }
});

// POST /api/super/smtp/test-otp-email
const testOtpEmailSchema = z.object({
  toEmail: z.string().trim().email("Please provide a valid recipient email address.").max(254),
});

superRouter.post("/smtp/test-otp-email", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = testOtpEmailSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Please provide a valid recipient email address." });
    }
    const { toEmail } = parsed.data;

    const testOtp = crypto.randomInt(100000, 1000000).toString();
    const result = await sendTwoFactorOtpEmail({
      toEmail,
      otp: testOtp,
      fullName: "Super Admin Tester",
      isSetup: false,
    });

    if (!result.success) {
      return res.status(400).json({
        success: false,
        error: result.error || "SMTP delivery failed. Please check your SMTP host, port, credentials, and encryption.",
      });
    }

    return res.json({
      success: true,
      message: `Test 2FA verification email delivered successfully to ${toEmail} (Message ID: ${result.messageId || "sent"}).`,
      messageId: result.messageId,
    });
  } catch (err: any) {
    console.error("[/smtp/test-otp-email] error:", err);
    return res.status(500).json({ error: err.message || "Failed to send test OTP email." });
  }
});


// POST /api/super/impersonate/:tenantId (Direct One-Click Tenant Admin Login)
superRouter.post("/impersonate/:tenantId", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = req.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
    });

    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found" });
    }

    // Impersonation is session-scoped via the signed token (no persistent profile mutation),
    // so concurrent Super Admin tabs never overwrite each other's workspace context.
    const adminToken = extractRequestAuthToken(req);
    const impersonatorSessionId = req.user?.sessionId;
    let impersonationSessionId = impersonatorSessionId;
    try {
      const impSession = await createDeviceSession({
        userId: req.user!.userId,
        tenantId: tenant.id,
        ipAddress: req.ip || undefined,
        userAgent: req.get("user-agent") || "Super Admin Impersonation",
        rememberMe: false,
      });
      if (impSession?.sessionId) {
        impersonationSessionId = impSession.sessionId;
      }
    } catch {
      // Fall back to existing sessionId if session creation is mocked/unavailable
    }

    // P22-SEC-001: Issue tenant-sandboxed impersonation token without super_admin role
    const roles = ["tenant_admin", "admin", "workspace_admin", "hr_admin"];
    const token = generateToken({
      userId: req.user!.userId,
      email: req.user!.email,
      tenantId: tenant.id,
      roles,
      sessionId: impersonationSessionId,
      isImpersonating: true,
      impersonatorUserId: req.user!.userId,
      impersonatorEmail: req.user!.email,
      impersonatorRole: "super_admin",
      impersonationType: "super_admin",
      impersonatorSessionId,
    });

    // Record explicit audit log
    try {
      await prisma.auditLog.create({
        data: {
          tenantId: tenant.id,
          actorId: req.user!.userId,
          actorEmail: req.user!.email,
          action: "SUPER_ADMIN_IMPERSONATION_STARTED",
          entityType: "Tenant",
          entityId: tenant.id,
          ipAddress: req.ip || null,
          afterJson: {
            impersonatedTenantSlug: tenant.slug,
            impersonatedTenantName: tenant.name,
            host: req.headers.host,
          },
        },
      });
    } catch (auditErr: any) {
      console.warn("[SuperImpersonate] Audit log warning:", auditErr?.message);
    }

    // P1-SESS-003: Store original Super Admin JWT strictly in HttpOnly backup cookie (never localStorage)
    if (adminToken) {
      setImpersonationBackupCookie(res, adminToken, req);
    }
    setAuthCookies(res, token, null, req);

    return res.json({
      success: true,
      message: `Entering ${tenant.name} workspace as impersonator`,
      token,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
      },
      roles,
      isImpersonating: true,
      workspaceUrl: getWorkspaceUrl(tenant.slug),
      // Never place bearer tokens in URLs (browser history / referrer / proxy log leakage).
      redirectUrl: `${getWorkspaceUrl(tenant.slug)}/impersonate`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/super/tenants/:tenantId/slug-history (Audit Log of Workspace Renames)
superRouter.get("/tenants/:tenantId/slug-history", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId } = req.params;
    const history = await (prisma as any).workspaceSlugHistory.findMany({
      where: { tenantId },
      orderBy: { changedAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json({ success: true, history });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch slug history" });
  }
});

// POST /api/super/leave-impersonation (Restore Original Super Admin Session)
// P22-SEC-001: Impersonation tokens no longer carry "super_admin" in roles; verify impersonator's
// authoritative super_admin role directly from Postgres before restoring the platform token.
superRouter.post("/leave-impersonation", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user?.isImpersonating) {
      return res.status(400).json({ error: "Active session is not an impersonation session." });
    }

    const superAdminUserId = req.user.impersonatorUserId || req.user.userId;
    const superAdminUser = await prisma.user.findUnique({
      where: { id: superAdminUserId },
      include: { roles: true },
    });

    if (!superAdminUser) {
      return res.status(404).json({ error: "Original Super Admin account not found." });
    }

    const isOriginalSuperAdmin = superAdminUser.roles.some((r: any) => r.role === "super_admin");
    if (!isOriginalSuperAdmin) {
      return res.status(403).json({ error: "Access denied: Original impersonator lacks Super Admin privileges." });
    }

    // P2-SA01-008: Impersonation is strictly session-scoped; do not mutate Profile.tenantId.
    invalidateAuthCache(superAdminUser.id);

    const roles = superAdminUser.roles.map((r: any) => r.role);

    // P1-SESS-003: Verify and restore original Super Admin HttpOnly backup cookie when present,
    // and revoke the temporary impersonation DeviceSession immediately.
    let restoredToken: string | null = null;
    let restoredSessionId: string | undefined = req.user?.impersonatorSessionId || req.user?.sessionId;
    const rawBackupCookie = (req as any).cookies?.[IMPERSONATION_BACKUP_COOKIE];
    if (typeof rawBackupCookie === "string" && rawBackupCookie.trim()) {
      try {
        const decodedBackup = verifyToken(rawBackupCookie.trim());
        const backupSessionId = decodedBackup?.sessionId;
        const matchesActor = decodedBackup?.userId === superAdminUser.id;
        let backupSessionActive = Boolean(backupSessionId);
        if (backupSessionId && matchesActor) {
          if (await isTokenRevokedInSecurityCache(backupSessionId, decodedBackup.tenantId)) {
            backupSessionActive = false;
          } else if (typeof (prisma as any)?.deviceSession?.findUnique === "function") {
            const dbBackupSession = await prisma.deviceSession
              .findUnique({ where: { id: backupSessionId }, select: { id: true, userId: true, revoked: true, expiresAt: true } })
              .catch(() => null);
            if (!dbBackupSession || dbBackupSession.revoked || dbBackupSession.userId !== superAdminUser.id || (dbBackupSession.expiresAt && dbBackupSession.expiresAt < new Date())) {
              backupSessionActive = false;
            }
          }
        }
        if (matchesActor && backupSessionActive && backupSessionId) {
          restoredToken = rawBackupCookie.trim();
          restoredSessionId = backupSessionId;
        }
      } catch {
        // Expired/invalid backup cookie falls back safely to freshly signed token
      }
    }

    const token =
      restoredToken ||
      generateToken({
        userId: superAdminUser.id,
        email: superAdminUser.email,
        tenantId: undefined,
        roles: roles.length ? roles : ["super_admin"],
        sessionId: restoredSessionId,
      });

    if (req.user?.sessionId && req.user.sessionId !== restoredSessionId) {
      await revokeSession(req.user.sessionId, req.user.userId).catch(() => {});
    }

    // Record explicit audit log
    try {
      if (req.user.tenantId) {
        await prisma.auditLog.create({
          data: {
            tenantId: req.user.tenantId,
            actorId: superAdminUser.id,
            actorEmail: superAdminUser.email,
            action: "SUPER_ADMIN_IMPERSONATION_ENDED",
            entityType: "Tenant",
            entityId: req.user.tenantId,
            ipAddress: req.ip || null,
            afterJson: {
              host: req.headers.host,
            },
          },
        });
      }
    } catch (auditErr: any) {
      console.warn("[SuperLeaveImpersonation] Audit log warning:", auditErr?.message);
    }

    clearImpersonationBackupCookie(res, req);
    setAuthCookies(res, token, null, req);

    return res.json({
      success: true,
      message: "Exited impersonation. Returned to Super Admin console.",
      token,
      roles: roles.length ? roles : ["super_admin"],
      returnPath: "/super/tenants",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to leave impersonation." });
  }
});

// PATCH /api/super/tenants/:id/status (Toggle / Set Tenant Status)
superRouter.patch("/tenants/:id/status", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const status = String(req.body?.status || "").trim().toLowerCase();
    const reason = req.body?.reason;

    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({ error: "Status must be either 'active' or 'suspended'." });
    }

    if (status === "suspended") {
      const result = await handleTenantSuspension({
        tenantId: id,
        reason,
        actorEmail: req.user?.email,
      });
      return res.json({ success: true, message: result.message, status: "suspended", emailsSent: result.emailsSent });
    } else {
      const result = await handleTenantReactivation({
        tenantId: id,
        actorEmail: req.user?.email,
      });
      return res.json({ success: true, message: result.message, status: "active" });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update tenant status." });
  }
});

// POST /api/super/tenants/:id/suspend
superRouter.post("/tenants/:id/suspend", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};
    const result = await handleTenantSuspension({
      tenantId: id,
      reason,
      actorEmail: req.user?.email,
    });
    return res.json({ success: true, message: result.message, status: "suspended", emailsSent: result.emailsSent });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to suspend tenant." });
  }
});

// POST /api/super/tenants/:id/reactivate
superRouter.post("/tenants/:id/reactivate", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const result = await handleTenantReactivation({
      tenantId: id,
      actorEmail: req.user?.email,
    });
    return res.json({ success: true, message: result.message, status: "active" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to reactivate tenant." });
  }
});

// POST /api/super/email-templates/test (Send preview test email)
const testEmailTemplateSchema = z.object({
  templateId: z.string().trim().max(120).optional(),
  toEmail: z.string().trim().email("Valid recipient email is required.").max(254).optional(),
  subject: z.string().trim().max(300).optional(),
  htmlBody: z.string().max(250_000).optional(),
});

superRouter.post("/email-templates/test", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = testEmailTemplateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid test email request payload." });
    }
    const { templateId, toEmail, subject, htmlBody } = parsed.data;
    const recipient = toEmail || req.user?.email;
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return res.status(400).json({ error: "Valid recipient email is required." });
    }

    const testVars = {
      company_name: "Acme Global Solutions",
      tenant_name: "Acme Global Solutions",
      tenant_id: "ten_test_demo",
      plan_name: "Enterprise Tier",
      expiry_date: "Oct 18, 2026",
      days_remaining: "15",
      suspension_date: "Oct 3, 2026, 02:00 UTC",
      suspension_reason: "Test email dispatch from Super Admin Console",
      support_email: `support@${getBaseDomain()}`,
      renewal_url: `${getRootUrl()}/subscription`,
      admin_name: req.user?.email?.split("@")[0] || "Administrator",
    };

    let result;
    if (templateId === "calendar-event-notification" || templateId?.includes("calendar")) {
      result = await sendCalendarNotificationEmail({
        toEmail: recipient,
        recipientName: req.user?.email?.split("@")[0] || "Administrator",
        eventTitle: "Q4 Product Strategy & Planning",
        eventDate: "October 24, 2026",
        eventStartTime: "10:00 AM",
        eventEndTime: "11:30 AM",
        eventLocation: "Conference Room Alpha / Google Meet",
        eventCategory: "Meeting",
        organizerName: "Sarah Jenkins",
        eventDescription: "Review Q4 product roadmap, team deliverables, and release schedules.",
        reminderText: "Starting in 60 minutes",
        scope: "PLATFORM",
      });
    } else if (templateId?.startsWith("todo-task-") || templateId?.includes("todo") || templateId?.includes("task")) {
      result = await sendTodoNotificationEmail({
        templateId: templateId as any,
        toEmail: recipient,
        assigneeName: req.user?.email?.split("@")[0] || "Administrator",
        taskTitle: "Q4 Performance Benchmarking & Team Audit",
        assignerName: "Sarah Jenkins (HR Director)",
        taskDescription: "Review cross-department benchmarking deliverables and team targets.",
        priority: "High",
        dueDate: "2026-10-31",
        startDate: "2026-10-26",
        taskUrl: `${getRootUrl()}/hr/todo`,
      });
    } else {
      result = await sendSubscriptionLifecycleEmail({
        toEmail: recipient,
        templateId: templateId || "subscription-reminder-15d",
        templateFallback: subject && htmlBody ? { subject, htmlBody } : undefined,
        variables: testVars,
      });
    }

    if (!result.success) {
      const isNotConfigured = Boolean(result.error?.toLowerCase().includes("not configured"));
      return res.status(isNotConfigured ? 503 : 500).json({
        success: false,
        error: result.error || "SMTP transport failed to dispatch test email.",
        code: isNotConfigured ? "SMTP_NOT_CONFIGURED" : "SMTP_SEND_FAILED",
      });
    }

    return res.json({
      success: true,
      message: `Test email dispatched to ${recipient}.`,
      messageId: result.messageId || null,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to dispatch test email." });
  }
});

// GET /api/super/stats
superRouter.get("/stats", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const started = Date.now();
    const [totalUsers, tenants, totalEmployees, totalDepartments, activeEmployees, openTickets] = await Promise.all([
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /stats (tenant) totals
      prisma.user.count(), prisma.tenant.findMany({ select: { id: true, createdAt: true } }),
      prisma.employee.count(), prisma.department.count(),
      prisma.employee.count({ where: { status: "active" } }),
      prisma.platformSupportTicket.count({ where: { status: { notIn: ["resolved", "closed"] } } }),
    ]);
    const policyMap = await getWorkspacePoliciesBatch(tenants.map((t) => t.id));
    const policies = tenants.map((t) => policyMap[t.id] || resolveWorkspacePolicy());
    const active = policies.filter((p) => p.status === "active" && (!p.expiresAt || new Date(p.expiresAt) > new Date()));
    const mrr = active.reduce((total, p) => total + p.monthlyRevenue, 0);
    const distribution = new Map<string, number>();
    policies.forEach((p) => distribution.set(p.planName, (distribution.get(p.planName) || 0) + 1));
    const now = new Date();
    const growth = Array.from({ length: 6 }, (_, i) => {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
      const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
      return { month: start.toISOString().slice(0, 7), workspaces: tenants.filter((t) => t.createdAt >= start && t.createdAt < end).length };
    });
    return res.json({
      totalUsers, totalTenants: tenants.length, totalEmployees, activeEmployees, totalDepartments,
      mrr, arr: mrr * 12, arpu: active.length ? mrr / active.length : 0,
      activeTenants: active.length, suspendedTenants: policies.filter((p) => p.status === "suspended").length,
      unassignedTenants: policies.filter((p) => !p.planId).length,
      openTickets, growth, planDistribution: Array.from(distribution, ([name, count]) => ({ name, count })),
      queryDurationMs: Date.now() - started, measuredAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// Helper function to calculate real company statistics from Supabase PostgreSQL
// Authoritative status rule:
//   inactive = TenantSubscription.status === "suspended" OR status === "expired" OR expiresAt is in the past
//   active   = everything else (no subscription row, status "active", status "trialing", valid future expiry)
async function getCompanyMetricsData() {
  const [totalTenants, tenants, subscriptions, totalWarehouses, totalBranches] = await Promise.all([
    prisma.tenant.count(),
    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN getCompanyMetricsData (tenant) totals
    prisma.tenant.findMany({
      select: {
        id: true,
        createdAt: true,
        _count: {
          select: {
            branches: true,
            warehouses: true,
            establishments: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    // Fetch all TenantSubscription rows in one query for consistency
    // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN getCompanyMetricsData (tenantSubscription) totals
    prisma.tenantSubscription.findMany({
      select: { tenantId: true, status: true, expiresAt: true },
    }),
    prisma.warehouse.count(),
    prisma.branch.count({ where: { status: "active" } }),
  ]);

  const subMap = new Map(subscriptions.map((s: any) => [s.tenantId, s]));
  const now = new Date();

  // Determine effective status per tenant using the authoritative rule
  const isTenantInactive = (tenantId: string): boolean => {
    const sub = subMap.get(tenantId) as any;
    if (!sub) return false; // no subscription = default active
    if (sub.status === "suspended" || sub.status === "expired") return true;
    if (sub.expiresAt && new Date(sub.expiresAt) < now) return true;
    return false;
  };

  const activeTenants = tenants.filter((t) => !isTenantInactive(t.id)).length;
  const inactiveTenants = Math.max(0, totalTenants - activeTenants);

  // Real count of companies with configured location data
  const companiesWithLocation = tenants.filter(
    (t) => (t._count?.branches || 0) > 0 || (t._count?.warehouses || 0) > 0 || (t._count?.establishments || 0) > 0
  ).length;

  // Real 7-point trend data for sparklines
  const sparklineDays = 7;
  const totalTrend: number[] = [];
  const activeTrend: number[] = [];
  const inactiveTrend: number[] = [];
  const locationTrend: number[] = [];

  for (let i = sparklineDays - 1; i >= 0; i--) {
    const cutoff = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const tenantsUpToCutoff = tenants.filter((t) => new Date(t.createdAt) <= cutoff);
    const countAtCutoff = tenantsUpToCutoff.length;
    totalTrend.push(countAtCutoff);

    const activeAtCutoff = tenantsUpToCutoff.filter((t) => !isTenantInactive(t.id)).length;
    activeTrend.push(activeAtCutoff);
    inactiveTrend.push(Math.max(0, countAtCutoff - activeAtCutoff));

    const locAtCutoff = tenantsUpToCutoff.filter(
      (t) => (t._count?.branches || 0) > 0 || (t._count?.warehouses || 0) > 0 || (t._count?.establishments || 0) > 0
    ).length;
    locationTrend.push(locAtCutoff);
  }

  return {
    total: totalTenants,
    active: activeTenants,
    inactive: inactiveTenants,
    locations: companiesWithLocation,
    totalPhysicalLocations: totalWarehouses + totalBranches,
    sparklines: {
      total: totalTrend,
      active: activeTrend,
      inactive: inactiveTrend,
      locations: locationTrend,
    },
  };
}

// GET /api/super/tenants/stats
superRouter.get("/tenants/stats", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const stats = await getCompanyMetricsData();
    return res.json(stats);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve company statistics" });
  }
});

// GET /api/super/tenants
superRouter.get("/tenants", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { search, plan, status, page, limit, paginated, dateFrom, dateTo, dateRange } = req.query as {
      search?: string;
      plan?: string;
      status?: string;
      page?: string;
      limit?: string;
      paginated?: string;
      dateFrom?: string;
      dateTo?: string;
      dateRange?: string;
    };

    const isPaginatedRequest = Boolean(
      page || limit || paginated === "true" || search !== undefined || plan !== undefined || status !== undefined || dateFrom || dateTo || dateRange
    );

    const pageNum = Math.max(1, parseInt(page || "1", 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit || "10", 10) || 10));

    // Construct Prisma WHERE conditions
    const andConditions: any[] = [];

    if (search && search.trim()) {
      const q = search.trim();
      andConditions.push({
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { slug: { contains: q, mode: "insensitive" } },
          { tenantDomains: { some: { domain: { contains: q, mode: "insensitive" } } } },
          { profiles: { some: { OR: [{ email: { contains: q, mode: "insensitive" } }, { user: { email: { contains: q, mode: "insensitive" } } }] } } },
        ],
      });
    }

    if (plan && plan !== "All Plans" && plan !== "all") {
      const planLower = plan.toLowerCase();
      if (planLower === "unassigned") {
        andConditions.push({
          OR: [
            { subscription: { is: null } },
            { subscription: { planId: null } },
          ],
        });
      } else {
        andConditions.push({
          subscription: {
            plan: {
              OR: [
                { id: { equals: plan, mode: "insensitive" } },
                { name: { contains: plan, mode: "insensitive" } },
              ],
            },
          },
        });
      }
    }

    if (status && status !== "All Status" && status !== "all") {
      const statusLower = status.toLowerCase();
      const now = new Date();
      if (statusLower === "active") {
        // Active = no subscription row OR subscription exists and is NOT suspended/expired and not expired by date
        andConditions.push({
          OR: [
            // Tenants with no TenantSubscription record (default active)
            { subscription: { is: null } },
            // Tenants with a subscription that is not suspended, not expired, and not past expiresAt
            {
              subscription: {
                AND: [
                  { status: { not: "suspended" } },
                  { status: { not: "expired" } },
                  {
                    OR: [
                      { expiresAt: null },
                      { expiresAt: { gt: now } },
                    ],
                  },
                ],
              },
            },
          ],
        });
      } else if (statusLower === "inactive") {
        // Inactive matches the KPI card / metric: any tenant whose subscription is suspended, expired, or past expiresAt
        andConditions.push({
          OR: [
            { subscription: { status: "suspended" } },
            { subscription: { status: "expired" } },
            { subscription: { expiresAt: { lt: now } } },
          ],
        });
      } else if (statusLower === "suspended") {
        // Suspended = manually suspended
        andConditions.push({
          subscription: {
            status: "suspended",
          },
        });
      } else if (statusLower === "expired") {
        // Expired = subscription status is expired OR expiresAt is in the past
        andConditions.push({
          OR: [
            { subscription: { status: "expired" } },
            { subscription: { expiresAt: { lt: now } } },
          ],
        });
      }
    }

    // Date range filtering
    if (dateFrom || dateTo) {
      const createdAtCond: any = {};
      if (dateFrom) createdAtCond.gte = new Date(dateFrom);
      if (dateTo) {
        const toD = new Date(dateTo);
        toD.setHours(23, 59, 59, 999);
        createdAtCond.lte = toD;
      }
      andConditions.push({ createdAt: createdAtCond });
    } else if (dateRange && dateRange !== "all") {
      const now = new Date();
      if (dateRange === "today") {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        andConditions.push({ createdAt: { gte: start } });
      } else if (dateRange === "week") {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        andConditions.push({ createdAt: { gte: weekAgo } });
      } else if (dateRange === "month") {
        const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        andConditions.push({ createdAt: { gte: monthAgo } });
      } else if (dateRange === "year") {
        const yearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
        andConditions.push({ createdAt: { gte: yearAgo } });
      }
    }

    const where: any = andConditions.length > 0 ? { AND: andConditions } : {};

    const totalFiltered = await prisma.tenant.count({ where });

    const tenants = await prisma.tenant.findMany({
      where,
      include: {
        subscription: {
          include: {
            plan: true,
          },
        },
        tenantDomains: {
          where: { status: "approved" },
          orderBy: { isPrimary: "desc" },
        },
        profiles: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                roles: true,
              },
            },
          },
          take: 5,
        },
        warehouses: {
          select: {
            email: true,
          },
          take: 1,
        },
        _count: {
          select: {
            employees: true,
            departments: true,
            profiles: true,
            branches: true,
            warehouses: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      ...(isPaginatedRequest ? { skip: (pageNum - 1) * limitNum, take: limitNum } : { take: resolveSafeTake(req, 200, 500) }),
    });

    const policyMap = await getWorkspacePoliciesBatch(tenants.map((t) => t.id));
    const tenantIds = tenants.map((t) => t.id);
    const onboardingSettingsRows =
      tenantIds.length > 0
        // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped setting set required for GET /tenants integrity
        ? await prisma.setting
            .findMany({
              where: {
                scope: "TENANT",
                scopeId: { in: tenantIds },
                group: ONBOARDING_SETTING_GROUP,
                key: ONBOARDING_STATE_KEY,
              },
              select: { scopeId: true, valueJson: true },
            })
            .catch(() => [])
        : [];
    const onboardingStateMap = new Map<string, any>();
    for (const row of onboardingSettingsRows) {
      if (row.scopeId && row.valueJson) {
        onboardingStateMap.set(row.scopeId, row.valueJson);
      }
    }

    const formattedTenants = tenants.map((tenant) => {
      const policy = policyMap[tenant.id] || resolveWorkspacePolicy(tenant.subscription || {}, tenant.subscription?.plan ? [tenant.subscription.plan] : []);
      const primaryDomain = tenant.tenantDomains?.[0]?.domain;
      const accountUrl = primaryDomain || `${tenant.slug}.${getBaseDomain()}`;
      const planName = tenant.subscription?.plan?.name || policy.planName || "Unassigned";

      // Derive authoritative company email
      const companyEmail =
        tenant.profiles?.find((p: any) => p.email)?.email ||
        tenant.profiles?.[0]?.user?.email ||
        tenant.warehouses?.[0]?.email ||
        `${tenant.slug}@${getBaseDomain()}`;

      // Authoritative subscription expiry date
      const rawExpiresAt =
        tenant.subscription?.expiresAt ||
        policy?.expiresAt ||
        tenant.subscription?.trialEndsAt ||
        null;
      const formattedExpiresAt = rawExpiresAt
        ? (rawExpiresAt instanceof Date ? rawExpiresAt.toISOString() : new Date(rawExpiresAt).toISOString())
        : null;

      // Authoritative company status for display:
      // suspended → "suspended", expired or past expiresAt → "expired", everything else → "active"
      const rawSubStatus = tenant.subscription?.status;
      const rawExpiresAtDate = tenant.subscription?.expiresAt || null;
      const isSubExpired = Boolean(
        rawSubStatus === "expired" ||
        (rawExpiresAtDate && new Date(rawExpiresAtDate) < new Date())
      );
      const displayStatus: string =
        rawSubStatus === "suspended"
          ? "suspended"
          : isSubExpired
            ? "expired"
            : "active";

      const rawOb = onboardingStateMap.get(tenant.id);
      const onboardingStatus =
        rawOb?.status || (tenant.isOnboarded ? "COMPLETED" : "INVITED");
      const onboardingSummary = {
        status: onboardingStatus,
        isOnboarded: Boolean(tenant.isOnboarded) || onboardingStatus === "COMPLETED",
        invitedEmail: rawOb?.invitation?.invitedEmail || companyEmail,
        sentCount: Number(rawOb?.invitation?.sentCount || 0),
        lastSentAt: rawOb?.invitation?.lastSentAt || null,
        expiresAt: rawOb?.invitation?.expiresAt || null,
        emailDelivery: rawOb?.invitation?.delivery?.email || null,
        whatsappDelivery: rawOb?.invitation?.delivery?.whatsapp || null,
        tourStatus: rawOb?.tour?.status || (tenant.isOnboarded ? "completed" : "not_started"),
      };

      return {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        email: companyEmail,
        logo_url: tenant.logoUrl || null,
        created_at: tenant.createdAt ? tenant.createdAt.toISOString() : new Date().toISOString(),
        expires_at: formattedExpiresAt,
        employee_count: tenant._count?.employees || 0,
        user_count: tenant._count?.profiles || 0,
        account_url: accountUrl,
        plan_name: planName,
        status: displayStatus,
        subscription_status: rawSubStatus || null,
        timezone: tenant.timezone || "Asia/Kolkata",
        is_onboarded: onboardingSummary.isOnboarded,
        onboarding_summary: onboardingSummary,
        policy,
      };
    });

    if (isPaginatedRequest) {
      const stats = await getCompanyMetricsData();
      return res.json({
        data: formattedTenants,
        tenants: formattedTenants,
        pagination: {
          total: totalFiltered,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(totalFiltered / limitNum) || 1,
        },
        stats,
      });
    }

    // Default unpaginated response for callers expecting a flat array
    return res.json(formattedTenants);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// GET /api/super/tenants/:id (Company Full Details)
superRouter.get("/tenants/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        subscription: {
          include: {
            plan: true,
          },
        },
        tenantDomains: true,
        profiles: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                roles: true,
              },
            },
          },
        },
        warehouses: true,
        branches: true,
        _count: {
          select: {
            employees: true,
            departments: true,
            profiles: true,
            warehouses: true,
            branches: true,
          },
        },
      },
    });

    if (!tenant) {
      return res.status(404).json({ error: "Company not found" });
    }

    const policy = await getWorkspacePolicy(tenant.id);
    const primaryDomain = tenant.tenantDomains?.find((d) => d.isPrimary && d.status === "approved")?.domain;
    const companyEmail =
      tenant.profiles?.find((p) => p.email)?.email ||
      tenant.profiles?.[0]?.user?.email ||
      tenant.warehouses?.[0]?.email ||
      `${tenant.slug}@${getBaseDomain()}`;

    const rawExpiresAt =
      tenant.subscription?.expiresAt ||
      policy?.expiresAt ||
      tenant.subscription?.trialEndsAt ||
      null;
    const formattedExpiresAt = rawExpiresAt
      ? (rawExpiresAt instanceof Date ? rawExpiresAt.toISOString() : new Date(rawExpiresAt).toISOString())
      : null;

    return res.json({
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      email: companyEmail,
      logo_url: tenant.logoUrl || null,
      timezone: tenant.timezone,
      created_at: tenant.createdAt.toISOString(),
      expires_at: formattedExpiresAt,
      account_url: primaryDomain || `${tenant.slug}.${getBaseDomain()}`,
      custom_domain: primaryDomain || null,
      plan_name: tenant.subscription?.plan?.name || policy.planName || "Unassigned",
      status: tenant.subscription?.status || policy.status || "active",
      employee_count: tenant._count?.employees || 0,
      user_count: tenant._count?.profiles || 0,
      department_count: tenant._count?.departments || 0,
      location_count: (tenant._count?.branches || 0) + (tenant._count?.warehouses || 0),
      subscription: tenant.subscription,
      policy,
      domains: tenant.tenantDomains,
      warehouses: tenant.warehouses,
      branches: tenant.branches,
      adminUser: tenant.profiles[0]?.user || null,
      profiles: tenant.profiles.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        email: p.email || p.user?.email,
        phone: p.phone,
        userId: p.userId,
        roles: p.user?.roles.map((r: any) => r.role) || [],
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to retrieve company details" });
  }
});

// POST /api/super/tenants
superRouter.post("/tenants", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const {
      name,
      slug,
      logoUrl,
      logo_url,
      planId,
      billingCycle: rawBillingCycle,
      email,
      contactEmail,
      ownerEmail: rawOwnerEmail,
      ownerPassword,
      password,
      ownerName,
      phone: rawPhone,
      whatsappNumber: rawWhatsappNumber,
      dialCode: rawDialCode,
      billingLegalName,
      billingEmail: rawBillingEmail,
      gstin: rawGstin,
      pan: rawPan,
      country: rawCountry,
      state: rawState,
      city: rawCity,
      pincode: rawPincode,
      address: rawAddress,
      currency: rawCurrency,
      timezone: rawTimezone,
      sendWelcomeNotifications = true,
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Company name is required." });
    }

    // Mandatory Mobile / WhatsApp Number validation
    const rawWaInput = String(rawWhatsappNumber || rawPhone || "").trim();
    const dialPrefix = String(rawDialCode || "").replace(/[^\d+]/g, "");
    let formattedWhatsappPhone = "";
    if (rawWaInput.startsWith("+")) {
      formattedWhatsappPhone = `+${rawWaInput.replace(/\D/g, "")}`;
    } else if (dialPrefix && rawWaInput) {
      const cleanDial = dialPrefix.startsWith("+") ? dialPrefix : `+${dialPrefix}`;
      formattedWhatsappPhone = `${cleanDial}${rawWaInput.replace(/\D/g, "")}`;
    } else if (rawWaInput) {
      formattedWhatsappPhone = `+${rawWaInput.replace(/\D/g, "")}`;
    }
    const phoneDigitsOnly = formattedWhatsappPhone.replace(/\D/g, "");
    if (!formattedWhatsappPhone || phoneDigitsOnly.length < 10 || phoneDigitsOnly.length > 15) {
      return res.status(400).json({
        error: "A valid Mobile / WhatsApp number (10 to 15 digits including country code) is required for onboarding notifications.",
      });
    }

    // Strict numeric Pincode validation when provided
    const cleanPincode = String(rawPincode || "").trim();
    if (cleanPincode && !/^\d{4,10}$/.test(cleanPincode)) {
      return res.status(400).json({ error: "Pincode / Postal Code must contain numbers only (4 to 10 digits)." });
    }

    const cleanGstin = String(rawGstin || "").trim().toUpperCase();
    const cleanPan = String(rawPan || "").trim().toUpperCase();
    const cleanCountry = String(rawCountry || "India").trim();
    const cleanState = String(rawState || "").trim();
    const cleanCity = String(rawCity || "").trim();
    const cleanAddress = String(rawAddress || "").trim();
    const cleanLegalName = String(billingLegalName || name).trim();
    const fullFormattedAddress = [cleanAddress, cleanCity, cleanState, cleanPincode, cleanCountry]
      .filter(Boolean)
      .join(", ");

    const rawSlug = slug || name;
    const finalSlug = rawSlug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    if (!finalSlug) {
      return res.status(400).json({ error: "A valid subdomain slug is required." });
    }

    const existing = await prisma.tenant.findUnique({
      where: { slug: finalSlug },
    });
    if (existing) {
      return res.status(409).json({ error: `A company with subdomain '${finalSlug}' already exists.` });
    }

    await ensureHrmPermissionsSeeded();

    let resolvedPlan: any = null;
    if (planId) {
      resolvedPlan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
    } else {
      const def = await resolveDefaultSignupPlan(prisma);
      resolvedPlan = def.plan;
    }

    const billingCycle = String(rawBillingCycle || "monthly").toLowerCase() === "annual" ? "annual" : "monthly";

    // DEFECT-006: Never synthesize un-loginable *@localhost email; ensure valid TLD domain
    const rawBaseDomain = getBaseDomain();
    const safeEmailDomain = rawBaseDomain.includes(".") ? rawBaseDomain : `${finalSlug}.local`;
    const ownerEmail = String(rawOwnerEmail || email || contactEmail || "").trim().toLowerCase() || `admin@${safeEmailDomain}`;
    if (!z.string().email().safeParse(ownerEmail).success) {
      return res.status(400).json({ error: "A valid owner email address is required." });
    }

    // Prevent duplicate administrator accounts / duplicate pending tenant invitations for same email
    const existingOwnerAccount = await prisma.user.findUnique({
      where: { email: ownerEmail },
      select: { id: true, profile: { select: { tenantId: true } } },
    });
    if (existingOwnerAccount) {
      return res.status(409).json({
        error: `An account with email '${ownerEmail}' already exists. Please use a unique administrator email address.`,
        code: "DUPLICATE_OWNER_EMAIL",
      });
    }

    const billingEmail = String(rawBillingEmail || ownerEmail).trim().toLowerCase();
    if (!z.string().email().safeParse(billingEmail).success) {
      return res.status(400).json({ error: "A valid billing email address is required." });
    }

    // DEFECT-004: Support explicit ownerPassword or return generated temporaryPassword once
    const explicitPassword = String(ownerPassword || password || "").trim();
    if (explicitPassword && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/.test(explicitPassword)) {
      return res.status(400).json({
        error: "Owner password must be 8–128 characters with uppercase, lowercase, number, and special character.",
      });
    }
    const generatedPassword = explicitPassword || `Adm#${crypto.randomBytes(12).toString("base64url")}9aA!`;
    const resolvedOwnerName = String(ownerName || "").trim() || `${name.trim()} Administrator`;

    // @bounded-exception: mutation-batch-or-cascade — Internal POST /tenants (permission) requires complete scoped set for transactional/business integrity
    const allDbPerms = await prisma.permission.findMany({ select: { id: true, code: true, module: true } });

    const { createdTenant, createdOwnerUser, createdCompanyProfile, createdInvoice } = await prisma.$transaction(async (tx: any) => {
      const createdTenant = await tx.tenant.create({
        data: {
          name: name.trim(),
          slug: finalSlug,
          logoUrl: logoUrl?.trim() || logo_url?.trim() || null,
          phone: formattedWhatsappPhone,
          address: fullFormattedAddress || null,
          currency: String(rawCurrency || (cleanCountry === "India" ? "INR" : "USD")).trim().toUpperCase().slice(0, 10),
          timezone: String(rawTimezone || "Asia/Kolkata").trim(),
        },
      });

      // Persist structured Billing & Invoice Company Profile
      const createdCompanyProfile = await tx.companyProfile.create({
        data: {
          tenantId: createdTenant.id,
          legalName: cleanLegalName,
          tradeName: name.trim(),
          phone: formattedWhatsappPhone,
          email: billingEmail,
          pan: cleanPan || null,
          registeredAddress: cleanAddress || null,
          registeredCity: cleanCity || null,
          registeredState: cleanState || null,
          registeredPostalCode: cleanPincode || null,
          registeredCountry: cleanCountry || "India",
          billingAddress: cleanAddress || null,
          billingCity: cleanCity || null,
          billingState: cleanState || null,
          billingPostalCode: cleanPincode || null,
          billingCountry: cleanCountry || "India",
          sameAsRegistered: true,
        },
      });

      if (cleanGstin && cleanGstin.length >= 10) {
        await tx.gSTRegistration.create({
          data: {
            companyProfileId: createdCompanyProfile.id,
            tenantId: createdTenant.id,
            gstin: cleanGstin,
            legalName: cleanLegalName,
            tradeName: name.trim(),
            stateCode: /^\d{2}/.test(cleanGstin) ? cleanGstin.slice(0, 2) : "33",
            isPrimary: true,
            status: "ACTIVE",
          },
        });
      }

      const createdSubscription = await tx.tenantSubscription.create({
        data: {
          tenantId: createdTenant.id,
          planId: resolvedPlan ? resolvedPlan.id : null,
          status: "active",
          billingCycle,
          maxEmployees: resolvedPlan ? resolvedPlan.maxEmployees : 50,
          maxUsers: resolvedPlan ? resolvedPlan.maxUsers : 10,
        },
      });

      // Auto-generate initial BillingInvoice when a paid subscription plan is assigned
      let createdInvoice: any = null;
      if (resolvedPlan) {
        const basePrice = Number(
          billingCycle === "annual"
            ? resolvedPlan.priceAnnual ?? Number(resolvedPlan.priceMonthly || 0) * 12
            : resolvedPlan.priceMonthly || 0
        );
        if (basePrice > 0) {
          const isIndia = cleanCountry.toLowerCase() === "india";
          const taxAmount = isIndia ? Number((basePrice * 0.18).toFixed(2)) : 0;
          const totalAmount = Number((basePrice + taxAmount).toFixed(2));
          const now = new Date();
          const periodEnd = new Date(now);
          if (billingCycle === "annual") {
            periodEnd.setFullYear(periodEnd.getFullYear() + 1);
          } else {
            periodEnd.setMonth(periodEnd.getMonth() + 1);
          }
          const invoiceNo = `INV-${now.getFullYear()}-${String(Date.now()).slice(-6)}`;
          createdInvoice = await tx.billingInvoice.create({
            data: {
              tenantId: createdTenant.id,
              subscriptionId: createdSubscription.id,
              invoiceNo,
              subtotalAmount: basePrice,
              taxAmount,
              amount: totalAmount,
              currency: createdTenant.currency || "INR",
              status: "pending",
              planId: resolvedPlan.id,
              billingCycle,
              paymentMethod: "invoice",
              periodStart: now,
              periodEnd,
            },
          });
        }
      }

      // DEFECT-013 & DEFECT-014: Seed tenant-scoped WorkspaceRoles (Workspace Admin, HR Manager, Employee) & RolePermissions
      const adminRole = await tx.workspaceRole.create({
        data: {
          tenantId: createdTenant.id,
          name: "Workspace Admin",
          description: "Full administrative access to workspace settings, users, roles, and HRMS modules",
          isSystem: true,
          isActive: true,
        },
      });
      if (allDbPerms.length > 0) {
        await tx.rolePermission.createMany({
          data: allDbPerms.map((p: any) => ({ roleId: adminRole.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }

      const hrRole = await tx.workspaceRole.create({
        data: {
          tenantId: createdTenant.id,
          name: "HR Manager",
          description: "Full access to Human Resources, Employees, Attendance, Leaves and Payroll",
          isSystem: true,
          isActive: true,
        },
      });
      const hrPermIds = allDbPerms.filter((p: any) => p.module === "hrm" || p.code === "analytics.dashboard.view" || p.code === "analytics.reports.view");
      if (hrPermIds.length > 0) {
        await tx.rolePermission.createMany({
          data: hrPermIds.map((p: any) => ({ roleId: hrRole.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }

      const empRole = await tx.workspaceRole.create({
        data: {
          tenantId: createdTenant.id,
          name: "Employee",
          description: "Standard employee self-service access",
          isSystem: true,
          isActive: true,
        },
      });
      const empPermCodes = new Set(["hrm.dashboard.view", "hrm.attendance.view", "hrm.attendance.create", "hrm.leave.view", "hrm.leave.create"]);
      const empPermIds = allDbPerms.filter((p: any) => empPermCodes.has(p.code));
      if (empPermIds.length > 0) {
        await tx.rolePermission.createMany({
          data: empPermIds.map((p: any) => ({ roleId: empRole.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }

      // Create initial workspace owner account & assign Workspace Admin RBAC role
      const existingUser = await tx.user.findUnique({ where: { email: ownerEmail } });
      let createdOwnerUser: any = null;
      if (!existingUser) {
        const passwordHash = await hashPasswordQueued(generatedPassword);
        const ownerUser = await tx.user.create({
          data: {
            email: ownerEmail,
            passwordHash,
          },
        });
        await tx.profile.create({
          data: {
            userId: ownerUser.id,
            email: ownerEmail,
            fullName: resolvedOwnerName,
            phone: formattedWhatsappPhone,
            tenantId: createdTenant.id,
          },
        });
        await tx.userRole.create({
          data: {
            userId: ownerUser.id,
            tenantId: createdTenant.id,
            role: "hr_admin",
          },
        });
        await tx.userRoleAssignment.create({
          data: {
            userId: ownerUser.id,
            tenantId: createdTenant.id,
            roleId: adminRole.id,
          },
        });
        createdOwnerUser = ownerUser;
      }

      return { createdTenant, createdOwnerUser, createdCompanyProfile, createdInvoice };
    });

    await syncTenantEntitlementsAndRoles(createdTenant.id, {
      planId: resolvedPlan?.id || null,
      syncRoles: true,
    });

    // Automatically assign & provision dedicated Cloudflare R2 bucket for this new organization
    const r2Assignment = await R2TenantStorageService.autoProvisionOnTenantCreate(
      createdTenant.id,
      req.user?.userId || "super_admin"
    );

    const workspaceUrl = getWorkspaceUrl(finalSlug);
    const loginUrl = `${workspaceUrl.replace(/\/+$/, "")}/login`;
    const planDisplayName = resolvedPlan?.name || "Starter Workspace";
    const reqOriginHeader = String(req.headers.origin || "").trim();
    const requestOrigin = /^https?:\/\//i.test(reqOriginHeader) ? reqOriginHeader : null;

    // Issue time-limited activation invitation (72h TTL) & dispatch Email + WhatsApp invitations
    let invitationResult: Awaited<ReturnType<typeof issueAndDispatchTenantInvitation>> | null = null;
    if (createdOwnerUser) {
      invitationResult = await issueAndDispatchTenantInvitation({
        tenantId: createdTenant.id,
        tenantName: name.trim(),
        tenantSlug: finalSlug,
        userId: createdOwnerUser.id,
        adminEmail: ownerEmail,
        adminName: resolvedOwnerName,
        adminPhone: formattedWhatsappPhone,
        planName: planDisplayName,
        sendNotifications: sendWelcomeNotifications !== false,
        actorId: req.user?.userId || "super_admin",
        requestOrigin,
      });
    }

    const welcomeEmailResult: any = invitationResult?.delivery?.email
      ? { attempted: invitationResult.delivery.email.attempted, success: invitationResult.delivery.email.ok, error: invitationResult.delivery.email.error }
      : { attempted: false };
    const welcomeWhatsAppResult: any = invitationResult?.delivery?.whatsapp
      ? {
          attempted: invitationResult.delivery.whatsapp.attempted,
          ok: invitationResult.delivery.whatsapp.ok,
          templateName: invitationResult.delivery.whatsapp.templateName,
          reason: invitationResult.delivery.whatsapp.error,
        }
      : { attempted: false };
    let invoiceWhatsAppResult: any = { attempted: false };

    if (sendWelcomeNotifications !== false && createdInvoice) {
      let invoicePdfBuffer: Buffer | null = null;
      try {
        const canonical = await getAuthoritativeCanonicalInvoice(createdInvoice.id);
        if (canonical) {
          invoicePdfBuffer = await generateInvoicePdf(canonical);
        }
      } catch (pdfErr: any) {
        console.warn("Could not generate initial invoice PDF for WhatsApp attachment:", pdfErr?.message);
      }

      const invNo = createdInvoice.invoiceNo || createdInvoice.id;
      invoiceWhatsAppResult = await WhatsAppTemplateService.dispatchEventTemplate({
        eventKey: "billing.invoice_generated",
        toPhone: formattedWhatsappPhone,
        variables: {
          admin_name: resolvedOwnerName,
          company_name: name.trim(),
          plan_name: planDisplayName,
          invoice_number: invNo,
          billing_cycle: billingCycle === "annual" ? "Annual" : "Monthly",
          total_amount: `${createdInvoice.currency || "INR"} ${Number(createdInvoice.amount).toLocaleString("en-IN")}`,
          renewal_url: `${workspaceUrl.replace(/\/+$/, "")}/tenant/subscription`,
        },
        documentBuffer: invoicePdfBuffer,
        documentFilename: `Invoice-${invNo}.pdf`,
      });
    }

    return res.status(201).json({
      ...createdTenant,
      companyProfile: createdCompanyProfile,
      initialInvoice: createdInvoice || undefined,
      r2Storage: r2Assignment || undefined,
      activationUrl: invitationResult?.activationUrl,
      invitationExpiresAt: invitationResult?.expiresAt,
      onboardingStatus: invitationResult?.state?.status || "INVITED",
      ownerCredentials: createdOwnerUser
        ? {
            loginUrl,
            activationUrl: invitationResult?.activationUrl,
            invitationExpiresAt: invitationResult?.expiresAt,
            invitationRequired: true,
            email: ownerEmail,
            temporaryPassword: explicitPassword ? undefined : generatedPassword,
            passwordAutoGenerated: !explicitPassword,
          }
        : undefined,
      notifications: {
        welcomeEmail: welcomeEmailResult,
        welcomeWhatsApp: welcomeWhatsAppResult,
        invoiceWhatsApp: invoiceWhatsAppResult,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create company" });
  }
});

// GET /api/super/tenants/:id/onboarding-status — Live onboarding & invitation delivery status for Super Admin
superRouter.get("/tenants/:id/onboarding-status", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      select: { id: true, name: true, slug: true, isOnboarded: true, createdAt: true, phone: true },
    });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant not found" });
    }

    const state = await getTenantOnboardingState(tenant.id, {
      tenantIsOnboarded: tenant.isOnboarded,
      tenantCreatedAt: tenant.createdAt,
      tenantName: tenant.name,
    });

    const lastSentMs = state.invitation?.lastSentAt ? new Date(state.invitation.lastSentAt).getTime() : 0;
    const remainingCooldownSec = Math.max(
      0,
      Math.ceil((INVITATION_RESEND_COOLDOWN_MS - (Date.now() - lastSentMs)) / 1000)
    );

    return res.json({
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      isOnboarded: Boolean(tenant.isOnboarded) || state.status === "COMPLETED",
      status: state.status,
      requiredRoute: resolveRouteForOnboardingStatus(state.status),
      steps: state.steps,
      tour: state.tour,
      invitation: {
        invitedEmail: state.invitation?.invitedEmail || null,
        invitedName: state.invitation?.invitedName || null,
        invitedPhone: state.invitation?.invitedPhone || tenant.phone || null,
        expiresAt: state.invitation?.expiresAt || null,
        usedAt: state.invitation?.usedAt || null,
        sentCount: Number(state.invitation?.sentCount || 0),
        lastSentAt: state.invitation?.lastSentAt || null,
        delivery: state.invitation?.delivery || null,
        canResend:
          state.status === "INVITED" ||
          state.status === "ACTIVATED",
        resendCooldownSeconds: remainingCooldownSec,
      },
      initialization: state.initialization,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load tenant onboarding status" });
  }
});

// POST /api/super/tenants/:id/resend-invitation — Revokes old token, generates fresh 72h link & resends Email + WhatsApp
superRouter.post("/tenants/:id/resend-invitation", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        subscription: { include: { plan: { select: { name: true } } } },
        profiles: {
          include: { user: { select: { id: true, email: true } } },
          orderBy: { createdAt: "asc" },
          take: 5,
        },
      },
    });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant not found" });
    }

    const currentState = await getTenantOnboardingState(tenant.id, {
      tenantIsOnboarded: tenant.isOnboarded,
      tenantCreatedAt: tenant.createdAt,
      tenantName: tenant.name,
    });

    if (tenant.isOnboarded || currentState.status === "COMPLETED") {
      return res.status(409).json({
        error: "This organization has already completed onboarding and is active.",
        code: "ALREADY_ONBOARDED",
      });
    }
    if (
      currentState.status !== "INVITED" &&
      currentState.status !== "ACTIVATED"
    ) {
      return res.status(409).json({
        error: "Administrator has already activated their account and set a password. They can sign in directly to continue onboarding.",
        code: "ALREADY_ACTIVATED",
      });
    }

    const lastSentMs = currentState.invitation?.lastSentAt
      ? new Date(currentState.invitation.lastSentAt).getTime()
      : 0;
    const elapsed = Date.now() - lastSentMs;
    if (lastSentMs > 0 && elapsed < INVITATION_RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((INVITATION_RESEND_COOLDOWN_MS - elapsed) / 1000);
      return res.status(429).json({
        error: `Please wait ${waitSeconds} seconds before resending another invitation.`,
        waitSeconds,
      });
    }

    const ownerProfile =
      tenant.profiles.find((p) => p.userId === currentState.invitation?.userId) ||
      tenant.profiles[0];
    if (!ownerProfile?.user) {
      return res.status(400).json({ error: "No administrator account found for this tenant." });
    }

    const reqOriginHeader = String(req.headers.origin || "").trim();
    const requestOrigin = /^https?:\/\//i.test(reqOriginHeader) ? reqOriginHeader : null;

    const resent = await issueAndDispatchTenantInvitation({
      tenantId: tenant.id,
      tenantName: tenant.name,
      tenantSlug: tenant.slug,
      userId: ownerProfile.user.id,
      adminEmail: ownerProfile.user.email,
      adminName: currentState.invitation?.invitedName || ownerProfile.fullName || `${tenant.name} Administrator`,
      adminPhone: currentState.invitation?.invitedPhone || ownerProfile.phone || tenant.phone || null,
      planName: tenant.subscription?.plan?.name || "Enterprise Plan",
      sendNotifications: true,
      actorId: req.user?.userId || "super_admin",
      requestOrigin,
    });

    return res.json({
      success: true,
      message: `Activation invitation resent to ${ownerProfile.user.email}.`,
      activationUrl: resent.activationUrl,
      expiresAt: resent.expiresAt,
      sentCount: resent.state.invitation.sentCount,
      delivery: resent.delivery,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to resend tenant invitation" });
  }
});

// PUT /api/super/tenants/:id
superRouter.put("/tenants/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { name, slug, logoUrl, logo_url, email, timezone } = req.body;

    const existing = await prisma.tenant.findUnique({
      where: { id },
      include: {
        profiles: {
          include: { user: true },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({ error: "Company not found" });
    }

    if (email !== undefined && String(email).trim() && !z.string().email().safeParse(String(email).trim().toLowerCase()).success) { return res.status(400).json({ error: "Invalid administrator email address.", code: "INVALID_EMAIL" }); }
    if (timezone !== undefined && String(timezone).trim()) { try { Intl.DateTimeFormat(undefined, { timeZone: String(timezone).trim() }); } catch { return res.status(400).json({ error: "Invalid IANA timezone identifier.", code: "INVALID_TIMEZONE" }); } }

    let finalSlug = undefined;
    if (slug && slug.trim() !== existing.slug) {
      finalSlug = slug.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      const duplicate = await prisma.tenant.findFirst({
        where: { slug: finalSlug, id: { not: id } },
      });
      if (duplicate) {
        return res.status(409).json({ error: `Subdomain '${finalSlug}' is already in use by another company.` });
      }
    }

    const resolvedLogo =
      logoUrl !== undefined ? (logoUrl?.trim() || null) : (logo_url !== undefined ? (logo_url?.trim() || null) : undefined);

    await prisma.$transaction(async (tx: any) => {
      await tx.tenant.update({
        where: { id },
        data: {
          ...(name && { name: name.trim() }),
          ...(finalSlug && { slug: finalSlug }),
          ...(resolvedLogo !== undefined && { logoUrl: resolvedLogo }),
          ...(timezone && { timezone: timezone.trim() }),
        },
      });

      // If email provided, synchronize with primary admin profile and user
      if (email && email.trim()) {
        const cleanEmail = email.trim().toLowerCase();
        const adminProfile = existing.profiles.find((p) => p.user) || existing.profiles[0];
        if (adminProfile) {
          await tx.profile.update({
            where: { id: adminProfile.id },
            data: { email: cleanEmail },
          });
          if (adminProfile.userId) {
            // Check if user email is not already taken by another user
            const collision = await tx.user.findFirst({
              where: { email: cleanEmail, id: { not: adminProfile.userId } },
            });
            if (!collision) {
              await tx.user.update({
                where: { id: adminProfile.userId },
                data: { email: cleanEmail },
              });
            }
          }
        }
      }
    });

    const updated = await prisma.tenant.findUnique({
      where: { id },
      include: {
        profiles: true,
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update company" });
  }
});

// POST /api/super/tenants/:id/reset-password
const resetTenantPasswordSchema = z.object({
  userId: z.string().optional(),
  password: z.string().regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE).optional(),
  password_confirmation: z.string().optional(),
});

superRouter.post("/tenants/:id/reset-password", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        profiles: {
          include: {
            user: {
              include: { roles: true },
            },
          },
        },
      },
    });

    if (!tenant) {
      return res.status(404).json({ error: "Company not found" });
    }

    const body = resetTenantPasswordSchema.parse(req.body);
    if (body.password && body.password_confirmation && body.password !== body.password_confirmation) {
      return res.status(400).json({ error: "Password confirmation does not match." });
    }

    // Identify target account: specific userId or primary admin user for this workspace
    let targetUser: any = null;
    if (body.userId) {
      // Strict tenant ownership: the target user must belong to THIS workspace
      targetUser = await prisma.user.findFirst({
        where: {
          id: body.userId,
          OR: [{ profile: { tenantId: id } }, { roles: { some: { tenantId: id } } }],
        },
      });
      if (!targetUser) {
        return res.status(404).json({ error: "User not found in this company workspace.", code: "USER_NOT_IN_TENANT" });
      }
    } else {
      const adminProfile = tenant.profiles.find((p) =>
        p.user?.roles.some((r: any) => r.role === "hr_admin" || r.role === "admin")
      ) || tenant.profiles[0];

      if (adminProfile?.user) {
        targetUser = adminProfile.user;
      }
    }

    const newPassword = body.password || generateStrongTemporaryPassword();
    const passwordHash = await hashPasswordQueued(newPassword);

    if (targetUser) {
      await prisma.user.update({
        where: { id: targetUser.id },
        data: { passwordHash },
      });
      // P1-SESS-002: Immediately revoke all active sessions & invalidate auth caches on admin password reset
      await revokeAllSessions(targetUser.id).catch(() => {});
      invalidateAuthCache(targetUser.id, id);
    } else {
      // If tenant has no user yet, create the owner user with valid email TLD & Workspace Admin role
      const rawDomain = getBaseDomain();
      const safeDomain = rawDomain.includes(".") ? rawDomain : `${tenant.slug}.local`;
      const ownerEmail = `admin@${safeDomain}`;
      targetUser = await prisma.$transaction(async (tx: any) => {
        const createdUser = await tx.user.create({
          data: {
            email: ownerEmail,
            passwordHash,
          },
        });
        await tx.profile.create({
          data: {
            userId: createdUser.id,
            email: ownerEmail,
            fullName: `${tenant.name} Administrator`,
            tenantId: tenant.id,
          },
        });
        await tx.userRole.create({
          data: {
            userId: createdUser.id,
            tenantId: tenant.id,
            role: "hr_admin",
          },
        });
        const wsAdminRole = await tx.workspaceRole.findFirst({
          where: { tenantId: tenant.id, name: "Workspace Admin" },
        });
        if (wsAdminRole) {
          await tx.userRoleAssignment.upsert({
            where: { userId_tenantId: { userId: createdUser.id, tenantId: tenant.id } },
            create: { userId: createdUser.id, tenantId: tenant.id, roleId: wsAdminRole.id },
            update: { roleId: wsAdminRole.id },
          });
        }
        return createdUser;
      });
    }

    // Disconnect active sockets for the tenant for security
    getIO()?.in(`tenant:${id}`).disconnectSockets(true);

    return res.json({
      success: true,
      message: `Password reset successfully for ${targetUser.email}.`,
      accountEmail: targetUser.email,
      temporaryPassword: body.password ? undefined : newPassword,
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || "Validation failed" });
    }
    return res.status(500).json({ error: err.message || "Failed to reset password" });
  }
});

// DELETE /api/super/tenants/:id
superRouter.delete("/tenants/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.tenant.findUnique({
      where: { id },
      include: { _count: { select: { employees: true, profiles: true } } },
    });
    if (!existing) {
      return res.status(404).json({ error: "Company not found" });
    }

    // Typed confirmation guard: client must echo the tenant slug (or name) to permanently delete
    const confirmation = String(req.body?.confirm || req.query?.confirm || "").trim().toLowerCase();
    if (!confirmation) { return res.status(400).json({ error: "Confirmation text (company slug or name) is required to permanently delete a tenant.", code: "DELETE_CONFIRMATION_REQUIRED" }); }
    if (confirmation !== String(existing.slug).toLowerCase() && confirmation !== String(existing.name).toLowerCase()) {
      return res.status(400).json({ error: "Confirmation text does not match the company slug.", code: "DELETE_CONFIRMATION_MISMATCH" });
    }

    // Snapshot captured BEFORE deletion so the platform audit trail retains the record
    res.locals.superAudit = {
      action: "TENANT_PERMANENTLY_DELETED",
      entityType: "Tenant",
      entityId: existing.id,
      tenantId: existing.id,
      before: {
        id: existing.id,
        name: existing.name,
        slug: existing.slug,
        employees: (existing as any)._count?.employees ?? null,
        users: (existing as any)._count?.profiles ?? null,
      },
      after: { deleted: true, deletedAt: new Date().toISOString() },
    };

    await prisma.$transaction(async (tx: any) => {
      // DEFECT-015: Collect tenant-exclusive users BEFORE detaching so no orphaned accounts remain
      const [tenantProfiles, tenantRoles] = await Promise.all([
        // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /tenants/:id (profile) requires complete scoped set for transactional/business integrity
        tx.profile.findMany({ where: { tenantId: id }, select: { userId: true } }),
        // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /tenants/:id (userRole) requires complete scoped set for transactional/business integrity
        tx.userRole.findMany({ where: { tenantId: id }, select: { userId: true } }),
      ]);
      const candidateUserIds = Array.from(
        new Set([...tenantProfiles.map((p: any) => p.userId), ...tenantRoles.map((r: any) => r.userId)].filter(Boolean))
      );

      let exclusiveUserIds: string[] = [];
      if (candidateUserIds.length > 0) {
        const [superOrOtherRoles, otherAssignments] = await Promise.all([
          // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /tenants/:id (userRole) requires complete scoped set for transactional/business integrity
          tx.userRole.findMany({
            where: {
              userId: { in: candidateUserIds },
              OR: [{ role: "super_admin" }, { tenantId: { not: id } }],
            },
            select: { userId: true },
          }),
          // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /tenants/:id (userRoleAssignment) requires complete scoped set for transactional/business integrity
          tx.userRoleAssignment.findMany({
            where: { userId: { in: candidateUserIds }, tenantId: { not: id } },
            select: { userId: true },
          }),
        ]);
        const protectedSet = new Set([
          ...superOrOtherRoles.map((r: any) => r.userId),
          ...otherAssignments.map((a: any) => a.userId),
        ]);
        exclusiveUserIds = candidateUserIds.filter((uid) => !protectedSet.has(uid));
      }

      // Disconnect any remaining multi-tenant user profiles referencing this tenant
      await tx.profile.updateMany({
        where: { tenantId: id },
        data: { tenantId: null },
      });
      await tx.userRole.deleteMany({ where: { tenantId: id } });
      await tx.userRoleAssignment.deleteMany({ where: { tenantId: id } });
      // Remove sales/returns/purchases first so Product FK references in line items never block Tenant cascade delete
      if (tx.saleReturn?.deleteMany) {
        await tx.saleReturn.deleteMany({ where: { tenantId: id } });
      }
      if (tx.sale?.deleteMany) {
        await tx.sale.deleteMany({ where: { tenantId: id } });
      }
      if (tx.purchase?.deleteMany) {
        await tx.purchase.deleteMany({ where: { tenantId: id } });
      }
      await tx.cmsPage.deleteMany({ where: { slug: { startsWith: `tenant-${id}-` } } });
      // Delete tenant (cascades to all tenant children: subscription, domains, employees, departments, etc.)
      await tx.tenant.delete({ where: { id } });

      // Cleanly remove tenant-exclusive owner/employee User accounts (cascades Profile, sessions, etc.)
      if (exclusiveUserIds.length > 0) {
        await tx.user.deleteMany({ where: { id: { in: exclusiveUserIds } } });
      }
    });
    invalidateWorkspacePolicyCache(id);

    getIO()?.in(`tenant:${id}`).disconnectSockets(true);
    return res.json({ success: true, message: `Company '${existing.name}' deleted successfully.` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete company" });
  }
});

// GET /api/super/users
superRouter.get("/users", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, role } = req.query as { tenantId?: string; role?: string };
    const where: any = {};
    if (tenantId && tenantId !== "all") {
      where.tenantId = tenantId;
    }
    if (role && role !== "all") {
      where.user = {
        roles: {
          some: {
            role,
          },
        },
      };
    }

    const profiles = await prisma.profile.findMany({
      where,
      include: {
        tenant: true,
        user: {
          include: {
            roles: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const formatted = profiles.map((p: any) => ({
      id: p.id,
      user_id: p.userId,
      full_name: p.fullName,
      email: p.email,
      avatar_url: p.avatarUrl,
      tenant_id: p.tenantId,
      created_at: p.createdAt,
      two_factor_enabled: Boolean(p.user?.twoFactorEnabled),
      tenants: p.tenant ? { name: p.tenant.name, slug: p.tenant.slug } : null,
      roles: p.user?.roles?.map((r: any) => r.role) || ["employee"],
    }));

    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// POST /api/super/users — Create platform or tenant user (DEFECT-008)
superRouter.post("/users", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { firstName, lastName, fullName, email, password, role, tenantId } = req.body || {};
    const cleanEmail = String(email || "").trim().toLowerCase();
    if (!z.string().email().safeParse(cleanEmail).success) {
      return res.status(400).json({ error: "A valid email address is required." });
    }
    const rawPassword = String(password || "").trim();
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/.test(rawPassword)) {
      return res.status(400).json({
        error: "Password must be 8–128 characters with uppercase, lowercase, number, and special character.",
      });
    }

    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(409).json({ error: "An account with this email already exists.", code: "EMAIL_TAKEN" });
    }

    const normalizedRoleInput = String(role || "employee").toLowerCase().trim();
    const isSuperTarget = normalizedRoleInput === "super_admin";
    const resolvedTenantId = isSuperTarget ? null : (tenantId && tenantId !== "none" ? String(tenantId) : null);
    if (!isSuperTarget && resolvedTenantId) {
      const targetTenant = await prisma.tenant.findUnique({ where: { id: resolvedTenantId }, select: { id: true } });
      if (!targetTenant) return res.status(404).json({ error: "Selected company workspace was not found." });
    }

    const legacyRole: "super_admin" | "hr_admin" | "manager" | "employee" = isSuperTarget
      ? "super_admin"
      : ["admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager"].includes(normalizedRoleInput)
      ? "hr_admin"
      : normalizedRoleInput === "manager"
      ? "manager"
      : "employee";

    const displayName =
      String(fullName || "").trim() ||
      `${String(firstName || "").trim()} ${String(lastName || "").trim()}`.trim() ||
      cleanEmail.split("@")[0];
    const passwordHash = await hashPasswordQueued(rawPassword);

    const created = await prisma.$transaction(async (tx: any) => {
      const user = await tx.user.create({
        data: { email: cleanEmail, passwordHash },
      });
      const profile = await tx.profile.create({
        data: {
          userId: user.id,
          email: cleanEmail,
          fullName: displayName,
          tenantId: resolvedTenantId,
        },
      });
      await tx.userRole.create({
        data: { userId: user.id, tenantId: resolvedTenantId, role: legacyRole },
      });

      if (resolvedTenantId) {
        const wsRoleTarget = ["admin", "tenant_admin", "workspace_admin"].includes(normalizedRoleInput)
          ? "Workspace Admin"
          : ["hr_admin", "hr_manager"].includes(normalizedRoleInput)
          ? "HR Manager"
          : "Employee";
        const wsRole = await tx.workspaceRole.findFirst({
          where: { tenantId: resolvedTenantId, name: { equals: wsRoleTarget, mode: "insensitive" }, isActive: true },
        });
        if (wsRole) {
          await tx.userRoleAssignment.upsert({
            where: { userId_tenantId: { userId: user.id, tenantId: resolvedTenantId } },
            create: { userId: user.id, tenantId: resolvedTenantId, roleId: wsRole.id },
            update: { roleId: wsRole.id },
          });
        }
      }
      return { user, profile };
    });

    return res.status(201).json({
      success: true,
      id: created.profile.id,
      user_id: created.user.id,
      full_name: created.profile.fullName,
      email: created.user.email,
      tenant_id: created.profile.tenantId,
      roles: [legacyRole],
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create user." });
  }
});

// PUT /api/super/users/:id — Update platform or tenant user (DEFECT-008; accepts User.id or Profile.id)
superRouter.put("/users/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { firstName, lastName, fullName, role, tenantId } = req.body || {};

    const targetUser = await prisma.user.findFirst({
      where: { OR: [{ id }, { profile: { id } }] },
      include: { profile: true, roles: true },
    });
    if (!targetUser) {
      return res.status(404).json({ error: "User account not found." });
    }

    const normalizedRoleInput = role ? String(role).toLowerCase().trim() : null;
    const isSuperTarget = normalizedRoleInput === "super_admin";
    const nextTenantId =
      isSuperTarget
        ? null
        : tenantId !== undefined
        ? (tenantId && tenantId !== "none" ? String(tenantId) : null)
        : (targetUser.profile?.tenantId ?? null);

    const nextFullName =
      String(fullName || "").trim() ||
      `${String(firstName || "").trim()} ${String(lastName || "").trim()}`.trim() ||
      targetUser.profile?.fullName ||
      targetUser.email.split("@")[0];

    await prisma.$transaction(async (tx: any) => {
      if (targetUser.profile) {
        await tx.profile.update({
          where: { id: targetUser.profile.id },
          data: { fullName: nextFullName, tenantId: nextTenantId },
        });
      }
      if (normalizedRoleInput) {
        const legacyRole: "super_admin" | "hr_admin" | "manager" | "employee" = isSuperTarget
          ? "super_admin"
          : ["admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager"].includes(normalizedRoleInput)
          ? "hr_admin"
          : normalizedRoleInput === "manager"
          ? "manager"
          : "employee";
        if (targetUser.id === req.user?.userId && legacyRole !== "super_admin") {
          throw Object.assign(new Error("You cannot demote your own Super Admin account."), { status: 400 });
        }
        await tx.userRole.deleteMany({ where: { userId: targetUser.id } });
        await tx.userRole.create({
          data: { userId: targetUser.id, tenantId: nextTenantId, role: legacyRole },
        });

        if (nextTenantId) {
          const wsRoleTarget = ["admin", "tenant_admin", "workspace_admin"].includes(normalizedRoleInput)
            ? "Workspace Admin"
            : ["hr_admin", "hr_manager"].includes(normalizedRoleInput)
            ? "HR Manager"
            : "Employee";
          const wsRole = await tx.workspaceRole.findFirst({
            where: { tenantId: nextTenantId, name: { equals: wsRoleTarget, mode: "insensitive" }, isActive: true },
          });
          if (wsRole) {
            await tx.userRoleAssignment.upsert({
              where: { userId_tenantId: { userId: targetUser.id, tenantId: nextTenantId } },
              create: { userId: targetUser.id, tenantId: nextTenantId, roleId: wsRole.id },
              update: { roleId: wsRole.id },
            });
          }
        }
      }
    });

    if (role !== undefined || tenantId !== undefined) {
      await revokeAllSessions(targetUser.id, nextTenantId || undefined).catch(() => {});
    }
    invalidateAuthCache(targetUser.id, nextTenantId || undefined);
    return res.json({ success: true, message: "User updated successfully.", id: targetUser.profile?.id || targetUser.id, user_id: targetUser.id });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message || "Failed to update user." });
  }
});

// DELETE /api/super/users/:id — Delete user (accepts User.id or Profile.id)
superRouter.delete("/users/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const targetUser = await prisma.user.findFirst({
      where: { OR: [{ id }, { profile: { id } }] },
      include: { roles: true },
    });
    if (!targetUser) {
      return res.status(404).json({ error: "User account not found." });
    }
    if (targetUser.id === req.user?.userId) {
      return res.status(400).json({ error: "You cannot delete your own active Super Admin account." });
    }
    if (targetUser.roles?.some((r: any) => r.role === "super_admin")) {
      const superCount = await prisma.userRole.count({ where: { role: "super_admin" } });
      if (superCount <= 1) return res.status(400).json({ error: "At least one Super Admin must remain on the platform.", code: "LAST_SUPER_ADMIN" });
    }
    await revokeAllSessions(targetUser.id).catch(() => {});
    invalidateAuthCache(targetUser.id);
    await prisma.user.delete({ where: { id: targetUser.id } });
    return res.json({ success: true, message: "User deleted successfully." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete user." });
  }
});

// POST /api/super/users/:id/reset-2fa (Super Admin Master 2FA Unlock)
superRouter.post("/users/:id/reset-2fa", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Search by profile id or direct user id
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ id }, { profile: { id } }, { email: id }],
      },
    });

    if (!user) {
      return res.status(404).json({ error: "User account not found" });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorBackupCodes: null,
        twoFactorConfirmedAt: null,
      },
    });

    await revokeAllSessions(user.id).catch(() => {});
    invalidateAuthCache(user.id);

    return res.json({
      success: true,
      message: `Two-Factor Authentication reset successfully for ${user.email}. Account unlocked.`,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// PUT /api/super/users/:id/roles
superRouter.put("/users/:id/roles", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params; // Profile ID
    const { exists } = req.body;
    const roleInput = String(req.body?.role || "").trim();

    if (!ALLOWED_PLATFORM_ROLES.has(roleInput)) {
      return res.status(400).json({ error: `Invalid role '${roleInput}'.`, code: "INVALID_ROLE" });
    }
    const role = roleInput as "super_admin" | "hr_admin" | "manager" | "employee";

    const profile = await prisma.profile.findUnique({ where: { id } });
    if (!profile) return res.status(404).json({ error: "Profile not found" });

    const userId = profile.userId;
    if (exists && role === "super_admin" && userId === req.user?.userId) {
      return res.status(400).json({ error: "You cannot remove your own Super Admin role.", code: "SELF_DEMOTION_BLOCKED" });
    }
    if (exists && role === "super_admin") {
      const superCount = await prisma.userRole.count({ where: { role: "super_admin" } });
      if (superCount <= 1) {
        return res.status(400).json({ error: "At least one Super Admin must remain on the platform.", code: "LAST_SUPER_ADMIN" });
      }
    }
    res.locals.superAudit = {
      action: exists ? "SUPER_ROLE_REVOKED" : "SUPER_ROLE_GRANTED",
      entityType: "UserRole",
      entityId: userId,
      tenantId: profile.tenantId || null,
      after: { userId, profileId: id, role, granted: !exists },
    };
    if (exists) {
      // Remove role
      await prisma.userRole.deleteMany({
        where: { userId, role },
      });
    } else {
      // Add role
      const existing = await prisma.userRole.findFirst({
        where: { userId, role },
      });
      if (!existing) {
        await prisma.userRole.create({
          data: { userId, role },
        });
      }
    }

    await revokeAllSessions(userId, profile.tenantId || undefined).catch(() => {});
    invalidateAuthCache(userId, profile.tenantId || undefined);
    return res.json({ success: true, message: "User roles updated" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Internal server error" });
  }
});

// ==========================================
// 1. SUBSCRIPTION PLANS CRUD (RELATIONAL)
// ==========================================

// GET /api/super/plans
superRouter.get("/plans", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const [plans, defaultPlanId] = await Promise.all([
      // @bounded-exception: internal-get-helper — Helper-scoped subscriptionPlan query in GET /plans without direct request pagination scope
      prisma.subscriptionPlan.findMany({
        take: 200,
        include: {
          _count: {
            select: { subscriptions: true },
          },
          subscriptions: {
            take: 25,
            select: {
              id: true,
              tenantId: true,
              status: true,
              expiresAt: true,
              tenant: {
                select: { id: true, name: true, slug: true },
              },
            },
          },
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      getConfiguredDefaultSignupPlanId(prisma),
    ]);
    return res.json(plans.map((p: any) => ({ ...p, isDefaultSignupPlan: Boolean(defaultPlanId && p.id === defaultPlanId) })));
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch subscription plans" });
  }
});

// POST /api/super/plans
superRouter.post("/plans", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const {
      name,
      description,
      status = "active",
      planType = "standard",
      pricingModel = "fixed",
      currency = "INR",
      priceMonthly = 0,
      priceMonthlyOriginal = null,
      priceQuarterly = null,
      priceSemiAnnual = null,
      priceAnnual = 0,
      priceAnnualOriginal = null,
      pricePerUser = null,
      pricePerUserOriginal = null,
      billableUsers = 1,
      durationPrices = null,
      isTrial = false,
      trialDays = 3,
      maxEmployees = null,
      maxUsers = null,
      storageLimitGb = null,
      features = [],
      includedAddonIds = [],
      includedCoreModules = null,
      isPopular = false,
      sortOrder = 0,
      isPublic = true,
    } = req.body;

    if (!name || typeof name !== "string") {
      return res.status(400).json({ error: "Plan name is required." });
    }

    const resolvedPlanType = planType === "custom" ? "custom" : "standard";
    const resolvedPricingModel = pricingModel === "per_user" ? "per_user" : "fixed";

    // Validate pricing model specific rules
    if (resolvedPricingModel === "per_user") {
      const userCountValidation = validateBillableUserCount(billableUsers);
      if (!userCountValidation.valid) {
        return res.status(400).json({ error: userCountValidation.error });
      }

      if (pricePerUser === null || pricePerUser === undefined || isNaN(Number(pricePerUser)) || Number(pricePerUser) < 0) {
        return res.status(400).json({ error: "Price per user must be a non-negative number." });
      }

      if (pricePerUserOriginal !== null && pricePerUserOriginal !== undefined && pricePerUserOriginal !== "") {
        if (Number(pricePerUserOriginal) < Number(pricePerUser)) {
          return res.status(400).json({ error: "Selling price per user cannot exceed original price per user." });
        }
      }
    } else {
      // Fixed price model
      if (priceMonthly === null || priceMonthly === undefined || isNaN(Number(priceMonthly)) || Number(priceMonthly) < 0) {
        return res.status(400).json({ error: "Monthly price must be a non-negative number." });
      }
      if (priceAnnual === null || priceAnnual === undefined || isNaN(Number(priceAnnual)) || Number(priceAnnual) < 0) {
        return res.status(400).json({ error: "Annual price must be a non-negative number." });
      }

      if (priceMonthlyOriginal !== null && priceMonthlyOriginal !== undefined && priceMonthlyOriginal !== "") {
        if (Number(priceMonthlyOriginal) < Number(priceMonthly)) {
          return res.status(400).json({ error: "Monthly selling price cannot be greater than original price." });
        }
      }
      if (priceAnnualOriginal !== null && priceAnnualOriginal !== undefined && priceAnnualOriginal !== "") {
        if (Number(priceAnnualOriginal) < Number(priceAnnual)) {
          return res.status(400).json({ error: "Annual selling price cannot be greater than original price." });
        }
      }
    }

    // Trial duration: exactly 3 days if trial enabled
    const resolvedTrialDays = Boolean(isTrial) ? 3 : (trialDays ? Number(trialDays) : 3);

    const plan = await prisma.subscriptionPlan.create({
      data: {
        name,
        description,
        status,
        planType: resolvedPlanType,
        pricingModel: resolvedPricingModel,
        currency: currency || "INR",
        priceMonthly: Number(priceMonthly) || 0,
        priceMonthlyOriginal: priceMonthlyOriginal !== null && priceMonthlyOriginal !== undefined && priceMonthlyOriginal !== "" ? Number(priceMonthlyOriginal) : null,
        priceQuarterly: priceQuarterly !== null && priceQuarterly !== undefined ? Number(priceQuarterly) : null,
        priceSemiAnnual: priceSemiAnnual !== null && priceSemiAnnual !== undefined ? Number(priceSemiAnnual) : null,
        priceAnnual: Number(priceAnnual) || 0,
        priceAnnualOriginal: priceAnnualOriginal !== null && priceAnnualOriginal !== undefined && priceAnnualOriginal !== "" ? Number(priceAnnualOriginal) : null,
        pricePerUser: pricePerUser !== null && pricePerUser !== undefined && pricePerUser !== "" ? Number(pricePerUser) : null,
        pricePerUserOriginal: pricePerUserOriginal !== null && pricePerUserOriginal !== undefined && pricePerUserOriginal !== "" ? Number(pricePerUserOriginal) : null,
        billableUsers: billableUsers ? Number(billableUsers) : 1,
        durationPrices,
        isTrial: Boolean(isTrial),
        trialDays: resolvedTrialDays,
        maxEmployees: maxEmployees ? Number(maxEmployees) : null,
        maxUsers: maxUsers ? Number(maxUsers) : null,
        storageLimitGb: storageLimitGb ? Number(storageLimitGb) : null,
        features,
        includedAddonIds,
        ...(Array.isArray(includedCoreModules) ? { includedCoreModules } : {}),
        isPopular: Boolean(isPopular),
        sortOrder: Number(sortOrder) || 0,
        isPublic: Boolean(isPublic),
      },
    });

    return res.status(201).json(plan);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create subscription plan" });
  }
});

// PUT /api/super/plans/:id
superRouter.put("/plans/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const {
      name,
      description,
      status,
      planType,
      pricingModel,
      currency,
      priceMonthly,
      priceMonthlyOriginal,
      priceQuarterly,
      priceSemiAnnual,
      priceAnnual,
      priceAnnualOriginal,
      pricePerUser,
      pricePerUserOriginal,
      billableUsers,
      durationPrices,
      isTrial,
      trialDays,
      maxEmployees,
      maxUsers,
      storageLimitGb,
      features,
      includedAddonIds,
      includedCoreModules,
      isPopular,
      sortOrder,
      isPublic,
    } = req.body;

    const existing = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Subscription plan not found." });
    }

    const resolvedPricingModel = pricingModel !== undefined ? pricingModel : existing.pricingModel;

    // Validate per-user rules if per_user
    if (resolvedPricingModel === "per_user") {
      const userCountToCheck = billableUsers !== undefined ? billableUsers : existing.billableUsers;
      const countValidation = validateBillableUserCount(userCountToCheck);
      if (!countValidation.valid) {
        return res.status(400).json({ error: countValidation.error });
      }

      const activePricePerUser = pricePerUser !== undefined ? Number(pricePerUser) : Number(existing.pricePerUser || 0);
      const activeOriginalPerUser = pricePerUserOriginal !== undefined
        ? (pricePerUserOriginal !== null && pricePerUserOriginal !== "" ? Number(pricePerUserOriginal) : null)
        : (existing.pricePerUserOriginal ? Number(existing.pricePerUserOriginal) : null);

      if (activeOriginalPerUser !== null && activeOriginalPerUser < activePricePerUser) {
        return res.status(400).json({ error: "Selling price per user cannot exceed original price per user." });
      }
    } else {
      // Validate fixed price rules
      const activeMonthly = priceMonthly !== undefined ? Number(priceMonthly) : Number(existing.priceMonthly);
      const activeMonthlyOriginal = priceMonthlyOriginal !== undefined
        ? (priceMonthlyOriginal !== null && priceMonthlyOriginal !== "" ? Number(priceMonthlyOriginal) : null)
        : (existing.priceMonthlyOriginal ? Number(existing.priceMonthlyOriginal) : null);

      if (activeMonthlyOriginal !== null && activeMonthlyOriginal < activeMonthly) {
        return res.status(400).json({ error: "Monthly selling price cannot be greater than original price." });
      }

      const activeAnnual = priceAnnual !== undefined ? Number(priceAnnual) : Number(existing.priceAnnual);
      const activeAnnualOriginal = priceAnnualOriginal !== undefined
        ? (priceAnnualOriginal !== null && priceAnnualOriginal !== "" ? Number(priceAnnualOriginal) : null)
        : (existing.priceAnnualOriginal ? Number(existing.priceAnnualOriginal) : null);

      if (activeAnnualOriginal !== null && activeAnnualOriginal < activeAnnual) {
        return res.status(400).json({ error: "Annual selling price cannot be greater than original price." });
      }
    }

    const updated = await prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(name && { name }),
        ...(description !== undefined && { description }),
        ...(status && { status }),
        ...(planType && { planType }),
        ...(pricingModel && { pricingModel }),
        ...(currency && { currency }),
        ...(priceMonthly !== undefined && { priceMonthly: Number(priceMonthly) }),
        ...(priceMonthlyOriginal !== undefined && {
          priceMonthlyOriginal: priceMonthlyOriginal !== null && priceMonthlyOriginal !== "" ? Number(priceMonthlyOriginal) : null,
        }),
        ...(priceQuarterly !== undefined && { priceQuarterly: priceQuarterly !== null ? Number(priceQuarterly) : null }),
        ...(priceSemiAnnual !== undefined && { priceSemiAnnual: priceSemiAnnual !== null ? Number(priceSemiAnnual) : null }),
        ...(priceAnnual !== undefined && { priceAnnual: Number(priceAnnual) }),
        ...(priceAnnualOriginal !== undefined && {
          priceAnnualOriginal: priceAnnualOriginal !== null && priceAnnualOriginal !== "" ? Number(priceAnnualOriginal) : null,
        }),
        ...(pricePerUser !== undefined && {
          pricePerUser: pricePerUser !== null && pricePerUser !== "" ? Number(pricePerUser) : null,
        }),
        ...(pricePerUserOriginal !== undefined && {
          pricePerUserOriginal: pricePerUserOriginal !== null && pricePerUserOriginal !== "" ? Number(pricePerUserOriginal) : null,
        }),
        ...(billableUsers !== undefined && { billableUsers: Number(billableUsers) }),
        ...(durationPrices !== undefined && { durationPrices }),
        ...(isTrial !== undefined && { isTrial: Boolean(isTrial) }),
        ...(trialDays !== undefined && { trialDays: Boolean(isTrial ?? existing.isTrial) ? 3 : Number(trialDays) }),
        ...(maxEmployees !== undefined && { maxEmployees: maxEmployees ? Number(maxEmployees) : null }),
        ...(maxUsers !== undefined && { maxUsers: maxUsers ? Number(maxUsers) : null }),
        ...(storageLimitGb !== undefined && { storageLimitGb: storageLimitGb ? Number(storageLimitGb) : null }),
        ...(features !== undefined && { features }),
        ...(includedAddonIds !== undefined && { includedAddonIds }),
        ...(includedCoreModules !== undefined && { includedCoreModules }),
        ...(isPopular !== undefined && { isPopular: Boolean(isPopular) }),
        ...(sortOrder !== undefined && { sortOrder: Number(sortOrder) }),
        ...(isPublic !== undefined && { isPublic: Boolean(isPublic) }),
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update subscription plan" });
  }
});

// POST /api/super/plans/calculate - Server-side authoritative calculation
superRouter.post("/plans/calculate", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { planId, duration = "1_month", userCount } = req.body;
    if (!planId) return res.status(400).json({ error: "planId is required." });

    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
    if (!plan) return res.status(404).json({ error: "Subscription plan not found." });

    const calculation = calculatePlanPricing(plan, duration, userCount);
    return res.json(calculation);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to calculate plan pricing" });
  }
});

// DELETE /api/super/plans/:id
superRouter.delete("/plans/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Check if any tenants actively subscribe to this plan
    const activeSubs = await prisma.tenantSubscription.count({
      where: { planId: id },
    });

    if (activeSubs > 0) {
      return res.status(400).json({
        error: `Cannot delete plan: ${activeSubs} tenant(s) currently subscribed. Please reassign their plans first.`,
      });
    }

    await prisma.subscriptionPlan.delete({ where: { id } });
    return res.json({ success: true, message: "Subscription plan deleted successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete subscription plan" });
  }
});

// ==========================================
// 1.05 REFERRAL & AFFILIATE PROGRAM (SUPER ADMIN)
// ==========================================

// GET /api/super/referral
superRouter.get("/referral", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const overview = await ReferralService.getOverview();
    return res.json(overview);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch referral overview" });
  }
});

// PUT /api/super/referral/settings
superRouter.put("/referral/settings", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const updated = await ReferralService.updateSettings(req.body, req.user?.id);
    return res.json({ success: true, settings: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update referral settings" });
  }
});

// POST /api/super/referral/payout-requests/:id/approve
superRouter.post("/referral/payout-requests/:id/approve", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;
    const approved = await ReferralService.approvePayout(id, notes, req.user?.id);
    return res.json({ success: true, request: approved });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to approve payout request" });
  }
});

// POST /api/super/referral/payout-requests/:id/reject
superRouter.post("/referral/payout-requests/:id/reject", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    if (!reason || typeof reason !== "string") {
      return res.status(400).json({ error: "Rejection reason is required." });
    }
    const rejected = await ReferralService.rejectPayout(id, reason, req.user?.id);
    return res.json({ success: true, request: rejected });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to reject payout request" });
  }
});

// POST /api/super/plans/:id/duplicate
superRouter.post("/plans/:id/duplicate", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Subscription plan not found." });
    }

    const duplicateName = `${existing.name} (Copy)`;
    const newPlan = await prisma.subscriptionPlan.create({
      data: {
        name: duplicateName,
        description: existing.description,
        status: "active",
        planType: existing.planType,
        pricingModel: existing.pricingModel,
        currency: existing.currency,
        priceMonthly: existing.priceMonthly,
        priceMonthlyOriginal: existing.priceMonthlyOriginal,
        priceQuarterly: existing.priceQuarterly,
        priceSemiAnnual: existing.priceSemiAnnual,
        priceAnnual: existing.priceAnnual,
        priceAnnualOriginal: existing.priceAnnualOriginal,
        pricePerUser: existing.pricePerUser,
        pricePerUserOriginal: existing.pricePerUserOriginal,
        billableUsers: existing.billableUsers,
        durationPrices: existing.durationPrices as any,
        isTrial: existing.isTrial,
        trialDays: existing.trialDays,
        maxEmployees: existing.maxEmployees,
        maxUsers: existing.maxUsers,
        storageLimitGb: existing.storageLimitGb,
        features: existing.features as any,
        includedAddonIds: existing.includedAddonIds as any,
        includedCoreModules: (existing as any).includedCoreModules as any,
        isPopular: false,
        sortOrder: existing.sortOrder + 1,
        isPublic: existing.isPublic,
      },
    });

    return res.status(201).json(newPlan);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to duplicate plan" });
  }
});

// POST /api/super/plans/:id/make-default
superRouter.post("/plans/:id/make-default", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const targetPlan = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!targetPlan) {
      return res.status(404).json({ error: "Subscription plan not found." });
    }

    await upsertPlatformSettingJson({
      group: "billing",
      key: "default_signup_plan_id",
      value: { planId: id, planName: targetPlan.name },
      updatedBy: req.user?.userId || req.user?.id || null,
    });

    return res.json({ success: true, message: `Plan "${targetPlan.name}" is now the default signup plan.` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to set default plan" });
  }
});

// ==========================================
// 1.1 COUPONS MANAGEMENT (SUPER ADMIN)
// ==========================================

// GET /api/super/coupons
superRouter.get("/coupons", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    // @bounded-exception: internal-get-helper — Helper-scoped coupon query in GET /coupons without direct request pagination scope
    const coupons = await prisma.coupon.findMany({
      take: 200,
      include: {
        _count: {
          select: { redemptions: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    return res.json(coupons);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch coupons" });
  }
});

// POST /api/super/coupons
superRouter.post("/coupons", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const {
      code,
      name,
      description,
      discountType = "percentage",
      discountValue,
      applicablePlanIds = [],
      applicableDurations = [],
      minPurchaseAmount = null,
      maxRedemptions = null,
      perTenantLimit = 1,
      startsAt = null,
      expiresAt = null,
      status = "active",
    } = req.body;

    if (!code || typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "Coupon code is required." });
    }

    if (discountValue === undefined || discountValue === null || Number(discountValue) <= 0) {
      return res.status(400).json({ error: "A positive discount value is required." });
    }

    const resolvedDiscountType = discountType === "fixed" ? "fixed" : "percentage";
    const numDiscountValue = Number(discountValue);

    if (resolvedDiscountType === "percentage" && numDiscountValue > 100) {
      return res.status(400).json({ error: "Percentage discount cannot exceed 100%." });
    }

    // Validate applicableDurations for new coupons:
    // Only current supported customer-facing durations (1_month, 1_year) are allowed.
    if (Array.isArray(applicableDurations) && applicableDurations.length > 0) {
      const activeKeys = new Set(ACTIVE_BILLING_DURATIONS.map((d) => d.key));
      for (const dur of applicableDurations) {
        if (!activeKeys.has(dur)) {
          return res.status(400).json({
            error: `Applicable billing duration '${dur}' is obsolete under the current pricing model. Supported billing durations are: ${ACTIVE_BILLING_DURATIONS.map((d) => d.key).join(", ")}.`,
          });
        }
      }
    }

    const cleanCode = code.trim().toUpperCase();

    const existing = await prisma.coupon.findUnique({
      where: { code: cleanCode },
    });

    if (existing) {
      return res.status(409).json({ error: `Coupon code '${cleanCode}' already exists.` });
    }

    const normalizedStartsAt = startsAt ? normalizeStartDateKolkata(startsAt) : null;
    const normalizedExpiresAt = expiresAt ? normalizeExpiryDateKolkata(expiresAt) : null;

    const coupon = await prisma.coupon.create({
      data: {
        code: cleanCode,
        name: name ? String(name).trim() : null,
        description: description ? String(description).trim() : null,
        discountType: resolvedDiscountType,
        discountValue: numDiscountValue,
        applicablePlanIds: Array.isArray(applicablePlanIds) && applicablePlanIds.length > 0 ? applicablePlanIds : null,
        applicableDurations: Array.isArray(applicableDurations) && applicableDurations.length > 0 ? applicableDurations : null,
        minPurchaseAmount: minPurchaseAmount !== null && minPurchaseAmount !== undefined && minPurchaseAmount !== "" ? Math.max(0, Number(minPurchaseAmount)) : null,
        maxRedemptions: maxRedemptions ? Math.max(1, Math.floor(Number(maxRedemptions))) : null,
        perTenantLimit: perTenantLimit ? Math.max(1, Math.floor(Number(perTenantLimit))) : 1,
        startsAt: normalizedStartsAt,
        expiresAt: normalizedExpiresAt,
        status: status === "inactive" ? "inactive" : "active",
      },
    });

    return res.status(201).json(coupon);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create coupon" });
  }
});

// PUT /api/super/coupons/:id
superRouter.put("/coupons/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const {
      name,
      description,
      discountType,
      discountValue,
      applicablePlanIds,
      applicableDurations,
      minPurchaseAmount,
      maxRedemptions,
      perTenantLimit,
      startsAt,
      expiresAt,
      status,
    } = req.body;

    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Coupon not found." });
    }

    const resolvedDiscountType = discountType !== undefined ? (discountType === "fixed" ? "fixed" : "percentage") : existing.discountType;
    if (discountValue !== undefined) {
      const numVal = Number(discountValue);
      if (isNaN(numVal) || numVal <= 0) {
        return res.status(400).json({ error: "A positive discount value is required." });
      }
      if (resolvedDiscountType === "percentage" && numVal > 100) {
        return res.status(400).json({ error: "Percentage discount cannot exceed 100%." });
      }
    }

    // If updating applicableDurations:
    // Allow existing historical durations already saved on the coupon (e.g. FESTIVE500 with 3_months/6_months),
    // but reject adding newly introduced obsolete durations.
    if (applicableDurations !== undefined && Array.isArray(applicableDurations)) {
      const existingDurations = new Set(
        Array.isArray(existing.applicableDurations) ? (existing.applicableDurations as string[]) : []
      );
      const activeKeys = new Set(ACTIVE_BILLING_DURATIONS.map((d) => d.key));
      for (const dur of applicableDurations) {
        if (!existingDurations.has(dur) && !activeKeys.has(dur)) {
          return res.status(400).json({
            error: `Applicable billing duration '${dur}' is obsolete under the current pricing model. Only active billing durations (${ACTIVE_BILLING_DURATIONS.map((d) => d.key).join(", ")}) can be added.`,
          });
        }
      }
    }

    const normalizedStartsAt = startsAt !== undefined
      ? (startsAt ? normalizeStartDateKolkata(startsAt) : null)
      : undefined;

    const normalizedExpiresAt = expiresAt !== undefined
      ? (expiresAt ? normalizeExpiryDateKolkata(expiresAt) : null)
      : undefined;

    const updated = await prisma.coupon.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name ? String(name).trim() : null }),
        ...(description !== undefined && { description: description ? String(description).trim() : null }),
        ...(discountType !== undefined && { discountType: resolvedDiscountType }),
        ...(discountValue !== undefined && { discountValue: Number(discountValue) }),
        ...(applicablePlanIds !== undefined && {
          applicablePlanIds: Array.isArray(applicablePlanIds) && applicablePlanIds.length > 0 ? applicablePlanIds : null,
        }),
        ...(applicableDurations !== undefined && {
          applicableDurations: Array.isArray(applicableDurations) && applicableDurations.length > 0 ? applicableDurations : null,
        }),
        ...(minPurchaseAmount !== undefined && {
          minPurchaseAmount: minPurchaseAmount !== null && minPurchaseAmount !== "" ? Math.max(0, Number(minPurchaseAmount)) : null,
        }),
        ...(maxRedemptions !== undefined && {
          maxRedemptions: maxRedemptions !== null && maxRedemptions !== "" ? Math.max(1, Math.floor(Number(maxRedemptions))) : null,
        }),
        ...(perTenantLimit !== undefined && {
          perTenantLimit: perTenantLimit ? Math.max(1, Math.floor(Number(perTenantLimit))) : 1,
        }),
        ...(normalizedStartsAt !== undefined && { startsAt: normalizedStartsAt }),
        ...(normalizedExpiresAt !== undefined && { expiresAt: normalizedExpiresAt }),
        ...(status !== undefined && { status }),
      },
    });

    return res.json(updated);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update coupon" });
  }
});

// DELETE /api/super/coupons/:id
superRouter.delete("/coupons/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.coupon.delete({ where: { id } });
    return res.json({ success: true, message: "Coupon deleted successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete coupon" });
  }
});

// ==========================================
// 2. ADDON MARKETPLACE CATALOG CRUD
// ==========================================

// Helper to get or create system-addons-categories CMS storage
async function getCustomCategories(): Promise<string[]> {
  try {
    const page = await prisma.cmsPage.findUnique({
      where: { slug: "system-addons-categories" },
    });
    if (page?.content && Array.isArray((page.content as any)?.categories)) {
      return ((page.content as any).categories as string[]).map((c) => String(c).trim()).filter(Boolean);
    }
  } catch {}
  return [];
}

async function saveCustomCategories(categories: string[]) {
  const unique = Array.from(new Set(categories.map((c) => String(c).trim()).filter(Boolean))).sort();
  await prisma.cmsPage.upsert({
    where: { slug: "system-addons-categories" },
    create: {
      slug: "system-addons-categories",
      title: "System Addons Custom Categories",
      content: { categories: unique },
      published: true,
    },
    update: {
      content: { categories: unique },
      updatedAt: new Date(),
    },
  });
  return unique;
}

// Global add-on catalog mutations affect EVERY tenant — restricted strictly to platform Super Admins.
// (Previously allowed tenant-level company_admin / hr_admin, enabling cross-tenant price tampering.)
function requireAdminOrSuper(req: AuthRequest, res: Response, next: any) {
  const roles = req.user?.roles || [];
  if (roles.includes("super_admin")) {
    return next();
  }
  return res.status(403).json({ error: "Forbidden: Platform Super Admin permissions required.", code: "SUPER_ADMIN_REQUIRED" });
}

// GET /api/super/addons/categories
superRouter.get("/addons/categories", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const returnDetails = req.query.details === "true";
    const customList = await getCustomCategories();

    const distinct = await prisma.addon.findMany({
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const dbCategories = distinct.map((d) => d.category).filter(Boolean);
    const allSet = new Set<string>([...dbCategories, ...customList]);
    const allCategories = Array.from(allSet).sort();

    if (!returnDetails) {
      return res.json(allCategories);
    }

    // Detailed metrics per category
    const grouped = await prisma.addon.groupBy({
      by: ["category"],
      _count: { id: true },
    });
    const countMap = new Map<string, number>();
    grouped.forEach((g) => countMap.set(g.category, g._count.id));

    const details = allCategories.map((catName) => {
      const count = countMap.get(catName) || 0;
      return {
        name: catName,
        count,
        isDeletable: count === 0,
      };
    });

    return res.json(details);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch addon categories" });
  }
});

// POST /api/super/addons/categories
superRouter.post("/addons/categories", requireAuth, requireAdminOrSuper, async (req: AuthRequest, res: Response) => {
  try {
    const { name } = req.body;
    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        error: "Category name is required and cannot be empty.",
        code: "VALIDATION_FAILED",
      });
    }

    const trimmed = name.trim();
    const customList = await getCustomCategories();
    const existingAddonWithCat = await prisma.addon.findFirst({
      where: { category: { equals: trimmed, mode: "insensitive" } },
    });

    if (existingAddonWithCat || customList.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      return res.status(409).json({
        error: `Category '${trimmed}' already exists.`,
        code: "CATEGORY_EXISTS",
      });
    }

    const updated = await saveCustomCategories([...customList, trimmed]);
    invalidateCmsAddonsCache();
    return res.status(201).json({
      success: true,
      name: trimmed,
      categories: updated,
      message: `Category '${trimmed}' created successfully.`,
    });
  } catch (err: any) {
    console.error("[super/addons/categories create error]:", err);
    return res.status(500).json({ error: err.message || "Failed to create category" });
  }
});

// PUT /api/super/addons/categories/:name
superRouter.put("/addons/categories/:name", requireAuth, requireAdminOrSuper, async (req: AuthRequest, res: Response) => {
  try {
    const oldName = decodeURIComponent(req.params.name).trim();
    const { newName } = req.body;

    if (!newName || typeof newName !== "string" || !newName.trim()) {
      return res.status(400).json({
        error: "New category name is required.",
        code: "VALIDATION_FAILED",
      });
    }

    const trimmedNew = newName.trim();
    if (oldName.toLowerCase() === trimmedNew.toLowerCase()) {
      return res.json({ success: true, oldName, newName: trimmedNew, updatedCount: 0 });
    }

    // Check if newName conflicts with a different category
    const conflict = await prisma.addon.findFirst({
      where: {
        category: { equals: trimmedNew, mode: "insensitive" },
        NOT: { category: { equals: oldName, mode: "insensitive" } },
      },
    });

    if (conflict) {
      return res.status(409).json({
        error: `Category '${trimmedNew}' already exists.`,
        code: "CATEGORY_EXISTS",
      });
    }

    // Update all matching addons in database
    const updateResult = await prisma.addon.updateMany({
      where: { category: oldName },
      data: { category: trimmedNew },
    });

    // Update in custom categories registry if present
    const customList = await getCustomCategories();
    const updatedCustom = customList.map((c) => (c.toLowerCase() === oldName.toLowerCase() ? trimmedNew : c));
    if (!updatedCustom.includes(trimmedNew)) {
      updatedCustom.push(trimmedNew);
    }
    await saveCustomCategories(updatedCustom);

    invalidateCmsAddonsCache();
    return res.json({
      success: true,
      oldName,
      newName: trimmedNew,
      updatedCount: updateResult.count,
      message: `Category '${oldName}' renamed to '${trimmedNew}'. Updated ${updateResult.count} associated add-on(s).`,
    });
  } catch (err: any) {
    console.error("[super/addons/categories update error]:", err);
    return res.status(500).json({ error: err.message || "Failed to update category" });
  }
});

// DELETE /api/super/addons/categories/:name
superRouter.delete("/addons/categories/:name", requireAuth, requireAdminOrSuper, async (req: AuthRequest, res: Response) => {
  try {
    const name = decodeURIComponent(req.params.name).trim();

    // Check if any add-on is currently assigned to this category
    const associatedCount = await prisma.addon.count({
      where: { category: name },
    });

    if (associatedCount > 0) {
      return res.status(400).json({
        error: `Cannot delete category '${name}' because ${associatedCount} add-on(s) are assigned to it. Reassign or delete associated add-ons first.`,
        code: "CATEGORY_IN_USE",
        count: associatedCount,
      });
    }

    // Remove from custom categories registry
    const customList = await getCustomCategories();
    const filtered = customList.filter((c) => c.toLowerCase() !== name.toLowerCase());
    await saveCustomCategories(filtered);

    invalidateCmsAddonsCache();
    return res.json({
      success: true,
      name,
      message: `Category '${name}' deleted successfully.`,
    });
  } catch (err: any) {
    console.error("[super/addons/categories delete error]:", err);
    return res.status(500).json({ error: err.message || "Failed to delete category" });
  }
});

// GET /api/super/addons
superRouter.get("/addons", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const category = req.query.category as string | undefined;
    const status = req.query.status as string | undefined;
    const search = req.query.search as string | undefined;

    const REMOVED_MAIL_ADDON_SLUGS = ["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"];
    const where: any = {
      slug: { notIn: REMOVED_MAIL_ADDON_SLUGS },
    };
    if (category && category !== "All") {
      where.category = category;
    }
    if (status && status !== "all") {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { slug: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { tagline: { contains: search, mode: "insensitive" } },
      ];
    }

    const addons = await prisma.addon.findMany({
      where,
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const formatted = addons.map((a) => {
      const price = a.priceMonthly != null ? Number(a.priceMonthly) : 0;
      return {
        ...a,
        priceMonthly: price,
        price_monthly: price,
        longDescription: a.longDescription ?? null,
        long_description: a.longDescription ?? null,
        installUrl: a.installUrl ?? null,
        install_url: a.installUrl ?? null,
        docsUrl: a.docsUrl ?? null,
        docs_url: a.docsUrl ?? null,
        features: Array.isArray(a.features) ? a.features : [],
        screenshots: Array.isArray(a.screenshots) ? a.screenshots : [],
      };
    });

    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch addons" });
  }
});

// POST /api/super/addons/sync-canonical
superRouter.post("/addons/sync-canonical", requireAuth, requireAdminOrSuper, async (req: AuthRequest, res: Response) => {
  try {
    const result = await syncCanonical133Addons(prisma);
    return res.json({
      message: `Successfully synchronized canonical add-on catalog (${result.total} total items).`,
      ...result,
    });
  } catch (err: any) {
    console.error("[super/addons/sync-canonical error]:", err);
    return res.status(500).json({ error: err.message || "Failed to synchronize canonical addons" });
  }
});

// POST /api/super/addons
superRouter.post("/addons", requireAuth, requireAdminOrSuper, async (req: AuthRequest, res: Response) => {
  try {
    const {
      name,
      slug,
      tagline,
      description,
      longDescription,
      long_description,
      category,
      priceMonthly,
      price_monthly,
      icon,
      screenshots = [],
      features = [],
      developer,
      version = "1.0.0",
      docsUrl,
      docs_url,
      galleryVideo,
      installUrl,
      install_url,
      featured = false,
      status = "active",
    } = req.body;

    if (!name || !slug || !category) {
      return res.status(400).json({
        error: "Name, slug, and category are required fields.",
        code: "VALIDATION_FAILED",
      });
    }

    const cleanSlug = String(slug).toLowerCase().trim().replace(/[^a-z0-9_-]/g, "-");
    const existing = await prisma.addon.findUnique({ where: { slug: cleanSlug } });
    if (existing) {
      return res.status(409).json({
        error: `An addon with slug '${cleanSlug}' already exists.`,
        code: "SLUG_EXISTS",
      });
    }

    const resolvedLongDesc = (longDescription ?? long_description) ? String(longDescription ?? long_description).trim() : null;
    const resolvedPrice = Number(priceMonthly ?? price_monthly ?? 0);
    if (!Number.isFinite(resolvedPrice) || resolvedPrice < 0) return res.status(400).json({ error: "priceMonthly must be a non-negative number.", code: "INVALID_ADDON_INPUT" });
    const ALLOWED_ADDON_STATUSES = new Set(["active", "inactive", "deprecated", "coming_soon", "draft"]);
    if (!ALLOWED_ADDON_STATUSES.has(String(status || "active").toLowerCase())) return res.status(400).json({ error: "Invalid addon status.", code: "INVALID_ADDON_INPUT" });
    const resolvedDocsUrl = (docsUrl ?? docs_url) ? String(docsUrl ?? docs_url).trim() : null;
    const resolvedInstallUrl = (installUrl ?? install_url) ? String(installUrl ?? install_url).trim() : null;
    const unsafeScheme = /^(javascript|data|vbscript):/i;
    for (const candidateUrl of [resolvedDocsUrl, resolvedInstallUrl, galleryVideo ? String(galleryVideo).trim() : null]) { if (candidateUrl && unsafeScheme.test(candidateUrl)) return res.status(400).json({ error: "Unsafe URL scheme rejected.", code: "INVALID_ADDON_URL" }); }

    const addon = await prisma.addon.create({
      data: {
        name: String(name).trim(),
        slug: cleanSlug,
        tagline: tagline ? String(tagline).trim() : null,
        description: description ? String(description).trim() : null,
        longDescription: resolvedLongDesc,
        category: String(category).trim(),
        priceMonthly: resolvedPrice,
        icon: icon ? String(icon).trim() : null,
        screenshots: Array.isArray(screenshots) ? screenshots : [],
        features: Array.isArray(features) ? features : [],
        developer: developer ? String(developer).trim() : null,
        version: version ? String(version).trim() : "1.0.0",
        docsUrl: resolvedDocsUrl,
        galleryVideo: galleryVideo ? String(galleryVideo).trim() : null,
        installUrl: resolvedInstallUrl,
        featured: Boolean(featured),
        status: status || "active",
      },
    });

    const formatted = {
      ...addon,
      priceMonthly: Number(addon.priceMonthly) || 0,
      price_monthly: Number(addon.priceMonthly) || 0,
      longDescription: addon.longDescription ?? null,
      long_description: addon.longDescription ?? null,
      installUrl: addon.installUrl ?? null,
      install_url: addon.installUrl ?? null,
      docsUrl: addon.docsUrl ?? null,
      docs_url: addon.docsUrl ?? null,
      features: Array.isArray(addon.features) ? addon.features : [],
      screenshots: Array.isArray(addon.screenshots) ? addon.screenshots : [],
    };

    invalidateCmsAddonsCache(cleanSlug);
    return res.status(201).json(formatted);
  } catch (err: any) {
    console.error("[super/addons create error]:", err);
    return res.status(500).json({ error: err.message || "Failed to create addon" });
  }
});

// PUT /api/super/addons/:id
superRouter.put("/addons/:id", requireAuth, requireAdminOrSuper, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const {
      name,
      slug,
      tagline,
      description,
      longDescription,
      long_description,
      category,
      priceMonthly,
      price_monthly,
      icon,
      screenshots,
      features,
      developer,
      version,
      docsUrl,
      docs_url,
      galleryVideo,
      installUrl,
      install_url,
      featured,
      status,
    } = req.body;

    const existing = await prisma.addon.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Addon not found", code: "NOT_FOUND" });
    }

    let cleanSlug = existing.slug;
    if (slug && slug !== existing.slug) {
      cleanSlug = String(slug).toLowerCase().trim().replace(/[^a-z0-9_-]/g, "-");
      const slugConflict = await prisma.addon.findUnique({ where: { slug: cleanSlug } });
      if (slugConflict && slugConflict.id !== id) {
        return res.status(409).json({
          error: `Slug '${cleanSlug}' is already taken by another addon.`,
          code: "SLUG_EXISTS",
        });
      }
    }

    const resolvedLongDesc = (longDescription !== undefined || long_description !== undefined)
      ? ((longDescription ?? long_description) ? String(longDescription ?? long_description).trim() : null)
      : undefined;
    const resolvedPrice = (priceMonthly !== undefined || price_monthly !== undefined)
      ? (Number(priceMonthly ?? price_monthly) || 0)
      : undefined;
    const resolvedDocsUrl = (docsUrl !== undefined || docs_url !== undefined)
      ? ((docsUrl ?? docs_url) ? String(docsUrl ?? docs_url).trim() : null)
      : undefined;
    const resolvedInstallUrl = (installUrl !== undefined || install_url !== undefined)
      ? ((installUrl ?? install_url) ? String(installUrl ?? install_url).trim() : null)
      : undefined;

    const updated = await prisma.addon.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: String(name).trim() }),
        slug: cleanSlug,
        ...(tagline !== undefined && { tagline: tagline ? String(tagline).trim() : null }),
        ...(description !== undefined && { description: description ? String(description).trim() : null }),
        ...(resolvedLongDesc !== undefined && { longDescription: resolvedLongDesc }),
        ...(category !== undefined && { category: String(category).trim() }),
        ...(resolvedPrice !== undefined && { priceMonthly: resolvedPrice }),
        ...(icon !== undefined && { icon: icon ? String(icon).trim() : null }),
        ...(screenshots !== undefined && { screenshots: Array.isArray(screenshots) ? screenshots : [] }),
        ...(features !== undefined && { features: Array.isArray(features) ? features : [] }),
        ...(developer !== undefined && { developer: developer ? String(developer).trim() : null }),
        ...(version !== undefined && { version: version ? String(version).trim() : "1.0.0" }),
        ...(resolvedDocsUrl !== undefined && { docsUrl: resolvedDocsUrl }),
        ...(galleryVideo !== undefined && { galleryVideo: galleryVideo ? String(galleryVideo).trim() : null }),
        ...(resolvedInstallUrl !== undefined && { installUrl: resolvedInstallUrl }),
        ...(featured !== undefined && { featured: Boolean(featured) }),
        ...(status !== undefined && { status }),
      },
    });

    const formatted = {
      ...updated,
      priceMonthly: Number(updated.priceMonthly) || 0,
      price_monthly: Number(updated.priceMonthly) || 0,
      longDescription: updated.longDescription ?? null,
      long_description: updated.longDescription ?? null,
      installUrl: updated.installUrl ?? null,
      install_url: updated.installUrl ?? null,
      docsUrl: updated.docsUrl ?? null,
      docs_url: updated.docsUrl ?? null,
      features: Array.isArray(updated.features) ? updated.features : [],
      screenshots: Array.isArray(updated.screenshots) ? updated.screenshots : [],
    };

    invalidateCmsAddonsCache(existing.slug);
    invalidateAuthCache();
    if (status !== undefined && status !== existing.status) {
      await prisma.auditLog.create({
        data: {
          tenantId: null,
          actorId: req.user?.userId || null,
          actorEmail: req.user?.email || "super_admin",
          action: "SUPER_ADMIN_PLATFORM_ADDON_STATUS_CHANGED",
          entityType: "Addon",
          entityId: updated.id,
          ipAddress: req.ip || null,
          beforeJson: { slug: existing.slug, status: existing.status },
          afterJson: { slug: updated.slug, status: updated.status },
        },
      }).catch(() => {});
    }
    return res.json(formatted);
  } catch (err: any) {
    console.error("[super/addons update error]:", err);
    return res.status(500).json({ error: err.message || "Failed to update addon" });
  }
});

// DELETE /api/super/addons/:id
superRouter.delete("/addons/:id", requireAuth, requireAdminOrSuper, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const existing = await prisma.addon.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Addon not found", code: "NOT_FOUND" });
    }

    // Check if referenced by tenant entitlements
    const entitlementCount = await prisma.tenantAddon.count({
      where: { addonSlug: existing.slug },
    });

    if (entitlementCount > 0) {
      // Soft-archive to preserve historical commercial entitlements
      const archived = await prisma.addon.update({
        where: { id },
        data: { status: "archived" },
      });
      invalidateCmsAddonsCache(existing.slug);
      return res.json({
        success: true,
        archived: true,
        message: `Addon '${existing.name}' is referenced by ${entitlementCount} tenant entitlement(s). Archived instead of hard-deleted to preserve historical audit trail.`,
        addon: archived,
      });
    }

    await prisma.addon.delete({ where: { id } });
    invalidateCmsAddonsCache(existing.slug);
    return res.json({ success: true, message: `Addon '${existing.name}' removed from catalog.` });
  } catch (err: any) {
    console.error("[super/addons delete error]:", err);
    return res.status(500).json({ error: err.message || "Failed to delete addon" });
  }
});

// Helper for Addon Version History & Changelog storage
export type AddonReleaseRecord = {
  id: string;
  addonId: string;
  addonSlug: string;
  version: string;
  previousVersion: string | null;
  changeSummary: string;
  releaseNotes: string | null;
  isPublic: boolean;
  actorEmail: string | null;
  metadataDiff: Record<string, any> | null;
  createdAt: string;
};

async function getStoredAddonReleases(addonSlug: string): Promise<AddonReleaseRecord[]> {
  const pageSlug = `system-addon-releases-${addonSlug}`;
  try {
    const page = await prisma.cmsPage.findUnique({ where: { slug: pageSlug } });
    if (page?.content && Array.isArray((page.content as any).releases)) {
      return (page.content as any).releases;
    }
  } catch {}
  return [];
}

async function saveAddonReleases(addonSlug: string, addonName: string, releases: AddonReleaseRecord[]) {
  const pageSlug = `system-addon-releases-${addonSlug}`;
  await prisma.cmsPage.upsert({
    where: { slug: pageSlug },
    create: {
      slug: pageSlug,
      title: `Release History for ${addonName}`,
      content: { releases },
      published: true,
    },
    update: {
      content: { releases },
      updatedAt: new Date(),
    },
  });
  return releases;
}

// GET /api/super/addons/:slug/releases
superRouter.get("/addons/:slug/releases", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { slug } = req.params;
    const addon = await prisma.addon.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
    });
    if (!addon) {
      return res.status(404).json({ error: "Addon not found", code: "NOT_FOUND" });
    }

    const releases = await getStoredAddonReleases(addon.slug);
    const sorted = [...releases].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return res.json({
      addonId: addon.id,
      addonSlug: addon.slug,
      addonName: addon.name,
      currentVersion: addon.version || "1.0.0",
      totalReleases: sorted.length,
      releases: sorted,
    });
  } catch (err: any) {
    console.error("[super/addons/:slug/releases get error]:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch addon release history" });
  }
});

// POST /api/super/addons/:slug/releases
superRouter.post("/addons/:slug/releases", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { slug } = req.params;
    const { version, changeSummary, releaseNotes, isPublic = true, metadataDiff } = req.body;

    if (!version || typeof version !== "string" || !version.trim()) {
      return res.status(400).json({
        error: "A valid version string (e.g. '2.4.1') is required.",
        code: "VALIDATION_FAILED",
      });
    }

    const trimmedVersion = version.trim().replace(/^v/i, "");
    // Validate semantic version format (e.g. 1.0.0 or 2.4.1)
    const semverRegex = /^\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/;
    if (!semverRegex.test(trimmedVersion)) {
      return res.status(400).json({
        error: `Version '${version}' is not a valid semantic version (expected format: X.Y.Z, e.g. 1.2.0).`,
        code: "INVALID_SEMVER",
      });
    }

    if (!changeSummary || typeof changeSummary !== "string" || !changeSummary.trim()) {
      return res.status(400).json({
        error: "A change summary is required for a new release.",
        code: "VALIDATION_FAILED",
      });
    }

    const addon = await prisma.addon.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
    });
    if (!addon) {
      return res.status(404).json({ error: "Addon not found", code: "NOT_FOUND" });
    }

    const existingReleases = await getStoredAddonReleases(addon.slug);
    if (existingReleases.some((r) => r.version.toLowerCase() === trimmedVersion.toLowerCase())) {
      return res.status(409).json({
        error: `Release version '${trimmedVersion}' already exists for add-on '${addon.name}'. Historical releases are immutable.`,
        code: "VERSION_EXISTS",
      });
    }

    const newRelease: AddonReleaseRecord = {
      id: crypto.randomUUID(),
      addonId: addon.id,
      addonSlug: addon.slug,
      version: trimmedVersion,
      previousVersion: addon.version ? String(addon.version).replace(/^v/i, "") : null,
      changeSummary: changeSummary.trim(),
      releaseNotes: releaseNotes ? String(releaseNotes).trim() : null,
      isPublic: Boolean(isPublic),
      actorEmail: req.user?.email || (req.user as any)?.id || "system",
      metadataDiff: metadataDiff && typeof metadataDiff === "object" ? metadataDiff : null,
      createdAt: new Date().toISOString(),
    };

    // Atomically update addon record's version
    await prisma.addon.update({
      where: { id: addon.id },
      data: { version: trimmedVersion },
    });

    const updatedReleases = [newRelease, ...existingReleases];
    await saveAddonReleases(addon.slug, addon.name, updatedReleases);
    invalidateCmsAddonsCache(addon.slug);

    return res.status(201).json({
      success: true,
      release: newRelease,
      currentVersion: trimmedVersion,
      releases: updatedReleases,
      message: `Version v${trimmedVersion} published successfully for ${addon.name}.`,
    });
  } catch (err: any) {
    console.error("[super/addons/:slug/releases create error]:", err);
    return res.status(500).json({ error: err.message || "Failed to publish addon version" });
  }
});

// ==========================================
// 2.5 SUPER ADMIN TENANT ADD-ON ASSIGNMENT & INTEGRATIONS (Phase A4.3)
// ==========================================

// GET /api/super/tenants/:id/addons (List Catalog Add-ons & Tenant Assignments)
superRouter.get("/tenants/:id/addons", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const tenant = await prisma.tenant.findUnique({
      where: { id },
      include: {
        subscription: {
          include: { plan: true },
        },
      },
    });

    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
    }

    const currentSub = tenant.subscription;
    const planName = currentSub?.plan?.name || (tenant as any).plan || "Standard";

    // Ensure all canonical wave add-ons are available in the Addon table
    await UnifiedCatalogService.ensureCanonicalAddonsInDb().catch(() => {});

    // 1. Fetch all catalog add-ons (excluding retired legacy mail add-ons moved to IMAP/POP)
    const catalogAddons = await prisma.addon.findMany({
      where: { slug: { notIn: ["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"] } },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        category: true,
        tagline: true,
        description: true,
        status: true,
        priceMonthly: true,
        icon: true,
        developer: true,
        version: true,
        features: true,
        installUrl: true,
        createdAt: true,
      },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    // 2. Fetch tenant's active and historical add-on entitlements
    // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /tenants/:id/addons integrity
    const tenantEntitlements = await prisma.tenantAddon.findMany({
      where: { tenantId: id },
    });

    // 3. Format assignments with source classification
    const assignments = tenantEntitlements.map((e) => {
      const catalogItem = catalogAddons.find((c) => c.slug === e.addonSlug);
      const feat: any = e.features && typeof e.features === "object" ? e.features : {};

      let source: "MANUAL_ASSIGNMENT" | "PURCHASED" | "PLAN_INCLUDED" = "MANUAL_ASSIGNMENT";
      if (feat.source === "PLAN_INCLUDED" || e.plan === "plan_included") {
        source = "PLAN_INCLUDED";
      } else if (feat.source === "PURCHASED" || (e.plan === "standard" && feat.source !== "MANUAL_ASSIGNMENT")) {
        source = "PURCHASED";
      } else {
        source = "MANUAL_ASSIGNMENT";
      }

      const isManual = source === "MANUAL_ASSIGNMENT";
      const canRevoke = isManual && e.status === "active";

      return {
        id: e.id,
        addonSlug: e.addonSlug,
        name: catalogItem?.name || e.addonSlug,
        category: catalogItem?.category || "General",
        icon: catalogItem?.icon || null,
        route: catalogItem?.installUrl || `/addons/${e.addonSlug}`,
        status: e.status,
        platformStatus: catalogItem?.status || "active",
        superAdminOverride: (e as any).superAdminOverride || "inherit",
        superAdminOverrideReason: (e as any).superAdminOverrideReason || null,
        superAdminUpdatedAt: (e as any).superAdminUpdatedAt || null,
        plan: e.plan,
        source,
        isManual,
        canRevoke,
        canOverride: true,
        assignedBy: feat.assignedBy || null,
        assignedAt: feat.assignedAt || e.createdAt,
        trialEndsAt: e.trialEndsAt,
        renewsAt: e.renewsAt,
        createdAt: e.createdAt,
        updatedAt: e.updatedAt,
      };
    });

    return res.json({
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        plan: (tenant as any).plan || currentSub?.plan?.name || "standard",
        subscriptionPlan: planName,
        status: (tenant as any).status || currentSub?.status || "active",
      },
      catalogAddons: catalogAddons.map((a) => ({
        ...a,
        route: a.installUrl || `/addons/${a.slug}`,
        priceMonthly: Number(a.priceMonthly) || 0,
        features: Array.isArray(a.features) ? a.features : [],
      })),
      assignments,
    });
  } catch (err: any) {
    console.error("[super/tenants/:id/addons get error]:", err);
    return res.status(500).json({ error: err.message || "Failed to load tenant add-ons" });
  }
});

// POST /api/super/tenants/:id/addons/:addonSlug/assign (Manual Add-on Grant)
superRouter.post("/tenants/:id/addons/:addonSlug/assign", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id, addonSlug } = req.params;
    const { reason = "Administrative grant", plan = "manual_assignment" } = req.body;

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
    }

    let addon = await prisma.addon.findUnique({ where: { slug: addonSlug } });
    if (!addon) {
      const canonical = findCanonicalProduct(addonSlug);
      if (canonical) {
        addon = await prisma.addon.create({
          data: {
            name: canonical.name,
            slug: canonical.slug,
            description: canonical.description,
            category: canonical.category,
            version: canonical.version,
            status: "active",
            priceMonthly: 0,
            features: canonical.features,
          },
        });
      } else {
        return res.status(404).json({ error: `Add-on with slug '${addonSlug}' not found in catalog.`, code: "ADDON_NOT_FOUND" });
      }
    }

    if (addon.status === "archived") {
      return res.status(400).json({
        error: `Cannot assign archived add-on '${addon.name}'. Unarchive or restore it in the catalog first.`,
        code: "ARCHIVED_ADDON",
      });
    }

    // Check existing entitlement
    const existing = await prisma.tenantAddon.findUnique({
      where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
    });

    if (existing && existing.status === "active") {
      return res.status(200).json({
        success: true,
        alreadyActive: true,
        message: `Add-on '${addon.name}' is already actively assigned to workspace '${tenant.name}'.`,
        entitlement: existing,
      });
    }

    const now = new Date();
    const existingFeat = existing?.features && typeof existing.features === "object" ? (existing.features as any) : {};

    const [entitlement] = await prisma.$transaction([
      prisma.tenantAddon.upsert({
        where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
        create: {
          tenantId: id,
          addonSlug,
          status: "active",
          plan: plan || "manual_assignment",
          superAdminOverride: "inherit",
          features: {
            ...existingFeat,
            source: "MANUAL_ASSIGNMENT",
            assignedBy: req.user?.email || "super_admin",
            assignedAt: now.toISOString(),
            reason,
          },
        },
        update: {
          status: "active",
          plan: plan || "manual_assignment",
          superAdminOverride: "inherit",
          superAdminOverrideReason: null,
          features: {
            ...existingFeat,
            source: "MANUAL_ASSIGNMENT",
            assignedBy: req.user?.email || "super_admin",
            assignedAt: now.toISOString(),
            reason,
          },
        },
      }),
      prisma.auditLog.create({
        data: {
          tenantId: id,
          actorId: req.user?.userId || null,
          actorEmail: req.user?.email || "super_admin",
          action: "SUPER_ADMIN_ADDON_ASSIGNED",
          entityType: "TenantAddon",
          entityId: addon.id,
          ipAddress: req.ip || null,
          userAgent: req.headers["user-agent"] ? String(req.headers["user-agent"]).slice(0, 255) : null,
          afterJson: {
            addonSlug,
            addonName: addon.name,
            workspaceName: tenant.name,
            reason,
            assignedBy: req.user?.email || "super_admin",
            timestamp: now.toISOString(),
          },
        },
      }),
    ]);

    invalidateAuthCache(undefined, id);
    invalidateCmsAddonsCache(addonSlug);
    broadcastToTenant(id, "addon:entitlement_updated", { addonSlug, action: "assigned" });

    return res.status(200).json({
      success: true,
      message: `Add-on '${addon.name}' successfully assigned to workspace '${tenant.name}'.`,
      entitlement,
    });
  } catch (err: any) {
    console.error("[super/tenants/:id/addons/:addonSlug/assign error]:", err);
    return res.status(500).json({ error: err.message || "Failed to assign add-on" });
  }
});

// PUT /api/super/tenants/:id/addons/:addonSlug/override (Non-destructive Org-level Add-on Control)
// Disables or restores ANY add-on (including PURCHASED and PLAN_INCLUDED) without deleting
// subscription records, purchase history, config, or audit logs.
superRouter.put("/tenants/:id/addons/:addonSlug/override", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id, addonSlug } = req.params;
    const { override, reason } = req.body as {
      override?: "inherit" | "force_disabled" | "force_enabled";
      reason?: string;
    };

    if (!override || !["inherit", "force_disabled", "force_enabled"].includes(override)) {
      return res.status(400).json({
        error: "override must be one of 'inherit', 'force_disabled', or 'force_enabled'",
        code: "INVALID_OVERRIDE",
      });
    }

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
    }

    const existing = await prisma.tenantAddon.findUnique({
      where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
    });

    const now = new Date();
    const actorEmail = req.user?.email || "super_admin";
    const actorId = req.user?.userId || null;
    const prevOverride = (existing as any)?.superAdminOverride || "inherit";

    const updated = existing
      ? await prisma.tenantAddon.update({
          where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
          data: {
            superAdminOverride: override,
            superAdminOverrideReason: reason ?? (override === "inherit" ? null : (existing as any).superAdminOverrideReason),
            superAdminUpdatedBy: actorId,
            superAdminUpdatedAt: now,
          },
        })
      : await prisma.tenantAddon.create({
          data: {
            tenantId: id,
            addonSlug,
            status: override === "force_enabled" ? "active" : "active",
            plan: "plan_included",
            superAdminOverride: override,
            superAdminOverrideReason: reason || null,
            superAdminUpdatedBy: actorId,
            superAdminUpdatedAt: now,
            features: {
              source: "PLAN_INCLUDED",
              overrideInitializedBy: actorEmail,
              overrideInitializedAt: now.toISOString(),
            },
          },
        });

    await prisma.auditLog.create({
      data: {
        tenantId: id,
        actorId,
        actorEmail,
        action:
          override === "force_disabled"
            ? "SUPER_ADMIN_ORG_ADDON_DISABLED"
            : override === "force_enabled"
              ? "SUPER_ADMIN_ORG_ADDON_ENABLED"
              : "SUPER_ADMIN_ORG_ADDON_RESTORED",
        entityType: "TenantAddon",
        entityId: updated.id,
        ipAddress: req.ip || null,
        beforeJson: {
          addonSlug,
          superAdminOverride: prevOverride,
          status: existing?.status || null,
          plan: existing?.plan || null,
        },
        afterJson: {
          addonSlug,
          superAdminOverride: override,
          status: updated.status,
          plan: updated.plan,
          reason: reason || null,
        },
      },
    }).catch(() => {});

    invalidateAuthCache(undefined, id);
    invalidateCmsAddonsCache(addonSlug);
    broadcastToTenant(id, "addon:entitlement_updated", {
      addonSlug,
      superAdminOverride: override,
    });

    return res.json({
      success: true,
      message:
        override === "force_disabled"
          ? `Add-on '${addonSlug}' non-destructively disabled for '${tenant.name}'.`
          : override === "force_enabled"
            ? `Add-on '${addonSlug}' enabled for '${tenant.name}'.`
            : `Add-on '${addonSlug}' restored to subscription/plan entitlement for '${tenant.name}'.`,
      entitlement: updated,
    });
  } catch (err: any) {
    console.error("[super/tenants/:id/addons/:addonSlug/override error]:", err);
    return res.status(500).json({ error: err.message || "Failed to update organization add-on override" });
  }
});

// POST /api/super/tenants/:id/addons/:addonSlug/revoke (Manual Add-on Revocation)
superRouter.post("/tenants/:id/addons/:addonSlug/revoke", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id, addonSlug } = req.params;
    const { reason = "Revoked by Super Admin" } = req.body;

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
    }

    let addon = await prisma.addon.findUnique({ where: { slug: addonSlug } });
    if (!addon) {
      const canonical = findCanonicalProduct(addonSlug);
      if (canonical) {
        addon = await prisma.addon.create({
          data: {
            name: canonical.name,
            slug: canonical.slug,
            description: canonical.description,
            category: canonical.category,
            version: canonical.version,
            status: "active",
            priceMonthly: 0,
            features: canonical.features,
          },
        });
      } else {
        return res.status(404).json({ error: `Add-on with slug '${addonSlug}' not found in catalog.`, code: "ADDON_NOT_FOUND" });
      }
    }

    const existing = await prisma.tenantAddon.findUnique({
      where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
    });

    if (!existing || existing.status !== "active") {
      return res.status(400).json({
        error: `No active assignment found for add-on '${addon.name}' in workspace '${tenant.name}'.`,
        code: "NO_ACTIVE_ASSIGNMENT",
      });
    }

    // Protect commercial purchase and plan-included entitlements
    const feat: any = existing.features && typeof existing.features === "object" ? existing.features : {};
    const isPurchased = feat.source === "PURCHASED" || (existing.plan === "standard" && feat.source !== "MANUAL_ASSIGNMENT");
    const isPlanIncluded = feat.source === "PLAN_INCLUDED" || existing.plan === "plan_included";

    if (isPurchased || isPlanIncluded) {
      return res.status(400).json({
        error: `Cannot revoke a ${isPurchased ? "commercially purchased" : "plan-included"} add-on entitlement via manual revocation. Use subscription or billing management.`,
        code: "PURCHASED_ENTITLEMENT_PROTECTED",
      });
    }

    const now = new Date();
    const updatedFeat = {
      ...feat,
      revokedBy: req.user?.email || "super_admin",
      revokedAt: now.toISOString(),
      revokeReason: reason,
    };

    const [updated] = await prisma.$transaction([
      prisma.tenantAddon.update({
        where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
        data: {
          status: "cancelled",
          features: updatedFeat,
        },
      }),
      prisma.auditLog.create({
        data: {
          tenantId: id,
          actorId: req.user?.userId || null,
          actorEmail: req.user?.email || "super_admin",
          action: "SUPER_ADMIN_ADDON_REVOKED",
          entityType: "TenantAddon",
          entityId: existing.id,
          ipAddress: req.ip || null,
          userAgent: req.headers["user-agent"] ? String(req.headers["user-agent"]).slice(0, 255) : null,
          beforeJson: {
            addonSlug,
            status: existing.status,
            plan: existing.plan,
          },
          afterJson: {
            addonSlug,
            addonName: addon.name,
            workspaceName: tenant.name,
            status: "cancelled",
            reason,
            revokedBy: req.user?.email || "super_admin",
            timestamp: now.toISOString(),
          },
        },
      }),
    ]);

    invalidateAuthCache(undefined, id);
    invalidateCmsAddonsCache(addonSlug);
    broadcastToTenant(id, "addon:entitlement_updated", { addonSlug, action: "revoked" });

    return res.status(200).json({
      success: true,
      message: `Add-on '${addon.name}' successfully revoked for workspace '${tenant.name}'.`,
      entitlement: updated,
    });
  } catch (err: any) {
    console.error("[super/tenants/:id/addons/:addonSlug/revoke error]:", err);
    return res.status(500).json({ error: err.message || "Failed to revoke add-on" });
  }
});

// GET /api/super/tenants/:id/addons/integrations-status (Safe Readiness & Config Status)
superRouter.get("/tenants/:id/addons/integrations-status", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id: tenantId } = req.params;

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
    }

    // Query active entitlements
    // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /tenants/:id/addons/integrations-status integrity
    const entitlements = await prisma.tenantAddon.findMany({
      where: { tenantId, status: "active" },
    });
    const activeSlugs = new Set(entitlements.map((e) => e.addonSlug));

    // Inspect real configurations for the 6 target integrations safely (ZERO credential leakage)
    const [wooPage, shopifyPage, razorpayPage, waPage, gSuitePage, tallyPage] = await Promise.all([
      prisma.cmsPage.findUnique({ where: { slug: `tenant-${tenantId}-woocommerce-settings` } }),
      prisma.cmsPage.findUnique({ where: { slug: `tenant-${tenantId}-shopify-stores` } }),
      prisma.cmsPage.findUnique({ where: { slug: `system-razorpay-${tenantId}` } }),
      prisma.cmsPage.findUnique({ where: { slug: `whatsapp-alerts-config-${tenantId}` } }),
      prisma.cmsPage.findUnique({ where: { slug: `system-google-workspace-${tenantId}` } }),
      prisma.cmsPage.findUnique({ where: { slug: `tenant-${tenantId}-tally-settings` } }),
    ]);

    // 1. WooCommerce
    const wooContent: any = wooPage?.content && typeof wooPage.content === "object" ? wooPage.content : {};
    const wooConfigured = Boolean(wooContent.store_url && (wooContent.consumer_key || wooContent.wp_username));

    // 2. Shopify
    const shopifyContent: any = shopifyPage?.content && typeof shopifyPage.content === "object" ? shopifyPage.content : {};
    const shopifyStores = Array.isArray(shopifyContent.stores) ? shopifyContent.stores : [];
    const shopifyConfigured = shopifyStores.length > 0;

    // 3. Razorpay
    const razorpayContent: any = razorpayPage?.content && typeof razorpayPage.content === "object" ? razorpayPage.content : {};
    const razorpayConfigured = Boolean(razorpayContent.keyId);

    // 4. WhatsApp
    const waContent: any = waPage?.content && typeof waPage.content === "object" ? waPage.content : {};
    const waConfigured = Boolean(waContent.phoneNumberId && waContent.apiKey);

    // 5. Tally Importer
    const tallyContent: any = tallyPage?.content && typeof tallyPage.content === "object" ? tallyPage.content : {};
    const tallyConfigured = Boolean(tallyContent.enabled || tallyContent.companyName || tallyContent.serverUrl);

    // 6. Google Workspace
    const gSuiteContent: any = gSuitePage?.content && typeof gSuitePage.content === "object" ? gSuitePage.content : {};
    const gAccounts = Array.isArray(gSuiteContent.connectedAccounts) ? gSuiteContent.connectedAccounts : [];
    const gSuiteConfigured = gAccounts.length > 0;

    const integrations = [
      {
        slug: "woocommerce-sync",
        name: "WooCommerce Sync",
        category: "Integrations",
        readinessStatus: wooConfigured ? "IMPLEMENTED_AND_CONFIGURED" : "IMPLEMENTED_UNCONFIGURED",
        isAssigned: activeSlugs.has("woocommerce-sync"),
        isConfigured: wooConfigured,
        statusMessage: wooConfigured
          ? "Configured: Connected to store " + (wooContent.store_url || "")
          : "Configuration required: Provide WooCommerce Store URL and Consumer REST API credentials.",
        configurationSummary: {
          hasStoreUrl: Boolean(wooContent.store_url),
          hasCredentials: Boolean(wooContent.consumer_key || wooContent.wp_username),
          connectionStatus: wooContent.last_connection_status || "unknown",
          lastSyncAt: wooContent.last_sync_at || null,
        },
      },
      {
        slug: "shopify-sync",
        name: "Shopify Sync",
        category: "Integrations",
        readinessStatus: shopifyConfigured ? "IMPLEMENTED_AND_CONFIGURED" : "IMPLEMENTED_UNCONFIGURED",
        isAssigned: activeSlugs.has("shopify-sync"),
        isConfigured: shopifyConfigured,
        statusMessage: shopifyConfigured
          ? `Configured: ${shopifyStores.length} Shopify store(s) linked.`
          : "Configuration required: Connect Shopify store domain and Admin API Access Token.",
        configurationSummary: {
          storeCount: shopifyStores.length,
          hasStores: shopifyConfigured,
        },
      },
      {
        slug: "razorpay-gateway",
        name: "Razorpay Gateway",
        category: "Payments",
        readinessStatus: razorpayConfigured ? "IMPLEMENTED_AND_CONFIGURED" : "IMPLEMENTED_UNCONFIGURED",
        isAssigned: activeSlugs.has("razorpay-gateway"),
        isConfigured: razorpayConfigured,
        statusMessage: razorpayConfigured
          ? "Configured: Tenant Razorpay merchant credentials active."
          : "Configuration required: Configure tenant Razorpay Key ID and Secret in payment settings.",
        configurationSummary: {
          hasKeyId: Boolean(razorpayContent.keyId),
          hasWebhookSecret: Boolean(razorpayContent.webhookSecret),
          mode: razorpayContent.keyId?.startsWith("rzp_live") ? "live" : razorpayContent.keyId ? "test" : "unconfigured",
        },
      },
      {
        slug: "whatsapp-alerts",
        name: "WhatsApp Alerts",
        category: "Communication",
        readinessStatus: waConfigured ? "IMPLEMENTED_AND_CONFIGURED" : "IMPLEMENTED_UNCONFIGURED",
        isAssigned: activeSlugs.has("whatsapp-alerts"),
        isConfigured: waConfigured,
        statusMessage: waConfigured
          ? "Configured: Meta Cloud API connection active."
          : "Configuration required: Enter Meta Cloud API Phone Number ID and Bearer Token.",
        configurationSummary: {
          hasPhoneId: Boolean(waContent.phoneNumberId),
          hasToken: Boolean(waContent.apiKey),
        },
      },
      {
        slug: "tally-importer",
        name: "Tally Importer",
        category: "Accounting",
        readinessStatus: "PARTIALLY_IMPLEMENTED",
        isAssigned: activeSlugs.has("tally-importer"),
        isConfigured: true,
        statusMessage: "Operational: File-based XML/CSV parsing and Chart of Accounts ingestion operational.",
        configurationSummary: {
          mode: "FILE_BASED_IMPORT",
          bidirectionalSync: false,
        },
      },
      {
        slug: "google-workspace-integration",
        name: "Google Workspace Integration",
        category: "Integrations",
        readinessStatus: gSuiteConfigured ? "IMPLEMENTED_AND_CONFIGURED" : "IMPLEMENTED_UNCONFIGURED",
        isAssigned: activeSlugs.has("google-workspace-integration") || activeSlugs.has("google-workspace"),
        isConfigured: gSuiteConfigured,
        statusMessage: gSuiteConfigured
          ? `Configured: ${gAccounts.length} Google account(s) authorized.`
          : "Configuration required: Complete Google OAuth 2.0 workspace authorization.",
        configurationSummary: {
          connectedAccountsCount: gAccounts.length,
          hasConnectedAccount: gSuiteConfigured,
        },
      },
    ];

    return res.json({
      tenantId,
      integrations,
    });
  } catch (err: any) {
    console.error("[super/tenants/:id/addons/integrations-status error]:", err);
    return res.status(500).json({ error: err.message || "Failed to load integrations status" });
  }
});

// POST /api/super/tenants/:id/addons/:addonSlug/toggle (Backward compatible legacy toggle)
superRouter.post("/tenants/:id/addons/:addonSlug/toggle", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id, addonSlug } = req.params;
    const { enabled } = req.body;

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) return res.status(404).json({ error: "Tenant workspace not found." });

    const newStatus = enabled === false ? "cancelled" : "active";

    // Same commercial protection as /revoke: purchased or plan-included entitlements can't be
    // cancelled through the legacy toggle (prevents bypassing billing/subscription management).
    if (newStatus === "cancelled") {
      const current = await prisma.tenantAddon.findUnique({
        where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
      });
      if (current) {
        const feat: any = current.features && typeof current.features === "object" ? current.features : {};
        const isPurchased = feat.source === "PURCHASED" || (current.plan === "standard" && feat.source !== "MANUAL_ASSIGNMENT");
        const isPlanIncluded = feat.source === "PLAN_INCLUDED" || current.plan === "plan_included";
        if (isPurchased || isPlanIncluded) {
          return res.status(400).json({
            error: `Cannot disable a ${isPurchased ? "commercially purchased" : "plan-included"} add-on entitlement via manual toggle. Use subscription or billing management.`,
            code: "PURCHASED_ENTITLEMENT_PROTECTED",
          });
        }
      }
    }

    const [entitlement] = await prisma.$transaction([
      prisma.tenantAddon.upsert({
        where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
        create: {
          tenantId: id,
          addonSlug,
          status: newStatus,
          plan: "super_admin_override",
          features: {
            source: "MANUAL_ASSIGNMENT",
            assignedBy: req.user?.email || "super_admin",
            assignedAt: new Date().toISOString(),
          },
        },
        update: {
          status: newStatus,
          features: {
            source: "MANUAL_ASSIGNMENT",
            assignedBy: req.user?.email || "super_admin",
            updatedAt: new Date().toISOString(),
          },
        },
      }),
      prisma.auditLog.create({
        data: {
          tenantId: id,
          actorId: req.user?.userId || null,
          actorEmail: req.user?.email || "super_admin",
          action: newStatus === "active" ? "SUPER_ADMIN_ADDON_ASSIGNED" : "SUPER_ADMIN_ADDON_REVOKED",
          entityType: "TenantAddon",
          ipAddress: req.ip || null,
          afterJson: {
            addonSlug,
            status: newStatus,
            plan: "super_admin_override",
            actor: req.user?.email,
          },
        },
      }),
    ]);

    invalidateAuthCache(undefined, id);
    invalidateCmsAddonsCache(addonSlug);
    broadcastToTenant(id, "addon:updated", { addonSlug, status: newStatus });

    return res.json({
      success: true,
      message: `Addon ${addonSlug} ${newStatus === "active" ? "enabled" : "disabled"} for workspace ${tenant.name}.`,
      entitlement,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to toggle tenant addon." });
  }
});

// ==========================================
// 3. SUPER ADMIN PLATFORM SETTINGS
// ==========================================

// GET /api/super/settings
superRouter.get("/settings", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const page = await prisma.cmsPage.findUnique({
      where: { slug: "system-platform-settings" },
    });

    const defaultSettings = {
      platformName: "Master ERP & HRMS Cloud",
      platformUrl: process.env.PLATFORM_CANONICAL_URL || process.env.VITE_API_URL || getRootUrl(),
      defaultCurrency: "INR",
      currencySymbol: "₹",
      defaultTimezone: "Asia/Kolkata",
      defaultLanguage: "en",
      allowRegistration: true,
      enableEmailVerification: false,
      enableTwoFactor: true,
    };

    const brandingRes = await SettingsService.getGroup("branding", "PLATFORM").catch(() => null);
    const brandingValues = brandingRes?.values || {};
    const mediaUrls = brandingRes?.mediaUrls || {};

    const merged = {
      ...defaultSettings,
      ...redactPlatformSettingsContent((page?.content as any) || {}),
      ...(brandingValues["branding.app_name"] ? { appName: brandingValues["branding.app_name"] } : {}),
      ...(brandingValues["branding.support_email"] ? { supportEmail: brandingValues["branding.support_email"] } : {}),
      ...(brandingValues["branding.primary_color"] ? { primaryThemeColor: brandingValues["branding.primary_color"] } : {}),
      ...(brandingValues["branding.footer_text"] ? { footerText: brandingValues["branding.footer_text"] } : {}),
      ...(brandingValues["branding.logo_light_id"] ? { logoLightId: brandingValues["branding.logo_light_id"] } : {}),
      ...(brandingValues["branding.logo_dark_id"] ? { logoDarkId: brandingValues["branding.logo_dark_id"] } : {}),
      ...(brandingValues["branding.favicon_id"] ? { faviconId: brandingValues["branding.favicon_id"] } : {}),
      ...(mediaUrls["branding.logo_light_id"] ? { logoLightUrl: mediaUrls["branding.logo_light_id"] } : {}),
      ...(mediaUrls["branding.logo_dark_id"] ? { logoDarkUrl: mediaUrls["branding.logo_dark_id"] } : {}),
      ...(mediaUrls["branding.favicon_id"] ? { faviconUrl: mediaUrls["branding.favicon_id"] } : {}),
    };

    return res.json(merged);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch platform settings" });
  }
});

// PUT /api/super/settings
superRouter.put("/settings", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const content = req.body;
    if (!content || typeof content !== "object" || Array.isArray(content)) {
      return res.status(400).json({ error: "Settings payload must be a JSON object." });
    }
    const existingPage = await prisma.cmsPage.findUnique({
      where: { slug: "system-platform-settings" },
      select: { content: true },
    });
    const sanitizedContent = stripSecretsFromPlatformCmsContent(
      content as Record<string, any>,
      (existingPage?.content as Record<string, any>) || null
    );

    const page = await prisma.cmsPage.upsert({
      where: { slug: "system-platform-settings" },
      create: {
        slug: "system-platform-settings",
        title: "Global Platform Settings",
        content: sanitizedContent,
        updatedBy: req.user!.userId,
      },
      update: {
        content: sanitizedContent,
        updatedBy: req.user!.userId,
      },
    });

    if (content && typeof content === "object") {
      try {
        const toSet: Record<string, any> = {};
        if (content.appName) toSet["branding.app_name"] = content.appName;
        if (content.supportEmail) toSet["branding.support_email"] = content.supportEmail;
        if (content.primaryThemeColor || content.primaryColor) {
          toSet["branding.primary_color"] = content.primaryThemeColor || content.primaryColor;
        }
        if (content.footerText) toSet["branding.footer_text"] = content.footerText;
        if (content.logoLightId !== undefined) toSet["branding.logo_light_id"] = content.logoLightId;
        if (content.logoDarkId !== undefined) toSet["branding.logo_dark_id"] = content.logoDarkId;
        if (content.faviconId !== undefined) toSet["branding.favicon_id"] = content.faviconId;

        if (Object.keys(toSet).length > 0) {
          await SettingsService.setMany(toSet, "PLATFORM", null, req.user?.userId || null);
        }
      } catch (syncErr) {
        console.error("Failed to sync super /settings to SettingsService:", syncErr);
      }
    }

    invalidateMaintenanceCache();
    await writeSuperAuditLog(req, {
      action: "platform_settings.update",
      entityType: "CmsPage",
      entityId: "system-platform-settings",
      after: { keysUpdated: Object.keys(sanitizedContent) },
    });

    return res.json({ success: true, message: "Platform settings saved successfully", settings: redactPlatformSettingsContent(page.content as any) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save platform settings" });
  }
});

// ==========================================
// ==========================================
// ==========================================
// 4. PLATFORM PURCHASE TRANSACTIONS (REAL POSTGRESQL DB)
// ==========================================
superRouter.get("/transactions", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const {
      status,
      paymentMethod,
      search,
      startDate,
      endDate,
      sortBy,
      page = "1",
      pageSize = "10",
      limit,
      export: isExport,
    } = req.query;

    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(String(limit || pageSize), 10) || 10));

    // 1. Fetch real BillingInvoice, PaymentGatewayTransaction, and CMS Bank Transfers from DB
    const [invoices, rawTxns, monetizationPage] = await Promise.all([
      prisma.billingInvoice.findMany({
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              logoUrl: true,
              profiles: {
                select: { email: true, fullName: true },
                take: 3,
              },
            },
          },
          subscription: {
            include: {
              plan: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      prisma.paymentGatewayTransaction.findMany({
        include: {
          tenant: {
            select: {
              id: true,
              name: true,
              slug: true,
              logoUrl: true,
              profiles: {
                select: { email: true, fullName: true },
                take: 3,
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      prisma.cmsPage.findUnique({
        where: { slug: "system-monetization-plans" },
      }),
    ]);

    let bankTransfers: any[] = [];
    if (monetizationPage?.content) {
      const c = typeof monetizationPage.content === "string" ? JSON.parse(monetizationPage.content) : monetizationPage.content;
      if (Array.isArray(c?.bankTransfers)) {
        bankTransfers = c.bankTransfers;
      }
    }

    // 2. Map BillingInvoice records with Cross-Verification
    const invoiceTransactions = await Promise.all(
      invoices.map(async (inv: any) => {
        const tenantEmail =
          inv.tenant?.profiles?.find((p: any) => p.email)?.email ||
          `billing@${inv.tenant?.slug || "master"}.com`;

        // Cross-reference any offline payment proof/evidence submitted for this invoice
        const matchingTransfer = bankTransfers.find((bt: any) =>
          (bt.invoice_id && bt.invoice_id === inv.id) ||
          (bt.invoice_no && bt.invoice_no === inv.invoiceNo) ||
          (inv.bankTransferRef && bt.reference_no && bt.reference_no.trim().toLowerCase() === inv.bankTransferRef.trim().toLowerCase())
        );

        const proofUrl = matchingTransfer?.receipt_url || null;
        const proofNotes = matchingTransfer?.notes || null;
        const proofStatus = matchingTransfer?.status || null;
        const bankTransferRef = inv.bankTransferRef || matchingTransfer?.reference_no || null;

        // Status mapping
        const rawStatus = (inv.status || "open").toLowerCase();
        let displayStatus: "Paid" | "Unpaid" | "Failed" = "Unpaid";
        if (rawStatus === "paid" || rawStatus === "success" || rawStatus === "verified") {
          displayStatus = "Paid";
        } else if (rawStatus === "failed" || rawStatus === "void" || rawStatus === "rejected") {
          displayStatus = "Failed";
        }

        // Payment method formatting & Document Classification
        const providerMapping = mapPaymentProvider(inv.paymentMethod);
        const classification = resolveDocumentClassification({
          sourceType: "billing_invoice",
          status: inv.status,
          taxAmount: Number(inv.taxAmount || 0),
        });

        const currency = inv.currency || "INR";
        const amount = Number(inv.amount) || 0;
        const invoiceNo = inv.invoiceNo || `SUB-INV-${inv.id.slice(0, 8).toUpperCase()}`;

        const verification = await crossVerifyTransaction({
          sourceType: "billing_invoice",
          id: inv.id,
          provider: inv.paymentMethod || "online_payment",
          amount,
          currency,
          status: inv.status,
          orderId: inv.gatewayOrderId || inv.invoiceNo,
          paymentId: inv.gatewayPaymentId || bankTransferRef,
          paidAt: inv.paidAt,
        });

        return {
          id: inv.id,
          invoiceId: invoiceNo,
          transactionNo: invoiceNo,
          customerName: inv.tenant?.name || "Master Enterprise ERP",
          tenantSlug: inv.tenant?.slug || "master",
          customerEmail: tenantEmail,
          companyLogo: inv.tenant?.logoUrl || null,
          amount,
          currency,
          paymentMethod: providerMapping.displayName,
          rawPaymentMethod: providerMapping.normalizedKey,
          verificationMode: getVerificationMode(inv.paymentMethod),
          verificationStatus: resolveVerificationStatus(inv.status, getVerificationMode(inv.paymentMethod)),
          classification,
          status: displayStatus,
          rawStatus,
          planName: inv.subscription?.plan?.name || "Enterprise SaaS Plan",
          billingCycle: inv.billingCycle || "monthly",
          pricingModel: inv.pricingModel || "fixed",
          billableUsers: inv.billableUsers || null,
          pricePerUser: inv.pricePerUser ? Number(inv.pricePerUser) : null,
          discountAmount: Number(inv.discountAmount || 0),
          subtotalAmount: Number(inv.subtotalAmount || inv.amount),
          taxAmount: Number(inv.taxAmount || 0),
          couponCode: inv.couponCode || null,
          gatewayPaymentId: inv.gatewayPaymentId || inv.gatewayOrderId || inv.gatewayEventId || null,
          gatewayOrderId: inv.gatewayOrderId || null,
          bankTransferRef,
          proofUrl,
          proofNotes,
          proofStatus,
          periodStart: inv.periodStart ? new Date(inv.periodStart).toISOString() : null,
          periodEnd: inv.periodEnd ? new Date(inv.periodEnd).toISOString() : null,
          paidAt: inv.paidAt ? new Date(inv.paidAt).toISOString() : null,
          verifiedAt: inv.paidAt ? new Date(inv.paidAt).toISOString() : null,
          verifiedBy: inv.status === "paid" ? (getVerificationMode(inv.paymentMethod) === "MANUAL" ? (matchingTransfer?.reviewed_by || "Super Admin") : "SYSTEM / Gateway") : null,
          rejectionReason: matchingTransfer?.rejection_reason || null,
          createdAt: inv.createdAt ? new Date(inv.createdAt).toISOString() : new Date().toISOString(),
          updatedAt: inv.updatedAt ? new Date(inv.updatedAt).toISOString() : null,
          sourceType: "billing_invoice" as const,
          verification,
        };
      })
    );

    // 3. Map PaymentGatewayTransaction records with Cross-Verification
    const gatewayTransactions = await Promise.all(
      rawTxns.map(async (tx: any) => {
        const tenantEmail =
          tx.tenant?.profiles?.find((p: any) => p.email)?.email ||
          `billing@${tx.tenant?.slug || "tenant"}.com`;

        const rawStatus = (tx.status || "pending").toLowerCase();
        let displayStatus: "Paid" | "Unpaid" | "Failed" = "Unpaid";
        if (rawStatus === "verified" || rawStatus === "success" || rawStatus === "paid" || rawStatus === "captured") {
          displayStatus = "Paid";
        } else if (rawStatus === "failed" || rawStatus === "declined") {
          displayStatus = "Failed";
        }

        const providerMapping = mapPaymentProvider(tx.provider, tx.method);
        const classification = resolveDocumentClassification({
          sourceType: "gateway_transaction",
          status: tx.status,
          taxAmount: 0,
        });

        const currency = tx.currency || "USD";
        const amount = Number(tx.amount) || 0;
        const invoiceNo = tx.providerOrderId || `TXN-${tx.id.slice(0, 8).toUpperCase()}`;

        const verification = await crossVerifyTransaction({
          sourceType: "gateway_transaction",
          id: tx.id,
          provider: tx.provider,
          amount,
          currency,
          status: tx.status,
          orderId: tx.providerOrderId,
          paymentId: tx.providerPaymentId,
          paidAt: tx.verifiedAt || tx.createdAt,
        });

        return {
          id: tx.id,
          invoiceId: invoiceNo,
          transactionNo: invoiceNo,
          customerName: tx.tenant?.name || "Global Enterprise",
          tenantSlug: tx.tenant?.slug || "tenant",
          customerEmail: tenantEmail,
          companyLogo: tx.tenant?.logoUrl || null,
          amount,
          currency,
          paymentMethod: providerMapping.displayName,
          rawPaymentMethod: providerMapping.normalizedKey,
          verificationMode: getVerificationMode(tx.provider, tx.method),
          verificationStatus: resolveVerificationStatus(tx.status, getVerificationMode(tx.provider, tx.method)),
          classification,
          status: displayStatus,
          rawStatus,
          planName: providerMapping.planDescription,
          billingCycle: "monthly",
          pricingModel: "fixed",
          billableUsers: null,
          pricePerUser: null,
          discountAmount: 0,
          subtotalAmount: amount,
          taxAmount: 0,
          couponCode: null,
          gatewayPaymentId: tx.providerPaymentId || null,
          gatewayOrderId: tx.providerOrderId || null,
          bankTransferRef: null,
          proofUrl: null,
          proofNotes: null,
          proofStatus: null,
          periodStart: null,
          periodEnd: null,
          paidAt: tx.verifiedAt
            ? new Date(tx.verifiedAt).toISOString()
            : displayStatus === "Paid"
            ? new Date(tx.createdAt).toISOString()
            : null,
          verifiedAt: tx.verifiedAt ? new Date(tx.verifiedAt).toISOString() : (displayStatus === "Paid" ? new Date(tx.createdAt).toISOString() : null),
          verifiedBy: tx.status === "captured" ? (tx.payload?.verifiedBy || "SYSTEM / Gateway") : null,
          rejectionReason: null,
          createdAt: tx.createdAt ? new Date(tx.createdAt).toISOString() : new Date().toISOString(),
          updatedAt: tx.updatedAt ? new Date(tx.updatedAt).toISOString() : null,
          sourceType: "gateway_transaction" as const,
          verification,
        };
      })
    );

    // 4. Combine all records
    let all = [...invoiceTransactions, ...gatewayTransactions];

    // Filter by Verification Mode if provided
    const { verificationMode: queryVerificationMode } = req.query;
    if (queryVerificationMode && String(queryVerificationMode).trim() !== "" && String(queryVerificationMode) !== "all") {
      const qMode = String(queryVerificationMode).trim().toUpperCase();
      all = all.filter((t) => t.verificationMode === qMode);
    }

    // 5. Apply Search Filter
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      all = all.filter((t) => {
        return (
          t.invoiceId.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          t.tenantSlug.toLowerCase().includes(q) ||
          t.customerEmail.toLowerCase().includes(q) ||
          t.planName.toLowerCase().includes(q) ||
          (t.gatewayPaymentId && t.gatewayPaymentId.toLowerCase().includes(q))
        );
      });
    }

    // 6. Apply Status Filter
    if (status && String(status).trim() !== "" && String(status) !== "all" && String(status) !== "Select Status") {
      const filterStatus = String(status).trim().toLowerCase();
      all = all.filter((t) => {
        if (filterStatus === "paid") return t.status === "Paid";
        if (filterStatus === "unpaid") return t.status === "Unpaid";
        if (filterStatus === "failed") return t.status === "Failed";
        return t.rawStatus === filterStatus || t.status.toLowerCase() === filterStatus;
      });
    }

    // 7. Apply Payment Method Filter
    if (paymentMethod && String(paymentMethod).trim() !== "" && String(paymentMethod) !== "all" && String(paymentMethod) !== "Payment Method") {
      const filterMethod = String(paymentMethod).trim().toLowerCase();
      all = all.filter((t) => {
        const methodLower = t.paymentMethod.toLowerCase();
        const rawMethodLower = t.rawPaymentMethod.toLowerCase();
        if (filterMethod === "credit card" || filterMethod === "credit_card" || filterMethod === "stripe") {
          return methodLower.includes("credit") || rawMethodLower === "stripe";
        }
        if (filterMethod === "debit card" || filterMethod === "debit_card") {
          return methodLower.includes("debit");
        }
        if (filterMethod === "paypal") {
          return methodLower === "paypal" || rawMethodLower === "paypal";
        }
        if (filterMethod === "razorpay") {
          return methodLower === "razorpay" || rawMethodLower === "razorpay";
        }
        if (filterMethod === "bank transfer" || filterMethod === "bank_transfer") {
          return methodLower.includes("bank") || rawMethodLower === "bank_transfer";
        }
        if (filterMethod === "net banking" || filterMethod === "net_banking") {
          return methodLower.includes("net") || rawMethodLower === "net_banking";
        }
        if (filterMethod === "offline" || filterMethod === "offline payment" || filterMethod === "offline_payment") {
          return methodLower.includes("offline") || rawMethodLower === "offline";
        }
        return methodLower === filterMethod || rawMethodLower === filterMethod;
      });
    }

    // 8. Apply Date Range Filter
    if (startDate && String(startDate).trim()) {
      const start = new Date(String(startDate));
      if (!isNaN(start.getTime())) {
        all = all.filter((t) => new Date(t.createdAt) >= start);
      }
    }
    if (endDate && String(endDate).trim()) {
      const end = new Date(String(endDate));
      if (!isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        all = all.filter((t) => new Date(t.createdAt) <= end);
      }
    }

    // 9. Apply Sorting
    const sort = String(sortBy || "recent").toLowerCase();
    if (sort.includes("last 7 days") || sort === "last_7_days") {
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sort.includes("last month") || sort === "last_month" || sort === "last_30_days") {
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else if (sort === "ascending" || sort === "oldest") {
      all.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    } else if (sort === "amount_high" || sort === "highest" || sort.includes("high to low")) {
      all.sort((a, b) => b.amount - a.amount);
    } else if (sort === "amount_low" || sort === "lowest" || sort.includes("low to high")) {
      all.sort((a, b) => a.amount - b.amount);
    } else {
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    // 10. Return Data (with server pagination support or export)
    const total = all.length;
    const totalPages = Math.ceil(total / limitNum) || 1;

    if (isExport === "true" || isExport === "1") {
      return res.json({
        success: true,
        data: all,
        transactions: all,
        total,
      });
    }

    const startIndex = (pageNum - 1) * limitNum;
    const paginated = all.slice(startIndex, startIndex + limitNum);

    return res.json({
      success: true,
      data: paginated,
      transactions: paginated,
      pagination: {
        total,
        page: pageNum,
        pageSize: limitNum,
        totalPages,
      },
    });
  } catch (err: any) {
    console.error("Super Admin transactions error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch platform transactions" });
  }
});

// Single transaction detail (Backwards-compatible + canonical invoice record)
superRouter.get("/transactions/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const canonical = await getAuthoritativeCanonicalInvoice(id);

    if (!canonical) {
      return res.status(404).json({ error: "Purchase transaction record not found" });
    }

    // Lookup any offline payment screenshot proof
    let proofUrl: string | null = null;
    let proofNotes: string | null = null;
    let proofStatus: string | null = null;

    const invoice = await prisma.billingInvoice.findFirst({
      where: { OR: [{ id }, { invoiceNo: id }] },
    });

    if (invoice) {
      const page = await prisma.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
      if (page?.content) {
        const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
        if (Array.isArray(c?.bankTransfers)) {
          const bt = c.bankTransfers.find((t: any) =>
            (t.invoice_id && t.invoice_id === invoice.id) ||
            (t.invoice_no && t.invoice_no === invoice.invoiceNo) ||
            (invoice.bankTransferRef && t.reference_no && t.reference_no.trim().toLowerCase() === invoice.bankTransferRef.trim().toLowerCase())
          );
          if (bt) {
            proofUrl = bt.receipt_url || null;
            proofNotes = bt.notes || null;
            proofStatus = bt.status || null;
          }
        }
      }
    }

    return res.json({
      id,
      invoiceId: canonical.invoiceNo,
      transactionNo: canonical.invoiceNo,
      classification: canonical.classification,
      customerName: canonical.customer.name,
      tenantSlug: canonical.customer.slug || "master",
      customerEmail: canonical.customer.email,
      companyLogo: null,
      amount: canonical.total,
      currency: canonical.currency,
      paymentMethod: canonical.payment.gateway,
      status: canonical.status === "PAID" ? "Paid" : canonical.status === "FAILED" ? "Failed" : "Unpaid",
      rawStatus: canonical.status.toLowerCase(),
      planName: canonical.items[0]?.description || "Enterprise SaaS Plan",
      billingCycle: canonical.billingPeriod || "monthly",
      pricingModel: "fixed",
      billableUsers: null,
      pricePerUser: null,
      discountAmount: canonical.discount,
      subtotalAmount: canonical.subtotal,
      taxAmount: canonical.tax,
      couponCode: null,
      gatewayPaymentId: canonical.payment.reference,
      gatewayOrderId: canonical.invoiceNo,
      bankTransferRef: canonical.payment.reference || invoice?.bankTransferRef || null,
      proofUrl,
      proofNotes,
      proofStatus,
      periodStart: null,
      periodEnd: null,
      paidAt: canonical.settlementDate,
      createdAt: canonical.issueDate,
      verificationMode: getVerificationMode(canonical.payment.gateway),
      verificationStatus: resolveVerificationStatus(canonical.status, getVerificationMode(canonical.payment.gateway)),
      verifiedBy: canonical.status === "PAID" ? (getVerificationMode(canonical.payment.gateway) === "MANUAL" ? "Super Admin" : "SYSTEM / Gateway") : null,
      verifiedAt: canonical.settlementDate,
      canonical,
    });
  } catch (err: any) {
    console.error("Super Admin transaction detail error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch transaction details" });
  }
});

// Structured invoice preview API (Phase 7 & Phase H)
superRouter.get("/transactions/:id/preview", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const canonical = await getAuthoritativeCanonicalInvoice(id);

    if (!canonical) {
      return res.status(404).json({ error: "Purchase transaction record not found for preview" });
    }

    return res.json({
      success: true,
      invoice: canonical,
    });
  } catch (err: any) {
    console.error("Super Admin invoice preview error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch invoice preview" });
  }
});

// Download genuine vector PDF document (Phase 7 & Phase E)
superRouter.get("/transactions/:id/download", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const canonical = await getAuthoritativeCanonicalInvoice(id);

    if (!canonical) {
      return res.status(404).json({ error: "Purchase transaction record not found for PDF download" });
    }

    const pdfBuffer = await generateInvoicePdf(canonical);

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="Invoice-${canonical.invoiceNo}.pdf"`);
    res.setHeader("Content-Length", pdfBuffer.length);
    res.setHeader("Cache-Control", "no-cache");
    return res.send(pdfBuffer);
  } catch (err: any) {
    console.error("Super Admin invoice PDF download error:", err);
    return res.status(500).json({ error: err.message || "Failed to generate invoice PDF" });
  }
});

// ==========================================
// 4.1 SUPER ADMIN APPROVAL / REJECTION / STATUS ACTIONS
// ==========================================

// POST /api/super/transactions/:id/approve - Approve offline/manual/bank transfer payment
superRouter.post("/transactions/:id/approve", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const db = prisma;

    // 1. Locate the transaction/invoice
    let invoice = await db.billingInvoice.findFirst({
      where: {
        OR: [
          { id },
          { invoiceNo: id },
          { gatewayOrderId: id },
          { gatewayPaymentId: id },
          { bankTransferRef: id },
        ],
      },
      include: {
        tenant: {
          include: {
            profiles: { select: { email: true, fullName: true } },
          },
        },
        subscription: true,
      },
    });

    if (!invoice) {
      // Check if it's a gateway transaction without an invoice yet
      const gwTx = await db.paymentGatewayTransaction.findUnique({
        where: { id },
        include: { tenant: { include: { profiles: true } } },
      });
      if (gwTx) {
        const vMode = getVerificationMode(gwTx.provider, gwTx.method);
        if (vMode === "AUTOMATIC") {
          return res.status(400).json({
            error: "Automatic gateway transactions (Razorpay, Stripe, PayPal) cannot be manually approved. Automatic payments are verified directly by payment gateway response/webhooks.",
            code: "AUTOMATIC_TRANSACTION_MANUAL_APPROVAL_DISALLOWED",
          });
        }
        await db.paymentGatewayTransaction.update({
          where: { id: gwTx.id },
          data: { status: "captured", verifiedAt: new Date() },
        });
        return res.json({
          success: true,
          message: `Transaction ${gwTx.providerOrderId} approved successfully.`,
          status: "Paid",
        });
      }
      return res.status(404).json({ error: "Transaction / invoice record not found" });
    }

    // Strict Workflow Validation: Automatic gateway transactions cannot be manually approved!
    const vMode = getVerificationMode(invoice.paymentMethod);
    if (vMode === "AUTOMATIC") {
      return res.status(400).json({
        error: "Automatic gateway transactions (Razorpay, Stripe, PayPal) cannot be manually approved. Automatic payments are verified directly by payment gateway response/webhooks.",
        code: "AUTOMATIC_TRANSACTION_MANUAL_APPROVAL_DISALLOWED",
      });
    }

    // Idempotency: If already paid, return early without duplicate side effects
    if (invoice.status === "paid") {
      return res.json({
        success: true,
        message: `Invoice #${invoice.invoiceNo} is already verified and marked as Paid.`,
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        status: "Paid",
      });
    }

    // State validation: Only eligible pending / open manual payments can be approved
    if (invoice.status !== "open" && invoice.status !== "draft" && invoice.status !== "pending") {
      return res.status(400).json({
        error: `Cannot approve transaction with status '${invoice.status}'. Only pending manual transactions can be approved.`,
        code: "INVALID_STATE_TRANSITION",
      });
    }

    const now = new Date();

    // 2. Authoritative update of BillingInvoice
    const updatedInvoice = await db.billingInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "paid",
        paidAt: now,
      },
    });

    // 3. Register or update authoritative PaymentGatewayTransaction ledger
    const providerMapping = mapPaymentProvider(invoice.paymentMethod);
    const providerKey = providerMapping.normalizedKey || "bank_transfer";
    const orderId = invoice.invoiceNo;
    const paymentRef = invoice.bankTransferRef || invoice.gatewayPaymentId || `MANUAL-${invoice.id.slice(0, 8).toUpperCase()}`;

    let registeredTx: any = null;
    try {
      registeredTx = await db.paymentGatewayTransaction.upsert({
        where: {
          tenantId_provider_providerOrderId: {
            tenantId: invoice.tenantId,
            provider: providerKey,
            providerOrderId: orderId,
          },
        },
        create: {
          tenantId: invoice.tenantId,
          provider: providerKey,
          providerOrderId: orderId,
          providerPaymentId: paymentRef,
          amount: invoice.amount,
          currency: invoice.currency || "INR",
          status: "captured",
          method: invoice.paymentMethod || "bank_transfer",
          verifiedAt: now,
          payload: {
            approverId: req.user!.userId,
            approverRole: "super_admin",
            approvedAt: now.toISOString(),
            bankTransferRef: invoice.bankTransferRef,
            invoiceId: invoice.id,
            invoiceNo: invoice.invoiceNo,
          },
        },
        update: {
          providerPaymentId: paymentRef,
          amount: invoice.amount,
          currency: invoice.currency || "INR",
          status: "captured",
          method: invoice.paymentMethod || "bank_transfer",
          verifiedAt: now,
          payload: {
            approverId: req.user!.userId,
            approverRole: "super_admin",
            approvedAt: now.toISOString(),
            bankTransferRef: invoice.bankTransferRef,
            invoiceId: invoice.id,
            invoiceNo: invoice.invoiceNo,
          },
        },
      });
    } catch (gwErr) {
      console.warn("Could not upsert paymentGatewayTransaction on manual approval:", gwErr);
    }

    // 4. Update tenant subscription to active
    const sub = invoice.subscription;
    if (sub) {
      await db.tenantSubscription.update({
        where: { id: sub.id },
        data: {
          status: "active",
          currentPeriodStart: now,
          currentPeriodEnd: invoice.periodEnd || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        },
      });
    }

    // 4.1 If this invoice is for an Addon, activate the TenantAddon entitlement and module
    if (invoice.planId?.startsWith("addon_") || invoice.invoiceNo?.startsWith("ADDON-INV")) {
      const cleanSlug = invoice.planId?.startsWith("addon_")
        ? invoice.planId.replace("addon_", "")
        : String(invoice.planId || "").toLowerCase();

      if (cleanSlug) {
        const catalogItem = await db.addon.findUnique({ where: { slug: cleanSlug } });
        await db.$transaction(async (tx: any) => {
          await tx.tenantAddon.upsert({
            where: { tenantId_addonSlug: { tenantId: invoice.tenantId, addonSlug: cleanSlug } },
            create: {
              tenantId: invoice.tenantId,
              addonSlug: cleanSlug,
              status: "active",
              plan: "paid_addon",
              renewsAt: invoice.periodEnd || new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
              features: catalogItem?.features || ["full_access"],
            },
            update: {
              status: "active",
              plan: "paid_addon",
              renewsAt: invoice.periodEnd || new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000),
            },
          });

          if (tx.tenantModule) {
            await tx.tenantModule.upsert({
              where: { tenantId_moduleKey: { tenantId: invoice.tenantId, moduleKey: cleanSlug } },
              create: { tenantId: invoice.tenantId, moduleKey: cleanSlug, isEnabled: true },
              update: { isEnabled: true },
            });
          }
        });
      }
    }

    // 5. Update CMS page system-monetization-plans bank transfers list
    try {
      const page = await db.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
      if (page?.content) {
        const content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
        if (Array.isArray(content.bankTransfers)) {
          let updated = false;
          const updatedTransfers = content.bankTransfers.map((bt: any) => {
            const matches =
              (bt.invoice_id && bt.invoice_id === invoice.id) ||
              (bt.invoice_no && bt.invoice_no === invoice.invoiceNo) ||
              (invoice.bankTransferRef && bt.reference_no && bt.reference_no.trim().toLowerCase() === invoice.bankTransferRef.trim().toLowerCase());
            if (matches) {
              updated = true;
              return {
                ...bt,
                status: "approved",
                reviewed_by: req.user!.userId,
                approved_at: now.toISOString(),
              };
            }
            return bt;
          });

          if (updated) {
            await db.cmsPage.update({
              where: { slug: "system-monetization-plans" },
              data: {
                content: { ...content, bankTransfers: updatedTransfers },
              },
            });
          }
        }
      }
    } catch (cmsErr) {
      console.warn("Could not update CMS bankTransfers on approval:", cmsErr);
    }

    // 6. Generate genuine PDF and send confirmation email to tenant billing email
    try {
      const canonical = await getAuthoritativeCanonicalInvoice(invoice.id);
      if (canonical) {
        const pdfBuffer = await generateInvoicePdf(canonical);
        const recipientEmail =
          invoice.tenant?.profiles?.find((p: any) => p.email)?.email ||
          canonical.customer.email;

        if (recipientEmail && recipientEmail.includes("@")) {
          await sendPaymentConfirmationEmail({
            toEmail: recipientEmail,
            customerName: canonical.customer.name,
            tenantSlug: canonical.customer.slug || undefined,
            tenantId: invoice.tenantId,
            planName: canonical.items[0]?.description || "Enterprise Subscription Plan",
            paymentMethod: canonical.payment.gateway,
            amount: canonical.total,
            currency: canonical.currency,
            paidAt: now,
            transactionRef: canonical.payment.reference,
            invoiceNo: canonical.invoiceNo,
            pdfBuffer,
          });
        }

        // Also dispatch WhatsApp Subscription Renewed & Invoice PDF receipt (non-blocking)
        const waPhone = await WhatsAppTemplateService.resolveTenantWhatsAppPhone(invoice.tenantId);
        if (waPhone) {
          await WhatsAppTemplateService.dispatchEventTemplate({
            eventKey: "subscription.renewed",
            toPhone: waPhone,
            variables: {
              company_name: canonical.customer.name || "Company Workspace",
              plan_name: canonical.items[0]?.description || "Subscription Plan",
              expiry_date: invoice.periodEnd ? new Date(invoice.periodEnd).toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }) : "Active",
              invoice_number: canonical.invoiceNo,
              total_amount: `${canonical.currency || "INR"} ${Number(canonical.total).toLocaleString("en-IN")}`,
            },
            documentBuffer: pdfBuffer,
            documentFilename: `Invoice-${canonical.invoiceNo}.pdf`,
          }).catch(() => {});
        }
      }
    } catch (emailErr) {
      console.warn("Could not dispatch confirmation email on manual approval:", emailErr);
    }

    // 7. Audit logging in SubscriptionPolicyAudit
    await db.subscriptionPolicyAudit.create({
      data: {
        tenantId: invoice.tenantId,
        subscriptionId: invoice.subscriptionId,
        actorUserId: req.user!.userId,
        before: { status: invoice.status, verificationStatus: "PENDING" },
        after: {
          status: "paid",
          verificationStatus: "VERIFIED",
          verificationMode: "MANUAL",
          action: "MANUAL_PAYMENT_APPROVED",
          approvedBy: req.user!.userId,
          invoiceNo: invoice.invoiceNo,
          amount: Number(invoice.amount),
        },
      },
    }).catch((auditErr: any) => {
      console.warn("Could not log SubscriptionPolicyAudit on manual approval:", auditErr);
    });

    // 8. Real-time WebSocket notification to tenant & Super Admin
    broadcastToTenant(invoice.tenantId, "payment:confirmed", {
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "paid",
      amount: Number(invoice.amount),
      currency: invoice.currency,
    });
    broadcastToTenant(invoice.tenantId, "subscription:updated", {
      status: "active",
      planId: invoice.planId,
    });
    getIO()?.to("platform:super_admin").emit("super:transaction_updated", {
      id: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "Paid",
      verificationStatus: "VERIFIED",
    });

    return res.json({
      success: true,
      message: `Payment for Invoice #${invoice.invoiceNo} has been verified, approved, and registered in the transaction ledger.`,
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "Paid",
      transaction: registeredTx,
    });
  } catch (err: any) {
    console.error("Super Admin transaction approval error:", err);
    return res.status(500).json({ error: err.message || "Failed to approve transaction." });
  }
});

// POST /api/super/transactions/:id/reject - Reject offline/manual payment verification
superRouter.post("/transactions/:id/reject", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason = "Payment proof could not be verified by Super Admin." } = req.body || {};
    const db = prisma;

    const invoice = await db.billingInvoice.findFirst({
      where: {
        OR: [
          { id },
          { invoiceNo: id },
          { gatewayOrderId: id },
          { gatewayPaymentId: id },
          { bankTransferRef: id },
        ],
      },
      include: {
        tenant: {
          include: {
            profiles: { select: { email: true, fullName: true } },
          },
        },
        subscription: {
          include: {
            plan: true,
          },
        },
      },
    });

    if (!invoice) {
      const gwTx = await db.paymentGatewayTransaction.findUnique({ where: { id } });
      if (gwTx) {
        const vMode = getVerificationMode(gwTx.provider, gwTx.method);
        if (vMode === "AUTOMATIC") {
          return res.status(400).json({
            error: "Automatic gateway transactions (Razorpay, Stripe, PayPal) cannot be manually rejected via this endpoint.",
            code: "AUTOMATIC_TRANSACTION_MANUAL_REJECTION_DISALLOWED",
          });
        }
        await db.paymentGatewayTransaction.update({
          where: { id: gwTx.id },
          data: { status: "failed" },
        });
        return res.json({
          success: true,
          message: `Transaction ${gwTx.providerOrderId} rejected.`,
          status: "Failed",
        });
      }
      return res.status(404).json({ error: "Transaction / invoice record not found" });
    }

    // Strict Workflow Validation: Automatic gateway transactions cannot be manually rejected!
    const vMode = getVerificationMode(invoice.paymentMethod);
    if (vMode === "AUTOMATIC") {
      return res.status(400).json({
        error: "Automatic gateway transactions (Razorpay, Stripe, PayPal) cannot be manually rejected via this endpoint.",
        code: "AUTOMATIC_TRANSACTION_MANUAL_REJECTION_DISALLOWED",
      });
    }

    // Cannot reject an already verified and paid transaction
    if (invoice.status === "paid") {
      return res.status(400).json({
        error: "Cannot reject an already verified and paid transaction.",
        code: "TRANSACTION_ALREADY_PAID",
      });
    }

    // Idempotency: If already rejected/failed, return early
    if (invoice.status === "failed") {
      return res.json({
        success: true,
        message: `Invoice #${invoice.invoiceNo} is already marked as rejected.`,
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        status: "Failed",
      });
    }

    const now = new Date();

    // Authoritative update
    await db.billingInvoice.update({
      where: { id: invoice.id },
      data: {
        status: "failed",
      },
    });

    // Update CMS
    try {
      const page = await db.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
      if (page?.content) {
        const content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
        if (Array.isArray(content.bankTransfers)) {
          let updated = false;
          const updatedTransfers = content.bankTransfers.map((bt: any) => {
            const matches =
              (bt.invoice_id && bt.invoice_id === invoice.id) ||
              (bt.invoice_no && bt.invoice_no === invoice.invoiceNo) ||
              (invoice.bankTransferRef && bt.reference_no && bt.reference_no.trim().toLowerCase() === invoice.bankTransferRef.trim().toLowerCase());
            if (matches) {
              updated = true;
              return {
                ...bt,
                status: "rejected",
                rejection_reason: reason,
                reviewed_by: req.user!.userId,
                rejected_at: now.toISOString(),
              };
            }
            return bt;
          });

          if (updated) {
            await db.cmsPage.update({
              where: { slug: "system-monetization-plans" },
              data: {
                content: { ...content, bankTransfers: updatedTransfers },
              },
            });
          }
        }
      }
    } catch (cmsErr) {
      console.warn("Could not update CMS bankTransfers on rejection:", cmsErr);
    }

    // Audit logging for manual rejection
    await db.subscriptionPolicyAudit.create({
      data: {
        tenantId: invoice.tenantId,
        subscriptionId: invoice.subscriptionId,
        actorUserId: req.user!.userId,
        before: { status: invoice.status, verificationStatus: "PENDING" },
        after: {
          status: "failed",
          verificationStatus: "REJECTED",
          verificationMode: "MANUAL",
          action: "MANUAL_PAYMENT_REJECTED",
          rejectedBy: req.user!.userId,
          rejectionReason: reason,
          invoiceNo: invoice.invoiceNo,
        },
      },
    }).catch((auditErr: any) => {
      console.warn("Could not log SubscriptionPolicyAudit on rejection:", auditErr);
    });

    // Send rejection email to tenant billing email
    try {
      const recipientEmail =
        invoice.tenant?.profiles?.find((p: any) => p.email)?.email ||
        `billing@${invoice.tenant?.slug || "master"}.com`;

      if (recipientEmail && recipientEmail.includes("@")) {
        await sendPaymentRejectionEmail({
          toEmail: recipientEmail,
          customerName: invoice.tenant?.name || "Workspace Customer",
          tenantId: invoice.tenantId,
          planName: invoice.subscription?.plan?.name || "Enterprise SaaS Plan",
          paymentMethod: invoice.paymentMethod || "Bank Transfer",
          invoiceNo: invoice.invoiceNo,
          amount: Number(invoice.amount),
          currency: invoice.currency || "INR",
          transactionRef: invoice.bankTransferRef || null,
          rejectionReason: reason,
        });
      }
    } catch (emailErr) {
      console.warn("Could not send rejection email:", emailErr);
    }

    // Broadcast to tenant and Super Admin
    broadcastToTenant(invoice.tenantId, "payment:failed", {
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "rejected",
      reason,
    });
    getIO()?.to("platform:super_admin").emit("super:transaction_updated", {
      id: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "Failed",
      verificationStatus: "REJECTED",
    });

    return res.json({
      success: true,
      message: `Payment verification rejected for Invoice #${invoice.invoiceNo}.`,
      invoiceId: invoice.id,
      invoiceNo: invoice.invoiceNo,
      status: "Failed",
      rejectionReason: reason,
    });
  } catch (err: any) {
    console.error("Super Admin transaction rejection error:", err);
    return res.status(500).json({ error: err.message || "Failed to reject transaction." });
  }
});

// PATCH /api/super/transactions/:id/status - Super Admin manual status change
superRouter.patch("/transactions/:id/status", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;
    if (!status) {
      return res.status(400).json({ error: "Status is required." });
    }

    const norm = String(status).toLowerCase();
    const validStatuses = ["paid", "open", "failed", "void", "pending"];
    if (!validStatuses.includes(norm)) {
      return res.status(400).json({ error: `Invalid status '${status}'. Must be one of: ${validStatuses.join(", ")}` });
    }

    const invoice = await prisma.billingInvoice.findFirst({
      where: {
        OR: [{ id }, { invoiceNo: id }],
      },
    });

    if (invoice) {
      if (getVerificationMode(invoice.paymentMethod) === "AUTOMATIC") { return res.status(400).json({ error: "Automatic payment gateway invoices cannot be manually overridden.", code: "AUTOMATIC_GATEWAY_LOCKED" }); }
      if (String(invoice.status).toLowerCase() === "paid" && norm !== "paid") { return res.status(400).json({ error: "Settled paid invoices cannot be reverted via manual status patch.", code: "IMMUTABLE_PAID_INVOICE" }); }
      const updated = await prisma.billingInvoice.update({
        where: { id: invoice.id },
        data: {
          status: norm,
          ...(norm === "paid" && !invoice.paidAt ? { paidAt: new Date() } : {}),
        },
      });
      return res.json({
        success: true,
        message: `Transaction status updated to '${norm}'`,
        invoice: updated,
      });
    }

    const tx = await prisma.paymentGatewayTransaction.findUnique({ where: { id } });
    if (tx) {
      const updated = await prisma.paymentGatewayTransaction.update({
        where: { id: tx.id },
        data: {
          status: norm === "paid" ? "captured" : norm,
          ...(norm === "paid" && !tx.verifiedAt ? { verifiedAt: new Date() } : {}),
        },
      });
      return res.json({
        success: true,
        message: `Transaction status updated to '${norm}'`,
        transaction: updated,
      });
    }

    return res.status(404).json({ error: "Transaction not found." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update transaction status." });
  }
});

// ==========================================
// 5. CUSTOM DOMAINS (RELATIONAL DB BACKED - FLOW 2)
// ==========================================
superRouter.get("/domains", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    // @bounded-exception: internal-get-helper — Helper-scoped tenantDomain query in GET /domains without direct request pagination scope
    const domainTake = resolveSafeTake(req, 200, 500);
    const domains = await prisma.tenantDomain.findMany({
      take: domainTake,
      include: {
        tenant: {
          include: {
            subscription: {
              include: { plan: true },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const formatted = domains.map((d: any) => ({
      id: d.id,
      domain: d.domain,
      tenantId: d.tenantId,
      tenantName: d.tenant?.name || "Workspace",
      subdomain: d.subdomain || `${d.tenant?.slug || "tenant"}.${getBaseDomain()}`,
      targetCname: d.targetCname || getPlatformCnameTarget(),
      isPrimary: d.isPrimary,
      planName: d.tenant?.subscription?.plan?.name || "Standard Plan",
      planType: d.tenant?.subscription?.billingCycle || "Monthly",
      price: d.tenant?.subscription?.plan?.priceMonthly != null ? String(d.tenant.subscription.plan.priceMonthly) : "0",
      status: d.status,
      sslStatus: d.sslStatus,
      dnsStatus: d.dnsStatus,
      verificationToken: d.verificationToken,
      verificationMethod: d.verificationMethod,
      verifiedAt: d.verifiedAt ? new Date(d.verifiedAt).toISOString() : null,
      approvedAt: d.approvedAt ? new Date(d.approvedAt).toISOString() : null,
      approvedBy: d.approvedBy,
      rejectedReason: d.rejectedReason,
      sslIssuedAt: d.sslIssuedAt ? new Date(d.sslIssuedAt).toISOString() : null,
      lastCheckedAt: d.lastCheckedAt ? new Date(d.lastCheckedAt).toISOString() : null,
      lastDnsError: d.lastDnsError,
      createdAt: d.createdAt ? new Date(d.createdAt).toISOString().split("T")[0] : new Date().toISOString().split("T")[0],
      customDomainUrl: getCustomDomainUrl(d.domain),
    }));

    return res.json(formatted);
  } catch (err: any) {
    console.error("Super Admin domains GET error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch custom domains" });
  }
});

superRouter.post("/domains", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { domain: rawDomain, tenantId, subdomain, isPrimary } = req.body;
    if (!rawDomain || !tenantId) {
      return res.status(400).json({ error: "domain and tenantId are required" });
    }

    const validation = validateCustomDomain(rawDomain);
    if (!validation.valid || !validation.normalized) {
      return res.status(400).json({
        error: validation.message || "Invalid domain name syntax.",
        code: "INVALID_DOMAIN",
      });
    }

    const normalizedDomain = validation.normalized;

    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant workspace not found" });
    }

    const existing = await prisma.tenantDomain.findUnique({ where: { domain: normalizedDomain } });
    if (existing) {
      return res.status(409).json({ error: "Domain is already registered or requested by a tenant" });
    }

    const crypto = await import("crypto");
    const verificationToken = `mhrms_verify_${crypto.randomBytes(16).toString("hex")}`;
    const targetCname = getPlatformCnameTarget();

    const created = await prisma.tenantDomain.create({
      data: {
        tenantId,
        domain: normalizedDomain,
        subdomain: subdomain || `${tenant.slug}.${getBaseDomain()}`,
        targetCname,
        isPrimary: Boolean(isPrimary),
        status: "pending",
        sslStatus: "provisioning",
        dnsStatus: "pending",
        verificationToken,
        verificationMethod: "cname",
        requestedBy: req.user?.email || "super_admin",
      },
      include: {
        tenant: {
          include: {
            subscription: { include: { plan: true } },
          },
        },
      },
    });

    invalidateCustomDomainCache(normalizedDomain);

    return res.status(201).json({
      id: created.id,
      domain: created.domain,
      tenantId: created.tenantId,
      tenantName: created.tenant.name,
      subdomain: created.subdomain,
      targetCname: created.targetCname,
      isPrimary: created.isPrimary,
      planName: created.tenant.subscription?.plan?.name || "Standard Plan",
      planType: created.tenant.subscription?.billingCycle || "Monthly",
      price: created.tenant.subscription?.plan?.priceMonthly != null ? String(created.tenant.subscription.plan.priceMonthly) : "0",
      status: created.status,
      sslStatus: created.sslStatus,
      dnsStatus: created.dnsStatus,
      createdAt: created.createdAt.toISOString().split("T")[0],
    });
  } catch (err: any) {
    console.error("Super Admin domains POST error:", err);
    return res.status(500).json({ error: err.message || "Failed to register custom domain" });
  }
});

superRouter.put("/domains/:id/approve", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.tenantDomain.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Domain record not found" });
    }

    const updated = await prisma.tenantDomain.update({
      where: { id },
      data: {
        status: "approved",
        sslStatus: "active",
        dnsStatus: "verified",
        approvedAt: new Date(),
        approvedBy: req.user?.email || "super_admin",
        sslIssuedAt: new Date(),
        rejectedReason: null,
      },
    });

    invalidateCustomDomainCache(existing.domain);

    return res.json({ success: true, message: "Custom domain approved and activated.", domain: updated });
  } catch (err: any) {
    console.error("Super Admin domains approve error:", err);
    return res.status(500).json({ error: err.message || "Failed to approve domain" });
  }
});

superRouter.put("/domains/:id/reject", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const existing = await prisma.tenantDomain.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Domain record not found" });
    }

    const updated = await prisma.tenantDomain.update({
      where: { id },
      data: {
        status: "rejected",
        sslStatus: "failed",
        rejectedReason: reason || "Domain request was rejected by platform administrator.",
      },
    });

    invalidateCustomDomainCache(existing.domain);

    return res.json({ success: true, message: "Custom domain request rejected.", domain: updated });
  } catch (err: any) {
    console.error("Super Admin domains reject error:", err);
    return res.status(500).json({ error: err.message || "Failed to reject domain" });
  }
});

superRouter.put("/domains/:id/status", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const status = String(req.body?.status || "").trim().toLowerCase();
    const reason = req.body?.reason;

    if (!["pending", "approved", "rejected"].includes(status)) {
      return res.status(400).json({
        error: "Invalid domain status. Allowed values: pending, approved, rejected.",
        code: "INVALID_DOMAIN_STATUS",
      });
    }

    const existing = await prisma.tenantDomain.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Domain record not found" });
    }

    const sslStatus = status === "approved" ? "active" : status === "rejected" ? "failed" : "provisioning";
    const dnsStatus = status === "approved" ? "verified" : status === "rejected" ? "failed" : "pending";

    const updated = await prisma.tenantDomain.update({
      where: { id },
      data: {
        status,
        sslStatus,
        dnsStatus,
        approvedAt: status === "approved" ? new Date() : existing.approvedAt,
        approvedBy: status === "approved" ? (req.user?.email || "super_admin") : existing.approvedBy,
        sslIssuedAt: status === "approved" ? new Date() : existing.sslIssuedAt,
        rejectedReason: status === "rejected" ? (reason || "Status changed to rejected") : null,
      },
    });

    invalidateCustomDomainCache(existing.domain);

    return res.json({ success: true, domain: updated });
  } catch (err: any) {
    console.error("Super Admin domains PUT status error:", err);
    return res.status(500).json({ error: err.message || "Failed to update domain status" });
  }
});

superRouter.post("/domains/:id/verify", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.tenantDomain.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Domain record not found" });
    }

    // Attempt real or mock DNS check
    // Mock DNS verification is NEVER honored in production (prevents forced domain/SSL approval)
    const isTestEnv = (process.env.NODE_ENV || "").toLowerCase() === "test";
    const mockSuccess =
      isTestEnv &&
      (req.headers["x-test-mock-dns"] === "true" || process.env.MOCK_DNS_VERIFY === "true");
    const dnsResult = await verifyDomainDns(
      existing.domain,
      existing.verificationToken || "",
      { mockSuccess }
    );

    const updated = await prisma.tenantDomain.update({
      where: { id },
      data: {
        dnsStatus: dnsResult.status,
        status: dnsResult.verified ? "approved" : existing.status,
        sslStatus: dnsResult.verified ? "active" : existing.sslStatus,
        verifiedAt: dnsResult.verified ? new Date() : existing.verifiedAt,
        approvedAt: dnsResult.verified ? new Date() : existing.approvedAt,
        approvedBy: dnsResult.verified ? (req.user?.email || "super_admin") : existing.approvedBy,
        sslIssuedAt: dnsResult.verified ? new Date() : existing.sslIssuedAt,
        lastCheckedAt: dnsResult.checkedAt,
        lastDnsError: dnsResult.errorMessage || null,
      },
    });

    invalidateCustomDomainCache(existing.domain);

    return res.json({ success: true, verified: dnsResult.verified, domain: updated });
  } catch (err: any) {
    console.error("Super Admin domains POST verify error:", err);
    return res.status(500).json({ error: err.message || "Failed to verify domain" });
  }
});

superRouter.delete("/domains/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const existing = await prisma.tenantDomain.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ error: "Domain record not found" });
    }

    await prisma.tenantDomain.delete({ where: { id } });

    invalidateCustomDomainCache(existing.domain);

    return res.json({ success: true, message: "Custom domain removed successfully" });
  } catch (err: any) {
    console.error("Super Admin domains DELETE error:", err);
    return res.status(500).json({ error: err.message || "Failed to delete custom domain" });
  }
});

// ==========================================
// 6. PLATFORM TELEMETRY & SYSTEM ANALYTICS (REAL MRR & METRICS)
// ==========================================
superRouter.get("/analytics/telemetry", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);

    const [
      totalTenants,
      activeTenants,
      newTenantsLast30d,
      suspendedTenants,
      totalUsers,
      totalEmployees,
      totalTransactions,
      activeSubscriptions,
      tenantsList,
    ] = await Promise.all([
      prisma.tenant.count(),
      prisma.tenantSubscription.count({ where: { status: { in: ["active", "trialing"] } } }),
      prisma.tenant.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
      prisma.tenantSubscription.count({ where: { status: { in: ["suspended", "cancelled"] } } }),
      prisma.user.count(),
      prisma.employee.count(),
      prisma.billingInvoice.count(),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /analytics/telemetry (tenantSubscription) totals
      prisma.tenantSubscription.findMany({
        where: { status: "active" },
        include: { plan: true },
      }),
      prisma.tenant.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          subscription: {
            include: { plan: true },
          },
          _count: {
            select: {
              profiles: true,
              employees: true,
            },
          },
        },
      }),
    ]);

    // Calculate real MRR
    const mrr = activeSubscriptions.reduce((sum: number, s: any) => {
      if (!s.plan) return sum;
      const monthlyRate = s.billingCycle === "annual" ? Number(s.plan.priceAnnual) / 12 : Number(s.plan.priceMonthly);
      return sum + (isNaN(monthlyRate) ? 0 : monthlyRate);
    }, 0);

    const churnRate = totalTenants > 0 ? Number(((suspendedTenants / totalTenants) * 100).toFixed(1)) : 0;

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [auditEventsToday, dbSizeRows, mediaAgg] = await Promise.all([
      prisma.auditLog.count({ where: { createdAt: { gte: startOfToday } } }).catch(() => 0),
      prisma.$queryRaw<Array<{ bytes: bigint }>>`SELECT pg_database_size(current_database()) AS bytes`.catch(() => []),
      prisma.mediaFile.aggregate({ _sum: { fileSize: true }, _count: { id: true } }).catch(() => ({ _sum: { fileSize: 0 }, _count: { id: 0 } })),
    ]);

    const realDbBytes = Number(dbSizeRows?.[0]?.bytes ?? 0);
    const dbStorageMb = Number((realDbBytes / (1024 * 1024)).toFixed(2));
    const mediaStorageMb = Number((Number(mediaAgg?._sum?.fileSize ?? 0) / (1024 * 1024)).toFixed(2));
    const mem = process.memoryUsage();

    return res.json({
      metrics: {
        totalTenants,
        activeTenants,
        newTenantsLast30d,
        totalUsers,
        totalEmployees,
        totalTransactions,
        mrr: Math.round(mrr),
        arr: Math.round(mrr * 12),
        churnRate,
        apiRequestsToday: auditEventsToday,
        dbStorageMb,
        mediaStorageMb,
        mediaFileCount: mediaAgg?._count?.id ?? 0,
        processHeapUsedMb: Number((mem.heapUsed / (1024 * 1024)).toFixed(1)),
        processHeapTotalMb: Number((mem.heapTotal / (1024 * 1024)).toFixed(1)),
        uptimeSeconds: Math.round(process.uptime()),
      },
      tenantTelemetry: tenantsList.map((t: any) => ({
        id: t.id,
        name: t.name,
        slug: t.slug,
        plan: t.subscription?.plan?.name || "Standard Trial",
        usersCount: t._count.profiles || 1,
        employeesCount: t._count.employees || 0,
        status: t.subscription?.status || "active",
      })),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch platform telemetry" });
  }
});

// ==========================================
// 7. TENANT USAGE METRICS (AUTHORITATIVE DB ENGINE)
// ==========================================
superRouter.get("/tenant-usage-metrics", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { search, plan, status, sortBy, period, page, limit } = req.query as any;
    const pageNum = page ? Math.max(1, parseInt(String(page), 10) || 1) : null;
    const limitNum = limit ? Math.min(200, Math.max(1, parseInt(String(limit), 10) || 25)) : null;
    const metrics = await TenantUsageMetricsService.getTenantUsageMetricsList({
      search,
      plan,
      status,
      sortBy,
      period,
      page: pageNum || undefined,
      limit: limitNum || undefined,
    });
    if (pageNum && limitNum && Array.isArray((metrics as any)?.tenants)) {
      const allTenants = (metrics as any).tenants;
      const start = (pageNum - 1) * limitNum;
      return res.json({
        ...metrics,
        tenants: allTenants.slice(start, start + limitNum),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total: allTenants.length,
          totalPages: Math.max(1, Math.ceil(allTenants.length / limitNum)),
        },
      });
    }
    return res.json(metrics);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch tenant usage metrics" });
  }
});

// GET /api/super/tenant-usage-metrics/:id (DEEP TENANT DETAIL)
superRouter.get("/tenant-usage-metrics/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const period = (req.query.period as string) || "30d";
    const detail = await TenantUsageMetricsService.getTenantUsageDetail(id, period);
    return res.json(detail);
  } catch (err: any) {
    return res.status(err.message?.includes("not found") ? 404 : 500).json({
      error: err.message || "Failed to fetch tenant usage detail",
    });
  }
});

// ==========================================
// 8. SUPPORT AGENTS DIRECTORY
// ==========================================
const DEFAULT_AGENTS = [
  {
    id: "agt-001",
    agentId: "Agt-016",
    name: "William Parsons",
    email: "william@example.com",
    role: "Senior Support Agent",
    ticketsAssigned: 30,
    ticketsResolved: 28,
    availability: "Available",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop",
  },
  {
    id: "agt-002",
    agentId: "Agt-017",
    name: "Esther Raymond",
    email: "esther@example.com",
    role: "Technical Lead",
    ticketsAssigned: 42,
    ticketsResolved: 40,
    availability: "Available",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop",
  },
  {
    id: "agt-003",
    agentId: "Agt-018",
    name: "Donald Hughes",
    email: "donald@example.com",
    role: "Billing Specialist",
    ticketsAssigned: 18,
    ticketsResolved: 15,
    availability: "Not Available",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=100&h=100&fit=crop",
  },
  {
    id: "agt-004",
    agentId: "Agt-019",
    name: "Rose Dooley",
    email: "rose@example.com",
    role: "Customer Success",
    ticketsAssigned: 25,
    ticketsResolved: 24,
    availability: "Available",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop",
  },
  {
    id: "agt-005",
    agentId: "Agt-020",
    name: "Janet Small",
    email: "janet@example.com",
    role: "API Integration Specialist",
    ticketsAssigned: 35,
    ticketsResolved: 32,
    availability: "Available",
    avatar: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&h=100&fit=crop",
  },
];

superRouter.get("/support/agents", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
    const agents = page?.content && Array.isArray((page.content as any).agents) ? (page.content as any).agents : [];
    return res.json(agents);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch support agents" });
  }
});

superRouter.post("/support/agents", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { name, email, role, availability } = req.body;
    if (!name || !email) return res.status(400).json({ error: "Name and email are required" });

    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
    const agents = Array.isArray((page?.content as any)?.agents) ? (page!.content as any).agents : [];

    const newAgent = {
      id: `agt-${Date.now()}`,
      agentId: `Agt-${Math.floor(100 + Math.random() * 900)}`,
      name,
      email,
      role: role || "Support Agent",
      ticketsAssigned: 0,
      ticketsResolved: 0,
      availability: availability || "Available",
      avatar: `https://images.unsplash.com/photo-${1500000000000 + Math.floor(Math.random() * 100000000)}?w=100&h=100&fit=crop`,
    };

    const updated = [newAgent, ...agents];
    await prisma.cmsPage.upsert({
      where: { slug: "system-support-agents" },
      create: { slug: "system-support-agents", title: "Support Agents", content: { agents: updated } },
      update: { content: { agents: updated } },
    });

    return res.status(201).json(newAgent);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create support agent" });
  }
});

superRouter.put("/support/agents/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
    const agents = (page?.content as any)?.agents || DEFAULT_AGENTS;

    const idx = agents.findIndex((a: any) => a.id === id);
    if (idx === -1) return res.status(404).json({ error: "Agent not found" });

    const { name, email, role, department, status, availability, ticketsAssigned, ticketsResolved, phone, avatar, specialties } = req.body || {};
    agents[idx] = {
      ...agents[idx],
      ...(name !== undefined ? { name: String(name).trim() } : {}),
      ...(email !== undefined ? { email: String(email).trim() } : {}),
      ...(role !== undefined ? { role: String(role).trim() } : {}),
      ...(department !== undefined ? { department: String(department).trim() } : {}),
      ...(status !== undefined ? { status: String(status).trim() } : {}),
      ...(availability !== undefined ? { availability: String(availability).trim() } : {}),
      ...(ticketsAssigned !== undefined && Number.isFinite(Number(ticketsAssigned)) ? { ticketsAssigned: Math.max(0, Math.trunc(Number(ticketsAssigned))) } : {}),
      ...(ticketsResolved !== undefined && Number.isFinite(Number(ticketsResolved)) ? { ticketsResolved: Math.max(0, Math.trunc(Number(ticketsResolved))) } : {}),
      ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
      ...(avatar !== undefined ? { avatar: String(avatar).trim() } : {}),
      ...(Array.isArray(specialties) ? { specialties } : {}),
    };

    await prisma.cmsPage.update({
      where: { slug: "system-support-agents" },
      data: { content: { agents } },
    });

    return res.json(agents[idx]);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update support agent" });
  }
});

superRouter.delete("/support/agents/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
    const agents = (page?.content as any)?.agents || DEFAULT_AGENTS;

    const filtered = agents.filter((a: any) => a.id !== id);
    await prisma.cmsPage.update({
      where: { slug: "system-support-agents" },
      data: { content: { agents: filtered } },
    });

    return res.json({ success: true, message: "Agent removed successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete agent" });
  }
});

// ==========================================
// 9. SLA POLICIES DIRECTORY
// ==========================================
const DEFAULT_SLA_POLICIES = [
  {
    id: "sla-001",
    priority: "Critical",
    description: "System wide outage affecting all tenants",
    firstResponseTime: "1 Hour",
    resolutionTime: "2 – 4 Hours",
    escalationTime: "1 hour",
    escalatesTo: "Support Lead",
  },
  {
    id: "sla-002",
    priority: "High",
    description: "Critical business process blocked, payroll or checkout failing",
    firstResponseTime: "2 Hours",
    resolutionTime: "8 Hours",
    escalationTime: "3 hours",
    escalatesTo: "Engineering Escalation Team",
  },
  {
    id: "sla-003",
    priority: "Medium",
    description: "Single feature degradation, non-blocking bug",
    firstResponseTime: "4 Hours",
    resolutionTime: "24 Hours",
    escalationTime: "6 hours",
    escalatesTo: "Senior Support Agent",
  },
  {
    id: "sla-004",
    priority: "Low",
    description: "General question, guidance or minor cosmetics",
    firstResponseTime: "8 Hours",
    resolutionTime: "48 Hours",
    escalationTime: "12 hours",
    escalatesTo: "Customer Success",
  },
];

superRouter.get("/support/sla-policies", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
    if (page?.content && Array.isArray((page.content as any).policies)) {
      return res.json((page.content as any).policies);
    }
    await prisma.cmsPage.upsert({
      where: { slug: "system-sla-policies" },
      create: { slug: "system-sla-policies", title: "SLA Policies", content: { policies: DEFAULT_SLA_POLICIES } },
      update: { content: { policies: DEFAULT_SLA_POLICIES } },
    });
    return res.json(DEFAULT_SLA_POLICIES);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch SLA policies" });
  }
});

superRouter.post("/support/sla-policies", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { priority, description, firstResponseTime, resolutionTime, escalationTime, escalatesTo } = req.body;
    if (!priority || !description) return res.status(400).json({ error: "Priority and description are required" });

    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
    const policies = (page?.content as any)?.policies || DEFAULT_SLA_POLICIES;

    const newPolicy = {
      id: `sla-${Date.now()}`,
      priority,
      description,
      firstResponseTime: firstResponseTime || "2 Hours",
      resolutionTime: resolutionTime || "12 Hours",
      escalationTime: escalationTime || "4 hours",
      escalatesTo: escalatesTo || "Support Lead",
    };

    const updated = [newPolicy, ...policies];
    await prisma.cmsPage.upsert({
      where: { slug: "system-sla-policies" },
      create: { slug: "system-sla-policies", title: "SLA Policies", content: { policies: updated } },
      update: { content: { policies: updated } },
    });

    return res.status(201).json(newPolicy);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create SLA policy" });
  }
});

superRouter.put("/support/sla-policies/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
    const policies = (page?.content as any)?.policies || DEFAULT_SLA_POLICIES;

    const idx = policies.findIndex((p: any) => p.id === id);
    if (idx === -1) return res.status(404).json({ error: "SLA Policy not found" });

    const { name, priority, firstResponseTime, resolutionTime, escalationTime, escalatesTo, firstResponseHours, resolutionHours, businessHoursOnly, status, description } = req.body || {};
    policies[idx] = {
      ...policies[idx],
      ...(name !== undefined ? { name: String(name).trim() } : {}),
      ...(priority !== undefined ? { priority: String(priority).trim() } : {}),
      ...(firstResponseTime !== undefined ? { firstResponseTime: String(firstResponseTime).trim() } : {}),
      ...(resolutionTime !== undefined ? { resolutionTime: String(resolutionTime).trim() } : {}),
      ...(escalationTime !== undefined ? { escalationTime: String(escalationTime).trim() } : {}),
      ...(escalatesTo !== undefined ? { escalatesTo: String(escalatesTo).trim() } : {}),
      ...(firstResponseHours !== undefined ? { firstResponseHours: Number(firstResponseHours) } : {}),
      ...(resolutionHours !== undefined ? { resolutionHours: Number(resolutionHours) } : {}),
      ...(businessHoursOnly !== undefined ? { businessHoursOnly: Boolean(businessHoursOnly) } : {}),
      ...(status !== undefined ? { status: String(status).trim() } : {}),
      ...(description !== undefined ? { description: String(description) } : {}),
    };
    await prisma.cmsPage.update({
      where: { slug: "system-sla-policies" },
      data: { content: { policies } },
    });

    return res.json(policies[idx]);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update SLA policy" });
  }
});

superRouter.delete("/support/sla-policies/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
    const policies = (page?.content as any)?.policies || DEFAULT_SLA_POLICIES;

    const filtered = policies.filter((p: any) => p.id !== id);
    await prisma.cmsPage.update({
      where: { slug: "system-sla-policies" },
      data: { content: { policies: filtered } },
    });

    return res.json({ success: true, message: "SLA policy removed successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete SLA policy" });
  }
});

// ==========================================
// 10. ESCALATION RULES DIRECTORY
// ==========================================
const DEFAULT_ESCALATION_RULES = [
  {
    id: "er-005",
    ruleId: "#ER005",
    triggerType: "SLA Breach",
    priority: "Critical",
    condition: "No resolution",
    escalationLevel: "Level 1",
    escalatesTo: "Team Lead",
    timeThreshold: "30 mins",
    status: "Active",
    actionType: "Notify",
  },
  {
    id: "er-004",
    ruleId: "#ER004",
    triggerType: "SLA Breach",
    priority: "High",
    condition: "No resolution",
    escalationLevel: "Level 1",
    escalatesTo: "Support Lead",
    timeThreshold: "1 hour",
    status: "Active",
    actionType: "Notify + Assign",
  },
  {
    id: "er-003",
    ruleId: "#ER003",
    triggerType: "Status Based",
    priority: "Medium",
    condition: "Ticket in Progress",
    escalationLevel: "Level 1",
    escalatesTo: "Supervisor",
    timeThreshold: "4 hours",
    status: "Active",
    actionType: "Reminder",
  },
  {
    id: "er-002",
    ruleId: "#ER002",
    triggerType: "Priority Based",
    priority: "Medium",
    condition: "Ticket not assigned",
    escalationLevel: "Level 1",
    escalatesTo: "Admin",
    timeThreshold: "6 hours",
    status: "Active",
    actionType: "Notify",
  },
  {
    id: "er-001",
    ruleId: "#ER001",
    triggerType: "Time Based",
    priority: "Low",
    condition: "Pending too long",
    escalationLevel: "Level 2",
    escalatesTo: "Support Lead",
    timeThreshold: "8 hours",
    status: "Active",
    actionType: "Notify + Assign",
  },
];

superRouter.get("/support/escalation-rules", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
    if (page?.content && Array.isArray((page.content as any).rules)) {
      return res.json((page.content as any).rules);
    }
    await prisma.cmsPage.upsert({
      where: { slug: "system-escalation-rules" },
      create: { slug: "system-escalation-rules", title: "Escalation Rules", content: { rules: DEFAULT_ESCALATION_RULES } },
      update: { content: { rules: DEFAULT_ESCALATION_RULES } },
    });
    return res.json(DEFAULT_ESCALATION_RULES);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch escalation rules" });
  }
});

superRouter.post("/support/escalation-rules", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { triggerType, priority, condition, escalationLevel, escalatesTo, timeThreshold, status, actionType } = req.body;
    if (!triggerType || !priority) return res.status(400).json({ error: "Trigger type and priority are required" });

    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
    const rules = (page?.content as any)?.rules || DEFAULT_ESCALATION_RULES;

    const newRule = {
      id: `er-${Date.now()}`,
      ruleId: `#ER00${rules.length + 1}`,
      triggerType,
      priority,
      condition: condition || "No action taken",
      escalationLevel: escalationLevel || "Level 1",
      escalatesTo: escalatesTo || "Support Lead",
      timeThreshold: timeThreshold || "30 mins",
      status: status || "Active",
      actionType: actionType || "Notify",
    };

    const updated = [newRule, ...rules];
    await prisma.cmsPage.upsert({
      where: { slug: "system-escalation-rules" },
      create: { slug: "system-escalation-rules", title: "Escalation Rules", content: { rules: updated } },
      update: { content: { rules: updated } },
    });

    return res.status(201).json(newRule);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create escalation rule" });
  }
});

superRouter.put("/support/escalation-rules/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
    const rules = (page?.content as any)?.rules || DEFAULT_ESCALATION_RULES;

    const idx = rules.findIndex((r: any) => r.id === id);
    if (idx === -1) return res.status(404).json({ error: "Escalation rule not found" });

    const { name, triggerType, condition, escalationLevel, escalatesTo, timeThreshold, actionType, triggerCondition, thresholdMinutes, escalateTo, notifyChannels, priority, status, description } = req.body || {};
    rules[idx] = {
      ...rules[idx],
      ...(name !== undefined ? { name: String(name).trim() } : {}),
      ...(triggerType !== undefined ? { triggerType: String(triggerType).trim() } : {}),
      ...(condition !== undefined ? { condition: String(condition).trim() } : {}),
      ...(escalationLevel !== undefined ? { escalationLevel: String(escalationLevel).trim() } : {}),
      ...(escalatesTo !== undefined ? { escalatesTo: String(escalatesTo).trim() } : {}),
      ...(timeThreshold !== undefined ? { timeThreshold: String(timeThreshold).trim() } : {}),
      ...(actionType !== undefined ? { actionType: String(actionType).trim() } : {}),
      ...(triggerCondition !== undefined ? { triggerCondition: String(triggerCondition) } : {}),
      ...(thresholdMinutes !== undefined ? { thresholdMinutes: Number(thresholdMinutes) } : {}),
      ...(escalateTo !== undefined ? { escalateTo: String(escalateTo) } : {}),
      ...(Array.isArray(notifyChannels) ? { notifyChannels } : {}),
      ...(priority !== undefined ? { priority: String(priority) } : {}),
      ...(status !== undefined ? { status: String(status) } : {}),
      ...(description !== undefined ? { description: String(description) } : {}),
    };
    await prisma.cmsPage.update({
      where: { slug: "system-escalation-rules" },
      data: { content: { rules } },
    });

    return res.json(rules[idx]);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update escalation rule" });
  }
});

superRouter.delete("/support/escalation-rules/:id", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const page = await prisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
    const rules = (page?.content as any)?.rules || DEFAULT_ESCALATION_RULES;

    const filtered = rules.filter((r: any) => r.id !== id);
    await prisma.cmsPage.update({
      where: { slug: "system-escalation-rules" },
      data: { content: { rules: filtered } },
    });

    return res.json({ success: true, message: "Escalation rule removed successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete escalation rule" });
  }
});


superRouter.put("/tenants/:id/status", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const status = String(req.body?.status || "").trim().toLowerCase();
    const reason = req.body?.reason;

    if (!["active", "suspended"].includes(status)) {
      return res.status(400).json({ error: "Status must be 'active' or 'suspended'" });
    }

    if (status === "suspended") {
      const result = await handleTenantSuspension({
        tenantId: id,
        reason,
        actorEmail: req.user?.email,
      });
      return res.json({ success: true, status: "suspended", message: result.message, emailsSent: result.emailsSent });
    } else {
      const result = await handleTenantReactivation({
        tenantId: id,
        actorEmail: req.user?.email,
      });
      return res.json({ success: true, status: "active", message: result.message });
    }
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update tenant status" });
  }
});

// ==========================================
// 12. P01: USER PASSWORD RESET
// ==========================================
const resetPasswordSchema = z.object({
  password: z.string().regex(STRONG_PASSWORD_REGEX, STRONG_PASSWORD_MESSAGE),
  password_confirmation: z.string().optional(),
});

superRouter.put(["/users/:id/reset-password", "/users/:id/password"], requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const body = resetPasswordSchema.parse(req.body);

    if (body.password_confirmation && body.password !== body.password_confirmation) {
      return res.status(400).json({ error: "Password confirmation does not match." });
    }

    const user = await prisma.user.findFirst({
      where: { OR: [{ id }, { profile: { id } }] },
    });
    if (!user) {
      return res.status(404).json({ error: "User account not found." });
    }

    const passwordHash = await hashPasswordQueued(body.password);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    // P1-SESS-002: Immediately revoke all active sessions & invalidate auth caches after Super Admin password reset
    await revokeAllSessions(user.id).catch(() => {});
    invalidateAuthCache(user.id);

    return res.json({
      success: true,
      message: "Password reset successfully.",
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(500).json({ error: err.message || "Failed to reset password." });
  }
});

// ==========================================
// 13. P01: LOGIN HISTORY
// ==========================================
superRouter.get(["/users/login-history", "/login-history"], requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const search = (req.query.search as string) || "";
    const page = Math.max(1, parseInt((req.query.page as string) || "1", 10));
    const perPage = Math.max(1, Math.min(100, parseInt((req.query.per_page as string) || (req.query.limit as string) || "15", 10)));
    const sortField = (req.query.sort_field as string) || "date";
    const sortDirection = ((req.query.sort_direction as string) || "desc").toLowerCase() === "asc" ? "asc" : "desc";

    const where: any = {};
    if (search) {
      where.OR = [
        { ip: { contains: search } },
        { user: { email: { contains: search } } },
        { user: { profile: { fullName: { contains: search } } } },
      ];
    }

    const [total, records] = await Promise.all([
      prisma.loginHistory.count({ where }),
      prisma.loginHistory.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              profile: {
                select: {
                  fullName: true,
                  avatarUrl: true,
                  tenantId: true,
                },
              },
              roles: {
                select: {
                  role: true,
                },
              },
            },
          },
        },
        orderBy: sortField === "ip" ? { ip: sortDirection } : { date: sortDirection },
        skip: (page - 1) * perPage,
        take: perPage,
      }),
    ]);

    const formatted = records.map((r: any) => ({
      id: r.id,
      userId: r.userId,
      ip: r.ip,
      date: r.date,
      details: r.details,
      createdBy: r.createdBy,
      createdAt: r.createdAt,
      user: {
        id: r.user?.id,
        name: r.user?.profile?.fullName || r.user?.email?.split("@")[0] || "User",
        email: r.user?.email,
        avatar: r.user?.profile?.avatarUrl || null,
        type: r.user?.roles?.[0]?.role || "user",
      },
    }));

    return res.json({
      data: formatted,
      total,
      page,
      perPage,
      totalPages: Math.ceil(total / perPage),
      from: (page - 1) * perPage + 1,
      to: Math.min(page * perPage, total),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch login history." });
  }
});

superRouter.get("/users/:id/login-history", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const records = await prisma.loginHistory.findMany({
      where: { userId: id },
      orderBy: { date: "desc" },
      take: 50,
      include: {
        user: {
          select: {
            id: true,
            email: true,
            profile: { select: { fullName: true, avatarUrl: true } },
            roles: { select: { role: true } },
          },
        },
      },
    });

    const formatted = records.map((r: any) => ({
      id: r.id,
      userId: r.userId,
      ip: r.ip,
      date: r.date,
      details: r.details,
      createdAt: r.createdAt,
      user: {
        id: r.user?.id,
        name: r.user?.profile?.fullName || r.user?.email || "User",
        email: r.user?.email,
        avatar: r.user?.profile?.avatarUrl || null,
        type: r.user?.roles?.[0]?.role || "user",
      },
    }));

    return res.json({ data: formatted, total: formatted.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch user login history." });
  }
});

superRouter.delete(["/users/login-history/:id", "/login-history/:id"], requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  return res.status(403).json({
    error: "Security login history records are immutable audit artifacts and cannot be deleted.",
    code: "AUDIT_LOG_IMMUTABLE",
  });
});

// ==========================================
// 14. P02: DATABASE BACKUP & RESTORE
// ==========================================
superRouter.get("/backup/snapshots", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const snapshots = listBackupSnapshots();
    return res.json(snapshots);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list backup snapshots." });
  }
});

superRouter.post("/backup/generate", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const snapshot = await generateDatabaseBackup();
    return res.status(201).json({
      success: true,
      message: "Database backup snapshot generated successfully.",
      snapshot,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to generate database backup." });
  }
});

superRouter.post("/backup/verify-restore/:filename", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { filename } = req.params;
    if (!filename || filename.includes("..") || path.basename(filename) !== filename) {
      return res.status(400).json({ error: "Invalid backup filename." });
    }
    const result = await verifyBackupIntegrityAndDisposableRestore(filename);
    return res.json({
      success: true,
      result,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Backup restore verification failed." });
  }
});

superRouter.get("/backup/download/:filename", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { filename } = req.params;
    if (!filename || filename.includes("..") || path.basename(filename) !== filename) {
      return res.status(400).json({ error: "Invalid backup filename." });
    }
    const safePath = getBackupFilePath(filename);
    if (!safePath || !fs.existsSync(safePath)) {
      return res.status(404).json({ error: "Backup file not found or inaccessible." });
    }

    res.setHeader("Content-Disposition", `attachment; filename="${path.basename(safePath)}"`);
    res.setHeader("Content-Type", "application/octet-stream");

    const stream = fs.createReadStream(safePath);
    stream.on("error", (streamErr) => {
      if (!res.headersSent) {
        res.status(500).json({ error: streamErr.message });
      }
    });
    return stream.pipe(res);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to download backup file." });
  }
});

superRouter.delete("/backup/:filename", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { filename } = req.params;
    if (!filename || filename.includes("..") || path.basename(filename) !== filename) {
      return res.status(400).json({ error: "Invalid backup filename." });
    }
    const success = deleteBackupSnapshot(filename);
    if (!success) {
      return res.status(404).json({ error: "Backup file not found or could not be removed." });
    }
    return res.json({ success: true, message: `Backup file '${filename}' deleted successfully.` });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete backup file." });
  }
});

superRouter.get("/config-audit", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const auditResult = ConfigAuditService.auditEnvironment();
    return res.json({
      success: true,
      audit: auditResult,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to audit system configuration." });
  }
});

// GET /api/super/audit-logs — Platform-wide Super Admin audit trail (survives tenant deletion)
superRouter.get("/audit-logs", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { tenantId, action, actorId, search, from, to } = req.query as Record<string, string | undefined>;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));

    const andConditions: any[] = [{ key: { startsWith: "super_audit." } }];
    if (action && action !== "all") {
      andConditions.push({ key: { contains: action, mode: "insensitive" } });
    }
    const where: any = { scope: "PLATFORM", AND: andConditions };
    if (tenantId && tenantId !== "all") where.scopeId = tenantId;
    if (actorId) where.changedBy = actorId;
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }
    if (search) {
      where.OR = [
        { key: { contains: search, mode: "insensitive" } },
        { changedBy: { contains: search, mode: "insensitive" } },
        { ipAddress: { contains: search, mode: "insensitive" } },
      ];
    }

    const [total, rows] = await Promise.all([
      prisma.settingAudit.count({ where }),
      prisma.settingAudit.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const tenantIds = Array.from(new Set(rows.map((r: any) => r.scopeId).filter(Boolean))) as string[];
    const actorIds = Array.from(new Set(rows.map((r: any) => r.changedBy).filter(Boolean))) as string[];
    const [tenants, actors] = await Promise.all([
      tenantIds.length
        // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for tenant in GET /audit-logs is bounded by parent ID set
        ? prisma.tenant.findMany({ where: { id: { in: tenantIds } }, select: { id: true, name: true, slug: true } })
        : Promise.resolve([] as any[]),
      actorIds.length
        // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for user in GET /audit-logs is bounded by parent ID set
        ? prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, email: true } })
        : Promise.resolve([] as any[]),
    ]);
    const tenantMap = new Map(tenants.map((t: any) => [t.id, t]));
    const actorMap = new Map(actors.map((a: any) => [a.id, a]));

    const data = rows.map((r: any) => {
      const payload = (r.newValueMasked || {}) as any;
      const tenant = r.scopeId ? tenantMap.get(r.scopeId) : null;
      return {
        id: r.id,
        action: payload.action || String(r.key).replace(/^super_audit\./, ""),
        entityType: payload.entityType || null,
        entityId: payload.entityId || null,
        tenantId: r.scopeId,
        tenantName: tenant?.name || (r.scopeId ? "Deleted workspace" : null),
        tenantSlug: tenant?.slug || null,
        actorId: r.changedBy,
        actorEmail: payload.actorEmail || actorMap.get(r.changedBy)?.email || null,
        before: redactAuditPayload(r.oldValueMasked),
        after: redactAuditPayload(payload.after ?? null),
        ipAddress: r.ipAddress,
        userAgent: r.userAgent,
        createdAt: r.createdAt,
      };
    });

    return res.json({ data, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load platform audit logs." });
  }
});

// ==========================================
// 15. P03: MULTILINGUAL PHRASE EDITOR
// ==========================================
superRouter.get("/languages", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const languages = await getLanguagesList();
    return res.json(languages);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch languages list." });
  }
});

superRouter.get("/languages/:code", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.params;
    const phrases = await getLanguagePhrases(code);
    return res.json({ code, phrases });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch language phrases." });
  }
});

superRouter.put("/languages/:code", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.params;
    const phrases = req.body?.phrases || req.body?.data || req.body;
    if (typeof phrases !== "object" || phrases === null) {
      return res.status(400).json({ error: "Phrases dictionary must be a valid JSON object." });
    }
    await saveLanguagePhrases(code, phrases);
    return res.json({
      success: true,
      message: `Translations for '${code}' saved successfully.`,
      code,
      phrases,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save language phrases." });
  }
});

const createLanguageSchema = z.object({
  code: z.string().trim().min(2).max(10),
  name: z.string().trim().min(1).max(255),
  countryCode: z.string().trim().length(2),
});

superRouter.post("/languages", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { code, name, countryCode } = createLanguageSchema.parse(req.body);
    const newLang = await createLanguagePack(code, name, countryCode);
    return res.status(201).json({
      success: true,
      message: `Language '${name}' (${code}) created successfully.`,
      language: newLang,
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0].message });
    }
    return res.status(500).json({ error: err.message || "Failed to create language pack." });
  }
});

superRouter.delete("/languages/:code", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.params;
    await deleteLanguagePack(code);
    return res.json({ success: true, message: `Language '${code}' deleted successfully.` });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to delete language pack." });
  }
});

superRouter.patch("/languages/:code/toggle", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.params;
    const updated = await toggleLanguagePackStatus(code);
    return res.json({
      success: true,
      message: `Language '${code}' status updated.`,
      language: updated,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || "Failed to toggle language status." });
  }
});

// ==========================================
// 11. CORE APPLICATION MODULES GOVERNANCE
// ==========================================
superRouter.get("/core-modules", requireAuth, requireSuperAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const [globalSettings, groupedMods, tenantCount] = await Promise.all([
      getGlobalCoreModuleSettings(),
      prisma.tenantModule.groupBy({
        by: ["moduleKey", "superAdminOverride", "source"],
        _count: { _all: true },
      }),
      prisma.tenant.count(),
    ]);

    const modules = CORE_MODULES.map((mod) => {
      const cfg = globalSettings[mod.key];
      const matchingGroups = groupedMods.filter((r) => resolveCoreModuleKey(r.moduleKey) === mod.key);
      const forceDisabledCount = matchingGroups
        .filter((r) => r.superAdminOverride === "force_disabled")
        .reduce((acc, r) => acc + r._count._all, 0);
      const forceEnabledCount = matchingGroups
        .filter((r) => r.superAdminOverride === "force_enabled")
        .reduce((acc, r) => acc + r._count._all, 0);
      const purchasedCount = matchingGroups
        .filter((r) => r.source === "purchased")
        .reduce((acc, r) => acc + r._count._all, 0);
      const erpResourcesCount = ERP_MODULES.filter((e) => mod.erpModuleKeys.includes(e.key)).reduce(
        (acc, e) => acc + e.resources.length,
        0
      );

      return {
        ...mod,
        globallyAvailable: cfg.globallyAvailable,
        defaultMode: cfg.defaultMode,
        monthlyPrice: cfg.monthlyPrice,
        annualPrice: cfg.annualPrice,
        currency: cfg.currency,
        erpResourcesCount,
        stats: {
          totalTenants: tenantCount,
          forceDisabledCount,
          forceEnabledCount,
          purchasedCount,
        },
      };
    });

    return res.json({ modules });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load Core Modules configuration" });
  }
});

const globalCoreModuleEntrySchema = z.object({
  globallyAvailable: z.boolean().optional(),
  defaultMode: z.enum(["default_enabled", "plan_or_purchase"]).optional(),
  monthlyPrice: z.coerce.number().finite().min(0).max(10_000_000).optional(),
  annualPrice: z.coerce.number().finite().min(0).max(100_000_000).optional(),
  currency: z.string().trim().min(3).max(8).optional(),
});

const putCoreModulesBodySchema = z.object({
  modules: z.record(z.string(), globalCoreModuleEntrySchema).refine((m) => Object.keys(m).length > 0, {
    message: "At least one Core Module configuration entry is required",
  }),
});

superRouter.put("/core-modules", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = putCoreModulesBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid Core Modules policy payload",
        details: parsed.error.issues,
      });
    }

    const updates = parsed.data.modules;
    const unknownKeys = Object.keys(updates).filter((k) => !resolveCoreModuleKey(k));
    if (unknownKeys.length > 0) {
      return res.status(400).json({ error: `Unknown Core Module key(s): ${unknownKeys.join(", ")}` });
    }

    const before = await getGlobalCoreModuleSettings();
    const updated = await saveGlobalCoreModuleSettings(updates, req.user?.userId);
    invalidateAuthCache();
    invalidateWorkspacePolicyCache();

    await writeSuperAuditLog(req, {
      action: "core_modules.policy_update",
      entityType: "CoreModulesPolicy",
      entityId: "platform",
      before,
      after: updated,
    });

    try {
      const { RealtimeFactory } = await import("../services/factories/realtime.factory");
      RealtimeFactory.broadcastSettingsUpdate("PLATFORM", null, "core-modules", Object.keys(updates), Date.now());
    } catch { }

    return res.json({
      success: true,
      message: "Platform Core Modules policy updated",
      modules: updated,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update Core Modules policy" });
  }
});

superRouter.get("/tenants/:id/core-modules", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenant = await prisma.tenant.findUnique({ where: { id: req.params.id }, select: { id: true, name: true, slug: true } });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant not found" });
    }
    const coreModules = await resolveTenantCoreModules(tenant.id);
    return res.json({ tenant, coreModules });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to resolve tenant Core Modules" });
  }
});

const tenantCoreModuleOverrideSchema = z.object({
  superAdminOverride: z.enum(["inherit", "force_enabled", "force_disabled"]).optional(),
  isEnabled: z.boolean().optional(),
  source: z.enum(["default", "plan", "purchased", "super_admin"]).optional(),
  reason: z.string().max(400).optional(),
});

superRouter.put("/tenants/:id/core-modules/:moduleKey", requireAuth, requireSuperAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.params.id;
    const coreKey = resolveCoreModuleKey(req.params.moduleKey);
    if (!coreKey) {
      return res.status(400).json({ error: "Unknown Core Module key: " + req.params.moduleKey });
    }

    const body = tenantCoreModuleOverrideSchema.parse(req.body || {});
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true } });
    if (!tenant) {
      return res.status(404).json({ error: "Tenant not found" });
    }

    const nextOverride = body.superAdminOverride ?? "inherit";
    const nextIsEnabled =
      nextOverride === "force_disabled"
        ? false
        : nextOverride === "force_enabled"
        ? true
        : body.isEnabled ?? true;
    const nextSource =
      nextOverride === "force_enabled"
        ? "super_admin"
        : body.source ?? "default";

    await prisma.tenantModule.upsert({
      where: {
        tenantId_moduleKey: { tenantId, moduleKey: coreKey },
      },
      create: {
        tenantId,
        moduleKey: coreKey,
        isEnabled: nextIsEnabled,
        superAdminOverride: nextOverride,
        source: nextSource,
        updatedByUserId: req.user?.userId || null,
      },
      update: {
        isEnabled: nextIsEnabled,
        superAdminOverride: nextOverride,
        ...(body.source ? { source: body.source } : nextOverride === "force_enabled" ? { source: "super_admin" } : {}),
        updatedByUserId: req.user?.userId || null,
      },
    });

    await prisma.subscriptionPolicyAudit.create({
      data: {
        tenantId,
        actorUserId: req.user!.userId,
        before: { moduleKey: coreKey },
        after: {
          moduleKey: coreKey,
          superAdminOverride: nextOverride,
          isEnabled: nextIsEnabled,
          reason: body.reason || "Super Admin Core Module governance update",
        },
      },
    });

    invalidateAuthCache(undefined, tenantId);
    invalidateWorkspacePolicyCache(tenantId);

    try {
      const { RealtimeFactory } = await import("../services/factories/realtime.factory");
      RealtimeFactory.broadcastSettingsUpdate("TENANT", tenantId, "modules", [coreKey], Date.now());
    } catch { }

    const coreModules = await resolveTenantCoreModules(tenantId);
    return res.json({
      success: true,
      message: `Core Module '${coreKey}' updated for ${tenant.name}`,
      coreModules,
    });
  } catch (err: any) {
    return res.status(err instanceof z.ZodError ? 400 : 500).json({ error: err.message || "Failed to update tenant Core Module" });
  }
});

// Catch-all for unmatched /api/super/* endpoints so they never fall through to tenant-scoped routers (DEFECT-008)
superRouter.use((_req, res: Response) => {
  return res.status(404).json({ error: "Super Admin endpoint not found.", code: "SUPER_ROUTE_NOT_FOUND" });
});


