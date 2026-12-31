import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import { Router, Response } from "express";
import { z } from "zod";
import { rawPrisma as prisma } from "../prisma";
import { requireAuth, requireSuperAdmin, AuthRequest } from "../middleware/auth";
import { superAuditMiddleware } from "../lib/super-audit";
import { trackBackgroundTask } from "../lib/background-tasks";
import { NotificationService } from "../services/notification.service";
import { getUploadsRoot, MediaService } from "../services/media/media.service";
import { GlobalNotificationService } from "../services/global-notifications/global-notification.service";

export const superBroadcastsRouter = Router();
export const platformBroadcastsRouter = Router();

superBroadcastsRouter.use(requireAuth, requireSuperAdmin, superAuditMiddleware("super-broadcasts"));
platformBroadcastsRouter.use(requireAuth);

const BROADCAST_SETTING_KEY = "platform_broadcasts";
const BROADCAST_SETTING_GROUP = "broadcasts";

const broadcastImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 6 * 1024 * 1024 },
});

export type BroadcastSeverity = "info" | "warning" | "critical" | "maintenance";
export type BroadcastCategory =
  | "announcement"
  | "maintenance"
  | "wishes"
  | "security"
  | "billing"
  | "update";
export type BroadcastAudienceType = "all" | "plans" | "tenants";
export type BroadcastTargetRoles = "all" | "hr" | "employee" | "admin";
export type BroadcastDisplayMode = "banner" | "popup" | "both";
export type BroadcastStatus = "draft" | "scheduled" | "active" | "expired";

export interface BroadcastDeliveryStats {
  tenantsTargeted: number;
  recipientsCount: number;
  notificationsCreated: number;
  dispatchedAt: string;
}

export interface PlatformBroadcast {
  id: string;
  title: string;
  message: string;
  severity: BroadcastSeverity;
  category: BroadcastCategory;
  audienceType: BroadcastAudienceType;
  targetRoles: BroadcastTargetRoles;
  displayMode: BroadcastDisplayMode;
  targetPlanIds?: string[];
  targetTenantIds?: string[];
  imageUrl?: string | null;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  sendPush: boolean;
  startsAt: string;
  endsAt?: string | null;
  dismissible: boolean;
  status: BroadcastStatus;
  deliveryStats?: BroadcastDeliveryStats | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

const isoDateString = z
  .string()
  .min(1)
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: "Invalid ISO date string" });

const optionalSafeUrl = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (v) =>
      v === "" ||
      v.startsWith("/") ||
      /^https?:\/\//i.test(v),
    { message: "URL must be a relative path (/...) or http(s):// link." }
  )
  .nullable()
  .optional();

const broadcastPayloadSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(160, "Title must be 160 characters or fewer"),
    message: z.string().trim().min(1, "Message is required").max(2000, "Message must be 2000 characters or fewer"),
    severity: z.enum(["info", "warning", "critical", "maintenance"]).default("info"),
    category: z
      .enum(["announcement", "maintenance", "wishes", "security", "billing", "update"])
      .default("announcement"),
    audienceType: z.enum(["all", "plans", "tenants"]).default("all"),
    targetRoles: z.enum(["all", "hr", "employee", "admin"]).default("all"),
    displayMode: z.enum(["banner", "popup", "both"]).default("both"),
    targetPlanIds: z.array(z.string().trim().min(1)).optional(),
    targetTenantIds: z.array(z.string().trim().min(1)).optional(),
    imageUrl: optionalSafeUrl,
    ctaLabel: z.string().trim().max(60).nullable().optional(),
    ctaUrl: optionalSafeUrl,
    sendPush: z.boolean().default(true),
    startsAt: isoDateString.optional(),
    endsAt: isoDateString.nullable().optional(),
    dismissible: z.boolean().default(true),
    status: z.enum(["draft", "scheduled", "active", "expired"]).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.audienceType === "plans" && (!data.targetPlanIds || data.targetPlanIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetPlanIds"],
        message: "Select at least one subscription plan when targeting plans.",
      });
    }
    if (data.audienceType === "tenants" && (!data.targetTenantIds || data.targetTenantIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["targetTenantIds"],
        message: "Select at least one tenant workspace when targeting tenants.",
      });
    }
    if (data.startsAt && data.endsAt) {
      const startMs = Date.parse(data.startsAt);
      const endMs = Date.parse(data.endsAt);
      if (endMs <= startMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["endsAt"],
          message: "End time must be after start time.",
        });
      }
    }
  });

const broadcastUpdateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(160).optional(),
  message: z.string().trim().min(1, "Message is required").max(2000).optional(),
  severity: z.enum(["info", "warning", "critical", "maintenance"]).optional(),
  category: z
    .enum(["announcement", "maintenance", "wishes", "security", "billing", "update"])
    .optional(),
  audienceType: z.enum(["all", "plans", "tenants"]).optional(),
  targetRoles: z.enum(["all", "hr", "employee", "admin"]).optional(),
  displayMode: z.enum(["banner", "popup", "both"]).optional(),
  targetPlanIds: z.array(z.string().trim().min(1)).optional(),
  targetTenantIds: z.array(z.string().trim().min(1)).optional(),
  imageUrl: optionalSafeUrl,
  ctaLabel: z.string().trim().max(60).nullable().optional(),
  ctaUrl: optionalSafeUrl,
  sendPush: z.boolean().optional(),
  startsAt: isoDateString.optional(),
  endsAt: isoDateString.nullable().optional(),
  dismissible: z.boolean().optional(),
  status: z.enum(["draft", "scheduled", "active", "expired"]).optional(),
});

function resolveStatus(
  requestedStatus: BroadcastStatus | undefined,
  startsAtIso: string,
  endsAtIso: string | null | undefined,
  now = new Date()
): BroadcastStatus {
  if (requestedStatus === "draft") return "draft";
  if (requestedStatus === "expired") return "expired";
  const nowMs = now.getTime();
  const startMs = Date.parse(startsAtIso);
  const endMs = endsAtIso ? Date.parse(endsAtIso) : null;

  if (endMs !== null && !Number.isNaN(endMs) && endMs <= nowMs) {
    return "expired";
  }
  if (!Number.isNaN(startMs) && startMs > nowMs) {
    return "scheduled";
  }
  return "active";
}

function normalizeRoleName(r: string): string {
  return String(r || "")
    .toLowerCase()
    .replace(/[-_\s]/g, "");
}

function userMatchesTargetRoles(roles: string[], targetRoles: BroadcastTargetRoles): boolean {
  const normalized = roles.map(normalizeRoleName);
  if (normalized.some((r) => r === "superadmin" || r === "platformadmin" || r === "rootadmin")) {
    return false;
  }
  if (targetRoles === "all") return true;
  if (targetRoles === "admin") {
    return normalized.some((r) =>
      ["admin", "tenantadmin", "workspaceadmin", "owner", "organizationadmin"].includes(r)
    );
  }
  if (targetRoles === "hr") {
    return normalized.some((r) =>
      [
        "hr",
        "hradmin",
        "hrmanager",
        "hrexecutive",
        "hradministrator",
        "peopleops",
        "payrolladmin",
        "admin",
        "tenantadmin",
        "workspaceadmin",
        "owner",
      ].includes(r)
    );
  }
  if (targetRoles === "employee") {
    return (
      normalized.length === 0 ||
      normalized.some((r) => ["employee", "staff", "manager", "user", "member"].includes(r))
    );
  }
  return true;
}

function resolveNotificationModule(b: PlatformBroadcast): string {
  if (b.severity === "maintenance" || b.category === "maintenance") return "MAINTENANCE";
  if (b.category === "wishes") return "WISHES";
  if (b.category === "security" || b.severity === "critical") return "SECURITY";
  if (b.category === "billing") return "BILLING";
  return "PLATFORM_BROADCAST";
}

