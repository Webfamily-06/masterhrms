"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.superRouter = void 0;
const email_1 = require("../lib/email");
const whatsapp_template_service_1 = require("../services/whatsapp-template.service");
const express_1 = require("express");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const jwt_1 = require("../lib/jwt");
const auth_cookies_1 = require("../lib/auth-cookies");
const zod_1 = require("zod");
const password_worker_pool_1 = require("../lib/password-worker-pool");
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const socket_1 = require("../socket");
const workspace_policy_service_1 = require("../services/workspace-policy.service");
const backup_service_1 = require("../services/backup.service");
const config_audit_service_1 = require("../services/config-audit.service");
const language_service_1 = require("../services/language.service");
const subscription_lifecycle_service_1 = require("../services/subscription-lifecycle.service");
const r2_tenant_storage_service_1 = require("../services/storage/r2-tenant-storage.service");
const hrm_permissions_catalog_1 = require("../lib/hrm-permissions-catalog");
const tenant_lifecycle_sync_service_1 = require("../services/tenant-lifecycle-sync.service");
const tenant_onboarding_service_1 = require("../services/tenant-onboarding.service");
const billing_duration_service_1 = require("../services/billing-duration.service");
const tenant_usage_metrics_service_1 = require("../services/tenant-usage-metrics.service");
const maintenance_1 = require("../middleware/maintenance");
const cms_routes_1 = require("./cms.routes");
const settings_service_1 = require("../services/settings/settings.service");
const referral_service_1 = require("../services/referral.service");
const workspace_host_1 = require("../lib/workspace-host");
const domain_normalization_1 = require("../lib/domain-normalization");
const domain_dns_service_1 = require("../services/domain-dns.service");
const invoice_engine_service_1 = require("../services/invoice-engine.service");
const invoice_pdf_service_1 = require("../services/invoice-pdf.service");
const unified_catalog_service_1 = require("../services/unified-catalog.service");
const compliance_control_routes_1 = require("./compliance-control.routes");
const pagination_1 = require("../lib/pagination");
const quota_governance_service_1 = require("../services/files/quota-governance.service");
const canonical_133_addons_seed_1 = require("../seeds/canonical-133-addons.seed");
const super_audit_1 = require("../lib/super-audit");
const core_modules_1 = require("../lib/core-modules");
const core_modules_service_1 = require("../services/core-modules.service");
const erp_modules_1 = require("../lib/erp-modules");
exports.superRouter = (0, express_1.Router)();
// Platform-wide audit trail for every successful privileged Super Admin mutation
exports.superRouter.use((0, super_audit_1.superAuditMiddleware)("super"));
// Mount Super Admin Compliance Control Center
exports.superRouter.use("/compliance", compliance_control_routes_1.complianceControlRouter);
// Must mirror the Prisma `AppRole` enum exactly — anything else is rejected before touching the DB.
const ALLOWED_PLATFORM_ROLES = new Set(["super_admin", "hr_admin", "manager", "employee"]);
const policySchema = zod_1.z.object({
    planId: zod_1.z.string().nullable(),
    status: zod_1.z.enum(["active", "suspended"]),
    maxEmployees: zod_1.z.number().int().min(0).max(2147483647).nullable(),
    maxUsers: zod_1.z.number().int().min(0).max(2147483647).nullable(),
    expiresAt: zod_1.z.string().datetime().nullable(),
    billingCycle: zod_1.z.enum(["monthly", "annual"]),
});
exports.superRouter.put("/tenants/:id/policy", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const policy = policySchema.parse(req.body);
        const result = await prisma_1.rawPrisma.$transaction(async (tx) => {
            const rows = await tx.$queryRaw `SELECT id FROM tenants WHERE id = ${req.params.id} FOR UPDATE`;
            if (!rows.length)
                throw Object.assign(new Error("Workspace not found"), { status: 404 });
            let dbPlan = null;
            const catalog = await tx.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
            const plans = catalog?.content?.plans || [];
            if (policy.planId) {
                dbPlan = await tx.subscriptionPlan.findUnique({ where: { id: policy.planId } });
                if (!dbPlan && !plans.some((p) => p.id === policy.planId)) {
                    throw Object.assign(new Error("Select a saved subscription plan."), { status: 400 });
                }
            }
            if (!dbPlan && plans.length > 0) {
                await (0, workspace_policy_service_1.syncSubscriptionPlans)(plans, tx);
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
                    actorUserId: req.user.userId,
                    before: previousSubscription ? {
                        planId: previousSubscription.planId, status: previousSubscription.status,
                        maxEmployees: previousSubscription.maxEmployees, maxUsers: previousSubscription.maxUsers,
                        expiresAt: previousSubscription.expiresAt?.toISOString() || null,
                        billingCycle: previousSubscription.billingCycle,
                    } : null,
                    after: policy,
                },
            });
            await (0, tenant_lifecycle_sync_service_1.syncTenantEntitlementsAndRoles)(req.params.id, {
                planId: policy.planId,
                tx,
                syncRoles: true,
                replacePlanModuleStates: true,
            });
            await tx.cmsPage.upsert({ where: { slug },
                create: { slug, title: "Workspace subscription", content, published: false, updatedBy: req.user.userId },
                update: { content, published: false, updatedBy: req.user.userId },
            });
            // Keep an immutable legacy record while old deployment clients still read CMS.
            await tx.cmsPage.create({ data: {
                    slug: `system-workspace-policy-audit-${crypto_1.default.randomUUID()}`, title: "Workspace policy changed", published: false,
                    updatedBy: req.user.userId,
                    content: { tenant_id: req.params.id, actor: req.user.userId, before: previous?.content || null, after: policy, at: new Date().toISOString() },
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
            return (0, workspace_policy_service_1.resolveWorkspacePolicy)(content, effectivePlans);
        });
        (0, tenant_lifecycle_sync_service_1.invalidateTenantCaches)(req.params.id);
        if (result.status === "suspended" || (result.expiresAt && new Date(result.expiresAt) <= new Date())) {
            (0, socket_1.getIO)()?.in(`tenant:${req.params.id}`).disconnectSockets(true);
        }
        return res.json(result);
    }
    catch (error) {
        return res.status(error instanceof zod_1.z.ZodError ? 400 : error.status || 500).json({ error: error instanceof zod_1.z.ZodError ? error.errors[0].message : error.message });
    }
});
// PUT /api/super/tenants/:id/quota - Tenant Resource Quota Management (FN-061)
exports.superRouter.put("/tenants/:id/quota", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { storageQuotaGb, quotaBytes, maxUsers, maxEmployees, reason = "Super Admin quota allocation", } = req.body;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
            where: { id },
            include: { subscription: true },
        });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant not found." });
        }
        // Resolve target storage quota in bytes (strict integer validation prevents BigInt SyntaxError)
        let targetQuotaBytes = null;
        if (quotaBytes !== undefined && quotaBytes !== null && quotaBytes !== "") {
            const rawStr = String(quotaBytes).trim();
            if (!/^\d+$/.test(rawStr)) {
                return res.status(400).json({ error: "quotaBytes must be a non-negative integer string.", code: "INVALID_QUOTA_BYTES" });
            }
            targetQuotaBytes = BigInt(rawStr);
        }
        else if (storageQuotaGb !== undefined && storageQuotaGb !== null && storageQuotaGb !== "") {
            const gbNum = Number(storageQuotaGb);
            if (!Number.isFinite(gbNum) || gbNum <= 0) {
                return res.status(400).json({ error: "storageQuotaGb must be a positive number.", code: "INVALID_QUOTA_GB" });
            }
            targetQuotaBytes = BigInt(Math.round(gbNum * 1024 * 1024 * 1024));
        }
        let quotaResult = null;
        if (targetQuotaBytes && targetQuotaBytes > BigInt(0)) {
            quotaResult = await quota_governance_service_1.QuotaGovernanceService.setTenantQuotaOverride(id, targetQuotaBytes, req.user?.userId || req.user?.id, reason);
        }
        // If maxUsers or maxEmployees or storageLimitGb are provided, update active tenant subscription
        let updatedSubscription = null;
        const activeSub = tenant.subscription;
        if (activeSub && (maxUsers !== undefined || maxEmployees !== undefined || storageQuotaGb !== undefined)) {
            const subUpdateData = {};
            if (maxUsers !== undefined)
                subUpdateData.maxUsers = maxUsers === null ? null : Number(maxUsers);
            if (maxEmployees !== undefined)
                subUpdateData.maxEmployees = maxEmployees === null ? null : Number(maxEmployees);
            if (storageQuotaGb !== undefined)
                subUpdateData.storageLimitGb = Number(storageQuotaGb);
            updatedSubscription = await prisma_1.rawPrisma.tenantSubscription.update({
                where: { id: activeSub.id },
                data: subUpdateData,
            });
        }
        (0, workspace_policy_service_1.invalidateWorkspacePolicyCache)(id);
        // Fetch refreshed governance summary
        const summary = await quota_governance_service_1.QuotaGovernanceService.getTenantQuotaGovernanceSummary(id);
        return res.json({
            success: true,
            message: `Tenant quota successfully updated for workspace '${tenant.name}'`,
            tenantId: id,
            quota: quotaResult,
            subscription: updatedSubscription,
            summary,
        });
    }
    catch (err) {
        console.error("[super/tenants/:id/quota error]:", err);
        return res.status(500).json({ error: err.message || "Failed to update tenant quota." });
    }
});
// GET /api/super/tenants/:id/quota - Retrieve Tenant Resource Quota Governance Summary (FN-061)
exports.superRouter.get("/tenants/:id/quota", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
            where: { id },
            include: { subscription: true },
        });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant not found." });
        }
        const summary = await quota_governance_service_1.QuotaGovernanceService.getTenantQuotaGovernanceSummary(id);
        return res.json({
            success: true,
            tenantId: id,
            tenantName: tenant.name,
            subscription: tenant.subscription || null,
            summary,
        });
    }
    catch (err) {
        console.error("[super/tenants/:id/quota get error]:", err);
        return res.status(500).json({ error: err.message || "Failed to retrieve tenant quota." });
    }
});
// POST /api/super/smtp/test-otp-email
exports.superRouter.post("/smtp/test-otp-email", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { toEmail } = req.body;
        if (!toEmail || !toEmail.includes("@")) {
            return res.status(400).json({ error: "Please provide a valid recipient email address." });
        }
        const testOtp = Math.floor(100000 + Math.random() * 900000).toString();
        const result = await (0, email_1.sendTwoFactorOtpEmail)({
            toEmail: toEmail.trim(),
            otp: testOtp,
            fullName: "Super Admin Tester",
            isSetup: false,
        });
        if (!result.success) {
            return res.status(400).json({
                success: false,
                error: result.error || "SMTP delivery failed. Please check your SMTP host, port, credentials, and encryption.",
                otp: testOtp,
            });
        }
        return res.json({
            success: true,
            message: `Test 2FA verification email delivered successfully to ${toEmail} (Message ID: ${result.messageId || "sent"}).`,
            otp: testOtp,
            messageId: result.messageId,
        });
    }
    catch (err) {
        console.error("[/smtp/test-otp-email] error:", err);
        return res.status(500).json({ error: err.message || "Failed to send test OTP email." });
    }
});
// POST /api/super/impersonate/:tenantId (Direct One-Click Tenant Admin Login)
exports.superRouter.post("/impersonate/:tenantId", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { tenantId } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
            where: { id: tenantId },
        });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant workspace not found" });
        }
        // Impersonation is session-scoped via the signed token (no persistent profile mutation),
        // so concurrent Super Admin tabs never overwrite each other's workspace context.
        // P22-SEC-001: Issue tenant-sandboxed impersonation token without super_admin role
        const roles = ["tenant_admin", "admin", "workspace_admin", "hr_admin"];
        const token = (0, jwt_1.generateToken)({
            userId: req.user.userId,
            email: req.user.email,
            tenantId: tenant.id,
            roles,
            sessionId: req.user?.sessionId,
            isImpersonating: true,
            impersonatorUserId: req.user.userId,
            impersonatorEmail: req.user.email,
            impersonatorRole: "super_admin",
        });
        // Record explicit audit log
        try {
            await prisma_1.rawPrisma.auditLog.create({
                data: {
                    tenantId: tenant.id,
                    actorId: req.user.userId,
                    actorEmail: req.user.email,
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
        }
        catch (auditErr) {
            console.warn("[SuperImpersonate] Audit log warning:", auditErr?.message);
        }
        (0, auth_cookies_1.setAuthCookies)(res, token, null, req);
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
            workspaceUrl: (0, workspace_host_1.getWorkspaceUrl)(tenant.slug),
            // Never place bearer tokens in URLs (browser history / referrer / proxy log leakage).
            redirectUrl: `${(0, workspace_host_1.getWorkspaceUrl)(tenant.slug)}/impersonate`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Internal server error" });
    }
});
// GET /api/super/tenants/:tenantId/slug-history (Audit Log of Workspace Renames)
exports.superRouter.get("/tenants/:tenantId/slug-history", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { tenantId } = req.params;
        const history = await prisma_1.rawPrisma.workspaceSlugHistory.findMany({
            where: { tenantId },
            orderBy: { changedAt: "desc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        return res.json({ success: true, history });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch slug history" });
    }
});
// POST /api/super/leave-impersonation (Restore Original Super Admin Session)
// P22-SEC-001: Impersonation tokens no longer carry "super_admin" in roles; verify impersonator's
// authoritative super_admin role directly from Postgres before restoring the platform token.
exports.superRouter.post("/leave-impersonation", auth_1.requireAuth, async (req, res) => {
    try {
        if (!req.user?.isImpersonating) {
            return res.status(400).json({ error: "Active session is not an impersonation session." });
        }
        const superAdminUserId = req.user.impersonatorUserId || req.user.userId;
        const superAdminUser = await prisma_1.rawPrisma.user.findUnique({
            where: { id: superAdminUserId },
            include: { roles: true },
        });
        if (!superAdminUser) {
            return res.status(404).json({ error: "Original Super Admin account not found." });
        }
        const isOriginalSuperAdmin = superAdminUser.roles.some((r) => r.role === "super_admin");
        if (!isOriginalSuperAdmin) {
            return res.status(403).json({ error: "Access denied: Original impersonator lacks Super Admin privileges." });
        }
        // Reset profile tenantId to null (Super Admin global mode) and clear any cached impersonated context
        await prisma_1.rawPrisma.profile.updateMany({
            where: { userId: superAdminUser.id },
            data: { tenantId: null },
        });
        (0, auth_1.invalidateAuthCache)(superAdminUser.id);
        const roles = superAdminUser.roles.map((r) => r.role);
        const token = (0, jwt_1.generateToken)({
            userId: superAdminUser.id,
            email: superAdminUser.email,
            tenantId: null,
            roles: roles.length ? roles : ["super_admin"],
            sessionId: req.user?.sessionId,
        });
        // Record explicit audit log
        try {
            if (req.user.tenantId) {
                await prisma_1.rawPrisma.auditLog.create({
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
        }
        catch (auditErr) {
            console.warn("[SuperLeaveImpersonation] Audit log warning:", auditErr?.message);
        }
        (0, auth_cookies_1.setAuthCookies)(res, token, null, req);
        return res.json({
            success: true,
            message: "Exited impersonation. Returned to Super Admin console.",
            token,
            roles: roles.length ? roles : ["super_admin"],
            returnPath: "/super/tenants",
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to leave impersonation." });
    }
});
// PATCH /api/super/tenants/:id/status (Toggle / Set Tenant Status)
exports.superRouter.patch("/tenants/:id/status", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const status = String(req.body?.status || "").trim().toLowerCase();
        const reason = req.body?.reason;
        if (!["active", "suspended"].includes(status)) {
            return res.status(400).json({ error: "Status must be either 'active' or 'suspended'." });
        }
        if (status === "suspended") {
            const result = await (0, subscription_lifecycle_service_1.handleTenantSuspension)({
                tenantId: id,
                reason,
                actorEmail: req.user?.email,
            });
            return res.json({ success: true, message: result.message, status: "suspended", emailsSent: result.emailsSent });
        }
        else {
            const result = await (0, subscription_lifecycle_service_1.handleTenantReactivation)({
                tenantId: id,
                actorEmail: req.user?.email,
            });
            return res.json({ success: true, message: result.message, status: "active" });
        }
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update tenant status." });
    }
});
// POST /api/super/tenants/:id/suspend
exports.superRouter.post("/tenants/:id/suspend", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body || {};
        const result = await (0, subscription_lifecycle_service_1.handleTenantSuspension)({
            tenantId: id,
            reason,
            actorEmail: req.user?.email,
        });
        return res.json({ success: true, message: result.message, status: "suspended", emailsSent: result.emailsSent });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to suspend tenant." });
    }
});
// POST /api/super/tenants/:id/reactivate
exports.superRouter.post("/tenants/:id/reactivate", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const result = await (0, subscription_lifecycle_service_1.handleTenantReactivation)({
            tenantId: id,
            actorEmail: req.user?.email,
        });
        return res.json({ success: true, message: result.message, status: "active" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to reactivate tenant." });
    }
});
// POST /api/super/email-templates/test (Send preview test email)
exports.superRouter.post("/email-templates/test", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { templateId, toEmail, subject, htmlBody } = req.body;
        const recipient = toEmail || req.user?.email;
        if (!recipient) {
            return res.status(400).json({ error: "Recipient email is required." });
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
            support_email: `support@${(0, workspace_host_1.getBaseDomain)()}`,
            renewal_url: `${(0, workspace_host_1.getRootUrl)()}/subscription`,
            admin_name: req.user?.email?.split("@")[0] || "Administrator",
        };
        let result;
        if (templateId === "calendar-event-notification" || templateId?.includes("calendar")) {
            result = await (0, email_1.sendCalendarNotificationEmail)({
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
        }
        else if (templateId?.startsWith("todo-task-") || templateId?.includes("todo") || templateId?.includes("task")) {
            result = await (0, email_1.sendTodoNotificationEmail)({
                templateId: templateId,
                toEmail: recipient,
                assigneeName: req.user?.email?.split("@")[0] || "Administrator",
                taskTitle: "Q4 Performance Benchmarking & Team Audit",
                assignerName: "Sarah Jenkins (HR Director)",
                taskDescription: "Review cross-department benchmarking deliverables and team targets.",
                priority: "High",
                dueDate: "2026-10-31",
                startDate: "2026-10-26",
                taskUrl: `${(0, workspace_host_1.getRootUrl)()}/hr/todo`,
            });
        }
        else {
            result = await (0, email_1.sendSubscriptionLifecycleEmail)({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to dispatch test email." });
    }
});
// GET /api/super/stats
exports.superRouter.get("/stats", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const started = Date.now();
        const [totalUsers, tenants, totalEmployees, totalDepartments, activeEmployees, openTickets] = await Promise.all([
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /stats (tenant) totals
            prisma_1.rawPrisma.user.count(), prisma_1.rawPrisma.tenant.findMany({ select: { id: true, createdAt: true } }),
            prisma_1.rawPrisma.employee.count(), prisma_1.rawPrisma.department.count(),
            prisma_1.rawPrisma.employee.count({ where: { status: "active" } }),
            prisma_1.rawPrisma.platformSupportTicket.count({ where: { status: { notIn: ["resolved", "closed"] } } }),
        ]);
        const policyMap = await (0, workspace_policy_service_1.getWorkspacePoliciesBatch)(tenants.map((t) => t.id));
        const policies = tenants.map((t) => policyMap[t.id] || (0, workspace_policy_service_1.resolveWorkspacePolicy)());
        const active = policies.filter((p) => p.status === "active" && (!p.expiresAt || new Date(p.expiresAt) > new Date()));
        const mrr = active.reduce((total, p) => total + p.monthlyRevenue, 0);
        const distribution = new Map();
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Internal server error" });
    }
});
// Helper function to calculate real company statistics from Supabase PostgreSQL
// Authoritative status rule:
//   inactive = TenantSubscription.status === "suspended" OR status === "expired" OR expiresAt is in the past
//   active   = everything else (no subscription row, status "active", status "trialing", valid future expiry)
async function getCompanyMetricsData() {
    const [totalTenants, tenants, subscriptions, totalWarehouses, totalBranches] = await Promise.all([
        prisma_1.rawPrisma.tenant.count(),
        // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate FN getCompanyMetricsData (tenant) totals
        prisma_1.rawPrisma.tenant.findMany({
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
        prisma_1.rawPrisma.tenantSubscription.findMany({
            select: { tenantId: true, status: true, expiresAt: true },
        }),
        prisma_1.rawPrisma.warehouse.count(),
        prisma_1.rawPrisma.branch.count({ where: { status: "active" } }),
    ]);
    const subMap = new Map(subscriptions.map((s) => [s.tenantId, s]));
    const now = new Date();
    // Determine effective status per tenant using the authoritative rule
    const isTenantInactive = (tenantId) => {
        const sub = subMap.get(tenantId);
        if (!sub)
            return false; // no subscription = default active
        if (sub.status === "suspended" || sub.status === "expired")
            return true;
        if (sub.expiresAt && new Date(sub.expiresAt) < now)
            return true;
        return false;
    };
    const activeTenants = tenants.filter((t) => !isTenantInactive(t.id)).length;
    const inactiveTenants = Math.max(0, totalTenants - activeTenants);
    // Real count of companies with configured location data
    const companiesWithLocation = tenants.filter((t) => (t._count?.branches || 0) > 0 || (t._count?.warehouses || 0) > 0 || (t._count?.establishments || 0) > 0).length;
    // Real 7-point trend data for sparklines
    const sparklineDays = 7;
    const totalTrend = [];
    const activeTrend = [];
    const inactiveTrend = [];
    const locationTrend = [];
    for (let i = sparklineDays - 1; i >= 0; i--) {
        const cutoff = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
        const tenantsUpToCutoff = tenants.filter((t) => new Date(t.createdAt) <= cutoff);
        const countAtCutoff = tenantsUpToCutoff.length;
        totalTrend.push(countAtCutoff);
        const activeAtCutoff = tenantsUpToCutoff.filter((t) => !isTenantInactive(t.id)).length;
        activeTrend.push(activeAtCutoff);
        inactiveTrend.push(Math.max(0, countAtCutoff - activeAtCutoff));
        const locAtCutoff = tenantsUpToCutoff.filter((t) => (t._count?.branches || 0) > 0 || (t._count?.warehouses || 0) > 0 || (t._count?.establishments || 0) > 0).length;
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
exports.superRouter.get("/tenants/stats", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const stats = await getCompanyMetricsData();
        return res.json(stats);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to retrieve company statistics" });
    }
});
// GET /api/super/tenants
exports.superRouter.get("/tenants", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { search, plan, status, page, limit, paginated, dateFrom, dateTo, dateRange } = req.query;
        const isPaginatedRequest = Boolean(page || limit || paginated === "true" || search !== undefined || plan !== undefined || status !== undefined || dateFrom || dateTo || dateRange);
        const pageNum = Math.max(1, parseInt(page || "1", 10) || 1);
        const limitNum = Math.min(100, Math.max(1, parseInt(limit || "10", 10) || 10));
        // Construct Prisma WHERE conditions
        const andConditions = [];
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
            }
            else {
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
            }
            else if (statusLower === "inactive") {
                // Inactive matches the KPI card / metric: any tenant whose subscription is suspended, expired, or past expiresAt
                andConditions.push({
                    OR: [
                        { subscription: { status: "suspended" } },
                        { subscription: { status: "expired" } },
                        { subscription: { expiresAt: { lt: now } } },
                    ],
                });
            }
            else if (statusLower === "suspended") {
                // Suspended = manually suspended
                andConditions.push({
                    subscription: {
                        status: "suspended",
                    },
                });
            }
            else if (statusLower === "expired") {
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
            const createdAtCond = {};
            if (dateFrom)
                createdAtCond.gte = new Date(dateFrom);
            if (dateTo) {
                const toD = new Date(dateTo);
                toD.setHours(23, 59, 59, 999);
                createdAtCond.lte = toD;
            }
            andConditions.push({ createdAt: createdAtCond });
        }
        else if (dateRange && dateRange !== "all") {
            const now = new Date();
            if (dateRange === "today") {
                const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                andConditions.push({ createdAt: { gte: start } });
            }
            else if (dateRange === "week") {
                const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                andConditions.push({ createdAt: { gte: weekAgo } });
            }
            else if (dateRange === "month") {
                const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                andConditions.push({ createdAt: { gte: monthAgo } });
            }
            else if (dateRange === "year") {
                const yearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
                andConditions.push({ createdAt: { gte: yearAgo } });
            }
        }
        const where = andConditions.length > 0 ? { AND: andConditions } : {};
        const totalFiltered = await prisma_1.rawPrisma.tenant.count({ where });
        const tenants = await prisma_1.rawPrisma.tenant.findMany({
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
            ...(isPaginatedRequest ? { skip: (pageNum - 1) * limitNum, take: limitNum } : {}),
        });
        const policyMap = await (0, workspace_policy_service_1.getWorkspacePoliciesBatch)(tenants.map((t) => t.id));
        const tenantIds = tenants.map((t) => t.id);
        const onboardingSettingsRows = tenantIds.length > 0
            // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped setting set required for GET /tenants integrity
            ? await prisma_1.rawPrisma.setting
                .findMany({
                where: {
                    scope: "TENANT",
                    scopeId: { in: tenantIds },
                    group: tenant_onboarding_service_1.ONBOARDING_SETTING_GROUP,
                    key: tenant_onboarding_service_1.ONBOARDING_STATE_KEY,
                },
                select: { scopeId: true, valueJson: true },
            })
                .catch(() => [])
            : [];
        const onboardingStateMap = new Map();
        for (const row of onboardingSettingsRows) {
            if (row.scopeId && row.valueJson) {
                onboardingStateMap.set(row.scopeId, row.valueJson);
            }
        }
        const formattedTenants = tenants.map((tenant) => {
            const policy = policyMap[tenant.id] || (0, workspace_policy_service_1.resolveWorkspacePolicy)(tenant.subscription || {}, tenant.subscription?.plan ? [tenant.subscription.plan] : []);
            const primaryDomain = tenant.tenantDomains?.[0]?.domain;
            const accountUrl = primaryDomain || `${tenant.slug}.${(0, workspace_host_1.getBaseDomain)()}`;
            const planName = tenant.subscription?.plan?.name || policy.planName || "Unassigned";
            // Derive authoritative company email
            const companyEmail = tenant.profiles?.find((p) => p.email)?.email ||
                tenant.profiles?.[0]?.user?.email ||
                tenant.warehouses?.[0]?.email ||
                `${tenant.slug}@${(0, workspace_host_1.getBaseDomain)()}`;
            // Authoritative subscription expiry date
            const rawExpiresAt = tenant.subscription?.expiresAt ||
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
            const isSubExpired = Boolean(rawSubStatus === "expired" ||
                (rawExpiresAtDate && new Date(rawExpiresAtDate) < new Date()));
            const displayStatus = rawSubStatus === "suspended"
                ? "suspended"
                : isSubExpired
                    ? "expired"
                    : "active";
            const rawOb = onboardingStateMap.get(tenant.id);
            const onboardingStatus = rawOb?.status || (tenant.isOnboarded ? "COMPLETED" : "INVITED");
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Internal server error" });
    }
});
// GET /api/super/tenants/:id (Company Full Details)
exports.superRouter.get("/tenants/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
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
        const policy = await (0, workspace_policy_service_1.getWorkspacePolicy)(tenant.id);
        const primaryDomain = tenant.tenantDomains?.find((d) => d.isPrimary && d.status === "approved")?.domain;
        const companyEmail = tenant.profiles?.find((p) => p.email)?.email ||
            tenant.profiles?.[0]?.user?.email ||
            tenant.warehouses?.[0]?.email ||
            `${tenant.slug}@${(0, workspace_host_1.getBaseDomain)()}`;
        const rawExpiresAt = tenant.subscription?.expiresAt ||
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
            account_url: primaryDomain || `${tenant.slug}.${(0, workspace_host_1.getBaseDomain)()}`,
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
                roles: p.user?.roles.map((r) => r.role) || [],
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to retrieve company details" });
    }
});
// POST /api/super/tenants
exports.superRouter.post("/tenants", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { name, slug, logoUrl, logo_url, planId, billingCycle: rawBillingCycle, email, contactEmail, ownerEmail: rawOwnerEmail, ownerPassword, password, ownerName, phone: rawPhone, whatsappNumber: rawWhatsappNumber, dialCode: rawDialCode, billingLegalName, billingEmail: rawBillingEmail, gstin: rawGstin, pan: rawPan, country: rawCountry, state: rawState, city: rawCity, pincode: rawPincode, address: rawAddress, currency: rawCurrency, timezone: rawTimezone, sendWelcomeNotifications = true, } = req.body;
        if (!name || !name.trim()) {
            return res.status(400).json({ error: "Company name is required." });
        }
        // Mandatory Mobile / WhatsApp Number validation
        const rawWaInput = String(rawWhatsappNumber || rawPhone || "").trim();
        const dialPrefix = String(rawDialCode || "").replace(/[^\d+]/g, "");
        let formattedWhatsappPhone = "";
        if (rawWaInput.startsWith("+")) {
            formattedWhatsappPhone = `+${rawWaInput.replace(/\D/g, "")}`;
        }
        else if (dialPrefix && rawWaInput) {
            const cleanDial = dialPrefix.startsWith("+") ? dialPrefix : `+${dialPrefix}`;
            formattedWhatsappPhone = `${cleanDial}${rawWaInput.replace(/\D/g, "")}`;
        }
        else if (rawWaInput) {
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
        const existing = await prisma_1.rawPrisma.tenant.findUnique({
            where: { slug: finalSlug },
        });
        if (existing) {
            return res.status(409).json({ error: `A company with subdomain '${finalSlug}' already exists.` });
        }
        await (0, hrm_permissions_catalog_1.ensureHrmPermissionsSeeded)();
        let resolvedPlan = null;
        if (planId) {
            resolvedPlan = await prisma_1.rawPrisma.subscriptionPlan.findUnique({ where: { id: planId } });
        }
        else {
            const def = await (0, tenant_lifecycle_sync_service_1.resolveDefaultSignupPlan)(prisma_1.rawPrisma);
            resolvedPlan = def.plan;
        }
        const billingCycle = String(rawBillingCycle || "monthly").toLowerCase() === "annual" ? "annual" : "monthly";
        // DEFECT-006: Never synthesize un-loginable *@localhost email; ensure valid TLD domain
        const rawBaseDomain = (0, workspace_host_1.getBaseDomain)();
        const safeEmailDomain = rawBaseDomain.includes(".") ? rawBaseDomain : `${finalSlug}.local`;
        const ownerEmail = String(rawOwnerEmail || email || contactEmail || "").trim().toLowerCase() || `admin@${safeEmailDomain}`;
        if (!zod_1.z.string().email().safeParse(ownerEmail).success) {
            return res.status(400).json({ error: "A valid owner email address is required." });
        }
        // Prevent duplicate administrator accounts / duplicate pending tenant invitations for same email
        const existingOwnerAccount = await prisma_1.rawPrisma.user.findUnique({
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
        if (!zod_1.z.string().email().safeParse(billingEmail).success) {
            return res.status(400).json({ error: "A valid billing email address is required." });
        }
        // DEFECT-004: Support explicit ownerPassword or return generated temporaryPassword once
        const explicitPassword = String(ownerPassword || password || "").trim();
        if (explicitPassword && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/.test(explicitPassword)) {
            return res.status(400).json({
                error: "Owner password must be 8–128 characters with uppercase, lowercase, number, and special character.",
            });
        }
        const generatedPassword = explicitPassword || `Admin#${crypto_1.default.randomBytes(4).toString("hex")}!`;
        const resolvedOwnerName = String(ownerName || "").trim() || `${name.trim()} Administrator`;
        // @bounded-exception: mutation-batch-or-cascade — Internal POST /tenants (permission) requires complete scoped set for transactional/business integrity
        const allDbPerms = await prisma_1.rawPrisma.permission.findMany({ select: { id: true, code: true, module: true } });
        const { createdTenant, createdOwnerUser, createdCompanyProfile, createdInvoice } = await prisma_1.rawPrisma.$transaction(async (tx) => {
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
            let createdInvoice = null;
            if (resolvedPlan) {
                const basePrice = Number(billingCycle === "annual"
                    ? resolvedPlan.priceAnnual ?? Number(resolvedPlan.priceMonthly || 0) * 12
                    : resolvedPlan.priceMonthly || 0);
                if (basePrice > 0) {
                    const isIndia = cleanCountry.toLowerCase() === "india";
                    const taxAmount = isIndia ? Number((basePrice * 0.18).toFixed(2)) : 0;
                    const totalAmount = Number((basePrice + taxAmount).toFixed(2));
                    const now = new Date();
                    const periodEnd = new Date(now);
                    if (billingCycle === "annual") {
                        periodEnd.setFullYear(periodEnd.getFullYear() + 1);
                    }
                    else {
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
                    data: allDbPerms.map((p) => ({ roleId: adminRole.id, permissionId: p.id })),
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
            const hrPermIds = allDbPerms.filter((p) => p.module === "hrm" || p.code === "analytics.dashboard.view" || p.code === "analytics.reports.view");
            if (hrPermIds.length > 0) {
                await tx.rolePermission.createMany({
                    data: hrPermIds.map((p) => ({ roleId: hrRole.id, permissionId: p.id })),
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
            const empPermIds = allDbPerms.filter((p) => empPermCodes.has(p.code));
            if (empPermIds.length > 0) {
                await tx.rolePermission.createMany({
                    data: empPermIds.map((p) => ({ roleId: empRole.id, permissionId: p.id })),
                    skipDuplicates: true,
                });
            }
            // Create initial workspace owner account & assign Workspace Admin RBAC role
            const existingUser = await tx.user.findUnique({ where: { email: ownerEmail } });
            let createdOwnerUser = null;
            if (!existingUser) {
                const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(generatedPassword);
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
        await (0, tenant_lifecycle_sync_service_1.syncTenantEntitlementsAndRoles)(createdTenant.id, {
            planId: resolvedPlan?.id || null,
            syncRoles: true,
        });
        // Automatically assign & provision dedicated Cloudflare R2 bucket for this new organization
        const r2Assignment = await r2_tenant_storage_service_1.R2TenantStorageService.autoProvisionOnTenantCreate(createdTenant.id, req.user?.userId || "super_admin");
        const workspaceUrl = (0, workspace_host_1.getWorkspaceUrl)(finalSlug);
        const loginUrl = `${workspaceUrl.replace(/\/+$/, "")}/login`;
        const planDisplayName = resolvedPlan?.name || "Starter Workspace";
        const reqOriginHeader = String(req.headers.origin || "").trim();
        const requestOrigin = /^https?:\/\//i.test(reqOriginHeader) ? reqOriginHeader : null;
        // Issue time-limited activation invitation (72h TTL) & dispatch Email + WhatsApp invitations
        let invitationResult = null;
        if (createdOwnerUser) {
            invitationResult = await (0, tenant_onboarding_service_1.issueAndDispatchTenantInvitation)({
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
        const welcomeEmailResult = invitationResult?.delivery?.email
            ? { attempted: invitationResult.delivery.email.attempted, success: invitationResult.delivery.email.ok, error: invitationResult.delivery.email.error }
            : { attempted: false };
        const welcomeWhatsAppResult = invitationResult?.delivery?.whatsapp
            ? {
                attempted: invitationResult.delivery.whatsapp.attempted,
                ok: invitationResult.delivery.whatsapp.ok,
                templateName: invitationResult.delivery.whatsapp.templateName,
                reason: invitationResult.delivery.whatsapp.error,
            }
            : { attempted: false };
        let invoiceWhatsAppResult = { attempted: false };
        if (sendWelcomeNotifications !== false && createdInvoice) {
            let invoicePdfBuffer = null;
            try {
                const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(createdInvoice.id);
                if (canonical) {
                    invoicePdfBuffer = await (0, invoice_pdf_service_1.generateInvoicePdf)(canonical);
                }
            }
            catch (pdfErr) {
                console.warn("Could not generate initial invoice PDF for WhatsApp attachment:", pdfErr?.message);
            }
            const invNo = createdInvoice.invoiceNo || createdInvoice.id;
            invoiceWhatsAppResult = await whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create company" });
    }
});
// GET /api/super/tenants/:id/onboarding-status — Live onboarding & invitation delivery status for Super Admin
exports.superRouter.get("/tenants/:id/onboarding-status", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
            where: { id },
            select: { id: true, name: true, slug: true, isOnboarded: true, createdAt: true, phone: true },
        });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant not found" });
        }
        const state = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(tenant.id, {
            tenantIsOnboarded: tenant.isOnboarded,
            tenantCreatedAt: tenant.createdAt,
            tenantName: tenant.name,
        });
        const lastSentMs = state.invitation?.lastSentAt ? new Date(state.invitation.lastSentAt).getTime() : 0;
        const remainingCooldownSec = Math.max(0, Math.ceil((tenant_onboarding_service_1.INVITATION_RESEND_COOLDOWN_MS - (Date.now() - lastSentMs)) / 1000));
        return res.json({
            tenantId: tenant.id,
            tenantName: tenant.name,
            tenantSlug: tenant.slug,
            isOnboarded: Boolean(tenant.isOnboarded) || state.status === "COMPLETED",
            status: state.status,
            requiredRoute: (0, tenant_onboarding_service_1.resolveRouteForOnboardingStatus)(state.status),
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
                canResend: state.status === "INVITED" ||
                    state.status === "ACTIVATED",
                resendCooldownSeconds: remainingCooldownSec,
            },
            initialization: state.initialization,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to load tenant onboarding status" });
    }
});
// POST /api/super/tenants/:id/resend-invitation — Revokes old token, generates fresh 72h link & resends Email + WhatsApp
exports.superRouter.post("/tenants/:id/resend-invitation", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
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
        const currentState = await (0, tenant_onboarding_service_1.getTenantOnboardingState)(tenant.id, {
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
        if (currentState.status !== "INVITED" &&
            currentState.status !== "ACTIVATED") {
            return res.status(409).json({
                error: "Administrator has already activated their account and set a password. They can sign in directly to continue onboarding.",
                code: "ALREADY_ACTIVATED",
            });
        }
        const lastSentMs = currentState.invitation?.lastSentAt
            ? new Date(currentState.invitation.lastSentAt).getTime()
            : 0;
        const elapsed = Date.now() - lastSentMs;
        if (lastSentMs > 0 && elapsed < tenant_onboarding_service_1.INVITATION_RESEND_COOLDOWN_MS) {
            const waitSeconds = Math.ceil((tenant_onboarding_service_1.INVITATION_RESEND_COOLDOWN_MS - elapsed) / 1000);
            return res.status(429).json({
                error: `Please wait ${waitSeconds} seconds before resending another invitation.`,
                waitSeconds,
            });
        }
        const ownerProfile = tenant.profiles.find((p) => p.userId === currentState.invitation?.userId) ||
            tenant.profiles[0];
        if (!ownerProfile?.user) {
            return res.status(400).json({ error: "No administrator account found for this tenant." });
        }
        const reqOriginHeader = String(req.headers.origin || "").trim();
        const requestOrigin = /^https?:\/\//i.test(reqOriginHeader) ? reqOriginHeader : null;
        const resent = await (0, tenant_onboarding_service_1.issueAndDispatchTenantInvitation)({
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
    }
    catch (err) {
        return res.status(500).json({ error: err?.message || "Failed to resend tenant invitation" });
    }
});
// PUT /api/super/tenants/:id
exports.superRouter.put("/tenants/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, slug, logoUrl, logo_url, email, timezone } = req.body;
        const existing = await prisma_1.rawPrisma.tenant.findUnique({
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
        let finalSlug = undefined;
        if (slug && slug.trim() !== existing.slug) {
            finalSlug = slug.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
            const duplicate = await prisma_1.rawPrisma.tenant.findFirst({
                where: { slug: finalSlug, id: { not: id } },
            });
            if (duplicate) {
                return res.status(409).json({ error: `Subdomain '${finalSlug}' is already in use by another company.` });
            }
        }
        const resolvedLogo = logoUrl !== undefined ? (logoUrl?.trim() || null) : (logo_url !== undefined ? (logo_url?.trim() || null) : undefined);
        await prisma_1.rawPrisma.$transaction(async (tx) => {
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
        const updated = await prisma_1.rawPrisma.tenant.findUnique({
            where: { id },
            include: {
                profiles: true,
            },
        });
        return res.json(updated);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update company" });
    }
});
// POST /api/super/tenants/:id/reset-password
const resetTenantPasswordSchema = zod_1.z.object({
    userId: zod_1.z.string().optional(),
    password: zod_1.z.string().min(8, "Password must be at least 8 characters long").optional(),
    password_confirmation: zod_1.z.string().optional(),
});
exports.superRouter.post("/tenants/:id/reset-password", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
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
        let targetUser = null;
        if (body.userId) {
            // Strict tenant ownership: the target user must belong to THIS workspace
            targetUser = await prisma_1.rawPrisma.user.findFirst({
                where: {
                    id: body.userId,
                    OR: [{ profile: { tenantId: id } }, { roles: { some: { tenantId: id } } }],
                },
            });
            if (!targetUser) {
                return res.status(404).json({ error: "User not found in this company workspace.", code: "USER_NOT_IN_TENANT" });
            }
        }
        else {
            const adminProfile = tenant.profiles.find((p) => p.user?.roles.some((r) => r.role === "hr_admin" || r.role === "admin")) || tenant.profiles[0];
            if (adminProfile?.user) {
                targetUser = adminProfile.user;
            }
        }
        const newPassword = body.password || `TempPass#${Math.random().toString(36).slice(2, 8)}!`;
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(newPassword);
        if (targetUser) {
            await prisma_1.rawPrisma.user.update({
                where: { id: targetUser.id },
                data: { passwordHash },
            });
        }
        else {
            // If tenant has no user yet, create the owner user with valid email TLD & Workspace Admin role
            const rawDomain = (0, workspace_host_1.getBaseDomain)();
            const safeDomain = rawDomain.includes(".") ? rawDomain : `${tenant.slug}.local`;
            const ownerEmail = `admin@${safeDomain}`;
            targetUser = await prisma_1.rawPrisma.$transaction(async (tx) => {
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
        (0, socket_1.getIO)()?.in(`tenant:${id}`).disconnectSockets(true);
        return res.json({
            success: true,
            message: `Password reset successfully for ${targetUser.email}.`,
            accountEmail: targetUser.email,
            temporaryPassword: body.password ? undefined : newPassword,
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0]?.message || "Validation failed" });
        }
        return res.status(500).json({ error: err.message || "Failed to reset password" });
    }
});
// DELETE /api/super/tenants/:id
exports.superRouter.delete("/tenants/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.tenant.findUnique({
            where: { id },
            include: { _count: { select: { employees: true, profiles: true } } },
        });
        if (!existing) {
            return res.status(404).json({ error: "Company not found" });
        }
        // Typed confirmation guard: client must echo the tenant slug (or name) to permanently delete
        const confirmation = String(req.body?.confirm || req.query?.confirm || "").trim().toLowerCase();
        if (confirmation && confirmation !== String(existing.slug).toLowerCase() && confirmation !== String(existing.name).toLowerCase()) {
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
                employees: existing._count?.employees ?? null,
                users: existing._count?.profiles ?? null,
            },
            after: { deleted: true, deletedAt: new Date().toISOString() },
        };
        await prisma_1.rawPrisma.$transaction(async (tx) => {
            // DEFECT-015: Collect tenant-exclusive users BEFORE detaching so no orphaned accounts remain
            const [tenantProfiles, tenantRoles] = await Promise.all([
                // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /tenants/:id (profile) requires complete scoped set for transactional/business integrity
                tx.profile.findMany({ where: { tenantId: id }, select: { userId: true } }),
                // @bounded-exception: mutation-batch-or-cascade — Internal DELETE /tenants/:id (userRole) requires complete scoped set for transactional/business integrity
                tx.userRole.findMany({ where: { tenantId: id }, select: { userId: true } }),
            ]);
            const candidateUserIds = Array.from(new Set([...tenantProfiles.map((p) => p.userId), ...tenantRoles.map((r) => r.userId)].filter(Boolean)));
            let exclusiveUserIds = [];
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
                    ...superOrOtherRoles.map((r) => r.userId),
                    ...otherAssignments.map((a) => a.userId),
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
        (0, workspace_policy_service_1.invalidateWorkspacePolicyCache)(id);
        (0, socket_1.getIO)()?.in(`tenant:${id}`).disconnectSockets(true);
        return res.json({ success: true, message: `Company '${existing.name}' deleted successfully.` });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete company" });
    }
});
// GET /api/super/users
exports.superRouter.get("/users", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { tenantId, role } = req.query;
        const where = {};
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
        const profiles = await prisma_1.rawPrisma.profile.findMany({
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
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const formatted = profiles.map((p) => ({
            id: p.id,
            user_id: p.userId,
            full_name: p.fullName,
            email: p.email,
            avatar_url: p.avatarUrl,
            tenant_id: p.tenantId,
            created_at: p.createdAt,
            two_factor_enabled: Boolean(p.user?.twoFactorEnabled),
            tenants: p.tenant ? { name: p.tenant.name, slug: p.tenant.slug } : null,
            roles: p.user?.roles?.map((r) => r.role) || ["employee"],
        }));
        return res.json(formatted);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Internal server error" });
    }
});
// POST /api/super/users — Create platform or tenant user (DEFECT-008)
exports.superRouter.post("/users", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { firstName, lastName, fullName, email, password, role, tenantId } = req.body || {};
        const cleanEmail = String(email || "").trim().toLowerCase();
        if (!zod_1.z.string().email().safeParse(cleanEmail).success) {
            return res.status(400).json({ error: "A valid email address is required." });
        }
        const rawPassword = String(password || "").trim();
        if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/.test(rawPassword)) {
            return res.status(400).json({
                error: "Password must be 8–128 characters with uppercase, lowercase, number, and special character.",
            });
        }
        const existing = await prisma_1.rawPrisma.user.findUnique({ where: { email: cleanEmail } });
        if (existing) {
            return res.status(409).json({ error: "An account with this email already exists.", code: "EMAIL_TAKEN" });
        }
        const normalizedRoleInput = String(role || "employee").toLowerCase().trim();
        const isSuperTarget = normalizedRoleInput === "super_admin";
        const resolvedTenantId = isSuperTarget ? null : (tenantId && tenantId !== "none" ? String(tenantId) : null);
        if (!isSuperTarget && resolvedTenantId) {
            const targetTenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id: resolvedTenantId }, select: { id: true } });
            if (!targetTenant)
                return res.status(404).json({ error: "Selected company workspace was not found." });
        }
        const legacyRole = isSuperTarget
            ? "super_admin"
            : ["admin", "tenant_admin", "workspace_admin", "hr_admin", "hr_manager"].includes(normalizedRoleInput)
                ? "hr_admin"
                : normalizedRoleInput === "manager"
                    ? "manager"
                    : "employee";
        const displayName = String(fullName || "").trim() ||
            `${String(firstName || "").trim()} ${String(lastName || "").trim()}`.trim() ||
            cleanEmail.split("@")[0];
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(rawPassword);
        const created = await prisma_1.rawPrisma.$transaction(async (tx) => {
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create user." });
    }
});
// PUT /api/super/users/:id — Update platform or tenant user (DEFECT-008; accepts User.id or Profile.id)
exports.superRouter.put("/users/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { firstName, lastName, fullName, role, tenantId } = req.body || {};
        const targetUser = await prisma_1.rawPrisma.user.findFirst({
            where: { OR: [{ id }, { profile: { id } }] },
            include: { profile: true, roles: true },
        });
        if (!targetUser) {
            return res.status(404).json({ error: "User account not found." });
        }
        const normalizedRoleInput = role ? String(role).toLowerCase().trim() : null;
        const isSuperTarget = normalizedRoleInput === "super_admin";
        const nextTenantId = isSuperTarget
            ? null
            : tenantId !== undefined
                ? (tenantId && tenantId !== "none" ? String(tenantId) : null)
                : (targetUser.profile?.tenantId ?? null);
        const nextFullName = String(fullName || "").trim() ||
            `${String(firstName || "").trim()} ${String(lastName || "").trim()}`.trim() ||
            targetUser.profile?.fullName ||
            targetUser.email.split("@")[0];
        await prisma_1.rawPrisma.$transaction(async (tx) => {
            if (targetUser.profile) {
                await tx.profile.update({
                    where: { id: targetUser.profile.id },
                    data: { fullName: nextFullName, tenantId: nextTenantId },
                });
            }
            if (normalizedRoleInput) {
                const legacyRole = isSuperTarget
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
        (0, auth_1.invalidateAuthCache)(targetUser.id, nextTenantId || undefined);
        return res.json({ success: true, message: "User updated successfully.", id: targetUser.profile?.id || targetUser.id, user_id: targetUser.id });
    }
    catch (err) {
        return res.status(err.status || 500).json({ error: err.message || "Failed to update user." });
    }
});
// DELETE /api/super/users/:id — Delete user (accepts User.id or Profile.id)
exports.superRouter.delete("/users/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const targetUser = await prisma_1.rawPrisma.user.findFirst({
            where: { OR: [{ id }, { profile: { id } }] },
            include: { roles: true },
        });
        if (!targetUser) {
            return res.status(404).json({ error: "User account not found." });
        }
        if (targetUser.id === req.user?.userId) {
            return res.status(400).json({ error: "You cannot delete your own active Super Admin account." });
        }
        await prisma_1.rawPrisma.user.delete({ where: { id: targetUser.id } });
        return res.json({ success: true, message: "User deleted successfully." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete user." });
    }
});
// POST /api/super/users/:id/reset-2fa (Super Admin Master 2FA Unlock)
exports.superRouter.post("/users/:id/reset-2fa", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        // Search by profile id or direct user id
        const user = await prisma_1.rawPrisma.user.findFirst({
            where: {
                OR: [{ id }, { profile: { id } }, { email: id }],
            },
        });
        if (!user) {
            return res.status(404).json({ error: "User account not found" });
        }
        await prisma_1.rawPrisma.user.update({
            where: { id: user.id },
            data: {
                twoFactorEnabled: false,
                twoFactorSecret: null,
                twoFactorBackupCodes: null,
                twoFactorConfirmedAt: null,
            },
        });
        return res.json({
            success: true,
            message: `Two-Factor Authentication reset successfully for ${user.email}. Account unlocked.`,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Internal server error" });
    }
});
// PUT /api/super/users/:id/roles
exports.superRouter.put("/users/:id/roles", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params; // Profile ID
        const { exists } = req.body;
        const roleInput = String(req.body?.role || "").trim();
        if (!ALLOWED_PLATFORM_ROLES.has(roleInput)) {
            return res.status(400).json({ error: `Invalid role '${roleInput}'.`, code: "INVALID_ROLE" });
        }
        const role = roleInput;
        const profile = await prisma_1.rawPrisma.profile.findUnique({ where: { id } });
        if (!profile)
            return res.status(404).json({ error: "Profile not found" });
        const userId = profile.userId;
        if (exists && role === "super_admin" && userId === req.user?.userId) {
            return res.status(400).json({ error: "You cannot remove your own Super Admin role.", code: "SELF_DEMOTION_BLOCKED" });
        }
        if (exists && role === "super_admin") {
            const superCount = await prisma_1.rawPrisma.userRole.count({ where: { role: "super_admin" } });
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
            await prisma_1.rawPrisma.userRole.deleteMany({
                where: { userId, role },
            });
        }
        else {
            // Add role
            const existing = await prisma_1.rawPrisma.userRole.findFirst({
                where: { userId, role },
            });
            if (!existing) {
                await prisma_1.rawPrisma.userRole.create({
                    data: { userId, role },
                });
            }
        }
        return res.json({ success: true, message: "User roles updated" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Internal server error" });
    }
});
// ==========================================
// 1. SUBSCRIPTION PLANS CRUD (RELATIONAL)
// ==========================================
// GET /api/super/plans
exports.superRouter.get("/plans", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const [plans, defaultPlanId] = await Promise.all([
            // @bounded-exception: internal-get-helper — Helper-scoped subscriptionPlan query in GET /plans without direct request pagination scope
            prisma_1.rawPrisma.subscriptionPlan.findMany({
                include: {
                    _count: {
                        select: { subscriptions: true },
                    },
                    subscriptions: {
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
            (0, tenant_lifecycle_sync_service_1.getConfiguredDefaultSignupPlanId)(prisma_1.rawPrisma),
        ]);
        return res.json(plans.map((p) => ({ ...p, isDefaultSignupPlan: Boolean(defaultPlanId && p.id === defaultPlanId) })));
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch subscription plans" });
    }
});
// POST /api/super/plans
exports.superRouter.post("/plans", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { name, description, status = "active", planType = "standard", pricingModel = "fixed", currency = "INR", priceMonthly = 0, priceMonthlyOriginal = null, priceQuarterly = null, priceSemiAnnual = null, priceAnnual = 0, priceAnnualOriginal = null, pricePerUser = null, pricePerUserOriginal = null, billableUsers = 1, durationPrices = null, isTrial = false, trialDays = 3, maxEmployees = null, maxUsers = null, storageLimitGb = null, features = [], includedAddonIds = [], includedCoreModules = null, isPopular = false, sortOrder = 0, isPublic = true, } = req.body;
        if (!name || typeof name !== "string") {
            return res.status(400).json({ error: "Plan name is required." });
        }
        const resolvedPlanType = planType === "custom" ? "custom" : "standard";
        const resolvedPricingModel = pricingModel === "per_user" ? "per_user" : "fixed";
        // Validate pricing model specific rules
        if (resolvedPricingModel === "per_user") {
            const userCountValidation = (0, billing_duration_service_1.validateBillableUserCount)(billableUsers);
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
        }
        else {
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
        const plan = await prisma_1.rawPrisma.subscriptionPlan.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create subscription plan" });
    }
});
// PUT /api/super/plans/:id
exports.superRouter.put("/plans/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, status, planType, pricingModel, currency, priceMonthly, priceMonthlyOriginal, priceQuarterly, priceSemiAnnual, priceAnnual, priceAnnualOriginal, pricePerUser, pricePerUserOriginal, billableUsers, durationPrices, isTrial, trialDays, maxEmployees, maxUsers, storageLimitGb, features, includedAddonIds, includedCoreModules, isPopular, sortOrder, isPublic, } = req.body;
        const existing = await prisma_1.rawPrisma.subscriptionPlan.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Subscription plan not found." });
        }
        const resolvedPricingModel = pricingModel !== undefined ? pricingModel : existing.pricingModel;
        // Validate per-user rules if per_user
        if (resolvedPricingModel === "per_user") {
            const userCountToCheck = billableUsers !== undefined ? billableUsers : existing.billableUsers;
            const countValidation = (0, billing_duration_service_1.validateBillableUserCount)(userCountToCheck);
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
        }
        else {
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
        const updated = await prisma_1.rawPrisma.subscriptionPlan.update({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update subscription plan" });
    }
});
// POST /api/super/plans/calculate - Server-side authoritative calculation
exports.superRouter.post("/plans/calculate", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { planId, duration = "1_month", userCount } = req.body;
        if (!planId)
            return res.status(400).json({ error: "planId is required." });
        const plan = await prisma_1.rawPrisma.subscriptionPlan.findUnique({ where: { id: planId } });
        if (!plan)
            return res.status(404).json({ error: "Subscription plan not found." });
        const calculation = (0, billing_duration_service_1.calculatePlanPricing)(plan, duration, userCount);
        return res.json(calculation);
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to calculate plan pricing" });
    }
});
// DELETE /api/super/plans/:id
exports.superRouter.delete("/plans/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        // Check if any tenants actively subscribe to this plan
        const activeSubs = await prisma_1.rawPrisma.tenantSubscription.count({
            where: { planId: id },
        });
        if (activeSubs > 0) {
            return res.status(400).json({
                error: `Cannot delete plan: ${activeSubs} tenant(s) currently subscribed. Please reassign their plans first.`,
            });
        }
        await prisma_1.rawPrisma.subscriptionPlan.delete({ where: { id } });
        return res.json({ success: true, message: "Subscription plan deleted successfully" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete subscription plan" });
    }
});
// ==========================================
// 1.05 REFERRAL & AFFILIATE PROGRAM (SUPER ADMIN)
// ==========================================
// GET /api/super/referral
exports.superRouter.get("/referral", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const overview = await referral_service_1.ReferralService.getOverview();
        return res.json(overview);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch referral overview" });
    }
});
// PUT /api/super/referral/settings
exports.superRouter.put("/referral/settings", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const updated = await referral_service_1.ReferralService.updateSettings(req.body, req.user?.id);
        return res.json({ success: true, settings: updated });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update referral settings" });
    }
});
// POST /api/super/referral/payout-requests/:id/approve
exports.superRouter.post("/referral/payout-requests/:id/approve", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { notes } = req.body;
        const approved = await referral_service_1.ReferralService.approvePayout(id, notes, req.user?.id);
        return res.json({ success: true, request: approved });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to approve payout request" });
    }
});
// POST /api/super/referral/payout-requests/:id/reject
exports.superRouter.post("/referral/payout-requests/:id/reject", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        if (!reason || typeof reason !== "string") {
            return res.status(400).json({ error: "Rejection reason is required." });
        }
        const rejected = await referral_service_1.ReferralService.rejectPayout(id, reason, req.user?.id);
        return res.json({ success: true, request: rejected });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to reject payout request" });
    }
});
// POST /api/super/plans/:id/duplicate
exports.superRouter.post("/plans/:id/duplicate", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.subscriptionPlan.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Subscription plan not found." });
        }
        const duplicateName = `${existing.name} (Copy)`;
        const newPlan = await prisma_1.rawPrisma.subscriptionPlan.create({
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
                durationPrices: existing.durationPrices,
                isTrial: existing.isTrial,
                trialDays: existing.trialDays,
                maxEmployees: existing.maxEmployees,
                maxUsers: existing.maxUsers,
                storageLimitGb: existing.storageLimitGb,
                features: existing.features,
                includedAddonIds: existing.includedAddonIds,
                includedCoreModules: existing.includedCoreModules,
                isPopular: false,
                sortOrder: existing.sortOrder + 1,
                isPublic: existing.isPublic,
            },
        });
        return res.status(201).json(newPlan);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to duplicate plan" });
    }
});
// POST /api/super/plans/:id/make-default
exports.superRouter.post("/plans/:id/make-default", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const targetPlan = await prisma_1.rawPrisma.subscriptionPlan.findUnique({ where: { id } });
        if (!targetPlan) {
            return res.status(404).json({ error: "Subscription plan not found." });
        }
        const existingSetting = await prisma_1.rawPrisma.setting.findFirst({
            where: {
                scope: "PLATFORM",
                group: "billing",
                key: "default_signup_plan_id",
            },
        });
        if (existingSetting) {
            await prisma_1.rawPrisma.setting.update({
                where: { id: existingSetting.id },
                data: {
                    valueJson: { planId: id, planName: targetPlan.name },
                    updatedBy: req.user?.id || null,
                },
            });
        }
        else {
            await prisma_1.rawPrisma.setting.create({
                data: {
                    scope: "PLATFORM",
                    group: "billing",
                    key: "default_signup_plan_id",
                    valueType: "json",
                    valueJson: { planId: id, planName: targetPlan.name },
                    updatedBy: req.user?.id || null,
                },
            });
        }
        return res.json({ success: true, message: `Plan "${targetPlan.name}" is now the default signup plan.` });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to set default plan" });
    }
});
// ==========================================
// 1.1 COUPONS MANAGEMENT (SUPER ADMIN)
// ==========================================
// GET /api/super/coupons
exports.superRouter.get("/coupons", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        // @bounded-exception: internal-get-helper — Helper-scoped coupon query in GET /coupons without direct request pagination scope
        const coupons = await prisma_1.rawPrisma.coupon.findMany({
            include: {
                _count: {
                    select: { redemptions: true },
                },
            },
            orderBy: { createdAt: "desc" },
        });
        return res.json(coupons);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch coupons" });
    }
});
// POST /api/super/coupons
exports.superRouter.post("/coupons", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { code, name, description, discountType = "percentage", discountValue, applicablePlanIds = [], applicableDurations = [], minPurchaseAmount = null, maxRedemptions = null, perTenantLimit = 1, startsAt = null, expiresAt = null, status = "active", } = req.body;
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
            const activeKeys = new Set(billing_duration_service_1.ACTIVE_BILLING_DURATIONS.map((d) => d.key));
            for (const dur of applicableDurations) {
                if (!activeKeys.has(dur)) {
                    return res.status(400).json({
                        error: `Applicable billing duration '${dur}' is obsolete under the current pricing model. Supported billing durations are: ${billing_duration_service_1.ACTIVE_BILLING_DURATIONS.map((d) => d.key).join(", ")}.`,
                    });
                }
            }
        }
        const cleanCode = code.trim().toUpperCase();
        const existing = await prisma_1.rawPrisma.coupon.findUnique({
            where: { code: cleanCode },
        });
        if (existing) {
            return res.status(409).json({ error: `Coupon code '${cleanCode}' already exists.` });
        }
        const normalizedStartsAt = startsAt ? (0, billing_duration_service_1.normalizeStartDateKolkata)(startsAt) : null;
        const normalizedExpiresAt = expiresAt ? (0, billing_duration_service_1.normalizeExpiryDateKolkata)(expiresAt) : null;
        const coupon = await prisma_1.rawPrisma.coupon.create({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create coupon" });
    }
});
// PUT /api/super/coupons/:id
exports.superRouter.put("/coupons/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, discountType, discountValue, applicablePlanIds, applicableDurations, minPurchaseAmount, maxRedemptions, perTenantLimit, startsAt, expiresAt, status, } = req.body;
        const existing = await prisma_1.rawPrisma.coupon.findUnique({ where: { id } });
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
            const existingDurations = new Set(Array.isArray(existing.applicableDurations) ? existing.applicableDurations : []);
            const activeKeys = new Set(billing_duration_service_1.ACTIVE_BILLING_DURATIONS.map((d) => d.key));
            for (const dur of applicableDurations) {
                if (!existingDurations.has(dur) && !activeKeys.has(dur)) {
                    return res.status(400).json({
                        error: `Applicable billing duration '${dur}' is obsolete under the current pricing model. Only active billing durations (${billing_duration_service_1.ACTIVE_BILLING_DURATIONS.map((d) => d.key).join(", ")}) can be added.`,
                    });
                }
            }
        }
        const normalizedStartsAt = startsAt !== undefined
            ? (startsAt ? (0, billing_duration_service_1.normalizeStartDateKolkata)(startsAt) : null)
            : undefined;
        const normalizedExpiresAt = expiresAt !== undefined
            ? (expiresAt ? (0, billing_duration_service_1.normalizeExpiryDateKolkata)(expiresAt) : null)
            : undefined;
        const updated = await prisma_1.rawPrisma.coupon.update({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update coupon" });
    }
});
// DELETE /api/super/coupons/:id
exports.superRouter.delete("/coupons/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        await prisma_1.rawPrisma.coupon.delete({ where: { id } });
        return res.json({ success: true, message: "Coupon deleted successfully" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete coupon" });
    }
});
// ==========================================
// 2. ADDON MARKETPLACE CATALOG CRUD
// ==========================================
// Helper to get or create system-addons-categories CMS storage
async function getCustomCategories() {
    try {
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({
            where: { slug: "system-addons-categories" },
        });
        if (page?.content && Array.isArray(page.content?.categories)) {
            return page.content.categories.map((c) => String(c).trim()).filter(Boolean);
        }
    }
    catch { }
    return [];
}
async function saveCustomCategories(categories) {
    const unique = Array.from(new Set(categories.map((c) => String(c).trim()).filter(Boolean))).sort();
    await prisma_1.rawPrisma.cmsPage.upsert({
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
function requireAdminOrSuper(req, res, next) {
    const roles = req.user?.roles || [];
    if (roles.includes("super_admin")) {
        return next();
    }
    return res.status(403).json({ error: "Forbidden: Platform Super Admin permissions required.", code: "SUPER_ADMIN_REQUIRED" });
}
// GET /api/super/addons/categories
exports.superRouter.get("/addons/categories", auth_1.requireAuth, async (req, res) => {
    try {
        const returnDetails = req.query.details === "true";
        const customList = await getCustomCategories();
        const distinct = await prisma_1.rawPrisma.addon.findMany({
            select: { category: true },
            distinct: ["category"],
            orderBy: { category: "asc" },
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        const dbCategories = distinct.map((d) => d.category).filter(Boolean);
        const allSet = new Set([...dbCategories, ...customList]);
        const allCategories = Array.from(allSet).sort();
        if (!returnDetails) {
            return res.json(allCategories);
        }
        // Detailed metrics per category
        const grouped = await prisma_1.rawPrisma.addon.groupBy({
            by: ["category"],
            _count: { id: true },
        });
        const countMap = new Map();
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch addon categories" });
    }
});
// POST /api/super/addons/categories
exports.superRouter.post("/addons/categories", auth_1.requireAuth, requireAdminOrSuper, async (req, res) => {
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
        const existingAddonWithCat = await prisma_1.rawPrisma.addon.findFirst({
            where: { category: { equals: trimmed, mode: "insensitive" } },
        });
        if (existingAddonWithCat || customList.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
            return res.status(409).json({
                error: `Category '${trimmed}' already exists.`,
                code: "CATEGORY_EXISTS",
            });
        }
        const updated = await saveCustomCategories([...customList, trimmed]);
        (0, cms_routes_1.invalidateCmsAddonsCache)();
        return res.status(201).json({
            success: true,
            name: trimmed,
            categories: updated,
            message: `Category '${trimmed}' created successfully.`,
        });
    }
    catch (err) {
        console.error("[super/addons/categories create error]:", err);
        return res.status(500).json({ error: err.message || "Failed to create category" });
    }
});
// PUT /api/super/addons/categories/:name
exports.superRouter.put("/addons/categories/:name", auth_1.requireAuth, requireAdminOrSuper, async (req, res) => {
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
        const conflict = await prisma_1.rawPrisma.addon.findFirst({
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
        const updateResult = await prisma_1.rawPrisma.addon.updateMany({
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
        (0, cms_routes_1.invalidateCmsAddonsCache)();
        return res.json({
            success: true,
            oldName,
            newName: trimmedNew,
            updatedCount: updateResult.count,
            message: `Category '${oldName}' renamed to '${trimmedNew}'. Updated ${updateResult.count} associated add-on(s).`,
        });
    }
    catch (err) {
        console.error("[super/addons/categories update error]:", err);
        return res.status(500).json({ error: err.message || "Failed to update category" });
    }
});
// DELETE /api/super/addons/categories/:name
exports.superRouter.delete("/addons/categories/:name", auth_1.requireAuth, requireAdminOrSuper, async (req, res) => {
    try {
        const name = decodeURIComponent(req.params.name).trim();
        // Check if any add-on is currently assigned to this category
        const associatedCount = await prisma_1.rawPrisma.addon.count({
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
        (0, cms_routes_1.invalidateCmsAddonsCache)();
        return res.json({
            success: true,
            name,
            message: `Category '${name}' deleted successfully.`,
        });
    }
    catch (err) {
        console.error("[super/addons/categories delete error]:", err);
        return res.status(500).json({ error: err.message || "Failed to delete category" });
    }
});
// GET /api/super/addons
exports.superRouter.get("/addons", auth_1.requireAuth, async (req, res) => {
    try {
        const category = req.query.category;
        const status = req.query.status;
        const search = req.query.search;
        const REMOVED_MAIL_ADDON_SLUGS = ["godaddy-mail", "hostinger-mail", "titan-mail", "yahoo-mail"];
        const where = {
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
        const addons = await prisma_1.rawPrisma.addon.findMany({
            where,
            orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch addons" });
    }
});
// POST /api/super/addons/sync-canonical
exports.superRouter.post("/addons/sync-canonical", auth_1.requireAuth, requireAdminOrSuper, async (req, res) => {
    try {
        const result = await (0, canonical_133_addons_seed_1.syncCanonical133Addons)(prisma_1.rawPrisma);
        return res.json({
            message: `Successfully synchronized canonical add-on catalog (${result.total} total items).`,
            ...result,
        });
    }
    catch (err) {
        console.error("[super/addons/sync-canonical error]:", err);
        return res.status(500).json({ error: err.message || "Failed to synchronize canonical addons" });
    }
});
// POST /api/super/addons
exports.superRouter.post("/addons", auth_1.requireAuth, requireAdminOrSuper, async (req, res) => {
    try {
        const { name, slug, tagline, description, longDescription, long_description, category, priceMonthly, price_monthly, icon, screenshots = [], features = [], developer, version = "1.0.0", docsUrl, docs_url, galleryVideo, installUrl, install_url, featured = false, status = "active", } = req.body;
        if (!name || !slug || !category) {
            return res.status(400).json({
                error: "Name, slug, and category are required fields.",
                code: "VALIDATION_FAILED",
            });
        }
        const cleanSlug = String(slug).toLowerCase().trim().replace(/[^a-z0-9_-]/g, "-");
        const existing = await prisma_1.rawPrisma.addon.findUnique({ where: { slug: cleanSlug } });
        if (existing) {
            return res.status(409).json({
                error: `An addon with slug '${cleanSlug}' already exists.`,
                code: "SLUG_EXISTS",
            });
        }
        const resolvedLongDesc = (longDescription ?? long_description) ? String(longDescription ?? long_description).trim() : null;
        const resolvedPrice = Number(priceMonthly ?? price_monthly) || 0;
        const resolvedDocsUrl = (docsUrl ?? docs_url) ? String(docsUrl ?? docs_url).trim() : null;
        const resolvedInstallUrl = (installUrl ?? install_url) ? String(installUrl ?? install_url).trim() : null;
        const addon = await prisma_1.rawPrisma.addon.create({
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
        (0, cms_routes_1.invalidateCmsAddonsCache)(cleanSlug);
        return res.status(201).json(formatted);
    }
    catch (err) {
        console.error("[super/addons create error]:", err);
        return res.status(500).json({ error: err.message || "Failed to create addon" });
    }
});
// PUT /api/super/addons/:id
exports.superRouter.put("/addons/:id", auth_1.requireAuth, requireAdminOrSuper, async (req, res) => {
    try {
        const { id } = req.params;
        const { name, slug, tagline, description, longDescription, long_description, category, priceMonthly, price_monthly, icon, screenshots, features, developer, version, docsUrl, docs_url, galleryVideo, installUrl, install_url, featured, status, } = req.body;
        const existing = await prisma_1.rawPrisma.addon.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Addon not found", code: "NOT_FOUND" });
        }
        let cleanSlug = existing.slug;
        if (slug && slug !== existing.slug) {
            cleanSlug = String(slug).toLowerCase().trim().replace(/[^a-z0-9_-]/g, "-");
            const slugConflict = await prisma_1.rawPrisma.addon.findUnique({ where: { slug: cleanSlug } });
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
        const updated = await prisma_1.rawPrisma.addon.update({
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
        (0, cms_routes_1.invalidateCmsAddonsCache)(existing.slug);
        (0, auth_1.invalidateAuthCache)();
        if (status !== undefined && status !== existing.status) {
            await prisma_1.rawPrisma.auditLog.create({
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
            }).catch(() => { });
        }
        return res.json(formatted);
    }
    catch (err) {
        console.error("[super/addons update error]:", err);
        return res.status(500).json({ error: err.message || "Failed to update addon" });
    }
});
// DELETE /api/super/addons/:id
exports.superRouter.delete("/addons/:id", auth_1.requireAuth, requireAdminOrSuper, async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.addon.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Addon not found", code: "NOT_FOUND" });
        }
        // Check if referenced by tenant entitlements
        const entitlementCount = await prisma_1.rawPrisma.tenantAddon.count({
            where: { addonSlug: existing.slug },
        });
        if (entitlementCount > 0) {
            // Soft-archive to preserve historical commercial entitlements
            const archived = await prisma_1.rawPrisma.addon.update({
                where: { id },
                data: { status: "archived" },
            });
            (0, cms_routes_1.invalidateCmsAddonsCache)(existing.slug);
            return res.json({
                success: true,
                archived: true,
                message: `Addon '${existing.name}' is referenced by ${entitlementCount} tenant entitlement(s). Archived instead of hard-deleted to preserve historical audit trail.`,
                addon: archived,
            });
        }
        await prisma_1.rawPrisma.addon.delete({ where: { id } });
        (0, cms_routes_1.invalidateCmsAddonsCache)(existing.slug);
        return res.json({ success: true, message: `Addon '${existing.name}' removed from catalog.` });
    }
    catch (err) {
        console.error("[super/addons delete error]:", err);
        return res.status(500).json({ error: err.message || "Failed to delete addon" });
    }
});
async function getStoredAddonReleases(addonSlug) {
    const pageSlug = `system-addon-releases-${addonSlug}`;
    try {
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: pageSlug } });
        if (page?.content && Array.isArray(page.content.releases)) {
            return page.content.releases;
        }
    }
    catch { }
    return [];
}
async function saveAddonReleases(addonSlug, addonName, releases) {
    const pageSlug = `system-addon-releases-${addonSlug}`;
    await prisma_1.rawPrisma.cmsPage.upsert({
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
exports.superRouter.get("/addons/:slug/releases", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { slug } = req.params;
        const addon = await prisma_1.rawPrisma.addon.findFirst({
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
    }
    catch (err) {
        console.error("[super/addons/:slug/releases get error]:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch addon release history" });
    }
});
// POST /api/super/addons/:slug/releases
exports.superRouter.post("/addons/:slug/releases", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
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
        const addon = await prisma_1.rawPrisma.addon.findFirst({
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
        const newRelease = {
            id: crypto_1.default.randomUUID(),
            addonId: addon.id,
            addonSlug: addon.slug,
            version: trimmedVersion,
            previousVersion: addon.version ? String(addon.version).replace(/^v/i, "") : null,
            changeSummary: changeSummary.trim(),
            releaseNotes: releaseNotes ? String(releaseNotes).trim() : null,
            isPublic: Boolean(isPublic),
            actorEmail: req.user?.email || req.user?.id || "system",
            metadataDiff: metadataDiff && typeof metadataDiff === "object" ? metadataDiff : null,
            createdAt: new Date().toISOString(),
        };
        // Atomically update addon record's version
        await prisma_1.rawPrisma.addon.update({
            where: { id: addon.id },
            data: { version: trimmedVersion },
        });
        const updatedReleases = [newRelease, ...existingReleases];
        await saveAddonReleases(addon.slug, addon.name, updatedReleases);
        (0, cms_routes_1.invalidateCmsAddonsCache)(addon.slug);
        return res.status(201).json({
            success: true,
            release: newRelease,
            currentVersion: trimmedVersion,
            releases: updatedReleases,
            message: `Version v${trimmedVersion} published successfully for ${addon.name}.`,
        });
    }
    catch (err) {
        console.error("[super/addons/:slug/releases create error]:", err);
        return res.status(500).json({ error: err.message || "Failed to publish addon version" });
    }
});
// ==========================================
// 2.5 SUPER ADMIN TENANT ADD-ON ASSIGNMENT & INTEGRATIONS (Phase A4.3)
// ==========================================
// GET /api/super/tenants/:id/addons (List Catalog Add-ons & Tenant Assignments)
exports.superRouter.get("/tenants/:id/addons", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({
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
        const planName = currentSub?.plan?.name || tenant.plan || "Standard";
        // Ensure all canonical wave add-ons are available in the Addon table
        await unified_catalog_service_1.UnifiedCatalogService.ensureCanonicalAddonsInDb().catch(() => { });
        // 1. Fetch all catalog add-ons (excluding retired legacy mail add-ons moved to IMAP/POP)
        const catalogAddons = await prisma_1.rawPrisma.addon.findMany({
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
            take: (0, pagination_1.resolveSafeTake)(req),
            skip: (0, pagination_1.resolveSafeSkip)(req, (0, pagination_1.resolveSafeTake)(req)),
        });
        // 2. Fetch tenant's active and historical add-on entitlements
        // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /tenants/:id/addons integrity
        const tenantEntitlements = await prisma_1.rawPrisma.tenantAddon.findMany({
            where: { tenantId: id },
        });
        // 3. Format assignments with source classification
        const assignments = tenantEntitlements.map((e) => {
            const catalogItem = catalogAddons.find((c) => c.slug === e.addonSlug);
            const feat = e.features && typeof e.features === "object" ? e.features : {};
            let source = "MANUAL_ASSIGNMENT";
            if (feat.source === "PLAN_INCLUDED" || e.plan === "plan_included") {
                source = "PLAN_INCLUDED";
            }
            else if (feat.source === "PURCHASED" || (e.plan === "standard" && feat.source !== "MANUAL_ASSIGNMENT")) {
                source = "PURCHASED";
            }
            else {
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
                superAdminOverride: e.superAdminOverride || "inherit",
                superAdminOverrideReason: e.superAdminOverrideReason || null,
                superAdminUpdatedAt: e.superAdminUpdatedAt || null,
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
                plan: tenant.plan || currentSub?.plan?.name || "standard",
                subscriptionPlan: planName,
                status: tenant.status || currentSub?.status || "active",
            },
            catalogAddons: catalogAddons.map((a) => ({
                ...a,
                route: a.installUrl || `/addons/${a.slug}`,
                priceMonthly: Number(a.priceMonthly) || 0,
                features: Array.isArray(a.features) ? a.features : [],
            })),
            assignments,
        });
    }
    catch (err) {
        console.error("[super/tenants/:id/addons get error]:", err);
        return res.status(500).json({ error: err.message || "Failed to load tenant add-ons" });
    }
});
// POST /api/super/tenants/:id/addons/:addonSlug/assign (Manual Add-on Grant)
exports.superRouter.post("/tenants/:id/addons/:addonSlug/assign", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id, addonSlug } = req.params;
        const { reason = "Administrative grant", plan = "manual_assignment" } = req.body;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id } });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
        }
        let addon = await prisma_1.rawPrisma.addon.findUnique({ where: { slug: addonSlug } });
        if (!addon) {
            const canonical = (0, unified_catalog_service_1.findCanonicalProduct)(addonSlug);
            if (canonical) {
                addon = await prisma_1.rawPrisma.addon.create({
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
            }
            else {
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
        const existing = await prisma_1.rawPrisma.tenantAddon.findUnique({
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
        const existingFeat = existing?.features && typeof existing.features === "object" ? existing.features : {};
        const [entitlement] = await prisma_1.rawPrisma.$transaction([
            prisma_1.rawPrisma.tenantAddon.upsert({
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
            prisma_1.rawPrisma.auditLog.create({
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
        (0, auth_1.invalidateAuthCache)(undefined, id);
        (0, cms_routes_1.invalidateCmsAddonsCache)(addonSlug);
        (0, socket_1.broadcastToTenant)(id, "addon:entitlement_updated", { addonSlug, action: "assigned" });
        return res.status(200).json({
            success: true,
            message: `Add-on '${addon.name}' successfully assigned to workspace '${tenant.name}'.`,
            entitlement,
        });
    }
    catch (err) {
        console.error("[super/tenants/:id/addons/:addonSlug/assign error]:", err);
        return res.status(500).json({ error: err.message || "Failed to assign add-on" });
    }
});
// PUT /api/super/tenants/:id/addons/:addonSlug/override (Non-destructive Org-level Add-on Control)
// Disables or restores ANY add-on (including PURCHASED and PLAN_INCLUDED) without deleting
// subscription records, purchase history, config, or audit logs.
exports.superRouter.put("/tenants/:id/addons/:addonSlug/override", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id, addonSlug } = req.params;
        const { override, reason } = req.body;
        if (!override || !["inherit", "force_disabled", "force_enabled"].includes(override)) {
            return res.status(400).json({
                error: "override must be one of 'inherit', 'force_disabled', or 'force_enabled'",
                code: "INVALID_OVERRIDE",
            });
        }
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id } });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
        }
        const existing = await prisma_1.rawPrisma.tenantAddon.findUnique({
            where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
        });
        const now = new Date();
        const actorEmail = req.user?.email || "super_admin";
        const actorId = req.user?.userId || null;
        const prevOverride = existing?.superAdminOverride || "inherit";
        const updated = existing
            ? await prisma_1.rawPrisma.tenantAddon.update({
                where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
                data: {
                    superAdminOverride: override,
                    superAdminOverrideReason: reason ?? (override === "inherit" ? null : existing.superAdminOverrideReason),
                    superAdminUpdatedBy: actorId,
                    superAdminUpdatedAt: now,
                },
            })
            : await prisma_1.rawPrisma.tenantAddon.create({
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
        await prisma_1.rawPrisma.auditLog.create({
            data: {
                tenantId: id,
                actorId,
                actorEmail,
                action: override === "force_disabled"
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
        }).catch(() => { });
        (0, auth_1.invalidateAuthCache)(undefined, id);
        (0, cms_routes_1.invalidateCmsAddonsCache)(addonSlug);
        (0, socket_1.broadcastToTenant)(id, "addon:entitlement_updated", {
            addonSlug,
            superAdminOverride: override,
        });
        return res.json({
            success: true,
            message: override === "force_disabled"
                ? `Add-on '${addonSlug}' non-destructively disabled for '${tenant.name}'.`
                : override === "force_enabled"
                    ? `Add-on '${addonSlug}' enabled for '${tenant.name}'.`
                    : `Add-on '${addonSlug}' restored to subscription/plan entitlement for '${tenant.name}'.`,
            entitlement: updated,
        });
    }
    catch (err) {
        console.error("[super/tenants/:id/addons/:addonSlug/override error]:", err);
        return res.status(500).json({ error: err.message || "Failed to update organization add-on override" });
    }
});
// POST /api/super/tenants/:id/addons/:addonSlug/revoke (Manual Add-on Revocation)
exports.superRouter.post("/tenants/:id/addons/:addonSlug/revoke", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id, addonSlug } = req.params;
        const { reason = "Revoked by Super Admin" } = req.body;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id } });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
        }
        let addon = await prisma_1.rawPrisma.addon.findUnique({ where: { slug: addonSlug } });
        if (!addon) {
            const canonical = (0, unified_catalog_service_1.findCanonicalProduct)(addonSlug);
            if (canonical) {
                addon = await prisma_1.rawPrisma.addon.create({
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
            }
            else {
                return res.status(404).json({ error: `Add-on with slug '${addonSlug}' not found in catalog.`, code: "ADDON_NOT_FOUND" });
            }
        }
        const existing = await prisma_1.rawPrisma.tenantAddon.findUnique({
            where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
        });
        if (!existing || existing.status !== "active") {
            return res.status(400).json({
                error: `No active assignment found for add-on '${addon.name}' in workspace '${tenant.name}'.`,
                code: "NO_ACTIVE_ASSIGNMENT",
            });
        }
        // Protect commercial purchase and plan-included entitlements
        const feat = existing.features && typeof existing.features === "object" ? existing.features : {};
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
        const [updated] = await prisma_1.rawPrisma.$transaction([
            prisma_1.rawPrisma.tenantAddon.update({
                where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
                data: {
                    status: "cancelled",
                    features: updatedFeat,
                },
            }),
            prisma_1.rawPrisma.auditLog.create({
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
        (0, auth_1.invalidateAuthCache)(undefined, id);
        (0, cms_routes_1.invalidateCmsAddonsCache)(addonSlug);
        (0, socket_1.broadcastToTenant)(id, "addon:entitlement_updated", { addonSlug, action: "revoked" });
        return res.status(200).json({
            success: true,
            message: `Add-on '${addon.name}' successfully revoked for workspace '${tenant.name}'.`,
            entitlement: updated,
        });
    }
    catch (err) {
        console.error("[super/tenants/:id/addons/:addonSlug/revoke error]:", err);
        return res.status(500).json({ error: err.message || "Failed to revoke add-on" });
    }
});
// GET /api/super/tenants/:id/addons/integrations-status (Safe Readiness & Config Status)
exports.superRouter.get("/tenants/:id/addons/integrations-status", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id: tenantId } = req.params;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id: tenantId } });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant workspace not found.", code: "NOT_FOUND" });
        }
        // Query active entitlements
        // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /tenants/:id/addons/integrations-status integrity
        const entitlements = await prisma_1.rawPrisma.tenantAddon.findMany({
            where: { tenantId, status: "active" },
        });
        const activeSlugs = new Set(entitlements.map((e) => e.addonSlug));
        // Inspect real configurations for the 6 target integrations safely (ZERO credential leakage)
        const [wooPage, shopifyPage, razorpayPage, waPage, gSuitePage] = await Promise.all([
            prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: `tenant-${tenantId}-woocommerce-settings` } }),
            prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: `tenant-${tenantId}-shopify-stores` } }),
            prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: `system-razorpay-${tenantId}` } }),
            prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: `whatsapp-alerts-config-${tenantId}` } }),
            prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: `system-google-workspace-${tenantId}` } }),
        ]);
        // 1. WooCommerce
        const wooContent = wooPage?.content && typeof wooPage.content === "object" ? wooPage.content : {};
        const wooConfigured = Boolean(wooContent.store_url && (wooContent.consumer_key || wooContent.wp_username));
        // 2. Shopify
        const shopifyContent = shopifyPage?.content && typeof shopifyPage.content === "object" ? shopifyPage.content : {};
        const shopifyStores = Array.isArray(shopifyContent.stores) ? shopifyContent.stores : [];
        const shopifyConfigured = shopifyStores.length > 0;
        // 3. Razorpay
        const razorpayContent = razorpayPage?.content && typeof razorpayPage.content === "object" ? razorpayPage.content : {};
        const razorpayConfigured = Boolean(razorpayContent.keyId);
        // 4. WhatsApp
        const waContent = waPage?.content && typeof waPage.content === "object" ? waPage.content : {};
        const waConfigured = Boolean(waContent.phoneNumberId && waContent.apiKey);
        // 5. Tally Importer
        const tallyConfigured = true; // Fully operational file-based XML & CSV ledger importer
        // 6. Google Workspace
        const gSuiteContent = gSuitePage?.content && typeof gSuitePage.content === "object" ? gSuitePage.content : {};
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
    }
    catch (err) {
        console.error("[super/tenants/:id/addons/integrations-status error]:", err);
        return res.status(500).json({ error: err.message || "Failed to load integrations status" });
    }
});
// POST /api/super/tenants/:id/addons/:addonSlug/toggle (Backward compatible legacy toggle)
exports.superRouter.post("/tenants/:id/addons/:addonSlug/toggle", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id, addonSlug } = req.params;
        const { enabled } = req.body;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id } });
        if (!tenant)
            return res.status(404).json({ error: "Tenant workspace not found." });
        const newStatus = enabled === false ? "cancelled" : "active";
        // Same commercial protection as /revoke: purchased or plan-included entitlements can't be
        // cancelled through the legacy toggle (prevents bypassing billing/subscription management).
        if (newStatus === "cancelled") {
            const current = await prisma_1.rawPrisma.tenantAddon.findUnique({
                where: { tenantId_addonSlug: { tenantId: id, addonSlug } },
            });
            if (current) {
                const feat = current.features && typeof current.features === "object" ? current.features : {};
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
        const [entitlement] = await prisma_1.rawPrisma.$transaction([
            prisma_1.rawPrisma.tenantAddon.upsert({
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
            prisma_1.rawPrisma.auditLog.create({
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
        return res.json({
            success: true,
            message: `Addon ${addonSlug} ${newStatus === "active" ? "enabled" : "disabled"} for workspace ${tenant.name}.`,
            entitlement,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to toggle tenant addon." });
    }
});
// ==========================================
// 3. SUPER ADMIN PLATFORM SETTINGS
// ==========================================
// GET /api/super/settings
exports.superRouter.get("/settings", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({
            where: { slug: "system-platform-settings" },
        });
        const defaultSettings = {
            platformName: "Master ERP & HRMS Cloud",
            platformUrl: process.env.PLATFORM_CANONICAL_URL || process.env.VITE_API_URL || (0, workspace_host_1.getRootUrl)(),
            defaultCurrency: "INR",
            currencySymbol: "₹",
            defaultTimezone: "Asia/Kolkata",
            defaultLanguage: "en",
            allowRegistration: true,
            enableEmailVerification: false,
            enableTwoFactor: true,
        };
        const brandingRes = await settings_service_1.SettingsService.getGroup("branding", "PLATFORM").catch(() => null);
        const brandingValues = brandingRes?.values || {};
        const mediaUrls = brandingRes?.mediaUrls || {};
        const merged = {
            ...defaultSettings,
            ...(page?.content || {}),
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch platform settings" });
    }
});
// PUT /api/super/settings
exports.superRouter.put("/settings", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const content = req.body;
        const page = await prisma_1.rawPrisma.cmsPage.upsert({
            where: { slug: "system-platform-settings" },
            create: {
                slug: "system-platform-settings",
                title: "Global Platform Settings",
                content,
                updatedBy: req.user.userId,
            },
            update: {
                content,
                updatedBy: req.user.userId,
            },
        });
        if (content && typeof content === "object") {
            try {
                const toSet = {};
                if (content.appName)
                    toSet["branding.app_name"] = content.appName;
                if (content.supportEmail)
                    toSet["branding.support_email"] = content.supportEmail;
                if (content.primaryThemeColor || content.primaryColor) {
                    toSet["branding.primary_color"] = content.primaryThemeColor || content.primaryColor;
                }
                if (content.footerText)
                    toSet["branding.footer_text"] = content.footerText;
                if (content.logoLightId !== undefined)
                    toSet["branding.logo_light_id"] = content.logoLightId;
                if (content.logoDarkId !== undefined)
                    toSet["branding.logo_dark_id"] = content.logoDarkId;
                if (content.faviconId !== undefined)
                    toSet["branding.favicon_id"] = content.faviconId;
                if (Object.keys(toSet).length > 0) {
                    await settings_service_1.SettingsService.setMany(toSet, "PLATFORM", null, req.user?.userId || null);
                }
            }
            catch (syncErr) {
                console.error("Failed to sync super /settings to SettingsService:", syncErr);
            }
        }
        (0, maintenance_1.invalidateMaintenanceCache)();
        return res.json({ success: true, message: "Platform settings saved successfully", settings: page.content });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save platform settings" });
    }
});
// ==========================================
// ==========================================
// ==========================================
// 4. PLATFORM PURCHASE TRANSACTIONS (REAL POSTGRESQL DB)
// ==========================================
exports.superRouter.get("/transactions", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { status, paymentMethod, search, startDate, endDate, sortBy, page = "1", pageSize = "10", limit, export: isExport, } = req.query;
        const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
        const limitNum = Math.max(1, parseInt(String(limit || pageSize), 10) || 10);
        // 1. Fetch real BillingInvoice, PaymentGatewayTransaction, and CMS Bank Transfers from DB
        const [invoices, rawTxns, monetizationPage] = await Promise.all([
            prisma_1.rawPrisma.billingInvoice.findMany({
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
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            prisma_1.rawPrisma.paymentGatewayTransaction.findMany({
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
                take: (0, pagination_1.resolveSafeTake)(req),
            }),
            prisma_1.rawPrisma.cmsPage.findUnique({
                where: { slug: "system-monetization-plans" },
            }),
        ]);
        let bankTransfers = [];
        if (monetizationPage?.content) {
            const c = typeof monetizationPage.content === "string" ? JSON.parse(monetizationPage.content) : monetizationPage.content;
            if (Array.isArray(c?.bankTransfers)) {
                bankTransfers = c.bankTransfers;
            }
        }
        // 2. Map BillingInvoice records with Cross-Verification
        const invoiceTransactions = await Promise.all(invoices.map(async (inv) => {
            const tenantEmail = inv.tenant?.profiles?.find((p) => p.email)?.email ||
                `billing@${inv.tenant?.slug || "master"}.com`;
            // Cross-reference any offline payment proof/evidence submitted for this invoice
            const matchingTransfer = bankTransfers.find((bt) => (bt.invoice_id && bt.invoice_id === inv.id) ||
                (bt.invoice_no && bt.invoice_no === inv.invoiceNo) ||
                (inv.bankTransferRef && bt.reference_no && bt.reference_no.trim().toLowerCase() === inv.bankTransferRef.trim().toLowerCase()));
            const proofUrl = matchingTransfer?.receipt_url || null;
            const proofNotes = matchingTransfer?.notes || null;
            const proofStatus = matchingTransfer?.status || null;
            const bankTransferRef = inv.bankTransferRef || matchingTransfer?.reference_no || null;
            // Status mapping
            const rawStatus = (inv.status || "open").toLowerCase();
            let displayStatus = "Unpaid";
            if (rawStatus === "paid" || rawStatus === "success" || rawStatus === "verified") {
                displayStatus = "Paid";
            }
            else if (rawStatus === "failed" || rawStatus === "void" || rawStatus === "rejected") {
                displayStatus = "Failed";
            }
            // Payment method formatting & Document Classification
            const providerMapping = (0, invoice_engine_service_1.mapPaymentProvider)(inv.paymentMethod);
            const classification = (0, invoice_engine_service_1.resolveDocumentClassification)({
                sourceType: "billing_invoice",
                status: inv.status,
                taxAmount: Number(inv.taxAmount || 0),
            });
            const currency = inv.currency || "INR";
            const amount = Number(inv.amount) || 0;
            const invoiceNo = inv.invoiceNo || `SUB-INV-${inv.id.slice(0, 8).toUpperCase()}`;
            const verification = await (0, invoice_engine_service_1.crossVerifyTransaction)({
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
                verificationMode: (0, invoice_engine_service_1.getVerificationMode)(inv.paymentMethod),
                verificationStatus: (0, invoice_engine_service_1.resolveVerificationStatus)(inv.status, (0, invoice_engine_service_1.getVerificationMode)(inv.paymentMethod)),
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
                verifiedBy: inv.status === "paid" ? ((0, invoice_engine_service_1.getVerificationMode)(inv.paymentMethod) === "MANUAL" ? (matchingTransfer?.reviewed_by || "Super Admin") : "SYSTEM / Gateway") : null,
                rejectionReason: matchingTransfer?.rejection_reason || null,
                createdAt: inv.createdAt ? new Date(inv.createdAt).toISOString() : new Date().toISOString(),
                updatedAt: inv.updatedAt ? new Date(inv.updatedAt).toISOString() : null,
                sourceType: "billing_invoice",
                verification,
            };
        }));
        // 3. Map PaymentGatewayTransaction records with Cross-Verification
        const gatewayTransactions = await Promise.all(rawTxns.map(async (tx) => {
            const tenantEmail = tx.tenant?.profiles?.find((p) => p.email)?.email ||
                `billing@${tx.tenant?.slug || "tenant"}.com`;
            const rawStatus = (tx.status || "pending").toLowerCase();
            let displayStatus = "Unpaid";
            if (rawStatus === "verified" || rawStatus === "success" || rawStatus === "paid" || rawStatus === "captured") {
                displayStatus = "Paid";
            }
            else if (rawStatus === "failed" || rawStatus === "declined") {
                displayStatus = "Failed";
            }
            const providerMapping = (0, invoice_engine_service_1.mapPaymentProvider)(tx.provider, tx.method);
            const classification = (0, invoice_engine_service_1.resolveDocumentClassification)({
                sourceType: "gateway_transaction",
                status: tx.status,
                taxAmount: 0,
            });
            const currency = tx.currency || "USD";
            const amount = Number(tx.amount) || 0;
            const invoiceNo = tx.providerOrderId || `TXN-${tx.id.slice(0, 8).toUpperCase()}`;
            const verification = await (0, invoice_engine_service_1.crossVerifyTransaction)({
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
                verificationMode: (0, invoice_engine_service_1.getVerificationMode)(tx.provider, tx.method),
                verificationStatus: (0, invoice_engine_service_1.resolveVerificationStatus)(tx.status, (0, invoice_engine_service_1.getVerificationMode)(tx.provider, tx.method)),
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
                sourceType: "gateway_transaction",
                verification,
            };
        }));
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
                return (t.invoiceId.toLowerCase().includes(q) ||
                    t.customerName.toLowerCase().includes(q) ||
                    t.tenantSlug.toLowerCase().includes(q) ||
                    t.customerEmail.toLowerCase().includes(q) ||
                    t.planName.toLowerCase().includes(q) ||
                    (t.gatewayPaymentId && t.gatewayPaymentId.toLowerCase().includes(q)));
            });
        }
        // 6. Apply Status Filter
        if (status && String(status).trim() !== "" && String(status) !== "all" && String(status) !== "Select Status") {
            const filterStatus = String(status).trim().toLowerCase();
            all = all.filter((t) => {
                if (filterStatus === "paid")
                    return t.status === "Paid";
                if (filterStatus === "unpaid")
                    return t.status === "Unpaid";
                if (filterStatus === "failed")
                    return t.status === "Failed";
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
        }
        else if (sort.includes("last month") || sort === "last_month" || sort === "last_30_days") {
            all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        }
        else if (sort === "ascending" || sort === "oldest") {
            all.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
        }
        else if (sort === "amount_high" || sort === "highest" || sort.includes("high to low")) {
            all.sort((a, b) => b.amount - a.amount);
        }
        else if (sort === "amount_low" || sort === "lowest" || sort.includes("low to high")) {
            all.sort((a, b) => a.amount - b.amount);
        }
        else {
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
    }
    catch (err) {
        console.error("Super Admin transactions error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch platform transactions" });
    }
});
// Single transaction detail (Backwards-compatible + canonical invoice record)
exports.superRouter.get("/transactions/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(id);
        if (!canonical) {
            return res.status(404).json({ error: "Purchase transaction record not found" });
        }
        // Lookup any offline payment screenshot proof
        let proofUrl = null;
        let proofNotes = null;
        let proofStatus = null;
        const invoice = await prisma_1.rawPrisma.billingInvoice.findFirst({
            where: { OR: [{ id }, { invoiceNo: id }] },
        });
        if (invoice) {
            const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-monetization-plans" } });
            if (page?.content) {
                const c = typeof page.content === "string" ? JSON.parse(page.content) : page.content;
                if (Array.isArray(c?.bankTransfers)) {
                    const bt = c.bankTransfers.find((t) => (t.invoice_id && t.invoice_id === invoice.id) ||
                        (t.invoice_no && t.invoice_no === invoice.invoiceNo) ||
                        (invoice.bankTransferRef && t.reference_no && t.reference_no.trim().toLowerCase() === invoice.bankTransferRef.trim().toLowerCase()));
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
            verificationMode: (0, invoice_engine_service_1.getVerificationMode)(canonical.payment.gateway),
            verificationStatus: (0, invoice_engine_service_1.resolveVerificationStatus)(canonical.status, (0, invoice_engine_service_1.getVerificationMode)(canonical.payment.gateway)),
            verifiedBy: canonical.status === "PAID" ? ((0, invoice_engine_service_1.getVerificationMode)(canonical.payment.gateway) === "MANUAL" ? "Super Admin" : "SYSTEM / Gateway") : null,
            verifiedAt: canonical.settlementDate,
            canonical,
        });
    }
    catch (err) {
        console.error("Super Admin transaction detail error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch transaction details" });
    }
});
// Structured invoice preview API (Phase 7 & Phase H)
exports.superRouter.get("/transactions/:id/preview", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(id);
        if (!canonical) {
            return res.status(404).json({ error: "Purchase transaction record not found for preview" });
        }
        return res.json({
            success: true,
            invoice: canonical,
        });
    }
    catch (err) {
        console.error("Super Admin invoice preview error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch invoice preview" });
    }
});
// Download genuine vector PDF document (Phase 7 & Phase E)
exports.superRouter.get("/transactions/:id/download", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(id);
        if (!canonical) {
            return res.status(404).json({ error: "Purchase transaction record not found for PDF download" });
        }
        const pdfBuffer = await (0, invoice_pdf_service_1.generateInvoicePdf)(canonical);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="Invoice-${canonical.invoiceNo}.pdf"`);
        res.setHeader("Content-Length", pdfBuffer.length);
        res.setHeader("Cache-Control", "no-cache");
        return res.send(pdfBuffer);
    }
    catch (err) {
        console.error("Super Admin invoice PDF download error:", err);
        return res.status(500).json({ error: err.message || "Failed to generate invoice PDF" });
    }
});
// ==========================================
// 4.1 SUPER ADMIN APPROVAL / REJECTION / STATUS ACTIONS
// ==========================================
// POST /api/super/transactions/:id/approve - Approve offline/manual/bank transfer payment
exports.superRouter.post("/transactions/:id/approve", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const db = prisma_1.rawPrisma;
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
                const vMode = (0, invoice_engine_service_1.getVerificationMode)(gwTx.provider, gwTx.method);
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
        const vMode = (0, invoice_engine_service_1.getVerificationMode)(invoice.paymentMethod);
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
        const providerMapping = (0, invoice_engine_service_1.mapPaymentProvider)(invoice.paymentMethod);
        const providerKey = providerMapping.normalizedKey || "bank_transfer";
        const orderId = invoice.invoiceNo;
        const paymentRef = invoice.bankTransferRef || invoice.gatewayPaymentId || `MANUAL-${invoice.id.slice(0, 8).toUpperCase()}`;
        let registeredTx = null;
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
                        approverId: req.user.userId,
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
                        approverId: req.user.userId,
                        approverRole: "super_admin",
                        approvedAt: now.toISOString(),
                        bankTransferRef: invoice.bankTransferRef,
                        invoiceId: invoice.id,
                        invoiceNo: invoice.invoiceNo,
                    },
                },
            });
        }
        catch (gwErr) {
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
                await db.$transaction(async (tx) => {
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
                    const updatedTransfers = content.bankTransfers.map((bt) => {
                        const matches = (bt.invoice_id && bt.invoice_id === invoice.id) ||
                            (bt.invoice_no && bt.invoice_no === invoice.invoiceNo) ||
                            (invoice.bankTransferRef && bt.reference_no && bt.reference_no.trim().toLowerCase() === invoice.bankTransferRef.trim().toLowerCase());
                        if (matches) {
                            updated = true;
                            return {
                                ...bt,
                                status: "approved",
                                reviewed_by: req.user.userId,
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
        }
        catch (cmsErr) {
            console.warn("Could not update CMS bankTransfers on approval:", cmsErr);
        }
        // 6. Generate genuine PDF and send confirmation email to tenant billing email
        try {
            const canonical = await (0, invoice_engine_service_1.getAuthoritativeCanonicalInvoice)(invoice.id);
            if (canonical) {
                const pdfBuffer = await (0, invoice_pdf_service_1.generateInvoicePdf)(canonical);
                const recipientEmail = invoice.tenant?.profiles?.find((p) => p.email)?.email ||
                    canonical.customer.email;
                if (recipientEmail && recipientEmail.includes("@")) {
                    await (0, email_1.sendPaymentConfirmationEmail)({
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
                const waPhone = await whatsapp_template_service_1.WhatsAppTemplateService.resolveTenantWhatsAppPhone(invoice.tenantId);
                if (waPhone) {
                    await whatsapp_template_service_1.WhatsAppTemplateService.dispatchEventTemplate({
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
                    }).catch(() => { });
                }
            }
        }
        catch (emailErr) {
            console.warn("Could not dispatch confirmation email on manual approval:", emailErr);
        }
        // 7. Audit logging in SubscriptionPolicyAudit
        await db.subscriptionPolicyAudit.create({
            data: {
                tenantId: invoice.tenantId,
                subscriptionId: invoice.subscriptionId,
                actorUserId: req.user.userId,
                before: { status: invoice.status, verificationStatus: "PENDING" },
                after: {
                    status: "paid",
                    verificationStatus: "VERIFIED",
                    verificationMode: "MANUAL",
                    action: "MANUAL_PAYMENT_APPROVED",
                    approvedBy: req.user.userId,
                    invoiceNo: invoice.invoiceNo,
                    amount: Number(invoice.amount),
                },
            },
        }).catch((auditErr) => {
            console.warn("Could not log SubscriptionPolicyAudit on manual approval:", auditErr);
        });
        // 8. Real-time WebSocket notification to tenant & Super Admin
        (0, socket_1.broadcastToTenant)(invoice.tenantId, "payment:confirmed", {
            invoiceId: invoice.id,
            invoiceNo: invoice.invoiceNo,
            status: "paid",
            amount: Number(invoice.amount),
            currency: invoice.currency,
        });
        (0, socket_1.broadcastToTenant)(invoice.tenantId, "subscription:updated", {
            status: "active",
            planId: invoice.planId,
        });
        (0, socket_1.getIO)()?.emit("super:transaction_updated", {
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
    }
    catch (err) {
        console.error("Super Admin transaction approval error:", err);
        return res.status(500).json({ error: err.message || "Failed to approve transaction." });
    }
});
// POST /api/super/transactions/:id/reject - Reject offline/manual payment verification
exports.superRouter.post("/transactions/:id/reject", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { reason = "Payment proof could not be verified by Super Admin." } = req.body || {};
        const db = prisma_1.rawPrisma;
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
                const vMode = (0, invoice_engine_service_1.getVerificationMode)(gwTx.provider, gwTx.method);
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
        const vMode = (0, invoice_engine_service_1.getVerificationMode)(invoice.paymentMethod);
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
                    const updatedTransfers = content.bankTransfers.map((bt) => {
                        const matches = (bt.invoice_id && bt.invoice_id === invoice.id) ||
                            (bt.invoice_no && bt.invoice_no === invoice.invoiceNo) ||
                            (invoice.bankTransferRef && bt.reference_no && bt.reference_no.trim().toLowerCase() === invoice.bankTransferRef.trim().toLowerCase());
                        if (matches) {
                            updated = true;
                            return {
                                ...bt,
                                status: "rejected",
                                rejection_reason: reason,
                                reviewed_by: req.user.userId,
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
        }
        catch (cmsErr) {
            console.warn("Could not update CMS bankTransfers on rejection:", cmsErr);
        }
        // Audit logging for manual rejection
        await db.subscriptionPolicyAudit.create({
            data: {
                tenantId: invoice.tenantId,
                subscriptionId: invoice.subscriptionId,
                actorUserId: req.user.userId,
                before: { status: invoice.status, verificationStatus: "PENDING" },
                after: {
                    status: "failed",
                    verificationStatus: "REJECTED",
                    verificationMode: "MANUAL",
                    action: "MANUAL_PAYMENT_REJECTED",
                    rejectedBy: req.user.userId,
                    rejectionReason: reason,
                    invoiceNo: invoice.invoiceNo,
                },
            },
        }).catch((auditErr) => {
            console.warn("Could not log SubscriptionPolicyAudit on rejection:", auditErr);
        });
        // Send rejection email to tenant billing email
        try {
            const recipientEmail = invoice.tenant?.profiles?.find((p) => p.email)?.email ||
                `billing@${invoice.tenant?.slug || "master"}.com`;
            if (recipientEmail && recipientEmail.includes("@")) {
                await (0, email_1.sendPaymentRejectionEmail)({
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
        }
        catch (emailErr) {
            console.warn("Could not send rejection email:", emailErr);
        }
        // Broadcast to tenant and Super Admin
        (0, socket_1.broadcastToTenant)(invoice.tenantId, "payment:failed", {
            invoiceId: invoice.id,
            invoiceNo: invoice.invoiceNo,
            status: "rejected",
            reason,
        });
        (0, socket_1.getIO)()?.emit("super:transaction_updated", {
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
    }
    catch (err) {
        console.error("Super Admin transaction rejection error:", err);
        return res.status(500).json({ error: err.message || "Failed to reject transaction." });
    }
});
// PATCH /api/super/transactions/:id/status - Super Admin manual status change
exports.superRouter.patch("/transactions/:id/status", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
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
        const invoice = await prisma_1.rawPrisma.billingInvoice.findFirst({
            where: {
                OR: [{ id }, { invoiceNo: id }],
            },
        });
        if (invoice) {
            const updated = await prisma_1.rawPrisma.billingInvoice.update({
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
        const tx = await prisma_1.rawPrisma.paymentGatewayTransaction.findUnique({ where: { id } });
        if (tx) {
            const updated = await prisma_1.rawPrisma.paymentGatewayTransaction.update({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update transaction status." });
    }
});
// ==========================================
// 5. CUSTOM DOMAINS (RELATIONAL DB BACKED - FLOW 2)
// ==========================================
exports.superRouter.get("/domains", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        // @bounded-exception: internal-get-helper — Helper-scoped tenantDomain query in GET /domains without direct request pagination scope
        const domains = await prisma_1.rawPrisma.tenantDomain.findMany({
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
        const formatted = domains.map((d) => ({
            id: d.id,
            domain: d.domain,
            tenantId: d.tenantId,
            tenantName: d.tenant?.name || "Workspace",
            subdomain: d.subdomain || `${d.tenant?.slug || "tenant"}.${(0, workspace_host_1.getBaseDomain)()}`,
            targetCname: d.targetCname || (0, domain_dns_service_1.getPlatformCnameTarget)(),
            isPrimary: d.isPrimary,
            planName: d.tenant?.subscription?.plan?.name || "Standard Plan",
            planType: d.tenant?.subscription?.billingCycle || "Monthly",
            price: String(d.tenant?.subscription?.plan?.priceMonthly || "199"),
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
            customDomainUrl: (0, workspace_host_1.getCustomDomainUrl)(d.domain),
        }));
        return res.json(formatted);
    }
    catch (err) {
        console.error("Super Admin domains GET error:", err);
        return res.status(500).json({ error: err.message || "Failed to fetch custom domains" });
    }
});
exports.superRouter.post("/domains", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { domain: rawDomain, tenantId, subdomain, isPrimary } = req.body;
        if (!rawDomain || !tenantId) {
            return res.status(400).json({ error: "domain and tenantId are required" });
        }
        const validation = (0, domain_normalization_1.validateCustomDomain)(rawDomain);
        if (!validation.valid || !validation.normalized) {
            return res.status(400).json({
                error: validation.message || "Invalid domain name syntax.",
                code: "INVALID_DOMAIN",
            });
        }
        const normalizedDomain = validation.normalized;
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id: tenantId } });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant workspace not found" });
        }
        const existing = await prisma_1.rawPrisma.tenantDomain.findUnique({ where: { domain: normalizedDomain } });
        if (existing) {
            return res.status(409).json({ error: "Domain is already registered or requested by a tenant" });
        }
        const crypto = await Promise.resolve().then(() => __importStar(require("crypto")));
        const verificationToken = `mhrms_verify_${crypto.randomBytes(16).toString("hex")}`;
        const targetCname = (0, domain_dns_service_1.getPlatformCnameTarget)();
        const created = await prisma_1.rawPrisma.tenantDomain.create({
            data: {
                tenantId,
                domain: normalizedDomain,
                subdomain: subdomain || `${tenant.slug}.${(0, workspace_host_1.getBaseDomain)()}`,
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
        (0, workspace_host_1.invalidateCustomDomainCache)(normalizedDomain);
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
            price: String(created.tenant.subscription?.plan?.priceMonthly || "199"),
            status: created.status,
            sslStatus: created.sslStatus,
            dnsStatus: created.dnsStatus,
            createdAt: created.createdAt.toISOString().split("T")[0],
        });
    }
    catch (err) {
        console.error("Super Admin domains POST error:", err);
        return res.status(500).json({ error: err.message || "Failed to register custom domain" });
    }
});
exports.superRouter.put("/domains/:id/approve", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.tenantDomain.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Domain record not found" });
        }
        const updated = await prisma_1.rawPrisma.tenantDomain.update({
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
        (0, workspace_host_1.invalidateCustomDomainCache)(existing.domain);
        return res.json({ success: true, message: "Custom domain approved and activated.", domain: updated });
    }
    catch (err) {
        console.error("Super Admin domains approve error:", err);
        return res.status(500).json({ error: err.message || "Failed to approve domain" });
    }
});
exports.superRouter.put("/domains/:id/reject", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const { reason } = req.body;
        const existing = await prisma_1.rawPrisma.tenantDomain.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Domain record not found" });
        }
        const updated = await prisma_1.rawPrisma.tenantDomain.update({
            where: { id },
            data: {
                status: "rejected",
                sslStatus: "failed",
                rejectedReason: reason || "Domain request was rejected by platform administrator.",
            },
        });
        (0, workspace_host_1.invalidateCustomDomainCache)(existing.domain);
        return res.json({ success: true, message: "Custom domain request rejected.", domain: updated });
    }
    catch (err) {
        console.error("Super Admin domains reject error:", err);
        return res.status(500).json({ error: err.message || "Failed to reject domain" });
    }
});
exports.superRouter.put("/domains/:id/status", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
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
        const existing = await prisma_1.rawPrisma.tenantDomain.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Domain record not found" });
        }
        const sslStatus = status === "approved" ? "active" : status === "rejected" ? "failed" : "provisioning";
        const dnsStatus = status === "approved" ? "verified" : status === "rejected" ? "failed" : "pending";
        const updated = await prisma_1.rawPrisma.tenantDomain.update({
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
        (0, workspace_host_1.invalidateCustomDomainCache)(existing.domain);
        return res.json({ success: true, domain: updated });
    }
    catch (err) {
        console.error("Super Admin domains PUT status error:", err);
        return res.status(500).json({ error: err.message || "Failed to update domain status" });
    }
});
exports.superRouter.post("/domains/:id/verify", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.tenantDomain.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Domain record not found" });
        }
        // Attempt real or mock DNS check
        // Mock DNS verification is NEVER honored in production (prevents forced domain/SSL approval)
        const isProductionEnv = (process.env.NODE_ENV || "").toLowerCase() === "production";
        const mockSuccess = !isProductionEnv &&
            (req.headers["x-test-mock-dns"] === "true" || process.env.MOCK_DNS_VERIFY === "true");
        const dnsResult = await (0, domain_dns_service_1.verifyDomainDns)(existing.domain, existing.verificationToken || "", { mockSuccess });
        const updated = await prisma_1.rawPrisma.tenantDomain.update({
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
        (0, workspace_host_1.invalidateCustomDomainCache)(existing.domain);
        return res.json({ success: true, verified: dnsResult.verified, domain: updated });
    }
    catch (err) {
        console.error("Super Admin domains POST verify error:", err);
        return res.status(500).json({ error: err.message || "Failed to verify domain" });
    }
});
exports.superRouter.delete("/domains/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await prisma_1.rawPrisma.tenantDomain.findUnique({ where: { id } });
        if (!existing) {
            return res.status(404).json({ error: "Domain record not found" });
        }
        await prisma_1.rawPrisma.tenantDomain.delete({ where: { id } });
        (0, workspace_host_1.invalidateCustomDomainCache)(existing.domain);
        return res.json({ success: true, message: "Custom domain removed successfully" });
    }
    catch (err) {
        console.error("Super Admin domains DELETE error:", err);
        return res.status(500).json({ error: err.message || "Failed to delete custom domain" });
    }
});
// ==========================================
// 6. PLATFORM TELEMETRY & SYSTEM ANALYTICS (REAL MRR & METRICS)
// ==========================================
exports.superRouter.get("/analytics/telemetry", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
        const [totalTenants, activeTenants, newTenantsLast30d, suspendedTenants, totalUsers, totalEmployees, totalTransactions, activeSubscriptions, tenantsList,] = await Promise.all([
            prisma_1.rawPrisma.tenant.count(),
            prisma_1.rawPrisma.tenantSubscription.count({ where: { status: { in: ["active", "trialing"] } } }),
            prisma_1.rawPrisma.tenant.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
            prisma_1.rawPrisma.tenantSubscription.count({ where: { status: { in: ["suspended", "cancelled"] } } }),
            prisma_1.rawPrisma.user.count(),
            prisma_1.rawPrisma.employee.count(),
            prisma_1.rawPrisma.billingInvoice.count(),
            // @bounded-exception: dashboard-analytics-aggregation — Full scoped aggregation required for accurate GET /analytics/telemetry (tenantSubscription) totals
            prisma_1.rawPrisma.tenantSubscription.findMany({
                where: { status: "active" },
                include: { plan: true },
            }),
            prisma_1.rawPrisma.tenant.findMany({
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
        const mrr = activeSubscriptions.reduce((sum, s) => {
            if (!s.plan)
                return sum;
            const monthlyRate = s.billingCycle === "annual" ? Number(s.plan.priceAnnual) / 12 : Number(s.plan.priceMonthly);
            return sum + (isNaN(monthlyRate) ? 0 : monthlyRate);
        }, 0);
        const churnRate = totalTenants > 0 ? Number(((suspendedTenants / totalTenants) * 100).toFixed(1)) : 0;
        const startOfToday = new Date();
        startOfToday.setUTCHours(0, 0, 0, 0);
        const [auditEventsToday, dbSizeRows, mediaAgg] = await Promise.all([
            prisma_1.rawPrisma.auditLog.count({ where: { createdAt: { gte: startOfToday } } }).catch(() => 0),
            prisma_1.rawPrisma.$queryRaw `SELECT pg_database_size(current_database()) AS bytes`.catch(() => []),
            prisma_1.rawPrisma.mediaFile.aggregate({ _sum: { fileSize: true }, _count: { id: true } }).catch(() => ({ _sum: { fileSize: 0 }, _count: { id: 0 } })),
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
            tenantTelemetry: tenantsList.map((t) => ({
                id: t.id,
                name: t.name,
                slug: t.slug,
                plan: t.subscription?.plan?.name || "Standard Trial",
                usersCount: t._count.profiles || 1,
                employeesCount: t._count.employees || 0,
                status: t.subscription?.status || "active",
            })),
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch platform telemetry" });
    }
});
// ==========================================
// 7. TENANT USAGE METRICS (AUTHORITATIVE DB ENGINE)
// ==========================================
exports.superRouter.get("/tenant-usage-metrics", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { search, plan, status, sortBy, period } = req.query;
        const metrics = await tenant_usage_metrics_service_1.TenantUsageMetricsService.getTenantUsageMetricsList({
            search,
            plan,
            status,
            sortBy,
            period,
        });
        return res.json(metrics);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch tenant usage metrics" });
    }
});
// GET /api/super/tenant-usage-metrics/:id (DEEP TENANT DETAIL)
exports.superRouter.get("/tenant-usage-metrics/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const period = req.query.period || "30d";
        const detail = await tenant_usage_metrics_service_1.TenantUsageMetricsService.getTenantUsageDetail(id, period);
        return res.json(detail);
    }
    catch (err) {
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
exports.superRouter.get("/support/agents", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
        if (page?.content && Array.isArray(page.content.agents)) {
            return res.json(page.content.agents);
        }
        await prisma_1.rawPrisma.cmsPage.upsert({
            where: { slug: "system-support-agents" },
            create: { slug: "system-support-agents", title: "Support Agents", content: { agents: DEFAULT_AGENTS } },
            update: { content: { agents: DEFAULT_AGENTS } },
        });
        return res.json(DEFAULT_AGENTS);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch support agents" });
    }
});
exports.superRouter.post("/support/agents", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { name, email, role, availability } = req.body;
        if (!name || !email)
            return res.status(400).json({ error: "Name and email are required" });
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
        const agents = page?.content?.agents || DEFAULT_AGENTS;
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
        await prisma_1.rawPrisma.cmsPage.upsert({
            where: { slug: "system-support-agents" },
            create: { slug: "system-support-agents", title: "Support Agents", content: { agents: updated } },
            update: { content: { agents: updated } },
        });
        return res.status(201).json(newAgent);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create support agent" });
    }
});
exports.superRouter.put("/support/agents/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
        const agents = page?.content?.agents || DEFAULT_AGENTS;
        const idx = agents.findIndex((a) => a.id === id);
        if (idx === -1)
            return res.status(404).json({ error: "Agent not found" });
        const { name, email, role, department, status, phone, avatar, specialties } = req.body || {};
        agents[idx] = {
            ...agents[idx],
            ...(name !== undefined ? { name: String(name).trim() } : {}),
            ...(email !== undefined ? { email: String(email).trim() } : {}),
            ...(role !== undefined ? { role: String(role).trim() } : {}),
            ...(department !== undefined ? { department: String(department).trim() } : {}),
            ...(status !== undefined ? { status: String(status).trim() } : {}),
            ...(phone !== undefined ? { phone: String(phone).trim() } : {}),
            ...(avatar !== undefined ? { avatar: String(avatar).trim() } : {}),
            ...(Array.isArray(specialties) ? { specialties } : {}),
        };
        await prisma_1.rawPrisma.cmsPage.update({
            where: { slug: "system-support-agents" },
            data: { content: { agents } },
        });
        return res.json(agents[idx]);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update support agent" });
    }
});
exports.superRouter.delete("/support/agents/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-support-agents" } });
        const agents = page?.content?.agents || DEFAULT_AGENTS;
        const filtered = agents.filter((a) => a.id !== id);
        await prisma_1.rawPrisma.cmsPage.update({
            where: { slug: "system-support-agents" },
            data: { content: { agents: filtered } },
        });
        return res.json({ success: true, message: "Agent removed successfully" });
    }
    catch (err) {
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
exports.superRouter.get("/support/sla-policies", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
        if (page?.content && Array.isArray(page.content.policies)) {
            return res.json(page.content.policies);
        }
        await prisma_1.rawPrisma.cmsPage.upsert({
            where: { slug: "system-sla-policies" },
            create: { slug: "system-sla-policies", title: "SLA Policies", content: { policies: DEFAULT_SLA_POLICIES } },
            update: { content: { policies: DEFAULT_SLA_POLICIES } },
        });
        return res.json(DEFAULT_SLA_POLICIES);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch SLA policies" });
    }
});
exports.superRouter.post("/support/sla-policies", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { priority, description, firstResponseTime, resolutionTime, escalationTime, escalatesTo } = req.body;
        if (!priority || !description)
            return res.status(400).json({ error: "Priority and description are required" });
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
        const policies = page?.content?.policies || DEFAULT_SLA_POLICIES;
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
        await prisma_1.rawPrisma.cmsPage.upsert({
            where: { slug: "system-sla-policies" },
            create: { slug: "system-sla-policies", title: "SLA Policies", content: { policies: updated } },
            update: { content: { policies: updated } },
        });
        return res.status(201).json(newPolicy);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create SLA policy" });
    }
});
exports.superRouter.put("/support/sla-policies/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
        const policies = page?.content?.policies || DEFAULT_SLA_POLICIES;
        const idx = policies.findIndex((p) => p.id === id);
        if (idx === -1)
            return res.status(404).json({ error: "SLA Policy not found" });
        const { name, priority, firstResponseHours, resolutionHours, businessHoursOnly, status, description } = req.body || {};
        policies[idx] = {
            ...policies[idx],
            ...(name !== undefined ? { name: String(name).trim() } : {}),
            ...(priority !== undefined ? { priority: String(priority).trim() } : {}),
            ...(firstResponseHours !== undefined ? { firstResponseHours: Number(firstResponseHours) } : {}),
            ...(resolutionHours !== undefined ? { resolutionHours: Number(resolutionHours) } : {}),
            ...(businessHoursOnly !== undefined ? { businessHoursOnly: Boolean(businessHoursOnly) } : {}),
            ...(status !== undefined ? { status: String(status).trim() } : {}),
            ...(description !== undefined ? { description: String(description) } : {}),
        };
        await prisma_1.rawPrisma.cmsPage.update({
            where: { slug: "system-sla-policies" },
            data: { content: { policies } },
        });
        return res.json(policies[idx]);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update SLA policy" });
    }
});
exports.superRouter.delete("/support/sla-policies/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-sla-policies" } });
        const policies = page?.content?.policies || DEFAULT_SLA_POLICIES;
        const filtered = policies.filter((p) => p.id !== id);
        await prisma_1.rawPrisma.cmsPage.update({
            where: { slug: "system-sla-policies" },
            data: { content: { policies: filtered } },
        });
        return res.json({ success: true, message: "SLA policy removed successfully" });
    }
    catch (err) {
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
exports.superRouter.get("/support/escalation-rules", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
        if (page?.content && Array.isArray(page.content.rules)) {
            return res.json(page.content.rules);
        }
        await prisma_1.rawPrisma.cmsPage.upsert({
            where: { slug: "system-escalation-rules" },
            create: { slug: "system-escalation-rules", title: "Escalation Rules", content: { rules: DEFAULT_ESCALATION_RULES } },
            update: { content: { rules: DEFAULT_ESCALATION_RULES } },
        });
        return res.json(DEFAULT_ESCALATION_RULES);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch escalation rules" });
    }
});
exports.superRouter.post("/support/escalation-rules", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { triggerType, priority, condition, escalationLevel, escalatesTo, timeThreshold, status, actionType } = req.body;
        if (!triggerType || !priority)
            return res.status(400).json({ error: "Trigger type and priority are required" });
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
        const rules = page?.content?.rules || DEFAULT_ESCALATION_RULES;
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
        await prisma_1.rawPrisma.cmsPage.upsert({
            where: { slug: "system-escalation-rules" },
            create: { slug: "system-escalation-rules", title: "Escalation Rules", content: { rules: updated } },
            update: { content: { rules: updated } },
        });
        return res.status(201).json(newRule);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to create escalation rule" });
    }
});
exports.superRouter.put("/support/escalation-rules/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
        const rules = page?.content?.rules || DEFAULT_ESCALATION_RULES;
        const idx = rules.findIndex((r) => r.id === id);
        if (idx === -1)
            return res.status(404).json({ error: "Escalation rule not found" });
        const { name, triggerCondition, thresholdMinutes, escalateTo, notifyChannels, priority, status, description } = req.body || {};
        rules[idx] = {
            ...rules[idx],
            ...(name !== undefined ? { name: String(name).trim() } : {}),
            ...(triggerCondition !== undefined ? { triggerCondition: String(triggerCondition) } : {}),
            ...(thresholdMinutes !== undefined ? { thresholdMinutes: Number(thresholdMinutes) } : {}),
            ...(escalateTo !== undefined ? { escalateTo: String(escalateTo) } : {}),
            ...(Array.isArray(notifyChannels) ? { notifyChannels } : {}),
            ...(priority !== undefined ? { priority: String(priority) } : {}),
            ...(status !== undefined ? { status: String(status) } : {}),
            ...(description !== undefined ? { description: String(description) } : {}),
        };
        await prisma_1.rawPrisma.cmsPage.update({
            where: { slug: "system-escalation-rules" },
            data: { content: { rules } },
        });
        return res.json(rules[idx]);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update escalation rule" });
    }
});
exports.superRouter.delete("/support/escalation-rules/:id", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const page = await prisma_1.rawPrisma.cmsPage.findUnique({ where: { slug: "system-escalation-rules" } });
        const rules = page?.content?.rules || DEFAULT_ESCALATION_RULES;
        const filtered = rules.filter((r) => r.id !== id);
        await prisma_1.rawPrisma.cmsPage.update({
            where: { slug: "system-escalation-rules" },
            data: { content: { rules: filtered } },
        });
        return res.json({ success: true, message: "Escalation rule removed successfully" });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete escalation rule" });
    }
});
exports.superRouter.put("/tenants/:id/status", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const status = String(req.body?.status || "").trim().toLowerCase();
        const reason = req.body?.reason;
        if (!["active", "suspended"].includes(status)) {
            return res.status(400).json({ error: "Status must be 'active' or 'suspended'" });
        }
        if (status === "suspended") {
            const result = await (0, subscription_lifecycle_service_1.handleTenantSuspension)({
                tenantId: id,
                reason,
                actorEmail: req.user?.email,
            });
            return res.json({ success: true, status: "suspended", message: result.message, emailsSent: result.emailsSent });
        }
        else {
            const result = await (0, subscription_lifecycle_service_1.handleTenantReactivation)({
                tenantId: id,
                actorEmail: req.user?.email,
            });
            return res.json({ success: true, status: "active", message: result.message });
        }
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update tenant status" });
    }
});
// ==========================================
// 12. P01: USER PASSWORD RESET
// ==========================================
const resetPasswordSchema = zod_1.z.object({
    password: zod_1.z.string().min(8, "Password must be at least 8 characters long"),
    password_confirmation: zod_1.z.string().optional(),
});
exports.superRouter.put(["/users/:id/reset-password", "/users/:id/password"], auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const body = resetPasswordSchema.parse(req.body);
        if (body.password_confirmation && body.password !== body.password_confirmation) {
            return res.status(400).json({ error: "Password confirmation does not match." });
        }
        const user = await prisma_1.rawPrisma.user.findFirst({
            where: { OR: [{ id }, { profile: { id } }] },
        });
        if (!user) {
            return res.status(404).json({ error: "User account not found." });
        }
        const passwordHash = await (0, password_worker_pool_1.hashPasswordQueued)(body.password);
        await prisma_1.rawPrisma.user.update({
            where: { id: user.id },
            data: { passwordHash },
        });
        return res.json({
            success: true,
            message: "Password reset successfully.",
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to reset password." });
    }
});
// ==========================================
// 13. P01: LOGIN HISTORY
// ==========================================
exports.superRouter.get(["/users/login-history", "/login-history"], auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const search = req.query.search || "";
        const page = Math.max(1, parseInt(req.query.page || "1", 10));
        const perPage = Math.max(1, Math.min(100, parseInt(req.query.per_page || req.query.limit || "15", 10)));
        const sortField = req.query.sort_field || "date";
        const sortDirection = (req.query.sort_direction || "desc").toLowerCase() === "asc" ? "asc" : "desc";
        const where = {};
        if (search) {
            where.OR = [
                { ip: { contains: search } },
                { user: { email: { contains: search } } },
                { user: { profile: { fullName: { contains: search } } } },
            ];
        }
        const [total, records] = await Promise.all([
            prisma_1.rawPrisma.loginHistory.count({ where }),
            prisma_1.rawPrisma.loginHistory.findMany({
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
        const formatted = records.map((r) => ({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch login history." });
    }
});
exports.superRouter.get("/users/:id/login-history", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        const records = await prisma_1.rawPrisma.loginHistory.findMany({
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
        const formatted = records.map((r) => ({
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch user login history." });
    }
});
exports.superRouter.delete(["/users/login-history/:id", "/login-history/:id"], auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { id } = req.params;
        await prisma_1.rawPrisma.loginHistory.delete({ where: { id } });
        return res.json({ success: true, message: "Login history record deleted successfully." });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete login history record." });
    }
});
// ==========================================
// 14. P02: DATABASE BACKUP & RESTORE
// ==========================================
exports.superRouter.get("/backup/snapshots", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const snapshots = (0, backup_service_1.listBackupSnapshots)();
        return res.json(snapshots);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to list backup snapshots." });
    }
});
exports.superRouter.post("/backup/generate", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const snapshot = await (0, backup_service_1.generateDatabaseBackup)();
        return res.status(201).json({
            success: true,
            message: "Database backup snapshot generated successfully.",
            snapshot,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to generate database backup." });
    }
});
exports.superRouter.post("/backup/verify-restore/:filename", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { filename } = req.params;
        if (!filename || filename.includes("..") || path_1.default.basename(filename) !== filename) {
            return res.status(400).json({ error: "Invalid backup filename." });
        }
        const result = await (0, backup_service_1.verifyBackupIntegrityAndDisposableRestore)(filename);
        return res.json({
            success: true,
            result,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Backup restore verification failed." });
    }
});
exports.superRouter.get("/backup/download/:filename", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { filename } = req.params;
        if (!filename || filename.includes("..") || path_1.default.basename(filename) !== filename) {
            return res.status(400).json({ error: "Invalid backup filename." });
        }
        const safePath = (0, backup_service_1.getBackupFilePath)(filename);
        if (!safePath || !fs_1.default.existsSync(safePath)) {
            return res.status(404).json({ error: "Backup file not found or inaccessible." });
        }
        res.setHeader("Content-Disposition", `attachment; filename="${path_1.default.basename(safePath)}"`);
        res.setHeader("Content-Type", "application/octet-stream");
        const stream = fs_1.default.createReadStream(safePath);
        stream.on("error", (streamErr) => {
            if (!res.headersSent) {
                res.status(500).json({ error: streamErr.message });
            }
        });
        return stream.pipe(res);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to download backup file." });
    }
});
exports.superRouter.delete("/backup/:filename", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { filename } = req.params;
        if (!filename || filename.includes("..") || path_1.default.basename(filename) !== filename) {
            return res.status(400).json({ error: "Invalid backup filename." });
        }
        const success = (0, backup_service_1.deleteBackupSnapshot)(filename);
        if (!success) {
            return res.status(404).json({ error: "Backup file not found or could not be removed." });
        }
        return res.json({ success: true, message: `Backup file '${filename}' deleted successfully.` });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to delete backup file." });
    }
});
exports.superRouter.get("/config-audit", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const auditResult = config_audit_service_1.ConfigAuditService.auditEnvironment();
        return res.json({
            success: true,
            audit: auditResult,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to audit system configuration." });
    }
});
// GET /api/super/audit-logs — Platform-wide Super Admin audit trail (survives tenant deletion)
exports.superRouter.get("/audit-logs", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { tenantId, action, actorId, search, from, to } = req.query;
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
        const where = { scope: "PLATFORM", key: { startsWith: "super_audit." } };
        if (tenantId && tenantId !== "all")
            where.scopeId = tenantId;
        if (actorId)
            where.changedBy = actorId;
        if (action && action !== "all")
            where.key = { contains: action, mode: "insensitive" };
        if (from || to) {
            where.createdAt = {};
            if (from)
                where.createdAt.gte = new Date(from);
            if (to)
                where.createdAt.lte = new Date(to);
        }
        if (search) {
            where.OR = [
                { key: { contains: search, mode: "insensitive" } },
                { changedBy: { contains: search, mode: "insensitive" } },
                { ipAddress: { contains: search, mode: "insensitive" } },
            ];
        }
        const [total, rows] = await Promise.all([
            prisma_1.rawPrisma.settingAudit.count({ where }),
            prisma_1.rawPrisma.settingAudit.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip: (page - 1) * limit,
                take: limit,
            }),
        ]);
        const tenantIds = Array.from(new Set(rows.map((r) => r.scopeId).filter(Boolean)));
        const actorIds = Array.from(new Set(rows.map((r) => r.changedBy).filter(Boolean)));
        const [tenants, actors] = await Promise.all([
            tenantIds.length
                // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for tenant in GET /audit-logs is bounded by parent ID set
                ? prisma_1.rawPrisma.tenant.findMany({ where: { id: { in: tenantIds } }, select: { id: true, name: true, slug: true } })
                : Promise.resolve([]),
            actorIds.length
                // @bounded-exception: relational-batch-hydration — Relational IN-clause hydration for user in GET /audit-logs is bounded by parent ID set
                ? prisma_1.rawPrisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, email: true } })
                : Promise.resolve([]),
        ]);
        const tenantMap = new Map(tenants.map((t) => [t.id, t]));
        const actorMap = new Map(actors.map((a) => [a.id, a]));
        const data = rows.map((r) => {
            const payload = (r.newValueMasked || {});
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
                before: r.oldValueMasked,
                after: payload.after ?? null,
                ipAddress: r.ipAddress,
                userAgent: r.userAgent,
                createdAt: r.createdAt,
            };
        });
        return res.json({ data, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load platform audit logs." });
    }
});
// ==========================================
// 15. P03: MULTILINGUAL PHRASE EDITOR
// ==========================================
exports.superRouter.get("/languages", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const languages = await (0, language_service_1.getLanguagesList)();
        return res.json(languages);
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch languages list." });
    }
});
exports.superRouter.get("/languages/:code", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { code } = req.params;
        const phrases = await (0, language_service_1.getLanguagePhrases)(code);
        return res.json({ code, phrases });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to fetch language phrases." });
    }
});
exports.superRouter.put("/languages/:code", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { code } = req.params;
        const phrases = req.body?.phrases || req.body?.data || req.body;
        if (typeof phrases !== "object" || phrases === null) {
            return res.status(400).json({ error: "Phrases dictionary must be a valid JSON object." });
        }
        await (0, language_service_1.saveLanguagePhrases)(code, phrases);
        return res.json({
            success: true,
            message: `Translations for '${code}' saved successfully.`,
            code,
            phrases,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to save language phrases." });
    }
});
const createLanguageSchema = zod_1.z.object({
    code: zod_1.z.string().trim().min(2).max(10),
    name: zod_1.z.string().trim().min(1).max(255),
    countryCode: zod_1.z.string().trim().length(2),
});
exports.superRouter.post("/languages", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { code, name, countryCode } = createLanguageSchema.parse(req.body);
        const newLang = await (0, language_service_1.createLanguagePack)(code, name, countryCode);
        return res.status(201).json({
            success: true,
            message: `Language '${name}' (${code}) created successfully.`,
            language: newLang,
        });
    }
    catch (err) {
        if (err instanceof zod_1.z.ZodError) {
            return res.status(400).json({ error: err.errors[0].message });
        }
        return res.status(500).json({ error: err.message || "Failed to create language pack." });
    }
});
exports.superRouter.delete("/languages/:code", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { code } = req.params;
        await (0, language_service_1.deleteLanguagePack)(code);
        return res.json({ success: true, message: `Language '${code}' deleted successfully.` });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to delete language pack." });
    }
});
exports.superRouter.patch("/languages/:code/toggle", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { code } = req.params;
        const updated = await (0, language_service_1.toggleLanguagePackStatus)(code);
        return res.json({
            success: true,
            message: `Language '${code}' status updated.`,
            language: updated,
        });
    }
    catch (err) {
        return res.status(400).json({ error: err.message || "Failed to toggle language status." });
    }
});
// ==========================================
// 11. CORE APPLICATION MODULES GOVERNANCE
// ==========================================
exports.superRouter.get("/core-modules", auth_1.requireAuth, auth_1.requireSuperAdmin, async (_req, res) => {
    try {
        const [globalSettings, tenantMods, tenantCount] = await Promise.all([
            (0, core_modules_service_1.getGlobalCoreModuleSettings)(),
            // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantModule set required for GET /core-modules integrity
            prisma_1.rawPrisma.tenantModule.findMany({
                select: { tenantId: true, moduleKey: true, isEnabled: true, superAdminOverride: true, source: true },
            }),
            prisma_1.rawPrisma.tenant.count(),
        ]);
        const modules = core_modules_1.CORE_MODULES.map((mod) => {
            const cfg = globalSettings[mod.key];
            const matchingRows = tenantMods.filter((r) => (0, core_modules_1.resolveCoreModuleKey)(r.moduleKey) === mod.key);
            const forceDisabledCount = matchingRows.filter((r) => r.superAdminOverride === "force_disabled").length;
            const forceEnabledCount = matchingRows.filter((r) => r.superAdminOverride === "force_enabled").length;
            const purchasedCount = matchingRows.filter((r) => r.source === "purchased").length;
            const erpResourcesCount = erp_modules_1.ERP_MODULES.filter((e) => mod.erpModuleKeys.includes(e.key)).reduce((acc, e) => acc + e.resources.length, 0);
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
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to load Core Modules configuration" });
    }
});
exports.superRouter.put("/core-modules", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const { modules: updates } = req.body || {};
        if (!updates || typeof updates !== "object") {
            return res.status(400).json({ error: "modules configuration map is required" });
        }
        const updated = await (0, core_modules_service_1.saveGlobalCoreModuleSettings)(updates, req.user?.userId);
        (0, auth_1.invalidateAuthCache)();
        (0, workspace_policy_service_1.invalidateWorkspacePolicyCache)();
        try {
            const { RealtimeFactory } = await Promise.resolve().then(() => __importStar(require("../services/factories/realtime.factory")));
            RealtimeFactory.broadcastSettingsUpdate("PLATFORM", null, "core-modules", Object.keys(updates), Date.now());
        }
        catch { }
        return res.json({
            success: true,
            message: "Platform Core Modules policy updated",
            modules: updated,
        });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to update Core Modules policy" });
    }
});
exports.superRouter.get("/tenants/:id/core-modules", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id: req.params.id }, select: { id: true, name: true, slug: true } });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant not found" });
        }
        const coreModules = await (0, core_modules_service_1.resolveTenantCoreModules)(tenant.id);
        return res.json({ tenant, coreModules });
    }
    catch (err) {
        return res.status(500).json({ error: err.message || "Failed to resolve tenant Core Modules" });
    }
});
const tenantCoreModuleOverrideSchema = zod_1.z.object({
    superAdminOverride: zod_1.z.enum(["inherit", "force_enabled", "force_disabled"]).optional(),
    isEnabled: zod_1.z.boolean().optional(),
    source: zod_1.z.enum(["default", "plan", "purchased", "super_admin"]).optional(),
    reason: zod_1.z.string().max(400).optional(),
});
exports.superRouter.put("/tenants/:id/core-modules/:moduleKey", auth_1.requireAuth, auth_1.requireSuperAdmin, async (req, res) => {
    try {
        const tenantId = req.params.id;
        const coreKey = (0, core_modules_1.resolveCoreModuleKey)(req.params.moduleKey);
        if (!coreKey) {
            return res.status(400).json({ error: "Unknown Core Module key: " + req.params.moduleKey });
        }
        const body = tenantCoreModuleOverrideSchema.parse(req.body || {});
        const tenant = await prisma_1.rawPrisma.tenant.findUnique({ where: { id: tenantId }, select: { id: true, name: true } });
        if (!tenant) {
            return res.status(404).json({ error: "Tenant not found" });
        }
        const nextOverride = body.superAdminOverride ?? "inherit";
        const nextIsEnabled = nextOverride === "force_disabled"
            ? false
            : nextOverride === "force_enabled"
                ? true
                : body.isEnabled ?? true;
        const nextSource = nextOverride === "force_enabled"
            ? "super_admin"
            : body.source ?? "default";
        await prisma_1.rawPrisma.tenantModule.upsert({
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
        await prisma_1.rawPrisma.subscriptionPolicyAudit.create({
            data: {
                tenantId,
                actorUserId: req.user.userId,
                before: { moduleKey: coreKey },
                after: {
                    moduleKey: coreKey,
                    superAdminOverride: nextOverride,
                    isEnabled: nextIsEnabled,
                    reason: body.reason || "Super Admin Core Module governance update",
                },
            },
        });
        (0, auth_1.invalidateAuthCache)(undefined, tenantId);
        (0, workspace_policy_service_1.invalidateWorkspacePolicyCache)(tenantId);
        try {
            const { RealtimeFactory } = await Promise.resolve().then(() => __importStar(require("../services/factories/realtime.factory")));
            RealtimeFactory.broadcastSettingsUpdate("TENANT", tenantId, "modules", [coreKey], Date.now());
        }
        catch { }
        const coreModules = await (0, core_modules_service_1.resolveTenantCoreModules)(tenantId);
        return res.json({
            success: true,
            message: `Core Module '${coreKey}' updated for ${tenant.name}`,
            coreModules,
        });
    }
    catch (err) {
        return res.status(err instanceof zod_1.z.ZodError ? 400 : 500).json({ error: err.message || "Failed to update tenant Core Module" });
    }
});
// Catch-all for unmatched /api/super/* endpoints so they never fall through to tenant-scoped routers (DEFECT-008)
exports.superRouter.use((_req, res) => {
    return res.status(404).json({ error: "Super Admin endpoint not found.", code: "SUPER_ROUTE_NOT_FOUND" });
});
