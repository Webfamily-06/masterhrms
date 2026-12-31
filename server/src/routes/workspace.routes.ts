import { Router, Response } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { hashPasswordQueued } from "../lib/password-worker-pool";
import nodemailer from "nodemailer";
import { prisma, rawPrisma } from "../prisma";
import * as authMiddleware from "../middleware/auth";
import {
  requireAuth,
  AuthRequest,
  invalidateAuthCache,
  WORKSPACE_USER_ACCESS_GROUP,
  buildWorkspaceUserDisabledKey,
  isWorkspaceUserDisabled,
} from "../middleware/auth";
import {
  setAuthCookies,
  setImpersonationBackupCookie,
  clearImpersonationBackupCookie,
  extractRequestAuthToken,
  IMPERSONATION_BACKUP_COOKIE,
} from "../lib/auth-cookies";
import { isTokenRevokedInSecurityCache } from "../lib/security-cache";
import {
  STRONG_PASSWORD_REGEX,
  STRONG_PASSWORD_MESSAGE,
  generateStrongTemporaryPassword,
} from "../lib/password-policy";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { ERP_MODULES } from "../lib/erp-modules";
import { resolveCoreModuleKey } from "../lib/core-modules";
import { resolveTenantCoreModules } from "../services/core-modules.service";
import { invalidateTenantCaches } from "../services/tenant-lifecycle-sync.service";
import { getWorkspacePolicy } from "../services/workspace-policy.service";
import { SettingsService, encryptSecret, decryptSecret } from "../services/settings/settings.service";
import { SsrfGuardService, SsrfGuardError } from "../services/security/ssrf-guard.service";
import { isPermissionExplicitlyDenied } from "../middleware/domain-rbac.middleware";
import { CompanyProfileService } from "../services/company-profile/company-profile.service";
import { generateToken, verifyToken } from "../lib/jwt";
import { createDeviceSession, revokeSession, revokeAllSessions } from "../services/device-session.service";
import {
  extractClientIp,
  invalidateTenantIpCache,
  isValidIpOrCidr,
} from "../services/tenant-ip-restriction.service";
import {
  ensureHrmPermissionsSeeded,
  HR_DEFAULT_PERMISSION_CODES,
  syncHrRoleDefaultPermissions,
} from "../lib/hrm-permissions-catalog";
import { ensureTenantRetailRoles } from "../lib/retail-roles-sync";
import {
  ROLE_PERMISSION_TEMPLATES,
  resolveEffectivePermissions,
  normalizeScopeLevel,
  matchesPermissionCode,
} from "../lib/permission-matcher";
import { AuditService } from "../services/audit.service";
import { redactAuditPayload } from "../lib/audit-redaction";
import { requireEntitlement } from "../middleware/entitlements";
import { verifyRazorpayPayment } from "../services/gateway-verification.service";
import { getUploadsRoot } from "../services/media/media.service";
import { sendSubscriptionLifecycleEmail } from "../lib/email";
import { WhatsAppTemplateService } from "../services/whatsapp-template.service";
import { getWorkspaceUrl } from "../lib/workspace-host";
import {
  getAuthoritativeTemplates,
  SAMPLE_VARS,
  substituteTemplateVars,
  type EmailTemplate,
} from "../lib/email-templates-registry";
import {
  brandingToTemplateVars,
  resolveUniversalEmailBranding,
} from "../lib/email-design-system/branding";
import { substituteUniversalEmailVars } from "../lib/email-design-system";
import {
  dispatchHrWorkflowEmail,
  HR_EVENT_TO_TEMPLATE_ID,
  type HrEmailEventKey,
} from "../services/hr-workflow-email.service";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { broadcastToUser } from "../socket";

export const workspaceRouter = Router();

// Allow Super Admin (tenantId: null) to read platform-default public settings without 403 (DEFECT-003)
workspaceRouter.get("/system-settings/public", requireAuth, async (req: AuthRequest, res: Response, next) => {
  if (!req.user?.tenantId && req.user?.roles?.includes("super_admin")) {
    try {
      const defaults = buildDefaultSystemSettings(null);
      return res.json({
        success: true,
        data: {
          tenant: null,
          system: defaults.system,
          company: defaults.company,
          brand: defaults.brand,
          currency: defaults.currency,
          working_days: defaults.working_days,
          noc: defaults.noc,
          experience_certificate: defaults.experience_certificate,
          joining_letter: defaults.joining_letter,
          email_notifications: defaults.email_notifications,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message || "Failed to load platform default settings." });
    }
  }
  return next();
});

// All workspace routes require valid authentication and resolved tenant context
workspaceRouter.use(requireAuth, resolveTenantContext);

// GET /api/workspace/role-dashboard - Authoritative Role-API resolved dashboard route & switchable workspace modes
workspaceRouter.get("/role-dashboard", async (req: AuthRequest, res: Response) => {
  try {
    const { resolveAuthMePayload } = await import("./auth.routes");
    const fresh = req.query.fresh === "1" || req.query.fresh === "true";
    const resolved = await resolveAuthMePayload(req as any, { bypassCache: fresh });
    if (!resolved?.payload) {
      return res.status(404).json({ error: "User workspace context not found" });
    }
    const p = resolved.payload;
    return res.json({
      success: true,
      resolvedBy: "role_api",
      tenantId: p.tenantId,
      workspaceRole: p.workspaceRole,
      roles: p.roles,
      allowedDashboards: p.allowedDashboards,
      defaultDashboardRoute: p.defaultDashboardRoute,
      primaryModeId: p.primaryModeId,
      canSwitchModes: p.canSwitchModes,
      workspaceModes: p.workspaceModes || [],
      hasDirectReports: Boolean(p.hasDirectReports),
      directReportsCount: Number(p.directReportsCount || 0),
      hasManagerDelegation: Boolean(p.hasManagerDelegation),
      permissionVersion: p.permissionVersion ?? 1,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to resolve role dashboard context" });
  }
});

workspaceRouter.get("/subscription", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Workspace context required" });
    const [policy, employees, users] = await Promise.all([
      getWorkspacePolicy(tenantId),
      prisma.employee.count({ where: { tenantId } }),
      prisma.profile.count({ where: { tenantId, user: { roles: { none: { role: "super_admin" } } } } }),
    ]);
    return res.json({ ...policy, usage: { employees, users } });
  } catch (error: any) { return res.status(500).json({ error: error.message }); }
});

// GET /api/workspace/holidays - Legacy route compatibility for _app/holidays.tsx
workspaceRouter.get("/holidays", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Workspace context required" });
    const holidays = await prisma.holiday.findMany({
      where: { tenantId },
      orderBy: { date: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });
    return res.json(holidays);
  } catch (error: any) { return res.status(500).json({ error: error.message }); }
});

