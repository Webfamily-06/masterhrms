import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { resolveTenantContext } from "../middleware/tenant-context.middleware";
import { isPermissionExplicitlyDenied } from "../middleware/domain-rbac.middleware";
import { prisma, rawPrisma } from "../prisma";
import {
  CompanyProfileService,
  CompanyProfileSchema,
  GSTRegistrationSchema,
} from "../services/company-profile/company-profile.service";
import {
  validateFinancialYearStartMonth,
  validateIncorporationDate,
} from "../lib/company-fiscal-validation";
import { ZodError } from "zod";

const db = rawPrisma || prisma;

async function readCompanyFiscalMeta(tenantId: string): Promise<{
  incorporationDate: string | null;
  financialYearStartMonth: number;
}> {
  try {
    const row = await db.setting?.findFirst?.({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "tenant_system_settings",
        key: "company",
      },
      select: { valueJson: true },
    });
    const val = (row?.valueJson as Record<string, any>) || {};
    const fy = validateFinancialYearStartMonth(val.financialYearStartMonth);
    const inc = validateIncorporationDate(val.incorporationDate);
    return {
      incorporationDate: inc.valid ? inc.value : null,
      financialYearStartMonth: fy.valid ? fy.value : 4,
    };
  } catch {
    return { incorporationDate: null, financialYearStartMonth: 4 };
  }
}

async function saveCompanyFiscalMeta(
  tenantId: string,
  meta: { incorporationDate: string | null; financialYearStartMonth: number },
  updatedBy?: string | null
): Promise<void> {
  const existing = await db.setting
    ?.findFirst?.({
      where: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "tenant_system_settings",
        key: "company",
      },
    })
    .catch(() => null);
  const merged = {
    ...((existing?.valueJson as Record<string, any>) || {}),
    incorporationDate: meta.incorporationDate,
    financialYearStartMonth: meta.financialYearStartMonth,
  };
  if (existing?.id) {
    await db.setting.update({
      where: { id: existing.id },
      data: { valueJson: merged as any, valueType: "json", updatedBy: updatedBy || null },
    });
  } else {
    await db.setting.create({
      data: {
        scope: "TENANT",
        scopeId: tenantId,
        group: "tenant_system_settings",
        key: "company",
        valueJson: merged as any,
        valueType: "json",
        isSecret: false,
        updatedBy: updatedBy || null,
      },
    });
  }
}

export const companyProfileRouter = Router();

// P1-TENANT-002: Enforce request-scoped TenantContext (preserving Super Admin /tenant/:tenantId platform access)
companyProfileRouter.use(requireAuth, (req: AuthRequest, res, next) => {
  const isPlatformSuper = Boolean(
    req.user?.roles?.includes("super_admin") && !(req.user as any)?.isImpersonating
  );
  if (isPlatformSuper && !req.user?.tenantId && !req.query?.tenantId) {
    return next();
  }
  return resolveTenantContext(req as any, res, next);
});

function resolveTenantId(req: AuthRequest): string {
  const isSuper = req.user?.roles?.includes("super_admin");
  const tenantId = (isSuper && req.query.tenantId)
    ? String(req.query.tenantId)
    : req.user?.tenantId;

  if (!tenantId) {
    const err: any = new Error("Tenant context is required");
    err.status = 400;
    throw err;
  }
  return tenantId;
}