async function readBroadcasts(): Promise<PlatformBroadcast[]> {
  const existing = await prisma.setting.findFirst({
    where: {
      scope: "PLATFORM",
      scopeId: null,
      key: BROADCAST_SETTING_KEY,
    },
  });
  if (!existing || !Array.isArray(existing.valueJson)) {
    return [];
  }
  return (existing.valueJson as unknown as Partial<PlatformBroadcast>[]).map((raw) => ({
    id: String(raw.id || crypto.randomUUID()),
    title: String(raw.title || ""),
    message: String(raw.message || ""),
    severity: (raw.severity as BroadcastSeverity) || "info",
    category:
      (raw.category as BroadcastCategory) ||
      (raw.severity === "maintenance" ? "maintenance" : raw.severity === "critical" ? "security" : "announcement"),
    audienceType: (raw.audienceType as BroadcastAudienceType) || "all",
    targetRoles: (raw.targetRoles as BroadcastTargetRoles) || "all",
    displayMode: (raw.displayMode as BroadcastDisplayMode) || "banner",
    targetPlanIds: Array.isArray(raw.targetPlanIds) ? raw.targetPlanIds : [],
    targetTenantIds: Array.isArray(raw.targetTenantIds) ? raw.targetTenantIds : [],
    imageUrl: raw.imageUrl || null,
    ctaLabel: raw.ctaLabel || null,
    ctaUrl: raw.ctaUrl || null,
    sendPush: typeof raw.sendPush === "boolean" ? raw.sendPush : true,
    startsAt: raw.startsAt || new Date().toISOString(),
    endsAt: raw.endsAt ?? null,
    dismissible: typeof raw.dismissible === "boolean" ? raw.dismissible : true,
    status: (raw.status as BroadcastStatus) || "active",
    deliveryStats: raw.deliveryStats ?? null,
    createdBy: raw.createdBy || "super_admin",
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || new Date().toISOString(),
  }));
}

async function writeBroadcasts(items: PlatformBroadcast[], updatedBy?: string | null): Promise<void> {
  const existing = await prisma.setting.findFirst({
    where: {
      scope: "PLATFORM",
      scopeId: null,
      key: BROADCAST_SETTING_KEY,
    },
  });

  if (existing) {
    await prisma.setting.update({
      where: { id: existing.id },
      data: {
        valueJson: items as any,
        updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
        version: existing.version + 1,
      },
    });
  } else {
    await prisma.setting.create({
      data: {
        scope: "PLATFORM",
        scopeId: null,
        group: BROADCAST_SETTING_GROUP,
        key: BROADCAST_SETTING_KEY,
        valueType: "json",
        valueJson: items as any,
        updatedBy: updatedBy ? updatedBy.slice(0, 36) : null,
      },
    });
  }
}

function hydrateBroadcastStatus(b: PlatformBroadcast, now = new Date()): PlatformBroadcast {
  return {
    ...b,
    status: resolveStatus(b.status, b.startsAt, b.endsAt, now),
  };
}

/**
 * Fans out a platform broadcast to every matching tenant user (Tenant Admin, HR, Employee):
 * - Persists an in-app System Notification row (visible in Web CMS + Mobile Notification Center)
 * - Emits Socket.IO + Pusher realtime `notification:new`
 * - Dispatches RFC 8291 Web Push + FCM HTTP v1 / Expo Push WITH attached image!
 */