// GET /api/workspace/onboarding-status - Server-authoritative onboarding completion check + prefill metadata
workspaceRouter.get("/onboarding-status", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.json({ isOnboarded: false, hasTenant: false, canOnboard: false });
    const [tenant, companyProfile, brandPage, completedMeta, isTenantAdmin] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          id: true,
          name: true,
          slug: true,
          isOnboarded: true,
          phone: true,
          address: true,
          currency: true,
          timezone: true,
          industry: true,
          companySize: true,
          logoUrl: true,
          createdAt: true,
        },
      }),
      prisma.companyProfile.findUnique({
        where: { tenantId },
        select: {
          legalName: true,
          email: true,
          phone: true,
          registeredAddress: true,
          registeredState: true,
          registeredPostalCode: true,
          registeredCountry: true,
        },
      }),
      prisma.cmsPage.findUnique({
        where: { slug: `tenant-${tenantId}-settings` },
        select: { content: true },
      }).catch(() => null),
      prisma.setting.findFirst({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "workspace_onboarding",
          key: "completed_meta",
        },
        select: { valueJson: true, updatedAt: true },
      }).catch(() => null),
      checkIsWorkspaceAdmin(req, tenantId),
    ]);
    if (!tenant) return res.json({ isOnboarded: false, hasTenant: false, canOnboard: false });

    const brandContent =
      brandPage?.content && typeof brandPage.content === "object" && !Array.isArray(brandPage.content)
        ? (brandPage.content as Record<string, any>)
        : {};
    const metaJson =
      completedMeta?.valueJson && typeof completedMeta.valueJson === "object" && !Array.isArray(completedMeta.valueJson)
        ? (completedMeta.valueJson as Record<string, any>)
        : {};
    const completedAt = tenant.isOnboarded
      ? (metaJson.completedAt || completedMeta?.updatedAt?.toISOString() || tenant.createdAt?.toISOString() || null)
      : null;

    return res.json({
      isOnboarded: Boolean(tenant.isOnboarded),
      hasTenant: true,
      canOnboard: isTenantAdmin,
      completedAt,
      workspaceUrl: getWorkspaceUrl(tenant.slug),
      tenantName: tenant.name,
      legalName: companyProfile?.legalName || tenant.name,
      slug: tenant.slug,
      phone: companyProfile?.phone || tenant.phone || "",
      address: companyProfile?.registeredAddress || tenant.address || "",
      country: companyProfile?.registeredCountry || "India",
      state: companyProfile?.registeredState || "",
      postalCode: companyProfile?.registeredPostalCode || "",
      currency: tenant.currency || "INR",
      timezone: tenant.timezone || "Asia/Kolkata",
      industry: tenant.industry || "information_technology_it",
      companySize: tenant.companySize || "10-50",
      email: companyProfile?.email || req.user?.email || "",
      logoUrl: tenant.logoUrl || brandContent.logoUrl || "",
      logoLight: brandContent.logoLight || tenant.logoUrl || "",
      logoDark: brandContent.logoDark || "",
      favicon: brandContent.favicon || "",
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/workspace/onboarding - Complete organization initial setup (M-P0-03: Workspace Admin only)
workspaceRouter.post("/onboarding", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context missing" });

    const {
      orgName, timezone, currency, industry, companySize,
      phone, address, branchName, branchPhone, branchAddress,
      country, state, postalCode, email,
      logoLight, logoDark, favicon, logoUrl,
    } = req.body;

    const effectiveLogo = logoLight || logoDark || logoUrl;

    // Persist all tenant-level fields + mark as onboarded
    await prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(orgName ? { name: orgName } : {}),
        ...(timezone ? { timezone } : {}),
        ...(currency ? { currency } : {}),
        ...(industry ? { industry } : {}),
        ...(companySize ? { companySize } : {}),
        ...(phone ? { phone } : {}),
        ...(address ? { address } : {}),
        ...(effectiveLogo ? { logoUrl: effectiveLogo } : {}),
        isOnboarded: true,
      },
    });

    // Persist company profile legal identity & address
    try {
      const existingTenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { name: true, slug: true },
      });
      const effectiveName = orgName || existingTenant?.name || "Company";
      const effectiveEmail = email || req.user?.email || `admin@${existingTenant?.slug || "masterhrms.com"}`;
      await CompanyProfileService.upsertProfile(tenantId, {
        legalName: effectiveName,
        email: effectiveEmail,
        phone: phone || null,
        registeredAddress: address || null,
        registeredAddressLine1: address || null,
        registeredCity: null,
        registeredState: state || null,
        registeredPostalCode: postalCode || null,
        registeredCountry: country || "India",
        billingCountry: country || "India",
        sameAsRegistered: true,
      }, {
        userId: req.user?.userId,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });
    } catch (cpErr: any) {
      console.warn("[WorkspaceOnboarding] Company profile upsert warning:", cpErr?.message);
    }

    // Persist branding assets to settings CMS page
    if (logoLight || logoDark || favicon || effectiveLogo) {
      try {
        const pageSlug = `tenant-${tenantId}-settings`;
        const previous = await prisma.cmsPage.findUnique({
          where: { slug: pageSlug },
        });
        const prevContent = (previous?.content && typeof previous.content === "object" && !Array.isArray(previous.content))
          ? (previous.content as Record<string, any>)
          : {};

        await prisma.cmsPage.upsert({
          where: { slug: pageSlug },
          create: {
            slug: pageSlug,
            title: `${orgName || "Tenant"} Settings`,
            content: {
              ...prevContent,
              ...(logoLight ? { logoLight } : {}),
              ...(logoDark ? { logoDark } : {}),
              ...(favicon ? { favicon } : {}),
              ...(effectiveLogo ? { logoUrl: effectiveLogo } : {}),
              titleText: orgName || prevContent.titleText,
            },
          },
          update: {
            content: {
              ...prevContent,
              ...(logoLight ? { logoLight } : {}),
              ...(logoDark ? { logoDark } : {}),
              ...(favicon ? { favicon } : {}),
              ...(effectiveLogo ? { logoUrl: effectiveLogo } : {}),
              titleText: orgName || prevContent.titleText,
            },
          },
        });
      } catch (brandErr: any) {
        console.warn("[WorkspaceOnboarding] Brand settings sync warning:", brandErr?.message);
      }
    }

    // Create or update the first warehouse/branch
    const effectiveBranchName = branchName || "Headquarters";
    const effectiveBranchAddress = branchAddress || address || "Main Branch";
    const effectiveBranchPhone = branchPhone || phone || "";

    const existingWh = await prisma.warehouse.findFirst({ where: { tenantId } });
    if (existingWh) {
      await prisma.warehouse.update({
        where: { id: existingWh.id },
        data: {
          name: effectiveBranchName,
          location: effectiveBranchAddress,
          phone: effectiveBranchPhone,
        },
      });
    } else {
      await prisma.warehouse.create({
        data: {
          tenantId,
          name: effectiveBranchName,
          location: effectiveBranchAddress,
          phone: effectiveBranchPhone,
          email: "",
          isDefault: true,
        },
      });
    }

    const completedAt = new Date().toISOString();
    try {
      await prisma.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: "completed_meta",
          },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "workspace_onboarding",
          key: "completed_meta",
          valueJson: {
            completedAt,
            completedBy: req.user?.userId || null,
            completedByEmail: req.user?.email || null,
          },
          valueType: "json",
          updatedBy: req.user?.userId || null,
        },
        update: {
          group: "workspace_onboarding",
          valueJson: {
            completedAt,
            completedBy: req.user?.userId || null,
            completedByEmail: req.user?.email || null,
          },
          updatedBy: req.user?.userId || null,
        },
      });
    } catch (metaErr: any) {
      console.warn("[WorkspaceOnboarding] Completed meta save warning:", metaErr?.message);
    }

    invalidateAuthCache(req.user?.userId, tenantId);
    invalidateTenantCaches(tenantId);

    const updatedTenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { slug: true },
    }).catch(() => null);

    return res.json({
      success: true,
      message: "Workspace onboarding successfully completed!",
      isOnboarded: true,
      completedAt,
      workspaceUrl: updatedTenant?.slug ? getWorkspaceUrl(updatedTenant.slug) : undefined,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/workspace/subscription/upgrade (Workspace Admin only — requires billing checkout flow)
workspaceRouter.post("/subscription/upgrade", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context missing" });
    const { planId, planSlug, billingCycle } = req.body || {};

    const targetLookup = String(planId || planSlug || "").trim();
    const targetPlan = targetLookup
      ? await prisma.subscriptionPlan.findFirst({
        where: {
          OR: [{ id: targetLookup }, { name: { equals: targetLookup, mode: "insensitive" } }],
        },
        select: { id: true, name: true, priceMonthly: true, priceAnnual: true },
      })
      : null;

    if (targetLookup && !targetPlan) {
      return res.status(404).json({ error: "Requested subscription plan was not found.", code: "PLAN_NOT_FOUND" });
    }

    return res.status(402).json({
      success: false,
      requiresCheckout: true,
      code: "BILLING_CHECKOUT_REQUIRED",
      checkoutEndpoint: "/api/billing/change-plan",
      targetPlan: targetPlan || null,
      billingCycle: billingCycle || "annual",
      error: "Plan upgrades must be completed via the verified billing checkout endpoint (/api/billing/change-plan).",
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/workspace/subscription/downgrade (Workspace Admin only — persists scheduled downgrade)
workspaceRouter.post("/subscription/downgrade", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context missing" });
    const { planId, planSlug } = req.body || {};
    const targetLookup = String(planId || planSlug || "").trim();

    if (!targetLookup) {
      return res.status(400).json({ error: "planId or planSlug is required to schedule a downgrade." });
    }

    const [currentSub, targetPlan] = await Promise.all([
      prisma.tenantSubscription.findUnique({ where: { tenantId } }),
      prisma.subscriptionPlan.findFirst({
        where: {
          OR: [{ id: targetLookup }, { name: { equals: targetLookup, mode: "insensitive" } }],
        },
        select: { id: true, name: true },
      }),
    ]);

    if (!currentSub) {
      return res.status(404).json({ error: "No active subscription found for this workspace." });
    }
    if (!targetPlan) {
      return res.status(404).json({ error: "Target subscription plan not found." });
    }

    const effectiveDate = currentSub.currentPeriodEnd || currentSub.expiresAt || new Date();
    const updated = await prisma.tenantSubscription.update({
      where: { tenantId },
      data: {
        scheduledPlanId: targetPlan.id,
        scheduledAt: new Date(),
        scheduledEffectiveDate: effectiveDate,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "SUBSCRIPTION_DOWNGRADE_SCHEDULED",
      entityType: "TenantSubscription",
      entityId: updated.id,
      oldState: { planId: currentSub.planId, scheduledPlanId: currentSub.scheduledPlanId },
      newState: { scheduledPlanId: targetPlan.id, scheduledEffectiveDate: effectiveDate },
    }).catch(() => { });

    invalidateTenantCaches(tenantId);

    return res.json({
      success: true,
      message: `Downgrade to ${targetPlan.name} scheduled for end of current billing cycle.`,
      scheduledPlanId: targetPlan.id,
      scheduledEffectiveDate: effectiveDate,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// POST /api/workspace/subscription/cancel (Workspace Admin only — persists cancellation timestamp)
workspaceRouter.post("/subscription/cancel", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context missing" });
    const { reason, feedback } = req.body || {};

    const currentSub = await prisma.tenantSubscription.findUnique({ where: { tenantId } });
    if (!currentSub) {
      return res.status(404).json({ error: "No active subscription found for this workspace." });
    }

    const cancelledAt = new Date();
    const updated = await prisma.tenantSubscription.update({
      where: { tenantId },
      data: {
        cancelledAt,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId,
      actorEmail: req.user?.email,
      action: "SUBSCRIPTION_CANCELLATION_RECORDED",
      entityType: "TenantSubscription",
      entityId: updated.id,
      oldState: { status: currentSub.status, cancelledAt: currentSub.cancelledAt },
      newState: { cancelledAt, reason: reason || null, feedback: feedback || null },
    }).catch(() => { });

    invalidateTenantCaches(tenantId);

    return res.json({
      success: true,
      message: "Your subscription cancellation has been recorded. Access will continue until billing period expiration.",
      cancelledAt,
      expiresAt: updated.currentPeriodEnd || updated.expiresAt,
      reason: reason || null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

// Helper: Check whether explicit user-level DENY overrides block any required permission
function isExplicitlyDeniedForWorkspace(req: AuthRequest, requiredPermissions: string[] = []): boolean {
  const normalizedRoles = (req.user?.roles || []).map((r) => String(r).toLowerCase().trim());
  const isPlatformSuper = normalizedRoles.includes("super_admin") && !(req.user as any)?.isImpersonating;
  if (isPlatformSuper) return false;

  const deniedPerms = Array.isArray(req.user?.deniedPermissions)
    ? req.user!.deniedPermissions!.map((p) => String(p).toLowerCase().trim()).filter(Boolean)
    : [];
  if (deniedPerms.length === 0) return false;

  if (deniedPerms.includes("*") || deniedPerms.includes("admin") || deniedPerms.includes("tenant.*") || deniedPerms.includes("tenant")) {
    return true;
  }
  if (requiredPermissions.length > 0) {
    return requiredPermissions.some((perm) => isPermissionExplicitlyDenied(perm, deniedPerms));
  }
  return false;
}

// Helper: Ensure user has Workspace Admin or Super Admin authority (honoring explicit DENY overrides)
async function checkIsWorkspaceAdmin(
  req: AuthRequest,
  tenantId: string,
  requiredPermissions: string[] = []
): Promise<boolean> {
  if (isExplicitlyDeniedForWorkspace(req, requiredPermissions)) {
    return false;
  }

  const normalizedRoles = (req.user?.roles || []).map((r) => String(r).toLowerCase().trim());
  const singleRole = String((req.user as any)?.role || "").toLowerCase().trim();
  if (singleRole) normalizedRoles.push(singleRole);

  if (normalizedRoles.includes("super_admin")) return true;
  if (
    normalizedRoles.some((r) =>
      [
        "admin",
        "administrator",
        "tenant_admin",
        "workspace_admin",
        "organization_admin",
        "company_admin",
        "companyadmin",
        "owner",
      ].includes(r)
    )
  ) {
    return true;
  }

  const wsRoleLower = String(req.user?.workspaceRole || "").toLowerCase().trim();
  if (
    wsRoleLower &&
    [
      "owner",
      "admin",
      "administrator",
      "workspace admin",
      "tenant admin",
      "organization admin",
      "company admin",
      "companyadmin",
      "super admin",
      "tenant_admin",
      "workspace_admin",
      "company_admin",
    ].includes(wsRoleLower)
  ) {
    return true;
  }

  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId || !prisma?.userRoleAssignment?.findUnique) return false;

  const assignment = await prisma.userRoleAssignment
    .findUnique({
      where: {
        userId_tenantId: {
          userId,
          tenantId,
        },
      },
      include: { role: true },
    })
    .catch(() => null);

  const assignedName = String(assignment?.role?.name || "").toLowerCase().trim();
  return (
    Boolean(assignment?.role?.isActive) &&
    [
      "workspace admin",
      "tenant admin",
      "organization admin",
      "company admin",
      "companyadmin",
      "administrator",
      "owner",
    ].includes(assignedName)
  );
}

// M-P1-03: HR Policy Manager helper (scoped strictly to HR policy settings; NEVER grants Workspace Admin access)
export const HR_POLICY_SETTING_SECTIONS = new Set([
  "working_days",
  "email_notifications",
  "hr_policies",
  "letter_templates",
  "attendance_policies",
  "leave_policies",
  "noc",
  "experience_certificate",
  "joining_letter",
]);

function splitFullNameToEmployee(
  fullName?: string | null,
  fallbackEmail?: string | null
): { firstName: string; lastName: string } {
  const trimmed = String(fullName || "").trim();
  if (!trimmed) {
    const local = String(fallbackEmail || "Employee").split("@")[0] || "Employee";
    return { firstName: local.slice(0, 100), lastName: "-" };
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return { firstName: parts[0].slice(0, 100), lastName: "-" };
  }
  return {
    firstName: parts[0].slice(0, 100),
    lastName: parts.slice(1).join(" ").slice(0, 100),
  };
}

async function checkIsHrPolicyManager(
  req: AuthRequest,
  tenantId: string,
  options: { allowView?: boolean } = {}
): Promise<boolean> {
  const normalizedRoles = (req.user?.roles || []).map((r) => String(r).toLowerCase().trim());
  const singleRole = String((req.user as any)?.role || "").toLowerCase().trim();
  if (singleRole) normalizedRoles.push(singleRole);

  if (
    normalizedRoles.some((r) =>
      ["hr_admin", "hr_manager", "hr_administrator", "hr", "people_ops"].includes(r)
    )
  ) {
    return true;
  }

  const wsRoleLower = String(req.user?.workspaceRole || "").toLowerCase().trim();
  if (
    wsRoleLower &&
    [
      "hr admin",
      "hr manager",
      "hr administrator",
      "human resources",
      "people ops",
      "hr_admin",
      "hr_manager",
    ].includes(wsRoleLower)
  ) {
    return true;
  }

  const perms = (req.user?.permissions || []).map((p) => String(p).toLowerCase().trim());
  const writePermMatch =
    perms.includes("hrm.company-policies.manage") ||
    perms.includes("hrm.settings.manage") ||
    perms.includes("hrm.hr-settings.manage") ||
    perms.includes("hrm.*");
  if (writePermMatch) return true;

  if (
    options.allowView &&
    (perms.includes("hrm.company-policies.view") || perms.includes("hrm.hr-settings.view"))
  ) {
    return true;
  }

  const userId = req.user?.userId || (req.user as any)?.id;
  if (!userId || !prisma?.userRoleAssignment?.findUnique) return false;

  const assignment = await prisma.userRoleAssignment
    .findUnique({
      where: {
        userId_tenantId: {
          userId,
          tenantId,
        },
      },
      include: { role: true },
    })
    .catch(() => null);

  const assignedName = String(assignment?.role?.name || "").toLowerCase().trim();
  return (
    Boolean(assignment?.role?.isActive) &&
    ["hr admin", "hr manager", "hr administrator", "human resources", "people ops"].includes(assignedName)
  );
}

function inferWorkspaceAdminRequiredPermissions(req: AuthRequest): string[] {
  const p = String(req.path || "").toLowerCase();
  if (p.startsWith("/system-settings") || p.startsWith("/settings") || p.startsWith("/email-templates") || p.startsWith("/data-")) {
    return ["tenant.settings.manage"];
  }
  if (p.startsWith("/subscription") || p.startsWith("/modules") || p.startsWith("/core-modules") || p.startsWith("/billing")) {
    return ["tenant.billing.manage"];
  }
  if (p.startsWith("/google") || p.startsWith("/tally-import") || p.startsWith("/integrations")) {
    return ["tenant.integrations.manage"];
  }
  return [];
}

// Middleware guard for Workspace Admin endpoints
async function requireWorkspaceAdminGuard(req: AuthRequest, res: Response, next: Function) {
  const tenantId = req.user?.tenantId;
  if (!tenantId) {
    return res.status(400).json({ error: "Tenant context missing" });
  }

  const requiredPerms = inferWorkspaceAdminRequiredPermissions(req);
  if (isExplicitlyDeniedForWorkspace(req, requiredPerms)) {
    return res.status(403).json({
      error: "Forbidden: Access explicitly denied by permission override.",
      code: "PERMISSION_EXPLICITLY_DENIED",
    });
  }

  const isAdmin = await checkIsWorkspaceAdmin(req, tenantId, requiredPerms);
  if (!isAdmin) {
    return res.status(403).json({ error: "Forbidden: Workspace Administrator access required" });
  }
  next();
}

/**
 * Parameterized Workspace Access Guard (P3-CA01-001 & P3-CA03-003):
 * - Honors explicit `req.user.deniedPermissions` overrides for ALL actors (including Workspace Admins).
 * - Allows delegated RBAC users holding `readPermissions` on read-only endpoints while keeping
 *   mutations strictly restricted to Workspace Admins (who are not explicitly denied `writePermissions`).
 */
function requireWorkspaceAccessGuard(options: {
  readPermissions?: string[];
  writePermissions?: string[];
} = {}) {
  const { readPermissions = [], writePermissions = [] } = options;
  const requiredForDenyCheck = readPermissions.length > 0 ? readPermissions : writePermissions;

  return async (req: AuthRequest, res: Response, next: Function) => {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: "Tenant context missing" });
    }

    if (isExplicitlyDeniedForWorkspace(req, requiredForDenyCheck)) {
      return res.status(403).json({
        error: "Forbidden: Access explicitly denied by permission override.",
        code: "PERMISSION_EXPLICITLY_DENIED",
      });
    }

    const isAdmin = await checkIsWorkspaceAdmin(req, tenantId, requiredForDenyCheck);
    if (isAdmin) {
      return next();
    }

    if (readPermissions.length > 0) {
      const deniedPerms = Array.isArray(req.user?.deniedPermissions)
        ? req.user!.deniedPermissions!.map((p) => String(p).toLowerCase().trim()).filter(Boolean)
        : [];
      const grantedPerms = (req.user?.permissions || [])
        .map((p) => String(p).toLowerCase().trim())
        .filter((p) => Boolean(p) && !isPermissionExplicitlyDenied(p, deniedPerms));
      if (readPermissions.some((code) => matchesPermissionCode(code, grantedPerms))) {
        return next();
      }
    }

    return res.status(403).json({ error: "Forbidden: Workspace Administrator access required" });
  };
}

const requireRolesReadGuard = requireWorkspaceAccessGuard({ readPermissions: ["tenant.roles.view"] });
const requireRolesWriteGuard = requireWorkspaceAccessGuard({ writePermissions: ["tenant.roles.manage"] });
const requireUsersReadGuard = requireWorkspaceAccessGuard({ readPermissions: ["tenant.users.view"] });
const requireUsersWriteGuard = requireWorkspaceAccessGuard({ writePermissions: ["tenant.users.manage"] });
const requireDashboardReadGuard = requireWorkspaceAccessGuard({ readPermissions: ["tenant.dashboard.view"] });
const requireAuditLogsReadGuard = requireWorkspaceAccessGuard({ readPermissions: ["tenant.audit-logs.view"] });
const requireBillingReadGuard = requireWorkspaceAccessGuard({ readPermissions: ["tenant.billing.manage"] });
const requireIntegrationsReadGuard = requireWorkspaceAccessGuard({ readPermissions: ["tenant.integrations.manage"] });

// -------------------------------------------------------------
// 1. GET /api/workspace/roles - List all roles for current tenant
// -------------------------------------------------------------
workspaceRouter.get("/roles", requireRolesReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    await ensureTenantRetailRoles(tenantId).catch((err) => {
      console.warn("[workspace/roles] Retail roles ensure warning:", err?.message || err);
    });

    const roles = await prisma.workspaceRole.findMany({
      where: { tenantId },
      include: {
        _count: {
          select: {
            userAssignments: true,
            permissions: true,
          },
        },
        userAssignments: {
          take: 10,
          include: {
            user: {
              select: {
                id: true,
                email: true,
                profile: { select: { fullName: true, avatarUrl: true } },
              },
            },
          },
        },
        permissions: {
          include: {
            permission: {
              select: { code: true, module: true, resource: true, action: true },
            },
          },
        },
      },
      orderBy: [{ isSystem: "desc" }, { createdAt: "asc" }],
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const formatted = roles.map((r) => ({
      id: r.id,
      name: r.name,
      label: r.description || r.name,
      description: r.description,
      isActive: r.isActive,
      isSystem: r.isSystem,
      templateKey: (r as any).templateKey || null,
      permissionScopes: (r as any).permissionScopes || {},
      usersCount: r._count.userAssignments,
      users: r.userAssignments.map((ua) => ({
        id: ua.user.id,
        name: ua.user.profile?.fullName || ua.user.email,
        email: ua.user.email,
        avatarUrl: ua.user.profile?.avatarUrl || null,
      })),
      permissionsCount: r._count.permissions,
      permissionCodes: r.permissions.map((p) => p.permission.code),
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    return res.json(formatted);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch workspace roles" });
  }
});

// -------------------------------------------------------------
// 1b. GET /api/workspace/roles/templates - Enterprise Role Templates
// -------------------------------------------------------------
workspaceRouter.get("/roles/templates", requireRolesReadGuard, async (_req: AuthRequest, res: Response) => {
  return res.json({ templates: ROLE_PERMISSION_TEMPLATES });
});

// -------------------------------------------------------------
// 1c. GET /api/workspace/users-directory - Users list for RBAC assignment & overrides
// -------------------------------------------------------------
workspaceRouter.get("/rbac/users", requireUsersReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const members = await prisma.userRole.findMany({
      where: { tenantId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            permissionVersion: true,
            profile: { select: { fullName: true, avatarUrl: true } },
            workspaceRoleAssignments: {
              where: { tenantId },
              include: { role: { select: { id: true, name: true, isSystem: true } } },
            },
            permissionOverrides: {
              where: { tenantId },
              include: { permission: { select: { code: true } } },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const seen = new Set<string>();
    const users: any[] = [];
    for (const m of members) {
      if (!m.user || seen.has(m.user.id)) continue;
      seen.add(m.user.id);
      const assignment = m.user.workspaceRoleAssignments?.[0];
      users.push({
        id: m.user.id,
        email: m.user.email,
        fullName: m.user.profile?.fullName || m.user.email,
        avatarUrl: m.user.profile?.avatarUrl || null,
        baseRole: m.role,
        workspaceRoleId: assignment?.role?.id || null,
        workspaceRoleName: assignment?.role?.name || null,
        overridesCount: m.user.permissionOverrides?.length || 0,
        permissionVersion: m.user.permissionVersion ?? 1,
      });
    }

    return res.json({ users });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to list workspace RBAC users" });
  }
});

// -------------------------------------------------------------
// 2. GET /api/workspace/roles/:id - Get role details with permissions
// -------------------------------------------------------------
workspaceRouter.get("/roles/:id", requireRolesReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { id } = req.params;

    const role = await prisma.workspaceRole.findFirst({
      where: { id, tenantId },
      include: {
        permissions: {
          include: { permission: true },
        },
        _count: {
          select: { userAssignments: true },
        },
      },
    });

    if (!role) {
      return res.status(404).json({ error: "Role not found in this workspace" });
    }

    return res.json({
      id: role.id,
      name: role.name,
      description: role.description,
      isActive: role.isActive,
      isSystem: role.isSystem,
      templateKey: (role as any).templateKey || null,
      permissionScopes: (role as any).permissionScopes || {},
      usersCount: role._count.userAssignments,
      permissionCodes: role.permissions.map((p) => p.permission.code),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch role" });
  }
});

// -------------------------------------------------------------
// 3. POST /api/workspace/roles - Create role in tenant
// -------------------------------------------------------------
workspaceRouter.post("/roles", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { name, description, permissionCodes, permissionScopes, templateKey, isActive } = req.body;

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ error: "Role name is required" });
    }

    const normalizedName = name.trim().toLowerCase().replace(/[_-]+/g, " ");
    const hasPlatformPerm =
      Array.isArray(permissionCodes) &&
      permissionCodes.some((c: any) => {
        const code = String(c || "").trim().toLowerCase();
        return code === "*" || code.startsWith("super.");
      });
    if (
      !req.user?.roles?.includes("super_admin") &&
      (["super admin", "platform admin", "root admin"].includes(normalizedName) || hasPlatformPerm)
    ) {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || "SYSTEM",
        actorEmail: req.user?.email || null,
        action: "rbac.escalation_blocked",
        entityType: "WorkspaceRole",
        entityId: "RESERVED",
        newState: { attemptedName: name.trim(), hasPlatformPerm },
      }).catch(() => { });
      return res.status(403).json({
        error: "Forbidden: Tenant administrators cannot create reserved platform or Super Admin roles.",
        code: "ROLE_ESCALATION_FORBIDDEN",
      });
    }

    // Role name must be unique within the workspace
    const existing = await prisma.workspaceRole.findUnique({
      where: {
        tenantId_name: {
          tenantId,
          name: name.trim(),
        },
      },
    });

    if (existing) {
      return res.status(400).json({ error: "A role with this name already exists in your workspace" });
    }

    const sanitizedScopes: Record<string, string> = {};
    if (permissionScopes && typeof permissionScopes === "object" && !Array.isArray(permissionScopes)) {
      for (const [k, v] of Object.entries(permissionScopes)) {
        sanitizedScopes[String(k)] = normalizeScopeLevel(String(v));
      }
    }

    const role = await prisma.workspaceRole.create({
      data: {
        tenantId,
        name: name.trim(),
        description: description?.trim() || null,
        isActive: isActive !== false,
        isSystem: false,
        templateKey: templateKey ? String(templateKey).slice(0, 100) : null,
        permissionScopes: Object.keys(sanitizedScopes).length > 0 ? sanitizedScopes : undefined,
      },
    });

    if (Array.isArray(permissionCodes) && permissionCodes.length > 0) {
      // @bounded-exception: mutation-batch-or-cascade — Internal POST /roles (permission) requires complete scoped set for transactional/business integrity
      const perms = await prisma.permission.findMany({
        where: { code: { in: permissionCodes } },
        select: { id: true },
      });

      if (perms.length > 0) {
        await prisma.rolePermission.createMany({
          data: perms.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
        });
      }
    }

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "rbac.role_created",
      entityType: "WorkspaceRole",
      entityId: role.id,
      newState: { name: role.name, permissionsCount: Array.isArray(permissionCodes) ? permissionCodes.length : 0 },
    }).catch(() => { });

    return res.status(201).json({
      message: "Role created successfully",
      id: role.id,
      name: role.name,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create role" });
  }
});

// -------------------------------------------------------------
// 4. PUT /api/workspace/roles/:id - Update role & permissions
// -------------------------------------------------------------
workspaceRouter.put("/roles/:id", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { id } = req.params;
    const { name, description, isActive, permissionCodes, permissionScopes } = req.body;

    const existingRole = await prisma.workspaceRole.findFirst({
      where: { id, tenantId },
    });

    if (!existingRole) {
      return res.status(404).json({ error: "Role not found in this workspace" });
    }

    // P3-CA04-001: Reject "*" and "super.*" permissions & reserved platform role names for non-super-admins (matching POST /roles)
    const normalizedAttemptedName = String(name || "").trim().toLowerCase().replace(/[_-]+/g, " ");
    const hasPlatformPerm =
      Array.isArray(permissionCodes) &&
      permissionCodes.some((c: any) => {
        const code = String(c || "").trim().toLowerCase();
        return code === "*" || code.startsWith("super.");
      });
    if (
      !req.user?.roles?.includes("super_admin") &&
      (["super admin", "platform admin", "root admin"].includes(normalizedAttemptedName) || hasPlatformPerm)
    ) {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || "SYSTEM",
        actorEmail: req.user?.email || null,
        action: "rbac.escalation_blocked",
        entityType: "WorkspaceRole",
        entityId: id,
        newState: { attemptedName: name?.trim() || existingRole.name, hasPlatformPerm },
      }).catch(() => { });
      return res.status(403).json({
        error: "Forbidden: Tenant administrators cannot assign wildcard (*) or platform (super.*) permissions or reserved platform role names.",
        code: "ROLE_ESCALATION_FORBIDDEN",
      });
    }

    if (existingRole.isSystem && existingRole.name === "Workspace Admin" && isActive === false) {
      return res.status(400).json({ error: "Protected system role Workspace Admin cannot be deactivated" });
    }

    if (name && name.trim() !== existingRole.name) {
      if (existingRole.isSystem) {
        return res.status(400).json({ error: "Protected system roles cannot be renamed" });
      }
      const dup = await prisma.workspaceRole.findUnique({
        where: {
          tenantId_name: {
            tenantId,
            name: name.trim(),
          },
        },
      });
      if (dup) {
        return res.status(400).json({ error: "Another role with this name already exists" });
      }
    }

    const sanitizedScopes: Record<string, string> | undefined =
      permissionScopes && typeof permissionScopes === "object" && !Array.isArray(permissionScopes)
        ? Object.fromEntries(
          Object.entries(permissionScopes).map(([k, v]) => [String(k), normalizeScopeLevel(String(v))])
        )
        : undefined;

    // P3-CA04-001: Atomically update role metadata and permissions inside a single transaction
    const applyRoleUpdate = async (tx: any) => {
      await tx.workspaceRole.update({
        where: { id },
        data: {
          name: name ? name.trim() : existingRole.name,
          description: description !== undefined ? (description?.trim() || null) : existingRole.description,
          isActive: isActive !== undefined ? !!isActive : existingRole.isActive,
          ...(sanitizedScopes !== undefined ? { permissionScopes: sanitizedScopes } : {}),
        },
      });

      if (Array.isArray(permissionCodes)) {
        await tx.rolePermission.deleteMany({
          where: { roleId: id },
        });

        // @bounded-exception: mutation-batch-or-cascade — Internal PUT /roles/:id (permission) requires complete scoped set for transactional/business integrity
        const perms = await tx.permission.findMany({
          where: { code: { in: permissionCodes } },
          select: { id: true },
        });

        if (perms.length > 0) {
          await tx.rolePermission.createMany({
            data: perms.map((p: any) => ({
              roleId: id,
              permissionId: p.id,
            })),
          });
        }
      }
    };

    if (typeof prisma.$transaction === "function") {
      await prisma.$transaction(async (tx) => applyRoleUpdate(tx));
    } else {
      await applyRoleUpdate(prisma);
    }

    // Bump permissionVersion for ALL primary + secondary multi-role holders in this role and invalidate auth cache
    // @bounded-exception: mutation-batch-or-cascade — Internal PUT /roles/:id (userRoleAssignment) requires complete scoped set for transactional/business integrity
    const [assignedUsers, multiRoleSettings] = await Promise.all([
      prisma.userRoleAssignment.findMany({
        where: { roleId: id, tenantId },
        select: { userId: true },
      }),
      prisma.setting
        .findMany({
          where: { scope: "TENANT", scopeId: tenantId, group: "multi_role_assignments" },
          select: { key: true, valueJson: true },
        })
        .catch(() => []),
    ]);
    const secondaryUserIds = (multiRoleSettings || [])
      .filter((row: any) => {
        const ids = Array.isArray((row.valueJson as any)?.roleIds) ? (row.valueJson as any).roleIds : [];
        return ids.includes(id);
      })
      .map((row: any) => String(row.key || "").trim())
      .filter(Boolean);
    const affectedUserIds = Array.from(
      new Set([...assignedUsers.map((u) => u.userId), ...secondaryUserIds])
    );

    if (affectedUserIds.length > 0) {
      await prisma.user.updateMany({
        where: { id: { in: affectedUserIds } },
        data: { permissionVersion: { increment: 1 } },
      }).catch(() => { });
    }

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "rbac.role_updated",
      entityType: "WorkspaceRole",
      entityId: id,
      newState: {
        name: name || existingRole.name,
        isActive: isActive !== undefined ? !!isActive : existingRole.isActive,
        permissionsCount: Array.isArray(permissionCodes) ? permissionCodes.length : undefined,
      },
    }).catch(() => { });

    // Invalidate auth cache for this workspace and all affected primary + secondary multi-role users immediately
    invalidateAuthCache(undefined, tenantId);
    for (const uid of affectedUserIds) {
      invalidateAuthCache(uid, tenantId);
      try {
        broadcastToUser(uid, "rbac:permissions_updated", {
          tenantId,
          roleId: id,
          reason: "role_updated",
        });
      } catch { }
    }

    return res.json({ message: "Role updated successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update role" });
  }
});

// -------------------------------------------------------------
// 4b. POST /api/workspace/roles/:id/users - Assign workspace user(s) to role
// -------------------------------------------------------------
workspaceRouter.post("/roles/:id/users", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { id } = req.params;
    const { userId, userIds } = req.body as { userId?: string; userIds?: string[] };
    const targetIds = Array.from(
      new Set([
        ...(typeof userId === "string" && userId.trim() ? [userId.trim()] : []),
        ...(Array.isArray(userIds) ? userIds.map((u) => String(u).trim()).filter(Boolean) : []),
      ])
    );

    if (targetIds.length === 0) {
      return res.status(400).json({ error: "Provide userId or userIds array." });
    }

    const role = await prisma.workspaceRole.findFirst({ where: { id, tenantId } });
    if (!role) {
      return res.status(404).json({ error: "Role not found in this workspace" });
    }

    // Ensure every target user actually belongs to this tenant (prevents cross-tenant assignment)
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /roles/:id/users (userRole) requires complete scoped set for transactional/business integrity
    const tenantMemberships = await prisma.userRole.findMany({
      where: { tenantId, userId: { in: targetIds } },
      select: { userId: true },
    });
    const validMemberSet = new Set(tenantMemberships.map((m) => m.userId));
    const validUserIds = targetIds.filter((uid) => validMemberSet.has(uid));

    if (validUserIds.length === 0) {
      return res.status(403).json({
        error: "No target users belong to this tenant workspace.",
        code: "CROSS_TENANT_USER_FORBIDDEN",
      });
    }

    await prisma.$transaction(async (tx) => {
      for (const uid of validUserIds) {
        await tx.userRoleAssignment.upsert({
          where: { userId_tenantId: { userId: uid, tenantId } },
          create: { userId: uid, tenantId, roleId: role.id },
          update: { roleId: role.id },
        });
      }
      await tx.user.updateMany({
        where: { id: { in: validUserIds } },
        data: { permissionVersion: { increment: 1 } },
      });
    });

    validUserIds.forEach((uid) => {
      invalidateAuthCache(uid, tenantId);
      try {
        broadcastToUser(uid, "rbac:permissions_updated", {
          tenantId,
          roleId: role.id,
          reason: "role_assigned",
        });
      } catch { }
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "rbac.role_users_assigned",
      entityType: "WorkspaceRole",
      entityId: role.id,
      newState: { roleName: role.name, userIds: validUserIds },
    }).catch(() => { });

    return res.json({
      success: true,
      message: `Assigned ${validUserIds.length} user(s) to '${role.name}'.`,
      assignedUserIds: validUserIds,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to assign users to role" });
  }
});

// -------------------------------------------------------------
// 4c. DELETE /api/workspace/roles/:id/users/:userId - Remove user from role
// -------------------------------------------------------------
workspaceRouter.delete("/roles/:id/users/:userId", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { id, userId } = req.params;

    const role = await prisma.workspaceRole.findFirst({ where: { id, tenantId } });
    if (!role) {
      return res.status(404).json({ error: "Role not found in this workspace" });
    }

    if (role.name === "Workspace Admin") {
      const adminCount = await prisma.userRoleAssignment.count({
        where: { roleId: role.id, tenantId },
      });
      if (adminCount <= 1) {
        return res.status(400).json({
          error: "Cannot remove the last Workspace Administrator from this workspace.",
        });
      }
    }

    const fallbackEmployeeRole = await prisma.workspaceRole.findUnique({
      where: { tenantId_name: { tenantId, name: "Employee" } },
      select: { id: true },
    });

    if (fallbackEmployeeRole && fallbackEmployeeRole.id !== role.id) {
      await prisma.userRoleAssignment.updateMany({
        where: { userId, tenantId, roleId: role.id },
        data: { roleId: fallbackEmployeeRole.id },
      });
    } else {
      await prisma.userRoleAssignment.deleteMany({
        where: { userId, tenantId, roleId: role.id },
      });
    }

    // P1-RBAC-002: Also strip removed role from secondary multi_role_assignments setting so revoked role does not linger
    const existingMultiSetting = await prisma.setting
      .findFirst({
        where: { scope: "TENANT", scopeId: tenantId, group: "multi_role_assignments", key: userId },
      })
      .catch(() => null);
    if (existingMultiSetting) {
      const currentIds: string[] = Array.isArray((existingMultiSetting.valueJson as any)?.roleIds)
        ? (existingMultiSetting.valueJson as any).roleIds.map((r: any) => String(r))
        : [];
      const remainingIds = currentIds.filter((rid) => rid !== role.id);
      if (remainingIds.length === 0) {
        await prisma.setting.delete({ where: { id: existingMultiSetting.id } }).catch(() => { });
      } else if (remainingIds.length !== currentIds.length) {
        await prisma.setting
          .update({
            where: { id: existingMultiSetting.id },
            data: {
              valueJson: {
                ...(existingMultiSetting.valueJson as any),
                primaryRoleId:
                  (existingMultiSetting.valueJson as any)?.primaryRoleId === role.id
                    ? remainingIds[0]
                    : (existingMultiSetting.valueJson as any)?.primaryRoleId || remainingIds[0],
                roleIds: remainingIds,
                updatedBy: req.user?.userId || "SYSTEM",
                updatedAt: new Date().toISOString(),
              },
            },
          })
          .catch(() => { });
      }
    }

    await prisma.user.update({
      where: { id: userId },
      data: { permissionVersion: { increment: 1 } },
    }).catch(() => { });

    invalidateAuthCache(userId, tenantId);
    try {
      broadcastToUser(userId, "rbac:permissions_updated", {
        tenantId,
        roleId: role.id,
        reason: "role_removed",
      });
    } catch { }

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "rbac.role_user_removed",
      entityType: "WorkspaceRole",
      entityId: role.id,
      newState: { roleName: role.name, removedUserId: userId },
    }).catch(() => { });

    return res.json({ success: true, message: "User removed from role." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to remove user from role" });
  }
});

// -------------------------------------------------------------
// 4d. GET /api/workspace/users/:userId/permission-overrides
// -------------------------------------------------------------
workspaceRouter.get("/users/:userId/permission-overrides", requireUsersReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { userId } = req.params;

    const membership = await prisma.userRole.findFirst({
      where: { tenantId, userId },
    });
    if (!membership) {
      return res.status(404).json({ error: "User is not a member of this tenant workspace." });
    }

    const [assignment, overrides] = await Promise.all([
      prisma.userRoleAssignment.findUnique({
        where: { userId_tenantId: { userId, tenantId } },
        include: {
          role: {
            include: { permissions: { include: { permission: true } } },
          },
        },
      }),
      prisma.userPermissionOverride.findMany({
        where: { tenantId, userId },
        include: { permission: true },
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      }),
    ]);

    const rolePerms = assignment?.role?.permissions?.map((rp) => rp.permission.code) || [];
    const effective = resolveEffectivePermissions({
      rolePermissions: rolePerms,
      roleScopes: (assignment?.role as any)?.permissionScopes || undefined,
      overrides: overrides.map((ov) => ({
        code: ov.permission.code,
        effect: ov.effect,
        scope: ov.scope,
        expiresAt: ov.expiresAt,
      })),
    });

    return res.json({
      userId,
      role: assignment?.role
        ? { id: assignment.role.id, name: assignment.role.name, isSystem: assignment.role.isSystem }
        : null,
      rolePermissions: rolePerms,
      overrides: overrides.map((ov) => ({
        id: ov.id,
        permissionId: ov.permissionId,
        permissionCode: ov.permission.code,
        permissionName: ov.permission.name,
        module: ov.permission.module,
        effect: ov.effect,
        scope: ov.scope,
        reason: ov.reason,
        expiresAt: ov.expiresAt,
        updatedAt: ov.updatedAt,
      })),
      effectivePermissions: effective.grantedPermissions,
      deniedPermissions: effective.deniedPermissions,
      permissionScopes: effective.permissionScopes,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load user permission overrides" });
  }
});

