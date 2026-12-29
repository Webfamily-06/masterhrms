import { Router, Response } from "express";
import { requireAuth, AuthRequest } from "../middleware/auth.js";
import { resolveTenantContext } from "../middleware/tenant-context.middleware.js";
import { isHrOrAdminUser, requireHrOrAdmin } from "../middleware/hr-rbac.middleware.js";
import { prisma } from "../prisma.js";
import { zoomWebhookAdminRouter } from "./zoom-webhook.routes.js";
import { ZoomApiError, ZoomMeetingApiService } from "../services/zoom-meeting-api.service.js";
import { resolveSafeTake, resolveSafeSkip } from "../lib/pagination";

export const hrZoomMeetingsRouter = Router();

const ZOOM_MEETING_ADMIN_PERMS = ["hrm.meetings.manage", "hrm.meetings.manage_all", "hrm.zoom.manage"];
const ZOOM_MEETING_MANAGER_ROLES = ["manager"];

// DEFECT-041 / M-P0-23: Allow tenant employees to read assigned Zoom meetings, but restrict creation/modification/deletion to HR/Admin/Manager
hrZoomMeetingsRouter.use(
  requireAuth,
  resolveTenantContext,
  requireHrOrAdmin({
    allowReads: true,
    allowedPermissions: ZOOM_MEETING_ADMIN_PERMS,
    allowedRoles: ZOOM_MEETING_MANAGER_ROLES,
    deniedMessage: "Access denied: HR Administrator or Manager privileges are required to manage Zoom meetings.",
  })
);

hrZoomMeetingsRouter.use("/webhooks", zoomWebhookAdminRouter);