async function dispatchBroadcastToAudience(
  broadcast: PlatformBroadcast
): Promise<BroadcastDeliveryStats> {
  let tenantIds: string[] = [];

  if (broadcast.audienceType === "tenants") {
    tenantIds = Array.from(new Set(broadcast.targetTenantIds || []));
  } else if (broadcast.audienceType === "plans") {
    // @bounded-exception: internal-service-helper — Internal FN dispatchBroadcastToAudience (tenantSubscription) requires complete scoped set for transactional/business integrity
    const subs = await prisma.tenantSubscription.findMany({
      where: { planId: { in: broadcast.targetPlanIds || [] } },
      select: { tenantId: true },
    });
    tenantIds = Array.from(new Set(subs.map((s) => s.tenantId).filter(Boolean)));
  } else {
    // @bounded-exception: internal-service-helper — Internal FN dispatchBroadcastToAudience (tenant) requires complete scoped set for transactional/business integrity
    const tenants = await prisma.tenant.findMany({
      select: { id: true },
    });
    tenantIds = tenants.map((t) => t.id);
  }

  if (tenantIds.length === 0) {
    return {
      tenantsTargeted: 0,
      recipientsCount: 0,
      notificationsCreated: 0,
      dispatchedAt: new Date().toISOString(),
    };
  }

  const [roleRows, profileRows] = await Promise.all([
    // @bounded-exception: internal-service-helper — Internal FN dispatchBroadcastToAudience (userRole) requires complete scoped set for transactional/business integrity
    prisma.userRole.findMany({
      where: { tenantId: { in: tenantIds } },
      select: { userId: true, tenantId: true, role: true },
    }),
    // @bounded-exception: internal-service-helper — Internal FN dispatchBroadcastToAudience (profile) requires complete scoped set for transactional/business integrity
    prisma.profile.findMany({
      where: { tenantId: { in: tenantIds } },
      select: { userId: true, tenantId: true },
    }),
  ]);

  // Build map of `${tenantId}:${userId}` -> roles[]
  const recipientMap = new Map<string, { tenantId: string; userId: string; roles: string[] }>();

  for (const row of roleRows) {
    if (!row.tenantId || !row.userId) continue;
    const key = `${row.tenantId}:${row.userId}`;
    const entry = recipientMap.get(key) || {
      tenantId: row.tenantId,
      userId: row.userId,
      roles: [],
    };
    entry.roles.push(String(row.role));
    recipientMap.set(key, entry);
  }

  for (const prof of profileRows) {
    if (!prof.tenantId || !prof.userId) continue;
    const key = `${prof.tenantId}:${prof.userId}`;
    if (!recipientMap.has(key)) {
      recipientMap.set(key, {
        tenantId: prof.tenantId,
        userId: prof.userId,
        roles: ["employee"],
      });
    }
  }

  const matchedRecipients = Array.from(recipientMap.values()).filter((entry) =>
    userMatchesTargetRoles(entry.roles, broadcast.targetRoles)
  );

  const notifModule = resolveNotificationModule(broadcast);
  const highPriority =
    broadcast.severity === "critical" ||
    broadcast.severity === "maintenance" ||
    broadcast.category === "security" ||
    broadcast.category === "maintenance";

  let notificationsCreated = 0;
  const BATCH_SIZE = 25;

  for (let i = 0; i < matchedRecipients.length; i += BATCH_SIZE) {
    const batch = matchedRecipients.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((recipient) =>
        NotificationService.createNotification({
          tenantId: recipient.tenantId,
          userId: recipient.userId,
          title: broadcast.title,
          message: broadcast.message,
          type: notifModule,
          actionUrl: broadcast.ctaUrl || "/me/notifications",
          metadata: {
            broadcastId: broadcast.id,
            category: broadcast.category,
            severity: broadcast.severity,
            displayMode: broadcast.displayMode,
            imageUrl: broadcast.imageUrl || undefined,
            ctaLabel: broadcast.ctaLabel || undefined,
            ctaUrl: broadcast.ctaUrl || undefined,
            startsAt: broadcast.startsAt,
            endsAt: broadcast.endsAt || undefined,
            dismissible: broadcast.dismissible,
            highPriority,
            source: "platform_broadcast",
          },
        })
      )
    );
    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        notificationsCreated++;
      }
    }
  }

  return {
    tenantsTargeted: tenantIds.length,
    recipientsCount: matchedRecipients.length,
    notificationsCreated,
    dispatchedAt: new Date().toISOString(),
  };
}