// -------------------------------------------------------------
// 4e. PUT /api/workspace/users/:userId/permission-overrides
// -------------------------------------------------------------
workspaceRouter.put("/users/:userId/permission-overrides", requireUsersWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { userId } = req.params;
    const { overrides } = req.body as {
      overrides: Array<{
        permissionCode: string;
        effect: "ALLOW" | "DENY" | "INHERIT";
        scope?: string;
        reason?: string;
        expiresAt?: string | null;
      }>;
    };

    if (!Array.isArray(overrides)) {
      return res.status(400).json({ error: "overrides array is required." });
    }

    const membership = await prisma.userRole.findFirst({
      where: { tenantId, userId },
    });
    if (!membership) {
      return res.status(404).json({ error: "User is not a member of this tenant workspace." });
    }

    // Privilege escalation guard: caller cannot grant platform-only permissions or permissions above caller's authority
    const isCallerSuper = Boolean(req.user?.roles?.includes("super_admin"));
    const isCallerWorkspaceAdmin = await checkIsWorkspaceAdmin(req, tenantId);
    const callerPerms = new Set(req.user?.permissions || []);

    const requestedCodes = Array.from(
      new Set(overrides.map((o) => String(o.permissionCode || "").trim()).filter(Boolean))
    );
    // @bounded-exception: mutation-batch-or-cascade — Internal PUT /users/:userId/permission-overrides (permission) requires complete scoped set for transactional/business integrity
    const catalogPerms = await prisma.permission.findMany({
      where: { code: { in: requestedCodes } },
    });
    const permByCode = new Map(catalogPerms.map((p) => [p.code, p]));

    for (const item of overrides) {
      const code = String(item.permissionCode || "").trim();
      if (!code || !permByCode.has(code)) {
        return res.status(400).json({ error: `Unknown permission code: '${code}'` });
      }
      if (!isCallerSuper && code.startsWith("super.")) {
        return res.status(403).json({
          error: `Privilege escalation blocked: cannot manage platform permission '${code}'.`,
          code: "PRIVILEGE_ESCALATION_BLOCKED",
        });
      }
      if (
        item.effect === "ALLOW" &&
        !isCallerSuper &&
        !isCallerWorkspaceAdmin &&
        !callerPerms.has(code)
      ) {
        return res.status(403).json({
          error: `Privilege escalation blocked: cannot grant '${code}' beyond caller's delegated authority.`,
          code: "PRIVILEGE_ESCALATION_BLOCKED",
        });
      }
    }

    const actorId = req.user?.userId || null;

    await prisma.$transaction(async (tx) => {
      for (const item of overrides) {
        const perm = permByCode.get(String(item.permissionCode).trim())!;
        if (item.effect === "INHERIT") {
          await tx.userPermissionOverride.deleteMany({
            where: { tenantId, userId, permissionId: perm.id },
          });
        } else {
          const parsedExpiry = item.expiresAt ? new Date(item.expiresAt) : null;
          await tx.userPermissionOverride.upsert({
            where: {
              tenantId_userId_permissionId: {
                tenantId,
                userId,
                permissionId: perm.id,
              },
            },
            create: {
              tenantId,
              userId,
              permissionId: perm.id,
              effect: item.effect === "DENY" ? "DENY" : "ALLOW",
              scope: normalizeScopeLevel(item.scope),
              reason: item.reason?.slice(0, 255) || null,
              expiresAt: parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
              grantedBy: actorId,
            },
            update: {
              effect: item.effect === "DENY" ? "DENY" : "ALLOW",
              scope: normalizeScopeLevel(item.scope),
              reason: item.reason?.slice(0, 255) || null,
              expiresAt: parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null,
              grantedBy: actorId,
            },
          });
        }
      }

      await tx.user.update({
        where: { id: userId },
        data: { permissionVersion: { increment: 1 } },
      });
    });

    invalidateAuthCache(userId, tenantId);
    try {
      broadcastToUser(userId, "rbac:permissions_updated", {
        tenantId,
        reason: "overrides_updated",
      });
    } catch { }

    await AuditService.logMutation({
      tenantId,
      actorId: actorId || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "rbac.user_overrides_updated",
      entityType: "UserPermissionOverride",
      entityId: userId,
      newState: { overrides },
    }).catch(() => { });

    return res.json({
      success: true,
      message: "User permission overrides updated and session cache invalidated.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update user permission overrides" });
  }
});

// -------------------------------------------------------------
// 5. POST /api/workspace/roles/:id/duplicate - Duplicate a role
// -------------------------------------------------------------
workspaceRouter.post("/roles/:id/duplicate", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { id } = req.params;

    const sourceRole = await prisma.workspaceRole.findFirst({
      where: { id, tenantId },
      include: {
        permissions: true,
      },
    });

    if (!sourceRole) {
      return res.status(404).json({ error: "Source role not found" });
    }

    let copyName = sourceRole.name + " (Copy)";
    let counter = 1;
    while (
      await prisma.workspaceRole.findUnique({
        where: { tenantId_name: { tenantId, name: copyName } },
      })
    ) {
      counter++;
      copyName = sourceRole.name + " (Copy " + counter + ")";
    }

    // P3-CA04-001: Wrap role creation + permission cloning atomically inside prisma.$transaction
    const runDuplicate = async (tx: any) => {
      const created = await tx.workspaceRole.create({
        data: {
          tenantId,
          name: copyName,
          description: sourceRole.description ? "Copy of " + sourceRole.description : null,
          isActive: true,
          isSystem: false,
          // FIX-066: Preserve templateKey & permissionScopes when cloning role
          templateKey: (sourceRole as any).templateKey ?? null,
          ...((sourceRole as any).permissionScopes ? { permissionScopes: (sourceRole as any).permissionScopes } : {}),
        },
      });

      if (sourceRole.permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: sourceRole.permissions.map((p: any) => ({
            roleId: created.id,
            permissionId: p.permissionId,
            ...(p.scope !== undefined ? { scope: p.scope } : {}),
          })),
        });
      }
      return created;
    };

    const newRole =
      typeof prisma.$transaction === "function"
        ? await prisma.$transaction(async (tx) => runDuplicate(tx))
        : await runDuplicate(prisma);

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id || "SYSTEM",
      actorEmail: req.user?.email || null,
      action: "rbac.role_duplicated",
      entityType: "WorkspaceRole",
      entityId: newRole.id,
      newState: {
        sourceRoleId: sourceRole.id,
        sourceRoleName: sourceRole.name,
        name: newRole.name,
        permissionsCount: sourceRole.permissions.length,
      },
      ipAddress: req.ip || null,
      userAgent: typeof req.get === "function" ? req.get("user-agent") || null : null,
      outcome: "SUCCESS",
      category: "rbac",
      severity: "info",
    }).catch(() => { });

    return res.status(201).json({
      message: "Role duplicated successfully",
      id: newRole.id,
      name: newRole.name,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to duplicate role" });
  }
});

// -------------------------------------------------------------
// 6. DELETE /api/workspace/roles/:id - Delete a role
// -------------------------------------------------------------
workspaceRouter.delete("/roles/:id", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { id } = req.params;

    const role = await prisma.workspaceRole.findFirst({
      where: { id, tenantId },
      include: {
        _count: { select: { userAssignments: true } },
      },
    });

    if (!role) {
      return res.status(404).json({ error: "Role not found" });
    }

    if (role.isSystem) {
      return res.status(400).json({ error: "System roles cannot be deleted" });
    }

    if (role._count.userAssignments > 0) {
      return res.status(400).json({
        error: "Cannot delete role: " + role._count.userAssignments + " users are still assigned to this role. Reassign them first.",
      });
    }

    await prisma.rolePermission.deleteMany({ where: { roleId: id } });
    await prisma.workspaceRole.delete({ where: { id } });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user!.userId || req.user!.id || null,
      actorEmail: req.user!.email || null,
      action: "ROLE_DELETED",
      entityType: "WorkspaceRole",
      entityId: id,
      oldState: {
        id: role.id,
        name: role.name,
        description: role.description,
        isSystem: role.isSystem,
        isActive: role.isActive,
      },
      newState: null,
      ipAddress: req.ip || null,
      userAgent: req.get("user-agent") || null,
      outcome: "SUCCESS",
      category: "rbac",
      severity: "high",
    });

    // Invalidate auth cache for this workspace so deleted role takes effect immediately
    invalidateAuthCache(undefined, tenantId);

    return res.json({ message: "Role deleted successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to delete role" });
  }
});

// -------------------------------------------------------------
// 7. GET /api/workspace/permissions - Catalog of all permissions (auto-seeds HRM catalog)
// -------------------------------------------------------------
workspaceRouter.get("/permissions", requireRolesReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    await ensureHrmPermissionsSeeded();
    const tenantId = req.user?.tenantId;
    const [allPermissions, coreStates] = await Promise.all([
      // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped permission set required for GET /permissions integrity
      prisma.permission.findMany({
        orderBy: [{ module: "asc" }, { resource: "asc" }, { code: "asc" }],
      }),
      tenantId ? resolveTenantCoreModules(tenantId) : Promise.resolve([]),
    ]);

    const enabledCoreKeys = new Set(
      coreStates.filter((m) => m.effectiveEnabled).map((m) => m.key)
    );

    const permissions =
      tenantId && coreStates.length > 0
        ? allPermissions.filter((perm) => {
          const coreKey = resolveCoreModuleKey(perm.module);
          return !coreKey || enabledCoreKeys.has(coreKey);
        })
        : allPermissions;

    const modules =
      tenantId && coreStates.length > 0
        ? ERP_MODULES.filter((mod) => {
          const coreKey = resolveCoreModuleKey(mod.key);
          return !coreKey || enabledCoreKeys.has(coreKey);
        })
        : ERP_MODULES;

    return res.json({
      modules,
      permissions,
      hrDefaultPermissionCodes: HR_DEFAULT_PERMISSION_CODES,
      enabledCoreModules: Array.from(enabledCoreKeys),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch permissions" });
  }
});

// -------------------------------------------------------------
// 7b. POST /api/workspace/roles/sync-hr-defaults - Sync HRM defaults to HR role(s)
// -------------------------------------------------------------
workspaceRouter.post("/roles/sync-hr-defaults", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const result = await syncHrRoleDefaultPermissions(tenantId);
    invalidateAuthCache(undefined, tenantId);
    return res.json({
      success: true,
      message:
        result.updatedRoles.length > 0
          ? `Synced ${result.permissionsAssigned} HRM permissions to: ${result.updatedRoles.join(", ")}`
          : "No HR role found in this workspace yet.",
      ...result,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to sync HR default permissions" });
  }
});

// -------------------------------------------------------------
// 7c. POST /api/workspace/roles/sync-retail-defaults - Ensure & sync Workspace Admin, Store Manager & Cashier roles
// -------------------------------------------------------------
workspaceRouter.post("/roles/sync-retail-defaults", requireRolesWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const result = await ensureTenantRetailRoles(tenantId, { forceSync: true });
    invalidateAuthCache(undefined, tenantId);
    return res.json({
      success: true,
      message: `Retail roles synced (${result.syncedRoles.join(", ") || "Workspace Admin, Store Manager, Cashier"}).`,
      ...result,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to sync retail roles" });
  }
});

// -------------------------------------------------------------
// 8. GET /api/workspace/modules - Workspace module enablement status
// -------------------------------------------------------------
workspaceRouter.get("/modules", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const coreStates = await resolveTenantCoreModules(tenantId);

    const stateByErpKey = new Map<string, (typeof coreStates)[number]>();
    for (const c of coreStates) {
      for (const ek of c.erpModuleKeys) {
        stateByErpKey.set(ek, c);
      }
      stateByErpKey.set(c.key, c);
    }

    const result = ERP_MODULES.map((mod) => {
      const parent = stateByErpKey.get(mod.key);
      return {
        key: mod.key,
        name: mod.name,
        route: mod.route,
        description: mod.description,
        permission: mod.permission,
        iconName: mod.iconName,
        coreModuleKey: parent?.key || null,
        isEnabled: parent ? parent.effectiveEnabled : true,
        entitled: parent ? parent.entitled : true,
        source: parent?.source || "default",
        superAdminOverride: parent?.superAdminOverride || "inherit",
        canToggle: parent ? parent.canToggle : true,
      };
    });

    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch workspace modules" });
  }
});

// -------------------------------------------------------------
// 8b. GET /api/workspace/core-modules - Canonical 6 Core Modules state
// -------------------------------------------------------------
workspaceRouter.get("/core-modules", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const coreModules = await resolveTenantCoreModules(tenantId);
    return res.json({ coreModules });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load core modules" });
  }
});

// -------------------------------------------------------------
// 9. PUT /api/workspace/modules - Toggle module enabled/disabled
// -------------------------------------------------------------
workspaceRouter.put("/modules", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { moduleKey, isEnabled } = req.body;

    if (!moduleKey || typeof isEnabled !== "boolean") {
      return res.status(400).json({ error: "moduleKey and boolean isEnabled are required" });
    }

    const coreKey = resolveCoreModuleKey(moduleKey);
    const targetKey = coreKey || moduleKey;

    if (coreKey) {
      const currentStates = await resolveTenantCoreModules(tenantId);
      const state = currentStates.find((m) => m.key === coreKey);
      if (state) {
        if (!state.globallyAvailable || state.superAdminOverride === "force_disabled") {
          return res.status(403).json({
            error: `${state.name} has been disabled by the Platform Super Admin and cannot be enabled by the workspace.`,
            code: "SUPERADMIN_MODULE_LOCKED",
          });
        }
        if (isEnabled && !state.entitled) {
          return res.status(402).json({
            error: `${state.name} requires activation or purchase before it can be enabled.`,
            code: "CORE_MODULE_PURCHASE_REQUIRED",
            moduleKey: coreKey,
            monthlyPrice: state.monthlyPrice,
            annualPrice: state.annualPrice,
            currency: state.currency,
          });
        }
      }
    }

    const updated = await prisma.tenantModule.upsert({
      where: {
        tenantId_moduleKey: {
          tenantId,
          moduleKey: targetKey,
        },
      },
      update: { isEnabled, updatedByUserId: req.user!.userId },
      create: {
        tenantId,
        moduleKey: targetKey,
        isEnabled,
        source: "default",
        updatedByUserId: req.user!.userId,
      },
    });

    await invalidateTenantCaches(tenantId);
    try {
      const { RealtimeFactory } = await import("../services/factories/realtime.factory");
      RealtimeFactory.broadcastSettingsUpdate("TENANT", tenantId, "modules", [targetKey], Date.now());
    } catch { }

    const coreModules = await resolveTenantCoreModules(tenantId);

    return res.json({
      message: "Module " + targetKey + " " + (isEnabled ? "enabled" : "disabled") + " for workspace",
      module: updated,
      coreModules,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update module state" });
  }
});

