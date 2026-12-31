import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import { Router, Response } from "express";
import { z } from "zod";
import { rawPrisma as prisma } from "../prisma";
import { requireAuth, requireSuperAdmin, AuthRequest } from "../middleware/auth";
import { requireFinanceOrOpsGuard } from "../middleware/domain-rbac.middleware";
import { superAuditMiddleware } from "../lib/super-audit";
import { getUploadsRoot, MediaService } from "../services/media/media.service";
import { AudienceResolverService } from "../services/global-notifications/audience-resolver.service";
import { GlobalNotificationQueueService } from "../services/global-notifications/global-notification-queue.service";
import { GlobalNotificationService } from "../services/global-notifications/global-notification.service";
import { NotificationService } from "../services/notification.service";
import {
  audienceSelectionSchema,
  createGlobalNotificationSchema,
  MAINTENANCE_LIFECYCLE_STATUSES,
  templatePayloadSchema,
  tenantWishesSettingSchema,
  updateGlobalNotificationSchema,
} from "../services/global-notifications/types";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";
import { createBoundedSecurityCache } from "../lib/security-cache";

export const superGlobalNotificationsRouter = Router();
export const platformGlobalNotificationsRouter = Router();

superGlobalNotificationsRouter.use(
  requireAuth,
  requireSuperAdmin,
  superAuditMiddleware("global-notifications")
);
platformGlobalNotificationsRouter.use(requireAuth);

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
});

const attachmentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

// Bounded per-superadmin write rate guard (prevents accidental double-fire storms without unbounded Map growth)
const publishRateCache = createBoundedSecurityCache<number[]>({ namespace: "global-notifications:publish", maxKeys: 500, defaultTtlMs: 60_000 });
function checkPublishRateLimit(actorId: string, limitPerMin = 20): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const recent = (publishRateCache.get(actorId) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limitPerMin) return false;
  recent.push(now);
  publishRateCache.set(actorId, recent, windowMs);
  return true;
}

function escapeCsvCell(val: unknown): string {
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
superGlobalNotificationsRouter.get("/overview", async (_req: AuthRequest, res: Response) => {
  try {
    const data = await GlobalNotificationService.getDashboardOverview();
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error("[GlobalNotifications] Overview error:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to load overview" });
  }
});

// GET /targeting-catalog — Tenants, Plans, RBAC Roles, Departments, Branches
superGlobalNotificationsRouter.get("/targeting-catalog", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = typeof req.query.tenantId === "string" && req.query.tenantId !== "all" ? req.query.tenantId : undefined;
    const data = await AudienceResolverService.getTargetingCatalog(tenantId);
    return res.json({ success: true, data });
  } catch (err: any) {
    console.error("[GlobalNotifications] Catalog error:", err);
    return res.status(500).json({ success: false, error: "Failed to load targeting catalog" });
  }
});

// GET /search-users — Search individual users across tenants
superGlobalNotificationsRouter.get("/search-users", async (req: AuthRequest, res: Response) => {
  try {
    const users = await AudienceResolverService.searchUsers({
      query: typeof req.query.q === "string" ? req.query.q : "",
      tenantId:
        typeof req.query.tenantId === "string" && req.query.tenantId !== "all"
          ? req.query.tenantId
          : undefined,
      role: typeof req.query.role === "string" ? req.query.role : undefined,
      limit: req.query.limit ? Number(req.query.limit) : 25,
    });
    return res.json({ success: true, data: { users } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to search users" });
  }
});

// POST /preview-recipients — Server-resolved recipient preview before publishing
superGlobalNotificationsRouter.post("/preview-recipients", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = audienceSelectionSchema.safeParse(req.body?.audience || req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid audience configuration",
      });
    }
    const preview = await AudienceResolverService.previewAudience({
      mode: parsed.data.mode || "global_all_tenants",
      ...parsed.data,
    });
    return res.json({ success: true, data: preview });
  } catch (err: any) {
    console.error("[GlobalNotifications] Preview error:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to preview recipients" });
  }
});

