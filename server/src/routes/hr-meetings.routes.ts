import { Router, Response, NextFunction } from "express";
import crypto from "crypto";
import { requireAuth, AuthRequest } from "../middleware/auth.js";
import { resolveTenantContext } from "../middleware/tenant-context.middleware.js";
import { isHrOrAdminUser } from "../middleware/hr-rbac.middleware.js";
import { MeetingService } from "../services/meeting.service.js";
import { AuditService } from "../services/audit.service.js";
import { NotificationService } from "../services/notification.service.js";
import { resolveCalendarActor } from "../lib/calendar-auth.js";
import { resolveTenantTimezone } from "../lib/calendar-feed-helpers.js";
import {
  formatDateKeyInTimeZone,
  getZonedWallClockParts,
  zonedWallClockToUtcDate,
} from "../lib/calendar-timezone.js";
import { prisma } from "../prisma.js";
import { getIO } from "../socket.js";
import { zoomWebhookAdminRouter } from "./zoom-webhook.routes.js";

export const hrMeetingsRouter = Router();

// REM-005 (DEFECT-017): Enforce tenant context across all HR Meetings routes so tenant-isolated Meeting queries execute cleanly
hrMeetingsRouter.use(requireAuth, resolveTenantContext);

// P22-SEC-002 + Explicit DENY enforcement across HR Meetings routes
hrMeetingsRouter.use(async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const actor = await resolveCalendarActor(req);
    (req as any).calendarActor = actor;
    if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
      if (actor.isExplicitlyDenied("hrm.meetings.view") && actor.isExplicitlyDenied("hrm.events.view")) {
        return res.status(403).json({
          error: "Access denied by explicit permission override.",
          code: "RBAC_EXPLICIT_DENY",
        });
      }
      return next();
    }

    if (actor.isExplicitlyDenied("hrm.meetings.manage")) {
      return res.status(403).json({
        error: "Access denied by explicit permission override.",
        code: "RBAC_EXPLICIT_DENY",
      });
    }

    const isHrOrAdmin =
      actor.isAdminOrHrAdmin ||
      actor.roles.includes("manager") ||
      actor.hasPermission("hrm.meetings.manage") ||
      actor.hasPermission("hrm.events.manage");
    if (!isHrOrAdmin) {
      return res.status(403).json({
        error: "Access denied: HR Administrator or Manager privileges are required to manage meetings.",
        code: "HR_ROLE_REQUIRED",
      });
    }
    return next();
  } catch (err: any) {
    return res.status(401).json({ error: err?.message || "Unauthorized" });
  }
});

// =========================================================================
// 1. OVERVIEW
// =========================================================================
hrMeetingsRouter.get("/overview", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const overview = await MeetingService.getOverview(tenantId);
    return res.json(overview);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || "Failed to load meetings overview" });
  }
});