function assertAdminOrHr(req: AuthRequest) {
  const rawRoles = [
    ...(Array.isArray(req.user?.roles) ? req.user.roles : []),
    ...((req.user as any)?.role ? [(req.user as any).role] : []),
  ].map((r) => String(r).toLowerCase().trim());
  const normalizedRoles = rawRoles.map((r) => r.replace(/[-_ ]/g, ""));
  const isSuper = rawRoles.includes("super_admin") && !(req.user as any)?.isImpersonating;

  const deniedPerms = Array.isArray(req.user?.deniedPermissions)
    ? req.user!.deniedPermissions!.map((p) => String(p).toLowerCase().trim()).filter(Boolean)
    : [];

  if (
    !isSuper &&
    deniedPerms.length > 0 &&
    ["tenant.settings.manage", "tenant.company.manage", "company.profile.manage"].some((perm) =>
      isPermissionExplicitlyDenied(perm, deniedPerms)
    )
  ) {
    const err: any = new Error("Forbidden: Explicit deny override blocks managing company profile");
    err.status = 403;
    throw err;
  }

  const wsRole = String(req.user?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
  const isWsAdmin = [
    "admin",
    "administrator",
    "tenantadmin",
    "workspaceadmin",
    "organizationadmin",
    "companyadmin",
    "owner",
  ].includes(wsRole);
  const isWsHr = ["hradmin", "hrmanager", "hradministrator", "hr", "humanresources", "peopleops"].includes(wsRole);
  const isAdmin =
    isWsAdmin ||
    normalizedRoles.some((r) =>
      ["admin", "administrator", "tenantadmin", "workspaceadmin", "organizationadmin", "companyadmin", "owner"].includes(r)
    );
  const isHr =
    isWsHr ||
    normalizedRoles.some((r) => ["hradmin", "hrmanager", "hradministrator", "hr"].includes(r));

  if (!isSuper && !isAdmin && !isHr) {
    const err: any = new Error("Forbidden: Admin or HR permissions required to manage company profile");
    err.status = 403;
    throw err;
  }
}

/**
 * GET /api/v1/company-profile
 * Retrieve company profile and GST registrations for the authenticated tenant.
 */
companyProfileRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const [profile, fiscalMeta] = await Promise.all([
      CompanyProfileService.getProfile(tenantId),
      readCompanyFiscalMeta(tenantId),
    ]);
    const gstRegistrations = profile?.gstRegistrations || [];
    const primaryGst = gstRegistrations.find((g: any) => g.isPrimary && g.status === "ACTIVE") || null;

    return res.json({
      success: true,
      profile: profile
        ? {
            ...profile,
            incorporationDate: fiscalMeta.incorporationDate,
            financialYearStartMonth: fiscalMeta.financialYearStartMonth,
          }
        : {
            incorporationDate: fiscalMeta.incorporationDate,
            financialYearStartMonth: fiscalMeta.financialYearStartMonth,
          },
      gstRegistrations,
      primaryGst,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to retrieve company profile",
    });
  }
});

/**
 * PUT /api/v1/company-profile
 * Upsert company legal identity, registered and billing addresses.
 */
companyProfileRouter.put("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    assertAdminOrHr(req);
    const tenantId = resolveTenantId(req);

    // FIX-081: Validate incorporationDate and financialYearStartMonth strictly before persisting
    const incCheck = validateIncorporationDate(req.body?.incorporationDate);
    if (!incCheck.valid) {
      return res.status(400).json({
        success: false,
        error: incCheck.error,
        code: "INVALID_INCORPORATION_DATE",
      });
    }
    const fyCheck = validateFinancialYearStartMonth(req.body?.financialYearStartMonth);
    if (!fyCheck.valid) {
      return res.status(400).json({
        success: false,
        error: fyCheck.error,
        code: "INVALID_FINANCIAL_YEAR",
      });
    }

    const updated = await CompanyProfileService.upsertProfile(tenantId, req.body, {
      userId: req.user?.userId,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    const hasFiscalInput =
      Object.prototype.hasOwnProperty.call(req.body || {}, "incorporationDate") ||
      Object.prototype.hasOwnProperty.call(req.body || {}, "financialYearStartMonth");
    let fiscalMeta = await readCompanyFiscalMeta(tenantId);
    if (hasFiscalInput) {
      fiscalMeta = {
        incorporationDate: Object.prototype.hasOwnProperty.call(req.body || {}, "incorporationDate")
          ? incCheck.value
          : fiscalMeta.incorporationDate,
        financialYearStartMonth: Object.prototype.hasOwnProperty.call(req.body || {}, "financialYearStartMonth")
          ? fyCheck.value
          : fiscalMeta.financialYearStartMonth,
      };
      await saveCompanyFiscalMeta(tenantId, fiscalMeta, req.user?.userId);
    }

    return res.json({
      success: true,
      message: "Company profile updated successfully",
      profile: {
        ...updated,
        incorporationDate: fiscalMeta.incorporationDate,
        financialYearStartMonth: fiscalMeta.financialYearStartMonth,
      },
    });
  } catch (err: any) {
    if (err instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: "Validation failed",
        details: err.errors.map((e) => ({ field: e.path.join("."), message: e.message })),
      });
    }
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to update company profile",
    });
  }
});

/**
 * GET /api/v1/company-profile/gst
 * Retrieve GST registrations for tenant.
 */
companyProfileRouter.get("/gst", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const profile = await CompanyProfileService.getProfile(tenantId);
    const gstRegistrations = profile?.gstRegistrations || [];
    const primaryGst = gstRegistrations.find((g: any) => g.isPrimary && g.status === "ACTIVE") || null;

    return res.json({
      success: true,
      gstRegistrations,
      primaryGst,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to retrieve GST registrations",
    });
  }
});