// ─── SUPER ADMIN IMAGE UPLOAD (/api/super/broadcasts/upload-image) ───────────

superBroadcastsRouter.post(
  "/upload-image",
  broadcastImageUpload.single("file"),
  async (req: AuthRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        return res.status(400).json({ error: "No image file provided." });
      }
      const valid = MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname);
      if (!valid.isValid || !valid.mimeType.startsWith("image/")) {
        return res.status(400).json({ error: valid.error || "Only PNG, JPG, WebP, or GIF images are supported." });
      }

      const ext = valid.extension.startsWith(".") ? valid.extension : `.${valid.extension}`;
      const fileName = `broadcast-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
      const relPath = `platform/broadcasts/${fileName}`;

      // Persist both to local uploads folder AND MediaService DB/cloud blob fallback (Vercel serverless safe)
      try {
        const uploadsRoot = getUploadsRoot();
        const dirPath = path.join(uploadsRoot, "platform", "broadcasts");
        fs.mkdirSync(dirPath, { recursive: true });
        fs.writeFileSync(path.join(dirPath, fileName), file.buffer);
      } catch (diskErr: any) {
        console.warn("[super-broadcasts upload-image] Disk write fallback warning:", diskErr?.message);
      }

      await MediaService.persistRelativeMediaBlob(relPath, file.buffer, valid.mimeType);

      const imageUrl = `/uploads/${relPath}`;
      return res.status(201).json({
        success: true,
        imageUrl,
        mimeType: valid.mimeType,
        size: file.buffer.length,
      });
    } catch (err: any) {
      console.error("[super-broadcasts POST /upload-image] error:", err);
      return res.status(500).json({ error: err.message || "Failed to upload broadcast image." });
    }
  }
);

// ─── SUPER ADMIN CRUD (/api/super/broadcasts) ────────────────────────────────

// GET /api/super/broadcasts
superBroadcastsRouter.get("/", async (_req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const raw = await readBroadcasts();
    const broadcasts = raw
      .map((b) => hydrateBroadcastStatus(b, now))
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    return res.json({ broadcasts });
  } catch (err: any) {
    console.error("[super-broadcasts GET /] error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch platform broadcasts." });
  }
});

// POST /api/super/broadcasts
superBroadcastsRouter.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = broadcastPayloadSchema.parse(req.body);
    const now = new Date();
    const nowIso = now.toISOString();
    const startsAtIso = parsed.startsAt ? new Date(parsed.startsAt).toISOString() : nowIso;
    const endsAtIso = parsed.endsAt ? new Date(parsed.endsAt).toISOString() : null;
    const resolvedStatus = resolveStatus(parsed.status, startsAtIso, endsAtIso, now);

    const newBroadcast: PlatformBroadcast = {
      id: crypto.randomUUID(),
      title: parsed.title,
      message: parsed.message,
      severity: parsed.severity,
      category: parsed.category,
      audienceType: parsed.audienceType,
      targetRoles: parsed.targetRoles,
      displayMode: parsed.displayMode,
      targetPlanIds: parsed.audienceType === "plans" ? Array.from(new Set(parsed.targetPlanIds || [])) : [],
      targetTenantIds: parsed.audienceType === "tenants" ? Array.from(new Set(parsed.targetTenantIds || [])) : [],
      imageUrl: parsed.imageUrl && parsed.imageUrl.trim() ? parsed.imageUrl.trim() : null,
      ctaLabel: parsed.ctaLabel && parsed.ctaLabel.trim() ? parsed.ctaLabel.trim() : null,
      ctaUrl: parsed.ctaUrl && parsed.ctaUrl.trim() ? parsed.ctaUrl.trim() : null,
      sendPush: parsed.sendPush,
      startsAt: startsAtIso,
      endsAt: endsAtIso,
      dismissible: parsed.dismissible,
      status: resolvedStatus,
      deliveryStats: null,
      createdBy: req.user?.email || req.user?.userId || "super_admin",
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (resolvedStatus === "active" && parsed.sendPush) {
      const stats = await dispatchBroadcastToAudience(newBroadcast);
      newBroadcast.deliveryStats = stats;
    }

    const list = await readBroadcasts();
    list.unshift(newBroadcast);
    await writeBroadcasts(list, req.user?.userId || req.user?.id || null);

    res.locals.superAudit = {
      action: "PLATFORM_BROADCAST_CREATED",
      entityType: "PlatformBroadcast",
      entityId: newBroadcast.id,
      after: newBroadcast,
    };

    return res.status(201).json({
      success: true,
      broadcast: newBroadcast,
      deliveryStats: newBroadcast.deliveryStats,
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || "Invalid broadcast payload." });
    }
    console.error("[super-broadcasts POST /] error:", err);
    return res.status(500).json({ error: err.message || "Failed to create broadcast." });
  }
});

// POST /api/super/broadcasts/:id/dispatch — Manually trigger / re-send push & system notifications
superBroadcastsRouter.post("/:id/dispatch", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const list = await readBroadcasts();
    const idx = list.findIndex((b) => b.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "Broadcast alert not found." });
    }

    const target = list[idx];
    const stats = await dispatchBroadcastToAudience(target);
    const updated: PlatformBroadcast = {
      ...target,
      deliveryStats: stats,
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    await writeBroadcasts(list, req.user?.userId || req.user?.id || null);

    return res.json({ success: true, broadcast: updated, deliveryStats: stats });
  } catch (err: any) {
    console.error("[super-broadcasts POST /:id/dispatch] error:", err);
    return res.status(500).json({ error: err.message || "Failed to dispatch broadcast notifications." });
  }
});

// PUT /api/super/broadcasts/:id
superBroadcastsRouter.put("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const patch = broadcastUpdateSchema.parse(req.body);

    const list = await readBroadcasts();
    const idx = list.findIndex((b) => b.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "Broadcast alert not found." });
    }

    const existing = list[idx];
    const nextAudience = patch.audienceType ?? existing.audienceType;
    const nextTargetPlanIds =
      nextAudience === "plans" ? Array.from(new Set(patch.targetPlanIds ?? existing.targetPlanIds ?? [])) : [];
    const nextTargetTenantIds =
      nextAudience === "tenants" ? Array.from(new Set(patch.targetTenantIds ?? existing.targetTenantIds ?? [])) : [];

    if (nextAudience === "plans" && nextTargetPlanIds.length === 0) {
      return res.status(400).json({ error: "Select at least one subscription plan when targeting plans." });
    }
    if (nextAudience === "tenants" && nextTargetTenantIds.length === 0) {
      return res.status(400).json({ error: "Select at least one tenant workspace when targeting tenants." });
    }

    const nextStartsAt = patch.startsAt ? new Date(patch.startsAt).toISOString() : existing.startsAt;
    const nextEndsAt =
      patch.endsAt === undefined ? existing.endsAt ?? null : patch.endsAt ? new Date(patch.endsAt).toISOString() : null;

    if (nextEndsAt && Date.parse(nextEndsAt) <= Date.parse(nextStartsAt)) {
      return res.status(400).json({ error: "End time must be after start time." });
    }

    const now = new Date();
    const nextStatus = resolveStatus(patch.status ?? existing.status, nextStartsAt, nextEndsAt, now);
    const updated: PlatformBroadcast = {
      ...existing,
      title: patch.title ?? existing.title,
      message: patch.message ?? existing.message,
      severity: patch.severity ?? existing.severity,
      category: patch.category ?? existing.category,
      audienceType: nextAudience,
      targetRoles: patch.targetRoles ?? existing.targetRoles,
      displayMode: patch.displayMode ?? existing.displayMode,
      targetPlanIds: nextTargetPlanIds,
      targetTenantIds: nextTargetTenantIds,
      imageUrl: patch.imageUrl === undefined ? existing.imageUrl ?? null : patch.imageUrl || null,
      ctaLabel: patch.ctaLabel === undefined ? existing.ctaLabel ?? null : patch.ctaLabel || null,
      ctaUrl: patch.ctaUrl === undefined ? existing.ctaUrl ?? null : patch.ctaUrl || null,
      sendPush: patch.sendPush ?? existing.sendPush,
      startsAt: nextStartsAt,
      endsAt: nextEndsAt,
      dismissible: patch.dismissible ?? existing.dismissible,
      status: nextStatus,
      updatedAt: now.toISOString(),
    };

    // If transitioning from draft/scheduled into active with sendPush enabled and never dispatched, dispatch now
    if (nextStatus === "active" && updated.sendPush && !updated.deliveryStats) {
      void trackBackgroundTask(
        dispatchBroadcastToAudience(updated).then(async (stats) => {
          const fresh = await readBroadcasts();
          const i = fresh.findIndex((item) => item.id === updated.id);
          if (i !== -1) {
            fresh[i] = { ...fresh[i], deliveryStats: stats };
            await writeBroadcasts(fresh, req.user?.userId || req.user?.id || null);
          }
        })
      ).catch(() => {});
    }

    list[idx] = updated;
    await writeBroadcasts(list, req.user?.userId || req.user?.id || null);

    res.locals.superAudit = {
      action: "PLATFORM_BROADCAST_UPDATED",
      entityType: "PlatformBroadcast",
      entityId: id,
      before: existing,
      after: updated,
    };

    return res.json({ success: true, broadcast: updated });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: err.errors[0]?.message || "Invalid broadcast update payload." });
    }
    console.error("[super-broadcasts PUT /:id] error:", err);
    return res.status(500).json({ error: err.message || "Failed to update broadcast." });
  }
});

// DELETE /api/super/broadcasts/:id
superBroadcastsRouter.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const list = await readBroadcasts();
    const idx = list.findIndex((b) => b.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "Broadcast alert not found." });
    }

    const [removed] = list.splice(idx, 1);
    await writeBroadcasts(list, req.user?.userId || req.user?.id || null);

    res.locals.superAudit = {
      action: "PLATFORM_BROADCAST_DELETED",
      entityType: "PlatformBroadcast",
      entityId: id,
      before: removed,
      after: null,
    };

    return res.json({ success: true, id });
  } catch (err: any) {
    console.error("[super-broadcasts DELETE /:id] error:", err);
    return res.status(500).json({ error: err.message || "Failed to delete broadcast." });
  }
});

// ─── AUTHENTICATED PLATFORM ENDPOINT (/api/platform/broadcasts) ──────────────

const SEVERITY_WEIGHT: Record<BroadcastSeverity, number> = {
  critical: 4,
  maintenance: 3,
  warning: 2,
  info: 1,
};

// GET /api/platform/broadcasts/active
platformBroadcastsRouter.get("/active", async (req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const nowMs = now.getTime();
    const all = await readBroadcasts();

    // Filter broadcasts that are active and within [startsAt, endsAt]
    const timeActive = all.filter((b) => {
      if (b.status === "draft" || b.status === "expired") return false;
      const startMs = Date.parse(b.startsAt);
      if (Number.isNaN(startMs) || startMs > nowMs) return false;
      if (b.endsAt) {
        const endMs = Date.parse(b.endsAt);
        if (!Number.isNaN(endMs) && endMs <= nowMs) return false;
      }
      return true;
    });

    if (timeActive.length === 0) {
      const tenantIdOnly = req.user?.tenantId || req.tenantId || null;
      if (req.user?.userId && tenantIdOnly) {
        const gn = await GlobalNotificationService.getActivePopupsForUser(req.user.userId, tenantIdOnly).catch(
          () => ({ popups: [], banners: [] })
        );
        const mergedMap = new Map<string, any>();
        for (const item of [...gn.popups, ...gn.banners]) mergedMap.set(item.id, item);
        return res.json({ broadcasts: Array.from(mergedMap.values()) });
      }
      return res.json({ broadcasts: [] });
    }

    const tenantId = req.user?.tenantId || req.tenantId || null;
    const userRoles = [
      ...(Array.isArray(req.user?.roles) ? req.user.roles.map(String) : []),
      ...(req.user?.workspaceRole ? [String(req.user.workspaceRole)] : []),
    ];
    if (userRoles.length === 0) userRoles.push("employee");

    const needsPlanLookup = Boolean(tenantId && timeActive.some((b) => b.audienceType === "plans"));
    let tenantPlanId: string | null = null;

    if (needsPlanLookup && tenantId) {
      const sub = await prisma.tenantSubscription.findUnique({
        where: { tenantId },
        select: { planId: true },
      });
      tenantPlanId = sub?.planId || null;
    }

    const userId = req.user?.userId || req.user?.id || null;
    const dismissedLegacyIds = userId
      ? await GlobalNotificationService.getDismissedLegacyBroadcastIds(userId)
      : new Set<string>();

    const matched = timeActive
      .filter((b) => {
        if (dismissedLegacyIds.has(b.id)) {
          return false;
        }
        if (!userMatchesTargetRoles(userRoles, b.targetRoles || "all")) {
          return false;
        }
        if (b.audienceType === "all") return true;
        if (b.audienceType === "tenants") {
          return Boolean(tenantId && Array.isArray(b.targetTenantIds) && b.targetTenantIds.includes(tenantId));
        }
        if (b.audienceType === "plans") {
          return Boolean(tenantPlanId && Array.isArray(b.targetPlanIds) && b.targetPlanIds.includes(tenantPlanId));
        }
        return false;
      })
      .map((b) => ({
        ...b,
        status: "active" as BroadcastStatus,
      }))
      .sort((a, b) => {
        const wDiff = (SEVERITY_WEIGHT[b.severity] || 0) - (SEVERITY_WEIGHT[a.severity] || 0);
        if (wDiff !== 0) return wDiff;
        return Date.parse(b.startsAt) - Date.parse(a.startsAt);
      });

    // Merge server-backed GlobalNotification active popups & banners seamlessly
    const mergedMap = new Map<string, any>();
    if (req.user?.userId && tenantId) {
      const gn = await GlobalNotificationService.getActivePopupsForUser(req.user.userId, tenantId).catch(
        () => ({ popups: [], banners: [] })
      );
      for (const item of [...gn.popups, ...gn.banners]) {
        mergedMap.set(item.id, item);
      }
    }
    for (const item of matched) {
      if (!mergedMap.has(item.id)) mergedMap.set(item.id, item);
    }

    return res.json({ broadcasts: Array.from(mergedMap.values()) });
  } catch (err: any) {
    console.error("[platform-broadcasts GET /active] error:", err);
    return res.status(500).json({ error: err.message || "Failed to load active platform broadcasts." });
  }
});

// POST /api/platform/broadcasts/:id/dismiss — GAP-M022: Persist per-user dismissal of legacy broadcasts
platformBroadcastsRouter.post("/:id/dismiss", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.userId || req.user?.id;
    const tenantId = req.user?.tenantId || req.tenantId || null;
    if (!userId) {
      return res.status(401).json({ success: false, error: "Authentication required" });
    }
    const result = await GlobalNotificationService.dismissLegacyBroadcastForUser(
      userId,
      req.params.id,
      tenantId
    );
    return res.json({ success: true, data: result });
  } catch (err: any) {
    console.error("[platform-broadcasts POST /:id/dismiss] error:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to dismiss broadcast." });
  }
});