// POST /upload-image — Secure image upload (JPG/JPEG/PNG/WebP, 6MB max, magic-byte checked)
superGlobalNotificationsRouter.post(
  "/upload-image",
  imageUpload.single("image"),
  async (req: AuthRequest, res: Response) => {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file || !file.buffer || file.buffer.length === 0) {
        return res.status(400).json({ success: false, error: "Image file is required." });
      }
      const validation = MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
      if (!validation.isValid) {
        return res.status(400).json({
          success: false,
          error: validation.error || "Only valid PNG, JPG, JPEG, or WebP images up to 6MB are supported.",
        });
      }

      const ext = validation.extension || "png";
      const fileName = `gn-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const relPath = `platform/broadcasts/${fileName}`;
      const absPath = path.join(getUploadsRoot(), "platform", "broadcasts", fileName);
      try {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, file.buffer);
      } catch {
        // Serverless read-only FS fallback handled by persistRelativeMediaBlob below
      }
      await MediaService.persistRelativeMediaBlob(relPath, file.buffer, validation.mimeType || file.mimetype);

      return res.status(201).json({
        success: true,
        data: {
          imageUrl: `/uploads/${relPath}`,
          storageKey: relPath,
          mimeType: validation.mimeType || file.mimetype,
          sizeBytes: file.buffer.length,
        },
      });
    } catch (err: any) {
      console.error("[GlobalNotifications] Upload image error:", err);
      return res.status(500).json({ success: false, error: err?.message || "Failed to upload image" });
    }
  }
);

// POST /upload-attachment — Optional document/image attachment (PDF/PNG/JPG/WebP, 8MB max)
superGlobalNotificationsRouter.post(
  "/upload-attachment",
  attachmentUpload.single("file"),
  async (req: AuthRequest, res: Response) => {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file || !file.buffer || file.buffer.length === 0) {
        return res.status(400).json({ success: false, error: "Attachment file is required." });
      }
      const isPdf =
        file.mimetype === "application/pdf" &&
        file.buffer.slice(0, 4).toString("ascii") === "%PDF";
      let ext = "pdf";
      let mime = "application/pdf";
      if (!isPdf) {
        const imgCheck = MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
        if (!imgCheck.isValid) {
          return res.status(400).json({
            success: false,
            error: "Only PDF, PNG, JPG, JPEG, or WebP attachments up to 8MB are allowed.",
          });
        }
        ext = imgCheck.extension || "png";
        mime = imgCheck.mimeType || file.mimetype;
      }

      const fileName = `att-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const relPath = `platform/broadcasts/${fileName}`;
      const absPath = path.join(getUploadsRoot(), "platform", "broadcasts", fileName);
      try {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, file.buffer);
      } catch {
        // DB blob fallback
      }
      await MediaService.persistRelativeMediaBlob(relPath, file.buffer, mime);

      return res.status(201).json({
        success: true,
        data: {
          url: `/uploads/${relPath}`,
          fileName: path.basename(file.originalname || fileName).slice(0, 180),
          mimeType: mime,
          sizeBytes: file.buffer.length,
        },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed to upload attachment" });
    }
  }
);