/**
 * PUT /api/v1/company-profile/gst
 * Upsert Primary GST registration for the tenant.
 */
companyProfileRouter.put("/gst", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    assertAdminOrHr(req);
    const tenantId = resolveTenantId(req);

    const upserted = await CompanyProfileService.upsertGstRegistration(tenantId, req.body, {
      userId: req.user?.userId,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    return res.json({
      success: true,
      message: "GST registration saved successfully",
      gstRegistration: upserted,
    });
  } catch (err: any) {
    if (err instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: "Validation failed",
        details: err.errors.map((e) => ({ field: e.path.join("."), message: e.message })),
      });
    }
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to save GST registration",
    });
  }
});

/**
 * GET /api/v1/company-profile/tenant/:tenantId
 * Explicit Super Admin endpoint to inspect any tenant's authoritative CompanyProfile and GST.
 */
companyProfileRouter.get("/tenant/:tenantId", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const isSuper = req.user?.roles?.includes("super_admin");
    if (!isSuper) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Super Admin access required",
      });
    }

    const { tenantId } = req.params;
    if (!tenantId) {
      return res.status(400).json({ success: false, error: "Valid tenantId parameter is required" });
    }

    const db = rawPrisma || prisma;
    const tenant = await db.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      return res.status(404).json({ success: false, error: `Tenant not found: ${tenantId}` });
    }

    const [profile, fiscalMeta] = await Promise.all([
      CompanyProfileService.getProfile(tenantId),
      readCompanyFiscalMeta(tenantId),
    ]);
    const gstRegistrations = profile?.gstRegistrations || [];
    const primaryGst = gstRegistrations.find((g: any) => g.isPrimary && g.status === "ACTIVE") || null;

    return res.json({
      success: true,
      profile: profile
        ? {
            ...profile,
            incorporationDate: fiscalMeta.incorporationDate,
            financialYearStartMonth: fiscalMeta.financialYearStartMonth,
          }
        : {
            incorporationDate: fiscalMeta.incorporationDate,
            financialYearStartMonth: fiscalMeta.financialYearStartMonth,
          },
      gstRegistrations,
      primaryGst,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to retrieve tenant company profile",
    });
  }
});

/**
 * GET /api/v1/company-profile/tenant/:tenantId/gst
 * Explicit Super Admin endpoint to inspect any tenant's GST registrations.
 */
companyProfileRouter.get("/tenant/:tenantId/gst", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const isSuper = req.user?.roles?.includes("super_admin");
    if (!isSuper) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Super Admin access required",
      });
    }

    const { tenantId } = req.params;
    if (!tenantId) {
      return res.status(400).json({ success: false, error: "Valid tenantId parameter is required" });
    }

    const db = rawPrisma || prisma;
    const tenant = await db.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) {
      return res.status(404).json({ success: false, error: `Tenant not found: ${tenantId}` });
    }

    const profile = await CompanyProfileService.getProfile(tenantId);
    const gstRegistrations = profile?.gstRegistrations || [];
    const primaryGst = gstRegistrations.find((g: any) => g.isPrimary && g.status === "ACTIVE") || null;

    return res.json({
      success: true,
      gstRegistrations,
      primaryGst,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to retrieve tenant GST registrations",
    });
  }
});

/**
 * GET /api/v1/company-profile/identity
 * Resolves canonical tenant legal identity for document and PDF generation.
 */
companyProfileRouter.get("/identity", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const identity = await CompanyProfileService.resolveTenantCompanyIdentity(tenantId);

    return res.json({
      success: true,
      identity,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to resolve company identity",
    });
  }
});

/**
 * GET /api/v1/company-profile/tenant/:tenantId/identity
 * Explicit Super Admin endpoint to inspect any tenant's canonical company identity.
 */
companyProfileRouter.get("/tenant/:tenantId/identity", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const isSuper = req.user?.roles?.includes("super_admin");
    if (!isSuper) {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Super Admin access required",
      });
    }

    const { tenantId } = req.params;
    if (!tenantId) {
      return res.status(400).json({ success: false, error: "Valid tenantId parameter is required" });
    }

    const identity = await CompanyProfileService.resolveTenantCompanyIdentity(tenantId);

    return res.json({
      success: true,
      identity,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({
      success: false,
      error: err.message || "Failed to resolve tenant company identity",
    });
  }
});