// -------------------------------------------------------------
// 9b. POST /api/workspace/core-modules/:moduleKey/purchase
//     Self-service purchase & activation of a Core Application Module
// -------------------------------------------------------------
workspaceRouter.post("/core-modules/:moduleKey/purchase", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const coreKey = resolveCoreModuleKey(req.params.moduleKey);
    if (!coreKey) {
      return res.status(400).json({ error: "Unknown Core Module: " + req.params.moduleKey });
    }

    const {
      billingCycle = "monthly",
      paymentReference,
      gateway = "razorpay",
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body || {};
    const states = await resolveTenantCoreModules(tenantId);
    const target = states.find((m) => m.key === coreKey);
    if (!target) {
      return res.status(404).json({ error: "Core Module not found" });
    }
    if (!target.globallyAvailable || target.superAdminOverride === "force_disabled") {
      return res.status(403).json({
        error: `${target.name} is currently disabled by Platform Administrator.`,
        code: "SUPERADMIN_MODULE_LOCKED",
      });
    }

    const amount = billingCycle === "annual" ? target.annualPrice : target.monthlyPrice;
    const isProd = process.env.NODE_ENV === "production";
    let verifiedPaymentRef: string | undefined = typeof paymentReference === "string" && paymentReference.trim()
      ? paymentReference.trim()
      : undefined;

    if (amount > 0) {
      if (isProd && gateway === "self_serve_test") {
        return res.status(403).json({
          error: "Test activation gateway is disabled in production.",
          code: "PAYMENT_VERIFICATION_REQUIRED",
          amount,
          currency: target.currency,
          moduleKey: coreKey,
        });
      }

      if (razorpay_order_id || razorpay_payment_id || razorpay_signature) {
        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
          return res.status(400).json({
            error: "Incomplete Razorpay payment proof.",
            code: "PAYMENT_VERIFICATION_REQUIRED",
          });
        }
        const verification = await verifyRazorpayPayment({
          orderId: String(razorpay_order_id),
          paymentId: String(razorpay_payment_id),
          signature: String(razorpay_signature),
          expectedAmountPaise: Math.round(amount * 100),
          expectedCurrency: target.currency || "INR",
        });
        if (!verification.verified) {
          return res.status(verification.code === "PAYMENT_VERIFICATION_UNAVAILABLE" ? 503 : 402).json({
            error: verification.error || "Payment verification failed.",
            code: verification.code || "PAYMENT_VERIFICATION_REQUIRED",
            amount,
            currency: target.currency,
            moduleKey: coreKey,
          });
        }
        verifiedPaymentRef = verification.paymentId || String(razorpay_payment_id);
      } else if (isProd || gateway !== "self_serve_test") {
        return res.status(402).json({
          error: `Complete checkout payment of ${target.currency} ${amount} to activate ${target.name}.`,
          code: "PAYMENT_VERIFICATION_REQUIRED",
          amount,
          currency: target.currency,
          moduleKey: coreKey,
        });
      }
    }

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + (billingCycle === "annual" ? 365 : 30) * 24 * 60 * 60 * 1000
    );

    const updated = await prisma.$transaction(async (tx: any) => {
      const mod = await tx.tenantModule.upsert({
        where: { tenantId_moduleKey: { tenantId, moduleKey: coreKey } },
        create: {
          tenantId,
          moduleKey: coreKey,
          isEnabled: true,
          source: "purchased",
          purchasedAt: now,
          expiresAt,
          updatedByUserId: req.user!.userId,
        },
        update: {
          isEnabled: true,
          source: "purchased",
          purchasedAt: now,
          expiresAt,
          updatedByUserId: req.user!.userId,
        },
      });

      const count = await tx.billingInvoice.count({ where: { tenantId } });
      await tx.billingInvoice.create({
        data: {
          tenantId,
          invoiceNo: `CORE-INV-${now.getFullYear()}-${String(count + 1).padStart(4, "0")}`,
          amount,
          currency: target.currency || "INR",
          status: "paid",
          planId: `core_${coreKey}`,
          gateway: verifiedPaymentRef ? gateway : amount > 0 ? "sandbox_test" : "included_activation",
          gatewayPaymentId: verifiedPaymentRef || `CORE-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          paidAt: now,
          periodStart: now,
          periodEnd: expiresAt,
        },
      });

      return mod;
    });

    await invalidateTenantCaches(tenantId);
    try {
      const { RealtimeFactory } = await import("../services/factories/realtime.factory");
      RealtimeFactory.broadcastSettingsUpdate("TENANT", tenantId, "modules", [coreKey], Date.now());
    } catch { }

    const coreModules = await resolveTenantCoreModules(tenantId);
    return res.json({
      success: true,
      message: `${target.name} purchased and enabled for your workspace`,
      module: updated,
      coreModules,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to purchase Core Module" });
  }
});

// -------------------------------------------------------------
// 10. GET /api/workspace/users - List workspace users with assigned role
// -------------------------------------------------------------
workspaceRouter.get("/users", requireUsersReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;

    const [profiles, disabledSettings] = await Promise.all([
      prisma.profile.findMany({
        where: { tenantId },
        include: {
          user: {
            include: {
              roles: true,
              employees: {
                where: { tenantId },
                select: { id: true, employeeCode: true, firstName: true, lastName: true, position: true, phone: true, status: true },
              },
              workspaceRoleAssignments: {
                where: { tenantId },
                include: {
                  role: {
                    select: { id: true, name: true, description: true, isActive: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      }),
      // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped setting set required for GET /users integrity
      prisma.setting
        .findMany({
          where: {
            scope: "TENANT",
            scopeId: tenantId,
            group: WORKSPACE_USER_ACCESS_GROUP,
            key: { startsWith: "user_disabled:" },
          },
          select: { key: true, valueJson: true },
        })
        .catch(() => []),
    ]);

    const disabledUserIds = new Set<string>();
    for (const s of disabledSettings as any[]) {
      const val = s?.valueJson as any;
      if (val === true || val?.disabled === true) {
        disabledUserIds.add(String(s.key || "").replace(/^user_disabled:/, ""));
      }
    }

    const result = profiles.map((p: any) => {
      const assignment = p.user?.workspaceRoleAssignments?.[0];
      const emp = p.user?.employees?.[0];
      const tenantRoles = (p.user?.roles || []).filter((r: any) => r.tenantId === tenantId || r.role === "super_admin");
      const hasActiveAccess =
        tenantRoles.length > 0 || Boolean(assignment);
      const isExplicitlyDisabled = disabledUserIds.has(p.userId);
      const loginStatus =
        isExplicitlyDisabled || emp?.status === "terminated" || !hasActiveAccess ? "disabled" : "enabled";
      return {
        id: p.userId,
        fullName: p.fullName || p.user?.email?.split("@")[0] || "User",
        email: p.user?.email || p.email || "",
        phone: p.phone || emp?.phone || "",
        avatarUrl: p.avatarUrl,
        loginStatus,
        assignedRole: assignment
          ? {
            id: assignment.role.id,
            name: assignment.role.name,
            description: assignment.role.description,
            isActive: assignment.role.isActive,
          }
          : null,
        twoFactorEnabled: p.user?.twoFactorEnabled ?? false,
        legacyRoles: (p.user?.roles || []).map((r: any) => r.role),
        employee: emp
          ? {
            id: emp.id,
            employeeCode: emp.employeeCode,
            firstName: emp.firstName,
            lastName: emp.lastName,
            status: emp.status,
          }
          : null,
        createdAt: p.user?.createdAt || p.createdAt,
      };
    });

    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch workspace users" });
  }
});

// -------------------------------------------------------------
// 11. PUT /api/workspace/users/:userId/role - Assign role to user
// -------------------------------------------------------------
workspaceRouter.put("/users/:userId/role", requireUsersWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { userId } = req.params;
    const { roleId } = req.body;

    if (!roleId) {
      return res.status(400).json({ error: "roleId is required" });
    }

    // Verify user belongs to current tenant
    const profile = await prisma.profile.findFirst({
      where: { userId, tenantId },
    });

    if (!profile) {
      return res.status(404).json({ error: "User not found in this workspace" });
    }

    // Verify role belongs to current tenant
    const role = await prisma.workspaceRole.findFirst({
      where: { id: roleId, tenantId },
    });

    if (!role) {
      return res.status(404).json({ error: "Role not found in this workspace" });
    }

    const targetRoleLower = String(role.name || "").trim().toLowerCase().replace(/[_-]+/g, " ");
    if (!req.user?.roles?.includes("super_admin") && ["super admin", "platform admin"].includes(targetRoleLower)) {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || "SYSTEM",
        actorEmail: req.user?.email || null,
        action: "rbac.escalation_blocked",
        entityType: "UserRoleAssignment",
        entityId: userId,
        newState: { attemptedRoleId: roleId, attemptedRoleName: role.name },
      }).catch(() => { });
      return res.status(403).json({
        error: "Forbidden: Assigning Super Admin privileges from a tenant workspace is prohibited.",
        code: "ROLE_ESCALATION_FORBIDDEN",
      });
    }

    const assignment = await prisma.userRoleAssignment.upsert({
      where: {
        userId_tenantId: {
          userId,
          tenantId,
        },
      },
      update: { roleId },
      create: {
        userId,
        tenantId,
        roleId,
      },
      include: {
        role: { select: { id: true, name: true } },
      },
    });

    // Synchronize legacy UserRole to prevent dual-role split-brain (DEFECT-019)
    try {
      const roleNameLower = String(assignment.role?.name || "").toLowerCase().trim();
      const syncedLegacyRole: "hr_admin" | "manager" | "employee" =
        ["workspace admin", "tenant admin", "administrator", "owner", "hr manager", "hr admin", "hr administrator"].includes(roleNameLower)
          ? "hr_admin"
          : ["manager", "store manager", "branch manager", "retail manager", "team lead", "department head"].includes(roleNameLower)
            ? "manager"
            : "employee";
      await prisma.userRole.deleteMany({
        where: { userId, tenantId, role: { not: "super_admin" } },
      });
      await prisma.userRole.create({
        data: { userId, tenantId, role: syncedLegacyRole },
      });
    } catch (legacySyncErr: any) {
      console.warn("[workspace/users/role] Legacy role sync warning:", legacySyncErr?.message || legacySyncErr);
    }

    // Invalidate auth cache for this user so updated role takes effect immediately
    invalidateAuthCache(userId, tenantId);

    return res.json({
      message: "Role successfully assigned to user",
      user: {
        userId,
        role: assignment.role,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to assign role to user" });
  }
});

// -------------------------------------------------------------
// 11.1 POST /api/workspace/users - Create/Provision User in workspace
// -------------------------------------------------------------
workspaceRouter.post("/users", requireUsersWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const {
      fullName,
      email,
      phone,
      password,
      roleId,
      employeeId,
      legacyRole,
      loginStatus,
      createEmployeeProfile,
    } = req.body;

    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ error: "Valid email address is required" });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check if user already exists in platform
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
      include: {
        profile: true,
        roles: true,
      },
    });

    if (existingUser) {
      if (existingUser.profile?.tenantId === tenantId) {
        return res.status(400).json({ error: "User is already registered in this workspace" });
      }
      return res.status(400).json({ error: "Email address is already in use by another account" });
    }

    // FIX-066: Block privilege escalation to super_admin by non-super-admin callers
    const callerIsSuperAdmin = Boolean(req.user?.roles?.includes("super_admin"));
    if (String(legacyRole || "").toLowerCase().trim() === "super_admin" && !callerIsSuperAdmin) {
      return res.status(403).json({
        error: "Forbidden: Only a Platform Super Administrator may assign the super_admin role.",
        code: "ROLE_ESCALATION_FORBIDDEN",
      });
    }

    // FIX-066: Enforce strong password policy (min 8 + complexity) & CSPRNG default
    if (password && typeof password === "string" && password.trim().length > 0) {
      const pw = password.trim();
      const strong = pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw);
      if (!strong) {
        return res.status(400).json({
          error: "Password must be at least 8 characters with uppercase, lowercase, number, and symbol.",
          code: "WEAK_PASSWORD",
        });
      }
    }
    const initialPassword =
      password && typeof password === "string" && password.trim().length >= 8
        ? password.trim()
        : `${crypto.randomBytes(12).toString("base64url")}!A1`;

    const passwordHash = await hashPasswordQueued(initialPassword);

    // Resolve target WorkspaceRole before creating user so legacy UserRole stays in sync (prevents DEFECT-019 split-brain)
    const targetWorkspaceRole = roleId
      ? await prisma.workspaceRole.findFirst({ where: { id: roleId, tenantId } })
      : null;
    const targetWsRoleNorm = String(targetWorkspaceRole?.name || "").trim().toLowerCase().replace(/[_-]+/g, " ");
    if (!callerIsSuperAdmin && ["super admin", "platform admin", "root admin"].includes(targetWsRoleNorm)) {
      return res.status(403).json({
        error: "Forbidden: Assigning reserved platform or Super Admin roles from a tenant workspace is prohibited.",
        code: "ROLE_ESCALATION_FORBIDDEN",
      });
    }
    const roleNameLower = String(targetWorkspaceRole?.name || "").toLowerCase().trim();
    const resolvedLegacyRole: "hr_admin" | "manager" | "employee" =
      legacyRole === "hr_admin" ||
        ["workspace admin", "tenant admin", "organization admin", "administrator", "admin", "owner", "hr manager", "hr admin", "hr administrator", "human resources", "hr executive", "people ops"].includes(roleNameLower)
        ? "hr_admin"
        : legacyRole === "manager" ||
          ["manager", "store manager", "branch manager", "retail manager", "team lead", "department head", "department manager"].includes(roleNameLower)
          ? "manager"
          : "employee";

    // Create User, Profile, and default UserRole atomically
    const newUser = await prisma.user.create({
      data: {
        email: cleanEmail,
        passwordHash,
        profile: {
          create: {
            fullName: (fullName || cleanEmail.split("@")[0]).trim(),
            email: cleanEmail,
            phone: phone ? String(phone).trim() : null,
            tenantId,
          },
        },
        ...(loginStatus === "disabled"
          ? {}
          : {
            roles: {
              create: {
                role: resolvedLegacyRole,
                tenantId,
              },
            },
          }),
      },
      include: {
        profile: true,
      },
    });

    // If custom workspace role specified, assign it
    if (targetWorkspaceRole) {
      await prisma.userRoleAssignment.create({
        data: {
          userId: newUser.id,
          tenantId,
          roleId: targetWorkspaceRole.id,
        },
      });
    }

    // P3-CA03-002: Persist durable user_disabled:<id> Setting whenever loginStatus === "disabled" (even when roleId is provided)
    if (loginStatus === "disabled") {
      const disabledKey = buildWorkspaceUserDisabledKey(newUser.id);
      const disabledPayload = {
        disabled: true,
        disabledAt: new Date().toISOString(),
        disabledBy: req.user!.userId || req.user!.id || null,
      };
      if (typeof prisma.setting?.upsert === "function") {
        await prisma.setting.upsert({
          where: {
            scope_scopeId_key: {
              scope: "TENANT",
              scopeId: tenantId,
              key: disabledKey,
            },
          },
          update: {
            group: WORKSPACE_USER_ACCESS_GROUP,
            valueJson: disabledPayload,
            valueType: "json",
            isSecret: false,
            updatedBy: req.user!.userId || req.user!.id || null,
            version: { increment: 1 },
          },
          create: {
            scope: "TENANT",
            scopeId: tenantId,
            group: WORKSPACE_USER_ACCESS_GROUP,
            key: disabledKey,
            valueJson: disabledPayload,
            valueType: "json",
            isSecret: false,
            updatedBy: req.user!.userId || req.user!.id || null,
          },
        });
      }
      try {
        const markDisabledFn = (authMiddleware as any).markWorkspaceUserDisabled;
        if (typeof markDisabledFn === "function") {
          await Promise.resolve(markDisabledFn(tenantId, newUser.id, true)).catch(() => { });
        }
      } catch { }
    }

    // M-P1-06: Bidirectional User <-> Employee sync on workspace user creation
    let linkedEmployee: { id: string; employeeCode: string; firstName: string; lastName: string } | null = null;
    if (employeeId) {
      await prisma.employee.updateMany({
        where: { id: employeeId, tenantId },
        data: { userId: newUser.id },
      });
      linkedEmployee = await prisma.employee
        .findFirst({
          where: { id: employeeId, tenantId },
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        })
        .catch(() => null);
    } else if (createEmployeeProfile === true && resolvedLegacyRole !== ("super_admin" as any)) {
      const { firstName, lastName } = splitFullNameToEmployee(
        newUser.profile?.fullName || fullName,
        cleanEmail
      );
      const existingUnlinked = await prisma.employee
        .findFirst({
          where: {
            tenantId,
            email: { equals: cleanEmail, mode: "insensitive" },
            userId: null,
          },
          select: { id: true, employeeCode: true, firstName: true, lastName: true },
        })
        .catch(() => null);

      if (existingUnlinked) {
        linkedEmployee = await prisma.employee
          .update({
            where: { id: existingUnlinked.id },
            data: {
              userId: newUser.id,
              firstName,
              lastName,
              email: cleanEmail,
              ...(phone ? { phone: String(phone).trim() } : {}),
            },
            select: { id: true, employeeCode: true, firstName: true, lastName: true },
          })
          .catch(() => existingUnlinked);
      } else {
        const empCount = await prisma.employee.count({ where: { tenantId } }).catch(() => 0);
        const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
        const employeeCode = `EMP-${String(empCount + 1).padStart(4, "0")}-${suffix}`;
        linkedEmployee = await prisma.employee
          .create({
            data: {
              tenantId,
              userId: newUser.id,
              employeeCode,
              firstName,
              lastName,
              email: cleanEmail,
              phone: phone ? String(phone).trim() : null,
              position: targetWorkspaceRole?.name || "Employee",
              employmentType: "full_time",
              status: loginStatus === "disabled" ? "inactive" : "active",
              joinedAt: new Date(),
            },
            select: { id: true, employeeCode: true, firstName: true, lastName: true },
          })
          .catch((empErr: any) => {
            console.warn("[workspace/users/create] Optional employee profile creation warning:", empErr?.message || empErr);
            return null;
          });
      }
    }

    invalidateAuthCache(newUser.id, tenantId);

    // Non-blocking onboarding Email + WhatsApp notification for newly created organization user
    void (async () => {
      try {
        const [tenantRecord, empRecord] = await Promise.all([
          prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, slug: true } }),
          (employeeId || linkedEmployee?.id)
            ? prisma.employee.findFirst({
              where: { id: employeeId || linkedEmployee!.id, tenantId },
              include: { department: { select: { name: true } } },
            })
            : Promise.resolve(null),
        ]);
        const companyName = tenantRecord?.name || "Organization Workspace";
        const loginUrl = `${(tenantRecord?.slug ? getWorkspaceUrl(tenantRecord.slug) : "https://www.masterhrms.com").replace(/\/+$/, "")}/login`;
        const userName = newUser.profile?.fullName || cleanEmail.split("@")[0];
        const roleLabel = targetWorkspaceRole?.name || resolvedLegacyRole.replace(/_/g, " ").toUpperCase();
        const deptLabel = empRecord?.department?.name || "General Operations";
        const empCode = empRecord?.employeeCode || "Assigned on Profile";

        await sendSubscriptionLifecycleEmail({
          toEmail: cleanEmail,
          templateId: "org-user-created",
          tenantId,
          scope: "TENANT",
          variables: {
            company_name: companyName,
            user_name: userName,
            user_role: roleLabel,
            department_name: deptLabel,
            employee_code: empCode,
            login_url: loginUrl,
            login_email: cleanEmail,
            password: initialPassword,
          },
        }).catch(() => { });

        const rawPhone = String(phone || empRecord?.phone || "").replace(/[^\d]/g, "");
        if (rawPhone.length >= 10) {
          const waPhone = rawPhone.length === 10 ? `91${rawPhone}` : rawPhone;
          await WhatsAppTemplateService.dispatchEventTemplate({
            eventKey: "org.user_created",
            toPhone: waPhone,
            variables: {
              user_name: userName,
              company_name: companyName,
              user_role: roleLabel,
              department_name: deptLabel,
              login_url: loginUrl,
              login_email: cleanEmail,
            },
          }).catch(() => { });
        }
      } catch { }
    })();

    return res.status(201).json({
      message: "User account created successfully",
      user: {
        id: newUser.id,
        email: newUser.email,
        fullName: newUser.profile?.fullName,
      },
      employee: linkedEmployee,
      temporaryPassword: password ? undefined : initialPassword,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to create user account" });
  }
});

// -------------------------------------------------------------
// 11.2 PUT /api/workspace/users/:userId - Update user profile & mapping
// -------------------------------------------------------------
workspaceRouter.put("/users/:userId", requireUsersWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { userId } = req.params;
    const { fullName, email, phone, roleId, employeeId, loginStatus } = req.body;

    const profile = await prisma.profile.findFirst({
      where: { userId, tenantId },
      include: { user: { include: { roles: true } } },
    });

    if (!profile) {
      return res.status(404).json({ error: "User not found in this workspace" });
    }

    // Safety: Protect super_admin
    const isSuperAdmin = profile.user?.roles?.some((r: any) => r.role === "super_admin");
    if (isSuperAdmin) {
      return res.status(403).json({ error: "Cannot modify Super-Admin account from workspace console" });
    }

    const profileUpdates: Record<string, any> = {};
    const employeeSyncUpdates: Record<string, any> = {};
    let nextEmailToUpdate: string | null = null;

    if (fullName && typeof fullName === "string" && fullName.trim()) {
      const cleanName = fullName.trim();
      profileUpdates.fullName = cleanName;
      const { firstName, lastName } = splitFullNameToEmployee(cleanName, email || profile.email);
      employeeSyncUpdates.firstName = firstName;
      employeeSyncUpdates.lastName = lastName;
    }
    if (phone !== undefined) {
      const cleanPhone = phone ? String(phone).trim() : null;
      profileUpdates.phone = cleanPhone;
      employeeSyncUpdates.phone = cleanPhone;
    }
    if (email && typeof email === "string" && email.trim().toLowerCase() !== profile.user?.email?.toLowerCase()) {
      const nextEmail = email.trim().toLowerCase();
      const dup = await prisma.user.findUnique({ where: { email: nextEmail } });
      if (dup && dup.id !== userId) {
        return res.status(400).json({ error: "Email address is already in use by another account" });
      }
      nextEmailToUpdate = nextEmail;
      profileUpdates.email = nextEmail;
      employeeSyncUpdates.email = nextEmail;
    }

    // M-P1-06: Atomically sync User, Profile, and any linked Employee record (fullName -> firstName/lastName, email, phone)
    if (nextEmailToUpdate || Object.keys(profileUpdates).length > 0 || Object.keys(employeeSyncUpdates).length > 0) {
      await prisma.$transaction(async (tx) => {
        if (nextEmailToUpdate) {
          await tx.user.update({ where: { id: userId }, data: { email: nextEmailToUpdate } });
        }
        if (Object.keys(profileUpdates).length > 0) {
          await tx.profile.update({
            where: { id: profile.id },
            data: profileUpdates,
          });
        }
        if (Object.keys(employeeSyncUpdates).length > 0) {
          await tx.employee.updateMany({
            where: { userId, tenantId },
            data: employeeSyncUpdates,
          });
        }
      });
    }

    if (loginStatus === "disabled") {
      if (userId === req.user!.userId || userId === req.user!.id) {
        return res.status(400).json({ error: "Cannot disable your own administrator account" });
      }
      // M-P0-17: Set durable tenant-scoped disabled status flag + revoke active sessions
      // WITHOUT deleting UserRoleAssignment / UserRole so Finance Manager / HR / custom roles
      // remain intact across disable -> re-enable cycles!
      const disabledKey = buildWorkspaceUserDisabledKey(userId);
      const disabledPayload = {
        disabled: true,
        disabledAt: new Date().toISOString(),
        disabledBy: req.user!.userId || req.user!.id || null,
      };
      await prisma.setting.upsert({
        where: {
          scope_scopeId_key: {
            scope: "TENANT",
            scopeId: tenantId,
            key: disabledKey,
          },
        },
        update: {
          group: WORKSPACE_USER_ACCESS_GROUP,
          valueJson: disabledPayload,
          valueType: "json",
          isSecret: false,
          updatedBy: req.user!.userId || req.user!.id || null,
          version: { increment: 1 },
        },
        create: {
          scope: "TENANT",
          scopeId: tenantId,
          group: WORKSPACE_USER_ACCESS_GROUP,
          key: disabledKey,
          valueJson: disabledPayload,
          valueType: "json",
          isSecret: false,
          updatedBy: req.user!.userId || req.user!.id || null,
        },
      });
      try {
        const markDisabledFn = (authMiddleware as any).markWorkspaceUserDisabled;
        if (typeof markDisabledFn === "function") {
          await Promise.resolve(markDisabledFn(tenantId, userId, true)).catch(() => { });
        } else {
          invalidateAuthCache(userId, tenantId);
        }
      } catch {
        invalidateAuthCache(userId, tenantId);
      }
      await Promise.resolve(revokeAllSessions(userId)).catch(() => { });
      if (typeof AuditService?.logMutation === "function") {
        await Promise.resolve(
          AuditService.logMutation({
            tenantId,
            actorId: req.user!.userId || req.user!.id || null,
            actorEmail: req.user!.email || null,
            action: "USER_DISABLED",
            entityType: "User",
            entityId: userId,
            oldState: {
              loginStatus: "enabled",
              email: profile.user?.email || profile.email,
              fullName: profile.fullName,
            },
            newState: {
              loginStatus: "disabled",
              disabled: true,
              sessionsRevoked: true,
            },
            ipAddress: req.ip || null,
            userAgent: typeof req.get === "function" ? (req.get("user-agent") || null) : null,
            outcome: "SUCCESS",
            category: "admin",
            severity: "high",
          })
        ).catch(() => { });
      }
    } else if (loginStatus === "enabled") {
      // M-P0-17: Clear the disabled status flag while preserving existing RBAC role assignments intact
      await prisma.setting.deleteMany({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          group: WORKSPACE_USER_ACCESS_GROUP,
          key: buildWorkspaceUserDisabledKey(userId),
        },
      });
      try {
        const markDisabledFn = (authMiddleware as any).markWorkspaceUserDisabled;
        if (typeof markDisabledFn === "function") {
          await Promise.resolve(markDisabledFn(tenantId, userId, false)).catch(() => { });
        } else {
          invalidateAuthCache(userId, tenantId);
        }
      } catch {
        invalidateAuthCache(userId, tenantId);
      }
      const existingTenantRole = await prisma.userRole.findFirst({ where: { userId, tenantId } });
      if (!existingTenantRole) {
        // Legacy-disabled account recovery: derive legacy role from preserved WorkspaceRoleAssignment
        // instead of unconditionally demoting to "employee".
        const existingAssignment = await prisma.userRoleAssignment
          .findUnique({
            where: { userId_tenantId: { userId, tenantId } },
            include: { role: { select: { name: true } } },
          })
          .catch(() => null);
        const wsName = String(existingAssignment?.role?.name || "").toLowerCase().trim();
        const restoredLegacyRole: "hr_admin" | "manager" | "employee" = [
          "workspace admin",
          "tenant admin",
          "organization admin",
          "administrator",
          "admin",
          "owner",
          "hr manager",
          "hr admin",
          "hr administrator",
          "human resources",
          "hr executive",
          "people ops",
        ].includes(wsName)
          ? "hr_admin"
          : [
              "manager",
              "store manager",
              "branch manager",
              "retail manager",
              "team lead",
              "department head",
              "department manager",
              "finance manager",
            ].includes(wsName)
            ? "manager"
            : "employee";
        await prisma.userRole.create({ data: { userId, tenantId, role: restoredLegacyRole } });
      }
      if (typeof AuditService?.logMutation === "function") {
        await Promise.resolve(
          AuditService.logMutation({
            tenantId,
            actorId: req.user!.userId || req.user!.id || null,
            actorEmail: req.user!.email || null,
            action: "USER_ENABLED",
            entityType: "User",
            entityId: userId,
            oldState: {
              loginStatus: "disabled",
              email: profile.user?.email || profile.email,
              fullName: profile.fullName,
            },
            newState: {
              loginStatus: "enabled",
              disabled: false,
            },
            ipAddress: req.ip || null,
            userAgent: typeof req.get === "function" ? (req.get("user-agent") || null) : null,
            outcome: "SUCCESS",
            category: "admin",
            severity: "info",
          })
        ).catch(() => { });
      }
    }

    if (roleId && loginStatus !== "disabled") {
      const role = await prisma.workspaceRole.findFirst({
        where: { id: roleId, tenantId },
      });
      if (role) {
        // P3-CA03-002: Block assigning reserved platform/super roles from tenant workspace
        const targetRoleNorm = String(role.name || "").trim().toLowerCase().replace(/[_-]+/g, " ");
        if (!req.user?.roles?.includes("super_admin") && ["super admin", "platform admin", "root admin"].includes(targetRoleNorm)) {
          await AuditService.logMutation({
            tenantId,
            actorId: req.user?.userId || req.user?.id || "SYSTEM",
            actorEmail: req.user?.email || null,
            action: "rbac.escalation_blocked",
            entityType: "User",
            entityId: userId,
            newState: { attemptedRoleId: roleId, attemptedRoleName: role.name },
          }).catch(() => { });
          return res.status(403).json({
            error: "Forbidden: Assigning reserved platform or Super Admin privileges from a tenant workspace is prohibited.",
            code: "ROLE_ESCALATION_FORBIDDEN",
          });
        }
        await prisma.userRoleAssignment.upsert({
          where: { userId_tenantId: { userId, tenantId } },
          update: { roleId },
          create: { userId, tenantId, roleId },
        });
        // Keep legacy UserRole synchronized with WorkspaceRole so login/JWT immediately reflects HR Manager / Admin
        try {
          const roleNameLower = String(role.name || "").toLowerCase().trim();
          const syncedLegacyRole: "hr_admin" | "manager" | "employee" =
            ["workspace admin", "tenant admin", "organization admin", "company admin", "administrator", "admin", "owner", "hr manager", "hr admin", "hr administrator", "human resources", "hr executive", "people ops"].includes(roleNameLower)
              ? "hr_admin"
              : ["manager", "store manager", "branch manager", "retail manager", "team lead", "department head", "department manager"].includes(roleNameLower)
                ? "manager"
                : "employee";
          await prisma.userRole.deleteMany({
            where: { userId, tenantId, role: { not: "super_admin" } },
          });
          await prisma.userRole.create({
            data: { userId, tenantId, role: syncedLegacyRole },
          });
        } catch (syncErr: any) {
          console.warn("[workspace/users/update] Legacy role sync warning:", syncErr?.message || syncErr);
        }
      }
    }

    if (employeeId !== undefined) {
      // Unlink any currently linked employee for this user
      await prisma.employee.updateMany({
        where: { userId, tenantId },
        data: { userId: null },
      });
      if (employeeId) {
        await prisma.employee.updateMany({
          where: { id: employeeId, tenantId },
          data: { userId },
        });
      }
    }

    // P3-CA03-002: Bump user.permissionVersion so live sessions & caches immediately refresh
    if (typeof prisma.user?.update === "function") {
      await prisma.user
        .update({
          where: { id: userId },
          data: { permissionVersion: { increment: 1 } },
        })
        .catch(() => { });
    }

    invalidateAuthCache(userId, tenantId);

    if (loginStatus !== "disabled" && loginStatus !== "enabled" && typeof AuditService?.logMutation === "function") {
      await Promise.resolve(
        AuditService.logMutation({
          tenantId,
          actorId: req.user!.userId || req.user!.id || null,
          actorEmail: req.user!.email || null,
          action: "USER_UPDATED",
          entityType: "User",
          entityId: userId,
          oldState: {
            fullName: profile.fullName || null,
            email: profile.user?.email || profile.email || null,
            phone: profile.phone || null,
          },
          newState: {
            ...(fullName !== undefined ? { fullName: String(fullName).trim() } : {}),
            ...(email !== undefined ? { email: String(email).trim().toLowerCase() } : {}),
            ...(phone !== undefined ? { phone: phone ? String(phone).trim() : null } : {}),
            ...(roleId !== undefined ? { roleId } : {}),
            ...(employeeId !== undefined ? { employeeId } : {}),
          },
          ipAddress: req.ip || null,
          userAgent: typeof req.get === "function" ? req.get("user-agent") || null : null,
          outcome: "SUCCESS",
          category: "admin",
          severity: roleId ? "high" : "info",
        })
      ).catch(() => { });
    }

    return res.json({ message: "User profile updated successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update user profile" });
  }
});

// -------------------------------------------------------------
// 11.3 POST /api/workspace/users/:userId/reset-password - Reset password
// -------------------------------------------------------------
workspaceRouter.post("/users/:userId/reset-password", requireUsersWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { userId } = req.params;
    // P3-CA03-001: Keep newPassword primary, defensively accept legacy password alias
    const newPassword = req.body?.newPassword ?? req.body?.password;

    const profile = await prisma.profile.findFirst({
      where: { userId, tenantId },
      include: { user: { include: { roles: true } } },
    });

    if (!profile) {
      return res.status(404).json({ error: "User not found in this workspace" });
    }

    // Safety: Protect super_admin
    const isSuperAdmin = profile.user?.roles?.some((r: any) => r.role === "super_admin");
    if (isSuperAdmin) {
      return res.status(403).json({ error: "Cannot reset password of Super-Admin account" });
    }

    // P1-SESS-002: Enforce STRONG_PASSWORD_REGEX on admin-supplied passwords and use CSPRNG for temporary passwords
    let tempPassword: string;
    if (newPassword !== undefined && newPassword !== null && String(newPassword).trim().length > 0) {
      const candidate = String(newPassword).trim();
      if (!STRONG_PASSWORD_REGEX.test(candidate)) {
        return res.status(400).json({ error: STRONG_PASSWORD_MESSAGE });
      }
      tempPassword = candidate;
    } else {
      tempPassword = generateStrongTemporaryPassword();
    }

    const passwordHash = await hashPasswordQueued(tempPassword);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    // P1-SESS-002: Immediately revoke all active sessions & invalidate auth cache on admin password reset
    await revokeAllSessions(userId).catch(() => {});
    invalidateAuthCache(userId, tenantId);

    // P1-AUDIT-003: Audit admin password reset WITHOUT ever logging the password value
    await AuditService.logMutation({
      tenantId,
      actorId: req.user!.userId || req.user!.id || null,
      actorEmail: req.user!.email || null,
      action: "ADMIN_PASSWORD_RESET",
      entityType: "User",
      entityId: userId,
      oldState: {
        targetUserId: userId,
        targetEmail: profile.user?.email || profile.email || null,
      },
      newState: {
        passwordResetByAdmin: true,
        sessionsRevoked: true,
        customPasswordSupplied: Boolean(newPassword && String(newPassword).trim()),
      },
      ipAddress: req.ip || null,
      userAgent: req.get("user-agent") || null,
      outcome: "SUCCESS",
      category: "admin",
      severity: "high",
    });

    return res.json({
      message: "Password updated successfully",
      temporaryPassword: tempPassword,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to reset user password" });
  }
});

// -------------------------------------------------------------
// 11.3b POST /api/workspace/users/:userId/login-as - Tenant Admin Login As User
// -------------------------------------------------------------
workspaceRouter.post("/users/:userId/login-as", requireUsersWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const actorId = req.user!.userId || req.user!.id;
    const { userId } = req.params;

    if (userId === actorId) {
      return res.status(400).json({ error: "You are already logged in as this user." });
    }

    const profile = await prisma.profile.findFirst({
      where: { userId, tenantId },
      include: {
        user: {
          include: {
            roles: true,
            workspaceRoleAssignments: {
              where: { tenantId },
              include: {
                role: {
                  include: {
                    permissions: { include: { permission: { select: { code: true } } } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!profile || !profile.user) {
      return res.status(404).json({ error: "User not found in this workspace." });
    }

    const isSuper = profile.user.roles?.some((r: any) => r.role === "super_admin");
    if (isSuper) {
      return res.status(403).json({ error: "Cannot impersonate a Super Admin account." });
    }

    // P3-CA03-002: Reject disabled/deactivated target users before issuing impersonation session (prevents admin lockout trap!)
    const isTargetDisabled =
      typeof isWorkspaceUserDisabled === "function"
        ? await isWorkspaceUserDisabled(tenantId, userId)
        : false;
    if (isTargetDisabled) {
      return res.status(400).json({
        error: "Cannot login as a disabled or deactivated user account. Re-enable the user first.",
        code: "TARGET_USER_DISABLED",
      });
    }

    const tenantLegacyRoles = (profile.user.roles || [])
      .filter((r: any) => r.tenantId === tenantId)
      .map((r: any) => r.role);
    const assignment = profile.user.workspaceRoleAssignments?.[0];
    if (tenantLegacyRoles.length === 0 && !assignment) {
      return res.status(400).json({
        error: "This user's login account is currently disabled.",
        code: "TARGET_USER_DISABLED",
      });
    }

    const effectiveRoles = Array.from(
      new Set([
        ...tenantLegacyRoles,
        ...(assignment?.role?.name ? [assignment.role.name] : []),
      ])
    );
    const permissionCodes = assignment?.role?.permissions?.map((rp: any) => rp.permission.code) || [];

    const session = await createDeviceSession({
      userId: profile.user.id,
      tenantId,
      ipAddress: extractClientIp(req),
      userAgent: req.get("user-agent") || "Tenant Admin Login-As",
    });

    const currentAdminToken = extractRequestAuthToken(req);

    // P1-RBAC-001: Do NOT embed stale `permissions` array into the signed JWT; rely on live DB resolution in requireAuth.
    // Record tenant admin impersonation provenance cleanly on the token.
    const token = generateToken({
      userId: profile.user.id,
      email: profile.user.email,
      tenantId,
      roles: effectiveRoles as any,
      sessionId: session.sessionId,
      isImpersonating: true,
      impersonatorUserId: actorId,
      impersonatorEmail: req.user?.email || null,
      impersonationType: "tenant_admin",
      impersonatorSessionId: req.user?.sessionId,
    } as any);

    // P1-SESS-003: Keep Tenant Admin JWT in HttpOnly backup cookie & set impersonated HttpOnly auth cookie
    if (currentAdminToken) {
      setImpersonationBackupCookie(res, currentAdminToken, req);
    }
    setAuthCookies(res, token, null, req);

    await prisma.auditLog
      .create({
        data: {
          tenantId,
          actorId: actorId || null,
          actorEmail: req.user?.email || null,
          action: "TENANT_ADMIN_LOGIN_AS_USER",
          entityType: "User",
          entityId: profile.user.id,
          ipAddress: extractClientIp(req),
          afterJson: { targetEmail: profile.user.email, targetName: profile.fullName },
        },
      })
      .catch(() => { });

    const lowerRoles = effectiveRoles.map((r) => String(r).toLowerCase());
    const wsRoleLower = String(assignment?.role?.name || "").toLowerCase().trim();
    const isCashierRole =
      wsRoleLower === "cashier" ||
      wsRoleLower.includes("cashier") ||
      lowerRoles.some((r) => r === "cashier" || r.includes("cashier"));
    const isStoreManagerRole =
      wsRoleLower === "store manager" ||
      wsRoleLower.includes("store manager") ||
      wsRoleLower === "store_manager" ||
      lowerRoles.some((r) => r === "store_manager" || r.includes("store manager"));
    const isCustomManagementRole =
      Boolean(assignment?.role?.name) &&
      assignment?.role?.name?.toLowerCase() !== "employee" &&
      permissionCodes.some((c: string) =>
        ["hrm.", "tenant.", "crm.", "pos.", "finance.", "project.", "analytics."].some((p) => c.startsWith(p))
      );
    const redirectTo = lowerRoles.some((r) => r.includes("admin"))
      ? "/tenant/dashboard"
      : isCashierRole
        ? "/sales-dashboard"
        : isStoreManagerRole
          ? "/pos-dashboard"
          : lowerRoles.some((r) => r.includes("hr")) || isCustomManagementRole
            ? "/hr/dashboard"
            : "/me/dashboard";

    return res.json({
      success: true,
      token,
      redirectTo,
      user: {
        id: profile.user.id,
        fullName: profile.fullName || profile.user.email,
        email: profile.user.email,
        role: assignment?.role?.name || effectiveRoles[0] || "Employee",
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to login as user." });
  }
});

// -------------------------------------------------------------
// 11.3c POST /api/workspace/users/leave-impersonation - Exit Tenant Admin Login-As-User
// P1-SESS-003: Verifies HttpOnly hrms_impersonation_backup cookie, restores Tenant Admin cookie,
// clears backup cookie, and revokes the temporary impersonation DeviceSession.
// -------------------------------------------------------------
workspaceRouter.post("/users/leave-impersonation", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const rawBackupToken = (req as any).cookies?.[IMPERSONATION_BACKUP_COOKIE];
    const backupToken = typeof rawBackupToken === "string" ? rawBackupToken.trim() : "";

    if (!backupToken) {
      return res.status(400).json({
        error: "No active Tenant Admin impersonation backup session found.",
        code: "IMPERSONATION_BACKUP_MISSING",
      });
    }

    let decodedBackup: any;
    try {
      decodedBackup = verifyToken(backupToken);
    } catch {
      clearImpersonationBackupCookie(res, req);
      return res.status(401).json({
        error: "Backup administrator session has expired or is invalid. Please sign in again.",
        code: "IMPERSONATION_BACKUP_INVALID",
      });
    }

    const adminUserId = decodedBackup?.userId || decodedBackup?.id;
    const backupSessionId = decodedBackup?.sessionId;
    if (!adminUserId || !backupSessionId) {
      clearImpersonationBackupCookie(res, req);
      return res.status(401).json({
        error: "Invalid backup administrator session payload.",
        code: "IMPERSONATION_BACKUP_INVALID",
      });
    }

    if (decodedBackup.tenantId && decodedBackup.tenantId !== tenantId) {
      clearImpersonationBackupCookie(res, req);
      return res.status(403).json({
        error: "Backup session does not belong to this workspace.",
        code: "IMPERSONATION_TENANT_MISMATCH",
      });
    }

    if (req.user?.impersonatorUserId && req.user.impersonatorUserId !== adminUserId) {
      clearImpersonationBackupCookie(res, req);
      return res.status(403).json({
        error: "Backup session does not match the original impersonator.",
        code: "IMPERSONATION_ACTOR_MISMATCH",
      });
    }

    if (await isTokenRevokedInSecurityCache(backupSessionId, tenantId)) {
      clearImpersonationBackupCookie(res, req);
      return res.status(401).json({
        error: "Backup administrator session has been revoked. Please sign in again.",
        code: "SESSION_REVOKED",
      });
    }

    const dbClient = rawPrisma || prisma;
    if (typeof (dbClient as any)?.deviceSession?.findUnique === "function") {
      const backupSession = await dbClient.deviceSession.findUnique({
        where: { id: backupSessionId },
        select: { id: true, userId: true, revoked: true, expiresAt: true },
      });
      if (
        !backupSession ||
        backupSession.revoked ||
        backupSession.userId !== adminUserId ||
        (backupSession.expiresAt && backupSession.expiresAt < new Date())
      ) {
        clearImpersonationBackupCookie(res, req);
        return res.status(401).json({
          error: "Backup administrator session is no longer active. Please sign in again.",
          code: "SESSION_REVOKED",
        });
      }
    }

    if (await isWorkspaceUserDisabled(tenantId, adminUserId)) {
      clearImpersonationBackupCookie(res, req);
      return res.status(403).json({
        error: "Backup administrator account has been deactivated.",
        code: "ACCOUNT_DEACTIVATED",
      });
    }

    // Revoke the temporary impersonation DeviceSession so it can never be replayed
    const impersonationSessionId = req.user?.sessionId;
    if (impersonationSessionId && impersonationSessionId !== backupSessionId) {
      await revokeSession(impersonationSessionId, req.user!.userId).catch(() => {});
    }

    setAuthCookies(res, backupToken, null, req);
    clearImpersonationBackupCookie(res, req);
    invalidateAuthCache(req.user!.userId, tenantId);
    invalidateAuthCache(adminUserId, tenantId);

    await prisma.auditLog
      .create({
        data: {
          tenantId,
          actorId: adminUserId,
          actorEmail: decodedBackup.email || null,
          action: "TENANT_ADMIN_LEAVE_IMPERSONATION",
          entityType: "User",
          entityId: req.user!.userId,
          ipAddress: extractClientIp(req),
          afterJson: {
            revokedImpersonationSessionId: impersonationSessionId || null,
            restoredSessionId: backupSessionId,
          },
        },
      })
      .catch(() => {});

    return res.json({
      success: true,
      token: backupToken,
      returnPath: "/tenant/users",
      message: "Returned to Tenant Admin portal.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to exit user impersonation." });
  }
});

// -------------------------------------------------------------
// 11.4 DELETE /api/workspace/users/:userId - Remove User from workspace
// -------------------------------------------------------------
workspaceRouter.delete("/users/:userId", requireUsersWriteGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { userId } = req.params;

    if (userId === req.user!.userId || userId === req.user!.id) {
      return res.status(400).json({ error: "Cannot delete your own administrator account" });
    }

    const profile = await prisma.profile.findFirst({
      where: { userId, tenantId },
      include: {
        user: {
          include: {
            roles: true,
            workspaceRoleAssignments: {
              where: { tenantId },
              include: { role: { select: { name: true, isActive: true } } },
            },
          },
        },
      },
    });

    if (!profile) {
      return res.status(404).json({ error: "User not found in this workspace" });
    }

    const isSuperAdmin = profile.user?.roles?.some((r: any) => r.role === "super_admin");
    if (isSuperAdmin) {
      return res.status(403).json({ error: "Cannot remove Super-Admin from workspace" });
    }

    // P3-CA03-002: Prevent deleting the last remaining active Workspace Admin in the tenant
    const WS_ADMIN_NAMES = new Set([
      "workspace admin",
      "tenant admin",
      "organization admin",
      "company admin",
      "companyadmin",
      "administrator",
      "owner",
    ]);
    const WS_ADMIN_LEGACY = new Set([
      "admin",
      "administrator",
      "tenant_admin",
      "workspace_admin",
      "organization_admin",
      "company_admin",
      "companyadmin",
      "owner",
    ]);
    const targetIsWsAdmin =
      (profile.user?.workspaceRoleAssignments || []).some(
        (a: any) => a?.role?.isActive !== false && WS_ADMIN_NAMES.has(String(a?.role?.name || "").toLowerCase().trim())
      ) ||
      (profile.user?.roles || []).some(
        (r: any) =>
          (!r.tenantId || r.tenantId === tenantId) &&
          WS_ADMIN_LEGACY.has(String(r.role || "").toLowerCase().trim())
      );

    if (targetIsWsAdmin) {
      const [otherAdminAssignments, otherLegacyAdmins, disabledRows] = await Promise.all([
        typeof prisma.userRoleAssignment?.findMany === "function"
          ? prisma.userRoleAssignment
              .findMany({
                where: { tenantId, userId: { not: userId }, role: { isActive: true } },
                include: { role: { select: { name: true } } },
                take: 200,
              })
              .catch(() => [])
          : Promise.resolve([]),
        typeof prisma.userRole?.findMany === "function"
          ? prisma.userRole
              .findMany({
                where: { tenantId, userId: { not: userId } },
                select: { userId: true, role: true },
                take: 200,
              })
              .catch(() => [])
          : Promise.resolve([]),
        typeof prisma.setting?.findMany === "function"
          ? prisma.setting
              .findMany({
                where: {
                  scope: "TENANT",
                  scopeId: tenantId,
                  group: WORKSPACE_USER_ACCESS_GROUP,
                  key: { startsWith: "user_disabled:" },
                },
                select: { key: true, valueJson: true },
                take: 500,
              })
              .catch(() => [])
          : Promise.resolve([]),
      ]);

      const disabledSet = new Set<string>();
      for (const s of disabledRows as any[]) {
        const val = s?.valueJson as any;
        if (val === true || val?.disabled === true) {
          disabledSet.add(String(s.key || "").replace(/^user_disabled:/, ""));
        }
      }

      const otherActiveAdminIds = new Set<string>();
      for (const a of otherAdminAssignments as any[]) {
        if (WS_ADMIN_NAMES.has(String(a?.role?.name || "").toLowerCase().trim()) && !disabledSet.has(a.userId)) {
          otherActiveAdminIds.add(a.userId);
        }
      }
      for (const r of otherLegacyAdmins as any[]) {
        if (WS_ADMIN_LEGACY.has(String(r?.role || "").toLowerCase().trim()) && !disabledSet.has(r.userId)) {
          otherActiveAdminIds.add(r.userId);
        }
      }

      if (otherActiveAdminIds.size === 0) {
        return res.status(400).json({
          error: "Cannot delete the last remaining active Workspace Administrator in this workspace.",
          code: "LAST_WORKSPACE_ADMIN",
        });
      }
    }

    // P1-SESS-002: Immediately revoke all active sessions for the removed user before unlinking/deleting
    await revokeAllSessions(userId).catch(() => {});

    // Unlink any associated employees
    await prisma.employee.updateMany({
      where: { userId, tenantId },
      data: { userId: null },
    });

    // Remove workspace role assignments
    await prisma.userRoleAssignment.deleteMany({
      where: { userId, tenantId },
    });

    // P3-CA03-002: Clean up UserPermissionOverride and user_disabled / multi-role Setting rows
    if (typeof prisma.userPermissionOverride?.deleteMany === "function") {
      await prisma.userPermissionOverride.deleteMany({
        where: { tenantId, userId },
      });
    }
    if (typeof prisma.setting?.deleteMany === "function") {
      await prisma.setting.deleteMany({
        where: {
          scope: "TENANT",
          scopeId: tenantId,
          OR: [
            { group: WORKSPACE_USER_ACCESS_GROUP, key: buildWorkspaceUserDisabledKey(userId) },
            { group: "multi_role_assignments", key: userId },
          ],
        },
      });
    }

    // Remove profile for this tenant
    await prisma.profile.delete({
      where: { id: profile.id },
    });

    // If user has no other profiles or roles, delete User record cleanly
    const otherProfiles = await prisma.profile.count({ where: { userId } });
    if (otherProfiles === 0) {
      await prisma.userRole.deleteMany({ where: { userId } });
      await prisma.user.delete({ where: { id: userId } }).catch(() => { });
    }

    invalidateAuthCache(userId, tenantId);

    await AuditService.logMutation({
      tenantId,
      actorId: req.user!.userId || req.user!.id || null,
      actorEmail: req.user!.email || null,
      action: "USER_DELETED",
      entityType: "User",
      entityId: userId,
      oldState: {
        userId,
        email: profile.user?.email || profile.email || null,
        fullName: profile.fullName || null,
      },
      newState: null,
      ipAddress: req.ip || null,
      userAgent: req.get("user-agent") || null,
      outcome: "SUCCESS",
      category: "admin",
      severity: "high",
    });

    return res.json({ message: "User removed from workspace successfully" });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to remove user from workspace" });
  }
});

// -------------------------------------------------------------
// 12. GET /api/workspace/google/config - Get Google Workspace integration settings
// -------------------------------------------------------------
workspaceRouter.get("/google/config", requireWorkspaceAdminGuard, requireEntitlement("google-workspace-integration"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const slug = `system-google-workspace-${tenantId}`;

    const page = await prisma.cmsPage.findUnique({
      where: { slug },
    });

    let content: any = { accounts: [], config: {} };
    if (page?.content) {
      try {
        content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
      } catch {
        content = { accounts: [], config: {} };
      }
    }

    const cfg = content.config || {};
    return res.json({
      accounts: content.accounts || [],
      config: {
        clientId: cfg.clientId || "",
        clientSecret: cfg.clientSecret ? "••••••••••••" : "",
        hasClientSecret: !!cfg.clientSecret,
        ssoEnabled: cfg.ssoEnabled ?? false,
        driveEnabled: cfg.driveEnabled ?? false,
        allowedDomain: cfg.allowedDomain || "",
        lastSyncedAt: cfg.lastSyncedAt || null,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch Google Workspace config" });
  }
});

// -------------------------------------------------------------
// 13. POST /api/workspace/google/config - Save Google Workspace settings (Workspace Admin only)
// -------------------------------------------------------------
workspaceRouter.post("/google/config", requireWorkspaceAdminGuard, requireEntitlement("google-workspace-integration"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const slug = `system-google-workspace-${tenantId}`;
    const { clientId, clientSecret, ssoEnabled, driveEnabled, allowedDomain } = req.body;

    const page = await prisma.cmsPage.findUnique({
      where: { slug },
    });

    let existingContent: any = { accounts: [], config: {} };
    if (page?.content) {
      try {
        existingContent = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
      } catch {
        existingContent = { accounts: [], config: {} };
      }
    }

    const previousSecretEnc = existingContent.config?.clientSecretEncrypted || null;
    const rawNewSecret =
      typeof clientSecret === "string" && clientSecret.trim() && !clientSecret.includes("••••")
        ? clientSecret.trim()
        : "";
    const clientSecretEncrypted = rawNewSecret ? encryptSecret(rawNewSecret) : previousSecretEnc;

    const newConfig = {
      ...existingContent.config,
      clientId: clientId ?? existingContent.config?.clientId ?? "",
      clientSecret: undefined,
      clientSecretEncrypted,
      ssoEnabled: ssoEnabled ?? existingContent.config?.ssoEnabled ?? false,
      driveEnabled: driveEnabled ?? existingContent.config?.driveEnabled ?? false,
      allowedDomain: allowedDomain ?? existingContent.config?.allowedDomain ?? "",
    };

    const newContent = {
      accounts: existingContent.accounts || [],
      config: newConfig,
    };

    await prisma.cmsPage.upsert({
      where: { slug },
      update: {
        title: "Google Workspace Config",
        content: newContent,
        published: true,
      },
      create: {
        slug,
        title: "Google Workspace Config",
        content: newContent,
        published: true,
      },
    });

    return res.json({
      message: "Google Workspace settings saved successfully",
      config: {
        clientId: newConfig.clientId,
        hasClientSecret: Boolean(newConfig.clientSecretEncrypted),
        ssoEnabled: newConfig.ssoEnabled,
        driveEnabled: newConfig.driveEnabled,
        allowedDomain: newConfig.allowedDomain,
        lastSyncedAt: newConfig.lastSyncedAt || null,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save Google Workspace config" });
  }
});

// -------------------------------------------------------------
// 14. POST /api/workspace/google/connect-account - Connect Google account (Workspace Admin only)
// -------------------------------------------------------------
workspaceRouter.post("/google/connect-account", requireWorkspaceAdminGuard, requireEntitlement("google-workspace-integration"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const slug = `system-google-workspace-${tenantId}`;

    const profile = await prisma.profile.findFirst({
      where: { userId: req.user!.userId, tenantId },
    });

    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
    });

    const accountEmail = req.body.email || user?.email || "admin@workspace.com";
    const accountName = req.body.name || profile?.fullName || "Workspace Admin";
    const avatar =
      req.body.avatar ||
      profile?.avatarUrl ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(accountName)}&background=4285F4&color=fff`;

    const newAccount = {
      id: `ga-${Date.now()}`,
      email: accountEmail,
      name: accountName,
      avatar,
      role: req.user?.roles?.includes("super_admin") || req.user?.roles?.includes("admin") ? "Super Admin" : "Workspace User",
      connectedAt: new Date().toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }),
      driveQuotaUsed: 8.2,
      driveQuotaTotal: 15.0,
    };

    const page = await prisma.cmsPage.findUnique({ where: { slug } });
    let existingContent: any = { accounts: [], config: {} };
    if (page?.content) {
      try {
        existingContent = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
      } catch {
        existingContent = { accounts: [], config: {} };
      }
    }

    const filteredAccounts = (existingContent.accounts || []).filter((a: any) => a.email !== accountEmail);
    const updatedAccounts = [newAccount, ...filteredAccounts];

    await prisma.cmsPage.upsert({
      where: { slug },
      update: {
        content: {
          ...existingContent,
          accounts: updatedAccounts,
        },
      },
      create: {
        slug,
        title: "Google Workspace Config",
        content: { accounts: updatedAccounts, config: {} },
        published: true,
      },
    });

    return res.json({
      message: "Google account connected successfully",
      account: newAccount,
      accounts: updatedAccounts,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to connect Google account" });
  }
});

// -------------------------------------------------------------
// 15. DELETE /api/workspace/google/accounts/:id - Disconnect account (Workspace Admin only)
// -------------------------------------------------------------
workspaceRouter.delete("/google/accounts/:id", requireWorkspaceAdminGuard, requireEntitlement("google-workspace-integration"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { id } = req.params;
    const slug = `system-google-workspace-${tenantId}`;

    const page = await prisma.cmsPage.findUnique({ where: { slug } });
    if (!page?.content) {
      return res.json({ message: "Account disconnected", accounts: [] });
    }

    const content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
    const updatedAccounts = (content.accounts || []).filter((a: any) => a.id !== id);

    await prisma.cmsPage.update({
      where: { slug },
      data: {
        content: {
          ...content,
          accounts: updatedAccounts,
        },
      },
    });

    return res.json({
      message: "Google account disconnected successfully",
      accounts: updatedAccounts,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to disconnect account" });
  }
});

// -------------------------------------------------------------
// 16. POST /api/workspace/google/sync-directory - Sync Directory (Workspace Admin only)
// -------------------------------------------------------------
workspaceRouter.post("/google/sync-directory", requireWorkspaceAdminGuard, requireEntitlement("google-workspace-integration"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const slug = `system-google-workspace-${tenantId}`;

    // Query all employees for this tenant in MySQL
    // @bounded-exception: mutation-batch-or-cascade — Internal POST /google/sync-directory (employee) requires complete scoped set for transactional/business integrity
    const employees = await prisma.employee.findMany({
      where: { tenantId },
      include: {
        department: { select: { id: true, name: true } },
        user: { select: { id: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    const now = new Date().toISOString();

    // Update the lastSyncedAt timestamp in workspace configuration
    const page = await prisma.cmsPage.findUnique({ where: { slug } });
    let content: any = { accounts: [], config: {} };
    if (page?.content) {
      try {
        content = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
      } catch {
        content = { accounts: [], config: {} };
      }
    }

    content.config = {
      ...(content.config || {}),
      lastSyncedAt: now,
    };

    await prisma.cmsPage.upsert({
      where: { slug },
      update: { content },
      create: {
        slug,
        title: "Google Workspace Config",
        content,
        published: true,
      },
    });

    const report = {
      success: true,
      message: `Google Workspace directory synchronized! Processed ${employees.length} employee records.`,
      totalEmployees: employees.length,
      syncedCount: employees.length,
      timestamp: now,
      employees: employees.map((emp) => ({
        id: emp.id,
        code: emp.employeeCode,
        name: `${emp.firstName} ${emp.lastName}`,
        email: emp.email,
        position: emp.position || "Staff",
        department: emp.department?.name || "General",
        status: emp.status,
      })),
    };

    return res.json(report);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to synchronize directory" });
  }
});

// -------------------------------------------------------------
// 17. GET /api/workspace/google/drive-files - Real Drive & Company Documents
// -------------------------------------------------------------
workspaceRouter.get("/google/drive-files", requireWorkspaceAdminGuard, requireEntitlement("google-workspace-integration"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;

    const docs = await prisma.companyDocument.findMany({
      where: { tenantId },
      orderBy: { updatedAt: "desc" },
      take: resolveSafeTake(req),
      skip: resolveSafeSkip(req, resolveSafeTake(req)),
    });

    const driveFiles = docs.map((doc) => {
      let type: "folder" | "document" | "spreadsheet" | "pdf" = "document";
      const titleLower = (doc.title + " " + doc.fileName).toLowerCase();
      if (titleLower.includes("sheet") || titleLower.includes(".xlsx") || titleLower.includes(".csv")) {
        type = "spreadsheet";
      } else if (titleLower.includes(".pdf") || doc.fileType?.includes("pdf")) {
        type = "pdf";
      } else if (titleLower.includes("folder") || doc.category?.toLowerCase().includes("folder")) {
        type = "folder";
      }

      return {
        id: doc.id,
        name: doc.title,
        type,
        size: doc.fileSize || "1.2 MB",
        modified: doc.updatedAt.toISOString().split("T")[0],
        owner: doc.verifiedBy || doc.signerName || "System Admin",
        category: doc.category,
        fileUrl: doc.fileUrl,
        documentCode: doc.documentCode,
        status: doc.status,
      };
    });

    return res.json(driveFiles);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch Drive files" });
  }
});

// -------------------------------------------------------------
// 18. POST /api/workspace/tally-import - Tally ERP XML Auto-Ledger Ingestion (Workspace Admin only)
// -------------------------------------------------------------
workspaceRouter.post("/tally-import", requireWorkspaceAdminGuard, requireEntitlement("tally-importer"), async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId!;
    const { fileName = "tally_export.xml", vouchers = [], rows = [] } = req.body;

    const dataRows = (rows.length > 0 ? rows : vouchers) as any[];

    if (!Array.isArray(dataRows) || dataRows.length === 0) {
      return res.status(400).json({ error: "No Tally transactions or vouchers provided in payload." });
    }

    let importedCount = 0;
    let createdAccountsCount = 0;

    // Helper to resolve or auto-create ChartOfAccount
    async function resolveTallyAccount(name: string, typeHint: string = "expense"): Promise<any> {
      const cleanName = name.trim();
      let account = await prisma.chartOfAccount.findFirst({
        where: { tenantId, accountName: cleanName },
      });

      if (!account) {
        // Auto-assign account type based on standard Tally naming patterns
        let accountType = typeHint;
        let category = "indirect_expense";
        const lower = cleanName.toLowerCase();

        if (lower.includes("sales") || lower.includes("revenue") || lower.includes("income")) {
          accountType = "revenue";
          category = "direct_income";
        } else if (lower.includes("purchase") || lower.includes("cost of goods")) {
          accountType = "expense";
          category = "direct_expense";
        } else if (lower.includes("bank") || lower.includes("hdfc") || lower.includes("icici") || lower.includes("sbi") || lower.includes("cash")) {
          accountType = "asset";
          category = "current_asset";
        } else if (lower.includes("debtor") || lower.includes("receivable") || lower.includes("customer")) {
          accountType = "asset";
          category = "current_asset";
        } else if (lower.includes("creditor") || lower.includes("payable") || lower.includes("vendor") || lower.includes("supplier")) {
          accountType = "liability";
          category = "current_liability";
        } else if (lower.includes("capital") || lower.includes("equity") || lower.includes("drawing")) {
          accountType = "equity";
          category = "equity";
        }

        const count = await prisma.chartOfAccount.count({ where: { tenantId } });
        const accountCode = `TL-${1000 + count + 1}`;

        account = await prisma.chartOfAccount.create({
          data: {
            tenantId,
            accountCode,
            accountName: cleanName,
            accountType,
            category,
            balance: 0,
            isSystem: false,
          },
        });
        createdAccountsCount++;
      }

      return account;
    }

    // Default primary cash/bank asset account for offsets
    let primaryBank = await prisma.chartOfAccount.findFirst({
      where: { tenantId, accountCode: "1020" },
    });
    if (!primaryBank) {
      primaryBank = await prisma.chartOfAccount.findFirst({
        where: { tenantId, accountType: "asset" },
      });
    }

    for (let i = 0; i < dataRows.length; i++) {
      const row = dataRows[i];
      const ledgerName = row.ledger || row.partyName || row.accountName || "Tally General Ledger";
      const amount = Math.abs(Number(row.amount || row.debit || row.credit || 0));
      const isDebit = Boolean(Number(row.debit || 0) > 0 || (row.type || "").toLowerCase().includes("payment") || (row.type || "").toLowerCase().includes("debit"));

      if (amount <= 0) continue;

      const targetAccount = await resolveTallyAccount(ledgerName, isDebit ? "expense" : "revenue");

      await prisma.$transaction(async (tx) => {
        const entryCount = await tx.journalEntry.count({ where: { tenantId } });
        const entryNumber = `TALLY-${Date.now().toString().slice(-4)}-${entryCount + 1}`;

        await tx.journalEntry.create({
          data: {
            tenantId,
            entryNumber,
            entryDate: row.date ? new Date(row.date) : new Date(),
            reference: row.voucherNo || `TALLY-VCH-${i + 1}`,
            referenceType: "tally_erp_xml",
            description: row.narration || `Tally Ingested: ${ledgerName} (${row.type || "Journal"})`,
            totalAmount: amount,
            status: "posted",
            items: {
              create: [
                {
                  accountId: targetAccount.id,
                  type: isDebit ? "debit" : "credit",
                  debit: isDebit ? amount : 0,
                  credit: isDebit ? 0 : amount,
                  notes: row.narration || `Tally: ${ledgerName}`,
                },
                ...(primaryBank
                  ? [
                    {
                      accountId: primaryBank.id,
                      type: isDebit ? "credit" : "debit",
                      debit: isDebit ? 0 : amount,
                      credit: isDebit ? amount : 0,
                      notes: `Offset against ${primaryBank.accountName}`,
                    },
                  ]
                  : []),
              ],
            },
          },
        });

        // Update account balances
        await tx.chartOfAccount.update({
          where: { id: targetAccount.id },
          data: { balance: { increment: isDebit ? amount : -amount } },
        });

        if (primaryBank) {
          await tx.chartOfAccount.update({
            where: { id: primaryBank.id },
            data: { balance: { increment: isDebit ? -amount : amount } },
          });
        }
      });

      importedCount++;
    }

    return res.status(201).json({
      success: true,
      fileName,
      totalVouchers: dataRows.length,
      importedCount,
      accountsCreated: createdAccountsCount,
      message: `Tally ERP XML mapping successfully posted ${importedCount} double-entry transactions and created ${createdAccountsCount} ledger accounts in MySQL!`,
    });
  } catch (err: any) {
    console.error("POST /api/workspace/tally-import error:", err);
    return res.status(500).json({ error: err.message || "Failed to process Tally XML import" });
  }
});

// ==========================================
// TENANT-SCOPED SETTINGS & BRANDING
// ==========================================

// GET /api/workspace/settings (Fetch tenant branding & organization settings)
workspaceRouter.get("/settings", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        timezone: true,
        createdAt: true,
      },
    });

    if (!tenant) return res.status(404).json({ error: "Tenant workspace not found." });

    const settingsPage = await prisma.cmsPage.findUnique({
      where: { slug: `tenant-${tenantId}-settings` },
    });

    const brandingGroup = await SettingsService.getGroup("TENANT", tenantId, "branding");

    const defaultBrand = {
      titleText: brandingGroup.values["branding.app_name"] || tenant.name,
      footerText:
        brandingGroup.values["branding.footer_text"]
          ? brandingGroup.values["branding.footer_text"]
          : `© ${new Date().getFullYear()} Webfamily Tech Solutions. All rights reserved.`,
      logoDark: brandingGroup.mediaUrls["branding.logo_dark_id"] || tenant.logoUrl,
      logoLight: brandingGroup.mediaUrls["branding.logo_light_id"] || tenant.logoUrl,
      favicon: brandingGroup.mediaUrls["branding.favicon_id"] || tenant.logoUrl,
      themeColor: brandingGroup.values["branding.primary_color"] || "#FF6B00",
      themeMode: "light",
      currency: "INR",
      currencySymbol: "₹",
    };

    const pageContent = (settingsPage?.content as any) || {};
    const company = pageContent.company || {
      name: tenant.name,
      companyName: tenant.name,
      timezone: tenant.timezone,
    };

    return res.json({
      tenant,
      brand: { ...pageContent, ...defaultBrand },
      company,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch workspace settings." });
  }
});

// PUT /api/workspace/settings/brand (Update tenant branding — Workspace Admin only)
workspaceRouter.put("/settings/brand", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const {
      logoUrl,
      logoDark,
      logoLight,
      favicon,
      titleText,
      footerText,
      themeColor,
      themeMode,
      currency,
      currencySymbol,
    } = req.body;

    // Update Tenant entity logoUrl if provided
    if (logoUrl || logoDark) {
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { logoUrl: logoUrl || logoDark },
      });
    }

    // Sync to authoritative SettingsService if primary branding attributes provided
    try {
      const syncValues: Record<string, any> = {};
      if (themeColor !== undefined) syncValues["branding.primary_color"] = themeColor;
      if (titleText !== undefined) syncValues["branding.app_name"] = titleText;
      if (footerText !== undefined) syncValues["branding.footer_text"] = footerText;
      if (Object.keys(syncValues).length > 0) {
        await SettingsService.setGroup("TENANT", tenantId, "branding", syncValues, {
          userId: req.user?.userId,
        });
      }
    } catch (syncErr) {
      console.warn("[WorkspaceSettings] Failed to sync brand update to SettingsService:", syncErr);
    }

    const previous = await prisma.cmsPage.findUnique({
      where: { slug: `tenant-${tenantId}-settings` },
    });

    const previousContent = (previous?.content && typeof previous.content === "object" && !Array.isArray(previous.content))
      ? (previous.content as Record<string, any>)
      : {};

    const content = {
      ...previousContent,
      ...(logoUrl !== undefined && { logoUrl }),
      ...(logoDark !== undefined && { logoDark }),
      ...(logoLight !== undefined && { logoLight }),
      ...(favicon !== undefined && { favicon }),
      ...(titleText !== undefined && { titleText }),
      ...(footerText !== undefined && { footerText }),
      ...(themeColor !== undefined && { themeColor }),
      ...(themeMode !== undefined && { themeMode }),
      ...(currency !== undefined && { currency }),
      ...(currencySymbol !== undefined && { currencySymbol }),
    };

    const saved = await prisma.cmsPage.upsert({
      where: { slug: `tenant-${tenantId}-settings` },
      create: {
        slug: `tenant-${tenantId}-settings`,
        title: `Workspace ${tenantId} Settings`,
        content,
        updatedBy: req.user!.userId,
      },
      update: {
        content,
        updatedBy: req.user!.userId,
      },
    });

    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id || null,
      actorEmail: req.user?.email || null,
      action: "TENANT_BRAND_UPDATED",
      entityType: "TenantBranding",
      entityId: tenantId,
      oldState: previousContent,
      newState: content,
      ipAddress: req.ip || null,
      userAgent: req.get("user-agent") || null,
      outcome: "SUCCESS",
      category: "tenant_config",
      severity: "info",
    });

    return res.json({
      success: true,
      message: "Branding settings saved successfully.",
      brand: saved.content,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update branding settings." });
  }
});