// GET /settings/channel-health — Live provider diagnostics (never fakes configured channels)
superGlobalNotificationsRouter.get("/settings/channel-health", async (_req: AuthRequest, res: Response) => {
  try {
    return res.json({
      success: true,
      data: await GlobalNotificationQueueService.getChannelHealthAsync(),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to inspect channels" });
  }
});

// GET /reports/deliveries — Delivery Analytics & Detailed Report
superGlobalNotificationsRouter.get("/reports/deliveries", async (req: AuthRequest, res: Response) => {
  try {
    const data = await GlobalNotificationService.getDeliveryReport({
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
  } catch (err: any) {
    console.error("[GlobalNotifications] Delivery report error:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to fetch delivery report" });
  }
});

// GET /reports/deliveries/export — Secure CSV export
superGlobalNotificationsRouter.get("/reports/deliveries/export", async (req: AuthRequest, res: Response) => {
  try {
    const report = await GlobalNotificationService.getDeliveryReport({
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
      ...report.rows.map((r) =>
        [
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
          .join(",")
      ),
    ];

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="global-notification-deliveries-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(lines.join("\n"));
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to export CSV" });
  }
});

// POST /reports/retry — Retry failed / dead-letter deliveries
superGlobalNotificationsRouter.post("/reports/retry", async (req: AuthRequest, res: Response) => {
  try {
    const result = await GlobalNotificationService.retryFailedDeliveries({
      notificationId: typeof req.body?.notificationId === "string" ? req.body.notificationId : undefined,
      deliveryId: typeof req.body?.deliveryId === "string" ? req.body.deliveryId : undefined,
    });
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to retry deliveries" });
  }
});

// ── TEMPLATES CRUD ──
superGlobalNotificationsRouter.get("/templates", async (req: AuthRequest, res: Response) => {
  try {
    const templates = await GlobalNotificationService.listTemplates({
      category: typeof req.query.category === "string" ? req.query.category : undefined,
      language: typeof req.query.language === "string" ? req.query.language : undefined,
      status: typeof req.query.status === "string" ? req.query.status : undefined,
    });
    return res.json({ success: true, data: { templates } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to list templates" });
  }
});

superGlobalNotificationsRouter.post("/templates", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = templatePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid template" });
    }
    const created = await GlobalNotificationService.createTemplate(parsed.data, req.user!.userId);
    return res.status(201).json({ success: true, data: { template: created } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to create template" });
  }
});

superGlobalNotificationsRouter.patch("/templates/:id", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = templatePayloadSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid template" });
    }
    const updated = await GlobalNotificationService.updateTemplate(req.params.id, parsed.data);
    return res.json({ success: true, data: { template: updated } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to update template" });
  }
});

superGlobalNotificationsRouter.delete("/templates/:id", async (req: AuthRequest, res: Response) => {
  try {
    await GlobalNotificationService.deleteTemplate(req.params.id);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to delete template" });
  }
});

// ── WISHES SETTINGS & MANUAL SWEEP ──
superGlobalNotificationsRouter.get("/wishes/settings", async (_req: AuthRequest, res: Response) => {
  try {
    const settings = await GlobalNotificationService.listWishesSettings();
    return res.json({ success: true, data: { settings } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to load wishes settings" });
  }
});

superGlobalNotificationsRouter.put("/wishes/settings", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = tenantWishesSettingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid wishes settings" });
    }
    const saved = await GlobalNotificationService.upsertWishesSetting(parsed.data, req.user!.userId);
    return res.json({ success: true, data: { setting: saved } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to save wishes settings" });
  }
});

superGlobalNotificationsRouter.post("/wishes/run", async (req: AuthRequest, res: Response) => {
  try {
    const result = await GlobalNotificationQueueService.processAutomatedWishes({
      tenantId: typeof req.body?.tenantId === "string" ? req.body.tenantId : undefined,
      dryRun: Boolean(req.body?.dryRun),
    });
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to run wishes engine" });
  }
});

// ── NOTIFICATIONS CRUD & LIFECYCLE ──
superGlobalNotificationsRouter.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const data = await GlobalNotificationService.listNotifications({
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
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to list notifications" });
  }
});

superGlobalNotificationsRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    if (!checkPublishRateLimit(req.user!.userId)) {
      return res.status(429).json({
        success: false,
        error: "Rate limit exceeded for notification creation. Please wait a minute.",
      });
    }
    const parsed = createGlobalNotificationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid notification payload",
        issues: parsed.error.issues,
      });
    }

    const result = await GlobalNotificationService.createNotification(parsed.data, {
      userId: req.user!.userId,
      email: req.user!.email || null,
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
  } catch (err: any) {
    console.error("[GlobalNotifications] Create error:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to create notification" });
  }
});

superGlobalNotificationsRouter.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const detail = await GlobalNotificationService.getNotificationDetails(req.params.id);
    if (!detail) return res.status(404).json({ success: false, error: "Notification not found" });
    return res.json({ success: true, data: detail });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to load notification" });
  }
});