function computeEndTime(startTime: string, durationMinutes: number): string {
  const parts = String(startTime || "10:00").split(":");
  const h = parseInt(parts[0] || "10", 10) || 0;
  const m = parseInt(parts[1] || "0", 10) || 0;
  const total = h * 60 + m + (Number(durationMinutes) || 30);
  const endH = Math.floor(total / 60) % 24;
  const endM = total % 60;
  return `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
}

function generatePasscode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function formatZoomMeeting(m: any, empMap: Map<string, any>) {
  const startDateStr = m.startDate
    ? new Date(m.startDate).toISOString().split("T")[0]
    : new Date().toISOString().split("T")[0];
  const rawIds = Array.isArray(m.attendeeIds) ? m.attendeeIds : [];
  const attendees = rawIds
    .map((id: string) => empMap.get(String(id)))
    .filter(Boolean);

  return {
    id: m.id,
    topic: m.topic,
    title: m.topic,
    startDate: startDateStr,
    startTime: m.startTime || "10:00",
    endTime: computeEndTime(m.startTime || "10:00", m.durationMinutes || 30),
    durationMinutes: Number(m.durationMinutes || 30),
    passcode: m.passcode || "",
    description: m.description || "",
    status: String(m.status || "scheduled").toLowerCase(),
    attendeeIds: rawIds.map(String),
    attendees,
    hostName: m.hostName || "Company",
    hostEmail: m.hostEmail || "",
    hostAvatar: m.hostAvatar || null,
    zoomMeetingId: m.zoomMeetingId || "",
    joinUrl: m.joinUrl || "",
    startUrl: m.startUrl || "",
    zoomSynced: Boolean(m.joinUrl && !String(m.joinUrl).includes(`?pwd=${m.passcode || ""}`) ? true : m.zoomSynced),
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

async function buildEmployeeMap(tenantId: string) {
  // @bounded-exception: internal-service-helper — Internal FN buildEmployeeMap (employee) requires complete scoped set for transactional/business integrity
  const employees = await prisma.employee.findMany({
    where: { tenantId },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      user: { select: { profile: { select: { avatarUrl: true } } } },
    },
  });
  const map = new Map<string, any>();
  for (const e of employees) {
    map.set(e.id, {
      id: e.id,
      name: `${e.firstName} ${e.lastName}`.trim(),
      firstName: e.firstName,
      lastName: e.lastName,
      email: e.email,
      avatarUrl: e.user?.profile?.avatarUrl || null,
    });
  }
  return map;
}

hrZoomMeetingsRouter.get("/integration-status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const status = await ZoomMeetingApiService.getConnectionStatus(tenantId);
    return res.json(status);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || "Failed to load Zoom integration status" });
  }
});

hrZoomMeetingsRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const isAdmin = isHrOrAdminUser(req, ZOOM_MEETING_ADMIN_PERMS, ZOOM_MEETING_MANAGER_ROLES);
    const [meetings, empMap] = await Promise.all([
      prisma.zoomMeeting.findMany({
        where: { tenantId },
        orderBy: [{ startDate: "asc" }, { startTime: "asc" }],
        take: resolveSafeTake(req),
        skip: resolveSafeSkip(req, resolveSafeTake(req)),
      }),
      buildEmployeeMap(tenantId),
    ]);

    let visibleMeetings = meetings;
    if (!isAdmin) {
      const callerEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true, email: true },
      });
      const callerEmail = String(req.user?.email || callerEmp?.email || "").toLowerCase();
      visibleMeetings = meetings.filter((m) => {
        const attendees = Array.isArray(m.attendeeIds) ? m.attendeeIds.map(String) : [];
        const isAttendee = callerEmp ? attendees.includes(callerEmp.id) : false;
        const isHost = callerEmail && m.hostEmail ? m.hostEmail.toLowerCase() === callerEmail : false;
        return isAttendee || isHost;
      });
    }

    return res.json(visibleMeetings.map((m) => formatZoomMeeting(m, empMap)));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

hrZoomMeetingsRouter.post("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const {
      topic,
      title,
      startDate,
      startTime,
      durationMinutes,
      passcode,
      attendeeIds,
      description,
      status,
    } = req.body || {};

    const resolvedTopic = String(topic || title || "").trim();
    if (!resolvedTopic) return res.status(400).json({ error: "Meeting Title / Topic is required." });
    if (!startDate) return res.status(400).json({ error: "Start Date is required." });

    let hostName = req.user?.email?.split("@")[0] || "Company";
    let hostEmail = req.user?.email || "";
    let hostAvatar: string | null = null;
    if (req.user?.userId) {
      const me = await prisma.user.findUnique({
        where: { id: req.user.userId },
        select: { email: true, profile: { select: { fullName: true, avatarUrl: true } } },
      });
      if (me) {
        hostName = me.profile?.fullName || hostName;
        hostEmail = me.email || hostEmail;
        hostAvatar = me.profile?.avatarUrl || null;
      }
    }

    const cleanPasscode = passcode ? String(passcode).trim() : generatePasscode();
    const resolvedDuration = Math.max(5, Number(durationMinutes) || 30);
    const startDateYmd = String(startDate).trim().slice(0, 10);
    const cleanStartTime = String(startTime || "10:00").trim();

    const tenantRow = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { timezone: true },
    }).catch(() => null);

    let liveMeeting: {
      zoomMeetingId: string;
      joinUrl: string;
      startUrl: string;
      passcode: string;
    };
    try {
      liveMeeting = await ZoomMeetingApiService.createZoomApiMeeting(tenantId, {
        topic: resolvedTopic,
        startDate: startDateYmd,
        startTime: cleanStartTime,
        durationMinutes: resolvedDuration,
        timezone: tenantRow?.timezone || "UTC",
        passcode: cleanPasscode,
        description: description ? String(description).trim() : undefined,
      });
      if (!liveMeeting) {
        return res.status(422).json({
          error: "Zoom Meeting OAuth account is not connected or enabled for this workspace.",
          code: "PROVIDER_NOT_CONNECTED",
        });
      }
    } catch (zoomErr: any) {
      if (zoomErr instanceof ZoomApiError) {
        return res.status(zoomErr.statusCode).json({ error: zoomErr.message, code: "ZOOM_API_ERROR" });
      }
      throw zoomErr;
    }

    const created = await prisma.zoomMeeting.create({
      data: {
        tenantId,
        topic: resolvedTopic,
        startDate: new Date(startDate),
        startTime: cleanStartTime,
        durationMinutes: resolvedDuration,
        passcode: liveMeeting.passcode || cleanPasscode,
        description: description ? String(description).trim() : null,
        status: status ? String(status).toLowerCase() : "scheduled",
        attendeeIds: Array.isArray(attendeeIds) ? attendeeIds.map(String) : [],
        hostName,
        hostEmail,
        hostAvatar,
        zoomMeetingId: liveMeeting.zoomMeetingId,
        joinUrl: liveMeeting.joinUrl,
        startUrl: liveMeeting.startUrl,
      },
    });

    const empMap = await buildEmployeeMap(tenantId);
    return res.status(201).json({ ...formatZoomMeeting(created, empMap), zoomSynced: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrZoomMeetingsRouter.put("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.zoomMeeting.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Zoom meeting not found." });

    const {
      topic,
      title,
      startDate,
      startTime,
      durationMinutes,
      passcode,
      attendeeIds,
      description,
      status,
    } = req.body || {};

    let zoomSynced = false;
    if (existing.zoomMeetingId) {
      const tenantRow = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { timezone: true },
      }).catch(() => null);
      try {
        zoomSynced = await ZoomMeetingApiService.updateZoomApiMeeting(tenantId, existing.zoomMeetingId, {
          topic: topic || title ? String(topic || title).trim() : undefined,
          startDate: startDate ? String(startDate).trim().slice(0, 10) : undefined,
          startTime: startTime ? String(startTime).trim() : undefined,
          durationMinutes: durationMinutes !== undefined ? Math.max(5, Number(durationMinutes) || 30) : undefined,
          timezone: tenantRow?.timezone || "UTC",
          passcode: passcode !== undefined ? String(passcode).trim() : undefined,
          description: description !== undefined ? String(description || "").trim() : undefined,
        });
      } catch (zoomErr: any) {
        if (zoomErr instanceof ZoomApiError) {
          return res.status(zoomErr.statusCode).json({ error: zoomErr.message });
        }
      }
    }

    const updated = await prisma.zoomMeeting.update({
      where: { id: existing.id },
      data: {
        ...(topic || title ? { topic: String(topic || title).trim() } : {}),
        ...(startDate ? { startDate: new Date(startDate) } : {}),
        ...(startTime ? { startTime: String(startTime).trim() } : {}),
        ...(durationMinutes !== undefined
          ? { durationMinutes: Math.max(5, Number(durationMinutes) || 30) }
          : {}),
        ...(passcode !== undefined ? { passcode: String(passcode).trim() || null } : {}),
        ...(attendeeIds !== undefined
          ? { attendeeIds: Array.isArray(attendeeIds) ? attendeeIds.map(String) : [] }
          : {}),
        ...(description !== undefined
          ? { description: description ? String(description).trim() : null }
          : {}),
        ...(status ? { status: String(status).toLowerCase() } : {}),
      },
    });

    const empMap = await buildEmployeeMap(tenantId);
    return res.json({ ...formatZoomMeeting(updated, empMap), zoomSynced });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrZoomMeetingsRouter.patch("/:id/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.zoomMeeting.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Zoom meeting not found." });

    const nextStatus = String(req.body?.status || "scheduled").toLowerCase();
    if (!["scheduled", "started", "ended", "cancelled"].includes(nextStatus)) {
      return res.status(400).json({ error: "Invalid status value." });
    }

    const updated = await prisma.zoomMeeting.update({
      where: { id: existing.id },
      data: { status: nextStatus },
    });

    const empMap = await buildEmployeeMap(tenantId);
    return res.json(formatZoomMeeting(updated, empMap));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrZoomMeetingsRouter.delete("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.zoomMeeting.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Zoom meeting not found." });
    if (existing.zoomMeetingId) {
      await ZoomMeetingApiService.deleteZoomApiMeeting(tenantId, existing.zoomMeetingId).catch(() => false);
    }
    await prisma.zoomMeeting.delete({ where: { id: existing.id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});