// =========================================================================
// 2. MEETING ROOMS
// =========================================================================
function parseEquipmentList(raw?: string | string[] | null): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x).trim()).filter(Boolean);
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function formatRoom(r: any) {
  const equipment = parseEquipmentList(r.amenities);
  return {
    id: r.id,
    name: r.name,
    description: r.description || "",
    roomType: String(r.roomType || "physical").toLowerCase(),
    type: String(r.roomType || "physical").toLowerCase(),
    location: r.location || "",
    bookingUrl: r.bookingUrl || "",
    capacity: Number(r.capacity || 0),
    amenities: equipment.join(", "),
    equipment,
    meetingsCount: Number(r._count?.meetings ?? 0),
    isActive: r.isActive !== false,
    status: r.isActive === false ? "inactive" : "active",
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

hrMeetingsRouter.get("/rooms", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const rooms = await prisma.meetingRoom.findMany({
      where: { tenantId },
      include: { _count: { select: { meetings: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(rooms.map(formatRoom));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

hrMeetingsRouter.post("/rooms", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const {
      name,
      description,
      roomType,
      type,
      location,
      bookingUrl,
      capacity,
      equipment,
      amenities,
      status,
      isActive,
    } = req.body || {};

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: "Room Name is required." });
    }

    const resolvedType = String(roomType || type || "physical").toLowerCase() === "virtual"
      ? "virtual"
      : "physical";
    const equipList = parseEquipmentList(equipment ?? amenities);
    const activeFlag =
      isActive !== undefined
        ? Boolean(isActive)
        : status !== undefined
        ? String(status).toLowerCase() !== "inactive"
        : true;

    const created = await prisma.meetingRoom.create({
      data: {
        tenantId,
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        roomType: resolvedType,
        location: location ? String(location).trim() : null,
        bookingUrl: bookingUrl ? String(bookingUrl).trim() : null,
        capacity: Math.max(1, Number(capacity) || 10),
        amenities: equipList.join(", ") || null,
        isActive: activeFlag,
      },
      include: { _count: { select: { meetings: true } } },
    });
    return res.status(201).json(formatRoom(created));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.put("/rooms/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingRoom.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Meeting room not found." });

    const {
      name,
      description,
      roomType,
      type,
      location,
      bookingUrl,
      capacity,
      equipment,
      amenities,
      status,
      isActive,
    } = req.body || {};

    const resolvedType =
      roomType !== undefined || type !== undefined
        ? String(roomType || type).toLowerCase() === "virtual"
          ? "virtual"
          : "physical"
        : undefined;
    const equipRaw = equipment !== undefined ? equipment : amenities;
    const activeFlag =
      isActive !== undefined
        ? Boolean(isActive)
        : status !== undefined
        ? String(status).toLowerCase() !== "inactive"
        : undefined;

    const updated = await prisma.meetingRoom.update({
      where: { id: existing.id },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(description !== undefined
          ? { description: description ? String(description).trim() : null }
          : {}),
        ...(resolvedType ? { roomType: resolvedType } : {}),
        ...(location !== undefined ? { location: location ? String(location).trim() : null } : {}),
        ...(bookingUrl !== undefined
          ? { bookingUrl: bookingUrl ? String(bookingUrl).trim() : null }
          : {}),
        ...(capacity !== undefined ? { capacity: Math.max(1, Number(capacity) || 1) } : {}),
        ...(equipRaw !== undefined
          ? { amenities: parseEquipmentList(equipRaw).join(", ") || null }
          : {}),
        ...(activeFlag !== undefined ? { isActive: activeFlag } : {}),
      },
      include: { _count: { select: { meetings: true } } },
    });
    return res.json(formatRoom(updated));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.patch("/rooms/:id/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingRoom.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Meeting room not found." });

    const nextActive =
      req.body?.isActive !== undefined
        ? Boolean(req.body.isActive)
        : req.body?.status !== undefined
        ? String(req.body.status).toLowerCase() !== "inactive"
        : !existing.isActive;

    const updated = await prisma.meetingRoom.update({
      where: { id: existing.id },
      data: { isActive: nextActive },
      include: { _count: { select: { meetings: true } } },
    });
    return res.json(formatRoom(updated));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.delete("/rooms/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingRoom.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Meeting room not found." });
    await prisma.meetingRoom.delete({ where: { id: existing.id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// 3. MEETING TYPES
// =========================================================================
function formatMeetingType(t: any) {
  return {
    id: t.id,
    name: t.name,
    description: t.description || "",
    color: t.color || "#6366f1",
    defaultDuration: Number(t.defaultDuration || 30),
    meetingsCount: Number(t._count?.meetings ?? 0),
    isActive: t.isActive !== false,
    status: t.isActive === false ? "inactive" : "active",
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

hrMeetingsRouter.get("/types", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const types = await prisma.meetingTypeMaster.findMany({
      where: { tenantId },
      include: { _count: { select: { meetings: true } } },
      orderBy: { createdAt: "desc" },
    });
    return res.json(types.map(formatMeetingType));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

hrMeetingsRouter.post("/types", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { name, description, color, defaultDuration, status, isActive } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: "Meeting Type name is required." });
    }
    const activeFlag =
      isActive !== undefined
        ? Boolean(isActive)
        : status !== undefined
        ? String(status).toLowerCase() !== "inactive"
        : true;

    const created = await prisma.meetingTypeMaster.create({
      data: {
        tenantId,
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        color: color ? String(color).trim() : "#6366f1",
        defaultDuration: Math.max(5, Number(defaultDuration) || 30),
        isActive: activeFlag,
      },
      include: { _count: { select: { meetings: true } } },
    });
    return res.status(201).json(formatMeetingType(created));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.put("/types/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingTypeMaster.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Meeting type not found." });

    const { name, description, color, defaultDuration, status, isActive } = req.body || {};
    const activeFlag =
      isActive !== undefined
        ? Boolean(isActive)
        : status !== undefined
        ? String(status).toLowerCase() !== "inactive"
        : undefined;

    const updated = await prisma.meetingTypeMaster.update({
      where: { id: existing.id },
      data: {
        ...(name ? { name: String(name).trim() } : {}),
        ...(description !== undefined
          ? { description: description ? String(description).trim() : null }
          : {}),
        ...(color ? { color: String(color).trim() } : {}),
        ...(defaultDuration !== undefined
          ? { defaultDuration: Math.max(5, Number(defaultDuration) || 15) }
          : {}),
        ...(activeFlag !== undefined ? { isActive: activeFlag } : {}),
      },
      include: { _count: { select: { meetings: true } } },
    });
    return res.json(formatMeetingType(updated));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.patch("/types/:id/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingTypeMaster.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Meeting type not found." });

    const nextActive =
      req.body?.isActive !== undefined
        ? Boolean(req.body.isActive)
        : req.body?.status !== undefined
        ? String(req.body.status).toLowerCase() !== "inactive"
        : !existing.isActive;

    const updated = await prisma.meetingTypeMaster.update({
      where: { id: existing.id },
      data: { isActive: nextActive },
      include: { _count: { select: { meetings: true } } },
    });
    return res.json(formatMeetingType(updated));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.delete("/types/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingTypeMaster.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Meeting type not found." });
    await prisma.meetingTypeMaster.delete({ where: { id: existing.id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// 4. ACTION ITEMS (MUST BE BEFORE /:id)
// =========================================================================
function resolveEmployeeAvatar(emp: any): string | null {
  if (!emp) return null;
  return emp.user?.profile?.avatarUrl || null;
}

const ACTION_ITEM_INCLUDE = {
  meeting: { select: { id: true, title: true, startTime: true } },
  assignee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      user: { select: { profile: { select: { avatarUrl: true } } } },
    },
  },
};

function formatActionItem(a: any) {
  const todayStr = new Date().toISOString().split("T")[0];
  const dueStr = a.dueDate ? new Date(a.dueDate).toISOString().split("T")[0] : "";
  const progress = Math.max(0, Math.min(100, Number(a.progress ?? (a.status === "completed" ? 100 : 0))));
  const rawStatus = String(a.status || "not_started").toLowerCase();

  let computedStatus: "not_started" | "in_progress" | "completed" | "overdue" = "not_started";
  let daysRemaining = 0;
  let daysOverdue = 0;

  if (rawStatus === "completed" || progress >= 100) {
    computedStatus = "completed";
  } else {
    if (dueStr) {
      const diffMs = new Date(dueStr).getTime() - new Date(todayStr).getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        computedStatus = "overdue";
        daysOverdue = Math.abs(diffDays);
      } else {
        daysRemaining = diffDays;
        computedStatus = progress > 0 || rawStatus === "in_progress" ? "in_progress" : "not_started";
      }
    } else {
      computedStatus = progress > 0 || rawStatus === "in_progress" ? "in_progress" : "not_started";
    }
  }

  return {
    id: a.id,
    meetingId: a.meetingId,
    meeting: a.meeting
      ? {
          id: a.meeting.id,
          title: a.meeting.title,
          startTime: a.meeting.startTime,
        }
      : null,
    title: a.title,
    description: a.description || "",
    assigneeId: a.assigneeId,
    assignee: a.assignee
      ? {
          id: a.assignee.id,
          firstName: a.assignee.firstName,
          lastName: a.assignee.lastName,
          email: a.assignee.email,
          avatarUrl: resolveEmployeeAvatar(a.assignee),
        }
      : null,
    dueDate: dueStr,
    daysRemaining,
    daysOverdue,
    priority: String(a.priority || "medium").toLowerCase(),
    status: computedStatus,
    progress,
    progressNotes: a.progressNotes || "",
    notes: a.progressNotes || "",
    completedAt: a.completedAt,
    createdAt: a.createdAt,
  };
}

hrMeetingsRouter.get("/action-items", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    let scopedAssigneeId: string | undefined;
    if (!isHrOrAdminUser(req, ["hrm.meetings", "meetings.manage"])) {
      const callerEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!callerEmp) return res.json([]);
      scopedAssigneeId = callerEmp.id;
    }

    const items = await prisma.meetingActionItem.findMany({
      where: {
        tenantId,
        ...(scopedAssigneeId ? { assigneeId: scopedAssigneeId } : {}),
        ...(req.query.meetingId && req.query.meetingId !== "all"
          ? { meetingId: String(req.query.meetingId) }
          : {}),
      },
      include: ACTION_ITEM_INCLUDE,
      orderBy: { createdAt: "desc" },
    });
    return res.json(items.map(formatActionItem));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

hrMeetingsRouter.post("/action-items", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const { meetingId, title, description, assigneeId, dueDate, priority } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: "Action Item Title is required." });
    }
    if (!assigneeId) {
      return res.status(400).json({ error: "Assignee is required." });
    }

    const created = await prisma.meetingActionItem.create({
      data: {
        tenantId,
        meetingId: meetingId || null,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        assigneeId,
        creatorId: req.user?.userId || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        priority: String(priority || "medium").toLowerCase(),
        status: "not_started",
        progress: 0,
      },
      include: ACTION_ITEM_INCLUDE,
    });
    return res.status(201).json(formatActionItem(created));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.put("/action-items/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingActionItem.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Action item not found." });

    const { meetingId, title, description, assigneeId, dueDate, priority } = req.body || {};
    const updated = await prisma.meetingActionItem.update({
      where: { id: existing.id },
      data: {
        ...(meetingId !== undefined ? { meetingId: meetingId || null } : {}),
        ...(title ? { title: String(title).trim() } : {}),
        ...(description !== undefined
          ? { description: description ? String(description).trim() : null }
          : {}),
        ...(assigneeId ? { assigneeId } : {}),
        ...(dueDate !== undefined ? { dueDate: dueDate ? new Date(dueDate) : null } : {}),
        ...(priority ? { priority: String(priority).toLowerCase() } : {}),
      },
      include: ACTION_ITEM_INCLUDE,
    });
    return res.json(formatActionItem(updated));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.patch(
  "/action-items/:id/progress",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const existing = await prisma.meetingActionItem.findFirst({
        where: { id: req.params.id, tenantId },
      });
      if (!existing) return res.status(404).json({ error: "Action item not found." });

      const pct = Math.max(0, Math.min(100, Number(req.body?.progress ?? 0)));
      const notesVal = req.body?.progressNotes ?? req.body?.notes;
      const nextStatus = pct >= 100 ? "completed" : pct > 0 ? "in_progress" : "not_started";

      const updated = await prisma.meetingActionItem.update({
        where: { id: existing.id },
        data: {
          progress: pct,
          status: nextStatus,
          completedAt: pct >= 100 ? new Date() : null,
          ...(notesVal !== undefined
            ? { progressNotes: String(notesVal).trim() || null }
            : {}),
        },
        include: ACTION_ITEM_INCLUDE,
      });
      return res.json(formatActionItem(updated));
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
);