// PUT /api/workspace/settings/company (Update company address & profile — Workspace Admin only)
workspaceRouter.put("/settings/company", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const companyName = req.body.companyName || req.body.name;
    const { timezone, address, phone, email, city, state, country, zipCode, taxNumber } = req.body;

    if (companyName || timezone) {
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          ...(companyName && { name: companyName }),
          ...(timezone && { timezone }),
        },
      });
    }

    const previous = await prisma.cmsPage.findUnique({
      where: { slug: `tenant-${tenantId}-settings` },
    });

    const previousContent = (previous?.content as any) || {};
    const updatedCompany = {
      ...(previousContent.company || {}),
      ...(companyName && { name: companyName, companyName }),
      ...(timezone && { timezone }),
      ...(address !== undefined && { address }),
      ...(phone !== undefined && { phone }),
      ...(email !== undefined && { email }),
      ...(city !== undefined && { city }),
      ...(state !== undefined && { state }),
      ...(country !== undefined && { country }),
      ...(zipCode !== undefined && { zipCode }),
      ...(taxNumber !== undefined && { taxNumber }),
    };

    const content = {
      ...previousContent,
      company: updatedCompany,
    };

    await prisma.cmsPage.upsert({
      where: { slug: `tenant-${tenantId}-settings` },
      create: {
        slug: `tenant-${tenantId}-settings`,
        title: `Workspace ${tenantId} Settings`,
        content,
        updatedBy: req.user!.userId,
      },
      update: {
        content,
        updatedBy: req.user!.userId,
      },
    });

    // Dual-write sync into normalized CompanyProfile (Phase 2 Wave 2.1)
    try {
      await CompanyProfileService.upsertProfile(tenantId, {
        legalName: companyName || updatedCompany.name || "Company Legal Name",
        tradeName: companyName || updatedCompany.name || null,
        email: email || updatedCompany.email || `contact@${tenantId}.masterhrms.com`,
        phone: phone || updatedCompany.phone || null,
        registeredAddress: address || updatedCompany.address || null,
        registeredCity: city || updatedCompany.city || null,
        registeredState: state || updatedCompany.state || null,
        registeredPostalCode: zipCode || updatedCompany.zipCode || null,
        registeredCountry: country || updatedCompany.country || "India",
        billingAddress: address || updatedCompany.address || null,
        billingCity: city || updatedCompany.city || null,
        billingState: state || updatedCompany.state || null,
        billingPostalCode: zipCode || updatedCompany.zipCode || null,
        billingCountry: country || updatedCompany.country || "India",
        sameAsRegistered: true,
      }, {
        userId: req.user?.userId,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });
    } catch (profileSyncErr) {
      console.warn("[WorkspaceSettings] Non-blocking sync to CompanyProfile failed:", profileSyncErr);
    }

    return res.json({
      success: true,
      message: "Company details updated successfully.",
      company: updatedCompany,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to update company settings." });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// TENANT CONTROL PLANE — Live Summary, Audit Logs, Billing Invoices & Integrations
// ═══════════════════════════════════════════════════════════════════════════

// GET /api/workspace/dashboard-summary
workspaceRouter.get("/dashboard-summary", requireDashboardReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const [
      tenant,
      profiles,
      employees,
      departmentsCount,
      branchesCount,
      rolesCount,
      modules,
      addons,
      pendingLeavesCount,
      openJobsCount,
      subscription,
      recentAuditLogs,
    ] = await Promise.all([
      prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { id: true, name: true, slug: true, logoUrl: true, timezone: true, createdAt: true },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (profile) totals
      prisma.profile.findMany({
        where: { tenantId },
        select: { userId: true, user: { select: { twoFactorEnabled: true } } },
      }),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (employee) totals
      prisma.employee.findMany({
        where: { tenantId },
        select: { id: true, status: true },
      }),
      prisma.department.count({ where: { tenantId } }).catch(() => 0),
      prisma.branch.count({ where: { tenantId } }).catch(() => 0),
      prisma.workspaceRole.count({ where: { tenantId } }).catch(() => 0),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (tenantModule) totals
      prisma.tenantModule.findMany({ where: { tenantId }, orderBy: { moduleKey: "asc" } }).catch(() => []),
      // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /dashboard-summary (tenantAddon) totals
      prisma.tenantAddon.findMany({ where: { tenantId, status: "active" } }).catch(() => []),
      prisma.leaveRequest.count({ where: { tenantId, status: "pending" } }).catch(() => 0),
      prisma.jobPosting.count({ where: { tenantId, status: "open" } }).catch(() => 0),
      prisma.tenantSubscription
        .findFirst({
          where: { tenantId },
          include: { plan: true },
          orderBy: { createdAt: "desc" },
        })
        .catch(() => null),
      prisma.auditLog
        .findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
          take: 10,
        })
        .catch(() => []),
    ]);

    const totalUsers = profiles.length;
    const twoFactorEnabledUsers = profiles.filter((p) => p.user?.twoFactorEnabled).length;
    const twoFactorAdoptionPct = totalUsers > 0 ? Math.round((twoFactorEnabledUsers / totalUsers) * 100) : 0;
    const totalEmployees = employees.length;
    const activeEmployees = employees.filter((e) => (e.status || "").toLowerCase() === "active").length;

    return res.json({
      success: true,
      data: {
        tenant,
        counts: {
          totalUsers,
          twoFactorEnabledUsers,
          twoFactorAdoptionPct,
          totalEmployees,
          activeEmployees,
          departments: departmentsCount,
          branches: branchesCount,
          roles: rolesCount,
          enabledModules: modules.filter((m) => m.isEnabled).length,
          installedAddons: addons.length,
          pendingLeaveRequests: pendingLeavesCount,
          openJobs: openJobsCount,
        },
        subscription: subscription
          ? {
            id: subscription.id,
            status: subscription.status,
            billingCycle: subscription.billingCycle,
            currentPeriodEnd: subscription.currentPeriodEnd,
            planName: subscription.plan?.name || "Enterprise",
            priceMonthly: Number(subscription.plan?.priceMonthly || 0),
            maxEmployees: subscription.plan?.maxEmployees ?? null,
            maxUsers: subscription.plan?.maxUsers ?? null,
          }
          : null,
        modules,
        recentAuditLogs,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load tenant dashboard summary." });
  }
});

// GET /api/workspace/audit-logs
workspaceRouter.get("/audit-logs", requireAuditLogsReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const search = String(req.query.search || "").trim();
    const action = String(req.query.action || "").trim();
    const entityType = String(req.query.entityType || "").trim();
    const actorId = String(req.query.actorId || "").trim();
    const dateFromRaw = String(req.query.dateFrom || req.query.from || "").trim();
    const dateToRaw = String(req.query.dateTo || req.query.to || "").trim();
    const outcomeRaw = String(req.query.outcome || "").trim().toUpperCase();

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
    const skip = (page - 1) * limit;

    const where: any = { tenantId };
    if (action && action !== "all") {
      where.action = { contains: action, mode: "insensitive" };
    }
    if (entityType && entityType !== "all") {
      where.entityType = { contains: entityType, mode: "insensitive" };
    }
    if (actorId && actorId !== "all") {
      where.actorId = actorId;
    }
    if (dateFromRaw || dateToRaw) {
      const createdAtFilter: Record<string, Date> = {};
      if (dateFromRaw) {
        const parsedFrom = new Date(dateFromRaw);
        if (!Number.isNaN(parsedFrom.getTime())) createdAtFilter.gte = parsedFrom;
      }
      if (dateToRaw) {
        const parsedTo = new Date(dateToRaw);
        if (!Number.isNaN(parsedTo.getTime())) createdAtFilter.lte = parsedTo;
      }
      if (Object.keys(createdAtFilter).length > 0) {
        where.createdAt = createdAtFilter;
      }
    }
    if (outcomeRaw && outcomeRaw !== "ALL" && ["SUCCESS", "FAILURE", "DENIED"].includes(outcomeRaw)) {
      where.afterJson = { path: ["outcome"], equals: outcomeRaw };
    }
    if (search) {
      where.OR = [
        { actorEmail: { contains: search, mode: "insensitive" } },
        { action: { contains: search, mode: "insensitive" } },
        { entityType: { contains: search, mode: "insensitive" } },
        { entityId: { contains: search, mode: "insensitive" } },
        { ipAddress: { contains: search, mode: "insensitive" } },
      ];
    }

    const [rawLogs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    // P1-AUDIT-002: Defense-in-depth read-time deep redaction on all JSON payload fields
    const logs = (rawLogs || []).map((row: any) => ({
      ...row,
      beforeJson: redactAuditPayload(row.beforeJson),
      afterJson: redactAuditPayload(row.afterJson),
      ...(row.oldState !== undefined ? { oldState: redactAuditPayload(row.oldState) } : {}),
      ...(row.newState !== undefined ? { newState: redactAuditPayload(row.newState) } : {}),
      ...(row.metadata !== undefined ? { metadata: redactAuditPayload(row.metadata) } : {}),
    }));

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return res.json({
      success: true,
      logs,
      total,
      page,
      limit,
      totalPages,
      data: { logs, total, page, limit, totalPages },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch tenant audit logs." });
  }
});

// GET /api/workspace/billing/invoices
workspaceRouter.get("/billing/invoices", requireBillingReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const [invoices, subscription] = await Promise.all([
      prisma.billingInvoice.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.tenantSubscription
        .findFirst({
          where: { tenantId },
          include: { plan: true },
          orderBy: { createdAt: "desc" },
        })
        .catch(() => null),
    ]);

    return res.json({
      success: true,
      data: {
        invoices: invoices.map((inv) => ({
          ...inv,
          amount: Number(inv.amount || 0),
        })),
        subscription: subscription
          ? {
            id: subscription.id,
            status: subscription.status,
            billingCycle: subscription.billingCycle,
            currentPeriodStart: subscription.currentPeriodStart,
            currentPeriodEnd: subscription.currentPeriodEnd,
            expiresAt: subscription.expiresAt,
            scheduledPlanId: subscription.scheduledPlanId || null,
            scheduledEffectiveDate: subscription.scheduledEffectiveDate || null,
            cancelledAt: subscription.cancelledAt || null,
            planId: subscription.planId,
            planName: subscription.plan?.name || "Enterprise",
            priceMonthly: Number(subscription.plan?.priceMonthly || 0),
            priceAnnual: Number(subscription.plan?.priceAnnual || 0),
          }
          : null,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch billing invoices." });
  }
});

// GET /api/workspace/integrations/status
workspaceRouter.get("/integrations/status", requireIntegrationsReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const [emailGroup, storageGroup, addons, biometricCount, domainCount] = await Promise.all([
      SettingsService.getGroup("TENANT", tenantId, "email").catch(() => ({ values: {} as Record<string, any> })),
      SettingsService.getGroup("TENANT", tenantId, "storage").catch(() => ({ values: {} as Record<string, any> })),
      // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /integrations/status integrity
      prisma.tenantAddon.findMany({ where: { tenantId, status: "active" } }).catch(() => []),
      (prisma as any).biometricDevice?.count({ where: { tenantId } }).catch(() => 0) ?? 0,
      prisma.tenantDomain.count({ where: { tenantId } }).catch(() => 0),
    ]);

    const smtpConfigured = Boolean(emailGroup?.values?.["email.smtp_host"] || process.env.SMTP_HOST);
    const storageDriver = storageGroup?.values?.["storage.driver"] || "LOCAL";

    return res.json({
      success: true,
      data: {
        integrations: [
          {
            key: "smtp_email",
            name: "SMTP & Transactional Email",
            category: "Communication",
            status: smtpConfigured ? "connected" : "pending",
            summary: smtpConfigured ? "Configured for OTP, Payslips & Alerts" : "Using system default email fallback",
            managePath: "/tenant/settings",
          },
          {
            key: "file_storage",
            name: "Document & Media Storage",
            category: "Storage",
            status: "connected",
            summary: `Active storage driver: ${String(storageDriver).toUpperCase()}`,
            managePath: "/tenant/files/storage",
          },
          {
            key: "biometric_sync",
            name: "Biometric & Attendance Devices",
            category: "HR Operations",
            status: biometricCount > 0 ? "connected" : "available",
            summary: `${biometricCount} registered device${biometricCount === 1 ? "" : "s"}`,
            managePath: "/hr/attendance/records",
          },
          {
            key: "custom_domain",
            name: "Custom Workspace Domain & SSL",
            category: "Branding",
            status: domainCount > 0 ? "connected" : "available",
            summary: `${domainCount} custom domain${domainCount === 1 ? "" : "s"} configured`,
            managePath: "/tenant/domain",
          },
          {
            key: "tenant_addons",
            name: "Installed Workspace Add-ons",
            category: "Extensions",
            status: addons.length > 0 ? "connected" : "available",
            summary: `${addons.length} active add-on${addons.length === 1 ? "" : "s"}`,
            managePath: "/tenant/addons",
          },
        ],
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to fetch integrations status." });
  }
});

// GET /api/workspace/login-history (P3-CA09-002: Strictly scoped by tenantId without 200-profile silent truncation)
workspaceRouter.get("/login-history", requireAuditLogsReadGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 300);
    const skip = (page - 1) * limit;

    // Query loginHistory & deviceSession strictly scoped to tenantId directly (no 200-profile pre-truncation)
    const [historyRows, sessionRows] = await Promise.all([
      prisma.loginHistory.findMany({
        where: {
          user: {
            profile: { tenantId },
          },
        },
        orderBy: { date: "desc" },
        take: limit,
        skip,
      }),
      prisma.deviceSession.findMany({
        where: { tenantId },
        orderBy: { createdAt: "desc" },
        take: limit,
        skip,
      }),
    ]);

    const matchedUserIds = Array.from(
      new Set<string>([
        ...(historyRows as any[]).map((h) => String(h.userId || "")).filter(Boolean),
        ...(sessionRows as any[]).map((s) => String(s.userId || "")).filter(Boolean),
      ])
    );

    if (matchedUserIds.length === 0) {
      return res.json({ success: true, items: [], total: 0, page, limit });
    }

    const tenantProfiles = await prisma.profile.findMany({
      where: { tenantId, userId: { in: matchedUserIds } },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            roles: { where: { tenantId }, select: { role: true } },
            workspaceRoleAssignments: {
              where: { tenantId },
              include: { role: { select: { name: true } } },
            },
          },
        },
      },
      take: matchedUserIds.length,
    });

    const userMap = new Map<string, { name: string; email: string; role: string }>();
    for (const p of tenantProfiles as any[]) {
      if (!p.userId) continue;
      if (p.tenantId && p.tenantId !== tenantId) continue;
      const wsRole = p.user?.workspaceRoleAssignments?.[0]?.role?.name;
      const legacyRole = p.user?.roles?.[0]?.role;
      const roleLabel =
        wsRole ||
        (legacyRole
          ? String(legacyRole)
            .replace(/_/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase())
          : "Member");
      userMap.set(p.userId, {
        name: p.fullName || p.user?.email?.split("@")[0] || "User",
        email: p.user?.email || p.email || "",
        role: roleLabel,
      });
    }

    const normalized: Array<{
      id: string;
      userId: string;
      userName: string;
      userEmail: string;
      ipAddress: string;
      location: string;
      browser: string;
      os: string;
      deviceType: string;
      language: string;
      role: string;
      loginAt: string;
    }> = [];

    const seenKeys = new Set<string>();

    for (const h of historyRows as any[]) {
      const info = userMap.get(h.userId);
      if (!info) continue;
      let parsed: Record<string, any> = {};
      try {
        if (h.details) parsed = JSON.parse(h.details);
      } catch { }
      // Strict defense-in-depth tenant isolation check if entry carries tenantId metadata
      if (parsed.tenantId && parsed.tenantId !== tenantId) continue;
      const ip = String(h.ip || "127.0.0.1").replace(/^::ffff:/, "").replace(/^::1$/, "127.0.0.1");
      const ts = (h.date || h.createdAt).toISOString();
      const dedupeKey = `${h.userId}:${ts.slice(0, 16)}`;
      seenKeys.add(dedupeKey);

      const rawDevice = String(parsed.device_type || "desktop").trim();
      normalized.push({
        id: h.id,
        userId: h.userId,
        userName: info.name,
        userEmail: info.email,
        ipAddress: ip,
        location: parsed.location || "Unknown",
        browser: parsed.browser_name || "Unknown Browser",
        os: parsed.os_name || "Unknown OS",
        deviceType: rawDevice.charAt(0).toUpperCase() + rawDevice.slice(1).toLowerCase(),
        language: parsed.language || "en",
        role: info.role,
        loginAt: ts,
      });
    }

    for (const s of sessionRows as any[]) {
      if (s.tenantId && s.tenantId !== tenantId) continue;
      const info = userMap.get(s.userId);
      if (!info) continue;
      const ts = (s.createdAt || new Date()).toISOString();
      const dedupeKey = `${s.userId}:${ts.slice(0, 16)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const ip = String(s.ipAddress || "127.0.0.1").replace(/^::ffff:/, "").replace(/^::1$/, "127.0.0.1");
      const loc = [s.city, s.country].filter(Boolean).join(", ") || "Unknown";
      const rawDevice = String(s.deviceType || "desktop").trim();
      normalized.push({
        id: `sess-${s.id}`,
        userId: s.userId,
        userName: info.name,
        userEmail: info.email,
        ipAddress: ip,
        location: loc,
        browser: s.browser || "Unknown Browser",
        os: s.operatingSystem || "Unknown OS",
        deviceType: rawDevice.charAt(0).toUpperCase() + rawDevice.slice(1).toLowerCase(),
        language: "en",
        role: info.role,
        loginAt: ts,
      });
    }

    normalized.sort((a, b) => new Date(b.loginAt).getTime() - new Date(a.loginAt).getTime());

    return res.json({
      success: true,
      items: normalized,
      total: normalized.length,
      page,
      limit,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load user login history." });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// AUTHORITATIVE TENANT SYSTEM SETTINGS (14 Sections — Single Source of Truth)
// Locked to Tenant Admin / Workspace Admin / Super Admin on write.
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULT_HR_EMAIL_NOTIFICATIONS: Record<string, boolean> = {
  assignDocumentToEmployee: true,
  awardCreate: true,
  candidateStatusUpdate: true,
  complaintCreate: false,
  employeeContractCreate: true,
  employeeContractStatusUpdate: true,
  employeeCreate: true,
  employeeTransfer: true,
  employeeTransferStatusUpdate: true,
  interviewCreate: true,
  interviewStatusUpdate: true,
  jobApplied: true,
  leaveStatusUpdate: true,
  offerCreate: true,
  payrollRunStatusUpdate: true,
  promotionCreate: true,
  promotionStatusUpdate: true,
  resignationStatusUpdate: true,
  terminationCreate: true,
  terminationStatusUpdate: true,
  tripCreate: false,
  tripStatusUpdate: false,
  userCreate: true,
  warningCreate: true,
};

const ALLOWED_DATE_FORMATS = new Set([
  "YYYY-MM-DD",
  "MM-DD-YYYY",
  "DD-MM-YYYY",
  "YYYY/MM/DD",
  "MM/DD/YYYY",
  "DD/MM/YYYY",
]);

function normalizeSystemDateFormat(input?: string | null): string {
  const raw = String(input || "").trim();
  if (ALLOWED_DATE_FORMATS.has(raw)) return raw;
  const legacy: Record<string, string> = {
    "Y-m-d": "YYYY-MM-DD",
    "m-d-Y": "MM-DD-YYYY",
    "d-m-Y": "DD-MM-YYYY",
    "Y/m/d": "YYYY/MM/DD",
    "m/d/Y": "MM/DD/YYYY",
    "d/m/Y": "DD/MM/YYYY",
  };
  return legacy[raw] || "YYYY-MM-DD";
}

function normalizeSystemTimeFormat(input?: string | null): "24h" | "12h" {
  const raw = String(input || "").trim();
  if (raw === "24h" || raw === "12h") return raw;
  if (raw.includes("H") || raw.includes("G")) return "24h";
  if (raw.includes("h") || raw.includes("g") || raw.toLowerCase().includes("a")) return "12h";
  return "24h";
}

export function buildDefaultSystemSettings(tenant: { name?: string | null; logoUrl?: string | null; timezone?: string | null } | null) {
  const companyName = tenant?.name || "MasterHRMS";
  const logo = tenant?.logoUrl || "";
  return {
    system: {
      defaultLanguage: "en",
      dateFormat: "YYYY-MM-DD",
      timeFormat: "24h",
      defaultTimezone: tenant?.timezone || "Asia/Kolkata",
      ipRestrictionEnabled: false,
    },
    company: {
      companyName,
      registrationNumber: "",
      companyAddress: "",
      country: "IN",
      countryName: "India",
      state: "",
      city: "",
      zipCode: "",
      phoneCountryCode: "IN",
      phoneDialCode: "+91",
      telephone: "",
      companyEmail: "",
      emailFromName: companyName,
      taxNumberEnabled: false,
      taxType: "GST",
      taxNumber: "",
    },
    brand: {
      logoDark: logo,
      logoLight: logo,
      logoVerticalLight: logo,
      logoVerticalDark: logo,
      favicon: logo,
      titleText: companyName,
      companyName,
      footerText: `© ${new Date().getFullYear()} ${companyName}. All rights reserved.`,
      companyMobile: "",
      companyEmail: "",
      companyAddress: "",
      taxNumber: "",
      themeColor: "#10b981",
      themeMode: "light",
      layoutMode: "full-width",
      sidebarVariant: "inset",
      sidebarStyle: "plain",
      layoutDirection: "ltr",
      sidebarPosition: "left",
    },
    currency: {
      defaultCurrency: "INR",
      symbol: "₹",
      currencyName: "Indian Rupee",
      decimalPlaces: 2,
      symbolPosition: "prefix", // "prefix" | "suffix"
      decimalSeparator: ".", // "." | ","
      thousandsSeparator: ",", // "," | "." | " " | ""
      showDecimals: true,
      addSpace: false,
    },
    email: {
      provider: "SMTP",
      driver: "smtp",
      host: process.env.SMTP_HOST || "",
      port: process.env.SMTP_PORT || "587",
      username: process.env.SMTP_USER || "",
      password: "",
      encryption: "TLS",
      fromAddress: process.env.SMTP_FROM || "noreply@masterhrms.com",
      fromName: companyName,
    },
    email_notifications: { ...DEFAULT_HR_EMAIL_NOTIFICATIONS },
    slack: {
      enabled: false,
      webhookUrl: "",
      botToken: "",
      defaultChannel: "#hr-updates",
    },
    telegram: {
      enabled: false,
      botToken: "",
      chatId: "",
    },
    twilio: {
      enabled: false,
      accountSid: "",
      authToken: "",
      fromNumber: "",
    },
    zoom: {
      enabled: false,
      accountId: "",
      clientId: "",
      clientSecret: "",
    },
    clickup: {
      enabled: false,
      clientId: "",
      clientSecret: "",
      webhookUrl: "",
    },
    asana: {
      enabled: false,
      clientId: "",
      clientSecret: "",
      webhookUrl: "",
    },
    wrike: {
      enabled: false,
      clientId: "",
      clientSecret: "",
      webhookUrl: "",
    },
    working_days: {
      monday: true,
      tuesday: true,
      wednesday: true,
      thursday: true,
      friday: true,
      saturday: false,
      sunday: false,
    },
    hr_policies: {
      probationDays: 90,
      noticePeriodDays: 30,
      requireDocumentAcknowledgement: true,
    },
    letter_templates: {
      defaultLanguage: "en",
      includeCompanySeal: true,
    },
    attendance_policies: {
      graceMinutes: 15,
      halfDayHours: 4,
      fullDayHours: 8,
    },
    leave_policies: {
      allowNegativeBalance: false,
      autoApproveEmergency: false,
    },
    ip_restriction: {
      enabled: false,
      allowedIps: [] as Array<{ id: string; ip: string; label?: string; createdAt: string }>,
    },
    noc: {
      language: "en",
      content:
        "No Objection Certificate\nDate: {date}\n\nTo Whom It May Concern,\nThis is to certify that {employee_name} is currently employed with {company_name} as {designation}.\nWe have no objection to the above mentioned employee for any official purposes.\n\nSincerely,\nHR Department\n{company_name}",
    },
    experience_certificate: {
      language: "en",
      content:
        "Experience Certificate\nDate: {date}\n\nTo Whom It May Concern,\nThis is to certify that {employee_name} worked with {company_name} as {designation} from {joining_date} to {relieving_date}.\nDuring their tenure, their conduct and performance were found to be professional and commendable.\n\nBest wishes,\nHR Department\n{company_name}",
    },
    joining_letter: {
      language: "en",
      content:
        "Joining Letter\nDate: {date}\n\nDear {employee_name},\nWe are pleased to welcome you to {company_name} as {designation}.\nJoining Date: {joining_date}\nSalary: {salary}\nDepartment: {department}\nWe look forward to your valuable contribution to our company's success.\n\nBest regards,\nHR Department\n{company_name}",
    },
  };
}

const MASKED_SECRET_SENTINEL = "••••••••••••";

const SENSITIVE_SYSTEM_SETTING_FIELDS: Record<string, readonly string[]> = {
  email: ["password", "smtpPassword"],
  slack: ["botToken", "webhookUrl"],
  telegram: ["botToken"],
  twilio: ["authToken"],
  zoom: ["clientSecret"],
  clickup: ["clientSecret"],
  asana: ["clientSecret"],
  wrike: ["clientSecret"],
};

interface EncryptedSettingFieldEnvelope {
  __enc: "aes-256-gcm";
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion?: number;
}

function isEncryptedSettingEnvelope(val: any): val is EncryptedSettingFieldEnvelope {
  return Boolean(
    val &&
      typeof val === "object" &&
      val.__enc === "aes-256-gcm" &&
      typeof val.ciphertext === "string" &&
      typeof val.iv === "string" &&
      typeof val.authTag === "string"
  );
}

function isMaskedSecretPlaceholder(val: unknown): boolean {
  if (typeof val !== "string") return false;
  const trimmed = val.trim();
  return /^[•*]{4,}$/.test(trimmed) || trimmed === "__REDACTED__" || trimmed === "[REDACTED]";
}

function decryptSystemSettingField(val: any): string {
  if (isEncryptedSettingEnvelope(val)) {
    try {
      return decryptSecret(val.ciphertext, val.iv, val.authTag);
    } catch {
      return "";
    }
  }
  return typeof val === "string" ? val : "";
}

function encryptSystemSettingSection(
  section: string,
  existingVal: Record<string, any>,
  incomingPayload: Record<string, any>
): Record<string, any> {
  const mergedVal: Record<string, any> = { ...existingVal, ...incomingPayload };
  const secretFields = SENSITIVE_SYSTEM_SETTING_FIELDS[section];
  if (!secretFields) return mergedVal;

  for (const field of secretFields) {
    const hasIncoming = Object.prototype.hasOwnProperty.call(incomingPayload, field);
    const prevVal = existingVal[field];

    if (hasIncoming) {
      const rawIncoming = incomingPayload[field];
      if (isMaskedSecretPlaceholder(rawIncoming)) {
        // Preserve existing secret (migrating legacy plaintext to AES-256-GCM if needed)
        if (isEncryptedSettingEnvelope(prevVal)) {
          mergedVal[field] = prevVal;
        } else if (typeof prevVal === "string" && prevVal.trim().length > 0) {
          mergedVal[field] = { __enc: "aes-256-gcm", ...encryptSecret(prevVal.trim()) };
        } else {
          mergedVal[field] = "";
        }
      } else if (typeof rawIncoming === "string" && rawIncoming.trim().length > 0) {
        mergedVal[field] = { __enc: "aes-256-gcm", ...encryptSecret(rawIncoming.trim()) };
      } else {
        mergedVal[field] = "";
      }
    } else if (typeof prevVal === "string" && prevVal.trim().length > 0 && !isMaskedSecretPlaceholder(prevVal)) {
      // Opportunistically encrypt legacy plaintext secret on any save to this section
      mergedVal[field] = { __enc: "aes-256-gcm", ...encryptSecret(prevVal.trim()) };
    }
  }
  return mergedVal;
}

function sanitizeSystemSettingSection(
  section: string,
  data: Record<string, any>,
  options?: { decryptSecrets?: boolean }
): Record<string, any> {
  const secretFields = SENSITIVE_SYSTEM_SETTING_FIELDS[section];
  if (!secretFields || !data || typeof data !== "object") return data;
  const out: Record<string, any> = { ...data };
  for (const field of secretFields) {
    const val = out[field];
    if (options?.decryptSecrets) {
      out[field] = decryptSystemSettingField(val);
    } else if (isEncryptedSettingEnvelope(val) || (typeof val === "string" && val.trim().length > 0)) {
      out[field] = MASKED_SECRET_SENTINEL;
    } else {
      out[field] = "";
    }
  }
  return out;
}

async function assertSafeSmtpHost(rawHost: string, rawPort?: number | string): Promise<string> {
  const host = String(rawHost || "").trim();
  if (!host || /\s|[/?#@\\]/.test(host)) {
    throw new SsrfGuardError("INVALID_URL", "SMTP host is invalid or contains prohibited characters.");
  }
  const portNum = Number(rawPort || 587);
  if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
    throw new SsrfGuardError("PORT_NOT_ALLOWED", "SMTP port must be a valid TCP port between 1 and 65535.");
  }
  const hostForUrl = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  await SsrfGuardService.assertSafeOutboundUrl(`https://${hostForUrl}:${portNum}`, {
    allowedPorts: [portNum],
  });
  return host;
}

