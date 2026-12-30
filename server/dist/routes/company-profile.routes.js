"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.companyProfileRouter = void 0;
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const prisma_1 = require("../prisma");
const company_profile_service_1 = require("../services/company-profile/company-profile.service");
const company_fiscal_validation_1 = require("../lib/company-fiscal-validation");
const zod_1 = require("zod");
const db = prisma_1.rawPrisma || prisma_1.prisma;
async function readCompanyFiscalMeta(tenantId) {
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
        const val = row?.valueJson || {};
        const fy = (0, company_fiscal_validation_1.validateFinancialYearStartMonth)(val.financialYearStartMonth);
        const inc = (0, company_fiscal_validation_1.validateIncorporationDate)(val.incorporationDate);
        return {
            incorporationDate: inc.valid ? inc.value : null,
            financialYearStartMonth: fy.valid ? fy.value : 4,
        };
    }
    catch {
        return { incorporationDate: null, financialYearStartMonth: 4 };
    }
}
async function saveCompanyFiscalMeta(tenantId, meta, updatedBy) {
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
        ...(existing?.valueJson || {}),
        incorporationDate: meta.incorporationDate,
        financialYearStartMonth: meta.financialYearStartMonth,
    };
    if (existing?.id) {
        await db.setting.update({
            where: { id: existing.id },
            data: { valueJson: merged, valueType: "json", updatedBy: updatedBy || null },
        });
    }
    else {
        await db.setting.create({
            data: {
                scope: "TENANT",
                scopeId: tenantId,
                group: "tenant_system_settings",
                key: "company",
                valueJson: merged,
                valueType: "json",
                isSecret: false,
                updatedBy: updatedBy || null,
            },
        });
    }
}
exports.companyProfileRouter = (0, express_1.Router)();
function resolveTenantId(req) {
    const isSuper = req.user?.roles?.includes("super_admin");
    const tenantId = (isSuper && req.query.tenantId)
        ? String(req.query.tenantId)
        : req.user?.tenantId;
    if (!tenantId) {
        const err = new Error("Tenant context is required");
        err.status = 400;
        throw err;
    }
    return tenantId;
}
function assertAdminOrHr(req) {
    const isSuper = req.user?.roles?.includes("super_admin");
    const wsRole = String(req.user?.workspaceRole || "").toLowerCase().replace(/[-_ ]/g, "");
    const isWsAdmin = ["admin", "tenantadmin", "workspaceadmin", "organizationadmin", "owner"].includes(wsRole);
    const isAdmin = isWsAdmin ||
        req.user?.roles?.includes("admin") ||
        req.user?.roles?.includes("tenant_admin") ||
        req.user?.roles?.includes("workspace_admin");
    const isHr = req.user?.roles?.includes("hr_admin");
    if (!isSuper && !isAdmin && !isHr) {
        const err = new Error("Forbidden: Admin or HR permissions required to manage company profile");
        err.status = 403;
        throw err;
    }
}
/**
 * GET /api/v1/company-profile
 * Retrieve company profile and GST registrations for the authenticated tenant.
 */