superGlobalNotificationsRouter.patch("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = updateGlobalNotificationSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid update payload",
      });
    }
    const updated = await GlobalNotificationService.updateNotification(req.params.id, parsed.data);
    if (!updated) return res.status(404).json({ success: false, error: "Notification not found" });
    return res.json({ success: true, data: { notification: updated } });
  } catch (err: any) {
    const status = err?.status || err?.statusCode || 500;
    return res.status(status).json({ success: false, error: err?.message || "Failed to update notification" });
  }
});

superGlobalNotificationsRouter.post("/:id/publish", async (req: AuthRequest, res: Response) => {
  try {
    if (!checkPublishRateLimit(req.user!.userId)) {
      return res.status(429).json({ success: false, error: "Rate limit exceeded. Try again shortly." });
    }
    const updated = await GlobalNotificationService.publishNow(req.params.id);
    if (!updated) return res.status(404).json({ success: false, error: "Notification not found" });
    return res.status(202).json({
      success: true,
      message: "Notification accepted and queued for asynchronous delivery.",
      data: { notification: updated },
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to publish notification" });
  }
});

superGlobalNotificationsRouter.post("/:id/schedule", async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      scheduledAt: z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid scheduledAt timestamp"),
      expiresAt: z
        .string()
        .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid expiresAt timestamp")
        .nullable()
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || "Invalid schedule" });
    }
    const updated = await GlobalNotificationService.scheduleNotification(
      req.params.id,
      parsed.data.scheduledAt,
      parsed.data.expiresAt
    );
    if (!updated) return res.status(404).json({ success: false, error: "Notification not found" });
    return res.json({ success: true, data: { notification: updated } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to schedule notification" });
  }
});