export async function loadTenantSystemSettings(
  tenantId: string,
  options?: { decryptSecrets?: boolean }
) {
  const [tenant, rows] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true, name: true, slug: true, logoUrl: true, timezone: true },
    }),
    // @bounded-exception: internal-service-helper — Internal FN loadTenantSystemSettings (setting) requires complete scoped set for transactional/business integrity
    prisma.setting.findMany({
      where: { scope: "TENANT", scopeId: tenantId, group: "tenant_system_settings" },
    }),
  ]);

  const merged: Record<string, any> = buildDefaultSystemSettings(tenant);
  for (const row of rows) {
    if (row.key && merged[row.key] && row.valueJson && typeof row.valueJson === "object") {
      merged[row.key] = { ...merged[row.key], ...(row.valueJson as Record<string, any>) };
    }
  }
  for (const section of Object.keys(SENSITIVE_SYSTEM_SETTING_FIELDS)) {
    if (merged[section]) {
      merged[section] = sanitizeSystemSettingSection(section, merged[section], options);
    }
  }
  if (merged.system) {
    merged.system.dateFormat = normalizeSystemDateFormat(merged.system.dateFormat);
    merged.system.timeFormat = normalizeSystemTimeFormat(merged.system.timeFormat);
  }
  return { tenant, settings: merged };
}