exports.companyProfileRouter.get("/", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        const [profile, fiscalMeta] = await Promise.all([
            company_profile_service_1.CompanyProfileService.getProfile(tenantId),
            readCompanyFiscalMeta(tenantId),
        ]);
        const gstRegistrations = profile?.gstRegistrations || [];
        const primaryGst = gstRegistrations.find((g) => g.isPrimary && g.status === "ACTIVE") || null;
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
    }
    catch (err) {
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
exports.companyProfileRouter.put("/", auth_1.requireAuth, async (req, res) => {
    try {
        assertAdminOrHr(req);
        const tenantId = resolveTenantId(req);
        // FIX-081: Validate incorporationDate and financialYearStartMonth strictly before persisting
        const incCheck = (0, company_fiscal_validation_1.validateIncorporationDate)(req.body?.incorporationDate);
        if (!incCheck.valid) {
            return res.status(400).json({
                success: false,
                error: incCheck.error,
                code: "INVALID_INCORPORATION_DATE",
            });
        }
        const fyCheck = (0, company_fiscal_validation_1.validateFinancialYearStartMonth)(req.body?.financialYearStartMonth);
        if (!fyCheck.valid) {
            return res.status(400).json({
                success: false,
                error: fyCheck.error,
                code: "INVALID_FINANCIAL_YEAR",
            });
        }
        const updated = await company_profile_service_1.CompanyProfileService.upsertProfile(tenantId, req.body, {
            userId: req.user?.userId,
            ipAddress: req.ip,
            userAgent: req.get("user-agent"),
        });
        const hasFiscalInput = Object.prototype.hasOwnProperty.call(req.body || {}, "incorporationDate") ||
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
    }
    catch (err) {
        if (err instanceof zod_1.ZodError) {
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
exports.companyProfileRouter.get("/gst", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        const profile = await company_profile_service_1.CompanyProfileService.getProfile(tenantId);
        const gstRegistrations = profile?.gstRegistrations || [];
        const primaryGst = gstRegistrations.find((g) => g.isPrimary && g.status === "ACTIVE") || null;
        return res.json({
            success: true,
            gstRegistrations,
            primaryGst,
        });
    }
    catch (err) {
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
exports.companyProfileRouter.put("/gst", auth_1.requireAuth, async (req, res) => {
    try {
        assertAdminOrHr(req);
        const tenantId = resolveTenantId(req);
        const upserted = await company_profile_service_1.CompanyProfileService.upsertGstRegistration(tenantId, req.body, {
            userId: req.user?.userId,
            ipAddress: req.ip,
            userAgent: req.get("user-agent"),
        });
        return res.json({
            success: true,
            message: "GST registration saved successfully",
            gstRegistration: upserted,
        });
    }
    catch (err) {
        if (err instanceof zod_1.ZodError) {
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
exports.companyProfileRouter.get("/tenant/:tenantId", auth_1.requireAuth, async (req, res) => {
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
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenant = await db.tenant.findUnique({ where: { id: tenantId } });
        if (!tenant) {
            return res.status(404).json({ success: false, error: `Tenant not found: ${tenantId}` });
        }
        const profile = await company_profile_service_1.CompanyProfileService.getProfile(tenantId);
        const gstRegistrations = profile?.gstRegistrations || [];
        const primaryGst = gstRegistrations.find((g) => g.isPrimary && g.status === "ACTIVE") || null;
        return res.json({
            success: true,
            profile,
            gstRegistrations,
            primaryGst,
        });
    }
    catch (err) {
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
exports.companyProfileRouter.get("/tenant/:tenantId/gst", auth_1.requireAuth, async (req, res) => {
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
        const db = prisma_1.rawPrisma || prisma_1.prisma;
        const tenant = await db.tenant.findUnique({ where: { id: tenantId } });
        if (!tenant) {
            return res.status(404).json({ success: false, error: `Tenant not found: ${tenantId}` });
        }
        const profile = await company_profile_service_1.CompanyProfileService.getProfile(tenantId);
        const gstRegistrations = profile?.gstRegistrations || [];
        const primaryGst = gstRegistrations.find((g) => g.isPrimary && g.status === "ACTIVE") || null;
        return res.json({
            success: true,
            gstRegistrations,
            primaryGst,
        });
    }
    catch (err) {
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
exports.companyProfileRouter.get("/identity", auth_1.requireAuth, async (req, res) => {
    try {
        const tenantId = resolveTenantId(req);
        const identity = await company_profile_service_1.CompanyProfileService.resolveTenantCompanyIdentity(tenantId);
        return res.json({
            success: true,
            identity,
        });
    }
    catch (err) {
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
exports.companyProfileRouter.get("/tenant/:tenantId/identity", auth_1.requireAuth, async (req, res) => {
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
        const identity = await company_profile_service_1.CompanyProfileService.resolveTenantCompanyIdentity(tenantId);
        return res.json({
            success: true,
            identity,
        });
    }
    catch (err) {
        return res.status(err.status || 500).json({
            success: false,
            error: err.message || "Failed to resolve tenant company identity",
        });
    }
});
