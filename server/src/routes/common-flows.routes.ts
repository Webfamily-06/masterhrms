import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import { Router, Request, Response } from "express";
import { rawPrisma as prisma } from "../prisma";
import { requireAuth, requireSuperAdmin, AuthRequest } from "../middleware/auth";
import { superAuditMiddleware } from "../lib/super-audit";
import { getPlatformMaintenanceConfig, evaluateMaintenanceStatus } from "../middleware/maintenance";
import { getUploadsRoot, MediaService } from "../services/media/media.service";
import {
  ClientPlatform,
  VersionPolicyService,
  versionPolicySchema,
} from "../services/common-flows/version-policy.service";
import {
  BugReportService,
  bugReportPayloadSchema,
} from "../services/common-flows/bug-report.service";

export const commonFlowsPublicRouter = Router();
export const commonFlowsAuthRouter = Router();
export const commonFlowsSuperRouter = Router();
export const commonFlowsSuperBugReportsRouter = Router();

commonFlowsAuthRouter.use(requireAuth);
commonFlowsSuperRouter.use(
  requireAuth,
  requireSuperAdmin,
  superAuditMiddleware("common-flows-version-policy")
);
commonFlowsSuperBugReportsRouter.use(
  requireAuth,
  requireSuperAdmin,
  superAuditMiddleware("super-bug-reports")
);

const screenshotUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function parsePlatformParam(raw: unknown): ClientPlatform {
  const s = String(raw || "web").toLowerCase();
  if (s === "android" || s === "ios" || s === "web") return s;
  return "web";
}

// ── 1. PUBLIC VERSION POLICY CHECK ──────────────────────────────────────────
// GET /api/v1/public/version-policy?platform=android|ios|web&currentVersion=2.0.6
commonFlowsPublicRouter.get("/version-policy", async (req: Request, res: Response) => {
  try {
    const platform = parsePlatformParam(req.query.platform || req.headers["x-client-platform"]);
    const currentVersion =
      typeof req.query.currentVersion === "string"
        ? req.query.currentVersion
        : typeof req.headers["x-app-version"] === "string"
        ? req.headers["x-app-version"]
        : null;

    const policy = await VersionPolicyService.getPolicyForPlatform(platform);
    const evaluation = VersionPolicyService.evaluateVersion(policy, currentVersion);

    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.json({
      success: true,
      data: evaluation,
    });
  } catch (err: any) {
    console.error("[CommonFlows] version-policy error:", err);
    return res.status(500).json({ success: false, error: "Failed to evaluate version policy" });
  }
});

// ── 2. SUPER ADMIN VERSION POLICY MANAGEMENT ────────────────────────────────
// GET /api/v1/super/version-policy
commonFlowsSuperRouter.get("/", async (_req: AuthRequest, res: Response) => {
  try {
    const policies = await VersionPolicyService.getAllPolicies();
    return res.json({ success: true, data: { policies } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to load version policies" });
  }
});

// PUT /api/v1/super/version-policy
commonFlowsSuperRouter.put("/", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = versionPolicySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid version policy payload",
      });
    }
    const saved = await VersionPolicyService.savePolicyForPlatform(parsed.data);
    return res.json({ success: true, data: { policy: saved } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to update version policy" });
  }
});