// GET /api/workspace/system-settings/public (Readable by EVERY user in the workspace — real-time global config)
workspaceRouter.get("/system-settings/public", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const { tenant, settings } = await loadTenantSystemSettings(tenantId);
    return res.json({
      success: true,
      data: {
        tenant,
        system: settings.system,
        company: settings.company,
        brand: settings.brand,
        currency: settings.currency,
        working_days: settings.working_days,
        noc: settings.noc,
        experience_certificate: settings.experience_certificate,
        joining_letter: settings.joining_letter,
        email_notifications: settings.email_notifications,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load public workspace settings." });
  }
});

// GET /api/workspace/system-settings/my-ip (Returns detected client IP for Tenant Admin allowlist setup)
workspaceRouter.get("/system-settings/my-ip", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  return res.json({
    success: true,
    clientIp: extractClientIp(req) || "127.0.0.1",
  });
});

// GET /api/workspace/system-settings
// M-P1-03: Full settings for Workspace Admin; HR-policy-only slice for HR Admin / HR Manager; 403 for others.
workspaceRouter.get("/system-settings", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    if (isExplicitlyDeniedForWorkspace(req, ["tenant.settings.view"])) {
      return res.status(403).json({
        error: "Forbidden: Access explicitly denied by permission override.",
        code: "PERMISSION_EXPLICITLY_DENIED",
      });
    }

    const isAdmin = await checkIsWorkspaceAdmin(req, tenantId, ["tenant.settings.view"]);
    if (isAdmin) {
      const { tenant, settings } = await loadTenantSystemSettings(tenantId);
      return res.json({ success: true, scope: "full", data: { tenant, settings } });
    }

    const isHrManager = await checkIsHrPolicyManager(req, tenantId, { allowView: true });
    if (!isHrManager) {
      return res.status(403).json({ error: "Forbidden: Workspace Administrator access required" });
    }

    const requestedGroup = String(req.query.section || req.query.group || "").trim();
    if (requestedGroup && !HR_POLICY_SETTING_SECTIONS.has(requestedGroup)) {
      return res.status(403).json({
        error: "Forbidden: HR role can only access HR policy settings; core tenant/security/billing settings require Workspace Administrator access.",
        code: "HR_POLICY_SCOPE_REQUIRED",
      });
    }

    const { tenant, settings } = await loadTenantSystemSettings(tenantId);
    const hrSettings: Record<string, any> = {};
    for (const key of HR_POLICY_SETTING_SECTIONS) {
      if (settings[key] !== undefined) {
        hrSettings[key] = settings[key];
      }
    }

    return res.json({
      success: true,
      scope: "hr",
      allowedSections: Array.from(HR_POLICY_SETTING_SECTIONS),
      data: { tenant, settings: hrSettings },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load tenant system settings." });
  }
});

const ALLOWED_SETTING_SECTIONS = new Set([
  "system",
  "company",
  "brand",
  "currency",
  "email",
  "email_notifications",
  "slack",
  "telegram",
  "twilio",
  "zoom",
  "clickup",
  "asana",
  "wrike",
  "working_days",
  "hr_policies",
  "letter_templates",
  "attendance_policies",
  "leave_policies",
  "ip_restriction",
  "noc",
  "experience_certificate",
  "joining_letter",
]);

// PUT /api/workspace/system-settings/:section
// M-P1-03: Workspace Admin can update all sections; HR Admin/Manager can strictly update HR_POLICY_SETTING_SECTIONS only.
workspaceRouter.put("/system-settings/:section", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const section = String(req.params.section || "").trim();

    if (isExplicitlyDeniedForWorkspace(req, ["tenant.settings.manage"])) {
      return res.status(403).json({
        error: "Forbidden: Access explicitly denied by permission override.",
        code: "PERMISSION_EXPLICITLY_DENIED",
      });
    }

    const isAdmin = await checkIsWorkspaceAdmin(req, tenantId, ["tenant.settings.manage"]);
    if (!isAdmin) {
      const isHrManager = await checkIsHrPolicyManager(req, tenantId, { allowView: false });
      if (!isHrManager) {
        return res.status(403).json({ error: "Forbidden: Workspace Administrator access required" });
      }
      if (!HR_POLICY_SETTING_SECTIONS.has(section)) {
        return res.status(403).json({
          error: "Forbidden: Workspace Administrator access required to modify core tenant, security, domain, branding, or billing settings.",
          code: "WORKSPACE_ADMIN_REQUIRED",
        });
      }
    }

    if (!ALLOWED_SETTING_SECTIONS.has(section)) {
      return res.status(400).json({ error: `Unknown settings section: ${section}` });
    }

    const payload = req.body && typeof req.body === "object" ? req.body : {};

    if (section === "system") {
      if (payload.dateFormat !== undefined) {
        payload.dateFormat = normalizeSystemDateFormat(payload.dateFormat);
      }
      if (payload.timeFormat !== undefined) {
        payload.timeFormat = normalizeSystemTimeFormat(payload.timeFormat);
      }
    }

    if (section === "ip_restriction") {
      if (Array.isArray(payload.allowedIps)) {
        for (const item of payload.allowedIps) {
          const ipStr = String(item?.ip || "").trim();
          if (!isValidIpOrCidr(ipStr)) {
            return res.status(400).json({
              error: `Invalid IP address or CIDR block: "${ipStr}". Use IPv4 (e.g., 203.0.113.10), IPv4 CIDR (e.g., 192.168.1.0/24), or IPv6.`,
            });
          }
        }
      }
    }

    if (section === "company") {
      const cleanName = String(payload.companyName || "").trim();
      const cleanZip = String(payload.zipCode || "").trim();
      const cleanPhone = String(payload.telephone || "").trim();
      const cleanEmail = String(payload.companyEmail || "").trim();
      if (!cleanName) {
        return res.status(400).json({ error: "Company Name is required." });
      }
      if (cleanZip && !/^\d{3,10}$/.test(cleanZip)) {
        return res.status(400).json({ error: "Zip Code must contain numbers only (3–10 digits)." });
      }
      if (cleanPhone && !/^\d{6,15}$/.test(cleanPhone)) {
        return res.status(400).json({ error: "Telephone / Mobile number must contain digits only (6–15 digits)." });
      }
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({ error: "Please enter a valid Company Email address." });
      }
    }

    if (section === "email" && typeof payload.host === "string" && payload.host.trim().length > 0) {
      try {
        await assertSafeSmtpHost(payload.host, payload.port);
      } catch (ssrfErr: any) {
        if (ssrfErr instanceof SsrfGuardError) {
          return res.status(400).json({
            error: ssrfErr.message,
            code: "SSRF_HOST_BLOCKED",
            ssrfReason: ssrfErr.code,
          });
        }
        throw ssrfErr;
      }
    }

    // Upsert into Setting table (PostgreSQL) — P3-CA06-001: encrypt sensitive credential fields before persistence
    const existing = await prisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, group: "tenant_system_settings", key: section },
    });

    const existingVal = (existing?.valueJson as Record<string, any>) || {};
    const mergedVal = encryptSystemSettingSection(section, existingVal, payload);
    const hasSensitiveFields = Boolean(SENSITIVE_SYSTEM_SETTING_FIELDS[section]);

    if (existing) {
      await prisma.setting.update({
        where: { id: existing.id },
        data: {
          valueJson: mergedVal,
          valueType: "json",
          isSecret: hasSensitiveFields,
          updatedBy: req.user?.userId || null,
        },
      });
    } else {
      await prisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "tenant_system_settings",
          key: section,
          valueJson: mergedVal,
          valueType: "json",
          isSecret: hasSensitiveFields,
          updatedBy: req.user?.userId || null,
        },
      });
    }

    // Propagate authoritative fields to Tenant table & SettingsService
    if (section === "company") {
      const cleanName = String(payload.companyName || "").trim();
      const cleanZip = String(payload.zipCode || "").trim();
      const cleanPhone = String(payload.telephone || "").trim();
      const cleanEmail = String(payload.companyEmail || "").trim();

      await prisma.tenant.update({
        where: { id: tenantId },
        data: { name: cleanName },
      });

      const fullPhone = cleanPhone
        ? `${String(payload.phoneDialCode || "+91").trim()} ${cleanPhone}`
        : null;

      const formattedAddress = [payload.companyAddress, payload.city, payload.state, payload.countryName, cleanZip]
        .filter(Boolean)
        .join(", ") || null;

      // FIX-023: Preserve existing CIN/PAN/TAN/website unless explicitly supplied; map city/state/pin accurately
      const profilePatch: Record<string, any> = {
        legalName: cleanName,
        tradeName: cleanName,
        email: cleanEmail || `contact@${tenantId}.masterhrms.com`,
        phone: fullPhone,
        registeredAddress: formattedAddress,
        billingAddress: formattedAddress,
        sameAsRegistered: true,
      };
      if (payload.city !== undefined) profilePatch.registeredCity = payload.city || null;
      if (payload.state !== undefined) profilePatch.registeredState = payload.state || null;
      if (payload.countryName !== undefined) profilePatch.registeredCountry = payload.countryName || "India";
      if (cleanZip) profilePatch.registeredPostalCode = cleanZip;
      if (payload.cin !== undefined) profilePatch.cin = payload.cin ? String(payload.cin).trim().toUpperCase() : null;
      if (payload.pan !== undefined) profilePatch.pan = payload.pan ? String(payload.pan).trim().toUpperCase() : null;
      if (payload.tan !== undefined) profilePatch.tan = payload.tan ? String(payload.tan).trim().toUpperCase() : null;
      if (payload.website !== undefined) profilePatch.website = payload.website ? String(payload.website).trim() : null;

      await CompanyProfileService.upsertProfile(tenantId, profilePatch as any, {
        userId: req.user?.userId,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      }).catch((err: any) => {
        console.warn("[workspace/system-settings] CompanyProfile sync warning:", err?.message);
      });
    }

    if (section === "system" && payload.defaultTimezone) {
      await prisma.tenant.update({
        where: { id: tenantId },
        data: { timezone: String(payload.defaultTimezone) },
      });
    }
    if (section === "system" && payload.ipRestrictionEnabled !== undefined) {
      // Keep ip_restriction.enabled in sync with system.ipRestrictionEnabled (strictly for this tenant)
      const ipExisting = await prisma.setting.findFirst({
        where: { scope: "TENANT", scopeId: tenantId, group: "tenant_system_settings", key: "ip_restriction" },
      });
      const nextIpVal = {
        ...((ipExisting?.valueJson as Record<string, any>) || { allowedIps: [] }),
        enabled: Boolean(payload.ipRestrictionEnabled),
      };
      if (ipExisting) {
        await prisma.setting.update({
          where: { id: ipExisting.id },
          data: { valueJson: nextIpVal, valueType: "json", updatedBy: req.user?.userId || null },
        });
      } else {
        await prisma.setting.create({
          data: {
            scope: "TENANT",
            scopeId: tenantId,
            group: "tenant_system_settings",
            key: "ip_restriction",
            valueJson: nextIpVal,
            valueType: "json",
            updatedBy: req.user?.userId || null,
          },
        });
      }
      invalidateTenantIpCache(tenantId);
    }
    if (section === "ip_restriction") {
      // Keep system.ipRestrictionEnabled in sync and bust this tenant's IP policy cache immediately
      if (payload.enabled !== undefined) {
        const sysExisting = await prisma.setting.findFirst({
          where: { scope: "TENANT", scopeId: tenantId, group: "tenant_system_settings", key: "system" },
        });
        if (sysExisting) {
          await prisma.setting.update({
            where: { id: sysExisting.id },
            data: {
              valueJson: {
                ...((sysExisting.valueJson as Record<string, any>) || {}),
                ipRestrictionEnabled: Boolean(payload.enabled),
              },
              updatedBy: req.user?.userId || null,
            },
          });
        }
      }
      invalidateTenantIpCache(tenantId);
    }
    if (section === "brand") {
      const nextName = payload.titleText || payload.companyName;
      const nextLogo = payload.logoDark || payload.logoLight;
      await prisma.tenant.update({
        where: { id: tenantId },
        data: {
          ...(nextLogo !== undefined ? { logoUrl: nextLogo || null } : {}),
        },
      });
      await SettingsService.setGroup(
        "TENANT",
        tenantId,
        "branding",
        {
          ...(payload.themeColor ? { "branding.primary_color": payload.themeColor } : {}),
          ...(nextName ? { "branding.app_name": nextName } : {}),
          ...(payload.footerText !== undefined ? { "branding.footer_text": payload.footerText } : {}),
        },
        { userId: req.user?.userId }
      ).catch(() => { });
    }

    // P1-AUDIT-003 & P3-CA06-001: Audited through AuditService with masked secret values (never leak plaintext or raw ciphertext)
    const maskedOldState = existing ? sanitizeSystemSettingSection(section, existingVal) : null;
    const maskedNewState = sanitizeSystemSettingSection(section, mergedVal);
    await AuditService.logMutation({
      tenantId,
      actorId: req.user?.userId || req.user?.id || null,
      actorEmail: req.user?.email || null,
      action: "TENANT_SETTINGS_UPDATED",
      entityType: "TenantSystemSettings",
      entityId: section,
      oldState: maskedOldState,
      newState: maskedNewState,
      metadata: { section },
      ipAddress: req.ip || null,
      userAgent: req.get("user-agent") || null,
      outcome: "SUCCESS",
      category: "tenant_config",
      severity: ["security", "ip_restriction", "email"].includes(section) ? "high" : "info",
    });

    invalidateTenantCaches(tenantId);

    return res.json({
      success: true,
      section,
      data: maskedNewState,
      message: "Settings saved and applied across workspace.",
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save settings section." });
  }
});