superGlobalNotificationsRouter.post("/:id/cancel", async (req: AuthRequest, res: Response) => {
  try {
    const updated = await GlobalNotificationService.cancelNotification(req.params.id);
    if (!updated) return res.status(404).json({ success: false, error: "Notification not found" });
    return res.json({ success: true, data: { notification: updated } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to cancel notification" });
  }
});

superGlobalNotificationsRouter.patch("/:id/maintenance-lifecycle", async (req: AuthRequest, res: Response) => {
  try {
    const schema = z.object({
      lifecycleStatus: z.enum(MAINTENANCE_LIFECYCLE_STATUSES),
      sendCompletionNotification: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: "Invalid maintenance lifecycle status" });
    }
    const result = await GlobalNotificationService.updateMaintenanceLifecycle(
      req.params.id,
      parsed.data.lifecycleStatus,
      {
        sendCompletionNotification: parsed.data.sendCompletionNotification,
        actorUserId: req.user!.userId,
        actorEmail: req.user!.email || null,
      }
    );
    if (!result) return res.status(404).json({ success: false, error: "Maintenance announcement not found" });
    return res.json({ success: true, data: result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to update maintenance status" });
  }
});

superGlobalNotificationsRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    await prisma.globalNotification.delete({ where: { id: req.params.id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(404).json({ success: false, error: "Notification not found" });
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// AUTHENTICATED RECIPIENT ROUTES (STRICT USER + TENANT ISOLATION)
// ═══════════════════════════════════════════════════════════════════════════

const requireRetailAlertsAccess = requireFinanceOrOpsGuard({
  allowedPermissions: [
    "inventory.view",
    "inventory.manage",
    "pos.view",
    "retail.manage",
    "operations.manage",
    "hrm.manage",
  ],
  deniedMessage:
    "Forbidden: Retail, Inventory, Finance, HR, or Administrator privileges are required to view store alerts.",
  code: "RETAIL_ALERTS_ROLE_REQUIRED",
});

// GET /retail-alerts — Live-derived actionable retail alerts for Header Notification Bell (HR/Admin/Retail/Ops only)
platformGlobalNotificationsRouter.get(
  "/retail-alerts",
  requireRetailAlertsAccess,
  async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.json({ success: true, data: [] });

    const now = new Date();
    const soonCutoff = new Date(now.getTime() + 30 * 86400000);
    const [products, unpaidSales, openPurchases, batches] = await Promise.all([
      prisma.product.findMany({
        where: { tenantId, isActive: true },
        include: { warehouseStocks: { select: { quantity: true } } },
        take: 300,
      }),
      prisma.sale.count({ where: { tenantId, paymentStatus: { in: ["unpaid", "partial"] } } }),
      prisma.purchase.count({ where: { tenantId, status: { in: ["draft", "ordered", "pending"] } } }),
      (prisma as any).productBatch
        .findMany({ where: { tenantId, status: "live", expiresAt: { lte: soonCutoff } }, select: { expiresAt: true }, take: 300 })
        .catch(() => []),
    ]);

    let outOfStock = 0;
    let lowStock = 0;
    for (const p of products) {
      const qty = p.warehouseStocks.reduce((s, ws) => s + Number(ws.quantity || 0), 0);
      if (qty <= 0) outOfStock++;
      else if (qty <= (p.lowStockThreshold || 5)) lowStock++;
    }
    const expiredBatches = (batches as any[]).filter((b) => b.expiresAt && new Date(b.expiresAt) < now).length;
    const expiringBatches = (batches as any[]).length - expiredBatches;

    const alerts: Array<{ id: string; type: string; severity: "critical" | "warning" | "info"; title: string; message: string; href: string; count: number }> = [];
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
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message || "Failed to load retail alerts" });
  }
});

// GET /popups/active — Server-backed active popups & banners for logged-in user (graceful 200 on missing/empty config)
platformGlobalNotificationsRouter.get("/popups/active", async (req: AuthRequest, res: Response) => {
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
    const sessionStartedRaw =
      (req.headers["x-session-started-at"] as string | undefined) ||
      (typeof req.query.sessionStartedAt === "string" ? req.query.sessionStartedAt : undefined);
    const sessionStartedAt =
      sessionStartedRaw && !Number.isNaN(Date.parse(sessionStartedRaw))
        ? new Date(sessionStartedRaw)
        : null;

    const data = await GlobalNotificationService.getActivePopupsForUser(userId, tenantId, sessionStartedAt);
    const popups = Array.isArray(data?.popups) ? data.popups : [];
    const banners = Array.isArray(data?.banners) ? data.banners : [];
    return res.status(200).json({
      success: true,
      popups,
      banners,
      data: { popups, banners },
    });
  } catch (err: any) {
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
platformGlobalNotificationsRouter.get("/inbox", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId;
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

    const where: any = { tenantId, userId };
    if (filter === "unread") where.readAt = null;
    else if (filter === "maintenance") where.module = "MAINTENANCE";
    else if (filter === "wishes") where.module = "WISHES";
    else if (filter === "emergency") where.module = { in: ["SECURITY", "EMERGENCY"] };
    else if (filter === "hr") where.module = { in: ["HR_ANNOUNCEMENT", "LEAVE", "ATTENDANCE", "PAYROLL", "POLICY"] };
    else if (filter === "announcements") where.module = { in: ["PLATFORM_BROADCAST", "ANNOUNCEMENT", "SYSTEM", "POLICY"] };

    if (yearParam && !Number.isNaN(yearParam)) {
      if (monthParam && !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12) {
        const start = new Date(yearParam, monthParam - 1, 1);
        const end = new Date(yearParam, monthParam, 1);
        where.createdAt = { gte: start, lt: end };
      } else {
        const start = new Date(yearParam, 0, 1);
        const end = new Date(yearParam + 1, 0, 1);
        where.createdAt = { gte: start, lt: end };
      }
    } else if (monthParam && !Number.isNaN(monthParam) && monthParam >= 1 && monthParam <= 12) {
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
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({ where: { tenantId, userId, readAt: null } }),
    ]);

    // P0-NOTIF-001: Client inbox fetch confirms receipt for queued in_app deliveries
    const fetchedNotificationIds = items.map((it) => it.id).filter(Boolean);
    if (fetchedNotificationIds.length > 0) {
      const nowDelivered = new Date();
      void Promise.allSettled([
        prisma.globalNotificationDelivery?.updateMany?.({
          where: {
            tenantId,
            userId,
            channel: "in_app",
            providerMessageId: { in: fetchedNotificationIds },
            status: { in: ["queued", "processing", "retrying"] },
          },
          data: { status: "delivered", deliveredAt: nowDelivered },
        }),
        prisma.globalNotificationRecipient?.updateMany?.({
          where: {
            tenantId,
            userId,
            inAppNotificationId: { in: fetchedNotificationIds },
            deliveryStatus: { in: ["queued", "pending"] },
          },
          data: { deliveryStatus: "delivered" },
        }),
      ]).catch(() => {});
    }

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
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "Failed to load inbox" });
  }
});

