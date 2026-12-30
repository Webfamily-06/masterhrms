"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.commonFlowsSuperBugReportsRouter = exports.commonFlowsSuperRouter = exports.commonFlowsAuthRouter = exports.commonFlowsPublicRouter = void 0;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const multer_1 = __importDefault(require("multer"));
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const super_audit_1 = require("../lib/super-audit");
const maintenance_1 = require("../middleware/maintenance");
const media_service_1 = require("../services/media/media.service");
const version_policy_service_1 = require("../services/common-flows/version-policy.service");
const bug_report_service_1 = require("../services/common-flows/bug-report.service");
exports.commonFlowsPublicRouter = (0, express_1.Router)();
exports.commonFlowsAuthRouter = (0, express_1.Router)();
exports.commonFlowsSuperRouter = (0, express_1.Router)();
exports.commonFlowsSuperBugReportsRouter = (0, express_1.Router)();
exports.commonFlowsAuthRouter.use(auth_1.requireAuth);
exports.commonFlowsSuperRouter.use(auth_1.requireAuth, auth_1.requireSuperAdmin, (0, super_audit_1.superAuditMiddleware)("common-flows-version-policy"));
exports.commonFlowsSuperBugReportsRouter.use(auth_1.requireAuth, auth_1.requireSuperAdmin, (0, super_audit_1.superAuditMiddleware)("super-bug-reports"));
const screenshotUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
});
function parsePlatformParam(raw) {
    const s = String(raw || "web").toLowerCase();
    if (s === "android" || s === "ios" || s === "web")
        return s;
    return "web";
}
// ── 1. PUBLIC VERSION POLICY CHECK ──────────────────────────────────────────
// GET /api/v1/public/version-policy?platform=android|ios|web&currentVersion=2.0.6
exports.commonFlowsPublicRouter.get("/version-policy", async (req, res) => {
    try {
        const platform = parsePlatformParam(req.query.platform || req.headers["x-client-platform"]);
        const currentVersion = typeof req.query.currentVersion === "string"
            ? req.query.currentVersion
            : typeof req.headers["x-app-version"] === "string"
                ? req.headers["x-app-version"]
                : null;
        const policy = await version_policy_service_1.VersionPolicyService.getPolicyForPlatform(platform);
        const evaluation = version_policy_service_1.VersionPolicyService.evaluateVersion(policy, currentVersion);
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        return res.json({
            success: true,
            data: evaluation,
        });
    }
    catch (err) {
        console.error("[CommonFlows] version-policy error:", err);
        return res.status(500).json({ success: false, error: "Failed to evaluate version policy" });
    }
});
// ── 2. SUPER ADMIN VERSION POLICY MANAGEMENT ────────────────────────────────
// GET /api/v1/super/version-policy
exports.commonFlowsSuperRouter.get("/", async (_req, res) => {
    try {
        const policies = await version_policy_service_1.VersionPolicyService.getAllPolicies();
        return res.json({ success: true, data: { policies } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to load version policies" });
    }
});
// PUT /api/v1/super/version-policy
exports.commonFlowsSuperRouter.put("/", async (req, res) => {
    try {
        const parsed = version_policy_service_1.versionPolicySchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                error: parsed.error.issues[0]?.message || "Invalid version policy payload",
            });
        }
        const saved = await version_policy_service_1.VersionPolicyService.savePolicyForPlatform(parsed.data);
        return res.json({ success: true, data: { policy: saved } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to update version policy" });
    }
});
// ── 3. UNIFIED CROSS-PLATFORM BOOTSTRAP ─────────────────────────────────────
// GET /api/v1/common/bootstrap?platform=android|ios|web&currentVersion=2.0.6
exports.commonFlowsAuthRouter.get("/bootstrap", async (req, res) => {
    try {
        const userId = req.user.userId;
        const tenantId = req.user.tenantId || null;
        const platform = parsePlatformParam(req.query.platform || req.headers["x-client-platform"]);
        const currentVersion = typeof req.query.currentVersion === "string"
            ? req.query.currentVersion
            : typeof req.headers["x-app-version"] === "string"
                ? req.headers["x-app-version"]
                : null;
        const [userRow, tenantRow, subscriptionRow, tenantModules, tenantAddons, maintConfig, versionPolicy,] = await Promise.all([
            prisma_1.rawPrisma.user.findUnique({
                where: { id: userId },
                select: {
                    id: true,
                    email: true,
                    profile: { select: { fullName: true, avatarUrl: true, tenantId: true } },
                    roles: { select: { role: true, tenantId: true } },
                    workspaceRoleAssignments: tenantId
                        ? {
                            where: { tenantId },
                            include: {
                                role: {
                                    include: { permissions: { include: { permission: { select: { code: true } } } } },
                                },
                            },
                        }
                        : false,
                },
            }),
            tenantId
                ? prisma_1.rawPrisma.tenant.findUnique({
                    where: { id: tenantId },
                    select: { id: true, name: true, slug: true, timezone: true, currency: true, logoUrl: true },
                })
                : Promise.resolve(null),
            tenantId
                ? prisma_1.rawPrisma.tenantSubscription.findUnique({
                    where: { tenantId },
                    include: { plan: { select: { id: true, name: true } } },
                })
                : Promise.resolve(null),
            tenantId
                // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantModule set required for GET /bootstrap integrity
                ? prisma_1.rawPrisma.tenantModule.findMany({
                    where: { tenantId },
                    select: { moduleKey: true, isEnabled: true, superAdminOverride: true },
                })
                : Promise.resolve([]),
            tenantId
                // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /bootstrap integrity
                ? prisma_1.rawPrisma.tenantAddon.findMany({
                    where: { tenantId, status: { in: ["active", "ACTIVE", "trialing"] } },
                    select: { addonSlug: true, status: true },
                })
                : Promise.resolve([]),
            (0, maintenance_1.getPlatformMaintenanceConfig)(),
            version_policy_service_1.VersionPolicyService.getPolicyForPlatform(platform),
        ]);
        if (!userRow) {
            return res.status(401).json({ success: false, code: "ACCOUNT_NOT_FOUND", error: "User account not found." });
        }
        const roles = userRow.roles
            .filter((r) => !tenantId || !r.tenantId || r.tenantId === tenantId)
            .map((r) => String(r.role));
        const isSuperAdmin = userRow.roles.some((r) => String(r.role) === "super_admin");
        // Super Admin mobile access guard
        if (isSuperAdmin && (platform === "android" || platform === "ios")) {
            return res.status(403).json({
                success: false,
                code: "SUPER_ADMIN_MOBILE_ACCESS_DENIED",
                error: "Super Admin accounts are restricted to the MasterHRMS Web Console.",
            });
        }
        // Tenant validation for non-super-admin users
        if (!isSuperAdmin && (!tenantId || !tenantRow)) {
            return res.status(403).json({
                success: false,
                code: "TENANT_CONTEXT_INVALID",
                error: "Your workspace tenant context is invalid or no longer active.",
            });
        }
        const wsAssignments = Array.isArray(userRow.workspaceRoleAssignments)
            ? userRow.workspaceRoleAssignments
            : [];
        const workspaceRoleName = wsAssignments[0]?.role?.name || null;
        const permissionCodes = Array.from(new Set(wsAssignments.flatMap((a) => (a.role?.permissions || []).map((rp) => rp.permission?.code).filter(Boolean))));
        const coreModules = tenantModules.filter((m) => m.isEnabled).map((m) => m.moduleKey);
        const activeAddons = tenantAddons.map((a) => a.addonSlug);
        const featureFlags = {};
        for (const m of tenantModules) {
            featureFlags[m.moduleKey] = m.isEnabled && m.superAdminOverride !== "disabled";
        }
        for (const a of activeAddons) {
            featureFlags[`addon:${a}`] = true;
        }
        // Compute server-authoritative subscription lifecycle state (never local device clock!)
        const nowMs = Date.now();
        let subLifecycle = "active";
        let daysUntilExpiry = null;
        if (subscriptionRow) {
            const rawStatus = String(subscriptionRow.status || "active").toLowerCase();
            const endDate = subscriptionRow.currentPeriodEnd || subscriptionRow.trialEndsAt || null;
            if (endDate) {
                daysUntilExpiry = Math.ceil((new Date(endDate).getTime() - nowMs) / (86400 * 1000));
            }
            if (rawStatus === "suspended" || rawStatus === "cancelled") {
                subLifecycle = "suspended";
            }
            else if (rawStatus === "expired") {
                subLifecycle = "expired";
            }
            else if (rawStatus === "past_due" || rawStatus === "grace" || rawStatus === "grace_period") {
                subLifecycle = "grace_period";
            }
            else if (rawStatus === "payment_failed") {
                subLifecycle = "payment_failed";
            }
            else if (rawStatus === "payment_pending") {
                subLifecycle = "payment_pending";
            }
            else if (rawStatus === "trialing" || rawStatus === "trial") {
                subLifecycle = daysUntilExpiry !== null && daysUntilExpiry <= 0 ? "trial_expired" : daysUntilExpiry !== null && daysUntilExpiry <= 7 ? "trial_expiring" : "trial_active";
            }
            else if (daysUntilExpiry !== null && daysUntilExpiry <= 1) {
                subLifecycle = "renewal_1d";
            }
            else if (daysUntilExpiry !== null && daysUntilExpiry <= 3) {
                subLifecycle = "renewal_3d";
            }
            else if (daysUntilExpiry !== null && daysUntilExpiry <= 7) {
                subLifecycle = "renewal_7d";
            }
            else {
                subLifecycle = "active";
            }
        }
        const maintEval = (0, maintenance_1.evaluateMaintenanceStatus)(maintConfig);
        const versionEval = version_policy_service_1.VersionPolicyService.evaluateVersion(versionPolicy, currentVersion);
        return res.json({
            success: true,
            data: {
                serverTimeUtc: new Date().toISOString(),
                version: versionEval,
                maintenance: {
                    active: maintEval.isActive,
                    scheduled: maintEval.isScheduled,
                    status: maintEval.status,
                    message: maintConfig.maintenanceNoticeMessage || null,
                    startTime: maintConfig.maintenanceStartTime || null,
                    endTime: maintConfig.maintenanceEndTime || null,
                    supportEmail: maintConfig.supportEmail || "support@masterhrms.com",
                },
                tenant: tenantRow
                    ? {
                        id: tenantRow.id,
                        name: tenantRow.name,
                        slug: tenantRow.slug,
                        timezone: tenantRow.timezone,
                        currency: tenantRow.currency,
                        logoUrl: tenantRow.logoUrl,
                        status: "active",
                    }
                    : null,
                subscription: subscriptionRow
                    ? {
                        status: subscriptionRow.status,
                        lifecycle: subLifecycle,
                        planId: subscriptionRow.planId,
                        planName: subscriptionRow.plan?.name || "Workspace Plan",
                        currentPeriodEnd: subscriptionRow.currentPeriodEnd,
                        trialEndsAt: subscriptionRow.trialEndsAt,
                        daysUntilExpiry,
                    }
                    : {
                        status: "active",
                        lifecycle: "active",
                        planId: null,
                        planName: "Standard",
                        currentPeriodEnd: null,
                        trialEndsAt: null,
                        daysUntilExpiry: null,
                    },
                user: {
                    id: userRow.id,
                    email: userRow.email,
                    fullName: userRow.profile?.fullName || userRow.email.split("@")[0],
                    avatarUrl: userRow.profile?.avatarUrl || null,
                },
                roles,
                workspaceRole: workspaceRoleName,
                permissions: permissionCodes,
                coreModules,
                activeAddons,
                featureFlags,
            },
        });
    }
    catch (err) {
        console.error("[CommonFlows] Bootstrap error:", err);
        return res.status(500).json({
            success: false,
            code: "CONFIGURATION_FAILURE",
            error: "Unable to initialize workspace configuration.",
        });
    }
});
// ── 4. BUG REPORT ENDPOINTS ─────────────────────────────────────────────────
// POST /api/v1/common/bug-reports/upload-screenshot
exports.commonFlowsAuthRouter.post("/bug-reports/upload-screenshot", screenshotUpload.single("screenshot"), async (req, res) => {
    try {
        const file = req.file;
        if (!file || !file.buffer || file.buffer.length === 0) {
            return res.status(400).json({ success: false, error: "Screenshot file is required." });
        }
        const check = media_service_1.MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
        if (!check.isValid) {
            return res.status(400).json({
                success: false,
                error: check.error || "Only PNG, JPG, JPEG, or WebP screenshots up to 5 MB are supported.",
            });
        }
        const ext = check.extension || "png";
        const fileName = `bug-${Date.now()}-${crypto_1.default.randomBytes(6).toString("hex")}.${ext}`;
        const tenantScope = req.user?.tenantId ? String(req.user.tenantId).replace(/[^a-zA-Z0-9_-]/g, "") : "platform";
        const relPath = `private/bug-reports/${tenantScope}/${fileName}`;
        const absPath = path_1.default.join((0, media_service_1.getUploadsRoot)(), "private", "bug-reports", tenantScope, fileName);
        try {
            fs_1.default.mkdirSync(path_1.default.dirname(absPath), { recursive: true });
            fs_1.default.writeFileSync(absPath, file.buffer);
        }
        catch {
            // serverless fallback
        }
        await media_service_1.MediaService.persistRelativeMediaBlob(relPath, file.buffer, check.mimeType || file.mimetype);
        return res.status(201).json({
            success: true,
            data: { screenshotUrl: `/uploads/${relPath}` },
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Screenshot upload failed" });
    }
});
// POST /api/v1/common/bug-reports
exports.commonFlowsAuthRouter.post("/bug-reports", async (req, res) => {
    try {
        const parsed = bug_report_service_1.bugReportPayloadSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                error: parsed.error.issues[0]?.message || "Invalid bug report payload",
            });
        }
        const report = await bug_report_service_1.BugReportService.submitBugReport(parsed.data, {
            userId: req.user.userId,
            email: req.user.email || null,
            tenantId: req.user.tenantId || null,
        });
        return res.status(201).json({
            success: true,
            message: "Bug report submitted successfully.",
            data: {
                id: report.id,
                referenceId: report.referenceId,
                status: report.status,
                createdAt: report.createdAt,
            },
        });
    }
    catch (err) {
        console.error("[CommonFlows] Bug report error:", err);
        return res.status(500).json({ success: false, error: err?.message || "Failed to submit bug report" });
    }
});
// GET /api/v1/common/bug-reports
exports.commonFlowsAuthRouter.get("/bug-reports", async (req, res) => {
    try {
        const roles = Array.isArray(req.user?.roles) ? req.user.roles.map(String) : [];
        const isSuperAdmin = roles.includes("super_admin");
        const reports = await bug_report_service_1.BugReportService.listBugReports({
            userId: req.user.userId,
            tenantId: req.user.tenantId || null,
            isSuperAdmin,
        });
        return res.json({ success: true, data: { reports } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: "Failed to load bug reports" });
    }
});
// ── 5. SUPER ADMIN BUG REPORT MANAGEMENT ────────────────────────────────────
// GET /api/v1/super/bug-reports
exports.commonFlowsSuperBugReportsRouter.get("/", async (_req, res) => {
    try {
        const [reports, tenants] = await Promise.all([
            bug_report_service_1.BugReportService.listBugReports({ userId: "super", isSuperAdmin: true }),
            // @bounded-exception: internal-get-helper — Helper-scoped tenant query in GET / without direct request pagination scope
            prisma_1.rawPrisma.tenant.findMany({ select: { id: true, name: true, slug: true } }),
        ]);
        const tenantMap = new Map(tenants.map((t) => [t.id, t.name]));
        const enriched = reports.map((r) => ({
            ...r,
            tenantName: r.tenantId ? tenantMap.get(r.tenantId) || r.tenantId : "Platform",
        }));
        return res.json({ success: true, data: { reports: enriched } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to load platform bug reports" });
    }
});
// PATCH /api/v1/super/bug-reports/:id
exports.commonFlowsSuperBugReportsRouter.patch("/:id", async (req, res) => {
    try {
        const status = String(req.body?.status || "").toLowerCase();
        if (!["open", "triaged", "resolved", "closed"].includes(status)) {
            return res.status(400).json({ success: false, error: "Invalid status. Use open, triaged, resolved, or closed." });
        }
        const updated = await bug_report_service_1.BugReportService.updateBugReportStatus(req.params.id, {
            status: status,
            resolutionNotes: typeof req.body?.resolutionNotes === "string" ? req.body.resolutionNotes : undefined,
        }, req.user?.email || null);
        if (!updated)
            return res.status(404).json({ success: false, error: "Bug report not found" });
        return res.json({ success: true, data: { report: updated } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to update bug report" });
    }
});