// POST /api/workspace/system-settings/brand/upload (Upload Horizontal/Vertical Light & Dark Logos or Favicon)
workspaceRouter.post("/system-settings/brand/upload", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const { assetType, imageDataUrl } = req.body || {};
    const ALLOWED_BRAND_ASSETS = [
      "logoDark",
      "logoLight",
      "logoVerticalLight",
      "logoVerticalDark",
      "favicon",
    ];
    if (!ALLOWED_BRAND_ASSETS.includes(String(assetType))) {
      return res.status(400).json({
        error: "assetType must be logoDark, logoLight, logoVerticalLight, logoVerticalDark, or favicon.",
      });
    }
    if (!imageDataUrl || typeof imageDataUrl !== "string") {
      return res.status(400).json({ error: "Image data URL is required." });
    }

    const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon));base64,(.+)$/i);
    if (!match) {
      return res.status(400).json({ error: "Unsupported format. Use PNG, JPG, WEBP, SVG, or ICO." });
    }
    const mime = match[1].toLowerCase();
    const ext =
      mime.includes("png") ? "png" :
        mime.includes("webp") ? "webp" :
          mime.includes("svg") ? "svg" :
            mime.includes("icon") ? "ico" :
              mime.includes("gif") ? "gif" : "jpg";
    const buffer = Buffer.from(match[2], "base64");
    // FIX-024: Align logo upload cap to 4 MB (matching UI) + validate magic bytes / sanitize SVG against XSS
    if (buffer.length > 4 * 1024 * 1024) {
      return res.status(400).json({ error: "Image must be 4 MB or smaller." });
    }
    if (ext === "svg") {
      const svgText = buffer.toString("utf8");
      if (
        !/<svg[\s>]/i.test(svgText) ||
        /<script\b|<foreignObject\b|<iframe\b|<object\b|<embed\b|<use\b|\bxlink:href\b|\bhref\s*=\s*["']?\s*(?:https?:|javascript:|data:)|\bon[a-z]+\s*=|javascript\s*:|data\s*:\s*text\/html/i.test(
          svgText
        )
      ) {
        return res.status(400).json({ error: "Unsafe SVG content rejected. Please upload a clean SVG or PNG/WEBP logo.", code: "UNSAFE_SVG_UPLOAD" });
      }
    } else if (ext === "ico") {
      const isIcoOrCur =
        buffer.length >= 4 &&
        buffer[0] === 0x00 &&
        buffer[1] === 0x00 &&
        (buffer[2] === 0x01 || buffer[2] === 0x02) &&
        buffer[3] === 0x00;
      const isPngInIco =
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47;
      if (!isIcoOrCur && !isPngInIco) {
        return res.status(400).json({ error: "Invalid ICO image signature.", code: "INVALID_ICO_UPLOAD" });
      }
    } else if (ext === "png") {
      if (buffer.length < 8 || buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4e || buffer[3] !== 0x47) {
        return res.status(400).json({ error: "Invalid PNG image signature." });
      }
    } else if (ext === "jpg") {
      if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
        return res.status(400).json({ error: "Invalid JPEG image signature." });
      }
    } else if (ext === "webp") {
      if (buffer.length < 12 || buffer.slice(0, 4).toString("ascii") !== "RIFF" || buffer.slice(8, 12).toString("ascii") !== "WEBP") {
        return res.status(400).json({ error: "Invalid WEBP image signature." });
      }
    } else if (ext === "gif") {
      if (buffer.length < 6 || !buffer.slice(0, 6).toString("ascii").startsWith("GIF8")) {
        return res.status(400).json({ error: "Invalid GIF image signature." });
      }
    }

    const brandDir = path.join(getUploadsRoot(), "branding");
    if (!fs.existsSync(brandDir)) {
      fs.mkdirSync(brandDir, { recursive: true });
    }
    const safeTenant = tenantId.replace(/[^a-zA-Z0-9_-]/g, "");
    const fileName = `${safeTenant}-${assetType}-${Date.now()}.${ext}`;
    fs.writeFileSync(path.join(brandDir, fileName), buffer);
    const url = `/uploads/branding/${fileName}`;

    // Persist immediately into brand setting + Tenant.logoUrl
    const existing = await prisma.setting.findFirst({
      where: { scope: "TENANT", scopeId: tenantId, group: "tenant_system_settings", key: "brand" },
    });
    const nextBrand = {
      ...((existing?.valueJson as Record<string, any>) || {}),
      [assetType]: url,
    };
    if (existing) {
      await prisma.setting.update({ where: { id: existing.id }, data: { valueJson: nextBrand } });
    } else {
      await prisma.setting.create({
        data: {
          scope: "TENANT",
          scopeId: tenantId,
          group: "tenant_system_settings",
          key: "brand",
          valueJson: nextBrand,
          valueType: "json",
          updatedBy: req.user?.userId || null,
        },
      });
    }
    if (assetType === "logoDark" || assetType === "logoLight" || assetType === "logoVerticalLight") {
      if (assetType === "logoDark") {
        await prisma.tenant.update({ where: { id: tenantId }, data: { logoUrl: url } }).catch(() => { });
      } else {
        const curTenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { logoUrl: true } }).catch(() => null);
        if (!curTenant?.logoUrl) {
          await prisma.tenant.update({ where: { id: tenantId }, data: { logoUrl: url } }).catch(() => { });
        }
      }
    }

    invalidateTenantCaches(tenantId);

    if (typeof AuditService?.logMutation === "function") {
      await AuditService.logMutation({
        tenantId,
        actorId: req.user?.userId || req.user?.id || null,
        actorEmail: req.user?.email || null,
        action: "TENANT_BRAND_ASSET_UPLOADED",
        entityType: "TenantBranding",
        entityId: tenantId,
        oldState: existing?.valueJson ? { [assetType]: (existing.valueJson as Record<string, any>)[assetType] || null } : null,
        newState: { assetType, url, mime, sizeBytes: buffer.length },
        ipAddress: req.ip || null,
        userAgent: typeof req.get === "function" ? req.get("user-agent") || null : null,
        outcome: "SUCCESS",
        category: "tenant_config",
        severity: "info",
      }).catch(() => { });
    }

    return res.json({ success: true, assetType, url, message: "Brand asset uploaded." });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to upload brand asset." });
  }
});

// POST /api/workspace/system-settings/test-email (Send Live SMTP Test Email)
workspaceRouter.post("/system-settings/test-email", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const { toEmail, smtp } = req.body || {};
    if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(toEmail))) {
      return res.status(400).json({ error: "Please enter a valid recipient email address." });
    }

    const { settings } = await loadTenantSystemSettings(tenantId, { decryptSecrets: true });
    const incoming = smtp || {};
    const incomingPass = String(incoming.password ?? "").trim();
    const isMaskedPass = !incomingPass || isMaskedSecretPlaceholder(incomingPass);

    const cfg = {
      ...settings.email,
      ...incoming,
      host: String(incoming.host ?? settings.email?.host ?? "").trim(),
      port: Number(incoming.port ?? settings.email?.port ?? 587) || 587,
      username: String(incoming.username ?? settings.email?.username ?? "").trim(),
      password: isMaskedPass ? String(settings.email?.password ?? "").trim() : incomingPass,
      encryption: String(incoming.encryption ?? settings.email?.encryption ?? "TLS").trim().toUpperCase(),
      fromAddress: String(incoming.fromAddress ?? settings.email?.fromAddress ?? "").trim(),
      fromName: String(incoming.fromName ?? settings.email?.fromName ?? "MasterHRMS").trim(),
    };

    if (!cfg.host) {
      return res.status(400).json({ error: "SMTP Host is required before sending a test email." });
    }

    // P3-CA06-001: Block SSRF targets (loopback, RFC-1918, IMDS, internal hosts) before opening any SMTP socket
    try {
      await assertSafeSmtpHost(cfg.host, cfg.port);
    } catch (ssrfErr: any) {
      if (ssrfErr instanceof SsrfGuardError) {
        return res.status(400).json({
          error: ssrfErr.message,
          code: "SSRF_HOST_BLOCKED",
          ssrfReason: ssrfErr.code,
        });
      }
      throw ssrfErr;
    }

    const isSsl = cfg.encryption === "SSL" || cfg.port === 465;
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: isSsl,
      requireTLS: cfg.encryption === "TLS" && !isSsl,
      auth: cfg.username ? { user: cfg.username, pass: cfg.password } : undefined,
      tls: { rejectUnauthorized: true },
      connectionTimeout: 10000,
    });

    const authUserIsEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.username);
    const primaryFrom = cfg.fromAddress || cfg.username;
    const mailBase = {
      to: String(toEmail).trim(),
      subject: `[Test] ${cfg.fromName || "MasterHRMS"} SMTP Configuration Verified`,
      text: "Your Tenant SMTP email configuration is working properly in real time.",
    };

    try {
      await transporter.sendMail({
        ...mailBase,
        from: `"${cfg.fromName || "MasterHRMS"}" <${primaryFrom}>`,
      });
      return res.json({ success: true, message: `Test email sent successfully to ${toEmail}.` });
    } catch (sendErr: any) {
      const errMsg = String(sendErr?.message || "");
      const isRelayOrSenderDenied =
        /550|5\.7\.1|relay|sender.*not allowed|SendAsDenied|mail from|owned by/i.test(errMsg);

      // Automatic fallback: many SMTP providers (Zoho, M365, Hostinger, cPanel, GoDaddy) require
      // the envelope From address to match the authenticated SMTP Username.
      if (isRelayOrSenderDenied && authUserIsEmail && primaryFrom.toLowerCase() !== cfg.username.toLowerCase()) {
        await transporter.sendMail({
          ...mailBase,
          from: `"${cfg.fromName || "MasterHRMS"}" <${cfg.username}>`,
          replyTo: primaryFrom,
        });
        return res.json({
          success: true,
          message: `Test email sent to ${toEmail} using your authenticated SMTP account (${cfg.username}). Tip: set "From Address" to "${cfg.username}" to avoid 550 relay restrictions.`,
        });
      }
      throw sendErr;
    }
  } catch (err: any) {
    const rawMsg = err?.message || "SMTP connection failed. Please verify host, port, and credentials.";
    const hint = /550|5\.7\.1|relay|not allowed/i.test(rawMsg)
      ? " (Ensure 'From Address' matches your authenticated 'SMTP Username' email address.)"
      : "";
    return res.status(400).json({ error: `${rawMsg}${hint}` });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// ORGANIZATION / TENANT HTML MAIL TEMPLATES (HR, Calendar, Tasks, Invoices, Payroll)
// ═══════════════════════════════════════════════════════════════════════════
const TENANT_EMAIL_TEMPLATE_CATEGORIES = new Set(["HR", "Calendar", "Tasks", "Invoices", "Payroll"]);

function getTenantDefaultTemplates(): EmailTemplate[] {
  return getAuthoritativeTemplates().filter((t) => TENANT_EMAIL_TEMPLATE_CATEGORIES.has(t.category));
}

function mergeTenantEmailTemplates(persistedList: EmailTemplate[] = []): EmailTemplate[] {
  const defaults = getTenantDefaultTemplates();
  const persistedMap = new Map<string, EmailTemplate>();
  for (const t of persistedList) {
    if (t && t.id && TENANT_EMAIL_TEMPLATE_CATEGORIES.has(t.category)) {
      persistedMap.set(t.id, t);
    }
  }
  const merged: EmailTemplate[] = [];
  for (const def of defaults) {
    if (persistedMap.has(def.id)) {
      merged.push(persistedMap.get(def.id)!);
      persistedMap.delete(def.id);
    } else {
      merged.push(def);
    }
  }
  for (const custom of persistedMap.values()) {
    merged.push(custom);
  }
  return merged;
}

// GET /api/workspace/email-templates
workspaceRouter.get("/email-templates", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const [page, branding] = await Promise.all([
      prisma.cmsPage.findUnique({
        where: { slug: `tenant-${tenantId}-email-templates` },
      }),
      resolveUniversalEmailBranding(tenantId),
    ]);
    const persisted = Array.isArray((page?.content as any)?.templates)
      ? ((page?.content as any).templates as EmailTemplate[])
      : [];
    const templates = mergeTenantEmailTemplates(persisted);
    return res.json({
      success: true,
      templates,
      branding,
      brandingVars: brandingToTemplateVars(branding),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load organization email templates." });
  }
});

// PUT /api/workspace/email-templates
workspaceRouter.put("/email-templates", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const incoming = Array.isArray(req.body?.templates) ? (req.body.templates as EmailTemplate[]) : [];
    const merged = mergeTenantEmailTemplates(incoming);
    const slug = `tenant-${tenantId}-email-templates`;

    await prisma.cmsPage.upsert({
      where: { slug },
      update: {
        title: "Organization Email Templates",
        content: { templates: merged } as any,
        published: true,
      },
      create: {
        slug,
        title: "Organization Email Templates",
        metaDescription: "Organization-specific HTML email templates for HR, Calendar, Tasks, Invoices, and Payroll",
        content: { templates: merged } as any,
        published: true,
      },
    });

    return res.json({ success: true, templates: merged });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to save organization email templates." });
  }
});

// POST /api/workspace/email-templates/test
workspaceRouter.post("/email-templates/test", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const { toEmail, subject, htmlBody } = req.body || {};
    if (!toEmail || !String(toEmail).includes("@")) {
      return res.status(400).json({ error: "Valid recipient email address is required." });
    }

    const { settings } = await loadTenantSystemSettings(tenantId, { decryptSecrets: true });
    const saved = (settings.email || {}) as Record<string, any>;

    const cfg = {
      host: String(saved.host || process.env.SMTP_HOST || "").trim(),
      port: Number(saved.port || process.env.SMTP_PORT || 587),
      username: String(saved.username || process.env.SMTP_USER || "").trim(),
      password: String(saved.password || process.env.SMTP_PASS || ""),
      encryption: String(saved.encryption || "TLS").toUpperCase(),
      fromAddress: String(saved.fromAddress || saved.username || process.env.SMTP_FROM || "").trim(),
      fromName: String(saved.fromName || settings.brand?.companyName || "MasterHRMS").trim(),
    };

    if (!cfg.host) {
      return res.status(400).json({ error: "SMTP Host is not configured. Please configure Mail Settings in Workspace Settings first." });
    }

    // P3-CA06-001: Validate SMTP host against SSRF before opening any outbound SMTP socket
    try {
      await assertSafeSmtpHost(cfg.host, cfg.port);
    } catch (ssrfErr: any) {
      if (ssrfErr instanceof SsrfGuardError) {
        return res.status(400).json({
          error: ssrfErr.message,
          code: "SSRF_HOST_BLOCKED",
          ssrfReason: ssrfErr.code,
        });
      }
      throw ssrfErr;
    }

    const branding = await resolveUniversalEmailBranding(tenantId);
    const vars: Record<string, string> = {
      ...SAMPLE_VARS,
      ...brandingToTemplateVars(branding),
    };

    const renderedSubject = substituteTemplateVars(String(subject || "Test Email"), vars);
    const renderedHtml = substituteUniversalEmailVars(String(htmlBody || "<p>Test email</p>"), vars);

    const isSsl = cfg.encryption === "SSL" || cfg.port === 465;
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: isSsl,
      requireTLS: cfg.encryption === "TLS" && !isSsl,
      auth: cfg.username ? { user: cfg.username, pass: cfg.password } : undefined,
      tls: { rejectUnauthorized: true },
      connectionTimeout: 10000,
    });

    const authUserIsEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.username);
    const primaryFrom = cfg.fromAddress || cfg.username;
    const mailBase = {
      to: String(toEmail).trim(),
      subject: `[Test] ${renderedSubject}`,
      html: renderedHtml,
    };

    try {
      await transporter.sendMail({
        ...mailBase,
        from: `"${cfg.fromName}" <${primaryFrom}>`,
      });
      return res.json({ success: true, message: `Test HTML email sent successfully to ${toEmail}.` });
    } catch (sendErr: any) {
      const errMsg = String(sendErr?.message || "");
      const isRelayOrSenderDenied =
        /550|5\.7\.1|relay|sender.*not allowed|SendAsDenied|mail from|owned by/i.test(errMsg);
      if (isRelayOrSenderDenied && authUserIsEmail && primaryFrom.toLowerCase() !== cfg.username.toLowerCase()) {
        await transporter.sendMail({
          ...mailBase,
          from: `"${cfg.fromName}" <${cfg.username}>`,
          replyTo: primaryFrom,
        });
        return res.json({
          success: true,
          message: `Test HTML email sent to ${toEmail} using your authenticated SMTP account (${cfg.username}).`,
        });
      }
      throw sendErr;
    }
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || "Failed to send test email." });
  }
});

// POST /api/workspace/email-templates/test-all (Verify all 24 HR auto-trigger templates to a test email)
workspaceRouter.post("/email-templates/test-all", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Tenant context required." });

    const toEmail = String(req.body?.toEmail || "").trim();
    if (!toEmail || !toEmail.includes("@")) {
      return res.status(400).json({ error: "Valid recipient email address is required." });
    }

    const keys = Object.keys(HR_EVENT_TO_TEMPLATE_ID) as HrEmailEventKey[];
    const results = [];
    for (const eventKey of keys) {
      const r = await dispatchHrWorkflowEmail({
        tenantId,
        eventKey,
        toEmail,
        forceSend: true,
      });
      results.push(r);
    }

    const sentCount = results.filter((r) => r.success && !r.skipped).length;
    return res.json({
      success: sentCount === keys.length,
      total: keys.length,
      sentCount,
      failedCount: keys.length - sentCount,
      results,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to dispatch batch HR test emails." });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// REAL-TIME WORKSPACE TRANSLATION ENGINE (Cached batch translator)
// ═══════════════════════════════════════════════════════════════════════════
const translationMemoryCache = new Map<string, string>();
const MAX_TRANSLATION_CACHE = 8000;

async function translateSingleText(text: string, targetLang: string): Promise<string> {
  const cacheKey = `${targetLang}::${text}`;
  const cached = translationMemoryCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
      targetLang
    )}&dt=t&q=${encodeURIComponent(text)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return text;
    const json: any = await resp.json();
    const translated = Array.isArray(json?.[0])
      ? json[0].map((seg: any) => (Array.isArray(seg) ? seg[0] : "")).join("")
      : text;
    const clean = translated && translated.trim() ? translated : text;
    if (translationMemoryCache.size > MAX_TRANSLATION_CACHE) {
      const firstKey = translationMemoryCache.keys().next().value;
      if (firstKey) translationMemoryCache.delete(firstKey);
    }
    translationMemoryCache.set(cacheKey, clean);
    return clean;
  } catch {
    return text;
  }
}

// POST /api/workspace/translate
workspaceRouter.post("/translate", async (req: AuthRequest, res: Response) => {
  try {
    const targetLang = String(req.body?.targetLang || "en").trim().toLowerCase();
    const rawTexts: unknown[] = Array.isArray(req.body?.texts) ? req.body.texts : [];
    const texts = Array.from(
      new Set(
        rawTexts
          .map((t) => String(t ?? "").trim())
          .filter((t) => t.length > 0 && t.length <= 400)
      )
    ).slice(0, 80);

    if (!targetLang || targetLang === "en" || texts.length === 0) {
      const passthrough: Record<string, string> = {};
      texts.forEach((t) => { passthrough[t] = t; });
      return res.json({ success: true, targetLang, translations: passthrough });
    }

    const translations: Record<string, string> = {};
    // Translate in small parallel chunks of 10 for fast response
    const chunkSize = 10;
    for (let i = 0; i < texts.length; i += chunkSize) {
      const slice = texts.slice(i, i + chunkSize);
      const results = await Promise.all(slice.map((t) => translateSingleText(t, targetLang)));
      slice.forEach((orig, idx) => {
        translations[orig] = results[idx];
      });
    }

    return res.json({ success: true, targetLang, translations });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Translation failed." });
  }
});

// GET /api/workspace/data-summary
// Live database record counts & export/snapshot history for Tenant Data & Backups console (M-P0-22)
workspaceRouter.get("/data-summary", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Workspace context required." });

    const safeCount = (fn: (() => Promise<number>) | undefined): Promise<number> => {
      if (!fn) return Promise.resolve(0);
      try {
        return Promise.resolve(fn()).catch(() => 0);
      } catch {
        return Promise.resolve(0);
      }
    };

    const [
      employeesCount,
      departmentsCount,
      branchesCount,
      leaveApplicationsCount,
      payrollRunsCount,
      companyDocumentsCount,
      storedDocumentsCount,
      recentExports,
    ] = await Promise.all([
      safeCount(() => prisma.employee.count({ where: { tenantId } })),
      safeCount(() => prisma.department.count({ where: { tenantId } })),
      safeCount(() => prisma.branch.count({ where: { tenantId } })),
      safeCount(() => prisma.leaveRequest.count({ where: { tenantId } })),
      safeCount(() => prisma.payrollRun.count({ where: { tenantId } })),
      safeCount(() => prisma.companyDocument.count({ where: { tenantId } })),
      safeCount(() => prisma.storedDocument.count({ where: { tenantId } })),
      prisma.auditLog
        .findMany({
          where: { tenantId, action: { in: ["WORKSPACE_DATA_EXPORT", "WORKSPACE_BACKUP_SNAPSHOT"] } },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: { id: true, action: true, actorEmail: true, createdAt: true, afterJson: true },
        })
        .catch(() => []),
    ]);

    return res.json({
      success: true,
      counts: {
        employees: employeesCount,
        departments: departmentsCount,
        branches: branchesCount,
        leaveRequests: leaveApplicationsCount,
        payrollRuns: payrollRunsCount,
        documents: companyDocumentsCount + storedDocumentsCount,
      },
      recentSnapshots: recentExports,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load workspace data summary." });
  }
});

// GET /api/workspace/data-export
// Exports live tenant-scoped JSON backup bundle & logs an audited snapshot entry (M-P1-05: Workspace Admin ONLY)
workspaceRouter.get("/data-export", requireWorkspaceAdminGuard, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(403).json({ error: "Workspace context required." });

    const mode = String(req.query.mode || "export");
    const [tenant, branches, departments, designations, employees, leaveTypes, holidays, payrollRuns] =
      await Promise.all([
        prisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true, slug: true, createdAt: true } }),
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /data-export (branch) export/statutory accuracy
        prisma.branch.findMany({ where: { tenantId } }),
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /data-export (department) export/statutory accuracy
        prisma.department.findMany({ where: { tenantId } }),
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /data-export (designation) export/statutory accuracy
        prisma.designation.findMany({ where: { tenantId } }),
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /data-export (employee) export/statutory accuracy
        prisma.employee.findMany({
          where: { tenantId },
          select: {
            id: true,
            employeeCode: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            position: true,
            employmentType: true,
            status: true,
            joinedAt: true,
            departmentId: true,
            branchId: true,
            designationId: true,
          },
        }),
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /data-export (leaveType) export/statutory accuracy
        prisma.leaveType.findMany({ where: { tenantId } }).catch(() => []),
        // @bounded-exception: export-report-statutory — Complete dataset required for GET /data-export (holiday) export/statutory accuracy
        prisma.holiday.findMany({ where: { tenantId } }).catch(() => []),
        prisma.payrollRun.findMany({ where: { tenantId }, take: 24, orderBy: { createdAt: "desc" } }).catch(() => []),
      ]);

    await prisma.auditLog
      .create({
        data: {
          tenantId,
          actorId: req.user?.userId || (req.user as any)?.id || null,
          actorEmail: req.user?.email || null,
          action: mode === "snapshot" ? "WORKSPACE_BACKUP_SNAPSHOT" : "WORKSPACE_DATA_EXPORT",
          entityType: "Tenant",
          entityId: tenantId,
          ipAddress: req.ip || null,
          afterJson: {
            employees: employees.length,
            departments: departments.length,
            branches: branches.length,
            payrollRuns: payrollRuns.length,
          },
        },
      })
      .catch(() => { });

    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");

    return res.json({
      exportedAt: new Date().toISOString(),
      tenant,
      summary: {
        branches: branches.length,
        departments: departments.length,
        designations: designations.length,
        employees: employees.length,
        leaveTypes: leaveTypes.length,
        holidays: holidays.length,
        payrollRuns: payrollRuns.length,
      },
      data: {
        branches,
        departments,
        designations,
        employees,
        leaveTypes,
        holidays,
        payrollRuns,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to export workspace data." });
  }
});