// DELETE /clear-read — Remove all read notifications from user's inbox
platformGlobalNotificationsRouter.delete("/clear-read", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    await NotificationService.clearRead(tenantId, req.user!.userId);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to clear read notifications" });
  }
});

// DELETE /clear-all — Remove all notifications from user's inbox
platformGlobalNotificationsRouter.delete("/clear-all", async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    await NotificationService.clearAll(tenantId, req.user!.userId);
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to clear notifications" });
  }
});

// GET /:id — Authenticated detail lookup (zero cross-tenant IDOR)
platformGlobalNotificationsRouter.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });

    const detail = await GlobalNotificationService.getRecipientNotificationDetail(
      req.params.id,
      userId,
      tenantId
    );
    if (!detail) {
      return res.status(404).json({ success: false, error: "Notification not found or unavailable." });
    }
    return res.json({ success: true, data: detail });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "Failed to load notification details" });
  }
});

// POST /:id/read
const handlePlatformMarkRead = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user!.tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    const data = await GlobalNotificationService.recordRecipientAction({
      notificationId: req.params.id,
      userId: req.user!.userId,
      tenantId: req.user!.tenantId,
      action: "read",
    });
    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to mark read" });
  }
};
platformGlobalNotificationsRouter.post("/:id/read", handlePlatformMarkRead);
platformGlobalNotificationsRouter.put("/:id/read", handlePlatformMarkRead);

// POST/PUT/PATCH /:id/unread
const handlePlatformMarkUnread = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user!.tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    const data = await GlobalNotificationService.recordRecipientAction({
      notificationId: req.params.id,
      userId: req.user!.userId,
      tenantId: req.user!.tenantId,
      action: "unread",
    });
    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to mark unread" });
  }
};
platformGlobalNotificationsRouter.post("/:id/unread", handlePlatformMarkUnread);
platformGlobalNotificationsRouter.put("/:id/unread", handlePlatformMarkUnread);
platformGlobalNotificationsRouter.patch("/:id/unread", handlePlatformMarkUnread);

// POST /:id/acknowledge
platformGlobalNotificationsRouter.post("/:id/acknowledge", async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user!.tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    const data = await GlobalNotificationService.recordRecipientAction({
      notificationId: req.params.id,
      userId: req.user!.userId,
      tenantId: req.user!.tenantId,
      action: "acknowledge",
    });
    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to acknowledge" });
  }
});

// POST /:id/dismiss
platformGlobalNotificationsRouter.post("/:id/dismiss", async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user!.tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    const data = await GlobalNotificationService.recordRecipientAction({
      notificationId: req.params.id,
      userId: req.user!.userId,
      tenantId: req.user!.tenantId,
      action: "dismiss",
    });
    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to dismiss" });
  }
});

// POST /:id/popup-shown
platformGlobalNotificationsRouter.post("/:id/popup-shown", async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user!.tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    const data = await GlobalNotificationService.recordRecipientAction({
      notificationId: req.params.id,
      userId: req.user!.userId,
      tenantId: req.user!.tenantId,
      action: "popup_shown",
    });
    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to record popup display" });
  }
});

// DELETE /:id — Personal view removal
platformGlobalNotificationsRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user!.tenantId) return res.status(403).json({ success: false, error: "Tenant context required" });
    const data = await GlobalNotificationService.recordRecipientAction({
      notificationId: req.params.id,
      userId: req.user!.userId,
      tenantId: req.user!.tenantId,
      action: "delete",
    });
    return res.json({ success: true, data });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || "Failed to remove notification" });
  }
});