// ── 3. UNIFIED CROSS-PLATFORM BOOTSTRAP ─────────────────────────────────────
// GET /api/v1/common/bootstrap?platform=android|ios|web&currentVersion=2.0.6
commonFlowsAuthRouter.get("/bootstrap", async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.userId;
    const tenantId = req.user!.tenantId || null;
    const platform = parsePlatformParam(req.query.platform || req.headers["x-client-platform"]);
    const currentVersion =
      typeof req.query.currentVersion === "string"
        ? req.query.currentVersion
        : typeof req.headers["x-app-version"] === "string"
        ? req.headers["x-app-version"]
        : null;

    const [
      userRow,
      tenantRow,
      subscriptionRow,
      tenantModules,
      tenantAddons,
      maintConfig,
      versionPolicy,
    ] = await Promise.all([
      prisma.user.findUnique({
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
        ? prisma.tenant.findUnique({
            where: { id: tenantId },
            select: { id: true, name: true, slug: true, timezone: true, currency: true, logoUrl: true },
          })
        : Promise.resolve(null),
      tenantId
        ? prisma.tenantSubscription.findUnique({
            where: { tenantId },
            include: { plan: { select: { id: true, name: true } } },
          })
        : Promise.resolve(null),
      tenantId
        // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantModule set required for GET /bootstrap integrity
        ? prisma.tenantModule.findMany({
            where: { tenantId },
            select: { moduleKey: true, isEnabled: true, superAdminOverride: true },
          })
        : Promise.resolve([]),
      tenantId
        // @bounded-exception: rbac-config-or-hierarchy — Complete tenant-scoped tenantAddon set required for GET /bootstrap integrity
        ? prisma.tenantAddon.findMany({
            where: { tenantId, status: { in: ["active", "ACTIVE", "trialing"] } },
            select: { addonSlug: true, status: true },
          })
        : Promise.resolve([]),
      getPlatformMaintenanceConfig(),
      VersionPolicyService.getPolicyForPlatform(platform),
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

    const wsAssignments = Array.isArray((userRow as any).workspaceRoleAssignments)
      ? (userRow as any).workspaceRoleAssignments
      : [];
    const workspaceRoleName = wsAssignments[0]?.role?.name || null;
    const permissionCodes = Array.from(
      new Set<string>(
        wsAssignments.flatMap((a: any) =>
          (a.role?.permissions || []).map((rp: any) => rp.permission?.code).filter(Boolean)
        )
      )
    );

    const coreModules = tenantModules.filter((m) => m.isEnabled).map((m) => m.moduleKey);
    const activeAddons = tenantAddons.map((a) => a.addonSlug);
    const featureFlags: Record<string, boolean> = {};
    for (const m of tenantModules) {
      featureFlags[m.moduleKey] = m.isEnabled && m.superAdminOverride !== "disabled";
    }
    for (const a of activeAddons) {
      featureFlags[`addon:${a}`] = true;
    }

    // Compute server-authoritative subscription lifecycle state (never local device clock!)
    const nowMs = Date.now();
    let subLifecycle = "active";
    let daysUntilExpiry: number | null = null;
    if (subscriptionRow) {
      const rawStatus = String(subscriptionRow.status || "active").toLowerCase();
      const endDate = subscriptionRow.currentPeriodEnd || subscriptionRow.trialEndsAt || null;
      if (endDate) {
        daysUntilExpiry = Math.ceil((new Date(endDate).getTime() - nowMs) / (86400 * 1000));
      }
      if (rawStatus === "suspended" || rawStatus === "cancelled") {
        subLifecycle = "suspended";
      } else if (rawStatus === "expired") {
        subLifecycle = "expired";
      } else if (rawStatus === "past_due" || rawStatus === "grace" || rawStatus === "grace_period") {
        subLifecycle = "grace_period";
      } else if (rawStatus === "payment_failed") {
        subLifecycle = "payment_failed";
      } else if (rawStatus === "payment_pending") {
        subLifecycle = "payment_pending";
      } else if (rawStatus === "trialing" || rawStatus === "trial") {
        subLifecycle = daysUntilExpiry !== null && daysUntilExpiry <= 0 ? "trial_expired" : daysUntilExpiry !== null && daysUntilExpiry <= 7 ? "trial_expiring" : "trial_active";
      } else if (daysUntilExpiry !== null && daysUntilExpiry <= 1) {
        subLifecycle = "renewal_1d";
      } else if (daysUntilExpiry !== null && daysUntilExpiry <= 3) {
        subLifecycle = "renewal_3d";
      } else if (daysUntilExpiry !== null && daysUntilExpiry <= 7) {
        subLifecycle = "renewal_7d";
      } else {
        subLifecycle = "active";
      }
    }

    const maintEval = evaluateMaintenanceStatus(maintConfig);
    const versionEval = VersionPolicyService.evaluateVersion(versionPolicy, currentVersion);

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
  } catch (err: any) {
    console.error("[CommonFlows] Bootstrap error:", err);
    return res.status(500).json({
      success: false,
      code: "CONFIGURATION_FAILURE",
      error: "Unable to initialize workspace configuration.",
    });
  }
});

// ── 4. BUG REPORT ENDPOINTS ─────────────────────────────────────────────────
const ALLOWED_BUG_SCREENSHOT_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);

// POST /api/v1/common/bug-reports/upload-screenshot
commonFlowsAuthRouter.post(
  "/bug-reports/upload-screenshot",
  screenshotUpload.single("screenshot"),
  async (req: AuthRequest, res: Response) => {
    try {
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file || !file.buffer || file.buffer.length === 0) {
        return res.status(400).json({ success: false, error: "Screenshot file is required." });
      }
      const check = MediaService.validateImageBuffer(file.buffer, file.mimetype, file.originalname, {
        allowSvg: false,
      });
      if (!check.isValid || !ALLOWED_BUG_SCREENSHOT_MIMES.has(check.mimeType)) {
        return res.status(400).json({
          success: false,
          code: "INVALID_SCREENSHOT_TYPE",
          error: "Only PNG, JPG, JPEG, or WebP screenshots up to 5 MB are supported.",
        });
      }

      const ext = (check.extension || "png").replace(/^\.+/, "") || "png";
      const fileName = `bug-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
      const tenantScope = req.user?.tenantId ? String(req.user.tenantId).replace(/[^a-zA-Z0-9_-]/g, "") : "platform";
      const relPath = `private/bug-reports/${tenantScope}/${fileName}`;
      const absPath = path.join(getUploadsRoot(), "private", "bug-reports", tenantScope, fileName);
      try {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, file.buffer);
      } catch {
        // serverless fallback
      }
      await MediaService.persistRelativeMediaBlob(relPath, file.buffer, check.mimeType || file.mimetype);

      return res.status(201).json({
        success: true,
        data: { screenshotUrl: `/uploads/${relPath}` },
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Screenshot upload failed" });
    }
  }
);

// POST /api/v1/common/bug-reports
commonFlowsAuthRouter.post("/bug-reports", async (req: AuthRequest, res: Response) => {
  try {
    const parsed = bugReportPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid bug report payload",
      });
    }

    const report = await BugReportService.submitBugReport(parsed.data, {
      userId: req.user!.userId,
      email: req.user!.email || null,
      tenantId: req.user!.tenantId || null,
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
  } catch (err: any) {
    console.error("[CommonFlows] Bug report error:", err);
    return res.status(500).json({ success: false, error: err?.message || "Failed to submit bug report" });
  }
});

// GET /api/v1/common/bug-reports
commonFlowsAuthRouter.get("/bug-reports", async (req: AuthRequest, res: Response) => {
  try {
    const roles = Array.isArray(req.user?.roles) ? req.user!.roles.map(String) : [];
    const isSuperAdmin = roles.includes("super_admin");
    const reports = await BugReportService.listBugReports({
      userId: req.user!.userId,
      tenantId: req.user!.tenantId || null,
      isSuperAdmin,
    });
    return res.json({ success: true, data: { reports } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "Failed to load bug reports" });
  }
});

// ── 5. SUPER ADMIN BUG REPORT MANAGEMENT ────────────────────────────────────
// GET /api/v1/super/bug-reports
commonFlowsSuperBugReportsRouter.get("/", async (_req: AuthRequest, res: Response) => {
  try {
    const reports = await BugReportService.listBugReports({ userId: "super", isSuperAdmin: true });
    const tenantIds = Array.from(new Set(reports.map((r: any) => r.tenantId).filter(Boolean))) as string[];
    const tenants = tenantIds.length > 0
      ? await prisma.tenant.findMany({ where: { id: { in: tenantIds.slice(0, 500) } }, select: { id: true, name: true, slug: true }, take: 500 })
      : [];
    const tenantMap = new Map(tenants.map((t) => [t.id, t.name]));
    const enriched = reports.map((r) => ({
      ...r,
      tenantName: r.tenantId ? tenantMap.get(r.tenantId) || r.tenantId : "Platform",
    }));
    return res.json({ success: true, data: { reports: enriched } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to load platform bug reports" });
  }
});

// PATCH /api/v1/super/bug-reports/:id
commonFlowsSuperBugReportsRouter.patch("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const status = String(req.body?.status || "").toLowerCase();
    if (!["open", "triaged", "resolved", "closed"].includes(status)) {
      return res.status(400).json({ success: false, error: "Invalid status. Use open, triaged, resolved, or closed." });
    }
    const updated = await BugReportService.updateBugReportStatus(
      req.params.id,
      {
        status: status as "open" | "triaged" | "resolved" | "closed",
        resolutionNotes: typeof req.body?.resolutionNotes === "string" ? req.body.resolutionNotes : undefined,
      },
      req.user?.email || null
    );
    if (!updated) return res.status(404).json({ success: false, error: "Bug report not found" });
    return res.json({ success: true, data: { report: updated } });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || "Failed to update bug report" });
  }
});