hrMeetingsRouter.patch("/action-items/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const updated = await MeetingService.updateActionItemStatus(
      tenantId,
      req.params.id,
      req.body.status,
      { isAdmin: true }
    );
    return res.json(updated);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.delete("/action-items/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meetingActionItem.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Action item not found." });
    await prisma.meetingActionItem.delete({ where: { id: existing.id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// =========================================================================
// 5. MEETINGS MANAGEMENT (/:id MUST STAY AT THE VERY BOTTOM)
// =========================================================================
const MEETING_INCLUDE = {
  room: { select: { id: true, name: true, roomType: true, location: true, bookingUrl: true } },
  type: { select: { id: true, name: true, color: true, defaultDuration: true } },
  organizer: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      user: { select: { profile: { select: { avatarUrl: true } } } },
    },
  },
  attendees: {
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          user: { select: { profile: { select: { avatarUrl: true } } } },
        },
      },
    },
    orderBy: { respondedAt: "desc" as const },
  },
  minutes: {
    orderBy: { recordedAt: "desc" as const },
  },
};

function combineDateAndTime(dateStr: string, timeStr: string, timeZone = "UTC"): Date {
  const cleanTime = String(timeStr || "09:00").trim();
  if (cleanTime.includes("T") || /[zZ]|[+-]\d{2}:?\d{2}$/.test(cleanTime)) {
    return new Date(cleanTime);
  }
  const dm = String(dateStr || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = cleanTime.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (dm && tm) {
    return zonedWallClockToUtcDate(
      Number(dm[1]),
      Number(dm[2]),
      Number(dm[3]),
      Math.max(0, Math.min(23, Number(tm[1]))),
      Math.max(0, Math.min(59, Number(tm[2]))),
      Number(tm[3] || 0),
      0,
      timeZone
    );
  }
  const hhmm = cleanTime.length === 5 ? `${cleanTime}:00` : cleanTime;
  return new Date(`${dateStr}T${hhmm}`);
}

function formatTimeHHMM(d: Date, timeZone = "UTC"): string {
  const parts = getZonedWallClockParts(d, timeZone);
  return `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
}

function formatTime12h(d: Date, timeZone = "UTC"): string {
  const parts = getZonedWallClockParts(d, timeZone);
  const period = parts.hour >= 12 ? "PM" : "AM";
  const h12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  return `${h12}:${String(parts.minute).padStart(2, "0")} ${period}`;
}

function formatMeetingRecord(m: any, tenantTimezone = "UTC") {
  const start = new Date(m.startTime);
  const end = new Date(m.endTime);
  const meetingDate = formatDateKeyInTimeZone(start, tenantTimezone);
  const durationMinutes = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / (1000 * 60))
  );

  return {
    id: m.id,
    title: m.title,
    description: m.description || "",
    typeId: m.typeId,
    type: m.type || null,
    roomId: m.roomId,
    room: m.room || null,
    organizerId: m.organizerId,
    organizer: m.organizer
      ? {
          id: m.organizer.id,
          firstName: m.organizer.firstName,
          lastName: m.organizer.lastName,
          name: `${m.organizer.firstName} ${m.organizer.lastName}`.trim(),
          email: m.organizer.email,
          avatarUrl: resolveEmployeeAvatar(m.organizer),
        }
      : null,
    meetingDate,
    timezone: tenantTimezone,
    startTime: m.startTime,
    endTime: m.endTime,
    startTimeStr: formatTimeHHMM(start, tenantTimezone),
    endTimeStr: formatTimeHHMM(end, tenantTimezone),
    startTime12h: formatTime12h(start, tenantTimezone),
    endTime12h: formatTime12h(end, tenantTimezone),
    durationMinutes,
    recurrence: m.recurrence || "none",
    recurrenceEndDate: m.recurrenceEndDate
      ? new Date(m.recurrenceEndDate).toISOString().split("T")[0]
      : "",
    location: m.location || m.room?.name || "",
    meetingUrl: m.meetingUrl || m.room?.bookingUrl || "",
    agenda: m.agenda || "",
    status: String(m.status || "scheduled").toLowerCase(),
    attendees: (m.attendees || []).map((a: any) => ({
      id: a.id,
      meetingId: a.meetingId,
      employeeId: a.employeeId,
      rsvpStatus: String(a.rsvpStatus || "pending").toLowerCase(),
      attendanceStatus: String(a.attendanceStatus || "not_attended").toLowerCase(),
      declineReason: a.declineReason || "",
      respondedAt: a.respondedAt
        ? new Date(a.respondedAt).toISOString().split("T")[0]
        : "",
      employee: a.employee
        ? {
            id: a.employee.id,
            firstName: a.employee.firstName,
            lastName: a.employee.lastName,
            name: `${a.employee.firstName} ${a.employee.lastName}`.trim(),
            email: a.employee.email,
            avatarUrl: resolveEmployeeAvatar(a.employee),
          }
        : null,
    })),
    minutes: (m.minutes || []).map((min: any) => ({
      id: min.id,
      meetingId: min.meetingId,
      topic: min.topic,
      type: String(min.type || "discussion").toLowerCase(),
      content: min.content,
      recordedById: min.recordedById,
      recordedByName: min.recordedByName || "HR Manager",
      recordedByEmail: min.recordedByEmail || "",
      recordedByAvatar: min.recordedByAvatar || null,
      recordedAt: min.recordedAt
        ? new Date(min.recordedAt).toISOString().split("T")[0]
        : "",
      recordedTime: min.recordedAt ? formatTime12h(new Date(min.recordedAt), tenantTimezone) : "",
    })),
    attendeesCount: (m.attendees || []).length,
    minutesCount: (m.minutes || []).length,
    createdAt: m.createdAt,
  };
}

hrMeetingsRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    let callerEmpId: string | undefined;
    if (!isHrOrAdminUser(req, ["hrm.meetings", "meetings.manage"])) {
      const callerEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      if (!callerEmp) return res.json([]);
      callerEmpId = callerEmp.id;
    }

    const [tenantTimezone, meetings] = await Promise.all([
      resolveTenantTimezone(prisma, tenantId),
      prisma.meeting.findMany({
        where: {
          tenantId,
          ...(callerEmpId
            ? {
                OR: [
                  { organizerId: callerEmpId },
                  { attendees: { some: { employeeId: callerEmpId } } },
                ],
              }
            : {}),
          ...(req.query.roomId && req.query.roomId !== "all"
            ? { roomId: String(req.query.roomId) }
            : {}),
          ...(req.query.typeId && req.query.typeId !== "all"
            ? { typeId: String(req.query.typeId) }
            : {}),
          ...(req.query.status && req.query.status !== "all"
            ? { status: String(req.query.status) }
            : {}),
        },
        include: MEETING_INCLUDE,
        orderBy: [{ startTime: "asc" }],
      }),
    ]);
    return res.json(meetings.map((m) => formatMeetingRecord(m, tenantTimezone)));
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

hrMeetingsRouter.post("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const {
      title,
      description,
      typeId,
      roomId,
      meetingDate,
      startTime,
      endTime,
      organizerId,
      recurrence,
      recurrenceEndDate,
      agenda,
      status,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: "Meeting Title is required." });
    }
    if (!organizerId) {
      return res.status(400).json({ error: "Organizer is required." });
    }

    const tenantTimezone = await resolveTenantTimezone(prisma, tenantId);
    const baseDate = meetingDate || formatDateKeyInTimeZone(new Date(), tenantTimezone);
    const startDt = combineDateAndTime(baseDate, String(startTime || "09:00"), tenantTimezone);
    const endDt = combineDateAndTime(baseDate, String(endTime || "10:00"), tenantTimezone);
    const randomCode = crypto.randomBytes(4).toString("hex");
    const autoMeetingUrl =
      req.body?.meetingUrl ||
      `/hr/chat/calls?meeting=${randomCode.slice(0, 3)}-${randomCode.slice(3, 6)}-${randomCode.slice(6, 8)}`;

    const created = await prisma.meeting.create({
      data: {
        tenantId,
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        typeId: typeId || null,
        roomId: roomId || null,
        organizerId,
        startTime: startDt,
        endTime: endDt > startDt ? endDt : new Date(startDt.getTime() + 60 * 60 * 1000),
        meetingUrl: autoMeetingUrl,
        recurrence: String(recurrence || "none").toLowerCase(),
        recurrenceEndDate: recurrenceEndDate ? new Date(recurrenceEndDate) : null,
        agenda: agenda ? String(agenda).trim() : null,
        status: String(status || "scheduled").toLowerCase(),
      },
      include: MEETING_INCLUDE,
    });
    getIO()?.to(`tenant:${tenantId}`).emit("meeting:upcoming:sync", {
      meetingId: created.id,
      title: created.title,
      startTime: created.startTime,
      timezone: tenantTimezone,
      meetingUrl: autoMeetingUrl,
    });
    // REM-011 (DEFECT-009): Record AuditLog entry on HR meeting creation
    await AuditService.log({
      tenantId,
      actorId: req.user?.userId || null,
      action: "MEETING_CREATED",
      entityType: "Meeting",
      entityId: created.id,
      details: { title: created.title, startTime: created.startTime, organizerId, timezone: tenantTimezone },
    }).catch(() => {});
    return res.status(201).json(formatMeetingRecord(created, tenantTimezone));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.put("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const [existing, tenantTimezone] = await Promise.all([
      prisma.meeting.findFirst({
        where: { id: req.params.id, tenantId },
      }),
      resolveTenantTimezone(prisma, tenantId),
    ]);
    if (!existing) return res.status(404).json({ error: "Meeting not found." });

    const {
      title,
      description,
      typeId,
      roomId,
      meetingDate,
      startTime,
      endTime,
      organizerId,
      recurrence,
      recurrenceEndDate,
      agenda,
      status,
    } = req.body || {};

    const baseDate =
      meetingDate || formatDateKeyInTimeZone(new Date(existing.startTime), tenantTimezone);
    const startDt = startTime ? combineDateAndTime(baseDate, String(startTime), tenantTimezone) : undefined;
    const endDt = endTime ? combineDateAndTime(baseDate, String(endTime), tenantTimezone) : undefined;

    const updated = await prisma.meeting.update({
      where: { id: existing.id },
      data: {
        ...(title ? { title: String(title).trim() } : {}),
        ...(description !== undefined
          ? { description: description ? String(description).trim() : null }
          : {}),
        ...(typeId !== undefined ? { typeId: typeId || null } : {}),
        ...(roomId !== undefined ? { roomId: roomId || null } : {}),
        ...(organizerId ? { organizerId } : {}),
        ...(startDt ? { startTime: startDt } : {}),
        ...(endDt ? { endTime: endDt } : {}),
        ...(recurrence !== undefined ? { recurrence: String(recurrence).toLowerCase() } : {}),
        ...(recurrenceEndDate !== undefined
          ? { recurrenceEndDate: recurrenceEndDate ? new Date(recurrenceEndDate) : null }
          : {}),
        ...(agenda !== undefined ? { agenda: agenda ? String(agenda).trim() : null } : {}),
        ...(status ? { status: String(status).toLowerCase() } : {}),
      },
      include: MEETING_INCLUDE,
    });
    return res.json(formatMeetingRecord(updated, tenantTimezone));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.patch("/:id/status", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const [existing, tenantTimezone] = await Promise.all([
      prisma.meeting.findFirst({
        where: { id: req.params.id, tenantId },
      }),
      resolveTenantTimezone(prisma, tenantId),
    ]);
    if (!existing) return res.status(404).json({ error: "Meeting not found." });
    const nextStatus = String(req.body?.status || "scheduled").toLowerCase();
    const updated = await prisma.meeting.update({
      where: { id: existing.id },
      data: { status: nextStatus },
      include: MEETING_INCLUDE,
    });
    return res.json(formatMeetingRecord(updated, tenantTimezone));
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.post("/:id/cancel", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const cancelled = await MeetingService.updateMeetingStatus(tenantId, req.params.id, "cancelled");
    return res.json(cancelled);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.delete("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const existing = await prisma.meeting.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!existing) return res.status(404).json({ error: "Meeting not found." });
    await prisma.meeting.delete({ where: { id: existing.id } });
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// Attendees CRUD
hrMeetingsRouter.post("/:id/attendees", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!meeting) return res.status(404).json({ error: "Meeting not found." });

    const { employeeId, rsvpStatus, attendanceStatus, declineReason } = req.body || {};
    if (!employeeId) return res.status(400).json({ error: "Employee is required." });

    const created = await prisma.meetingAttendee.upsert({
      where: { meetingId_employeeId: { meetingId: meeting.id, employeeId } },
      create: {
        meetingId: meeting.id,
        employeeId,
        rsvpStatus: String(rsvpStatus || "pending").toLowerCase(),
        attendanceStatus: String(attendanceStatus || "not_attended").toLowerCase(),
        declineReason: declineReason ? String(declineReason).trim() : null,
        respondedAt: new Date(),
      },
      update: {
        rsvpStatus: String(rsvpStatus || "pending").toLowerCase(),
        attendanceStatus: String(attendanceStatus || "not_attended").toLowerCase(),
        declineReason: declineReason ? String(declineReason).trim() : null,
        respondedAt: new Date(),
      },
    });
    getIO()?.to(`tenant:${tenantId}`).emit("meeting:upcoming:sync", {
      meetingId: meeting.id,
      title: meeting.title,
      startTime: meeting.startTime,
      meetingUrl: meeting.meetingUrl || `/hr/chat/calls?meeting=${meeting.id}`,
    });
    // REM-011 (DEFECT-009): Dispatch persistent Notification to invited attendee
    try {
      const emp = await prisma.employee.findFirst({
        where: { id: employeeId, tenantId },
        select: { userId: true },
      });
      if (emp?.userId) {
        await NotificationService.createNotification({
          tenantId,
          userId: emp.userId,
          title: "Meeting Invitation",
          message: `You have been invited to meeting: ${meeting.title}`,
          type: "meeting",
          actionUrl: "/me/meetings",
        });
      }
    } catch (notifErr: any) {
      console.warn("[hrMeetingsRouter] Attendee notification warning:", notifErr?.message);
    }
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.put(
  "/:id/attendees/:attendeeId",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const meeting = await prisma.meeting.findFirst({
        where: { id: req.params.id, tenantId },
      });
      if (!meeting) return res.status(404).json({ error: "Meeting not found." });

      const { rsvpStatus, attendanceStatus, declineReason } = req.body || {};
      const updated = await prisma.meetingAttendee.update({
        where: { id: req.params.attendeeId },
        data: {
          ...(rsvpStatus ? { rsvpStatus: String(rsvpStatus).toLowerCase() } : {}),
          ...(attendanceStatus
            ? { attendanceStatus: String(attendanceStatus).toLowerCase() }
            : {}),
          ...(declineReason !== undefined
            ? { declineReason: declineReason ? String(declineReason).trim() : null }
            : {}),
          respondedAt: new Date(),
        },
      });
      return res.json(updated);
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
);

hrMeetingsRouter.delete(
  "/:id/attendees/:attendeeId",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const meeting = await prisma.meeting.findFirst({
        where: { id: req.params.id, tenantId },
      });
      if (!meeting) return res.status(404).json({ error: "Meeting not found." });
      await prisma.meetingAttendee.delete({ where: { id: req.params.attendeeId } });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
);

// Minutes CRUD
hrMeetingsRouter.post("/:id/minutes", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const meeting = await prisma.meeting.findFirst({
      where: { id: req.params.id, tenantId },
    });
    if (!meeting) return res.status(404).json({ error: "Meeting not found." });

    const { topic, type, content, recordedById, recordedDate, recordedTime } = req.body || {};
    if (!topic || !content) {
      return res.status(400).json({ error: "Topic and Content are required." });
    }

    let recordedByName = req.user?.email?.split("@")[0] || "HR Manager";
    let recordedByEmail = req.user?.email || "";
    let recordedByAvatar: string | null = null;
    if (recordedById) {
      const emp = await prisma.employee.findFirst({
        where: { id: recordedById, tenantId },
        select: {
          firstName: true,
          lastName: true,
          email: true,
          user: { select: { profile: { select: { avatarUrl: true } } } },
        },
      });
      if (emp) {
        recordedByName = `${emp.firstName} ${emp.lastName}`.trim();
        recordedByEmail = emp.email || "";
        recordedByAvatar = resolveEmployeeAvatar(emp);
      }
    }

    const recordedAt = recordedDate
      ? combineDateAndTime(recordedDate, String(recordedTime || "10:00"))
      : new Date();

    const created = await prisma.meetingMinute.create({
      data: {
        tenantId,
        meetingId: meeting.id,
        topic: String(topic).trim(),
        type: String(type || "discussion").toLowerCase(),
        content: String(content).trim(),
        recordedById: recordedById || null,
        recordedByName,
        recordedByEmail,
        recordedByAvatar,
        recordedAt,
      },
    });
    return res.status(201).json(created);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

hrMeetingsRouter.put(
  "/:id/minutes/:minuteId",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const existing = await prisma.meetingMinute.findFirst({
        where: { id: req.params.minuteId, meetingId: req.params.id, tenantId },
      });
      if (!existing) return res.status(404).json({ error: "Meeting minute not found." });

      const { topic, type, content, recordedById, recordedDate, recordedTime } = req.body || {};
      let recorderUpdate: any = {};
      if (recordedById) {
        const emp = await prisma.employee.findFirst({
          where: { id: recordedById, tenantId },
          select: {
            firstName: true,
            lastName: true,
            email: true,
            user: { select: { profile: { select: { avatarUrl: true } } } },
          },
        });
        if (emp) {
          recorderUpdate = {
            recordedById,
            recordedByName: `${emp.firstName} ${emp.lastName}`.trim(),
            recordedByEmail: emp.email || "",
            recordedByAvatar: emp.user?.profile?.avatarUrl || null,
          };
        }
      }

      const updated = await prisma.meetingMinute.update({
        where: { id: existing.id },
        data: {
          ...(topic ? { topic: String(topic).trim() } : {}),
          ...(type ? { type: String(type).toLowerCase() } : {}),
          ...(content ? { content: String(content).trim() } : {}),
          ...(recordedDate
            ? { recordedAt: combineDateAndTime(recordedDate, String(recordedTime || "10:00")) }
            : {}),
          ...recorderUpdate,
        },
      });
      return res.json(updated);
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
);

hrMeetingsRouter.delete(
  "/:id/minutes/:minuteId",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const tenantId = req.user?.tenantId!;
      const existing = await prisma.meetingMinute.findFirst({
        where: { id: req.params.minuteId, meetingId: req.params.id, tenantId },
      });
      if (!existing) return res.status(404).json({ error: "Meeting minute not found." });
      await prisma.meetingMinute.delete({ where: { id: existing.id } });
      return res.json({ success: true });
    } catch (err: any) {
      return res.status(400).json({ error: err.message });
    }
  }
);

// Registered before `/:id` so `/api/hr-meetings/webhooks/*` does not collide with `:id` lookups
hrMeetingsRouter.use("/webhooks", zoomWebhookAdminRouter);

hrMeetingsRouter.get("/:id", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.user?.tenantId!;
    const [tenantTimezone, meeting] = await Promise.all([
      resolveTenantTimezone(prisma, tenantId),
      prisma.meeting.findFirst({
        where: { id: req.params.id, tenantId },
        include: MEETING_INCLUDE,
      }),
    ]);
    if (!meeting) return res.status(404).json({ error: "Meeting not found" });
    if (!isHrOrAdminUser(req, ["hrm.meetings", "meetings.manage"])) {
      const callerEmp = await prisma.employee.findFirst({
        where: { tenantId, userId: req.user?.userId },
        select: { id: true },
      });
      const isParticipant =
        Boolean(callerEmp) &&
        (meeting.organizerId === callerEmp!.id ||
          (meeting.attendees || []).some((a: any) => a.employeeId === callerEmp!.id));
      if (!isParticipant) {
        return res.status(403).json({ error: "Access denied: you are not a participant of this meeting." });
      }
    }
    return res.json(formatMeetingRecord(meeting, tenantTimezone));
  } catch (err: any) {
    return res.status(404).json({ error: err.message });
  }
});
