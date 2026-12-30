"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.platformGlobalNotificationsRouter = exports.superGlobalNotificationsRouter = void 0;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const multer_1 = __importDefault(require("multer"));
const express_1 = require("express");
const zod_1 = require("zod");
const prisma_1 = require("../prisma");
const auth_1 = require("../middleware/auth");
const super_audit_1 = require("../lib/super-audit");
const media_service_1 = require("../services/media/media.service");
const audience_resolver_service_1 = require("../services/global-notifications/audience-resolver.service");
const global_notification_queue_service_1 = require("../services/global-notifications/global-notification-queue.service");
const global_notification_service_1 = require("../services/global-notifications/global-notification.service");
const notification_service_1 = require("../services/notification.service");
const types_1 = require("../services/global-notifications/types");
exports.superGlobalNotificationsRouter = (0, express_1.Router)();
exports.platformGlobalNotificationsRouter = (0, express_1.Router)();
exports.superGlobalNotificationsRouter.use(auth_1.requireAuth, auth_1.requireSuperAdmin, (0, super_audit_1.superAuditMiddleware)("global-notifications"));
exports.platformGlobalNotificationsRouter.use(auth_1.requireAuth);
const imageUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 6 * 1024 * 1024 },
});
const attachmentUpload = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024 },
});
// Simple per-superadmin write rate guard (prevents accidental double-fire global storms)
const publishRateBuckets = new Map();
function checkPublishRateLimit(actorId, limitPerMin = 20) {
    const now = Date.now();
    const windowMs = 60_000;
    const recent = (publishRateBuckets.get(actorId) || []).filter((t) => now - t < windowMs);
    if (recent.length >= limitPerMin)
        return false;
    recent.push(now);
    publishRateBuckets.set(actorId, recent);
    return true;
}
function escapeCsvCell(val) {
    const s = val === null || val === undefined ? "" : String(val);
    // Prevent CSV formula injection (=, +, -, @)
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    if (safe.includes(",") || safe.includes('"') || safe.includes("\n")) {
        return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
}
// ═══════════════════════════════════════════════════════════════════════════
// SUPER ADMIN GLOBAL NOTIFICATION ROUTES
// ═══════════════════════════════════════════════════════════════════════════
// GET /overview — 12 Dashboard KPIs + Channel Health + Recent Campaigns
exports.superGlobalNotificationsRouter.get("/overview", async (_req, res) => {
    try {
        const data = await global_notification_service_1.GlobalNotificationService.getDashboardOverview();
        return res.json({ success: true, data });
    }
    catch (err) {
        console.error("[GlobalNotifications] Overview error:", err);
        return res.status(500).json({ success: false, error: err?.message || "Failed to load overview" });
    }
});
// GET /targeting-catalog — Tenants, Plans, RBAC Roles, Departments, Branches
exports.superGlobalNotificationsRouter.get("/targeting-catalog", async (req, res) => {
    try {
        const tenantId = typeof req.query.tenantId === "string" && req.query.tenantId !== "all" ? req.query.tenantId : undefined;
        const data = await audience_resolver_service_1.AudienceResolverService.getTargetingCatalog(tenantId);
        return res.json({ success: true, data });
    }
    catch (err) {
        console.error("[GlobalNotifications] Catalog error:", err);
        return res.status(500).json({ success: false, error: "Failed to load targeting catalog" });
    }
});
// GET /search-users — Search individual users across tenants
exports.superGlobalNotificationsRouter.get("/search-users", async (req, res) => {
    try {
        const users = await audience_resolver_service_1.AudienceResolverService.searchUsers({
            query: typeof req.query.q === "string" ? req.query.q : "",
            tenantId: typeof req.query.tenantId === "string" && req.query.tenantId !== "all"
                ? req.query.tenantId
                : undefined,
            role: typeof req.query.role === "string" ? req.query.role : undefined,
            limit: req.query.limit ? Number(req.query.limit) : 25,
        });
        return res.json({ success: true, data: { users } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to search users" });
    }
});
// POST /preview-recipients — Server-resolved recipient preview before publishing
exports.superGlobalNotificationsRouter.post("/preview-recipients", async (req, res) => {
    try {
        const parsed = types_1.audienceSelectionSchema.safeParse(req.body?.audience || req.body || {});
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                error: parsed.error.issues[0]?.message || "Invalid audience configuration",
            });
        }
        const preview = await audience_resolver_service_1.AudienceResolverService.previewAudience({
            mode: parsed.data.mode || "global_all_tenants",
            ...parsed.data,
        });
        return res.json({ success: true, data: preview });
    }
    catch (err) {
        console.error("[GlobalNotifications] Preview error:", err);
        return res.status(500).json({ success: false, error: err?.message || "Failed to preview recipients" });
    }
});
// POST /upload-image — Secure image upload (JPG/JPEG/PNG/WebP, 6MB max, magic-byte checked)
exports.superGlobalNotificationsRouter.post("/upload-image", imageUpload.single("image"), async (req, res) => {
    try {
        const file = req.file;
        if (!file || !file.buffer || file.buffer.length === 0) {
            return res.status(400).json({ success: false, error: "Image file is required." });
        }
        const validation = media_service_1.MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
        if (!validation.isValid) {
            return res.status(400).json({
                success: false,
                error: validation.error || "Only valid PNG, JPG, JPEG, or WebP images up to 6MB are supported.",
            });
        }
        const ext = validation.extension || "png";
        const fileName = `gn-${Date.now()}-${crypto_1.default.randomBytes(6).toString("hex")}.${ext}`;
        const relPath = `platform/broadcasts/${fileName}`;
        const absPath = path_1.default.join((0, media_service_1.getUploadsRoot)(), "platform", "broadcasts", fileName);
        try {
            fs_1.default.mkdirSync(path_1.default.dirname(absPath), { recursive: true });
            fs_1.default.writeFileSync(absPath, file.buffer);
        }
        catch {
            // Serverless read-only FS fallback handled by persistRelativeMediaBlob below
        }
        await media_service_1.MediaService.persistRelativeMediaBlob(relPath, file.buffer, validation.mimeType || file.mimetype);
        return res.status(201).json({
            success: true,
            data: {
                imageUrl: `/uploads/${relPath}`,
                storageKey: relPath,
                mimeType: validation.mimeType || file.mimetype,
                sizeBytes: file.buffer.length,
            },
        });
    }
    catch (err) {
        console.error("[GlobalNotifications] Upload image error:", err);
        return res.status(500).json({ success: false, error: err?.message || "Failed to upload image" });
    }
});
// POST /upload-attachment — Optional document/image attachment (PDF/PNG/JPG/WebP, 8MB max)
exports.superGlobalNotificationsRouter.post("/upload-attachment", attachmentUpload.single("file"), async (req, res) => {
    try {
        const file = req.file;
        if (!file || !file.buffer || file.buffer.length === 0) {
            return res.status(400).json({ success: false, error: "Attachment file is required." });
        }
        const isPdf = file.mimetype === "application/pdf" &&
            file.buffer.slice(0, 4).toString("ascii") === "%PDF";
        let ext = "pdf";
        let mime = "application/pdf";
        if (!isPdf) {
            const imgCheck = media_service_1.MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
            if (!imgCheck.isValid) {
                return res.status(400).json({
                    success: false,
                    error: "Only PDF, PNG, JPG, JPEG, or WebP attachments up to 8MB are allowed.",
                });
            }
            ext = imgCheck.extension || "png";
            mime = imgCheck.mimeType || file.mimetype;
        }
        const fileName = `att-${Date.now()}-${crypto_1.default.randomBytes(6).toString("hex")}.${ext}`;
        const relPath = `platform/broadcasts/${fileName}`;
        const absPath = path_1.default.join((0, media_service_1.getUploadsRoot)(), "platform", "broadcasts", fileName);
        try {
            fs_1.default.mkdirSync(path_1.default.dirname(absPath), { recursive: true });
            fs_1.default.writeFileSync(absPath, file.buffer);
        }
        catch {
            // DB blob fallback
        }
        await media_service_1.MediaService.persistRelativeMediaBlob(relPath, file.buffer, mime);
        return res.status(201).json({
            success: true,
            data: {
                url: `/uploads/${relPath}`,
                fileName: path_1.default.basename(file.originalname || fileName).slice(0, 180),
                mimeType: mime,
                sizeBytes: file.buffer.length,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to upload attachment" });
    }
});
// GET /settings/channel-health — Live provider diagnostics (never fakes configured channels)
exports.superGlobalNotificationsRouter.get("/settings/channel-health", async (_req, res) => {
    try {
        return res.json({
            success: true,
            data: global_notification_queue_service_1.GlobalNotificationQueueService.getChannelHealth(),
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to inspect channels" });
    }
});
// GET /reports/deliveries — Delivery Analytics & Detailed Report
exports.superGlobalNotificationsRouter.get("/reports/deliveries", async (req, res) => {
    try {
        const data = await global_notification_service_1.GlobalNotificationService.getDeliveryReport({
            notificationId: typeof req.query.notificationId === "string" ? req.query.notificationId : undefined,
            tenantId: typeof req.query.tenantId === "string" ? req.query.tenantId : undefined,
            channel: typeof req.query.channel === "string" ? req.query.channel : undefined,
            status: typeof req.query.status === "string" ? req.query.status : undefined,
            priority: typeof req.query.priority === "string" ? req.query.priority : undefined,
            userRole: typeof req.query.userRole === "string" ? req.query.userRole : undefined,
            dateFrom: typeof req.query.dateFrom === "string" ? req.query.dateFrom : undefined,
            dateTo: typeof req.query.dateTo === "string" ? req.query.dateTo : undefined,
            page: req.query.page ? Number(req.query.page) : 1,
            limit: req.query.limit ? Number(req.query.limit) : 25,
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        console.error("[GlobalNotifications] Delivery report error:", err);
        return res.status(500).json({ success: false, error: err?.message || "Failed to fetch delivery report" });
    }
});
// GET /reports/deliveries/export — Secure CSV export
exports.superGlobalNotificationsRouter.get("/reports/deliveries/export", async (req, res) => {
    try {
        const report = await global_notification_service_1.GlobalNotificationService.getDeliveryReport({
            notificationId: typeof req.query.notificationId === "string" ? req.query.notificationId : undefined,
            tenantId: typeof req.query.tenantId === "string" ? req.query.tenantId : undefined,
            channel: typeof req.query.channel === "string" ? req.query.channel : undefined,
            status: typeof req.query.status === "string" ? req.query.status : undefined,
            priority: typeof req.query.priority === "string" ? req.query.priority : undefined,
            userRole: typeof req.query.userRole === "string" ? req.query.userRole : undefined,
            page: 1,
            limit: 200,
        });
        const headers = [
            "Notification",
            "Category",
            "Priority",
            "Tenant",
            "Recipient",
            "Email",
            "Role",
            "Channel",
            "Provider",
            "Platform",
            "Status",
            "Retries",
            "ReadAt",
            "AcknowledgedAt",
            "FailureReason",
            "CreatedAt",
        ];
        const lines = [
            headers.join(","),
            ...report.rows.map((r) => [
                r.notificationTitle,
                r.category,
                r.priority,
                r.tenantName,
                r.recipientName,
                r.recipientEmail,
                r.userRole,
                r.channel,
                r.provider,
                r.devicePlatform,
                r.status,
                r.retryCount,
                r.readAt ? new Date(r.readAt).toISOString() : "",
                r.acknowledgedAt ? new Date(r.acknowledgedAt).toISOString() : "",
                r.failureReason || "",
                new Date(r.createdAt).toISOString(),
            ]
                .map(escapeCsvCell)
                .join(",")),
        ];
        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="global-notification-deliveries-${new Date().toISOString().slice(0, 10)}.csv"`);
        return res.send(lines.join("\n"));
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to export CSV" });
    }
});
// POST /reports/retry — Retry failed / dead-letter deliveries
exports.superGlobalNotificationsRouter.post("/reports/retry", async (req, res) => {
    try {
        const result = await global_notification_service_1.GlobalNotificationService.retryFailedDeliveries({
            notificationId: typeof req.body?.notificationId === "string" ? req.body.notificationId : undefined,
            deliveryId: typeof req.body?.deliveryId === "string" ? req.body.deliveryId : undefined,
        });
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to retry deliveries" });
    }
});
// ── TEMPLATES CRUD ──
exports.superGlobalNotificationsRouter.get("/templates", async (req, res) => {
    try {
        const templates = await global_notification_service_1.GlobalNotificationService.listTemplates({
            category: typeof req.query.category === "string" ? req.query.category : undefined,
            language: typeof req.query.language === "string" ? req.query.language : undefined,
            status: typeof req.query.status === "string" ? req.query.status : undefined,
        });
        return res.json({ success: true, data: { templates } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to list templates" });
    }
});
exports.superGlobalNotificationsRouter.post("/templates", async (req, res) => {
    try {
        const parsed = types_1.templatePayloadSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid template" });
        }
        const created = await global_notification_service_1.GlobalNotificationService.createTemplate(parsed.data, req.user.userId);
        return res.status(201).json({ success: true, data: { template: created } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to create template" });
    }
});
exports.superGlobalNotificationsRouter.patch("/templates/:id", async (req, res) => {
    try {
        const parsed = types_1.templatePayloadSchema.partial().safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid template" });
        }
        const updated = await global_notification_service_1.GlobalNotificationService.updateTemplate(req.params.id, parsed.data);
        return res.json({ success: true, data: { template: updated } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to update template" });
    }
});
exports.superGlobalNotificationsRouter.delete("/templates/:id", async (req, res) => {
    try {
        await global_notification_service_1.GlobalNotificationService.deleteTemplate(req.params.id);
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to delete template" });
    }
});
// ── WISHES SETTINGS & MANUAL SWEEP ──
exports.superGlobalNotificationsRouter.get("/wishes/settings", async (_req, res) => {
    try {
        const settings = await global_notification_service_1.GlobalNotificationService.listWishesSettings();
        return res.json({ success: true, data: { settings } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to load wishes settings" });
    }
});
exports.superGlobalNotificationsRouter.put("/wishes/settings", async (req, res) => {
    try {
        const parsed = types_1.tenantWishesSettingSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid wishes settings" });
        }
        const saved = await global_notification_service_1.GlobalNotificationService.upsertWishesSetting(parsed.data, req.user.userId);
        return res.json({ success: true, data: { setting: saved } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to save wishes settings" });
    }
});
exports.superGlobalNotificationsRouter.post("/wishes/run", async (req, res) => {
    try {
        const result = await global_notification_queue_service_1.GlobalNotificationQueueService.processAutomatedWishes({
            tenantId: typeof req.body?.tenantId === "string" ? req.body.tenantId : undefined,
            dryRun: Boolean(req.body?.dryRun),
        });
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to run wishes engine" });
    }
});
// ── NOTIFICATIONS CRUD & LIFECYCLE ──
exports.superGlobalNotificationsRouter.get("/", async (req, res) => {
    try {
        const data = await global_notification_service_1.GlobalNotificationService.listNotifications({
            status: typeof req.query.status === "string" ? req.query.status : undefined,
            category: typeof req.query.category === "string" ? req.query.category : undefined,
            priority: typeof req.query.priority === "string" ? req.query.priority : undefined,
            search: typeof req.query.search === "string" ? req.query.search : undefined,
            popupOnly: req.query.popupOnly === "true",
            maintenanceOnly: req.query.maintenanceOnly === "true",
            wishesOnly: req.query.wishesOnly === "true",
            page: req.query.page ? Number(req.query.page) : 1,
            limit: req.query.limit ? Number(req.query.limit) : 25,
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to list notifications" });
    }
});
exports.superGlobalNotificationsRouter.post("/", async (req, res) => {
    try {
        if (!checkPublishRateLimit(req.user.userId)) {
            return res.status(429).json({
                success: false,
                error: "Rate limit exceeded for notification creation. Please wait a minute.",
            });
        }
        const parsed = types_1.createGlobalNotificationSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                error: parsed.error.issues[0]?.message || "Invalid notification payload",
                issues: parsed.error.issues,
            });
        }
        const result = await global_notification_service_1.GlobalNotificationService.createNotification(parsed.data, {
            userId: req.user.userId,
            email: req.user.email || null,
        });
        return res.status(result.queued ? 202 : 201).json({
            success: true,
            message: result.queued
                ? "Notification accepted and queued for asynchronous delivery."
                : parsed.data.publishMode === "scheduled"
                    ? "Notification scheduled successfully."
                    : "Draft saved successfully.",
            data: result,
        });
    }
    catch (err) {
        console.error("[GlobalNotifications] Create error:", err);
        return res.status(500).json({ success: false, error: err?.message || "Failed to create notification" });
    }
});
exports.superGlobalNotificationsRouter.get("/:id", async (req, res) => {
    try {
        const detail = await global_notification_service_1.GlobalNotificationService.getNotificationDetails(req.params.id);
        if (!detail)
            return res.status(404).json({ success: false, error: "Notification not found" });
        return res.json({ success: true, data: detail });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to load notification" });
    }
});
exports.superGlobalNotificationsRouter.patch("/:id", async (req, res) => {
    try {
        const parsed = types_1.updateGlobalNotificationSchema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                error: parsed.error.issues[0]?.message || "Invalid update payload",
            });
        }
        const updated = await global_notification_service_1.GlobalNotificationService.updateNotification(req.params.id, parsed.data);
        if (!updated)
            return res.status(404).json({ success: false, error: "Notification not found" });
        return res.json({ success: true, data: { notification: updated } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to update notification" });
    }
});
exports.superGlobalNotificationsRouter.post("/:id/publish", async (req, res) => {
    try {
        if (!checkPublishRateLimit(req.user.userId)) {
            return res.status(429).json({ success: false, error: "Rate limit exceeded. Try again shortly." });
        }
        const updated = await global_notification_service_1.GlobalNotificationService.publishNow(req.params.id);
        if (!updated)
            return res.status(404).json({ success: false, error: "Notification not found" });
        return res.status(202).json({
            success: true,
            message: "Notification accepted and queued for asynchronous delivery.",
            data: { notification: updated },
        });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to publish notification" });
    }
});
exports.superGlobalNotificationsRouter.post("/:id/schedule", async (req, res) => {
    try {
        const schema = zod_1.z.object({
            scheduledAt: zod_1.z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid scheduledAt timestamp"),
            expiresAt: zod_1.z
                .string()
                .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid expiresAt timestamp")
                .nullable()
                .optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid schedule" });
        }
        const updated = await global_notification_service_1.GlobalNotificationService.scheduleNotification(req.params.id, parsed.data.scheduledAt, parsed.data.expiresAt);
        if (!updated)
            return res.status(404).json({ success: false, error: "Notification not found" });
        return res.json({ success: true, data: { notification: updated } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to schedule notification" });
    }
});
exports.superGlobalNotificationsRouter.post("/:id/cancel", async (req, res) => {
    try {
        const updated = await global_notification_service_1.GlobalNotificationService.cancelNotification(req.params.id);
        if (!updated)
            return res.status(404).json({ success: false, error: "Notification not found" });
        return res.json({ success: true, data: { notification: updated } });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to cancel notification" });
    }
});
exports.superGlobalNotificationsRouter.patch("/:id/maintenance-lifecycle", async (req, res) => {
    try {
        const schema = zod_1.z.object({
            lifecycleStatus: zod_1.z.enum(types_1.MAINTENANCE_LIFECYCLE_STATUSES),
            sendCompletionNotification: zod_1.z.boolean().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
            return res.status(400).json({ success: false, error: "Invalid maintenance lifecycle status" });
        }
        const result = await global_notification_service_1.GlobalNotificationService.updateMaintenanceLifecycle(req.params.id, parsed.data.lifecycleStatus, {
            sendCompletionNotification: parsed.data.sendCompletionNotification,
            actorUserId: req.user.userId,
            actorEmail: req.user.email || null,
        });
        if (!result)
            return res.status(404).json({ success: false, error: "Maintenance announcement not found" });
        return res.json({ success: true, data: result });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err?.message || "Failed to update maintenance status" });
    }
});
exports.superGlobalNotificationsRouter.delete("/:id", async (req, res) => {
    try {
        await prisma_1.rawPrisma.globalNotification.delete({ where: { id: req.params.id } });
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(404).json({ success: false, error: "Notification not found" });
    }
});
// ═══════════════════════════════════════════════════════════════════════════
// AUTHENTICATED RECIPIENT ROUTES (STRICT USER + TENANT ISOLATION)
// ═══════════════════════════════════════════════════════════════════════════
// GET /retail-alerts — Live-derived actionable retail alerts for Header Notification Bell
exports.platformGlobalNotificationsRouter.get("/retail-alerts", async (req, res) => {
    try {
        const tenantId = req.user?.tenantId;
        if (!tenantId)
            return res.json({ success: true, data: [] });
        const now = new Date();
        const soonCutoff = new Date(now.getTime() + 30 * 86400000);
        const [products, unpaidSales, openPurchases, batches] = await Promise.all([
            prisma_1.rawPrisma.product.findMany({
                where: { tenantId, isActive: true },
                include: { warehouseStocks: { select: { quantity: true } } },
                take: 300,
            }),
            prisma_1.rawPrisma.sale.count({ where: { tenantId, paymentStatus: { in: ["unpaid", "partial"] } } }),
            prisma_1.rawPrisma.purchase.count({ where: { tenantId, status: { in: ["draft", "ordered", "pending"] } } }),
            prisma_1.rawPrisma.productBatch
                .findMany({ where: { tenantId, status: "live", expiresAt: { lte: soonCutoff } }, select: { expiresAt: true }, take: 300 })
                .catch(() => []),
        ]);
        let outOfStock = 0;
        let lowStock = 0;
        for (const p of products) {
            const qty = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity || 0), 0);
            if (qty <= 0)
                outOfStock++;
            else if (qty <= (p.lowStockThreshold || 5))
                lowStock++;
        }
        const expiredBatches = batches.filter((b) => b.expiresAt && new Date(b.expiresAt) < now).length;
        const expiringBatches = batches.length - expiredBatches;
        const alerts = [];
        if (outOfStock > 0) {
            alerts.push({
                id: "retail-out-of-stock",
                type: "out_of_stock",
                severity: "critical",
                title: `${outOfStock} Out-of-Stock Product${outOfStock > 1 ? "s" : ""}`,
                message: "Immediate replenishment needed to prevent missed POS sales.",
                href: "/manage-stock?tab=low-stock",
                count: outOfStock,
            });
        }
        if (lowStock > 0) {
            alerts.push({
                id: "retail-low-stock",
                type: "low_stock",
                severity: "warning",
                title: `${lowStock} Low-Stock SKU${lowStock > 1 ? "s" : ""}`,
                message: "Stock levels have fallen at or below configured reorder alerts.",
                href: "/manage-stock?tab=low-stock",
                count: lowStock,
            });
        }
        if (expiredBatches > 0) {
            alerts.push({
                id: "retail-expired-batches",
                type: "expired_batches",
                severity: "critical",
                title: `${expiredBatches} Expired Batch${expiredBatches > 1 ? "es" : ""}`,
                message: "Review and remove expired inventory lots from active shelves.",
                href: "/manage-stock?tab=batches",
                count: expiredBatches,
            });
        }
        if (expiringBatches > 0) {
            alerts.push({
                id: "retail-expiring-batches",
                type: "expiring_batches",
                severity: "warning",
                title: `${expiringBatches} Batch${expiringBatches > 1 ? "es" : ""} Expiring Within 30 Days`,
                message: "Prioritize FEFO sell-through or promotional clearance.",
                href: "/manage-stock?tab=batches",
                count: expiringBatches,
            });
        }
        if (unpaidSales > 0) {
            alerts.push({
                id: "retail-unpaid-balances",
                type: "unpaid_sales",
                severity: "info",
                title: `${unpaidSales} Unpaid / Partial Customer Balance${unpaidSales > 1 ? "s" : ""}`,
                message: "Follow up on receivables or record incoming customer payments.",
                href: "/payment-report",
                count: unpaidSales,
            });
        }
        if (openPurchases > 0) {
            alerts.push({
                id: "retail-pending-pos",
                type: "pending_pos",
                severity: "info",
                title: `${openPurchases} Pending Purchase Order${openPurchases > 1 ? "s" : ""}`,
                message: "Review draft or awaiting-delivery supplier purchase orders.",
                href: "/purchase-orders",
                count: openPurchases,
            });
        }
        return res.json({ success: true, count: alerts.length, data: alerts });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: err.message || "Failed to load retail alerts" });
    }
});
// GET /popups/active — Server-backed active popups & banners for logged-in user (graceful 200 on missing/empty config)
exports.platformGlobalNotificationsRouter.get("/popups/active", async (req, res) => {
    try {
        const userId = req.user?.userId;
        const tenantId = req.user?.tenantId;
        if (!userId || !tenantId) {
            return res.status(200).json({
                success: true,
                popups: [],
                banners: [],
                data: { popups: [], banners: [] },
            });
        }
        const sessionStartedRaw = req.headers["x-session-started-at"] ||
            (typeof req.query.sessionStartedAt === "string" ? req.query.sessionStartedAt : undefined);
        const sessionStartedAt = sessionStartedRaw && !Number.isNaN(Date.parse(sessionStartedRaw))
            ? new Date(sessionStartedRaw)
            : null;
        const data = await global_notification_service_1.GlobalNotificationService.getActivePopupsForUser(userId, tenantId, sessionStartedAt);
        const popups = Array.isArray(data?.popups) ? data.popups : [];
        const banners = Array.isArray(data?.banners) ? data.banners : [];
        return res.status(200).json({
            success: true,
            popups,
            banners,
            data: { popups, banners },
        });
    }
    catch (err) {
        console.warn("[PlatformNotifications] Active popups graceful fallback:", err?.message || err);
        return res.status(200).json({
            success: true,
            popups: [],
            banners: [],
            data: { popups: [], banners: [] },
        });
    }
});
// GET /inbox — Unified paginated recipient inbox with search & category filters
exports.platformGlobalNotificationsRouter.get("/inbox", async (req, res) => {
    try {
        const userId = req.user.userId;
        const tenantId = req.user.tenantId;
        if (!tenantId) {
            return res.json({ success: true, data: { notifications: [], total: 0, unreadCount: 0, page: 1, limit: 25 } });
        }
        const filter = typeof req.query.filter === "string" ? req.query.filter.toLowerCase() : "all";
        const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
        const yearParam = req.query.year && req.query.year !== "ALL" ? Number(req.query.year) : null;
        const monthParam = req.query.month && req.query.month !== "ALL" ? Number(req.query.month) : null;
        const page = Math.max(Number(req.query.page || 1), 1);
        const limit = Math.min(Math.max(Number(req.query.limit || 25), 1), 100);
        const skip = (page - 1) * limit;
        const where = { tenantId, userId };
        if (filter === "unread")
            where.readAt = null;
        else if (filter === "maintenance")
            where.module = "MAINTENANCE";
        else if (filter === "wishes")
            where.module = "WISHES";
        else if (filter === "emergency")
            where.module = { in: ["SECURITY", "EMERGENCY"] };
        else if (filter === "hr")
            where.module = { in: ["HR_ANNOUNCEMENT", "LEAVE", "ATTENDANCE", "PAYROLL", "POLICY"] };
        else if (filter === "announcements")
            where.module = { in: ["PLATFORM_BROADCAST", "ANNOUNCEMENT", "SYSTEM", "POLICY"] };
        if (yearParam && !Number.isNaN(yearParam)) {
            if (monthParam && !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12) {
                const start = new Date(yearParam, monthParam - 1, 1);
                const end = new Date(yearParam, monthParam, 1);
                where.createdAt = { gte: start, lt: end };
            }
            else {
                const start = new Date(yearParam, 0, 1);
                const end = new Date(yearParam + 1, 0, 1);
                where.createdAt = { gte: start, lt: end };
            }
        }
        else if (monthParam && !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12) {
            const yr = new Date().getFullYear();
            const start = new Date(yr, monthParam - 1, 1);
            const end = new Date(yr, monthParam, 1);
            where.createdAt = { gte: start, lt: end };
        }
        if (search) {
            where.OR = [
                { title: { contains: search, mode: "insensitive" } },
                { body: { contains: search, mode: "insensitive" } },
            ];
        }
        const [items, total, unreadCount] = await Promise.all([
            prisma_1.rawPrisma.notification.findMany({
                where,
                orderBy: { createdAt: "desc" },
                skip,
                take: limit,
            }),
            prisma_1.rawPrisma.notification.count({ where }),
            prisma_1.rawPrisma.notification.count({ where: { tenantId, userId, readAt: null } }),
        ]);
        return res.json({
            success: true,
            data: {
                notifications: items,
                total,
                unreadCount,
                page,
                limit,
            },
        });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: "Failed to load inbox" });
    }
});
// DELETE /clear-read — Remove all read notifications from user's inbox
exports.platformGlobalNotificationsRouter.delete("/clear-read", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        if (!tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        await notification_service_1.NotificationService.clearRead(tenantId, req.user.userId);
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to clear read notifications" });
    }
});
// DELETE /clear-all — Remove all notifications from user's inbox
exports.platformGlobalNotificationsRouter.delete("/clear-all", async (req, res) => {
    try {
        const tenantId = req.user.tenantId;
        if (!tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        await notification_service_1.NotificationService.clearAll(tenantId, req.user.userId);
        return res.json({ success: true });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to clear notifications" });
    }
});
// GET /:id — Authenticated detail lookup (zero cross-tenant IDOR)
exports.platformGlobalNotificationsRouter.get("/:id", async (req, res) => {
    try {
        const userId = req.user.userId;
        const tenantId = req.user.tenantId;
        if (!tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        const detail = await global_notification_service_1.GlobalNotificationService.getRecipientNotificationDetail(req.params.id, userId, tenantId);
        if (!detail) {
            return res.status(404).json({ success: false, error: "Notification not found or unavailable." });
        }
        return res.json({ success: true, data: detail });
    }
    catch (err) {
        return res.status(500).json({ success: false, error: "Failed to load notification details" });
    }
});
// POST /:id/read
const handlePlatformMarkRead = async (req, res) => {
    try {
        if (!req.user.tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        const data = await global_notification_service_1.GlobalNotificationService.recordRecipientAction({
            notificationId: req.params.id,
            userId: req.user.userId,
            tenantId: req.user.tenantId,
            action: "read",
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to mark read" });
    }
};
exports.platformGlobalNotificationsRouter.post("/:id/read", handlePlatformMarkRead);
exports.platformGlobalNotificationsRouter.put("/:id/read", handlePlatformMarkRead);
// POST/PUT/PATCH /:id/unread
const handlePlatformMarkUnread = async (req, res) => {
    try {
        if (!req.user.tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        const data = await global_notification_service_1.GlobalNotificationService.recordRecipientAction({
            notificationId: req.params.id,
            userId: req.user.userId,
            tenantId: req.user.tenantId,
            action: "unread",
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to mark unread" });
    }
};
exports.platformGlobalNotificationsRouter.post("/:id/unread", handlePlatformMarkUnread);
exports.platformGlobalNotificationsRouter.put("/:id/unread", handlePlatformMarkUnread);
exports.platformGlobalNotificationsRouter.patch("/:id/unread", handlePlatformMarkUnread);
// POST /:id/acknowledge
exports.platformGlobalNotificationsRouter.post("/:id/acknowledge", async (req, res) => {
    try {
        if (!req.user.tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        const data = await global_notification_service_1.GlobalNotificationService.recordRecipientAction({
            notificationId: req.params.id,
            userId: req.user.userId,
            tenantId: req.user.tenantId,
            action: "acknowledge",
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to acknowledge" });
    }
});
// POST /:id/dismiss
exports.platformGlobalNotificationsRouter.post("/:id/dismiss", async (req, res) => {
    try {
        if (!req.user.tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        const data = await global_notification_service_1.GlobalNotificationService.recordRecipientAction({
            notificationId: req.params.id,
            userId: req.user.userId,
            tenantId: req.user.tenantId,
            action: "dismiss",
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to dismiss" });
    }
});
// POST /:id/popup-shown
exports.platformGlobalNotificationsRouter.post("/:id/popup-shown", async (req, res) => {
    try {
        if (!req.user.tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        const data = await global_notification_service_1.GlobalNotificationService.recordRecipientAction({
            notificationId: req.params.id,
            userId: req.user.userId,
            tenantId: req.user.tenantId,
            action: "popup_shown",
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to record popup display" });
    }
});
// DELETE /:id — Personal view removal
exports.platformGlobalNotificationsRouter.delete("/:id", async (req, res) => {
    try {
        if (!req.user.tenantId)
            return res.status(403).json({ success: false, error: "Tenant context required" });
        const data = await global_notification_service_1.GlobalNotificationService.recordRecipientAction({
            notificationId: req.params.id,
            userId: req.user.userId,
            tenantId: req.user.tenantId,
            action: "delete",
        });
        return res.json({ success: true, data });
    }
    catch (err) {
        return res.status(400).json({ success: false, error: err?.message || "Failed to remove notification" });
    }
});
